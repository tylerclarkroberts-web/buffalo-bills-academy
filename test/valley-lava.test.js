import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { home, newWorld, World } from '../server/valley/world.js';
import { species } from '../server/valley/catalog.js';
import { nextSign } from '../server/valley/fieldwork.js';
import { signsNeeded } from '../server/valley/research.js';
import { caseFiles } from '../server/valley/mystery.js';
import { height, region, trees } from '../server/valley/land.js';
import { lavaDistance, lavaFlows } from '../server/valley/lava.js';
import { lava } from '../client/src/valley/lava.js';
import { disposeTree } from '../client/src/valley/facets.js';

test('lava leaves the diagonal, survey clues and camp route safe at every tide', () => {
  const areas = new Set();
  for (const path of lavaFlows) {
    for (const [x, z] of path) {
      assert.ok(lavaDistance(x, z) < 0);
      assert.ok(height(x, z) > 2);
      areas.add(region(x, z));
    }
  }
  assert.deepEqual([...areas].sort(), [3, 7]);
  for (let i = 0; i < 700; i++) assert.ok(lavaDistance(i, -i) > 6);
  for (const tree of trees) assert.ok(lavaDistance(tree.x, tree.z) > tree.r);
  const world = new World(
    newWorld(0),
    () => 0,
    () => assert.fail()
  );
  for (const n of [...world.doc.nodes, ...caseFiles]) assert.ok(lavaDistance(n.x, n.z) > 2, n.id);
  for (const id of Object.keys(species)) {
    const h = { ...home(), pin: id };
    for (let i = 0; i < signsNeeded(id); i++) {
      h.trails[id] = i;
      const n = nextSign(h, { x: 0, z: 0 }, []);
      assert.ok(lavaDistance(n.x, n.z) > 2, n.id);
    }
  }
});

test('each miner takes contact damage, can retreat and is rescued on a lethal burn', () => {
  let now = 990000;
  const world = new World(
    newWorld(now),
    () => now,
    () => assert.fail('no deposit outside camp')
  );
  world.doc.wilds = [];
  const step = (count = 1) => {
    for (let i = 0; i < count; i++) {
      now += 50;
      world.step();
    }
  };
  const miner = (id) => {
    const p = world.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
    Object.assign(p, { x: 131, z: -70, safe: false });
    Object.assign(p.partner, { x: 130, z: -70 });
    return p;
  };
  const p = miner('red'),
    q = miner('blue');
  p.items.fiber = 2;
  world.profile(p).stock.wood = 7;
  step();
  assert.equal(p.hp, 88);
  assert.equal(q.hp, 88);
  assert.ok(p.hurt > 0);
  assert.equal(p.partner.hp, p.partner.maxHp);
  q.z = -63;
  step(14);
  assert.equal(p.hp, 88);
  step();
  assert.equal(p.hp, 76);
  step(110);
  assert.equal(q.hp, 88);
  assert.ok(!world.players.red);
  assert.equal(world.doc.rescues.red.cause, 'lava');
  assert.match(world.doc.rescues.red.lines.join(' '), /fiber/i);
  assert.equal(world.profile(p).stock.wood, 7);
});

test('molten edges on both terrain triangles match contact, including reduced motion and low quality', (t) => {
  const scene = new T.Scene(),
    update = lava(scene, { value: null }, { value: 0 });
  t.after(() => disposeTree(scene));
  const meshes = scene.children.filter((m) => m.name === 'Molten rock');
  const sparks = scene.getObjectByName('Lava spatter');
  assert.equal(meshes.length, lavaFlows.length);
  update(554, -494, 1, false, false);
  assert.ok(sparks.visible);
  update(554, -494, 2, true, true);
  assert.ok(meshes.some((m) => m.visible));
  assert.equal(sparks.visible, false);
  for (const { geometry } of meshes) {
    const { position, bed } = geometry.attributes;
    const indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      const mean = (a, k) =>
        (a.array[indices[i] * a.itemSize + k] +
          a.array[indices[i + 1] * a.itemSize + k] +
          a.array[indices[i + 2] * a.itemSize + k]) /
        3;
      const x = mean(position, 0),
        z = mean(position, 2);
      assert.ok(Math.abs(mean(bed, 0) - lavaDistance(x, z)) < 0.001);
      assert.ok(Math.abs(mean(position, 1) - height(x, z) - 0.018) < 0.001);
    }
  }
});
