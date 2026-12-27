import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Foreman } from '../server/foreman.js';
import { Mines } from '../server/mines.js';
import { createApp } from '../server/app.js';
import { Bunkmanji } from '../server/bunkmanji.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { newWorld, World } from '../server/valley/world.js';
import { blocked, inCamp } from '../server/valley/land.js';
import {
  BOARD_GOAL, BOARD_PATIENCE, CURSE_GUARDS, DIG_REACH_13, DRUM_RANGE, HAZARDS, HAZARD_KINDS, HIT_GAP_MS, RESCUE_HP, SPACES, STRIKE_MS, TILE,
  applyRoll, bunkmanjiDrumGain, bunkmanjiSpot13, bunkmanjiSpot7, curseBlocked, curseDamage, curseDelayMs, newBoard, nextHazard,
} from '../server/engine/bunkmanji.js';

const version = { rulesVersion: 2 };
const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bunk-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const status = (code) => (e) => e.status === code;

test('drums are silent past 20 m and only ever grow louder on the way in', () => {
  assert.equal(DRUM_RANGE, 20);
  for (const d of [20, 20.01, 50, 1e6, NaN, Infinity]) assert.equal(bunkmanjiDrumGain(d), 0);
  let last = 0;
  for (let d = 19.9; d >= 0; d -= 0.1) { const g = bunkmanjiDrumGain(d); assert.ok(g >= last && g <= 1, `at ${d}`); last = g; }
  assert.equal(bunkmanjiDrumGain(0), 1);
  assert.ok(bunkmanjiDrumGain(19) > 0 && bunkmanjiDrumGain(19) < 0.02);
});

test('the board: moves, the stolen die, the exact finish and the patience rule', () => {
  let b = applyRoll(newBoard(), [1, 2]); // quicksand
  assert.equal(b.pos, 1); assert.equal(b.log[0].landed, 3);
  b = applyRoll(newBoard(), [3, 4]); // monkey business
  assert.equal(b.pos, 7); assert.equal(b.stolen, true);
  b = applyRoll(b, [5, 6]);
  assert.deepEqual(b.log.at(-1).dice, [5]); assert.equal(b.stolen, false);
  const near = { ...newBoard(), pos: 14 };
  assert.equal(applyRoll(near, [1, 1]).status, 'center');
  const bounced = applyRoll(near, [3, 3]);
  assert.equal(bounced.status, 'playing'); assert.ok(bounced.pos < BOARD_GOAL); assert.equal(bounced.log.at(-1).bounced, true);
  assert.equal(applyRoll({ ...near, turns: BOARD_PATIENCE }, [6, 6]).status, 'center');
  assert.equal(SPACES.length, BOARD_GOAL - 1);
});

test('every game ends: any run of dice reaches the centre', () => {
  let seed = 7; const die = () => 1 + ((seed = (seed * 48271) % 2147483647) % 6);
  for (let game = 0; game < 500; game++) {
    let b = newBoard(), turns = 0;
    while (b.status === 'playing' && turns < 60) { b = applyRoll(b, [die(), die()]); turns++; }
    assert.equal(b.status, 'center', `game ${game}`);
  }
});

test('found is idempotent; the board is 404 until then; finishing lifts the curse', (t) => {
  const store = new Store(temp(t));
  let now = 1000;
  const b = new Bunkmanji({ store, now: () => now, randInt: () => 0 });
  for (const f of ['state', 'roll', 'finish']) assert.throws(() => b[f]('a'), status(404));
  assert.deepEqual(b.view('a'), { found: false, completed: false, cursed: false, pos: 0, goal: BOARD_GOAL });
  b.discover('a', '7');
  assert.throws(() => b.finish('a'), status(409));
  b.roll('a');
  now = 2000;
  b.discover('a', '13');
  assert.equal(b.record('a').foundAt, 1000);
  assert.equal(b.record('a').foundShaft, '7');
  assert.equal(b.record('a').board.turns, 1, 'finding it again does not restart the board');
  for (let i = 0; i < 80 && b.record('a').board.status === 'playing'; i++) b.roll('a');
  assert.throws(() => b.roll('a'), status(409));
  assert.equal(b.view('a').cursed, true, 'still cursed until it is shouted');
  b.finish('a');
  assert.deepEqual([b.view('a').completed, b.view('a').cursed, b.record('a').completedAt], [true, false, 2000]);
  b.finish('a');
  assert.throws(() => b.roll('a'), status(409));
  assert.equal(new Bunkmanji({ store: new Store(store.dir), now: () => now }).view('a').completed, true, 'saved');
});

test('the curse: all five hazards, paced, damaging, and held off by every guard', () => {
  assert.deepEqual([...HAZARD_KINDS].sort(), ['crazy_hunter', 'lion', 'mine_flood', 'monkeys_cop_car', 'stampede']);
  for (const seed of [1, 99, 123456]) {
    let last = null;
    for (let round = 0; round < 6; round++) {
      const kinds = Array.from({ length: 5 }, (_, i) => nextHazard(round * 5 + i, seed));
      assert.equal(new Set(kinds).size, 5);
      for (const k of kinds) { assert.notEqual(k, last); last = k; }
    }
  }
  assert.ok(curseDelayMs(0) >= 14000 && curseDelayMs(0) <= 22000);
  for (let n = 1; n < 20; n++) assert.ok(curseDelayMs(n) >= 45000 && curseDelayMs(n) <= 75000 && curseDelayMs(n) > HIT_GAP_MS);
  assert.equal(curseBlocked({}), false);
  for (const g of ['battle', 'moria', 'hall', 'chase', 'horror', 'bonding', 'menu']) assert.ok(CURSE_GUARDS.includes(g));
  for (const g of CURSE_GUARDS) assert.equal(curseBlocked({ [g]: true }), true, g);
  for (const kind of HAZARD_KINDS) {
    const { damage } = HAZARDS[kind];
    assert.ok(damage > 0 && HAZARDS[kind].rescue);
    assert.equal(curseDamage(100, kind, false).hpAfter, 100 - damage);
    assert.equal(curseDamage(100, kind, true).hpAfter, 100 - damage + RESCUE_HP);
    assert.ok(curseDamage(10, kind, true).hpAfter >= 1, 'a bug never lets one hit black you out');
    assert.equal(curseDamage(10, kind, false).hpAfter, 0);
    assert.ok(curseDamage(12, kind, true).hpAfter <= 12, 'a rescue never heals past where you were');
  }
});

function mine(t) {
  const dir = temp(t), clock = { now: 1_800_000_000_000 };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const foreman = new Foreman({ store, accounts, now: () => clock.now, randInt: () => 0 });
  const mines = new Mines({ store, accounts, foreman, now: () => clock.now, randInt: () => 0, scareInt: (n) => n - 1, poolInt: () => 30000, vein: () => ({ cells: 7 }) });
  mines.bunkmanji = new Bunkmanji({ store, now: () => clock.now });
  const player = (store.players.miner = { id: 'miner', name: 'Miner' });
  accounts.ensure(player);
  const shift = mines.start(player, version);
  const cur = () => mines.current(player, shift.shiftId);
  const spot = bunkmanjiSpot7(shiftMaze(cur()), [...(cur().pools || []), cur().purplePool]);
  const hit = (eventId, kind = 'lion') => mines.bunkmanjiHit(player, { shiftId: shift.shiftId, eventId, kind });
  const find = (at = spot) => mines.bunkmanjiFound(player, { shiftId: shift.shiftId, x: at.x, y: at.y });
  return { clock, mines, player, shift, cur, spot, hit, find };
}

test('Shaft 7: the same plain face every time, away from the lift and the pools', (t) => {
  for (let i = 0; i < 12; i++) {
    const f = mine(t);
    const maze = shiftMaze(f.cur()), pools = [...(f.cur().pools || []), f.cur().purplePool].filter(Boolean);
    const spot = bunkmanjiSpot7(maze, pools);
    assert.deepEqual(spot, bunkmanjiSpot7(shiftMaze(structuredClone(f.cur())), pools));
    assert.equal(maze.grid[spot.y][spot.x], 0);
    assert.equal(maze.grid[spot.y + spot.dy][spot.x + spot.dx], 1, 'it is buried in rock');
    const start = maze.start || { x: 1, y: 1 };
    assert.ok(Math.abs(spot.x - start.x) + Math.abs(spot.y - start.y) >= 3, 'not at the lift');
    for (const p of pools) assert.ok(Math.abs(spot.x - p.x) + Math.abs(spot.y - p.y) >= 1, 'not in a pool');
    assert.equal(spot.wx, (spot.x + spot.dx / 2) * TILE);
    assert.equal(bunkmanjiSpot7({ ...maze, training: true }, pools), null);
  }
});

test('Shaft 7: found needs the right wall; hits are server-priced, once each, and settle at zero', (t) => {
  const f = mine(t);
  assert.throws(() => f.hit('e0'), status(409), 'no curse before the find');
  assert.throws(() => f.find({ x: f.spot.x + 5, y: f.spot.y }), status(409));
  assert.equal(f.find().bunkmanji.cursed, true);
  assert.equal(f.find({ x: 0, y: 0 }).bunkmanji.found, true, 'idempotent');
  assert.throws(() => f.hit('e1', 'bogus'), status(400));
  const first = f.hit('e1');
  assert.equal(first.hp, 100 - HAZARDS.lion.damage);
  assert.equal(first.bunkmanjiHit.rescued, false);
  assert.equal(f.hit('e1').bunkmanjiHit.repeat, true);
  assert.equal(f.cur().hp, first.hp, 'a repeat does no damage');
  assert.throws(() => f.hit('e2'), status(429));
  f.clock.now += HIT_GAP_MS;
  f.hit('e2');
  f.clock.now += HIT_GAP_MS;
  const last = f.hit('e3');
  assert.equal(last.bunkmanjiHit.hpAfter, 0);
  assert.equal(f.mines.doc.active.miner, undefined, 'blacked out: the shift is settled');
  assert.doesNotThrow(() => f.hit('e3'), 'the retry of the last hit gets the receipt');
});

test('Shaft 7: a healthy bug saves you, and a finished game ends the hauntings', (t) => {
  const f = mine(t);
  f.mines.guideBug = () => ({ fainted: false, held: false });
  f.find();
  const r = f.hit('e1', 'monkeys_cop_car');
  assert.equal(r.bunkmanjiHit.rescued, true);
  assert.equal(f.cur().hp, 100 - HAZARDS.monkeys_cop_car.damage + RESCUE_HP);
  const rec = f.mines.bunkmanji.record('miner');
  f.mines.bunkmanji.save('miner', { ...rec, completedAt: f.clock.now });
  f.clock.now += HIT_GAP_MS;
  assert.throws(() => f.hit('e2'), status(409));
});

function valley(t) {
  let now = 2400 * 1e6 + 1200000;
  const w = new World(newWorld(now), () => now, () => 'OK');
  w.bunkmanji = new Bunkmanji({ store: new Store(temp(t)), now: () => now });
  const join = (id) => w.connect(id, id, { species: 'lamprima', level: 8, evo: 0, bornAt: 1 });
  const p = join('a');
  const step = () => { now += 50; w.step(); };
  step();
  const at = (x, z) => { Object.assign(p, { x, z, safe: inCamp({ x, z }) }); Object.assign(p.partner, { x: x + 1, z }); };
  return { w, p, at, step };
}

test('Shaft 13: the outcrop is solid, outside camp, and only a digger at its face finds it', (t) => {
  const { w, p, at } = valley(t);
  const spot = bunkmanjiSpot13();
  assert.deepEqual(spot, bunkmanjiSpot13());
  assert.equal(inCamp(spot), false); assert.equal(inCamp(spot.face), false);
  assert.ok(blocked(spot.x, spot.z));
  assert.equal(blocked(spot.face.x, spot.face.z), false);
  w.action(p, { act: 'bunkmanjiDig' });
  assert.equal(w.bunkmanji.view('a').found, false, 'not from camp');
  at(spot.face.x + DIG_REACH_13 + 2, spot.face.z);
  w.action(p, { act: 'bunkmanjiDig' });
  assert.equal(w.bunkmanji.view('a').found, false, 'not from a distance');
  at(spot.face.x, spot.face.z);
  w.action(p, { act: 'bunkmanjiDig' });
  w.action(p, { act: 'bunkmanjiDig' });
  assert.equal(w.bunkmanji.view('a').cursed, true);
  assert.equal(w.bunkmanji.record('a').foundShaft, '13');
});

test('Shaft 13: the server runs the curse, the bug softens it, guards stop it, finishing ends it', (t) => {
  const { w, p, at } = valley(t);
  at(-80, 0);
  w.bunkmanji.discover('a', '13');
  const guards = w.bunkmanjiGuards(p);
  for (const k of Object.keys(guards)) assert.ok(CURSE_GUARDS.includes(k), k);
  w.action(p, { act: 'bunkmanjiHold' });
  assert.equal(w.bunkmanjiGuards(p).menu, true);
  at(0, 0);
  assert.equal(curseBlocked(w.bunkmanjiGuards(p)), true, 'camp is safe');
  at(-80, 0);

  w.bunkmanjiGuards = () => ({});
  const kinds = [];
  const haunt = () => {
    p.hp = 100;
    w.bunkmanjiStep(p);
    w.t = Math.max(w.t, p.bunk.nextAt);
    w.bunkmanjiStep(p);
    const event = p.bunk.event;
    assert.ok(event);
    assert.equal(p.hp, 100, 'warned before it lands');
    w.t = event.hitAt;
    w.bunkmanjiStep(p);
    w.bunkmanjiStep(p);
    kinds.push(event.kind);
    const { result } = event;
    w.t += 20; w.bunkmanjiStep(p);
    assert.equal(p.bunk.event, undefined);
    return result;
  };
  for (let i = 0; i < 5; i++) {
    const r = haunt();
    assert.equal(r.rescued, true);
    assert.equal(p.hp, 100 - HAZARDS[r.kind].damage + RESCUE_HP);
  }
  assert.equal(new Set(kinds).size, 5);
  p.partner.hp = 0;
  const solo = haunt();
  assert.equal(solo.rescued, false);
  assert.equal(p.hp, 100 - HAZARDS[solo.kind].damage);

  w.t = p.bunk.nextAt; w.bunkmanjiStep(p);
  assert.ok(p.bunk.event);
  w.bunkmanjiGuards = () => ({ battle: true });
  w.bunkmanjiStep(p);
  assert.equal(p.bunk.event, undefined, 'a fight calls it off before it lands');
  w.t += 500; w.bunkmanjiStep(p);
  assert.equal(p.bunk.event, undefined);

  w.bunkmanji.save('a', { ...w.bunkmanji.record('a'), completedAt: 1 });
  w.bunkmanjiStep(p);
  assert.equal(p.bunk, undefined);
});

test('Shaft 13: a solo miner at low health is rescued to camp', (t) => {
  const { w, p, at } = valley(t);
  at(-80, 0);
  w.bunkmanji.discover('a', '13');
  w.bunkmanjiGuards = () => ({});
  p.partner.hp = 0;
  p.hp = 5;
  p.bunk = { n: 0, nextAt: w.t };
  w.bunkmanjiStep(p);
  w.t += STRIKE_MS / 1000;
  w.bunkmanjiStep(p);
  assert.equal(w.doc.rescues.a.cause, 'bunkmanji');
});

test('the API: hidden until found, then /me and the board', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bunk-api-'));
  const app = createApp({ dataDir: dir, devLogin: true, env: { MINE_TRAINING: '0' } });
  const server = await new Promise((resolve) => { const s = app.app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { app.shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve)); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const call = async (url, body) => {
    const r = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    return { status: r.status, headers: r.headers, body: await r.json() };
  };
  assert.equal((await call('/api/bunkmanji/state')).status, 401);
  cookie = (await call('/auth/dev', { name: 'Digger', email: 'bunk@example.test' })).headers.get('set-cookie').split(';')[0];
  assert.equal((await call('/api/me')).body.bunkmanji, undefined);
  assert.equal((await call('/api/bunkmanji/state')).status, 404);
  assert.equal((await call('/api/bunkmanji/roll', {})).status, 404);
  assert.equal((await call('/api/bunkmanji/finish', {})).status, 404);
  const s = (await call('/api/mines/start', version)).body;
  const spot = bunkmanjiSpot7(shiftMaze(s), [...(s.pools || []), s.purplePool]);
  const found = await call('/api/mines/bunkmanji/found', { shiftId: s.shiftId, x: spot.x, y: spot.y });
  assert.equal(found.status, 200, JSON.stringify(found.body));
  assert.equal((await call('/api/me')).body.bunkmanji.cursed, true);
  const state = await call('/api/bunkmanji/state');
  assert.equal(state.body.spaces.length, BOARD_GOAL - 1);
  assert.equal((await call('/api/bunkmanji/roll', { dice: [6, 6] })).body.board.turns, 1);
  assert.equal((await call('/api/bunkmanji/finish', {})).status, 409);
});
