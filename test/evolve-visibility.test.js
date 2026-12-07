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
import { Mines } from '../server/mines.js';
import { xpFor } from '../server/engine/creatures.js';
import { consentFor, healRequest, loadEn, saveEn, enKey, greeting, after } from '../client/src/bugcenter/script.js';
import EvoBadge, { evoBadgeText, stageName } from '../client/src/barn/evoBadge.js';
import { readyLine, clockInLine, newFormsOf, evoNewsLine, dyingLine, DYING_GO } from '../client/src/barn/evoNotes.js';
import { showDyingBanner } from '../client/src/shellNews.js';

// Before the surgery nothing a player reads may say what the surgery does.
const SECRET = /evolv|stage|level cap/i;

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
  assert.deepEqual([spec.from, spec.to, spec.capBefore, spec.capAfter], [0, 1, 13, 23]);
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
  assert.deepEqual((await call('GET', '/me')).body.dying?.name, 'Empusa', 'the app-wide dying banner has its bug');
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
  assert.equal((await call('GET', '/me')).body.dying, undefined, 'treated: no more dying banner');
  // The reveal was not seen yet, so the Barn and /me carry the note; the Bug Center's ack clears it.
  assert.equal((await call('GET', '/me')).body.evoNews?.form, 'empusa:1');
  await call('POST', '/barn/evo-news/ack', { bug: ok.body.evolved.id });
  assert.equal((await call('GET', '/me')).body.evoNews, undefined);
  assert.equal(service.store.players[me.id].bankroll, 500.5, 'the ack is free');
});

test('ready to evolve: the Barn and the mine office warn, ominously, without naming it, odds or bill', (t) => {
  const f = fixture(t);
  const { evolveReady: ready, level, name } = f.barn.view('kash').pen;
  assert.deepEqual(ready, { from: 0, to: 1, chance: 0.25, partner: true, capBefore: 13, capAfter: 23, bill: 3194.52 }, 'the server still knows; the words do not say');
  const barn = readyLine(name, ready, level), office = clockInLine({ name, ...ready }, level);
  assert.equal(barn, 'Pheropsophus II has started staring at the purple acid in the mines. Watch out for it.');
  assert.equal(office, 'WATCH OUT FOR THE PURPLE ACID. PHEROPSOPHUS II HAS BEEN STARING AT IT.');
  const second = { from: 1, to: 2, chance: 0.5, partner: true, capBefore: 23, capAfter: 30, parts: true };
  for (const line of [barn, office, readyLine('X', second), clockInLine({ name: 'X', ...second })]) {
    assert.doesNotMatch(line, SECRET); assert.doesNotMatch(line, /\$|in 4|half/i);
  }
  f.barn.doc.pens.kash.xp = xpFor(9); f.barn.save();
  assert.equal(f.barn.view('kash').pen.evolveReady, undefined, 'not before level 10');
  f.sicken();
  assert.equal(f.barn.view('kash').pen.evolveReady, undefined, 'and not once it has drunk it');
});

test('a bug at level 13 gets an actionable mine hint while its XP carries forward', (t) => {
  const f = fixture(t);
  f.barn.doc.pens.kash.xp = xpFor(14);
  f.barn.save();
  const { evolveReady: ready, level, name, xp, xpNext, abilities } = f.barn.view('kash').pen;
  assert.deepEqual([level, xp, xpNext], [13, xpFor(14), null]);
  assert.ok(abilities.find((move) => move.id === 'capstone')?.unlocked);
  const partner = readyLine(name, ready, level);
  const stall = readyLine(name, { ...ready, partner: false }, level);
  const mine = clockInLine({ name, ...ready }, level);
  assert.equal(partner, 'Take Pheropsophus II on an Acid Mines shift. It keeps staring at the purple acid.');
  assert.equal(stall, 'Make Pheropsophus II your partner, then take it to the Acid Mines. It keeps staring at the purple acid.');
  assert.equal(mine, 'CLOCK IN WITH PHEROPSOPHUS II. IT KEEPS STARING AT THE PURPLE ACID.');
  for (const line of [partner, stall, mine]) assert.doesNotMatch(line, SECRET);
});

test('the mine hint waits until a level 13 bug can come along', (t) => {
  const { barn, accounts, store, clock } = fixture(t);
  const mines = new Mines({ barn, accounts, store, now: () => clock.now, randInt: () => 0 });
  const ready = () => [Boolean(barn.view('kash').pen.evolveReady), Boolean(mines.evolveReadyOf('kash').evolveReady)];
  Object.assign(barn.doc.pens.kash, { xp: xpFor(13), faintedAt: clock.now });
  barn.save();
  assert.deepEqual(ready(), [false, false], 'fainted');
  barn.heal('kash', { pay: true });
  assert.deepEqual(ready(), [true, true], 'back from the Bug Center');
  barn.holdHeeshee('kash');
  assert.deepEqual(ready(), [false, false], 'held by the Heeshee');
  barn.releaseHeeshee('kash');
  assert.deepEqual(ready(), [true, true], 'back from the Heeshee');
});

test('a bug that drank the purple acid is dying: the urgent line, and a banner elsewhere until it is treated', (t) => {
  const f = fixture(t);
  assert.equal(f.barn.dyingOf('kash'), null);
  f.sicken();
  const dying = f.barn.dyingOf('kash');
  assert.equal(dying.name, 'Pheropsophus II');
  assert.equal(dyingLine(dying.name), "Pheropsophus II is dying. Go to the Bug Center immediately before it's too late.");
  assert.doesNotMatch(dyingLine(dying.name), SECRET);
  const me = { dying };
  assert.deepEqual(['/', '/table/abc', '/barn', '/barn/center', '/mines'].map((at) => showDyingBanner(me, at)), [true, true, false, false, false], 'the Barn, the shift report and the Bug Center say it in place');
  assert.equal(showDyingBanner(me, '/', { work: true }), false);
  f.barn.heal('kash', { confirmEvolve: true });
  assert.equal(f.barn.dyingOf('kash'), null, 'gone once treated');
});

test('before the surgery the player never reads evolve, stage or level cap', () => {
  const pen = { id: 3, stage: 'creature', name: 'Pheropsophus II', evo: 0, sick: true };
  const lines = [...greeting(pen), ...greeting({ ...pen, sick: false, taken: true, donors: [{ name: 'Spare' }] }), ...greeting({ ...pen, sick: false, taken: true, donors: [] })];
  for (const line of lines) assert.doesNotMatch(line.en, SECRET, line.en);
  const k = consentFor(pen, { from: 0, to: 1, capBefore: 13, capAfter: 23, bill: { had: 6389.04, took: 3194.52, left: 3194.52 } });
  for (const text of [k.title, k.button]) assert.doesNotMatch(text, SECRET);
  const src = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  const consent = src('../client/src/bugcenter/BugCenter.jsx').match(/function Consent\([\s\S]*?\n}\n/)[0];
  assert.doesNotMatch(consent.replace(/data-test="[^"]*"|className="[^"]*"/g, ''), /evolv|stageName|level cap|capBefore/i, 'the surgery screen shows no stage or cap');
  const sick = src('../client/src/mines/Mines.jsx').match(/function Sick\([\s\S]*?\n}\n/)[0];
  assert.match(sick, /'IS DYING'/); assert.match(sick, /DYING_GO\.toUpperCase\(\)/); assert.doesNotMatch(sick, /evolv/i);
  assert.equal(DYING_GO, "Go to the Bug Center immediately before it's too late.");
  const barn = src('../client/src/barn/Barn.jsx');
  assert.match(barn, /data-test="barn-sick"><p>\{dyingLine\(pen\.name\)\}<\/p>/);
  assert.match(barn, /pen\.sick \? 'dying' : 'fainted'/);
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

test('the 訳 toggle is on by default and remembered per player', () => {
  const box = new Map(), storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)) };
  assert.equal(loadEn(storage, 'kash'), true, 'English on by default, including with no saved preference');
  box.set('bba.centerEn.kash', '0');
  assert.equal(loadEn(storage, 'kash'), true, 'an old saved off does not stick');
  assert.equal(loadEn(storage, 'breiden'), true, 'someone else on the same phone keeps the default on');
  saveEn(storage, 'kash', false);
  assert.equal(loadEn(storage, 'kash'), false);
  assert.equal(loadEn(storage, 'breiden'), true, 'turning it off is remembered only for that player');
  saveEn(storage, 'kash', true);
  assert.equal(loadEn(storage, 'kash'), true);
  assert.equal(enKey('kash'), 'bba.centerEn.on.kash');
  assert.notEqual(enKey('kash'), 'bba.centerEn.kash');
  assert.equal(loadEn({ getItem: () => { throw new Error('private'); } }, 'kash'), true, 'private mode still defaults on');
});

test('the money and evolution lines are always in English too', () => {
  const sick = greeting({ stage: 'creature', name: 'Pheropsophus II', sick: true });
  assert.ok(sick.slice(2).every((line) => line.both), 'the purple lines');
  assert.equal(sick[2].en, 'Oh dear... Pheropsophus II is purple. It is dying.');
  const taken = greeting({ stage: 'creature', name: 'Bug', taken: true, donors: [] });
  assert.ok(taken.slice(2).every((line) => line.both));
  assert.ok(after({ name: 'Pheropsophus II', botched: null }).every((line) => line.both));
  assert.ok(after({ name: 'X', stage: 2, botched: 'polite', donor: { name: 'Spare' } }).every((line) => line.both));
});

test('the emergency-surgery screen names the exact cost; the button names the price', () => {
  const pen = { id: 3, name: 'Pheropsophus II', evo: 0 };
  const k = consentFor(pen, { from: 0, to: 1, capBefore: 13, capAfter: 23, bill: { had: 6389.04, took: 3194.52, left: 3194.52 } });
  assert.deepEqual(k, { name: 'Pheropsophus II', cost: { bill: { had: 6389.04, took: 3194.52, left: 3194.52 } }, title: 'Pheropsophus II needs emergency surgery', button: 'Pay $3,194.52 · Save it' });
  const parts = consentFor({ ...pen, evo: 1 }, { from: 1, to: 2, capBefore: 23, capAfter: 30, parts: true }, { id: 9, name: 'Spare' });
  assert.equal(parts.button, 'Hand over Spare · Save it');
  assert.deepEqual(healRequest(pen, { specialist: true, quote: 3194.52 }), { bug: 3, confirmEvolve: true, quote: 3194.52 });
  assert.deepEqual(healRequest(pen, { specialist: true, donor: 9 }), { bug: 3, confirmEvolve: true, donor: 9 });
  assert.equal(consentFor(pen, null), null);
  const consent = fs.readFileSync(new URL('../client/src/bugcenter/BugCenter.jsx', import.meta.url), 'utf8').match(/function Consent\([\s\S]*?\n}\n/)[0];
  assert.match(consent, /The specialist takes half your cash: <b>\{usd\(k\.cost\.bill\.took\)\}<\/b><small>You have \{usd\(k\.cost\.bill\.had\)\}\. No refunds\.<\/small>/);
  assert.match(consent, />Not now</);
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
