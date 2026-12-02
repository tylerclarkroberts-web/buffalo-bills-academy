// Quitting Bichos matches against CPUs: ends the match cleanly on the server (no bot-vs-bot simulation, no XP or
// bonus money), clears it from /bichos, /turns, and /whose-turn, and handles solo or last-human friends+CPU tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}

async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bichos-quit-'));
  let clock = Date.UTC(2026, 11, 2, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => {
    app.shutdown?.();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name, bugs = []) => {
    const r = await anon.post('/players', { name });
    bugs.forEach((sp, i) => app.service.barn.adopt(r.body.id, { wildId: `w-${name}-${i}`, battleId: `b-${name}-${i}`, species: sp, level: 3 }));
    return { ...r.body, api: client(base, r.body.token) };
  };
  return { app, mk };
}

const turnRows = (res) => (Array.isArray(res.body) ? res.body : res.body?.turns || res.body?.rows || []);
const partnerOf = (app, p) => app.service.barn.bugs(p.id)[0];

test('quitting a 1-CPU or 3-CPU match closes it immediately with no extra turns, no XP, and no cash', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const bank0 = (await ty.api.get('/me')).body.bankroll;
  const xp0 = partnerOf(app, ty).xp || 0;

  for (const cpuCount of [1, 3]) {
    const created = await ty.api.post('/bichos/tables', { mode: 'cpu', cpu: cpuCount, theme: 'granero', level: 'facil' });
    assert.equal(created.status, 200);
    const v = created.body;
    assert.equal(v.vsCpu, true);
    assert.equal(v.status, 'playing');

    // Mid-go progress saved before quitting
    assert.equal((await ty.api.post(`/bichos/tables/${v.code}/progress`, { n: v.state.turn, events: [{ f: 0, k: 'aim', a: 35 }] })).status, 200);

    const listBefore = await ty.api.get('/bichos');
    const listed = listBefore.body.tables.find((x) => x.code === v.code);
    assert.ok(listed && listed.vsCpu === true);
    assert.ok(turnRows(await ty.api.get('/turns')).some((r) => r.code === v.code));
    assert.ok(JSON.stringify((await ty.api.get('/whose-turn')).body).includes(v.code));

    const turnsBefore = app.bichos.doc.tables[v.code].turns.length;
    const quit = await ty.api.post(`/bichos/tables/${v.code}/leave`);
    assert.equal(quit.status, 200);
    assert.deepEqual(quit.body, { ok: true, closed: true });

    const tb = app.bichos.doc.tables[v.code];
    assert.equal(tb.status, 'closed');
    assert.equal(tb.turns.length, turnsBefore, 'no bot-vs-bot turns simulated on quit');
    assert.equal(tb.deadline, null);
    assert.equal(tb.pending, null);
    assert.equal((await ty.api.get(`/bichos/tables/${v.code}`)).status, 404);
    assert.ok(!(await ty.api.get('/bichos')).body.tables.some((x) => x.code === v.code));
    assert.ok(!turnRows(await ty.api.get('/turns')).some((r) => r.code === v.code));
    assert.ok(!JSON.stringify((await ty.api.get('/whose-turn')).body).includes(v.code));

    // Idempotent second leave call
    const again = await ty.api.post(`/bichos/tables/${v.code}/leave`);
    assert.equal(again.status, 200);
    assert.deepEqual(again.body, { ok: true, closed: true });
  }

  assert.equal((await ty.api.get('/me')).body.bankroll, bank0);
  assert.equal(partnerOf(app, ty).xp || 0, xp0);
  assert.equal((await ty.api.get('/bichos/bonus')).body.firstWin, 'open');
  assert.equal((await ty.api.get('/bichos/bonus')).body.tutorial, 'new');
  assert.equal(app.bichos.doc.xpDays?.[ty.id], undefined, 'quitting uses zero daily CPU win XP slots');
});

test('solo friends match started with CPU teams has vsCpu=true and closes on leave', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const lobby = (await ty.api.post('/bichos/tables', { mode: 'friends', theme: 'minas' })).body;
  const started = (await ty.api.post(`/bichos/tables/${lobby.code}/start`, { cpu: 2 })).body;
  assert.equal(started.status, 'playing');
  assert.equal(started.vsCpu, true);

  const quit = await ty.api.post(`/bichos/tables/${lobby.code}/leave`);
  assert.equal(quit.status, 200);
  assert.deepEqual(quit.body, { ok: true, closed: true });
  assert.equal(app.bichos.doc.tables[lobby.code].status, 'closed');
});

test('multi-human friends+CPU match becomes vsCpu only when one human remains, and closes when they leave', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), joe = await mk('Joe', ['phanaeus']);
  const lobby = (await ty.api.post('/bichos/tables', { mode: 'friends', theme: 'jardin' })).body;
  await joe.api.post(`/bichos/tables/${lobby.code}/join`, {});
  const started = (await ty.api.post(`/bichos/tables/${lobby.code}/start`, { cpu: 1 })).body;
  assert.equal(started.status, 'playing');
  assert.equal(started.vsCpu, false, 'two humans still playing');

  const joeLeave = await joe.api.post(`/bichos/tables/${lobby.code}/leave`);
  assert.equal(joeLeave.status, 200);
  assert.equal(joeLeave.body.closed, false, 'match stays open for Tyler vs Bot');

  const tyView = (await ty.api.get(`/bichos/tables/${lobby.code}`)).body;
  assert.equal(tyView.status, 'playing');
  assert.equal(tyView.vsCpu, true, 'only Tyler and CPU remain');

  const tyLeave = await ty.api.post(`/bichos/tables/${lobby.code}/leave`);
  assert.equal(tyLeave.status, 200);
  assert.deepEqual(tyLeave.body, { ok: true, closed: true });
  assert.equal(app.bichos.doc.tables[lobby.code].status, 'closed');
});

test('leaving a practice tutorial closes the match without changing skipped status', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  await ty.api.post('/bichos/tutorial/skip');
  const practice = (await ty.api.post('/bichos/tutorial')).body;
  assert.equal(practice.tut.pays, false);
  assert.equal((await ty.api.get('/bichos/bonus')).body.activeTutorial, practice.code);

  const left = await ty.api.post(`/bichos/tables/${practice.code}/leave`);
  assert.equal(left.status, 200);
  assert.deepEqual(left.body, { ok: true, closed: true });
  assert.equal(app.bichos.doc.tables[practice.code].status, 'closed');
  const bonus = (await ty.api.get('/bichos/bonus')).body;
  assert.equal(bonus.tutorial, 'skipped');
  assert.equal(bonus.activeTutorial, null);
});
