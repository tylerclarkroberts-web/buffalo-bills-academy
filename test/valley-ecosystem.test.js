import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { conditions, available } from '../server/valley/catalog.js';
import { nextWindow } from '../server/valley/research.js';
import { World, newWorld } from '../server/valley/world.js';
import { Ecology } from '../server/valley/ecology.js';
import { deepWater, waterDepth, MAX_WADE, blocked, inCamp, distance } from '../server/valley/land.js';
import { canopyLife } from '../client/src/valley/canopy.js';
import { understory } from '../client/src/valley/understory.js';
import { disposeTree } from '../client/src/valley/facets.js';

function visit(seconds, keep = []) {
  let t = seconds * 1000;
  const world = new World(
    newWorld(t),
    () => t,
    () => assert.fail('tides cannot deposit a pack')
  );
  world.doc.wilds = world.wilds.filter((w) => keep.includes(w.id));
  const join = (id) => world.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join('a');
  function place(x, z) {
    Object.assign(p, { x, z, safe: false });
    Object.assign(p.partner, { x, z });
  }
  function step(n = 1) {
    while (n--) {
      t += 50;
      world.step();
    }
  }
  return { world, join, p, place, step };
}

test('warning, eclipse surge, great ebb and the outpost forecast share one clock', () => {
  assert.equal(conditions(1154).warning, '');
  assert.equal(conditions(1155).warning, 'storm');
  assert.equal(conditions(1770).warning, 'ash');
  assert.equal(conditions(1860).volcanic, 1);
  const high = conditions(1290),
    low = conditions(1425);
  assert.ok(high.sea - low.sea > 2);
  assert.ok(high.surge > 0.99 && !high.low && low.low);
  assert.ok(available('tokummia', high) && !available('tokummia', low));
  assert.ok(!available('wiwaxia', high) && available('wiwaxia', low));
  assert.equal(nextWindow('wiwaxia', conditions(1348), 1348), 1);
  assert.ok(blocked(-131, -530, false, high.sea) && !blocked(-131, -530, false, low.sea));
  assert.ok(waterDepth(0, -123, high.sea) < MAX_WADE);
  for (let i = 0; i < 2400; i++) {
    assert.ok(Math.abs(conditions(i + 1).sea - conditions(i).sea) < 0.04, 'continuous waterline');
  }
  const { world, join, p, step } = visit(1206);
  const other = join('b');
  step();
  const a = world.snapshot(p),
    b = world.snapshot(other);
  for (const field of ['sea', 'gale', 'thunder', 'flash', 'weather', 'surge']) assert.equal(a[field], b[field]);
  assert.ok(a.flash > 0 && a.thunder);
});

test('an advancing tide moves a wading miner and bait to safety without damage, loot or survey credit', () => {
  const { world, p, place, step } = visit(1200);
  place(-131, -520);
  p.haul.push({ id: 'loose' });
  p.lure = { ...p.partner, until: 2000, kind: 'bait', bait: 'sap' };
  const trip = p.run;
  let swept = false;
  for (let i = 0; i < 1700; i++) {
    step();
    swept ||= p.z !== -520;
    assert.ok(p.depth <= MAX_WADE && !p.safe && p.hp === 100);
    for (const a of [p, p.partner, p.lure]) assert.ok(!deepWater(a.x, a.z, world.sky.sea));
  }
  assert.ok(swept);
  assert.equal(p.run, trip);
  assert.deepEqual(p.haul, [{ id: 'loose' }]);
  assert.equal(p.survey.seconds, 0);
});

test('the surge cannot award a contested claim during the warning', () => {
  const { world, p, join, place, step } = visit(1263.3, ['marrella-1']);
  const rival = join('b'),
    wild = world.wilds[0];
  world.spawn(wild);
  place(-562, -344);
  p.hunt = wild.id;
  p.haul.push({ id: 'previous' });
  Object.assign(wild, { x: -549.942, z: -361.193, owner: p.id });
  Object.assign(rival, { x: -555.971, z: -352.597, safe: false });
  Object.assign(rival.partner, { x: rival.x, z: rival.z });
  world.action(rival, { act: 'contest', id: wild.id });
  assert.equal(wild.contest.id, rival.id);
  step();
  assert.ok(!deepWater(p.x, p.z, world.sky.sea));
  assert.notEqual(wild.owner, rival.id);
  assert.equal(p.haul[0].id, 'previous');
  assert.equal(p.partner.hp, p.partner.maxHp);
});

test('a rising tide invalidates a previously visible pickup at the edge of reach', () => {
  const { world, p, place } = visit(1290);
  const n = world.doc.nodes.find((a) => a.id === 'n16');
  assert.ok(deepWater(n.x, n.z, world.sky.sea));
  place(n.x, n.z + 0.56);
  assert.ok(!world.snapshot(p).nodes.some((a) => a.id === n.id));
  world.action(p, { act: 'use', id: n.id });
  assert.equal(p.items[n.kind], 0);
  assert.match(p.notice, /Underwater/);
});

test('a low-tide save can resume under a flood without rerolling the wild or losing the previous catch', () => {
  const { world, p, place, step } = visit(1425, ['marrella-1']);
  place(-131, -560);
  step();
  const w = world.wilds[0];
  Object.assign(w, { x: p.x, z: p.z, home: { x: p.x, z: p.z }, shiny: true });
  p.haul.push({ id: 'first' });
  const restored = new World(
    structuredClone(world.doc),
    () => 3690000,
    () => assert.fail('bank')
  );
  const miner = restored.connect(p.id, p.name, {});
  restored.step();
  assert.ok(!miner.safe && miner.depth <= MAX_WADE);
  assert.deepEqual(miner.haul, p.haul);
  const animal = restored.wilds[0];
  assert.ok(animal.shiny && !blocked(animal.x, animal.z, false, restored.sky.sea));
  assert.equal(animal.cycle, w.cycle);
  assert.ok(distance(animal, animal.home) > 32);
  miner.lure = { kind: 'bait', bait: 'brine', x: animal.x, z: animal.z, until: restored.t + 30 };
  restored.step();
  assert.equal(animal.behavior, 'feed', 'bait still works at the new bank');
});

test('a migrating trio travels together and stops to feed. Bait overrides the route', () => {
  const { world, p, step, place } = visit(384, ['arthropleura-3', 'arthropleura-4', 'arthropleura-5']);
  place(-96, 103);
  step(28);
  for (const w of world.wilds) {
    assert.equal(w.behavior, 'herd');
    assert.ok(w.x < w.home.x - 2 && !inCamp(w));
  }
  step(80);
  for (const w of world.wilds) assert.equal(w.behavior, 'feed');
  p.lure = { x: -96, z: 84, until: world.t + 40, kind: 'bait', bait: 'sap' };
  step();
  assert.equal(world.wilds[1].behavior, 'lured');
});

test('predator pursuit, territorial displays and scavenging yield to claimed hunts', () => {
  const eco = new Ecology();
  const animal = (species, x) => ({ species, id: species + '-' + x, x, z: 0, home: { x, z: 0 }, hp: 50 });
  const prey = animal('hallucinochrysa', 100),
    predator = animal('pulmonoscorpius', 110);
  const players = [{ x: 130, z: 0 }];
  const pair = [prey, predator],
    sky = conditions(0);
  const walk = () => {};
  const t = 29 - predator.species.length;
  eco.survey(pair, players, t, sky);
  for (const w of pair) eco.roam(w, t, sky, walk);
  assert.equal(predator.behavior, 'chase');
  assert.equal(prey.behavior, 'scatter');
  prey.owner = 'hunter';
  assert.equal(eco.roam(predator, t, sky, walk), false);
  assert.equal(eco.roam(prey, t, sky, walk), false);
  const a = animal('arthropleura', 102),
    b = animal('arthropleura', 108);
  eco.survey([a, b], players, 29 - a.species.length, sky);
  eco.roam(a, 29 - a.species.length, sky, walk);
  assert.equal(a.behavior, 'spar');
  assert.equal(b.hp, 50);
  const food = animal('titanomyrma', 106),
    shy = animal('rhyniella', 100);
  food.behavior = 'feed';
  eco.survey([food, shy], players, 100, sky);
  assert.equal(eco.roam(shy, 106, sky, walk), true);
  assert.equal(shy.behavior, 'scavenge');
  assert.ok(distance(shy, food) > 1);
  eco.survey([shy], players, 119, sky);
  assert.equal(eco.roam(shy, 119, sky, walk), false);
});

test('ash brings fliers down and preserves scanned tracks without consuming charge', () => {
  const { world, p, step, place } = visit(1848, ['darwinylus-0']);
  place(-98, 24);
  step();
  const flyer = world.wilds[0];
  flyer.rhythm = 0;
  step(35);
  assert.equal(flyer.behavior, 'shelter');
  assert.equal(flyer.altitude, 0);
  const charge = p.charge;
  world.action(p, { act: 'scan' });
  assert.equal(p.scan - world.t, p.partner.ability === 'Glow' ? 30 : 21);
  assert.equal(p.charge, charge);
});

test('ambient wings, low fog, fireflies and swimmers respect light, water and reduced motion', () => {
  const scene = new T.Scene();
  const draw = canopyLife(scene, new T.Color());
  const life = understory(scene);
  const sky = (t) => ({ time: t, ...conditions(t) });
  const [body, wings, fireflies, mist] = scene.children;
  draw(0, -8, 1, sky(973), false, false);
  assert.ok(body.count > 0 && wings.count === body.count * 4 && !fireflies.visible);
  draw(0, -8, 2, sky(973), false, true);
  assert.ok(!body.visible && !wings.visible);
  draw(0, -8, 3, sky(605), false, false);
  assert.ok(mist.visible && mist.count > 0);
  draw(0, -8, 4, sky(45), true, false);
  assert.ok(fireflies.visible && fireflies.count > 0);
  life(-178, -559, 0, sky(1290), true, true);
  const ribbon = scene.getObjectByName('Ribbon gills');
  assert.ok(ribbon.count > 0);
  life(-178, -559, 0, sky(1425), true, true);
  assert.equal(ribbon.count, 0);
  disposeTree(scene);
});
