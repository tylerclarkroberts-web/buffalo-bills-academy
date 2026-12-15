// THE GFR Party allowlist gate (server/party/gate.js): while Tyler tests it, only allowlisted accounts can reach any
// /party page, /party-art file or /api/party endpoint. Everyone else, signed out included, gets the same 404 an
// unknown route gets, and never sees it in /me, /turns, or the notification switches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { partyGate, PARTY_TESTERS } from '../server/party/gate.js';

async function boot(t, allow) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-gate-'));
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-gate-www-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>app</title>');
  fs.mkdirSync(path.join(staticDir, 'party-art'));
  fs.writeFileSync(path.join(staticDir, 'party-art', 'title.webp'), 'RIFF');
  const env = { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' };
  delete env.PARTY_ALLOWLIST;
  const app = createApp({ dataDir, staticDir, env: { ...env, ...(allow === undefined ? {} : { PARTY_ALLOWLIST: allow }) }, devLogin: false });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(staticDir, { recursive: true, force: true }); });
  const root = `http://127.0.0.1:${server.address().port}`;
  const call = (token) => async (method, url, body) => {
    const r = await fetch(root + url, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* html or text */ }
    return { status: r.status, json, text };
  };
  const anon = call(null);
  const mk = async (name) => { const r = await anon('POST', '/api/players', { name }); return { id: r.json.id, req: call(r.json.token) }; };
  return { app, anon, mk };
}

const PAGES = ['/party', '/party/', '/party/how', '/party/practice', '/party/practice/lasso']; // an invite link (/party/CODE) is open: see party-invite-access.test.js
const API = [['GET', '/api/party'], ['POST', '/api/party/tables'], ['GET', '/api/party/other'], ['POST', '/api/party/tables/ABCDE/join/extra']]; // table routes are an invite's business: see party-invite-access.test.js

test('the gate: default is every signed-in player; PARTY_ALLOWLIST overrides with ids, * or nobody', () => {
  assert.deepEqual(PARTY_TESTERS, ['e46409fa-9698-4546-a5e9-987eb90defcf']);
  const def = partyGate({});
  assert.equal(def.can('e46409fa-9698-4546-a5e9-987eb90defcf'), true);
  assert.equal(def.can({ id: 'e46409fa-9698-4546-a5e9-987eb90defcf' }), true);
  assert.equal(def.can('someone-else'), true);
  assert.equal(def.can(null), false);
  assert.equal(def.can(undefined), false);
  const two = partyGate({ PARTY_ALLOWLIST: ' a , b ' });
  assert.equal(two.can('a'), true); assert.equal(two.can('b'), true);
  assert.equal(two.can('e46409fa-9698-4546-a5e9-987eb90defcf'), false, 'an override replaces the default');
  assert.equal(partyGate({ PARTY_ALLOWLIST: '*' }).can('anyone'), true);
  assert.equal(partyGate({ PARTY_ALLOWLIST: '' }).can('e46409fa-9698-4546-a5e9-987eb90defcf'), false);
});

test('off the allowlist (and signed out) every party page, art file and API (bar an invite) is a 404, same as an unknown route', async (t) => {
  const env = await boot(t, 'tester-only');
  const stranger = await env.mk('Stranger');
  const unknown = await stranger.req('GET', '/api/no-such-thing');
  assert.equal(unknown.status, 404);
  for (const who of [env.anon, stranger.req]) {
    for (const [m, u] of API) { const r = await who(m, u); assert.equal(r.status, 404, `${m} ${u}`); assert.deepEqual(r.json, unknown.json, `${m} ${u} looks like any unknown route`); }
    for (const u of PAGES) { const r = await who('GET', u); assert.equal(r.status, 404, u); assert.doesNotMatch(r.text, /party|hoedown|gfr/i, u); }
  }
  assert.equal((await env.anon('GET', '/party-art/title.webp')).status, 404, 'art is closed to signed-out visitors');
  assert.equal((await stranger.req('GET', '/party-art/title.webp')).status, 200, 'but a signed-in invited guest needs it to see a lobby');
  const me = await stranger.req('GET', '/api/me');
  assert.equal(me.status, 200); assert.equal(me.json.party, undefined);
  const notify = await stranger.req('GET', '/api/me/notify');
  assert.equal(notify.json.games.party, undefined, 'no GFR Party switch in the alert settings');
  assert.ok(notify.json.games.holdem, 'other games still listed');
  // other pages still load
  assert.equal((await stranger.req('GET', '/')).status, 200);
  assert.equal((await stranger.req('GET', '/bj')).status, 200);
});

test('on the allowlist the party works end to end, and only the tester sees it', async (t) => {
  const env = await boot(t, '*');
  const ok = await env.mk('Tester');
  const r = await ok.req('GET', '/api/party');
  assert.equal(r.status, 200); assert.ok(Array.isArray(r.json.minigames));
  assert.equal((await ok.req('GET', '/api/me')).json.party, true);
  assert.equal((await ok.req('GET', '/party')).status, 200);
  assert.equal((await ok.req('GET', '/party-art/title.webp')).status, 200);
  assert.ok((await ok.req('GET', '/api/me/notify')).json.games.party);
  const made = await ok.req('POST', '/api/party/tables', { rounds: 6, buyIn: 0, cpu: 3 });
  assert.equal(made.status, 200, made.text);
});

test('a tester table never puts party turns in a stranger\'s turn list, and alerts skip strangers', async (t) => {
  const env = await boot(t, 'placeholder');
  const tyler = await env.mk('Tyler'), other = await env.mk('Other');
  // allow only Tyler's fresh id (ids are random per run): swap the live gate's list
  const gate = partyGate({ PARTY_ALLOWLIST: tyler.id });
  env.app.service.partyOk.can = gate.can;
  const made = await tyler.req('POST', '/api/party/tables', { rounds: 6, buyIn: 0, cpu: 0 });
  assert.equal(made.status, 200, made.text);
  assert.equal((await other.req('POST', `/api/party/tables/${made.json.code}/join`)).status, 200, 'an invited stranger can join, but that does not put them on the allowlist');
  const turns = await other.req('GET', '/api/turns');
  assert.equal(turns.status, 200);
  assert.equal(turns.json.turns.filter((x) => x.game === 'party').length, 0);
  const p = env.app.service.store.players[other.id];
  assert.equal(env.app.alerts.wants(p, 'push', 'party'), false);
  assert.equal(env.app.alerts.allowGame(p, 'party'), false);
  assert.equal(env.app.alerts.allowGame(env.app.service.store.players[tyler.id], 'party'), true);
});
