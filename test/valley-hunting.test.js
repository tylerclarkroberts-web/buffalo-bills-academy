import test from 'node:test';
import { fieldJars } from './support/field-jars.js';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { lureSeconds, recipes, sealWidth, studyTicks } from '../server/valley/research.js';

function field() {
  let now = 1200000;
  const world = new World(
    newWorld(now),
    () => now,
    () => 'Banked'
  );
  const join = () => world.connect('miner', 'Scout', { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join(),
    h = world.profile(p);
  // One beetle on the open east road. Use real movement, vision and strike timers.
  const bug = world.wilds.find((w) => w.species === 'darwinylus');
  world.doc.wilds = [bug];
  world.spawn(bug);
  Object.assign(bug, { x: 112, z: 0, home: { x: 112, z: 0 } });
  Object.assign(p, { x: 100, z: 0, safe: false, yaw: Math.PI / 2 });
  Object.assign(p.partner, { x: 100, z: 1 });
  const act = (act, data) => world.action(p, { act, ...data });
  function step(count = 1, input) {
    for (let i = 0; i < count; i++) {
      if (input) act('move', { x: 0, z: 0, yaw: Math.PI / 2, ...input });
      now += 50;
      world.step();
    }
  }
  return { world, p, h, bug, join, act, step };
}

test('a real sneak beats a simultaneous run request, expires and breaks on dodge', () => {
  const { world, p, act, step } = field();
  step(6, { x: 30, sneak: true, run: true });
  const player = world.snapshot(p).players[0];
  assert.ok(player.sneaking && !player.running && player.speed > 0 && player.speed < 2.3);
  step(6);
  assert.ok(!p.sneaking && !p.speed);
  step(6, { x: 1, run: true, sneak: 'true' });
  assert.ok(p.running && !p.sneaking);
  step(5, { sneak: true });
  act('dodge');
  step(1, { sneak: true });
  assert.ok(p.dodge > 0 && !p.sneaking && !p.running && p.speed > 10);
});

test('bait uses the pack and miner position, never client coordinates, camp stock or duplicate requests', () => {
  const { world, p, h, act, step } = field();
  Object.assign(h.stock, { wood: 5, resin: 5 });
  p.items.wood = 2;
  act('bait', { kind: 'pollen' });
  assert.ok(!p.lure);
  p.items.resin = 2;
  for (const kind of ['__proto__', 'constructor', ['pollen'], null, 'clover']) act('bait', { kind });
  p.x = 64;
  act('bait', { kind: 'pollen' });
  assert.ok(!p.lure);
  p.x = 100;
  act('bait', { kind: 'pollen', x: 200, z: 200, until: Infinity });
  const lure = p.lure;
  act('bait', { kind: 'pollen' });
  assert.equal(p.lure, lure);
  assert.deepEqual([lure.x, lure.z, lure.until], [100, 0, world.t + lureSeconds]);
  assert.deepEqual([p.items.wood, p.items.resin, h.stock.wood, h.stock.resin], [1, 1, 5, 5]);
  const visible = () => world.snapshot(p).nodes.some((n) => n.kind === 'bait');
  step(lureSeconds * 20 - 1);
  assert.ok(visible());
  step();
  assert.ok(!visible() && !p.lure);
  act('bait', { kind: 'pollen' });
  assert.ok(visible());
  p.x = 67;
  step();
  assert.ok(p.safe && !p.lure && !visible());
});

test('watch a baited beetle for 40 uninterrupted ticks and keep one permanent note after death', () => {
  const { world, p, h, bug, join, act, step } = field();
  for (const item of recipes.pollen) p.items[item] = 1;
  act('bait', { kind: 'pollen' });
  step();
  assert.equal(bug.behavior, 'lured');
  step(75, { sneak: true, x: -1 });
  assert.equal(bug.behavior, 'feed');
  assert.ok(!p.observation, 'still moving');
  step(45, { sneak: true, yaw: -Math.PI / 2 });
  assert.ok(!p.observation && !h.notes?.[bug.species], 'facing away');
  const watch = { sneak: true };
  step(39, watch);
  assert.equal(world.snapshot(p).observation.ticks, 39);
  world.disconnect(p.id);
  step(20);
  assert.ok(!p.observation && !h.notes?.[bug.species]);
  assert.equal(join(), p);
  step(39, watch);
  assert.equal(p.observation.ticks, 39);
  world.dirty = false;
  step(1, watch);
  assert.ok(world.dirty && !p.observation && h.seen.includes(bug.species));
  assert.deepEqual(h.notes[bug.species], ['feed']);
  step(studyTicks, watch);
  assert.deepEqual(h.notes[bug.species], ['feed'], 'repeat observations do not duplicate a discovery');

  p.hp = 1;
  Object.assign(bug, { aggro: p.id, aim: { x: p.x, z: p.z, r: 4 }, from: world.t - 1, at: world.t });
  step();
  assert.equal(world.doc.rescues[p.id].id, p.run);
  const back = world.snapshot(join());
  assert.deepEqual(back.home.notes[bug.species], ['feed']);
  assert.ok(back.home.seen.includes(bug.species));
});

test('an unhurried observation reveals the rest timer and a second kind of note', () => {
  const { world, p, h, bug, step } = field();
  // Shift this animal's rhythm into its midday nap.
  const index = bug.id.charCodeAt(0) + Number(bug.id.split('-')[1]);
  bug.rhythm = 1280 + ((8 - (index % 8)) % 8) * 8 - world.t;
  h.notes = { [bug.species]: ['feed'] };
  step(1, { sneak: true });
  assert.equal(bug.behavior, 'sleep');
  assert.equal(world.snapshot(p).wilds[0].wakesIn, undefined);
  assert.ok(bug.altitude > 0 && !p.observation, 'the beetle is still landing');
  for (let i = 0; i < 20 && !p.observation; i++) step(1, { sneak: true });
  assert.equal(p.observation.ticks, 1);
  step(studyTicks - 1, { sneak: true });
  assert.deepEqual(h.notes[bug.species], ['feed', 'sleep']);
  const left = world.snapshot(p).wilds[0].wakesIn;
  assert.ok(left >= 5 && left <= 7);
  assert.deepEqual(world.snapshot(p).home.notes[bug.species], ['feed', 'sleep']);
});

test('dodging out of a marked strike counts even when the roll ends before impact', () => {
  const { world, p, h, bug, act, step } = field();
  p.hunt = bug.id;
  Object.assign(bug, { owner: p.id, x: 103, aim: { x: p.x, z: p.z, r: 4 }, from: world.t - 0.5, at: world.t + 0.6 });
  act('move', { x: 0, z: 1, yaw: 0 });
  act('dodge');
  step(13);
  assert.ok(!p.dodge && p.z > 4 && !bug.aim);
  assert.deepEqual(h.notes[bug.species], ['strike']);
});

test('a timed guard or dodge earns an attack note that widens the actual seal window', () => {
  for (const defense of ['guard', 'dodge']) {
    const { world, p, h, bug, act, step } = field();
    const id = bug.species;
    h.book.push('isotelus');
    h.tagged.push(id);
    h.notes = { [id]: ['feed'] };
    p.hunt = bug.id;
    Object.assign(bug, { x: 103, owner: p.id });
    fieldJars(world, p, 2);
    const width = sealWidth(id, h.tier, h);
    function trySeal() {
      Object.assign(bug, { altitude: 0, window: 4.8, ready: 4.8 - (0.84 + width + 0.01) });
      act('capture');
    }
    trySeal();
    assert.equal(p.haul.length, 0);
    assert.equal(bug.ready, 0);
    step(10);
    assert.ok(bug.aim);
    step(Math.floor((bug.at - world.t) * 20) - 1);
    act(defense);
    assert.deepEqual(h.notes[id], ['feed'], 'a button press alone earns nothing');
    step(2);
    assert.deepEqual(h.notes[id], ['feed', 'strike'], defense);
    assert.ok(Math.abs(sealWidth(id, h.tier, h) - width - 0.02) < 1e-9);
    trySeal();
    assert.equal(p.haul[0].species, id);
  }
});
