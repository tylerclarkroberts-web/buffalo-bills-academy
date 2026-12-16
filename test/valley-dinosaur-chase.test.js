import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { DinosaurVisits, sees } from '../server/valley/dinosaurs.js';
import { crossings, hides, predator, validDinosaurLog } from '../server/valley/dinosaurField.js';
import { blocked, trees, rocks, distance, inCamp } from '../server/valley/land.js';

function trip() {
  let now = 1020000;
  const doc = newWorld(now);
  doc.wilds = [];
  let deposits = 0;
  const world = new World(
    doc,
    () => now,
    () => {
      deposits++;
      return 'Banked.';
    }
  );
  const join = (id) => world.connect(id, id, { bornAt: 1, level: 16, species: 'lamprima' });
  const p = join('runner'),
    h = world.profile(p);
  const place = (p, pt) => {
    Object.assign(p, { x: pt.x, z: pt.z, safe: inCamp(pt), vx: 0, vz: 0 });
    Object.assign(p.partner, { x: pt.x + 1, z: pt.z });
  };
  const tick = (frames = 1) => {
    for (let i = 0; i < frames; i++) {
      now += 50;
      world.step();
    }
  };
  const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
  const c = crossings[0];
  const a = world.dinosaurs.arrive(0, predator, world.t - 5);
  place(p, { x: c.x + 5, z: c.z - 12 });
  Object.assign(a, c, { next: 2, yaw: face(c, p) });
  p.yaw = face(p, a);
  const act = (act, v = {}) => world.action(p, { act, ...v });
  const sneak = () => act('move', { x: 0, z: 0, yaw: p.yaw, sneak: true });
  return { world, p, h, a, place, tick, join, act, sneak, deposits: () => deposits };
}

test('a loud miner gets a private warning, then a marked bite, a rescue and no unbanked loot', () => {
  const { world, p, h, a, tick, join, place, deposits, act } = trip();
  const other = join('observer');
  place(other, { x: p.x + 1, z: p.z - 3 });
  p.items.fiber = 1;
  p.haul.push({ species: 'isotelus', level: 2 });
  h.stock.resin = 3;
  tick();
  assert.equal(a.mode, 'alert');
  assert.equal(world.snapshot(p).dinosaurs[0].targeting, true);
  const view = world.snapshot(other).dinosaurs[0];
  assert.equal(view.targeting, false);
  assert.ok(!('target' in view) && !('last' in view));
  assert.equal(world.snapshot(p).wilds.length, 0);
  for (const cmd of ['attack', 'contest', 'capture']) act(cmd, { id: a.id });
  assert.ok(!p.hunt && !p.target);
  tick(55);
  assert.equal(a.mode, 'alert');
  assert.equal(p.hp, 100);
  for (let i = 0; i < 52 && !a.aim; i++) tick();
  assert.ok(a.aim && distance(a.aim, p) < 0.1);
  tick(19);
  assert.equal(p.hp, 100);
  tick(6);
  assert.equal(world.players[p.id], undefined);
  assert.equal(world.doc.rescues[p.id].cause, 'rex');
  assert.equal(world.doc.rescues[p.id].attacker, a.id);
  assert.ok(world.doc.rescues[p.id].lines[1].includes('TOOTH'));
  assert.equal(deposits(), 0);
  assert.equal(h.stock.resin, 3);
  assert.deepEqual(h.dinosaurLog, [predator]);
  assert.equal(other.hp, 100);
  assert.equal(a.mode, 'leave');
  assert.ok(!a.target);
  assert.equal(join('runner').haul.length, 0);
});

test('gold ferns need a crouch. Three quiet seconds shake pursuit even with a downed partner', () => {
  for (const down of [true, false]) {
    const { world, p, a, tick, place, sneak } = trip();
    if (down) p.partner.hp = 0;
    place(p, hides[1]);
    tick();
    assert.equal(a.mode, 'alert');
    for (let i = 0; i < 50; i++) {
      sneak();
      tick();
    }
    const v = world.snapshot(p).dinosaurs[0];
    assert.equal(v.mode, 'search');
    assert.ok(v.quiet && v.left < 0.75);
    if (!down) {
      tick(9);
      assert.equal(a.mode, 'chase', 'standing up restores sight');
    }
    for (let i = 0; i < 65; i++) {
      sneak();
      tick();
    }
    assert.equal(a.mode, 'leave');
    assert.ok(!world.dinosaurs.hunting(p));
    assert.equal(p.hp, 100);
  }
});

test('a dodge clears the marked spot, camp banks the pack and cancels pursuit before the next bite', () => {
  const { world, p, a, tick, act, place, deposits } = trip();
  p.items.resin = 1;
  tick(56);
  assert.equal(a.mode, 'alert');
  for (let i = 0; i < 60 && !a.aim; i++) tick();
  assert.ok(a.aim);
  const mark = { ...a.aim };
  act('dodge');
  tick(8);
  assert.ok(distance(p, mark) > mark.r);
  assert.deepEqual(a.aim, mark);
  tick(17);
  assert.equal(p.hp, 100);
  assert.equal(a.mode, 'chase');
  place(p, { x: 0, z: 67 });
  p.safe = false;
  tick();
  assert.equal(deposits(), 1);
  assert.equal(a.mode, 'leave');
  assert.ok(p.safe && !a.target);
  assert.equal(world.doc.rescues[p.id], undefined);
});

test('a hunt in progress cannot be stolen or interrupted by a newly arriving T. rex', () => {
  const { world, p, a } = trip();
  for (const key of ['hunt', 'target', 'duel', 'swimming']) {
    p[key] = 'in progress';
    world.dinosaurs.tick(
      [p],
      world.t,
      0.05,
      0,
      () => ({}),
      assert.fail,
      () => {}
    );
    assert.ok(!a.target);
    p[key] = null;
  }
});

test('trunks, boulders and ridges interrupt sight even if the miner is standing', () => {
  for (const objects of [trees, rocks]) {
    const o = objects.find((t) => Math.hypot(t.x, t.z) > 90 && !blocked(t.x + 5, t.z) && !blocked(t.x - 5, t.z));
    assert.ok(o);
    assert.equal(sees({ x: o.x + 5, z: o.z }, { x: o.x - 5, z: o.z }, 0), false);
  }
  assert.equal(sees({ x: 52, z: 142 }, { x: 112.81, z: 154.1 }, 0), false);
});

test('no resumed bite after a server restart, no identity or forced catches in a saved sighting', () => {
  const { world, a, p, h, tick } = trip();
  for (let i = 0; i < 120 && !a.aim; i++) tick();
  assert.ok(a.aim);
  const restore = new World(structuredClone(world.doc), world.now, () => {});
  const live = restore.connect(p.id, p.name);
  restore.step();
  assert.ok(restore.snapshot(live).dinosaurs.every(d=>!d.targeting && !d.aim));
  assert.deepEqual(restore.profile(live).dinosaurLog, [predator]);
  assert.deepEqual(h.book, []);
  assert.equal(restore.doc.rescues[p.id], undefined);
  for (const log of [[predator, predator], ['toString'], {}, 'triceratops', null])
    assert.equal(validDinosaurLog(log), false);
});

test('an interrupted observation must start over when a miner returns', () => {
  const visits = new DinosaurVisits(),
    h = {};
  const a = visits.arrive(0, 'triceratops', 0);
  const p = { ...a.route[1], hp: 100, yaw: Math.atan2(a.x - a.route[1].x, a.route[1].z - a.z) };
  for (const t of [1, 4, 4.05])
    visits.tick(
      [p],
      t,
      0.05,
      0,
      () => h,
      assert.fail,
      () => {}
    );
  assert.equal(h.dinosaurLog, undefined);
});

test('a continuous sprint home beats a chasing rex and keeps the supply deposit', () => {
  const { p, a, h, place, act, tick, deposits } = trip();
  place(p, { x: -146, z: 0 });
  Object.assign(a, { x: -166, z: 0, yaw: Math.PI / 2 });
  p.items.fiber = 2;
  let chase = 0;
  for (let i = 0; i < 200 && !p.safe; i++) {
    act('move', { yaw: Math.PI / 2, x: 1, z: 0, run: true });
    tick();
    if (a.mode === 'chase') chase++;
    assert.ok(Math.hypot(a.x, a.z) >= 74);
  }
  assert.ok(chase > 70 && p.safe);
  assert.equal(deposits(), 1);
  assert.equal(h.stock.fiber, 2);
  assert.equal(a.mode, 'leave');
  assert.equal(p.hp, 100);
});
