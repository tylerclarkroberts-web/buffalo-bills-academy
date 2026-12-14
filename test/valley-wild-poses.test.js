import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeBug } from '../client/src/valley/figures.js';

function animal(t, species) {
  const rig = makeBug({ species }, true);
  t.after(() => disposeTree(rig.mesh));
  const root = rig.mesh.skeleton.bones[0];
  const pose = (kind, progress, role = 0, reduced = false, extra = {}) => {
    rig.pose(1.7, 1 / 60, 0, { hp: 100, interaction: { kind, progress, role }, ...extra }, reduced);
    return root.position.clone();
  };
  return { rig, pose };
}

test('a fishing or hunting rig dips into the catch, closes its jaws and lifts the meal in world space', (t) => {
  for (const [species, kind] of [
    ['jaekelopterus', 'fish'],
    ['anomalocaris', 'fish'],
    ['callichimaera', 'fish'],
    ['opabinia', 'fish'],
    ['tokummia', 'fish'],
    ['pulmonoscorpius', 'prey'],
    ['mazoscolopendra', 'prey'],
    ['chimerarachne', 'prey'],
    ['ceratomyrmex', 'prey'],
    ['mongolarachne', 'prey'],
    ['aethiocarenus', 'prey'],
  ]) {
    const { rig, pose } = animal(t, species);
    const point = new Vector3();
    const at = (progress) => {
      pose(kind, progress);
      assert.equal(rig.mouth(point), point);
      return point.clone();
    };
    const wait = at(0.3);
    const grab = at(kind === 'fish' ? 0.55 : 0.46);
    const meal = at(0.76);
    assert.ok(grab.z > wait.z + 0.2 && grab.y < wait.y && grab.y > 0, species);
    assert.ok(meal.y > grab.y + 0.3 && meal.z < grab.z, species);
    // No renderer or explicit matrix update between placing the animal and
    // attaching the prop. The world-space contact must include scale once.
    rig.mesh.position.set(14, 5, -9);
    rig.mesh.rotation.set(0.12, -1.2, 0);
    const expected = meal.applyQuaternion(rig.mesh.quaternion).add(rig.mesh.position);
    assert.ok(rig.mouth(point).distanceTo(expected) < 1e-6, species);
  }
});

test('partners trade displays and alternate all four pushes on the shared encounter clock', (t) => {
  const { pose } = animal(t, 'arthropleura');
  assert.ok(pose('court', 0.1).y > pose('court', 0.1, 1).y);
  assert.ok(pose('court', 0.25).y < pose('court', 0.25, 1).y);
  for (let i = 0; i < 4; i++) {
    const progress = (i + 0.5) / 4;
    assert.ok(pose('duel', progress, i % 2).z > 0.25);
    assert.ok(pose('duel', progress, 1 - (i % 2)).z < 0);
  }
  assert.ok(pose('mate', 0.5).x > 0);
  assert.ok(pose('lay', 0.5).y < pose('mate', 0.5).y);
});

test('ambient gestures yield to a claim immediately and stay still in reduced motion', (t) => {
  const { pose, rig } = animal(t, 'pulmonoscorpius');
  const joints = () => rig.mesh.skeleton.bones.flatMap((b) => [...b.position, ...b.quaternion]);
  for (const kind of ['court', 'mate', 'lay', 'duel', 'fish', 'prey']) {
    pose(kind, 0.13, 0, true);
    const before = joints();
    pose(kind, 0.62, 1, true);
    assert.deepEqual(joints(), before);
  }
  pose('prey', 0.46);
  pose('prey', 0.46, 0, false, { owner: 'miner' });
  const claimed = joints();
  rig.pose(1.7, 1 / 60, 0, { hp: 100, owner: 'miner' }, false);
  assert.deepEqual(joints(), claimed);
});
