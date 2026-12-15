// GFR Party open to every signed-in player (default gate, no PARTY_ALLOWLIST), and party tables in the turn list.
// Buy-ins and refunds for ordinary players: charged once per seat, refunded exactly, and no way to make money from nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { partyGate, PARTY_TESTERS } from '../server/party/gate.js';
import { gameLabel } from '../client/src/turns/queue.js';

async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-open-'));
  let clock = Date.UTC(2026, 11, 15, 18, 0, 0);
  const env = { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_CAST: '' };
  delete env.PARTY_ALLOWLIST;
  const app = createApp({ dataDir, env, devLogin: false, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api', anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  app.party.seedFn = () => 4242;
  return { app, anon, mk, advance: (ms) => { clock += ms; } };
}
const bank = (app, p) => app.service.store.players[p.id].bankroll;
const setBank = (app, p, v) => { const pl = app.service.store.players[p.id]; app.service.accounts.ensure(pl); app.service.accounts.change(pl, v - pl.bankroll, 'dev', 'test cash'); };
const held = (app, p) => app.party.escrow(app.service.store.players[p.id]);
const total = (app, ps) => Math.round(ps.reduce((a, p) => a + bank(app, p) + held(app, p), 0) * 100) / 100;

test('the default gate lets every signed-in player in, and nobody signed out', () => {
  const def = partyGate({});
  assert.equal(def.can('someone-new'), true);
  assert.equal(def.can({ id: PARTY_TESTERS[0] }), true);
  assert.equal(def.can(null), false); assert.equal(def.can(undefined), false); assert.equal(def.can({}), false);
  assert.equal(partyGate({ PARTY_ALLOWLIST: '' }).can('someone-new'), false, 'an explicit override still wins');
  assert.equal(gameLabel('party'), 'GFR Party');
});

test('an ordinary player can open, join and leave a party; buy-ins are charged once and refunded exactly', async (t) => {
  const env = await setup(t);
  const ann = await env.mk('Ann'), bob = await env.mk('Bob');
  assert.equal((await env.anon.get('/party')).status, 404, 'signed out still sees nothing');
  for (const p of [ann, bob]) { setBank(env.app, p, 1000); assert.equal((await p.api.get('/me')).body.party, true); assert.equal((await p.api.get('/party')).status, 200); }
  const start = total(env.app, [ann, bob]);
  const made = await ann.api.post('/party/tables', { rounds: 6, buyIn: 250, cpu: 0 });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const code = made.body.code;
  assert.equal(bank(env.app, ann), 750);
  for (let i = 0; i < 3; i++) assert.equal((await bob.api.post('/party/tables/' + code + '/join')).status, 200);
  assert.equal(bank(env.app, bob), 750, 'joining again does not charge again');
  assert.equal(held(env.app, bob), 250);
  for (let i = 0; i < 3; i++) {
    assert.equal((await bob.api.post('/party/tables/' + code + '/leave')).status, 200);
    assert.equal(bank(env.app, bob), 1000, 'leaving the lobby hands back exactly the buy-in');
    assert.equal((await bob.api.post('/party/tables/' + code + '/leave')).status, 409, 'a second leave pays nothing');
    assert.equal(bank(env.app, bob), 1000);
    assert.equal((await bob.api.post('/party/tables/' + code + '/join')).status, 200);
    assert.equal(bank(env.app, bob), 750);
    assert.equal(total(env.app, [ann, bob]), start, 'join/leave cycles never create money');
  }
  assert.equal((await bob.api.post('/party/tables/' + code + '/cancel')).status, 403, 'only the host calls it off');
  assert.equal((await ann.api.post('/party/tables/' + code + '/cancel')).status, 200);
  assert.equal((await ann.api.post('/party/tables/' + code + '/cancel')).status, 409, 'a second cancel pays nothing');
  assert.equal(bank(env.app, ann), 1000); assert.equal(bank(env.app, bob), 1000);
  assert.equal(total(env.app, [ann, bob]), start);
  setBank(env.app, bob, 100);
  const pricey = await ann.api.post('/party/tables', { rounds: 6, buyIn: 500, cpu: 0 });
  assert.notEqual((await bob.api.post('/party/tables/' + pricey.body.code + '/join')).status, 200, 'no buy-in past the bankroll');
  assert.equal(bank(env.app, bob), 100);
});

test('a GFR Party where it is your turn shows in your turn queue and in the Whose turn panel', async (t) => {
  const env = await setup(t);
  const ann = await env.mk('Ann'), bob = await env.mk('Bob');
  const made = await ann.api.post('/party/tables', { rounds: 6, buyIn: 0, cpu: 0 });
  const code = made.body.code;
  assert.equal((await bob.api.post('/party/tables/' + code + '/join')).status, 200);
  const st = await ann.api.post('/party/tables/' + code + '/start');
  assert.equal(st.status, 200, JSON.stringify(st.body));
  const tb = env.app.party.table(code);
  assert.equal(tb.g.phase, 'turn');
  const upId = tb.seats[tb.g.order[tb.g.turnIdx]].id;
  const up = upId === ann.id ? ann : bob, other = up === ann ? bob : ann;
  const q = (await up.api.get('/turns')).body.turns.filter((x) => x.game === 'party');
  assert.deepEqual(q.map((x) => [x.code, x.path]), [[code, '/party/' + code]]);
  assert.equal((await other.api.get('/turns')).body.turns.filter((x) => x.game === 'party').length, 0, 'not your turn, not in your queue');
  for (const viewer of [up, other]) {
    const w = (await viewer.api.get('/whose-turn')).body;
    const row = w.people.find((p) => p.id === up.id);
    assert.ok(row, 'the player who is up is listed');
    const tab = row.tables.find((x) => x.game === 'party');
    assert.ok(tab, 'with the party table');
    assert.equal(tab.code, code); assert.equal(tab.path, '/party/' + code);
  }
});
