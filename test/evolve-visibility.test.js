// Evolution you can see coming and see happen: the specialist's bill is quoted and agreed before a cent moves, the
// Barn and the mine office say a bug is ready, a missed reveal leaves a one-time note, the 訳 toggle is remembered per
// player, and a stage is a badge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, BOTCH_ODDS, EVO_NEWS_SINCE, billOf } from '../server/barn.js';
import { xpFor } from '../server/engine/creatures.js';
import { consentFor, healRequest, loadEn, saveEn, enKey, greeting, after } from '../client/src/bugcenter/script.js';
import EvoBadge, { evoBadgeText, stageName } from '../client/src/barn/evoBadge.js';
import { readyLine, clockInLine, oddsText, newFormsOf, evoNewsLine } from '../client/src/barn/evoNotes.js';

const NOW = Date.parse('2026-12-01T17:00:00Z');

function fixture(t, bankroll = 6389.04) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-evo-vis-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: NOW }, now = () => clock.now;
  const store = new Store(dir);
  const accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0), evoInt: (n) => (n === BOTCH_ODDS ? 1 : 0) });
  const player = store.players.kash = { id: 'kash', name: 'Kash', kind: 'password', login: { username: 'kash' }, createdAt: NOW - 30 * 86400e3 };
  accounts.ensure(player); player.bankroll = bankroll; store.savePlayers();
  barn.layEgg('kash'); clock.now += 2000; barn.view('kash');
  Object.assign(barn.doc.pens.kash, { species: 'pheropsophus', name: 'Pheropsophus II', xp: xpFor(10) + 20 });
  barn.save();
  const sicken = () => { Object.assign(barn.doc.pens.kash, { sick: clock.now, faintedAt: clock.now, faintedIn: 'purple' }); barn.save(); };
  return { clock, store, accounts, barn, player, sicken };
}

test('no charge before consent: a bare heal, the ordinary heal button and a stale quote all leave the cash alone', (t) => {
  const f = fixture(t);
  f.sicken();
  const ledger = () => (f.player.txns || []).length;
  const before = ledger();
  assert.throws(() => f.barn.heal('kash'), (e) => e.code === 'specialist_required');
  assert.throws(() => f.barn.heal('kash', { mode: 'heal' }), (e) => e.code === 'specialist_required');
  assert.throws(() => f.barn.heal('kash', { pay: true }), (e) => e.code === 'specialist_required');
  const spec = f.barn.view('kash').pen.specialist;
  assert.deepEqual(spec.bill, { had: 6389.04, took: 3194.52, left: 3194.52 }, 'the consent screen quotes the exact bill');
  assert.deepEqual([spec.from, spec.to, spec.capBefore, spec.capAfter], [0, 1, 9, 23]);
  f.player.bankroll = 7000; // a payout lands while the consent screen is up
  assert.throws(() => f.barn.heal('kash', { confirmEvolve: true, quote: 3194.52 }), (e) => e.code === 'bill_changed' && /3500\.00/.test(e.message));
  assert.equal(f.player.bankroll, 7000);
  assert.equal(ledger(), before);
  assert.equal(f.barn.doc.pens.kash.evo ?? 0, 0);
  assert.ok(f.barn.doc.pens.kash.sick, 'still sick, still waiting for the specialist');
  // The button: the quote shown is the amount taken, to the cent.
  const quote = f.barn.view('kash').pen.specialist.bill.took;
  const r = f.barn.heal('kash', healRequest({ id: f.barn.view('kash').pen.id }, { specialist: true, quote }));
  assert.equal(r.cost, quote);
  assert.equal(f.player.bankroll, 3500);
  assert.equal(f.barn.doc.pens.kash.evo, 1);
  assert.equal(billOf(7000).took, 3500, 'the bill itself is unchanged: half the cash, rounded down to the cent');
});

test('HTTP: /barn/heal on a sick bug is 409 without confirmEvolve and moves no money; with it and the quote it evolves', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-evo-vis-http-'));
  const { app, service, shutdown } = createApp({ dataDir, devLogin: true, now: () => NOW, env: {} });
  const server = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
  const root = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); shutdown(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const login = await fetch(root + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Kash', email: 'kash-vis@x.test' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (m, u, b) => { const r = await fetch(root + '/api' + u, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json() }; };
  const me = (await call('GET', '/me')).body;
  service.accounts.change(service.store.players[me.id], 1001 - service.store.players[me.id].bankroll, 'dev', 'test bankroll');
  const at = service.now();
  service.barn.doc.pens[me.id] = { stage: 'creature', name: 'Empusa', species: 'empusa', eggAt: at, bornAt: at, caughtAt: at, fedAt: at, dayXpAt: at, xp: xpFor(12), cap: 9, sick: at, faintedAt: at, faintedIn: 'purple', combatVersion: 1, cool: {}, stats: { hunger: { v: 80, at }, mood: { v: 80, at }, clean: { v: 80, at } } };
  service.barn.save();
  const txns = (service.store.players[me.id].txns || []).length;
  const bare = await call('POST', '/barn/heal', {});
  assert.equal(bare.status, 409);
  assert.equal(bare.body.code, 'specialist_required');
  const stale = await call('POST', '/barn/heal', { confirmEvolve: true, quote: 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 'bill_changed');
  assert.equal(service.store.players[me.id].bankroll, 1001);
  assert.equal((service.store.players[me.id].txns || []).length, txns);
  const quote = (await call('GET', '/barn')).body.pen.specialist.bill.took;
  assert.equal(quote, 500.5);
  const ok = await call('POST', '/barn/heal', { confirmEvolve: true, quote });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.cost, 500.5);
  assert.equal(service.store.players[me.id].bankroll, 500.5);
  // The reveal was not seen yet, so the Barn and /me carry the note; the Bug Center's ack clears it.
  assert.equal((await call('GET', '/me')).body.evoNews?.form, 'empusa:1');
  await call('POST', '/barn/evo-news/ack', { bug: ok.body.evolved.id });
  assert.equal((await call('GET', '/me')).body.evoNews, undefined);
  assert.equal(service.store.players[me.id].bankroll, 500.5, 'the ack is free');
});

test('ready to evolve: the Barn view and the mine office give the odds a shift and today\'s half-cash bill', (t) => {
  const f = fixture(t);
  const ready = f.barn.view('kash').pen.evolveReady;
  assert.deepEqual(ready, { from: 0, to: 1, chance: 0.25, partner: true, capBefore: 9, capAfter: 23, bill: 3194.52 });
  assert.equal(readyLine('Pheropsophus II', ready), 'Pheropsophus II is ready to evolve. Each mine shift, 1 in 4 it drinks the purple acid. The specialist then takes half your cash ($3,194.52 today).');
  assert.match(clockInLine({ name: 'Pheropsophus II', ...ready }), /^PHEROPSOPHUS II IS READY TO EVOLVE\. 1 IN 4 CHANCE IT DRINKS THE PURPLE ACID\. THEN THE BUG CENTER BILLS HALF YOUR CASH \(\$3,194\.52\)\.$/);
  assert.deepEqual([oddsText(0.5), oddsText(1), oddsText(0.3)], ['2 in 4', 'every', '30%']);
  f.barn.doc.pens.kash.xp = xpFor(9); f.barn.save();
  assert.equal(f.barn.view('kash').pen.evolveReady, undefined, 'not before level 10');
  f.sicken();
  assert.equal(f.barn.view('kash').pen.evolveReady, undefined, 'and not once it is already evolving');
});

test('a missed reveal leaves one "evolved!" note, newest first, pinned in the Bugdex; old evolutions stay quiet', (t) => {
  const f = fixture(t);
  f.sicken();
  const r = f.barn.heal('kash', { confirmEvolve: true });
  const news = f.barn.view('kash').evoNews;
  assert.deepEqual(news, { id: r.evolved.id, name: 'Pheropsophus II', species: 'pheropsophus', botched: null, stage: 1, form: 'pheropsophus:1', generic: true });
  assert.equal(evoNewsLine(news), 'Pheropsophus II evolved! New form added to your Bugdex.');
  assert.deepEqual(newFormsOf(f.barn.view('kash').stable.bugs, f.clock.now), ['pheropsophus:1']);
  assert.deepEqual(newFormsOf(f.barn.view('kash').stable.bugs, f.clock.now + 8 * 86400e3), [], 'pinned for a week');
  f.barn.ackEvoNews('kash', r.evolved.id);
  assert.equal(f.barn.view('kash').evoNews, undefined);
  f.barn.doc.pens.kash.evoNewsSeen = undefined; f.barn.doc.pens.kash.evolvedAt = EVO_NEWS_SINCE - 1; f.barn.save();
  assert.equal(f.barn.view('kash').evoNews, undefined, 'evolutions from before the note existed are not announced');
});

test('the 訳 toggle is remembered per player', () => {
  const box = new Map(), storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)) };
  assert.equal(loadEn(storage, 'kash'), false, 'Japanese by default');
  saveEn(storage, 'kash', true);
  assert.equal(loadEn(storage, 'kash'), true);
  assert.equal(loadEn(storage, 'breiden'), false, 'someone else on the same phone keeps their own');
  saveEn(storage, 'kash', false);
  assert.equal(loadEn(storage, 'kash'), false);
  assert.equal(enKey('kash'), 'bba.centerEn.kash');
  assert.equal(loadEn({ getItem: () => { throw new Error('private'); } }, 'kash'), false);
});

test('the money and evolution lines are always in English too', () => {
  const sick = greeting({ stage: 'creature', name: 'Pheropsophus II', sick: true });
  assert.ok(sick.slice(2).every((line) => line.both), 'the purple lines');
  assert.match(sick[2].en, /is evolving/);
  const taken = greeting({ stage: 'creature', name: 'Bug', taken: true, donors: [] });
  assert.ok(taken.slice(2).every((line) => line.both));
  assert.ok(after({ name: 'Pheropsophus II', botched: null }).every((line) => line.both));
  assert.ok(after({ name: 'X', stage: 2, botched: 'polite', donor: { name: 'Spare' } }).every((line) => line.both));
});

test('the consent screen says what changes and the exact cost; the button names the price', () => {
  const pen = { id: 3, name: 'Pheropsophus II', evo: 0 };
  const k = consentFor(pen, { from: 0, to: 1, capBefore: 9, capAfter: 23, bill: { had: 6389.04, took: 3194.52, left: 3194.52 } });
  assert.deepEqual([k.from, k.to, k.capBefore, k.capAfter, k.cost.bill.took, k.button], [0, 1, 9, 23, 3194.52, 'Pay $3,194.52 · Evolve']);
  const parts = consentFor({ ...pen, evo: 1 }, { from: 1, to: 2, capBefore: 23, capAfter: 30, parts: true }, { id: 9, name: 'Spare' });
  assert.equal(parts.button, 'Hand over Spare · Evolve');
  assert.deepEqual(healRequest(pen, { specialist: true, quote: 3194.52 }), { bug: 3, confirmEvolve: true, quote: 3194.52 });
  assert.deepEqual(healRequest(pen, { specialist: true, donor: 9 }), { bug: 3, confirmEvolve: true, donor: 9 });
  assert.equal(consentFor(pen, null), null);
});

test('the EVOLVED badge renders as its own pill, not numerals after a name', () => {
  const html = renderToStaticMarkup(React.createElement(EvoBadge, { evo: 1 }));
  assert.match(html, /^<span class="evo-badge" data-test="evo-badge"[^>]*>★ EVOLVED · Stage II<\/span>$/);
  assert.match(renderToStaticMarkup(React.createElement(EvoBadge, { evo: 2, botched: 'polite', small: true, test: 'barn-evo' })), /class="evo-badge small botched" data-test="barn-evo"[^>]*>★ EVOLVED · Stage III, more or less</);
  assert.equal(renderToStaticMarkup(React.createElement(EvoBadge, { evo: 0 })), '');
  assert.deepEqual([evoBadgeText(1), stageName(0), stageName(2)], ['★ EVOLVED · Stage II', 'Stage I', 'Stage III']);
  const barn = fs.readFileSync(new URL('../client/src/barn/Barn.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(barn, /'Stage III' : 'Stage II'/, 'the Barn uses the badge');
  assert.match(barn, /<EvoBadge evo=\{pen\.evo\} botched=\{pen\.botched\} test="barn-evo" \/>/);
});

test('the app-wide "evolved!" banner steps aside on the Barn, which shows the note in place', async () => {
  const { showEvoNewsBanner } = await import('../client/src/shellNews.js');
  const me = { evoNews: { generic: true, name: 'Pheropsophus II', form: 'pheropsophus:1' } };
  assert.deepEqual(['/', '/barn', '/barn/', '/barn/center', '/mines'].map((at) => showEvoNewsBanner(me, at)), [true, false, false, false, true]);
  assert.equal(showEvoNewsBanner({ evoNews: { name: 'Breiden bug' } }, '/barn'), true, 'Breiden\'s recap still shows everywhere but the Bug Center');
});
