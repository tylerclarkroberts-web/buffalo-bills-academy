import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../server/elhalo/match.js';
import { CANYON_POLY, MAP, JEEP_SPAWN, terrain, waterAt, creekX, ELOTE, collideJeep, stepBody } from '../server/elhalo/map.js';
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
