// Botched bugs, direction A (client/src/barn/botchedParts.js, botchedSprites.js): a species with a base sprite of its own
// is drawn as a cute monster gone wrong, its quirk's parts placed by the base's anchors; every other species keeps the
// botchedArt.js drawing, untouched, until it gets a base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../server/engine/creatures.js';
import { MAN_QUIRKS } from '../server/engine/bout.js';
import { spriteGrid } from '../client/src/barn/sprite.js';
import { QUIRK_ART } from '../client/src/barn/botchedArt.js';
import { BOTCHED_BASE } from '../client/src/barn/botchedSprites.js';
import { hasBotchedBase } from '../client/src/barn/botchedParts.js';

const BASED = Object.keys(BOTCHED_BASE);
const evoOf = (q) => (MAN_QUIRKS.includes(q) ? 2 : 1);
const ids = new Set(ROSTER.map((b) => b.id));

test('the first batch has bases: Brevisana, Empusa, and every species with a botched bug in the barn', () => {
  for (const id of ['brevisana', 'empusa']) assert.ok(hasBotchedBase(id), id);
  for (const id of BASED) assert.ok(ids.has(id), `${id} is a species`);
  assert.ok(!hasBotchedBase('steeze') && !hasBotchedBase('toString') && !hasBotchedBase('nope'));
});

test('steeze is never quirked, and never given a base', () => {
  const s = ROSTER.find((b) => b.id === 'steeze');
  assert.ok(!hasBotchedBase('steeze'));
  for (const q of QUIRK_ART) assert.deepEqual(spriteGrid(s, undefined, 1, evoOf(q), q), spriteGrid(s, undefined, 1, evoOf(q), true), q);
});
