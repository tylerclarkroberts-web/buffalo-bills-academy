// Bichos over HTTP: vs-CPU starts at once and the CPU plays right after you; friends' matches use invite codes and
// 24-hour goes; the server re-runs each go from its inputs (so replays match); the clock ends a stale go and three
// in a row walk a team off; it shows up in Up Next; and nobody's money moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { build } from '../server/bichos/terrain.js';
import { World, clone, digest } from '../server/bichos/sim.js';

function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}
/** Watch every kept turn the way the browser does: rebuild the map to the turn's first crater, run its inputs. */
function replayAll(v) {
  for (let i = 0; i < v.turns.length; i++) {
    const r = v.turns[i];
    const m = build(v.seed, v.settings.theme, v.carves, r.carveFrom), s = clone(r.start);
    new World(m, s).runTurn(r.events);
    assert.equal(digest(s), r.end, `turn ${r.n} replays exactly`);
  }
}

test('Bichos over HTTP', { timeout: 120000 }, async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bichos-'));
  let clock = Date.now();
  const { app, service, bichos, shutdown } = createApp({ dataDir, env: { ...process.env, BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(async () => { shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const anon = client(base);
  assert.equal((await anon.get('/bichos')).status, 401, 'sign in first');
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ty = await mk('Tyler'), joe = await mk('Joe');
  const bank = (await ty.api.get('/me')).body.bankroll;

  // the lobby: a squad of four (strays when the barn is empty), the themes
  const home = await ty.api.get('/bichos');
  assert.equal(home.status, 200); assert.equal(home.body.squad.length, 4); assert.ok(home.body.themes.includes('minas'));
  assert.ok(home.body.squad.every((b) => b.sp && b.sp !== 'steeze'));

  // vs CPU: starts right away
  let v = (await ty.api.post('/bichos/tables', { mode: 'cpu', cpu: 2, theme: 'minas', level: 'facil' })).body;
  assert.equal(v.status, 'playing'); assert.equal(v.seats.length, 3);
  assert.ok(v.seats.filter((s) => s.bot).length === 2);
  // the CPU may have gone first; anything it did is waiting to be replayed
  replayAll(v);
  assert.ok(v.myTurn, 'my go');
  const code = v.code, n = v.state.turn;
  // fire a granada, then the server re-runs the go and the CPUs play straight after
  const me = v.state.bugs.find((b) => b.id === v.state.bug);
  const ev = [{ f: 0, k: 'aim', a: 40 }, { f: 30, k: 'fire', w: 'granada', a: 40, p: 60, fu: 2, face: me.face }];
  assert.equal((await ty.api.post(`/bichos/tables/${code}/progress`, { n, events: ev.slice(0, 1) })).status, 200);
  assert.equal((await ty.api.post(`/bichos/tables/${code}/progress`, { n, events: [{ f: 5, k: 'aim', a: 10 }] })).status, 409, 'no rewriting a go in progress');
  v = (await ty.api.post(`/bichos/tables/${code}/turn`, { n, events: ev })).body;
  assert.ok(v.state.turn >= n + 1);
  assert.ok(v.turns.every((r) => r.n > n), 'only what happened since my go');
  assert.ok(v.status === 'over' || v.myTurn, 'the CPUs already went');
  replayAll(v);
  assert.equal((await ty.api.post(`/bichos/tables/${code}/turn`, { n, events: ev })).status, 409, 'that go is done');

  // friends: invite code, 24-hour goes, Up Next
  const f = (await ty.api.post('/bichos/tables', { mode: 'friends', theme: 'granero' })).body;
  assert.equal(f.status, 'lobby');
  assert.equal((await ty.api.post(`/bichos/tables/${f.code}/start`)).status, 409, 'needs two teams');
  assert.equal((await joe.api.post(`/bichos/tables/${f.code}/join`, { teamName: 'Los Joes' })).status, 200);
  assert.equal((await joe.api.post(`/bichos/tables/${f.code}/start`)).status, 403, 'host starts');
  let g = (await ty.api.post(`/bichos/tables/${f.code}/start`)).body;
  assert.equal(g.status, 'playing'); assert.equal(g.seats[1].teamName, 'Los Joes');
  assert.ok(g.deadline - clock >= 24 * 3600e3 - 1000, 'a day to take your go');
  const upName = g.myTurn ? ty : joe, other = upName === ty ? joe : ty;
  const turns = (await upName.api.get('/turns')).body;
  const rows = Array.isArray(turns) ? turns : turns?.turns || turns?.rows || [];
  assert.ok(JSON.stringify(rows).includes(`/bichos/${f.code}`), 'the go shows in Up Next');
  assert.equal((await other.api.post(`/bichos/tables/${f.code}/turn`, { n: g.state.turn, events: [] })).status, 409, 'not your go');

  // the clock: a day passes, the go ends where it stood
  const up0 = g.state.team;
  clock += 24 * 3600e3 + 1000; bichos.tick();
  g = (await ty.api.get(`/bichos/tables/${f.code}`)).body;
  assert.notEqual(g.state.team, up0, 'the go moved on');
  const lastTurn = bichos.doc.tables[f.code].turns.at(-1);
  assert.ok(lastTurn.timeout);
  // two more misses in a row and that team leaves
  for (let k = 0; k < 6 && bichos.doc.tables[f.code].status === 'playing'; k++) { clock += 24 * 3600e3 + 1000; bichos.tick(); }
  const tf = bichos.doc.tables[f.code];
  assert.ok(tf.status !== 'playing', 'nobody showing up ends it');
  assert.ok(tf.seats.some((s) => s.left), 'a team walked off after three missed goes');

  // free to play
  assert.equal((await ty.api.get('/me')).body.bankroll, bank);
  assert.equal((await ty.api.get(`/bichos/tables/ZZZZZZ`)).status, 404);
});
