// Colonia win cash: a won table pays the winner's bankroll through accounts.change, once, on top of the Barn XP.
// Covered here: the amounts (CPU vs friends), the daily caps, a table the other side never played in paying nothing,
// a stranded intent being finished exactly once, the ledger line acting as the receipt, and the guards (no accounts,
// a CPU winner, a seat with no wallet).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Colonia, WIN_CASH, CPU_WIN_CASH_PER_DAY, WIN_CASH_TYPE } from '../server/colonia/index.js';
import { reachable } from '../server/colonia/rules.js';

const client = (base, token) => {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : '{}' });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
};

async function fixture(t, clock = Date.UTC(2026, 11, 2, 18, 0, 0)) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'colonia-cash-'));
  const app = createApp({ dataDir, env: { ...process.env, COLONIA_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => {
    const r = await anon.post('/players', { name });
    app.service.accounts.ensure(app.service.store.players[r.body.id]);
    return { ...r.body, api: client(base, r.body.token) };
  };
  const bank = (p) => app.service.store.players[p.id].bankroll;
  return { app, mk, bank };
}

/** Put one of seat 0's grunts on seat 1's capital and clear seat 1 off the board: the next capture by seat 0 wins. */
function forceWin(tbl) {
  const cap = tbl.state.mounds.find((m) => m.cap === 1);
  tbl.state.units = tbl.state.units.filter((u) => u.owner !== 1);
  const finisher = { id: tbl.state.nextId++, type: 'grunt', owner: 0, x: cap.x, y: cap.y, hp: 10, moved: false, acted: false };
  tbl.state.units.push(finisher);
  return finisher;
}

test('a win against the CPU pays $200 to the bankroll, and the Barn XP is untouched', async (t) => {
  const { app, mk, bank } = await fixture(t);
  const ty = await mk('Tyler');
  app.service.barn.adopt(ty.id, { wildId: 'w-cash-1', battleId: 'b-cash-1', species: 'manticora', level: 3 });
  const before = bank(ty), xpBefore = app.service.barn.bugs(ty.id)[0].xp || 0;
  const g = (await ty.api.post('/colonia/tables', { mode: 'cpu', win: 'might' })).body;
  const tbl = app.colonia.doc.tables[g.code];
  const finisher = forceWin(tbl);
  const won = (await ty.api.post(`/colonia/tables/${g.code}/act`, { k: 'capture', id: finisher.id })).body;
  assert.equal(won.status, 'over');
  assert.equal(won.result.cash.cash, WIN_CASH.cpu);
  assert.equal(won.result.cash.capped, undefined);
  assert.equal(won.result.cashPending, undefined, 'the pending intent never leaves the server');
  assert.equal(won.result.xp.xp, 30, 'the +30 XP still lands');
  assert.equal(bank(ty), before + WIN_CASH.cpu);
  assert.equal(app.service.barn.bugs(ty.id)[0].xp, xpBefore + 30);
  const txns = app.service.store.players[ty.id].txns.filter((x) => x.type === WIN_CASH_TYPE);
  assert.equal(txns.length, 1, 'one ledger line');
  assert.ok(txns[0].note.includes(`[${g.code}]`), 'the line names the table');
});

test('the daily cash cap stops a second vs-CPU win paying, while XP keeps its own cap', async (t) => {
  const { app, mk, bank } = await fixture(t);
  const ty = await mk('Tyler');
  app.service.barn.adopt(ty.id, { wildId: 'w-cash-2', battleId: 'b-cash-2', species: 'manticora', level: 3 });
  const win = async () => {
    const g = (await ty.api.post('/colonia/tables', { mode: 'cpu', win: 'might' })).body;
    const finisher = forceWin(app.colonia.doc.tables[g.code]);
    return (await ty.api.post(`/colonia/tables/${g.code}/act`, { k: 'capture', id: finisher.id })).body;
  };
  const first = await win(), afterFirst = bank(ty);
  assert.equal(first.result.cash.cash, WIN_CASH.cpu);
  const second = await win();
  assert.equal(second.result.cash.capped, true);
  assert.equal(second.result.cash.cash, 0);
  assert.equal(second.result.cash.cap, CPU_WIN_CASH_PER_DAY);
  assert.equal(bank(ty), afterFirst, 'no second payment the same Denver day');
  assert.equal(second.result.xp.xp, 30, 'XP has its own, wider cap');
});

test('a win between friends pays $600 once both sides have played a go', async (t) => {
  const { app, mk, bank } = await fixture(t);
  const ty = await mk('Tyler'), sam = await mk('Sam');
  const g = (await ty.api.post('/colonia/tables', { mode: 'friends', win: 'might' })).body;
  await sam.api.post(`/colonia/tables/${g.code}/join`);
  await ty.api.post(`/colonia/tables/${g.code}/start`);
  const tbl = app.colonia.doc.tables[g.code];
  await ty.api.post(`/colonia/tables/${g.code}/act`, { k: 'end' });
  const samUnit = tbl.state.units.find((u) => u.owner === 1), to = reachable(tbl.state, samUnit)[0];
  assert.ok(to, 'Sam has somewhere to walk');
  await sam.api.post(`/colonia/tables/${g.code}/act`, { k: 'move', id: samUnit.id, x: to.x, y: to.y });
  await sam.api.post(`/colonia/tables/${g.code}/act`, { k: 'end' });
  const before = bank(ty), samBefore = bank(sam);
  const finisher = forceWin(tbl);
  const won = (await ty.api.post(`/colonia/tables/${g.code}/act`, { k: 'capture', id: finisher.id })).body;
  assert.equal(won.status, 'over');
  assert.equal(won.result.cash.cash, WIN_CASH.friends);
  assert.equal(won.result.cash.kind, 'friends');
  assert.equal(bank(ty), before + WIN_CASH.friends);
  assert.equal(bank(sam), samBefore, 'losing pays nothing');
});

test('a table the other side never played in pays no cash', async (t) => {
  const { app, mk, bank } = await fixture(t);
  const ty = await mk('Tyler'), sam = await mk('Sam');
  const g = (await ty.api.post('/colonia/tables', { mode: 'friends', win: 'might' })).body;
  await sam.api.post(`/colonia/tables/${g.code}/join`);
  await ty.api.post(`/colonia/tables/${g.code}/start`);
  const tbl = app.colonia.doc.tables[g.code];
  const before = bank(ty);
  const finisher = forceWin(tbl);
  const won = (await ty.api.post(`/colonia/tables/${g.code}/act`, { k: 'capture', id: finisher.id })).body;
  assert.equal(won.status, 'over');
  assert.equal(won.result.cash, undefined, 'a walkover pays nothing');
  assert.equal(bank(ty), before);
});

test('a stranded intent is paid exactly once, and the ledger line is the receipt', async (t) => {
  const { app, mk, bank } = await fixture(t);
  const ty = await mk('Tyler');
  const g = (await ty.api.post('/colonia/tables', { mode: 'cpu', win: 'might' })).body;
  const finisher = forceWin(app.colonia.doc.tables[g.code]);
  await ty.api.post(`/colonia/tables/${g.code}/act`, { k: 'capture', id: finisher.id });
  const paid = bank(ty);

  // a crash after the money landed but before the table was saved: the intent is back and the ledger line is there
  const tbl = app.colonia.doc.tables[g.code];
  tbl.result.cash = undefined;
  tbl.result.cashPending = { pid: ty.id, name: 'Tyler', kind: 'cpu', day: '2026-12-02', cash: WIN_CASH.cpu };
  app.colonia.reconcileCash(); app.colonia.reconcileCash();
  assert.equal(tbl.result.cashPending, undefined);
  assert.equal(tbl.result.cash.cash, WIN_CASH.cpu);
  assert.equal(bank(ty), paid, 'the ledger line stops a second payment');

  // an intent written before a crash, with no ledger line yet, is paid once however often boot runs
  const g2 = (await ty.api.post('/colonia/tables', { mode: 'cpu', win: 'might' })).body;
  const tbl2 = app.colonia.doc.tables[g2.code];
  tbl2.status = 'over';
  tbl2.result = { winner: 0, reason: 'conquest', at: Date.now(), cashPending: { pid: ty.id, name: 'Tyler', kind: 'cpu', day: '2026-12-02', cash: WIN_CASH.cpu } };
  assert.equal(app.colonia.viewOf(tbl2, ty.id).result.cashPending, undefined, 'the intent never reaches a client');
  const before2 = bank(ty);
  app.colonia.reconcileCash(); app.colonia.reconcileCash();
  assert.equal(tbl2.result.cashPending, undefined);
  assert.equal(tbl2.result.cash.cash, WIN_CASH.cpu);
  assert.equal(bank(ty), before2 + WIN_CASH.cpu);
});

test('the guards: no accounts wired, a CPU winner, a seat with no wallet, nobody else playing', () => {
  const store = { players: { p1: { id: 'p1', bankroll: 0, txns: [] } }, loadDoc: () => ({ tables: {} }), saveDoc() {} };
  const bare = new Colonia({ store, tickMs: 0 });
  const t = { code: 'NOCASH', status: 'over', seats: [{ id: 'p1', name: 'Tyler', played: true }, { id: 'bot', bot: true }], result: { winner: 0, reason: 'conquest' } };
  bare.doc.tables.NOCASH = t;
  bare.prepareWinCash(t);
  assert.equal(t.result.cashPending, undefined, 'no accounts: nothing to pay with');

  const wired = new Colonia({ store, accounts: { change: (p, amount) => { p.bankroll += amount; return p.bankroll; } }, tickMs: 0 });
  const bot = { code: 'BOTWIN', status: 'over', seats: [{ id: 'bot', bot: true, name: 'CPU' }, { id: 'p1', name: 'Tyler', played: true }], result: { winner: 0, reason: 'conquest' } };
  wired.doc.tables.BOTWIN = bot;
  wired.prepareWinCash(bot);
  assert.equal(bot.result.cashPending, undefined, 'a CPU never wins money');

  const ghost = { code: 'GHOST', status: 'over', seats: [{ id: 'gone', name: 'Ghost', played: true }, { id: 'bot', bot: true }], result: { winner: 0, reason: 'conquest' } };
  wired.doc.tables.GHOST = ghost;
  wired.prepareWinCash(ghost);
  assert.equal(ghost.result.cashPending, undefined, 'no wallet, no prize');

  const solo = { code: 'SOLO', status: 'over', seats: [{ id: 'p1', name: 'Tyler', played: true }, { id: 'p2', name: 'Sam' }], result: { winner: 0, reason: 'conquest' } };
  wired.doc.tables.SOLO = solo;
  wired.prepareWinCash(solo);
  assert.equal(solo.result.cashPending, undefined, 'nobody else played');
});
