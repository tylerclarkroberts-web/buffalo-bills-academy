// Phone Hold'em tables: the "Next table you're up in" prompt must not sit on the Menu button (portrait) or the
// Play/Players/Log/You tabs (landscape), and the header must keep the account chip on screen while the Turns pill shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../client/src/turns/turns.css', import.meta.url), 'utf8');

function block(header) {
  const i = css.indexOf(header);
  assert.ok(i >= 0, `missing ${header}`);
  let depth = 0;
  for (let j = css.indexOf('{', i); j < css.length; j++) {
    if (css[j] === '{') depth++;
    if (css[j] === '}' && --depth === 0) return css.slice(i, j + 1);
  }
  throw new Error('unbalanced');
}

test('portrait phones: next-table prompt sits below the table header and tabs', () => {
  const b = block('@media (max-width: 760px) and (orientation: portrait)');
  const m = b.match(/body:has\(\.tp\) \.turns-next \{ top: calc\((\d+)px/);
  assert.ok(m, 'portrait rule for Hold\'em tables');
  // tabs end around 172px even when a long tourney level name wraps; the old spot (56px) covered Menu.
  assert.ok(Number(m[1]) >= 174, `prompt top ${m[1]}px would overlap the tabs`);
});

test('landscape phones: next-table prompt sits below the side tabs', () => {
  const b = block('@media (orientation: landscape) and (max-height: 500px)');
  assert.match(b, /body:has\(\.tp-land\) \.turns-next \{ top: auto; bottom: \d+px/);
});

test('phone header with the Turns pill keeps the account chip from collapsing', () => {
  assert.match(css, /\.topbar:has\(\.turns-pill\) \.acct \{ flex: none; \}/);
});
