// The Bugdex reads one tile a bug: the headline counts bugs, stages are marks on the tile, each tier says how far along
// you are and where its bugs turn up, and what is in your barn is called out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEX_ORDER } from '../client/src/barn/dexOrder.js';

const barn = fs.readFileSync(new URL('../client/src/barn/Barn.jsx', import.meta.url), 'utf8');

test('one tile a bug: the grid maps species, not forms, and the headline counts bugs first', () => {
  assert.match(barn, /tier\.list\.map\(\(entry\) => <li key=\{entry\.bug\.id\} className=\{`dex-fam\$\{isExtinct\(entry\.bug\.id\) \? ' extinct' : ''\}`\}/);
  assert.doesNotMatch(barn, /dex-evos/);
  assert.match(barn, /\{bugsMet\} of \{DEX_ORDER\.length\}<\/b> bugs met/);
  assert.match(barn, /data-test="dex-forms">· \{met\.length\} of \{FORMS\.length\} forms/);
  assert.equal(new Set(DEX_ORDER.map((e) => e.bug.id)).size, DEX_ORDER.length);
});
