import test from 'node:test';
import assert from 'node:assert/strict';
import { DinosaurVisits, guardChance, sees } from '../server/valley/dinosaurs.js';
import { crossings, dinosaurs, grassAt, nearbyHide, trailGrass } from '../server/valley/dinosaurField.js';
import { hitsBody } from '../server/valley/dinosaurBodies.js';
import { distance, rocks, blocked } from '../server/valley/land.js';
import { World, newWorld } from '../server/valley/world.js';

const c = crossings[0];
const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const player = (point) => ({ ...point, hp: 100, partner: { hp: 100 }, yaw: 0, speed: 0 });
function encounter(species, p) {
  const visits = new DinosaurVisits();
  const a = visits.arrive(0, species, -5);
  Object.assign(a, c, { yaw: face(c, p), herd: [] });
  let time = 0;
  const h = {};
  const tick = (frames = 1) => {
    for (let i = 0; i < frames; i++)
      visits.tick(
        [p],
        (time += 0.05),
        0.05,
        0,
        () => h,
        () => {
          p.hp = 0;
        },
        () => {}
      );
  };
  return { a, tick, visits };
}

test('each seep has a shared stable roll and two patches, even after a reconnect', () => {
  assert.deepEqual([165, 300, 500, 700, 810].map(guardChance), [0.88, 0.94, 0.98, 1, 1]);
  const nodes = crossings.map((pt, area) => ({ ...pt, area, kind: 'acid' }));
  const visitors = new DinosaurVisits();
  const p = player(c);
  visitors.seeps(nodes, [p], 1, 0, () => false);
  const rolls = Array.from(visitors.sites.values(), (s) => s.roll);
  assert.ok(rolls.every((r) => Number.isFinite(r) && r >= 0) && rolls.some((r) => r < 1));
  visitors.seeps(nodes, [], 3, 0, () => false);
  const second = new DinosaurVisits();
  second.seeps(nodes, [p], 6, 0, () => false);
  assert.deepEqual(
    Array.from(second.sites.values(), (s) => s.roll),
    rolls
  );
  for (const n of nodes) {
    const grass = grassAt(n);
    assert.equal(grass.length, 2);
    assert.ok(grass.every((g) => distance(g, n) > g.r + 4 && !blocked(g.x, g.z, false, 1.04)));
  }
});

test('open sneaking cannot avoid detection and grass only hides until physical discovery', () => {
  const p = player({ x: c.x, z: c.z + 16 });
  p.sneaking = true;
  assert.equal(nearbyHide(p), undefined);
  const { a, tick } = encounter('tyrannosaurus', p);
  tick();
  assert.equal(a.target, p);
  Object.assign(p, trailGrass[0]);
  assert.equal(sees(a, p, 0), false);
  tick();
  assert.equal(a.mode, 'search');
  p.sneaking = false;
  assert.ok(sees(a, p, 0));
  p.sneaking = true;
  Object.assign(a, trailGrass[0]);
  assert.ok(sees(a, p, 0));
});

test('a witnessed entry makes the hunter investigate the last sighting without following hidden movement', () => {
  const p = player(trailGrass[0]);
  const { a, tick } = encounter('tyrannosaurus', p);
  tick();
  p.sneaking = true;
  tick(2);
  const last = { ...a.last };
  p.x += 2;
  tick(60);
  assert.deepEqual(a.last, last);
  assert.equal(a.mode, 'search');
  assert.ok(distance(a, last) < distance(c, last));
});

test('a group cannot expire or fade while the last member is still in range', () => {
  const visits = new DinosaurVisits();
  const a = visits.arrive(0, 'parasaurolophus', 0);
  assert.ok(a.herd.length >= 2 && a.herd.length <= 4);
  const m = a.herd[0];
  const watcher = player({ x: m.x + 1, z: m.z + 12 });
  visits.tick([watcher], 250, 0.05, 0, () => ({}));
  visits.tick([watcher], 261, 0.05, 0, () => ({}));
  assert.equal(visits.view(watcher, 261).find((d) => d.id === m.id).fade, 1);
  visits.tick([], 280, 0.05, 0);
  assert.equal(visits.visits.size, 0);
});

test('every species has a directional solid core and a walkable outside edge', () => {
  for (const species in dinosaurs) {
    const a = { x: 0, z: 0, species, yaw: 0 };
    assert.ok(hitsBody([a], 0, 0), species);
    assert.ok(hitsBody([a], 0, -1.5), species);
    assert.ok(!hitsBody([a], 3, 0), species);
    a.yaw = Math.PI / 2;
    assert.ok(hitsBody([a], 1.5, 0), species);
  }
});

test('a directed dodge cannot tunnel through a stationary dinosaur', () => {
  let now = 1020000;
  const doc = newWorld(now);
  doc.wilds = [];
  const w = new World(
    doc,
    () => now,
    () => {}
  );
  const miner = w.connect('dodger', 'dodger', { bornAt: 1, level: 16, species: 'lamprima' });
  Object.assign(miner, c, { x: c.x - 2.5, safe: false });
  const a = w.dinosaurs.arrive(0, 'ankylosaurus', w.t);
  Object.assign(a, c, { herd: [], yaw: 0, mode: 'graze', until: w.t + 10 });
  w.step();
  w.action(miner, { act: 'move', x: 1, z: 0, yaw: Math.PI / 2 });
  w.action(miner, { act: 'dodge' });
  for (let i = 0; i < 10; i++) {
    now += 50;
    w.step();
    assert.ok(miner.x < c.x && !hitsBody([a], miner.x, miner.z));
  }
});

test('crowding gives a warning, backing off cancels, and staying costs HP', () => {
  for (const retreat of [true, false]) {
    const p = player({ x: c.x + 3, z: c.z });
    const { a, tick } = encounter('pachycephalosaurus', p);
    tick();
    assert.equal(a.mode, 'alert');
    assert.equal(p.hp, 100);
    if (retreat) Object.assign(p, trailGrass[0]);
    tick(60);
    assert.equal(p.hp, retreat ? 100 : 70);
  }
});

test('spit locks a target, can be dodged, slows on impact and leaves a temporary pool', () => {
  for (const dodge of [true, false]) {
    const p = player(trailGrass[0]);
    const { a, tick, visits } = encounter('dilophosaurus', p);
    tick(35);
    assert.equal(a.mode, 'spit');
    const mark = { ...a.aim };
    if (dodge) p.x += 4;
    tick(10);
    assert.deepEqual(a.aim, mark);
    tick(20);
    assert.equal(p.hp, dodge ? 100 : 75);
    assert.equal(!!p.acidSlow, !dodge);
    assert.ok(visits.effects(p, 3.75)[0].pool);
    visits.visits.clear();
    tick(20);
    assert.equal(p.hp, dodge ? 100 : 70);
    tick(70);
    assert.equal(visits.effects(p, 8.25).length, 0);
  }
});

test('a rock intercepts a flying glob before the miner', () => {
  const r = rocks.find((r) => Math.hypot(r.x, r.z) > 100 && !blocked(r.x - 5, r.z) && !blocked(r.x + 5, r.z));
  const p = player({ x: r.x + 5, z: r.z });
  const visits = new DinosaurVisits();
  visits.shots.push({ id: 'shot', x: r.x - 5, z: r.z, target: p, dest: { x: p.x, z: p.z }, start: 0, duration: 0.5 });
  for (let i = 0; i < 15; i++) visits.acid([p], i * 0.05, 0.05, 0, assert.fail);
  assert.ok(visits.shots[0].until && visits.shots[0].x < r.x);
  assert.equal(p.hp, 100);
});

test('a nearby sprint scatters the crest herd without marking an attack', () => {
  const p = player({ ...trailGrass[0], running: true });
  const { a, tick } = encounter('parasaurolophus', p);
  tick(10);
  assert.equal(a.mode, 'flee');
  assert.ok(!a.target);
  assert.equal(p.hp, 100);
});

test('a tail swing gives a marked warning and does not strike a second miner', () => {
  const p = player({ x: c.x - 4, z: c.z });
  const { a, tick, visits } = encounter('stegosaurus', p);
  a.yaw = Math.PI / 2;
  tick(40);
  assert.equal(a.mode, 'sweep');
  assert.ok(visits.view(p, 2)[0].targeting);
  assert.ok(!visits.view(player(p), 2)[0].targeting);
  tick(20);
  assert.equal(p.hp, 55);
});
