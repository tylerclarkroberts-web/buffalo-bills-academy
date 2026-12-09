// Arcade routes (/bichos, /elhalo, /foff) render inside Shell so the top nav bar stays visible and clickable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleWorkHotkey, setWork, getModes } from '../client/src/modes/store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('App renders Bichos, El Halo, and Foff inside Shell instead of bypassing it', () => {
  const app = read('client/src/App.jsx');
  const head = app.slice(0, app.indexOf('let page;'));
  assert.doesNotMatch(head, /return .*<(Foff|ElHalo|Bichos)\b/);
  const tail = app.slice(app.indexOf('let page;'));
  assert.match(tail, /path === '\/foff'.*<Foff \/>/s);
  assert.match(tail, /path === '\/elhalo'.*<ElHalo \/>/s);
  assert.match(tail, /else if \(bx\).*<Bichos\b/s);
  assert.match(tail, /return <Shell path=\{path\}>\{page\}<\/Shell>;/);
});

test('Shell keeps arcade mode distraction-free and isolated under the topbar', () => {
  const shell = read('client/src/Shell.jsx');
  assert.ok(shell.includes("const arcade = /^\\/(bichos|colonia|elhalo|foff|party|throwdown)(\\/|$)/.test(path);"));
  assert.match(shell, /className=\{`app\$\{arcade \? ' arcade' : ''\}`\}/);
  assert.match(shell, /\{!arcade && <Fawn \/>\}/);
  const css = read('client/src/styles.css');
  assert.match(css, /\.app\.arcade \{ grid-template-rows: auto minmax\(0, 1fr\); \}/);
  assert.match(css, /\.app\.arcade > \.stage \{ isolation: isolate; z-index: 1; \}/);
});

test('Bichos, El Halo inline, and Foff fill the stage instead of fixed inset 0 over topbar', () => {
  const bxCss = read('client/src/bichos/bichos.css');
  assert.match(bxCss, /\.bx-root\s*\{[^}]*position:\s*absolute;\s*inset:\s*0;/s);
  const elPage = read('client/src/mines/elhalo/ElHaloPage.jsx');
  assert.match(elPage, /<ElHaloRoom[^>]*\binline\b/);
  const elCss = read('client/src/mines/elhalo/elhalo.css');
  assert.match(elCss, /\.mines\.elh-page\s*\{[^}]*position:\s*absolute;\s*inset:\s*0;/s);
  assert.match(elCss, /\.m-doom\.elh-inline\s*\{[^}]*position:\s*absolute;\s*inset:\s*0;/s);
  const foffCss = read('client/src/foff/foff.css');
  assert.match(foffCss, /\.foff\s*\{[^}]*position:\s*absolute;\s*inset:\s*0;/s);
  assert.match(foffCss, /\.foff-gate\s*\{[^}]*position:\s*absolute;\s*inset:\s*0;/s);
});

test('pressing W in Bichos never turns Work Mode on', () => {
  setWork(false);
  const emptyDoc = { querySelector: () => null };
  const keyW = { key: 'w', target: { tagName: 'BODY' }, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} };
  for (const p of ['/bichos', '/bichos/', '/bichos/ABCD', '/bichos/ABCD?x=1']) {
    assert.equal(handleWorkHotkey(keyW, p, emptyDoc), false, p);
  }
  assert.equal(getModes().work, false);
});
