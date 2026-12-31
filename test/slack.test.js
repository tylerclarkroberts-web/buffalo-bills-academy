// Slack turn alerts against a mocked Slack Web API: connect, not-found, turn pings, dedupe, reminders,
// and Slack failures never touching the game. Nothing here talks to the real slack.com.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { SlackClient, turnMessage, hoursLeft, nudgeMessage, NUDGE_FIRST_MS, NUDGE_EVERY_MS, NUDGE_MAX, tableHasBots, isBotPlayerId, turnFacts, bjTurns, scumTurns } from '../server/slack.js';

const TOKEN = 'xoxb-test-not-real';
const USERS = { 'ann@x.test': 'UANN', 'bob@x.test': 'UBOB', 'cat@x.test': 'UCAT' };

function mockSlack() {
  const m = { calls: [], dms: [], fail: 0, down: false };
  m.fetch = async (url, init) => {
    const u = new URL(url); const method = u.pathname.replace('/api/', '');
    const auth = init.headers.authorization;
    const body = init.body ? JSON.parse(init.body) : Object.fromEntries(u.searchParams);
    m.calls.push({ method, body });
    const res = (status, json) => ({ status, json: async () => json });
    if (auth !== `Bearer ${TOKEN}`) return res(200, { ok: false, error: 'invalid_auth' });
    if (m.down) throw new Error('connect ECONNREFUSED');
    if (m.fail > 0) { m.fail--; return res(500, {}); }
    if (method === 'users.lookupByEmail') return USERS[body.email] ? res(200, { ok: true, user: { id: USERS[body.email], team_id: 'T1' } }) : res(200, { ok: false, error: 'users_not_found' });
    if (method === 'conversations.open') return res(200, { ok: true, channel: { id: `D${body.users}` } });
    if (method === 'chat.postMessage') { m.dms.push({ to: body.channel.slice(1), text: body.text, blocks: body.blocks }); return res(200, { ok: true, ts: '1' }); }
    return res(200, { ok: false, error: 'unknown_method' });
  };
  return m;
}

async function boot({ token = TOKEN, botDelayScale } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-slack-'));
  const clock = { t: 1_800_000_000_000 };
  const slack = mockSlack();
  const logs = [];
  const origWarn = console.warn; console.warn = (...a) => logs.push(a.join(' '));
  const { app, service, shutdown } = createApp({ dataDir: dir, devLogin: true, now: () => clock.t, env: token ? { SLACK_BOT_TOKEN: token, PUBLIC_URL: 'https://buffalobillsacademy.com' } : {}, slackFetch: slack.fetch, slackRetryMs: 1, snapshots: false, ...(botDelayScale !== undefined ? { botDelayScale } : {}) });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) => fetch(base + p, { method: m, headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }));
  const login = async (name) => (await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` })).cookie;
  const stop = () => { console.warn = origWarn; server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { dir, clock, slack, logs, service, call, login, stop, idle: () => service.slack.idle() };
}

// Ann hosts, Bob and Cat join; returns the table code once the first hand is dealt.
async function threeHanded(s, cookies, settings = {}) {
  const tb = await s.call(cookies.ann, 'POST', '/api/tables', { name: 'Porch <Game>', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0, ...settings } });
  const code = tb.body.code || tb.body.table?.code;
  await s.call(cookies.bob, 'POST', `/api/tables/${code}/join`);
  await s.call(cookies.cat, 'POST', `/api/tables/${code}/join`);
  await s.call(cookies.ann, 'POST', `/api/tables/${code}/start`);
  return code;
}
const toAct = (s, code) => { const t = s.service.store.getTable(code); return t.seats[t.hand.toAct]; };
const cookieOf = (cookies, seat) => cookies[seat.name.toLowerCase()];

test('connect: prefilled email is looked up and saved without a DM; test DMs are off', async (t) => {
  const s = await boot(); t.after(s.stop);
  const ann = await s.login('Ann');
  let me = (await s.call(ann, 'GET', '/api/me')).body;
  assert.deepEqual(me.slack, { enabled: true, on: true, email: 'ann@x.test', source: 'account', accountEmail: 'ann@x.test', override: null, connected: false, matched: null });
  assert.equal(s.slack.calls.length, 0, 'signing in never calls Slack (lookups are lazy)');
  const r = await s.call(ann, 'POST', '/api/me/slack', { email: ' Ann@X.test ' });
  assert.equal(r.status, 200); assert.equal(r.body.connected, true); assert.equal(r.body.source, 'manual');
  assert.equal(s.service.store.players[me.id].slack.email, 'ann@x.test');
  assert.equal(s.slack.dms.length, 0);
  assert.equal((await s.call(ann, 'POST', '/api/me/slack/test')).status, 400);
  assert.equal(s.slack.dms.length, 0);
  me = (await s.call(ann, 'GET', '/api/me')).body; assert.equal(me.slack.email, 'ann@x.test');
  const d = (await s.call(ann, 'DELETE', '/api/me/slack')).body;
  assert.equal(d.source, 'account', 'removing the Slack email falls back to the account email'); assert.equal(d.connected, true);
  assert.equal(s.service.store.players[me.id].slack, undefined);
  assert.equal((await s.call(ann, 'POST', '/api/me/slack/prefs', { on: false })).body.on, false);
  assert.equal((await s.call(ann, 'POST', '/api/me/slack/test')).status, 400, 'no test DM while switched off');
  assert.equal((await s.call(null, 'POST', '/api/me/slack', { email: 'ann@x.test' })).status, 401);
});

test('connect: unknown email, bad email and Slack outages give plain messages and save nothing', async (t) => {
  const s = await boot(); t.after(s.stop);
  const ann = await s.login('Ann');
  let r = await s.call(ann, 'POST', '/api/me/slack', { email: 'nobody@x.test' });
  assert.equal(r.status, 404); assert.match(r.body.error, /No one with that email is in our Slack workspace/);
  r = await s.call(ann, 'POST', '/api/me/slack', { email: 'not an email' });
  assert.equal(r.status, 400); assert.match(r.body.error, /email address you use in Slack/);
  s.slack.down = true;
  r = await s.call(ann, 'POST', '/api/me/slack', { email: 'ann@x.test' });
  assert.equal(r.status, 502); assert.match(r.body.error, /Slack didn't answer/);
  assert.equal(s.slack.calls.filter((c) => c.method === 'users.lookupByEmail' && c.body.email === 'ann@x.test').length, 2, 'tried, then retried once');
  assert.equal(Object.values(s.service.store.players).some((p) => p.slack), false);
  assert.ok(s.logs.every((l) => !l.includes(TOKEN)), 'token never logged');
});

test('disabled without SLACK_BOT_TOKEN: status says so, connect refuses, the game never calls Slack', async (t) => {
  const s = await boot({ token: '' }); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  const st = (await s.call(c.ann, 'GET', '/api/me')).body.slack;
  assert.equal(st.enabled, false); assert.equal(st.connected, false);
  assert.equal((await s.call(c.ann, 'POST', '/api/me/slack', { email: 'ann@x.test' })).status, 503);
  await threeHanded(s, c);
  assert.equal(s.slack.calls.length, 0);
});

test('turn pings: poker turns no longer send Slack DMs', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  for (const n of ['ann', 'bob', 'cat']) await s.call(c[n], 'POST', '/api/me/slack', { email: n + '@x.test' });
  const code = await threeHanded(s, c); await s.idle();
  let moved = 0;
  for (let k = 0; k < 3 && s.service.store.getTable(code).hand; k++) {
    const who = toAct(s, code); const v = await s.call(cookieOf(c, who), 'GET', '/api/tables/' + code);
    const r = await s.call(cookieOf(c, who), 'POST', '/api/tables/' + code + '/action', { type: v.body.legal?.canCheck ? 'check' : 'call', handNumber: v.body.hand.number });
    assert.equal(r.status, 200); moved++;
  }
  assert.ok(moved > 0);
  await s.idle();
  s.service.slack.tableChanged(s.service.store.getTable(code));
  s.clock.t += 24 * 3600 * 1000 + 1000; s.service.runDue(); await s.idle();
  assert.deepEqual(s.slack.dms, []);
});

test('poker carries on while Slack is down without attempting player DMs', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  for (const n of ['ann', 'bob', 'cat']) await s.call(c[n], 'POST', '/api/me/slack', { email: n + '@x.test' });
  const code = await threeHanded(s, c); await s.idle();
  s.slack.calls.length = 0;
  s.slack.down = true;
  let moved = 0;
  for (let k = 0; k < 3 && s.service.store.getTable(code).hand; k++) {
    const who = toAct(s, code); const v = await s.call(cookieOf(c, who), 'GET', '/api/tables/' + code);
    const r = await s.call(cookieOf(c, who), 'POST', '/api/tables/' + code + '/action', { type: v.body.legal?.canCheck ? 'check' : 'call', handNumber: v.body.hand.number });
    assert.equal(r.status, 200); moved++;
  }
  assert.ok(moved > 0);
  await s.idle();
  assert.deepEqual(s.slack.calls, []);
  assert.ok(s.logs.every((l) => !l.includes(TOKEN) && !l.includes('to call')));
});

test('reminder: no Slack DM when four hours remain on a turn', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  for (const n of ['ann', 'bob', 'cat']) await s.call(c[n], 'POST', '/api/me/slack', { email: n + '@x.test' });
  const code = await threeHanded(s, c); await s.idle();
  s.clock.t += 20 * 3600 * 1000 + 1000; s.service.slack.sweep(); await s.idle();
  assert.ok(s.service.slack.state.reminded[code], 'the reminder time was reached');
  assert.deepEqual(s.slack.dms, []);
});

test('scheduled reminder: the timer sends no Slack DM', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  for (const n of ['ann', 'bob', 'cat']) await s.call(c[n], 'POST', '/api/me/slack', { email: n + '@x.test' });
  const code = await threeHanded(s, c); await s.idle();
  s.clock.t += 20 * 3600 * 1000 + 5;
  s.service.slack.reschedule();
  await new Promise((r) => setTimeout(r, 150)); await s.idle();
  assert.ok(s.service.slack.state.reminded[code]);
  assert.deepEqual(s.slack.dms, []);
});

test('message helpers: wording for check vs call and time left', () => {
  const f = { code: 'ABC123', table: 'T', hand: 3, street: 'flop', toCall: 0, pot: 40, stack: 90, left: 23.6 * 3600000 };
  const m = turnMessage(f, { publicUrl: 'https://x.test' });
  assert.match(m.text, /you can check, act within 24 hours\. https:\/\/x\.test\/t\/ABC123/);
  assert.equal(hoursLeft(30 * 60000), 'within 30 minutes');
  assert.equal(new SlackClient({}).enabled, false);
});

test('auto-link: account emails match Slack with no setup; lookups are lazy, cached, and a no-match is skipped silently', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), dan: await s.login('Dan') }; // dan@x.test is not in Slack
  s.service.slack.state.lookups = {};
  const tb = await s.call(c.ann, 'POST', '/api/tables', { name: 'Auto', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0 } });
  const code = tb.body.code || tb.body.table?.code;
  await s.call(c.bob, 'POST', `/api/tables/${code}/join`); await s.call(c.dan, 'POST', `/api/tables/${code}/join`);
  assert.equal(s.slack.calls.length, 0, 'nothing looked up before a turn');
  await s.call(c.ann, 'POST', `/api/tables/${code}/start`); await s.idle();
  const lookups = () => s.slack.calls.filter((x) => x.method === 'users.lookupByEmail').map((x) => x.body.email);
  const act = async () => { const who = toAct(s, code); const ck = { Ann: c.ann, Bob: c.bob, Dan: c.dan }[who.name]; const v = await s.call(ck, 'GET', `/api/tables/${code}`);
    await s.call(ck, 'POST', `/api/tables/${code}/action`, { type: v.body.legal?.canCheck ? 'check' : 'call', handNumber: v.body.hand.number }); await s.idle(); };
  for (let k = 0; k < 8 && s.service.store.getTable(code).hand; k++) await act();
  assert.deepEqual(s.slack.dms, [], 'game turns no longer send Slack DMs');
  for (const name of ['Bob', 'Dan']) await s.service.slack.resolve(Object.values(s.service.store.players).find((x) => x.name === name));
  const L = lookups();
  assert.equal(L.filter((e) => e === 'bob@x.test').length, 1, 'one lookup per email, then cached');
  assert.equal(L.filter((e) => e === 'dan@x.test').length, 1, 'a miss is cached too');
  assert.ok(s.service.slack.state.lookups['dan@x.test'].miss);
  assert.ok(s.logs.every((l) => !/dan/i.test(l)), 'no-match is silent');
  const dan = (await s.call(c.dan, 'GET', '/api/me/slack')).body;
  assert.equal(dan.matched, false); assert.equal(dan.connected, false);
  // the miss expires after 12 hours and is tried again
  s.clock.t += 13 * 3600 * 1000;
  const p = Object.values(s.service.store.players).find((x) => x.name === 'Dan');
  assert.equal(s.service.slack.mayAlert(p), true);
  assert.deepEqual(await s.service.slack.resolve(p), { miss: true });
  assert.equal(lookups().filter((e) => e === 'dan@x.test').length, 2);
});

test('auto-link: a manual Slack email overrides, accounts without email have no auto-link, and off means never DM', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  // Dan signs up with a username and password, no email: no auto-link
  const reg = await s.call(null, 'POST', '/auth/register', { username: 'danpw', password: 'Correct-horse-battery-9', name: 'Dan' });
  assert.equal(reg.status, 200, JSON.stringify(reg.body)); {
    const st = (await s.call(reg.cookie, 'GET', '/api/me/slack')).body;
    assert.equal(st.email, null); assert.equal(st.source, null); assert.equal(st.on, true);
    const dp = Object.values(s.service.store.players).find((x) => x.name === 'Dan');
    assert.equal(s.service.slack.mayAlert(dp), false);
    assert.deepEqual(await s.service.slack.resolve(dp), { miss: true, why: 'no_email' });
  }
  // Bob's Slack email differs from his account email
  const pb = Object.values(s.service.store.players).find((x) => x.name === 'Bob');
  pb.google.email = 'bobby@work.test';
  assert.deepEqual(await s.service.slack.resolve(pb), { miss: true });
  const r = await s.call(c.bob, 'POST', '/api/me/slack', { email: 'bob@x.test' });
  assert.equal(r.body.source, 'manual'); assert.equal(r.body.connected, true);
  assert.deepEqual(await s.service.slack.resolve(pb), { id: 'UBOB' });
  // Cat switches off: no turn DMs, no reminders
  await s.call(c.cat, 'POST', '/api/me/slack/prefs', { on: false });
  s.slack.dms.length = 0;
  const code = await threeHanded(s, c); await s.idle();
  for (let k = 0; k < 8 && s.service.store.getTable(code).hand; k++) {
    const who = toAct(s, code); const v = await s.call(cookieOf(c, who), 'GET', `/api/tables/${code}`);
    await s.call(cookieOf(c, who), 'POST', `/api/tables/${code}/action`, { type: v.body.legal?.canCheck ? 'check' : 'call', handNumber: v.body.hand.number }); await s.idle();
    s.clock.t += 21 * 3600 * 1000; s.service.slack.sweep(); await s.idle(); s.clock.t -= 21 * 3600 * 1000;
  }
  assert.deepEqual(s.slack.dms, [], 'no player gets Slack turn DMs');
  assert.equal(s.service.slack.mayAlert(Object.values(s.service.store.players).find((x) => x.name === 'Cat')), false);
  assert.equal(s.service.slack.target(pb).email, 'bob@x.test');
  // switching back on works again
  assert.equal((await s.call(c.cat, 'POST', '/api/me/slack/prefs', { on: true })).body.on, true);
});

test('auto-link: lookup failures back off and the turn alert is retried; lookups are rate limited and deduped', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  const sa = s.service.slack; sa.retryMs = [20, 20];
  sa.state.lookups = {};
  s.slack.down = true;
  const code = await threeHanded(s, c); await s.idle();
  { const v = await s.call(c.ann, 'GET', '/api/tables/' + code); const r = await s.call(c.ann, 'POST', '/api/tables/' + code + '/action', { type: 'call', handNumber: v.body.hand.number }); assert.equal(r.status, 200); }
  await s.idle();
  assert.equal(s.slack.dms.length, 0);
  const bob = Object.values(s.service.store.players).find((x) => x.name === 'Bob');
  assert.ok((await sa.resolve(bob)).error);
  assert.equal(sa.state.lookups['bob@x.test'], undefined, 'an outage is not cached as a miss');
  s.slack.down = false;
  s.clock.t += 6 * 60 * 1000; // past the 5-minute lookup back-off
  assert.deepEqual(await sa.resolve(bob), { id: 'UBOB' });
  assert.equal(s.slack.dms.length, 0);
  // in-flight dedupe and the per-minute cap
  sa.state.lookups = {}; sa.errAt.clear(); sa.recent = []; s.slack.calls.length = 0;
  const fake = (i) => ({ id: `f${i}`, google: { email: `p${i}@many.test` } });
  const pa = fake('x');
  await Promise.all([sa.resolve(pa), sa.resolve(pa), sa.resolve(pa)]);
  assert.equal(s.slack.calls.length, 1, 'concurrent lookups of one email share one call');
  const out = await Promise.all(Array.from({ length: 40 }, (_, i) => sa.resolve(fake(i))));
  assert.equal(s.slack.calls.length, 30, 'at most 30 lookups a minute');
  assert.equal(out.filter((x) => x.error === 'rate_limited').length, 11);
  s.clock.t += 61e3;
  assert.deepEqual(await sa.resolve(fake(39)), { miss: true }, 'and lookups resume next minute');
});

// ---- start nudges for hosts ----
const MIN = 60e3, HOUR = 3600e3;
async function lobbyWithTwo(s, cookies, name = 'Back <Room>') {
  const tb = await s.call(cookies.ann, 'POST', '/api/tables', { name, settings: { buyIn: 100, smallBlind: 1, bigBlind: 2 } });
  const code = tb.body.code;
  return { code, joinBob: () => s.call(cookies.bob, 'POST', `/api/tables/${code}/join`) };
}
const nudgesTo = (s, id) => s.slack.dms.filter((d) => d.to === id && /Start the game/.test(d.text));
const tick = async (s, ms) => { s.clock.t += ms; s.service.slack.sweep(); await s.idle(); };

test('start nudge: a host whose table is waiting gets no Slack DM', async (t) => {
  const s = await boot(); t.after(s.stop);
  const cookies = { ann: await s.login('Ann'), bob: await s.login('Bob') };
  const { code, joinBob } = await lobbyWithTwo(s, cookies);
  await tick(s, 30 * MIN);
  await joinBob(); await s.idle();
  await tick(s, NUDGE_FIRST_MS + MIN);
  assert.equal(s.service.slack.state.nudges[code].sent, 1, 'the first nudge time was reached');
  await tick(s, NUDGE_EVERY_MS + MIN);
  await tick(s, NUDGE_EVERY_MS + MIN);
  assert.deepEqual(s.slack.dms, []);
});

test('start nudge: starting or closing a lobby clears tracking and sends nothing after a restart', async (t) => {
  const s = await boot(); t.after(s.stop);
  const cookies = { ann: await s.login('Ann'), bob: await s.login('Bob') };
  const a = await lobbyWithTwo(s, cookies, 'Started'); await a.joinBob();
  await s.call(cookies.ann, 'POST', '/api/tables/' + a.code + '/start');
  await tick(s, NUDGE_FIRST_MS + MIN);
  assert.equal(s.service.slack.state.nudges[a.code], undefined);
  const b = await lobbyWithTwo(s, cookies, 'Later'); await b.joinBob();
  await tick(s, NUDGE_FIRST_MS + MIN);
  await s.call(cookies.ann, 'POST', '/api/tables/' + b.code + '/close');
  await tick(s, NUDGE_EVERY_MS + MIN);
  assert.equal(s.service.slack.state.nudges[b.code], undefined);
  const d = await lobbyWithTwo(s, cookies, 'Saved'); await d.joinBob();
  await tick(s, NUDGE_FIRST_MS + MIN);
  const { SlackAlerts } = await import('../server/slack.js');
  const again = new SlackAlerts({ service: s.service, client: s.service.slack.client, publicUrl: 'https://buffalobillsacademy.com' });
  assert.equal(again.state.nudges[d.code].sent, 1);
  again.sweep(); await again.idle(); again.shutdown();
  assert.deepEqual(s.slack.dms, []);
});

test('start nudge message: three escalating lines, all in Guntrad\'s voice, with a Start button', () => {
  const t = { code: 'ABC123', name: 'Porch', seats: [{ stack: 100 }, { stack: 100 }, { stack: 100 }, null] };
  const msgs = [1, 2, 3].map((n) => nudgeMessage(t, n, { publicUrl: 'https://buffalobillsacademy.com' }));
  assert.equal(new Set(msgs.map((m) => m.text)).size, 3);
  for (const m of msgs) { assert.match(m.text, /3 players/); assert.match(m.text, /https:\/\/buffalobillsacademy.com\/t\/ABC123$/); assert.equal(m.blocks[1].elements[0].text.text, 'Start the game'); assert.ok(m.text.length < 220); }
});

test('a Barn challenge reaches the challenged player in the game without a Slack DM', async (t) => {
  const s = await boot(); t.after(s.stop);
  const cookies = { ann: await s.login('Ann'), bob: await s.login('Bob') };
  const ids = Object.fromEntries(await Promise.all(Object.entries(cookies).map(async ([name, cookie]) => [name, (await s.call(cookie, 'GET', '/api/me')).body.id])));
  const barn = s.service.barn;
  for (const id of Object.values(ids)) { barn.layEgg(id); barn.doc.pens[id].hatchAt = s.clock.t; barn.view(id); barn.doc.pens[id].xp = 160; }
  barn.save();
  const sent = await s.call(cookies.ann, 'POST', '/api/barn/challenges', { to: ids.bob, stake: 30 });
  assert.equal(sent.status, 200); await s.idle();
  const incoming = (await s.call(cookies.bob, 'GET', '/api/barn')).body.challenges.incoming;
  assert.equal(incoming.length, 1); assert.ok(incoming[0].risk > 0);
  assert.equal((await s.call(cookies.bob, 'GET', '/api/barn/waiting')).body.challenges, 1);
  assert.equal((await s.call(null, 'GET', '/api/barn/waiting')).status, 401);
  await s.call(cookies.bob, 'POST', '/api/barn/challenges', { to: ids.ann, stake: 0 }); await s.idle();
  assert.deepEqual(s.slack.dms, []);
});

test('challenge alerts respect the off switch and never fail the challenge when Slack is down', async (t) => {
  const s = await boot(); t.after(s.stop);
  const cookies = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  const ids = Object.fromEntries(await Promise.all(Object.entries(cookies).map(async ([name, cookie]) => [name, (await s.call(cookie, 'GET', '/api/me')).body.id])));
  const barn = s.service.barn;
  for (const id of Object.values(ids)) { barn.layEgg(id); barn.doc.pens[id].hatchAt = s.clock.t; barn.view(id); barn.doc.pens[id].xp = 160; }
  barn.save();
  await s.call(cookies.bob, 'POST', '/api/me/slack/prefs', { on: false });
  assert.equal((await s.call(cookies.ann, 'POST', '/api/barn/challenges', { to: ids.bob, stake: 0 })).status, 200); await s.idle();
  assert.equal(s.slack.dms.length, 0, 'alerts off: nothing sent, but the challenge stands');
  assert.equal((await s.call(cookies.bob, 'GET', '/api/barn')).body.challenges.incoming.length, 1);
  s.slack.down = true;
  const during = await s.call(cookies.ann, 'POST', '/api/barn/challenges', { to: ids.cat, stake: 0 }); await s.idle();
  assert.equal(during.status, 200); assert.equal(during.body.challenges.outgoing.length, 2);
  assert.equal(s.slack.dms.length, 0); assert.equal(s.service.slack.retryTimers.size, 0);
});

test('tableHasBots: any bot seat or requested bots count; human-only tables stay false', () => {
  assert.equal(tableHasBots(null), false);
  assert.equal(tableHasBots({ seats: [{ id: 'p1', name: 'Ann', playerId: 'p1' }] }), false);
  assert.equal(tableHasBots({ settings: { bots: 0 }, seats: [{ id: 'p1' }] }), false);
  assert.equal(tableHasBots({ bots: { count: 3, friends: true }, seats: [{ playerId: 'p1' }] }), true, 'poker practice tables');
  assert.equal(tableHasBots({ settings: { bots: 2 }, seats: [{ id: 'p1' }] }), true, 'BJ/SCUM count is set at create, before bots sit');
  assert.equal(tableHasBots({ seats: [{ id: 'p1' }, { id: 'bot-0', bot: true, name: 'Dusty' }] }), true);
  assert.equal(tableHasBots({ seats: [{ id: 'scumbot-1', bot: true }] }), true);
  assert.equal(tableHasBots({ seats: [{ playerId: 'bot-ab12', name: 'Dusty' }] }), true, 'poker bot id even without the flag');
  assert.equal(isBotPlayerId('bot-ff'), true);
  assert.equal(isBotPlayerId('scumbot-0'), true);
  assert.equal(isBotPlayerId('ann'), false);
  assert.equal(isBotPlayerId(null), false);
});

test('turn, blackjack and SCUM fact helpers stay empty when a table has bots', () => {
  const poker = {
    bots: { count: 1 },
    settings: { turnSeconds: 60 },
    seats: [{ playerId: 'p', name: 'Ann', stack: 100 }],
    hand: { toAct: 0, deadline: 10_000, number: 1, street: 'preflop', players: [{ bet: 0, total: 0 }], currentBet: 0 },
  };
  assert.equal(turnFacts(poker, 0), null);
  const humanPoker = { ...poker, bots: undefined };
  assert.equal(turnFacts(humanPoker, 0).playerId, 'p');

  const bj = {
    code: 'ABC123', name: 'Porch', status: 'playing', settings: { bots: 2 }, turnSec: 86400,
    seats: [{ id: 'p', name: 'Ann', chips: 200 }, { id: 'bot-0', bot: true, chips: 200 }],
    limits: { min: 5 }, round: { no: 1, phase: 'betting', bets: {}, deadline: null },
  };
  assert.deepEqual(bjTurns(bj, 0), []);
  assert.equal(bjTurns({ ...bj, settings: { bots: 0 }, seats: [bj.seats[0]] }, 0).length, 1, 'human-only blackjack still lists the bettor');

  const scum = {
    code: 'SCUM01', name: 'Porch', status: 'playing', settings: { bots: 2 },
    seats: [{ id: 'p', name: 'Ann' }, { id: 'scumbot-0', bot: true }],
    round: { no: 1, phase: 'play', turn: 0, pile: null, deadline: 10_000, turnAt: 1 },
  };
  assert.deepEqual(scumTurns(scum, 0), []);
  assert.equal(scumTurns({ ...scum, settings: { bots: 0 }, seats: [scum.seats[0]] }, 0).length, 1, 'human-only SCUM still lists the lead');
});

test('poker tables with or without bots never Slack', async (t) => {
  const s = await boot({ botDelayScale: 0 }); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  for (const n of ['ann', 'bob', 'cat']) await s.call(c[n], 'POST', '/api/me/slack', { email: `${n}@x.test` });
  s.slack.dms.length = 0;

  const botTable = await s.call(c.ann, 'POST', '/api/tables', { name: 'Practice', bots: { count: 2, friends: true }, settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0, turnSeconds: 86400, maxPlayers: 6 } });
  assert.equal(botTable.status, 200, JSON.stringify(botTable.body));
  const botCode = botTable.body.code || botTable.body.table?.code;
  assert.equal((await s.call(c.bob, 'POST', `/api/tables/${botCode}/join`)).status, 200);
  await s.idle();
  assert.equal(s.slack.dms.length, 0, 'create, bots acting, and a friend joining: no DMs');
  const live = s.service.store.getTable(botCode);
  assert.ok(tableHasBots(live));
  assert.equal(turnFacts(live, s.clock.t), null);
  if (live.hand?.deadline) {
    s.clock.t = live.hand.deadline - 3 * 3600 * 1000; // inside the 4-hour reminder window
    s.service.slack.sweep(); await s.idle();
  }
  assert.equal(s.slack.dms.length, 0, 'no reminder on a bot table either');

  // A human-only table also sends no turn DMs now.
  s.clock.t = 1_800_000_000_000;
  const humanCode = await threeHanded(s, c);
  await s.idle();
  const who = toAct(s, humanCode);
  const v = await s.call(cookieOf(c, who), 'GET', '/api/tables/' + humanCode);
  const r = await s.call(cookieOf(c, who), 'POST', '/api/tables/' + humanCode + '/action', { type: 'call', handNumber: v.body.hand.number });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await s.idle();
  assert.ok(turnFacts(s.service.store.getTable(humanCode), s.clock.t));
  assert.deepEqual(s.slack.dms, []);
});
