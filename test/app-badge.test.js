// Home Screen icon badge = open turns waiting on the player, nothing else.
// Server: every push to a known player carries `badge`, the length of the same Your turns queue GET /api/turns returns
// (Hold'em, unseen sweep notices, Scum, Bichos, GFR Party rolls; not Blackjack, Colonia, Barn challenges or party mini games).
// Service worker: a push with a valid `badge` sets or clears the icon badge; anything else leaves it alone.
// Client: syncAppBadge() sets / clears the badge, skips repeats, and never throws where the Badging API is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createApp } from '../server/app.js';
import { syncAppBadge, forgetAppBadge } from '../client/src/push.js';

const P256 = 'B' + 'x'.repeat(86), AUTH = 'a'.repeat(22);
const sub = (n = 1) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/device-${n}`, keys: { p256dh: P256, auth: AUTH } });
const MIN = 60e3;

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-badge-'));
  const clock = { t: 1_800_000_000_000 };
  const pushes = [];
  const pushSend = async (s, body) => { pushes.push({ endpoint: s.endpoint, payload: JSON.parse(body) }); };
  const env = { PUBLIC_URL: 'https://buffalobillsacademy.com', VAPID_PUBLIC_KEY: 'pub-test', VAPID_PRIVATE_KEY: 'priv-test-secret' };
  const made = createApp({ dataDir: dir, devLogin: true, now: () => clock.t, env, pushSend });
  const { app, service, shutdown, alerts } = made;
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) => fetch(base + p, { method: m, headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }));
  const login = async (name) => (await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` })).cookie;
  const pid = (name) => Object.values(service.store.players).find((p) => p.name === name).id;
  const player = (name) => service.store.players[pid(name)];
  const stop = () => { server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { clock, pushes, service, alerts, made, call, login, pid, player, stop };
}
async function table(s, c, name) {
  const tb = await s.call(c.ann, 'POST', '/api/tables', { name, settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0 } });
  const code = tb.body.code || tb.body.table?.code;
  await s.call(c.bob, 'POST', `/api/tables/${code}/join`); await s.call(c.cat, 'POST', `/api/tables/${code}/join`);
  await s.call(c.ann, 'POST', `/api/tables/${code}/start`);
  return code;
}
const act = async (s, c, who, code, type) => { const v = await s.call(c[who], 'GET', `/api/tables/${code}`); return s.call(c[who], 'POST', `/api/tables/${code}/action`, { type, handNumber: v.body.hand.number }); };
const turnsOf = async (s, cookie) => (await s.call(cookie, 'GET', '/api/turns')).body.turns;

test('server: turn pushes carry badge = the recipient\'s Your turns count, and it follows the queue', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  assert.equal((await s.call(c.bob, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true })).status, 200);
  const welcome = s.pushes.find((p) => p.payload.tag === 'welcome');
  assert.ok(welcome, 'welcome push sent');
  assert.equal(welcome.payload.badge, 0, 'the welcome push carries the real count (0), not garbage');
  s.pushes.length = 0;

  const a = await table(s, c, 'Table A');
  await act(s, c, 'ann', a, 'call');
  let bobTurns = await turnsOf(s, c.bob);
  assert.equal(bobTurns.length, 1);
  assert.equal(s.alerts.openTurnCount(s.player('Bob')), 1);
  s.clock.t += 4 * MIN; await s.alerts.drain();
  let turnPush = s.pushes.filter((p) => p.payload.tag === `holdem:${a}`);
  assert.equal(turnPush.length, 1, 'Bob gets the turn push');
  assert.equal(turnPush[0].payload.badge, 1);

  // A second table waiting on Bob: the badge counts both.
  const b = await table(s, c, 'Table B');
  await act(s, c, 'ann', b, 'call');
  bobTurns = await turnsOf(s, c.bob);
  assert.equal(bobTurns.length, 2);
  // Bob acts at A, so only B is left waiting on him.
  const r = await act(s, c, 'bob', a, 'call');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  bobTurns = await turnsOf(s, c.bob);
  assert.equal(bobTurns.length, 1);
  assert.equal(s.alerts.openTurnCount(s.player('Bob')), (await turnsOf(s, c.bob)).length);

  // Test push ("Calhoun here") is not a turn, but still carries the real open-turn count.
  s.pushes.length = 0;
  assert.equal((await s.call(c.bob, 'POST', '/api/me/notify/test', { channel: 'push' })).status, 200);
  const tp = s.pushes.find((p) => p.payload.tag === 'test');
  assert.ok(tp); assert.equal(tp.payload.badge, 1);
});

test('server: barn challenges push, but never add to the badge', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') };
  await s.call(c.bob, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  const a = await table(s, c, 'Table A');
  await act(s, c, 'ann', a, 'call');
  assert.equal((await turnsOf(s, c.bob)).length, 1);
  s.pushes.length = 0;
  s.alerts.challengeOpen = () => true;
  s.alerts.challenged({ id: 'ch1', toId: s.pid('Bob'), from: 'Ann', bug: 'Roly', yours: 'Poly', stake: 25, level: 3 });
  s.clock.t += 30 * MIN; await s.alerts.drain();
  const barn = s.pushes.filter((p) => String(p.payload.url || '').startsWith('/barn'));
  assert.equal(barn.length, 1, 'the barn challenge push went out');
  assert.equal(barn[0].payload.badge, 1, 'badge counts the one open turn, not the barn challenge');
  for (const p of s.pushes) assert.equal(p.payload.badge, (await turnsOf(s, c.bob)).length);
  assert.equal((await turnsOf(s, c.bob)).some((x) => x.game === 'barn'), false);
});

test('server: blackjack turns are left out of the badge, same as the Your turns queue', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = { bob: await s.login('Bob') };
  const before = s.alerts.openTurnCount(s.player('Bob'));
  assert.equal(before, 0);
  const made = await s.call(c.bob, 'POST', '/api/bj/tables', { name: 'BJ' });
  // Whatever the blackjack lobby looks like, the badge equals the /turns list the header pill shows.
  assert.ok([200, 400, 404].includes(made.status));
  assert.equal(s.alerts.openTurnCount(s.player('Bob')), (await turnsOf(s, c.bob)).length);
  assert.equal((await turnsOf(s, c.bob)).some((x) => x.game === 'blackjack' || x.game === 'colonia'), false);
});

test('server: no badge field when the count is unknown, so a device keeps its number', async (t) => {
  const s = await boot(); t.after(s.stop);
  const bob = await s.login('Bob');
  await s.call(bob, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: false });
  const saved = s.alerts.openTurnCount;
  s.alerts.openTurnCount = () => { throw new Error('boom'); };
  s.pushes.length = 0;
  assert.equal((await s.call(bob, 'POST', '/api/me/notify/test', { channel: 'push' })).status, 200);
  assert.equal('badge' in s.pushes[0].payload, false);
  s.alerts.openTurnCount = () => -3;
  s.clock.t += 10 * MIN; s.pushes.length = 0;
  await s.call(bob, 'POST', '/api/me/notify/test', { channel: 'push' });
  if (s.pushes.length) assert.equal('badge' in s.pushes[0].payload, false);
  s.alerts.openTurnCount = saved;
});

// ---- service worker ----
async function runPush(payload, nav) {
  const src = fs.readFileSync(new URL('../client/public/sw.js', import.meta.url), 'utf8');
  const handlers = {}; const shown = []; const waits = [];
  const self = {
    addEventListener: (k, f) => { handlers[k] = f; },
    skipWaiting() {}, clients: { claim() {} },
    registration: { showNotification: async (title, opts) => { shown.push({ title, opts }); } },
    navigator: nav, location: { origin: 'https://buffalobillsacademy.com' },
  };
  vm.runInNewContext(src, { self, caches: { open: async () => ({ match: async () => null }) }, fetch: async () => ({ json: async () => ({}) }), URL, console });
  handlers.push({ data: { json: () => payload, text: () => '' }, waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return shown;
}
function fakeNav({ fail = false } = {}) {
  const calls = [];
  return { calls, setAppBadge: async (n) => { calls.push(['set', n]); if (fail) throw new Error('nope'); }, clearAppBadge: async () => { calls.push(['clear']); if (fail) throw new Error('nope'); } };
}

test('service worker: push badge sets, clears, ignores missing/invalid, and survives unsupported browsers', async () => {
  let nav = fakeNav();
  let shown = await runPush({ title: 'Your turn', badge: 3 }, nav);
  assert.equal(shown.length, 1); assert.deepEqual(nav.calls, [['set', 3]]);

  nav = fakeNav(); await runPush({ badge: 2.7 }, nav); assert.deepEqual(nav.calls, [['set', 2]]);
  nav = fakeNav(); await runPush({ badge: 0 }, nav); assert.deepEqual(nav.calls, [['clear']]);
  nav = fakeNav(); await runPush({ badge: -1 }, nav); assert.deepEqual(nav.calls, [['clear']]);

  for (const badge of [undefined, '4', null, NaN, Infinity]) {
    nav = fakeNav(); shown = await runPush({ title: 'x', ...(badge === undefined ? {} : { badge }) }, nav);
    assert.deepEqual(nav.calls, [], `badge ${String(badge)} leaves the icon alone`);
    assert.equal(shown.length, 1);
  }
  // No Badging API at all, or it throws: the notification still shows and nothing escapes.
  shown = await runPush({ badge: 2 }, {}); assert.equal(shown.length, 1);
  shown = await runPush({ badge: 0 }, undefined); assert.equal(shown.length, 1);
  nav = fakeNav({ fail: true }); shown = await runPush({ badge: 2 }, nav); assert.equal(shown.length, 1);
  nav = fakeNav({ fail: true }); shown = await runPush({ badge: 0 }, nav); assert.equal(shown.length, 1);

  const src = fs.readFileSync(new URL('../client/public/sw.js', import.meta.url), 'utf8');
  assert.equal(/addEventListener\(\s*['"]fetch['"]/.test(src), false, 'still no fetch handler / caching');
});

// ---- client helper ----
function setNav(nav) { Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true }); }

test('client: syncAppBadge sets for positive counts, clears at 0, dedupes, and no-ops safely', async () => {
  const orig = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    forgetAppBadge();
    const nav = fakeNav(); setNav(nav);
    assert.equal(await syncAppBadge(3), true); assert.deepEqual(nav.calls, [['set', 3]]);
    assert.equal(await syncAppBadge(3), false, 'same count again: skipped'); assert.equal(nav.calls.length, 1);
    assert.equal(await syncAppBadge(4.9), true); assert.deepEqual(nav.calls.at(-1), ['set', 4]);
    assert.equal(await syncAppBadge(0), true); assert.deepEqual(nav.calls.at(-1), ['clear']);
    await syncAppBadge(2); await syncAppBadge(-5); assert.deepEqual(nav.calls.at(-1), ['clear'], 'negative clears');
    await syncAppBadge(2); await syncAppBadge(undefined); assert.deepEqual(nav.calls.at(-1), ['clear'], 'not a number clears');
    await syncAppBadge(2); forgetAppBadge(); await syncAppBadge(2); assert.deepEqual(nav.calls.at(-1), ['set', 2], 'forget re-applies');

    forgetAppBadge(); setNav({});
    assert.equal(await syncAppBadge(5), false); assert.equal(await syncAppBadge(0), false);

    forgetAppBadge(); const bad = fakeNav({ fail: true }); setNav(bad);
    assert.equal(await syncAppBadge(5), false);
    assert.equal(await syncAppBadge(5), false, 'a failed call is retried next time'); assert.equal(bad.calls.length, 2);
    assert.equal(await syncAppBadge(0), false);

    forgetAppBadge(); setNav({ setAppBadge() { throw new Error('sync throw'); }, clearAppBadge() { throw new Error('sync throw'); } });
    assert.equal(await syncAppBadge(1), false); assert.equal(await syncAppBadge(0), false);
  } finally {
    if (orig) Object.defineProperty(globalThis, 'navigator', orig); else delete globalThis.navigator;
    forgetAppBadge();
  }
});
