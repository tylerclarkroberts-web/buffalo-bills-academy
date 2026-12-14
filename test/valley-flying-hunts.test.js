import test from 'node:test';
import { fieldJars } from './support/field-jars.js';
import assert from 'node:assert/strict';
import { newWorld, World } from '../server/valley/world.js';
import { flightProfile, patrol, wildFlight, beforeFlight } from '../server/valley/flight.js';
import { blocked, deepWater, inCamp, distance } from '../server/valley/land.js';
import { species } from '../server/valley/catalog.js';
import { price, recipes } from '../server/valley/research.js';

test('the six winged species patrol on curved paths and vary their height in the air', () => {
  const fliers = Object.keys(species).filter(flightProfile);
  assert.equal(fliers.length, 6);
  assert.ok(!flightProfile('hallucinochrysa'));
  for (const id of fliers) {
    const profile = flightProfile(id);
    const w = {
      species: id,
      x: 100,
      z: 0,
      home: { x: 100, z: 0 },
      dest: { x: 121, z: 0 },
      yaw: 0,
      altitude: profile.cruise,
      wanderAt: 20,
    };
    let bank = 0,
      low = Infinity,
      high = 0;
    for (let i = 0; i < 60; i++) {
      const before = beforeFlight(w);
      patrol(w, i / 20, 0.05, profile, false);
      wildFlight(w, i / 20, 0.05, before, profile);
      low = Math.min(low, w.altitude);
      high = Math.max(high, w.altitude);
      bank = Math.max(bank, Math.abs(w.bank));
      assert.ok(!inCamp(w) && !blocked(w.x, w.z, true));
      assert.ok(Number.isFinite(w.climb) && Math.abs(w.climb) <= 3.9);
    }
    assert.ok(low > 0.8 && high - low > 0.25 && bank > 0.15 && distance(w, w.home) > 5, id);
  }
});

test('a winged patrol crosses a deep channel without changing the miner’s wading limit', () => {
  const profile = flightProfile('titanomyrma');
  const w = {
    x: -400,
    z: 168,
    yaw: Math.PI,
    home: { x: -400, z: 168 },
    dest: { x: -400, z: 186 },
    altitude: 3.9,
    wanderAt: 200,
  };
  let overWater = 0;
  for (let i = 0; i < 55; i++) {
    const before = beforeFlight(w);
    patrol(w, i / 20, 0.05, profile, false);
    wildFlight(w, i / 20, 0.05, before, profile);
    if (deepWater(w.x, w.z)) {
      assert.ok(blocked(w.x, w.z) && !blocked(w.x, w.z, true) && w.altitude > 1);
      overWater++;
    }
  }
  assert.ok(overWater > 15 && w.z > 182 && !blocked(w.x, w.z));
});

function encounter(partner, id = 'darwinylus-0') {
  let now = 1216000;
  const world = new World(
    newWorld(now),
    () => now,
    () => assert.fail('Nothing should bank in the field')
  );
  const join = () => world.connect('miner', 'Scout', { species: partner, level: 8, bornAt: 1 });
  const p = join();
  const bug = world.wilds.find((w) => w.id === id);
  world.doc.wilds = [bug];
  world.spawn(bug);
  // Put the partner directly below a cruising beetle, away from a natural feeding or sleep phase.
  Object.assign(bug, {
    x: 110,
    z: 0,
    home: { x: 110, z: 0 },
    altitude: bug.species === 'darwinylus' ? 4 : 0,
    rhythm: 0,
  });
  Object.assign(p, { x: 100, z: 0, safe: false, yaw: Math.PI / 2 });
  Object.assign(p.partner, { x: bug.x, z: bug.z });
  const act = (act, data) => world.action(p, { act, id: bug.id, ...data });
  function step(n = 1) {
    for (let i = 0; i < n; i++) {
      now += 50;
      world.step();
    }
  }
  return { world, p, bug, join, act, step };
}

test('a grounded partner has to wait for the dive, then the miner can tag or seal the grounded beetle', () => {
  for (const finish of ['tag', 'capture']) {
    const { world, p, bug, act, step } = encounter('lamprima');
    const h = world.profile(p);
    if (finish === 'capture') {
      fieldJars(world, p, 1);
      h.book.push('isotelus');
      h.charge = price(h, bug.species);
    }
    act('attack', { altitude: 0 });
    step(6); // Long enough for a normal ground strike to have connected.
    assert.equal(p.target, bug.id);
    assert.ok(bug.altitude > 2);
    assert.equal(bug.hp, bug.maxHp);
    assert.equal(bug.owner, null);
    let warned = false;
    for (let i = 0; i < 300 && !bug.ready; i++) {
      if (p.x < 105) act('move', { x: 1, z: 0, yaw: Math.PI / 2 });
      if (bug.aim && bug.wind > 0 && !bug.owner) warned = true;
      if (p.hunt && !p.timers.skill) act('skill');
      step();
    }
    assert.ok(warned, 'the dive was telegraphed before ground contact');
    assert.equal(bug.owner, p.id);
    assert.ok(bug.ready > 0);
    step(16);
    assert.ok(bug.altitude < 0.1);
    act(finish);
    assert.ok(!p.hunt);
    assert.deepEqual(
      p.haul.map((c) => c.species),
      finish === 'capture' ? [bug.species] : []
    );
    assert.equal(h.tagged.includes(bug.species), finish === 'tag');
  }
});

test('a flying partner climbs and makes actual contact while the target is still aloft', () => {
  const { world, p, bug, act, step } = encounter('pyrops');
  act('attack');
  for (let i = 0; i < 80 && !bug.owner; i++) step();
  assert.equal(bug.owner, p.id);
  assert.ok(bug.hp < bug.maxHp);
  const view = world.snapshot(p);
  assert.ok(view.wilds[0].altitude > 2);
  assert.ok(view.players[0].partner.altitude > 1);
});

test('pollen draws a flying beetle down after reconnecting without awarding a claim', () => {
  const { world, p, bug, join, act, step } = encounter('lamprima');
  for (const item of recipes.pollen) p.items[item] = 1;
  act('bait', { kind: 'pollen' });
  step(2);
  world.disconnect(p.id);
  assert.equal(join(), p);
  assert.ok(world.snapshot(p).wilds[0].altitude > 0);
  for (let i = 0; i < 150 && (bug.altitude > 0.1 || bug.behavior !== 'feed'); i++) step();
  assert.equal(bug.behavior, 'feed');
  assert.ok(Math.hypot(p.lure.x - bug.x, p.lure.z - bug.z) <= 1.5);
  assert.ok(bug.altitude <= 0.1);
  assert.equal(bug.owner, null);
  assert.ok(!p.hunt);
});

test('old saves acquire one shared flight path without resetting a live encounter', () => {
  const { world, p, bug, step } = encounter('lamprima');
  const q = world.connect('rival', 'Dale', { species: 'pyrops', level: 7, bornAt: 2 });
  Object.assign(q, { x: p.x, z: p.z, safe: false });
  delete bug.altitude;
  delete bug.bank;
  delete bug.climb;
  for (const item of recipes.pollen) p.items[item] = 1;
  world.action(p, { act: 'bait', kind: 'pollen' });
  step(1);
  const seenBy = (miner) => world.snapshot(miner).wilds.find((a) => a.id === bug.id);
  assert.ok(Number.isFinite(seenBy(p).altitude) && seenBy(p).altitude > 0);
  assert.equal(bug.behavior, 'lured');
  step(5);
  const { altitude, bank, climb } = seenBy(p);
  assert.ok([altitude, bank, climb].every(Number.isFinite));
  assert.equal(seenBy(q).altitude, altitude);
  assert.equal(seenBy(q).bank, bank);
  assert.equal(seenBy(q).climb, climb);
});

test('an uphill flying partner closes the remaining gap to reach a ground target', () => {
  const { p, bug, act, step } = encounter('pyrops', 'hallucinochrysa-1');
  // At normal melee spacing the 1.51 m drop plus the hovering partner's altitude puts contact out of reach.
  const edge = { x: 508, z: -600 };
  const slope = { x: edge.x - 1.95 / Math.SQRT2, z: edge.z - 1.95 / Math.SQRT2 };
  Object.assign(p, edge);
  Object.assign(p.partner, edge, { altitude: 1.2 });
  Object.assign(bug, slope, { home: slope });
  act('attack');
  for (let i = 0; i < 60 && !bug.owner; i++) step();
  assert.equal(bug.owner, p.id);
  assert.ok(bug.hp < bug.maxHp);
});
