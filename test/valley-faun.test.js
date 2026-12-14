import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { height } from '../server/valley/land.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { valleyFaun } from '../client/src/valley/faun.js';

async function visitor() {
  const file = await readFile(new URL('../client/src/valley/assets/faun.glb', import.meta.url));
  return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
}
const greeting = { x: 1, y: 2, z: 3, yaw: 0, pace: 0, wave: 1, fade: 1 };

test('the faun walks on planted hooves, waves and settles under reduced motion', async (t) => {
  const scene = new T.Scene();
  const gltf = await visitor();
  let deliveries = 0;
  const faun = valleyFaun(scene, async () => {
    deliveries++;
    return gltf;
  });
  t.after(() => {
    faun.dispose();
    disposeTree(scene);
  });
  assert.equal(faun.update(null, 0, false), false);
  assert.equal(deliveries, 0);
  assert.equal(faun.update(greeting, 0, false), false);
  await new Promise(setImmediate);
  assert.ok(faun.update({ ...greeting, pace: 1.25 }, 0, false));
  const model = scene.getObjectByName('Visiting faun');
  const hand = model.getObjectByName('Forearm');
  assert.ok(hand.rotation.z < -1);
  const joints = [];
  model.traverse((part) => {
    if (part.isMesh) joints.push(part);
  });
  assert.equal(new Set(joints.map((part) => part.material)).size, 1);
  const foot = model.getObjectByName('LeftFoot');
  const planted = new T.Vector3();
  foot.getWorldPosition(planted);
  const at = new T.Vector3();
  for (let i = 1; i < 23; i++) {
    const t = i / 60;
    faun.update({ ...greeting, wave: null, z: greeting.z + 1.25 * t, pace: 1.25 }, t, false);
    foot.getWorldPosition(at);
    assert.ok(at.distanceTo(planted) < 0.001, 'planted toe drift at frame ' + i);
  }
  assert.equal(Math.abs(hand.rotation.z), 0);
  faun.update({ ...greeting, pace: 1.25 }, 0.5, false);
  assert.ok(foot.getWorldPosition(at).y > planted.y + 0.04);
  const still = (time) => {
    faun.update(greeting, time, true);
    scene.updateMatrixWorld(true);
    return joints.map((part) => part.matrixWorld.elements.slice());
  };
  assert.deepEqual(still(2), still(9));
  faun.update(null, 10, false);
  assert.equal(model.visible, false);
  assert.ok(faun.update(greeting, 20, false));
  assert.equal(deliveries, 1);
  const moving = { ...greeting, x: 0, z: -84, y: height(0, -84), yaw: Math.PI / 2, pace: 1.25, wave: null };
  const point = faun.update(moving, 21, false, 0.05);
  assert.equal(point, model.position);
  assert.ok(Math.abs(point.x - 0.0625) < 1e-6);
  assert.equal(point.y, height(point.x, point.z));
  faun.update(moving, 22, false, 0.55);
  assert.ok(Math.abs(point.x - 0.125) < 1e-6, 'stale snapshots stop after one step');
  faun.update(moving, 23, true, 0.05);
  assert.equal(point.x, 0);
});

test('leaving before his arrival releases the late model and offline trips keep running', async () => {
  const scene = new T.Scene();
  const gltf = await visitor();
  let remaining = 0;
  gltf.scene.traverse((part) => {
    if (!part.isMesh) return;
    remaining++;
    part.geometry.addEventListener('dispose', () => remaining--);
  });
  const faun = valleyFaun(scene, async () => gltf);
  faun.update(greeting, 0, false);
  faun.dispose();
  await new Promise(setImmediate);
  assert.equal(remaining, 0);
  assert.equal(scene.children.length, 0);
  let requests = 0;
  const offline = valleyFaun(scene, async () => {
    requests++;
    throw Error('No signal');
  });
  assert.equal(offline.update(greeting, 0, false), false);
  await new Promise(setImmediate);
  assert.equal(offline.update(greeting, 1, false), false);
  assert.equal(requests, 1);
  offline.dispose();
});
