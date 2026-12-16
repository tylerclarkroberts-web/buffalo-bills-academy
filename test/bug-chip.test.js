// Every chip that lists a bug says the same things: the name it goes by, what the species is really called, its level,
// type, where it stands with the gym and its health. bugChip.js works the words out and BugChip.jsx draws them, so a
// chip added later cannot quietly leave one of them out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { shownNameOf, realNameOf, gymTextOf, hpTextOf } from '../client/src/barn/bugChip.js';
import { BY_ID } from '../server/engine/creatures.js';

const read = (file) => fs.readFileSync(new URL(`../client/src/barn/${file}`, import.meta.url), 'utf8');
const pine = { species: 'polyphylla', name: 'Pineplume', level: 3, hp: 172, maxHp: 172 };

test('the bug’s own name leads; the species’ name only shows when the name does not already say it', () => {
  assert.equal(BY_ID.polyphylla.name, 'Pine Chafer');
  assert.equal(shownNameOf(pine), 'Pineplume');
  assert.equal(realNameOf(pine), 'Pine Chafer');
  // nobody renamed it: one name is enough, however it is typed
  assert.equal(shownNameOf({ species: 'polyphylla', name: 'Pine Chafer' }), 'Pine Chafer');
  assert.equal(realNameOf({ species: 'polyphylla', name: 'Pine Chafer' }), '');
  assert.equal(realNameOf({ species: 'polyphylla', name: 'pine chafer' }), '');
  // a botched rebuild keeps its name, with Deformed in front, and still says what it is
  assert.equal(shownNameOf({ ...pine, botched: 'lazy' }), 'Deformed Pineplume');
  assert.equal(realNameOf({ ...pine, botched: 'lazy' }), 'Pine Chafer');
  assert.equal(shownNameOf({ ...pine, botched: 'lazy', name: 'Deformed Pineplume' }), 'Deformed Pineplume');
  // a wild bug with no name of its own
  assert.equal(shownNameOf({ species: 'polyphylla' }), 'Pine Chafer');
  assert.equal(realNameOf({ species: 'polyphylla' }), '');
});

test('the gym mark: trained today, free to train, or nothing when the server sent no gym', () => {
  assert.equal(gymTextOf({ gym: { readyIn: 0 } }), '○ Gym');
  assert.equal(gymTextOf({ gym: { readyIn: 20 * 3600e3 } }), '✓ Gym');
  assert.equal(gymTextOf({}), '');
  assert.equal(gymTextOf({ gym: null }), '');
  assert.equal(gymTextOf(null), '');
});

test('health: points out of the level’s max, Fainted when it is out, and nothing when the server sent none', () => {
  assert.equal(hpTextOf({ hp: 120, maxHp: 172 }), '120/172 HP');
  assert.equal(hpTextOf({ hp: 172, maxHp: 172 }), '172/172 HP');
  assert.equal(hpTextOf({ hp: 0, maxHp: 172 }), 'Fainted');
  assert.equal(hpTextOf({ hp: 40, maxHp: 172, fainted: true }), 'Fainted');
  assert.equal(hpTextOf({ maxHp: 172, fainted: true }), 'Fainted');
  assert.equal(hpTextOf({ maxHp: 172 }), '', 'no health sent: the chip leaves it out');
  assert.equal(hpTextOf({ hp: 50 }), '');
  assert.equal(hpTextOf({ hp: 30, maxHp: 172 }, 90), '90/172 HP', 'a chip can show the health it is holding instead');
});

test('every chip that lists a bug is built from the shared parts', () => {
  for (const file of ['Barn.jsx', 'Ring.jsx', 'PlayerChallenge.jsx', 'Circuit.jsx', 'Gym.jsx', 'Trades.jsx']) {
    const src = read(file);
    assert.match(src, /import \{ BugName, RealName, BugFacts \} from '\.\/BugChip\.jsx';/, `${file} imports the chip parts`);
    assert.match(src, /<BugName bug=/, `${file} leads with the bug's own name`);
    assert.match(src, /<BugFacts bug=/, `${file} shows the facts`);
  }
  assert.match(read('Barn.jsx'), /className="farm-name">[\s\S]*?<BugFacts bug=\{bug\} \/>/, 'GFR Farms rows show the facts');
  const trades = read('Trades.jsx');
  for (const row of ['bounty-bug', 'rare-bounty-bug']) {
    const line = trades.split('\n').find((l) => l.includes(`data-test="${row}"`));
    assert.match(line, /<BugName bug=\{x\} \/><RealName bug=\{x\} \/><BugFacts bug=\{x\} \/>/, `the Foreman's ${row} chips show the facts`);
  }
});

test('the cards lead with the bug’s own name, with what it really is under it', () => {
  assert.match(read('BugCard.jsx'), /<h3>\{name\}<\/h3>[\s\S]*?\{common && <p className="bc-common">\{common\}<\/p>\}[\s\S]*?<small>\{b\.order\}/,
    'the trading card: its name, then the species’ name, then the taxonomy line');
  const facts = read('FactCard.jsx');
  assert.match(facts, /<h3 id="bf-title">\{shownName \|\| card\.name\}<\/h3>/);
  assert.match(facts, /<p className="bf-aka">\{card\.name\}<\/p>/);
});
