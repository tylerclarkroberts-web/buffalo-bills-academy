// Admin/dev mine preview: a deterministic lit-tunnel and battle harness, not a real shift.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewBout } from '../client/src/mines/minePreview.js';
import { combatStats } from '../server/engine/bug-combat.js';

test('the preview battle names the stick insect at level 30 and STEEZE as STEEZE', () => {
  const stick = previewBout('stick');
  assert.equal(stick.preview, true);
  assert.equal(stick.live, true);
  assert.equal(stick.them.species, 'dryococelus');
  assert.equal(stick.them.name, 'Lord Howe Island Stick Insect');
  assert.equal(stick.them.level, 30);
  assert.equal(stick.maxHp[1], combatStats(30, 'dryococelus').maxHp);
  assert.equal(stick.moves.length, 5, 'basic, technique, coverage, level 7 signature and Normal move');
  assert.ok(stick.moves.every((m) => m.moveType && typeof m.hit === 'number'));
  assert.ok(stick.moves.some((m) => m.matchup?.label === '2× CRUSHES'));
  assert.equal(stick.gritMax, 3);
  assert.ok(stick.trait?.name);
  const steeze = previewBout('steeze');
  assert.equal(steeze.them.species, 'steeze');
  assert.equal(steeze.them.name, 'STEEZE');
  assert.equal(steeze.them.level, 5);
  assert.equal(steeze.moves.length, 5);
});
