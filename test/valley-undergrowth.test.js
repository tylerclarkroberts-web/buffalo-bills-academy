import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { World, newWorld } from '../server/valley/world.js';
import { species, originalBook, undergrowth } from '../server/valley/catalog.js';
import { instinct } from '../server/valley/instinct.js';
import { observe } from '../server/valley/fieldwork.js';
import { sealsNeeded, signsNeeded, requirement } from '../server/valley/research.js';
import { canUseDye, validCollection } from '../server/valley/expedition.js';
import { historySites } from '../server/valley/naturalHistory.js';
import { isValleySpecies } from '../server/engine/bug-types.js';
import { encounterSound } from '../client/src/valley/encounterAudio.js';
import { wildMeals } from '../client/src/valley/wildMeals.js';
import { makeBug } from '../client/src/valley/figures.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { fieldJars } from './support/field-jars.js';

const now = 2400000000;

function field(id) {
  const deposits = [];
  const world = new World(newWorld(now), () => now, (p) => {
    deposits.push(...p.haul);
    return 'Paid in legs.';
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

test('version 5 adds only missing hunts once and preserves the original book, rare rolls and cooldowns', () => {
  const doc = newWorld(now);
  doc.version = 5;
  doc.wilds = doc.wilds.filter((w) => originalBook.includes(w.species));
  Object.assign(doc.wilds[0], { hidden: true, cycle: 12, shiny: true, respawn: now / 1000 + 999 });
  const original = structuredClone(doc.wilds);
  const world = new World(doc, () => now);
  assert.equal(doc.version, 6);
  assert.ok(world.dirty);
  assert.deepEqual(world.wilds.slice(0, original.length), original);
  const again = new World(structuredClone(doc), () => now);
  assert.deepEqual(again.wilds, world.wilds);
  assert.deepEqual(new Set(again.wilds.map((w) => w.species)), new Set(Object.keys(species)));
  assert.equal(originalBook.length, 33);
  assert.equal(undergrowth.length, 7);
});

test('the original 33 alone still finish the Inspector story, and only seven new deposits unlock Blackthorn', () => {
  const { world, p, h } = field('archaea');
  const chair = world.doc.nodes.find((n) => n.kind === 'chair');
  Object.assign(p, { x: chair.x, z: chair.z });
  h.book = [...originalBook];
  world.action(p, { act: 'use', id: chair.id });
  assert.equal(h.inspector, true);
  Object.assign(p, { x: 0, z: 0 });
  world.stepMiner(p);
  assert.equal(world.snapshot(p).plots[0].originalComplete, true);
  assert.equal(canUseDye(h, 5), false);
  h.book = [...undergrowth.slice(1)];
  h.canvas = 5;
  assert.equal(validCollection(h), false);
  h.book.push(undergrowth[0]);
  assert.equal(validCollection(h), true);
  assert.equal(canUseDye(h, 5), true);
  assert.equal(world.snapshot(p).plots[0].originalComplete, false);
});

test('all seven require a quiet observation and a defensive read, then one real jar across every seal', () => {
  for (const id of undergrowth) {
    const { world, p, h, w, deposits } = field(id);
    assert.ok(isValleySpecies(id), id);
    const area = species[id].area;
    Object.assign(h, {
      tier: 4, reports: [area, 0, 3], trails: { [id]: signsNeeded(id) }, tagged: [id], notes: { [id]: ['feed', 'sleep'] },
    });
    assert.match(requirement(h, p, id), /Dodge/);
    h.notes[id] = ['strike'];
    assert.match(requirement(h, p, id), /Watch/);
    p.sneaking = true;
    w.behavior = id === 'deinocroton' ? 'drinking' : 'feed';
    for (let i = 0; i < 40; i++) observe(p, h, [w], 0);
    assert.equal(requirement(h, p, id), '', id);
    p.hunt = w.id;
    w.owner = p.id;
    const seal = () => {
      Object.assign(w, { window: 5, ready: 4.16 });
      world.action(p, { act: 'capture', id: w.id });
    };
    seal();
    assert.match(p.notice, /No jars/);
    assert.equal(w.seals, 0);
    fieldJars(world, p, 1);
    for (let i = 1; i <= sealsNeeded(id); i++) {
      seal();
      assert.equal(world.jarStock(p).jars, 0);
      assert.equal(p.haul.length, Number(i === sealsNeeded(id)));
    }
    assert.equal(p.haul[0].species, id);
    assert.deepEqual(h.book, []);
    Object.assign(p, { x: 0, z: 0 });
    world.stepMiner(p);
    assert.deepEqual(h.book, [id]);
    assert.equal(deposits[0].species, id);
  }
});

test('observation IDs cannot be pinned as hunts, attacked, tagged, jarred or displayed', () => {
  const { world, p, h } = field('archaea');
  fieldJars(world, p, 1);
  for (const { id } of historySites) {
    for (const act of ['pin', 'attack', 'tag', 'capture', 'display']) world.action(p, { act, id, species: id });
    assert.ok(!isValleySpecies(id) && !p.hunt && !p.target && !h.display && !h.pin);
  }
  assert.equal(world.jarStock(p).jars, 1);
  assert.deepEqual(p.haul, []);
});

test('the wasp can seize the partner, but a successful recall records the defense without damage', () => {
  for (const recall of [true, false]) {
    const { world, w, p, h } = field('sirenobethylus');
    w.owner = p.id;
    p.hunt = p.target = w.id;
    w.aim = { x: 0, z: -83, move: 'clamp', r: 2.6 };
    w.at = world.t + 1;
    const hp = p.partner.hp;
    if (recall) {
      world.action(p, { act: 'recall' });
      for (let i = 0; i < 20; i++) {
        world.t += 0.05;
        world.stepMiner(p);
      }
    }
    world.strike(w, [p], species[w.species]);
    if (recall) {
      assert.equal(p.partner.hp, hp);
      assert.deepEqual(h.notes[w.species], ['strike']);
    } else {
      assert.ok(p.partner.hp < hp && p.timers.clamp > world.t);
      world.action(p, { act: 'recall' });
      assert.equal(p.target, w.id);
      world.t += 2;
      world.action(p, { act: 'recall' });
      assert.equal(p.target, null);
    }
  }
});

test('an ambush responds to footfall and a deliberate partner feint, leaving a quiet observer alone', () => {
  const { w, p } = field('megamonodontium');
  const react = () => instinct(w, [p], 10, () => {});
  w.rhythm = 0;
  assert.equal(react(), true);
  assert.equal(w.behavior, 'buried');
  p.running = true;
  assert.equal(react(), p);
  p.running = false;
  p.target = w.id;
  assert.equal(react(), p);
});

test('the perched hunter faces the nearest miner, locking the ambush direction until the meal ends', () => {
  const { w, p } = field('archaea');
  w.rhythm = 0;
  instinct(w, [p], 19, () => {});
  assert.equal(w.behavior, 'perch');
  assert.equal(w.yaw, Math.PI);
  p.x += 6;
  instinct(w, [p], 22, () => {});
  assert.equal(w.yaw, Math.PI);
  instinct(w, [p], 26, () => {});
  assert.equal(w.behavior, 'feed');
  assert.equal(w.yaw, Math.PI);
});

test('prey stays in the scenery pool and the secret reveal sounds only on its own beat', () => {
  const scene = new T.Scene();
  const meals = wildMeals(scene);
  const w = { species: 'archaea', x: 100, z: 0, yaw: 0, ambush: 24.2 };
  const rig = makeBug(w, true);
  scene.add(rig.mesh);
  for (const reduced of [true, false]) {
    meals.begin();
    meals.warning(w, rig, 0, 2, 0.05, reduced);
    meals.warning({ ...w, species: 'meganeuropsis', altitude: 4 }, rig, 0, 2, 0.05, reduced);
    meals.end();
    assert.ok(scene.getObjectByName('Fleeing tailed spider').visible);
    assert.equal(scene.children.filter((c) => c.visible).length, reduced ? 2 : 4);
  }
  meals.begin();
  meals.end();
  assert.equal(scene.children.filter((c) => c.visible).length, 1);
  disposeTree(scene);
  const sounds = [];
  const play = encounterSound((name) => sounds.push(name));
  const tick = (time, history) => play({ time, history, wilds: [], haul: [] }, {}, time, () => {});
  tick(0, { id: 'nursery', at: 0 });
  tick(2);
  assert.deepEqual(sounds, []);
  for (const t of [3, 5, 5.1]) tick(t, { id: 'nursery', at: 3 });
  assert.equal(sounds.length, 6);
});
