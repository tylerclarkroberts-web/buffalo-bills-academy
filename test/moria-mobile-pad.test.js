import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyPadInput } from '../client/src/mines/controls.js';

test('the phone pad moves and turns a Moria scene: apply(forward, turn) writes input.f and input.t', () => {
  const input = { f: 0, s: 0, t: 0, run: false };
  applyPadInput(input, 0.88, 0);
  assert.equal(input.f, 0.88);
  assert.equal(input.t, 0);
  applyPadInput(input, -0.5, 0.9);
  assert.equal(input.f, -0.5);
  assert.equal(input.t, 0.9);
  // letting go stops the walk
  applyPadInput(input, 0, 0);
  assert.equal(input.f, 0);
  assert.equal(input.t, 0);
  // the old bug: treating the first number as an object left the input untouched
  const before = { ...input };
  Object.assign(input, 0.7);
  assert.deepEqual(input, before);
  applyPadInput(undefined, 1, 1); // no scene yet: harmless
});

test('MoriaChamber wires the phone pad through applyPadInput', () => {
  const src = fs.readFileSync(new URL('../client/src/mines/MoriaChamber.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes('const apply = (forward, turn, run = false) => applyPadInput(sceneRef.current?.input, forward, turn, run);'));
  assert.ok(!src.includes('Object.assign(s.input, i)'));
});
