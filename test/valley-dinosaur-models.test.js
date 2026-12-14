import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { makeDinosaur } from '../client/src/valley/dinosaurModels.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { dinosaurs, predator } from '../server/valley/dinosaurField.js';

function advance(d, mode, speed = 0, wind = 0, reduced = false) {
  for (let i = 0; i < 90; i++) d.pose(i / 60, 1 / 60, speed, { mode, wind }, reduced);
  d.mesh.updateMatrixWorld(true);
}
const location = (bone) => bone.getWorldPosition(new Vector3());

test('each visitor has a single bounded skinned mesh, a forward head and a continuous walking stance', () => {
  for (const [species, { pace }] of Object.entries(dinosaurs)) {
    const d = makeDinosaur(species);
    const { mesh, height, length } = d;
    const { skeleton, geometry } = mesh;
    const head = skeleton.getBoneByName('Skull');
    const feet = skeleton.bones.filter((b) => b.name.endsWith('foot'));
    assert.equal(feet.length, species === predator ? 2 : 4);
    assert.ok(mesh.isSkinnedMesh && !Array.isArray(mesh.material));
    const { position, color, normal, skinIndex } = geometry.attributes;
    assert.ok(position.count > 1000 && position.count < 25000);
    for (const a of [position, color, normal, skinIndex]) {
      assert.equal(a.count, position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    assert.ok(skinIndex.array.every((i) => i < skeleton.bones.length));
    advance(d, 'walk');
    const bounds = new Box3().setFromObject(mesh, true);
    assert.ok(Math.abs(bounds.min.y) < 0.035, species);
    assert.ok(Math.abs(bounds.max.y - height) < 0.36);
    assert.ok(Math.abs(bounds.max.z - bounds.min.z - length) < 0.53);
    const rest = location(head);
    assert.ok(rest.z > 2);
    if (species !== predator) {
      advance(d, 'graze');
      assert.ok(location(head).y < rest.y - 0.18, 'lowers head to browse');
    }
    advance(d, 'walk', pace);
    const lifted = new Set();
    for (let j = 0; j < 135; j++) {
      d.pose(j / 30, 1 / 30, pace, { mode: 'walk' }, false);
      mesh.updateMatrixWorld(true);
      const contact = feet.map((foot) => {
        const gap = location(foot).y - foot.userData.pivot.y;
        if (gap > 0.15) lifted.add(foot);
        return gap;
      });
      assert.ok(Math.abs(Math.min(...contact)) < 0.025, species + ' stride lost the ground');
    }
    assert.equal(lifted.size, feet.length);
    disposeTree(mesh);
  }
});

test('the carnivore searches, opens its jaw, lunges down, snaps and recovers without losing reduced-motion cues', () => {
  const d = makeDinosaur(predator);
  const { skeleton } = d.mesh;
  const head = skeleton.getBoneByName('Skull'),
    jaw = skeleton.getBoneByName('Mandible');
  advance(d, 'search');
  assert.ok(Math.abs(head.rotation.y) > 0.12);
  advance(d, 'alert', 0, 0, true);
  const lifted = location(head).y;
  assert.ok(jaw.rotation.x > 0.64);
  advance(d, 'chase', 11);
  d.pose(1, 0.05, 10, { mode: 'bite', wind: 0.42 }, true);
  assert.ok(jaw.rotation.x > 0.56);
  d.pose(1.1, 0.05, 8, { mode: 'bite', wind: 1 }, true);
  assert.ok(jaw.rotation.x < 0.29);
  assert.ok(location(head).y < lifted - 1);
  advance(d, 'leave', 0, 0, true);
  assert.ok(location(head).y > 3.9);
  assert.equal(head.rotation.y, 0);
  disposeTree(d.mesh);
});
