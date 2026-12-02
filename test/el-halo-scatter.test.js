import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, SOLIDS, STEP, TRUCK_PATH, PLAYER_SPAWNS, ENEMY_SPAWNS, AMMO_SPOTS, NADE_SPOTS, collide, groundAt, terrain, segHitsRect } from '../server/elhalo/map.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// walk straight at its middle from the open side of the canyon, a short step at a time: how near did you get?
const walkAt = (c, r = 0.4) => {
  const a = Math.atan2(-c.z, -c.x), o = { x: c.x + Math.cos(a) * 1.6, z: c.z + Math.sin(a) * 1.6 }; let near = Infinity;
  for (let i = 0; i < 40; i++) { o.x -= Math.cos(a) * 0.08; o.z -= Math.sin(a) * 0.08; collide(o, r, terrain(o.x, o.z), 1.8); near = Math.min(near, dist(o, c)); }
  return near;
};

test('El Halo map: cacti and large rocks stop you, a small rock is walked over, a shrub is pushed through', () => {
  const cacti = MAP.plants.filter((p) => p.k !== 'shrub'), shrubs = MAP.plants.filter((p) => p.k === 'shrub');
  assert.ok(cacti.length >= 10 && shrubs.length >= 2, 'the scatter still scatters');
  for (const p of cacti) assert.ok(walkAt(p) >= (p.k === 'nopal' ? 0.99 : 0.63), `${p.k} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is solid`);
  for (const p of shrubs) assert.ok(walkAt(p) < 0.1, 'a shrub is no wall');
  const arm = MAP.plants.find((p) => p.arms?.length), a = arm.arms[0], under = { x: arm.x + a.s * 0.6, z: arm.z + 0.3 }, was = { ...under };
  collide(under, 0.4, arm.y, 1.8);
  assert.ok(dist(under, was) > 0.1, 'a saguaro arm is in your way too');
  let over = 0, blocked = 0;
  for (const c of MAP.stops.filter((q) => q.k === 'talus')) {
    const y = terrain(c.x, c.z);
    if (c.over) { over++; const o = { x: c.x, z: c.z }; collide(o, 0.05, y - 0.6, 1.8); assert.ok(c.y1 <= y + STEP && dist(o, c) < 1e-9, 'a low rock does not push you, even from downhill'); assert.equal(groundAt(c.x, c.z, y), c.y1, 'you stand on it'); }
    else { blocked++; assert.ok(walkAt(c) >= c.r + 0.39, `the large rock at ${c.x.toFixed(1)}, ${c.z.toFixed(1)} stops you (${walkAt(c).toFixed(2)} from a rock of ${c.r.toFixed(2)})`); }
  }
  assert.ok(over >= 5 && blocked >= 5, `both kinds of loose rock exist (${over} low, ${blocked} large)`);
  assert.ok(MAP.stops.every((c) => SOLIDS.includes(c)), 'bullets and the horde meet them as well');
});

test('El Halo map: nothing is scattered onto a spawn, a pickup spot, the truck road or another scattered thing', () => {
  const things = [...MAP.plants.map((p) => ({ ...p, r: 0.6 })), ...MAP.talus];
  for (const t of things) {
    for (const [x, z] of [...PLAYER_SPAWNS, ...ENEMY_SPAWNS, ...AMMO_SPOTS, ...NADE_SPOTS]) assert.ok(dist(t, { x, z }) > 1.4, 'clear of where things appear');
    for (let i = 1; i < TRUCK_PATH.length; i++) assert.ok(!segHitsRect({ x: TRUCK_PATH[i - 1][0], z: TRUCK_PATH[i - 1][1] }, { x: TRUCK_PATH[i][0], z: TRUCK_PATH[i][1] }, { x0: t.x, x1: t.x, z0: t.z, z1: t.z }, 1.5), 'clear of the truck');
    for (const c of MAP.circles) assert.ok(dist(t, c) > c.r, 'not inside a boulder');
  }
  for (let i = 0; i < things.length; i++) for (let j = 0; j < i; j++) assert.ok(dist(things[i], things[j]) > Math.min(things[i].r, things[j].r), 'not inside each other');
});
