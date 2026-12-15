import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, World, home } from '../server/valley/world.js';
import { available, conditions, species } from '../server/valley/catalog.js';
import {
  clues,
  nextWindow,
  signsNeeded,
  sealsNeeded,
  requirement,
  reportSteps,
  surveyTrail,
  sealWidth,
} from '../server/valley/research.js';
import { fileReports, nextSign, record } from '../server/valley/fieldwork.js';
import { fieldJars } from './support/field-jars.js';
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

test('a survey needs a real sample, behavior note, tag and timecard and is filed once across trips', () => {
  const { p, h, w, join } = fixture();
  function use(player, n) {
    Object.assign(player, { x: n.x, z: n.z, safe: false });
    w.action(player, { act: 'use', id: n.id });
  }
  const card = w.doc.nodes.find((n) => n.kind === 'card' && n.area === 4);
  const wood = w.doc.nodes.filter((n) => n.kind === 'wood' && n.area === 4);
  use(p, card);
  use(p, wood[0]);
  h.book.push('darwinylus'); // A returning collector can file this survey on the original checklist.
  h.tagged.push('euphoberia');
  record(p, h, 'euphoberia', 'sleep');
  assert.deepEqual(p.samples, [4]);
  w.leave(p, true);
  assert.deepEqual(h.samples, []);
  assert.deepEqual(h.cards, [4]);
  const second = join();
  const bank = () => {
    Object.assign(second, { x: 0, z: 0, safe: false });
    w.stepMiner(second);
  };
  bank();
  use(second, wood[1]);
  use(second, wood[1]);
  bank();
  assert.equal(h.stock.wood, 2);
  assert.deepEqual(h.reports, [4]);
  use(second, wood[2]);
  bank();
  assert.deepEqual(h.reports, [4]);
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
  const trail = surveyTrail(h, 5);
  for (let i = 0; i < signsNeeded(trail); i++) {
    const target = guide();
    assert.equal(target.kind, 'sign');
    assert.equal(target.speciesId, trail);
    assert.equal(target.label, clues[target.clue]);
    Object.assign(p, { x: target.x, z: target.z });
    w.action(p, { act: 'use', id: target.id });
    w.action(p, { act: 'use', id: target.id });
    assert.equal(h.trails[trail], i + 1, 'a repeated interaction cannot skip signs');
  }
  assert.equal(guide().species, 'mesophyletis');
  h.tagged.push(guide().species);
  assert.equal(guide().label, 'Study behavior');
  record(p, h, guide().species, 'feed');
  assert.equal(guide().label, 'Study behavior');
  record(p, h, guide().species, 'sleep');
  assert.equal(guide().label, 'File at camp');
  Object.assign(p, { x: 0, z: 0 });
  w.stepMiner(p);
  assert.equal(h.route, null);
  assert.deepEqual(h.reports, [5]);
  w.action(p, { act: 'survey', area: 5 });
  assert.equal(h.route, null);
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

test('three distinct reports open the lift once. Research survives a lost catch and every return', () => {
  const { w, p, h, join } = fixture();
  const id = 'hallucinochrysa';
  const guide = () => w.snapshot(p).guide;
  assert.equal(guide().label, 'Inspector');
  w.action(p, { act: 'survey', area: 0 });
  assert.equal(guide().label, 'Tag a local');
  w.action(p, { act: 'survey', area: 0 });
  for (const [area, local] of ['hallucinochrysa', 'chimerarachne', 'isotelus'].entries()) {
    assert.equal(requirement(h, p, id), area + '/3 surveys · Open Log');
    h.tagged.push(local);
    h.cards.push(area);
    p.samples = [area];
    if (area) {
      const id = surveyTrail(h, area);
      assert.equal(guide().speciesId, id);
      h.trails[id] = signsNeeded(id);
    }
    assert.equal(guide().label, 'Study behavior');
    assert.ok(record(p, h, local, 'strike'));
    if (area) {
      assert.equal(fileReports(h, p), 0);
      assert.equal(guide().label, 'Watch quietly');
      assert.ok(record(p, h, area === 1 ? 'pseudopulex' : 'callichimaera', 'strike'));
      assert.equal(fileReports(h, p), 0, 'two attacks are one kind of behavior');
      assert.ok(record(p, h, local, 'feed'));
    }
    assert.equal(guide().label, 'File at camp');
    assert.equal(fileReports(h, p), 1);
    assert.equal(fileReports(h, p), 0);
  }
  assert.equal(requirement(h, p, id), '');
  assert.match(requirement(h, p, 'darwinylus'), /Tag and release/);
  p.haul.push({ species: id });
  assert.match(requirement(h, p, id), /first catch/);
  w.leave(p, true);
  const back = join();
  assert.equal(requirement(h, back, id), '');
  assert.equal(back.haul.length, 0);
  assert.deepEqual(h.reports, [0, 1, 2]);
  assert.deepEqual(h.notes[id], ['strike']);
  assert.equal('charge' in w.snapshot(back), false);
  assert.equal('charge' in h, false);
});

test('each guided training trail stays usable through surge and drawdown, even with a dormant species', () => {
  for (const sea of [1.04, -0.98]) {
    for (let area = 1; area < 8; area++) {
      const h = { ...home(), route: area, cards: [area] };
      const id = surveyTrail(h, area);
      assert.ok(id);
      for (let i = 0; i < signsNeeded(id); i++) {
        const sign = nextSign(h, {}, [], sea);
        assert.equal(sign.speciesId, id);
        assert.equal(region(sign.x, sign.z), area);
        assert.ok(!blocked(sign.x, sign.z, false, sea));
        h.trails[id] = i + 1;
      }
      assert.equal(nextSign(h, {}, [], sea), undefined);
      h.route = null;
      h.pin = id;
      assert.equal(nextSign(h), undefined, 'the same signs count toward the species');
    }
  }
});

test('a partial trail carries over to guidance and a filed or veteran survey never adds new requirements', () => {
  const { w, p, h } = fixture();
  h.cards.push(1);
  h.samples.push(1);
  h.reports.push(0);
  h.tagged.push('chimerarachne');
  h.trails.kalligramma = 2;
  h.notes = { chimerarachne: ['strike', 'feed'] };
  assert.equal(fileReports(h, p), 0);
  const clue = w.snapshot(p).guide;
  assert.equal(clue.speciesId, 'kalligramma');
  assert.equal(clue.clue, 'nest');
  assert.deepEqual(reportSteps(h, p, 1).at(-1), [false, '2/3 signs · Kalligramma']);
  Object.assign(p, { x: clue.x, z: clue.z, safe: false });
  w.action(p, { act: 'use', id: clue.id });
  assert.equal(fileReports(h, p), 1);
  assert.ok(reportSteps(h, p, 1).every(([done]) => done));
  assert.equal(surveyTrail(h, 1), undefined);
  h.reports.push(2);
  assert.equal(surveyTrail(h, 4), undefined);
  assert.equal(requirement(h, p, 'chimerarachne'), '');
});

test('reading a card, a repeated note or full jar inventory cannot replace tougher fieldwork', () => {
  const { w, p, h } = fixture();
  h.tier = 4;
  h.reports.push(0, 1, 2);
  h.book.push('darwinylus');
  const id = 'archaboilus';
  h.seen.push(id);
  const shop = fieldJars(w, p, 1, 'jar-velvet');
  const a = w.wilds.find((bug) => bug.species === id);
  w.spawn(a);
  Object.assign(p, { x: a.x, z: a.z, safe: false, hunt: a.id, jarChoice: 'jar-velvet' });
  Object.assign(a, { owner: p.id, ready: 4, window: 4.8 });
  const blockedBy = (re) => {
    assert.match(requirement(h, p, id), re);
    w.action(p, { act: 'capture', id: a.id });
    assert.equal(shop.jars(p.id), 1);
    assert.equal(a.seals || 0, 0);
  };
  blockedBy(/survey/);
  h.reports.push(4);
  blockedBy(/0\/5 trail signs/);
  h.trails[id] = signsNeeded(id);
  blockedBy(/Tag and release/);
  h.tagged.push(id);
  blockedBy(/0\/2 behaviors/);
  assert.ok(record(p, h, id, 'strike'));
  assert.ok(!record(p, h, id, 'strike'));
  blockedBy(/1\/2 behaviors/);
  record(p, h, id, 'feed');
  assert.equal(requirement(h, p, id), '');
  w.action(p, { act: 'capture', id: a.id });
  assert.equal(shop.jars(p.id), 0);
  assert.equal(a.seals, 1);
  assert.match(requirement(h, p, 'uniontick'), /receiver/);
  h.tuned = true;
  assert.match(requirement(h, p, 'uniontick'), /survey/);
  assert.equal(signsNeeded('uniontick'), 7);
  assert.equal(sealsNeeded('uniontick'), 4);
});

test('a hunter can finish an already paid seal after the journal upgrade', () => {
  const { w, p, h } = fixture();
  const id = 'pulmonoscorpius';
  h.tier = 2;
  const a = w.wilds.find((bug) => bug.species === id);
  w.spawn(a);
  Object.assign(p, { x: a.x, z: a.z, hunt: a.id, safe: false });
  Object.assign(a, { owner: p.id, window: 4.8, ready: 4.8 - 0.84, seals: 1, jar: 'jar' });
  const save = structuredClone(w.doc);
  save.version = 3;
  const upgraded = new World(
    save,
    () => 1020000,
    () => 'Banked'
  );
  const back = upgraded.connect(p.id, p.name);
  const shop = fieldJars(upgraded, back, 1);
  assert.ok(requirement(upgraded.profile(back), back, id));
  upgraded.action(back, { act: 'capture', id: a.id });
  assert.equal(back.haul[0]?.species, id);
  assert.equal(shop.jars(back.id), 1);
});

test('tier upgrades reward timing but even a fully studied common can break a Shop-Vac seal', () => {
  for (const id of Object.keys(species)) {
    const full = { notes: { [id]: ['sleep', 'feed', 'strike'] } };
    for (const jar of ['jar-mayo', 'jar', 'jar-shopvac']) {
      const width = sealWidth(id, 4, full, jar);
      assert.ok(width > sealWidth(id, 1, full, jar));
      assert.ok(Math.abs(width - sealWidth(id, 4, null, jar) - 0.06) < 1e-8);
      assert.ok(1.6 - 2 * width > 0.28, 'a clean miss window for ' + id);
    }
  }
  assert.equal(sealWidth('darwinylus', 1), 0.365);
});

test('jar timing changes real catches, not free tags. Shop-Vac weakens a multi-seal recovery', () => {
  for (const [jar, offset, expected] of [
    ['jar-mayo', 0.25, false],
    ['jar', 0.25, true],
    ['jar', 0.39, false],
    ['jar-shopvac', 0.39, true],
  ]) {
    const { w, p, h } = fixture();
    const id = 'pulmonoscorpius';
    h.tier = 2;
    h.book.push(id);
    const a = w.wilds.find((bug) => bug.species === id);
    w.spawn(a);
    const shop = fieldJars(w, p, 1, jar);
    const open = () => {
      Object.assign(p, { x: a.x, z: a.z, hunt: a.id, safe: false });
      Object.assign(a, { owner: p.id, window: 4.8, ready: 4.8 - 0.84 - offset });
    };
    open();
    w.action(p, { act: 'tag', id: a.id });
    assert.equal(p.hunt == null, offset < 0.3);
    assert.equal(shop.jars(p.id), 1);
    open();
    w.action(p, { act: 'capture', id: a.id });
    assert.equal(a.seals === 1, expected, jar);
    assert.equal(shop.jars(p.id), 0);
    if (expected) {
      assert.equal(a.hp, Math.ceil(a.maxHp * (jar === 'jar-shopvac' ? 0.32 : 0.47)));
      a.ready = a.window - 0.84;
      w.action(p, { act: 'capture', id: a.id });
      assert.equal(p.haul.length, 1);
    }
  }
});
