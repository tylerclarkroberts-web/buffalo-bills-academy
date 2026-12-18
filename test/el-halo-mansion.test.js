// El Halo: solid roofs, La Mansión's upstairs (stair, upper floor, balcony you can jump off, real windows), and the
// corner tunnels sitting on the rock face.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../server/elhalo/match.js';
import {
  BUILDINGS, OPENINGS, STEP, MAP, MANSION_ROUTE, BALCONY, TUNNELS, ENEMY_SPAWNS,
  groundAt, floorAt, ceilingAt, stepBody, mansionZone, canyonOutDist, inCanyon, rng as seeded,
} from '../server/elhalo/map.js';

const padY = (id) => OPENINGS.find((o) => o.b === id).y;
const mansion = BUILDINGS.find((b) => b.id === 'mansion');

test('roofs are solid: you land on them from above, and things set down indoors stay on the ground floor', () => {
  for (const b of BUILDINGS) {
    // The mission's north edge is now an open stairwell.
    const x = (b.x0 + b.x1) / 2, z = b.id === 'mision' ? (b.z0 + b.z1) / 2 : b.z0 + 1.5, y = padY(b.id);
    assert.ok(Math.abs(groundAt(x, z, y + b.h + 3) - (y + b.h + 0.3)) < 1e-6, `${b.id}: falling onto the roof lands on it`);
    assert.ok(floorAt(x, z) < y + 1.2, `${b.id}: floorAt is the ground floor`);
  }
  // the pepper's spot is inside La Michoacana: it sits on the shop floor, not up on the roof
  const m = new Match({ rnd: seeded(3) });
  assert.ok(m.spawnChile('gigante').y < padY('michoacana') + 1.2);
});

test('La Mansión: up the stair, across the upper floor, out the balcony door, and over the rail', () => {
  const y = padY('mansion'), F = y + mansion.floor;
  const p = { x: MANSION_ROUTE[0].x, z: MANSION_ROUTE[0].z };
  let feet = floorAt(p.x, p.z);
  assert.equal(mansionZone(p.x, p.z, feet), 'ground');
  for (const to of MANSION_ROUTE.slice(1)) {
    const n = Math.ceil(Math.hypot(to.x - p.x, to.z - p.z) / 0.2);
    for (let i = 0; i < n; i++) {
      stepBody(p, (to.x - p.x) / (n - i), (to.z - p.z) / (n - i), 0.32, feet, 1.8);
      const next = groundAt(p.x, p.z, feet);
      assert.ok(next - feet <= STEP + 1e-6, `a step too tall near (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      assert.ok(ceilingAt(p.x, p.z, next, 1.8) >= next + 1.8, `head room near (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      feet = next;
    }
  }
  assert.ok(Math.abs(p.x - MANSION_ROUTE.at(-1).x) < 0.3 && Math.abs(feet - F) < 1e-6, 'out on the balcony');
  assert.equal(mansionZone(p.x, p.z, feet), 'balcony');
  // the rail stops a walk but not a jump (a jump tops out near 1.2 m), and below it is open ground
  const rail = MAP.boxes.find((b) => b.k === 'rail' && b.x0 === BALCONY.x1 - 0.15);
  assert.ok(rail && rail.y1 - F > STEP && rail.y1 - F - STEP < 1.0);
  assert.ok(groundAt(BALCONY.x1 + 1, p.z, F) < y + 1, 'a long drop to the ground past the rail');
  // upstairs windows are real openings in the upper storey
  assert.ok(OPENINGS.filter((o) => o.b === 'mansion' && o.up && !o.door).length >= 8);
});

test('the horde follows a player up La Mansión\'s stair onto the balcony, and back down when they leave', () => {
  const m = new Match({ rnd: seeded(7) });
  assert.ok(m.join('t', { name: 'T', nowMs: 0 }).ok); assert.ok(m.begin('t').ok);
  m.emptyWave = true; m.calm = true; m.wave = 0; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1); m.queue = []; m.enemies = [];
  const y = padY('mansion'), F = y + mansion.floor;
  const p = m.players.get('t'), at = (x, z, yy) => { p.x = x; p.z = z; p.y = yy; p.groundY = yy; p.airT = 0; p.hist = []; };
  at(-7.2, 30, F);
  const e = m.spawn('luchador'); e.x = 0; e.z = 26; e.y = floorAt(0, 26); e.hist = []; e.hp = e.maxHp = 9999;
  let up = false;
  for (let i = 0; i < 600 && !up; i++) { m.tick(0.05); at(-7.2, 30, F); up = mansionZone(e.x, e.z, e.y) === 'balcony'; }
  assert.ok(up, `luchador reached the balcony (stuck at ${e.x.toFixed(1)}, ${e.y.toFixed(1)}, ${e.z.toFixed(1)}, ${mansionZone(e.x, e.z, e.y)})`);
  let down = false;
  for (let i = 0; i < 600 && !down; i++) { m.tick(0.05); at(0, 20, floorAt(0, 20)); down = e.y < y + 0.5 && !mansionZone(e.x, e.z, e.y); }
  assert.ok(down, `luchador came back down and out (at ${e.x.toFixed(1)}, ${e.y.toFixed(1)}, ${e.z.toFixed(1)})`);
});

test('the four tunnels are set into the corners\' rock face, with their spawn points just in front', () => {
  assert.equal(TUNNELS.length, 4);
  for (const [i, a] of TUNNELS.entries()) {
    assert.ok(Math.abs(a.nx) > 0.5 && Math.abs(a.nz) > 0.5, `tunnel ${i} is in a corner`);
    assert.ok(canyonOutDist(a.x + a.nx * 0.01, a.z + a.nz * 0.01) < 0.05 && !inCanyon(a.x + a.nx * 0.05, a.z + a.nz * 0.05), `tunnel ${i} sits on the cliff line`);
    const [sx, sz] = ENEMY_SPAWNS[i];
    assert.ok(inCanyon(sx, sz, 1), `spawn ${i} is open ground in front of its tunnel`);
  }
});
