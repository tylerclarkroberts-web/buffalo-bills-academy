// THE GFR Party seat picks (server/party/roster.js + index.js): who you ride as. Lobby only, your own seat only,
// unknown ids refused, and a pick never touches money.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { PICKS, DEFAULT_PICK, cleanPick, roster } from '../server/party/roster.js';
import { lookOf } from '../client/src/party/p5/art.js';

async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-pick-'));
  let clock = Date.UTC(2026, 11, 10, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_ALLOWLIST: '*' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ledger = () => (fs.existsSync(path.join(dataDir, 'ledger.jsonl')) ? fs.readFileSync(path.join(dataDir, 'ledger.jsonl'), 'utf8') : '').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { app, mk, ledger, party: app.party, advance: (ms) => { clock += ms; } };
}

test('the roster is a fixed list, and only those ids are picks', () => {
  assert.ok(PICKS.some((p) => p.id === DEFAULT_PICK), 'the default is one of the picks');
  for (const p of PICKS) { assert.equal(cleanPick(p.id), p.id); assert.ok(p.name && p.blurb, `${p.id} has a name and a blurb`); }
  assert.deepEqual(roster().map((p) => p.id), PICKS.map((p) => p.id));
  for (const bad of ['', '  ', 'Guntrad ', null, undefined, 7, 'nobody', 'toString']) assert.equal(cleanPick(bad), bad === 'Guntrad ' ? 'guntrad' : null, `${String(bad)} is refused`);
});

test('each named pick has the artwork used by seats and mini-game sprites', () => {
  for (const { id } of PICKS) {
    if (id === DEFAULT_PICK || id === 'bug') continue;
    const art = lookOf({ pick: id });
    assert.equal(art.kind, 'char');
    assert.equal(art.src, `/party-art/chars/${id}.webp`);
    assert.equal(art.full, art.src);
    const file = fs.readFileSync(new URL(`../client/public${art.src}`, import.meta.url));
    assert.equal(file.toString('ascii', 0, 4), 'RIFF', id);
    assert.equal(file.toString('ascii', 8, 12), 'WEBP', id);
  }
  assert.equal(lookOf({ pick: 'old-unknown-pick' }).kind, 'me');
});

test('every seat starts as yourself, and you can pick from the roster', async (t) => {
  const env = await setup(t), host = await env.mk('Host');
  const made = await host.api.post('/party/tables', { name: 'Pick test', rounds: 6, cpu: 1 });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const code = made.body.code;
  assert.deepEqual(made.body.seats.map((s) => s.pick), ['me', 'me'], 'the host and the CPU cousin start as themselves');
  assert.deepEqual(made.body.seats.map((s) => s.bot), [false, true]);

  const picked = await host.api.post(`/party/tables/${code}/pick`, { pick: 'foreman' });
  assert.equal(picked.status, 200, JSON.stringify(picked.body));
  assert.equal(picked.body.seats[0].pick, 'foreman');
  assert.equal(picked.body.seats[1].pick, 'me', 'a pick only changes your own seat');

  for (const bad of ['nobody', '', 7]) {
    const r = await host.api.post(`/party/tables/${code}/pick`, { pick: bad });
    assert.equal(r.status, 400, `${String(bad)} is refused`);
  }
  const seen = await host.api.get(`/party/tables/${code}`);
  assert.equal(seen.body.seats[0].pick, 'foreman', 'a refused pick changes nothing');
});

test('only a seated player picks, and only before the party starts', async (t) => {
  const env = await setup(t), host = await env.mk('Host'), guest = await env.mk('Guest'), stranger = await env.mk('Stranger');
  const made = await host.api.post('/party/tables', { name: 'Pick test', rounds: 6 });
  const code = made.body.code;
  assert.equal((await guest.api.post(`/party/tables/${code}/join`)).status, 200);

  assert.equal((await stranger.api.post(`/party/tables/${code}/pick`, { pick: 'ratjar' })).status, 409, 'not seated');
  const mine = await guest.api.post(`/party/tables/${code}/pick`, { pick: 'ratjar' });
  assert.equal(mine.status, 200, JSON.stringify(mine.body));
  assert.deepEqual(mine.body.seats.map((s) => s.pick), ['me', 'ratjar']);

  assert.equal((await host.api.post(`/party/tables/${code}/start`)).status, 200);
  const late = await guest.api.post(`/party/tables/${code}/pick`, { pick: 'nosferstu' });
  assert.equal(late.status, 409, 'too late once the party has started');
  const tb = env.party.table(code);
  assert.equal(tb.seats[1].pick, 'ratjar');
  assert.equal(tb.g.players[1].pick, 'ratjar', 'the started game carries the pick');
  assert.equal(tb.g.players[0].pick, 'me');
});

test('a pick is table state only: no money moves', async (t) => {
  const env = await setup(t), host = await env.mk('Host');
  const made = await host.api.post('/party/tables', { name: 'Pick test', rounds: 6, cpu: 1 });
  const code = made.body.code;
  for (const pick of ['guntrad', 'heeshee', 'me']) assert.equal((await host.api.post(`/party/tables/${code}/pick`, { pick })).status, 200);
  const tb = env.party.table(code);
  assert.equal(tb.money.moves.length, 0, 'no money moves on the table');
  assert.equal(tb.seats[0].pick, 'me');
  assert.deepEqual(env.ledger().filter((l) => String(l.type || '').startsWith('party-')), [], 'nothing in the ledger');
});
