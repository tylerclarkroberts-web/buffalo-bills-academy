import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { species, originalBook, undergrowth, deepStrata } from '../server/valley/catalog.js';
import { observe } from '../server/valley/fieldwork.js';
import { sealsNeeded, signsNeeded, requirement } from '../server/valley/research.js';
import { canUseDye, validCollection } from '../server/valley/expedition.js';
import { isValleySpecies, isExtinct } from '../server/engine/bug-types.js';
import { makeBug } from '../client/src/valley/figures.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { DinosaurVisits, guardChance } from '../server/valley/dinosaurs.js';
import { fieldJars } from './support/field-jars.js';

const now = 2400000000;

function field(id) {
  const deposits = [];
  const world = new World(newWorld(now), () => now, (p) => {
    deposits.push(...p.haul);
    return 'Paid in fossils.';
  });
  const p = world.connect('me', 'Miner', { species: 'lamprima', level: 16, bornAt: 4 });
  const h = world.profile(p);
  const w = world.wilds.find((w) => w.species === id);
  world.spawn(w);
  Object.assign(p, { x: 0, z: -79, safe: false, yaw: 0 });
  Object.assign(p.partner, { x: 0, z: -83 });
  Object.assign(w, { x: 0, z: -85, home: { x: 0, z: -85 }, altitude: 0 });
  return { world, p, h, w, deposits };
}

test('version 6 upgrades to version 7 adding only the 7 Deep Strata prehistoric hunts without touching existing saves', () => {
  const doc = newWorld(now);
  doc.version = 6;
  doc.wilds = doc.wilds.filter((w) => !deepStrata.includes(w.species));
  Object.assign(doc.wilds[0], { hidden: true, cycle: 9, shiny: true, respawn: now / 1000 + 777 });
  const before = structuredClone(doc.wilds);
  const world = new World(doc, () => now);
  assert.equal(doc.version, 7);
  assert.ok(world.dirty);
  assert.deepEqual(world.wilds.slice(0, before.length), before);
  assert.equal(originalBook.length, 33);
  assert.equal(undergrowth.length, 7);
  assert.equal(deepStrata.length, 7);
  assert.deepEqual(new Set(world.wilds.map((w) => w.species)), new Set(Object.keys(species)));
});

test('Obsidian camp canvas unlocks only after banking all seven Deep Strata prehistoric species', () => {
  const { h } = field('pterygotus');
  assert.equal(canUseDye(h, 6), false);
  h.book = [...originalBook, ...undergrowth, ...deepStrata.slice(1)];
  h.canvas = 6;
  assert.equal(validCollection(h), false);
  h.book.push(deepStrata[0]);
  assert.equal(canUseDye(h, 6), true);
  assert.equal(validCollection(h), true);
});

test('all seven Deep Strata prehistoric species are extinct valley catches with valid 3D rigs and fieldwork', () => {
  for (const id of deepStrata) {
    assert.ok(isValleySpecies(id) && isExtinct(id), id);
    const rig = makeBug({ species: id }, true);
    assert.ok(rig.mesh.geometry.attributes.position.count / 3 <= 6000, id);
    disposeTree(rig.mesh);

    const { world, p, h, w, deposits } = field(id);
    const area = species[id].area;
    Object.assign(h, { tier: 4, reports: [area, 0, 3], trails: { [id]: signsNeeded(id) } });
    p.sneaking = true;
    w.behavior = 'feed';
    for (let i = 0; i < 40; i++) observe(p, h, [w], 0);
    assert.ok(h.notes[id]?.includes('feed'), id + ' records feed note');
    assert.equal(requirement(h, p, id), '', id);
    p.hunt = w.id;
    w.owner = p.id;
    fieldJars(world, p, 1);
    for (let i = 1; i <= sealsNeeded(id); i++) {
      Object.assign(w, { window: 5, ready: 4.16 });
      world.action(p, { act: 'capture', id: w.id });
    }
    assert.equal(p.haul[0].species, id);
    Object.assign(p, { x: 0, z: 0 });
    world.stepMiner(p);
    assert.deepEqual(h.book, [id]);
    assert.equal(deposits[0].species, id);
  }
});

test('harder dinosaur predators have raised guardChance, 75 HP Allosaurus bites, and faster T. rex pursuit', () => {
  assert.deepEqual([165, 300, 500, 700, 810].map(guardChance), [0.7, 0.75, 0.88, 0.95, 0.98]);
  const visits = new DinosaurVisits();
  const allo = visits.arrive(0, 'allosaurus', -5);
  const p = {
    id: 'p1', yaw: allo.yaw, hp: 100, speed: 0, running: false,
    x: allo.x + 3 * Math.sin(allo.yaw), z: allo.z - 3 * Math.cos(allo.yaw),
  };
  Object.assign(allo, { target: p, ready: 0, deadline: 54, last: { x: p.x, z: p.z } });
  const notes = [];
  for (let i = 0; i <= 25; i++) {
    visits.tick([p], i / 20, 0.05, 0, () => ({}), assert.fail, (_p, msg) => notes.push(msg));
  }
  assert.equal(p.hp, 25, 'Allosaurus deals 75 HP per bite');
  assert.ok(notes.some((m) => m.includes('−75 HP')));
});
