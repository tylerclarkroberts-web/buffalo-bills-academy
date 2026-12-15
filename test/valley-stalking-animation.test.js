import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { aftermath } from '../client/src/valley/aftermath.js';
import { makeVisitors } from '../client/src/valley/dinosaurs.js';
import { makeDinosaur } from '../client/src/valley/dinosaurModels.js';
import { riverLife } from '../client/src/valley/riverLife.js';
import { disposeTree } from '../client/src/valley/facets.js';

test('one private hat follows the moving skull and disappears when the time slip ends', (t) => {
  const scene = new T.Scene();
  t.after(() => disposeTree(scene));
  const draw = makeVisitors(scene, { count: 0, instanceMatrix: { count: 0 } }, new T.Vector3());
  const d = { species: 'triceratops', x: -188, z: 212, yaw: 0, fade: 1, speed: 0, mode: 'walk' };
  const s = {
    sea: 0,
    dinosaurs: [
      { ...d, id: 'a' },
      { ...d, id: 'b', x: -175 },
    ],
    slip: { kind: 'hat', beast: 'b' },
  };
  const step = (time) => draw(s, d, 0.05, time, false, false, { ring() {} });
  step(0);
  const hats = scene.getObjectsByProperty('name', 'Lost hardhat');
  assert.equal(hats.length, 1);
  const [hat] = hats;
  assert.equal(hat.parent.name, 'Skull');
  const at = () => hat.getWorldPosition(new T.Vector3());
  const start = at();
  assert.ok(start.x > -176);
  s.dinosaurs[1].mode = 'graze';
  for (let n = 1; n <= 45; n++) step(n * 0.05);
  assert.ok(at().y < start.y - 0.3);
  delete s.slip;
  step(3);
  assert.equal(hat.visible, false);
});

test('blinks and saliva use skin joints and the sailback keeps its jaw above the ground as it feeds', (t) => {
  const d = makeDinosaur('spinosaurus');
  t.after(() => disposeTree(d.mesh));
  const lids = d.mesh.skeleton.getBoneByName('Eyelids');
  const saliva = d.mesh.skeleton.getBoneByName('Saliva');
  assert.equal(saliva.parent, d.jaw);
  assert.equal(lids.parent, d.head);
  d.pose(0.16, 1 / 60, 0, { mode: 'stalk' }, false);
  assert.ok(lids.scale.y > 0.99 && saliva.scale.y > 0.48);
  d.pose(0.16, 1 / 60, 0, { mode: 'listen' }, true);
  assert.ok(lids.scale.y < 0.01 && saliva.scale.y < 0.01);
  const tips = [];
  for (let i = 0; i < 180; i++) {
    d.pose(i / 60, 1 / 60, 0, { mode: 'feed' }, false);
    if (i >= 60) tips.push(d.jaw.localToWorld(new T.Vector3(0, -0.2, 1.95)).y);
  }
  assert.ok(Math.min(...tips) > 0 && Math.min(...tips) < 0.5);
  assert.ok(Math.max(...tips) > 1.2);
});

test('a swimming sailback breaks up a school without new draw calls or motion in reduced mode', async (t) => {
  async function observe(sail, reduced = false) {
    const scene = new T.Scene(),
      model = new T.Group();
    for (const name of ['Armor', 'Tail', 'Fluke', 'PectoralL', 'PectoralR', 'TipL', 'TipR']) {
      const mesh = new T.Mesh();
      mesh.name = name;
      model.add(mesh);
    }
    const fish = riverLife(scene, async () => ({ scene: model }));
    t.after(() => {
      fish.dispose();
      disposeTree(scene);
    });
    const tick = (time) => fish.update(-161, 283, time, 0, false, reduced, sail);
    tick(0);
    await new Promise(setImmediate);
    for (let n = 0; n < 40; n++) tick(n * 0.05);
    assert.equal(scene.children.length, 7);
    const body = scene.getObjectByName('Bothriolepis Armor');
    assert.equal(body.count, 4);
    return Array.from({ length: 4 }, (_, i) => {
      const m = new T.Matrix4();
      body.getMatrixAt(i, m);
      return new T.Vector3().setFromMatrixPosition(m);
    });
  }
  const d = { x: -161, z: 283, species: 'spinosaurus', fade: 1, swimming: true };
  const idle = await observe([]),
    flee = await observe([d]);
  const gaps = flee.map((p, i) => p.distanceTo(idle[i]));
  assert.ok(Math.min(...gaps) > 1 && Math.max(...gaps) - Math.min(...gaps) > 1);
  assert.deepEqual(await observe([{ ...d, swimming: false }]), idle);
  assert.deepEqual(await observe([d], true), await observe([], true));
});

test('blood drops share the track batches and fade with the prints. Flies stay out of the river', (t) => {
  const scene = new T.Scene();
  const dust = aftermath(scene);
  t.after(() => {
    dust.dispose();
    disposeTree(scene);
  });
  const d = { id: 'd', x: -188, z: 212, yaw: 0, fade: 1, wounded: true };
  const s = { time: 1, sea: 0, dinosaurs: [d] };
  const size = () =>
    scene.children
      .filter((m) => m.visible)
      .map((m) => m.count)
      .sort();
  dust.update(s, d, 1, false, false);
  d.z -= 3;
  s.time = 3;
  dust.update(s, d, 3, false, false);
  assert.deepEqual(size(), [1, 2]);
  s.time = 34;
  s.dinosaurs = [];
  dust.update(s, d, 34, false, false);
  assert.deepEqual(size(), []);
  const site = { kind: 'prey', x: -161, z: 283, yaw: 0, at: 0, until: 140 };
  s.remains = [site];
  dust.update(s, site, 34, false, false);
  assert.deepEqual(size(), [1]);
});
