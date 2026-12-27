import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { newWorld, World } from '../server/valley/world.js';
import { species, isLegendaryTitan } from '../server/valley/catalog.js';
import { insideStrike } from '../server/valley/encounters.js';
import { withinReach } from '../server/valley/flight.js';
import { waterDepth, MAX_WADE, distance } from '../server/valley/land.js';
import { makeEncounters } from '../client/src/valley/encounters.js';
import { encounterSound } from '../client/src/valley/encounterAudio.js';
import { disposeTree } from '../client/src/valley/facets.js';

function hunt(id) {
  let now = 2400 * 1e6;
  const world = new World(
    newWorld(now),
    () => now,
    () => 'OK'
  );
  const bug = world.wilds.find((w) => w.species === id);
  world.spawn(bug);
  const players = [];
  function join(name) {
    const p = world.connect(name, name, { species: 'lamprima', level: 8, bornAt: 1 });
    world.profile(p).tuned = true;
    Object.assign(p, { x: 0, z: -85, hp: 500, safe: false });
    Object.assign(p.partner, { x: 1, z: -85, hp: 500 });
    players.push(p);
    return p;
  }
  const p = join('miner');
  Object.assign(bug, { x: 0, z: -80, cooldown: 0, owner: p.id, aggro: p.id });
  p.hunt = bug.id;
  function until(condition) {
    for (let i = 0; i < 120; i++) {
      now += 50;
      world.clock();
      world.stepWild(bug, players);
      if (condition()) return;
    }
    assert.fail(id + ' never reached ' + condition);
  }
  function view(viewer = p) {
    return world.snapshot(viewer).wilds.find((w) => w.id === bug.id);
  }
  return { world, bug, p, until, join, view };
}

test('every apex and anomaly telegraphs a distinct sequence, then opens for a counter', () => {
  const moves = new Set();
  for (const { id, rank } of Object.values(species)) {
    if (rank < 2) continue;
    const { world, bug, view, until } = hunt(id);
    const count = isLegendaryTitan(id) ? 3 : rank === 2 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      until(() => bug.aim);
      const start = view();
      assert.ok(start.encounter.cue, id);
      assert.ok(start.aim.move && !moves.has(start.aim.move), id);
      moves.add(start.aim.move);
      assert.ok(bug.at - bug.from >= (isLegendaryTitan(id) ? 0.55 : 0.8));
      const locked = structuredClone(start.aim);
      until(() => bug.wind >= 0.65);
      assert.deepEqual(view().aim, locked);
      until(() => !bug.aim);
      assert.equal(bug.exposed > world.t, i === count - 1, id);
    }
    world.reset(bug);
    assert.equal(bug.phase, 0);
    assert.equal(view().aim, null);
    assert.equal(bug.exposed, 0);
  }
  assert.equal(moves.size, 39);
  const ordinary = hunt('arthropleura');
  ordinary.until(() => ordinary.bug.aim);
  assert.equal(ordinary.view().encounter, undefined);
  assert.equal(ordinary.bug.aim.move, undefined);
});

test('estuary nests start in wadeable water and the ripple marks an actual ambush', () => {
  for (const id of ['jaekelopterus', 'anomalocaris']) {
    const { bug, p, until } = hunt(id);
    const depth = waterDepth(bug.home.x, bug.home.z, 0);
    assert.ok(depth > 0 && depth <= MAX_WADE);
    if (id === 'jaekelopterus') {
      until(() => bug.wind > 0.7);
      assert.ok(distance(bug, p) > 4);
      p.dodge = 0.5;
      until(() => !bug.aim);
      assert.ok(distance(bug, p) < 2.2);
      assert.equal(p.hp, 500);
      assert.ok(p.partner.hp < 500);
    }
  }
});

test('a sealed animal hits the miner harder with each counter, especially after dark', () => {
  for (const night of [false, true]) {
    const { world, bug, p } = hunt('anomalocaris');
    world.sky.night = night;
    for (const seals of [0, 1, 2]) {
      const before = p.hp;
      Object.assign(bug, { seals, aim: { x: p.x, z: p.z, r: 1 } });
      world.strike(bug, [p], species.anomalocaris);
      assert.equal(before - p.hp, 31 + seals * 4 + (night && seals ? 4 : 0));
    }
  }
});

test('a contested tidal sweep hits each participant once, including the edge, leaving bystanders alone', () => {
  const { world, bug, p, join, until } = hunt('anomalocaris');
  const rival = join('rival'),
    watcher = join('watcher');
  world.contest(rival, bug);
  until(() => bug.aim);
  const edge = bug.aim.wings[0];
  Object.assign(rival, edge);
  Object.assign(watcher, edge);
  p.x = -1.95;
  assert.ok(distance(bug.aim, rival) > bug.aim.r && insideStrike(bug.aim, rival));
  assert.ok(distance(bug.aim, p) < bug.aim.r && distance(edge, p) < bug.aim.r);
  until(() => !bug.aim);
  assert.equal(rival.hp, 469);
  assert.equal(p.hp, 469);
  assert.equal(watcher.hp, 500);
  assert.equal(bug.owner, p.id);
  assert.equal(bug.contest.id, rival.id);
  until(() => bug.aim);
  assert.equal(bug.aim.move, 'ebb');
});

test('the Titan lands where marked and its shockwave has a real safe center', () => {
  const { bug, p, until } = hunt('gigatitan');
  until(() => bug.wind > 0.5);
  assert.ok(bug.z < -80 && bug.z > -85);
  assert.ok(bug.altitude > 3);
  assert.equal(withinReach({ x: bug.x, z: bug.z }, bug, 0), false);
  until(() => !bug.aim);
  assert.equal(withinReach(p, bug, 0), true);
  assert.ok(distance(bug, p) < 0.01);
  const afterLeap = p.hp,
    partnerHp = p.partner.hp;
  p.partner.z -= 5;
  until(() => bug.aim);
  assert.ok(bug.aim.inner && !insideStrike(bug.aim, p));
  assert.ok(insideStrike(bug.aim, p.partner));
  until(() => !bug.aim);
  assert.equal(p.hp, afterLeap);
  assert.ok(p.partner.hp < partnerHp);
});

test('even point-blank horn dives and feeding currents carry past the prey', () => {
  for (const id of ['cascoplecia', 'aegirocassis']) {
    const { bug, p, until } = hunt(id);
    p.z = -80.8;
    until(() => bug.aim);
    assert.ok(insideStrike(bug.aim, { x: 0, z: -86.5 }));
    assert.ok(!insideStrike(bug.aim, { x: 4, z: -86.5 }));
    p.z = -86.5;
    p.partner.guard = 1;
    until(() => !bug.aim);
    assert.ok(p.hp < 500);
    assert.equal(p.partner.hp, 500);
  }
});

test('katydid calls carry to distant observers at night and stop on engagement or daylight', () => {
  const { world, bug, p, view } = hunt('archaboilus');
  world.reset(bug);
  p.x = 88;
  bug.rhythm = 9 - (world.t % 9);
  assert.equal(view().encounter.call, true);
  world.sky.night = false;
  assert.equal(view().encounter, undefined);
  world.sky.night = true;
  bug.aggro = p.id;
  assert.equal(view().encounter, undefined);
  bug.aggro = null;
  bug.rhythm += 3;
  assert.equal(view().encounter, undefined);
});

test('the real Second Hand rewinds to the advertised trail point, with no extra targets', () => {
  const { world, bug, p, join, view, until } = hunt('secondhand');
  const watcher = join('watcher');
  world.profile(watcher).tuned = false;
  assert.equal(view(watcher), undefined);
  bug.trail = Array.from({ length: 60 }, (_, i) => ({ x: 0, z: -80 - 0.05 * i }));
  until(() => bug.aim);
  const { returnTo } = view().aim;
  assert.ok(distance(bug, returnTo) > 1);
  p.x = 4.2;
  assert.equal(insideStrike(bug.aim, p), false);
  until(() => !bug.aim);
  assert.ok(distance(bug, returnTo) < 0.001);
  assert.equal(p.hp, 500);
  assert.equal(world.snapshot(p).wilds.filter((w) => w.species === 'secondhand').length, 1);
});

test('the Union Tick actually stops for lunch and the cue yields to sealing', () => {
  const { bug, world, view, until, p } = hunt('uniontick');
  until(() => bug.exposed > world.t);
  assert.ok(view().encounter.lunch);
  const start = world.t;
  p.z -= 3;
  until(() => world.t >= start + 3);
  assert.equal(bug.z, -80);
  assert.equal(view().behavior, 'feed');
  assert.equal(bug.aim, null);
  assert.ok(view().encounter.lunch);
  bug.ready = 1;
  assert.equal(view().encounter, undefined);
});

test('visual copies, berries, warning rings and the final jar flourish only appear on cue', () => {
  const scene = new T.Scene();
  const rings = [],
    bursts = [];
  const layer = makeEncounters(
    scene,
    () => 0,
    { ring: (...args) => rings.push(args) },
    { burst: (...args) => bursts.push(args) }
  );
  const { bug, view, p, until } = hunt('secondhand');
  until(() => bug.aim);
  const sample = view();
  const actor = { mesh: new T.Object3D(), radius: 1, sample };
  const actors = new Map([[bug.id, actor]]);
  const state = { hunt: bug.id, haul: [] };
  layer.begin(state, actors, 1, true);
  layer.draw(sample, actor, p, 1, 0.05, true, 0xff);
  assert.equal(actors.size, 1);
  assert.equal(scene.children.length, 2);
  assert.ok(scene.children.every((node) => node.visible && node.material.transparent));
  assert.ok(rings.some(([x, z, r]) => x === sample.aim.x && z === sample.aim.z && r === sample.aim.r));
  layer.begin(state, actors, 1.1, false);
  assert.ok(scene.children.every((node) => !node.visible));
  assert.equal(bursts.length, 0);
  layer.begin({ hunt: null, haul: [{ species: 'secondhand' }] }, actors, 1.2, false);
  assert.equal(bursts.length, 1);
  const tick = hunt('uniontick');
  tick.until(() => tick.bug.exposed > tick.world.t);
  layer.draw(tick.view(), actor, tick.p, 2, 0.05, true, 0xff);
  assert.equal(scene.children.filter((n) => n.visible).length, 1);
  disposeTree(scene);
});

test('snapshot audio plays once per attack or call, and answers the final seal', () => {
  const play = encounterSound(),
    sounds = [];
  const sound = (...args) => sounds.push(args);
  const state = { time: 1, wilds: [], haul: [] };
  const p = { x: 0, z: 0, yaw: 0 };
  const run = () => play(state, p, state.time, sound, sound, sound);
  for (const id of Object.keys(species).filter((id) => species[id].rank >= 2)) {
    const { until, bug, view } = hunt(id);
    for (let i = 0; i < (species[id].rank === 2 ? 2 : 1); i++) {
      until(() => bug.aim);
      state.wilds = [{ ...view(), x: 3, z: 5 }];
      const before = sounds.length;
      run();
      const after = sounds.length;
      assert.ok(after > before, id);
      run();
      assert.equal(sounds.length, after);
      until(() => !bug.aim);
    }
  }
  state.wilds = [{ species: 'archaboilus', x: 90, z: 0, encounter: { call: true } }];
  const before = sounds.length;
  run();
  assert.ok(sounds.length > before);
  const call = sounds.length;
  run();
  assert.equal(sounds.length, call);
  state.haul.push({ species: 'archaboilus' });
  run();
  assert.equal(sounds.length, call + 2);
});
