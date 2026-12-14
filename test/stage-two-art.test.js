// Stage II art (stageTwoArt.js): every species has a design of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../server/engine/creatures.js';
import { STAGE_TWO, STAGE_TWO_PAL } from '../client/src/barn/stageTwoArt.js';

const bugs = ROSTER.filter((b) => b.id !== 'steeze');

test('every species but the photo bug has a Stage II design and a palette of its own', () => {
  for (const b of bugs) { assert.ok(STAGE_TWO[b.id], `${b.id} has a design`); assert.equal(STAGE_TWO_PAL[b.id]?.length, 5, `${b.id} has a palette`); }
  assert.ok(!STAGE_TWO.steeze && !STAGE_TWO_PAL.steeze, 'the photo bug is left alone');
  const bases = bugs.map((b) => STAGE_TWO_PAL[b.id][2]);
  assert.equal(new Set(bases).size, bases.length, 'no two species share a base colour');
});
