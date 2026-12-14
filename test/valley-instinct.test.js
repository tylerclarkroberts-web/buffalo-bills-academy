import test from 'node:test';
import assert from 'node:assert/strict';
import { species } from '../server/valley/catalog.js';
import { blocked, clearLine, distance, inCamp, rocks } from '../server/valley/land.js';
import { baitFor, instinct, lureRadius, temperament, tip } from '../server/valley/instinct.js';

// The east road is open from the camp boundary to the river. Record what
// the wildlife asks the normal collision-aware walker to do in one frame.
const wild = (species, x = 100, z = 0) => ({ species, home: { x, z }, x, z });
const miner = (x, props) => ({ id: 'miner', x, z: 0, ...props });
const bait = (x, props) => ({ kind: 'bait', bait: 'pollen', x, z: 0, until: 60, ...props });
function walk(w, goal, speed, stop) {
  const d = distance(w, goal);
  if (d <= stop) return;
  const k = Math.min(speed / 20, d - stop) / d;
  w.x += k * (goal.x - w.x);
  w.z += k * (goal.z - w.z);
}
const still = () => assert.fail('unexpected movement');

test('every journal entry names the bait accepted by that species', () => {
  for (const id of Object.keys(species)) {
    assert.ok(['shy', 'territorial', 'stalker'].includes(temperament(id)), id);
    assert.ok(['pollen', 'brine', 'sap'].includes(baitFor(id)), id);
    assert.ok(tip(id).toLowerCase().includes(baitFor(id)), id);
    const w = wild(id);
    const p = miner(134, { lure: bait(111, { bait: baitFor(id) }) });
    assert.equal(instinct(w, [p], 0, walk), true, id);
    assert.equal(w.behavior, 'lured', id);
    assert.ok(w.x > 100, id);
  }
});

test('a shy beetle notices a walk, ignores a sneak and flees a sprint', () => {
  const w = wild('darwinylus');
  assert.equal(instinct(w, [miner(108, { sneaking: true })], 1, still), null);
  assert.equal(instinct(w, [miner(108)], 2, still), true);
  assert.equal(w.behavior, 'alert');
  assert.equal(instinct(w, [miner(114)], 3, still), null);
  assert.equal(instinct(w, [miner(114, { running: true })], 4, walk), true);
  assert.equal(w.behavior, 'flee');
  assert.ok(w.x < 100);
  assert.equal(w.aggro, null);
});

test('a nearer quiet observer cannot mask a runner approaching from behind', () => {
  const quiet = miner(98, { id: 'quiet', sneaking: true });
  const runner = miner(113, { running: true });
  for (const miners of [
    [quiet, runner],
    [runner, quiet],
  ]) {
    const w = wild('darwinylus');
    assert.equal(instinct(w, miners, 1, walk), true);
    assert.equal(w.behavior, 'flee');
    assert.ok(w.x < 100);
  }
});

test('the boot keeps its short route and familiar close-range first hunt', () => {
  const w = { ...wild('hallucinochrysa'), boot: true };
  const p = miner(108, { running: true, lure: bait(104) });
  assert.equal(instinct(w, [p], 1, still), null);
  p.x = 105;
  assert.equal(instinct(w, [p], 2, still), p);
});

test('a territorial guard responds to the nest, not the end of its patrol', () => {
  const w = wild('arthropleura');
  w.x = 115;
  assert.equal(instinct(w, [miner(118)], 0, still), null);
  assert.equal(instinct(w, [miner(110)], 1, walk), true);
  assert.equal(w.behavior, 'defend');
  assert.ok(w.x < 115);
  const intruder = miner(110, { running: true });
  assert.equal(instinct(w, [intruder], 2, still), intruder);
  const quiet = miner(105, { sneaking: true });
  assert.equal(instinct(w, [quiet], 3, walk), true);
  assert.equal(w.behavior, 'defend');
  quiet.x = 102;
  assert.equal(instinct(w, [quiet], 4, still), quiet);
});

test('a stalker must shadow one visible miner before handing off to combat', () => {
  const w = wild('chimerarachne'),
    p = miner(112);
  assert.equal(instinct(w, [p], 1, walk), true);
  assert.equal(w.behavior, 'stalk');
  assert.ok(w.x > 100);
  p.sneaking = true;
  assert.equal(instinct(w, [p], 2, still), null);
  p.sneaking = false;
  assert.equal(instinct(w, [p], 3.5, walk), true);
  const next = miner(111, { id: 'other' });
  assert.equal(instinct(w, [next], 5.8, walk), true);
  assert.equal(w.behavior, 'stalk');
  assert.equal(instinct(w, [next], 7.8, still), true);
  assert.equal(w.behavior, 'alert');
  assert.equal(instinct(w, [next], 8.1, still), next);
  assert.ok(!w.aim && !w.owner && !w.aggro);
});

test('bait interrupts a stalk but cannot cancel aggression, windup or a claim', () => {
  const w = wild('chimerarachne'),
    p = miner(112);
  instinct(w, [p], 0, walk);
  p.lure = bait(90, { bait: 'sap', until: 2 });
  assert.equal(instinct(w, [p], 1, walk), true);
  assert.equal(w.behavior, 'lured');
  assert.equal(instinct(w, [p], 2.5, walk), true);
  assert.equal(w.behavior, 'stalk');
  p.lure.until = 60;
  w.aggro = p.id;
  assert.equal(instinct(w, [p], 3, still), p);
  assert.equal(w.aggro, p.id);
  for (const state of [{ owner: 'owner' }, { contest: { id: 'rival' } }, { aim: { x: 112, z: 0 } }]) {
    const engaged = { ...w, ...state };
    const before = structuredClone(engaged);
    assert.equal(instinct(engaged, [p], 4, still), null);
    assert.deepEqual(engaged, before);
  }
});

test('nearest compatible fresh bait wins and feeding stops at the bait', () => {
  const w = wild('darwinylus');
  const lures = [
    bait(101, { bait: 'sap' }),
    bait(102, { kind: 'wood' }),
    bait(103, { until: 5 }),
    bait(114),
    bait(93),
    bait(109),
  ];
  const players = lures.map((lure, i) => miner(137, { id: String(i), lure }));
  assert.equal(instinct(w, players, 5, walk), true);
  assert.equal(w.behavior, 'lured');
  assert.ok(w.x < 100);
  w.x = 94;
  assert.equal(instinct(w, players, 6, still), true);
  assert.equal(w.behavior, 'feed');
  assert.equal(instinct(w, players, 60, still), null);
  assert.equal(w.behavior, null);
  w.x = 100;
  assert.equal(instinct(w, [miner(137, { lure: bait(101 + lureRadius) })], 0, still), null);
  w.x = 120;
  assert.equal(instinct(w, [miner(137, { lure: bait(133) })], 0, still), null);
});

test('visible bait and miners cannot draw an animal into or across camp', () => {
  const w = wild('darwinylus', 72);
  assert.equal(instinct(w, [miner(112, { lure: bait(67) })], 1, still), null);
  const across = wild('chimerarachne', 67.9, 8);
  const p = miner(67.9, { z: -8, lure: bait(67.9, { z: -8, bait: 'sap' }) });
  assert.ok(!inCamp(p) && !inCamp(across) && clearLine(p, across));
  assert.equal(instinct(across, [p], 0, still), null);
  w.x = 68.05;
  for (let i = 0; i < 20; i++) {
    instinct(w, [miner(74, { running: true })], i / 20, walk);
    assert.ok(!inCamp(w));
  }
});

test('terrain blocks both noisy miners and nearby bait', () => {
  const rock = rocks.find(({ x, z }) => Math.hypot(x, z) > 90 && !blocked(x - 5, z) && !blocked(x + 5, z));
  const w = wild('chimerarachne', rock.x - 5, rock.z);
  const p = miner(rock.x + 5, { z: rock.z, running: true, lure: bait(rock.x + 5, { bait: 'sap', z: rock.z }) });
  assert.ok(!clearLine(w, p));
  assert.equal(instinct(w, [p], 0, still), null);
});
