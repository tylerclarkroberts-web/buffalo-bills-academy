import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, World } from '../server/valley/world.js';
import { capacity, conditions, available, species, materials, missing } from '../server/valley/catalog.js';
import { blocked, clearLine, inCamp, distance, rocks, MAX_WADE, deepWater, waterDepth } from '../server/valley/land.js';

function fixture() {
  let now = 2400 * 1e6 + 1200000;
  const deposits = [];
  const w = new World(
    newWorld(now),
    () => now,
    (p) => {
      deposits.push(structuredClone(p.haul));
      return 'OK';
    }
  );
  const join = (id) => w.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join('a');
  function step(count = 1) {
    for (let i = 0; i < count; i++) {
      now += 50;
      w.step();
    }
  }
  step();
  const bug = w.wilds.find((a) => a.boot);
  function at(p, x = 0, z = -80) {
    Object.assign(p, { x, z, safe: inCamp({ x, z }) });
    Object.assign(p.partner, { x: x + 1, z });
  }
  function act(act, id = bug.id, player = p) {
    w.action(player, { act, id });
  }
  return { w, p, join, step, at, bug, act, deposits };
}

test('all 17 hunts are reachable in a complete day, with no spawn inside rocks or camp', () => {
  const { w, step } = fixture();
  const ids = new Set();
  for (let i = 0; i < 8; i++) {
    const sky = conditions(i * 300);
    for (const s of Object.keys(species)) if (available(s, sky)) ids.add(s);
  }
  assert.equal(ids.size, 17);
  for (const wild of w.wilds) {
    w.spawn(wild);
    assert.ok(!blocked(wild.x, wild.z) && !inCamp(wild), wild.id);
  }
  step(10);
  for (const n of w.doc.nodes) assert.ok(!blocked(n.x, n.z) && !inCamp(n));
  const rock = rocks[10];
  assert.ok(!clearLine({ x: rock.x - 4, z: rock.z }, { x: rock.x + 4, z: rock.z }));
});
test('movement is limited by server ticks, stops on stale input and cannot bypass an obstacle', () => {
  const { w, p, step } = fixture();
  for (let i = 0; i < 100; i++) w.action(p, { act: 'move', x: 0, z: 700, yaw: 0 });
  step(20);
  assert.ok(p.z < 11);
  for (let i = 0; i < 60; i++) {
    w.action(p, { act: 'move', x: 0, z: 1, yaw: 0 });
    step();
  }
  assert.ok(p.z < 16 && !blocked(p.x, p.z));
  w.action(p, { act: 'move', x: NaN, z: 0, yaw: 0 });
  step();
  assert.ok(Number.isFinite(p.x));
});
test('a complete real-time hunt needs contact, an exposed opening and a timed seal before extraction', () => {
  const { w, p, act, at, step, bug, deposits } = fixture();
  at(p, -12, -73);
  act('attack');
  assert.ok(!bug.owner);
  for (let i = 0; i < 450 && !bug.ready; i++) {
    if (p.hunt && !p.timers.skill) act('skill');
    step();
  }
  assert.ok(bug.ready > 0);
  assert.equal(bug.owner, p.id);
  act('capture');
  assert.equal(p.haul.length, 0, 'bad timing');
  for (let i = 0; i < 450 && !bug.ready; i++) step();
  assert.ok(bug.ready > 0);
  step(16);
  act('capture');
  act('capture');
  assert.equal(p.haul.length, 1);
  assert.equal(p.haul[0].species, bug.species);
  assert.equal(deposits.length, 0);
  assert.ok(bug.hidden && bug.respawn >= w.t + 180 && bug.respawn <= w.t + 360);
  Object.assign(p, { x: 0, z: 67 });
  step(5);
  assert.equal(deposits.length, 1);
  assert.equal(p.haul.length, 0);
  assert.deepEqual(w.profile(p).book, [bug.species]);
});
test('a contest has one rival, a warning, a defender timeout and a protected pack', () => {
  const { p, w, step, join, at, act, bug } = fixture();
  const q = join('b'),
    r = join('c');
  for (const a of [p, q, r]) at(a, bug.x, bug.z);
  act('attack');
  step(6);
  act('contest', bug.id, q);
  act('contest', bug.id, r);
  assert.equal(bug.contest.id, 'b');
  assert.equal(r.hunt, undefined);
  const hp = p.partner.hp;
  step(9);
  assert.equal(p.partner.hp, hp);
  p.haul = [{ species: 'isotelus' }];
  act('recall');
  act('recall', bug.id, q);
  bug.cooldown = w.t + 60;
  step(970);
  assert.ok(!bug.contest);
  assert.equal(bug.owner, p.id);
  act('contest', bug.id, r);
  assert.ok(!bug.contest);
  assert.equal(p.haul.length, 1);
});
test('a wildlife knockout releases the hunt during the warning or the live contest', () => {
  for (const elapsed of [0, 61]) {
    const { p, w, step, join, at, act, bug } = fixture();
    const q = join('b');
    at(p, bug.x, bug.z);
    at(q, bug.x + 6, bug.z);
    act('attack');
    step(7);
    act('contest', bug.id, q);
    bug.cooldown = w.t + 60;
    step(elapsed);
    assert.equal(bug.owner, p.id);
    assert.equal(bug.contest.id, q.id);
    assert.equal(w.t >= bug.contest.start, elapsed > 0);
    p.haul.push({ species: 'isotelus', id: 'earlier' });
    p.partner.hp = 1;
    bug.aim = { x: p.partner.x, z: p.partner.z, r: 2.6 };
    bug.from = w.t - 1;
    bug.at = w.t;
    w.dirty = false;
    step();
    assert.equal(p.partner.hp, 0);
    assert.equal(bug.owner, null);
    assert.equal(bug.contest, null);
    assert.equal(bug.hp, bug.maxHp);
    assert.equal(bug.ready, 0);
    assert.ok(w.dirty);
    for (const miner of [p, q]) {
      assert.equal(miner.hunt, null);
      assert.equal(miner.target, null);
    }
    assert.equal(p.haul[0].id, 'earlier');
    assert.equal(q.haul.length, 0);
    assert.ok(!w.profile(q).seen.includes(bug.species));
    step(10);
    assert.equal(bug.owner, null, 'the challenger must make fresh contact to claim it');
  }
});

test('a carried partner cannot hunt or secure a pack remotely, and recovers at camp', () => {
  const { p, at, act, bug, step, deposits } = fixture();
  at(p);
  p.partner.hp = 0;
  p.haul.push({ species: 'opabinia' });
  act('attack');
  assert.ok(!p.target && !bug.owner);
  act('exit');
  step();
  assert.equal(deposits.length, 0);
  p.z = -67;
  step();
  assert.equal(p.partner.hp, p.partner.maxHp);
  assert.equal(deposits.length, 1);
});
test('progression requires real discoveries, spendable resources, research and both apex species', () => {
  const { p, w, act } = fixture(),
    h = w.profile(p);
  for (const m of materials) h.stock[m] = 30;
  act('upgrade');
  assert.equal(h.tier, 1);
  h.book = Object.keys(species).slice(0, 12);
  act('upgrade');
  assert.equal(h.tier, 2);
  assert.equal(h.stock.wood, 26);
  assert.match(missing(h), /regions/);
  h.areas = [0, 1, 2];
  act('upgrade');
  assert.equal(h.tier, 3);
  act('upgrade');
  assert.equal(h.tier, 3);
  h.book.push('jaekelopterus', 'anomalocaris');
  h.cards = [0, 1, 2, 3];
  act('upgrade');
  assert.equal(h.tier, 4);
  assert.equal(capacity(h.tier), 4);
  act('upgrade');
  assert.equal(h.tier, 4);
});
test('disconnected players get 20 seconds of exposure, then resume outside with the original pack', () => {
  const { p, w, step, at, join } = fixture();
  at(p, 0, 80);
  p.haul.push({ species: 'isotelus' });
  w.disconnect(p.id);
  step(399);
  assert.ok(w.active(p));
  step(3);
  assert.ok(!w.active(p));
  const back = join(p.id);
  assert.equal(distance(p, back), 0);
  assert.equal(back.haul.length, 1);
  w.action(back, { act: 'evacuate' });
  assert.ok(!w.players[p.id]);
  assert.equal(w.profile(p).book.length, 0);
});

test('a restart does not refresh expired exposure or let another miner pick up a suspended pack', () => {
  const { p, w, step, at } = fixture();
  at(p, 28, 87);
  p.haul.push({ species: 'pseudopulex', id: 'carried' });
  w.disconnect(p.id);
  step(405);
  const resumed = new World(structuredClone(w.doc), w.now, () => assert.fail('no deposit in the field'));
  assert.ok(!resumed.active(resumed.players.a));
  const q = resumed.connect('b', 'Beck', { species: 'lamprima', level: 8, bornAt: 2 });
  at(q, p.x, p.z);
  resumed.step();
  assert.deepEqual(
    resumed.snapshot(q).players.map((x) => x.id),
    [q.id]
  );
  assert.deepEqual(q.haul, []);
  assert.deepEqual(resumed.connect('a', 'Ada', {}).haul, p.haul);
});

test('retreat forfeits only the claim and a second challenger cannot chain a contest', () => {
  const { p, w, step, at, join, bug, act } = fixture();
  const q = join('b'),
    r = join('c');
  for (const player of [p, q, r]) at(player, bug.x, bug.z);
  act('attack');
  step(7);
  act('contest', bug.id, q);
  assert.equal(bug.contest.id, q.id);
  const hp = bug.hp;
  p.haul.push({ id: 'earlier', species: 'isotelus' });
  at(p, 0, 88);
  step();
  assert.equal(bug.owner, q.id);
  assert.equal(bug.hp, hp);
  assert.equal(p.haul[0].id, 'earlier');
  assert.equal(q.haul.length, 0);
  assert.equal(p.hunt, null);
  assert.equal(q.target, bug.id);
  act('contest', bug.id, r);
  assert.equal(bug.contest, null);
  act('evacuate', bug.id, q);
  assert.ok(!bug.owner);
});

test('invalid commands and vanished duel targets cannot alter a trip', () => {
  const { p, w, step } = fixture();
  const before = structuredClone(p);
  for (const msg of [
    null,
    { act: 'duel', id: { toString: 1 } },
    { act: 'build', kind: '__proto__', x: 1, z: 1, yaw: 0 },
    { act: 'attack', id: [] },
    { act: 'accept', id: 'nobody' },
    { act: 'move', x: Infinity, z: 0, yaw: 0 },
  ]) {
    w.action(p, msg);
  }
  assert.deepEqual(p, before);
  step();
});

test('furniture placement charges once, rejects overlap and refunds only the placed item', () => {
  const { w, p } = fixture(),
    h = w.profile(p);
  h.stock.wood = 3;
  const piece = { act: 'build', kind: 'lamp', x: 8, z: 3, yaw: Math.PI / 2 };
  w.action(p, piece);
  w.action(p, piece);
  w.action(p, { ...piece, z: 15 });
  w.action(p, { ...piece, x: 0, z: 0 });
  assert.equal(h.stock.wood, 2);
  assert.equal(h.layout.length, 2);
  w.action(p, { act: 'remove', index: 0 });
  w.action(p, { act: 'remove', index: 1 });
  w.action(p, { act: 'remove', index: 1 });
  assert.equal(h.stock.wood, 3);
  assert.deepEqual(
    h.layout.map((o) => o.kind),
    ['tent']
  );
});

test('the inspector chair needs all 17 banked bugs and remembers the ending', () => {
  const { w, p, at, act } = fixture(),
    h = w.profile(p);
  const chair = w.doc.nodes.find((n) => n.kind === 'chair');
  at(p, chair.x, chair.z);
  h.book = Object.keys(species).slice(0, 16);
  act('use', chair.id);
  assert.ok(!h.inspector);
  h.book.push('uniontick');
  act('use', chair.id);
  assert.equal(w.snapshot(p).home.inspector, true);
  assert.match(p.notice, /Overtime denied/);
});

test('the tracker identifies real nearby creatures without revealing untuned anomalies', () => {
  const { w, p, act, at } = fixture();
  const h = w.profile(p);
  at(p, 132, -308);
  h.tier = 2;
  act('scan');
  const tracks = () => w.snapshot(p).nodes.filter((a) => a.kind === 'track');
  assert.ok(tracks().length && tracks().every((n) => n.species));
  assert.ok(!tracks().some((n) => n.species === 'uniontick'));
  assert.equal(w.sky.event, 'Eclipse flood');
  h.tuned = true;
  assert.ok(tracks().some((n) => n.species === 'uniontick'));
  assert.equal(available('secondhand', w.sky), false);
  assert.equal(available('ceratomyrmex', w.sky), false);
});

test('server accelerates the miner, caps sprint, turns with travel and brakes on released input', () => {
  const { w, p, step } = fixture();
  const move = (x, z, run) => {
    w.action(p, { act: 'move', x, z, run, yaw: 0 });
    step();
  };
  for (let i = 0; i < 10; i++) move(1, 0, false);
  assert.ok(p.speed > 4.5 && p.speed <= 4.81 && !p.running);
  assert.equal(p.heading, Math.PI / 2);
  for (let i = 0; i < 15; i++) move(100, 0, true);
  assert.ok(p.speed > 10.2 && p.speed < 10.51 && p.running);
  const {
    players: [miner],
  } = w.snapshot(p);
  assert.ok(miner.running && miner.speed === p.speed && miner.depth === 0);
  assert.ok(distance(miner, miner.partner) < 2.9, 'the partner keeps up with a sprint');
  for (let i = 0; i < 5; i++) move(0, 0, true);
  assert.equal(p.speed, 0);
  assert.ok(!p.running);
  for (let i = 0; i < 12; i++) move(1, 0, 'true');
  assert.ok(!p.running);
  step(9);
  assert.equal(p.speed, 0);
});

test('a shallow crossing slows a sprint, while deep water also stops dodges', () => {
  const { w, p, step, at } = fixture();
  w.doc.wilds = [];
  const north = () => {
    w.action(p, { act: 'move', x: 0, z: -1, run: true, yaw: 0 });
    step();
  };
  at(p, 0, -96);
  let waded = false;
  for (let i = 0; i < 255 && p.z > -143; i++) {
    north();
    if (p.depth > 0.28) {
      assert.ok(!p.running && p.speed < 4.5);
      waded = true;
    }
  }
  assert.ok(waded && p.z < -142 && !p.depth);
  at(p, 36, -132);
  assert.ok(deepWater(36, -151));
  for (let i = 0; i < 72; i++) north();
  assert.ok(p.depth > 0.64 && p.depth <= MAX_WADE);
  assert.match(p.notice, /Too deep/);
  const z = p.z;
  w.action(p, { act: 'dodge' });
  for (let i = 0; i < 14; i++) {
    north();
    assert.ok(!deepWater(p.x, p.z));
  }
  assert.ok(z - p.z < 0.25);
  for (let i = 0; i < 70; i++) {
    w.action(p, { act: 'move', x: 0, z: 1, yaw: 0 });
    step();
  }
  assert.ok(!p.depth && p.z > -132);
});

test('new coastlines relocate old field saves without a deposit or a new wild roll', () => {
  const { w, p, at, bug } = fixture();
  w.doc.version = 1;
  const aquatic = { x: 36, z: -151 };
  at(p, aquatic.x, aquatic.z);
  Object.assign(w.doc.nodes[0], aquatic);
  Object.assign(bug, aquatic);
  Object.assign(bug.home, aquatic);
  p.haul = [{ id: 'kept', species: 'isotelus' }];
  const loaded = new World(structuredClone(w.doc), w.now, () => assert.fail('no banking'));
  const recovered = loaded.players.a,
    wild = loaded.wilds.find((a) => a.id === bug.id);
  for (const pos of [recovered, recovered.partner, wild, wild.home, loaded.doc.nodes[0]]) {
    assert.ok(!blocked(pos.x, pos.z) && !inCamp(pos));
  }
  assert.equal(wild.shiny, bug.shiny);
  assert.equal(wild.cycle, bug.cycle);
  assert.deepEqual(recovered.haul, p.haul);
  assert.equal(loaded.doc.version, 2);
});

test('an inspection needs proximity, adds notes in camp and never starts or claims a hunt', () => {
  const { p, w, at, bug, act } = fixture();
  act('inspect');
  const h = w.profile(p);
  assert.equal(h.seen.length, 0);
  at(p, -11, -65);
  assert.ok(w.snapshot(p).wilds.find((v) => v.id === bug.id).inspectable);
  act('inspect');
  act('inspect');
  assert.deepEqual(h.seen, [bug.species]);
  assert.ok(h.foundBoot && p.safe && !bug.owner && !p.hunt && !p.target);
  assert.equal(h.book.length, 0);
  assert.equal(p.haul.length, 0);
});
