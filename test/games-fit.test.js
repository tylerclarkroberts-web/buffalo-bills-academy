// Games tab on phones: all lobby game cards must fit on one screen (no required scroll).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('Games tab CSS hides the marquee and host strip on phones and keeps a scroll safety net', () => {
  const css = read('client/src/styles.css');
  const start = css.indexOf('v86: Games tab on phones');
  assert.ok(start >= 0, 'v86 Games tab rules are present');
  const block = css.slice(start);
  assert.match(block, /@media \(max-width: 899px\)/);
  assert.match(block, /\.lobby5\.narrow\.tab-games \.marquee5 \{ display: none; \}/);
  assert.match(block, /\.lobby5\.narrow\.tab-games \.host-banner \{ display: none; \}/);
  assert.match(block, /\.lobby5\.narrow\.tab-games \.lobby-panel \.tabs/s);
  assert.match(block, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(block, /\.panel-body\.games-tab/);
  assert.match(block, /overflow-y: auto/);
  assert.match(block, /\.lobby5\.narrow \.promo-pair/);
  // v87: one even card per game: [thumb tile] [title / blurb] [button], same size thumbs and buttons, button inside the card
  assert.match(block, /--tile: 4\d?px/);
  assert.match(block, /grid-template-columns: var\(--tile\) minmax\(0, 1fr\) var\(--go\)/);
  assert.match(block, /grid-template-areas: 'art title go' 'art desc go'/);
  assert.match(block, /\.slots-promo > \.foff-thumb/);
  assert.match(block, /orientation: landscape/);
  assert.match(block, /grid-template-columns: 1fr 1fr;/);
  // Desktop column rules must not be rewritten by the phone block.
  assert.doesNotMatch(block, /@media \(min-width: 900px\)/);
});

test('Games tab panel is marked games-tab and still lists every promo', () => {
  const home = read('client/src/Home.jsx');
  assert.match(home, /tabKey === 'games' \? 'games-tab'/);
  const start = home.indexOf("tabKey === 'games' ?");
  const slice = home.slice(start, start + 400);
  assert.match(slice, /data-test="lobby-games"/);
  assert.match(slice, /<BlackjackPromo \/>/);
  assert.match(slice, /<SlotsPromo \/>/);
  assert.match(slice, /<FoffPromo \/>/);
  assert.match(slice, /<ScumPromo \/>/);
  assert.match(slice, /<ElHaloPromo \/>/);
});

test('phone footer hides the long affiliation clause; house play-money line stays', () => {
  const shell = read('client/src/Shell.jsx');
  assert.match(shell, /Play money only\. <span className="place">Not affiliated with any casino, resort or golf course\.<\/span>/);
  const css = read('client/src/styles.css');
  assert.match(css, /\.legal \.dot, \.legal \.place \{ display: none; \}/);
});

test('SCUM card line stays as shipped', () => {
  const scum = read('client/src/scum/ScumCard.jsx');
  assert.match(scum, /You're skipped!/);
});
