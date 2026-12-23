// Leprechaun Gold and the Foreman's math debt, over HTTP with a faked push service and clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { ENDS_AT, GOLD } from '../server/leprechaunGold.js';
import { buildWorksheet, parseAnswer, isRight } from '../server/foremanMath.js';

const P256 = 'B' + 'x'.repeat(86), AUTH = 'a'.repeat(22);
const sub = (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/device-${n}`, keys: { p256dh: P256, auth: AUTH } });
const START = Date.parse('2026-12-22T21:00:00-07:00');

async function boot({ dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-gold-')), at = START, sweepDelayMs = 60_000_000 } = {}) {
  const clock = { t: at }; const pushes = []; const fail = new Map(); // endpoint -> status
  const pushSend = async (s, body) => { const code = fail.get(s.endpoint); if (code) { const e = new Error('x'); e.statusCode = code; throw e; } pushes.push({ endpoint: s.endpoint, payload: JSON.parse(body) }); };
  const made = createApp({ dataDir: dir, devLogin: true, now: () => clock.t, env: { VAPID_PUBLIC_KEY: 'pub-test', VAPID_PRIVATE_KEY: 'priv-test' }, pushSend, leprechaun: { sweepDelayMs, log: { warn() {} } } });
  const { app, service, shutdown, leprechaun, telemetry } = made;
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) => fetch(base + p, { method: m, headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }));
  const login = async (name) => (await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` })).cookie;
  const who = (name) => Object.values(service.store.players).find((p) => p.name === name);
  const money = (name, n) => { const p = service.accounts.ensure(who(name)); p.bankroll = n; service.store.savePlayers(); };
  const ledger = (type) => telemetry.readLedger().filter((r) => r.type === type);
  const close = async () => { await leprechaun.idle(); server.close(); shutdown(); };
  const stop = async () => { await close(); fs.rmSync(dir, { recursive: true, force: true }); };
  const subscribe = (c, n) => call(c, 'POST', '/api/me/notify/push', { subscription: sub(n), standalone: true });
  return { dir, clock, pushes, fail, service, leprechaun, call, login, who, money, ledger, close, stop, subscribe };
}
const gold = (pushes) => pushes.filter((x) => x.payload.tag === 'leprechaun-gold');

test('no notifications, no gold; turning them on pays $15,000 once, with Guntrad\u2019s push and a ledger line', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann');
    let r = await s.call(ann, 'POST', '/api/leprechaun/claim');
    assert.equal(r.body.granted, false); assert.equal(r.body.reason, 'no_push'); assert.equal(s.who('Ann').bankroll, 1000);
    assert.equal((await s.subscribe(ann, 1)).status, 200);
    assert.equal(s.who('Ann').bankroll, 1000 + GOLD);
    r = await s.call(ann, 'POST', '/api/leprechaun/claim');
    assert.equal(r.body.granted, false); assert.equal(r.body.claimed, true);
    await s.subscribe(ann, 1); await s.subscribe(ann, 2);
    await Promise.all([s.leprechaun.claim(s.who('Ann')), s.leprechaun.claim(s.who('Ann')), s.leprechaun.sweep()]);
    assert.equal(s.who('Ann').bankroll, 1000 + GOLD);
    assert.equal(s.ledger('leprechaun-gold').length, 1);
    assert.equal(gold(s.pushes).length, 1);
    assert.match(gold(s.pushes)[0].payload.title, /Guntrad/);
    assert.match(gold(s.pushes)[0].payload.body, /9:00 AM MT/);
    assert.equal(gold(s.pushes)[0].payload.icon, '/icons/guntrad-192.png');
    assert.equal((await s.call(ann, 'GET', '/api/me')).body.gold.claimed, true);
  } finally { await s.stop(); }
});

test('a dead subscription, a phone that already collected, and a guest get nothing', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann'), bob = await s.login('Bob');
    s.fail.set(sub(9).endpoint, 410);
    await s.subscribe(ann, 9);
    assert.equal(s.who('Ann').bankroll, 1000);
    await s.subscribe(ann, 1);
    await s.subscribe(bob, 1); // same phone, second account
    assert.equal(s.who('Bob').bankroll, 1000);
    assert.equal((await s.call(bob, 'POST', '/api/leprechaun/claim')).body.reason, 'device');
    const guest = { id: 'g', name: 'Guest', bankroll: 1000, notify: { subs: [{ id: 'z', ...sub(3) }] } };
    s.service.store.players.g = guest;
    assert.equal((await s.leprechaun.claim(guest)).reason, 'sign_in');
  } finally { await s.stop(); }
});

test('players who already had notifications on are paid at boot, once across restarts; nobody after 9:00', async () => {
  let s = await boot({ at: Date.parse('2026-12-20T12:00:00-07:00') });
  const { dir } = s;
  const ann = await s.login('Ann'); await s.login('Bob');
  s.service.accounts.ensure(s.who('Ann')); s.service.accounts.ensure(s.who('Bob'));
  s.who('Ann').notify = { subs: [{ id: 'dev-ann', ...sub(1), at: 1 }] }; s.service.store.savePlayers();
  await s.close();
  s = await boot({ dir, sweepDelayMs: 0 });
  await new Promise((r) => setTimeout(r, 50)); await s.leprechaun.idle();
  assert.equal(s.who('Ann').bankroll, 1000 + GOLD); assert.equal(s.who('Bob').bankroll, 1000); assert.equal(gold(s.pushes).length, 1);
  await s.close();
  s = await boot({ dir, sweepDelayMs: 0 });
  await new Promise((r) => setTimeout(r, 50)); await s.leprechaun.idle();
  assert.equal(s.who('Ann').bankroll, 1000 + GOLD); assert.equal(gold(s.pushes).length, 0);
  s.clock.t = ENDS_AT;
  const bob = await s.login('Bob');
  await s.subscribe(bob, 2);
  assert.equal(s.who('Bob').bankroll, 1000);
  assert.equal((await s.call(bob, 'POST', '/api/leprechaun/claim')).body.reason, 'over');
  assert.ok(ann);
  await s.stop();
});

test('9:00 AM MT: first keeps it, second keeps half, the rest give it back into the red, non-claimants untouched, once only', async () => {
  let s = await boot();
  const { dir } = s;
  const c = {};
  for (const [i, n] of ['Ann', 'Bob', 'Cat', 'Dee', 'Rich'].entries()) { c[n] = await s.login(n); if (n !== 'Rich') await s.subscribe(c[n], i + 1); }
  assert.equal(ENDS_AT, Date.parse('2026-12-23T16:00:00Z'));
  // Bob's lead is all on a poker table: stacks count
  s.money('Bob', 40000);
  assert.equal((await s.call(c.Bob, 'POST', '/api/tables', { name: 'Big', settings: { buyIn: 39000, smallBlind: 1, bigBlind: 2 } })).status, 200);
  s.money('Ann', 30000); s.money('Cat', 20000); s.money('Dee', 500); s.money('Rich', 999999);
  s.clock.t = ENDS_AT - 1; await s.call(c.Ann, 'GET', '/api/me');
  assert.equal(s.who('Ann').bankroll, 30000, 'not a millisecond early');
  s.clock.t = ENDS_AT; await s.call(c.Ann, 'GET', '/api/me'); await s.leprechaun.idle();
  const bank = () => Object.fromEntries(['Ann', 'Bob', 'Cat', 'Dee', 'Rich'].map((n) => [n, s.who(n).bankroll]));
  const want = { Ann: 30000 - 7500, Bob: 1000, Cat: 5000, Dee: -14500, Rich: 999999 };
  assert.deepEqual(bank(), want);
  assert.deepEqual(['Bob', 'Ann', 'Cat', 'Dee'].map((n) => s.who(n).leprechaun.rank), [1, 2, 3, 4]);
  assert.equal(s.who('Rich').leprechaun, undefined);
  assert.equal(s.ledger('leprechaun-vanish').length, 3);
  assert.equal(s.ledger('leprechaun-vanish').find((r) => r.p === s.who('Dee').id).bal, -14500);
  const told = () => s.pushes.filter((x) => x.payload.tag === 'leprechaun-vanish');
  assert.equal(told().length, 4);
  assert.match(told().find((x) => x.endpoint === sub(4).endpoint).payload.body, /in the hole/);
  assert.match(told().find((x) => x.endpoint === sub(2).endpoint).payload.body, /Chip leader/);
  assert.match(told().find((x) => x.endpoint === sub(1).endpoint).payload.body, /Second place/);
  s.leprechaun.settle(); assert.deepEqual(bank(), want);
  await s.close();
  s = await boot({ dir, at: ENDS_AT + 3600e3 });
  await new Promise((r) => setTimeout(r, 30)); await s.leprechaun.idle();
  s.leprechaun.settle(); assert.deepEqual(bank(), want); assert.equal(s.pushes.length, 0); assert.equal(s.ledger('leprechaun-vanish').length, 3);
  // even with the settlement file lost, the player markers stop a second clawback
  await s.close(); fs.rmSync(path.join(dir, 'leprechaun-gold.json'));
  s = await boot({ dir, at: ENDS_AT + 7200e3 });
  await new Promise((r) => setTimeout(r, 30)); await s.leprechaun.idle();
  assert.deepEqual(bank(), want);
  await s.stop();
});

test('a server that was down at 9:00 settles when it comes back', async () => {
  let s = await boot();
  const { dir } = s;
  for (const [i, n] of ['Ann', 'Bob', 'Cat'].entries()) await s.subscribe(await s.login(n), i + 1);
  s.money('Ann', 3 * GOLD); s.money('Bob', 2 * GOLD); s.money('Cat', 100);
  await s.close();
  s = await boot({ dir, at: ENDS_AT + 5 * 3600e3 });
  await new Promise((r) => setTimeout(r, 30)); await s.leprechaun.idle();
  assert.equal(s.who('Cat').bankroll, 100 - GOLD);
  await s.stop();
});

test('in debt: no buy-ins, spins, buys or bets (folding is fine), but money still comes in', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann'), bob = await s.login('Bob');
    const t = await s.call(ann, 'POST', '/api/tables', { name: 'T', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2 } });
    const code = t.body.code;
    assert.equal((await s.call(bob, 'POST', `/api/tables/${code}/join`)).status, 200);
    assert.equal((await s.call(ann, 'POST', `/api/tables/${code}/start`)).status, 200);
    s.money('Ann', -500); s.money('Bob', -500);
    const view = (await s.call(ann, 'GET', `/api/tables/${code}`)).body;
    const actor = view.legal ? ann : bob;
    const handNumber = view.hand.number;
    let r = await s.call(actor, 'POST', `/api/tables/${code}/action`, { type: 'call', handNumber });
    assert.equal(r.status, 402, JSON.stringify(r.body)); assert.equal(r.body.code, 'foreman_debt');
    assert.equal((await s.call(actor, 'POST', `/api/tables/${code}/action`, { type: 'fold', handNumber })).status, 200);
    for (const [url, body] of [['/api/tables', { name: 'U', settings: { buyIn: 100 } }], ['/api/slots/spin', { bet: 1 }]]) {
      r = await s.call(ann, 'POST', url, body);
      assert.notEqual(r.status, 200, url);
    }
    const p = s.who('Ann');
    assert.throws(() => s.service.accounts.requireFunds(p, 1), /Foreman/);
    assert.throws(() => s.service.accounts.change(p, -1, 'shop', 'x'), /Foreman/);
    s.service.accounts.change(p, 100, 'mine', 'pay'); // a shift still pays down the debt
    assert.equal(p.bankroll, -400);
  } finally { await s.stop(); }
});

test('the Foreman\u2019s worksheet: 12 questions, no answers sent, per-question marks, 12/12 clears to exactly $0 once', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann'); await s.call(ann, 'GET', '/api/me');
    s.money('Ann', -7321.5);
    const got = await s.call(ann, 'GET', '/api/foreman-math');
    assert.equal(got.body.debt, 7321.5); assert.equal(got.body.questions.length, 12);
    assert.doesNotMatch(JSON.stringify(got.body), /answer|seed/);
    assert.deepEqual((await s.call(ann, 'GET', '/api/foreman-math')).body.questions, got.body.questions, 'same sheet on reload');
    const key = s.leprechaun.doc.worksheets[s.who('Ann').id].problems.map((q) => String(q.answer));
    const wrong = [...key]; wrong[3] = 'banana'; wrong[7] = '';
    let r = await s.call(ann, 'POST', '/api/foreman-math', { answers: wrong });
    assert.equal(r.body.passed, false); assert.deepEqual(r.body.results.map((x, i) => (x ? null : i)).filter((x) => x !== null), [3, 7]);
    assert.equal(s.who('Ann').bankroll, -7321.5);
    assert.equal((await s.call(ann, 'POST', '/api/foreman-math', { answers: ['1'] })).status, 400);
    r = await s.call(ann, 'POST', '/api/foreman-math', { answers: key.map((a) => ` x = ${a} `) });
    assert.equal(r.body.passed, true); assert.equal(r.body.paid, 7321.5); assert.equal(s.who('Ann').bankroll, 0);
    r = await s.call(ann, 'POST', '/api/foreman-math', { answers: key });
    assert.equal(r.body.passed, false); assert.equal(s.who('Ann').bankroll, 0);
    assert.equal(s.ledger('foreman-math').length, 1); assert.equal(s.ledger('foreman-math')[0].bal, 0);
    s.money('Ann', 250); assert.equal((await s.call(ann, 'GET', '/api/foreman-math')).body.questions.length, 0);
  } finally { await s.stop(); }
});

test('chips still on a table pay before the worksheet can', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann');
    const t = await s.call(ann, 'POST', '/api/tables', { name: 'T', settings: { buyIn: 800, smallBlind: 1, bigBlind: 2 } });
    s.money('Ann', -100);
    await s.call(ann, 'GET', '/api/foreman-math');
    const key = s.leprechaun.doc.worksheets[s.who('Ann').id].problems.map((q) => String(q.answer));
    let r = await s.call(ann, 'POST', '/api/foreman-math', { answers: key });
    assert.equal(r.body.passed, false); assert.equal(r.body.tableChips, 800); assert.equal(s.who('Ann').bankroll, -100);
    assert.equal((await s.call(ann, 'POST', `/api/tables/${t.body.code}/leave`)).status, 200);
    assert.equal(s.who('Ann').bankroll, 700, 'cashing out cleared it');
  } finally { await s.stop(); }
});

test('worksheet problems and answer forms', () => {
  for (let seed = 0; seed < 2000; seed++) {
    const w = buildWorksheet(seed);
    assert.equal(w.length, 12);
    for (const q of w) assert.ok(Number.isFinite(q.answer) && !/undefined|NaN/.test(q.text), q.text);
  }
  assert.deepEqual(buildWorksheet(7), buildWorksheet(7));
  for (const [raw, v] of [['-3', -3], ['\u22123', -3], ['x = 4', 4], [' 4.0 ', 4], ['1/2', 0.5], ['.5', 0.5], ['-6/4', -1.5], ['45\u00b0', 45], ['$12', 12], ['b=-7', -7]]) assert.equal(parseAnswer(raw), v, raw);
  for (const raw of ['', 'four', '1/0', '2+2', '4 or 5']) assert.equal(isRight(raw, 4), false, raw);
});
