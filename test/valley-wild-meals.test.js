import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { wildMeals } from '../client/src/valley/wildMeals.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeBug } from '../client/src/valley/figures.js';
import { height, surface, waterLevel } from '../server/valley/land.js';

test('fry and jewel prey meet the animated jaws at contact, disappear after eating and reuse their rigs', () => {
  const scene = new T.Scene();
  const meals = wildMeals(scene);
  for (const [kind, species, grab, name] of [
    ['fish', 'jaekelopterus', 0.55, 'Armored fry'],
    ['prey', 'pulmonoscorpius', 0.46, 'Jewel skitterer'],
  ]) {
    const interaction = { kind, x: 71, z: -171 };
    const wild = { species, interaction, hp: 100 };
    const figure = makeBug(wild, true);
    figure.mesh.position.set(70, 0.1, -170);
    figure.mesh.rotation.y = 2.45;
    const point = new T.Vector3();
    const draw = (p, reduced = false) => {
      interaction.progress = p;
      figure.pose(6 * p, 0.05, 0, wild, reduced);
      meals.begin();
      meals.draw(wild, figure, 0.4, reduced);
      meals.end();
      return scene.getObjectByName(name);
    };
    const item = draw(0.12);
    assert.ok(item?.visible);
    const tail = item.skeleton.bones.at(-1);
    const pose = tail.quaternion.clone();
    draw(0.22);
    assert.ok(tail.quaternion.angleTo(pose) > 0.02);
    if (kind === 'fish') {
      const { x, y, z } = item.position;
      assert.ok(y < waterLevel(x, z, 0.4) && y > height(x, z));
      draw(0.5);
      const spray = scene.getObjectByName('Fry splash');
      assert.ok(spray.visible);
      assert.equal(new Set(spray.geometry.attributes.skinIndex.array).size, 13);
      draw(0.5, true);
      assert.equal(spray.visible, false);
    }
    for (const p of [grab, grab + 0.14]) {
      draw(p);
      figure.mouth(point);
      assert.ok(item.position.distanceTo(point) < 1e-6);
    }
    draw(0.92);
    assert.ok(item.scale.x < 0.18);
    draw(0.98);
    assert.equal(item.visible, false);
    assert.equal(draw(0.32, true), item);
    const still = tail.quaternion.clone();
    draw(0.34, true);
    assert.ok(tail.quaternion.equals(still));
    disposeTree(figure.mesh);
  }
  disposeTree(scene);
});

test('each unattended clutch stays on its own slope until the nymphs hatch, including simultaneous sightings', () => {
  const scene = new T.Scene();
  const meals = wildMeals(scene);
  const draw = (kind, progress, x = -99, reduced = false) =>
    meals.draw({ interaction: { kind, x, z: 67, progress } }, null, 0, reduced);
  meals.begin();
  draw('duel', 0.3);
  assert.equal(scene.children.length, 0);
  draw('lay', 0.35);
  draw('eggs', 0.24, -95);
  meals.end();
  assert.equal(scene.children.length, 2);
  const [clutch, other] = scene.children;
  const [, shell, nymph, , , late] = clutch.skeleton.bones;
  assert.ok(shell.scale.x > late.scale.x);
  meals.begin();
  draw('eggs', 0.82);
  meals.end();
  assert.equal(other.visible, false);
  assert.ok(nymph.scale.x > 0.9);
  assert.ok(Math.hypot(nymph.position.x, nymph.position.z) > 0.25);
  assert.equal(clutch.position.y, surface(-99, 67, 0));
  meals.begin();
  draw('eggs', 0.82, -99, true);
  meals.end();
  assert.equal(nymph.position.length(), 0);
  meals.begin();
  meals.end();
  assert.ok(scene.children.every((m) => !m.visible));
  let releases = 0;
  for (const child of scene.children)
    for (const part of [child.geometry, child.material]) part.addEventListener('dispose', () => releases++);
  disposeTree(scene);
  assert.equal(releases, 4);
});
