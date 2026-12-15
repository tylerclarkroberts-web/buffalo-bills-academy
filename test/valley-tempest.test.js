import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { thunderPan, fracturePulse, hearsFracture } from '../client/src/valley/weatherCues.js';
import { tempest } from '../client/src/valley/tempest.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { conditions } from '../server/valley/catalog.js';

function visit() {
  const scene = new THREE.Scene();
  const draw = tempest(scene);
  const [clouds, bolts, rain] = scene.children;
  return { scene, draw, clouds, bolts, rain };
}

test('the same lightning forks appear for a late joiner across the valley, even on low detail', () => {
  const a = visit(),
    b = visit();
  const strike = conditions(1206);
  a.draw(0, -48, 5, strike, false, false);
  b.draw(-180, 60, 0.1, strike, true, false);
  assert.ok(a.bolts.visible && b.bolts.visible);
  const path = a.bolts.geometry.attributes.position.array.slice();
  assert.ok(path.every(Number.isFinite) && path.some(Boolean));
  assert.deepEqual(b.bolts.geometry.attributes.position.array, path);
  assert.ok(a.rain.geometry.drawRange.count > b.rain.geometry.drawRange.count);
  a.draw(0, -48, 7, conditions(1208), false, false);
  assert.equal(a.bolts.visible, false);
  a.draw(0, -48, 12, conditions(1215), false, false);
  assert.ok(a.bolts.visible);
  assert.notDeepEqual(a.bolts.geometry.attributes.position.array, path);
  disposeTree(a.scene);
  disposeTree(b.scene);
});

test('thunder pans from the primary fork, or from the volcano in an ash storm', () => {
  const { scene, draw, bolts } = visit();
  const strike = conditions(1206);
  draw(0, 0, 0, strike, false, false);
  const points = bolts.geometry.attributes.position;
  // The first pair at cloud height is centred around the strike bearing.
  const x = points.getX(1) + points.getX(2);
  const z = points.getZ(1) + points.getZ(2);
  const yaw = Math.atan2(x, -z);
  assert.ok(Math.abs(thunderPan(strike, { yaw })) < 0.0001);
  assert.ok(thunderPan(strike, { yaw: yaw - Math.PI / 2 }) > 0.8);
  assert.ok(thunderPan(strike, { yaw: yaw + Math.PI / 2 }) < -0.8);
  const ash = { weather: 'ash', thunder: 1814 };
  assert.ok(thunderPan(ash, { x: 0, z: 0, yaw: 0 }) > 0);
  assert.ok(thunderPan(ash, { x: 0, z: 0, yaw: Math.PI }) < 0);
  disposeTree(scene);
});

test('the fracture opens with a live sound cue, never replayed on a late join or a delayed snapshot', () => {
  const at = (time) => ({ time, ...conditions(time) });
  for (const t of [1506, 1566, 1746, 3906]) {
    assert.equal(fracturePulse(t), 0);
    assert.ok(fracturePulse(t + 2.4) > 0.99);
    assert.equal(fracturePulse(t + 14), 0);
    assert.ok(hearsFracture(at(t), at(t - 0.1)));
    assert.ok(!hearsFracture(at(t + 0.1), at(t)));
    assert.ok(!hearsFracture(at(t)));
    assert.ok(!hearsFracture(at(t + 1), at(t - 0.1)));
  }
  assert.ok(!hearsFracture(at(1806), at(1805.9)));
});

test('reduced motion keeps a still eclipse without falling rain, lightning, or a bright sky pulse', () => {
  const { scene, draw, clouds, bolts, rain } = visit();
  const sky = conditions(1206);
  draw(0, 0, 8, sky, false, false);
  assert.ok(rain.visible && bolts.visible);
  draw(0, 0, 9, sky, false, true);
  assert.ok(clouds.visible && clouds.material.uniforms.eclipse.value);
  assert.equal(clouds.material.uniforms.clock.value, 0);
  assert.equal(clouds.material.uniforms.flash.value, 0);
  assert.ok(!rain.visible && !bolts.visible);
  draw(0, 0, 10, conditions(420), false, false);
  assert.ok(rain.visible && !clouds.material.uniforms.eclipse.value);
  draw(0, 0, 13, conditions(900), false, false);
  assert.ok(scene.children.every((mesh) => !mesh.visible));
  disposeTree(scene);
});

test('camp showers are quiet and sparse, and ordinary coastal squalls do not cause an eclipse', () => {
  const { scene, draw, clouds, bolts, rain } = visit();
  const drizzle = conditions(420, 'camp');
  draw(0, 0, 1, drizzle, false, false);
  const drops = rain.geometry.drawRange.count;
  assert.ok(rain.visible && !bolts.visible && !clouds.material.uniforms.eclipse.value);
  const storm = conditions(2, 6);
  draw(-127, -567, 2, storm, false, false);
  assert.equal(storm.weather, 'storm');
  assert.ok(bolts.visible && rain.visible && !clouds.material.uniforms.eclipse.value);
  assert.ok(rain.geometry.drawRange.count > drops && drizzle.gale < storm.gale);
  draw(0, 0, 3, conditions(1206, 'camp'), false, false);
  assert.ok(scene.children.every((mesh) => !mesh.visible));
  disposeTree(scene);
});

test('the apparent moon crosses the sun on the warning and moves clear as the weather lifts', () => {
  const { scene, draw, clouds } = visit();
  const transit = (seconds) => {
    draw(0, 0, 0, conditions(seconds), false, false);
    assert.ok(clouds.visible && clouds.material.uniforms.eclipse.value);
    return clouds.material.uniforms.transit.value;
  };
  assert.ok(transit(1180) < 0);
  assert.equal(transit(1270), 0);
  assert.ok(transit(1494) > 0);
  disposeTree(scene);
});
