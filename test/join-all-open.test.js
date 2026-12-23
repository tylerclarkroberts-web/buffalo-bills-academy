// "Join all open games": POST /api/open-games/join-all over HTTP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-joinall-'));
  const { app, service, shutdown, bj, scum, bichos, colonia, party } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const client = (token) => {
    const call = async (method, url, body) => {
      const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, body: await res.json() };
    };
    return { get: (url) => call('GET', url), post: (url, body = {}) => call('POST', url, body) };
  };
  const anon = client();
  const player = async (name) => { const { body } = await anon.post('/players', { name }); return { ...body, api: client(body.token) }; };
  const bank = (p) => service.store.players[p.id].bankroll;
  const setBank = (p, n) => { service.accounts.ensure(service.store.players[p.id]); service.store.players[p.id].bankroll = n; service.store.savePlayers(); };
  const open = async (p) => (await p.api.get('/open-games')).body;
  return { dataDir, service, bj, scum, bichos, colonia, party, anon, player, bank, setBank, open };
}
const settings = { buyIn: 100, smallBlind: 1, bigBlind: 2, maxPlayers: 4 };
async function poker(host, name, extra = {}) {
  const res = await host.api.post('/tables', { name, settings, visibility: 'public', ...extra });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.code;
}
async function made(host, url, body) {
  const res = await host.api.post(url, body);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.code;
}
const buyins = (s, p) => (s.service.store.players[p.id].txns || []).filter((x) => x.amount < 0 && ['buyin', 'blackjack'].includes(x.type));

test('joins every open table game at once, charges each buy-in once, and a second click does nothing', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const ann = await s.player('Ann');
  assert.equal((await s.anon.post('/open-games/join-all')).status, 401);
  const pk = await poker(host, 'Public poker');
  const bj = await made(host, '/bj/tables', { name: 'House table', settings: { house: 'guntrad', buyIn: 200, minBet: 5, bots: 0, royal: { match: { on: false }, pairs: { on: false } } } });
  const sc = await made(host, '/scum/tables', { name: 'Scum table', settings: { bots: 0, maxSeats: 4 } });
  const bi = await made(host, '/bichos/tables', { name: 'Bichos match', mode: 'friends', theme: 'minas' });
  const co = await made(host, '/colonia/tables', { name: 'Colonia match', mode: 'friends' });
  // private poker Ann was invited to (opened its link) is listed too
  const priv = await poker(host, 'Invite poker', { visibility: 'private' });
  await ann.api.get(`/tables/${priv}`);
  for (const [g, code] of [['bj', bj], ['scum', sc], ['bichos', bi], ['colonia', co]]) await ann.api.get(`/${g}/tables/${code}`);

  const before = await s.open(ann);
  assert.equal(before.tables.length, 6, JSON.stringify(before.tables));
  assert.equal(before.joinAll.count + before.joinAll.needsAck, 6);
  const bjCost = before.joinAll.needsAck ? 0 : 200;
  assert.equal(before.joinAll.cost, 200 + bjCost);
  const bank0 = s.bank(ann);
  const r = await ann.api.post('/open-games/join-all');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.joined.length, before.joinAll.count);
  assert.deepEqual(new Set([...r.body.joined.map((x) => x.code), ...r.body.skipped.map((x) => x.code)]), new Set([pk, bj, sc, bi, co, priv]));
  assert.equal(r.body.spent, 200 + bjCost);
  assert.equal(s.bank(ann), bank0 - 200 - bjCost, 'poker 2 x $100 + blackjack $200');
  assert.equal(buyins(s, ann).reduce((n, x) => n - x.amount, 0), 200 + bjCost, 'ledger lines match the debits');
  assert.ok(s.service.getTable(pk).seats.some((x) => x?.playerId === ann.id));
  assert.ok(s.bj.doc.tables[bj].seats.some((x) => x && !x.left && x.id === ann.id));
  assert.ok(s.scum.doc.tables[sc].seats.some((x) => x && !x.left && x.id === ann.id));

  const again = await ann.api.post('/open-games/join-all');
  assert.equal(again.status, 200);
  assert.equal(again.body.joined.length, 0);
  assert.equal(s.bank(ann), bank0 - 200 - bjCost, 'repeat click never double-debits');
  const after = await s.open(ann);
  assert.equal(after.joinAll.count, 0);
  assert.deepEqual(after.tables, []);
});

test('skips full, closed, already-seated and high-edge tables; Barn bouts and El Halo stay manual', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const ann = await s.player('Ann'); const pal = await s.player('Pal');
  const seated = await poker(host, 'Already seated');
  await ann.api.post(`/tables/${seated}/join`);
  const full = await poker(host, 'Full', { settings: { ...settings, maxPlayers: 2 } });
  await pal.api.post(`/tables/${full}/join`);
  const closed = await poker(host, 'Closed');
  await host.api.post(`/tables/${closed}/close`);
  const hidden = await poker(host, 'Never invited', { visibility: 'private' });
  const ok = await poker(host, 'Joinable');
  const now = s.service.now();
  s.service.barn.doc.playerChallenges.push({ id: 'ch-1', from: host.id, to: ann.id, at: now, expiresAt: now + 60000 });

  const rows = await s.open(ann);
  assert.ok(rows.tables.some((x) => x.game === 'barn'), 'barn challenge is listed under Open games');
  assert.equal(rows.joinAll.count, 1, JSON.stringify(rows.tables));
  const bank0 = s.bank(ann);
  const r = await ann.api.post('/open-games/join-all');
  assert.deepEqual(r.body.joined.map((x) => x.code), [ok]);
  assert.equal(s.bank(ann), bank0 - 100);
  for (const code of [full, closed, hidden]) assert.ok(!s.service.getTable(code).seats.some((x) => x?.playerId === ann.id), code);
  assert.equal(s.service.getTable(seated).seats.filter((x) => x?.playerId === ann.id).length, 1);
});

test('partial bankroll joins what it can afford in lobby order and reports the rest', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const ann = await s.player('Ann');
  const a = await poker(host, 'Oldest', { settings: { ...settings, buyIn: 100 } });
  await new Promise((r) => setTimeout(r, 5));
  const b = await poker(host, 'Middle', { settings: { ...settings, buyIn: 300 } });
  await new Promise((r) => setTimeout(r, 5));
  const c = await poker(host, 'Newest', { settings: { ...settings, buyIn: 100 } });
  const free = await made(host, '/scum/tables', { name: 'Scum', settings: { bots: 0, maxSeats: 4 } });
  s.setBank(ann, 250);
  const r = await ann.api.post('/open-games/join-all');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const joined = r.body.joined.map((x) => x.code);
  assert.ok(joined.includes(c) && joined.includes(a), JSON.stringify(r.body));
  assert.ok(!joined.includes(b));
  assert.deepEqual(r.body.skipped.map((x) => [x.code, x.reason]), [[b, 'funds']]);
  assert.equal(s.bank(ann), 50);

  s.setBank(ann, 0);
  const none = await ann.api.post('/open-games/join-all');
  assert.equal(none.status, 402);
  assert.match(none.body.error, /Not enough money/);
  assert.equal(s.bank(ann), 0);
});

test('a player in the Foreman’s debt is refused before any paid seat is taken', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const ann = await s.player('Ann');
  const pk = await poker(host, 'Public poker');
  s.setBank(ann, -40);
  const r = await ann.api.post('/open-games/join-all');
  assert.equal(r.status, 402);
  assert.equal(r.body.code, 'foreman_debt');
  assert.ok(!s.service.getTable(pk).seats.some((x) => x?.playerId === ann.id));
  assert.equal(s.bank(ann), -40);
});

test('high house-edge blackjack needs its own “I understand”, so join-all leaves it alone', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const ann = await s.player('Ann');
  const bj = await made(host, '/bj/tables', { name: 'Steep', settings: { house: 'player', buyIn: 100, minBet: 5, bots: 0 } });
  const edge = await import('../server/blackjack/table.js');
  if (!edge.tableEdge(s.bj.doc.tables[bj]).needsAck) { t.skip('default rules are not high edge'); return; }
  await ann.api.get(`/bj/tables/${bj}`);
  const rows = await s.open(ann);
  assert.equal(rows.joinAll.count, 0); assert.equal(rows.joinAll.needsAck, 1);
  const bank0 = s.bank(ann);
  const r = await ann.api.post('/open-games/join-all');
  assert.equal(r.status, 200); assert.equal(r.body.joined.length, 0);
  assert.deepEqual(r.body.skipped.map((x) => x.reason), ['edge']);
  assert.equal(s.bank(ann), bank0);
});

test('in debt, free games (Scum) are still joined', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const ann = await s.player('Ann');
  const sc = await made(host, '/scum/tables', { name: 'Scum', settings: { bots: 0, maxSeats: 4 } });
  await ann.api.get(`/scum/tables/${sc}`);
  s.setBank(ann, -10);
  const r = await ann.api.post('/open-games/join-all');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.joined.map((x) => x.code), [sc]);
  assert.equal(s.bank(ann), -10);
});
