// El Halo Canyon v4: Halo-inspired enemy HP tiers & softer high-wave counts, obstacle clearance around
// buildings/stairs, strictly downhill river through fort culvert arches with north spring waterfall and south
// drainage cavern, non-flicker truck tunnel geometry, climbable Misión Bell Tower (players + AI), organic
// non-square canyon outline, East Side Cave loop (La Cueva del Eco), and West High Pass (El Paso Alto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { abutment, ridgeStone } from '../client/src/mines/elhalo/scenery.js';
import { fbm2 } from '../client/src/mines/elhalo/textures.js';
import { CREST, DAM, RIDGE_FACE, TUNNELS } from '../server/elhalo/map.js';
import { Match } from '../server/elhalo/match.js';
import { BOUNDS, STEP, CANYON_POLY, CANYON_WALLS, BUILDINGS, TOWER, REAR_CRATES, MANSION_BRIDGE, TOWER_DECK, TOWER_ROUTE, CAVE, RIDGE_PASS, MAP, OPENINGS, fortRects, towerRect, terrain, groundAt, ceilingAt, insideSolid, inCanyon, stepBody, fortStairOnly, onTowerDeck, onTowerStair, rng as seeded } from '../server/elhalo/map.js';

test('El Paso Alto has a closed shell with both ends facing out', () => {
  for (const low of [true, false]) {
    const ridge = new THREE.Mesh(ridgeStone(RIDGE_FACE, MAP.boxes.filter(b => b.k === 'ridge_face'), terrain, fbm2, low));
    const pos = ridge.geometry.attributes.position;
    const edges = new Set();
    for (let i = 0; i < pos.count; i += 3) {
      const tri = [0,1,2].map(j => new THREE.Vector3().fromBufferAttribute(pos,i+j).toArray().join(','));
      for (let j = 0; j < 3; j++) {
        const a = tri[j], b = tri[(j+1)%3];
        if (!edges.delete(b+'>'+a)) edges.add(a+'>'+b);
      }
    }
    assert.equal(edges.size, 0, 'every triangle edge has an opposing edge');
    for (const sign of [-1,1]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(-28.5,2,sign*(RIDGE_FACE.z1+2)), new THREE.Vector3(0,0,-sign), 0, 3);
      assert.ok(ray.intersectObject(ridge).length, 'visible from the approach at z='+sign*(RIDGE_FACE.z1+2));
    }
  }
});

test('rock seals the west end and leaves the east control room approach open, clear of both truck tunnels', () => {
  for (const low of [true,false]) for (const side of [-1,1]) {
    const rock = new THREE.Mesh(abutment(DAM,side,fbm2,low));
    if (side > 0) {
      const eye = new THREE.Vector3(0,12,-25);
      for (const y of [23,24,25]) {
        const target = new THREE.Vector3(30,y,-70.8).sub(eye);
        const ray = new THREE.Raycaster(eye,target.clone().normalize(),0,target.length());
        assert.ok(ray.intersectObject(rock).length, 'sandstone hides the upper plant landing');
      }
    }
    const a = side*DAM.th;
    const tangent = new THREE.Vector3(side*Math.cos(a),0,side*Math.sin(a));
    for (let r = CREST.r0; r < CREST.r1; r += .25) {
      for (const h of [0,1.6]) {
        const end = new THREE.Vector3(DAM.cx+r*Math.sin(a), CREST.y+h, DAM.cz-r*Math.cos(a));
        const ray = new THREE.Raycaster(end.addScaledVector(tangent,-1),tangent,0,h ? 2 : 1);
        if(side<0) assert.ok(ray.intersectObject(rock).length, 'road end at radius '+r);
        else if(r<DAM.rf+3.1) assert.equal(ray.intersectObject(rock).length,0,'clear control room threshold');
      }
    }
    const t = TUNNELS.find(t => t.z < 0 && t.x*side > 0);
    const dir = new THREE.Vector3(t.nx,0,t.nz);
    for (const u of [-2.5,0,2.5]) {
      const eye = new THREE.Vector3(t.x+u*t.tx,terrain(t.x,t.z)+2,t.z+u*t.tz);
      const ray = new THREE.Raycaster(eye.addScaledVector(dir,-2),dir,0,t.depth+2);
      assert.equal(ray.intersectObject(rock).length,0,'truck clearance');
    }
  }
});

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

test('boulders and solid cacti clear building walls, doors, and fort/tower stairs so enemies do not snag', () => {
  const pads = [
    ...BUILDINGS.map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 })),
    REAR_CRATES, MANSION_BRIDGE,
    ...fortRects.map((f) => ({ x0: f.x0 - 2.3, x1: f.x1 + 2.3, z0: f.z0, z1: f.z1 })),
  ];
  const entries = [
    ...OPENINGS.filter((o) => o.door).map((o) => o.out),
    ...MAP.doors.map((d) => d.out),
    { x: 7.0, z: -47.4 }, { x: -7.0, z: 47.4 }, { x: -18, z: -9.2 },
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

test('Misión Bell Tower is climbable via 2-flight masonry stairs for both players and horde AI', () => {
  assert.equal(onTowerDeck(-12, -33, towerRect.y + TOWER_DECK), towerRect);
  // player walks smoothly step-by-step up TOWER_ROUTE waypoints without getting blocked or stuck
  const pos = { x: TOWER_ROUTE[0].x, z: TOWER_ROUTE[0].z };
  let feet = terrain(pos.x, pos.z); // The lower flight starts inside the nave.
  for (let i = 1; i <= 2; i++) {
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

  // A vertical snap from the ground still bypasses both valid routes.
  const blocked = { x: -12, z: -33 };
  fortStairOnly(blocked, -12, -29, towerRect.y, 0.38, towerRect.y + TOWER_DECK);
  assert.ok(blocked.z >= -31 || blocked.x <= -14.1, 'cannot snap onto bell tower belfry from ground level');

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

  // East Side Cave (La Cueva del Eco): central pillar is solid, roof spans the gallery, gallery at x=34.2 is walkable
  assert.equal(insideSolid({ x: (CAVE.pillar.x0 + CAVE.pillar.x1) / 2, y: 2.0, z: 1.5 }), true, 'cave headland pillar is solid');
  const caveFloor = groundAt(CAVE.mid.x, CAVE.mid.z, 50);
  assert.equal(insideSolid({ x: CAVE.mid.x, y: caveFloor + 1.2, z: CAVE.mid.z }), false, 'cave gallery is open inside');
  const caveCeil = ceilingAt(CAVE.mid.x, CAVE.mid.z, caveFloor, 1.8);
  assert.ok(Math.abs(caveCeil - caveFloor - CAVE.roof.clearH) < .01, `cave roof encloses vaulted headroom (${(caveCeil - caveFloor).toFixed(2)}m)`);

  // Walk through East Cave from northMouth around pillar to southMouth
  const p = { x: CAVE.northMouth.x, z: CAVE.northMouth.z };
  let feet = groundAt(p.x, p.z, 50);
  for (const wp of [{x:35.9,z:-15.2},{x:35.9,z:-4},CAVE.mid,{x:32.8,z:6},{x:32.8,z:17.8}, CAVE.southMouth]) {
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
  // its canyon side is a sheer face: walking west into it from the floor stops at its foot
  for (const z of [-15, -2, 0, 9, 15]) {
    const q = { x: -25, z }; let qy = groundAt(q.x, q.z, 50);
    for (let i = 0; i < 80; i++) { stepBody(q, -0.12, 0, 0.38, qy, 1.8, false); qy = groundAt(q.x, q.z, qy); }
    assert.ok(q.x > -27.5 && qy < 1.5, `El Paso Alto's face stops a climb at z=${z} (x ${q.x.toFixed(2)}, y ${qy.toFixed(2)})`);
  }
});
