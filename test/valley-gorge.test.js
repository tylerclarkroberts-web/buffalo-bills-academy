import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { riverLife } from '../client/src/valley/riverLife.js';
import { makeLandscape } from '../client/src/valley/landscape.js';
import { blocked, height, waterLevel } from '../server/valley/land.js';

async function readModel() {
  const file = await readFile(new URL('../client/src/valley/assets/bothriolepis.glb', import.meta.url));
  return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
}

test('the Blender fish loads on approach and all moving joints share seven draws across the school', async (t) => {
  const scene = new T.Scene();
  const model = await readModel();
  let loads = 0;
  const fish = riverLife(scene, async () => {
    loads++;
    return model;
  });
  t.after(() => {
    fish.dispose();
    disposeTree(scene);
  });
  fish.update(0, 0, 0, 0, false, false);
  assert.equal(loads, 0);
  fish.update(68, -161, 0, 0, false, false);
  await new Promise(setImmediate);
  const n = fish.update(68, -161, 1, 0, false, false);
  assert.ok(n > 4);
  assert.equal(scene.children.length, 7);
  assert.equal(new Set(scene.children.map((mesh) => mesh.material)).size, 1);
  for (const mesh of scene.children) {
    assert.equal(mesh.count, n);
    assert.ok(mesh.isInstancedMesh);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  }
  const localYaw = () => {
    const body = new T.Matrix4(),
      fin = new T.Matrix4();
    scene.getObjectByName('Bothriolepis Armor').getMatrixAt(0, body);
    scene.getObjectByName('Bothriolepis Fluke').getMatrixAt(0, fin);
    return new T.Euler().setFromRotationMatrix(body.invert().multiply(fin)).y;
  };
  const before = localYaw();
  fish.update(68, -161, 1.31, 0, false, false);
  assert.ok(Math.abs(localYaw() - before) > 0.01, 'tail bends relative to the armor');
  fish.update(68, -161, 2, 0, true, true);
  const fixed = scene.children.map((m) => m.instanceMatrix.array.slice());
  fish.update(68, -161, 20, 0, true, true);
  assert.deepEqual(
    scene.children.map((m) => m.instanceMatrix.array),
    fixed
  );
  const matrix = new T.Matrix4();
  for (const sea of [-0.98, 1.04]) {
    for (const [x, z] of [
      [46, -157],
      [76, -172],
      [157, -203],
      [270, -303],
      [335, -280],
      [332, -116],
      [394, -319],
    ]) {
      for (let time = 0; time < 46; time += 0.71) {
        fish.update(x, z, time, sea, false, false);
        const armor = scene.getObjectByName('Bothriolepis Armor');
        for (let i = 0; i < armor.count; i++) {
          armor.getMatrixAt(i, matrix);
          const [px, py, pz] = matrix.elements.slice(12, 15);
          assert.ok(py < waterLevel(px, pz, sea) && py > height(px, pz));
          assert.ok(!blocked(px, pz, true), 'fish stay outside rock footprints');
        }
      }
    }
  }
  assert.equal(fish.update(0, 0, 4, 0, false, false), 0);
  assert.ok(scene.children.every((m) => !m.visible));
  assert.equal(loads, 1);
});

test('leaving the valley during a GLB request releases the late asset and a failed request stays optional', async () => {
  const scene = new T.Scene();
  const model = await readModel();
  let released = 0;
  model.scene.traverse((o) => o.geometry?.addEventListener('dispose', () => released++));
  const fish = riverLife(scene, async () => model);
  fish.update(70, -161, 1, 0, false, false);
  fish.dispose();
  await new Promise(setImmediate);
  assert.equal(released, 7);
  let calls = 0;
  const offline = riverLife(scene, async () => {
    calls++;
    throw new Error('Offline');
  });
  for (let i = 0; i < 3; i++) {
    assert.equal(offline.update(70, -161, i, 0, false, false), 0);
    await new Promise(setImmediate);
  }
  assert.equal(calls, 1);
  assert.equal(scene.children.length, 0);
  offline.dispose();
});

test('switching presets updates water, light and shadow detail without moving the shoreline', () => {
  const scene = new T.Scene();
  const draw = makeLandscape(scene);
  const sun = scene.getObjectByName('Valley sunlight');
  let tile, masks;
  let releasedMaps = 0;
  for (const [mode, level] of [
    ['low', 0],
    ['medium', 1],
    ['high', 2],
    ['ultra', 3],
    ['auto', 1],
  ]) {
    draw(68, -161, 1, 0.48, 'clear', level === 0, false, 2, { sea: 0.65 }, mode);
    assert.equal(sun.castShadow, level >= 2);
    assert.equal(sun.shadow.map, null);
    if (sun.castShadow) {
      assert.equal(sun.shadow.mapSize.x, level === 3 ? 2048 : 1024);
      // Stand in for the render target that WebGL creates during the next frame.
      sun.shadow.map = new T.WebGLRenderTarget(sun.shadow.mapSize.x, sun.shadow.mapSize.y);
      sun.shadow.map.addEventListener('dispose', () => releasedMaps++);
    }
    const wet = scene.children.find((mesh) => {
      if (!mesh.geometry?.userData.wet) return false;
      const p = mesh.geometry.attributes.position;
      return p.getX(0) === 48 && p.getZ(0) === -192;
    });
    assert.ok(wet);
    tile ??= wet;
    assert.equal(wet, tile);
    const water = wet.children[0].material.uniforms;
    assert.equal(water.quality.value, level);
    assert.equal(water.sea.value, 0.65);
    assert.ok(water.sun.value.distanceTo(sun.position.clone().sub(sun.target.position).normalize()) < 1e-6);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    wet.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.tide, water.sea);
    masks ??= shader.uniforms.sediment.value;
    assert.equal(shader.uniforms.sediment.value, masks);
  }
  assert.equal(releasedMaps, 2, 'release the old shadow map on resize and on return to auto');
  let freed = false;
  masks.addEventListener('dispose', () => {
    freed = true;
  });
  disposeTree(scene);
  assert.ok(freed);
});

test('shared foliage, clouds and bank reflections follow the scene lifetime and reduced motion', () => {
  const scene = new T.Scene();
  const draw = makeLandscape(scene);
  draw(68, -161, 5, 0.44, 'clear', false, false, 2, { sea: 0.64 }, 'ultra');
  const atlas = scene.getObjectByName('conifer').material.map;
  assert.ok(atlas.isDataTexture);
  for (const name of [
    'treeFern',
    'fern',
    'cycad',
    'grass',
    'conifer',
    'fir',
    'amber',
    'moss',
    'agave',
    'lycopod',
    'distant',
    'Gorge tree ferns',
    'Gorge cycads',
    'Gorge sedge',
  ]) {
    const { material, geometry } = scene.getObjectByName(name);
    assert.equal(material.map, atlas, name);
    assert.ok(material.alphaTest > 0, name);
    const { uv, position } = geometry.attributes;
    assert.equal(uv.count, position.count, name);
    assert.ok(uv.array.every(Number.isFinite), name);
  }
  const sky = scene.getObjectByName('Valley sky').material.uniforms;
  const tile = scene.children.find((mesh) => mesh.geometry?.userData.wet);
  const river = tile.children[0].material.uniforms;
  assert.equal(river.cloudMap, sky.cloudMap);
  assert.equal(river.clock, sky.clock);
  assert.equal(sky.clock.value, 5);
  draw(68, -161, 12, 0.44, 'rift', true, true, 2, {}, 'low');
  assert.equal(sky.clock.value, 0);
  assert.equal(sky.fracture.value, 1);
  const still = sky.riftTime.value;
  draw(68, -161, 13, 0.65, 'rift', true, true, 2, { time: 1568.4 }, 'low');
  assert.equal(sky.riftTime.value, still);
  assert.equal(sky.toll.value, 0);
  draw(68, -161, 14, 0.65, 'rift', true, false, 2, { time: 1568.4 }, 'low');
  assert.ok(sky.toll.value > 0.99);
  draw(68, -161, 15, 0.65, 'clear', true, false, 2, { time: 1568.4 }, 'low');
  assert.equal(sky.fracture.value, 0);
  assert.equal(sky.toll.value, 0);
  const disposals = [0, 0, 0];
  [atlas, sky.cloudMap.value, river.bankMap.value].forEach((texture, index) => {
    texture.addEventListener('dispose', () => disposals[index]++);
  });
  disposeTree(scene);
  assert.deepEqual(disposals, [1, 1, 1]);
});

test('adjacent ground tiles share unit normals all the way across the river seam', () => {
  const scene = new T.Scene();
  const draw = makeLandscape(scene);
  draw(68, -161, 5, 0.44, 'clear', false, false);
  const tile = (x) =>
    scene.children.find((mesh) => {
      const p = mesh.geometry?.attributes.position;
      return p && p.getX(0) === x && p.getZ(0) === -192;
    }).geometry.attributes;
  const left = tile(48);
  const right = tile(96);
  const stride = Math.sqrt(left.position.count);
  assert.ok(stride > 2 && Number.isInteger(stride));
  for (let row = 0; row < stride; row++) {
    const a = new T.Vector3().fromBufferAttribute(left.normal, (row + 1) * stride - 1);
    const b = new T.Vector3().fromBufferAttribute(right.normal, row * stride);
    assert.ok(Math.abs(a.length() - 1) < 1e-6);
    assert.deepEqual(a, b);
  }
  disposeTree(scene);
});
