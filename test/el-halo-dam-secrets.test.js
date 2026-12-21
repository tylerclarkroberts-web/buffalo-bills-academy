// La Presa's secrets: the stacked mine crates on El Paso Alto, the passage and the crest, the southern bunker, the engineer's key,
// the floodgates, and LA ABUELA.
import assert from 'node:assert/strict';
import test from 'node:test';
import { tryFire, addAmmo, startReload } from '../server/elhalo/rules.js';
import { Match, EYE } from '../server/elhalo/match.js';
import { arrival, floodHeight, tunnelDepth, tunnelArrival, tunnelFlow } from '../server/elhalo/flood.js';
import { CART, CALL_BOXES, railAt, railDistance, RAIL_LENGTH } from '../server/elhalo/minecart.js';
import { terrain, START_BELL, RADIO, rng, ENEMY_SPAWNS } from '../server/elhalo/map.js';
import { SECRET, MINE_RAMP, MINE_DOOR, STATION, mineRailFloor, BLAST_DOORS, crossesArmor, VOIDS, MINE_ROOMS, MINE_PROPS, MINE_PICKUPS, segLocal, segWorld, segFloor, CREST, CREST_WALL, SPILL_SLAB, GUN_DECK, RAIL_BRIDGES, crestPolar, CRACK, MINE_CRATES, PLANT, ORBITAL_CONSOLE, ORBITAL_CLUES, ORBITAL, inOrbitalShelter, passageRoof, LEVER, MINIGUN, FLOOD, DAM, DAM_PIERS, GATEHOUSE, LOOKOUT, insideSolid, wallDist, ceilingAt, groundAt, stepBody, slideDam, pointInPoly, floodLevel } from '../server/elhalo/map.js';

import { KEY_SPOT, KEY_HOOKS, POWER_GUNS, bunkerFloor } from '../server/elhalo/bunker.js';

function setup(ids = ['a']) {
  const m = new Match({ emptyWave: true, calm: true });
  for (const id of ids) m.join(id, { name: id.toUpperCase(), nowMs: 0 });
  m.begin(ids[0]); m.phase = 'wave'; m.wave = 3; m.phaseUntil = m.t + 600;
  return m;
}
function put(m, id, x, z, y = groundAt(x, z, 50)) {
  const p = m.players.get(id);
  Object.assign(p, { x, y, z, groundY: y, state: 'alive' }); p.P.health = 100; p.P.dead = false;
  return p;
}
const press = (m, p) => { p.act = true; p.actWas = false; m.action(p, 0.1); p.act = false; m.action(p, 0.1); };
// walk a body toward each point in turn; where it ended up, and the floor under it
function walk(pts, from, feet) {
  const b = { ...from }; let y = feet;
  for (const [tx, tz] of pts) for (let i = 0; i < 2000; i++) {
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz); if (d < 0.3) break;
    const px = b.x, pz = b.z; stepBody(b, dx / d * Math.min(0.15, d), dz / d * Math.min(0.15, d), 0.4, y, 1.8); y = groundAt(b.x, b.z, y);
    if (Math.hypot(b.x - px, b.z - pz) < 0.01) break;
  }
  return { ...b, y };
}

test('the mission bell accepts a visible click in free roam or a nearby action in the belfry', () => {
  for (const climb of [false,true]) {
    const m = new Match({emptyWave:true,calm:true}), b = START_BELL;
    m.join('a',{name:'A',nowMs:0});
    m.setReady('a',true);
    const p = put(m,'a',1,-31,terrain(1,-31));
    m.input('a',{yaw:0,pitch:0,ev:[['bell']]},100);
    assert.equal(m.phase,'lobby');
    if (climb) press(m,put(m,'a',b.x+1,b.z,b.deck));
    else {
      const yaw = Math.atan2(p.x-b.x,p.z-b.z);
      const pitch = Math.atan2(b.y-p.y-EYE,Math.hypot(p.x-b.x,p.z-b.z));
      m.input('a',{yaw,pitch,ev:[['bell']]},200);
    }
    assert.equal(m.phase,'break');
    assert.equal(m.events.filter(e=>e[0]==='bel').length,1);
  }
});

test('notes hit the bottom of the gun platform before they can hit its operator', () => {
  const m = setup(), u = MINIGUN, p = put(m,'a',u.sx,u.sz,u.y);
  m.openSecret('crack',p);
  press(m,p);
  m.input('a',{w:'rifle'},100);
  assert.equal(p.w,'torreta');
  assert.deepEqual(m.aimOrigin(p,{},{}),{x:u.x,y:u.y+EYE,z:u.z});
  const up = {x:0,y:1,z:0};
  assert.ok(wallDist({x:p.x,y:p.y-1,z:p.z},up,3,true)<1);
  const note = {x:p.x,z:p.z,vx:0,vy:28,vz:0,life:1,dmg:42,fx:p.x,fz:p.z};
  m.notes.push({...note,y:p.y-1.2});
  m.projectiles(.1);
  assert.equal(m.notes.length,0);
  assert.equal(p.P.shield,100);
  m.notes.push({...note,y:p.y+.1});
  m.projectiles(.1);
  assert.ok(p.P.shield<100,'an unobstructed note still hits');
});

test('the Fortín Sur deck reaches the raised radio floor and the blast glass is solid', () => {
  const c = ORBITAL_CONSOLE;
  const p = walk([[-1,51.3],[c.x,51.3],[c.x,c.z]],{x:-4.2,z:56.85},RADIO.y-.34);
  assert.ok(Math.hypot(p.x-c.x,p.z-c.z)<.31);
  assert.equal(p.y,RADIO.y);
  assert.ok(inOrbitalShelter(p.x,p.y,p.z));
  assert.ok(!inOrbitalShelter(p.x,RADIO.y+RADIO.h+.5,p.z));
  const o = {x:3,y:p.y+EYE,z:51};
  assert.ok(wallDist(o,{x:0,y:0,z:-1},5,true)<3);
  assert.ok(wallDist(o,{x:1,y:0,z:0},5,true)<3);
});

test('all blast doors start sealed, open from either side and refuse to close on a player', () => {
  const m = setup(['a','b']);
  assert.equal(m.snapshot().doors, 0);
  for (const d of BLAST_DOORS) {
    const dx = d.south ? 0 : 1, dz = d.south ? 1 : 0;
    const at = n => ({ x:d.x+dx*n, z:d.z+dz*n, y:d.floor+1.4 });
    const a = put(m,'a',at(-1).x,at(-1).z,d.floor);
    const walk = () => stepBody(at(-1),dx*2,dz*2,.38,d.floor,1.8);
    assert.ok(wallDist(at(-1),{x:dx,y:0,z:dz},2)<1);
    assert.ok(crossesArmor(at(-1),at(1)));
    assert.ok(insideSolid(at(0)));
    assert.ok(Math.hypot(walk().x-at(1).x,walk().z-at(1).z)>1);
    press(m,a);
    assert.equal(m.snapshot().doors,d.bit);
    assert.ok(!crossesArmor(at(-1),at(1)));
    assert.equal(wallDist(at(-1),{x:dx,y:0,z:dz},2),2);
    assert.ok(Math.hypot(walk().x-at(1).x,walk().z-at(1).z)<.01);
    m.t+=1;
    const b=put(m,'b',d.x,d.z,d.floor);
    press(m,a);
    assert.equal(a.prompt.ready,false);
    assert.equal(m.snapshot().doors,d.bit);
    put(m,'b',at(1).x,at(1).z,d.floor);
    press(m,b);
    assert.equal(m.snapshot().doors,0);
    m.t+=1;
    press(m,b);
    assert.equal(m.snapshot().doors,d.bit);
    m.shutSecrets();
    assert.equal(m.snapshot().doors,0);
  }
});

test('the glazed west post stops fire in both directions and the rockets are in the vault', () => {
  for (const x of [-15.25,-8.75]) for (const dz of [1,-1]) {
    const o = {x,y:2.92,z:76-dz};
    assert.ok(wallDist(o,{x:0,y:0,z:dz},3)<1);
    assert.ok(crossesArmor(o,{...o,z:76+dz}));
  }
  const rocket=POWER_GUNS.find(g=>g.w==='cohetes');
  assert.ok(rocket.x>66.6 && rocket.x<74.4 && rocket.z>54.1 && rocket.z<59.9);
});

const armoryRoutes = [
  {id:'west post and lower level',door:0,nodes:[[-12,74,1.35],[-12,90],[-1,90],[0,87.5],[20,87.5],[20,84],[51,84],[51,69],[62,69],[62,57],[73,57]]},
  {id:'south cave and sniper',door:1,nodes:[[43,48.5,groundAt(43,48.5,1)],[51,48.5],[51,68]]},
  {id:'signals stairs and barracks',door:2,nodes:[[36.6,2,groundAt(36.6,2,1)],[53,2],[53,30],[63,30],[63,48.5],[51,48.5]]},
];
for (const route of [...VOIDS,...armoryRoutes]) test(`server accepts walking into and back out of the open ${route.id} without snapback`, () => {
  const m = setup(), [x, z, feet] = route.nodes[0], p = put(m, 'a', x, z, feet);
  const body = { x, z };
  if (route === VOIDS[0]) m.openSecret('crack',p);
  else press(m,p);
  const path = route.nodes.slice();
  // The siding leaves the centreline free from stairs to shaft.
  if (route === VOIDS[0]) SECRET.doors |= BLAST_DOORS.find(d=>d.id==='mine').bit;
  for (const [tx, tz] of [...path.slice(1), ...path.slice(0, -1).reverse()]) {
    for (let i = 0; i < 300; i++) {
      const dx = tx - body.x, dz = tz - body.z, d = Math.hypot(dx, dz);
      if (d < .1) break;
      const k = Math.min(1, .25 / d);
      stepBody(body, dx * k, dz * k, .38, p.y, 1.8);
      const y = groundAt(body.x, body.z, p.y);
      p.corr = null;
      m.move(p, body.x, y, body.z, .05);
      assert.equal(p.corr, null, `correction near ${body.x}, ${body.z} at y=${y}`);
    }
    assert.ok(Math.hypot(tx - p.x, tz - p.z) < .1, `reached ${tx}, ${tz}`);
  }
});

test('the visible passage lining leaves both directions clear through every bend', async () => {
  const { Raycaster, Vector3 } = await import('three');
  const { buildPassage } = await import('../client/src/mines/elhalo/secrets.js');
  const tunnel = buildPassage(null);
  // Both rails meet the outside track at floor level even with the lining recessed.
  for (const side of [-1,1]) {
    const ray = new Raycaster(new Vector3(-35,CRACK.y+1.4,CRACK.z+side*.46),new Vector3(-1,0,0),0,2);
    assert.equal(ray.intersectObject(tunnel).length,0,'no upright rail at the mine entrance');
  }
  for (const s of VOIDS[0].segs) {
    const start = new Vector3(s.ax,s.ay+1.6,s.az);
    const end = new Vector3(s.bx,s.by+1.6,s.bz);
    const direction = end.clone().sub(start).normalize();
    for (const sign of [-1,1]) {
      const ray = new Raycaster(sign > 0 ? start : end, direction.clone().multiplyScalar(sign),0,start.distanceTo(end));
      assert.equal(ray.intersectObject(tunnel).length,0,`obstruction between ${s.ax},${s.az} and ${s.bx},${s.bz}`);
    }
  }
});

test('walls close around mine bends and leave the side rooms open', async () => {
  const rooms=MINE_ROOMS;
  const { Raycaster, Vector3 } = await import('three');
  const { buildPassage } = await import('../client/src/mines/elhalo/secrets.js');
  const tunnel = buildPassage(null,null,null,true);
  // Look slightly along the track in both directions to catch gaps between square-cut walls.
  for (const s of new Set(rooms.map(r => r.s))) {
    for (const [x,y,z] of [[s.ax,s.ay,s.az], [s.bx,s.by,s.bz]]) {
      for (const tilt of [-.5,-.1,.1,.5]) {
        const dir = new Vector3(s.tz + tilt*s.tx, 0, -s.tx + tilt*s.tz).normalize();
        const ray = new Raycaster(new Vector3(x,y+1.6,z), dir, 0, s.hw + .5);
        assert.ok(ray.intersectObject(tunnel).length, `gap at ${x},${z} looking along ${tilt}`);
      }
    }
  }
  for (const {s, id, v0, v1, pillar} of rooms) {
    const entries = pillar ? [(v0 + pillar.v0)/2, (pillar.v1 + v1)/2] : [(v0 + v1)/2];
    for (const v of entries) {
      const {x,z} = segWorld(s,0,v);
      const ray = new Raycaster(new Vector3(x,segFloor(s,v)+1.6,z), new Vector3(s.tz,0,-s.tx), 0, s.hw + .35);
      assert.equal(ray.intersectObject(tunnel).length, 0, `blocked entry to ${id} at ${v}`);
    }
  }
});

test('the control room has open firing lanes, solid steel frames and a solid player barrier', () => {
  const m = setup(), g = GATEHOUSE, x=(LOOKOUT.posts[1]+LOOKOUT.posts[2])/2, p = put(m,'a',x,g.z1-.83,g.y);
  const e = Object.assign(m.spawn('luchador'),{x:5,z:-29,y:groundAt(5,-29,50)});
  const origin = {x:p.x,y:p.y+1.62,z:p.z};
  const dx=e.x-x, dy=e.y+e.st.height/2-origin.y, dz=e.z-origin.z, len=Math.hypot(dx,dy,dz);
  const dir = {x:dx/len,y:dy/len,z:dz/len};
  assert.equal(m.castRay(p,origin,dir).hits[0]?.e,e);
  const slot = {x,y:g.y+1.22,z:g.z1-g.wall/2};
  assert.equal(insideSolid(slot),false);
  for (const block of [{x:LOOKOUT.posts[1]},{y:g.y+LOOKOUT.sill-.01},{y:g.y+LOOKOUT.lintel+.01}]) {
    assert.ok(insideSolid({...slot,...block}));
    assert.ok(wallDist({...origin,...block},{x:0,y:0,z:1},10)<1);
  }
  const body = {x:p.x,z:p.z};
  for (let i=0;i<15;i++) stepBody(body,0,.11,.38,g.y,1.8);
  assert.ok(body.z <= g.z1-g.wall-.37);
});

test('the bunker has clearance above both descents and a lower vault ceiling', () => {
  for(let z=81;z<88;z+=.1) {
    const y=bunkerFloor(-12,z);
    assert.equal(ceilingAt(-12,z,y+1,1.8),5);
    assert.ok(y+2.8<5);
  }
  assert.ok(Math.abs(ceilingAt(KEY_SPOT.x,KEY_SPOT.z,KEY_SPOT.y,1.8)-(KEY_SPOT.y+2.8))<1e-6);
});

test('the bypass follows the track downhill after the alarm and empties before the next release', () => {
  let last = 0;
  for (let d=RAIL_LENGTH;d>=0;d-=.33) {
    const q = railAt(d), at = tunnelArrival(d);
    assert.ok(at>last);
    last=at;
    assert.ok(Math.abs(railDistance(q)-d)<.001);
    for (const offset of [-1.16,1.16]) {
      assert.notEqual(railDistance({x:q.x+q.tz*offset,y:q.y+.2,z:q.z-q.tx*offset}),null);
    }
    assert.equal(tunnelDepth(d,at),0);
    assert.ok(tunnelDepth(d,at+.25)>.22);
    assert.equal(tunnelDepth(d,at+12),0);
  }
  const top=railAt(RAIL_LENGTH), mouth=railAt(0);
  assert.equal(tunnelArrival(RAIL_LENGTH),FLOOD.delay);
  assert.notEqual(railDistance({x:-45.84,z:-3.16,y:4.75}),null,'outside of first bend');
  assert.equal(railDistance({...top,x:top.x+.5}),null,'open ramp');
  assert.equal(railDistance({...top,y:CREST.y}),null,'dam deck');
  assert.equal(railDistance({...mouth,x:mouth.x+.1}),null,'high ground');
});

test('the lever sweeps the tunnel including fliers, a rider and players on foot, sparing the crest', () => {
  const m = setup(['a','b','c']);
  press(m,put(m,'a',KEY_SPOT.x-.5,KEY_SPOT.z,-2));
  const p = put(m,'a',LEVER.x,LEVER.z+.5,LEVER.y);
  m.openSecret('crack',p);
  const top = railAt(CART.top), bottom = railAt(2); // just inside the flood boundary
  const rider = put(m,'b',top.x,top.z,top.y);
  const walker = put(m,'c',bottom.x,bottom.z,bottom.y);
  const foe = Object.assign(m.spawn('luchador'),railAt(63));
  const owl = Object.assign(m.spawn('lechuza'),railAt(47));
  owl.y+=1.25;
  press(m,p);
  const at = age => { m.t=m.flood.at+age; m.tickFlood(); };
  at(FLOOD.delay-.01);
  m.dispatchCart(rider);
  assert.equal(rider.seat,'c');
  at(FLOOD.delay+.6);
  assert.equal(rider.state,'alive');
  assert.equal(m.flood.submerged.get(rider.id).left,FLOOD.drownSecs);
  assert.ok(!foe.dead && !owl.dead);
  at(tunnelArrival(63)+.25);
  assert.ok(foe.dead && !owl.dead);
  at(FLOOD.delay+.6+FLOOD.drownSecs);
  assert.equal(rider.state,'downed');
  assert.equal(rider.seat,null);
  assert.equal(m.cart.rider,null);
  at(tunnelArrival(47)+.25);
  assert.ok(owl.dead);
  assert.equal(walker.state,'alive');
  at(tunnelArrival(2)+.25);
  assert.equal(walker.state,'alive');
  at(tunnelArrival(2)+1.25);
  assert.ok(walker.P.health > 0 && walker.P.health < 100);
  put(m,'c',LEVER.x,LEVER.z+.5,LEVER.y);
  at(tunnelArrival(2)+1.5);
  assert.ok(!m.flood.submerged.has(walker.id));
  assert.equal(walker.state,'alive');
  assert.equal(p.state,'alive');
  const late = Object.assign(m.spawn('luchador'),railAt(51));
  at(tunnelArrival(0)+13);
  assert.ok(!late.dead);
});

test('a rifle can fire out of the upper dam stairs while the deck and spillway stop shots',()=>{
  const s=PLANT.segs.at(-1), d={x:s.tx,y:0,z:s.tz};
  for(const back of [.18,.7,1.2,1.8]){
    const eye={x:s.bx-back*s.tx,y:s.by-back*4/s.len+1.6,z:s.bz-back*s.tz};
    assert.ok(wallDist(eye,d,30)>6,'clear of hatch at '+back);
    assert.equal(insideSolid(eye),false);
  }
  const down={x:0,y:-1,z:0};
  const a=DAM.chute,r=SPILL_SLAB.r0+.5;
  const o={x:DAM.cx+r*Math.sin(a),z:DAM.cz-r*Math.cos(a),y:30};
  assert.equal(groundAt(o.x,o.z,26),SPILL_SLAB.y);
  assert.ok(Math.abs(wallDist(o,down,12)-(30-SPILL_SLAB.y))<.01);
  assert.ok(insideSolid({...o,y:SPILL_SLAB.y-.12}));
  assert.equal(wallDist({x:10,y:30,z:-85},down,12),4);
});

test('walking or jumping back from the spillway header cannot put a player inside the dam', () => {
  for (const off of [-.048, 0, .048]) for (const fps of [30, 60, 120]) {
    const a = DAM.chute + off, dx = Math.sin(a), dz = -Math.cos(a);
    const m = setup(), r = SPILL_SLAB.r0 + .5;
    const p = put(m, 'a', DAM.cx + r * dx, DAM.cz + r * dz, SPILL_SLAB.y);
    const b = { x:p.x, z:p.z };
    let vy = 0;
    let onCap = false;
    for (let i = 0; i < 2 * fps; i++) {
      if (i === fps / 2) vy = 7.8;
      stepBody(b, dx * 5 / fps, dz * 5 / fps, .38, p.y, 1.8);
      vy -= 15.2 / fps;
      const h = groundAt(b.x, b.z, p.y), y = Math.max(h, p.y + vy / fps);
      if (y === h) vy = 0;
      assert.ok(h >= SPILL_SLAB.y);
      if (i < fps / 2) {
        assert.equal(h, SPILL_SLAB.y);
        assert.ok(crestPolar(b.x, b.z).r + .38 <= CREST_WALL.skirt + 1e-6);
      }
      if (y === CREST_WALL.y) onCap = true;
      p.corr = null;
      m.move(p, b.x, y, b.z, 1 / fps);
      assert.equal(p.corr, null, `snap at ${fps} fps on frame ${i}`);
    }
    assert.ok(onCap);
    assert.equal(p.y, CREST.y);
    assert.ok(crestPolar(p.x,p.z).r > CREST_WALL.r1);
  }
});

test('the downstream parapet stops walking, but jumping over it lands in the canyon', () => {
  for (const a of [-.21, -.086, .21, MINIGUN.a-.027]) for (const release of [19, 100]) {
    const intoCreek = a === -.086; // just west of the gatehouse, steering toward the spillway
    const m = setup(), r = (a>GUN_DECK.a0 && a<GUN_DECK.a1 ? GUN_DECK : CREST).r0 + .38;
    const p = put(m, 'a', DAM.cx + r * Math.sin(a), DAM.cz - r * Math.cos(a), CREST.y);
    p.P.health = 42;
    p.P.shield = release === 19 ? 0 : 175;
    const shield = p.P.shield;
    const b = { x: p.x, z: p.z };
    const step = (d=.18, heading=a) => stepBody(b, -d * Math.sin(heading), d * Math.cos(heading), .38, p.y, 1.8);
    step();
    assert.ok(Math.hypot(b.x - p.x, b.z - p.z) < .001);
    let vy = 7.8, onLip=false;
    for (let i = 0; i < 100; i++) {
      step(i < release || onLip ? .18 : 0, intoCreek && i < 19 ? -.65 : a);
      vy -= 15.2 / 30;
      const airY = p.y + vy/30;
      slideDam(b,.38,p.y,airY);
      const y = Math.max(airY, groundAt(b.x, b.z, airY));
      p.corr = null;
      m.move(p, b.x, y, b.z, 1 / 30);
      assert.equal(p.corr, null, `snapback at ${a}, height ${y}`);
      if (y === groundAt(b.x, b.z, y)) {
        if (y !== SPILL_SLAB.y) break;
        onLip=true; vy=0; // continue over the edge after landing on the header
      }
      assert.equal(p.P.shield, shield, 'no penalty in flight');
    }
    assert.equal(onLip,intoCreek && release===19,'short jump lands on the spillway header');
    assert.ok(pointInPoly(p.x, p.z));
    assert.equal(p.y, groundAt(p.x,p.z,p.y));
    assert.equal(p.P.shield, 0);
    assert.equal(p.P.health, 42, 'no spillover even with an empty shield');
    assert.equal(p.P.lastHit, m.t);
    assert.equal(m.events.filter(e => e[0] === 'plunge').length, intoCreek ? 1 : 0, `splash at ${p.x}, ${p.z}`);
  }
});

test('free roam runs the shared machinery and the bell clears every practice effect', () => {
  const m = new Match({emptyWave:true,calm:true});
  for(const id of ['host','miner','radio','gate']) {
    m.join(id,{name:id,nowMs:0});
    m.setReady(id,true);
  }
  assert.ok(m.jeep);
  const d=BLAST_DOORS[0];
  press(m,put(m,'host',d.x,d.z-1,d.floor));
  const q=railAt(CART.top);
  const rider=put(m,'miner',q.x,q.z-1.1,q.y);
  press(m,rider);
  const op=put(m,'radio',ORBITAL_CONSOLE.x,ORBITAL_CONSOLE.z,RADIO.y);
  m.tick(.1);
  assert.equal(op.prompt.k,'orbital');
  m.input('radio',{ ev:[['code',m.orbitalCode,'orbital']] },100);
  assert.ok(m.orbital && !SECRET.radioOpen);
  const gate=put(m,'gate',KEY_SPOT.x-.5,KEY_SPOT.z,-2);
  press(m,gate);
  press(m,put(m,'gate',LEVER.x,LEVER.z+.5,LEVER.y));
  assert.ok(m.flood && m.keys.some(k=>k.spent));
  for(let i=0;i<(ORBITAL.warn+1)*10;i++) m.tick(.1);
  assert.ok(m.cart.d<CART.top && rider.seat==='c');
  assert.ok(m.orbital.next>0);
  assert.equal(SECRET.doors,d.bit);
  assert.equal(m.phase,'lobby');
  m.begin('host');
  assert.equal(rider.seat,null);
  assert.equal(m.cart.d,CART.top);
  assert.equal(m.cart.dir,0);
  assert.equal(m.jeep,null);
  assert.deepEqual(m.keys,KEY_HOOKS);
  assert.equal(m.orbital,null);
  assert.equal(m.flood,null);
  assert.equal(SECRET.radioOpen,true);
  assert.equal(SECRET.doors,0);
  assert.equal(SECRET.flood+SECRET.orbital,0);
  assert.ok(m.online().every(p=>p.state==='alive' && !p.ready && p.corr));
});

test('the truck and drops supply Horde weapons, with no fixed guns in free roam or friendly fire',()=>{
  const m=new Match({calm:true});
  const {player:p}=m.join('a',{name:'A',nowMs:0});
  m.setReady('a',true);
  for(const phase of ['lobby','break','wave','truck']) {
    m.phase=phase; m.ff=true;
    for(const g of POWER_GUNS){
      press(m,put(m,'a',g.x,g.z,g.y));
      assert.ok(!p.slots.includes(g.w));
    }
    assert.ok(m.snapshot().pk.every(k=>k[0]>=0));
  }
  m.pickups.push({id:33,kind:'weapon',w:'cohetes',x:p.x,y:p.y,z:p.z,life:30});
  m.action(p,.1);
  assert.equal(p.prompt.w,'cohetes');
  assert.equal(m.snapshot().pk[0][0],33);
});

test('ground enemies reaching a closed blast door can open it without operating any other door',()=>{
  for(const d of BLAST_DOORS){
    const m=setup();
    const e=m.spawn('luchador');
    Object.assign(e,{x:d.x-(d.south?0:.87),z:d.z-(d.south?.87:0),y:d.floor});
    m.ai(.05);
    assert.equal(m.snapshot().doors,d.bit,d.id);
  }
});

test('a teammate starting waves does not wall a free-roaming player into the passage', () => {
  const m = new Match({emptyWave:true,calm:true});
  for (const id of ['host','miner']) m.join(id,{name:id,nowMs:0});
  const p = put(m,'miner',-34,-4);
  p.ready = true;
  m.blast({x:CRACK.x+.6,y:CRACK.y+.3,z:CRACK.z},4,10,p,'frag');
  assert.equal(SECRET.crack,true);
  for (let i=1;i<=20;i++) m.move(p,-34-i*.4,4.75,-4,.1);
  assert.equal(p.x,-42);
  m.begin('host');
  assert.equal(m.phase,'break');
  assert.equal(SECRET.crack,false);
  assert.ok(p.x > -34 && p.corr, 'returns to spawn before the crates come back');
  m.reset();
  assert.equal(SECRET.crack,false);
});

test('centimetre inputs do not rewind a walk along either curved parapet', () => {
  const m = setup();
  for (const [r,side] of [[CREST.r0+.38,-1],[CREST.r1-.38,1]]) {
    // On the downstream side, walk west to stay on the unbroken parapet.
    const q = {x:DAM.cx+r*Math.sin(side*.09),z:DAM.cz-r*Math.cos(side*.09)};
    const p = put(m,'a',q.x,q.z,CREST.y);
    p.corr = null;
    for (let step=0;step<65;step++) {
      const a = Math.atan2(q.x-DAM.cx,DAM.cz-q.z);
      for (let j=0;j<3;j++) stepBody(q,side*.09*Math.cos(a)+side*.02*Math.sin(a),
        side*.09*Math.sin(a)-side*.02*Math.cos(a),.38,CREST.y,1.8);
      m.move(p,+q.x.toFixed(2),CREST.y,+q.z.toFixed(2),.05);
      assert.equal(p.corr,null);
      assert.ok(Math.abs(Math.hypot(p.x-DAM.cx,p.z-DAM.cz)-r)<.008);
    }
    const a = Math.atan2(q.x-DAM.cx,DAM.cz-q.z);
    m.move(p,q.x+side*.2*Math.sin(a),CREST.y,q.z-side*.2*Math.cos(a),.05);
    assert.ok(p.corr,'real collisions still correct the client');
  }
});

test('a hop on the crest costs no shield', () => {
  const m = setup(), p = put(m, 'a', -10.34, -82.35, CREST.y);
  const shield = p.P.shield;
  for (const h of [1.1, 1.8, .9, 0]) m.move(p, p.x, CREST.y + h, p.z, .15);
  assert.equal(p.y, CREST.y);
  assert.equal(p.P.shield, shield);
});

test('mine crate collision matches the visible stack and late joiners see settled debris', async()=>{
  const { Scene, Group, MeshBasicMaterial }=await import('three');
  const { mineCrates }=await import('../client/src/mines/elhalo/mineCrates.js');
  const scene=new Scene();
  const gate=mineCrates(scene,g=>g,new MeshBasicMaterial(),true,false,()=>new Group());
  const [stack,boards]=scene.children;
  const mesh=stack.children.find(o=>o.isMesh);
  mesh.geometry.computeBoundingBox();
  for(const axis of ['x','y','z']) {
    const {min,max}=mesh.geometry.boundingBox;
    assert.ok(Math.abs(min[axis]-MINE_CRATES[axis+0])<.07,axis);
    assert.ok(Math.abs(max[axis]-MINE_CRATES[axis+1])<.07,axis);
  }
  gate.set(true);
  const settled=boards.instanceMatrix.array.slice();
  assert.equal(stack.visible,false);
  gate.set(false);
  assert.ok(stack.visible && !boards.visible);
  gate.set(true);
  assert.ok(!stack.visible && boards.visible);
  assert.notDeepEqual(boards.instanceMatrix.array,settled);
  gate.tick(1);
  assert.deepEqual(boards.instanceMatrix.array,settled);
});
test('the east cave is solid beside the railway, even after a blast and flood',()=>{
  const m=setup(), x=38, z=-5.45, y=groundAt(36,z,1);
  m.blast({x:x-1,z,y:y+.3},4,10,m.players.get('a'),'frag');
  assert.ok(walk([[x+2,z]],{x:x-2,z},y).x<x-.35);
  assert.ok(wallDist({x:36,y:y+1.5,z},{x:1,y:0,z:0},8)<2.2);
  assert.equal(tunnelFlow({x:x-1,z,y},tunnelArrival(0)+.3),null);
  assert.equal(SECRET.crack,false);
});

test('stacked crates seal the lower mine until a grenade opens the way to the dam crest', () => {
  const m = setup();
  assert.equal(SECRET.crack, false, 'a new match starts with everything shut');
  const path = VOIDS[0].nodes.map(([x, z]) => [x, z]);
  const shut = walk(path.slice(1), { x: -33.5, z: -4 }, groundAt(-33.5, -4, 50));
  assert.ok(pointInPoly(shut.x, shut.z), 'the crates stop you');
  m.blast({ x: CRACK.x + 0.6, y: CRACK.y + 0.3, z: CRACK.z }, 4, 10, m.players.get('a'), 'frag');
  assert.equal(SECRET.crack, true, 'the crates break');
  const stop = walk(path.slice(1,-1), {x:-33.5,z:-4}, groundAt(-33.5,-4,50));
  assert.ok(stop.y>21 && stop.y<22.1);
  press(m,put(m,'a',stop.x,stop.z,stop.y));
  const up = walk(path.slice(1), { x: -33.5, z: -4 }, groundAt(-33.5, -4, 50));
  assert.ok(up.y > CREST.y - 0.5, `the ramp comes out on the crest (y ${up.y.toFixed(2)})`);
  // all over the crest, and never off it into the canyon below
  let at = walk([[MINIGUN.sx, MINIGUN.sz]], up, up.y);
  for (let k = 0; k < 120; k++) {
    const a = Math.sin(k * 12.9898) * 0.5, r = CREST.r0 - 1 + ((k * 7) % 9);
    at = walk([[DAM.cx + r * Math.sin(a), DAM.cz - r * Math.cos(a)]], at, at.y);
    assert.ok(!pointInPoly(at.x, at.z), `still up on the dam after walk ${k} at ${JSON.stringify(at)}`);
  }
});

test('the empty railway bridges carry a walker across the river in either direction',()=>{
  for(const b of RAIL_BRIDGES) for(const side of [-1,1]) {
    const x=side<0?b.x1+.5:b.x0-.5, end=side<0?b.x0-.5:b.x1+.5;
    const p=walk([[end,b.z]],{x,z:b.z},groundAt(x,b.z,3));
    assert.ok(Math.abs(p.x-end)<.3);
    assert.ok(groundAt(0,b.z,b.y0)>terrain(0,b.z)+.75);
  }
});

test('the pedestrian ramp reaches the mine through the blast door in both directions',()=>{
  const m=setup(), door=BLAST_DOORS.find(d=>d.id==='mine');
  const {a0,a1,r}=MINE_RAMP, path=[];
  for(let j=0;j<45;j++) {
    const v=STATION.len-9+j*.2;
    path.push({x:STATION.ax+v*STATION.tx,z:STATION.az+v*STATION.tz});
  }
  for(let j=0;j<=86;j++) {
    const a=a0+(a1+.02-a0)*j/86;
    path.push({x:DAM.cx+r*Math.sin(a),z:DAM.cz-r*Math.cos(a)});
  }
  for(const q of path) q.y=mineRailFloor(q.x,q.z);
  assert.ok(MINE_RAMP.r*(MINE_RAMP.a1-MINE_RAMP.a0)>14);
  for(let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i];
    assert.ok(Math.abs(b.y-a.y)<.37*Math.hypot(b.x-a.x,b.z-a.z),'no steep step');
  }
  const above=path.find(q=>q.x>MINE_DOOR.x+2);
  const shut=walk([[MINE_DOOR.x-1,MINE_DOOR.z]],above,above.y);
  assert.ok(shut.x>door.x1,'blast door still blocks the ramp');
  SECRET.doors|=door.bit;
  for(const u of [-.55,0,.55]) {
    const pts=path.map(q=>{
      const a=Math.max(a0,Math.atan2(q.x-DAM.cx,DAM.cz-q.z));
      return {x:q.x-u*Math.sin(a),z:q.z+u*Math.cos(a),y:q.y};
    });
    const body={...pts[0]},p=put(m,'a',body.x,body.z,body.y);
    p.corr=null;
    for(const q of pts.concat(pts.slice().reverse())) {
      stepBody(body,q.x-body.x,q.z-body.z,.38,p.y,1.8);
      const y=groundAt(body.x,body.z,p.y);
      assert.ok(Math.hypot(body.x-q.x,body.z-q.z)<.01,'clear path at '+q.x);
      assert.ok(Math.abs(q.y-y)<.08,'floor follows ramp at '+q.x);
      m.move(p,body.x,y,body.z,.05);
      assert.equal(p.corr,null,'server accepted walk at '+q.x);
    }
  }
});

test('the crest parapet stops fire above the spillway and leaves the view over its cap clear',()=>{
  const dir={x:0,y:0,z:1};
  const shot=h=>wallDist({x:DAM.cx,y:CREST.y+h,z:DAM.cz-DAM.rf-3},dir,6);
  assert.ok(shot(.7)<3);
  assert.equal(shot(1.5),6);
});

test('concrete piers stop bodies and shots along the crest, with solid caps',()=>{
  assert.equal(DAM_PIERS.length,5);
  for(const {a,shaft,cap} of DAM_PIERS) {
    const pos=(r,v=0)=>segWorld(shaft.s,r,v);
    const into={x:-Math.sin(a),y:0,z:Math.cos(a)};
    const eye={...pos(DAM.rf+2.6),y:CREST.y+1.6};
    assert.ok(Math.abs(wallDist(eye,into,6)-1.4)<.03);
    assert.ok(insideSolid({...pos(DAM.rf+1),y:eye.y}));
    assert.equal(groundAt(eye.x,eye.z,cap.y1),CREST.y);
    const top=pos(DAM.rf+.9);
    assert.equal(groundAt(top.x,top.z,cap.y1),cap.y1);
    for(const v of [-.8,0,.8]) {
      const q=pos(DAM.rf+2.6,v);
      stepBody(q,3*into.x,3*into.z,.38,CREST.y,1.8);
      assert.ok(Math.abs(segLocal(shaft.s,q.x,q.z).u-shaft.u1-.38)<.001);
    }
    for(const side of [-1,1]) {
      const q=pos(DAM.rf+1,side*1.7);
      stepBody(q,-2*side*shaft.tx,-2*side*shaft.tz,.38,CREST.y,1.8);
      assert.ok(side*segLocal(shaft.s,q.x,q.z).v>1.27);
    }
  }
});

test('the gatehouse walls, window, console and apron rail block a player',()=>{
  const g=GATEHOUSE;
  for (const [x,z,dx,dz] of [
    [g.x0+1,-81,-2,0],[g.x0+1,-77.5,-2,0],[g.x1-1,-79,2,0],
    [g.x0+1,g.z0+1,0,-2],[g.x0+2,g.z1-1,0,2],[g.x0-2,g.z1-1,0,2],
  ]) {
    const q=stepBody({x,z},dx,dz,.38,g.y,1.8);
    assert.ok(Math.hypot(q.x-x,q.z-z)<.62,JSON.stringify(q));
  }
  const q=stepBody({x:LEVER.x,z:LEVER.z+1},0,-2,.38,g.y,1.8);
  assert.ok(q.z>LEVER.z+.3 && q.z<LEVER.z+.4);
  assert.equal(ceilingAt(g.x0+1,-79,g.y,1.8),g.y+g.h);
});

test('gatehouse panels and trim have no overlapping outward faces',async()=>{
  const { secretParts }=await import('../client/src/mines/elhalo/secrets.js');
  const blocks=[];
  secretParts({box:(...b)=>{if(b[0]>16) blocks.push(b.slice(0,6));},arcBox(){},cyl(){}});
  assert.ok(blocks.length>0);
  for(const [i,b] of blocks.entries()) for(const other of blocks.slice(0,i)) {
    for(let face=0;face<6;face++) {
      if(Math.abs(b[face]-other[face])>.0001) continue;
      const axes=[0,2,4].filter(k=>k!==(face & ~1));
      assert.ok(axes.some(k=>Math.min(b[k+1],other[k+1])-Math.max(b[k],other[k])<.0001),
        'coplanar faces on '+JSON.stringify([b,other]));
    }
  }
});

test('the crest leads straight through the control room doorway to the lever and back',()=>{
  const m=setup(),g=GATEHOUSE, z=(g.door.z0+g.door.z1)/2;
  assert.equal(g.y,CREST.y);
  const start={x:15,z:-83};
  const approach=[[18.2,-80.5],[18.2,z],[g.x0+1,z]];
  const up=walk([...approach,[LEVER.x,LEVER.z+.68]],start,CREST.y);
  assert.ok(Math.hypot(up.x-LEVER.x,up.z-LEVER.z-.68)<.35,JSON.stringify(up));
  assert.equal(up.y,g.y);
  const p=put(m,'a',up.x,up.z,up.y);
  m.action(p,.05);
  assert.equal(p.prompt?.k,'lever');
  const back=walk([...approach.reverse(),[start.x,start.z]],up,up.y);
  assert.ok(Math.hypot(back.x-start.x,back.z-start.z)<.35,JSON.stringify(back));
  assert.equal(back.y,CREST.y);
});

test('the east stairs lead over the dam and down the sealed mine to the backs of the explosive crates',()=>{
  const m=setup(), body={x:34,z:-48}, p=put(m,'a',body.x,body.z,terrain(body.x,body.z));
  p.corr=null;
  SECRET.doors = BLAST_DOORS[3].bit | BLAST_DOORS.find(d=>d.id==='mine').bit;
  const mine=VOIDS[0], path=mine.nodes.slice(1).reverse();
  const go=([x,z])=>{
    for(let i=0;i<300;i++){
      const dx=x-body.x,dz=z-body.z,d=Math.hypot(dx,dz);
      if(d<.06)return;
      const k=Math.min(1,.21/d);
      stepBody(body,dx*k,dz*k,.38,p.y,1.8);
      m.move(p,body.x,groundAt(body.x,body.z,p.y),body.z,.05);
      assert.equal(p.corr,null,'server corrected a legal move');
    }
    assert.fail('stuck walking to '+[x,z]);
  };
  for(const wp of [...PLANT.nodes,[14,-86.4],[6,-89.2],[-5,-89.2],[-6,-86.6],...path,[-40,-4]]) go(wp);
  const eye={x:p.x,y:p.y+EYE,z:p.z}, east={x:1,y:0,z:0};
  assert.ok(wallDist(eye,east,8)<4);
  assert.ok(walk([[-33,-4]],body,p.y).x < -36);
  assert.equal(SECRET.crack,false);
  Object.assign(p,{yaw:-Math.PI/2,pitch:0});
  m.throwNade(p,eye);
  assert.equal(m.nades.length,1);
  for(let i=0;i<60 && m.nades.length;i++){
    assert.ok(m.nades[0].x < -36,'grenade never crosses the stacked crates');
    m.tick(.05);
  }
  assert.equal(SECRET.crack,true);
  assert.ok(inOrbitalShelter(51,-2,54));
  assert.ok(wallDist(eye,east,8)>6);
  go([-33,-4]);
});

test('three physical keys can change hands by drop, down or departure and only the successful user spends one', () => {
  const m=setup(['a','b','c','d']);
  const rack=id=>put(m,id,KEY_SPOT.x-1,KEY_SPOT.z,KEY_SPOT.y);
  const panel=id=>put(m,id,LEVER.x,LEVER.z+.6,LEVER.y);
  const a=rack('a');
  press(m,a); press(m,a);
  assert.equal(m.snapshot().fk.filter(Boolean).length,2);
  for(const id of ['b','c','d']) press(m,rack(id));
  assert.deepEqual(m.snapshot().fk,[null,null,null]);
  assert.equal(m.personal('d').hasKey,false);
  press(m,panel('d'));
  assert.equal(m.flood,null);
  put(m,'a',62,57,-2);
  m.input('a',{ev:[['dk']]},100);
  assert.equal(m.personal('a').hasKey,false);
  assert.deepEqual(m.snapshot().fk.filter(Boolean),[[62,-2,57,1]]);
  const d=put(m,'d',62,57,-2);
  press(m,d);
  assert.ok(m.personal('d').hasKey);
  m.hurtPlayer(d,10000,null,null,'agua');
  assert.equal(d.state,'downed');
  press(m,a);
  assert.ok(m.personal('a').hasKey,'the downed player does not block picking up the key');
  m.leave('a');
  assert.equal(m.snapshot().fk.filter(Boolean).length,1);
  m.t+=60;
  m.tick(.05);
  assert.deepEqual(m.snapshot().fk.filter(Boolean),[[KEY_HOOKS[1].x,-2,57,0]]);
  press(m,put(m,'c',LEVER.x,GATEHOUSE.z0-.1,LEVER.y));
  assert.equal(m.flood,null,'no inserting the key through the back wall');
  press(m,panel('c')); press(m,panel('b'));
  assert.equal(m.flood.by,'c');
  assert.equal(m.personal('c').hasKey,false);
  assert.ok(m.personal('b').hasKey);
  assert.equal(m.keys.filter(k=>k.spent).length,1);
  m.t+=FLOOD.duration+1;
  m.tickFlood();
  m.wave=m.refillWave;
  m.tickFlood();
  assert.equal(m.snapshot().fk.filter(Boolean).length,2);
  assert.ok(m.personal('b').hasKey);
});

test('the laser fires exactly ten times when client packets include the remaining magazine',()=>{
  const m=setup(); m.phase='pvp';
  const g=POWER_GUNS.find(k=>k.w==='laser');
  const p=put(m,'a',g.x,g.z,g.y);
  press(m,p);
  for(let n=1;n<=11;n++) {
    m.t+=1;
    m.input('a',{w:g.w},n*2000-1000); // keep sending inputs between charged shots
    m.t+=1;
    m.input('a',{w:g.w, am:[Math.max(0,10-n),0],ev:[['s',p.x,p.y+EYE,p.z,0,0,1]]},n*2000);
    assert.equal(p.P.weapons.laser.mag,Math.max(0,10-n));
  }
  assert.equal(m.snapshot().ev.filter(e=>e[0]==='s').length,10);
});

test('the fixed pads start stocked, time from pickup and never add a laser reserve', () => {
  const m=setup(['a','b']);
  m.phase='pvp';
  const ready=i=>m.snapshot().pk.some(k=>k[0]===-1-i);
  assert.deepEqual(POWER_GUNS.map(g=>g.w),['francotirador','cohetes','laser']);
  for (const [i,g] of POWER_GUNS.entries()) {
    const [mag,reserve,delay]=[[4,8,90],[2,2,120],[10,0,120]][i];
    const p=put(m,'a',g.x,g.z,g.y);
    assert.ok(ready(i));
    press(m,p);
    assert.equal(p.w,g.w);
    const slot=p.P.weapons[g.w];
    assert.deepEqual([slot.mag,slot.reserve],[mag,reserve]);
    assert.ok(!ready(i));
    assert.equal(m.gunReady[i],m.t+delay);
    m.t+=delay-.1;
    assert.ok(!ready(i));
    m.t+=.11;
    assert.ok(ready(i));
    assert.equal(m.armoryAction(p,true),false);
    assert.ok(ready(i),'a full weapon does not consume the pickup');
    if(g.w==='laser') {
      for(let shot=0;shot<10;shot++) assert.ok(tryFire(p.P,m.t+shot*2));
      addAmmo(p.P,g.w,30);
      assert.equal(startReload(p.P,m.t+25),false);
      assert.equal(tryFire(p.P,m.t+26),false);
      assert.deepEqual([slot.mag,slot.reserve],[0,0]);
      press(m,p);
      assert.deepEqual([slot.mag,slot.reserve],[10,0]);
    }
  }
});

for (const route of armoryRoutes) test('horde follows a player through the '+route.id+' and back',()=>{
  const m=setup(), [x,z,y]=route.nodes[0];
  SECRET.doors = BLAST_DOORS[route.door].bit;
  const e=Object.assign(m.spawn('luchador'), {x,z,y,spd:4});
  for(const [tx,tz,ty] of [[72,57,-2],[x,z,y]]) {
    put(m,'a',tx,tz,ty);
    const distance=()=>Math.hypot(tx-e.x,tz-e.z,ty-e.y);
    for(let i=0;i<550 && distance()>2;i++) { m.t+=.1; m.ai(.1); }
    assert.ok(distance()<=2,'enemy stuck at '+[e.x,e.y,e.z]+' chasing '+[tx,ty,tz]);
  }
});

// Run the actual AI and collisions. A stuck enemy relocated to the canyon
// by the outdoor recovery code hasn't successfully followed the player.
function pursuit(m, [x,z,y=groundAt(x,z,50)], type='luchador') {
  m.rnd=rng(13);
  const e=Object.assign(m.spawn(type),{x,z,y,spd:4,tcool:999,lcool:999});
  return ([tx,tz,ty],seconds)=>{
    const p=put(m,'a',tx,tz,ty);
    const reached=()=>Math.hypot(e.x-tx,e.z-tz)<=e.st.reach && Math.abs(e.y-p.y)<1.6;
    for(let i=0;i<seconds*10 && !reached();i++) {
      const px=e.x, pz=e.z;
      m.t+=.1; m.ai(.1);
      assert.ok(Math.hypot(e.x-px,e.z-pz)<.6,'unexpected relocation');
    }
    assert.ok(reached(),type+' stuck at '+[e.x,e.z,e.y]+' chasing '+[tx,tz,p.y]);
  };
}

test('the horde rounds the cave bends to Arsenal 02 and can follow a player back outside',()=>{
  const m=setup(), chase=pursuit(m,[0,0]);
  SECRET.doors=BLAST_DOORS[1].bit;
  chase([72,57,-2],35);
  assert.equal(SECRET.doors,BLAST_DOORS[1].bit);
  chase([54,3,-2],25);
  chase([-32,-4],35);
  assert.ok(SECRET.doors & BLAST_DOORS[2].bit,'left through signals');
});

test('an open watch post does not send the horde the long way around to signals',()=>{
  const m=setup(), chase=pursuit(m,ENEMY_SPAWNS[0]);
  SECRET.doors=BLAST_DOORS[0].bit;
  chase([54,3,-2],35);
  assert.ok(SECRET.doors & BLAST_DOORS[2].bit);
});

test('the horde can enter, switch and leave the two mine loops behind the machinery',()=>{
  const m=setup(), chase=pursuit(m,ENEMY_SPAWNS[0]);
  m.openSecret('crack',m.players.get('a'));
  chase(MINE_PICKUPS.ammo[0],45);
  chase(MINE_PICKUPS.nade[0],25);
  chase(MINE_PICKUPS.ammo[1],15);
  chase(VOIDS[0].nodes[2],20);
});

test('La Doña takes the wide side of the mine equipment from either end of the railway',()=>{
  for (const [node,spot] of [[2,MINE_PICKUPS.ammo[0]],[5,MINE_PICKUPS.nade[0]]]) {
    const m=setup(), chase=pursuit(m,VOIDS[0].nodes[node],'gordo');
    chase(spot,12);
    chase(VOIDS[0].nodes[node],12);
  }
});

test('a player against the far wall of the upper pump hall stays on the pursuit route',()=>{
  const m=setup(), chase=pursuit(m,[31.3,-72.8,18.68]);
  chase([29.55,-78.45,18.68],5);
  chase([55,-74.5,10.28],15);
});

test('quick taps between ticks take and insert the key exactly once', () => {
  const m = new Match();
  m.join('a', { name: 'A', nowMs: 0 });
  assert.ok(m.setMode('a', { mode: 'ffa' }).ok);
  assert.ok(m.begin('a').ok);
  while (m.phase === 'break' && m.t < 10) m.tick(.1);
  assert.equal(m.phase, 'pvp');
  const tap = () => {
    m.input('a', { act: true }, 1000 * m.t);
    m.input('a', { act: false }, 1000 * m.t + 50);
    m.tick(.1);
  };
  const p = put(m, 'a', KEY_SPOT.x - .8, KEY_SPOT.z, KEY_SPOT.y);
  tap();
  assert.ok(m.personal('a').hasKey);
  put(m, 'a', LEVER.x, LEVER.z + .6, LEVER.y);
  m.tick(.1);
  assert.equal(m.flood, null, 'a pickup cannot also trip the lever');
  tap();
  assert.equal(m.flood.by, 'a');
  assert.equal(p.prompt.label, 'DISPONIBLE EN 4:00');
  m.t += 240;
  m.tickFlood();
  assert.equal(SECRET.flood, 0);
  assert.deepEqual(m.keys, KEY_HOOKS);
});

test('PvP refills four minutes after release and returns only the spent key to its hook', () => {
  for (const [mode, phase] of [['teams', 'pvp'], ['ffa', 'pvp'], ['canyon', 'wave']]) {
    const m = setup(['a', 'b', 'c']);
    Object.assign(m, { mode, phase, wave: 0, t: 37.3 });
    const panel = id => put(m, id, LEVER.x, LEVER.z + .6, LEVER.y);
    for (const [i, id] of ['a', 'b', 'c'].entries()) {
      const hook = KEY_HOOKS[i];
      press(m, put(m, id, hook.x - .8, hook.z, hook.y));
    }
    const a = panel('a'), b = panel('b');
    const start = m.t;
    press(m, a);
    assert.equal(a.prompt.label, 'DISPONIBLE EN 4:00');
    assert.equal(m.refillWave, 0);
    assert.equal(m.keys[0].spent, true);
    m.t = start + FLOOD.duration;
    m.tickFlood();
    assert.equal(m.flood, null);
    press(m, b);
    assert.equal(b.prompt.label, 'DISPONIBLE EN 3:19');
    assert.ok(m.personal('b').hasKey);

    m.t = start + 239.9;
    m.dropKey(put(m, 'c', 62, 57, -2));
    m.tickFlood();
    press(m, b);
    assert.equal(b.prompt.label, 'DISPONIBLE EN 0:01');
    assert.equal(b.prompt.ready, false);
    assert.deepEqual(m.snapshot().fk, [null, null, [62, -2, 57, 1]]);
    m.t += .1;
    m.tickFlood();
    m.action(b, .1);
    assert.equal(b.prompt.ready, true);
    assert.equal(SECRET.flood, 0);
    assert.deepEqual(m.keys[0], KEY_HOOKS[0]);
    assert.deepEqual(m.snapshot().fk, [[KEY_HOOKS[0].x, -2, KEY_HOOKS[0].z, 0], null, [62, -2, 57, 1]]);
    press(m, a);
    assert.equal(m.flood, null);
    press(m, b);
    assert.equal(m.flood.by, 'b');
    assert.equal(b.prompt.label, 'DISPONIBLE EN 4:00');
    m.shutSecrets();
    assert.equal(m.refillAt, 0);
    assert.deepEqual(m.keys, KEY_HOOKS);
  }
});

test('the open vault supplies individual keys and a flood spends just one', () => {
  const m = setup(['a', 'b', 'c']);
  m.ff = true;
  const p = put(m, 'a', KEY_SPOT.x - .4, KEY_SPOT.z, KEY_SPOT.y);
  press(m,p);
  assert.ok(m.personal('a').hasKey);
  assert.equal(m.personal('c').hasKey,false);
  assert.equal(m.keys.filter(k=>k.owner).length,1);
  // the lever: the horde on the floor drowns, and so does a player who stays under;
  // the owl overhead and whoever is up on El Paso Alto ride it out
  const low = m.spawn('luchador'); Object.assign(low, { x: 4, z: -10, y: groundAt(4, -10, 50), spd: 0 });
  const owl = m.spawn('lechuza'); Object.assign(owl, { x: 6, z: -12, y: groundAt(6, -12, 50) + 6 });
  const high = m.spawn('luchador'); Object.assign(high, { x: -31, z: 2, y: groundAt(-31, 2, 50), spd: 0 });
  const wet = put(m, 'b', 2, -20), dry = put(m, 'c', -32, -2);
  assert.ok(wet.y < floodLevel(wet.z) && dry.y > floodLevel(dry.z), 'one below the water line, one above');
  put(m, 'a', LEVER.x, LEVER.z + 0.6, LEVER.y); press(m, p);
  assert.ok(SECRET.flood > 0, 'the gates open');
  for (let i = 0; i < 200; i++) { m.tick(0.1); for (const e of [low, high]) { e.x = e === low ? 4 : -31; e.z = e === low ? -10 : 2; } }
  assert.equal(low.dead, true, 'the luchador on the floor is washed away');
  assert.equal(owl.dead, false, 'the owl flies over it');
  assert.equal(high.dead, false, 'El Paso Alto is high ground');
  assert.equal(wet.state, 'downed', 'a player on the floor drowns');
  assert.ok(Math.abs(wet.z - (-20 + FLOOD.shove)) < .01, 'only one shove');
  assert.equal(dry.state, 'alive', 'the one on high ground is fine');
  put(m, 'a', LEVER.x, LEVER.z + 0.6, LEVER.y); m.action(p, 0.1);
  assert.equal(p.prompt?.label, 'DISPONIBLE EN OLEADA 6');
  assert.equal(p.prompt.ready, false);
  for (let i = 0; i < 220; i++) m.tick(.1);
  m.t += 240;
  m.tickFlood();
  assert.ok(SECRET.flood, 'Horde still needs three waves even with friendly fire on');
  const next = () => { m.phase = 'break'; m.phaseUntil = m.t; m.tick(.05); m.tick(.05); };
  for (const wave of [4, 5]) {
    next();
    assert.equal(m.wave, wave);
    press(m, p);
    assert.equal(m.flood, null, 'both intervening waves stay locked');
    assert.equal(p.prompt.ready, false);
  }
  next();
  assert.equal(m.wave, 6);
  assert.equal(SECRET.flood, 0);
  assert.equal(m.keys.filter(k=>!k.spent).length,3);
  assert.ok(!m.personal('a').hasKey);
  press(m,p);
  assert.equal(m.flood,null,'even the player who used the last key needs another');
  press(m,put(m,'c',KEY_SPOT.x-.5,KEY_SPOT.z,-2));
  const teammate = put(m, 'c', LEVER.x, LEVER.z + .6, LEVER.y);
  press(m, teammate);
  press(m, p);
  assert.equal(m.flood.by, 'c', 'one shared release, even for simultaneous attempts');
  assert.equal(m.refillWave, 9);
  next(); next(); next();
  assert.ok(SECRET.flood, 'advancing cannot interrupt a flood in progress');
  for (let i = 0; i < (FLOOD.duration+1)*10; i++) m.tick(.1);
  assert.equal(SECRET.flood, 0);
  m.shutSecrets();
  assert.equal(m.refillWave, 0);
});

test('the front breaks shields once and leaves movement free, then the head must be submerged for three seconds', () => {
  const m = setup(), p = put(m, 'a', 2, -20);
  p.P.health = 54;
  p.P.shield = 100; m.grantPower(p, 'invuln');
  m.startFlood(p);
  m.t = arrival(p.x, p.z) + .3;
  m.tickFlood();
  assert.equal(p.P.shield, 0);
  assert.equal(p.P.health, 54);
  assert.equal(m.personal('a').air, undefined, 'feet wet, still breathing');
  const z = p.z;
  assert.ok(Math.abs(z - (-20 + FLOOD.shove)) < .01);
  m.move(p, 2.4, groundAt(2.4, z, p.y), z, .1);
  assert.equal(p.x, 2.4, 'immediate steering');
  m.t += 1; m.tickFlood();
  assert.equal(p.z, z, 'no second push');
  assert.equal(m.personal('a').air, 3);
  m.t += 1.5; m.tickFlood();
  assert.ok(Math.abs(p.P.health - 27) < .001);
  m.t += 1.49; m.tickFlood();
  assert.equal(p.state, 'alive');
  m.t += .01; m.tickFlood();
  assert.equal(p.state, 'downed');
  assert.equal(p.P.health, 0);
  assert.equal(p.deaths, 1);
  assert.equal(m.personal('a').air, undefined);
  assert.equal(m.events.some(e => e[0] === 'pvp'), false);
});

test('the player can run back against the shove and climb the north fort steps in time', () => {
  const m = setup(), p = put(m, 'a', 7, -46);
  m.startFlood(p);
  m.t = arrival(p.x, p.z) + .8;
  m.tickFlood();
  assert.ok(p.z > -45);
  for (let i=0; i<45; i++) {
    m.t += .1;
    if (i>=5 && p.z > -56) {
      const b = stepBody({x:p.x,z:p.z},0,-.51,.38,p.y,1.8);
      m.move(p,b.x,groundAt(b.x,b.z,p.y),b.z,.1);
    }
    m.tickFlood();
  }
  assert.ok(p.y > 4 && p.P.health > 0 && p.P.health < 100);
  assert.equal(p.state,'alive');
  assert.equal(m.personal('a').air,undefined);
});

test('surfacing stops loss immediately, re-entry starts fresh and draining clears the timer', () => {
  const m = setup(), p = put(m, 'a', 2, -20);
  m.startFlood(p);
  m.t = arrival(p.x, p.z) + 4; m.tickFlood();
  assert.equal(p.z, -20, 'no shove after the front');
  m.t += 1.2; m.tickFlood();
  const hp = p.P.health;
  assert.ok(Math.abs(hp - 60) < .001);
  m.move(p, p.x, p.y + 1.7, p.z, .2);
  m.t += .2; m.tickFlood();
  assert.equal(m.personal('a').air, undefined, 'jumping exposes the head');
  assert.equal(p.P.health, hp);
  m.move(p, p.x, groundAt(p.x, p.z, p.y), p.z, .3);
  m.t += .3; m.tickFlood();
  assert.equal(m.personal('a').air, 3);
  m.t += 2; m.tickFlood();
  assert.ok(Math.abs(p.P.health - 20) < .001, 'survives more than three seconds total');
  m.t = FLOOD.duration; m.tickFlood();
  assert.equal(m.personal('a').air, undefined);
  assert.ok(Math.abs(p.P.health - 20) < .001);
});

test('surge follows the creek ahead of the banks and drains south last', () => {
  assert.ok(arrival(0,-60) < arrival(18,-60));
  assert.ok(arrival(0,75) > FLOOD.delay + 12);
  for (const [x,z] of [[0,-60],[12,5],[0,74]]) {
    const t = arrival(x,z);
    assert.ok(floodHeight(x,z,t-.1) < groundAt(x,z,2));
    assert.ok(floodHeight(x,z,t+2) > floodLevel(z)-.2);
    assert.equal(floodHeight(x,z,FLOOD.duration), floodHeight(x,z,0));
  }
  assert.equal(floodHeight(0,-60,32), floodHeight(0,-60,0));
  assert.ok(floodHeight(0,72,32) > floodHeight(0,72,0)+1);
});

test('one shared cart sweeps bends downhill, then winches up slowly and nudges each foe once', () => {
  const m = setup(['a','b']);
  const top = railAt(CART.top);
  const p = put(m,'a',top.x,top.z,top.y+1.02);
  const other = put(m,'b',top.x,top.z+1,top.y);
  const foe = (d,type='luchador') => Object.assign(m.spawn(type), railAt(d));
  assert.equal(SECRET.crack,false,'the upper station works before clearing the crates');
  assert.equal(m.snapshot().cart[0], CART.top);
  const line = [foe(86,'gordo'),foe(51),foe(8.8)];
  const high = foe(51); high.y += 4;
  const aside = foe(51); aside.x += CART.halfWidth+aside.st.radius+.15;
  press(m,p); press(m,other);
  assert.equal(p.seat,'c');
  assert.equal(other.seat,null);
  assert.equal(m.snapshot().cart[1],-1);
  assert.equal(m.snapshot().pl.find(row => row[0]==='a')[17],5);
  const ride = () => {
    const t=m.t;
    while (m.cart.dir && m.t-t<40) { m.t+=.35; m.tickCart(); }
    assert.equal(p.seat,null);
    return m.t-t;
  };
  const descent=ride();
  assert.ok(line.every(e=>e.dead));
  assert.equal(p.kills,3);
  assert.ok(!high.dead && !aside.dead);
  assert.equal(other.P.health,100);
  assert.equal(m.cart.d,CART.bottom);
  assert.equal(SECRET.crack,false,'the cart stops behind the intact crates');
  const stop=railAt(CART.bottom);
  assert.ok(stop.x+CART.halfLength<MINE_CRATES.x0);
  assert.ok(p.x<stop.x-CART.halfLength && p.z===stop.z,'dismount uphill of the parked cart');
  const up = foe(48), hp=up.hp, x=up.x;
  press(m,p);
  assert.equal(m.cart.dir,1);
  assert.ok(ride() > 2*descent);
  assert.equal(up.hp,hp-8);
  assert.ok(Math.abs(up.x-x) > .65);
  assert.equal(m.cart.d,CART.top);
  assert.ok(p.x > top.x && p.x < VOIDS[0].nodes.at(-2)[0]);
});

test('the open mine mouth stays walkable past the parked cart and riders exit toward town', () => {
  const m=setup(['a']), top=railAt(CART.top), stop=railAt(CART.bottom);
  const p=put(m,'a',top.x,top.z,top.y);
  m.openSecret('crack',p);
  press(m,p);
  m.t+=30;
  m.tickCart();
  assert.equal(m.cart.d,CART.bottom);
  assert.ok(p.x>stop.x+CART.halfLength && p.x<CRACK.x);
  const side=stop.z+1.17;
  const inside=walk([[p.x,side],[stop.x-2,side]],p,p.y);
  assert.ok(inside.x<stop.x-1.6,'enter beside the parked car');
  const outside=walk([[CRACK.x,side],[CRACK.x+2,CRACK.z]],inside,inside.y);
  assert.ok(outside.x>CRACK.x+1.6,'exit on foot');
});

test('a player beside the lower wall switch can safely wait for the downhill cart in PvP', () => {
  const m = setup(['a','b']);
  m.phase = 'pvp';
  const [box] = CALL_BOXES;
  const caller = put(m,'a',box.x,box.z+.25,box.y-1.18);
  press(m,caller);
  assert.equal(m.cart.dir,-1);
  m.t+=30;
  m.tickCart();
  assert.equal(m.cart.d,CART.bottom);
  assert.ok(!m.cart.hit.has(caller.id));
  m.action(caller,.1);
  assert.equal(caller.prompt.k,'cart');
});

test('both station calls send the empty cart, never reverse it or steal a ride', () => {
  const m = setup(['a','b']);
  const [bottom,top] = CALL_BOXES.map((box,i) =>
    put(m,i ? 'b':'a',box.x,box.z+1.05,box.y-1.18));
  assert.equal(SECRET.crack,false, 'both landings operate independently of the lower barricade');
  const foe = Object.assign(m.spawn('luchador'),railAt(51));
  const arrive = stop => {
    m.t+=30;
    m.tickCart();
    assert.equal(m.cart.d,stop);
    assert.equal(m.cart.dir,0);
    assert.ok(SECRET.parked);
  };
  for (const [caller,other,dir,stop] of [[bottom,top,-1,CART.bottom],[top,bottom,1,CART.top]]) {
    m.action(caller,.1);
    assert.equal(caller.prompt.k,'cartCall');
    assert.equal(caller.prompt.ready,true);
    press(m,caller);
    assert.equal(caller.prompt.label,'VAGONETA EN CAMINO');
    const started = m.cart.at;
    m.t+=1;
    m.tickCart();
    press(m,other);
    press(m,caller);
    assert.equal(other.prompt.label,'VAGONETA EN USO');
    assert.equal(m.cart.at,started);
    assert.equal(m.cart.dir,dir);
    assert.equal(m.cart.rider,null);
    assert.equal(SECRET.parked,null);
    arrive(stop);
    assert.equal(caller.seat,null);
    if (stop===CART.top) {
      const q=railAt(stop);
      put(m,caller.id,q.x,q.z-1.1,q.y); // cross from the panel to the siding
    }
    m.action(caller,.1);
    assert.equal(caller.prompt.k,'cart');
  }
  assert.ok(foe.dead,'an empty downhill cart still sweeps the line');
  press(m,top);
  press(m,bottom);
  assert.equal(m.cart.rider,top.id);
  assert.equal(bottom.prompt.ready,false);
  arrive(CART.bottom);
  assert.equal(top.seat,null);
});

test('disconnect releases the seat, the empty cart reaches the stop and a new match resets it', () => {
  const m=setup(['a','b']), top=railAt(CART.top);
  const p=put(m,'a',top.x+1.4,top.z,top.y);
  m.openSecret('crack',p);
  press(m,p);
  m.t+=2; m.tickCart();
  m.setOnline('a',false);
  assert.equal(m.cart.rider,null);
  assert.equal(p.seat,null);
  m.t+=10; m.tickCart();
  assert.equal(m.cart.d,CART.bottom);
  m.reset();
  assert.equal(m.cart.d,CART.top);
  assert.ok(SECRET.parked);
});

test('a ground enemy follows the opened railway to the crest and can chase back out', () => {
  const m=setup(), p=put(m,'a',0,-86,CREST.y);
  m.openSecret('crack',p);
  const e=Object.assign(m.spawn('luchador'), {x:-32,z:-4,y:groundAt(-32,-4,50),spd:4});
  for (const goal of [[0,-86,CREST.y],[-31,-4,4]]) {
    [p.x,p.z,p.y]=goal;
    const distance=()=>Math.hypot(p.x-e.x,p.z-e.z,p.y-e.y);
    for (let i=0;i<420 && distance()>2;i++) { m.t+=.1; m.ai(.1); }
    assert.ok(distance()<=2, `enemy at ${e.x}, ${e.y}, ${e.z}`);
  }
});

test('the horde follows a player into the control room and back out',()=>{
  const m=setup(), p=put(m,'a',LEVER.x,LEVER.z+.7,GATEHOUSE.y);
  const e=Object.assign(m.spawn('luchador'),{x:5,z:-86,y:CREST.y,spd:4});
  for(const goal of [[LEVER.x,LEVER.z+.7,GATEHOUSE.y],[5,-86,CREST.y]]) {
    [p.x,p.z,p.y]=goal;
    const distance=()=>Math.hypot(p.x-e.x,p.z-e.z,p.y-e.y);
    for(let i=0;i<190 && distance()>2;i++){m.t+=.1;m.ai(.1);}
    assert.ok(distance()<=2,'enemy at '+[e.x,e.y,e.z]);
  }
});

test('La Doña can cross the crest road, reach the projecting turret and chase back', () => {
  const m = setup(), p = put(m,'a',MINIGUN.sx,MINIGUN.sz,CREST.y);
  m.openSecret('crack',p);
  press(m,p);
  const [x,z] = VOIDS[0].nodes.at(-1);
  const e = Object.assign(m.spawn('gordo'), { x,z,y:CREST.y });
  for (const reverse of [false,true]) {
    if (reverse) { press(m,p); put(m,'a',-11,-84,CREST.y); }
    let crossed = false;
    const goal = { x:p.x, z:p.z }; // the slam can knock a dismounted player back
    const distance = () => Math.hypot(e.x-goal.x,e.z-goal.z);
    for (let i=0; i<400 && (distance()>e.st.reach || e.leapS); i++) {
      m.t+=.1; m.ai(.1);
      assert.ok(e.y>=CREST.y, 'even the slam lands on the platform');
      if (Math.abs(e.x)<1) {
        crossed = true;
        assert.ok(crestPolar(e.x,e.z).r-e.st.radius >= CREST.r0-.001);
        assert.ok(crestPolar(e.x,e.z).r+e.st.radius <= CREST.r1+.001);
      }
    }
    assert.ok(crossed && distance()<=e.st.reach, `stopped at ${e.x},${e.z} (return=${reverse})`);
  }
});

test('the gun deck joins the road without a step and gives a clear shot into the canyon', () => {
  const m = setup(), u = MINIGUN, a = u.a+.025;
  const b = { x:DAM.cx+(DAM.rf+2.35)*Math.sin(a), z:DAM.cz-(DAM.rf+2.35)*Math.cos(a) };
  const p = put(m,'a',b.x,b.z,u.y);
  m.openSecret('crack',p);
  for (const dir of [1,-1]) for (let i=0;i<40;i++) {
    stepBody(b, -dir*.15*Math.sin(a),dir*.15*Math.cos(a),.38,u.y,1.8);
    assert.equal(groundAt(b.x,b.z,u.y),u.y);
    p.corr=null;
    m.move(p,+b.x.toFixed(2),u.y,+b.z.toFixed(2),.05);
    assert.equal(p.corr,null);
    if (dir===1 && i===39) assert.ok(Math.abs(crestPolar(b.x,b.z).r-GUN_DECK.r0-.38)<.001);
  }
  assert.ok(crestPolar(b.x,b.z).r>CREST.r0+1);
  const seat = {x:u.sx,z:u.sz};
  stepBody(seat,u.x-u.sx,u.z-u.sz,.38,u.y,1.8);
  assert.ok(Math.hypot(seat.x-u.x,seat.z-u.z)>.6, 'solid pedestal');
  for (const [x,z] of [[0,-38],[6,-45]]) {
    const d = {x:x-u.sx,y:groundAt(x,z,2)+1-(u.y+EYE),z:z-u.sz};
    const length = Math.hypot(d.x,d.y,d.z);
    for (const axis of ['x','y','z']) d[axis] /= length;
    assert.equal(wallDist({x:u.sx,y:u.y+EYE,z:u.sz},d,length),length);
    // The curb is visual cover. Check that it stays below these shots too.
    const out = d.z*Math.cos(u.a)-d.x*Math.sin(u.a);
    const edge = (crestPolar(u.sx,u.sz).r-GUN_DECK.r0+.22)/out;
    assert.ok(EYE+d.y*edge > GUN_DECK.curb+.035);
  }
});

test('LA ABUELA: mount it for the jeep turret\'s gun, stay put, and get off where you stood', () => {
  const m = setup();
  SECRET.crack = true;
  const p = put(m, 'a', MINIGUN.sx, MINIGUN.sz, MINIGUN.y);
  press(m, p);
  assert.equal(p.seat, 'm'); assert.equal(p.w, 'torreta');
  m.tick(0.1);
  assert.ok(Math.hypot(p.x - MINIGUN.sx, p.z - MINIGUN.sz) < 1e-6, 'pinned behind the gun');
  press(m, p);
  assert.equal(p.seat, null); assert.notEqual(p.w, 'torreta');
  m.countdown();
  assert.equal(SECRET.crack, false, 'the next match starts shut again');
});

test('the radio shutter seals both directions for one strike and clears the threshold safely', () => {
  const m=setup(['caller','friend','outside']);
  m.calm=false;
  const y=RADIO.y, z=(RADIO.door0+RADIO.door1)/2;
  const caller=put(m,'caller',ORBITAL_CONSOLE.x,ORBITAL_CONSOLE.z,y);
  const friend=put(m,'friend',RADIO.x0+.19,z,y);
  const outside=put(m,'outside',RADIO.x0+.05,z,y);
  const eye={x:-1,y:y+1.4,z}, east={x:1,y:0,z:0};
  const cross=(x,dx,enemy=false)=>stepBody({x,z},dx,0,.38,y,1.8,enemy).x;
  assert.ok(cross(-1,2)>0);
  assert.equal(wallDist(eye,east,3),3);
  assert.ok(m.tryCode(caller,m.orbitalCode,'orbital'));
  assert.ok(friend.x>RADIO.x0+RADIO.wall && outside.x<RADIO.x0);
  assert.ok(friend.corr && outside.corr);
  assert.ok(m.isHidden(friend) && m.isHidden(caller) && !m.isHidden(outside));
  assert.ok(cross(-1,2,true)<0 && cross(1,-2)>.5);
  assert.ok(wallDist(eye,east,3)<1.2);
  assert.ok(insideSolid({...eye,x:RADIO.x0+.1}));
  m.hurtPlayer(friend,75,outside,null,'wail');
  assert.equal(friend.P.shield,100);
  m.t=m.orbital.at+ORBITAL.duration-.1;
  m.tickOrbital();
  assert.equal(SECRET.radioOpen,false);
  m.t+=.11;
  m.tickOrbital();
  assert.equal(SECRET.radioOpen,true);
  assert.equal(m.isHidden(friend),false);
  assert.equal(wallDist(eye,east,3),3);
  assert.ok(cross(1,-2)<0 && cross(-1,2,true)>.5);
  m.hurtPlayer(friend,75,null,null,'wail');
  assert.ok(friend.P.shield<100);
  assert.equal(m.tryCode(caller,m.orbitalCode,'orbital'),false);
  m.countdown();
  assert.ok(m.startOrbital(caller));
  m.reset();
  assert.ok(SECRET.radioOpen);
});

test('the return pass catches an exposed late arrival but spares the whole radio crew', () => {
  const m = setup(['caller','friend']);
  const p = put(m,'caller',ORBITAL_CONSOLE.x,ORBITAL_CONSOLE.z,RADIO.y);
  const friend = put(m,'friend',4.68,52.9,RADIO.y);
  assert.ok(m.tryCode(p,m.orbitalCode,'orbital'));
  const {strikes,at} = m.orbital;
  assert.equal(strikes.length,65);
  assert.equal(strikes.at(-1).at-strikes[0].at,15);
  const returning = strikes.find(s => s.mop);
  m.t = at + returning.at - .01;
  m.tickOrbital();
  const heavy = Object.assign(m.spawn('gordo'),{x:22,z:-40,y:terrain(22,-40),hp:1500});
  m.t += .02;
  m.tickOrbital();
  assert.equal(heavy.dead,true);
  assert.ok(m.events.some(e=>e[0]==='k' && e[1]===heavy.id && e[7]==='pilar' && e[8]===22 && e[9]===-40));
  m.orbitalSplash({x:-.5,z:51.3,y:RADIO.y,big:1},p);
  for (const q of [p,friend]) {
    assert.equal(q.P.health,100);
    assert.equal(q.P.shield,100);
  }
});

test('El Pilar de Otoño: per-match 4-digit code, Fortín Sur radio console, wall-blocked splash, and canyon bombardment', () => {
  const m = setup(['radio', 'bunker', 'tunnel', 'building', 'cave', 'canyon']);
  assert.equal(ORBITAL_CLUES.length, 4, 'four canyon clue spots');
  assert.match(m.orbitalCode, /^\d{4}$/, 'per-match 4-digit orbital code');

  const [tx, tz, ty] = VOIDS[0].nodes[2];
  const pBunker = put(m, 'bunker', KEY_SPOT.x-2.5, KEY_SPOT.z-2.15, KEY_SPOT.y);
  const radio = put(m, 'radio', ORBITAL_CONSOLE.x, ORBITAL_CONSOLE.z, ORBITAL_CONSOLE.y);
  const pTunnel = put(m, 'tunnel', tx, tz, ty);
  // Tucked inside La Michoacana behind the solid north-east corner, away from doorways/windows
  const pBuilding = put(m, 'building', -20.5, 5.5, groundAt(-20.5, 5.5, 3));
  // Tucked inside La Cueva del Eco behind the headland pillar
  const pCave = put(m, 'cave', 34.4, 1.5, groundAt(34.4, 1.5, 3));
  // Exposed in the middle of the canyon (where the final big center strike hits)
  const pCanyon = put(m, 'canyon', 0, 0, groundAt(0, 0, 20));

  // The old underground console cannot call the barrage, even with its door open.
  assert.equal(m.tryCode(pBunker, m.orbitalCode, 'orbital'), false);

  m.action(radio,.1);
  assert.equal(radio.prompt?.k, 'orbital', 'tower works independently of the dam key');
  assert.equal(m.tryCode(pBunker,'2691'),false);
  assert.equal(m.tryCode(pBunker, m.orbitalCode, 'orbital'), false);
  m.openSecret('crack', pTunnel);

  assert.equal(inOrbitalShelter(pBunker.x, pBunker.y, pBunker.z), true, 'bunker is underground shelter');
  assert.equal(inOrbitalShelter(pTunnel.x, pTunnel.y, pTunnel.z), true, 'El Pasadizo dam tunnel is underground shelter');

  // Prompt at console before firing
  m.action(radio, 0.1);
  assert.equal(radio.prompt?.k, 'orbital');
  assert.equal(radio.prompt?.ready, true);

  // Wrong code rejected and emits cx
  m.events = [];
  const wrong = m.orbitalCode === '1234' ? '5678' : '1234';
  assert.equal(m.tryCode(radio, wrong, 'orbital'), false);
  assert.ok(m.events.some((e) => e[0] === 'cx' && e[1] === 'radio'));
  assert.equal(SECRET.orbital, 0);

  // Direct blast outside La Michoacana's solid south wall does not pass through the wall to pBuilding
  m.orbitalSplash({ x: 19.5, y: groundAt(19.5, 11, 20), z: 11, big: 1 }, radio);
  assert.equal(pBuilding.state, 'alive', 'solid building wall blocks orbital splash');
  assert.equal(pBuilding.P.health, 100, 'no splash damage through solid wall');

  // Spawn active enemies in the open canyon + keep unspawned enemies in the wave queue
  const eCenter = Object.assign(m.spawn('luchador'), { x: 1, z: 0, y: groundAt(1, 0, 20), spd: 0 });
  const eHeavy = Object.assign(m.spawn('gordo'), { x: -2, z: 2, y: groundAt(-2, 2, 20), spd: 0 });
  m.queue = ['luchador', 'mariachi', 'granjero'];

  // Advance past 1s code rate-limit and enter the right code
  m.t += 1.1;
  m.events = [];
  assert.equal(m.tryCode(radio, m.orbitalCode, 'orbital'), true);
  assert.ok(SECRET.orbital > 0);
  assert.ok(m.events.some((e) => e[0] === 'ob' && e[1] === 'radio'));

  // Snapshot carries orbital age and per-match code
  const snap = m.snapshot(false);
  assert.ok(snap.sc[6] >= 0, 'orbital age in snapshot');
  assert.equal(snap.sc[7], m.orbitalCode, 'orbital code synced to clients');

  // Console is now spent (once per match)
  m.t += 1.1;
  assert.equal(m.tryCode(radio, m.orbitalCode, 'orbital'), false);
  m.action(radio, 0.1);
  assert.equal(radio.prompt?.ready, false);

  // Run through the entire bombardment sequence
  let impacts = 0;
  for (let i = 0; i < Math.ceil((ORBITAL.duration + 1) * 10); i++) {
    m.t += 0.1;
    m.tickOrbital();
    impacts += m.events.filter((e) => e[0] === 'bi').length;
    m.events = [];
  }
  assert.ok(impacts >= ORBITAL.impacts, `fired all orbital impacts (${impacts})`);
  assert.equal(m.orbital, null, 'sequence finished cleanly');

  // Exposed enemies are killed, unspawned wave queue is untouched
  assert.equal(eCenter.dead, true, 'exposed luchador killed');
  assert.equal(eHeavy.dead, true, 'exposed La Doña killed');
  assert.equal(m.queue.length, 3, 'unspawned enemies in wave queue untouched');

  // Sheltered players (bunker, dam tunnel, building, cave) survive; exposed canyon player is downed
  assert.equal(radio.state, 'alive', 'operator survives the barrage');
  assert.equal(radio.P.shield, 100);
  assert.equal(pBunker.state, 'alive', 'player in bunker survived');
  assert.equal(pTunnel.state, 'alive', 'player in dam tunnel survived');
  assert.equal(pBuilding.state, 'alive', 'player inside building survived');
  assert.equal(pCave.state, 'alive', 'player inside cave survived');
  assert.equal(pCanyon.state, 'downed', 'exposed canyon player obliterated');

  // Next match resets orbital lock and rolls a code
  m.countdown();
  assert.equal(SECRET.orbital, 0);
  assert.match(m.orbitalCode, /^\d{4}$/);
});

test('El Pasadizo side bays and 2-door flank loops give cover, stay clear of the cart, flood, and hold pickups', () => {
  const m=setup();
  m.openSecret('crack',m.players.get('a'));
  assert.equal(MINE_ROOMS.length, 4);
  const loops = MINE_ROOMS.filter((rm) => rm.pillar);
  assert.equal(loops.length, 2, 'two 2-door flank loops');

  // Every prop stays clear of the minecart envelope across the full rail run.
  for (const prop of MINE_PROPS) {
    assert.ok(prop.u0 >= 2.0, `${prop.room} ${prop.k} sits well clear of the rails`);
  }
  for (let d = CART.bottom; d <= CART.top; d += 0.5) {
    const q = railAt(d);
    assert.ok(!insideSolid({ x: q.x, y: q.y + 0.5, z: q.z }), `rail clear at d=${d}`);
  }

  for (const rm of MINE_ROOMS) {
    const midV = (rm.v0 + rm.v1) / 2, backU = rm.pillar ? (rm.pillar.u1 + rm.u1) / 2 + 1.0 : (rm.u0 + rm.u1) / 2;
    const w = segWorld(rm.s, backU, midV), y = segFloor(rm.s, midV);
    // Sheltered from orbital barrage & capped by tunnel ceiling.
    assert.equal(inOrbitalShelter(w.x, y + 0.5, w.z), true, `${rm.id} is underground shelter`);
    assert.ok(passageRoof(w.x, w.z, y) <= y + rm.ceil + 0.15, `${rm.id} has overhead rock`);
    // Included in spillway flood surge.
    const point = { x: w.x, y: y + 0.2, z: w.z };
    const flow=tunnelFlow(point,0);
    assert.ok(flow, `${rm.id} floods with the tunnel`);
    assert.ok(tunnelFlow(point,flow.arrival+.3).depth > .22, `${rm.id} takes lethal flood surge`);

    if (rm.pillar) {
      const p = rm.pillar;
      // Rock pillar blocks both movement and line of sight between the two doors.
      const pm = segWorld(rm.s, (p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2), py = segFloor(rm.s, (p.v0 + p.v1) / 2);
      assert.equal(insideSolid({ x: pm.x, y: py + 1.2, z: pm.z }), true, `${rm.id} pillar is solid`);
      const from = segWorld(rm.s, 0.2, (p.v0 + p.v1) / 2), dir = { x: pm.x - from.x, y: 0, z: pm.z - from.z };
      const len = Math.hypot(dir.x, dir.z); dir.x /= len; dir.z /= len;
      assert.ok(wallDist({ x: from.x, y: py + 1.2, z: from.z }, dir, 8) < p.u1, `${rm.id} pillar stops shots`);

      // Walk through the south doorway, down the clear flank lane past the central equipment, and out the north doorway.
      const sDoor = segWorld(rm.s, 0.0, (rm.v0 + p.v0) / 2);
      const laneS = segWorld(rm.s, 3.4, (rm.v0 + p.v0) / 2);
      const laneN = segWorld(rm.s, 3.4, (p.v1 + rm.v1) / 2);
      const nDoor = segWorld(rm.s, 0.0, (p.v1 + rm.v1) / 2);
      const body = { x: sDoor.x, z: sDoor.z };
      let feet = segFloor(rm.s, (rm.v0 + p.v0) / 2);
      for (const next of [laneS, laneN, nDoor]) {
        const dist = Math.hypot(next.x - body.x, next.z - body.z), n = Math.max(1, Math.ceil(dist / 0.5));
        for (let i = 0; i < n; i++) {
          stepBody(body, (next.x - body.x) / (n - i), (next.z - body.z) / (n - i), 0.35, feet, 1.8);
          feet = groundAt(body.x, body.z, feet + 0.5);
        }
        assert.ok(Math.hypot(body.x - next.x, body.z - next.z) < 0.75, `${rm.id} walkable through loop to (${next.x.toFixed(1)}, ${next.z.toFixed(1)})`);
      }
    }
  }

  // All tunnel ammo/nade pickup spots sit in open air inside the expanded rooms.
  for (const [x, z, y] of [...MINE_PICKUPS.ammo, ...MINE_PICKUPS.nade]) {
    assert.equal(insideSolid({ x, y: y + 0.4, z }), false, `mine pickup ${x},${z} is clear`);
    assert.equal(inOrbitalShelter(x, y + 0.4, z), true, `mine pickup ${x},${z} is inside the tunnel`);
  }
});
