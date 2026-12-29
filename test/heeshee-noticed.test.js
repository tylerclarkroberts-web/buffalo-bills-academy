// The client only reports the Heeshee as seen once the miner actually heard it (within HEAR_RANGE) or saw it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { heesheeNoticed, HEAR_RANGE } from '../client/src/mines/heeshee.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (x, z, state = 'wandering') => ({ x, z, state, get present() { return !['off', 'dormant', 'gone'].includes(this.state); } });

test('heard: present within HEAR_RANGE counts, even behind rock or behind the miner', () => {
  assert.equal(heesheeNoticed(at(0, HEAR_RANGE - 0.1), { x: 0, z: 0, yaw: 0, los: false }), true);
  assert.equal(heesheeNoticed(at(0, 5), { x: 0, z: 0, yaw: Math.PI, los: true }), true);
});

test('not noticed: dormant, gone, or far away and out of sight', () => {
  assert.equal(heesheeNoticed(at(0, 3, 'dormant'), { x: 0, z: 0, yaw: 0, los: true }), false);
  assert.equal(heesheeNoticed(at(0, 3, 'gone'), { x: 0, z: 0, yaw: 0, los: true }), false);
  assert.equal(heesheeNoticed(null, { x: 0, z: 0 }), false);
  assert.equal(heesheeNoticed(at(0, 30), { x: 0, z: 0, yaw: 0, los: false, fogFar: 40 }), false, 'behind rock');
  assert.equal(heesheeNoticed(at(0, 30), { x: 0, z: 0, yaw: 0, los: true, fogFar: 25 }), false, 'lost in the fog');
  assert.equal(heesheeNoticed(at(0, 30), { x: 0, z: 0, yaw: 0, los: true, fogFar: 40 }), false, 'behind the miner');
});

test('seen: beyond hearing but in sight, in the fog range, and in front of the lamp', () => {
  // yaw 0 faces -z
  assert.equal(heesheeNoticed(at(0, -24), { x: 0, z: 0, yaw: 0, los: true, fogFar: 25 }), true);
});

test('Mines.jsx reports the sighting only through the noticed check', () => {
  const src = fs.readFileSync(path.join(root, 'client/src/mines/Mines.jsx'), 'utf8');
  assert.doesNotMatch(src, /heeshee\?\.present \|\| heeshee\?\.state === 'wandering'\) reportHeesheeSeen/);
  assert.match(src, /if \(heesheeNoticedOnce \|\| heesheeNoticedNow\(\)\) reportHeesheeSeen\(\)/);
  assert.equal((src.match(/heesheeNoticedNow\(\)/g) || []).length >= 3, true);
});
