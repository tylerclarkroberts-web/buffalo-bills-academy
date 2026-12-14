import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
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
