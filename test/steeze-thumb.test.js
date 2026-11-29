// STEEZE's circuit picker (and the other Circuit thumbs) use a CSS face crop of /api/steeze.png, not the pixel beetle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { movesFor } from '../server/engine/bug-combat.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const jsx = fs.readFileSync(path.join(root, 'client/src/barn/Circuit.jsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'client/src/barn/barn.css'), 'utf8');
const thumb = jsx.slice(jsx.indexOf('function Thumb'), jsx.indexOf('/** A fair ribbon'));

test('the Circuit thumb uses STEEZE\'s portrait for him, and the beetle sprite for everyone else', () => {
  assert.match(thumb, /species === 'steeze' \? '\/api\/steeze\.png'/);
  assert.match(thumb, /className="cc-thumb cc-steeze-face"/);
  assert.match(thumb, /onError=\{\(\) => setPhoto\(null\)\}/);
  assert.match(thumb, /return <canvas ref=\{ref\} className="cc-thumb"/);
  assert.equal((thumb.match(/species === 'steeze'/g) || []).length, 2);
});

test('STEEZE\'s circuit thumb is a CSS face crop, not a committed cutout', () => {
  const rule = css.slice(css.indexOf('.cc-steeze-face img'), css.indexOf('.cc-send'));
  assert.match(css, /\.cc-steeze-face \{[^}]*overflow:\s*hidden/);
  assert.match(css, /\.cc-steeze-face \{[^}]*border-radius:\s*8px/);
  assert.match(rule, /object-fit:\s*cover/);
  assert.match(rule, /object-position:\s*57%\s*10%/);
  assert.doesNotMatch(rule, /object-fit:\s*contain/);
  assert.equal(fs.existsSync(path.join(root, 'client/src/barn/steeze-face.png')), false);
  assert.equal(fs.existsSync(path.join(root, 'server/assets/steeze-face.png')), false);
});

test('Hoard wealth is the display name; the flourish id stays wealth', () => {
  const moves = movesFor('steeze', 10);
  const wealth = moves.find((m) => m.flourish === 'wealth');
  assert.ok(wealth);
  assert.equal(wealth.name, 'Hoard wealth');
  assert.equal(wealth.id, 'technique');
  assert.equal(wealth.flourish, 'wealth');
  assert.equal(moves.some((m) => /horde/i.test(m.name)), false);
});
