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
  const { world, join, p, step, place } = visit(1206);
  const other = join('b'), camper = join('c');
  place(-196, -228);
  Object.assign(other, { x: -198, z: -228, safe: false });
  Object.assign(other.partner, { x: -198, z: -228 });
  step();
  const a = world.snapshot(p),
    b = world.snapshot(other);
  for (const field of ['sea', 'gale', 'thunder', 'flash', 'weather', 'surge']) assert.equal(a[field], b[field]);
  assert.ok(a.flash > 0 && a.thunder);
  const dry = world.snapshot(camper);
  assert.equal(dry.weather, 'clear');
  assert.ok(!dry.gale && !dry.thunder && !dry.flash && !dry.volcanic);
  for (const key of ['time', 'day', 'night', 'sea', 'low', 'surge']) assert.equal(a[key], dry[key]);
});

test('the meadow stays mild, fog pools in the marsh and severe weather favours the outer districts', () => {
  const severe = (sky) => ['storm', 'ash', 'rift'].includes(sky.weather);
  for (let d = 0; d < 6; d++) {
    const day = (area, sheltered) => Array.from({ length: 8 }, (_, i) => conditions(2400 * d + 300 * i + 80, area, sheltered));
    const camp = day('camp');
    assert.equal(camp.filter((s) => s.weather === 'clear').length, 7);
    assert.equal(camp.filter((s) => s.weather === 'drizzle').length, 1);
    assert.ok(camp.every((s) => !s.warning && !s.volcanic && !s.thunder && s.gale < 0.2));
    assert.equal(day(0).filter((s) => s.weather === 'mist').length, 4);
    assert.ok(day(7).filter((s) => s.weather === 'ash').length >= 2);
    for (let area = 0; area < 8; area++) {
      const skies = day(area);
      if (area < 4) assert.ok(!day(area, true).some(severe));
      else {
        assert.ok(skies.filter(severe).length >= 3);
        assert.ok(new Set(skies.map((s) => s.weather)).size >= 4);
      }
      if (area !== 3 && area !== 7) assert.ok(skies.every((s) => !s.volcanic));
      for (const [i, s] of skies.entries()) {
        for (const field of ['night', 'day', 'sea', 'surge', 'low']) assert.equal(s[field], camp[i][field]);
      }
    }
  }
});

test('the treeline shelters the approach but the exposed gorge gets the full front', () => {
  const { world } = visit(1860);
  assert.equal(world.skyAt({ x: 0, z: 8 }).weather, 'clear');
  const trail = world.skyAt({ x: 36, z: -146 });
  assert.equal(trail.shelter, 'Jungle');
  assert.equal(trail.volcanic, 0);
  assert.equal(world.skyAt({ x: 132, z: -308 }).weather, 'ash');
  const coast = conditions(1180, 6);
  assert.equal(coast.warning, 'storm');
  assert.equal(conditions(1180, 'camp').warning, '');
  assert.equal(conditions(1180, 'camp').floodWarning, true);
});

test('regional forecasts skip unchanged turns and predict the next front across midnight', () => {
  for (const area of ['camp', 0, 1, 2, 3, 4, 5, 6, 7]) {
    for (let t = 0; t < 7200; t += 13) {
      const s = conditions(t, area);
      assert.notEqual(s.weather, s.next);
      assert.equal(conditions(t + s.changeIn - 1, area).weather, s.weather);
      assert.equal(conditions(t + s.changeIn, area).weather, s.next);
      if (s.warning) assert.ok(s.changeIn <= 45 && s.warning === s.next);
    }
  }
});

test('camp and the native district agree on a distant weather-gated hunt and its next window', () => {
  const { world, p, step, place } = visit(1280, ['cascoplecia-0']);
  step();
  const atCamp = world.snapshot(p);
  assert.equal(atCamp.weather, 'clear');
  assert.ok(available('cascoplecia', atCamp));
  assert.equal(world.wilds[0].hidden, false);
  assert.equal(nextWindow('gigatitan', atCamp, atCamp.time), 4);
  place(520, 520);
  const there = world.snapshot(p);
  assert.equal(there.weather, 'storm');
  assert.equal(available('cascoplecia', there), available('cascoplecia', atCamp));
  assert.equal(nextWindow('gigatitan', there, there.time), 4);
  assert.equal(available('meganeuropsis', atCamp), false, 'sun at camp cannot wake a clear-weather Glasswood flier');
});

test('a local squall slows a crossing without flooding a distant swimmer', () => {
  const { world, join, p, place, step } = visit(60);
  const marsh = join('marsh');
  place(-127, -567);
  p.swimming = true;
  Object.assign(marsh, { x: -161, z: 283, safe: false, swimming: true });
  Object.assign(marsh.partner, { x: -161, z: 283 });
  for (let i = 0; i < 12; i++) {
    for (const miner of [marsh, p]) world.action(miner, { act: 'move', x: 0, z: -1, yaw: 0 });
    step();
  }
  const a = world.snapshot(p), b = world.snapshot(marsh);
  assert.equal(a.sea, b.sea);
  assert.equal(a.surge, 0);
  assert.equal(a.weather, 'storm');
  assert.equal(b.weather, 'mist');
  assert.ok(Math.abs(p.speed - 3) < .01 && Math.abs(marsh.speed - 3.6) < .01);
});

test('an advancing tide moves a wading miner and bait to safety without damage or loot', () => {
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
  const n = world.doc.nodes.find((a) => a.kind === 'wood' &&
    !deepWater(a.x, a.z) && deepWater(a.x, a.z, world.sky.sea) &&
    !blocked(a.x, a.z + 0.56, false, world.sky.sea));
  assert.ok(n, 'a flooded gatherable beside a walkable bank');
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

test('ash brings fliers down and preserves scanned tracks', () => {
  const { world, join, p, step, place } = visit(1848, ['darwinylus-0']);
  const camper = join('camper');
  place(265, -230);
  step();
  const flyer = world.wilds[0];
  // Keep the miner outside its alert range so shelter can take priority.
  Object.assign(flyer, { x: 228, z: -230, home: { x: 228, z: -230 }, rhythm: 0 });
  step(35);
  assert.equal(flyer.behavior, 'shelter');
  assert.equal(flyer.altitude, 0);
  world.action(p, { act: 'scan' });
  assert.equal(p.scan - world.t, p.partner.ability === 'Glow' ? 30 : 21);
  world.action(camper, { act: 'scan' });
  assert.equal(camper.scan - world.t, p.scan - world.t - 8);
  assert.equal(world.snapshot(p).weather, 'ash');
  assert.equal(world.snapshot(camper).weather, 'clear');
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

function wildlife(species, pair = false, rhythm = 0) {
  const ids = pair ? [species + '-2', species + '-3'] : [species + '-0'];
  const { world, join, p, place, step } = visit(990, ids);
  const [x, z] = species === 'anomalocaris' ? [70, -162] : [-95, 80];
  place(x, z + 24);
  assert.equal(world.wilds.length, pair ? 2 : 1);
  world.wilds.forEach((w, i) => {
    world.spawn(w);
    Object.assign(w, { x: x + (pair ? (i ? 2 : -2) : 0), z, rhythm, yaw: Math.PI });
    w.home = { x: w.x, z };
    w.specimen.scale = 100;
    world.ecology.sightings.next.set(w, 0);
  });
  const view = (miner = p) => world.snapshot(miner);
  return { world, join, p, step, view };
}

test('two witnesses see the same courtship, mating and clutch without spawning collectible babies', () => {
  const { world, p, join, step, view } = wildlife('hallucinochrysa', true, 1);
  const q = join('b');
  Object.assign(q, { x: p.x + 1, z: p.z, safe: false });
  const before = world.wilds.map((w) => [w.id, w.hp]);
  const actions = (miner) => view(miner).wilds.map((w) => w.interaction);
  step(20);
  assert.deepEqual(
    actions(p).map((a) => a.kind),
    ['court', 'court']
  );
  assert.deepEqual(
    actions(p).map((a) => a.role),
    [0, 1]
  );
  assert.deepEqual(actions(q), actions(p));
  step(120);
  assert.equal(actions(p)[0].kind, 'mate');
  step(100);
  const [, lay] = actions(p);
  assert.equal(lay.kind, 'lay');
  step(80);
  const { broods } = view();
  assert.equal(broods.length, 1);
  assert.equal(broods[0].x, lay.x);
  assert.equal(broods[0].z, lay.z);
  assert.deepEqual(view(q).broods, broods);
  assert.doesNotThrow(() => JSON.stringify(world.doc));
  assert.ok(!('broods' in world.doc));
  step(320);
  assert.deepEqual(view().broods, []);
  assert.deepEqual(
    world.wilds.map((w) => [w.id, w.hp]),
    before
  );
  assert.equal(p.haul.length, 0);
});

test('taking an interest in either animal ends the display for both, with no abandoned clutch', () => {
  const { world, p, step, view } = wildlife('hallucinochrysa', true, 1);
  step(150);
  assert.equal(view().wilds[0].interaction.kind, 'mate');
  p.target = world.wilds[1].id;
  step();
  assert.ok(view().wilds.every((w) => !w.interaction));
  assert.equal(world.ecology.sightings.active.size, 0);
  assert.equal(world.ecology.sightings.roles.size, 0);
  step(180);
  assert.deepEqual(view().broods, []);
});

test('territorial animals trade blows without softening up a potential catch', () => {
  const { world, step, view } = wildlife('arthropleura', true);
  const health = world.wilds.map((w) => w.hp);
  step(20);
  assert.deepEqual(
    view().wilds.map((w) => w.interaction.kind),
    ['duel', 'duel']
  );
  step(110);
  assert.ok(view().wilds.every((w) => !w.interaction));
  assert.deepEqual(
    world.wilds.map((w) => w.hp),
    health
  );
  assert.ok(world.wilds.every((w) => !w.owner && !w.ready));
});

test('a predator picks the right terrain for its prey and finishes a meal without consuming another spawn', () => {
  for (const [species, kind] of [
    ['anomalocaris', 'fish'],
    ['pulmonoscorpius', 'prey'],
  ]) {
    const { world, step, view } = wildlife(species);
    step(20);
    const action = view().wilds[0].interaction;
    assert.equal(action.kind, kind);
    const depth = waterDepth(action.x, action.z, world.sky.sea);
    assert.ok(kind === 'fish' ? depth >= 0.55 : !depth);
    step(68);
    assert.equal(world.wilds[0].behavior, 'feed');
    step(66);
    assert.equal(world.wilds.length, 1);
    assert.equal(view().wilds[0].interaction, undefined);
  }
});

test('the faun takes one dry route, greets nearby idle miners and leaves without following anyone', () => {
  const { world, join, p, place, step } = visit(990);
  step(30);
  assert.equal(world.visitor.next, null, 'no appointment in camp');
  place(0, -82);
  p.yaw = 0;
  step();
  assert.ok(world.visitor.next > world.t + 70);
  world.visitor.next = 0;
  step();
  const visitor = () => world.snapshot(p).faun;
  assert.ok(visitor().pace > 0);
  assert.equal(visitor().line, undefined);
  const q = join('b');
  assert.equal(world.snapshot(q).faun, undefined);
  place(0, -90);
  for (let i = 0; i < 17; i++) {
    step(10);
    const v = visitor();
    assert.ok(!inCamp(v) && !blocked(v.x, v.z, false, world.sky.sea) && !waterDepth(v.x, v.z, world.sky.sea));
  }
  const v = visitor();
  assert.ok(v.line && v.wave > 0 && !v.pace);
  Object.assign(q, { x: p.x, z: p.z, safe: false });
  assert.deepEqual(world.snapshot(q).faun, v);
  q.target = 'busy';
  assert.equal(world.snapshot(q).faun.line, undefined);
  assert.equal(world.snapshot(q).faun.x, v.x);
  place(0, -78);
  step(180);
  assert.ok(visitor().pace > 0 && visitor().line == null);
  step(140);
  assert.equal(visitor(), undefined);
  assert.ok(world.visitor.next > world.t + 250);
  assert.ok(!('visitor' in world.doc));
});

test('crossing his path earns one early wave, even if the miner keeps walking', () => {
  const { world, p, place, step } = visit(990);
  place(0, -82);
  p.yaw = 0;
  world.visitor.next = 0;
  step();
  const visitor = () => world.snapshot(p).faun;
  const start = visitor();
  place(start.x * 0.6, start.z + 2);
  step(24);
  const greeting = visitor();
  assert.equal(greeting.pace, 0);
  assert.ok(greeting.line && greeting.wave > 0);
  place(0, -75);
  step(60);
  assert.equal(visitor().x, greeting.x);
  assert.equal(visitor().wave, null);
  assert.equal(visitor().line, undefined);
  step(120);
  assert.ok(visitor().pace > 0);
  assert.ok(Math.abs(visitor().x) < Math.abs(greeting.x));
  step(280);
  assert.equal(visitor(), undefined);
});

test('a disconnected miner cannot summon the visitor during the reconnect grace period', () => {
  const { world, p, place, step } = visit(990);
  place(0, -82);
  world.disconnect(p.id);
  world.visitor.next = 0;
  step();
  assert.equal(world.visitor.visit, null);
});
