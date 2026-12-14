import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ROSTER } from '../server/engine/creatures.js';
import { varietyFor } from '../server/engine/variety.js';
import { species } from '../server/valley/catalog.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeBug, makeMiner } from '../client/src/valley/figures.js';
import { loadModels, refine } from '../client/src/valley/models.js';

async function loadAssets(missing) {
  const files = [];
  let bytes = 0;
  const models = await loadModels(async (url) => {
    const path = new URL(url);
    const file = path.pathname.split('/').pop();
    files.push(file);
    if (file === missing) throw Error('No signal');
    const data = await readFile(path);
    bytes += data.byteLength;
    return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  });
  if (!missing) {
    assert.deepEqual(files.sort(), ['heads.glb', 'miner.glb', 'shells.glb', 'wings.glb']);
    assert.ok(bytes < 1_350_000, `figure downloads total ${bytes} bytes`);
  }
  return models;
}

function pivots(mesh) {
  return mesh.skeleton.bones.map((bone) => [bone.parent.userData.index, ...bone.userData.pivot]);
}

function checkRig(name, original, figure) {
  const { mesh } = figure;
  const { geometry, skeleton } = mesh;
  const { position, color, normal, skinIndex, skinWeight } = geometry.attributes;
  assert.ok(mesh.isSkinnedMesh && mesh.material.vertexColors, name);
  assert.equal(mesh.getObjectsByProperty('isMesh', true).length, 1, name);
  assert.deepEqual(pivots(mesh), pivots(original.mesh), name + ' joint hierarchy');
  assert.ok(geometry.index, name + ' fell back to procedural facets');
  const triangles = geometry.index.count / 3;
  assert.ok(triangles > 0 && triangles < 23_000, `${name} has ${triangles} triangles`);
  assert.ok(geometry.index.array.every((i) => i < position.count), name + ' vertex indices');
  for (const attr of [position, normal, color, skinIndex, skinWeight]) {
    assert.equal(attr.count, position.count, name);
    assert.ok(attr.array.every(Number.isFinite), name);
  }
  assert.ok(color.array.every((c) => c >= 0) && color.array.some((c) => c > 0), name + ' palette');
  assert.ok(skinIndex.array.every((i) => i >= 0 && i < skeleton.bones.length), name + ' bone indices');
  assert.ok(skinWeight.array.every((w, i) => w === (i % 4 === 0 ? 1 : 0)), name + ' rigid weights');
  figure.pose(1.8, 0.05, 6, { hp: 80, attack: 0.3, running: true, altitude: 2 }, false);
  mesh.updateMatrixWorld();
  skeleton.update();
  assert.ok(skeleton.boneMatrices.every(Number.isFinite), name);
  disposeTree(mesh);
  disposeTree(original.mesh);
}

test('Blender miner, wild encounters and evolved partners keep their pivots and one draw per rig', async () => {
  const { miner, bugs } = await loadAssets();
  checkRig('miner', makeMiner('Ada'), makeMiner('Ada', miner));
  for (const id of Object.keys(species)) {
    const data = { species: id };
    checkRig(id, makeBug(data, true), makeBug(data, true, bugs));
  }
  const variety = { ...varietyFor('test', 'lamprima'), base: 'tracks' };
  for (const data of [
    { species: 'lamprima', evo: 1, style: { variety } },
    { species: 'meganeura', evo: 2, shiny: true },
    { species: 'pseudocreobotra', evo: 2 },
  ]) {
    checkRig(data.species, makeBug(data), makeBug(data, false, bugs));
  }
});

test('walking legs never carry the shell from the opposite side of a bug', async () => {
  const { bugs } = await loadAssets();
  for (const model of [null, bugs]) {
    for (const { id } of ROSTER) {
      const { mesh } = makeBug({ species: id }, false, model);
      const { position, skinIndex } = mesh.geometry.attributes;
      // Each knee hangs from a hip with a bind-space x of +/-0.17 m.
      const sides = mesh.skeleton.bones.map(({ parent }) => {
        const hip = parent.userData.pivot?.x;
        return Math.abs(hip) === 0.17 ? Math.sign(hip) : 0;
      });
      if (id === 'lamprima') assert.equal(sides.filter(Boolean).length, 6);
      for (let i = 0; i < skinIndex.count; i++) {
        const side = sides[skinIndex.getX(i)];
        if (side && side * position.getX(i) < -0.001) {
          assert.fail(id + ' knee carries geometry across the body on the ' + (model ? 'Blender' : 'fallback') + ' rig');
        }
      }
      disposeTree(mesh);
    }
  }
});

test('losing a wing download falls back to procedural bugs and keeps the Blender miner', async () => {
  const { miner, bugs } = await loadAssets('wings.glb');
  assert.equal(bugs, null);
  checkRig('miner', makeMiner('Ada'), makeMiner('Ada', miner));
  const bug = makeBug({ species: 'kalligramma' }, true, bugs);
  assert.equal(bug.mesh.geometry.index, null);
  bug.pose(1, 0.05, 3, { hp: 80, altitude: 2 }, false);
  bug.mesh.updateMatrixWorld();
  bug.mesh.skeleton.update();
  assert.ok(bug.mesh.skeleton.boneMatrices.every(Number.isFinite));
  disposeTree(bug.mesh);
});

test('late bug models preserve a flying pose even if the miner download fails', async () => {
  const { miner, bugs } = await loadAssets('miner.glb');
  assert.equal(miner, null);
  const data = { species: 'kalligramma', altitude: 2 };
  const bug = makeBug(data, true);
  const { mesh } = bug;
  const { skeleton, material } = mesh;
  let released = false;
  mesh.geometry.addEventListener('dispose', () => (released = true));
  bug.pose(2, 0.05, 5, { ...data, bank: 0.6 }, false);
  mesh.updateMatrixWorld();
  skeleton.update();
  const flying = skeleton.boneMatrices.slice();
  refine(bug, makeBug(data, true, bugs));
  assert.ok(released && mesh.geometry.index);
  assert.equal(bug.mesh, mesh);
  assert.equal(mesh.material, material);
  assert.equal(mesh.skeleton, skeleton);
  const root = skeleton.bones[0];
  const hips = root.children.filter((bone) => Math.abs(bone.userData.pivot.x) === 0.17);
  assert.equal(hips.length, 6);
  for (const hip of hips) {
    const knee = root.worldToLocal(hip.children[0].getWorldPosition(hip.position.clone()));
    assert.ok(knee.y < 0, 'the knee stays below the thorax in flight');
  }
  mesh.updateMatrixWorld();
  skeleton.update();
  assert.deepEqual(skeleton.boneMatrices, flying);
  disposeTree(mesh);
});

test('painted shapes keep miner dyes, custom Barn skins and the travelling fern distinct', async () => {
  const models = await loadAssets();
  const colors = (figure) => figure.mesh.geometry.attributes.color.array;
  const a = makeMiner('a', models.miner);
  // Seeds 97, 100 and 102 give the same skin, then the same jacket.
  const jacket = makeMiner('d', models.miner);
  const skin = makeMiner('f', models.miner);
  const changes = (other) => {
    const channels = colors(other);
    let count = 0;
    for (const [i, v] of colors(a).entries()) if (v !== channels[i]) count++;
    return count;
  };
  const dyed = changes(jacket);
  assert.ok(dyed > 0 && dyed < colors(a).length);
  assert.ok(changes(skin) > 0 && changes(skin) < colors(a).length);
  const bug = { species: 'lamprima' };
  const plain = makeBug(bug, false, models.bugs);
  const style = { bugskin: { pal: ['#372a39', '#634135', '#b74917', '#f89b55', '#68d5c2'] } };
  const custom = makeBug({ ...bug, style }, false, models.bugs);
  assert.ok(colors(custom).some((v, i) => v !== colors(plain)[i]));
  for (const figure of [a, jacket, skin, plain, custom]) disposeTree(figure.mesh);
  const fern = { species: 'hallucinochrysa', boot: true, specimen: { mark: 'Copper brow', tint: 2 } };
  checkRig('walking boot', makeBug(fern, true), makeBug(fern, true, models.bugs));
});
