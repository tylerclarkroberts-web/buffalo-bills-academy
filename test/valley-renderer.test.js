import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { ROSTER } from '../server/engine/creatures.js';
import { varietyFor } from '../server/engine/variety.js';
import { species, furniture } from '../server/valley/catalog.js';
import { plots } from '../server/valley/land.js';
import { makeBug, makeMiner } from '../client/src/valley/figures.js';
import { makeLandscape } from '../client/src/valley/landscape.js';
import { makeCamp } from '../client/src/valley/camp.js';
import { disposeTree } from '../client/src/valley/facets.js';

const hash = (attribute) => createHash('sha256').update(attribute.array).digest('hex');

function check(figure, name) {
  const { mesh, height } = figure;
  assert.ok(mesh.isSkinnedMesh && mesh.skeleton.bones.length > 2, name);
  assert.ok(height > 0 && Number.isFinite(height), name);
  const a = mesh.geometry.attributes;
  assert.ok(a.position.count / 3 <= 6000, name);
  for (const att of Object.values(a)) {
    assert.equal(att.count, a.position.count, name);
    assert.ok(att.array.every(Number.isFinite), name);
  }
  assert.ok(
    a.skinIndex.array.every((i) => i < mesh.skeleton.bones.length),
    name
  );
  figure.pose(1.8, 0.05, 6, { hp: 80, attack: 0.3, hurt: 0.06, guard: 0.18 }, false);
  mesh.updateMatrixWorld();
  mesh.skeleton.update();
  assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite), name);
  assert.ok(
    mesh.skeleton.bones.some((b) => Math.abs(b.rotation.x) + Math.abs(b.rotation.y) > 0),
    name
  );
  disposeTree(mesh);
}

test('every Barn species has a posed 3D companion, and every Valley encounter has its own shape', () => {
  check(makeMiner('test'), 'miner');
  for (const { id } of ROSTER) check(makeBug({ species: id }), id);
  const geometries = new Set();
  for (const id of Object.keys(species)) {
    const figure = makeBug({ species: id }, true);
    geometries.add(hash(figure.mesh.geometry.attributes.position));
    check(figure, id);
  }
  assert.equal(geometries.size, Object.keys(species).length);
});

test('the boot, shiny palette, evolution and Stage II bases survive the trip', () => {
  const id = 'hallucinochrysa',
    variety = varietyFor('test', id);
  const signatures = new Set(),
    tints = new Set();
  for (const state of [
    {},
    { boot: true },
    { shiny: true },
    { evo: 2, style: { botched: 'haywire' } },
    ...['rotor', 'wheels', 'tracks', 'slug'].map((base) => ({ evo: 1, style: { variety: { ...variety, base } } })),
  ]) {
    const figure = makeBug({ species: id, ...state });
    signatures.add(hash(figure.mesh.geometry.attributes.position));
    tints.add(hash(figure.mesh.geometry.attributes.color));
    check(figure, id);
  }
  assert.equal(signatures.size, 7);
  assert.equal(tints.size, 8);
});

test('camp kit and nearby scenery stay finite across biomes and release discarded ground', () => {
  const scene = new THREE.Scene(),
    landscape = makeLandscape(scene),
    camp = makeCamp(scene);
  const base = plots[0];
  const layout = Object.keys(furniture).map((kind, i) => ({ kind, x: base.x + i, z: base.z, yaw: i }));
  camp.update({ plots: [{ ...base, id: 'me', layout }], nodes: [] }, base, null, 1);
  landscape(0, 0, 0, 0.5, 'clear', false, false);
  let released = 0;
  for (const child of scene.children) child.geometry?.addEventListener('dispose', () => released++);
  for (const [x, z] of [
    [-177, 118],
    [211, 147],
    [-322, -220],
    [212, -220],
  ]) {
    landscape(x, z, 30, 0, 'rain', true, true);
    assert.ok(scene.children.length < 180);
  }
  assert.ok(released > 0);
  for (const child of scene.children) {
    if (child.geometry) assert.ok(child.geometry.attributes.position.array.every(Number.isFinite));
  }
  camp.dispose();
  disposeTree(scene);
});

test('walking, running and wading articulate the boots and arms through a full cycle', () => {
  for (const [speed, running, depth] of [
    [4.8, false, 0],
    [10.5, true, 0],
    [3, false, 0.48],
  ]) {
    const rig = makeMiner('Ada');
    const feet = rig.mesh.skeleton.bones.filter((b) => b.userData.pivot.y === 0.15);
    const elbows = rig.mesh.skeleton.bones.filter((b) => b.userData.pivot.y === 1.03);
    assert.equal(feet.length, 2);
    assert.equal(elbows.length, 2);
    const heights = [];
    for (let frame = 0; frame < 120; frame++) {
      rig.pose(frame / 60, 1 / 60, speed, { running, hp: 100 }, false, 0, depth);
      rig.mesh.updateMatrixWorld();
      rig.mesh.skeleton.update();
      assert.ok(rig.mesh.skeleton.boneMatrices.every(Number.isFinite));
      heights.push(feet[0].getWorldPosition(new THREE.Vector3()).y);
    }
    assert.ok(Math.min(...heights) > 0.11, 'the boot stays at ground level during contact');
    assert.ok(Math.max(...heights) > (running || depth ? 0.33 : 0.22), 'the boot lifts on return');
    disposeTree(rig.mesh);
  }
});
test('all wild rigs can feed, sleep, flee, and move without invalid poses', () => {
  for (const id of Object.keys(species)) {
    const rig = makeBug({ species: id, id: id + '-1' }, true);
    for (const behavior of ['graze', 'feed', 'sleep', 'flee', null]) {
      rig.pose(4, 0.07, 1.7, { behavior, hp: 20 }, false);
      rig.mesh.updateMatrixWorld();
      rig.mesh.skeleton.update();
      assert.ok(rig.mesh.skeleton.boneMatrices.every(Number.isFinite), id);
    }
    disposeTree(rig.mesh);
  }
});
