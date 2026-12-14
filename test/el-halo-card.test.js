// The lobby El Halo tile sits under SCUM, uses the swappable thumb, and opens /elhalo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('the thumbnail slot is a swappable public file (webp, with png fallback)', () => {
  const card = read('client/src/mines/elhalo/ElHaloCard.jsx');
  assert.match(card, /\/elhalo\/thumb\.webp/);
  assert.match(card, /\/elhalo\/thumb\.png/);
  const webp = path.join(root, 'client/public/elhalo/thumb.webp');
  assert.equal(fs.existsSync(webp), true, 'client/public/elhalo/thumb.webp is present');
  assert.ok(fs.statSync(webp).size > 1000, 'thumb.webp is a real image');
  assert.ok(fs.statSync(webp).size < 80_000, 'thumb.webp stays small so it is easy to swap');
});
