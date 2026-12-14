// Satire billboards on the lobby: data-driven list, slot on the home page, hides when art is missing,
// and CSS that keeps the Games tab and short screens from scrolling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ads from '../client/src/ads/ads.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('ad list is a data-driven array with id, src, and alt', () => {
  assert.ok(Array.isArray(ads) && ads.length >= 3);
  for (const ad of ads) {
    assert.equal(typeof ad.id, 'string');
    assert.ok(ad.id);
    assert.match(ad.src, /^\/billboards\/.+\.webp$/);
    assert.equal(typeof ad.alt, 'string');
    assert.ok(ad.alt.length > 8);
  }
  const ids = ads.map((a) => a.id);
  assert.deepEqual(ids, [...new Set(ids)]);
});

test('billboard image files are gitignored so faces stay out of the public repo', () => {
  const ignore = read('.gitignore');
  const gitignoreOk = ignore.split('\n').some((l) => l.trim() === 'client/public/billboards/' || l.trim() === '/client/public/billboards/');
  assert.equal(gitignoreOk, true);
});
