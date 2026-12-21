import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../server/elhalo/match.js';
import { BUFADORA, CANYON_POLY, MAP, JEEP_SPAWN, terrain, waterAt, creekX, ELOTE, collideJeep, stepBody } from '../server/elhalo/map.js';
import { groundAt, TRUCK, TRUCK_SPEED, truckAt, truckBody } from '../server/elhalo/map.js';
import { driveJeep, motor, resetDrive } from '../client/src/mines/elhalo/drive.js';
import { makeJeep, makeTruck } from '../client/src/mines/elhalo/models.js';

function jeep() {
  const v = { x: 0, y: groundAt(0, 20, 50), z: 20, yaw: 0 };
  resetDrive(v);
  return v;
}

function run(v, frames, gas, steer = 0, wet = false) {
  for (let i = 0; i < frames; i++) motor(v, 1 / 60, gas, steer, wet);
  return v;
}

test('El Toro launches progressively, coasts, brakes to zero and then reverses', () => {
  const v = run(jeep(), 30, 1);
  assert.ok(v.spd > 3 && v.spd < 6 && v.spin > 0);
  run(v, 150, 1);
  assert.equal(v.spd, 17);
  assert.ok(v.spin < .01);
  const coast = run({ ...v }, 30, 0);
  run(v, 30, -1);
  assert.ok(coast.spd < 17 && coast.spd > v.spd && v.spd > 0);
  for (let i = 0; i < 60 && v.spd > 0; i++) run(v, 1, -1);
  assert.equal(v.spd, 0);
  assert.equal(run(v, 90, -1).spd, -7);
  assert.equal(run(coast, 600, 0).spd, 0);
});

test('steering needs travel, reverses when backing up and carries momentum through turns', () => {
  const v = run(jeep(), 30, 0, 1);
  assert.equal(v.yaw, 0);
  assert.ok(run({ ...v }, 30, -1, 1).yaw > 0);
  const dry = run({ ...v }, 30, 1, 1);
  const wet = run({ ...v }, 30, 1, 1, true);
  assert.ok(dry.yaw < 0 && dry.side < 0);
  assert.ok(wet.spd < dry.spd && wet.spin > dry.spin);
  run(dry, 60, 0);
  assert.equal(dry.steer, 0);
  assert.ok(Math.abs(dry.side) < .01);
  resetDrive(wet);
  assert.deepEqual(wet, { ...jeep(), yaw: wet.yaw });
});

test('canyon driving covers the same distance at 30 and 120 fps', () => {
  function trip(fps) {
    const v = jeep();
    for (let i = 0; i < fps * 2; i++) driveJeep(v, 1 / fps, 1, 0, () => null, null);
    return v.z;
  }
  assert.ok(trip(30) < 4);
  assert.ok(Math.abs(trip(30) - trip(120)) < .15);
});

test('the wider canyon opens turning space and El Toro drives through a cactus on client and server', () => {
  const area = CANYON_POLY.reduce((sum,[x,z],i) => {
    const [u,v] = CANYON_POLY[(i+1) % CANYON_POLY.length];
    return sum + (x*v - z*u)/2;
  }, 0);
  assert.ok(area > 8925*1.23 && area < 8925*1.27);
  const rocks = MAP.circles.filter(c => c.k === 'rock');
  assert.equal(rocks.length, 10);
  assert.ok(ELOTE.x < creekX(ELOTE.z)-3);
  const c = MAP.stops.find(c => c.k === 'cactus');
  const m = new Match(), p = { id:'driver' };
  const v = {x:c.x, z:c.z+2, y:terrain(c.x,c.z+2), yaw:0};
  resetDrive(v);
  m.jeep = { ...v, driver:p.id };
  const pedestrian = {...v};
  stepBody(pedestrian,0,-4,.4,v.y,1.8);
  assert.ok(pedestrian.z > c.z+c.r);
  for (let i=0; i<11; i++) {
    driveJeep(v,.1,1,0,()=>null,null);
    m.drive(p,[v.x,v.y,v.z,v.yaw],.1);
    assert.equal(m.jeep.z,v.z);
    assert.ok(!m.jeep.corr);
  }
  assert.ok(v.z < c.z-2);
  const rock = rocks[0], q = { x:rock.x+.2, z:rock.z };
  collideJeep(q,terrain(q.x,q.z));
  assert.ok(Math.hypot(q.x-rock.x,q.z-rock.z) > rock.r, 'rock still blocks the jeep');
});

test('El Toro can loop both forts at full throttle without a server correction', () => {
  const route = [
    [0,-18],[2,-31],[13,-44],[15,-58],[9,-67],[-7,-66],[-13,-58],[-12,-44],[-3,-28],
    [-3,5],[-1,27],[11,43],[14,56],[9,64],[-6,67],[-12,58],[-12,45],[-2,31],[0,16],[0,0],
  ];
  const v = {...JEEP_SPAWN, y:terrain(JEEP_SPAWN.x,JEEP_SPAWN.z)};
  resetDrive(v);
  const m = new Match(), p = {id:'driver'};
  m.jeep = {...v, driver:p.id};
  for (const [x,z] of route) {
    const distance = () => Math.hypot(v.x-x, v.z-z);
    for (let i=0; i<100 && distance()>3; i++) {
      const turn = Math.atan2(v.x-x,v.z-z) - v.yaw;
      const steer = -2*Math.atan2(Math.sin(turn),Math.cos(turn));
      driveJeep(v,.05,1,Math.max(-1,Math.min(1,steer)),waterAt,null);
      m.drive(p,[v.x,v.y,v.z,v.yaw],.05);
      assert.ok(!m.jeep.corr);
    }
    assert.ok(distance()<=3, 'reached ' + [x,z]);
  }
});

test('front tyres steer and rear tyres spin faster under power in both render passes', () => {
  const car = makeJeep(), body = car.root.children[0];
  const v = jeep();
  car.ride(v, { ...v }, .05, true);
  const old = { ...v };
  v.z -= .1; v.steer = .2; v.spin = 3;
  car.ride(v, old, .05, true);
  for (const material of [body.material, body.customDepthMaterial]) {
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>' };
    material.onBeforeCompile(shader);
    const { roll, steer } = shader.uniforms;
    assert.equal(steer.value, .2);
    assert.ok(roll.value.z < roll.value.x && roll.value.x < 0);
  }
});

test('a glancing hit slides along the supply truck without driving through it', () => {
  const truck = truckBody({ x: 0, z: 16, yaw: Math.PI / 2 });
  const v = { ...jeep(), yaw: -.3, spd: 14 };
  driveJeep(v, .2, 0, 0, () => null, truck);
  const { x, z } = v;
  driveJeep(v, .1, 0, 0, () => null, truck);
  assert.ok(v.x > x && v.z === z && z > truck.z);
  assert.ok(Math.hypot(v.spd, v.side) < 4);
});

test('the delivery truck slows into both stops, stays put and pulls away gradually', () => {
  function distance(t, dt) {
    const a = truckAt(t), b = truckAt(t + dt);
    return Math.hypot(b.x - a.x, b.z - a.z);
  }
  const stops = TRUCK.legs.filter(l => l.stop);
  assert.equal(stops.length, 2);
  for (const { t0, t1 } of stops) {
    assert.deepEqual(truckAt(t0), truckAt(t1 - .001));
    assert.ok(distance(t0, -.1) < .1 && distance(t0, -.5) > 1);
    assert.ok(distance(t1, .1) < .1 && distance(t1, .5) > 1);
  }
  // Keep the nose aligned with actual travel, including the approach to the south tunnel.
  for (let t = 0; t < TRUCK.secs; t += .01) {
    const p = truckAt(t), q = truckAt(t + .01);
    const dx = q.x - p.x, dz = q.z - p.z;
    assert.ok(Math.hypot(dx, dz) <= TRUCK_SPEED * .01 + 1e-8);
    assert.ok(Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) < .006);
  }
});

test('delivery wheels roll by distance, steer into the bend and freeze at the pickup', () => {
  const car = makeTruck(), body = car.root.children[0];
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>' };
  body.material.onBeforeCompile(shader);
  const { roll, steer } = shader.uniforms;
  const at = t => truckBody(truckAt(t));
  const stop = TRUCK.legs.find(l => l.stop);
  // Include the approach curve from the northwest before the long straight.
  let prev = at(0);
  const step = t => {
    const pose = at(t);
    car.ride(pose, prev, .025, false, () => {});
    prev = pose;
  };
  step(0);
  let turned = false;
  for (let i = Math.floor(stop.t0/.025); i >= 0; i--) {
    step(stop.t0 - i * .025);
    if (Math.abs(steer.value) > .1) turned = true;
  }
  assert.ok(turned);
  const parked = roll.value.clone();
  assert.notEqual(parked.x, 0);
  step(stop.t0 + 1);
  assert.deepEqual(roll.value, parked);
  step(stop.t1 + .025);
  assert.notEqual(roll.value.z, parked.z);
});

function toroAt(x=0, z=20) {
  const m = new Match();
  for (const id of ['driver','gunner','shot']) m.join(id, { name:id, nowMs:0 });
  m.begin('driver');
  m.phase = 'wave';
  m.wave = 15;
  const j = m.spawnJeep({ x, z, yaw:0 });
  const [driver, gunner, shot] = [...m.players.values()];
  return { m, j, driver, gunner, shot };
}

test('horde armor resists rifle fire, loses tires and explodes once before a fresh Toro arrives', () => {
  const {m,j,shot} = toroAt();
  const hp = j.hp;
  const shoot = (w,z) => {
    shot.w=w; shot.tokens=1;
    Object.assign(shot,{x:4,y:j.y,z});
    m.shot(shot,{x:4,y:j.y+.5,z},{x:-1,y:0,z:0});
  };
  shoot('rifle',20);
  assert.ok(j.hp < hp && j.hp > hp-1);
  for (let i=0;i<4;i++) shoot('rifle',18.75);
  assert.equal(j.flats,2);
  assert.equal(m.snapshot().js[0][13],2);
  const v = run({...jeep(),flats:j.flats},300,1);
  assert.ok(v.spd < 14 && v.spd > 10);
  const before=j.hp;
  shoot('francotirador',20);
  assert.ok(j.hp < before-60);
  for (let i=0;i<2;i++) m.blast({x:0,y:j.y+.7,z:20},6.8,340,shot,'rocket');
  assert.ok(j.dead);
  assert.equal(m.snapshot().ev.filter(e=>e[0]==='tx').length,1);
  m.t+=6; m.vehicles();
  assert.equal(m.jeep,null);
  m.t+=55; m.vehicles();
  assert.ok(m.jeep && m.jeep.id!==j.id && !m.jeep.flats && m.jeep.hp===hp);
});

test('turret keeps its traverse when the driver turns', () => {
  const {m,j,driver,gunner}=toroAt();
  m.enterJeep(driver,j); m.enterJeep(gunner,j);
  j.ty=gunner.yaw=.4;
  m.drive(driver,[j.x,j.y,j.z,1],.1);
  assert.equal(j.yaw,1);
  assert.equal(j.ty,1.4);
  assert.equal(gunner.yaw,j.ty);
  m.input(gunner.id,{yaw:.5,traverse:.4,pitch:.2},400);
  assert.equal(j.ty,1.4);
  assert.equal(j.tp,.2);
});

test('La Bufadora carries both seats through one launch and ignores grounded input until landing', () => {
  const {m,j,driver,gunner}=toroAt(BUFADORA.x,BUFADORA.z);
  m.enterJeep(driver,j); m.enterJeep(gunner,j);
  const floor=j.y;
  m.bufNext=m.t;
  for (let i=0;i<15;i++) { m.tickBufadora(); m.vehicles(.1); m.t+=.1; }
  m.drive(driver,[j.x,floor,j.z,0],.1);
  assert.ok(j.y>floor+16);
  assert.equal(driver.y,j.y-.25);
  assert.equal(gunner.y,j.y+.85);
  assert.equal(m.snapshot().js[0][14],1);
  for (let i=0;i<20;i++) { m.tickBufadora(); m.vehicles(.1); m.t+=.1; }
  assert.equal(j.y,floor);
  assert.equal(driver.seat,'d');
  assert.equal(gunner.seat,'g');
});

test('the locomotive and caboose shove and damage driven or parked Toros, with no repeated damage per tick', () => {
  const train=truckBody(truckAt(24,true));
  for (const car of [train,train.cars.at(-1)]) {
    const {m,j,driver}=toroAt(car.x,car.z);
    if (car===train) m.enterJeep(driver,j);
    j.y=car.y;
    const hp=j.hp;
    m.trainImpact(j,train);
    assert.ok(Math.hypot(j.x-car.x,j.z-car.z)>1);
    assert.ok(j.hp<hp);
    if (j.driver) assert.ok(j.corr);
    const after=j.hp;
    Object.assign(j,{x:car.x,y:car.y,z:car.z});
    m.trainImpact(j,train);
    assert.equal(j.hp,after);
  }
});
