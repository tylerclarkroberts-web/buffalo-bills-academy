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

test('Home mounts the satire slot on both lobby layouts and changes nothing else about the games list', () => {
  const home = read('client/src/Home.jsx');
  assert.match(home, /import \{ SatireAds \} from '\.\/ads\/SatireAds\.jsx'/);
  assert.match(home, /className="lobby-with-ad"/);
  assert.equal([...home.matchAll(/<SatireAds \/>/g)].length, 2);
  // Games strip is untouched: still the same promo list, plus the slot lives outside it.
  const start = home.indexOf("tabKey === 'games' ?");
  const slice = home.slice(start, start + 400);
  assert.match(slice, /data-test="lobby-games"/);
  assert.doesNotMatch(slice, /SatireAds/);
});

test('slot hides itself when listed images fail to load, and rotates every 8s', () => {
  const src = read('client/src/ads/SatireAds.jsx');
  assert.match(src, /img\.onerror = \(\) => resolve\(null\)/);
  assert.match(src, /if \(!ready\?\.length\) return null/);
  assert.match(src, /AD_ROTATE_MS = 8000/);
  assert.match(src, /document\.hidden/);
});

test('CSS keeps the slot tight: contain mixed ratios, hide on the Games tab and short screens', () => {
  const css = read('client/src/styles.css');
  assert.match(css, /\.satire-bill-frame img/);
  assert.match(css, /object-fit: contain/);
  assert.match(css, /\.lobby5\.narrow\.tab-games \.satire-bill \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 899px\) and \(max-height: 700px\)/);
  assert.match(css, /@media \(min-width: 900px\) and \(max-height: 640px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('billboard image files are gitignored so faces stay out of the public repo', () => {
  const ignore = read('.gitignore');
  const gitignoreOk = ignore.split('\n').some((l) => l.trim() === 'client/public/billboards/' || l.trim() === '/client/public/billboards/');
  assert.equal(gitignoreOk, true);
});
