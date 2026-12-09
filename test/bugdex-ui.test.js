// The Bugdex reads one tile a bug: the headline counts bugs, stages are marks on the tile, each tier says how far along
// you are and where its bugs turn up, and what is in your barn is called out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEX_ORDER, DEX_TIERS } from '../client/src/barn/dexOrder.js';
import { RARITY } from '../server/engine/bug-types.js';

const barn = fs.readFileSync(new URL('../client/src/barn/Barn.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../client/src/barn/barn.css', import.meta.url), 'utf8');

test('one tile a bug: the grid maps species, not forms, and the headline counts bugs first', () => {
  assert.match(barn, /tier\.list\.map\(\(entry\) => <li key=\{entry\.bug\.id\} className=\{`dex-fam\$\{isExtinct\(entry\.bug\.id\) \? ' extinct' : ''\}`\}/);
  assert.doesNotMatch(barn, /dex-evos/);
  assert.match(barn, /\{bugsMet\} of \{DEX_ORDER\.length\}<\/b> bugs met/);
  assert.match(barn, /data-test="dex-forms">· \{met\.length\} of \{FORMS\.length\} forms/);
  assert.equal(new Set(DEX_ORDER.map((e) => e.bug.id)).size, DEX_ORDER.length);
});

test('every tier has a where-to-look line, a count and either a bar or a stamp', () => {
  const hints = barn.match(/const TIER_HINT = \{([^}]+)\}/)[1];
  for (const tier of DEX_TIERS) assert.match(hints, new RegExp(`${tier.rarity}: '`), RARITY[tier.rarity].name);
  assert.match(barn, /\{tier\.got\} of \{tier\.bugs\.length\}/);
  assert.match(barn, /tier\.got === tier\.bugs\.length \? <em className="dex-stamp"/);
  assert.match(barn, /className="dex-hint">\{TIER_HINT\[tier\.rarity\]\}/);
});

test('a bug in your barn says so, eggs stay a secret, and the filters are real buttons with a way out of an empty result', () => {
  assert.match(barn, /data-test="dex-kept">In your barn/);
  assert.match(barn, /kept=\{\[\.\.\.\(stable\?\.bugs \|\| \[\]\), \.\.\.\(stable\?\.farm \|\| \[\]\)\]\.filter\(\(bug\) => bug\.stage === 'creature' \|\| bug\.stage === undefined\)/);
  assert.match(barn, /aria-pressed=\{show === id\}/);
  assert.match(barn, /data-test="dex-none"/);
  assert.match(css, /\.dex-filter button, \.dex-filter select \{ min-height: 36px/);
});

test('an unmet stage on the card is marked, not hidden, and cannot be opened', () => {
  assert.match(barn, /aria-disabled=\{!ok\}/);
  assert.match(barn, /onClick=\{\(\) => ok && setOpen\(key\)\}/);
});
