import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Barn } from '../server/barn.js';
import { Store } from '../server/store.js';
import { BUGS, BUG_BY_ID } from '../server/engine/bugs.js';
import { BUG_NICKNAMES } from '../server/engine/bug-nicknames.js';
import { PRE_NICKNAME_NAMES, isCuratedNickname } from '../server/engine/bug-scientific-names.js';

function barnFixture(t, saved) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-sci-names-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  if (saved) new Store(dir).saveDoc('barn', saved);
  const open = () => new Barn({ store: new Store(dir), now: () => clock.now, incubateMs: 1 });
  const read = () => JSON.parse(fs.readFileSync(path.join(dir, 'barn.json'), 'utf8'));
  return { open, clock, read };
}

test('the saved pre-#385 names are scientific genus names, and each nickname belongs to its species', () => {
  const entries = Object.entries(PRE_NICKNAME_NAMES);
  assert.equal(entries.length, 86);
  const olds = new Set();
  for (const [key, [nickname, old]] of entries) {
    const [species, id] = key.split(':');
    const bug = BUG_BY_ID[species];
    assert.ok(bug && !bug.fixedName, key);
    assert.match(id, /^\d+$/, key);
    const genus = bug.sci.split(' ')[0];
    assert.ok(old === genus || old.startsWith(genus + ' '), `${old} is not a ${genus} name`);
    assert.ok(isCuratedNickname(bug, nickname, BUG_NICKNAMES), `${nickname} is not a ${species} nickname`);
    assert.ok(!olds.has(old.toLowerCase()), `duplicate old name ${old}`);
    olds.add(old.toLowerCase());
  }
});

test('curated nicknames are recognised, including numbered ones; chosen names are not', () => {
  const pyrops = BUG_BY_ID.pyrops, nemoptera = BUG_BY_ID.nemoptera;
  assert.equal(isCuratedNickname(pyrops, 'Sapstick', BUG_NICKNAMES), true);
  assert.equal(isCuratedNickname(pyrops, 'candle snoot', BUG_NICKNAMES), true);
  assert.equal(isCuratedNickname(nemoptera, 'Spoonwind 3', BUG_NICKNAMES), true);
  assert.equal(isCuratedNickname(nemoptera, 'Spoonwind 1', BUG_NICKNAMES), false);
  assert.equal(isCuratedNickname(pyrops, 'Pyrops II', BUG_NICKNAMES), false);
  assert.equal(isCuratedNickname(pyrops, 'Goldgrip', BUG_NICKNAMES), false, 'another species\' nickname');
  assert.equal(isCuratedNickname(pyrops, 'Sir Hops', BUG_NICKNAMES), false);
  assert.equal(isCuratedNickname(BUG_BY_ID.steeze, 'STEEZE', BUG_NICKNAMES), false);
});

test('new bugs get scientific names: genus, then genus plus a roman numeral', (t) => {
  const { open } = barnFixture(t);
  const barn = open();
  const catches = Array.from({ length: 3 }, (_, i) => barn.adopt('annie', { species: 'lamprima', level: 5, wildId: 'w' + i, battleId: 'b' + i }));
  assert.deepEqual(catches.map((b) => b.name), ['Lamprima', 'Lamprima II', 'Lamprima III']);
  const fixed = barn.adopt('gus', { species: 'menacanthus', level: 3, wildId: 'tl', battleId: 'btl' });
  assert.equal(fixed.name, 'Turkey Louse');
  assert.equal(barn.doc.names['lamprima ii'], 'annie');
});

test('#385 nicknames go back to the exact scientific names those bugs had before', (t) => {
  const [k1, [nick1, old1]] = Object.entries(PRE_NICKNAME_NAMES).find(([k]) => k.startsWith('lamprima:') && PRE_NICKNAME_NAMES[k][1] === 'Lamprima II');
  const [k2, [nick2, old2]] = Object.entries(PRE_NICKNAME_NAMES).find(([k, v]) => k.startsWith('pyrops:') && v[1] === 'Pyrops II');
  const [k3, [nick3, old3]] = Object.entries(PRE_NICKNAME_NAMES).find(([, v]) => v[1] === 'Nemoptera III');
  const id = (k) => Number(k.split(':')[1]);
  const { open, read } = barnFixture(t, {
    pens: {
      annie: { stage: 'creature', species: 'lamprima', name: nick1, eggAt: id(k1), combatVersion: 1, xp: 40 },
      gus: { stage: 'creature', species: 'menacanthus', name: 'Turkey Louse', eggAt: 5, combatVersion: 1 },
      deb: { stage: 'creature', species: 'pyrops', name: 'Captain Fluffy', eggAt: 6, combatVersion: 1 },
    },
    bench: { annie: [{ stage: 'creature', species: 'pyrops', name: nick2, eggAt: id(k2), bornAt: id(k2), combatVersion: 1 }] },
    farm: { gus: [{ stage: 'creature', species: k3.split(':')[0], name: nick3, eggAt: id(k3), bornAt: id(k3), combatVersion: 1 },
      { stage: 'creature', species: 'steeze', name: 'STEEZE', eggAt: 7, bornAt: 7, combatVersion: 1 }] },
    names: {
      [nick1.toLowerCase()]: 'annie', [nick2.toLowerCase()]: 'annie', [nick3.toLowerCase()]: 'gus',
      'captain fluffy': 'deb', helicopsyche: 'gus',
    },
    count: { lamprima: 2, pyrops: 3, nemoptera: 5 },
    curatedNamesMigrated: true,
  });
  const before = read();
  const barn = open();
  assert.equal(barn.bugs('annie')[0].name, old1);
  assert.equal(barn.bugs('annie')[1].name, old2);
  assert.equal(barn.farmBugs('gus')[0].name, old3);
  assert.equal(barn.bugs('gus')[0].name, 'Turkey Louse');
  assert.equal(barn.bugs('deb')[0].name, 'Captain Fluffy', 'a name the player chose stays');
  assert.equal(barn.farmBugs('gus')[1].name, 'STEEZE');
  const after = read();
  assert.equal(after.names[old1.toLowerCase()], 'annie');
  assert.equal(after.names[old2.toLowerCase()], 'annie');
  assert.equal(after.names[old3.toLowerCase()], 'gus');
  assert.equal(after.names['captain fluffy'], 'deb');
  assert.equal(after.names.helicopsyche, 'gus', 'retired names stay retired');
  for (const nick of [nick1, nick2, nick3]) assert.equal(after.names[nick.toLowerCase()], undefined);
  assert.deepEqual(after.count, before.count ?? after.count);
  assert.equal(after.scientificNamesMigrated, true);
  // nothing but the names changed on the bugs
  // fields that were saved stay as they were (loading also backfills look/cap on older saves, as it always has)
  const kept = (d) => JSON.stringify([d.pens, d.bench, d.farm], (k, v) => (['name', 'variety', 'cap'].includes(k) ? undefined : v));
  assert.equal(kept(after), kept(before));
  assert.equal(after.pens.annie.xp, 40);
  // idempotent
  open();
  assert.deepEqual(read().names, after.names);
  assert.equal(read().pens.annie.name, old1);
});

test('nicknames given after #385, or swapped nicknames, take the lowest free scientific name', (t) => {
  const [lk, [lnick]] = Object.entries(PRE_NICKNAME_NAMES).find(([, v]) => v[1] === 'Lamprima II');
  const { open } = barnFixture(t, {
    pens: {
      annie: { stage: 'creature', species: 'lamprima', name: 'Giltjaw', eggAt: Number(lk.split(':')[1]), combatVersion: 1 }, // swapped from its #385 nickname
      gus: { stage: 'creature', species: 'lamprima', name: 'Goldgrip', eggAt: 1_900_000_000_001, combatVersion: 1 }, // born after #385
    },
    bench: { gus: [{ stage: 'creature', species: 'halobates', name: 'Saltstride 3', eggAt: 1_900_000_000_002, bornAt: 1_900_000_000_002, combatVersion: 1 }] },
    names: { giltjaw: 'annie', goldgrip: 'gus', 'saltstride 3': 'gus', lamprima: 'deb' }, // "Lamprima" retired
    count: { lamprima: 3, halobates: 5 },
    curatedNamesMigrated: true,
  });
  assert.equal(lnick, 'Goldgrip');
  const barn = open();
  assert.equal(barn.bugs('annie')[0].name, 'Lamprima II', 'Lamprima is retired, so II is the lowest free');
  assert.equal(barn.bugs('gus')[0].name, 'Lamprima III');
  assert.equal(barn.bugs('gus')[1].name, 'Halobates');
  assert.equal(barn.doc.names.lamprima, 'deb');
});

test('a bug whose #385 nickname a player later replaced keeps the player\'s name', (t) => {
  const [lk] = Object.entries(PRE_NICKNAME_NAMES).find(([, v]) => v[1] === 'Lamprima II');
  const { open } = barnFixture(t, {
    pens: { annie: { stage: 'creature', species: 'lamprima', name: 'Goldgrip', eggAt: Number(lk.split(':')[1]), combatVersion: 1 } },
    names: { goldgrip: 'annie' }, count: { lamprima: 2 }, curatedNamesMigrated: true, scientificNamesMigrated: true,
  });
  const barn = open();
  barn.rename('annie', { name: 'Sir Pinch' });
  assert.equal(open().bugs('annie')[0].name, 'Sir Pinch');
});

test('every species without a fixed name has a scientific genus to name bugs after', () => {
  for (const bug of BUGS) if (!bug.fixedName) assert.match(bug.sci.split(' ')[0], /^[A-Z][a-z]+$/, bug.id);
});
