import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { TOURNEY_LEVELS, TOURNEY_HOUSE, TOURNEY_TURN_SECONDS, Tourney } from '../server/tourney.js';
import { client } from './helpers.js';

async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-tourney-'));
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false, now: () => clock.now });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const anon = client(base);
  const player = async (name, fund = 0) => {
    const { body } = await anon.post('/players', { name });
    const p = service.getPlayer(body.id);
    service.accounts.ensure(p);
    if (fund) service.accounts.change(p, fund, 'test', 'Test funding');
    return { ...body, p, api: client(base, body.token) };
  };
  const advance = (ms) => { clock.now += ms; service.runDue(); };
  return { service, anon, player, advance, clock };
}
const level = (id) => TOURNEY_LEVELS.find((l) => l.id === id);
// Every player's ledger explains their balance: the transaction amounts add up to the bankroll.
function assertLedger(service) {
  for (const p of Object.values(service.store.players)) {
    if (typeof p.bankroll !== 'number') continue;
    const sum = Math.round(p.txns.reduce((a, x) => a + x.amount, 0) * 100) / 100;
    assert.equal(sum, p.bankroll, `ledger for ${p.name} adds up to the bankroll`);
  }
}
// Money only moves between bankrolls and chips on tourney tables: nothing is minted or lost.
const totalMoney = (service, ids) => ids.reduce((a, id) => a + service.getPlayer(id).bankroll + service.chipsInPlay(id), 0);

test('levels climb from $100 to a $10K back room with blinds that scale', () => {
  assert.equal(TOURNEY_LEVELS.length, 6);
  assert.equal(TOURNEY_LEVELS[0].buyIn, 100);
  assert.equal(TOURNEY_LEVELS.at(-1).buyIn, 10000);
  for (let i = 1; i < TOURNEY_LEVELS.length; i++) {
    const [a, b] = [TOURNEY_LEVELS[i - 1], TOURNEY_LEVELS[i]];
    assert.ok(b.buyIn > a.buyIn && b.bigBlind > a.bigBlind, 'each level is higher stakes');
    assert.equal(b.tier, a.tier + 1);
  }
  for (const l of TOURNEY_LEVELS) {
    assert.ok(l.smallBlind * 2 === l.bigBlind && l.bigBlind * 50 === l.buyIn, `${l.name} is 50 big blinds deep`);
    assert.ok(l.name && l.blurb && l.blurb.length <= 80);
  }
});

test('lobby shows every level once, reuses its table, and keeps tourney tables out of other lists', async (t) => {
  const s = await boot(t); const a = await s.player('Ann');
  const first = await a.api.get('/tourney');
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.levels.map((l) => l.id), TOURNEY_LEVELS.map((l) => l.id));
  assert.equal(first.body.bankroll, 1000);
  const back = first.body.levels.find((l) => l.id === 'backroom');
  assert.deepEqual([back.buyIn, back.smallBlind, back.bigBlind, back.seated, back.maxPlayers, back.canAfford], [10000, 100, 200, 0, 6, false]);
  assert.equal(first.body.levels[0].canAfford, true);
  const again = await s.anon.get('/tourney');
  assert.equal(again.status, 200, 'signed-out visitors can look');
  assert.deepEqual(again.body.levels.map((l) => l.code), first.body.levels.map((l) => l.code), 'same table each time');
  assert.equal(s.service.store.allTables().filter((x) => x.tourney).length, 6);
  const tb = s.service.getTable(back.code);
  assert.equal(tb.hostId, TOURNEY_HOUSE); assert.ok(tb.econ); assert.equal(tb.status, 'playing');
  assert.deepEqual((await a.api.get('/public-tables')).body, []);
  assert.deepEqual((await a.api.get('/open-games')).body.tables.filter((x) => x.game === 'holdem'), []);
  const view = await a.api.get(`/tables/${back.code}`);
  assert.deepEqual(view.body.tourney, { id: 'backroom', tier: 6, name: "Big Bill's Back Room", blurb: level('backroom').blurb });
});

test('sitting debits the buy-in once through the ledger, even on a double tap', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 1500);
  const r = await Promise.all([a.api.post('/tourney/parlor/sit'), a.api.post('/tourney/parlor/sit'), a.api.post('/tourney/parlor/sit')]);
  assert.ok(r.every((x) => x.status === 200), JSON.stringify(r.map((x) => x.body)));
  const p = s.service.getPlayer(a.id);
  assert.equal(p.bankroll, 1500);
  const buys = p.txns.filter((x) => x.type === 'buyin');
  assert.equal(buys.length, 1); assert.equal(buys[0].amount, -1000); assert.match(buys[0].note, /Gold Digger's Den/);
  const tb = s.service.getTable(r[0].body.code);
  assert.equal(tb.seats.filter((x) => x?.playerId === a.id).length, 1);
  assert.equal(tb.seats.find(Boolean).stack, 1000);
  assert.equal(s.service.chipsInPlay(a.id), 1000);
  const lobby = (await a.api.get('/tourney')).body.levels.find((l) => l.id === 'parlor');
  assert.deepEqual([lobby.seated, lobby.me.stack], [1, 1000]);
  assertLedger(s.service);
});

test('a player who cannot cover the buy-in is refused and nothing changes', async (t) => {
  const s = await boot(t); const a = await s.player('Ann'); // $1,000
  const before = structuredClone(s.service.getPlayer(a.id));
  for (const id of ['clubcar', 'baron', 'backroom']) {
    const r = await a.api.post(`/tourney/${id}/sit`);
    assert.equal(r.status, 402); assert.match(r.body.error, /You need \$/);
  }
  const p = s.service.getPlayer(a.id);
  assert.equal(p.bankroll, before.bankroll); assert.equal(p.txns.length, before.txns.length);
  for (const tb of s.service.store.allTables().filter((x) => x.tourney)) {
    assert.ok(!tb.seats.some((x) => x?.playerId === a.id)); assert.equal(tb.ledger[a.id], undefined);
  }
  assert.equal((await a.api.post('/tourney/nope/sit')).status, 404);
  assert.equal((await s.anon.post('/tourney/cellar/sit')).status, 401);
  assertLedger(s.service);
});

test('leaving between hands cashes the whole stack straight back', async (t) => {
  const s = await boot(t); const a = await s.player('Ann');
  const { body } = await a.api.post('/tourney/saloon/sit');
  assert.equal(s.service.getPlayer(a.id).bankroll, 500);
  const left = await a.api.post(`/tables/${body.code}/leave`);
  assert.equal(left.status, 200);
  const p = s.service.getPlayer(a.id);
  assert.equal(p.bankroll, 1000);
  assert.deepEqual(p.txns.slice(-2).map((x) => [x.type, x.amount]), [['buyin', -500], ['cashout', 500]]);
  assert.equal(s.service.chipsInPlay(a.id), 0);
  // and back in again whenever: a fresh buy-in, debited once
  await a.api.post('/tourney/saloon/sit');
  assert.equal(s.service.getPlayer(a.id).bankroll, 500);
  assertLedger(s.service);
});

test('leaving mid-hand cannot dodge a bet: chips in the pot stay, the rest is cashed out after the hand', async (t) => {
  const s = await boot(t); const a = await s.player('Ann'); const b = await s.player('Bob'); const c = await s.player('Cat');
  const ids = [a.id, b.id, c.id];
  const total = totalMoney(s.service, ids);
  const { body } = await a.api.post('/tourney/cellar/sit');
  await b.api.post('/tourney/cellar/sit');
  const code = body.code;
  s.advance(6000); // the house deals once two can play
  let tb = s.service.getTable(code);
  assert.ok(tb.hand, 'a hand is dealt without anyone pressing start');
  assert.equal(totalMoney(s.service, ids), total);
  const actor = tb.seats[tb.hand.toAct].playerId;
  const actorApi = actor === a.id ? a : b; const otherApi = actor === a.id ? b : a;
  assert.equal((await actorApi.api.post(`/tables/${code}/action`, { type: 'raise', amount: 10 })).status, 200);
  tb = s.service.getTable(code);
  const otherSeat = tb.seats.findIndex((x) => x?.playerId === otherApi.id);
  const committed = tb.hand.players[otherSeat].total;
  assert.ok(committed > 0, 'the leaver has a blind in the pot');
  await otherApi.api.post(`/tables/${code}/leave`);
  tb = s.service.getTable(code);
  assert.equal(tb.seats[otherSeat], null, 'the facing-a-raise leaver folded, the hand ended and they were cashed out');
  const other = s.service.getPlayer(otherApi.id);
  assert.equal(other.bankroll, 1000 - committed, 'their blind stayed in the pot; the rest came back');
  assert.equal(totalMoney(s.service, ids), total, 'no money made or lost');
  // a third player can still drop in while a hand is running and plays from the next one
  s.advance(6000);
  await c.api.post('/tourney/cellar/sit');
  assert.equal(totalMoney(s.service, ids), total);
  await actorApi.api.post(`/tables/${code}/leave`);
  await c.api.post(`/tables/${code}/leave`);
  s.advance(6000);
  assert.equal(s.service.chipsInPlay(a.id) + s.service.chipsInPlay(b.id) + s.service.chipsInPlay(c.id), 0);
  assert.equal(ids.reduce((x, id) => x + s.service.getPlayer(id).bankroll, 0), total, 'everyone fully cashed out, money conserved');
  assertLedger(s.service);
});

test('nobody hosts a tourney table: no closing, starting, options or rigging', async (t) => {
  const s = await boot(t); const a = await s.player('Ann');
  const { body } = await a.api.post('/tourney/cellar/sit');
  for (const [url, b] of [['close'], ['start'], ['settings', { autoCheck: true }], ['visibility', { visibility: 'public' }]]) {
    const r = await a.api.post(`/tables/${body.code}/${url}`, b || {});
    assert.ok(r.status >= 400, url);
  }
  assert.equal(s.service.getTable(body.code).status, 'playing');
});

test('tourney tables use the standard 24-hour turn clock, including ones made earlier with a shorter one', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 1500);
  assert.equal(TOURNEY_TURN_SECONDS, 24 * 3600);
  const lobby = (await a.api.get('/tourney')).body.levels;
  for (const l of lobby) assert.equal(s.service.getTable(l.code).settings.turnSeconds, 24 * 3600, l.name);
  // a table saved by an older build (4-hour clock, old name) is brought up to date when the service starts, seats and ledger untouched
  const code = lobby.find((l) => l.id === 'parlor').code;
  await a.api.post('/tourney/parlor/sit');
  const old = structuredClone(s.service.getTable(code));
  old.settings.turnSeconds = 4 * 3600; old.name = 'Old Name';
  s.service.store.saveTable(old);
  new Tourney(s.service);
  const now = s.service.getTable(code);
  assert.equal(now.settings.turnSeconds, 24 * 3600);
  assert.equal(now.name, TOURNEY_LEVELS.find((l) => l.id === 'parlor').name);
  assert.deepEqual(now.seats, old.seats); assert.deepEqual(now.ledger, old.ledger);
  assert.equal((await a.api.get(`/tables/${code}`)).body.settings.turnSeconds, 24 * 3600);
});
