import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, World, home } from '../server/valley/world.js';
import { available, conditions, species } from '../server/valley/catalog.js';
import {
  balance,
  firstJar,
  price,
  requestedTag,
  censusReward,
  leadReward,
  clues,
  nextWindow,
  signsNeeded,
  surveyReward,
  requirement,
} from '../server/valley/research.js';
import { evidence, fileReports, nextSign, survey, record } from '../server/valley/fieldwork.js';
import { region, blocked, inCamp } from '../server/valley/land.js';

function fixture() {
  let time = 1020000;
  const w = new World(
    newWorld(time),
    () => time,
    () => 'Banked'
  );
  const join = () => w.connect('miner', 'Scout', { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join();
  function step(n = 1) {
    for (let i = 0; i < n; i++) {
      time += 50;
      w.step();
    }
  }
  step();
  return { w, p, h: w.profile(p), join, step };
}

test('charge counts actual field travel or battle, never camp, tiny loops, a downed partner or idle time', () => {
  const p = { x: 0, z: 95, partner: { hp: 20 }, safe: true, speed: 4, charge: 0 };
  const tick = (n, move = () => {}) => {
    for (let t = 0; t < n; t++) {
      move(t);
      survey(p);
    }
  };
  tick(60, () => p.x++);
  p.safe = false;
  tick(60, (t) => (p.x = t % 8));
  p.speed = 0;
  tick(1800);
  p.partner.hp = 0;
  p.speed = 4;
  tick(60, () => (p.x += 4));
  assert.equal(p.charge, 0);
  p.partner.hp = 20;
  tick(36, () => (p.x += 4));
  assert.equal(p.charge, 1);
  evidence(p);
  tick(4 * 36, () => (p.x -= 4));
  assert.equal(p.charge, 9);
  p.speed = 0;
  p.hunt = 'bug';
  tick(60);
  assert.equal(p.charge, 9);
  p.partner.attack = 0.2;
  tick(36);
  assert.equal(p.charge, 10);
});

test('disconnected miners earn no charge during exposure', () => {
  const { w, p, step } = fixture();
  Object.assign(p, { x: -14, z: -80, safe: false });
  p.survey = { x: 30, z: -80, seconds: 35 };
  w.disconnect(p.id);
  step(420);
  assert.equal(p.charge || 0, 0);
  assert.equal(p.survey.seconds, 35);
});

test('a region needs a real banked sample, a tag and a timecard, paid just once across trips', () => {
  const { p, h, w, join } = fixture();
  function use(player, n) {
    Object.assign(player, { x: n.x, z: n.z, safe: false });
    w.action(player, { act: 'use', id: n.id });
  }
  const card = w.doc.nodes.find((n) => n.kind === 'card' && n.area === 4);
  const wood = w.doc.nodes.filter((n) => n.kind === 'wood' && n.area === 4);
  use(p, card);
  use(p, wood[0]);
  h.tagged.push('euphoberia');
  assert.deepEqual(p.samples, [4]);
  assert.equal(p.charge, 5);
  w.leave(p, true);
  assert.deepEqual(h.samples, []);
  assert.deepEqual(h.cards, [4]);
  assert.equal(h.charge, 0);
  const second = join();
  const bank = () => {
    Object.assign(second, { x: 0, z: 0, safe: false });
    w.stepMiner(second);
  };
  bank();
  assert.equal(h.charge, 0);
  use(second, wood[1]);
  use(second, wood[1]);
  bank();
  assert.equal(h.stock.wood, 2);
  assert.deepEqual(h.reports, [4]);
  assert.equal(h.charge, surveyReward);
  use(second, wood[2]);
  bank();
  assert.equal(h.charge, surveyReward);
  evidence(second, 13);
  second.haul.push({ species: 'euphoberia', cost: 10 });
  assert.equal(balance(h, second), surveyReward + 3);
  w.leave(second, true);
  assert.equal(h.charge, surveyReward);
  assert.deepEqual(h.book, []);
});

test('a regional guide leads to a card, a real sample, a local bug and the camp line', () => {
  const { w, h, p } = fixture();
  const guide = () => w.snapshot(p).guide;
  for (const area of [5.5, -1, 8, '1', '__proto__']) w.action(p, { act: 'survey', area });
  assert.ok(h.route == null);
  w.action(p, { act: 'survey', area: 5 });
  for (const label of ['Timecard', 'Sample']) {
    const target = guide();
    assert.equal(target.label, label);
    assert.equal(region(target.x, target.z), 5);
    Object.assign(p, { x: target.x, z: target.z, safe: false });
    w.action(p, { act: 'use', id: target.id });
  }
  assert.equal(guide().species, 'mesophyletis');
  h.tagged.push(guide().species);
  assert.equal(guide().label, 'File at camp');
  Object.assign(p, { x: 0, z: 0 });
  w.stepMiner(p);
  assert.equal(h.route, null);
  assert.equal(h.charge, surveyReward + 5);
  assert.deepEqual(h.reports, [5]);
  w.action(p, { act: 'survey', area: 5 });
  assert.equal(h.route, null);
});

test('the county census advances on a live tag only and points to a different region next', () => {
  const { p, h, w } = fixture();
  assert.equal(requestedTag(h), null);
  h.book.push('darwinylus');
  const id = requestedTag(h);
  const guide = w.snapshot(p).guide;
  assert.equal(guide.speciesId, id);
  assert.equal(guide.census, true);
  const a = w.wilds.find((a) => a.species === id);
  const study = () => w.action(p, { act: 'use', id: guide.id });
  study();
  assert.equal(h.lead, undefined);
  Object.assign(p, { x: guide.x, z: guide.z, safe: false });
  a.owner = 'other';
  study();
  assert.equal(h.lead, undefined, 'a claimed lead has gone cold');
  a.owner = null;
  study();
  study();
  assert.equal(h.lead, id);
  assert.equal(w.snapshot(p).guide.species, id);
  assert.equal(p.charge, leadReward);
  const tag = () => {
    Object.assign(p, { x: a.x, z: a.z, safe: false, hunt: a.id });
    Object.assign(a, { ready: 4, window: 4.8, owner: p.id });
    w.action(p, { act: 'tag', id: a.id });
  };
  tag();
  assert.equal(p.charge, 8 + censusReward + leadReward);
  assert.notEqual(species[requestedTag(h)].area, species[id].area);
  tag();
  assert.equal(p.charge, 8 + censusReward + leadReward);
  const cycle = Array.from({ length: 13 }, (_, census) => requestedTag({ ...h, census }));
  assert.deepEqual(new Set(cycle), new Set(Object.keys(species).filter((key) => species[key].rank === 0)));
});

test('every personal trail stays in its walkable habitat and every weather window returns', () => {
  for (const a of Object.values(species)) {
    const h = { ...home(), pin: a.id };
    const positions = new Set();
    for (let i = 0; i < signsNeeded(a.id); i++) {
      const sign = nextSign(h);
      const { x, z } = sign;
      assert.ok(Object.hasOwn(clues, sign.clue));
      assert.ok(Number.isFinite(sign.yaw));
      assert.equal(region(x, z), a.area, a.id);
      assert.ok(!blocked(x, z) && !inCamp(sign));
      positions.add(x + ',' + z);
      h.trails[a.id] = i + 1;
    }
    assert.equal(nextSign(h), undefined);
    assert.equal(positions.size, signsNeeded(a.id));
    for (const t of [0, 301, 526, 530, 1210, 1872, 1873, 2399, 4801]) {
      const wait = nextWindow(a.id, conditions(t), t);
      let dt = 0;
      while (dt <= 2400 && !available(a.id, conditions(t + dt))) dt++;
      assert.equal(wait, Math.ceil(dt / 60), a.id + ' at ' + t);
    }
  }
});

// Timing model, not a human playtest. The same charge functions run at one
// sample/sec. Model 70% useful movement, a gathering stop every two minutes,
// one tracked tag every five minutes, occasional successful observations
// and three completed regional reports.
test('active first session takes roughly two hours, then ordinary jars are cheaper without a daily reset', (t) => {
  const h = home();
  const p = { x: -180, z: -190, partner: { hp: 100 }, haul: [], charge: 0 };
  const id = 'hallucinochrysa';
  let seconds = 0,
    travel = 0;
  for (; seconds < 14400 && requirement(h, p, id); seconds++) {
    p.speed = seconds % 60 < 42 ? 4 : 0;
    // Back and forth along a long survey transect.
    if (p.x >= 200) p.direction = -1;
    if (p.x <= -200) p.direction = 1;
    p.x += p.speed * (p.direction || 1);
    if (seconds % 120 === 0) evidence(p);
    if (seconds % 300 === 0) {
      const target = requestedTag(h);
      const bug = target || [id, 'isotelus', 'chimerarachne'][seconds / 300];
      const area = species[bug].area;
      if (seconds % 900 === 0) record(p, h, bug, 'feed');
      if (seconds % 900 === 300) record(p, h, bug, 'strike');
      if (!h.tagged.includes(bug)) {
        h.tagged.push(bug);
        evidence(p, 8);
      }
      if (target) {
        h.census = (h.census || 0) + 1;
        evidence(p, censusReward + leadReward);
      }
      if (h.cards.length < 3 && !h.cards.includes(area)) {
        h.cards.push(area);
        h.areas.push(area);
        p.samples = [area];
        evidence(p, 5);
        fileReports(h, p);
      }
    }
    const before = p.charge;
    survey(p);
    travel += p.charge - before;
  }
  assert.ok(travel / firstJar < 0.35);
  t.diagnostic('Travel supplied ' + Math.round((100 * travel) / firstJar) + '% of charge');
  t.diagnostic('First jar ready in ' + (seconds / 60).toFixed(1) + ' simulated minutes');
  assert.ok(seconds >= 95 * 60 && seconds <= 140 * 60);
  assert.equal(price(h, id), firstJar);
  assert.equal(requirement(h, p, id), '');
  p.haul.push({ species: id, cost: firstJar });
  assert.match(requirement(h, p, id), /Bank/);
  h.charge = balance(h, p);
  h.book.push(id);
  p.charge = 0;
  p.haul = [];
  assert.ok(h.charge < price(h, id));
  const common = price(h, id),
    rare = price(h, 'opabinia'),
    apex = price(h, 'archaboilus'),
    secret = price(h, 'uniontick');
  assert.ok(common < firstJar / 5 && rare >= 3 * common && apex >= 6 * common && secret > apex);
  p.charge = common;
  assert.equal(requirement(h, p, id), '');
});
