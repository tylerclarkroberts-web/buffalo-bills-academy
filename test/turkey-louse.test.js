import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines, TURKEY_LOUSE_ID, TURKEY_LOUSE_DATE, louseWildId, turkeyLouseGeneration } from '../server/mines.js';
import { Pvp } from '../server/pvp.js';
import { rawLevel, xpFor } from '../server/engine/creatures.js';
import { dailyLayout } from '../server/engine/daily-maze.js';
import { SHAFTS } from '../server/catalog/mine.js';
import { wildAt } from '../server/engine/wild-roam.js';
import { TURKEY_LOUSE_JAR_CHANCE } from '../server/engine/turkey-louse.js';
import { phoenixDate } from '../server/engine/event-theme.js';

const V = { rulesVersion: 2 };
const THANKS = TURKEY_LOUSE_DATE; // 2026-11-26
const THANKS_NOON = Date.parse('2026-11-26T12:00:00-07:00');
const AFTER = Date.parse('2026-11-27T08:00:00-07:00');

function fixture(t, { now = THANKS_NOON, jarInt, layout } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-louse-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now }, tick = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now: tick });
  const barn = new Barn({ store, accounts, now: tick, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0) });
  const shop = new Shop({ store, accounts, barn, now: tick });
  const mines = new Mines({
    store, accounts, barn, now: tick, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1,
    poolInt: () => 40000, wormInt: (n) => n - 1,
    layout: layout || ((at, shaft) => dailyLayout(phoenixDate(at), 3, shaft || SHAFTS[0])),
  });
  mines.owned = (id) => shop.doc.inv[id]?.own;
  const rolls = { jar: 0, pay: [] };
  const pvp = new Pvp({
    store, accounts, mines, shop, barn, avatars: null, now: tick,
    randInt: (n) => { rolls.pay.push(n); return n === 1000 ? 999 : 0; },
    jarInt: jarInt || ((n) => (rolls.jar = n, 0)),
  });
  const miner = (id) => {
    const player = store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 };
    accounts.ensure(player); player.bankroll = 2000; store.savePlayers();
    return player;
  };
  const ann = miner('ann');
  const partner = (level = 7) => {
    barn.layEgg('ann'); clock.now += 2000; barn.view('ann');
    barn.doc.pens.ann.xp = xpFor(level); barn.save();
  };
  return { clock, store, accounts, barn, shop, mines, pvp, miner, ann, partner, rolls };
}

test('a catch is atomic, respawns at once for everyone including the catcher, and one miner can catch several', (t) => {
  const f = fixture(t, { jarInt: () => 0 });
  const bob = f.miner('bob');
  f.partner(7);
  const a = f.mines.start(f.ann, V);
  const b = f.mines.start(bob, V);
  const first = a.wilds.find((w) => w.species === TURKEY_LOUSE_ID);
  assert.ok(first);
  assert.equal(first.id, louseWildId(THANKS, 1));
  assert.equal(b.wilds.find((w) => w.species === TURKEY_LOUSE_ID)?.id, first.id, 'the same living instance for every miner');
  assert.equal(turkeyLouseGeneration(f.barn.doc.wildCatches, THANKS), 1);

  const catchOne = (player, shiftId, wild) => {
    f.pvp.tick(player, { ...V, shiftId });
    Object.assign(f.pvp.presence.get(player.id), wildAt(wild, f.clock.now));
    f.pvp.meetWild(player, { shiftId, wildId: wild.id });
    const battle = f.pvp.battles.get(f.pvp.inBattle.get(player.id));
    assert.equal(f.pvp.jarOdds(battle).chance, TURKEY_LOUSE_JAR_CHANCE);
    assert.equal(f.pvp.jarOdds(battle).keeps, 9);
    battle.fight.S.hp[1] = 0; f.pvp.fights.finish(battle.fight, 0);
    f.shop.buy(player, 'jar');
    return f.pvp.jar(player, { battleId: battle.id });
  };

  assert.equal(catchOne(f.ann, a.shiftId, first).held, true);
  assert.equal(f.barn.wildCaught(first.id), true);
  assert.throws(() => f.barn.adopt(bob.id, { wildId: first.id, battleId: 'other-fight', species: TURKEY_LOUSE_ID, level: 9 }), (err) => err.status === 409);

  const nextAnn = f.mines.wildsFor(f.mines.doc.active.ann, 'ann').find((w) => w.species === TURKEY_LOUSE_ID);
  const nextBob = f.mines.wildsFor(f.mines.doc.active.bob, 'bob').find((w) => w.species === TURKEY_LOUSE_ID);
  assert.ok(nextAnn && nextBob, 'a new one is out immediately');
  assert.equal(nextAnn.id, louseWildId(THANKS, 2));
  assert.equal(nextBob.id, nextAnn.id, 'the catcher and everyone else see the same new instance');
  assert.notEqual(nextAnn.id, first.id);

  // The catcher can battle and jar another one today: active stalls keep one, and the spare goes to GFR Farms.
  const firstKeptId = f.barn.bugs('ann').find((p) => p.species === TURKEY_LOUSE_ID).bornAt;
  assert.equal(catchOne(f.ann, a.shiftId, nextAnn).held, true);
  const third = f.mines.wildsFor(f.mines.doc.active.ann, 'ann').find((w) => w.species === TURKEY_LOUSE_ID);
  assert.equal(third.id, louseWildId(THANKS, 3));
  const kept = f.barn.bugs('ann').filter((p) => p.species === TURKEY_LOUSE_ID);
  const farm = (f.barn.farmBugs?.('ann') || []).filter((p) => p.species === TURKEY_LOUSE_ID);
  assert.equal(kept.length, 1, 'active stalls keep at most one living copy per species');
  assert.equal(kept[0].bornAt, firstKeptId, 'original active stall copy remains');
  assert.equal(farm.length, 1, 'duplicate catch routes to GFR Farms as a spare');
  assert.notEqual(farm[0].bornAt, firstKeptId);
  assert.ok(kept.concat(farm).every((p) => p.xp === 2560 && rawLevel(p.xp) === 9));
});

test('it cannot be fought or jarred after Thanksgiving, but a caught one stays owned', (t) => {
  const f = fixture(t, { jarInt: () => 0 });
  f.partner(7);
  const s = f.mines.start(f.ann, V);
  const him = s.wilds.find((w) => w.species === TURKEY_LOUSE_ID);
  assert.ok(him);
  f.pvp.tick(f.ann, { ...V, shiftId: s.shiftId });
  Object.assign(f.pvp.presence.get('ann'), wildAt(him, f.clock.now));
  f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: him.id });
  const battle = f.pvp.battles.get(f.pvp.inBattle.get('ann'));
  battle.fight.S.hp[1] = 0; f.pvp.fights.finish(battle.fight, 0);
  f.shop.buy(f.ann, 'jar');
  // The date rolls over before the throw: it slips away, and nothing is adopted.
  f.clock.now = AFTER;
  assert.throws(() => f.pvp.jar(f.ann, { battleId: battle.id }), (err) => /Thanksgiving is over/.test(err.message) && err.status === 409);
  assert.equal(f.barn.ownerHolds('ann', TURKEY_LOUSE_ID), false);

  // A specimen already in the barn is kept after the window.
  const kept = f.barn.adopt('ann', { wildId: 'keepsake-louse', battleId: 'old-catch', species: TURKEY_LOUSE_ID, level: 9 });
  assert.equal(kept.xp, 2560);
  assert.equal(f.barn.ownerHolds('ann', TURKEY_LOUSE_ID), true);
  const leftover = f.mines.wildsFor(f.mines.doc.active.ann, 'ann');
  assert.equal(leftover.some((w) => w.species === TURKEY_LOUSE_ID && !w.force), false);
});
