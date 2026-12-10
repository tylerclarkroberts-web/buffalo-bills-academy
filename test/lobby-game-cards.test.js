// The lobby's right-hand game cards (Blackjack ... Thorax Throwdown) must stay clickable in a short desktop window.
// .lb-games is display:contents, so a `.lb-col > .lb-slots { flex: 0 0 auto }` rule never reached the cards: with eight of them
// they all shrank, and each card's overflow:hidden clipped its button. The real click test is scripts/e2e-lobby-cards.mjs
// (it needs a browser); these checks keep the CSS and the card list from drifting back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'client/src/styles.css'), 'utf8');
const home = fs.readFileSync(path.join(root, 'client/src/Home.jsx'), 'utf8');

/** The declarations of the first top-level rule with exactly this selector. */
const rule = (selector) => {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `styles.css has a ${selector} rule`);
  return css.slice(at, css.indexOf('}', at));
};

test('every lobby game card is in the right-hand column, each with a go button', () => {
  const m = home.match(/<div className="lb-games">([\s\S]*?)<\/div>/);
  assert.ok(m, 'the wide lobby has a .lb-games list');
  const cards = [...m[1].matchAll(/<(\w+Card) \/>/g)].map((x) => x[1]);
  assert.deepEqual(cards, ['BlackjackCard', 'SlotsCard', 'FoffCard', 'ScumCard', 'ElHaloCard', 'BichosCard', 'ColoniaCard', 'ThrowdownCard']);
});

test('the game cards never shrink, so a short window cannot squash them and clip their buttons', () => {
  assert.match(rule('.lb-games > .lb-card'), /flex:\s*0 0 auto/);
});

test('the right-hand column scrolls instead of clipping when the window is very short', () => {
  assert.match(rule('.lb-games-col'), /overflow-y:\s*auto/);
});

test('the cards go one row each while the column is shorter than eight full cards (art and blurb hidden)', () => {
  assert.match(css, /\.lb-games-col \{ container: lbgames \/ size; \}/);
  const q = css.indexOf('@container lbgames (max-height: 1000px) {');
  assert.ok(q >= 0, 'a compact-row container query for the games column');
  const body = css.slice(q, css.indexOf('\n}\n', q));
  assert.match(body, /\.lb-card \{ flex-direction: row;/);
  assert.match(body, /\.sp-desc/);
  assert.match(body, /\.foff-thumb/);
});
