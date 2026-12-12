// The tamperers: odds per shift, the Heeshee-loss bump, and the wrecked geiger's wild goose chase.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Mines } from '../server/mines.js';
import { makeMaze, bucketChain, distFrom, pathSteps, geigerFacing, geigerBars, firstPoolSteps } from '../server/engine/maze.js';
import { rollTamperer, tamperOdds, TAMPER_ODDS, TAMPER_ODDS_AFTER_HEESHEE, decoySpot, chaseStep, distFromMany, sabotagedBars, DECOY_MIN_ACID, DECOY_RELOCATE_STEPS, TAMPER_HOLD_MS } from '../server/engine/tamperer.js';
import { TampererAmbush, STAND } from '../client/src/mines/tamperer.js';

test('one in three shifts normally, one in two after the Heeshee Mazode has taken a bug', () => {
  assert.equal(TAMPER_ODDS, 1 / 3);
  assert.equal(TAMPER_ODDS_AFTER_HEESHEE, 1 / 2);
  assert.equal(tamperOdds(false), 1 / 3);
  assert.equal(tamperOdds(true), 0.5);
  for (const lost of [false, true]) {
    let hits = 0, ones = 0, twos = 0;
    for (let r = 0; r < 6; r++) for (let w = 0; w < 2; w++) {
      let first = true; const o = rollTamperer((n) => { const v = first ? r : n === 2 ? w : 0; first = false; return v; }, lost);
      if (o) { hits++; if (o.who === 1) ones++; if (o.who === 2) twos++; assert.ok(o.afterTiles >= 4 && o.afterTiles <= 7); }
    }
    assert.equal(hits / 12, lost ? 1 / 2 : 1 / 3);
    assert.equal(ones, twos, 'either of the two, evenly');
  }
  // and with a real random source the rates land where they should
  let a = 0, b = 0; const N = 60000;
  for (let i = 0; i < N; i++) { if (rollTamperer((n) => crypto.randomInt(n), false)) a++; if (rollTamperer((n) => crypto.randomInt(n), true)) b++; }
  assert.ok(Math.abs(a / N - 1 / 3) < 0.015, 'normal rate ' + a / N);
  assert.ok(Math.abs(b / N - 1 / 2) < 0.015, 'after-Heeshee rate ' + b / N);
});

function barnFor(bug) {
  const pen = bug ? { stage: 'creature', species: bug.species, name: bug.name, speciesName: bug.species } : null;
  return {
    petView: () => ({ pen: pen ? { ...pen } : null }),
    isHeesheeHeld: (p) => !!(p && (p.heesheeHeld || p.heesheeHeldAt)),
    heesheeHoldOf() { return pen?.heesheeHeld ? { name: pen.name, species: pen.species, at: pen.heesheeHeldAt } : null; },
    heesheeHolds() { const h = this.heesheeHoldOf(); return h ? [h] : []; },
    holdHeeshee(id, { at } = {}) { if (!pen) return null; Object.assign(pen, { heesheeHeld: true, heesheeHeldAt: at || 1 }); return this.heesheeHoldOf(); },
    releaseHeeshee() { if (!pen?.heesheeHeld) return []; delete pen.heesheeHeld; delete pen.heesheeHeldAt; return [{ name: pen.name }]; },
    foundAcid() {}, rollEgg: () => false, rollPurple: () => false, has: () => !!bug,
  };
}
function fixture(t, { tamper = () => 5, scare = (n) => n - 1, bug = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-tamper-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const mines = new Mines({ store, accounts, now: () => clock.now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: scare,
    tamperInt: (n) => (n === 6 ? tamper() : 0), vein: () => ({ veinMs: 60000, cells: 7 }), barn: barnFor(bug) });
  const player = store.players.miner = { id: 'miner', name: 'Miner' };
  accounts.ensure(player);
  return { mines, player, clock, store, start: () => mines.start(player, { rulesVersion: 2 }) };
}

test('the server rolls the tamperers at clock-in: 2 of 6 normally, 3 of 6 for a miner who lost a bug to the Heeshee', (t) => {
  for (const [roll, lost, want] of [[0, false, true], [1, false, true], [2, false, false], [5, false, false], [2, true, true], [3, true, false]]) {
    const f = fixture(t, { tamper: () => roll });
    if (lost) f.mines.doc = { ...f.mines.doc, shaken: { miner: 1 } }; // an old Foreman return: the Heeshee had it once
    const s = f.start();
    assert.equal(!!s.tamperer, want, 'roll ' + roll + (lost ? ' after a loss' : ''));
    if (want) { assert.ok([1, 2].includes(s.tamperer.who)); assert.equal(s.tamperer.tampered, undefined); }
  }
});

test('a Heeshee loss is detected from old data and stamped at every new steal, and it outlives the bug coming home', (t) => {
  const clean = fixture(t);
  assert.equal(clean.mines.lostBugToHeeshee('miner'), false);
  // historical: a bug it is holding right now
  const held = fixture(t, { bug: { species: 'candela', name: 'Pip' } });
  held.mines.barn.holdHeeshee('miner', { at: 5 });
  assert.equal(held.mines.lostBugToHeeshee('miner'), true);
  // historical: the last receipt was a Heeshee return
  const receipt = fixture(t);
  receipt.mines.doc = { ...receipt.mines.doc, completed: { miner: { heeshee: true } } };
  assert.equal(receipt.mines.lostBugToHeeshee('miner'), true);
  // historical: a partner that grew into the pick on a Heeshee shift
  const pick = fixture(t); pick.mines.barn.chimeraOf = () => ({ name: 'Pip' });
  assert.equal(pick.mines.lostBugToHeeshee('miner'), true);
  // a new steal stamps doc.heesheeLost; finding acid brings the bug home and the stamp stays
  const f = fixture(t, { scare: () => 48000, tamper: () => 5, bug: { species: 'candela', name: 'Pip' } });
  const s = f.start(); assert.equal(s.heeshee, true);
  f.mines.stealBug(f.player, s.shiftId);
  assert.ok(f.mines.doc.heesheeLost.miner, 'stamped at the steal');
  f.mines.barn.releaseHeeshee('miner');
  f.mines.doc = { ...f.mines.doc, shaken: {}, completed: {}, active: {} };
  assert.equal(f.mines.barn.heesheeHoldOf(), null, 'bug is home');
  assert.equal(f.mines.lostBugToHeeshee('miner'), true, 'the stamp remembers');
});

test('the wrecked geiger is stamped once and survives a reload of the shift', (t) => {
  const f = fixture(t, { tamper: () => 0 });
  const s = f.start();
  assert.ok(s.tamperer);
  assert.deepEqual(f.mines.tamper(f.player, s.shiftId), { ok: true, tampered: true });
  const again = f.mines.stateFor(f.player);
  assert.equal(again.tamperer.tampered, true);
  const quiet = fixture(t, { tamper: () => 5 });
  const q = quiet.start();
  assert.throws(() => quiet.mines.tamper(quiet.player, q.shiftId), /Nobody touched/);
});

function mazes() {
  const out = [];
  for (const [seed, cells] of [[11, 7], [4242, 9], [99, 11], [777, 13]]) {
    const maze = makeMaze(seed, cells, firstPoolSteps(cells));
    out.push({ maze, acid: bucketChain(maze, seed, 8).map(({ x, y }) => ({ x, y })) });
  }
  return out;
}

test('the decoy sits deep in the mine and well away from every real pool', () => {
  for (const { maze, acid } of mazes()) {
    const lift = distFrom(maze.grid, maze.start.x, maze.start.y), acidD = distFromMany(maze.grid, acid);
    const deepest = Math.max(...lift.flat());
    const d = decoySpot(maze, { acid, from: maze.start, rand: () => 0.5 });
    assert.ok(d, 'a decoy');
    assert.equal(maze.grid[d.y][d.x], 0, 'open tunnel');
    assert.ok(acidD[d.y][d.x] >= DECOY_MIN_ACID, 'tiles to real acid: ' + acidD[d.y][d.x]);
    assert.ok(lift[d.y][d.x] >= deepest * 0.45, 'deep: ' + lift[d.y][d.x] + ' of ' + deepest);
  }
});

test('following the wrecked geiger: hotter as you close in, then it jumps somewhere new, never onto real acid', () => {
  for (const { maze, acid } of mazes()) {
    const acidD = distFromMany(maze.grid, acid), state = {};
    let pos = { x: maze.start.x, y: maze.start.y }, yaw = 0;
    let r = chaseStep(state, maze, { steps: 99, acid, from: pos, rand: () => 0.5 });
    assert.ok(r.moved && r.decoy);
    const seen = [];
    for (let hop = 0; hop < 4; hop++) {
      const target = state.decoy; seen.push(target);
      assert.ok(acidD[target.y][target.x] >= DECOY_MIN_ACID - 3, 'hop ' + hop + ' decoy stays clear of acid');
      const to = distFrom(maze.grid, target.x, target.y), bars = [];
      // walk the tunnel toward it, one tile at a time, facing the way we walk
      for (let k = 0; k < 400; k++) {
        const steps = pathSteps(to, pos.x, pos.y);
        const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: pos.x + dx, y: pos.y + dy, dx, dy })).find((q) => to[q.y]?.[q.x] === to[pos.y][pos.x] - 1);
        if (next) yaw = Math.atan2(-next.dx, -next.dy);
        r = chaseStep(state, maze, { steps, facing: geigerFacing(to, pos.x, pos.y, yaw), acid, from: pos, rand: () => 0.5 });
        if (r.moved) break;
        bars.push(r.bars);
        assert.ok(next, 'a way on');
        pos = { x: next.x, y: next.y };
      }
      assert.ok(r.moved, 'it moved on when we got there');
      assert.ok(bars.length >= 2);
      assert.ok(bars.at(-1) >= 9, 'right on top of it the meter is screaming: ' + bars.at(-1));
      assert.ok(bars.at(-1) > bars[0] || bars[0] >= 9, 'and it climbed on the way in');
      assert.notDeepEqual({ x: state.decoy.x, y: state.decoy.y }, { x: target.x, y: target.y }, 'somewhere new');
      const walk = distFrom(maze.grid, pos.x, pos.y)[state.decoy.y][state.decoy.x];
      assert.ok(walk >= 3, 'not right where you stand: ' + walk + ' tiles of tunnel');
    }
    assert.ok(state.hops >= 3);
  }
});

test('the wrecked meter runs hotter than the honest one at the same distance', () => {
  for (const s of [40, 25, 12, 6, 3]) assert.ok(sabotagedBars(s) >= geigerBars(s, 48), s + ' tiles out');
  assert.ok(sabotagedBars(25) >= 5, 'warm from far off');
  assert.ok(sabotagedBars(6) >= 8, 'hot when close');
  assert.equal(sabotagedBars(1), 10);
});

test('the ambush waits until you are a few tiles in, holds you about four seconds, roughs you up, then runs', () => {
  const maze = makeMaze(4242, 9, firstPoolSteps(9)), T = 2.2;
  const a = new TampererAmbush(maze, { who: 2, afterTiles: 4, minMs: 0, rand: () => 0.5 });
  const me = { x: maze.start.x * T, z: maze.start.y * T, yaw: 0, elapsedMs: 0 };
  a.update(0.016, { ...me, moved: 0 }); assert.equal(a.state, 'waiting', 'not at frame zero');
  for (let i = 0; i < 3; i++) a.update(0.016, { ...me, moved: T }); assert.equal(a.state, 'waiting');
  a.update(0.016, { ...me, moved: T, busy: true }); assert.equal(a.state, 'waiting', 'never while you are mid-swing or in a fight');
  a.update(0.016, { ...me, moved: 0 }); assert.equal(a.state, 'rush'); assert.ok(a.holding);
  let held = 0, events = [], t = 0;
  while (a.state !== 'gone' && t < 20) { a.update(0.05, { ...me, moved: 0 }); t += 0.05; if (a.holding) held += 0.05; events.push(...a.events.splice(0)); }
  assert.ok(held >= TAMPER_HOLD_MS / 1000 && held <= 5, 'held ' + held.toFixed(2) + ' s');
  for (const e of ['grab', 'wrench', 'shove', 'flee', 'gone']) assert.ok(events.includes(e), e);
  assert.ok(events.filter((e) => e === 'shove').length >= 3, 'rough: several shoves');
  assert.equal(a.tampered, true);
  assert.ok(STAND < 1.5, 'right in your face');
  const back = new TampererAmbush(maze, { who: 1, tampered: true });
  assert.equal(back.state, 'gone', 'a reload after the ambush does not replay it');
});

// Never name them: hash every word in the tamperers' code and copy against a list of hashes, so the names are not here either.
const BANNED = new Set(['4a6a1cc4', '7314222a', '20f4ca0b', '9f3e95f8', '506d5d12', 'e5bfed45', 'ae849dec', '75f2e8dd']);
const h8 = (w) => crypto.createHash('sha256').update(w).digest('hex').slice(0, 8);
test('the tamperers are never named in the code, the copy or the HUD', () => {
  const files = ['server/engine/tamperer.js', 'client/src/mines/tamperer.js', 'client/src/mines/tampererMesh.js', 'client/src/mines/Mines.jsx', 'client/src/mines/scene.js', 'client/src/mines/audio.js', 'client/src/mines/mines.css', 'server/mines.js', 'server/app.js'];
  for (const f of files) {
    const words = new Set(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').toLowerCase().match(/[a-z]+/g));
    for (const w of words) assert.ok(!BANNED.has(h8(w)), f + ' names one of them');
  }
});
