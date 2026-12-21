import { impactScars } from '../client/src/mines/elhalo/impactScars.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { Match, EYE } from '../server/elhalo/match.js';
import {
  MAP, CAVE, GATEHOUSE, LOOKOUT, PLANT, PLANT_ROOMS, terrain, damPoint, wallDist, BUILDINGS, START_BELL, ENEMY_TUNNELS, ENEMY_SPAWNS,
  OVERSHIELD_SPOT, fortRects, floorAt, groundAt, insideSolid, inCanyon, BLAST_DOORS, MINIGUN,
} from '../server/elhalo/map.js';
import { WEAPONS, SHOVE, ENEMIES, CHILE, EQUIP, EQUIP_IDS } from '../server/elhalo/rules.js';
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

test('the south bunker blends into the canyon fog from La Abuela, open or shut', () => {
  withCanvas(() => {
    const scene = new THREE.Scene(), { secrets } = buildWorld(scene);
    const door = BLAST_DOORS.find(d => d.south);
    const eye = new THREE.Vector3(MINIGUN.x, MINIGUN.y + EYE, MINIGUN.z);
    const shells = [];
    scene.traverse(o => { if (o.userData.liner) shells.push(o); });
    function surface(dx) {
      const ray = new THREE.Vector3(door.x + dx, door.floor + 2.5, door.z).sub(eye);
      const view = new THREE.Raycaster(eye, ray.normalize());
      return view.intersectObjects(shells, false).find(hit => hit.object.visible)?.object;
    }
    secrets.doors(0, 1);
    scene.updateMatrixWorld(true);
    assert.ok(surface(0)?.material.fog, 'closed door');
    assert.ok(surface(3)?.material.fog, 'concrete above the window');
    secrets.doors(door.bit, 1);
    scene.updateMatrixWorld(true);
    assert.ok(surface(0)?.material.fog, 'room visible through the open door');
  });
});

test('interior bullet holes and burns land on the visible wall, floor or ceiling in both detail tiers', () => {
  withCanvas(() => {
    const world=buildWorld(new THREE.Scene());
    for (const rich of [true,false]) {
      const scene=new THREE.Scene(), scars=impactScars(scene,rich);
      const patch=scene.children.at(-1).geometry;
      for (const [name,eye,dir,distance] of [
        ['vault',[71.4,-.38,56.4],[0,0,-1],2.3],
        ['barracks hall',[53,-.38,16],[-1,0,0],2],
        ['generator floor',[20,-4.88,90],[0,-1,0],1.62],
        ['generator ceiling',[20,-4.88,90],[0,1,0],2.48],
        ['pump room concrete',[32,20.3,-73.2],[0,0,1],2.2-.12],
        ['pump room steel rib',[31.7,20.3,-73.2],[0,0,1],2.2-.215],
      ]) {
        const o=new THREE.Vector3(...eye), d=new THREE.Vector3(...dir);
        const dist=wallDist(o,d,90), proxy=o.clone().addScaledVector(d,dist);
        const hit=scars.conform(world,o,d,dist,.1,proxy);
        assert.ok(hit && Math.abs(o.distanceTo(hit.p)-distance)<.02,name+' bullet at '+hit?.p.toArray());
        assert.ok(hit.n.dot(d)<-.95,name+' normal');
        assert.ok(patch.drawRange.count>0);
        const burn=scars.laser(world,o,d,dist);
        assert.ok(burn && burn.p.distanceTo(hit.p)<.001,name+' laser');
        scars.clear();
        assert.equal(patch.drawRange.count,0);
      }
    }
  });
});

test('impacts follow cactus and rock surfaces and both ends of the cave remain open', () => {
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
    // The collision boundary stops at the canyon rim. A burn has to reach
    // the sloped concrete several metres beyond that boundary.
    const [x,z]=damPoint(.18,12);
    const eye=new THREE.Vector3(x,12,-54), aim=new THREE.Vector3(0,0,-1);
    const distance=wallDist(eye,aim,220);
    for (const marks of [scars,impactScars(new THREE.Scene(),false)]) {
      const burn=marks.laser(world,eye,aim,distance);
      assert.ok(burn && Math.abs(burn.p.z-z)<.12 && burn.n.z>.8,'laser scorch on dam face');
      marks.clear();
    }
    // Behind the new east door the ornamental cliffs, dam buttress
    // and skyline must leave the stairs clear in *both* directions.
    scene.updateMatrixWorld(true);
    for(const group of [world.secrets.armory,world.secrets.plant]) {
      const walls=group.children.filter(m=>m.isMesh && !m.name);
      const signs=group.children.filter(m=>m.name && m.isMesh);
      assert.ok(signs.length,'expected mounted signs');
      for(const label of signs) {
        const normal=label.getWorldDirection(new THREE.Vector3());
        const {width,height}=label.geometry.parameters;
        let blocked=0;
        for(const dx of [-.44,-.29,-.15,0,.15,.29,.44]) for(const dy of [-.32,0,.32]) {
          const point=label.localToWorld(new THREE.Vector3(width*dx,height*dy,0));
          if(new THREE.Raycaster(point.add(normal),normal.clone().negate(),.001,.998).intersectObjects(walls,false).length) blocked++;
        }
        assert.equal(blocked,0,'clear view of '+label.name);
      }
    }
    const surfaces = scene.children.filter(c=>c.visible && (c.isMesh || c===world.secrets.plant));
    for(const s of PLANT.segs) {
      const a=new THREE.Vector3(s.ax,s.ay+1.6,s.az);
      const b=new THREE.Vector3(s.bx,s.by+1.6,s.bz);
      for(const [start,end] of [[a,b],[b,a]]) {
        const ray=new THREE.Raycaster(start,end.clone().sub(start).normalize(),.01,start.distanceTo(end));
        const hits=ray.intersectObjects(surfaces,true).filter(hit=>hit.object.visible);
        assert.equal(hits.length,0,'clear dam passage from '+start.toArray()+' to '+end.toArray());
      }
    }
    // The former side entrance should be continuous rock at all eye heights.
    const cliffs=[scene.getObjectByName('Canyon walls'),scene.getObjectByName('Canyon sandstone')];
    for(const z of [-6.8,-5.45,-4]) for(const y of [1.2,2.3,3.6]) {
      const ray=new THREE.Raycaster(new THREE.Vector3(35,y,z),new THREE.Vector3(1,0,0),.01,4);
      assert.ok(ray.intersectObjects(cliffs,false).length,'closed cave at '+[y,z]);
    }
    // The lowered window must see the same firing lane as the server.
    const lookout=new THREE.Vector3((LOOKOUT.posts[1]+LOOKOUT.posts[2])/2,GATEHOUSE.y+1.62,GATEHOUSE.z1-.83);
    const view=new THREE.Vector3(5,groundAt(5,-29,50)+.95,-29).sub(lookout);
    const lane=new THREE.Raycaster(lookout,view.clone().normalize(),.01,view.length());
    assert.equal(lane.intersectObjects(cliffs,false).length,0,'unobstructed view down the valley');
    // Check the entire room volume, including the high pipe runs in 03.
    const rooms=PLANT_ROOMS.map(r=>new THREE.Box3(
      new THREE.Vector3(r.x0+.04,r.y+.04,r.z0+.04),
      new THREE.Vector3(r.x1-.04,r.y+r.height-.04,r.z1-.04)));
    const triangle=new THREE.Triangle();
    const bluffs=scene.getObjectByName('Canyon bluffs');
    assert.ok(bluffs);
    for (const obj of [bluffs,scene.getObjectByName('Canyon sandstone')]) {
      const {index,attributes:{position}}=obj.geometry;
      for(let j=0;j<(index?.count ?? position.count);j+=3){
        const a=index?index.getX(j):j;
        if(position.getX(a)<12)continue;
        triangle.setFromAttributeAndIndices(position,a,index?index.getX(j+1):j+1,index?index.getX(j+2):j+2);
        assert.ok(!rooms.some(b=>b.intersectsTriangle(triangle)),obj.name+' clear of rooms');
      }
    }
    // Looking toward the reservoir, the stair wall must hide the dam skirt.
    const side=new THREE.Raycaster(new THREE.Vector3(26.48,20.69,-83.877),new THREE.Vector3(0,0,-1),0,1.65);
    assert.ok(side.intersectObjects(surfaces,true).find(h=>h.object.visible)?.object.parent===world.secrets.plant,'unobstructed concrete stair wall');
    const rock = scene.getObjectByName('Canyon sandstone');
    const floor = terrain(CAVE.mid.x, CAVE.mid.z);
    for (const dir of [1, -1]) {
      const hits = (x, height) => new THREE.Raycaster(
        new THREE.Vector3(x, floor + height, dir===1 ? CAVE.roof.z0-6 : CAVE.roof.z1+6),
        new THREE.Vector3(0, 0, dir), 0, 12,
      ).intersectObject(rock);
      for (const x of [32, 34, 36]) {
        assert.ok(hits(x, CAVE.roof.clearH + 2).length, 'sky gap above portal at x=' + x);
        assert.equal(hits(x,5.6).length,0,'rock clips rooftop rider at x='+x+' dir='+dir);
        assert.equal(hits(x,1.65).length,0,'portal blocked at x='+x+' dir='+dir);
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

test('West High Pass grants Intocable once, independent of the cave and shop timers', () => {
  const m = setup(['a','b']);
  const p = put(m,'a',OVERSHIELD_SPOT.x,OVERSHIELD_SPOT.z);
  const other = put(m,'b',p.x,p.z);
  m.spawnChile('mazo');
  m.grantPower(p,'invis');
  const shop=m.chile;
  m.spawn('luchador'); // keep the wave active so its shop pickup stays put
  m.tick(.1);
  assert.equal(p.power.id,'invuln');
  assert.equal(m.isHidden(p),false);
  assert.ok(!other.power);
  assert.equal(p.chiles,2);
  assert.equal(m.chile,shop);
  assert.equal(m.snapshot().os,0);
  assert.ok(m.snapshot().cm);
  assert.equal(m.snapshot().osAt,180.1);
  assert.equal(p.P.shield,100);
  m.calm=false;
  m.t+=29;
  m.hurtPlayer(p,50,{x:p.x,z:p.z-2},null,'melee');
  assert.equal(p.P.shield,100);
  m.t+=1;
  m.tickPowers(.1);
  assert.equal(p.power,null);
  m.hurtPlayer(p,50,{x:p.x,z:p.z-2},null,'melee');
  assert.ok(p.P.shield<100);
  m.clearChile();
  put(m,'b',m.camo.x,m.camo.z);
  m.tickFixedChiles([other]);
  assert.equal(other.power.id,'invis');
  assert.equal(m.snapshot().cmAt,210.1);
  put(m,'b',0,0);
  m.t=CHILE.respawn;
  m.tickFixedChiles([]);
  assert.equal(m.snapshot().os,0);
  m.t+=.1;
  m.tickFixedChiles([]);
  assert.ok(m.snapshot().os);
  assert.equal(m.snapshot().osAt,0);
  assert.equal(m.snapshot().cm,0, 'cave is still cooling down');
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
  assert.ok(!m.events.some(e => e[0] === 'sh' && e[1] === owl.id), 'no false dive warning at spawn');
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
