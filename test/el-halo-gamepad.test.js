import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gpStick, readGamepad, GP_BUTTONS, GP_HINT } from '../client/src/mines/elhalo/controls.js';

const btn = (v) => ({ pressed: v > 0, value: v });

test('El Halo controller: a stick does nothing in the middle, climbs smoothly, and never passes 1', () => {
  assert.deepEqual(gpStick(0.1, -0.1), [0, 0], 'a drifting stick is ignored');
  assert.deepEqual(gpStick(undefined, undefined), [0, 0], 'a pad with no such stick reads as centred');
  const [x, y] = gpStick(1, 0); assert.ok(Math.abs(x - 1) < 1e-9 && y === 0, 'the rim is full speed');
  assert.ok(Math.hypot(...gpStick(1, 1)) <= 1 + 1e-9, 'a corner is no faster than a side');
  const [half] = gpStick(0.58, 0); assert.ok(half > 0.45 && half < 0.55, 'half way out is about half speed');
  const [, up] = gpStick(0, -0.5); assert.ok(up < 0, 'direction is kept');
});

test('El Halo controller: buttons and triggers read as actions, and every one of them does something', () => {
  const idle = readGamepad(null);
  assert.deepEqual([idle.move, idle.look], [[0, 0], [0, 0]]);
  assert.ok(GP_BUTTONS.every((k) => idle.held[k] === false), 'no pad: nothing is held');
  const pad = { axes: [0, -1, 0.5, 0], buttons: [btn(1), btn(0), btn(0), btn(1), btn(0), btn(0), btn(0.2), btn(0.9)] }; // A, Y, a quarter of LT, most of RT
  const r = readGamepad(pad);
  assert.deepEqual(GP_BUTTONS.filter((k) => r.held[k]), ['jump', 'swap', 'fire'], 'a trigger counts from a third of the way down; a short pad just has fewer buttons');
  assert.ok(r.move[1] === -1 && r.look[0] > 0 && r.look[1] === 0);
  assert.equal(new Set(GP_BUTTONS).size, GP_BUTTONS.length);
  const game = fs.readFileSync(new URL('../client/src/mines/elhalo/game.js', import.meta.url), 'utf8');
  for (const k of GP_BUTTONS) assert.ok(game.includes(`'${k}'`) || game.includes(`h.${k}`), `${k} is wired up in the game`);
  for (const word of ['RT fire', 'LT zoom', 'A jump', 'X reload', 'Y swap', 'B smack', 'RB grenade', 'LB grenade type', 'Menu pause', 'View scores']) assert.ok(GP_HINT.includes(word), `the hint names ${word}`);
});
