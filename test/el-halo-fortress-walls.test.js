// El Halo: doorway-only enemies, wall-glitch prevention, single-stair fortresses, and higher deck battlements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match, EYE } from '../server/elhalo/match.js';
import {
  BUILDINGS, OPENINGS, MAP, FORT_ROUTES, FORT_DECK, fortRects,
  terrain, groundAt, collide, stepBody, ceilingAt, fortStairOnly, wallDist, insideSolid, buildingAt,
} from '../server/elhalo/map.js';

const seeded = (seed = 7) => { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
function at(n = 2, names = ['t'], { calm = true } = {}) {
  const m = new Match({ rnd: seeded(7) });
  for (const id of names) m.join(id, { name: id.toUpperCase(), nowMs: 0 });
  m.begin(names[0]); m.emptyWave = true; m.calm = calm;
  m.wave = n - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  return m;
}
const put = (m, id, x, z, y) => {
  const p = m.players.get(id);
  p.x = x; p.z = z; p.y = y !== undefined ? y : groundAt(x, z, 50);
  p.groundY = p.y; p.airT = 0; p.hist = []; p.corr = null; p.launched = false;
  return p;
};
const foe = (m, type, x, z, extra = {}) => {
  const e = m.spawn(type);
  e.x = x; e.z = z; e.y = extra.y !== undefined ? extra.y : groundAt(x, z, 50);
  e.yaw = 0; e.spd = extra.spd ?? e.st.speed; e.hist = []; e.lcool = 99;
  Object.assign(e, extra);
  return e;
};
const crossesBox = (a, b, box, pad = 0) => {
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
  const minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
  return maxX > box.x0 - pad && minX < box.x1 + pad && maxZ > box.z0 - pad && minZ < box.z1 + pad;
};

test('enemies only enter and exit buildings through doorways, never windows, while bullets and grenades still pass through windows', () => {
  const windows = OPENINGS.filter((o) => !o.door);
  assert.ok(windows.length >= 10);

  for (const bd of BUILDINGS) {
    const win = windows.find((o) => o.b === bd.id);
    assert.ok(win, `${bd.id} has a window`);
    const m = at(2);
    const cx = (bd.x0 + bd.x1) / 2, cz = (bd.z0 + bd.z1) / 2;
    put(m, 't', cx, cz);
    const e = foe(m, 'luchador', win.out.x + win.nx * 2, win.out.z + win.nz * 2);
    let crossedWindow = false;
    for (let i = 0; i < 160; i++) {
      const prev = { x: e.x, z: e.z };
      m.tick(0.1);
      if (crossesBox(prev, e, win.box)) crossedWindow = true;
      if (buildingAt(e.x, e.z)?.id === bd.id && Math.hypot(e.x - cx, e.z - cz) < 2) break;
    }
    assert.equal(crossedWindow, false, `${bd.id}: enemy never crossed a window`);
    assert.equal(buildingAt(e.x, e.z)?.id, bd.id, `${bd.id}: enemy entered via doorway`);
  }

  // shoving an enemy straight into an open window stops at the sill/window plane
  const win = windows.find((o) => o.b === 'michoacana' && o.side === 'w');
  const m = at(2);
  const p = put(m, 't', win.in.x, win.in.z);
  const e = foe(m, 'luchador', win.out.x, win.out.z, { spd: 0 });
  m.hurtEnemy(e, 10, 'melee', p, p, { push: 3.0 });
  assert.ok(!buildingAt(e.x, e.z), `shove did not push enemy through window (${e.x.toFixed(2)}, ${e.z.toFixed(2)})`);

  // bullets and grenades still pass cleanly through open windows
  const d = { x: win.out.x - win.in.x, y: 0, z: win.out.z - win.in.z };
  const l = Math.hypot(d.x, d.z);
  assert.ok(wallDist({ x: win.in.x, y: win.y0 + 0.5, z: win.in.z }, { x: d.x / l, y: 0, z: d.z / l }, l) >= l - 0.01);
});

test('anti-wall-glitch: stepBody, fast sprints, lunges, knockbacks, window jumps, Bufadora air and jeep exits never pass through walls', () => {
  // 1. stepBody stops fast 2m horizontal displacement across a 0.45m mission wall
  const bd = BUILDINGS.find((b) => b.id === 'mision');
  const wallZ = -24; // solid west wall at x = -20..-19.55
  const o = { x: bd.x0 - 0.9, z: wallZ };
  const y = groundAt(o.x, o.z, 50);
  stepBody(o, 2.2, 0, 0.38, y, 1.8);
  assert.ok(o.x <= bd.x0 - 0.37, `stepBody stopped outside west wall (x=${o.x.toFixed(2)})`);
  assert.ok(!insideSolid({ x: o.x, y: y + 0.8, z: o.z }));

  // 2. server move() rejects/clamps schnuttin sprint, window jumps at all heights, and Bufadora air through walls
  const m = at(2);
  const p = put(m, 't', bd.x0 - 0.8, wallZ);
  m.grantPower(p, 'schnuttin');
  let now = 5000;
  p.lastIn = now;
  m.input('t', { p: [bd.x0 + 1.4, p.y, wallZ] }, (now += 100));
  assert.ok(p.x < bd.x0, `schnuttin sprint stopped outside mission wall (x=${p.x.toFixed(2)})`);

  // window jump at every height against a window sill/lintel
  const win = OPENINGS.find((o2) => o2.b === 'michoacana' && o2.side === 'n');
  for (const dy of [0, 0.3, 0.6, 0.9, 1.2]) {
    put(m, 't', win.out.x, win.out.z);
    p.lastIn = now;
    m.input('t', { p: [win.in.x, p.y + dy, win.in.z] }, (now += 200));
    assert.ok(!buildingAt(p.x, p.z) || Math.abs(p.z - win.in.z) > 0.5, `could not jump straight through window at dy=${dy}`);
  }

  // 3. Bufadora launched player cannot clip through a fort wall mid-air
  const f = fortRects[0];
  put(m, 't', f.x0 - 1.0, (f.z0 + f.z1) / 2, f.y + 1.0);
  p.launched = true;
  p.lastIn = now;
  m.input('t', { p: [f.x0 + 1.5, f.y + 1.5, (f.z0 + f.z1) / 2] }, (now += 300));
  assert.ok(p.x <= f.x0 - 0.3, `Bufadora air clamped outside fort wall (x=${p.x.toFixed(2)})`);

  // 4. Volador / La Doña slam knockback stops at walls instead of knocking players inside/through
  const m2 = at(3);
  const q = put(m2, 't', bd.x0 - 0.9, wallZ);
  const g = foe(m2, 'gordo', bd.x0 - 2.2, wallZ, { spd: 0, lcool: 0 });
  g.leapS = { ph: 'air', t: g.st.leap.air - 0.01, dur: g.st.leap.air, from: { x: g.x, y: g.y, z: g.z }, to: { x: bd.x0 - 1.5, y: q.y, z: wallZ }, apex: 1.5 };
  m2.leapStep(g, 0.05, [q]);
  assert.ok(q.x <= bd.x0 - 0.35 && !insideSolid({ x: q.x, y: q.y + 0.6, z: q.z }), `slam knockback stopped at wall (x=${q.x.toFixed(2)})`);

  // 5. Jeep exit next to a wall does not teleport player inside or past the wall
  const m3 = at(15);
  const drv = put(m3, 't', bd.x0 - 1.5, wallZ);
  m3.spawnJeep();
  m3.jeep.x = bd.x0 - 1.5; m3.jeep.z = wallZ; m3.jeep.y = groundAt(m3.jeep.x, m3.jeep.z, 50); m3.jeep.yaw = 0; // driver exits -x (away), gunner exits +x (toward wall)
  m3.enterJeep(drv);
  m3.join('j', { name: 'J', nowMs: 0 });
  const gun = put(m3, 'j', bd.x0 - 2.0, wallZ);
  m3.enterJeep(gun);
  m3.exitJeep(gun);
  assert.ok(gun.x < bd.x0 && !insideSolid({ x: gun.x, y: gun.y + 0.5, z: gun.z }), `gunner exit did not clip into mission wall (x=${gun.x.toFixed(2)})`);

  // 6. Ceiling stops jump inside a doorway at the lintel
  const door = OPENINGS.find((o2) => o2.b === 'mision' && o2.door);
  const ceil = ceilingAt(door.x, door.z, door.y, 1.8);
  assert.ok(ceil < door.y + 2.5, `doorway lintel ceiling detected (${ceil})`);
});

test('fortresses have one staircase, stair-only deck entry, higher cover battlements, and enemies walk back down when you drop', () => {
  for (const f of fortRects) {
    assert.equal(FORT_ROUTES[f.id].length, 1, `${f.id} has exactly one staircase`);
    const steps = MAP.boxes.filter((b) => b.b === f.id && b.k === 'step');
    assert.equal(steps.length, 8, `${f.id} has 7 steps + 1 top landing`);
    for (const st of steps) assert.ok(st.x1 - st.x0 >= 2.0 - 1e-6, `${f.id} stair is at least 2.0m wide for La Doña`);
    const parapets = MAP.boxes.filter((b) => b.b === f.id && b.k === 'parapet');
    assert.ok(parapets.length >= 20, `${f.id} has solid parapets, merlons, and stair guard walls`);

    // groundAt never puts anyone on top of a parapet or wall (returns deck height, not merlon top)
    const southPara = parapets.find((p) => Math.abs((p.z0 + p.z1) / 2 - (f.id === 'norte' ? -48.21 : 48.21)) < 0.3 && p.y1 > f.y + FORT_DECK + 1.0);
    assert.ok(southPara, `${f.id} has a merlon on the canyon-facing parapet`);
    const mx = (southPara.x0 + southPara.x1) / 2, mz = (southPara.z0 + southPara.z1) / 2;
    assert.ok(groundAt(mx, mz, f.y + 8) <= f.y + FORT_DECK + 0.01, 'cannot stand on top of parapet/merlons');

    // higher cover check: crouched player behind merlon is shielded from canyon-level shot, standing eye clears embrasure
    const deckY = f.y + FORT_DECK;
    const canyonShooter = { x: mx, y: terrain(mx, f.id === 'norte' ? -25 : 25) + EYE, z: f.id === 'norte' ? -25 : 25 };
    const behindMerlon = { x: mx, y: deckY + 1.05, z: f.id === 'norte' ? -49.5 : 49.5 };
    const toMerlon = { x: behindMerlon.x - canyonShooter.x, y: behindMerlon.y - canyonShooter.y, z: behindMerlon.z - canyonShooter.z };
    const lm = Math.hypot(toMerlon.x, toMerlon.y, toMerlon.z);
    assert.ok(wallDist(canyonShooter, { x: toMerlon.x / lm, y: toMerlon.y / lm, z: toMerlon.z / lm }, lm) < lm - 0.3, `${f.id} merlon blocks canyon fire at crouch height`);

    // embrasure gap allows standing eye height on deck to shoot down into canyon
    const embX = f.id === 'norte' ? 0.7 : -0.7; // between [0.2, 1.2] on norte (mirrored on sur)
    const standEye = { x: embX, y: deckY + EYE, z: f.id === 'norte' ? -49.2 : 49.2 };
    const target = { x: embX, y: terrain(embX, f.id === 'norte' ? -25 : 25) + 1.0, z: f.id === 'norte' ? -25 : 25 };
    const toCan = { x: target.x - standEye.x, y: target.y - standEye.y, z: target.z - standEye.z };
    const lc = Math.hypot(toCan.x, toCan.y, toCan.z);
    assert.ok(wallDist(standEye, { x: toCan.x / lc, y: toCan.y / lc, z: toCan.z / lc }, lc) >= lc - 0.2, `${f.id} standing eye shoots cleanly over embrasure`);
  }

  // fortStairOnly blocks landing on a fort deck from outside (unless entering from the top stair landing)
  const fn = fortRects[0];
  const outsidePos = { x: 0, z: fn.z1 - 0.5 };
  fortStairOnly(outsidePos, 0, fn.z1 + 1.5, fn.y, 0.38, fn.y + FORT_DECK + 0.1);
  assert.ok(outsidePos.z >= fn.z1 + 0.37, `fortStairOnly pushed outside deck entry back (z=${outsidePos.z.toFixed(2)})`);

  // volador cannot leap from canyon floor up onto a fort deck, nor across fort walls
  const m = at(2);
  const p = put(m, 't', 0, -53, fn.y + FORT_DECK);
  const v = foe(m, 'volador', 0, -38, { lcool: 0, spd: 0 });
  for (let i = 0; i < 20; i++) { m.tick(0.1); assert.ok(!v.leapS, 'volador cannot leap from ground onto fort deck'); }

  // an enemy up on the fort deck walks back down the staircase when the player drops to the canyon floor
  const e = foe(m, 'granjero', 0, -53, { y: fn.y + FORT_DECK });
  put(m, 't', 0, -34);
  run(m, 14);
  assert.ok(e.y < fn.y + 1.0 && e.z > -49, `enemy walked down the staircase (${e.x.toFixed(1)}, ${e.y.toFixed(1)}, ${e.z.toFixed(1)})`);
});
