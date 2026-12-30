import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { World, newWorld } from '../server/valley/world.js';
import { blocked, distance, region } from '../server/valley/land.js';
import {
  goatHerds,
  MAX_MEAT,
  MEAT_SPOIL_SECONDS,
  GOAT_RESPAWN_SECONDS,
  GOAT_FLEE_SNEAK,
  GOAT_TAKE_RANGE,
  MEAT_GUARD_COOLDOWN,
  MEAT_FEED_SECONDS,
  MEAT_GUARD_MAX_PULL,
} from '../server/valley/goats.js';
import { ROCK_GUARD_MAX_PULL } from '../server/valley/treeRocks.js';

function makeWorld(doc, clockRef) {
  const clock = clockRef || { v: 1_700_000_000_000 };
  doc ??= newWorld(() => clock.v);
  const world = new World(
    doc,
    () => clock.v,
    () => 'banked',
    () => ({ next: clock.v + 60_000, text: 'sifted' }),
    () => ({ value: 0, at: clock.v }),
    { jarsByKind: () => ({ tupperware: 1 }), spend: () => { throw new Error('Must never touch bankroll'); } },
    () => true,
    () => ({ purse: 0, xp: 0, jars: 0, newLevel: 5 })
  );
  const connect = (id) =>
    world.connect(id, 'Scout', {
      id: 'bug-' + id,
      species: 'arthropleura',
      name: 'Arthro',
      level: 10,
      hp: 100,
      maxHp: 100,
      attack: 20,
      defense: 15,
      speed: 15,
      type: 'brawler',
    });
  const p = connect('p1');
  return {
    world,
    doc,
    p,
    connect,
    h: world.profile(p),
    advance(sec) {
      const steps = Math.round(sec / 0.05);
      for (let i = 0; i < steps; i++) {
        clock.v += 50;
        world.step();
      }
    },
  };
}

function herdAwayFromCamp() {
  return goatHerds.find((h) => Math.hypot(h.x, h.z) > 120);
}

test('goats: herds of 2-4 spawn across regions, snapshot syncs nearby goats', () => {
  assert.ok(goatHerds.length >= 8, 'herds across the valley');
  for (const h of goatHerds) assert.ok(h.size >= 2 && h.size <= 4, 'herd size 2-4');
  const regions = new Set(goatHerds.map((h) => region(h.x, h.z)));
  assert.ok(regions.size >= 6, 'goats wander most regions, got ' + regions.size);
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.p.x = herd.x + 14;
  w.p.z = herd.z;
  w.p.safe = false;
  w.advance(0.5);
  const snap = w.world.snapshot(w.p);
  assert.ok(snap.goats.length >= 2, 'nearby herd visible');
  assert.equal(snap.goatMeat.count, 0);
  assert.equal(snap.goatMeat.max, MAX_MEAT);
});

test('goats: flee from a nearby miner, less so while sneaking', () => {
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.advance(0.1);
  const live = w.world.goats.herds.find((h) => h.id === herd.id);
  const g = live.goats[0];
  w.p.x = g.x + 6;
  w.p.z = g.z;
  w.p.safe = false;
  w.p.sneaking = false;
  const before = { x: g.x, z: g.z };
  w.advance(0.6);
  assert.equal(g.mode, 'flee');
  assert.ok(['flee', 'graze'].includes(g.mode));
  assert.ok(distance(g, w.p) > distance(before, w.p) + 1.5, 'goat runs away from miner');

  const w2 = makeWorld();
  w2.advance(0.1);
  const live2 = w2.world.goats.herds.find((h) => h.id === herd.id);
  const g2 = live2.goats[0];
  w2.p.x = g2.x + 6.5;
  w2.p.z = g2.z;
  w2.p.safe = false;
  w2.p.sneaking = true;
  w2.advance(0.8);
  assert.notEqual(g2.mode, 'flee', 'sneaking miner at 6.5 m does not spook the goat');
});

test('goats: take down nearby goat gives Goat Meat, carry max 2, poof, respawn later', () => {
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.advance(0.1);
  const live = w.world.goats.herds.find((h) => h.id === herd.id);
  w.p.safe = false;
  w.p.sneaking = true;
  const stand = () => {
    const g = live.goats[0];
    w.p.x = g.x + 1.5;
    w.p.z = g.z;
  };
  stand();
  w.advance(0.05);
  assert.ok(w.world.snapshot(w.p).goatMeat.goat, 'take prompt when close');
  const n0 = live.goats.length;
  w.world.action(w.p, { act: 'takeGoat' });
  assert.equal(w.h.goatMeat, 1);
  assert.equal(live.goats.length, n0 - 1);
  assert.equal(w.world.snapshot(w.p).poofs.length, 1, 'poof event synced');
  w.advance(GOAT_TAKE_WAIT());
  stand();
  w.advance(0.05);
  w.world.action(w.p, { act: 'takeGoat' });
  assert.equal(w.h.goatMeat, 2);
  w.advance(2);
  if (live.goats.length) {
    stand();
    w.advance(0.05);
    w.world.action(w.p, { act: 'takeGoat' });
  }
  assert.equal(w.h.goatMeat, MAX_MEAT, 'cannot carry more than 2');

  // Respawn after the timer, once the miner steps away.
  w.p.x = herd.x + 60;
  w.p.z = herd.z + 60;
  const left = live.goats.length;
  w.advance(GOAT_RESPAWN_SECONDS + 2);
  assert.ok(live.goats.length > left, 'taken goats respawn over time');
});

function GOAT_TAKE_WAIT() {
  return 1.6;
}

test('meat: throw lands, idle predator goes to eat and holds ~20s, then resumes', () => {
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.p.x = herd.x + 10;
  w.p.z = herd.z + 10;
  w.p.safe = false;
  w.h.goatMeat = 1;
  w.h.goatMeatAt = w.world.t;
  w.advance(0.1);
  const dino = w.world.dinosaurs.arrive(0, 'dilophosaurus', w.world.t);
  dino.x = w.p.x - 30;
  dino.z = w.p.z;
  dino.start = w.world.t - 10;
  dino.route = [{ x: dino.x, z: dino.z }, { x: dino.x - 10, z: dino.z }, { x: dino.x - 10, z: dino.z + 10 }];
  w.world.dinosaurs.visits.clear();
  w.world.dinosaurs.visits.set('test', dino);
  // Throw west, toward the dino but away from the miner.
  w.world.action(w.p, { act: 'throwMeat', x: w.p.x - 16, z: w.p.z });
  assert.equal(w.h.goatMeat, 0);
  w.advance(1.2);
  assert.ok(dino.meatBait, 'idle predator lured reliably');
  let ate = false;
  for (let i = 0; i < 240 && !ate; i++) {
    w.advance(0.1);
    if (dino.meatBait?.eating) ate = true;
  }
  assert.ok(ate, 'predator reaches the meat');
  const view = w.world.dinosaurs.view(w.p, w.world.t).find((d) => d.id === dino.id);
  assert.equal(view?.meat, 'eating');
  w.advance(MEAT_FEED_SECONDS - 3);
  assert.ok(dino.meatBait?.eating, 'still feeding before ~20s');
  w.advance(5);
  assert.equal(dino.meatBait, null, 'done feeding after ~20s');
});

test('meat: pursuing predator usually breaks off (80%), sometimes not', () => {
  for (const [roll, expectLured] of [[0.5, true], [0.95, false]]) {
    const w = makeWorld();
    const herd = herdAwayFromCamp();
    w.p.x = herd.x + 10;
    w.p.z = herd.z + 10;
    w.p.safe = false;
    w.h.goatMeat = 1;
    w.h.goatMeatAt = w.world.t;
    w.advance(0.1);
    const dino = w.world.dinosaurs.arrive(0, 'allosaurus', w.world.t);
    w.world.dinosaurs.visits.clear();
    w.world.dinosaurs.visits.set('test', dino);
    dino.x = w.p.x + 9;
    dino.z = w.p.z;
    dino.start = w.world.t - 10;
    dino.target = w.p;
    dino.mode = 'chase';
    dino.deadline = w.world.t + 60;
    w.world.action(w.p, { act: 'throwMeat', x: w.p.x - 16, z: w.p.z });
    w.world.goats.meat.at(-1)._testRoll = roll; // server-side only; clients cannot set the roll
    w.advance(1.2);
    if (expectLured) {
      assert.equal(dino.target, null, 'roll ' + roll + ' breaks pursuit');
      assert.ok(dino.meatBait);
    } else {
      assert.equal(dino.meatBait, undefined, 'roll ' + roll + ' keeps chasing');
    }
  }
});

test('meat: seep guard leaves its leash for meat beyond the rock pull, rocks unchanged', () => {
  assert.ok(MEAT_GUARD_MAX_PULL > ROCK_GUARD_MAX_PULL);
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.p.x = herd.x + 10;
  w.p.z = herd.z + 10;
  w.p.safe = false;
  w.h.goatMeat = 1;
  w.h.goatMeatAt = w.world.t;
  w.advance(0.1);
  const guard = w.world.dinosaurs.arrive(1, 'allosaurus', w.world.t);
  w.world.dinosaurs.visits.clear();
  w.world.dinosaurs.visits.set('seep-test', guard);
  guard.guard = true;
  guard.route = [{ x: w.p.x + 20, z: w.p.z + 30 }, { x: w.p.x + 30, z: w.p.z + 30 }];
  guard.x = w.p.x + 20;
  guard.z = w.p.z + 30;
  guard.start = w.world.t - 10;
  // Meat lands ~50 m from the guard post: beyond rock leash (34) but within meat pull (72).
  const land = { x: w.p.x - 5, z: w.p.z - 8 };
  assert.ok(distance(guard.route[0], land) > ROCK_GUARD_MAX_PULL);
  w.world.action(w.p, { act: 'throwMeat', x: land.x, z: land.z });
  w.advance(1.2);
  assert.ok(guard.meatBait, 'guard lured by meat');
  // The miner slips away from the landing spot so the guard is not distracted by them.
  w.p.x -= 40;
  w.p.z -= 40;
  w.p.sneaking = true;
  assert.ok(distance(guard.meatBait, guard.route[0]) > ROCK_GUARD_MAX_PULL, 'guard leaves rock leash');
  const post = distance(guard, guard.route[0]);
  for (let i = 0; i < 120; i++) w.advance(0.1);
  assert.ok(distance(guard, guard.route[0]) > post + 8, 'guard walked away from its post toward the meat');
});

test('meat: save/reload keeps Goat Meat count, spoils after a long while', () => {
  const clock = { v: 1_700_000_000_000 };
  const w = makeWorld(undefined, clock);
  w.h.goatMeat = 2;
  w.h.goatMeatAt = w.world.t;
  const saved = JSON.parse(JSON.stringify(w.doc));
  const w2 = makeWorld(saved, clock);
  const p2 = w2.world.players.p1 || w2.connect('p1');
  assert.equal(w2.world.profile(p2).goatMeat, 2);
  w.h.goatMeatAt = w.world.t - MEAT_SPOIL_SECONDS - 5;
  w.advance(0.1);
  assert.equal(w.h.goatMeat, 0, 'meat spoils after the spoil window');
});

test('goats: a sneaking miner can close in and take a goat (no QA freeze needed)', () => {
  assert.ok(GOAT_FLEE_SNEAK < GOAT_TAKE_RANGE, 'sneaking miners can reach take range');
  const w = makeWorld();
  w.advance(0.1);
  let tried = 0;
  let took = 0;
  for (const herd of goatHerds.filter((h) => Math.hypot(h.x, h.z) > 120)) {
    const live = w.world.goats.herds.find((h) => h.id === herd.id);
    const g = live.goats[0];
    if (!g) continue;
    // Start 12 m away on a side with a clear straight path to the goat.
    let start = null;
    for (let k = 0; k < 16 && !start; k++) {
      const a = (k * Math.PI) / 8;
      const c = { x: g.x + Math.sin(a) * 12, z: g.z + Math.cos(a) * 12 };
      let clear = true;
      for (let s = 0; s <= 12 && clear; s += 0.5) {
        const u = s / 12;
        if (blocked(c.x + (g.x - c.x) * u, c.z + (g.z - c.z) * u, false, 0)) clear = false;
      }
      if (clear) start = c;
    }
    if (!start) continue;
    tried++;
    w.p.x = start.x;
    w.p.z = start.z;
    w.p.safe = false;
    w.p.vx = w.p.vz = 0;
    w.h.goatMeat = 0;
    for (let i = 0; i < 500; i++) {
      const dx = g.x - w.p.x, dz = g.z - w.p.z, d = Math.hypot(dx, dz) || 1;
      w.world.action(w.p, { act: 'move', x: dx / d, z: dz / d, yaw: Math.atan2(dx, dz), sneak: true });
      w.world.dinosaurs.visits.clear();
      w.p.hp = 100;
      w.advance(0.05);
      if (!live.goats.includes(g)) break;
      if (Math.hypot(g.x - w.p.x, g.z - w.p.z) <= GOAT_TAKE_RANGE) {
        w.world.action(w.p, { act: 'takeGoat' });
        break;
      }
    }
    if (w.h.goatMeat > 0) took++;
    if (tried >= 5) break;
  }
  assert.ok(tried >= 3, 'enough approachable herds, tried ' + tried);
  assert.ok(took >= tried - 1, 'sneaking reaches goats, took ' + took + ' of ' + tried);
});

test('meat: a seep guard that took meat ignores further meat for a cooldown', () => {
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.p.x = herd.x + 10;
  w.p.z = herd.z + 10;
  w.p.safe = false;
  w.h.goatMeat = 2;
  w.h.goatMeatAt = w.world.t;
  w.advance(0.1);
  const guard = w.world.dinosaurs.arrive(1, 'allosaurus', w.world.t);
  w.world.dinosaurs.visits.clear();
  w.world.dinosaurs.visits.set('seep-test', guard);
  guard.guard = true;
  guard.route = [{ x: w.p.x + 10, z: w.p.z + 14 }, { x: w.p.x + 16, z: w.p.z + 14 }];
  guard.x = w.p.x + 10;
  guard.z = w.p.z + 14;
  guard.start = w.world.t - 10;
  w.world.action(w.p, { act: 'throwMeat', x: w.p.x - 12, z: w.p.z - 6 });
  if (w.world.goats.meat.length) w.world.goats.meat.at(-1)._testRoll = 0; // guard may have noticed the miner
  w.advance(1.2);
  assert.ok(guard.meatBait, 'first meat lures the guard');
  w.p.x -= 40;
  w.p.z -= 40;
  w.p.sneaking = true;
  for (let i = 0; i < 400 && guard.meatBait; i++) w.advance(0.1);
  assert.equal(guard.meatBait, null, 'guard finishes the meat');
  assert.ok(guard.meatIgnoreUntil > w.world.t, 'cooldown starts');
  w.p.x = guard.x - 14;
  w.p.z = guard.z;
  w.world.action(w.p, { act: 'throwMeat', x: w.p.x - 10, z: w.p.z });
  w.advance(1.5);
  assert.ok(!guard.meatBait, 'guard ignores meat during cooldown');
  assert.ok(MEAT_GUARD_COOLDOWN >= 30);
});

test('meat: clients cannot force the pursuit roll', () => {
  const w = makeWorld();
  const herd = herdAwayFromCamp();
  w.p.x = herd.x + 10;
  w.p.z = herd.z + 10;
  w.h.goatMeat = 1;
  w.h.goatMeatAt = w.world.t;
  w.p.safe = false;
  w.advance(0.1);
  w.world.action(w.p, { act: 'throwMeat', _testRoll: 0 });
  assert.equal(w.world.goats.meat.length, 1, 'meat thrown');
  assert.equal(w.world.goats.meat.at(-1)._testRoll, undefined);
});

test('meat: G throws Goat Meat outside hunts, keeps tagging during hunts, and leaves O for Grapple Gun', () => {
  const valley = readFileSync(new URL('../client/src/valley/Valley.jsx', import.meta.url), 'utf8');
  const hud = readFileSync(new URL('../client/src/valley/GoatHud.jsx', import.meta.url), 'utf8');
  const log = readFileSync(new URL('../client/src/valley/DinoLog.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../client/src/valley/goats.css', import.meta.url), 'utf8');
  assert.doesNotMatch(valley, /KeyO: 'throwMeat'/);
  assert.match(valley, /KeyG: 'tag'/);
  const line = valley.split('\n').find((l) => l.includes("if (action === 'tag' &&") && l.includes("'throwMeat'"));
  assert.ok(line, 'contextual G binding');
  const choose = new Function('action', 's', 'me', line + '\n return action;');
  const meat = { goatMeat: { count: 1 } };
  assert.equal(choose('tag', meat, {}), 'throwMeat');
  assert.equal(choose('tag', { ...meat, hunt: 'bug' }, {}), 'tag');
  assert.equal(choose('tag', meat, { duel: true }), 'tag');
  assert.equal(choose('tag', { ...meat, clearing: true }, {}), 'tag');
  assert.equal(choose('tag', { ...meat, safe: true }, {}), 'tag');
  assert.equal(choose('tag', { goatMeat: { count: 0 } }, {}), 'tag');
  assert.match(hud, /<kbd>G<\/kbd>/);
  assert.doesNotMatch(hud, /<kbd>O<\/kbd>|press O|\(O ·/);
  assert.match(log, /Throw it \(G\)/);
  assert.match(hud, /showThrow && coarsePointer &&/);
  assert.match(css, /@media \(pointer: coarse\)/);
});
