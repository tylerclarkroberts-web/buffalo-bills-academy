// Replay presentation timing: idle aim-timer is skipped, real moves still play, and the board at the end
// is identical to a 1x step-through (the sim and its seed are untouched).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W, H } from '../server/bichos/terrain.js';
import { newMatch, World, clone, digest, FPS, R } from '../server/bichos/sim.js';
import { replaySteps, replayBusy, runReplayPlayback, runReplayPlaybackLegacy, displaySeconds } from '../client/src/bichos/replayPace.js';

const teams = (n = 2) => Array.from({ length: n }, (_, t) => ({ name: `T${t}`, bugs: [0, 1, 2, 3].map((i) => ({ name: `b${t}${i}`, sp: i % 2 ? 'bocydium' : 'phrictus' })) }));
function flat() {
  const m = new Uint8Array(W * H);
  for (let y = 500; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = 1;
  return m;
}
function lonely(m) {
  const s = newMatch(m, { seed: 5, teams: teams(2) });
  s.objs = [];
  const keep = [s.teams[0].bugs[0], s.teams[1].bugs[0]];
  for (const b of s.bugs) {
    if (!keep.includes(b.id)) { b.st = 'gone'; b.alive = false; b.hp = 0; }
  }
  const a = s.bugs.find((b) => b.id === keep[0]), c = s.bugs.find((b) => b.id === keep[1]);
  a.x = 400; a.y = 500 - R - 1; a.st = 'ground'; a.alive = true; a.hp = 100; a.face = 1;
  c.x = 700; c.y = 500 - R - 1; c.st = 'ground'; c.alive = true; c.hp = 100;
  return s;
}
function primed() {
  const m = flat();
  const s = lonely(m);
  const w = new World(m, s);
  w.beginTurn();
  return { m, start: clone(s), w, s, face: w.active.face };
}
/** A typical human go: 18s of thinking, a short walk, a couple of aim nudges, a charge, then the shot. */
function typicalTurn(face) {
  const t0 = 18 * FPS;
  return [
    { f: t0, k: 'mv', d: face },
    { f: t0 + 50, k: 'mv', d: 0 },
    { f: t0 + 90, k: 'aim', a: 32, face },
    { f: t0 + 150, k: 'aim', a: 38, face },
    { f: t0 + 210, k: 'chg' },
    { f: t0 + 260, k: 'fire', w: 'bugzooka', a: 38, p: 70, face },
    { f: t0 + 330, k: 'end' },
  ];
}

test('an idle aim-timer is not busy; a walk, a charge or a flying shot is', () => {
  const { w, s } = primed();
  assert.equal(s.phase, 'aim');
  assert.equal(replayBusy(s), false);
  assert.ok(replaySteps(s, [{ f: 18 * FPS, k: 'mv', d: 1 }], 1) > 60, 'skips a long wait before the first input');
  s.mv = 1;
  assert.equal(replayBusy(s), true);
  assert.equal(replaySteps(s, [], 1), 1, 'walking plays at 1x');
  s.mv = 0; s.chg = s.frame;
  assert.equal(replayBusy(s), true);
  assert.equal(replaySteps(s, [], 1), 1, 'the charge plays at 1x');
  s.chg = -1;
  s.objs.push({ t: 'shell', x: 420, y: 480, vx: 4, vy: -2, rest: false, fuse: -1, dead: false });
  assert.equal(replayBusy(s), true, 'a shell in the air is watched');
});

test('a typical turn: the new playback is much quicker, and the result matches a 1x replay and runTurn', () => {
  const ev = typicalTurn(1);
  const a = primed();
  const legacy = runReplayPlaybackLegacy(a.w, ev);
  const b = primed();
  const next = runReplayPlayback(b.w, ev);
  const c = primed();
  c.w.runTurn(ev);
  assert.equal(legacy.phase, 'done');
  assert.equal(next.phase, 'done');
  assert.equal(next.digest, legacy.digest, 'faster playback ends on the same board as the old 1x replay');
  assert.equal(next.digest, digest(c.s), 'and the same board as the server runTurn');
  assert.equal(next.simFrames, legacy.simFrames);
  const oldSec = displaySeconds(legacy.displayFrames);
  const newSec = displaySeconds(next.displayFrames);
  assert.ok(oldSec >= 18, `old typical turn was ${oldSec}s (should include the 18s think)`);
  assert.ok(newSec < 8, `new typical turn is ${newSec}s (under 8, with the think skipped)`);
  assert.ok(next.displayFrames < legacy.displayFrames * 0.45, `cut from ${legacy.displayFrames} ticks to ${next.displayFrames}`);
  assert.ok(next.skippedIdle >= 17 * FPS, `skipped about 18s of idle, got ${next.skippedIdle} frames`);
  // stash numbers for the report
  console.log(`typical turn: ${oldSec}s before -> ${newSec}s after (sim ${next.simFrames} frames, skipped idle ${next.skippedIdle})`);
});

test('a go with no thinking delay still plays its walk and shot, and still matches runTurn', () => {
  const ev = [
    { f: 0, k: 'mv', d: 1 },
    { f: 40, k: 'mv', d: 0 },
    { f: 50, k: 'aim', a: 30, face: 1 },
    { f: 70, k: 'chg' },
    { f: 120, k: 'fire', w: 'bugzooka', a: 30, p: 60, face: 1 },
    { f: 190, k: 'end' },
  ];
  const a = primed();
  const next = runReplayPlayback(a.w, ev);
  const b = primed();
  b.w.runTurn(ev);
  assert.equal(next.digest, digest(b.s));
  assert.ok(next.displayFrames > 80, `action itself is still shown (${next.displayFrames} ticks)`);
});
