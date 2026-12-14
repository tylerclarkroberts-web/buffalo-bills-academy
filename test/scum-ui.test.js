// SCUM table UI: pass-vs-skip rules copy, a clear turn marker, and smooth card-flight (no remount on poll).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canDealNow, canStartDeal, catchUpFrom, seatXY } from '../client/src/scum/setup.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('catch-up starts after your own last move, wherever you made it; the clock, your bug and a forced pass are not yours', () => {
  const log = [
    { seq: 3, ev: { k: 'play', seat: 1, cards: ['5h'] } },
    { seq: 4, ev: { k: 'play', seat: 0, cards: ['9h'] } }, // mine, by hand
    { seq: 5, ev: { k: 'play', seat: 1, cards: ['Kd'] } },
    { seq: 6, ev: { k: 'pass', seat: 0, forced: true } }, // my seat, but I was not there
    { seq: 7, text: 'a line with no event' },
  ];
  assert.equal(catchUpFrom(log, 2, 0), 4, 'this browser last saw 2, but I played 4 somewhere else');
  assert.equal(catchUpFrom(log, 6, 0), 6, 'the cursor never goes backwards');
  assert.equal(catchUpFrom(log, 2, -1), 2, 'a spectator only has the cursor');
  assert.equal(catchUpFrom([{ seq: 9, ev: { k: 'play', seat: 0, bug: { name: 'Gus' } } }, { seq: 10, ev: { k: 'give', from: 0, auto: true } }], 2, 0), 2);
  assert.equal(catchUpFrom([{ seq: 9, ev: { k: 'tribute', from: 0, to: 1 } }, { seq: 10, ev: { k: 'give', from: 1, to: 0 } }], 2, 0), 9);
  assert.match(read('client/src/scum/ScumPage.jsx'), /seen\.current = catchUpFrom\(v\.log, /);
});

test('with fewer than 2 bots the primary action is Open lobby, not a disabled Open & deal', () => {
  assert.equal(canDealNow(0), false);
  assert.equal(canDealNow(1), false);
  assert.equal(canDealNow(2), true);
  assert.equal(canDealNow(3), true);
  const page = read('client/src/scum/ScumPage.jsx');
  assert.match(page, /canDealNow\(st\.bots\)/);
  assert.match(page, /data-test="scum-create">Open lobby →/);
  assert.match(page, /data-test="scum-create-deal">Open & deal →/);
  assert.doesNotMatch(page, /Needs 2 bots to deal right away/);
  assert.doesNotMatch(page, /disabled=\{!canDeal\}/);
  // With bots: ghost Open lobby + primary Open & deal. Without: a single primary Open lobby.
  const block = page.slice(page.indexOf('{canDeal'), page.indexOf('</div>', page.indexOf('{canDeal')));
  assert.match(block, /btn ghost small[\s\S]*data-test="scum-create">Open lobby<\/button>/);
  assert.match(block, /: <button className="btn primary"[\s\S]*data-test="scum-create">Open lobby →/);
  assert.equal((block.match(/data-test="scum-create-deal"/g) || []).length, 1);
});

test('Deal in the lobby waits until 3 players (seated humans plus reserved bots)', () => {
  assert.equal(canStartDeal(1, 0), false);
  assert.equal(canStartDeal(1, 1), false);
  assert.equal(canStartDeal(1, 2), true);
  assert.equal(canStartDeal(2, 1), true);
  assert.equal(canStartDeal(3, 0), true);
  const page = read('client/src/scum/ScumPage.jsx');
  assert.match(page, /disabled=\{busy \|\| !readyToDeal\}/);
  assert.match(page, /Invite friends with the link/);
});

test('the lobby Deal button actually deals, and a server rejection stays on screen (regression: Z5G38Q)', () => {
  const page = read('client/src/scum/ScumPage.jsx');
  const i = page.indexOf('data-test="scum-deal"');
  const btn = page.slice(page.lastIndexOf('<button', i), page.indexOf('</button>', i));
  assert.match(btn, /onClick=\{\(\) => post\('start'\)\}/, 'Deal must POST /start');
  // Move errors live apart from the poll error, which the 1.5s poll clears on every success.
  const post = page.slice(page.indexOf('const post = async'), page.indexOf('};', page.indexOf('const post = async')));
  assert.match(post, /setActErr\(e\.message/);
  assert.doesNotMatch(post, /setErr\(/);
  assert.match(page, /\(actErr \|\| err\) && <p className="error bj-err" role="alert"/);
});

test('the north seat leaves room above for the turn chip so it does not cover the status line', () => {
  const topTall = seatXY(2, 4, true).y;
  const topWide = seatXY(2, 4, false).y;
  assert.ok(topTall >= 18 && topTall <= 21, `tall north y should sit below the status line and above the pile, got ${topTall}`);
  assert.ok(topWide >= 18, `wide north y should sit well below the status line, got ${topWide}`);
  const botTall = seatXY(0, 4, true).y;
  const botWide = seatXY(0, 4, false).y;
  assert.ok(botTall <= 86, `tall south y should stay above the hand, got ${botTall}`);
  assert.ok(botWide <= 88, `wide south y should stay above the hand, got ${botWide}`);
});
