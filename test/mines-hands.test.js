import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildMineHands } from '../client/src/mines/hands.js';
import { MineScene } from '../client/src/mines/scene.js';

test('scene disposal releases the foreground geometry and shared materials once', t => {
  const previousCancel = globalThis.cancelAnimationFrame; globalThis.cancelAnimationFrame = () => {};
  t.after(() => { if (previousCancel === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = previousCancel; });
  const hands = buildMineHands('miner'), counts = new Map();
  hands.scene.traverse(o => {
    for (const resource of [o.geometry, ...[].concat(o.material || [])]) {
      if (!resource || counts.has(resource)) continue;
      counts.set(resource, 0); resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
    }
  });
  hands.blit.traverse(o => { if (o.isMesh) { counts.set(o.geometry, 0); o.geometry.addEventListener('dispose', () => counts.set(o.geometry, counts.get(o.geometry) + 1)); } });
  counts.set(hands.target, 0); hands.target.addEventListener('dispose', () => counts.set(hands.target, counts.get(hands.target) + 1));
  const mine = Object.assign(Object.create(MineScene.prototype), { scene: new THREE.Scene(), hands, renderer: { dispose() {} } });
  mine.dispose();
  assert.equal(mine.hands, null);
  for (const count of counts.values()) assert.equal(count, 1);
});
