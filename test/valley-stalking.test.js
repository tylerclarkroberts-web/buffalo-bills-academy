import test from 'node:test';
import assert from 'node:assert/strict';
import { DinosaurVisits } from '../server/valley/dinosaurs.js';
import { hides, predator } from '../server/valley/dinosaurField.js';
import { distance, waterDepth } from '../server/valley/land.js';

function passage(species = predator, gap = 28) {
  const visitors = new DinosaurVisits();
  const a = visitors.arrive(0, species, -5);
  if (species === 'spinosaurus') Object.assign(a, a.route[1], { next: 2 });
  const p = {
    x: a.x + gap * Math.sin(a.yaw),
    z: a.z - gap * Math.cos(a.yaw),
    hp: 100,
    yaw: a.yaw + Math.PI,
    partner: { hp: 100, trait: 'Nosy', type: 'flier' },
  };
  let t = 0;
  const h = {};
  const tick = (frames = 1, { night = true, miners = [p], sites = [], take } = {}) => {
    for (let i = 0; i < frames; i++) {
      t += 0.05;
      visitors.tick(
        miners,
        t,
        0.05,
        0,
        () => h,
        assert.fail,
        () => {},
        night,
        sites,
        take
      );
    }
  };
  return { a, visitors, p, tick, view: (player = p) => visitors.view(player, t) };
}

test('a quiet observer gets a private stalk, then a full warning before the rex charges', () => {
  const { a, visitors, p, view, tick } = passage();
  tick();
  assert.equal(a.mode, 'stalk');
  assert.equal(view()[0].stalking, true);
  assert.equal(view({ ...p })[0].stalking, undefined);
  assert.equal(visitors.hunting(p), false);
  assert.ok(distance(a, p) < 28);
  p.running = true;
  tick(55);
  assert.equal(a.mode, 'alert');
  assert.equal(view()[0].stalking, undefined);
  assert.equal(view()[0].targeting, true);
  assert.equal(a.aim, undefined);
  tick(3);
  assert.equal(a.mode, 'chase');
});

test('at night a lamp must shine on the animal, and never gives away a hidden miner', () => {
  const { a, p, tick } = passage();
  p.sneaking = p.lamp = true;
  a.yaw+=Math.PI; // A crouched miner in front would now be plainly visible.
  tick(1, { night: false });
  assert.equal(a.mode, 'walk');
  p.yaw += Math.PI;
  tick();
  assert.equal(a.mode, 'walk');
  p.yaw -= Math.PI;
  tick();
  assert.equal(a.mode, 'alert');
  const cover = passage();
  const fern = hides[0];
  Object.assign(cover.p, fern, { sneaking: true, lamp: true, yaw: 0 });
  Object.assign(cover.a, { x: fern.x, z: fern.z - 9, yaw: Math.PI });
  cover.tick();
  assert.equal(cover.a.mode, 'walk');
});

test('distant footsteps lead to the sound, then a listening pause, without a hidden tracking lock', () => {
  const { a, p, tick, visitors } = passage(predator, 55);
  p.running = true;
  tick();
  assert.equal(a.mode, 'investigate');
  const heard = { x: p.x, z: p.z };
  p.running = false;
  p.x += 100;
  tick(330);
  assert.equal(a.mode, 'listen');
  assert.ok(distance(a, heard) < 2.6);
  assert.equal(visitors.hunting(p), false);
  const { x, z } = a;
  tick(10);
  assert.equal(a.speed, 0);
  assert.deepEqual({ x: a.x, z: a.z }, { x, z });
  tick(65);
  assert.equal(a.mode, 'walk');
});

test('the pack circles on foot and one member cuts off the camp route before any strike', () => {
  const { a, p, tick, view } = passage('velociraptor');
  tick(200);
  assert.ok(view().every((d) => d.mode === 'stalk' && d.stalking && !d.targeting && !d.aim));
  const toCamp = (v) => Math.hypot(v.x, v.z);
  assert.ok(a.wings.some((w) => toCamp(w) < toCamp(p) - 7));
  assert.ok(distance(a.wings[0], a.wings[1]) > 15);
  assert.ok(distance(a, p) > 22);
  p.running = true;
  tick(44);
  assert.ok(view().every((d) => d.mode === 'alert' && d.targeting && !d.aim));
});

test('Spinosaurus waits under a real crossing, then must surface during the alarm', () => {
  const { a, p, tick, view } = passage('spinosaurus');
  const mooring = { x: a.x, z: a.z };
  tick(70);
  assert.equal(a.mode, 'ambush');
  assert.equal(distance(mooring, a), 0);
  assert.ok(view()[0].submerged > 3);
  assert.ok(2.35 + a.submerged < waterDepth(a.x, a.z, 0));
  p.running = true;
  tick(42);
  assert.equal(a.mode, 'alert');
  assert.equal(a.submerged, 0);
  assert.equal(a.speed, 0);
});

test('a meal requires reaching a live site. A predator takes fresh prey at most once per visit', () => {
  const { p, a, tick, view } = passage(predator, 10);
  const site = { x: p.x, z: p.z, id: 'prey', at: 0, until: 24 };
  const opts = {
    miners: [],
    sites: [
      { ...site, until: 0 },
      { ...site, at: 30 },
    ],
  };
  tick(2, opts);
  assert.equal(a.mode, 'walk');
  opts.sites.push(site);
  tick(20, opts);
  assert.equal(a.mode, 'investigate');
  assert.ok(!view()[0].meal);
  tick(60, opts);
  assert.equal(a.mode, 'feed');
  assert.ok(distance(a, p) < 4.2);
  assert.equal(view()[0].meal, site.id);
  opts.sites.pop();
  tick(1, opts);
  assert.equal(view()[0].meal, undefined);
  tick(120, opts);
  assert.equal(a.mode, 'walk');
  const visitor = passage(predator, 4);
  let taken = 0;
  visitor.tick(170, {
    miners: [],
    take: () => {
      taken++;
      return { ...site, x: visitor.p.x, z: visitor.p.z };
    },
  });
  assert.equal(taken, 1);
});

test('partner reactions require a real nearby predator and yield to controls and ongoing hunts', () => {
  const { visitors: v, p, a } = passage(predator, 24);
  const b = p.partner;
  for (const [trait, type, reaction, behavior, front] of [
    ['Watchful', 'shell', 'warn', 'alert', false],
    ['Devoted', 'flier', 'protect', 'defend', true],
    ['Nosy', 'fire', 'threaten', 'prowl', true],
    ['Nosy', 'shell', 'inspect', 'lured', true],
    ['Sleepy', 'shell', 'freeze', 'shelter', false],
  ]) {
    Object.assign(b, { trait, type });
    assert.deepEqual(v.instinct(p, 1), { id: a.id, reaction });
    const pos = v.companion(p, 1, 0);
    assert.equal(b.behavior, behavior);
    assert.equal(distance(pos, a) < distance(p, a), front);
  }
  for (const key of ['hunt', 'target', 'duel', 'safe']) {
    p[key] = true;
    assert.equal(v.instinct(p, 1), undefined);
    delete p[key];
  }
  p.sneaking = true;
  assert.equal(v.companion(p, 1, 0), undefined);
  assert.equal(v.instinct(p, 1).reaction, 'warn');
  p.sneaking = false;
  b.called = 2;
  assert.equal(v.companion(p, 1, 0), undefined);
  b.hp = 0;
  assert.equal(v.instinct(p, 3), undefined);
  const far = passage(predator, 55);
  assert.equal(far.visitors.instinct(far.p, 1), undefined);
  far.p.partner.level = 13;
  assert.equal(far.visitors.instinct(far.p, 1).reaction, 'warn');
  far.visitors.visits.clear();
  assert.equal(far.visitors.instinct(far.p, 1), undefined);
});

test('a pack yields a shared meal to a larger predator arriving on foot', () => {
  const { a, p, visitors, tick, view } = passage('velociraptor', 4);
  const opts = { miners: [], sites: [{ id: 'remains', at: 0, until: 40, x: p.x, z: p.z }] };
  tick(12, opts);
  assert.equal(a.mode, 'feed');
  const rex = visitors.arrive(1, predator, -5);
  Object.assign(rex, { x: p.x + Math.sin(a.yaw) * 11, z: p.z - Math.cos(a.yaw) * 11, yaw: a.yaw + Math.PI });
  tick(2, opts);
  assert.equal(a.mode, 'leave');
  assert.equal(rex.mode, 'investigate');
  const gap = distance(a, rex);
  tick(60, opts);
  assert.ok(distance(a, rex) > gap + 7);
  assert.deepEqual(
    view()
      .filter((d) => d.meal)
      .map((d) => d.id),
    [rex.id]
  );
});

test('raptors investigate a wounded grazer without acquiring a player target', () => {
  const { a, p, visitors, tick, view } = passage('velociraptor', 30);
  const grazer = visitors.arrive(1, 'triceratops', -5);
  Object.assign(grazer, { x: p.x, z: p.z, wounded: true });
  tick(1, { miners: [] });
  assert.ok(view().some((d) => d.wounded && d.id === grazer.id));
  assert.equal(a.mode, 'investigate');
  assert.equal(distance(a.interest, p), 0);
  assert.ok(!a.target);
});
