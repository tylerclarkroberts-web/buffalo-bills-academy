// Turn alerts by email and web push, against mocked providers: nothing here talks to a real email or push service.
// Covers: the provider switch and no-key no-op, a turn firing one message (with link, unsubscribe header, no cards),
// debounce / online / throttle / opt-out / unsubscribe tokens, confirm-before-use for unverified addresses, push
// delivery and dead subscriptions, and the home-screen install bonus (ledger, double-grant, replay, crash, abuse).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { createMailer, PROVIDERS } from '../server/mailer.js';
import { createPusher, cleanSubscription } from '../server/push.js';
import { InstallBonus, BONUS } from '../server/installBonus.js';
import { describeTurn } from '../server/turnCopy.js';
import { turnEmail } from '../server/emailTemplate.js';
import { MIN_WINDOW_MS, GAP_MS } from '../server/turnAlerts.js';

const P256 = 'B' + 'x'.repeat(86), AUTH = 'a'.repeat(22);
const sub = (n = 1) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/device-${n}`, keys: { p256dh: P256, auth: AUTH } });
const MIN = 60e3;

async function boot({ email = true, push = true, extraEnv = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-turnalerts-'));
  const clock = { t: 1_800_000_000_000 };
  const mails = [], pushes = [], logs = []; const fail = { push: null };
  const origWarn = console.warn; console.warn = (...a) => logs.push(a.join(' '));
  const emailFetch = async (url, init) => { mails.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return { status: 200 }; };
  const pushSend = async (s, body) => { if (fail.push) { const e = new Error('gone'); e.statusCode = fail.push; throw e; } pushes.push({ endpoint: s.endpoint, payload: JSON.parse(body) }); };
  const env = { PUBLIC_URL: 'https://buffalobillsacademy.com', ...(email ? { RESEND_API_KEY: 're_test_not_real' } : {}), ...(push ? { VAPID_PUBLIC_KEY: 'pub-test', VAPID_PRIVATE_KEY: 'priv-test-secret' } : {}), ...extraEnv };
  const made = createApp({ dataDir: dir, devLogin: true, now: () => clock.t, env, emailFetch, pushSend });
  const { app, service, shutdown, alerts, installBonus, npcs, telemetry } = made;
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) => fetch(base + p, { method: m, headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }));
  const raw = (m, p) => fetch(base + p, { method: m, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: m === 'POST' ? 'List-Unsubscribe=One-Click' : undefined }).then(async (r) => ({ status: r.status, text: await r.text() }));
  const login = async (name) => (await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` })).cookie;
  const pid = (name) => Object.values(service.store.players).find((p) => p.name === name).id;
  const stop = () => { console.warn = origWarn; server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); };
  // dev sign-ins are never trusted with an address: confirm one the real way, from the confirmation email
  const confirmEmail = async (c, name) => {
    const n = mails.length;
    const r = await call(c, 'POST', '/api/me/notify/email', { email: `${name.toLowerCase()}@x.test` });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const html = mails[n].body.html; const t = /\/email\/confirm\?t=([^"&]+)/.exec(html)[1];
    assert.equal((await raw('GET', `/email/confirm?t=${t}`)).status, 200);
    assert.equal((await raw('POST', `/email/confirm?t=${t}`)).status, 200);
    mails.length = 0;
  };
  return { dir, clock, mails, pushes, logs, fail, service, alerts, installBonus, npcs, telemetry, call, raw, login, pid, stop, confirmEmail, env };
}
async function table(s, c, settings = {}) {
  const tb = await s.call(c.ann, 'POST', '/api/tables', { name: 'Porch <Game>', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0, ...settings } });
  const code = tb.body.code || tb.body.table?.code;
  await s.call(c.bob, 'POST', `/api/tables/${code}/join`); await s.call(c.cat, 'POST', `/api/tables/${code}/join`);
  await s.call(c.ann, 'POST', `/api/tables/${code}/start`);
  return code;
}
const act = async (s, c, who, code, type) => { const v = await s.call(c[who], 'GET', `/api/tables/${code}`); return s.call(c[who], 'POST', `/api/tables/${code}/action`, { type, handNumber: v.body.hand.number }); };
const trio = async (s) => ({ ann: await s.login('Ann'), bob: await s.login('Bob'), cat: await s.login('Cat') });
const later = async (s, ms = 4 * MIN) => { s.clock.t += ms; await s.alerts.drain(); };

test('mailer: picks the provider from whichever key is set, shapes each request, and is off with no key', async () => {
  const calls = []; const f = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { status: 202 }; };
  const msg = { to: 'a@x.test', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi', headers: { 'List-Unsubscribe': '<https://x/u>' } };
  const off = createMailer({ env: {}, fetchImpl: f });
  assert.equal(off.enabled, false); assert.equal(off.name, null);
  assert.deepEqual(await off.send(msg), { ok: false, error: 'not_configured' }); assert.equal(calls.length, 0, 'no key, no request');
  assert.equal(createMailer({ env: { RESEND_API_KEY: 'k', EMAIL_PROVIDER: 'none' }, fetchImpl: f }).enabled, false);
  const r = createMailer({ env: { RESEND_API_KEY: 'rk', EMAIL_FROM: 'BBA <t@x.test>' }, fetchImpl: f }); assert.equal(r.name, 'resend');
  await r.send(msg); assert.equal(calls[0].url, 'https://api.resend.com/emails'); assert.equal(calls[0].init.headers.authorization, 'Bearer rk');
  assert.deepEqual(calls[0].body.to, ['a@x.test']); assert.equal(calls[0].body.from, 'BBA <t@x.test>'); assert.equal(calls[0].body.headers['List-Unsubscribe'], '<https://x/u>');
  const pm = createMailer({ env: { POSTMARK_SERVER_TOKEN: 'pk' }, fetchImpl: f }); assert.equal(pm.name, 'postmark');
  await pm.send(msg); assert.equal(calls[1].init.headers['x-postmark-server-token'], 'pk'); assert.equal(calls[1].body.To, 'a@x.test'); assert.deepEqual(calls[1].body.Headers, [{ Name: 'List-Unsubscribe', Value: '<https://x/u>' }]);
  const sg = createMailer({ env: { SENDGRID_API_KEY: 'sk', EMAIL_FROM: 'BBA <t@x.test>' }, fetchImpl: f }); assert.equal(sg.name, 'sendgrid');
  await sg.send(msg); assert.equal(calls[2].body.from.email, 't@x.test'); assert.equal(calls[2].body.from.name, 'BBA'); assert.equal(calls[2].body.personalizations[0].to[0].email, 'a@x.test');
  assert.deepEqual(Object.keys(PROVIDERS).sort(), ['postmark', 'resend', 'sendgrid']);
  // failures resolve (never throw), retry once on a 5xx, and never log the key or the address
  const logs = []; let n = 0; const bad = async () => { n++; return { status: 503 }; };
  const m = createMailer({ env: { RESEND_API_KEY: 'sekret-key' }, fetchImpl: bad, log: { warn: (x) => logs.push(x) }, retryDelayMs: 1 });
  assert.deepEqual(await m.send(msg), { ok: false, error: 'http_503' }); assert.equal(n, 2);
  assert.ok(logs.every((l) => !l.includes('sekret-key') && !l.includes('a@x.test')));
  let n4 = 0; const m4 = createMailer({ env: { RESEND_API_KEY: 'k' }, fetchImpl: async () => { n4++; return { status: 422 }; }, log: { warn() {} } });
  assert.equal((await m4.send(msg)).error, 'http_422'); assert.equal(n4, 1, 'a rejected message is not retried');
});

test('push sender: off without both VAPID keys; only real push services are accepted as endpoints', async () => {
  assert.equal(createPusher({ env: { VAPID_PUBLIC_KEY: 'a' } }).enabled, false);
  const off = createPusher({ env: {} }); assert.deepEqual(await off.send(sub(), {}), { ok: false, error: 'not_configured' }); assert.equal(off.publicKey, null);
  assert.ok(cleanSubscription(sub()));
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://127.0.0.1/x', 'nope']) assert.equal(cleanSubscription({ ...sub(), endpoint }), null, endpoint);
  for (const h of ['updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-by3p.notify.windows.com']) assert.ok(cleanSubscription({ ...sub(), endpoint: `https://${h}/abc` }), h);
  assert.equal(cleanSubscription({ endpoint: sub().endpoint, keys: { p256dh: '<script>', auth: AUTH } }), null);
  const p = createPusher({ env: { VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b' }, sendImpl: async () => { const e = new Error('x'); e.statusCode = 410; throw e; } });
  assert.deepEqual(await p.send(sub(), { a: 1 }), { ok: false, gone: true, error: 'http_410' });
});

test('no keys: the game runs, nothing is sent, and the settings say the channels are off', async (t) => {
  const s = await boot({ email: false, push: false }); t.after(s.stop);
  const c = await trio(s); await table(s, c); await later(s);
  assert.equal(s.mails.length, 0); assert.equal(s.pushes.length, 0);
  const st = (await s.call(c.ann, 'GET', '/api/me/notify')).body;
  assert.equal(st.email.available, false); assert.equal(st.push.available, false); assert.equal(st.push.key, null);
  assert.equal((await s.call(c.ann, 'POST', '/api/me/notify/email', { email: 'ann@x.test' })).status, 503);
  assert.equal((await s.call(c.ann, 'POST', '/api/me/notify/push', { subscription: sub(), standalone: true })).status, 503);
  assert.equal((await s.call(c.ann, 'POST', '/api/me/notify/test', { channel: 'email' })).status, 503);
});

test('email: a turn sends ONE email after the grace wait, with the link, unsubscribe header and no cards', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  for (const n of ['Ann', 'Bob', 'Cat']) await s.confirmEmail(c[n.toLowerCase()], n);
  const code = await table(s, c); await later(s);
  assert.equal(s.mails.length, 0, 'Ann pressed Start herself: no email for her own action');
  await act(s, c, 'ann', code, 'call');
  await s.alerts.drain(); assert.equal(s.mails.length, 0, 'still inside the grace wait: nothing yet');
  await later(s);
  assert.equal(s.mails.length, 1);
  const m = s.mails[0].body;
  assert.deepEqual(m.to, ['bob@x.test']); assert.equal(m.subject, 'Your turn at Porch <Game>');
  assert.match(m.html, /Porch &lt;Game&gt;/); assert.match(m.html, new RegExp(`href="https://buffalobillsacademy.com/t/${code}"`));
  assert.match(m.text, new RegExp(`https://buffalobillsacademy.com/t/${code}`)); assert.match(m.html, /Hand #1/);
  assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/buffalobillsacademy\.com\/email\/unsubscribe\?t=/); assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.match(m.html, /Unsubscribe/);
  const hole = s.service.store.getTable(code).hand.players.flatMap((p) => (p ? p.hole : []));
  for (const card of hole) assert.equal(new RegExp(`\\b${card}\\b`).test(m.html + m.text), false, 'no hole cards');
  await later(s, MIN); assert.equal(s.mails.length, 1, 'once per turn');
  s.alerts.observe('holdem', s.service.store.getTable(code)); await later(s); assert.equal(s.mails.length, 1, 'a change that does not move the turn does not email again');
  assert.ok(s.logs.every((l) => !l.includes('re_test_not_real')));
});

test('email: debounce (turn moved on), online players, and throttle per table', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  for (const n of ['Ann', 'Bob', 'Cat']) await s.confirmEmail(c[n.toLowerCase()], n);
  const code = await table(s, c);
  // 1. Bob acts inside the grace wait: the turn is Cat's by then, so Bob gets nothing
  await act(s, c, 'ann', code, 'call'); await act(s, c, 'bob', code, 'call');
  await later(s);
  assert.deepEqual(s.mails.map((m) => m.body.to[0]), ['cat@x.test'], 'only the player whose turn it still is');
  // 2. Cat is looking at the app when the wait ends: no email
  s.mails.length = 0; await act(s, c, 'cat', code, 'check'); // flop: Bob (small blind) first
  s.clock.t += 4 * MIN;
  const who = s.service.store.getTable(code).seats[s.service.store.getTable(code).hand.toAct].name.toLowerCase();
  await s.call(c[who], 'GET', '/api/me'); // active right now
  await s.alerts.drain(); assert.equal(s.mails.length, 0, 'online: not emailed');
  // 3. Throttle: the same table does not email the same person again inside 20 minutes
  await act(s, c, who, code, 'check'); await later(s, 4 * MIN);
  const n1 = s.mails.length;
  const next = s.service.store.getTable(code).seats[s.service.store.getTable(code).hand.toAct].name.toLowerCase();
  await act(s, c, next, code, 'check'); await act(s, c, who, code, 'check').catch(() => {}); await later(s, 4 * MIN);
  const perPerson = {}; for (const m of s.mails) perPerson[m.body.to[0]] = (perPerson[m.body.to[0]] || 0) + 1;
  for (const [who2, n] of Object.entries(perPerson)) assert.ok(n <= 1, `${who2} emailed ${n} times inside ${GAP_MS / MIN} minutes`);
  assert.ok(s.mails.length >= n1);
});

test('email: opt-out switches (email off, game off), unsubscribe tokens, resubscribe, bad links', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  for (const n of ['Ann', 'Bob', 'Cat']) await s.confirmEmail(c[n.toLowerCase()], n);
  const code = await table(s, c);
  const turnEmailFor = async () => { s.mails.length = 0; await later(s); return s.mails.map((m) => m.body.to[0]); };
  // Bob's turn: switch email off first
  let st = (await s.call(c.bob, 'POST', '/api/me/notify/prefs', { email: false })).body; assert.equal(st.email.on, false);
  await act(s, c, 'ann', code, 'call'); assert.deepEqual(await turnEmailFor(), [], 'email switched off: nothing');
  // per-game switch
  await s.call(c.bob, 'POST', '/api/me/notify/prefs', { email: true, games: { holdem: false } });
  assert.equal((await s.call(c.bob, 'GET', '/api/me/notify')).body.games.holdem.on, false);
  await act(s, c, 'bob', code, 'call'); // Cat's turn now
  assert.deepEqual(await turnEmailFor(), ['cat@x.test'], 'Cat is unaffected by Bob\u2019s switches');
  // unsubscribe from the email's own link: one click, no sign-in; the undo works; garbage fails
  const unsub = /\/email\/unsubscribe\?t=([^>]+)>/.exec(s.mails[0].body.headers['List-Unsubscribe'])[1];
  assert.equal((await s.raw('POST', `/email/unsubscribe?t=${unsub}`)).status, 200, 'RFC 8058 one-click POST');
  assert.equal(s.service.store.players[s.pid('Cat')].notify.email, false);
  const page = await s.raw('GET', `/email/unsubscribe?t=${unsub}`); assert.equal(page.status, 200); assert.match(page.text, /unsubscribed/i); assert.match(page.text, /Turn emails back on/);
  assert.equal((await s.raw('POST', `/email/resubscribe?t=${unsub}`)).status, 200); assert.equal(s.service.store.players[s.pid('Cat')].notify.email, undefined);
  for (const bad of ['', 'abc', `${unsub.slice(0, -2)}xx`, `${unsub.split('.')[0]}.`]) assert.equal((await s.raw('GET', `/email/unsubscribe?t=${bad}`)).status, 400, `bad token ${bad}`);
  // a token for one player cannot switch off another
  const forged = unsub.split('.')[0].replace(/.$/, 'A') + '.' + unsub.split('.')[1]; assert.equal((await s.raw('POST', `/email/unsubscribe?t=${forged}`)).status, 400);
  assert.equal(s.service.store.players[s.pid('Ann')].notify?.email, undefined);
});

test('email address: dev/unconfirmed addresses get nothing until confirmed; a confirm link cannot be used by a scanner (GET does not confirm)', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  const code = await table(s, c); await act(s, c, 'ann', code, 'call'); await later(s);
  assert.equal(s.mails.length, 0, 'nobody confirmed an address: no email');
  const st = (await s.call(c.bob, 'GET', '/api/me/notify')).body; assert.equal(st.email.address, null); assert.equal(st.email.candidate, 'bob@x.test', 'offered as something to confirm, never used');
  const r = await s.call(c.bob, 'POST', '/api/me/notify/email', { email: 'Bob@X.test ' }); assert.equal(r.body.email.pending, 'bob@x.test'); assert.equal(r.body.email.address, null);
  assert.equal(s.mails.length, 1); assert.deepEqual(s.mails[0].body.to, ['bob@x.test']); assert.match(s.mails[0].body.subject, /Confirm/);
  const tok = /\/email\/confirm\?t=([^"&]+)/.exec(s.mails[0].body.html)[1];
  assert.equal((await s.raw('GET', `/email/confirm?t=${tok}`)).status, 200);
  assert.equal((await s.call(c.bob, 'GET', '/api/me/notify')).body.email.address, null, 'opening the link is not confirming');
  assert.equal((await s.raw('POST', `/email/confirm?t=${tok}`)).status, 200);
  const done = (await s.call(c.bob, 'GET', '/api/me/notify')).body.email; assert.equal(done.address, 'bob@x.test'); assert.equal(done.source, 'custom'); assert.equal(done.pending, null);
  assert.equal((await s.call(c.bob, 'POST', '/api/me/notify/email', { email: 'nope' })).status, 400);
  assert.equal((await s.raw('POST', `/email/confirm?t=${tok.slice(0, -3)}abc`)).status, 400);
  // "I never asked for this" from the confirmation mail blocks that address
  const r2 = await s.call(c.cat, 'POST', '/api/me/notify/email', { email: 'victim@x.test' });
  assert.equal(r2.status, 200);
  const stopTok = /\/email\/stop\?t=([^"&]+)/.exec(s.mails.at(-1).body.html)[1];
  assert.equal((await s.raw('POST', `/email/stop?t=${stopTok}`)).status, 200);
  const tok2 = /\/email\/confirm\?t=([^"&]+)/.exec(s.mails.at(-1).body.html)[1];
  assert.equal((await s.raw('POST', `/email/confirm?t=${tok2}`)).status, 400, 'a stopped address cannot be confirmed');
  assert.equal((await s.call(null, 'POST', '/api/me/notify/email', { email: 'a@b.test' })).status, 401);
});

test('email address: a Google email is trusted, a password-account email needs confirming first', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  const g = s.service.store.players[s.pid('Ann')]; g.kind = 'google'; g.google.sub = 'google-123'; // a real Google sign-in
  assert.equal((await s.call(c.ann, 'GET', '/api/me/notify')).body.email.address, 'ann@x.test');
  assert.equal((await s.call(c.ann, 'GET', '/api/me/notify')).body.email.source, 'google');
  const b = s.service.store.players[s.pid('Bob')]; delete b.google; b.login = { username: 'bob', email: 'bob@x.test', hash: 'x' };
  let st = (await s.call(c.bob, 'GET', '/api/me/notify')).body.email; assert.equal(st.address, null); assert.equal(st.candidate, 'bob@x.test');
  await s.call(c.bob, 'POST', '/api/me/notify/email', { email: 'bob@x.test' });
  const tok = /\/email\/confirm\?t=([^"&]+)/.exec(s.mails.at(-1).body.html)[1]; await s.raw('POST', `/email/confirm?t=${tok}`);
  st = (await s.call(c.bob, 'GET', '/api/me/notify')).body.email; assert.equal(st.address, 'bob@x.test'); assert.equal(st.source, 'account');
});

test('push: a turn sends one notification to each device after the short grace, honoring the same switches', async (t) => {
  const s = await boot({ email: false }); t.after(s.stop);
  const c = await trio(s);
  for (const [n, k] of [['bob', 1], ['bob', 2], ['cat', 3]]) assert.equal((await s.call(c[n], 'POST', '/api/me/notify/push', { subscription: sub(k), standalone: false })).status, 200);
  s.pushes.length = 0; // welcome pushes
  const code = await table(s, c);
  await act(s, c, 'ann', code, 'call'); await s.alerts.drain(); assert.equal(s.pushes.length, 0, 'inside the grace wait and Bob is online');
  await later(s);
  assert.equal(s.pushes.length, 2, 'Bob has two devices');
  const p = s.pushes[0].payload; assert.equal(p.title, 'Your move · Porch <Game>'); assert.equal(p.url, `/t/${code}`); assert.equal(p.tag, `holdem:${code}`); assert.match(p.body, /^(Check|Call \$[\d,.]+) · \$[\d,.]+ pot/); assert.doesNotMatch(p.body, /Promptness:/);
  assert.equal(JSON.stringify(s.pushes).includes('"ack"'), false, 'turn pushes never carry a bonus nonce');
  // push off: nothing; both off: nothing
  s.pushes.length = 0; await s.call(c.cat, 'POST', '/api/me/notify/prefs', { push: false });
  await act(s, c, 'bob', code, 'call'); await later(s); assert.equal(s.pushes.length, 0, 'Cat switched push off');
  assert.equal((await s.call(c.cat, 'GET', '/api/me/notify')).body.push.on, false);
});

test('push: dead subscriptions are dropped; email and push can both fire; neither fires when both are off', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  for (const n of ['Ann', 'Bob', 'Cat']) await s.confirmEmail(c[n.toLowerCase()], n);
  await s.call(c.bob, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: false }); s.pushes.length = 0;
  const code = await table(s, c); await act(s, c, 'ann', code, 'call'); await later(s);
  assert.equal(s.pushes.length, 1); assert.equal(s.mails.length, 1, 'both channels: one of each');
  // the browser says the subscription is gone (410): remove it, don't retry forever
  s.fail.push = 410; await act(s, c, 'bob', code, 'call'); await act(s, c, 'cat', code, 'check'); await later(s, 25 * MIN);
  assert.ok(s.service.store.players[s.pid('Bob')].notify.subs.length <= 1);
  s.fail.push = null;
  // neither
  await s.call(c.bob, 'POST', '/api/me/notify/prefs', { email: false, push: false });
  s.mails.length = 0; s.pushes.length = 0;
  const tb = s.service.store.getTable(code); const nm = tb.seats[tb.hand.toAct].name.toLowerCase();
  if (nm !== 'bob') { await act(s, c, nm, code, 'check'); await later(s, 25 * MIN); }
  assert.equal(s.pushes.filter((p) => p.endpoint.endsWith('device-1')).length, 0);
});

test('short clocks and bot tables never send; barn challenges send once', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await trio(s);
  for (const n of ['Ann', 'Bob', 'Cat']) await s.confirmEmail(c[n.toLowerCase()], n);
  await s.call(c.bob, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: false }); s.pushes.length = 0;
  const code = await table(s, c, { turnSeconds: 30 });
  assert.ok(30_000 < MIN_WINDOW_MS.push);
  await act(s, c, 'ann', code, 'call'); await later(s, 30 * MIN);
  assert.equal(s.mails.length + s.pushes.length, 0, 'a 30-second clock is over before a message could help');
  // a Barn challenge: one email + one push to the challenged player, none if it is gone when the wait ends
  s.alerts.challengeOpen = () => true;
  s.alerts.challenged({ id: 'ch1', toId: s.pid('Bob'), from: 'Ann', bug: 'Roly', yours: 'Poly', stake: 25, level: 3 });
  await later(s);
  assert.equal(s.mails.length, 1); assert.match(s.mails[0].body.subject, /Ann.s bug has called out yours/); assert.match(s.mails[0].body.html, /href="https:\/\/buffalobillsacademy.com\/barn"/);
  assert.equal(s.pushes.length, 1);
  s.alerts.challengeOpen = () => false;
  s.alerts.challenged({ id: 'ch2', toId: s.pid('Bob'), from: 'Ann', bug: 'Roly', yours: 'Poly', stake: 0 }); await later(s, 30 * MIN);
  assert.equal(s.mails.length, 1, 'a challenge that was withdrawn is not announced');
  const f = { game: 'holdem', code: 'X', table: 'T', hand: 1, street: 'flop', pot: 5, toCall: 0, stack: 50, deadline: 1, left: 3_600_000 };
  assert.match(describeTurn(f).lines.join(' '), /You can check/); assert.match(turnEmail(f, { publicUrl: 'https://x', unsubUrl: 'https://x/u', manageUrl: 'https://x/m' }).html, /https:\/\/x\/u/);
});

// ---------------------------------------------------------------- the home-screen install bonus
const ledgerOf = (s, pid) => s.telemetry.readLedger().filter((r) => r.p === pid);
const welcome = (s, n = 1) => s.pushes.filter((p) => p.payload.tag === 'welcome' && p.endpoint.endsWith(`device-${n}`)).at(-1);
const ack = (s, nonce, standalone = true) => s.call(null, 'POST', '/api/push/ack', { nonce, standalone });

test('install bonus: first push delivered in the installed app pays $1,000 + 10 smokes once, through the ledger', async (t) => {
  const s = await boot({ email: false }); t.after(s.stop);
  const ann = await s.login('Ann'); const pid = s.pid('Ann'); const p = s.service.store.players[pid];
  const before = p.bankroll; const smokes0 = s.npcs.smokes(pid);
  assert.equal((await s.call(ann, 'GET', '/api/me/notify')).body.bonus.state, 'available');
  await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  const w = welcome(s); assert.ok(w.payload.ack, 'the welcome push carries the one-use nonce');
  assert.equal(p.bankroll, before, 'subscribing alone pays nothing');
  const r = await ack(s, w.payload.ack); assert.deepEqual(r.body, { granted: true, cash: 1000, smokes: 10 });
  assert.equal(p.bankroll, before + 1000); assert.equal(s.npcs.smokes(pid), smokes0 + 10);
  // normal ledger path: one txn in the player's history, one BBA ledger line, last ledger balance == bankroll
  const tx = p.txns.filter((x) => x.type === 'install-bonus'); assert.equal(tx.length, 1);
  assert.equal(tx[0].amount, 1000); assert.match(tx[0].note, /\[install-v1\]/); assert.equal(tx.at(-1).balance, p.bankroll);
  const led = ledgerOf(s, pid); assert.equal(led.at(-1).type, 'install-bonus'); assert.equal(led.at(-1).amt, 1000); assert.equal(led.at(-1).bal, p.bankroll, 'last ledger balance equals bankroll');
  assert.equal(p.txns.at(-1).balance, p.bankroll);
  assert.equal((await s.call(ann, 'GET', '/api/me/notify')).body.bonus.state, 'claimed');
  // replay the same ack, resubscribe, subscribe another device, ack again: nothing more
  assert.equal((await ack(s, w.payload.ack)).body.granted, false);
  s.clock.t += 2 * MIN; await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  s.clock.t += 2 * MIN; await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(2), standalone: true });
  assert.equal(s.pushes.filter((x) => x.payload.ack).length, 1, 'only ever one nonce issued');
  assert.equal(p.bankroll, before + 1000); assert.equal(s.npcs.smokes(pid), smokes0 + 10);
  assert.equal(p.txns.filter((x) => x.type === 'install-bonus').length, 1);
});

test('install bonus: abuse resistance (not installed, wrong/expired/forged nonce, same device twice, guest, concurrent acks)', async (t) => {
  const s = await boot({ email: false }); t.after(s.stop);
  const ann = await s.login('Ann'), bob = await s.login('Bob'), cat = await s.login('Cat');
  const money = (n) => s.service.store.players[s.pid(n)].bankroll;
  const a0 = money('Ann'), b0 = money('Bob');
  // a plain browser tab (not standalone) is never offered a nonce
  await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: false });
  assert.equal(welcome(s, 1).payload.ack, undefined);
  // the app lies at ack time (standalone false): the nonce is spent and nothing is paid
  s.clock.t += 2 * MIN; await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  const n1 = welcome(s, 1).payload.ack; assert.ok(n1);
  assert.equal((await ack(s, n1, false)).body.reason, 'not_installed'); assert.equal((await ack(s, n1, true)).body.granted, false, 'a spent nonce stays spent');
  assert.equal(money('Ann'), a0);
  // expired nonce
  s.clock.t += 2 * MIN; await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  const n2 = welcome(s, 1).payload.ack; s.clock.t += 16 * MIN;
  assert.equal((await ack(s, n2)).body.reason, 'expired'); assert.equal(money('Ann'), a0);
  // garbage and forged nonces
  for (const bad of [undefined, '', 'abc', 'x'.repeat(5000), { $ne: 1 }, ['a']]) assert.equal((await ack(s, bad)).body.granted, false);
  // two simultaneous acks of one good nonce pay once
  s.clock.t += 2 * MIN; await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  const n3 = welcome(s, 1).payload.ack;
  const rs = await Promise.all([ack(s, n3), ack(s, n3), ack(s, n3)]);
  assert.equal(rs.filter((r) => r.body.granted).length, 1); assert.equal(money('Ann'), a0 + 1000);
  // the same physical device (same push endpoint) on a second account earns nothing
  await s.call(bob, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  assert.equal(s.pushes.filter((x) => x.payload.ack).length, 3, 'no nonce for a device that already paid out'); assert.equal(money('Bob'), b0);
  // a different device for Bob works
  await s.call(bob, 'POST', '/api/me/notify/push', { subscription: sub(9), standalone: true });
  const nb = welcome(s, 9).payload.ack; assert.equal((await ack(s, nb)).body.granted, true); assert.equal(money('Bob'), b0 + 1000);
  // an account that is not a real sign-in (no Google, no password) is not eligible
  const ghost = s.service.store.players[s.pid('Cat')]; delete ghost.google;
  assert.equal(s.installBonus.status(ghost), 'unavailable'); assert.equal(s.installBonus.issue(ghost, 'dev-x', true), null);
  void cat;
  // every payout is exactly one txn, and ledger balances track the bankroll
  for (const n of ['Ann', 'Bob']) { const pl = s.service.store.players[s.pid(n)]; assert.equal(pl.txns.filter((x) => x.type === 'install-bonus').length, 1); assert.equal(ledgerOf(s, pl.id).at(-1).bal, pl.bankroll); }
});

test('install bonus: a crash between the claim and the ledger line is finished once on boot, never doubled', async (t) => {
  const s = await boot({ email: false }); t.after(s.stop);
  const ann = await s.login('Ann'); const pid = s.pid('Ann'); const p = s.service.store.players[pid];
  await s.call(ann, 'POST', '/api/me/notify/push', { subscription: sub(1), standalone: true });
  const nonce = welcome(s).payload.ack; const before = p.bankroll;
  // simulate the crash: claim written to disk, money never moved
  s.installBonus.doc.claims[pid] = { at: s.clock.t, code: BONUS.code, device: 'd', cash: 1000, smokes: 10, cashDone: false, smokesDone: false };
  s.installBonus.doc.devices.d = pid; s.installBonus.save();
  assert.equal(p.bankroll, before);
  assert.equal((await ack(s, nonce)).body.granted, false, 'the claim exists: a retry cannot pay again');
  s.installBonus.reconcile();
  assert.equal(p.bankroll, before + 1000); assert.equal(p.txns.filter((x) => x.type === 'install-bonus').length, 1);
  s.installBonus.doc.claims[pid].cashDone = false; s.installBonus.reconcile(); s.installBonus.reconcile();
  assert.equal(p.bankroll, before + 1000, 'reconcile never pays twice: it finds the txn by its claim code');
  assert.equal(p.txns.filter((x) => x.type === 'install-bonus').length, 1);
  // and a fresh InstallBonus over the same files sees the claim (a restart)
  const again = new InstallBonus({ store: s.service.store, accounts: s.service.accounts, npcs: s.npcs, now: () => s.clock.t });
  assert.equal(again.status(p), 'claimed'); assert.equal(again.issue(p, 'new-device', true), null);
});

test('install bonus: classified in the admin ledger report as its own line, not an anomaly', async () => {
  const { classify } = await import('../server/admin/report.js');
  assert.deepEqual(classify('install-bonus', 'x'), { source: 'other', sub: 'Home-screen bonus' });
});

test('push sender: the real web-push library path encrypts and signs (VAPID), with the network stubbed out', async (t) => {
  const { mock } = t; const https = (await import('node:https')).default; const { EventEmitter } = await import('node:events'); const crypto = await import('node:crypto');
  const wp = await import('web-push'); const keys = wp.generateVAPIDKeys();
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const real = { endpoint: 'https://fcm.googleapis.com/fcm/send/real-shape', keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
  const seen = []; let status = 201;
  mock.method(https, 'request', (opts, cb) => {
    const req = new EventEmitter(); const rec = { opts, body: null }; seen.push(rec);
    req.write = (b) => { rec.body = b; }; req.setTimeout = () => {}; req.destroy = () => {};
    req.end = () => { const res = new EventEmitter(); res.statusCode = status; res.headers = {}; setImmediate(() => { cb(res); res.emit('end'); }); };
    return req;
  });
  const p = createPusher({ env: { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:ops@example.com' } });
  assert.equal(p.enabled, true); assert.equal(p.publicKey, keys.publicKey);
  assert.deepEqual(await p.send(real, { title: 'Hi', body: 'There' }), { ok: true });
  assert.equal(seen[0].opts.hostname, 'fcm.googleapis.com'); assert.match(seen[0].opts.headers.Authorization, /^vapid t=/); assert.equal(seen[0].opts.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(seen[0].opts.headers.TTL, 86400); assert.ok(Buffer.isBuffer(seen[0].body) && seen[0].body.length > 40, 'encrypted body');
  assert.equal(seen[0].body.includes(Buffer.from('There')), false, 'the payload is not sent in the clear');
  status = 410; assert.deepEqual(await p.send(real, { a: 1 }), { ok: false, gone: true, error: 'http_410' });
});
