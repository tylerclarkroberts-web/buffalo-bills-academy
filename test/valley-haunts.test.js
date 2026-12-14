import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { makeFrenzy } from '../client/src/valley/feedingFrenzy.js';
import { wildMeals } from '../client/src/valley/wildMeals.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { newWorld, World } from '../server/valley/world.js';
import { blocked, distance, height, inCamp, region, waterLevel } from '../server/valley/land.js';
import { lavaDistance } from '../server/valley/lava.js';
import { crossings, hides } from '../server/valley/dinosaurField.js';
import { riverTrails } from '../server/valley/dinosaurTrails.js';
import { diveSites } from '../server/valley/diving.js';
import { haunts, hauntAt, rootedRocks, casts, stumps } from '../server/valley/haunts.js';
import { makeHaunts } from '../client/src/valley/haunts.js';

const places = Object.fromEntries(haunts.map((h) => [h.id, h]));

test('every landmark has an open approach in a different existing region, even at high tide', () => {
  assert.equal(new Set(haunts.map((h) => h.area)).size, 4);
  assert.equal(hauntAt({ x: 0, z: 0 }), undefined);
  for (const site of haunts) {
    assert.equal(hauntAt(site), site);
    assert.equal(region(site.x, site.z), site.area);
    assert.ok(!inCamp(site) && Math.hypot(site.x, site.z) > 68 + site.radius);
    const approach = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).some((angle) => {
      for (let step = 0; step <= 48; step++) {
        const x = site.x + 0.5 * step * Math.cos(angle);
        const z = site.z + 0.5 * step * Math.sin(angle);
        if (blocked(x, z, false, 1.04) || lavaDistance(x, z) < 1) return false;
      }
      return true;
    });
    assert.ok(approach, site.name);
  }
  assert.equal(rootedRocks.size, casts.length + stumps.length);
  for (const p of rootedRocks) assert.ok(blocked(p.x, p.z, true), 'uses an existing obstacle');
  assert.equal(hauntAt(diveSites.find((s) => s.id === 'plate')), places.blackwater);
  assert.ok(riverTrails[5].some((p) => hauntAt(p) === places.blackwater));
  assert.equal(hauntAt(crossings[6]), places.orchard);
  assert.ok(hides.some((p) => hauntAt(p) === places.orchard));
  assert.equal(hauntAt({ x: 76, z: 30 }), places.understory);
  assert.ok(lavaDistance(places.molting.x, places.molting.z) < 10);
});

test('landmarks reuse the forest atlas, bound nearby geometry and release their own resources', () => {
  const scene = new T.Scene(),
    atlas = new T.Texture();
  const model = makeHaunts(scene, atlas);
  let released = 0,
    atlasDisposed = false;
  atlas.addEventListener('dispose', () => {
    atlasDisposed = true;
  });
  for (const site of haunts) {
    const root = scene.getObjectByName(site.name);
    assert.ok(!root.visible);
    model.update({ night: true }, site, 2, 'high', false, false);
    assert.ok(root.visible && root.castShadow);
    assert.equal(root.material.map, atlas);
    const geometry = root.geometry;
    let draws = 0,
      triangles = 0;
    root.traverseVisible((node) => {
      draws++;
      if (!node.isMesh) return;
      const attributes = node.geometry.attributes;
      for (const a of Object.values(attributes)) {
        assert.equal(a.count, attributes.position.count);
        assert.ok(a.array.every(Number.isFinite));
      }
      triangles += (attributes.position.count / 3) * node.count;
    });
    assert.ok(draws <= 4 && triangles > 5000 && triangles < 26000, site.name);
    geometry.addEventListener('dispose', () => released++);
    model.update({}, site, 2, 'low', true, false);
    assert.equal(root.geometry, geometry);
    assert.ok(!root.castShadow);
    model.update({}, { x: site.x + site.radius + 100, z: site.z }, 2, 'low', true, false);
    assert.ok(geometry.drawRange.count < geometry.attributes.position.count);
    model.update({}, site, 2, 'low', true, true);
    assert.ok(!root.parent.visible);
  }
  model.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(released, haunts.length);
  assert.ok(!atlasDisposed);
});

test('the diving beetles stay in open water and below the surface through both tides', () => {
  const scene = new T.Scene(),
    model = makeHaunts(scene);
  const m = new T.Matrix4(),
    p = new T.Vector3();
  for (const sea of [-0.98, 1.04]) {
    for (let t = 0; t < 38; t += 0.3) {
      model.update({ sea }, places.blackwater, t, 'auto', false, false);
      const swimmers = scene.getObjectByName('Diving beetles');
      for (let i = 0; i < swimmers.count; i++) {
        swimmers.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        assert.ok(!blocked(p.x, p.z, true));
        assert.ok(p.y < waterLevel(p.x, p.z, sea) - 0.9);
        assert.ok(p.y > height(p.x, p.z) + 0.9);
      }
    }
  }
  model.dispose();
});

test('one husk stirs, its neighbours stay empty and reduced motion holds the initial pose', () => {
  const scene = new T.Scene(),
    model = makeHaunts(scene);
  function pose(time) {
    model.update({}, places.molting, time, 'auto', false, false);
    return ['The tenant', 'Empty casts'].map((name) => scene.getObjectByName(name).instanceMatrix.array.slice());
  }
  const [occupied, empty] = pose(0);
  const [moving, others] = pose(16);
  assert.notDeepEqual(moving, occupied);
  assert.deepEqual(others, empty);
  assert.deepEqual(pose(0), [occupied, empty]);
  model.dispose();
});

function watching(species, seconds) {
  let now = seconds * 1000;
  const world = new World(
    newWorld(now),
    () => now,
    () => assert.fail('no deposits')
  );
  world.doc.wilds = world.wilds.filter((w) => w.id === species + '-0');
  const miner = world.connect('watcher', 'Watcher', { species: 'lamprima', level: 8, bornAt: 1 });
  const { x, z } = places.molting;
  Object.assign(miner, { x: x - 33, z, safe: false });
  Object.assign(miner.partner, { x: x - 33, z });
  const [bug] = world.wilds;
  world.spawn(bug);
  Object.assign(bug, { x, z, rhythm: 0, yaw: Math.PI, home: { x, z } });
  world.ecology.sightings.next.set(bug, 0);
  const step = (n) => {
    while (n--) {
      now += 50;
      world.step();
    }
    return world.snapshot(miner).wilds[0]?.interaction;
  };
  return { world, bug, miner, step };
}

test('a centipede drags its catch backwards to the real den without consuming a spawn', () => {
  const { world, bug, step } = watching('mazoscolopendra', 100);
  const grab = step(76);
  assert.equal(grab.kind, 'prey');
  assert.deepEqual(grab.den, bug.home);
  assert.ok(distance(bug, bug.home) > 2.6);
  const x = bug.x,
    z = bug.z;
  step(36);
  assert.ok(distance(bug, bug.home) < 0.1);
  assert.ok((bug.x - x) * Math.sin(bug.yaw) - (bug.z - z) * Math.cos(bug.yaw) < -2.5);
  assert.equal(step(34), undefined);
  assert.equal(bug.behavior, 'feed');
  assert.equal(world.wilds.length, 1);
  assert.equal(bug.hp, bug.maxHp);
});

test('targeting the watcher cancels an overhead catch or den ambush immediately', () => {
  for (const [species, kind, seconds] of [
    ['rhyniella', 'swoop', 990],
    ['mazoscolopendra', 'prey', 100],
  ]) {
    const { miner, bug, step, world } = watching(species, seconds);
    assert.equal(step(35).kind, kind);
    miner.x = bug.x - 10;
    miner.target = bug.id;
    assert.equal(step(1), undefined);
    assert.equal(world.ecology.sightings.active.size, 0);
    assert.equal(world.ecology.feeding(bug, world.t), false);
    assert.equal(miner.haul.length, 0);
  }
});

test('the griffinfly takes the airborne skitterer between its forelegs and reuses the flyby rig', () => {
  const scene = new T.Scene(),
    meals = wildMeals(scene);
  const event = { kind: 'swoop', x: 97, z: 70, yaw: 0.39 };
  function shot(progress) {
    meals.begin();
    meals.draw({ interaction: { ...event, progress } }, null, 0, false);
    meals.end();
    return scene.getObjectByName('Meganeura flyby');
  }
  const flyby = shot(0.2);
  const prey = scene.getObjectByName('Jewel skitterer');
  assert.ok(flyby.position.distanceTo(prey.position) > 4);
  assert.equal(shot(0.54), flyby);
  assert.ok(prey.position.distanceTo(flyby.localToWorld(new T.Vector3(0, -0.23, 0.62))) < 1e-6);
  assert.ok(prey.position.y > height(event.x, event.z) + 1);
  shot(0.91);
  assert.ok(prey.scale.x < 0.01);
  meals.begin();
  meals.end();
  assert.ok(!flyby.visible && !prey.visible);
  disposeTree(scene);
});

test('shoals follow fresh remains in open water, then disperse at low tide or after scavenging', () => {
  const scene = new T.Scene(),
    frenzy = makeFrenzy(scene);
  const p = { x: 593, z: 252 };
  const site = { ...p, at: 2, until: 362 };
  const state = { sea: 0, time: 11, remains: [site] };
  frenzy.update(state, p, 1, false, false);
  const fish = scene.getObjectByName('Scavenger shoal');
  const tails = scene.getObjectByName('Scavenger tails');
  assert.ok(fish.visible && fish.count > 6 && fish.count === tails.count);
  const before = tails.instanceMatrix.array.slice();
  frenzy.update(state, p, 2, false, false);
  assert.notDeepEqual(tails.instanceMatrix.array, before);
  frenzy.update({ ...state, time: 145 }, p, 2, false, false);
  assert.ok(!fish.visible);
  Object.assign(site, { x: 535, z: 240 });
  frenzy.update({ ...state, sea: 1.04 }, site, 2, false, false);
  assert.ok(fish.visible);
  frenzy.update({ ...state, sea: -0.98 }, site, 2, false, false);
  assert.ok(!fish.visible && !tails.visible);
  frenzy.dispose();
  assert.equal(scene.children.length, 0);
});
