import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import {
  Barn,
  RECOVER_MS,
  FAST_HEAL_COST,
  RARE_FAST_HEAL_COST,
  RARE_HUNGER_MULT,
  DECAY_PER_HOUR,
  STARVE_MS,
  MIN_LIFE_MS,
  STALL_HEAL_PER_HOUR,
  STALL_HEAL_FED_MIN,
  idOf,
} from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { Pvp } from '../server/pvp.js';
import { rarityOf, isRarePlus } from '../server/engine/bug-types.js';
import { healPlan, healAllRequest, greetingAll } from '../client/src/bugcenter/script.js';
import { rivals, capSquadRares, squadBlocker } from '../client/src/barn/ringModel.js';

const HOUR = 3600e3;
const DAY = 24 * HOUR;

function makeEnv(t, { bankroll = 2000 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-rare-upkeep-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-10T12:00:00Z') };
  const now = () => clock.now;
  const store = new Store(dir);
  const accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: () => 0 });
  const shop = new Shop({ store, accounts, barn, now });
  const mines = new Mines({ store, accounts, barn, now, randInt: () => 0 });
  const pvp = new Pvp({ store, accounts, mines, shop, barn, avatars: null, now, randInt: (n) => Math.floor(n / 2) });
  barn.styleOf = (id, bug) => shop.bugStyle(id, bug);
  let wildSeq = 0;
  const addPlayer = (id, cash = bankroll) => {
    const p = (store.players[id] = { id, name: id[0].toUpperCase() + id.slice(1), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * DAY });
    accounts.ensure(p);
    p.bankroll = cash;
    p.mining.shifts = 10;
    store.savePlayers();
    return p;
  };
  const catchAs = (id, species, level = 8) => {
    wildSeq += 1;
    clock.now += 10;
    const pen = barn.adopt(id, { wildId: `w-${wildSeq}`, battleId: `b-${wildSeq}`, species, level });
    return { pen, id: idOf(pen) };
  };
  return { dir, clock, store, accounts, barn, shop, mines, pvp, addPlayer, catchAs };
}

test('rarity boundary: Rares (3) and Legendaries (4) are rare-plus; Commons, Uncommons and STEEZE are not', () => {
  assert.equal(rarityOf('lamprima'), 1);
  assert.equal(isRarePlus('lamprima'), false);
  assert.equal(rarityOf('macrodontia'), 2);
  assert.equal(isRarePlus('macrodontia'), false);
  assert.equal(isRarePlus('steeze'), false);
  assert.equal(rarityOf('pheropsophus'), 3);
  assert.equal(isRarePlus('pheropsophus'), true);
  assert.equal(rarityOf('arthropleura'), 3);
  assert.equal(isRarePlus('arthropleura'), true);
  assert.equal(rarityOf('dryococelus'), 4);
  assert.equal(isRarePlus('dryococelus'), true);
});

test('Bug Center: Rares cost $100 for expedited recovery while Commons cost $50, and healAll bills mixed totals', (t) => {
  const f = makeEnv(t, { bankroll: 500 });
  f.addPlayer('ann');
  const commonRested = f.catchAs('ann', 'lamprima');
  const rareFresh = f.catchAs('ann', 'pheropsophus');
  const commonFresh = f.catchAs('ann', 'sagra');

  // Single fainted Rare quotes $100, refuses unpaid early heal with $100, pays $100, or heals free after RECOVER_MS.
  rareFresh.pen.faintedAt = f.clock.now - 10 * 60e3;
  f.barn.save();
  const rareView = f.barn.petView('ann', rareFresh.id).pen;
  assert.equal(rareView.healCost, RARE_FAST_HEAL_COST);
  assert.equal(RARE_FAST_HEAL_COST, 100);
  assert.throws(() => f.barn.heal('ann', { bug: rareFresh.id }), /\$100/);
  const paidRare = f.barn.heal('ann', { bug: rareFresh.id, pay: true });
  assert.equal(paidRare.cost, 100);
  assert.equal(f.store.players.ann.bankroll, 400);

  // Mixed healAll: 1 rested free Common ($0) + 1 fresh Rare ($100) + 1 fresh Common ($50) = $150.
  f.barn.penOf('ann', commonRested.id).faintedAt = f.clock.now - 2 * RECOVER_MS;
  f.barn.penOf('ann', rareFresh.id).faintedAt = f.clock.now - 10 * 60e3;
  f.barn.penOf('ann', commonFresh.id).faintedAt = f.clock.now - 5 * 60e3;
  f.barn.save();

  const view = f.barn.view('ann');
  const plan = healPlan(view);
  assert.equal(plan.free.length, 1);
  assert.equal(plan.paid.length, 2);
  assert.equal(plan.total, 150);
  const mixedAsk = greetingAll(plan).at(-1);
  assert.match(mixedAsk.en, /\$150 in all/);
  assert.doesNotMatch(mixedAsk.en, /2 ×/);

  const req = healAllRequest(plan, 'all');
  assert.equal(req.total, 150);
  const healed = f.barn.healAll('ann', req);
  assert.equal(healed.cost, 150);
  assert.equal(f.store.players.ann.bankroll, 250);
  assert.equal(f.store.players.ann.txns.at(-1).amount, -150);

  // Short-bankroll healPlan picks an affordable $50 Common even when a $100 Rare ahead of it is unaffordable.
  const bugs = [
    { id: 1, name: 'FreeBee', stage: 'creature', fainted: true, recoverMs: 0, healCost: 50 },
    { id: 2, name: 'PriceyRare', stage: 'creature', fainted: true, recoverMs: 900e3, healCost: 100, partner: true },
    { id: 3, name: 'CheapCommon', stage: 'creature', fainted: true, recoverMs: 600e3, healCost: 50 },
  ];
  const shortPlan = healPlan({ bankroll: 70, stable: { bugs } });
  assert.equal(shortPlan.total, 150);
  assert.deepEqual(shortPlan.afford.map((b) => b.id), [3]);
  assert.equal(shortPlan.affordCost, 50);
});

test('Rares eat 2x as fast: 2x Fed decay, faster stall recovery drop, 10.5d starvation, 7d feeder, and migration grace', (t) => {
  const f = makeEnv(t, { bankroll: 5000 });
  f.addPlayer('ann');
  const rare = f.catchAs('ann', 'pheropsophus');
  const common = f.catchAs('ann', 'lamprima');
  f.barn.penOf('ann', rare.id).stats.hunger = { v: 100, at: f.clock.now };
  f.barn.penOf('ann', rare.id).stats.mood = { v: 100, at: f.clock.now };
  f.barn.penOf('ann', common.id).stats.hunger = { v: 100, at: f.clock.now };
  f.barn.penOf('ann', common.id).stats.mood = { v: 100, at: f.clock.now };
  f.barn.save();

  // Compare both as partner over 25 hours: Rare loses 2x Fed, same Mood.
  f.clock.now += 25 * HOUR;
  const rareNeeds = f.barn.needs(f.barn.penOf('ann', rare.id), f.clock.now);
  assert.equal(Math.round(rareNeeds.hunger), 100 - RARE_HUNGER_MULT * DECAY_PER_HOUR.hunger * 25);
  assert.equal(Math.round(rareNeeds.mood), 100 - DECAY_PER_HOUR.mood * 25);

  f.barn.setPartner('ann', common.id);
  const startCommonAt = f.clock.now;
  f.barn.penOf('ann', common.id).stats.hunger = { v: 100, at: startCommonAt };
  f.barn.penOf('ann', common.id).stats.mood = { v: 100, at: startCommonAt };
  f.barn.save();
  f.clock.now += 25 * HOUR;
  const commonNeeds = f.barn.needs(f.barn.penOf('ann', common.id), f.clock.now);
  assert.equal(Math.round(commonNeeds.hunger), 100 - DECAY_PER_HOUR.hunger * 25);
  assert.equal(Math.round(commonNeeds.mood), 100 - DECAY_PER_HOUR.mood * 25);

  // Stall recovery segments use 2x hunger rate for stalled Rares.
  f.barn.setPartner('ann', common.id);
  const rarePen = f.barn.penOf('ann', rare.id);
  rarePen.stats.hunger = { v: 76, at: f.barn.own(rarePen, f.clock.now) }; // 6 Fed above 70: at 1.2/hr own-clock (= 0.24/hr wall in stall), drops to 70 in 25h
  const seg = f.barn.stallRecoverySegments(rarePen, f.clock.now, f.clock.now + 50 * HOUR);
  assert.ok(Math.abs(seg.fedMs - 25 * HOUR) < 1000, 'stalled Rare leaves >=70 Fed twice as fast');
  assert.ok(Math.abs(seg.baseMs - 25 * HOUR) < 1000);
  assert.equal(STALL_HEAL_PER_HOUR > 0 && STALL_HEAL_FED_MIN === 70, true);

  // Starvation clock for Rare partner: 10.5 days instead of 21 days (subject to 7d newborn grace).
  f.barn.setPartner('ann', rare.id);
  const r2 = f.barn.doc.pens.ann;
  r2.bornAt = f.clock.now - 30 * DAY;
  r2.fedAt = f.clock.now;
  delete r2.feederUntil;
  f.barn.save();
  f.clock.now += 3.5 * DAY;
  assert.equal(f.barn.starving(r2, f.clock.now), 1, 'hungry warning at 3.5 days');
  f.clock.now += 3.5 * DAY;
  assert.equal(f.barn.starving(r2, f.clock.now), 2, 'weak warning at 7 days');
  f.clock.now += 2 * DAY;
  assert.equal(f.barn.starving(r2, f.clock.now), 3, 'critical warning at 9 days');
  f.clock.now += 1.5 * DAY + 1000;
  assert.equal(f.barn.view('ann').pen.stage, 'dead', 'dies at 10.5 days unfed');

  // Automatic Feeder: 7 days for Rare vs 14 days for Common.
  const f2 = makeEnv(t, { bankroll: 5000 });
  const p2 = f2.addPlayer('bob');
  const bobRare = f2.catchAs('bob', 'arthropleura');
  const bobCommon = f2.catchAs('bob', 'lamprima');
  f2.shop.inv(p2.id).own.feeder = 2;
  f2.shop.use(p2, 'feeder', { bug: bobRare.id });
  assert.equal(f2.barn.penOf('bob', bobRare.id).feederUntil, f2.clock.now + 7 * DAY);
  f2.shop.use(p2, 'feeder', { bug: bobCommon.id });
  assert.equal(f2.barn.penOf('bob', bobCommon.id).feederUntil, f2.clock.now + 14 * DAY);

  // Migration grace: a legacy living Rare 12 days unfed must not die retroactively on boot.
  const f3 = makeEnv(t);
  f3.addPlayer('cy');
  const cyRare = f3.catchAs('cy', 'halobates');
  const savedNow = f3.clock.now;
  cyRare.pen.bornAt = savedNow - 30 * DAY;
  cyRare.pen.fedAt = savedNow - 12 * DAY;
  delete f3.barn.doc.rareAppetiteMigrated;
  f3.barn.save();
  const booted = new Barn({ store: new Store(f3.dir), accounts: new Accounts({ store: new Store(f3.dir), now: () => savedNow }), now: () => savedNow });
  assert.equal(booted.doc.pens.cy.stage, 'creature');
  assert.equal(booted.view('cy').pen.stage, 'creature');
  assert.ok(savedNow < booted.deathAt(booted.doc.pens.cy));
});

test('1 Rare per party: Barn mine party, setParty, setPartner, Grudge Match squadPens, PvP challengePicks, and ringModel', (t) => {
  const f = makeEnv(t);
  f.addPlayer('ann');
  f.addPlayer('bob');

  const r1 = f.catchAs('ann', 'pheropsophus');
  const r2 = f.catchAs('ann', 'halobates');
  const r3 = f.catchAs('ann', 'arthropleura');
  f.barn.doc.stalls.ann = 3;
  f.barn.save();

  // Only Rares owned -> graceful 1-bug mine party, never soft-locked.
  assert.deepEqual(f.barn.party('ann').map(idOf), [r1.id]);

  // Add a Common -> party fills [r1, c1], never pulling r2 or r3.
  const c1 = f.catchAs('ann', 'lamprima');
  const c2 = f.catchAs('ann', 'sagra');
  assert.deepEqual(f.barn.party('ann').map(idOf), [r1.id, c1.id, c2.id]);

  // setParty rejects a second Rare alongside a Rare partner or two Rare picks behind a Common partner.
  assert.throws(() => f.barn.setParty('ann', { bugs: [r2.id, c1.id] }), (e) => e.status === 409 && /one rare/i.test(e.message));
  f.barn.setPartner('ann', c1.id);
  assert.throws(() => f.barn.setParty('ann', { bugs: [r1.id, r2.id] }), (e) => e.status === 409 && /one rare/i.test(e.message));
  f.barn.setParty('ann', { bugs: [r1.id, c2.id] });
  assert.deepEqual(f.barn.view('ann').stable.partyPicks, [r1.id, c2.id]);

  // Promoting another Rare to partner strips any conflicting Rare from partyPicks.
  f.barn.setPartner('ann', r2.id);
  assert.deepEqual(f.barn.view('ann').stable.partyPicks, [c2.id]);
  assert.deepEqual(f.barn.party('ann').map(idOf), [r2.id, c2.id, c1.id]);

  // Leading with non-partner Rare never pulls partner Rare as reserve in partyFighters/squadFighters.
  const wildList = f.barn.partyFighters('ann', f.barn.penOf('ann', r1.id)).list;
  assert.equal(wildList[0].id, r1.id);
  assert.equal(wildList.filter((x) => isRarePlus(x.species)).length, 1);
  const sqList = f.barn.squadFighters('ann', f.barn.penOf('ann', r1.id)).list;
  assert.equal(sqList.filter((x) => isRarePlus(x.species)).length, 1);

  // Grudge Match squadPens & challengePlayer/acceptPlayerChallenge enforce max 1 Rare (including Legendary).
  const br1 = f.catchAs('bob', 'pheropsophus');
  const bc1 = f.catchAs('bob', 'lamprima');
  const ble = f.catchAs('bob', 'megachile');
  assert.throws(() => f.barn.challengePlayer('ann', { to: 'bob', bugs: [r1.id, r2.id], stake: 0 }), (e) => e.status === 409 && /one rare/i.test(e.message));
  f.barn.challengePlayer('ann', { to: 'bob', bugs: [r1.id, c1.id], stake: 0 });
  const callId = f.barn.view('bob').playerChallenges.incoming[0].id;
  assert.throws(() => f.barn.acceptPlayerChallenge('bob', callId, { bugs: [br1.id, ble.id] }), (e) => e.status === 409 && /one rare/i.test(e.message));
  f.barn.acceptPlayerChallenge('bob', callId, { bugs: [br1.id, bc1.id] });
  assert.equal(f.barn.bugs('ann').length >= 5, true);

  // Mine PvP challengePicks enforces max 1 Rare even if partyPicks were bypassed.
  f.barn.doc.parties.bob = [ble.id, bc1.id];
  f.barn.save();
  assert.deepEqual(f.pvp.challengeParty('bob').map(idOf), [br1.id, bc1.id]);

  // ringModel helpers: rivals counts at most 1 Rare; capSquadRares & squadBlocker block >1 Rare.
  const mockRoster = [
    { ownerId: 'bob', owner: 'Bob', species: 'pheropsophus', fights: true },
    { ownerId: 'bob', owner: 'Bob', species: 'halobates', fights: true },
    { ownerId: 'bob', owner: 'Bob', species: 'lamprima', fights: true },
  ];
  assert.deepEqual(rivals({ roster: mockRoster }, 'ann'), [{ id: 'bob', name: 'Bob', bugs: 2 }]);

  const rBug1 = { id: 1, stage: 'creature', arena: true, species: 'pheropsophus' };
  const rBug2 = { id: 2, stage: 'creature', arena: true, species: 'halobates' };
  const cBug = { id: 3, stage: 'creature', arena: true, species: 'lamprima' };
  assert.deepEqual(capSquadRares([rBug1, rBug2, cBug], 3).map((x) => x.id), [1, 3]);
  assert.match(squadBlocker({ b: { bankroll: 0, stable: { bugs: [rBug1, rBug2, cBug] } }, target: { id: 'bob' }, picked: [1, 2], stake: 0 }), /one rare/i);
  assert.match(squadBlocker({ b: { bankroll: 0, stable: { bugs: [rBug1, rBug2] } }, accepting: true, challenge: { bugs: [{}, {}] }, picked: [1], stake: 0 }), /common or uncommon/i);
});
