import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { conditions } from '../server/valley/catalog.js';
import { volcano } from '../client/src/valley/volcano.js';
import { disposeTree } from '../client/src/valley/facets.js';

test('Cinder Ridge has a distant plume and local vents that settle in reduced motion', () => {
  const scene = new T.Scene(),
    update = volcano(scene);
  const active = () => {
    const buffers = [];
    scene.traverseVisible((node) => {
      if (!node.isInstancedMesh) return;
      assert.ok(node.instanceMatrix.array.every(Number.isFinite));
      assert.ok(node.instanceColor.array.every(Number.isFinite));
      buffers.push(node.instanceMatrix.array.slice(0, 16 * node.count));
    });
    return buffers;
  };
  const eruption = { volcanic: 1 };
  update(0, 0, 3, {}, false, false);
  const idle = active();
  update(0, 0, 4, eruption, false, false);
  const hot = active();
  assert.ok(hot.length > idle.length && idle.length > 0, 'fountain joins the steam plume');
  update(581, -568, 5, eruption, false, false);
  const close = active();
  assert.ok(close.length > hot.length, 'nearby fissures have their own emitters');
  update(581, -568, 5, eruption, true, false);
  const low = active();
  assert.equal(low.length, close.length);
  for (const [i, data] of low.entries()) {
    assert.ok(data.length < close[i].length);
    assert.deepEqual(data, close[i].slice(0, data.length), 'adaptive quality preserves launch phases');
  }
  update(581, -568, 6, eruption, true, true);
  const reduced = active();
  assert.ok(reduced.length < close.length);
  update(581, -568, 32, eruption, true, true);
  assert.deepEqual(active(), reduced);
  const bolt = scene.getObjectByProperty('type', 'LineSegments');
  update(0, 0, 10, conditions(1861), false, false);
  assert.ok(bolt.visible && bolt.geometry.attributes.position.array.every(Number.isFinite));
  update(0, 0, 10, conditions(1861), false, true);
  assert.equal(bolt.visible, false);
  let buffers = 0;
  scene.traverse((node) => {
    if (node.geometry) {
      buffers++;
      node.geometry.addEventListener('dispose', () => buffers--);
    }
  });
  disposeTree(scene);
  assert.equal(buffers, 0);
});
