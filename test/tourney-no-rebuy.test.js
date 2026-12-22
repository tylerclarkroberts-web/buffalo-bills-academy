import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';

async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-tnorebuy-'));
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false, now: () => clock.now });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const anon = client(base);
  const player = async (name, fund = 0) => {
    const { body } = await anon.post('/players', { name });
    const p = service.getPlayer(body.id);
    service.accounts.ensure(p);
    if (fund) service.accounts.change(p, fund, 'test', 'Test funding');
    return { ...body, p, api: client(base, body.token) };
  };
  return { service, anon, player };
}

const MSG = /Rebuys are not allowed in tournaments/;
const seatOf = (tb, id) => tb.seats.find((x) => x?.playerId === id);
/** Put a seated player on a given stack between hands (as if they had won or lost chips). */
function setStack(service, code, id, stack) {
  const tb = service.getTable(code);
  assert.equal(tb.hand, null, 'between hands');
  seatOf(tb, id).stack = stack;
  service.store.saveTable(tb);
}
const bank = (service, id) => service.getPlayer(id).bankroll;

test('tourney: a short-stacked seated player cannot rebuy or top up', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 5000);
  const { body } = await a.api.post('/tourney/cellar/sit'); const code = body.code;
  setStack(s.service, code, a.id, 40);
  const before = bank(s.service, a.id);
  const r = await a.api.post('/tables/' + code + '/rebuy');
  assert.equal(r.status, 400); assert.match(r.body.error, MSG);
  assert.equal(seatOf(s.service.getTable(code), a.id).stack, 40, 'no chips added');
  assert.equal(bank(s.service, a.id), before, 'no money taken');
  const view = (await a.api.get('/tables/' + code)).body;
  assert.equal(view.me.canRebuy, false, 'no Rebuy button offered');
});

test('tourney: a busted seated player cannot rebuy', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 5000);
  const { body } = await a.api.post('/tourney/saloon/sit'); const code = body.code;
  setStack(s.service, code, a.id, 0);
  const before = bank(s.service, a.id);
  const r = await a.api.post('/tables/' + code + '/rebuy');
  assert.equal(r.status, 400); assert.match(r.body.error, MSG);
  assert.equal(seatOf(s.service.getTable(code), a.id).stack, 0);
  assert.equal(bank(s.service, a.id), before);
  const view = (await a.api.get('/tables/' + code)).body;
  assert.equal(view.me.canRebuy, false);
  const mine = (await a.api.get('/tables')).body;
  const row = (Array.isArray(mine) ? mine : mine.tables || []).find((x) => x.code === code);
  if (row) assert.equal(row.rebuy, null, 'no Rebuy shortcut in the table list');
});

test('tourney: a busted player cannot stand up and sit back down for fresh chips', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 5000); const b = await s.player('Bob', 5000);
  const { body } = await a.api.post('/tourney/parlor/sit'); const code = body.code;
  await b.api.post('/tourney/parlor/sit');
  setStack(s.service, code, a.id, 0);
  assert.equal((await a.api.post('/tables/' + code + '/leave')).status, 200);
  assert.equal(seatOf(s.service.getTable(code), a.id), undefined, 'left');
  const before = bank(s.service, a.id);

  const j = await a.api.post('/tables/' + code + '/join');
  assert.equal(j.status, 400); assert.match(j.body.error, MSG);
  const st = await a.api.post('/tourney/parlor/sit');
  assert.equal(st.status, 400); assert.match(st.body.error, MSG);
  assert.equal(seatOf(s.service.getTable(code), a.id), undefined, 'still not seated');
  assert.equal(bank(s.service, a.id), before, 'no buy-in taken');

  const view = (await a.api.get('/tables/' + code)).body;
  assert.equal(view.me.tourneyBustedOut, true);
  const lvl = (await a.api.get('/tourney')).body.levels.find((l) => l.id === 'parlor');
  assert.equal(lvl.bustedOut, true);
  // Other levels are unaffected: busting in one room doesn't lock the others.
  assert.equal((await a.api.post('/tourney/cellar/sit')).status, 200);
});

test('tourney: leaving with chips is a cash-out, and sitting again later still works', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 5000);
  const { body } = await a.api.post('/tourney/saloon/sit'); const code = body.code;
  setStack(s.service, code, a.id, 120);
  await a.api.post('/tables/' + code + '/leave');
  assert.equal(seatOf(s.service.getTable(code), a.id), undefined);
  const again = await a.api.post('/tourney/saloon/sit');
  assert.equal(again.status, 200);
  assert.equal(seatOf(s.service.getTable(code), a.id).stack, 500);
});

test('cash games: rebuys still work for short stacks and busted players', async (t) => {
  const s = await boot(t); const a = await s.player('Ann', 5000); const b = await s.player('Bob', 5000);
  const made = await a.api.post('/tables', { name: 'Cash', visibility: 'public', settings: { buyIn: 200, smallBlind: 1, bigBlind: 2 } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const code = made.body.code;
  await b.api.post('/tables/' + code + '/join');
  await a.api.post('/tables/' + code + '/start');
  const tb = s.service.getTable(code);
  // finish any live hand by folding around until none is running
  for (let i = 0; tb.hand && i < 20; i++) {
    const actor = tb.seats[tb.hand.toAct].playerId;
    await (actor === a.id ? a : b).api.post('/tables/' + code + '/action', { type: 'fold' });
  }
  setStack(s.service, code, b.id, 50);
  let r = await b.api.post('/tables/' + code + '/rebuy');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(seatOf(s.service.getTable(code), b.id).stack, 250);
  setStack(s.service, code, b.id, 0);
  r = await b.api.post('/tables/' + code + '/rebuy');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(seatOf(s.service.getTable(code), b.id).stack, 200);
  // bust, leave, sit back down: allowed at a cash table
  setStack(s.service, code, b.id, 0);
  await b.api.post('/tables/' + code + '/leave');
  r = await b.api.post('/tables/' + code + '/join');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(seatOf(s.service.getTable(code), b.id).stack, 200);
});
