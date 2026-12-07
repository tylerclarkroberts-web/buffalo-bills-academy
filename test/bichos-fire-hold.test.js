// FUEGO hold regression (Ratjar, Dec 7 2026: "hold the launch button too long and it never launches, it just loops
// until time runs out"). On Android a touch held ~0.5 s fires a long-press contextmenu, which the match screen used to
// treat as a right-click cancel; the release then did nothing. These drive the real sim with the hold controller the
// match screen uses, frame by frame like its live loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W, H } from '../server/bichos/terrain.js';
import { newMatch, World, FPS, R, CHARGE_F } from '../server/bichos/sim.js';
import { holdPress, holdRelease, holdAbort, holdTick, holdPower, longPressMenu, shotMark, afterShot, retryDue, BUZZER_F } from '../client/src/bichos/fireHold.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function board() {
  const m = new Uint8Array(W * H);
  for (let y = 500; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = 1;
  const teams = [0, 1].map((t) => ({ name: `T${t}`, bugs: [0, 1].map((i) => ({ name: `b${t}${i}`, sp: 'phrictus' })) }));
  const s = newMatch(m, { seed: 7, teams });
  s.objs = [];
  s.bugs.forEach((b, i) => { b.x = 200 + i * 160; b.y = 500 - R - 1; b.st = 'ground'; b.alive = true; b.hp = 100; b.face = 1; });
  const w = new World(m, s);
  if (w.s.phase !== 'aim') w.beginTurn();
  return w;
}
/** The match screen's live frame, trimmed to the parts that touch FUEGO. */
function rig(w) {
  const g = { queue: [], log: [], charging: false, armed: false, cancelAim: false, retry: null };
  const fireNow = () => {
    const s = w.s;
    const p = clamp(Math.round(s.chg >= 0 ? clamp((s.frame - s.chg) / CHARGE_F * 100, 0, 100) : holdPower(g) || 100), 5, 100);
    g.queue.push({ k: 'fire', w: 'bugzooka', a: 30, face: 1, p, fu: 3 });
  };
  const frame = () => {
    const s = w.s;
    const act = holdTick(g, s);
    if (act === 'fire') fireNow(); else if (act === 'cancel') g.queue.push({ k: 'chg', off: 1 });
    const again = retryDue(g, s); if (again) g.queue.push(again);
    const evs = g.queue.splice(0).map((e) => ({ ...e, f: s.frame }));
    const mark = shotMark(s);
    g.log.push(...evs); w.step(evs);
    afterShot(g, s, mark, evs.find((e) => e.k === 'fire' && e.w === 'bugzooka'));
  };
  const press = (by = 'touch') => { if (holdPress(g, true, by)) g.queue.push({ k: 'chg' }); };
  const release = () => { const r = holdRelease(g); if (r === 'fire') fireNow(); else if (r === 'cancel') g.queue.push({ k: 'chg', off: 1 }); return r; };
  const contextMenu = () => { if (!longPressMenu(g)) { if (holdAbort(g)) g.queue.push({ k: 'chg', off: 1 }); return 'cancelled'; } return 'ignored'; };
  const run = (n) => { for (let i = 0; i < n; i++) frame(); };
  const fired = () => g.log.filter((e) => e.k === 'fire');
  return { g, frame, press, release, contextMenu, run, fired };
}

test('a touch held through the phone long-press menu still launches, at full power', () => {
  const w = board(), r = rig(w);
  r.press('touch'); r.run(Math.round(FPS * 0.55));
  assert.equal(r.contextMenu(), 'ignored', 'the long-press contextmenu is not a cancel');
  r.run(Math.round(FPS * 2)); // keep holding well past full power
  assert.equal(r.fired().length, 1, 'exactly one shot');
  assert.equal(r.fired()[0].p, 100);
  assert.equal(w.s.phase, 'retreat', 'the shot went out');
  assert.equal(r.release(), null, 'letting go afterwards does not fire again');
  assert.ok(!r.g.log.some((e) => e.k === 'chg' && e.off), 'the charge was never cancelled');
});

test('a hold of any length launches on release', () => {
  for (const frames of [1, 10, 30, 45, 60, 80, CHARGE_F]) {
    const w = board(), r = rig(w);
    r.press('touch'); r.run(frames); r.contextMenu(); r.release(); r.run(2);
    assert.equal(r.fired().length, 1, `held ${frames} frames: one shot`);
    assert.equal(w.s.phase, 'retreat', `held ${frames} frames: launched`);
  }
});

test('a browser pointercancel mid-hold does not eat the go: the charge auto-launches', () => {
  const w = board(), r = rig(w);
  r.press('touch'); r.run(40);
  // pointercancel / lostpointercapture: the match screen does nothing to the hold, and no release ever arrives
  r.run(CHARGE_F + 5);
  assert.equal(r.fired().length, 1); assert.equal(w.s.phase, 'retreat');
});

test('a right-click (mouse) or Space-hold contextmenu still cancels on desktop', () => {
  const w = board(), r = rig(w);
  r.press('key'); r.run(30);
  assert.equal(r.contextMenu(), 'cancelled');
  r.run(CHARGE_F + 5); r.release();
  assert.equal(r.fired().length, 0); assert.equal(w.s.phase, 'aim');
});

test('sliding off and letting go cancels, and the turn carries on', () => {
  const w = board(), r = rig(w);
  r.press('touch'); r.run(30); r.g.cancelAim = true;
  assert.equal(r.release(), 'cancel'); r.run(3);
  assert.equal(r.fired().length, 0); assert.equal(w.s.phase, 'aim'); assert.equal(w.s.chg, -1);
});

test('a charge held as the clock runs out fires before the buzzer', () => {
  const w = board(), r = rig(w);
  w.s.timer = 30; // half a second left
  r.press('touch'); r.run(60);
  assert.equal(r.fired().length, 1, 'launched instead of timing out');
  assert.ok(r.fired()[0].p < 100 && r.fired()[0].p > 5);
  assert.notEqual(w.s.phase, 'settle', 'not ended by the clock');
  assert.ok(r.fired()[0].f <= 30 - BUZZER_F + 1, 'fired a few frames before the buzzer');
});

test('a shot the sim refuses (bug mid-hop) is re-sent until it goes', () => {
  const w = board(), r = rig(w);
  r.press('touch'); r.run(20);
  r.g.queue.push({ k: 'jp' }); r.run(2); // hop: airborne
  assert.notEqual(w.active.st, 'ground');
  r.release(); r.run(1);
  assert.equal(w.s.phase, 'aim', 'refused while in the air');
  r.run(FPS * 2);
  assert.equal(w.s.phase, 'retreat', 'it went out once the bug landed');
  assert.ok(r.fired().length >= 2, 're-sent');
});
