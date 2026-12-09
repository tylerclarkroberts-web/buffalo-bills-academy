// Stage I bugs use the original procedural pixel designs (sprite.js `draw()`), not the retro
// front/3-quarter poses from PR #314. Stage II, botched Stage II, Stage III and steeze stay as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ROSTER } from '../server/engine/creatures.js';
import { spriteGrid, youngForm } from '../client/src/barn/sprite.js';

const bugs = ROSTER.filter((b) => b.id !== 'steeze');

test('Stage I art matches the original pre-retro sprites at Lv 1, 3 and 10', () => {
  const h = crypto.createHash('sha1');
  for (const b of bugs) {
    for (const lv of [1, 3, 10]) for (const fine of [1, 2]) h.update(JSON.stringify(spriteGrid(b, lv, fine, 0)));
  }
  assert.equal(h.digest('hex'), '839a5625673520103823fd239f9ff61e0f66ffb3');
});

test('holometabolous species still switch from a larva at Lv 1 to an adult pose by Lv 3', () => {
  const holos = bugs.filter((b) => youngForm(b, 1));
  assert.ok(holos.length >= 20);
  for (const b of holos) {
    const larva = spriteGrid(b, 1, 1, 0);
    const adult = spriteGrid(b, 3, 1, 0);
    assert.notDeepEqual(larva, adult, `${b.id} switches from larva to adult at Lv 3`);
  }
});

test('Stage II, botched Stage II and Stage III stay distinct from Stage I', () => {
  for (const b of bugs.slice(0, 12)) {
    const s1 = spriteGrid(b, 10, 1, 0);
    const s2 = spriteGrid(b, undefined, 1, 1);
    const botched = spriteGrid(b, undefined, 1, 1, true);
    const s3 = spriteGrid(b, undefined, 1, 2);
    assert.notDeepEqual(s1, s2, `${b.id} Stage II differs from Stage I`);
    assert.notDeepEqual(s2, botched, `${b.id} botched Stage II differs from a clean Stage II`);
    assert.notDeepEqual(s2, s3, `${b.id} Stage III differs from Stage II`);
  }
});
