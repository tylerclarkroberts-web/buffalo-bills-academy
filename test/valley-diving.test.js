import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { newWorld, World } from '../server/valley/world.js';
import { airLimit, diveSites, diveThreshold, validDiveLog } from '../server/valley/diving.js';
import { blocked, waterDepth, waterLevel, height } from '../server/valley/land.js';
import { diveScene } from '../client/src/valley/dive.js';
import { disposeTree } from '../client/src/valley/facets.js';

function setup() {
  let t = 1200000;
  const now = () => t;
  const world = new World(newWorld(t), now, () => assert.fail('diving cannot bank a pack'));
  world.doc.wilds = [];
  const join = (id = 'a') => world.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join();
  const h = world.profile(p);
  const step = (n = 1) => {
    while (n--) {
      t += 50;
      world.step();
    }
  };
  const stage = (point = diveSites[0]) => {
    const { x, z } = point;
    Object.assign(p, { x, z, safe: false, swimming: true });
    Object.assign(p.partner, { x, z: z + 1 });
    step();
  };
  const act = (act, id) => world.action(p, { act, id });
  return { world, p, h, join, step, stage, act, now };
}

test('each tide leaves six navigable fossil beds with a bottom and an unblocked camera', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  scene.fog = new T.FogExp2(0x667788, 0.015);
  const draw = diveScene(scene),
    s = { home: {} };
  for (const site of diveSites) {
    const { x, z } = site;
    assert.ok(!blocked(x, z, true));
    for (const sea of [-0.98, 1.04]) {
      assert.ok(waterDepth(x, z, sea) > diveThreshold + 1.5);
      const body = new T.Vector3(x, height(x, z) + 0.23, z);
      for (let yaw = 0; yaw < 6.29; yaw += 0.3) {
        const center = new T.Vector3();
        draw(s, body, camera, center, sea, yaw, 0.32, 1, false, false);
        const eye = camera.position;
        assert.ok(eye.y < waterLevel(eye.x, eye.z, sea) && eye.y > height(eye.x, eye.z));
        assert.ok(Number.isFinite(center.y));
      }
    }
    assert.equal(scene.children.length, 1);
    assert.ok(scene.getObjectByName(site.name)?.geometry.attributes.position.count > 20);
    assert.ok(scene.getObjectByName(site.habitat)?.children.length <= 5);
  }
  draw(s, new T.Vector3(0, 1.45, 0), camera, new T.Vector3(), 0, 0, 0, 0, true, true);
  assert.equal(scene.children.length, 0, 'returning inland releases the garden');
  disposeTree(scene);
});

test('a dive reaches the reef gradually and its fossil is recorded once, even across a rescue', () => {
  const { world, p, h, join, step, stage, act } = setup();
  act('dive');
  assert.ok(!p.diving);
  stage();
  const friend = join('b');
  Object.assign(friend, { x: p.x + 3, z: p.z, safe: false, swimming: true });
  p.timers.shark = friend.timers.shark = world.t + 100;
  p.haul.push({ id: 'loose', species: 'isotelus' });
  h.waypoint = { x: p.x, z: p.z, label: 'My marker' };
  act('recordDive', 'coil');
  act('dive');
  step(4);
  assert.ok(p.diving && p.dive > 0 && p.dive < 1);
  act('recordDive', 'coil');
  assert.equal(h.diveLog, undefined, 'surface and mid-descent presses do not record a fossil');
  step(40);
  const seen = world.snapshot(friend).players.find((q) => q.id === p.id);
  assert.equal(seen.dive, p.dive);
  assert.equal(seen.air, undefined);
  assert.ok(p.depth - p.dive > 1 && p.depth - p.dive < 1.5);
  act('recordDive', '__proto__');
  act('recordDive', 'jaw');
  assert.equal(h.diveLog, undefined);
  p.x -= 4;
  act('recordDive', 'coil');
  assert.equal(h.diveLog, undefined);
  p.x += 4;
  act('recordDive', 'coil');
  act('recordDive', 'coil');
  assert.deepEqual(h.diveLog, ['coil']);
  assert.equal(h.waypoint, null);
  assert.equal(p.haul.length, 1);
  assert.equal(airLimit(h), 19);
  assert.equal(world.profile(friend).diveLog, undefined);
  act('dive');
  step(3);
  assert.ok(p.dive > 0 && !p.diving);
  step(80);
  assert.ok(!p.dive && p.air == null && p.swimming);
  world.leave(p, true);
  assert.deepEqual(world.profile(join()).diveLog, ['coil']);
});

test('a dive persists on reconnect, air runs out safely, and shoals force a swimmer up', () => {
  const { world, p, join, step, stage, act } = setup();
  stage();
  p.timers.shark = world.t + 100;
  act('dive');
  step(85);
  world.disconnect(p.id);
  assert.equal(join(), p);
  assert.ok(p.air < 14 && p.dive > 4);
  step(280);
  assert.ok(!p.diving && p.dive > 0 && p.hp === 100);
  act('dive');
  assert.ok(!p.diving, 'tapping dive cannot skip the trip to the surface');
  step(45);
  assert.ok(!p.dive && p.air > 0 && p.air < 18, 'air starts replenishing at the surface');
  step(92);
  act('dive');
  step(30);
  assert.ok(p.diving);
  p.z = 104;
  p.x = -136;
  step();
  assert.ok(!p.diving && !p.dive && !p.swimming && p.hp === 100);
});

test('sharks reach the bottom and discovery records reject unknown or duplicated fossils', () => {
  const { p, h, step, stage, act } = setup();
  stage();
  act('dive');
  step(80);
  assert.ok(p.diving && p.hp === 72);
  assert.ok(validDiveLog(h.diveLog) && validDiveLog(diveSites.map((s) => s.id)));
  for (const ids of ['coil', ['coil', 'coil'], ['bad'], ['__proto__'], [null], {}]) {
    assert.ok(!validDiveLog(ids));
  }
});
