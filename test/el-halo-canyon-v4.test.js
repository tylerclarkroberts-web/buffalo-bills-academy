// El Halo Canyon v4: Halo-inspired enemy HP tiers & softer high-wave counts, obstacle clearance around
// buildings/stairs, strictly downhill river through fort culvert arches with north spring waterfall and south
// drainage cavern, non-flicker truck tunnel geometry, climbable Misión Bell Tower (players + AI), organic
// non-square canyon outline, East Side Cave loop (La Cueva del Eco), and West High Pass (El Paso Alto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match, EYE } from '../server/elhalo/match.js';
import {
  BOUNDS, STEP, CANYON_POLY, CANYON_WALLS, BUILDINGS, TOWER, TOWER_DECK, TOWER_ROUTE,
  CAVE, RIDGE_PASS, MAP, OPENINGS, fortRects, towerRect, creekX, creekWaterY, creekBedY,
  terrain, groundAt, ceilingAt, insideSolid, wallDist, inCanyon, stepBody, fortStairOnly,
  onTowerDeck, onTowerStair, rng as seeded,
} from '../server/elhalo/map.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function setup(names = ['t'], seed = 7) {
  const m = new Match({ rnd: seeded(seed) });
  for (const n of names) assert.ok(m.join(n, { name: n.toUpperCase(), nowMs: 0 }).ok);
  assert.ok(m.begin(names[0]).ok);
  m.emptyWave = true; m.calm = true;
  m.wave = 0; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  m.queue = []; m.enemies = [];
  return m;
}
const put = (m, id, x, z, y) => {
  const p = m.players.get(id);
  p.x = x; p.z = z;
  p.y = y !== undefined ? y : groundAt(x, z, 50);
  p.groundY = p.y; p.airT = 0; p.hist = []; p.launched = false;
  return p;
};
const foe = (m, type, x, z, y) => {
  const e = m.spawn(type);
  e.x = x; e.z = z;
  e.y = y !== undefined ? y : groundAt(x, z, 50);
  e.yaw = 0; e.hist = [];
  return e;
};
const run = (m, secs, dt = 0.05) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };

test('Halo-tiered enemy HP progression stays flat per wave while high-wave counts ease slightly', () => {
  const E = L.ENEMIES;
  assert.ok(E.chupacabra.hp >= 70 && E.mariachi.hp >= 75 && E.luchador.hp >= 90);
  assert.ok(E.padre.hp >= 145 && E.granjero.hp >= 200 && E.cucuy.hp >= 540 && E.gordo.hp >= 900);
  assert.ok(E.chupacabra.hp < E.luchador.hp && E.luchador.hp < E.padre.hp && E.padre.hp < E.granjero.hp && E.granjero.hp < E.cucuy.hp && E.cucuy.hp < E.gordo.hp);
  assert.equal(L.waveScale(12).hp, 1);
  assert.ok(L.waveSize(10, 1) < 50 && L.waveSize(15, 1) < 80, 'higher-wave solo counts eased');
  assert.equal(L.waveSize(20, 8), 100);
});

test('boulders and solid cacti clear building walls, doors, and fort/tower stairs so enemies do not snag', () => {
  const pads = [
    ...BUILDINGS.map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 })),
    { x0: -16.2, x1: -7.4, z0: -37.5, z1: -29.8 }, // Misión bell tower + stair wrap
    ...fortRects.map((f) => ({ x0: f.x0 - 2.3, x1: f.x1 + 2.3, z0: f.z0, z1: f.z1 })),
  ];
  const entries = [
    ...OPENINGS.filter((o) => o.door).map((o) => o.out),
    ...MAP.doors.map((d) => d.out),
    { x: 7.0, z: -47.4 }, { x: -7.0, z: 47.4 }, { x: -8.7, z: -28.8 },
    CAVE.northMouth, CAVE.southMouth,
  ];
  const rocks = MAP.circles.filter((c) => c.k === 'rock');
  assert.ok(rocks.length >= 10, `expected natural boulders around canyon (got ${rocks.length})`);
  for (const c of rocks) {
    for (const p of pads) {
      const dx = Math.max(p.x0 - c.x, 0, c.x - p.x1);
      const dz = Math.max(p.z0 - c.z, 0, c.z - p.z1);
      assert.ok(Math.hypot(dx, dz) >= 5.0 + c.r, `boulder at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) too close to building/tower pad`);
    }
    for (const e of entries) {
      assert.ok(Math.hypot(e.x - c.x, e.z - c.z) >= 6.4, `boulder blocks doorway/stair entry (${e.x}, ${e.z})`);
    }
  }
  for (const s of MAP.stops.filter((s) => s.k === 'cactus')) {
    const cx = s.r ? s.x : (s.x0 + s.x1) / 2;
    const cz = s.r ? s.z : (s.z0 + s.z1) / 2;
    for (const p of pads) {
      const dx = Math.max(p.x0 - cx, 0, cx - p.x1);
      const dz = Math.max(p.z0 - cz, 0, cz - p.z1);
      assert.ok(Math.hypot(dx, dz) >= 4.0, `cactus at (${cx.toFixed(1)}, ${cz.toFixed(1)}) too close to building pad`);
    }
  }
});

test('river flows strictly downhill north to south through intentional stone fort culverts', () => {
  let prevWater = Infinity, prevBed = Infinity;
  for (let z = BOUNDS.z0 + 1; z <= BOUNDS.z1 - 1; z += 2) {
    const wy = creekWaterY(z);
    const by = terrain(creekX(z), z);
    assert.ok(wy < prevWater, `water rises at z=${z}: ${wy} >= ${prevWater}`);
    assert.ok(by < prevBed, `creek bed rises at z=${z}: ${by} >= ${prevBed}`);
    assert.ok(wy > by + 0.15, `water submerged beneath bed at z=${z}`);
    prevWater = wy; prevBed = by;
  }
  // creek narrows straight along x = 0 cleanly inside both forts' 3.2m stone culvert arches (front & rear of each fort)
  assert.equal(MAP.arches.length, 4);
  for (const z of [-53, 53]) {
    assert.ok(Math.abs(creekX(z)) < 1e-6, `creek shifts off culvert axis at z=${z}: ${creekX(z)}`);
    const y = groundAt(0, z, 2) + 1.0;
    assert.equal(insideSolid({ x: 0, y, z }), false, `fort culvert z=${z} must be open`);
    assert.ok(wallDist({ x: 0, y, z: z - 6 }, { x: 0, y: 0, z: 1 }, 12, true) >= 12, `straight sight & flow through fort culvert z=${z}`);
  }
});

test('world renders north waterfall, south drainage cavern, fort culvert arches, and non-flickering tunnel portals', () => {
  const world = src('client/src/mines/elhalo/world.js');
  assert.match(world, /El Manantial[\s\S]*wfGeo/, 'north headwall spring waterfall');
  assert.match(world, /La Boca del Río/, 'south drainage cavern portal for river exit');
  assert.match(world, /if \(inTun \|\| inCav\) y -= 1\.8/, 'ground skirt depressed beneath truck & river portals to eliminate flicker');
  assert.match(world, /tn\.z \+ 0\.40/, 'rear tunnel bore offset avoids coplanar masonry flicker');
  assert.match(world, /f\.arches/, 'fort culvert arch masonry built into fort fronts');
});

test('Misión Bell Tower is climbable via 2-flight masonry stairs for both players and horde AI', () => {
  assert.equal(onTowerDeck(-12, -33, towerRect.y + TOWER_DECK), towerRect);
  // player walks smoothly step-by-step up TOWER_ROUTE waypoints without getting blocked or stuck
  const pos = { x: TOWER_ROUTE[0].x, z: TOWER_ROUTE[0].z };
  let feet = groundAt(pos.x, pos.z, 50);
  for (let i = 1; i < TOWER_ROUTE.length; i++) {
    const dest = TOWER_ROUTE[i];
    const dist = Math.hypot(dest.x - pos.x, dest.z - pos.z);
    const steps = Math.max(1, Math.ceil(dist / 0.25));
    const sx = (dest.x - pos.x) / steps, sz = (dest.z - pos.z) / steps;
    for (let s = 0; s < steps; s++) {
      stepBody(pos, sx, sz, 0.38, feet, 1.8, false);
      const nextFeet = groundAt(pos.x, pos.z, feet);
      assert.ok(nextFeet - feet <= STEP + 1e-6, `stair step too tall at waypoint ${i}: ${nextFeet - feet}`);
      feet = nextFeet;
    }
  }
  assert.ok(onTowerDeck(pos.x, pos.z, feet), `player reached belfry deck (${pos.x.toFixed(2)}, ${feet.toFixed(2)}, ${pos.z.toFixed(2)})`);
  assert.ok(ceilingAt(pos.x, pos.z, feet, 1.8) > feet + 2.5 && ceilingAt(pos.x, pos.z, feet, 1.8) < Infinity, 'belfry overhead canopy encloses roof headroom');

  // fortStairOnly blocks hopping directly from plaza level onto tower top from outside NW landing
  const blocked = { x: -12, z: -33 };
  fortStairOnly(blocked, -12, -29, towerRect.y, 0.38, towerRect.y + TOWER_DECK);
  assert.ok(blocked.z >= -31 || blocked.x <= -14.1, 'cannot hop directly onto bell tower belfry without using stairs');

  // Enemy AI climbs the bell tower stairs to reach a player in the belfry, then walks back down when player drops
  const m = setup();
  put(m, 't', -12, -33, towerRect.y + TOWER_DECK);
  const f = foe(m, 'luchador', -8.7, -27.5);
  let climbed = false;
  for (let i = 0; i < 160; i++) {
    run(m, 0.1, 0.05);
    if (onTowerDeck(f.x, f.z, f.y) || (onTowerStair(f.x, f.z, f.y) && f.y > towerRect.y + 4.0)) climbed = true;
    if (f.y > towerRect.y + TOWER.h - 0.5) { f.hp = 9999; }
    if (climbed && Math.hypot(f.x - -12, f.z - -33) < 2.2) break;
  }
  assert.ok(climbed && f.y >= towerRect.y + TOWER.h - 0.8, `enemy climbed bell tower stairs to belfry (y=${f.y.toFixed(2)})`);

  // player drops to east plaza; enemy walks back down the tower stairs toward ground level
  put(m, 't', -2, -24);
  for (let i = 0; i < 160; i++) {
    run(m, 0.1, 0.05);
    if (f.y < towerRect.y + 1.2) break;
  }
  assert.ok(f.y < towerRect.y + 1.5, `enemy descended bell tower stairs after player left (y=${f.y.toFixed(2)})`);
});

test('canyon is an organic non-square polygon with East Cave loop and West High Pass', () => {
  assert.ok(CANYON_POLY.length >= 24 && CANYON_WALLS.length === CANYON_POLY.length);
  // corners are tapered inside bounding rectangle
  assert.equal(inCanyon(BOUNDS.x1 - 1, BOUNDS.z0 + 1, 0.4), false, 'NE bounding corner is outside tapered canyon wall');
  assert.equal(inCanyon(BOUNDS.x0 + 1, BOUNDS.z1 - 1, 0.4), false, 'SW bounding corner is outside tapered canyon wall');

  // East Side Cave (La Cueva del Eco): central pillar is solid, roof spans x=[25.8..38.6], gallery at x=34.2 is walkable
  assert.equal(insideSolid({ x: (CAVE.pillar.x0 + CAVE.pillar.x1) / 2, y: 2.0, z: 1.5 }), true, 'cave headland pillar is solid');
  const caveFloor = groundAt(CAVE.mid.x, CAVE.mid.z, 50);
  assert.equal(insideSolid({ x: CAVE.mid.x, y: caveFloor + 1.2, z: CAVE.mid.z }), false, 'cave gallery is open inside');
  const caveCeil = ceilingAt(CAVE.mid.x, CAVE.mid.z, caveFloor, 1.8);
  assert.ok(caveCeil < caveFloor + 6 && caveCeil > caveFloor + 3.5, `cave roof encloses vaulted headroom (${(caveCeil - caveFloor).toFixed(2)}m)`);

  // Walk through East Cave from northMouth around pillar to southMouth
  const p = { x: CAVE.northMouth.x, z: CAVE.northMouth.z };
  let feet = groundAt(p.x, p.z, 50);
  for (const wp of [CAVE.mid, CAVE.southMouth]) {
    const steps = Math.ceil(Math.hypot(wp.x - p.x, wp.z - p.z) / 0.3);
    const sx = (wp.x - p.x) / steps, sz = (wp.z - p.z) / steps;
    for (let i = 0; i < steps; i++) {
      stepBody(p, sx, sz, 0.38, feet, 1.8, false);
      const ny = groundAt(p.x, p.z, feet);
      assert.ok(ny - feet <= STEP, 'smooth cave floor');
      feet = ny;
    }
  }
  assert.ok(Math.hypot(p.x - CAVE.southMouth.x, p.z - CAVE.southMouth.z) < 0.8, 'walked all the way through La Cueva del Eco');

  // West High Cliff Pass (El Paso Alto): elevated plateau walkable smoothly up north/south approaches
  const crestY = terrain(-32, 0), plazaY = terrain(-10, 0);
  assert.ok(crestY - plazaY >= RIDGE_PASS.lift - 1.0, `El Paso Alto rises clearly above plaza (+${(crestY - plazaY).toFixed(2)}m)`);
  let prev = terrain(-32, -20);
  for (let z = -19.5; z <= 20; z += 0.5) {
    const h = terrain(-32, z);
    assert.ok(Math.abs(h - prev) <= STEP, `El Paso Alto ramp at z=${z} is cleanly walkable (${Math.abs(h - prev).toFixed(3)}m)`);
    prev = h;
  }
});
