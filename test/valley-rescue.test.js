import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3, PerspectiveCamera, PointLight, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dinosaurs, predator } from '../server/valley/dinosaurField.js';
import { loadDinosaurModels, makeDinosaur } from '../client/src/valley/dinosaurModels.js';
import { makeMiner } from '../client/src/valley/figures.js';
import { drawRescue, feedingPose } from '../client/src/valley/rescue.js';
import { disposeTree } from '../client/src/valley/facets.js';

const assets = loadDinosaurModels(async (url) => {
  const data = await readFile(new URL(url));
  return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
});

test('the four Blender close-ups fit the live skeleton, with weighted spines and independently hinged jaws', async () => {
  const shapes = await assets;
  for (const name of Object.keys(dinosaurs)) {
    const d = makeDinosaur(name);
    const { mesh } = d;
    const original = mesh.skeleton;
    d.refine(shapes);
    assert.equal(mesh.skeleton, original);
    const { geometry } = mesh;
    const { skinIndex, skinWeight, position, normal, color } = geometry.attributes;
    assert.ok(geometry.index.count / 3 < 60000);
    assert.ok(geometry.index.array.every((i) => i < position.count));
    for (const attribute of [position, normal, color, skinIndex, skinWeight]) {
      assert.equal(attribute.count, position.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    assert.ok(skinIndex.array.every((i) => i < original.bones.length));
    const joints = new Set();
    let blended = 0;
    for (let i = 0; i < position.count; i++) {
      const a = skinWeight.getX(i),
        b = skinWeight.getY(i);
      assert.ok(Math.abs(a + b - 1) < 1e-6 && a >= 0 && b >= 0);
      if (a > 0) joints.add(skinIndex.getX(i));
      if (b > 0) joints.add(skinIndex.getY(i));
      if (a > 0.05 && b > 0.05 && skinIndex.getX(i) !== skinIndex.getY(i)) blended++;
    }
    assert.ok(blended > 100, name + ' spine');
    assert.equal(joints.size, original.bones.length, name + ' unbound joint');
    assert.notEqual(d.head, d.jaw);
    assert.equal(d.jaw.parent, d.head);
    const bounds = new Box3().setFromObject(mesh, true);
    assert.ok(Math.abs(bounds.min.y) < 0.035, name);
    assert.ok(Math.abs(bounds.max.y - d.height) < 0.4, name);
    assert.ok(Math.abs(bounds.max.z - bounds.min.z - d.length) < 0.65, name);
    disposeTree(mesh);
  }
});

test('both rigs carry the miner up in the jaws, tip back, then leave empty jaws in frame', async () => {
  for (const detail of [false, true]) {
    const rex = makeDinosaur(predator);
    if (detail) rex.refine(await assets);
    const me = { id: 'miner', x: 0, z: 4 };
    const miner = makeMiner(me.id);
    const actors = new Map([[me.id, miner]]);
    const camera = new PerspectiveCamera(68, 0.5, 0.08, 760);
    const center = new Vector3(),
      light = new PointLight();
    let low = 0;
    for (let frame = 0; frame <= 100; frame++) {
      const t = frame / 30;
      const death = { cause: 'rex', t };
      const meal = feedingPose(death);
      rex.pose(t, 1 / 30, 0, { mode: 'bite', wind: 1 }, false, meal);
      miner.mesh.position.set(0, 0, 4);
      drawRescue(death, meal, rex, me, actors, camera, center, light, 0, { burst() {} });
      const hip = miner.mesh.skeleton.bones[0].getWorldPosition(new Vector3());
      assert.ok(hip.toArray().every(Number.isFinite));
      if (frame === 12) low = hip.y;
      if (frame === 42) assert.ok(hip.y > low + 2);
      if (t > 0.36 && t < 2.1) {
        const point = rex.head.worldToLocal(hip.clone());
        assert.ok(Math.abs(point.x) < 0.01 && point.y < -0.28 && point.z > 1.35);
        camera.lookAt(center);
        camera.updateMatrixWorld();
        const view = hip.project(camera);
        assert.ok(Math.abs(view.x) < 0.85 && Math.abs(view.y) < 0.85);
        assert.equal(miner.mesh.visible, true);
      }
    }
    assert.ok(!miner.mesh.visible && rex.jaw.rotation.x < 0.2);
    disposeTree(miner.mesh);
    disposeTree(rex.mesh);
  }
});
