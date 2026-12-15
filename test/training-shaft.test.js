// The training shaft: a new miner's first ten clock-ins, in a private tunnel that gets a little longer each time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Foreman } from '../server/foreman.js';
import { Mines, MAX_SHIFT_MS, trainingOutcome } from '../server/mines.js';
import { createApp } from '../server/app.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { eggSpot } from '../server/engine/maze.js';
import { TRAINING_TRIPS, trainingTier, trainingMaze, trainingTurns, trainingTripOf } from '../server/engine/training-shaft.js';

const version = { rulesVersion: 2 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function fixture(t, { training = true, randInt = () => 0, player = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-training-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const f = { dir, clock, granted: 0 };
  const shop = { grantItem: () => { f.granted++; return 1; } };
  f.reload = () => {
    f.store = new Store(dir);
    f.accounts = new Accounts({ store: f.store, now: () => clock.now });
    f.foreman = new Foreman({ store: f.store, accounts: f.accounts, now: () => clock.now, randInt: () => 0 });
    f.mines = new Mines({ store: f.store, accounts: f.accounts, foreman: f.foreman, now: () => clock.now, shop,
      randInt, scareInt: (n) => 0, poolInt: () => 30000, tamperInt: () => 0, training });
    f.player = f.store.players.miner;
  };
  f.reload();
  f.player = f.store.players.miner = { id: 'miner', name: 'Miner', ...(player || {}) };
  f.accounts.ensure(f.player);
  f.store.savePlayers();
  f.start = (extra) => f.mines.start(f.player, { ...version, ...extra });
  f.probe = (s) => f.mines.probe(f.player, s.shiftId, { ...version, poolId: s.currentPoolId });
  f.pulse = (s, action, elapsed = 0) => { clock.now += elapsed; return f.mines.extract(f.player, s.shiftId, { ...version, poolId: s.currentPoolId, action }); };
  /** Walk to the pool, hold Mine until the bucket settles itself, and come back up. */
  f.run = (extra) => {
    const s = f.start({ ...(f.last ? { afterShiftId: f.last } : {}), ...extra });
    f.last = s.shiftId;
    const at = f.probe(s);
    let r = f.pulse(at, 'start');
    for (let i = 0; i < 200 && !r.result; i++) r = f.pulse(at, 'continue', 500);
    clock.now += 1000;
    return { shift: s, probed: at, done: r };
  };
  return f;
}

test('each clock-in maps to its stretch of the ramp: 1-3, 4-6, 7-9, 10, then graduated', () => {
  const want = { 1: 'front', 2: 'front', 3: 'front', 4: 'straight', 5: 'straight', 6: 'straight', 7: 'turns', 8: 'turns', 9: 'turns', 10: 'long' };
  for (let n = 1; n <= TRAINING_TRIPS; n++) assert.equal(trainingTier(n), want[n], 'trip ' + n);
  for (const n of [0, 11, 12, -1, 1.5, '3', null, undefined]) assert.equal(trainingTier(n), n === '3' ? 'front' : null, String(n));
  assert.equal(TRAINING_TRIPS, 10);
  assert.equal(trainingTripOf({ training: 4 }), 4);
  assert.equal(trainingTripOf({ training: 11 }), null);
  assert.equal(trainingTripOf({}), null);
});

test('every training tunnel is a single unbranched path to an always-reachable pool, longer as the trips go on', () => {
  const steps = {};
  for (let n = 1; n <= TRAINING_TRIPS; n++) {
    const m = trainingMaze(n);
    assert.equal(m.size, 13);
    assert.deepEqual(m.start, { x: 1, y: 1 });
    assert.equal(m.grid[1][2], 0, 'the tunnel leaves the lift straight ahead (facing 0)');
    assert.equal(m.facing, 0);
    assert.ok(m.dist[m.pool.y][m.pool.x] > 0, 'trip ' + n + ': pool is reachable and not on the lift');
    assert.equal(m.steps, m.dist[m.pool.y][m.pool.x]);
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
      if (x === 0 || y === 0 || x === m.size - 1 || y === m.size - 1) assert.equal(m.grid[y][x], 1, 'solid border');
      if (m.grid[y][x] !== 0) continue;
      assert.ok(m.dist[y][x] >= 0, 'every open tile connects to the lift');
      const open = DIRS.filter(([dx, dy]) => m.grid[y + dy][x + dx] === 0).length;
      assert.ok(open <= 2, 'trip ' + n + ': no junctions at ' + x + ',' + y);
    }
    // the same tunnels from shiftMaze, which is what the browser, PvP and the worms use
    assert.equal(shiftMaze({ seed: 12345, cells: 6, tier: 1, training: n }), m);
    steps[n] = m.steps;
  }
  for (const n of [1, 2, 3]) { assert.equal(steps[n], 2, 'the pool is two steps ahead, in view from the lift'); assert.equal(trainingTurns(n), 0); }
  for (const n of [4, 5, 6]) { assert.equal(trainingTurns(n), 0, 'one straight corridor'); assert.ok(steps[n] >= 6 && steps[n] <= 10); }
  for (const n of [7, 8, 9]) assert.ok([1, 2].includes(trainingTurns(n)), 'one or two turns');
  assert.ok(trainingTurns(10) <= 4);
  assert.ok(steps[10] > Math.max(...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => steps[n])), 'trip 10 is the longest walk');
  assert.ok(steps[10] <= 40, 'but still short (a Greenhorn day first pool is ~20+ steps in a real maze)');
  // a brand-new miner's first egg still has somewhere to lie, off the pool
  for (const n of [1, 2, 3]) {
    const e = eggSpot(trainingMaze(n), 777);
    assert.ok(e && !(e.x === trainingMaze(n).pool.x && e.y === trainingMaze(n).pool.y));
  }
  // ordinary shifts are untouched
  assert.equal(shiftMaze({ seed: 12345, cells: 7, tier: 2 }).training, undefined);
});

test('a new miner gets ten training trips in order, then the ordinary Shaft 7', (t) => {
  const f = fixture(t);
  for (let n = 1; n <= TRAINING_TRIPS; n++) {
    assert.deepEqual(f.mines.office(f.player).training, { trip: n, of: TRAINING_TRIPS }, 'office before trip ' + n);
    const { shift, done } = f.run();
    assert.equal(shift.training, n);
    assert.equal(shift.trainingOf, TRAINING_TRIPS);
    assert.equal(shift.cells, 6);
    assert.equal(shift.pools.length, 1, 'one deposit');
    const m = trainingMaze(n);
    assert.deepEqual({ x: shift.pools[0].x, y: shift.pools[0].y }, m.pool);
    assert.equal(shift.scare, null); assert.equal(shift.faun, undefined); assert.equal(shift.heeshee, undefined); assert.equal(shift.tamperer, undefined);
    assert.deepEqual(shift.wilds, []);
    assert.ok(done.result, 'the one pool fills the bucket and settles the shift');
    assert.equal(done.result.collected, 100);
    assert.deepEqual(done.result.training, { trip: n, of: TRAINING_TRIPS });
    assert.equal(f.player.mining.training.trips, n);
  }
  assert.equal(f.mines.office(f.player).training, undefined, 'graduated');
  assert.ok(f.player.mining.training.done > 0);
  const real = f.start({ afterShiftId: f.last });
  assert.equal(real.training, undefined, 'trip 11 is the real Shaft 7');
  assert.equal(real.shaft, '7');
  assert.ok(real.pools.length > 1);
  assert.equal(f.player.mining.training.trips, TRAINING_TRIPS, 'the count stops at ten');
});

test('an entry is a clock-in: resuming does not count, quitting uses the trip, and the count survives a restart', (t) => {
  const f = fixture(t);
  const a = f.start();
  assert.equal(a.training, 1);
  const again = f.start();
  assert.equal(again.shiftId, a.shiftId, 'resumed the same shift');
  assert.equal(again.resumed, true);
  assert.equal(f.player.mining.training.trips, 1);
  f.reload();
  assert.equal(f.player.mining.training.trips, 1, 'on disk');
  assert.equal(f.mines.stateFor(f.player).shiftId, a.shiftId, 'the training shift resumes after a restart');
  f.mines.foreman = null; // skip the Foreman's quiz for an empty clock-out; it is not what this test is about
  f.mines.quit(f.player, a.shiftId, version); // empty clock-out: no pay, and the trip is spent
  const b = f.start({ afterShiftId: a.shiftId });
  assert.equal(b.training, 2);
  f.reload();
  assert.deepEqual(f.mines.office(f.player).training, { trip: 3, of: TRAINING_TRIPS });
});

test('existing miners are already graduated; asking for Shaft 7 by name still goes to training', (t) => {
  const histories = [
    { shifts: 3, earned: 250, jackpots: 0, best: 110, history: [{ t: 1, outcome: 'normal', amount: 100 }], recentStarts: [], totalMs: 0, timedShifts: 0 },
    { shifts: 0, earned: 0, jackpots: 0, best: 0, history: [], recentStarts: [1_799_999_000_000], totalMs: 0, timedShifts: 0 }, // clocked in once, never paid
    { shifts: 0, earned: 1300, jackpots: 0, best: 0, history: [], recentStarts: [], totalMs: 0, timedShifts: 0, lastAcidShipment: { id: 'x', at: 1, value: 1300 } },
  ];
  for (const mining of histories) {
    const f = fixture(t, { player: { mining } });
    assert.equal(f.mines.trainingTrip(f.player), null);
    assert.equal(f.mines.office(f.player).training, undefined);
    assert.equal(f.start().training, undefined);
    assert.equal(f.player.mining.training, undefined, 'nothing is stamped on a veteran');
  }
  // a shift left open from before the deploy counts as history too
  const open = fixture(t);
  open.mines.commit('miner', { id: 'old', startedAt: open.clock.now, rulesVersion: 2 });
  assert.equal(open.mines.trainingTrip(open.player), null);
  // mid-training players carry on where they were
  const mid = fixture(t, { player: { mining: { shifts: 4, earned: 400, jackpots: 0, best: 120, history: [], recentStarts: [], totalMs: 0, timedShifts: 0, training: { trips: 4 } } } });
  assert.equal(mid.start({ shaft: '7' }).training, 5);
  // the switch is off by default for direct construction; createApp turns it on (see the HTTP test)
  const off = fixture(t, { training: false });
  assert.equal(off.start().training, undefined);
});

test('training pays the ordinary bucket roll exactly once per trip and reconciles with the ledger', (t) => {
  // randInt always 0: an ordinary rollOutcome would pick THE MOTHERLODE ($10,000). Training never rolls rare finds or mud.
  const f = fixture(t);
  const before = f.player.bankroll;
  let paid = 0;
  for (let n = 1; n <= TRAINING_TRIPS; n++) {
    const { shift, done } = f.run();
    assert.equal(done.result.outcome, 'normal');
    assert.ok(done.result.amount >= 80 && done.result.amount <= 120, 'trip ' + n + ' paid ' + done.result.amount);
    paid += done.result.amount;
    // Replays after the shift ended return the same receipt and move no money.
    const bank = f.player.bankroll;
    const again = f.mines.finish(f.player, shift.shiftId, version);
    assert.equal(again.result.amount, done.result.amount);
    f.mines.probe(f.player, shift.shiftId, { ...version, poolId: 'p0' });
    f.mines.quit(f.player, shift.shiftId, version);
    f.accounts.recordShift(f.player, { ...done.result, shiftId: shift.shiftId, at: 1, ms: 1 });
    assert.equal(f.player.bankroll, bank, 'no double credit');
  }
  assert.ok(paid <= TRAINING_TRIPS * 120);
  assert.equal(Math.round((f.player.bankroll - before) * 100), Math.round(paid * 100));
  assert.equal(Math.round(f.player.mining.earned * 100), Math.round(paid * 100));
  assert.equal(f.player.mining.shifts, TRAINING_TRIPS);
  const ledger = f.player.txns.filter((x) => x.type === 'mine').reduce((a, x) => a + x.amount, 0);
  assert.equal(Math.round(ledger * 100), Math.round(paid * 100), 'every dollar has a ledger line');
  assert.equal(f.granted, 0, 'no free Velvet Bags from the practice pool');
});

test('trainingOutcome is always the ordinary $80-$120 roll and averages below an ordinary Shaft 7 roll', () => {
  let sum = 0;
  for (let k = 0; k <= 40; k++) {
    const r = trainingOutcome((n) => (n === 41 ? k : 0));
    assert.equal(r.outcome, 'normal'); assert.equal(r.amount, 80 + k); sum += r.amount;
  }
  assert.equal(sum / 41, 100); // ordinary Shaft 7 expects about $106 before distance and hazard pay
});

test('training shifts are private: their own seed, no wild bugs, no old-timers', (t) => {
  const f = fixture(t);
  const a = f.start();
  const seedA = f.mines.doc.active.miner.seed;
  f.mines.quit(f.player, a.shiftId, version);
  f.mines.foreman = null;
  const b = f.start({ afterShiftId: a.shiftId });
  assert.notEqual(f.mines.doc.active.miner.seed, seedA);
  assert.deepEqual(f.mines.wildsFor(f.mines.doc.active.miner, 'miner'), []);
  assert.equal(b.wild, undefined);
});

test('HTTP: a brand-new account is sent to the training shaft; MINE_TRAINING=0 turns it off', async (t) => {
  for (const [env, expect] of [[{}, 1], [{ MINE_TRAINING: '0' }, undefined]]) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-training-http-'));
    const { app, shutdown } = createApp({ dataDir, devLogin: true, env, snapshots: false, marketSources: [] });
    const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
    try {
      const base = 'http://127.0.0.1:' + server.address().port;
      let cookie = '';
      const call = async (method, url, body) => {
        const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
        const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
        return { status: r.status, body: await r.json().catch(() => null) };
      };
      await call('POST', '/auth/dev', { email: 'new@example.com', name: 'Newbie' });
      const office = await call('GET', '/api/mines/office');
      assert.equal(office.status, 200);
      assert.equal(office.body.training?.trip, expect);
      assert.ok(office.body.shafts.some((s) => s.id === '13'), 'Shaft 13 stays on the board, unchanged');
      const s = await call('POST', '/api/mines/start', { rulesVersion: 2, shaft: '7' });
      assert.equal(s.status, 200);
      assert.equal(s.body.training, expect);
    } finally { shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); }
  }
});
