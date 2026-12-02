// Tyler's mine changes: a new set of wild bugs every 6 hours, a fight's damage stays on the bug, heal items from the
// General Store (usable in the barn and mid-shift), and a fainted guide is no help down the mine until it is healed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, healthOf } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines, wildWindow, WILD_WINDOW_HOURS, STICK_ID, stickToday } from '../server/mines.js';
import { wildAt } from '../server/engine/wild-roam.js';
import { Pvp, PVP } from '../server/pvp.js';
import { ITEM } from '../server/catalog/index.js';
import { HEAL_ITEMS } from '../server/catalog/bug.js';
import { dailyLayout } from '../server/engine/daily-maze.js';
import { BugGuide } from '../client/src/mines/bugGuide.js';

const V = { rulesVersion: 2 };
// Denver is UTC-7 in November: its windows start at 07:00, 13:00, 19:00 and 01:00 UTC.
const AT = { w0: '2026-11-16T08:00:00Z', w1: '2026-11-16T14:00:00Z', w2: '2026-11-16T20:00:00Z', w3: '2026-11-17T02:00:00Z' };

function fixture(t, at = AT.w2) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-mine-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse(at) }, now = () => clock.now, f = { clock };
  f.store = new Store(dir); f.accounts = new Accounts({ store: f.store, now });
  f.barn = new Barn({ store: f.store, accounts: f.accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0), evoInt: (n) => n - 1 }); // evoInt: no purple acid, so the bug never goes home sick
  f.shop = new Shop({ store: f.store, accounts: f.accounts, barn: f.barn, now });
  f.mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  f.mines.owned = (id) => f.shop.doc.inv[id]?.own;
  f.pvp = new Pvp({ store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn, avatars: null, now, randInt: () => 0 });
  f.miner = (id) => {
    const player = f.store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 };
    f.accounts.ensure(player); player.bankroll = 1000; f.store.savePlayers();
    return player;
  };
  f.ann = f.miner('ann');
  f.partner = (level = 10, id = 'ann') => { f.barn.layEgg(id); clock.now += 2000; f.barn.view(id); f.barn.doc.pens[id].xp = 40 * (level - 1) ** 2; f.barn.save(); };
  f.meet = (s, wild = s.wilds[0], player = f.ann) => {
    f.pvp.tick(player, { ...V, shiftId: s.shiftId });
    Object.assign(f.pvp.presence.get(player.id), wildAt(wild, clock.now));
    f.pvp.meetWild(player, { shiftId: s.shiftId, wildId: wild.id });
    return f.pvp.battles.get(f.pvp.inBattle.get(player.id));
  };
  /** The fight ends with ann's bug on `hp` and the wild one knocked out (or ann's down, with hp 0). */
  f.end = (battle, hp) => { battle.fight.S.hp[0] = hp; if (hp > 0) battle.fight.S.hp[1] = 0; f.pvp.fights.finish(battle.fight, hp > 0 ? 0 : 1); };
  f.lastTxn = (p = f.ann) => f.store.players[p.id].txns.at(-1);
  return f;
}
const who = (wilds) => wilds.filter((w) => !w.id.startsWith('legend:') && !w.id.startsWith('steeze:')).map(({ id, species, level }) => ({ id, species, level }));

// ---- 1. a new set of wild bugs every 6 hours ----

test('the wild roster rolls every 6 hours of the Mountain-time mine day, the same for everyone in a window', t => {
  assert.equal(WILD_WINDOW_HOURS, 6);
  assert.deepEqual(Object.values(AT).map((at) => wildWindow(Date.parse(at))), [0, 1, 2, 3]);
  const f = fixture(t, AT.w0), rosters = {};
  for (const [k, at] of Object.entries(AT)) {
    f.clock.now = Date.parse(at);
    const a = f.mines.start(f.miner(`a-${k}`), V), b = f.mines.start(f.miner(`b-${k}`), V);
    assert.equal(a.day, '2026-11-16', 'all four windows are the same mine day');
    assert.deepEqual(who(b.wilds), who(a.wilds), `${k}: two miners see the same bugs`);
    rosters[k] = who(a.wilds);
  }
  assert.ok(rosters.w0.every((w) => /^2026-11-16:\d+$/.test(w.id)), 'window 0 keeps the old daily ids');
  for (const k of ['w1', 'w2', 'w3']) {
    assert.ok(rosters[k].every((w) => w.id.includes(`:w${k[1]}`)), `${k} has ids of its own, so a catch earlier today does not empty it`);
    assert.notDeepEqual(rosters[k].map((w) => w.species), rosters.w0.map((w) => w.species), `${k} is a fresh roll`);
  }
});

test('a shift keeps the wild bugs of the window it clocked in under, even past the 6-hour mark', t => {
  const f = fixture(t, '2026-11-16T12:50:00Z'); // ten minutes before window 1
  const s = f.mines.start(f.ann, V);
  f.clock.now = Date.parse('2026-11-16T13:10:00Z');
  assert.deepEqual(who(f.mines.stateFor(f.ann).wilds), who(s.wilds));
  assert.equal(f.mines.doc.active.ann.wildWindow, 0);
});

test('the stick insect, legendaries and STEEZE stay on their day: the same id in every window', t => {
  let day = null;
  for (let d = 0; d < 120 && !day; d++) { const iso = new Date(Date.UTC(2026, 10, 1 + d)).toISOString().slice(0, 10); if (stickToday(iso, dailyLayout(iso).tier)) day = iso; }
  assert.ok(day, 'a stick-insect day exists');
  const f = fixture(t, `${day}T08:00:00Z`), ids = [];
  for (const [k, hour] of [['w0', '08'], ['w1', '14'], ['w2', '20']]) {
    f.clock.now = Date.parse(`${day}T${hour}:00:00Z`);
    const s = f.mines.start(f.miner(`s-${k}`), V);
    const stick = s.wilds.find((w) => w.species === STICK_ID);
    assert.ok(stick, `${k}: the stick insect is down there`);
    ids.push(stick.id);
  }
  assert.deepEqual(new Set(ids), new Set([`legend:${STICK_ID}:${day}`]));
});

// ---- 2. a fight's damage stays on the bug ----

test('winning a wild fight leaves the bug on the health it finished with, into the next fight and the next shift; nothing regenerates', t => {
  const f = fixture(t); f.partner(10);
  const s = f.mines.start(f.ann, V);
  const first = f.meet(s), max = first.fight.S.maxHp[0];
  f.end(first, Math.floor(max / 2));
  const pct = Math.round((100 * Math.floor(max / 2)) / max);
  assert.equal(first.over.winner, 'a');
  assert.equal(f.barn.view('ann').pen.health, pct, 'won, and still hurt');
  assert.equal(f.mines.stateFor(f.ann).bug.hp, Math.ceil((max * pct) / 100), 'the mine HUD shows it');
  f.clock.now += PVP.keepOverMs + 1; f.pvp.sweep(); // the knocked-out one wakes and goes
  const second = f.meet(s, s.wilds[1]);
  assert.equal(second.fight.S.startHp[0], Math.ceil((second.fight.S.maxHp[0] * pct) / 100), 'the next fight starts where the last one ended');
  f.end(second, 1);
  assert.equal(f.barn.view('ann').pen.health, 1);
  f.clock.now += 12 * 3600e3; // half a day later, a new shift: still hurt
  assert.equal(healthOf(f.barn.doc.pens.ann), 1, 'no passive regen');
  const next = f.mines.start(f.ann, { ...V, afterShiftId: s.shiftId });
  const shift = next.shiftId ? next : f.mines.start(f.ann, { ...V, afterShiftId: s.shiftId });
  assert.equal(shift.bug.health, 1, 'it clocks in on what it had left');
  const healed = f.barn.heal('ann', { mode: 'heal' });
  assert.deepEqual([healed.healed, healed.cost, healed.pen.health], [true, 0, 100], 'the Bug Center patches a hurt standing bug up free');
});

// ---- 3. heal items from the General Store ----

test('heal items: a small tiered set, sold through the ledger, used in the barn on any bug; no revives, no waste', t => {
  const f = fixture(t); f.partner(10);
  assert.deepEqual(HEAL_ITEMS.map(([id, , price, , hp]) => [`heal-${id}`, price, hp]), [['heal-jerky', 10, 25], ['heal-juice', 25, 60], ['heal-tonic', 40, 100]]);
  for (const [id] of HEAL_ITEMS) assert.equal(ITEM[`heal-${id}`].use, 'heal');
  const shelf = f.shop.view(f.ann).items.map((x) => x.id);
  assert.ok(['heal-jerky', 'heal-juice', 'heal-tonic'].every((id) => shelf.includes(id)), 'on the shelf once the egg has hatched');
  f.shop.buy(f.ann, 'heal-jerky'); f.shop.buy(f.ann, 'heal-jerky'); f.shop.buy(f.ann, 'heal-tonic');
  const txn = f.lastTxn();
  assert.deepEqual([txn.type, txn.amount, txn.note], ['shop', -40, "General Store: Nurse Hikari's Tonic"]);
  assert.equal(f.store.players.ann.bankroll, 1000 - 10 - 10 - 40);
  assert.equal(txn.balance, f.store.players.ann.bankroll, 'last_bal is the bankroll');
  assert.throws(() => f.shop.use(f.ann, 'heal-jerky'), /already at full health/);
  assert.equal(f.shop.inv('ann').own['heal-jerky'], 2, 'refused: nothing spent');
  f.barn.doc.pens.ann.healthLeft = 30; f.barn.save();
  const r = f.shop.use(f.ann, 'heal-jerky', { bug: f.barn.view('ann').pen.id });
  assert.deepEqual([r.healed.before, r.healed.health, r.own['heal-jerky']], [30, 55, 1]);
  assert.equal(f.store.players.ann.bankroll, 1000 - 60, 'using one costs nothing more');
  const big = f.shop.use(f.ann, 'heal-tonic');
  assert.deepEqual([big.healed.health, big.healed.hp, big.healed.maxHp], [100, big.healed.maxHp, big.healed.maxHp]);
  assert.equal(f.barn.doc.pens.ann.healthLeft, undefined, 'full is no saved damage at all');
  f.barn.doc.pens.ann.faintedAt = f.clock.now; f.barn.save();
  assert.throws(() => f.shop.use(f.ann, 'heal-jerky'), /Only the Bug Center can wake it/);
  assert.equal(f.shop.inv('ann').own['heal-jerky'], 1);
});

test('the old saved `health` some bugs still carry is ignored: nobody wakes up hurt after the deploy', () => {
  assert.equal(healthOf({ stage: 'creature', health: 30 }), 100);
  assert.equal(healthOf({ stage: 'creature', healthLeft: 30 }), 30);
  assert.equal(healthOf({ stage: 'creature', healthLeft: 30, faintedAt: 1 }), 0);
});

test('mid-shift: a heal item goes on the guide from the mine, and the HUD gets its new HP; not mid-fight', t => {
  const f = fixture(t); f.partner(10);
  f.shop.buy(f.ann, 'heal-juice'); f.shop.buy(f.ann, 'heal-juice');
  const s = f.mines.start(f.ann, V);
  const battle = f.meet(s);
  assert.throws(() => f.shop.use(f.ann, 'heal-juice'), /Not mid-fight/);
  f.end(battle, Math.ceil(battle.fight.S.maxHp[0] / 4));
  const before = f.mines.stateFor(f.ann).bug;
  assert.ok(before.health < 30);
  const r = f.shop.use(f.ann, 'heal-juice'); // the HUD sends no bug: the partner, which is the guide
  assert.equal(r.healed.health, before.health + 60);
  assert.equal(f.mines.stateFor(f.ann).bug.hp, r.healed.hp);
  assert.equal(f.pvp.tick(f.ann, { ...V, shiftId: s.shiftId }).bugHp.hp, r.healed.hp, 'the poll carries it too');
  assert.equal(f.lastTxn().amount, -25);
});

// ---- 4. a fainted guide is no help ----

test('a guide knocked out mid-shift stops helping: no bug, no mech part, no Heeshee bait; the poll and the HUD say so', t => {
  const f = fixture(t); f.partner(10);
  const s = f.mines.start(f.ann, V);
  assert.ok(s.bug && !s.bugFainted);
  // pretend it came down wearing the lamp (a mech part): the peek works while it stands
  const cur = f.mines.doc.active.ann; f.mines.commit('ann', { ...cur, part: 'lamp' });
  assert.ok(f.mines.stateFor(f.ann).peek != null && f.mines.stateFor(f.ann).part === 'lamp');
  f.end(f.meet(s), 0);
  assert.equal(f.barn.view('ann').pen.fainted, true);
  const view = f.mines.stateFor(f.ann);
  assert.equal(view.bug, undefined);
  assert.equal(view.bugFainted.name, f.barn.doc.pens.ann.name);
  assert.equal(view.part, undefined); assert.equal(view.peek, undefined, 'the lamp went down with it');
  assert.equal(f.mines.livePart(f.mines.doc.active.ann, 'ann'), null);
  assert.equal(f.mines.livingGuide('ann'), false, 'nothing for the Heeshee to take');
  assert.equal(f.pvp.tick(f.ann, { ...V, shiftId: s.shiftId }).bugFainted, true);
  // healed at the Bug Center, it helps again
  f.clock.now += 3600e3 + 1; f.barn.heal('ann', { mode: 'heal' });
  f.clock.now = Date.parse(AT.w2) + 60e3;
  assert.equal(f.mines.livePart(f.mines.doc.active.ann, 'ann'), 'lamp');
});

test('fainted at clock-in: the shift says so and brings no guide', t => {
  const f = fixture(t); f.partner(10);
  f.barn.doc.pens.ann.faintedAt = f.clock.now; f.barn.save();
  const s = f.mines.start(f.ann, V);
  assert.equal(s.bug, undefined); assert.ok(s.bugFainted);
});

test('the page\'s guide drops out of the tunnels when it faints and takes no orders', () => {
  const grid = [[1, 1, 1, 1], [1, 0, 0, 1], [1, 1, 1, 1]];
  const g = new BugGuide({ grid, pool: { x: 2, y: 1 }, start: { x: 1, y: 1 } }, { armed: true, bug: { species: 'manticora', name: 'Sagra' } });
  g.update(0.1, { t: 0, x: 1, z: 1, yaw: 0, elapsedMs: 10 });
  assert.equal(g.present, true);
  assert.equal(g.faint(), true);
  assert.equal(g.present, false);
  assert.equal(g.order('come'), false);
  g.update(0.1, { t: 0.1, x: 1, z: 1, yaw: 0, elapsedMs: 200 });
  assert.equal(g.state, 'fainted');
});
