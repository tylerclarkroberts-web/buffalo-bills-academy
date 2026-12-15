import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { commandSeconds, practiceCommands, validTraining } from '../server/valley/training.js';
import { individual } from '../server/valley/expedition.js';
import { nearbyExhibits } from '../client/src/valley/displays.js';
import { makeBug, makeMiner } from '../client/src/valley/figures.js';

function camp() {
  let now = 1170000;
  const w = new World(newWorld(now), () => now);
  const join = (id, bornAt) => w.connect(id, id, { name: 'Pliers', species: 'lamprima', level: 9, bornAt });
  const p = join('Scout', 10);
  const act = (act, extra) => w.action(p, { act, ...extra });
  function step(count = 1) {
    for (let i = 0; i < count; i++) {
      now += 50;
      w.step();
    }
  }
  function practice() {
    act('train');
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      const cue = w.snapshot(p).drill;
      assert.equal(cue.done, i);
      assert.equal(cue.queue, undefined);
      seen.add(cue.act);
      step(26);
      act(cue.act, { cueAt: cue.at });
      act(cue.act, { cueAt: cue.at }); // delayed duplicate from the same visible prompt
      assert.equal(p.partner.command, cue.act);
    }
    assert.equal(p.drill, undefined);
    assert.deepEqual(seen, new Set(practiceCommands));
    assert.equal(p.partner.guard, 0);
    assert.equal(p.partner.skill, 0);
    assert.equal(p.timers.skill, undefined);
  }
  return { p, w, join, h: w.profile(p), step, act, practice };
}

test('training uses three actual signals and stays with that partner after a restart', () => {
  const { w, p, h, practice, act, join } = camp();
  practice();
  practice();
  assert.equal(w.snapshot(p).trained, 1, 'first camp cannot train higher ranks');
  h.tier = 2;
  practice();
  act('scan');
  assert.equal(p.scan - w.t, 16);
  assert.equal(p.timers.scan - w.t, 24);
  h.tier = 3;
  practice();
  assert.ok(validTraining(h));
  assert.deepEqual(h.training, { 10: 3 });
  w.leave(p);
  assert.equal(w.snapshot(join(p.id, 11)).trained, 0);
  w.leave(w.players[p.id]);
  const restored = new World(structuredClone(w.doc), w.now);
  const back = restored.connect(p.id, p.name, { species: 'lamprima', level: 10, bornAt: 10 });
  assert.equal(restored.snapshot(back).trained, 3);
  restored.action(back, { act: 'scan' });
  assert.equal(back.timers.scan - restored.t, 20);
  assert.equal(back.scan - restored.t, 16);
});

test('practice cannot bypass timing, compete with duels or issue combat commands', () => {
  const { w, p, h, act, join, step } = camp();
  for (const training of [{ 10: 2 }, { 10: -1 }, { 10: 1.5 }, { invalid: 1 }, [], 'oops']) {
    assert.ok(!validTraining({ ...h, training }));
  }
  const rival = join('Rival', 2);
  act('train');
  w.action(rival, { act: 'duel', id: p.id });
  assert.ok(!p.invite);
  assert.equal(w.snapshot(rival).drill, undefined);
  act(p.drill.act);
  assert.match(p.notice, /early/);
  act('train');
  step(28);
  act(practiceCommands.find((a) => a !== p.drill.act));
  assert.match(p.notice, /Wrong/);
  act('train');
  step(64);
  assert.equal(p.drill, undefined);
  assert.match(p.notice, /late/);
  act('train');
  act('stopTraining');
  assert.equal(p.drill, undefined);
  act('train');
  const restored = new World(structuredClone(w.doc), w.now);
  assert.equal(restored.players[p.id].drill, undefined);
  act('move', { x: 1, z: 0, yaw: 0 });
  step(5);
  assert.equal(p.drill, undefined);
  p.safe = false;
  act('train');
  assert.equal(p.drill, undefined);
  assert.equal(h.training, undefined);
});

test('dressing upgrades consume a single camp recipe and never revive a fallen partner', () => {
  for (const tier of [1, 2, 3, 4]) {
    const { p, w, h, act } = camp();
    h.tier = tier;
    Object.assign(h.stock, { resin: 2, fiber: 2 });
    act('packDressing');
    act('packDressing');
    if (tier === 1) {
      assert.equal(h.stock.resin, 2);
      assert.ok(!p.dressing);
      continue;
    }
    assert.equal(h.stock.resin, 1);
    assert.equal(h.stock.fiber, 1);
    p.safe = false;
    act('dress');
    assert.ok(p.dressing, 'cannot waste while healthy');
    Object.assign(p, { x: 0, z: 95, hp: 20, poison: w.t + 2, target: 'wild' });
    p.partner.hp = 1;
    act('dress');
    assert.equal(p.hp, 20);
    p.target = null;
    p.swimming = true;
    act('dress');
    assert.equal(p.hp, 20);
    p.swimming = false;
    const resumed = new World(structuredClone(w.doc), w.now);
    const back = resumed.players[p.id];
    resumed.action(back, { act: 'dress' });
    resumed.action(back, { act: 'dress' });
    assert.ok(!back.dressing);
    assert.equal(back.hp, tier === 2 ? 45 : 60);
    assert.equal(back.partner.hp, tier === 4 ? 26 : 1);
    assert.equal(back.poison > w.t, tier === 2);
    p.partner.hp = 0;
    act('dress');
    assert.equal(p.partner.hp, 0);
  }
});

test('display inspection works beside a tent and at a moved pen, keeping private field notes local', () => {
  const { w, p, h, join } = camp();
  const viewer = join('Rival', 2);
  const species = 'darwinylus';
  h.book.push(species);
  const specimen = { ...individual(species, 'a'), caught: 100, discoverer: p.name, area: 3 };
  h.records = { [species]: specimen };
  const plot = w.snapshot(p).plots.find(({ id }) => id === p.id);
  Object.assign(p, { x: plot.x, z: plot.z });
  const mine = nearbyExhibits(w.snapshot(p), p)[0];
  assert.equal(mine.display.specimen.caught, 100);
  assert.equal(mine.x, plot.x + 3.6);
  h.layout.push({ kind: 'pen', x: 9, z: -10, yaw: 0 });
  Object.assign(viewer, { x: plot.x + 9, z: plot.z - 10 });
  const visit = nearbyExhibits(w.snapshot(viewer), viewer)[0];
  assert.equal(visit.x, viewer.x);
  assert.equal(visit.z, viewer.z);
  assert.equal(visit.display.specimen.cm, specimen.cm);
  assert.equal(visit.display.specimen.caught, undefined);
  assert.equal(visit.display.specimen.discoverer, undefined);
  viewer.x += 13;
  assert.deepEqual(nearbyExhibits(w.snapshot(viewer), viewer), []);
});

test('command signals animate both rigs and respect reduced motion', () => {
  for (const miner of [true, false]) {
    const rig = miner ? makeMiner('demo') : makeBug({ species: 'lamprima' });
    const pose = (command, reduced = false) => {
      const partner = { hp: 100, command, commandLeft: command ? commandSeconds * 0.66 : 0 };
      rig.pose(1, 0.05, 0, miner ? { partner } : partner, reduced);
      rig.mesh.updateMatrixWorld(true);
      rig.mesh.skeleton.update();
      const a = [...rig.mesh.skeleton.boneMatrices];
      assert.ok(a.every(Number.isFinite));
      return a;
    };
    const still = pose(null, true);
    for (const cmd of [...practiceCommands, 'attack', 'scan']) {
      const idle = pose(null);
      assert.notDeepEqual(pose(cmd), idle);
      assert.deepEqual(pose(cmd, true), still);
    }
    rig.mesh.geometry.dispose();
    rig.mesh.material.dispose();
  }
});
