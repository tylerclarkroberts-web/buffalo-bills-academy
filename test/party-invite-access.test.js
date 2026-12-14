// A GFR Party invite link works for anyone, while the rest of the party stays private (server/party/gate.js).
// A friend who is not on the allowlist can open /party/CODE (signed out, the app shows a sign-in), see that party's lobby,
// join it and play it once seated. They cannot list parties, make one, or look at a party they were not invited to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { partyGate } from '../server/party/gate.js';

async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-invite-'));
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-invite-www-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>app</title>');
  fs.mkdirSync(path.join(staticDir, 'party-art'));
  fs.writeFileSync(path.join(staticDir, 'party-art', 'title.webp'), 'RIFF');
  const env = { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' };
  delete env.PARTY_ALLOWLIST;
  const app = createApp({ dataDir, staticDir, env, devLogin: false });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(staticDir, { recursive: true, force: true }); });
  const root = 'http://127.0.0.1:' + server.address().port;
  const call = (token) => async (method, url, body) => {
    const r = await fetch(root + url, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* html or text */ }
    return { status: r.status, json, text };
  };
  const anon = call(null);
  const mk = async (name) => { const r = await anon('POST', '/api/players', { name }); return { id: r.json.id, req: call(r.json.token) }; };
  const host = await mk('Host');
  app.service.partyOk.can = partyGate({ PARTY_ALLOWLIST: host.id }).can; // only the host is on the allowlist
  return { app, anon, mk, host };
}

test('an invite link page opens for everyone, signed out included; the rest of /party stays a 404', async (t) => {
  const env = await boot(t);
  const guest = await env.mk('Friend');
  for (const u of ['/party/KC2L7', '/party/kc2l7/', '/party/ABCD']) {
    for (const who of [env.anon, guest.req]) { const r = await who('GET', u); assert.equal(r.status, 200, u); assert.match(r.text, /<title>app<\/title>/); }
  }
  for (const u of ['/party', '/party/', '/party/how', '/party/practice', '/party/practice/lasso', '/party/ABC', '/party/TOOLONGCODE', '/party/AB-CD']) {
    for (const who of [env.anon, guest.req]) { const r = await who('GET', u); assert.equal(r.status, 404, u); assert.equal(r.text, 'Not found'); }
  }
  assert.equal((await env.anon('GET', '/party-art/title.webp')).status, 404, 'art stays closed to signed-out visitors');
  assert.equal((await guest.req('GET', '/party-art/title.webp')).status, 200, 'signed-in players can load the art');
  assert.equal((await guest.req('GET', '/api/me')).json.party, undefined, 'a guest is still not on the allowlist');
});

test('a guest can see an invited lobby and join it, and that is all they can reach', async (t) => {
  const env = await boot(t);
  const guest = await env.mk('Friend');
  const made = await env.host.req('POST', '/api/party/tables', { rounds: 6, buyIn: 0, cpu: 0 });
  assert.equal(made.status, 200, made.text);
  const code = made.json.code, base = '/api/party/tables/' + code;
  for (const [m, u, b] of [['GET', '/api/party'], ['POST', '/api/party/tables', { rounds: 6, buyIn: 0, cpu: 0 }], ['GET', '/api/party/minigames']]) {
    const r = await guest.req(m, u, b); assert.equal(r.status, 404, m + ' ' + u); assert.deepEqual(r.json, { error: 'Not found' });
  }
  assert.equal((await env.anon('GET', base)).status, 404, 'signed out gets nothing from the API');
  const look = await guest.req('GET', base);
  assert.equal(look.status, 200, look.text); assert.equal(look.json.status, 'lobby'); assert.equal(look.json.me, -1);
  for (const a of ['roll', 'start', 'cpu', 'cancel', 'leave', 'item', 'here']) assert.equal((await guest.req('POST', base + '/' + a, { add: true })).status, 404, a);
  const joined = await guest.req('POST', base + '/join');
  assert.equal(joined.status, 200, joined.text); assert.equal(joined.json.me, 1);
  assert.equal((await guest.req('POST', base + '/start')).status, 403, 'only the host starts it');
  assert.equal((await guest.req('POST', base + '/cpu', { add: true })).status, 403, 'only the host seats CPUs');
  assert.equal((await guest.req('POST', base + '/cancel')).status, 403, 'only the host calls it off');
  const late = await env.mk('Latecomer');
  assert.equal((await env.host.req('POST', base + '/start')).status, 200);
  assert.equal((await guest.req('GET', base)).status, 200, 'a seated guest keeps seeing the game');
  const shut = await late.req('GET', base);
  assert.equal(shut.status, 409); assert.equal(shut.json.error, 'That GFR Party already started.'); assert.equal(shut.json.game, undefined);
  assert.equal((await late.req('POST', base + '/join')).status, 409);
  assert.equal((await late.req('POST', base + '/roll')).status, 404);
  assert.equal((await late.req('POST', base + '/bet', { pick: 0, amount: 5 })).status, 404);
  const mine = await guest.req('POST', base + '/here', {});
  assert.notEqual(mine.status, 404, 'a seated guest can act at the table');
});

test('a wrong or dead code says so, and wrong codes are rationed', async (t) => {
  const env = await boot(t);
  const guest = await env.mk('Friend');
  const none = await guest.req('GET', '/api/party/tables/ZZZZZ');
  assert.equal(none.status, 404); assert.equal(none.json.error, 'No GFR Party with that code.');
  const made = await env.host.req('POST', '/api/party/tables', { rounds: 6, buyIn: 0, cpu: 0 });
  assert.equal((await env.host.req('POST', '/api/party/tables/' + made.json.code + '/cancel')).status, 200);
  const dead = await guest.req('GET', '/api/party/tables/' + made.json.code);
  assert.equal(dead.status, 409); assert.equal(dead.json.error, 'That GFR Party was called off.');
  let last = null;
  for (let i = 0; i < 25; i++) last = await guest.req('GET', '/api/party/tables/ZZZ' + String(i).padStart(2, '0'));
  assert.equal(last.status, 429, 'guessing codes gets cut off');
  assert.equal((await env.host.req('GET', '/api/party/tables/ZZZZZ')).status, 404, 'the allowlist is not rationed');
});

test('a guest joining a party with a buy-in pays it from their play bankroll and gets it back on leaving', async (t) => {
  const env = await boot(t);
  const guest = await env.mk('Friend'), poor = await env.mk('Poor');
  const made = await env.host.req('POST', '/api/party/tables', { rounds: 6, buyIn: 100, cpu: 0 });
  assert.equal(made.status, 200, made.text);
  const base = '/api/party/tables/' + made.json.code;
  const bank = (id) => env.app.service.store.players[id].bankroll;
  const before = bank(guest.id);
  const joined = await guest.req('POST', base + '/join');
  assert.equal(joined.status, 200, joined.text);
  assert.equal(bank(guest.id), before - 100); assert.equal(joined.json.pot, 200);
  assert.equal((await guest.req('POST', base + '/join')).status, 200, 'joining twice takes nothing more');
  assert.equal(bank(guest.id), before - 100);
  env.app.service.store.players[poor.id].bankroll = 10;
  const broke = await poor.req('POST', base + '/join');
  assert.equal(broke.status, 402, 'no money, no seat'); assert.equal(bank(poor.id), 10);
  assert.equal((await guest.req('POST', base + '/leave')).status, 200);
  assert.equal(bank(guest.id), before, 'the buy-in came back');
});

test('a full party turns a guest away', async (t) => {
  const env = await boot(t);
  const made = await env.host.req('POST', '/api/party/tables', { rounds: 6, buyIn: 0, cpu: 0 });
  const base = '/api/party/tables/' + made.json.code;
  for (const n of ['A', 'B', 'C']) assert.equal((await (await env.mk(n)).req('POST', base + '/join')).status, 200);
  const extra = await env.mk('Extra');
  const r = await extra.req('POST', base + '/join');
  assert.equal(r.status, 409); assert.equal(r.json.error, 'That GFR Party is full.');
});
