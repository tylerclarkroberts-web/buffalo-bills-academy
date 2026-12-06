// Bichos physics and turn logic: the sim is deterministic (the server re-runs every turn from its inputs and
// replays must match), every bug is equal, and the Worms-style rules hold: gravity, craters, knockback, fall
// damage, drowning, turn timer, retreat, crates and sudden death.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sinD, cosD, aimVec } from '../server/bichos/core.js';
import { generate, build, carve, solidAt, W, H, WATER0 } from '../server/bichos/terrain.js';
import { newMatch, World, clone, digest, cleanEvents, TURN_F, RETREAT_F, CHARGE_F, HP0, R, G } from '../server/bichos/sim.js';
import { planTurn } from '../server/bichos/ai.js';
import { WEAPONS } from '../server/bichos/weapons.js';

const teams = (n = 2) => Array.from({ length: n }, (_, t) => ({ name: `T${t}`, bugs: [0, 1, 2, 3].map((i) => ({ name: `b${t}${i}`, sp: i % 2 ? 'bocydium' : 'phrictus' })) }));
const count = (m) => m.reduce((a, v) => a + v, 0);
/** a flat test range: solid ground from y=500 down, open sky above */
function flat() { const m = new Uint8Array(W * H); for (let y = 500; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = 1; return m; }
function lonely(m, positions) {
  const s = newMatch(m, { seed: 5, teams: teams(2) });
  s.objs = [];
  s.bugs.forEach((b, i) => { const p = positions[i] || { x: 40 + i * 30, y: 500 - R - 1, gone: true }; b.x = p.x; b.y = p.y; if (p.gone) { b.st = 'gone'; b.alive = false; b.hp = 0; } });
  // keep two teams alive with one bug each so the match runs
  return s;
}

test('fixed-degree trig matches Math within a hair, and aim points the right way', () => {
  for (let d = -400; d <= 400; d += 7) { assert.ok(Math.abs(sinD(d) - Math.sin(d * Math.PI / 180)) < 1e-8, `sin ${d}`); assert.ok(Math.abs(cosD(d) - Math.cos(d * Math.PI / 180)) < 1e-8, `cos ${d}`); }
  assert.deepEqual(aimVec(0, 1), { x: 1, y: -0 });
  assert.ok(aimVec(45, -1).x < 0 && aimVec(45, -1).y < 0, 'up and to the left');
});

test('islands are the same from the same seed, and craters carve them', () => {
  const a = generate(1234, 'minas'), b = generate(1234, 'minas'), c = generate(1235, 'minas');
  assert.deepEqual(a, b); assert.notDeepEqual(a, c);
  const before = count(a);
  assert.ok(before > W * H * 0.1, 'there is land'); assert.ok(before < W * H * 0.7, 'and sea and sky');
  for (let x = 0; x < W; x += 50) assert.equal(solidAt(a, x, 30), false, 'open sky at the top');
  // find dirt and blow a hole in it
  let hx = 0, hy = 0; for (let y = 300; y < 600 && !hx; y++) for (let x = 300; x < 1300; x++) if (solidAt(a, x, y) && solidAt(a, x, y + 40)) { hx = x; hy = y + 20; break; }
  carve(a, hx, hy, 30);
  assert.equal(solidAt(a, hx, hy), false); assert.ok(count(a) < before);
  assert.deepEqual(build(1234, 'minas', [[hx, hy, 30]]), a, 'seed + crater list rebuilds the same map');
});

test('every bug is equal: same health and the same armoury, species is only a costume', () => {
  const m = generate(77, 'granero');
  const s = newMatch(m, { seed: 77, teams: teams(3) });
  assert.equal(s.bugs.length, 12);
  assert.ok(s.bugs.every((b) => b.hp === HP0));
  assert.ok(s.teams.every((t) => JSON.stringify(t.ammo) === JSON.stringify(s.teams[0].ammo)));
  assert.ok(WEAPONS.length >= 12);
  assert.ok(s.bugs.every((b) => !solidAt(m, b.x, b.y) && b.y < WATER0), 'everyone starts on dry land');
});

test('a turn replays bit for bit from its start state and inputs', () => {
  const m0 = generate(31, 'jardin');
  const s0 = newMatch(m0, { seed: 31, teams: teams(2) });
  new World(m0, s0).beginTurn();
  const start = clone(s0), b = s0.bugs.find((x) => x.id === s0.bug);
  const ev = [{ f: 0, k: 'mv', d: b.face }, { f: 30, k: 'mv', d: 0 }, { f: 40, k: 'aim', a: 35 }, { f: 60, k: 'chg' }, { f: 100, k: 'fire', w: 'granada', a: 35, p: 66, fu: 2, face: b.face }];
  const run = () => { const m = generate(31, 'jardin'); const s = clone(start); const w = new World(m, s); w.runTurn(ev); return { d: digest(s), carves: w.carves, s }; };
  const a = run(), c = run();
  assert.equal(a.d, c.d); assert.deepEqual(a.carves, c.carves);
  assert.equal(a.s.phase, 'done');
  // step-by-step (the browser) agrees with runTurn (the server)
  const m = generate(31, 'jardin'), s = clone(start), w = new World(m, s);
  while (s.phase !== 'done') w.step(ev.filter((e) => e.f === s.frame));
  assert.equal(digest(s), a.d);
});

test('bugzooka: flies under gravity, carves a crater, hurts and knocks back', () => {
  const m = flat();
  const s = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 700, y: 500 - R - 1 }]);
  const w = new World(m, s); w.beginTurn();
  const me = w.active, them = s.bugs.find((b) => b.alive && b.team !== me.team);
  me.x = 400; them.x = 520; me.face = 1;
  const events = []; w.emit = (e) => events.push(e);
  w.step([{ f: 0, k: 'fire', w: 'bugzooka', a: 20, p: 60, face: 1 }]);
  const shell = s.objs.find((o) => o.t === 'shell');
  assert.ok(shell, 'a shell is in the air'); const vy0 = shell.vy;
  w.step([]); assert.ok(Math.abs(shell.vy - (vy0 + G)) < 1e-9 || s.wind !== 0, 'gravity pulls it down');
  assert.equal(s.phase, 'retreat'); assert.ok(s.timer <= RETREAT_F);
  w.runTurn([]);
  const boom = events.find((e) => e.k === 'boom');
  assert.ok(boom, 'it went off');
  assert.ok(w.carves.length >= 1 && !solidAt(m, w.carves[0][0], w.carves[0][1]), 'the crater is gone from the map');
  if (Math.abs(boom.x - them.x) < 40) { assert.ok(them.hp < HP0, 'the target is hurt'); assert.ok(events.some((e) => e.k === 'dmg' && e.id === them.id)); }
});

test('explosions knock bugs away from the blast; falls hurt; water drowns', () => {
  const m = flat();
  const s = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 900, y: 500 - R - 1 }]);
  const w = new World(m, s); w.beginTurn();
  const near = s.bugs.find((b) => b.alive && b.id !== s.bug);
  near.x = 430;
  w.boom(410, 495, 30, 50);
  assert.ok(near.vx > 0 && near.vy < 0, 'thrown right and up');
  assert.ok(near.hp < HP0);
  // a long drop
  const faller = near; faller.st = 'air'; faller.vx = 0; faller.vy = 0; faller.x = 1100; faller.y = 120; faller.knock = false; const hp = faller.hp;
  for (let i = 0; i < 400 && faller.st === 'air'; i++) w.stepBug(faller);
  assert.equal(faller.st, 'ground'); assert.ok(faller.hp < hp, 'a 370 px fall hurts');
  // a short hop does not
  const hp2 = faller.hp; faller.st = 'air'; faller.vy = -3; for (let i = 0; i < 200 && faller.st === 'air'; i++) w.stepBug(faller);
  assert.equal(faller.hp, hp2);
  // into the sea
  faller.st = 'air'; faller.y = s.water + 5; w.stepBug(faller);
  assert.equal(faller.st, 'gone'); assert.equal(faller.alive, false);
});

test('turn clock: 45 seconds to act, 5 to run after firing, then everything settles', () => {
  const m = flat();
  const s = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 900, y: 500 - R - 1 }]);
  const w = new World(m, s); w.beginTurn();
  assert.equal(s.phase, 'aim'); assert.equal(s.timer, TURN_F);
  w.runTurn([], { until: TURN_F - 1 }); assert.equal(s.phase, 'aim');
  w.runTurn([]); assert.equal(s.phase, 'done'); assert.ok(s.frame >= TURN_F);
  // shotgun: two shots in one go, then retreat
  w.beginTurn();
  w.step([{ f: 0, k: 'fire', w: 'escopeta', a: 0, face: 1 }]); assert.equal(s.phase, 'aim', 'one more shot');
  w.step([{ f: 1, k: 'fire', w: 'bugzooka', a: 0, face: 1, p: 50 }]); assert.ok(!s.objs.some((o) => o.t === 'shell'), 'no switching weapons mid-shotgun');
  w.step([{ f: 2, k: 'fire', w: 'escopeta', a: 0, face: 1 }]); assert.equal(s.phase, 'retreat');
  // walking moves you, and you can't fire during the retreat
  const me = w.active, x0 = me.x;
  w.step([{ f: 3, k: 'mv', d: -1 }]); for (let i = 0; i < 20; i++) w.step([]);
  assert.ok(me.x < x0, 'walked left');
  const n = s.objs.length; w.step([{ f: s.frame, k: 'fire', w: 'granada', a: 40, face: 1 }]); assert.equal(s.objs.length, n);
});

test('crates heal, sudden death raises the sea, and the last team standing wins', () => {
  const m = flat();
  const s = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 900, y: 500 - R - 1 }]);
  const w = new World(m, s); w.beginTurn();
  const me = w.active;
  s.objs.push({ id: 999, t: 'crate', what: 'hp', x: me.x + 2, y: me.y, vx: 0, vy: 0, rest: true, fuse: -1 });
  w.step([]);
  assert.equal(me.hp, HP0 + 25); assert.ok(!s.objs.some((o) => o.id === 999));
  const water0 = s.water;
  s.turn = s.sdAt; w.runTurn([{ f: s.frame, k: 'end' }]); w.beginTurn();
  assert.ok(s.sd, 'sudden death'); assert.ok(s.water < water0, 'the sea rises');
  // the other team falls in: game over
  for (const b of s.bugs) if (b.team !== me.team) b.y = s.water + 10;
  w.runTurn([{ f: s.frame, k: 'end' }]); w.beginTurn();
  assert.equal(s.phase, 'over'); assert.equal(s.over.winner, me.team);
});

test('the CPU plays a whole match to a winner, quickly', { timeout: 120000 }, () => {
  const m = generate(9, 'desierto');
  const s = newMatch(m, { seed: 9, teams: teams(2) });
  const w = new World(m, s);
  let slow = 0, n = 0;
  for (; n < 80; n++) {
    w.beginTurn(); if (s.phase === 'over') break;
    const t0 = Date.now(); const ev = planTurn(m, s, { level: 'chingon', rnd: () => 0.5 }); slow = Math.max(slow, Date.now() - t0);
    w.runTurn(ev);
  }
  assert.equal(s.phase, 'over'); assert.ok(n < 80);
  assert.ok(slow < 5000, `slowest CPU think ${slow}ms`);
});

test('classic 1.5s charge timing, charge cancellation, and AI charge spacing', () => {
  assert.equal(CHARGE_F, 90);
  const cleaned = cleanEvents([{ f: 10, k: 'chg' }, { f: 25, k: 'chg', off: 1 }]);
  assert.deepEqual(cleaned, [{ f: 10, k: 'chg' }, { f: 25, k: 'chg', off: 1 }]);

  const m = flat();
  const sA = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 700, y: 500 - R - 1 }]);
  const wA = new World(m, sA); wA.beginTurn();
  const sB = clone(sA);
  const wB = new World(m, sB);

  wA.runTurn([], { until: 10 });
  wA.step([{ f: 10, k: 'chg' }]);
  assert.equal(sA.chg, 10);
  wA.runTurn([], { until: 25 });
  wA.step([{ f: 25, k: 'chg', off: 1 }]);
  assert.equal(sA.chg, -1);
  wA.runTurn([{ f: 30, k: 'fire', w: 'bugzooka', a: 35, p: 50, face: 1 }]);

  wB.runTurn([
    { f: 10, k: 'chg' },
    { f: 25, k: 'chg', off: 1 },
    { f: 30, k: 'fire', w: 'bugzooka', a: 35, p: 50, face: 1 },
  ]);
  assert.equal(digest(sA), digest(sB));

  const sAi = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 650, y: 500 - R - 1 }]);
  new World(m, sAi).beginTurn();
  const aiEv = planTurn(m, sAi, { level: 'chingon', rnd: () => 0.5 });
  const chg = aiEv.find((e) => e.k === 'chg');
  const fire = aiEv.find((e) => e.k === 'fire');
  if (chg && fire && fire.p !== undefined) {
    assert.equal(fire.f - chg.f, Math.round((fire.p || 100) * (CHARGE_F / 100)));
  }
});

test('parachute crates drift with wind, stay bounded, and settle to rest on land', () => {
  const drop = (wind) => {
    const m = flat();
    const s = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 900, y: 500 - R - 1 }]);
    const w = new World(m, s); w.beginTurn();
    s.wind = wind;
    const c = { id: 900, t: 'crate', what: 'hp', x: 650, y: 120, vx: 0, vy: 0, rest: false, fuse: -1 };
    s.objs.push(c);
    let maxVx = 0;
    for (let i = 0; i < 600 && !c.rest; i++) {
      w.step([]);
      maxVx = Math.max(maxVx, Math.abs(c.vx));
    }
    return { x: c.x, vx: c.vx, rest: c.rest, maxVx };
  };
  const calm = drop(0), right = drop(10), left = drop(-10);
  assert.equal(calm.x, 650); assert.equal(calm.rest, true);
  assert.ok(right.x > 650 + 50 && right.maxVx <= 0.75 && right.rest && right.vx === 0);
  assert.ok(left.x < 650 - 50 && left.maxVx <= 0.75 && left.rest && left.vx === 0);
});

test('carve clears tiny disconnected crater crumbs while keeping anchored ground and matching build()', () => {
  const m = flat();
  // place a 3x3 floating speck strictly inside the crater sweep box, separated from the main floor
  for (let y = 466; y < 469; y++) for (let x = 492; x < 495; x++) m[y * W + x] = 1;
  carve(m, 470, 495, 24);
  for (let y = 466; y < 469; y++) for (let x = 492; x < 495; x++) assert.equal(solidAt(m, x, y), false, 'tiny speck cleared');
  assert.equal(solidAt(m, 430, 505), true, 'anchored terrain preserved');

  // real map: carve + build(seed, theme, carves) match bit-for-bit
  const m1 = generate(42, 'granero');
  const m2 = build(42, 'granero', [[600, 380, 36], [630, 390, 28]]);
  carve(m1, 600, 380, 36); carve(m1, 630, 390, 28);
  assert.deepEqual(m1, m2);
});

test('escopeta gives a direct target punchier horizontal knockback and replays identically', () => {
  const shotAt = (a) => {
    const m = flat();
    const s = lonely(m, [{ x: 400, y: 500 - R - 1 }, { x: 470, y: 500 - R - 1 }]);
    const w = new World(m, s); w.beginTurn();
    const me = w.active, foe = s.bugs.find((b) => b.alive && b.team !== me.team);
    me.x = 400; me.y = 500 - R - 1; me.face = 1;
    foe.x = 470; foe.y = 500 - R - 1;
    const start = clone(s);
    const ev = [{ f: 0, k: 'fire', w: 'escopeta', a, face: 1 }];
    w.step(ev);
    const vx1 = foe.vx;
    w.runTurn([]);
    const wRep = new World(flat(), clone(start));
    wRep.runTurn(ev);
    assert.equal(digest(s), digest(wRep.s));
    return vx1;
  };
  const directVx = shotAt(0), groundVx = shotAt(-12);
  assert.ok(directVx > groundVx && directVx > 2.2, `direct=${directVx}, ground=${groundVx}`);
});
