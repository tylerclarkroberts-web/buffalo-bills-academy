import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Barn } from '../server/barn.js';
import { Store } from '../server/store.js';
import { BUGS } from '../server/engine/bugs.js';
import { MAN_QUIRKS, QUIRKS } from '../server/engine/bout.js';
import { evolutionName, nextBugNickname } from '../server/engine/bug-nicknames.js';

test('every renamable species has three distinct, valid suggestions', () => {
  const allNames = new Set();
  for (const species of BUGS) {
    const suggest = (previous = '', current = '', draft = '') => nextBugNickname(species.id, previous, current, draft);
    if (species.fixedName) {
      assert.equal(suggest(), null, species.id);
      continue;
    }

    const first = suggest();
    const second = suggest(first, '', first);
    const third = suggest(second, '', second);
    for (const name of [first, second, third]) {
      assert.match(name, /^[A-Za-z]+(?: [A-Za-z]+)*$/, species.id);
      assert.ok(name.length <= 24, name);
      const key = name.toLowerCase();
      assert.ok(!allNames.has(key), name);
      allNames.add(key);
    }

    assert.equal(suggest(third, '', third), first);
    assert.equal(suggest(third, first.toLowerCase(), second), third);
  }
});

test('every botched evolution uses Deformed before the saved nickname', () => {
  for (const botched of [...QUIRKS, ...MAN_QUIRKS, true]) {
    assert.equal(evolutionName('Saltstride', { botched }), 'Deformed Saltstride');
  }

  assert.equal(evolutionName('Red Cab', { style: { botched: 'haywire' } }), 'Deformed Red Cab');
  assert.equal(evolutionName('Blue Ladder', { evo: 2 }), 'Blue Ladder');
  assert.equal(evolutionName('Kettlepop', { evo: 1, style: { variety: { ail: ['twitch'] } } }), 'Kettlepop');
  assert.equal(evolutionName('Deformed Dewstand', { botched: 'lazy' }), 'Deformed Dewstand');
});

function barnFixture(t, saved) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-nicknames-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  if (saved) new Store(dir).saveDoc('barn', saved);
  const open = () => new Barn({ store: new Store(dir), now: () => clock.now, incubateMs: 1 });
  return { open, clock };
}

// Since scientific names came back, new bugs are named "Genus", "Genus II", ... again (see scientific-bug-names.test.js).
test('catches and hatches get scientific names and give repeated catches distinct names', (t) => {
  const { open, clock } = barnFixture(t);
  const barn = open();
  const catches = Array.from({ length: 4 }, (_, index) => barn.adopt('annie', {
    species: 'halobates', level: 7, wildId: 'sea-' + index, battleId: 'battle-' + index,
  }));
  assert.deepEqual(catches.map((bug) => bug.name), ['Halobates', 'Halobates II', 'Halobates III', 'Halobates IV']);
  assert.equal(open().farmBugs('annie')[0].name, 'Halobates IV');

  barn.layFossil('gus', { species: 'arthropleura', kind: 'stone' });
  clock.now = barn.doc.pens.gus.hatchAt;
  assert.equal(barn.refresh('gus').name, 'Arthropleura');
  assert.equal(open().doc.names.arthropleura, 'gus');
});

test('legacy defaults stay scientific across the partner, stalls and Farm (#385 nicknames are undone on the same load)', (t) => {
  let bornAt = 1_799_999_000_000;
  const keep = (name) => ({ stage: 'creature', species: 'halobates', name, bornAt: bornAt++, combatVersion: 1 });
  const { open } = barnFixture(t, {
    pens: { annie: keep('Halobates V'), gus: keep('Coastguard Bucket'), deb: keep('Halobates I') },
    bench: { annie: [keep('Halobates')] },
    farm: { annie: [keep('Halobates III-17')] },
    strays: [{ id: 'sea-stray', species: 'halobates', name: 'Halobates IV' }],
    names: {
      'halobates v': 'annie', halobates: 'annie', 'halobates iii-17': 'annie',
      'halobates iv': 'annie', 'coastguard bucket': 'gus', 'halobates i': 'deb',
    },
    count: { halobates: 5 },
  });
  const barn = open();
  const annie = [...barn.bugs('annie'), ...barn.farmBugs('annie')].map((bug) => bug.name);
  assert.equal(annie.length, 3);
  for (const name of annie) assert.match(name, /^Halobates(?: [IVX]+|-\d+)?$/, name);
  assert.equal(new Set(annie).size, 3);
  assert.ok(!annie.includes('Halobates IV'), 'the stray keeps its reserved name');
  assert.equal(barn.bugs('gus')[0].name, 'Coastguard Bucket');
  assert.equal(barn.bugs('deb')[0].name, 'Halobates I', 'the original generator never printed I');
  assert.equal(barn.strays()[0].name, 'Halobates IV');
  assert.equal(barn.doc.names['halobates iv'], 'annie');
  assert.equal(barn.doc.names.saltstride, undefined);
  assert.equal(barn.doc.names.seasprint, undefined);
  assert.equal(barn.doc.count.halobates, 5);
  const partner = barn.bugs('annie')[0].name;
  assert.equal(open().bugs('annie')[0].name, partner);

  barn.rename('annie', { name: 'Halobates V' });
  assert.equal(open().bugs('annie')[0].name, 'Halobates V', 'a later deliberate rename survives restart');
});
