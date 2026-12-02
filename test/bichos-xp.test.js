// Winning a Bichos match pays +30 XP to the bug you played with (your partner), through the barn's own XP, on the
// server and once per match. Vs-CPU wins are capped per day so they can't be farmed. No money moves here: the first-win
// bonus is claimed up front for every test player (see bichos-bonus.test.js for that one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { WIN_XP, CPU_WIN_XP_PER_DAY, FRIEND_WIN_XP_PER_DAY } from '../server/bichos/index.js';
import { levelFor } from '../server/engine/creatures.js';

function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}

async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bichos-xp-'));
  let clock = Date.UTC(2026, 11, 2, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name, bugs = []) => {
    const r = await anon.post('/players', { name });
    app.bichos.doc.bonus[r.body.id] = { firstWin: { at: 0, code: 'seeded', cashDone: true } }; // the once-ever first-win bonus has its own tests (bichos-bonus.test.js); here only the +30 is counted
    bugs.forEach((sp, i) => app.service.barn.adopt(r.body.id, { wildId: `w-${name}-${i}`, battleId: `b-${name}-${i}`, species: sp, level: 3 }));
    return { ...r.body, api: client(base, r.body.token) };
  };
  return { app, mk, setAt: (ms) => { clock = ms; }, advance: (ms) => { clock += ms; } };
}
const partnerOf = (app, p) => app.service.barn.bugs(p.id)[0];

/** Take my go and finish the match in it: every other team's bugs are dead, so the match ends when this go settles. */
async function winNow(app, me, code) {
  const t = app.bichos.doc.tables[code];
  assert.equal(t.status, 'playing');
  assert.equal(t.state.team, t.seats.findIndex((s) => s.id === me.id), 'my go');
  for (const b of t.state.bugs) if (b.team !== t.state.team) { b.alive = false; b.hp = 0; b.st = 'gone'; }
  return me.api.post(`/bichos/tables/${code}/turn`, { n: t.state.turn, events: [{ f: 0, k: 'end' }] });
}
const startCpu = async (me) => (await me.api.post('/bichos/tables', { mode: 'cpu', cpu: 1, level: 'facil' })).body;

test('a win pays +30 XP to the partner, once, with the level and the name on the result', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora', 'phanaeus']);
  const bank = (await ty.api.get('/me')).body.bankroll;
  const lead = partnerOf(app, ty), other = app.service.barn.bugs(ty.id)[1], xp0 = lead.xp || 0, otherXp0 = other.xp || 0;
  const v0 = await startCpu(ty);
  const r = await winNow(app, ty, v0.code);
  assert.equal(r.status, 200); assert.equal(r.body.status, 'over'); assert.equal(r.body.result.winner, r.body.me);
  const x = r.body.result.xp;
  assert.equal(x.xp, WIN_XP); assert.equal(x.kind, 'cpu'); assert.ok(x.name);
  assert.equal(x.levelBefore, levelFor(xp0, lead.cap)); assert.equal(x.levelAfter, levelFor(xp0 + WIN_XP, lead.cap));
  assert.equal(partnerOf(app, ty).xp, xp0 + WIN_XP, 'the partner got it');
  assert.equal(app.service.barn.bugs(ty.id)[1].xp || 0, otherXp0, 'only that one bug');
  // reloading, replaying, asking again: nothing more
  for (let i = 0; i < 3; i++) await ty.api.get(`/bichos/tables/${v0.code}`);
  await ty.api.post(`/bichos/tables/${v0.code}/seen`, { n: r.body.state.turn });
  assert.equal((await ty.api.post(`/bichos/tables/${v0.code}/turn`, { n: v0.state.turn, events: [{ f: 0, k: 'end' }] })).status, 409, 'the match is over');
  app.bichos.awardWin(app.bichos.doc.tables[v0.code]); // even a direct second call is a no-op
  assert.equal(partnerOf(app, ty).xp, xp0 + WIN_XP);
  assert.equal((await ty.api.get(`/bichos/tables/${v0.code}`)).body.result.xp.xp, WIN_XP, 'the result stays on the match');
  assert.equal((await ty.api.get('/me')).body.bankroll, bank, 'no money moved');
});

test('the XP goes through the barn: it can level the bug up', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  // park the partner a hair under a level boundary (levels come at 40 * n^2 xp)
  const lead = partnerOf(app, ty), need = 40 * 16;
  app.service.barn.commitPen(ty.id, { ...structuredClone(lead), xp: need - 5 });
  const lvl = levelFor(need - 5, lead.cap);
  const r = await winNow(app, ty, (await startCpu(ty)).code);
  assert.equal(r.body.result.xp.levelBefore, lvl); assert.equal(r.body.result.xp.levelAfter, levelFor(need - 5 + WIN_XP, lead.cap));
  assert.ok(r.body.result.xp.levelAfter > r.body.result.xp.levelBefore, 'leveled up');
});

test('a loss, or strays only, pays nothing', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), stray = await mk('Stray');
  const xp0 = partnerOf(app, ty).xp || 0;
  // lose: wipe my team instead; the CPU wins
  const v = await startCpu(ty), tb = app.bichos.doc.tables[v.code];
  for (const b of tb.state.bugs) if (b.team === tb.state.team) { b.alive = false; b.hp = 0; b.st = 'gone'; }
  // (the CPU may be up first; either way the match ends with the CPU team standing)
  tb.state.phase = 'aim'; tb.state.timer = 1;
  const r = await ty.api.post(`/bichos/tables/${v.code}/turn`, { n: tb.state.turn, events: [{ f: 0, k: 'end' }] });
  assert.equal(r.status, 200); assert.equal(r.body.status, 'over', 'the match ended');
  assert.notEqual(r.body.result.winner, r.body.me); assert.equal(r.body.result.xp, undefined);
  assert.equal(partnerOf(app, ty).xp || 0, xp0, 'a loss pays nothing');
  // no barn bug: a win is a win, but there is no bug to pay
  const w = await winNow(app, stray, (await startCpu(stray)).code);
  assert.equal(w.body.status, 'over'); assert.equal(w.body.result.xp, undefined);
});

test('vs-CPU wins pay 3 a day; the 4th shows the cap and pays nothing; tomorrow it resets', async (t) => {
  const { app, mk, advance } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const xp0 = partnerOf(app, ty).xp || 0;
  const results = [];
  for (let i = 0; i < CPU_WIN_XP_PER_DAY + 1; i++) results.push((await winNow(app, ty, (await startCpu(ty)).code)).body.result.xp);
  assert.deepEqual(results.slice(0, CPU_WIN_XP_PER_DAY).map((x) => x.xp), Array(CPU_WIN_XP_PER_DAY).fill(WIN_XP));
  const last = results[CPU_WIN_XP_PER_DAY];
  assert.equal(last.xp, 0); assert.equal(last.capped, true); assert.equal(last.cap, CPU_WIN_XP_PER_DAY);
  assert.equal(partnerOf(app, ty).xp, xp0 + WIN_XP * CPU_WIN_XP_PER_DAY, 'three awards, no more');
  advance(24 * 3600e3);
  const next = (await winNow(app, ty, (await startCpu(ty)).code)).body.result.xp;
  assert.equal(next.xp, WIN_XP, 'a new day, a new three');
});

test('friends: the winner is paid, the loser is not; the daily backstop applies to friends too', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), joe = await mk('Joe', ['phanaeus']);
  const play = async (winner = null) => {
    const f = (await ty.api.post('/bichos/tables', { mode: 'friends' })).body;
    await joe.api.post(`/bichos/tables/${f.code}/join`, {});
    await ty.api.post(`/bichos/tables/${f.code}/start`, { cpu: 0 });
    const tb = app.bichos.doc.tables[f.code];
    let up = tb.seats[tb.state.team].id === ty.id ? ty : joe;
    if (winner && up !== winner) { // the other side takes a quiet go, so the one we want is up
      await up.api.post(`/bichos/tables/${f.code}/turn`, { n: tb.state.turn, events: [{ f: 0, k: 'end' }] });
      up = winner;
    }
    return { r: await winNow(app, up, f.code), up };
  };
  const tx0 = partnerOf(app, ty).xp || 0, jx0 = partnerOf(app, joe).xp || 0;
  const { r, up } = await play(ty);
  assert.equal(r.body.result.xp.xp, WIN_XP); assert.equal(r.body.result.xp.kind, 'friends');
  const loser = up === ty ? joe : ty;
  assert.equal(partnerOf(app, up).xp, (up === ty ? tx0 : jx0) + WIN_XP);
  assert.equal(partnerOf(app, loser).xp || 0, (loser === ty ? tx0 : jx0), 'the loser gets nothing');
  const rest = []; for (let i = 0; i < FRIEND_WIN_XP_PER_DAY; i++) rest.push(((await play(ty)).r.body.result.xp));
  assert.equal(rest.filter((x) => x.xp === WIN_XP).length, FRIEND_WIN_XP_PER_DAY - 1, 'ten a day in all, one already used');
  assert.equal(rest[rest.length - 1].capped, true, 'friends get a daily backstop too');
});

test('a walkover pays nothing: you have to have played a go', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), joe = await mk('Joe', ['phanaeus']);
  const f = (await ty.api.post('/bichos/tables', { mode: 'friends' })).body;
  await joe.api.post(`/bichos/tables/${f.code}/join`, {});
  await ty.api.post(`/bichos/tables/${f.code}/start`, { cpu: 0 });
  const tb = app.bichos.doc.tables[f.code];
  const idle = tb.seats[tb.state.team].id === ty.id ? joe : ty, mover = idle === ty ? joe : ty;
  // the one who is up leaves at once; the other side wins having never moved
  const xp0 = partnerOf(app, idle).xp || 0;
  assert.equal((await mover.api.post(`/bichos/tables/${f.code}/leave`)).status, 200);
  const v = (await idle.api.get(`/bichos/tables/${f.code}`)).body;
  assert.notEqual(v.result?.xp?.xp, WIN_XP);
  assert.equal(partnerOf(app, idle).xp || 0, xp0);
});
