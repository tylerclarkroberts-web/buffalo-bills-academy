// The Barn Trade tab when the Foreman's standing buyouts are switched off on the server (live patch:
// STANDING_BUYOUTS_OPEN = false). The server then leaves standingPays out of the trade view's bounty, and the
// Foreman block must render without it instead of crashing the whole tab. Committed server keeps buyouts open.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, STANDING_BOUNTY } from '../server/barn.js';
import { Trades } from '../server/trades.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Thumb = () => null;
let vite, Foreman;
before(async () => {
  vite = await createServer({ root, configFile: path.join(root, 'vite.config.js'), logLevel: 'silent', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  ({ Foreman } = await vite.ssrLoadModule('/client/src/barn/Trades.jsx'));
});
after(async () => { await vite?.close(); });
const render = (b) => renderToStaticMarkup(React.createElement(Foreman, { b, Thumb, busy: false, act: async () => true }));

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-trade-closed-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = () => Date.parse('2031-06-15T18:00:00Z');
  const store = new Store(dir), accounts = new Accounts({ store, now });
  for (const [id, name] of [['a', 'Ann'], ['b', 'Ben']]) store.players[id] = { id, name, bankroll: 1000, txns: [] };
  store.savePlayers();
  const barn = new Barn({ store, accounts, now, incubateMs: 1 });
  return { store, accounts, barn, trades: new Trades({ store, accounts, barn, now }) };
}

/** The live shape with standing buyouts off: standingBugs emptied, standingPays and rarePay left out. */
const closed = (bounty) => { const { standingPays, rarePay, ...rest } = bounty; return { ...rest, standingBugs: [], rareBugs: [] }; };

test('Foreman block renders with standingPays missing: no standing prices, daily ask kept, no crash', () => {
  const b = { type: 'fire', next: 'water', pays: { 1: 300, 2: 400, 3: 550 }, sold: null, standingBugs: [],
    bugs: [{ id: 11, name: 'Cinder', species: 'cinder', level: 3, pay: 300 }], rareBugs: [] };
  const html = render(b);
  assert.match(html, /data-test="bounty"/);
  assert.doesNotMatch(html, /tr-prices|bounty-standing/, 'standing price line is hidden');
  assert.match(html, /data-test="bounty-today"/);
  assert.match(html, /\$300 \/ \$400/, 'daily price shown as the whole pay, not a bonus over a standing price');
  assert.equal((html.match(/data-test="bounty-bug"/g) || []).length, 1, 'daily bonus bug still offered');
});

test('Foreman block with standingPays missing and nothing to sell, a spent day, and no bounty at all', () => {
  const empty = render({ type: 'fire', next: 'water', pays: { 1: 300, 2: 400, 3: 550 }, sold: null, bugs: [], standingBugs: [] });
  assert.doesNotMatch(empty, /tr-prices/);
  assert.match(empty, /Nothing he wants today/);
  const spent = render({ type: 'fire', next: 'water', pays: { 1: 300, 2: 400, 3: 550 }, sold: { name: 'Cinder', paid: 300 }, bugs: [], standingBugs: [] });
  assert.match(spent, /bonus is spent/);
  assert.equal(render(undefined), '');
  assert.equal(render(null), '');
});

test('with standingPays present the Foreman block is unchanged: standing prices and standing spares shown', () => {
  const b = { type: 'fire', next: 'water', pays: { 1: 300, 2: 400, 3: 550 }, standingPays: STANDING_BOUNTY, sold: null,
    bugs: [{ id: 11, name: 'Cinder', species: 'cinder', level: 3, pay: 300 }],
    standingBugs: [{ id: 12, name: 'Pebble', species: 'pebble', level: 2, pay: STANDING_BOUNTY[1] }] };
  const html = render(b);
  assert.match(html, /class="small num tr-prices"/);
  assert.match(html, new RegExp(`Common \\$[\\d,.]*${STANDING_BOUNTY[1]}`));
  assert.match(html, /\+\$[\d,.]*150/, 'bonus over the standing price');
  assert.equal((html.match(/data-test="bounty-bug"/g) || []).length, 2);
  const none = render({ ...b, bugs: [], standingBugs: [] });
  assert.match(none, /No spares to sell/);
});

test('trade view carries the bounty; player-to-player post, buy, offer and accept work, and the view renders closed', (t) => {
  const { barn, trades } = setup(t);
  let n = 0;
  const keep = (who) => { n += 1; return barn.adopt(who, { wildId: `w${n}`, battleId: `b${n}`, species: 'pyrops', level: 5 }); };
  keep('a'); keep('a'); const posted = keep('b'); keep('b');
  trades.post('b', { bug: posted.eggAt || posted.bornAt, ask: 300 });
  let view = trades.view('a');
  assert.equal(view.listings.length, 1, 'posted bug shows on the Market');
  assert.ok(view.bounty, 'trade view includes the Foreman bounty');
  trades.buy('a', view.listings[0].id, 300);
  view = trades.view('a');
  assert.equal(view.listings.length, 0);
  assert.ok(view.history.length >= 1, 'the purchase lands in History');
  const mine = barn.bugs('a')[0];
  trades.propose('a', { to: 'b', give: [mine.eggAt || mine.bornAt], want: [] });
  const [offer] = trades.view('b').incoming;
  assert.ok(offer, 'offer reaches the other player');
  trades.accept('b', offer.id);
  for (const who of ['a', 'b']) {
    const v = trades.view(who);
    for (const key of ['listings', 'incoming', 'outgoing', 'history', 'mine', 'players']) assert.ok(key in v, `trade view has ${key}`);
    // Whatever the server sends, the Foreman block renders the closed (no standingPays) shape without throwing.
    assert.match(render(closed(v.bounty)), /data-test="bounty"/);
    assert.doesNotMatch(render(closed(v.bounty)), /tr-prices/);
  }
  // Every read of standingPays in the client is guarded by the standingOpen check or optional chaining.
  const src = fs.readFileSync(path.join(root, 'client/src/barn/Trades.jsx'), 'utf8');
  const bare = src.split('\n').filter((l) => /b\.standingPays\[/.test(l) && !/standingOpen \?/.test(l));
  assert.deepEqual(bare, []);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'server/barn.js'), 'utf8'), /STANDING_BUYOUTS_OPEN\s*=\s*false/, 'the live-only switch stays out of GitHub');
});
