import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { DinosaurVisits } from '../server/valley/dinosaurs.js';
import { crossings, predator, pursuer } from '../server/valley/dinosaurField.js';
import { distance } from '../server/valley/land.js';

function encounter(species) {
  let now = 1020000;
  const doc = newWorld(now);
  doc.wilds = [];
  const world = new World(
    doc,
    () => now,
    () => assert.fail('Banked away from camp')
  );
  world.dinosaurs.seeps = () => {}; // Isolate the pack from unrelated seep guards.
  const a = world.dinosaurs.arrive(0, species, world.t - 5);
  const swimming = species === 'spinosaurus';
  if (swimming) Object.assign(a, a.route[1], { next: 2 });
  const join = (id) => world.connect(id, id, { bornAt: 1, level: 16, species: 'lamprima' });
  function place(id, gap) {
    const p = join(id);
    const x = a.x + Math.sin(a.yaw) * gap,
      z = a.z - Math.cos(a.yaw) * gap;
    Object.assign(p, { x, z, safe: false, yaw: a.yaw + Math.PI, swimming });
    Object.assign(p.partner, { x: x + 1, z, swimming });
    p.timers.shark = world.t + 30; // Isolate the sailback's damage.
    return p;
  }
  const p = place('runner', 12),
    other = place('observer', 18);
  p.haul.push({ species: 'isotelus', level: 2 });
  p.acid = { value: 500 };
  function tick(frames = 1) {
    for (let i = 0; i < frames; i++) {
      now += 50;
      world.step();
    }
  }
  function until(mode) {
    for (let i = 0; i < 180 && a.mode !== mode; i++) tick();
    assert.equal(a.mode, mode);
  }
  return { world, p, other, a, tick, until, join };
}

test('one pack, one warning per pounce, three different strikers and only the marked miner takes damage', () => {
  const { world, p, other, a, tick, until, join } = encounter('velociraptor');
  tick(44);
  assert.equal(a.mode, 'alert');
  assert.equal(p.hp, 100);
  const strikers = new Set();
  for (const hp of [60, 20, 0]) {
    until('bite');
    tick(8);
    const pack = world.snapshot(p).dinosaurs;
    assert.equal(pack.length, 3);
    assert.ok(pack.every((d) => d.targeting && d.pack === a.id));
    assert.equal(pack.filter((d) => d.aim).length, 1);
    assert.equal(pack.filter((d) => d.mode === 'bite' && d.wind > 0).length, 1);
    const striker = pursuer(pack);
    assert.equal(striker.mode, 'bite');
    assert.ok(distance(striker.aim, p) < 0.1);
    strikers.add(striker.id);
    assert.equal(pursuer(world.snapshot(other).dinosaurs), undefined);
    until(hp ? 'chase' : 'leave');
    assert.equal(p.hp, hp);
    assert.equal(other.hp, 100);
    if (!hp) assert.equal(world.doc.rescues[p.id].attacker, striker.id);
  }
  assert.equal(strikers.size, 3);
  assert.equal(world.doc.rescues[p.id].cause, 'raptor');
  assert.deepEqual(world.profile(p).dinosaurLog, ['velociraptor']);
  const back = join(p.id);
  assert.deepEqual(back.haul, []);
  assert.ok(!back.acid && !world.profile(back).acid);
});

test('a pack cannot follow a dodge with its landing point or stack a second predator on that miner', () => {
  const { world, p, other, a, tick, until } = encounter('velociraptor');
  until('bite');
  const mark = { ...a.aim };
  const rex = world.dinosaurs.arrive(1, predator, world.t - 5);
  Object.assign(rex, { x: a.x, z: a.z, yaw: a.yaw });
  world.action(p, { act: 'dodge' });
  tick(8);
  assert.ok(distance(mark, p) > mark.r);
  assert.deepEqual(a.aim, mark);
  until('chase');
  tick(12);
  assert.equal(p.hp, 100);
  assert.equal(a.mode, 'chase');
  assert.equal(rex.target, other);
});

test('a running interception leads the miner once. Turning across the mark saves the hit', () => {
  for (const turn of [false, true]) {
    const visits = new DinosaurVisits();
    const a = visits.arrive(0, 'velociraptor', -5);
    const p = {
      yaw: a.yaw,
      hp: 100,
      speed: 10.5,
      heading: a.yaw,
      running: true,
      x: a.x + 5 * Math.sin(a.yaw),
      z: a.z - 5 * Math.cos(a.yaw),
    };
    Object.assign(a, { target: p, ready: 0, deadline: 42, last: { x: p.x, z: p.z } });
    const tick = (i) =>
      visits.tick(
        [p],
        i / 20,
        0.05,
        0,
        () => ({}),
        assert.fail,
        () => {}
      );
    tick(0);
    assert.equal(a.mode, 'bite');
    const mark = { ...a.aim };
    assert.ok(distance(mark, p) > 9);
    for (let i = 1; i <= 19; i++) {
      if (turn && i === 8) p.heading += Math.PI / 2;
      p.x += (p.speed * Math.sin(p.heading)) / 20;
      p.z -= (p.speed * Math.cos(p.heading)) / 20;
      tick(i);
      if (i < 19) assert.deepEqual(a.aim, mark);
    }
    assert.equal(p.hp, turn ? 100 : 60);
  }
});

test('Spinosaurus hunts surface swimmers, but a dive during its windup breaks sight and buys an escape', () => {
  for (const dive of [false, true]) {
    const { world, p, other, a, tick, until } = encounter('spinosaurus');
    until('bite');
    const hunter = pursuer(world.snapshot(p).dinosaurs);
    assert.ok(p.swimming && hunter.swimming && hunter.aim);
    if (dive) {
      world.action(p, { act: 'dive' });
      until('search');
      assert.ok(p.dive > 0.85);
      const last = { ...a.last };
      for (let i = 0; i < 20; i++) {
        world.action(p, { act: 'move', x: 1, z: 0, yaw: p.yaw });
        tick();
      }
      assert.ok(distance(last, p) > 1);
      assert.deepEqual(a.last, last);
    }
    until('leave');
    assert.equal(other.hp, 100);
    assert.equal(world.dinosaurs.hunting(p), false);
    if (dive) {
      assert.equal(p.hp, 100);
      assert.ok(p.haul.length && p.acid && !world.doc.rescues[p.id]);
    } else {
      assert.equal(world.doc.rescues[p.id].cause, 'spino');
      assert.equal(world.doc.rescues[p.id].attacker, a.id);
    }
  }
});

const runner = () => ({ x: -146, z: 0, hp: 100, heading: 0, yaw: 0, running: true, haul: [{}], run: 'first' });

test('walking lets the noise die down. A missed trail roll stays spent until a new trip', (t) => {
  let roll = 0;
  t.mock.method(Math, 'random', () => roll);
  const visits = new DinosaurVisits(),
    p = runner();
  let time = 0;
  const run = (seconds, running = true) => {
    p.running = running;
    time += seconds;
    visits.trail(p, [p], time, seconds, 0, false);
  };
  run(1.5);
  run(3, false);
  run(1.5);
  assert.equal(visits.visits.size, 0);
  roll = 0.99;
  run(1);
  roll = 0;
  run(5, false);
  run(5);
  assert.equal(visits.visits.size, 0);
  p.run = 'second';
  run(2.1);
  assert.equal(visits.visits.size, 1);
});

test('night, extra jars and acid each raise the risk of drawing a patrol. Empty runners are exempt', (t) => {
  let roll = 0.11;
  t.mock.method(Math, 'random', () => roll);
  function risk(jars, acid = false, night = false) {
    const visits = new DinosaurVisits(),
      p = runner();
    p.haul = Array(jars).fill({});
    if (acid) p.acid = { value: 500 };
    visits.trail(p, [p], 3, 3, 0, night);
    return visits.visits.size;
  }
  assert.equal(risk(1), 0);
  assert.equal(risk(1, false, true), 1);
  assert.equal(risk(2), 1);
  roll = 0.14;
  assert.equal(risk(2), 0);
  assert.equal(risk(0, true), 1);
  // The same roll misses in the jungle but attracts a pack in Glasswood.
  roll = 0.25;
  assert.equal(risk(1), 0);
  const visits = new DinosaurVisits();
  const p = { ...runner(), ...crossings[5], heading: Math.PI };
  visits.trail(p, [p], 3, 3, 0, false);
  assert.equal(visits.visits.size, 1);
  roll = 0;
  assert.equal(risk(0, false, true), 0);
});

test('a trail visit respects nearby miners, enters on foot or by river and can spot someone else first', (t) => {
  t.mock.method(Math, 'random', () => 0);
  const visits = new DinosaurVisits(),
    p = runner();
  const blocker = { ...p, z: -30, haul: [] };
  visits.trail(p, [p, blocker], 2, 2, 0, false);
  assert.equal(visits.visits.size, 0);
  visits.trail(p, [p], 3.1, 0.05, 0, false);
  const pack = visits.view(p, 3.1);
  assert.equal(pack.length, 3);
  assert.ok(pack.every((d) => d.species === 'velociraptor' && d.fade === 0 && distance(d, p) > 54));
  const other = { ...p, x: p.x + 1, z: p.z - 8, running: false, haul: [] };
  function tick(t) {
    visits.tick(
      [p, other],
      t,
      0.05,
      0,
      () => ({}),
      assert.fail,
      () => {}
    );
  }
  for (let i = 1; i <= 80; i++) tick(3.1 + i / 20);
  assert.equal(visits.hunting(other), false);
  tick(7.15);
  assert.equal(visits.hunting(other), true);
  assert.equal(visits.hunting(p), false);
  assert.equal(visits.visits.size, 1);
  const shore = { ...runner(), ...crossings[2], heading: 2 };
  visits.trail(shore, [shore], 8, 2, 0, false);
  assert.ok(visits.view(shore, 8).some((d) => d.species === 'spinosaurus' && !d.targeting));
});
