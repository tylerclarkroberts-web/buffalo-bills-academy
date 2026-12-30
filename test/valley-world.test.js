import test from 'node:test';
import { fieldJars } from './support/field-jars.js';
import assert from 'node:assert/strict';
import { LEVEL_CAP, ROSTER } from '../server/engine/creatures.js';
import { newWorld, World } from '../server/valley/world.js';
import { capacity, conditions, available, species, materials, missing, isLegendaryTitan } from '../server/valley/catalog.js';
import { requirement } from '../server/valley/research.js';
import { blocked, clearLine, inCamp, region, distance, rocks, MAX_WADE, deepWater, waterDepth, rimDistance } from '../server/valley/land.js';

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
  const join = (id, level = 8, evo = 0, species = 'lamprima') => w.connect(id, id, { species, level, evo, bornAt: 1 });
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
  // Enter the final exposed hit without depending on the creature's patrol.
  // The actual strike and the timer still run on the simulation clock.
  function opening(wild) {
    at(p, wild.x, wild.z);
    p.partner.x = p.x;
    Object.assign(wild, { hp: 2, exposed: w.t + 5 });
    act('attack', wild.id);
    for (let i = 0; i < 60 && !wild.ready; i++) step();
    assert.ok(wild.ready && wild.owner === p.id, wild.id);
    step(16);
  }
  return { w, p, join, step, at, bug, act, deposits, opening };
}

test('new specimens roll higher levels farther from camp, with overlap and a level 13 ceiling', () => {
  const { w } = fixture();
  const bins = [[], [], []];
  for (let cycle = 0; cycle < 12; cycle++) {
    for (const wild of w.wilds) {
      wild.cycle = cycle;
      w.spawn(wild);
      const r = Math.hypot(wild.home.x, wild.home.z);
      const rank = species[wild.species].rank;
      if (isLegendaryTitan(wild.species)) {
        assert.ok(wild.level >= 25 && wild.level <= 32);
        continue;
      }
      assert.ok(wild.level >= 2 + rank && wild.level <= 13);
      if (r <= 140) assert.ok(wild.level <= 5 + rank);
      if (rank > 0) continue;
      if (r < 160) bins[0].push(wild.level);
      if (r > 340 && r < 480) bins[1].push(wild.level);
      if (r > 610) bins[2].push(wild.level);
    }
  }
  const [near, middle, far] = bins.map((levels) => {
    assert.ok(new Set(levels).size >= 3);
    return levels.reduce((a, b) => a + b, 0) / levels.length;
  });
  assert.ok(near + 2 < middle && middle + 2 < far);
});

test('a pre-meadow corner save moves inside the cliffs without banking a pack or rerolling a catch', () => {
  const { w, p, at, bug } = fixture();
  at(p, 699, -699);
  p.haul.push({ id: 'rare', level: 7 });
  for (const site of w.sites) {
    assert.ok(rimDistance(site.x, site.z) > 22 && region(site.x, site.z) === site.area);
  }
  const corner = { x: 699, z: -699 };
  w.profile(p).waypoint = { ...corner, label: 'My marker' };
  const acid = w.doc.nodes.find((n) => n.id === 'acid-7');
  Object.assign(acid, corner, { until: w.t + 90 });
  Object.assign(bug, corner, { home: corner, shiny: true });
  const saved = new World(structuredClone(w.doc), w.now, () => assert.fail('no deposit'));
  const restored = saved.players[p.id], wild = saved.wilds.find((a) => a.id === bug.id);
  for (const a of [restored, restored.partner, wild, wild.home, saved.profile(restored).waypoint]) {
    assert.ok(!blocked(a.x, a.z) && region(a.x, a.z) === 7 && rimDistance(a.x, a.z) > 22);
  }
  assert.deepEqual(restored.haul, p.haul);
  assert.equal(wild.level, bug.level);
  assert.ok(wild.shiny);
  const seep = saved.doc.nodes.find((n) => n.id === acid.id);
  assert.equal(seep.until, acid.until);
  assert.equal(region(seep.x, seep.z), 7);
  assert.ok(!blocked(seep.x, seep.z, false, 1.04));
});

test('the same wild previews a personal hunt, keeping spawn rolls and Barn arrivals separate', () => {
  const { w, p, at, join } = fixture();
  const veteran = join('veteran', 16, 1);
  const rookie = join('rookie', 1);
  for (const miner of [p, veteran, rookie]) {
    at(miner);
    w.profile(miner).tuned = true;
  }
  for (const a of w.wilds) {
    w.spawn(a);
    Object.assign(a, { x: p.x, z: p.z - 2 });
  }
  const preview = (miner) => new Map(w.snapshot(miner).wilds.map((a) => [a.id, a]));
  const low = preview(rookie), high = preview(veteran);
  for (const a of w.wilds) {
    const v = high.get(a.id), r = low.get(a.id);
    assert.equal(r.level, a.level, a.id);
    assert.equal(r.catchLevel, Math.min(a.level, 1));
    const expectedLevel = Math.max(a.level, 16 + species[a.species].rank);
    assert.equal(v.level, expectedLevel, a.id);
    assert.equal(v.catchLevel, Math.min(a.level, 16));
    assert.ok((isLegendaryTitan(a.species) ? v.maxHp === r.maxHp : v.maxHp > r.maxHp) && v.hp === v.maxHp, a.id);
    assert.equal(r.maxHp, a.maxHp);
    assert.equal(a.owner, null);
  }
});

test('no evolved level 16 or max-level partner can open a fresh lacewing in one exposed special', () => {
  const { w, bug, join, at, act, step } = fixture();
  w.doc.wilds = [bug];
  for (const [level, evo] of [[16, 1], [LEVEL_CAP, 2]]) {
    for (const { id } of ROSTER) {
      const miner = join('hunter', level, evo, id);
      w.spawn(bug);
      at(miner, bug.x, bug.z);
      bug.exposed = w.t + 3;
      act('attack', bug.id, miner);
      act('skill', bug.id, miner);
      step(6);
      assert.equal(bug.owner, miner.id, id);
      assert.ok(bug.hp < bug.maxHp && !miner.partner.skill, id);
      assert.ok(!bug.ready && bug.hp > Math.ceil(bug.maxHp * 0.22), id);
      w.leave(miner);
    }
  }
});

test('level affects wild hits on partners, never miners, and shared health only changes on contact or transfer', () => {
  const { w, p, join, bug, at, act, step } = fixture();
  const q = join('veteran', 16, 1);
  const view = (player) => w.snapshot(player).wilds.find((a) => a.id === bug.id);
  for (const player of [p, q]) at(player, bug.x, bug.z);
  const native = bug.maxHp;
  const small = view(p).maxHp, large = view(q).maxHp;
  assert.ok(large > small && small > native);
  bug.aim = { x: p.x, z: p.z, r: 4 };
  w.strike(bug, [p, q], species[bug.species]);
  assert.equal(p.hp, 86);
  assert.equal(q.hp, p.hp);
  assert.ok(q.partner.maxHp - q.partner.hp > p.partner.maxHp - p.partner.hp);
  act('attack');
  assert.equal(bug.maxHp, native);
  step(6);
  assert.equal(view(q).level, p.partner.level);
  assert.equal(view(q).hp, bug.hp);
  assert.equal(bug.maxHp, small);
  const fraction = bug.hp / small;
  act('contest', bug.id, q);
  assert.equal(bug.maxHp, small);
  w.resolve(bug, true);
  assert.equal(bug.maxHp, large);
  assert.equal(bug.hp, Math.ceil(large * fraction));
  assert.equal(view(p).level, 16);
  assert.equal(view(p).hp, view(q).hp);
  w.drop(q);
  assert.equal(bug.maxHp, native);
  assert.equal(view(p).hp, small);
});

test('a stronger thief must earn a new opening and a restart cannot stack the scaling', () => {
  const { w, p, join, bug, at, act, opening } = fixture();
  const q = join('veteran', 16, 1);
  at(q, bug.x, bug.z);
  opening(bug);
  act('contest', bug.id, q);
  assert.ok(bug.ready && bug.owner === p.id);
  w.resolve(bug, true);
  assert.equal(bug.owner, q.id);
  assert.equal(bug.ready, 0);
  assert.equal(bug.exposed, 0);
  assert.equal(bug.hp, Math.ceil(bug.maxHp * 0.45));
  const copy = (doc) => new World(structuredClone(doc), w.now, w.bank);
  const again = copy(w.doc);
  const find = (world) => world.wilds.find((a) => a.id === bug.id);
  assert.equal(find(again).hp, bug.hp);
  assert.equal(find(again).maxHp, bug.maxHp);
  // Older trips have the original 65 HP even in a veteran's live hunt.
  Object.assign(find(again), { hp: 39, maxHp: 65 });
  const migrated = find(copy(again.doc));
  assert.equal(migrated.hp, Math.ceil(bug.maxHp * 0.6));
  assert.equal(migrated.maxHp, bug.maxHp);
  assert.equal(migrated.level, bug.level);
  assert.equal(migrated.owner, q.id);
});

test('all 40 hunts are reachable in a complete day, with no spawn inside rocks or camp', () => {
  const { w, step } = fixture();
  const ids = new Set();
  for (let i = 0; i < 8; i++) {
    const sky = conditions(i * 300);
    for (const s of Object.keys(species)) if (available(s, sky)) ids.add(s);
  }
  assert.equal(ids.size, 50);
  assert.deepEqual(new Set(w.wilds.map((a) => a.species)), ids);
  for (const wild of w.wilds) {
    w.spawn(wild);
    assert.ok(!blocked(wild.x, wild.z) && !inCamp(wild), wild.id);
    const area = species[wild.species].area;
    if (area >= 4) assert.equal(region(wild.x, wild.z), area, wild.id);
  }
  step(10);
  for (const n of w.doc.nodes) {
    assert.ok(!blocked(n.x, n.z) && !inCamp(n));
    assert.equal(n.area, region(n.x, n.z), n.id);
  }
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
test('survey clearance points past the county catch, pays for one ordinary attempt and ends at the ring', () => {
  const { w, p, step, bug, act, opening, deposits } = fixture();
  const h = w.profile(p);
  const shop = fieldJars(w, p, 1);
  Object.assign(h, {
    notebook: true, countyCatch: 'first', book: ['arthropleura'], reports: [],
    tagged: [bug.species], cards: [0], notes: { [bug.species]: ['feed'] },
  });
  Object.assign(p, { safe: false, samples: [0], hp: 60 });
  step();
  assert.deepEqual(h.clearance, { jar: true, guiding: true });
  assert.equal(p.hp, 60);
  assert.equal(w.snapshot(p).jars, 2);
  step(25);
  const guide = w.snapshot(p).guide;
  assert.equal(guide.label, 'Ready to catch');
  assert.notEqual(guide.species, 'arthropleura');
  assert.equal(species[guide.species].rank, 0);
  assert.ok(guide.id && guide.firstHunt);
  const otherCommon = guide.species === 'darwinylus' ? 'hallucinochrysa' : 'darwinylus';
  w.action(p, { act: 'pin', species: otherCommon });
  assert.equal(w.snapshot(p).guide.species, otherCommon);
  w.action(p, { act: 'pin', species: '' });
  opening(bug);
  w.action(p, { act: 'capture', id: bug.id, jar: 'jar-velvet' });
  assert.equal(h.clearance.jar, true, 'a stale jar selection cannot consume the gift');
  act('capture');
  act('capture');
  assert.equal(shop.jars(p.id), 1);
  assert.equal(h.lastJar, undefined);
  assert.equal(w.snapshot(p).jars, 1);
  assert.equal(w.snapshot(p).guide.label, 'Bank catch');
  Object.assign(p, { x: 0, z: 8 });
  step(3);
  assert.equal(deposits.length, 1);
  assert.deepEqual(h.clearance, { jar: false, guiding: false });
  assert.equal(w.snapshot(p).guide, null);
});

test('the first ordinary catch marker skips claimed bugs and deep water', () => {
  const { w, p, bug } = fixture();
  const h = w.profile(p);
  Object.assign(h, {
    reports: [0, 1, 2], notebook: true, countyCatch: 'first', book: ['arthropleura'],
    tagged: [bug.species], notes: { [bug.species]: ['feed'] }, clearance: { jar: true, guiding: true },
  });
  const wet = { ...bug, x: 36, z: -151, id: 'wet' };
  assert.ok(deepWater(wet.x, wet.z, w.sky.sea));
  w.wilds.splice(0, w.wilds.length, wet, { ...bug, owner: 'other', id: 'claimed' }, { ...bug, z: -280 });
  assert.equal(w.snapshot(p).guide.id, bug.id);
});

test('an explicit store jar preserves the survey jar, even after the guided hunt ends', () => {
  const { w, p, bug, opening, act, step, join } = fixture();
  const h = w.profile(p);
  Object.assign(h, {
    reports: [], tagged: [bug.species], cards: [0], notes: { [bug.species]: ['feed'] },
  });
  Object.assign(p, { safe: false, samples: [0] });
  step();
  const shop = fieldJars(w, p, 1, 'jar-mayo');
  w.action(p, { act: 'chooseJar', kind: 'jar-mayo' });
  assert.equal(w.snapshot(p).nextJar, 'jar-mayo');
  opening(bug);
  act('capture');
  assert.equal(shop.jars(p.id), 0);
  assert.equal(p.haul.length, 1);
  Object.assign(p, { x: 0, z: 8 });
  step();
  assert.deepEqual(h.clearance, { guiding: false, jar: true });
  assert.equal(w.snapshot(p).nextJar, 'jar');
  const veteran = join('veteran');
  Object.assign(w.profile(veteran), { book: ['isotelus'], reports: [0, 1, 2] });
  join('veteran');
  assert.equal(w.profile(veteran).clearance, undefined, 'do not reopen a veteran’s tutorial');
});

test('a complete real-time hunt needs contact, an exposed opening and a timed seal before extraction', () => {
  const { w, p, act, at, step, bug, deposits } = fixture();
  const shop = fieldJars(w, p, 2);
  const h = w.profile(p);
  Object.assign(h, {
    tagged: [bug.species, 'chimerarachne', 'isotelus'],
    notes: { [bug.species]: ['feed'] },
    reports: [0, 1, 2],
    areas: [0, 1, 2],
    cards: [0, 1, 2],
  });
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
  assert.equal(shop.jars(p.id), 1, 'a mistimed attempt still uses a jar');
  for (let i = 0; i < 450 && !bug.ready; i++) step();
  assert.ok(bug.ready > 0);
  step(16);
  act('capture');
  act('capture');
  assert.equal(p.haul.length, 1);
  assert.equal(shop.jars(p.id), 0);
  assert.equal(p.haul[0].species, bug.species);
  assert.ok(!('cost' in p.haul[0]));
  assert.equal(requirement(h, p, bug.species), 'Take your first catch to camp');
  assert.equal(deposits.length, 0);
  assert.ok(bug.hidden && bug.respawn >= w.t + 180 && bug.respawn <= w.t + 360);
  Object.assign(p, { x: 0, z: 67 });
  step(5);
  assert.equal(deposits.length, 1);
  assert.equal(p.haul.length, 0);
  assert.deepEqual(h.book, [bug.species]);
  assert.equal(requirement(h, p, bug.species), '');
});
test('a jar stays in the store inventory until a real attempt, and tags never spend one', () => {
  const { w, p, opening, act, bug } = fixture();
  const shop = fieldJars(w, p, 1, 'jar-mayo');
  w.profile(p).book.push(bug.species);
  opening(bug);
  const ready = bug.ready;
  act('capture', 'another-bug');
  w.action(p, { act: 'capture', id: bug.id, jar: 'jar-velvet' });
  const x = p.x;
  p.x += 9;
  act('capture');
  p.x = x;
  bug.altitude = 2;
  act('capture');
  delete bug.altitude;
  p.haul = [{}, {}];
  act('capture');
  p.haul = [];
  assert.equal(bug.ready, ready);
  assert.equal(shop.jars(p.id), 1);
  act('tag');
  assert.ok(!p.hunt && !p.haul.length);
  assert.equal(shop.jars(p.id), 1);
});

test('a failed multi-seal attempt cannot reuse a spent jar or let a rival inherit it', () => {
  const { w, p, join, at, act, opening } = fixture();
  const other = join('b');
  const wild = w.wilds.find((v) => v.species === 'pulmonoscorpius');
  for (const miner of [p, other]) {
    Object.assign(w.profile(miner), { tier: 2, book: [wild.species] });
  }
  const shop = fieldJars(w, p, 2);
  opening(wild);
  act('capture', wild.id);
  assert.equal(wild.seals, 1);
  wild.ready = wild.window;
  act('capture', wild.id);
  assert.equal(shop.jars(p.id), 1);
  assert.equal(wild.jar, null);
  assert.equal(wild.seals, 0);
  wild.ready = wild.window - 0.8;
  act('capture', wild.id);
  assert.equal(shop.jars(p.id), 0);
  assert.equal(wild.seals, 1);
  at(other, p.x, p.z);
  act('contest', wild.id, other);
  assert.ok(wild.contest);
  w.resolve(wild, true);
  assert.equal(wild.owner, other.id);
  assert.equal(wild.seals, 0);
  assert.equal(wild.jar, null);
  wild.ready = wild.window - 0.8;
  act('capture', wild.id, other);
  assert.match(other.notice, /General Store/);
  assert.equal(wild.seals, 0);
});

test('a Velvet Bag requires an explicit choice and covers timing for just one attempt', () => {
  const { w, p, opening, act, bug } = fixture();
  const shop = fieldJars(w, p, 2, 'jar-velvet');
  w.profile(p).book.push(bug.species);
  opening(bug);
  assert.equal(w.snapshot(p).nextJar, null);
  act('capture');
  assert.equal(shop.jars(p.id), 2);
  assert.equal(p.haul.length, 0);
  w.action(p, { act: 'chooseJar', kind: 'jar-velvet' });
  assert.equal(w.snapshot(p).nextJar, 'jar-velvet');
  bug.ready = bug.window;
  act('capture');
  assert.equal(p.haul.length, 1);
  assert.equal(shop.jars(p.id), 1);
  assert.equal(w.snapshot(p).nextJar, null);
});

test('tagging releases a living bug, records it once and guides the first survey back to camp', () => {
  const { w, p, at, act, opening, bug, step, deposits } = fixture();
  const h = w.profile(p);
  // New miners start the Shaft 13 Prologue; clearing that compass restores the Inspector.
  assert.equal(w.snapshot(p).guide.label, 'Foreman Heeshee (Camp Zero)');
  w.action(p, { act: 'campaignTrack', id: null });
  assert.equal(w.snapshot(p).guide.label, 'Inspector');
  delete h.campaign.flags.compassCleared;
  opening(bug);
  act('capture');
  assert.match(p.notice, /0\/1 survey/);
  act('tag');
  act('tag');
  assert.equal(p.hunt, null);
  assert.equal(bug.owner, null);
  assert.ok(!bug.hidden && !bug.respawn && bug.hp === bug.maxHp);
  assert.deepEqual(h.tagged, [bug.species]);
  opening(bug);
  act('tag');
  assert.deepEqual(h.tagged, [bug.species]);
  assert.match(p.notice, /Already tagged/);
  for (const id of ['isotelus-0', 'darwinylus-0']) {
    opening(w.wilds.find((v) => v.id === id));
    act('tag', id);
  }
  assert.equal(h.tagged.length, 3);
  opening(bug);
  act('capture');
  assert.match(p.notice, /0\/1 survey/);
  assert.equal(w.snapshot(p).guide.label, 'Timecard');
  for (const area of [1, 0]) {
    const card = w.doc.nodes.find((n) => n.kind === 'card' && n.area === area);
    at(p, card.x, card.z);
    step();
    act('use', card.id);
    act('use', card.id);
    assert.equal(h.cards.filter((n) => n === area).length, 1, 'one discovery per timecard');
  }
  assert.equal(h.areas.length, 3);
  const sample = w.snapshot(p).guide;
  assert.equal(sample.label, 'Sample');
  at(p, sample.x, sample.z);
  step();
  act('use', sample.id);
  assert.deepEqual(p.samples, [0]);
  assert.equal(w.snapshot(p).guide.label, 'Study behavior');
  h.notes = { [bug.species]: ['strike'] };
  assert.equal(w.snapshot(p).guide.label, 'File at camp');
  assert.deepEqual(h.reports, []);
  Object.assign(p, { x: 0, z: 8 });
  step();
  assert.deepEqual(h.reports, [0]);
  assert.deepEqual(deposits, [[]], 'only supplies were deposited');
  assert.deepEqual(h.clearance, { jar: true, guiding: true }, 'one survey clears the hunter for ordinary catches');
  opening(bug);
  act('capture');
  assert.equal(p.haul.length, 1, 'cleared hunter can catch a common bug using the survey jar');
});

test('only valid pins reveal a trail, and anomaly tracking needs a tuned receiver', () => {
  const { w, p } = fixture();
  const h = w.profile(p);
  const pin = (species) => w.action(p, { act: 'pin', species });
  pin('pulmonoscorpius');
  const sign = w.snapshot(p).guide;
  assert.equal(sign.kind, 'sign');
  for (const bad of [null, [], ['isotelus'], 'missing', '__proto__', 'constructor', 'uniontick']) {
    pin(bad);
    assert.equal(h.pin, 'pulmonoscorpius');
    assert.deepEqual(w.snapshot(p).guide, sign);
  }
  h.tuned = true;
  pin('uniontick');
  assert.equal(w.snapshot(p).guide.speciesId, 'uniontick');
  pin('');
  assert.equal(h.pin, null);
  // New miners start the Shaft 13 Prologue; clearing that compass restores the Inspector.
  assert.equal(w.snapshot(p).guide.label, 'Foreman Heeshee (Camp Zero)');
  w.action(p, { act: 'campaignTrack', id: null });
  assert.equal(w.snapshot(p).guide.label, 'Inspector');
  delete h.campaign.flags.compassCleared;
});

test('an uncommon hunt needs three personal trail signs, a counterattack and two distinct seals', () => {
  const { w, p, join, at, act, opening, step, deposits } = fixture();
  const h = w.profile(p), other = join('b');
  const shop = fieldJars(w, p, 1, 'jar-shopvac');
  const wild = w.wilds.find((v) => v.species === 'pulmonoscorpius');
  const id = wild.species;
  Object.assign(h, { tier: 2, book: ['hallucinochrysa', 'isotelus', 'darwinylus'] });
  h.tagged.push(id);
  h.notes = { [id]: ['sleep'] };
  h.reports.push(species[id].area);
  w.action(p, { act: 'pin', species: id });
  opening(wild);
  act('capture', wild.id);
  assert.match(p.notice, /0\/3 trail signs/);
  assert.equal(shop.jars(p.id), 1, 'no fee before tracking is complete');
  at(p);
  step();
  assert.equal(p.hunt, null);
  const signs = new Set();
  for (let i = 1; i <= 3; i++) {
    const sign = w.snapshot(p).guide;
    assert.equal(sign.kind, 'sign');
    assert.equal(sign.speciesId, id);
    assert.ok(!blocked(sign.x, sign.z));
    signs.add(sign.id);
    act('use', sign.id);
    assert.equal(h.trails[id] || 0, i - 1, 'no remote progress');
    for (const player of [p, other]) at(player, sign.x, sign.z);
    assert.ok(w.snapshot(p).nodes.some((n) => n.id === sign.id));
    assert.ok(!w.snapshot(other).nodes.some((n) => n.id === sign.id));
    act('use', sign.id, other);
    assert.deepEqual(w.profile(other).trails, {});
    act('use', sign.id);
    act('use', sign.id);
    assert.equal(h.trails[id], i);
    assert.equal(w.snapshot(p).home.trails[id], i);
  }
  assert.equal(signs.size, 3);
  assert.equal(w.snapshot(p).guide.species, id);
  assert.equal(requirement(h, p, id), '');
  opening(wild);
  act('capture', wild.id);
  act('capture', wild.id);
  assert.equal(wild.seals, 1);
  assert.equal(shop.jars(p.id), 0);
  assert.equal(w.snapshot(p).wilds.find((v) => v.id === wild.id).jar, 'jar-shopvac');
  assert.equal(wild.ready, 0);
  assert.equal(wild.owner, p.id);
  assert.equal(p.haul.length, 0);
  const phase = wild.phase;
  for (let i = 0; i < 350 && !wild.ready; i++) step();
  assert.ok(wild.phase > phase && wild.ready, 'the partner must open a second window');
  step(16);
  act('capture', wild.id);
  act('capture', wild.id);
  assert.equal(p.haul.length, 1);
  assert.equal(p.haul[0].species, id);
  assert.equal(shop.jars(p.id), 0, 'both seals shared the last jar');
  assert.equal(wild.jar, null);
  assert.equal(requirement(h, p, id), '');
  assert.equal(h.pin, id);
  Object.assign(p, { x: 0, z: 8 });
  step(4);
  assert.equal(h.pin, null);
  assert.equal(deposits.length, 1);
  assert.deepEqual(deposits[0].map((c) => c.species), [id]);
  assert.equal(h.trails[id], 3);
  assert.ok(h.book.includes(id));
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

test('a carried partner cannot hunt or secure a pack remotely, and needs the medic after depositing at camp', () => {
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
  assert.equal(p.partner.hp, 0);
  assert.equal(deposits.length, 1);
});
test('camp upgrades need banked discoveries, supplies, five regions, three apex species and six timecards', () => {
  const { p, w, act } = fixture(),
    h = w.profile(p);
  for (const m of materials) h.stock[m] = 30;
  h.book = ['hallucinochrysa', 'isotelus'];
  act('upgrade');
  assert.equal(h.tier, 1);
  assert.match(missing(h), /Bring home 3/);
  h.book.push('darwinylus');
  act('upgrade');
  assert.equal(h.tier, 2);
  assert.equal(h.stock.wood, 26);
  assert.match(missing(h), /Bring home 7/);
  h.book.push('euphoberia', 'marrella', 'chimerarachne', 'arthropleura');
  h.areas = [0, 1, 2, 3];
  act('upgrade');
  assert.equal(h.tier, 2);
  assert.match(missing(h), /regions/);
  h.areas.push(4);
  act('upgrade');
  assert.equal(h.tier, 3);
  assert.match(missing(h), /Bring home 12/);
  h.book.push('jaekelopterus', 'anomalocaris', 'rhyniella', 'titanomyrma', 'pseudopulex');
  h.cards = [0, 1, 2, 3, 4, 5];
  act('upgrade');
  assert.equal(h.tier, 3, 'two apex species do not suffice');
  h.book.push('aegirocassis');
  h.cards.pop();
  act('upgrade');
  assert.equal(h.tier, 3, 'five timecards do not suffice');
  h.cards.push(5);
  act('upgrade');
  assert.equal(h.tier, 4);
  assert.equal(capacity(h.tier), 4);
  act('upgrade');
  assert.equal(h.tier, 4);
  assert.equal(h.stock.wood, 11);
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

test('the inspector chair needs all 33 banked bugs and remembers the ending', () => {
  const { w, p, at, act } = fixture(),
    h = w.profile(p);
  const chair = w.doc.nodes.find((n) => n.kind === 'chair');
  at(p, chair.x, chair.z);
  h.book = Object.keys(species).filter((id) => id !== 'uniontick');
  act('use', chair.id);
  assert.ok(!h.inspector);
  h.book.push('uniontick');
  act('use', chair.id);
  assert.equal(w.snapshot(p).home.inspector, true);
  assert.match(p.notice, /Report filed · 33 witnesses/);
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

test('a shallow crossing slows a sprint and deep water permits swimming and evasive bursts', () => {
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
      assert.ok(p.running && p.speed > 4.5 && p.speed < 10.5);
      waded = true;
    }
  }
  assert.ok(waded && p.z < -142 && !p.depth);
  at(p, 36, -132);
  assert.ok(deepWater(36, -151));
  for (let i = 0; i < 72; i++) north();
  assert.ok(p.depth > MAX_WADE && p.swimming && !p.running);
  assert.match(p.notice, /Swimming/);
  assert.ok(Math.abs(p.speed - (w.sky.surge > 0 ? 3 : 3.6)) < 0.01);
  const z = p.z;
  w.action(p, { act: 'dodge' });
  for (let i = 0; i < 14; i++) {
    north();
    assert.ok(p.swimming && deepWater(p.x, p.z, w.sky.sea));
  }
  assert.ok(z - p.z > 3);
  for (let i = 0; i < 155 && p.depth; i++) north();
  assert.ok(!p.depth && !p.swimming && p.z < -165);
  assert.ok(distance(p, p.partner) < 4);
});

test('removed stone arches cannot move a miner or grant supplies, including after a saved unlock', () => {
  const { w, p, at } = fixture();
  const oldIds = ['n0', 'n95', 'n190', 'n285', 'n381', 'n508', 'n635', 'n762'];
  assert.ok(!w.doc.nodes.some((n) => n.kind === 'gate' || oldIds.includes(n.id)));
  assert.equal(w.doc.nodes.find((n) => n.kind === 'chair').id, 'n380');
  assert.equal(p.partner.ability, 'Echo');
  at(p, -136, 104);
  p.haul.push({ id: 'kept', species: 'isotelus' });
  const old = structuredClone(w.doc);
  old.version = 4;
  old.nodes.unshift({ id: 'n0', kind: 'gate', area: 0, x: p.x, z: p.z });
  old.profiles[p.id].gates = [0];
  old.runs[p.id].partner.ability = 'Clear';
  const loaded = new World(old, w.now, () => assert.fail('no banking'));
  const back = loaded.connect(p.id, p.name);
  assert.equal(loaded.doc.version, 8);
  assert.equal(back.partner.ability, 'Echo');
  assert.equal(distance(back, p), 0);
  assert.equal(distance(back.partner, p.partner), 0);
  assert.deepEqual(back.haul, p.haul);
  assert.deepEqual(loaded.doc.nodes, w.doc.nodes);
  assert.ok(!('gates' in loaded.profile(back)));
  assert.ok(!loaded.snapshot(back).nodes.some((n) => n.kind === 'gate'));
  const before = structuredClone(back);
  loaded.action(back, { act: 'use', id: 'n0' });
  assert.deepEqual(back, before, 'stale shortcut input must leave the pack, miner and partner alone');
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
  assert.equal(loaded.doc.version, 8);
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
  assert.ok(!h.notebook && p.safe && !bug.owner && !p.hunt && !p.target);
  assert.equal(h.book.length, 0);
  assert.equal(p.haul.length, 0);
});

test('two miners search the remains and fight their own millipedes, with free retries until a successful return', () => {
  const { w, p, at, join, act, step, deposits } = fixture();
  const other = join('vet');
  const h = w.profile(p), veteran = w.profile(other);
  veteran.book.push('arthropleura');
  veteran.reports.push(1);
  act('use', 'inspector');
  assert.equal(h.notebook, undefined, 'cannot search from camp');
  for (const a of [p, other]) {
    at(a, -2, -75);
    act('use', 'inspector', a);
    assert.ok(w.profile(a).notebook);
    const g = a.guardian;
    assert.equal(g.species, 'arthropleura');
    assert.equal(g.specimen.scale, 140);
    assert.equal(w.snapshot(a).guide.id, g.id);
    act('use', 'inspector', a);
    assert.equal(a.guardian, g);
  }
  assert.notEqual(p.guardian.id, other.guardian.id);
  for (const a of [p, other]) {
    const rival = a === p ? other : p;
    assert.deepEqual(w.snapshot(a).wilds.filter(v => v.county).map(v => v.id), [a.guardian.id]);
    act('attack', rival.guardian.id, a);
    assert.ok(!a.target);
    act('attack', a.guardian.id, a);
  }
  for (let i = 0; i < 320 && !(p.guardian.ready && other.guardian.ready); i++) step();
  const g = p.guardian;
  assert.ok(g.ready && other.guardian.ready);
  act('contest', g.id, other);
  assert.ok(!g.contest);
  g.ready = g.window - 0.8;
  act('tag', g.id);
  assert.ok(g.ready && !h.tagged.length);
  act('capture', other.guardian.id);
  assert.equal(p.haul.length, 0);
  g.ready = g.window;
  act('capture', g.id);
  assert.equal(g.ready, 0);
  assert.equal(h.lastJar, undefined);
  for (let i = 0; i < 300 && !g.ready; i++) step();
  assert.ok(g.ready);
  for (const a of [p, other]) {
    const bug = a.guardian;
    assert.ok(bug.ready);
    bug.ready = bug.window - 0.8;
    act('capture', bug.id, a);
    act('capture', bug.id, a);
    assert.equal(a.haul.length, 1);
    assert.ok(a.haul[0].county && !a.guardian);
    assert.equal(w.snapshot(a).guide.label, 'Bank specimen');
    assert.equal(w.profile(a).countyCatch, undefined);
    at(a, 0, -65);
    a.safe = false;
  }
  step(3);
  assert.equal(deposits.length, 2);
  assert.equal(h.countyCatch, 'first');
  assert.match(requirement(h, p, 'arthropleura'), /0\/1/);
  assert.equal(w.snapshot(p).guide.label, 'Timecard', 'the deposited millipede proves the local species');
  h.reports = [0];
  assert.equal(requirement(h, p, 'arthropleura'), '');
  assert.equal(veteran.countyCatch, 'extra');
  assert.deepEqual(veteran.reports, [1]);
  assert.equal(requirement(veteran, other, 'arthropleura'), '');
  for (const a of [p, other]) {
    at(a, -2, -75);
    act('use', 'inspector', a);
    assert.equal(a.guardian, undefined);
  }
});

test('the clearing is private, including a wild already about to strike and a different miner hunting nearby', () => {
  const { w, p, at, join, act, step, bug } = fixture();
  const other = join('other');
  Object.assign(w.profile(other), { notebook: true, countyCatch: 'first' });
  at(p, -2, -75);
  at(other, -5, -75);
  Object.assign(bug, { x: -4, z: -75, aim: { x: p.x, z: p.z, r: 8 }, aggro: p.id, from: w.t - 1, at: w.t });
  act('lessons');
  step();
  assert.equal(p.hp, 100);
  assert.equal(bug.aim, null);
  assert.deepEqual(w.snapshot(p).wilds, []);
  act('attack');
  assert.ok(!p.target);
  assert.ok(w.snapshot(other).wilds.some(v => v.id === bug.id));
  act('use', 'inspector');
  assert.equal(w.snapshot(p).lesson, 'notebook');
  assert.deepEqual(w.snapshot(p).wilds.map(v => v.id), [p.guardian.id]);
  act('attack', bug.id, other);
  step(24);
  assert.equal(other.hunt, bug.id);
  assert.equal(w.snapshot(p).lesson, 'notebook');
  w.action(p, { act: 'continue', page: 'notebook', skip: true });
  act('attack', p.guardian.id);
  step(24);
  assert.equal(w.snapshot(p).lesson, undefined);
  assert.equal(p.hunt, p.guardian.id);
  assert.equal(w.profile(p).countyLessons, 3);
});

test('a private warning and seal wait for the right lesson, then resume with the full timer', () => {
  const { w, p, at, act, step } = fixture();
  at(p, -2, -75);
  act('lessons');
  act('use', 'inspector');
  const g = p.guardian;
  const resume = page => w.action(p, { act: 'continue', page });
  act('attack', g.id);
  step(5);
  assert.ok(!p.target);
  resume('notebook');
  act('attack', g.id);
  for (let i = 0; i < 80 && !w.snapshot(p).lesson; i++) step();
  assert.equal(w.snapshot(p).lesson, 'dodge');
  const warning = g.at - w.t;
  const health = [p.hp, p.partner.hp, g.hp];
  resume('notebook');
  w.action(p, { act: 'move', x: 1, z: 0, yaw: 1 });
  act('skill', g.id);
  step(160);
  assert.equal(p.x, -2);
  assert.equal(w.snapshot(p).lesson, 'dodge');
  assert.ok(Math.abs(g.at - w.t - warning) < .001);
  assert.deepEqual([p.hp, p.partner.hp, g.hp], health);
  resume('dodge');
  for (let i = 0; i < 320 && !g.ready; i++) step();
  assert.equal(w.snapshot(p).lesson, 'catch');
  const ready = g.ready;
  act('capture', g.id);
  step(180);
  assert.equal(g.ready, ready);
  resume('catch');
  step(16);
  act('capture', g.id);
  assert.ok(p.haul[0]?.county);
  at(p, 0, 0);
  p.safe = false;
  step();
  at(p, -2, -75);
  assert.ok(w.snapshot(p).wilds.length && !w.snapshot(p).clearing);
});

test('leaving a lesson releases the pause and reconnecting keeps only acknowledged progress', () => {
  const { w, p, at, join, act, step } = fixture();
  at(p, -2, -75);
  act('lessons');
  act('use', 'inspector');
  w.disconnect(p.id);
  assert.equal(w.snapshot(p).lesson, undefined);
  join(p.id);
  act('lessons');
  assert.equal(w.snapshot(p).lesson, 'notebook');
  w.action(p, { act: 'continue', page: 'notebook' });
  w.disconnect(p.id);
  join(p.id);
  act('lessons');
  step();
  assert.equal(w.snapshot(p).lesson, undefined);
  assert.equal(w.profile(p).countyLessons, 1);
});

test('a rescue loses the unbanked jar but keeps the notebook and the same personal specimen', () => {
  const { w, p, at, join, act, opening } = fixture();
  at(p, -2, -75);
  act('use', 'inspector');
  const g = p.guardian;
  opening(g);
  act('capture', g.id);
  assert.equal(p.haul.length, 1);
  w.leave(p, true);
  const back = join('a');
  assert.equal(back.haul.length, 0);
  assert.equal(w.profile(back).notebook, true);
  assert.deepEqual(back.guardian.specimen, g.specimen);
});

test('seal timing tolerates bounded client latency without accepting spoofed phases', () => {
  const { w, p, at, bug } = fixture();
  const h = w.profile(p);
  h.reports.push(0);
  fieldJars(w, p, 2);
  at(p, bug.x, bug.z + 2);
  p.hunt = bug.id;
  // Server has drifted 180 ms past the edge of a rank-0 green window, but client clicked dead-center (0.84)
  Object.assign(bug, { owner: p.id, window: 6.4, ready: 6.4 - 1.28, altitude: 0 });
  w.action(p, { act: 'capture', id: bug.id, phase: 0.84 });
  assert.equal(p.haul.length, 0, '440 ms lag exceeds tolerance and is rejected');
  // Within 240 ms lag (e.g. server at 1.24, client clicked at 1.02 which is inside green [0.475..1.205])
  Object.assign(bug, { owner: p.id, window: 6.4, ready: 6.4 - 1.24, altitude: 0, hp: 10 });
  w.action(p, { act: 'capture', id: bug.id, phase: 1.02 });
  assert.equal(p.haul.length, 1, 'bounded client lag succeeds when client clicked on green');
});

test('exposed opening at the 22% HP defense floor resets partner hit cooldown so fights do not stall', () => {
  const { w, p, at, bug } = fixture();
  at(p, bug.x, bug.z + 3);
  p.hunt = bug.id;
  p.timers.hit = w.t + 5;
  Object.assign(bug, {
    owner: p.id,
    aggro: p.id,
    hp: Math.ceil(bug.maxHp * 0.22),
    aim: { x: bug.x, z: bug.z + 3, r: 2, pounce: false },
    phase: 0,
  });
  w.strike(bug, [p], species[bug.species]);
  assert.ok(bug.exposed > w.t, 'strike opens an exposed window');
  assert.equal(p.timers.hit, 0, 'partner hit cooldown resets immediately at the 22% floor');
});
