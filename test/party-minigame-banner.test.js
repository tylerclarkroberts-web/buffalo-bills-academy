// GFR Party mini games get their own floating banner instead of a Whose turn row.
// /api/turns carries `partyMinigames` (read-only): the mini game, and how many of the table are ready to go.
// Board turns stay in the turns list and in Whose turn exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { partyMinigameFor } from '../server/party/index.js';
import { readyLabel } from '../client/src/turns/queue.js';

async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-banner-'));
  let clock = Date.UTC(2026, 11, 17, 18, 0, 0);
  const env = { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_CAST: '' };
  delete env.PARTY_ALLOWLIST;
  const app = createApp({ dataDir, env, devLogin: false, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api', anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  app.party.seedFn = () => 4242;
  return { app, mk, now: () => clock, advance: (ms) => { clock += ms; } };
}

async function fourPlayerTable(env) {
  const ps = [];
  for (const n of ['Ann', 'Bob', 'Cat', 'Dee']) ps.push(await env.mk(n));
  const code = (await ps[0].api.post('/party/tables', { rounds: 6, buyIn: 0, cpu: 0 })).body.code;
  for (const p of ps.slice(1)) assert.equal((await p.api.post('/party/tables/' + code + '/join')).status, 200);
  assert.equal((await ps[0].api.post('/party/tables/' + code + '/start')).status, 200);
  return { ps, code };
}
async function toMinigame(env, ps, code) {
  for (let guard = 0; guard < 400; guard++) {
    const tb = env.app.party.table(code);
    if (tb.g.phase === 'minigame') return tb;
    const g = tb.g, seat = g.order[g.turnIdx], who = ps.find((p) => p.id === tb.seats[seat].id);
    const r = g.pending ? await who.api.post('/party/tables/' + code + '/decide', { choice: g.pending.kind === 'fork' ? g.pending.options[0] : g.pending.kind === 'buckle' }) : await who.api.post('/party/tables/' + code + '/roll');
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  throw new Error('never reached a mini game');
}
const whoseParty = async (p, code) => (await p.api.get('/whose-turn')).body.people.flatMap((x) => x.tables).filter((x) => x.game === 'party' && x.code === code).length;
const banner = async (p, code) => (await p.api.get('/turns')).body.partyMinigames.filter((m) => m.code === code);

test('a live mini game lobby: every player gets the banner with the ready count, and it leaves the Whose turn panel', async (t) => {
  const env = await setup(t);
  const { ps, code } = await fourPlayerTable(env);
  const tb = await toMinigame(env, ps, code);
  tb.g.mg.id = 'quickdraw'; tb.live = null; env.app.party.syncLive(tb);
  assert.equal(tb.live?.state, 'gathering');
  for (const p of ps) {
    const [m] = await banner(p, code);
    assert.ok(m, p.name + ' sees the banner');
    assert.deepEqual([m.mode, m.ready, m.of, m.mg, m.path], ['live', 0, 4, 'Quick Draw', '/party/' + code]);
    assert.equal(await whoseParty(p, code), 0, 'the mini game is not a Whose turn row');
    assert.equal((await p.api.get('/turns')).body.turns.filter((x) => x.game === 'party').length, 0, 'nor a turns-list item');
  }
  for (const p of ps.slice(1, 3)) assert.equal((await p.api.post('/party/tables/' + code + '/here', {})).status, 200);
  for (const p of ps) {
    const [m] = await banner(p, code);
    assert.deepEqual([m.ready, m.of], [2, 4], 'two of the four are in the lobby');
    assert.equal(m.here, ps.slice(1, 3).includes(p));
  }
  assert.equal(readyLabel({ mode: 'live', ready: 2, of: 4 }), '2/4 ready');
});

test('a play-anytime mini game: the banner counts finished runs and goes away once you have played yours', async (t) => {
  const env = await setup(t);
  const { ps, code } = await fourPlayerTable(env);
  const tb = await toMinigame(env, ps, code);
  tb.g.mg.id = 'smoke'; tb.live = null;
  for (const p of ps) {
    const [m] = await banner(p, code);
    assert.deepEqual([m.mode, m.ready, m.of], ['anytime', 0, 4]);
    assert.equal(await whoseParty(p, code), 0);
  }
  tb.g.mg.scores[1] = 100;
  const [m] = await banner(ps[0], code);
  assert.deepEqual([m.ready, m.of], [1, 4]);
  assert.equal((await banner(ps[1], code)).length, 0, 'Bob already played his run');
  assert.equal(readyLabel({ mode: 'anytime', ready: 1, of: 4 }), '1/4 played');
});

test('a GFR Party board turn still shows in the turns list and in Whose turn, with no mini game banner', async (t) => {
  const env = await setup(t);
  const { ps, code } = await fourPlayerTable(env);
  const tb = env.app.party.table(code);
  assert.equal(tb.g.phase, 'turn');
  const up = ps.find((p) => p.id === tb.seats[tb.g.order[tb.g.turnIdx]].id);
  assert.equal((await up.api.get('/turns')).body.turns.filter((x) => x.game === 'party' && x.code === code).length, 1);
  assert.equal(await whoseParty(up, code), 1);
  for (const p of ps) assert.equal((await banner(p, code)).length, 0);
  assert.equal(partyMinigameFor(tb, up.id, env.now()), null);
});
