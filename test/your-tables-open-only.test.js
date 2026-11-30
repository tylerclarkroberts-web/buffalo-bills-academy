// Your tables on the lobby lists open games only: no Open / Closed / All switch, and tab counts match the list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const home = read('client/src/Home.jsx');
const css = read('client/src/styles.css');
const app = read('client/src/App.jsx');

test('Your tables has no Open / Closed / All filter', () => {
  assert.doesNotMatch(home, /tableFilter|setTableFilter|table-filters/);
  assert.doesNotMatch(home, /\['open', 'Open'/);
  assert.doesNotMatch(home, /View (closed|finished) tables/);
  assert.doesNotMatch(home, /No \$\{poker \? 'closed' : 'finished'\}/);
  assert.doesNotMatch(css, /\.table-filters/);
});

test('Your tables lists and counts only open tables', () => {
  assert.match(home, /const isOpenTable = \(t\) => !\[\s*'closed', 'over'\s*\]\.includes\(t\.status\)/);
  assert.match(home, /const openTables = \(tables\) => tables\.filter\(isOpenTable\)/);
  assert.match(home, /No open \{label.toLowerCase\(\)\} tables\./);
  assert.match(home, /openTables\(g\.tables\)\.length/);
  assert.match(home, /openTables\(games\[key\]\.tables\)\.length/);
  assert.match(home, /const shown = open;/);
});

test('old closed/all query params still open the lobby on open tables', () => {
  // App only forwards ?tab= to Home; ?filter= / ?status= / ?tables= closed or all are unused and fall back to open.
  assert.match(app, /tab=\{query\.get\('tab'\) \|\| undefined\}/);
  assert.doesNotMatch(app, /query\.get\('filter'|query\.get\('status'|query\.get\('tables'/);
  assert.match(home, /Old \?filter=closed \/ \?filter=all/);
});
