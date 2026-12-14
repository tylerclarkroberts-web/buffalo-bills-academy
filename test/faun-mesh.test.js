import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildFaun } from '../client/src/mines/faunMesh.js';
import { MineScene } from '../client/src/mines/scene.js';

test('scene disposal frees the improved faun geometry and shared materials exactly once', t => {
  const previousCancel = globalThis.cancelAnimationFrame; globalThis.cancelAnimationFrame = () => {};
  t.after(() => { if (previousCancel === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = previousCancel; });
  const model = buildFaun(), scene = new THREE.Scene(), counts = new Map(); scene.add(model.group);
  model.group.traverse(part => {
    for (const resource of [part.geometry, part.material]) {
      if (!resource || counts.has(resource)) continue;
      counts.set(resource, 0); resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
    }
  });
  Object.assign(Object.create(MineScene.prototype), { scene, renderer: { dispose() {} } }).dispose();
  for (const count of counts.values()) assert.equal(count, 1);
});
