import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, World } from '../server/valley/world.js';

function contested() {
  let now = 2400e6 + 1200000;
  const w = new World(
    newWorld(now),
    () => now,
    () => assert.fail('No deposits in the field')
  );
  const join = (id) => w.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const owner = join('owner'),
    rival = join('rival');
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      now += 50;
      w.step();
    }
  };
  step();
  const bug = w.wilds.find((v) => v.boot);
  for (const p of [owner, rival]) {
    Object.assign(p, { x: bug.x + (p === owner ? 0 : 6), z: bug.z, safe: false });
    Object.assign(p.partner, { x: p.x + 1, z: p.z });
  }
  const act = (player, act) => w.action(player, { act, id: bug.id });
  act(owner, 'attack');
  step(7);
  act(rival, 'contest');
  assert.equal(bug.owner, owner.id);
  assert.equal(bug.contest.id, rival.id);
  // Hold the partners apart and schedule the wild strike independently.
  act(owner, 'recall');
  act(rival, 'recall');
  bug.cooldown = w.t + 60;
  rival.haul.push({ species: 'isotelus', id: 'earlier' });
  return { w, owner, rival, bug, join, act, step };
}

function released(w, bug, rival) {
  assert.equal(bug.owner, null);
  assert.equal(bug.contest, null);
  assert.equal(bug.hp, bug.maxHp);
  assert.equal(bug.seals, 0);
  assert.equal(rival.hunt, null);
  assert.equal(rival.target, null);
  assert.deepEqual(
    rival.haul.map((c) => c.id),
    ['earlier']
  );
  assert.ok(!w.profile(rival).seen.includes(bug.species));
  assert.match(rival.notice, /unclaimed/i);
}

test('a fatal wild strike or poison never wins a claim for the rival, even during the warning', () => {
  for (const live of [false, true]) {
    for (const poison of [false, true]) {
      const { w, owner, rival, bug, step } = contested();
      if (live) step(62);
      const start = bug.contest.start;
      owner.hp = 1;
      if (poison) {
        owner.poison = w.t + 2;
        step(20 - (w.frame % 20));
      } else {
        bug.aim = { x: owner.x, z: owner.z, r: 2.6 };
        bug.from = w.t - 1;
        bug.at = w.t;
        step();
      }
      assert.equal(w.t >= start, live);
      assert.ok(owner.partner.hp > 0);
      assert.equal(w.players[owner.id], undefined);
      assert.equal(w.doc.rescues[owner.id].cause, poison ? 'venom' : 'bug');
      assert.equal(w.doc.rescues[owner.id].id, owner.run);
      released(w, bug, rival);
    }
  }
});

test('a connection timeout releases the disputed bug but a quick reconnect keeps the defense live', () => {
  const { w, owner, rival, bug, step, join } = contested();
  owner.haul.push({ species: 'darwinylus', id: 'packed' });
  w.disconnect(owner.id);
  step(100);
  assert.equal(join(owner.id).hunt, bug.id);
  assert.equal(bug.contest.id, rival.id);
  w.disconnect(owner.id);
  step(399);
  assert.equal(bug.owner, owner.id);
  step(2);
  released(w, bug, rival);
  const back = join(owner.id);
  assert.equal(back.hunt, null);
  assert.equal(back.haul[0].id, 'packed');
});

test('a real partner win awards a claim but never bypasses the new hunter’s survey requirements', () => {
  const { owner, rival, bug, act, step } = contested();
  rival.haul = [];
  owner.partner.hp = 1;
  act(rival, 'attack');
  step(95);
  assert.equal(owner.partner.hp, 0);
  assert.equal(bug.owner, rival.id);
  Object.assign(bug, { ready: 4, window: 4.8 });
  act(rival, 'capture');
  assert.match(rival.notice, /0\/1 survey/);
  assert.deepEqual(rival.haul, []);
  act(rival, 'tag');
  assert.equal(bug.owner, null);
  assert.equal(rival.hunt, null);
});

test('a private lead survives a busy marsh and explicit surveys skip claimed bugs', () => {
  const { w, bug, owner, join } = contested();
  const spare = w.wilds.find((v) => v.species === bug.species && !v.boot);
  w.doc.wilds = [bug, spare];
  const fresh = join('fresh');
  // New miners start the Shaft 13 Prologue; clearing that compass restores the Inspector.
  assert.equal(w.snapshot(fresh).guide.label, 'Foreman Heeshee (Camp Zero)');
  w.action(fresh, { act: 'campaignTrack', id: null });
  assert.equal(w.snapshot(fresh).guide.label, 'Inspector');
  delete w.profile(fresh).campaign.flags.compassCleared;
  w.action(fresh, { act: 'survey', area: 0 });
  assert.deepEqual(w.snapshot(fresh).guide, { x: spare.x, z: spare.z, label: 'Tag a local', species: spare.species });
  spare.owner = 'another';
  const waiting = join('waiting');
  // New miners start the Shaft 13 Prologue; clearing that compass restores the Inspector.
  assert.equal(w.snapshot(waiting).guide.label, 'Foreman Heeshee (Camp Zero)');
  w.action(waiting, { act: 'campaignTrack', id: null });
  assert.equal(w.snapshot(waiting).guide.label, 'Inspector');
  delete w.profile(waiting).campaign.flags.compassCleared;
  w.action(waiting, { act: 'survey', area: 0 });
  assert.equal(w.snapshot(waiting).guide.label, 'Timecard', 'switch to a survey task when every target is busy');
  w.leave(owner, true);
  assert.equal(w.snapshot(waiting).guide.label, 'Tag a local');
  assert.match(join('later').notice, /63 million years earlier.*portal goes both ways.*county lamp/i);
});
