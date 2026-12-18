import { impactScars } from '../client/src/mines/elhalo/impactScars.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { Match } from '../server/elhalo/match.js';
import {
  MAP, CAVE, terrain, BUILDINGS, START_BELL, ENEMY_TUNNELS, ENEMY_SPAWNS,
  OVERSHIELD_SPOT, fortRects, floorAt, groundAt, insideSolid, inCanyon,
} from '../server/elhalo/map.js';
import { WEAPONS, SHOVE, ENEMIES, OVERSHIELD, EQUIP, EQUIP_IDS } from '../server/elhalo/rules.js';
import { dogsAt } from '../server/elhalo/critters.js';
import { picadoSpans, buildWorld } from '../client/src/mines/elhalo/world.js';
import { makeBarrel, makeViewModels, makePickup, makeEquipField, makeNeedle, makeRocket } from '../client/src/mines/elhalo/models.js';
import { reloadCues, reloadPose, RELOADS } from '../client/src/mines/elhalo/gunfeel.js';
import { inlay } from '../client/src/mines/elhalo/finishes.js';

let clock = 1000;
function setup(ids = ['a']) {
  const m = new Match({ emptyWave: true, calm: true });
  for (const id of ids) m.join(id, { name: id.toUpperCase(), nowMs: 0 });
  m.begin(ids[0]);
  m.phase = 'wave';
  m.wave = 3;
  m.phaseUntil = m.t + 60;
  return m;
}
function put(m, id, x, z, yaw = 0, pitch = 0) {
  const p = m.players.get(id);
  const y = groundAt(x, z, 50);
  p.x = x; p.y = y; p.z = z; p.groundY = y; p.yaw = yaw; p.pitch = pitch;
  p.P.shield = p.shMax || 100; p.P.health = 100; p.P.dead = false; p.state = 'alive';
  return p;
}
function aimAt(from, tx, ty, tz) {
  const ox = from.x, oy = from.y + 1.62, oz = from.z;
  const dx = tx - ox, dy = ty - oy, dz = tz - oz, l = Math.hypot(dx, dy, dz) || 1;
  return ['s', ox, oy, oz, dx / l, dy / l, dz / l];
}

test('papel picado spans anchor cleanly to canyon buildings and forts', () => {
  const spans = picadoSpans();
  assert.ok(spans.length >= 9, 'each structure keeps its anchored bunting spans');
  const boxes = new Map();
  for (const b of BUILDINGS) boxes.set(b.id, { x0: b.x0 - 1.2, x1: b.x1 + 1.2, z0: b.z0 - 1.2, z1: b.z1 + 1.2 });
  for (const f of fortRects) boxes.set(f.id, { x0: f.x0 - 1.5, x1: f.x1 + 1.5, z0: f.z0 - 1.5, z1: f.z1 + 1.5 });
  const inBox = (pt, r) => pt[0] >= r.x0 && pt[0] <= r.x1 && pt[2] >= r.z0 && pt[2] <= r.z1;

  for (const sp of spans) {
    assert.ok(sp.a.length === 3 && sp.end.length === 3);
    assert.ok(sp.a[1] > 2.2 && sp.end[1] > 2.2, `${sp.b} bunting sits overhead`);
    const b = boxes.get(sp.b);
    assert.ok(b, `span references real structure ${sp.b}`);
    assert.ok(inBox(sp.a, b), `${sp.b} start point attaches to structure`);
    assert.ok(inBox(sp.end, b), `${sp.b} end point attaches to structure`);
  }

  const worldSrc = fs.readFileSync(new URL('../client/src/mines/elhalo/world.js', import.meta.url), 'utf8');
  const skySrc = worldSrc.slice(worldSrc.indexOf('function buildSky'));
  assert.equal(/ConeGeometry/.test(skySrc), false, 'distant background hills in buildSky do not use sharp ConeGeometry pyramids');
});

test('impacts follow cactus and rock surfaces and both portals have solid brows over open passages', () => {
  withCanvas(() => {
    const scene = new THREE.Scene();
    const world=buildWorld(scene);
    const scars=impactScars(scene,true);
    for (const k of ['nopal','saguaro','rock']) {
      const target=k==='rock' ? MAP.circles.find(c=>c.k===k) : MAP.plants.find(c=>c.k===k);
      const {x,z}=target, y=k==='rock' ? (target.y0+target.y1)/2 : target.y+.55;
      const ray=new THREE.Vector3(0,0,1);
      const o=new THREE.Vector3(x,y,z-4);
      const proxy=o.clone().addScaledVector(ray,4-(target.r ?? .4));
      const hit=scars.conform(world,o,ray,proxy.z-o.z,.08,proxy);
      assert.ok(hit, k+' has a visible surface');
      assert.ok(hit.n.dot(ray)<=0);
      const patch=scene.children.at(-1).geometry;
      const pos=patch.attributes.position;
      const face=new THREE.Triangle(), q=new THREE.Vector3();
      let min=Infinity;
      for(let i=0;i<patch.drawRange.count;i+=3) {
        face.setFromAttributeAndIndices(pos,i,i+1,i+2);
        min=Math.min(min,face.closestPointToPoint(hit.p,q).distanceTo(hit.p));
      }
      assert.ok(min<.0001,k+' stamp touches the hit surface');
      scars.clear();
    }
    const rock = scene.getObjectByName('Canyon sandstone');
    const floor = terrain(CAVE.mid.x, CAVE.mid.z);
    for (const dir of [1, -1]) {
      const hits = (x, height) => new THREE.Raycaster(
        new THREE.Vector3(x, floor + height, dir === 1 ? -30 : 33),
        new THREE.Vector3(0, 0, dir), 0, 12,
      ).intersectObject(rock);
      for (const x of [32, 34, 36]) {
        assert.ok(hits(x, CAVE.roof.clearH + 2).length, 'sky gap above portal at x=' + x);
        assert.equal(hits(x, 1.65).length, 0, 'blocked portal at x=' + x);
      }
    }
  });
});

test('rolling tepache barrels share the deck artwork but reset hidden state and rotation', () => {
  withCanvas(() => {
    const deck = makeBarrel();
    deck.visible = false;
    deck.rotation.x = 1;
    const roll = makeBarrel(deck);
    assert.equal(roll.visible, true);
    assert.equal(roll.rotation.x, 0);
    assert.equal(roll.children[0].geometry, deck.children[0].geometry);
    assert.equal(roll.children[0].material, deck.children[0].material);
    assert.equal(deck.rotation.x, 1);
  });
});

function withCanvas(run) {
  const prevDoc = globalThis.document;
  const ctxProxy = () => new Proxy({}, {
    get: (_, k) => {
      if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray((w || 64) * (h || 64) * 4) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'measureText') return (s) => ({ width: (s?.length || 1) * 8 });
      return () => {};
    },
  });
  globalThis.document = { createElement: () => ({ width: 64, height: 64, getContext: ctxProxy }) };
  try {
    run();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
}

test('enemies always spawn from cliff or road tunnels, never in open mid-canyon', () => {
  assert.ok(ENEMY_TUNNELS.length === 4 && ENEMY_SPAWNS.length === ENEMY_TUNNELS.length);
  const m = setup(['a', 'b']);
  put(m, 'a', 0, 0);
  put(m, 'b', 18, -34);
  for (let i = 0; i < 60; i++) {
    const type = i % 3 === 0 ? 'mariachi' : i % 3 === 1 ? 'chupacabra' : 'luchador';
    const e = m.spawn(type);
    assert.ok(inCanyon(e.x, e.z, -0.5), 'spawned inside canyon bounds');
    assert.ok(!insideSolid({ x: e.x, y: e.y + 0.8, z: e.z }), 'spawn not stuck inside rock/wall');
    const nearest = Math.min(...ENEMY_TUNNELS.map((tn) => Math.hypot(e.x - (tn.x - tn.nx * 2), e.z - (tn.z - tn.nz * 2))));
    assert.ok(nearest < 4.5, `enemy (${e.x.toFixed(1)}, ${e.z.toFixed(1)}) spawned from a tunnel mouth (dist ${nearest.toFixed(2)})`);
  }
});

test('la escopetita: 2-round rapid break-action double barrel with heavy punch and simplified shotgun models', () => {
  const db = WEAPONS.escopetita;
  assert.equal(db.mag, 2, 'double barrel holds 2 rounds');
  assert.ok(db.rate >= 5, 'both barrels fire rapidly right after one another');
  assert.ok(db.pellets * db.damage >= 350, 'double barrel hits hard per blast');

  const m = setup(['a']);
  const p = put(m, 'a', 0, 0);
  m.takeWeapon(p, 'escopetita');
  assert.equal(p.w, 'escopetita');
  assert.equal(p.P.weapons.escopetita.mag, 2);

  const e = m.spawn('luchador');
  e.x = 0; e.z = -3.2; e.y = groundAt(e.x, e.z, 50); e.hp = 380; e.maxHp = 380; e.hist = [];
  m.input('a', { ev: [aimAt(p, e.x, e.y + 1, e.z), aimAt(p, e.x, e.y + 1, e.z)] }, (clock += 200));
  assert.equal(p.P.weapons.escopetita.mag, 0, 'two immediate shots empty both barrels');
  assert.ok(e.dead, 'point-blank double-barrel blast finishes a tough target');

  const g = new Proxy({}, { get: (o, k) => (o[k] ||= []) });
  inlay(g, (geo) => geo);
  assert.deepEqual(g.escopeta || [], [], 'pump shotgun keeps a clean model without filigree overlays');
  assert.deepEqual(g.escopetita || [], [], 'double barrel keeps a clean model without filigree overlays');

  const vm = makeViewModels();
  assert.ok(vm.parts.escopetita.barrels, 'double barrel has hinged barrels group');
  assert.ok(vm.parts.escopetita.shell && vm.parts.escopetita.shell.parent === vm.parts.escopetita.barrels, 'twin shells ride in the hinged barrel breech');
  assert.deepEqual(reloadCues('shells', 0, 1, 'escopetita'), RELOADS.break.map((c) => c[1]));
  const mid = reloadPose('shells', 0.45, 'escopetita');
  assert.ok(mid.ventOpen > 0.7 && mid.shellIn > 0.5, 'break-action tilts open and feeds twin shells');
});

test('overshield spawns on West High Pass, adds +100 fading shield, shields horde hits briefly while charging, and respawns', () => {
  const m = setup(['a']);
  const p = put(m, 'a', 0, 0);
  const s0 = m.snapshot();
  assert.ok(Array.isArray(s0.os), 'overshield starts ready on West High Pass');
  assert.equal(Math.hypot(s0.os[0] - OVERSHIELD_SPOT.x, s0.os[2] - OVERSHIELD_SPOT.z) < 0.1, true);

  p.x = OVERSHIELD_SPOT.x; p.z = OVERSHIELD_SPOT.z; p.y = groundAt(p.x, p.z, 50);
  m.tick(0.1);
  assert.equal(Math.round(p.P.shield), 100 + OVERSHIELD.bonus, 'player gains +100 overshield');
  assert.equal(m.snapshot().os, 0, 'pedestal empties once claimed');
  assert.ok(m.snapshot().pl.find((r) => r[0] === 'a')[7] & 1024, 'snapshot broadcasts active overshield bit');

  // While charging, horde hits bounce without stripping shield/HP
  m.calm = false;
  m.hurtPlayer(p, 50, { x: p.x, z: p.z - 2 }, null, 'melee');
  assert.equal(Math.round(p.P.shield), 100 + OVERSHIELD.bonus, 'charge window blocks horde hit');
  m.calm = true;

  // Past charge window, overshield decays steadily back down to normal shMax (100)
  for (let i = 0; i < 60; i++) m.tick(1);
  assert.equal(p.P.shield, 100, 'overshield decays down to base shield cap, never below');

  // Respawns after full respawn timer (stepped off the pedestal, or it is taken straight back)
  put(m, 'a', 0, 0);
  for (let i = 0; i < Math.ceil(OVERSHIELD.respawn); i++) m.tick(1);
  assert.ok(Array.isArray(m.snapshot().os), 'overshield respawns on pedestal');
});

test('El Toro third seat lets a shotgun rider keep, swap, and fire carried weapons and throw grenades', () => {
  const m = setup(['a', 'b', 'c']);
  m.jeep = { x: 0, y: groundAt(0, 0, 50), z: 0, yaw: 0, spd: 0, driver: null, gunner: null, passenger: null, ty: 0, tp: 0, corr: null };
  put(m, 'a', 1.5, 0);
  put(m, 'b', -1.5, 0);
  const c = put(m, 'c', 0, 1.5);
  m.takeWeapon(c, 'escopetita');

  for (const id of ['a', 'b', 'c']) {
    m.input(id, { act: true }, (clock += 100));
    m.tick(0.05);
    m.input(id, { act: false }, (clock += 100));
  }
  assert.equal(c.seat, 'p', 'third player rides in El Toro shotgun seat');
  assert.equal(c.w, 'escopetita', 'shotgun passenger keeps their own weapon');

  const foe = m.spawn('luchador');
  foe.x = c.x; foe.z = c.z - 4.5; foe.y = groundAt(foe.x, foe.z, 50); foe.hp = 100; foe.hist = [];
  m.input('c', { yaw: 0, ev: [aimAt(c, foe.x, foe.y + 1, foe.z), ['g', c.x, c.y + 1.5, c.z, 'frag']] }, (clock += 200));
  assert.ok(foe.hp < 100, 'shotgun passenger shoots carried weapons from El Toro');
  assert.equal(m.nades.length, 1, 'shotgun passenger can throw grenades');
});

test('one-shot equipment: bubble shield blocks shots, regenerator heals, power drain stuns and blasts, consumed on use', () => {
  const m = setup(['a', 'b']);
  m.ff = true;
  const a = put(m, 'a', 0, 0);
  const b = put(m, 'b', 0, -10);

  // Bubble Shield blocks shots & projectiles across the dome
  a.equip = 'burbuja';
  m.input('a', { ev: [['eq', 0, 0, -1]] }, (clock += 100));
  assert.equal(a.equip, null, 'equipment consumed on deployment');
  assert.equal(m.equips.length, 1);
  assert.equal(m.snapshot().eq[0][1], 'burbuja');

  const bSh0 = b.P.shield;
  b.tokens = 5;
  m.input('a', { ev: [aimAt(a, b.x, b.y + 1.2, b.z)] }, (clock += 100));
  assert.equal(b.P.shield, bSh0, 'bubble shield stops outgoing hitscan rounds');
  m.input('b', { ev: [aimAt(b, a.x, a.y + 1.2, a.z)] }, (clock += 100));
  assert.equal(a.P.shield, 100, 'bubble shield stops incoming hitscan rounds');

  // Enemy note stops at bubble shield
  m.notes.push({ id: 901, kind: 0, x: 0, y: a.y + 1.2, z: EQUIP.burbuja.radius + 1.5, vx: 0, vy: 0, vz: -20, fx: 0, fz: 10, dmg: 30, life: 2 });
  for (let i = 0; i < 6; i++) m.tick(0.05);
  assert.equal(m.notes.length, 0, 'enemy projectile absorbed by bubble shield');
  assert.equal(a.P.shield, 100);
  for (let i = 0; i < 16; i++) m.tick(1);
  assert.equal(m.equips.length, 0, 'bubble shield expires cleanly');

  // Regenerator heals both HP and shield inside radius
  a.P.health = 40; a.P.shield = 20;
  a.equip = 'regenerador';
  m.input('a', { ev: [['eq', 0, 0, -1]] }, (clock += 100));
  for (let i = 0; i < 4; i++) m.tick(0.3);
  assert.ok(a.P.health > 45 && a.P.shield > 30, 'regenerator restores health and shield inside field');

  // Power Drain stuns & zaps nearby enemies, then blasts on expiry
  const foe = m.spawn('luchador');
  foe.x = 0; foe.z = -4; foe.y = groundAt(foe.x, foe.z, 50); foe.hp = 500; foe.hist = [];
  b.x = 20; b.z = 20; b.y = groundAt(20, 20, 50);
  m.equips = [];
  a.equip = 'drenaje';
  m.input('a', { ev: [['eq', 0, 0, -1]] }, (clock += 100));
  for (let i = 0; i < 15; i++) m.tick(0.5);
  assert.ok(foe.hp < 500, 'power drain damages nearby enemies and blasts when spent');
  assert.doesNotThrow(() => {
    for (const id of EQUIP_IDS) {
      makePickup('equip', id);
      makeEquipField(id, EQUIP[id].radius);
    }
  }, 'equipment pickups and field meshes build cleanly for every equipment kind');
});

test('equipment cast from an upper floor or a roof deploys where the caster stands', () => {
  const m = setup(['a']);
  const x = -15, z = 28; // inside La Mansión
  const ground = floorAt(x, z), upstairs = groundAt(x, z, ground + BUILDINGS.find((b) => b.id === 'mansion').floor);
  assert.ok(upstairs - ground > 2, 'La Mansión has a storey above its ground floor');

  const a = put(m, 'a', x, z);
  a.y = a.groundY = upstairs;
  a.equip = 'burbuja';
  m.input('a', { ev: [['eq', 0, 0, -1]] }, (clock += 100));
  assert.equal(m.equips[0].y, upstairs, 'the dome sits on the floor the caster stands on, not the ground floor');

  const roof = groundAt(x, z, 50);
  assert.ok(roof - ground > 4, 'and the roof is higher still');
  a.y = a.groundY = roof;
  m.equips = [];
  a.P.health = 40; a.P.shield = 20;
  a.equip = 'regenerador';
  m.input('a', { ev: [['eq', 0, 0, -1]] }, (clock += 100));
  for (let i = 0; i < 4; i++) m.tick(0.3);
  assert.ok(a.P.health > 45 && a.P.shield > 30, 'the regenerator reaches the caster on the roof');
});

test('street dogs occasionally bring health or ammo to needy nearby players while dogsAt stays deterministic', () => {
  const s1 = dogsAt(12.5);
  const s2 = dogsAt(12.5);
  assert.deepEqual(s1, s2, 'dogsAt remains purely deterministic');

  const m = setup(['a']);
  const p = put(m, 'a', s1[0].x + 1.5, s1[0].z);
  p.P.health = 50;
  m.t = 12.5;
  m.dogGiftT = 0;
  m.events = [];
  m.tickDogGifts(0.05);
  const gift = m.pickups.find((k) => k.dog);
  assert.ok(gift, 'nearby street dog leaves a gift pickup');
  assert.equal(gift.kind, 'health', 'injured player gets health');
  assert.ok(m.events.some((e) => e[0] === 'dgf' && e[2] === 'a' && e[3] === 'health'), 'dog gift emits dgf event');

  // Healthy player low on ammo gets ammo instead
  m.pickups = [];
  p.P.health = 100;
  p.P.weapons.rifle.reserve = 0;
  m.dogGiftT = 0;
  m.events = [];
  m.tickDogGifts(0.05);
  const ammoGift = m.pickups.find((k) => k.dog);
  assert.ok(ammoGift && ammoGift.kind === 'ammo', 'healthy player low on reserve gets ammo');
});

test('needles shoot straight out of the barrel with snapshot velocity before homing, and orient along -Z', () => {
  const needle = makeNeedle();
  const box = new THREE.Box3().setFromObject(needle);
  const size = new THREE.Vector3();
  box.getSize(size);
  assert.ok(size.z > size.x * 3 && size.z > size.y * 3, 'needle geometry is elongated strictly along -Z/+Z axis');

  const m = setup(['a']);
  const p = put(m, 'a', 0, 10, 0);
  m.takeWeapon(p, 'agujas');
  p.tokens = 3;
  // Target slightly right of aim line so homing triggers, while first 0.09s stays dead straight along -Z
  const foe = m.spawn('granjero');
  foe.x = 2.0; foe.z = -5; foe.y = groundAt(foe.x, foe.z, 50); foe.hp = 9999; foe.hist = [];
  m.input('a', { yaw: 0, ev: [['s', p.x, p.y + 1.62, p.z, 0, 0, -1]] }, (clock += 100));
  const snap = m.snapshot(), row = snap.pr[0];
  assert.ok(snap.ev.some(([k, by, shot]) => k === 'nd' && by === 'a' && shot === row[0]), 'launch identifies the needle to draw from the shooter’s gun');
  assert.equal(row.length, 8, 'snapshot projectile entry includes velocity [id, kind, x, y, z, vx, vy, vz]');
  assert.equal(Math.abs(row[5]), 0, 'needle leaves barrel straight with zero sideways velocity');
  assert.ok(row[7] < -20, 'needle velocity points downrange along aim vector');

  m.tick(0.05); // within initial 0.09s straight-flight window
  assert.ok(Math.abs(m.shots[0].vx) < 0.01, 'needle flies straight out of the barrel before homing engages');
  m.tick(0.15); // past 0.09s, homing curves smoothly toward off-center target
  assert.ok(m.shots[0].vx > 0.5, 'needle curves toward target after clearing the barrel');
});

test('lechuza is slower than player sprint and screeches to wind up before swooping', () => {
  const owlSpec = ENEMIES.lechuza;
  assert.ok(owlSpec.speed < 5.4, 'lechuza cruise speed is slower than player base speed (5.4)');
  assert.ok(owlSpec.fly.swoop < 7.0, 'lechuza dive speed leaves room to dodge');
  assert.ok(owlSpec.fly.windup >= 0.4, 'lechuza telegraphs a dive before swooping in');

  const m = setup(['a']);
  const p = put(m, 'a', 0, 0);
  const owl = m.spawn('lechuza');
  owl.x = 0; owl.z = -6; owl.y = p.y + 5; owl.cool = 0; owl.rise = 0; owl.hist = [];
  m.events = [];
  m.tick(0.1);
  assert.equal(owl.state, 'windup', 'close-range lechuza enters windup telegraph instead of instant dive');
  assert.ok(m.events.some((e) => e[0] === 'sh' && e[1] === owl.id), 'owl screeches at start of dive windup');
  assert.equal(p.P.shield, 100, 'player takes zero damage during initial windup telegraph');
});

test('cohetes launcher deals buffed blast damage & radius with slightly slower visible rocket speed', () => {
  const rSpec = WEAPONS.cohetes;
  assert.ok(rSpec.damage >= 300, 'rocket launcher damage buffed');
  assert.ok(rSpec.radius >= 6.5, 'rocket splash radius buffed');
  assert.ok(SHOVE.rocket >= 2.5, 'rocket blast shoves enemies harder');
  assert.ok(rSpec.speed < 30 && rSpec.speed >= 20, 'rocket speed slowed slightly so rockets are readable in flight');

  assert.doesNotThrow(() => makeRocket(), 'upgraded finned rocket mesh builds cleanly');
  const m = setup(['a']);
  const p = put(m, 'a', 0, 10, 0);
  m.takeWeapon(p, 'cohetes');
  p.tokens = 2;
  const f1 = m.spawn('luchador');
  const f2 = m.spawn('luchador');
  f1.x = 0; f1.z = -6; f1.y = groundAt(0, -6, 50); f1.hp = 280; f1.hist = [];
  f2.x = 2.5; f2.z = -6; f2.y = groundAt(2.5, -6, 50); f2.hp = 150; f2.hist = [];
  m.input('a', { ev: [aimAt(p, f1.x, f1.y + 1, f1.z)] }, (clock += 100));
  for (let i = 0; i < 12; i++) m.tick(0.1);
  assert.ok(f1.dead && f2.dead, 'buffed rocket splash clears multiple nearby enemies');
});
