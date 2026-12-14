import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Scene } from 'three';
import { plots, blocked, inCamp, height } from '../server/valley/land.js';
import { species } from '../server/valley/catalog.js';
import { World, newWorld } from '../server/valley/world.js';
import { makeCamp } from '../client/src/valley/camp.js';
import { disposeTree } from '../client/src/valley/facets.js';

test('eight full-size survey lots leave the lift, landing and north tram line clear', () => {
  assert.equal(plots.length, 8);
  for (const [i, a] of plots.entries()) {
    for (const b of plots.slice(i + 1))
      assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) > 28);
    for (let x = a.x - 14; x <= a.x + 14; x++) {
      for (let z = a.z - 14; z <= a.z + 14; z++) {
        assert.ok(inCamp({ x, z }));
        assert.ok(Math.abs(x) >= 2 && (Math.abs(x) >= 6 || Math.abs(z) > 18));
        assert.ok(!blocked(x, z, false, 1));
        assert.ok(Math.abs(height(x, z) - 1.45) < 0.001);
      }
    }
  }
});

test('a returning miner keeps local furniture offsets when their previous site is taken', () => {
  const world = new World(newWorld(0), () => 0, () => {});
  const enter = id => world.connect(id, id, { species: 'lamprima', level: 2, bornAt: 1 });
  const owner = enter('Surveyor'), profile = world.profile(owner);
  profile.stock.wood = 1;
  world.action(owner, { act: 'build', kind: 'lamp', x: -13, z: 12, yaw: 1 });
  world.disconnect(owner.id);
  const visitor = enter('Visitor');
  assert.equal(visitor.slot, owner.slot);
  const back = enter(owner.id);
  assert.notEqual(back.slot, visitor.slot);
  const plot = world.snapshot(back).plots.find(p => p.id === owner.id);
  assert.deepEqual(plot.layout[1], { kind: 'lamp', x: plot.x - 13, z: plot.z + 12, yaw: 1 });
  assert.deepEqual(profile.layout[1], { kind: 'lamp', x: -13, z: 12, yaw: 1 });
  assert.equal(world.profile(visitor).layout.length, 1);
});

test('dyes and upgrades update one tent, trophy shelves follow their owners and only the current echo crystal appears', t => {
  const scene = new Scene(), camp = makeCamp(scene);
  t.after(() => { camp.dispose(); disposeTree(scene); });
  const lot = { ...plots[0], slot: 0, id: 'owner', name: 'Owner', count: 0, tier: 1,
    layout: [{ ...plots[0], kind: 'tent', yaw: 0 }] };
  const s = { me: lot.id, plots: [lot], nodes: [{ kind: 'case', id: 'signal', x: 4, z: 76 }] };
  const refresh = () => camp.update(s, lot, null, 0);
  refresh();
  const tents = () => scene.children.filter(mesh => mesh.isMesh && mesh.position.x === lot.x);
  assert.equal(tents().length, 1);
  const echo = scene.children.find(mesh => mesh.isMesh && mesh.position.x === 4 && mesh.position.z === 76);
  assert.ok(echo);
  assert.equal(scene.children.filter(mesh => mesh.isMesh).length, 3);
  s.nodes = [];
  refresh();
  assert.equal(echo.parent, null);
  assert.equal(scene.children.filter(mesh => mesh.isMesh).length, 2);
  const tent = tents()[0], original = tent.geometry;
  const colors = new Set();
  for (let canvas = 0; canvas < 4; canvas++) {
    lot.canvas = canvas;
    refresh();
    colors.add(tent.geometry.attributes.color.array.slice(0, 3).join());
  }
  assert.equal(colors.size, 4);
  lot.canvas = 0;
  refresh();
  assert.equal(tent.geometry, original);
  let size = original.attributes.position.count;
  for (let tier = 2; tier <= 4; tier++) {
    lot.tier = tier;
    refresh();
    assert.ok(tent.geometry.attributes.position.count > size);
    size = tent.geometry.attributes.position.count;
  }
  const cups = scene.getObjectByName('Collection cups');
  for (const [count, n] of [[0, 0], [1, 1], [4, 1], [5, 2], [12, 3], [Object.keys(species).length, 4]]) {
    lot.count = count;
    refresh();
    assert.equal(cups.count, n);
    assert.equal(cups.visible, n > 0);
  }
  s.plots.length = 0;
  refresh();
  assert.equal(tents().length, 0);
  assert.equal(cups.visible, false);
});

test('eight full lamp layouts share one draw and refresh only changed transforms', t => {
  const scene = new Scene(), camp = makeCamp(scene);
  t.after(() => { camp.dispose(); disposeTree(scene); });
  const sites = plots.map((p, slot) => ({
    ...p, slot, id: 'owner' + slot, tier: 1, count: 0,
    layout: [
      { kind: 'tent', ...p, yaw: 0 },
      ...Array.from({ length: 31 }, (_, i) => ({
        kind: 'lamp', x: p.x + (i % 6) * 2, z: p.z - 4 - Math.floor(i / 6), yaw: 0,
      })),
    ],
  }));
  const draw = plots => camp.update({ plots, nodes: [] }, sites[0], null, 1);
  draw(sites);
  const lamps = scene.getObjectByName('Camp lamp');
  assert.equal(lamps.count, 8 * 31);
  assert.equal(scene.children.filter(o => o.name === lamps.name).length, 1);
  const version = lamps.instanceMatrix.version;
  draw(structuredClone(sites));
  assert.equal(lamps.instanceMatrix.version, version);
  const edited = sites[0].layout[1];
  edited.x -= 3;
  edited.yaw = Math.PI;
  draw(sites);
  const matrix = new Matrix4();
  lamps.getMatrixAt(0, matrix);
  assert.equal(matrix.elements[12], edited.x);
  assert.equal(matrix.elements[0], 1);
  assert.ok(lamps.instanceMatrix.version > version);
  sites[0].layout.splice(1, 1);
  draw(sites);
  assert.equal(lamps.count, 8 * 31 - 1);
  let disposed = false;
  lamps.addEventListener('dispose', () => { disposed = true; });
  draw([]);
  assert.ok(disposed);
  assert.equal(lamps.parent, null);
});
