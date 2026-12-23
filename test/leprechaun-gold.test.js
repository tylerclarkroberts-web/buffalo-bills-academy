// Leprechaun Gold and the Foreman's math debt, over HTTP with a faked push service and clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { ENDS_AT, GOLD, GRANT_PUSH, holdemPosition, holdemWinnings, rankByHoldem } from '../server/leprechaunGold.js';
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

/** Hand `amount` of chips from one seated player to another, as if a Hold'em hand had gone that way. */
function moveChips(s, code, from, to, amount) {
  const t = s.service.store.getTable(code);
  const seat = (n) => t.seats.find((x) => x && x.name === n);
  seat(from).stack -= amount; seat(to).stack += amount;
  s.service.store.saveTable(t);
}
const seatStack = (s, code, n) => s.service.store.getTable(code).seats.find((x) => x && x.name === n).stack;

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
  for (const [i, n] of ['Ann', 'Bob', 'Cat', 'Dee', 'Rich'].entries()) { c[n] = await s.login(n); if (n !== 'Rich') { s.clock.t += 1; await s.subscribe(c[n], i + 1); } } // a millisecond apart: ties go to the earlier claim
  assert.equal(ENDS_AT, Date.parse('2026-12-23T16:00:00Z'));
  // Bob and Ann play Hold'em: Bob takes 5,000 off Ann. Cat's big pile is Mines money, which doesn't count
  s.money('Bob', 40000);
  const big = await s.call(c.Bob, 'POST', '/api/tables', { name: 'Big', settings: { buyIn: 10000, smallBlind: 1, bigBlind: 2 } });
  assert.equal(big.status, 200);
  assert.equal((await s.call(c.Ann, 'POST', `/api/tables/${big.body.code}/join`)).status, 200);
  moveChips(s, big.body.code, 'Ann', 'Bob', 5000);
  s.money('Ann', 30000); s.money('Cat', 20000); s.money('Dee', 500); s.money('Rich', 999999);
  s.service.accounts.change(s.who('Cat'), 50000, 'mine', 'Acid Mines: shift complete');
  s.clock.t = ENDS_AT - 1; await s.call(c.Ann, 'GET', '/api/me');
  assert.equal(s.who('Ann').bankroll, 30000, 'not a millisecond early');
  s.clock.t = ENDS_AT; await s.call(c.Ann, 'GET', '/api/me'); await s.leprechaun.idle();
  const bank = () => Object.fromEntries(['Ann', 'Bob', 'Cat', 'Dee', 'Rich'].map((n) => [n, s.who(n).bankroll]));
  const want = { Ann: 15000, Bob: 30000, Cat: 70000 - 7500, Dee: -14500, Rich: 999999 };
  assert.deepEqual(bank(), want);
  assert.deepEqual(['Bob', 'Cat', 'Dee', 'Ann'].map((n) => s.who(n).leprechaun.rank), [1, 2, 3, 4]);
  assert.deepEqual(['Bob', 'Ann', 'Cat', 'Dee'].map((n) => s.who(n).leprechaun.holdem), [5000, -5000, 0, 0]);
  assert.equal(s.who('Rich').leprechaun, undefined);
  assert.equal(s.ledger('leprechaun-vanish').length, 3);
  assert.equal(s.ledger('leprechaun-vanish').find((r) => r.p === s.who('Dee').id).bal, -14500);
  const told = () => s.pushes.filter((x) => x.payload.tag === 'leprechaun-vanish');
  assert.equal(told().length, 4);
  assert.match(told().find((x) => x.endpoint === sub(4).endpoint).payload.body, /in the hole/);
  assert.match(told().find((x) => x.endpoint === sub(2).endpoint).payload.body, /Most Texas Hold’em winnings/);
  assert.match(told().find((x) => x.endpoint === sub(3).endpoint).payload.body, /Second place/);
  s.leprechaun.settle(); assert.deepEqual(bank(), want);
  await s.close();
  s = await boot({ dir, at: ENDS_AT + 3600e3 });
  await new Promise((r) => setTimeout(r, 30)); await s.leprechaun.idle();
  s.leprechaun.settle(); assert.equal(s.ledger('leprechaun-vanish').length, 3);
  // the next boot finds 9:00 already settled, so the one-time pardon gives every clawback back, once
  const pardoned = { Ann: 30000, Bob: 30000, Cat: 70000, Dee: 500, Rich: 999999 };
  assert.deepEqual(bank(), pardoned); assert.equal(s.ledger('leprechaun-pardon').length, 3);
  assert.equal(s.pushes.filter((x) => x.payload.tag === 'leprechaun-pardon').length, 4);
  assert.equal(s.pushes.filter((x) => x.payload.tag === 'leprechaun-vanish').length, 0);
  // even with the settlement file lost, the player markers stop a second clawback and a second refund
  await s.close(); fs.rmSync(path.join(dir, 'leprechaun-gold.json'));
  s = await boot({ dir, at: ENDS_AT + 7200e3 });
  await new Promise((r) => setTimeout(r, 30)); await s.leprechaun.idle();
  assert.deepEqual(bank(), pardoned); assert.equal(s.ledger('leprechaun-pardon').length, 3); assert.equal(s.pushes.length, 0);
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
  // nobody played Hold'em: all tied on $0, so the earliest claim (then player id) decides; payouts still follow rank
  const ranked = ['Ann', 'Bob', 'Cat'].map((n) => s.who(n)).sort((a, b) => a.leprechaun.rank - b.leprechaun.rank);
  assert.deepEqual(ranked.map((p) => p.leprechaun.rank), [1, 2, 3]);
  assert.deepEqual(ranked.map((p) => p.leprechaun.clawback), [0, 7500, 15000]);
  const start = { Ann: 3 * GOLD, Bob: 2 * GOLD, Cat: 100 };
  ranked.forEach((p, i) => assert.equal(p.bankroll, start[p.name] - [0, 7500, 15000][i]));
  assert.equal(s.ledger('leprechaun-vanish').length, 2);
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

test('Hold\u2019em only: #1 and #2 are the biggest Texas Hold\u2019em winners; Mines, Blackjack, slots, Barn and pre-event stacks don\u2019t count', async () => {
  const s = await boot();
  try {
    const c = {};
    for (const [i, n] of ['Ann', 'Bob', 'Cat', 'Dee', 'Eve'].entries()) { c[n] = await s.login(n); await s.subscribe(c[n], i + 1); }
    for (const n of ['Ann', 'Bob', 'Cat', 'Dee', 'Eve']) s.money(n, 20000);
    // a table already running before the gold landed: Bob sits on 900 of old winnings
    const old = await s.call(c.Bob, 'POST', '/api/tables', { name: 'Old', settings: { buyIn: 1000, smallBlind: 1, bigBlind: 2 } });
    assert.equal((await s.call(c.Cat, 'POST', `/api/tables/${old.body.code}/join`)).status, 200);
    moveChips(s, old.body.code, 'Cat', 'Bob', 900);
    const bobId = s.who('Bob').id, catId = s.who('Cat').id;
    const baseline = { [bobId]: { [old.body.code]: holdemPosition(s.service.store.getTable(old.body.code), bobId) }, [catId]: { [old.body.code]: holdemPosition(s.service.store.getTable(old.body.code), catId) } };
    assert.equal(baseline[bobId][old.body.code], 900);
    s.leprechaun.holdemBaseline = baseline;
    // during the event: Ann wins 300 from Dee, Eve wins 100 from Dee, Bob loses 200 to Cat on the old table
    const t = await s.call(c.Ann, 'POST', '/api/tables', { name: 'New', settings: { buyIn: 1000, smallBlind: 1, bigBlind: 2 } });
    for (const n of ['Dee', 'Eve']) assert.equal((await s.call(c[n], 'POST', `/api/tables/${t.body.code}/join`)).status, 200);
    moveChips(s, t.body.code, 'Dee', 'Ann', 300);
    moveChips(s, t.body.code, 'Dee', 'Eve', 100);
    moveChips(s, old.body.code, 'Bob', 'Cat', 200);
    // non-Hold'em money: Dee wins big in the Mines, Cat at Blackjack, Bob at slots; Eve buys in at another table
    s.service.accounts.change(s.who('Dee'), 40000, 'mine', 'Acid Mines');
    s.service.accounts.change(s.who('Cat'), 30000, 'blackjack', 'Blackjack win');
    s.service.accounts.change(s.who('Bob'), 25000, 'slots', 'Slots win');
    assert.equal((await s.call(c.Eve, 'POST', '/api/tables', { name: 'Other', settings: { buyIn: 5000, smallBlind: 1, bigBlind: 2 } })).status, 200);
    const view = (await s.call(c.Ann, 'GET', '/api/leprechaun')).body;
    assert.equal(view.rankedBy, 'holdem');
    assert.deepEqual(view.standings.map((x) => [x.rank, x.name, x.holdem]), [[1, 'Ann', 300], [2, 'Cat', 200], [3, 'Eve', 100], [4, 'Bob', -200], [5, 'Dee', -400]]);
    assert.equal((await s.call(null, 'GET', '/api/leprechaun')).body.standings, undefined, 'standings only for claimants');
    s.clock.t = ENDS_AT; await s.call(c.Ann, 'GET', '/api/me'); await s.leprechaun.idle();
    assert.deepEqual(['Ann', 'Cat', 'Eve', 'Bob', 'Dee'].map((n) => s.who(n).leprechaun.rank), [1, 2, 3, 4, 5]);
    const kept = (n) => GOLD - s.who(n).leprechaun.clawback;
    assert.deepEqual(['Ann', 'Cat', 'Eve', 'Bob', 'Dee'].map(kept), [15000, 7500, 0, 0, 0]);
    assert.equal(s.ledger('leprechaun-vanish').length, 4); // 2nd place's half plus three full clawbacks
    assert.equal((await s.call(c.Ann, 'GET', '/api/leprechaun')).body.standings, undefined, 'no live standings once settled');
  } finally { await s.stop(); }
});

test('Hold\u2019em position: buy-ins, rebuys, cash-outs and blinds in a live hand are neutral; a finished hand moves exactly the pot', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann'), bob = await s.login('Bob');
    await s.subscribe(ann, 1); await s.subscribe(bob, 2);
    const pos = (code, n) => holdemPosition(s.service.store.getTable(code), s.who(n).id);
    const t = await s.call(ann, 'POST', '/api/tables', { name: 'Live', settings: { buyIn: 200, smallBlind: 5, bigBlind: 10, skipPreflop: true } });
    const code = t.body.code;
    assert.equal((await s.call(bob, 'POST', `/api/tables/${code}/join`)).status, 200);
    assert.equal(pos(code, 'Ann'), 0); assert.equal(pos(code, 'Bob'), 0);
    assert.equal((await s.call(ann, 'POST', `/api/tables/${code}/start`)).status, 200);
    const live = s.service.store.getTable(code);
    assert.ok(live.hand, 'a hand is live');
    assert.ok(live.hand.blinds && Object.keys(live.hand.blinds).length, 'skipped-preflop blinds are posted as dead money');
    assert.equal(pos(code, 'Ann'), 0, 'blinds posted are still the poster\u2019s chips'); assert.equal(pos(code, 'Bob'), 0);
    for (let i = 0; i < 30; i++) {
      const tb = s.service.store.getTable(code);
      if (tb.lastHand?.number >= 1 || !tb.hand || tb.hand.toAct === null || tb.hand.toAct === undefined) break;
      const actor = tb.hand.players[tb.hand.toAct];
      const who = actor.playerId === s.who('Ann').id ? ann : bob;
      const v = (await s.call(who, 'GET', `/api/tables/${code}`)).body;
      const type = v.legal?.canCheck ? 'check' : 'call';
      await s.call(who, 'POST', `/api/tables/${code}/action`, { type, handNumber: tb.hand.number });
    }
    const won = holdemWinnings(s.service.store.allTables(), {});
    const a = won.get(s.who('Ann').id) || 0, b = won.get(s.who('Bob').id) || 0;
    assert.equal(a + b, 0);
    assert.notEqual(a, 0, 'the finished hand moved chips');
    // rebuy (if someone busted) and cash out: neither changes anyone's Hold'em position
    const before = { Ann: pos(code, 'Ann'), Bob: pos(code, 'Bob') };
    for (const [n, c] of [['Ann', ann], ['Bob', bob]]) if (seatStack(s, code, n) === 0) await s.call(c, 'POST', `/api/tables/${code}/rebuy`);
    assert.equal((await s.call(bob, 'POST', `/api/tables/${code}/leave`)).status, 200);
    assert.ok(s.service.store.getTable(code).ledger[s.who('Bob').id].cashOut > 0, 'Bob cashed out');
    assert.deepEqual({ Ann: pos(code, 'Ann'), Bob: pos(code, 'Bob') }, before);
    const again = await s.call(bob, 'POST', `/api/tables/${code}/join`); // buying back in is neutral too
    if (again.status === 200) assert.deepEqual({ Ann: pos(code, 'Ann'), Bob: pos(code, 'Bob') }, before);
  } finally { await s.stop(); }
});

test('ties on Hold\u2019em winnings go to whoever claimed first, then player id', () => {
  const mk = (id, claimedAt) => ({ id, leprechaun: { claimedAt } });
  const won = new Map([['a', 10], ['b', 10], ['c', 10], ['d', 50]]);
  const order = rankByHoldem([mk('c', 5), mk('b', 3), mk('a', 3), mk('d', 9)], won).map((x) => x.p.id);
  assert.deepEqual(order, ['d', 'a', 'b', 'c']);
  assert.match(GRANT_PUSH.body, /Most Texas Hold\u2019em winnings keeps it/);
});

test('bot practice tables and tables with no economy never count as Hold\u2019em winnings', () => {
  const tables = [
    { code: 'BOT', econ: { debited: {}, credited: {} }, bots: { count: 1 }, seats: [{ playerId: 'a', stack: 5000 }], ledger: { a: { buyIn: 0, cashOut: 0 } } },
    { code: 'FREE', seats: [{ playerId: 'a', stack: 5000 }], ledger: { a: { buyIn: 0, cashOut: 0 } } },
    { code: 'REAL', econ: { debited: {}, credited: {} }, seats: [{ playerId: 'a', stack: 1200 }], ledger: { a: { buyIn: 1000, cashOut: 50 } } },
  ];
  assert.equal(holdemWinnings(tables, {}).get('a'), 250);
  // a's old position on REAL was 250, so nothing won since; a baseline table that vanished is skipped
  assert.equal(holdemWinnings(tables, { a: { REAL: 250, GONE: -700 } }).get('a'), 0);
});

// ------------------------------------------------------------------ the Heeshee Mazode pardon
import { PARDON_PUSH } from '../server/leprechaunGold.js';

const NAMES = ['Ann', 'Bob', 'Cat', 'Dee', 'Eve', 'Rich'];
/** Five claimants a millisecond apart (Ann, Bob, Cat, Dee, Eve tie on $0 Hold'em, so claim order is the rank) and Rich, who never claimed. */
async function claimedFive(s) {
  const c = {};
  for (const [i, n] of NAMES.entries()) { c[n] = await s.login(n); if (n !== 'Rich') { s.clock.t += 1; await s.subscribe(c[n], i + 1); } }
  return c;
}
const banks = (s) => Object.fromEntries(NAMES.map((n) => [n, s.who(n).bankroll]));
const pardons = (s) => s.pushes.filter((x) => x.payload.tag === 'leprechaun-pardon');
const settleInProcess = async (s, c) => { s.clock.t = ENDS_AT; await s.call(c.Ann, 'GET', '/api/me'); await s.leprechaun.idle(); };
const reboot = async (dir, at) => { const s = await boot({ dir, at }); await new Promise((r) => setTimeout(r, 30)); await s.leprechaun.idle(); return s; };

test('pardon: the next boot after 9:00 gives back every clawback ($7,500 to #2, $15,000 to #3+, $0 to #1), non-claimants untouched', async () => {
  let s = await boot();
  const { dir } = s;
  const c = await claimedFive(s);
  for (const n of NAMES) s.money(n, n === 'Rich' ? 777 : 20000);
  await settleInProcess(s, c);
  assert.deepEqual(['Ann', 'Bob', 'Cat', 'Dee', 'Eve'].map((n) => s.who(n).leprechaun.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(banks(s), { Ann: 20000, Bob: 12500, Cat: 5000, Dee: 5000, Eve: 5000, Rich: 777 }, 'settled in this run: no pardon yet');
  assert.equal(pardons(s).length, 0);
  await s.close();
  s = await reboot(dir, ENDS_AT + 600e3);
  assert.deepEqual(banks(s), { Ann: 20000, Bob: 20000, Cat: 20000, Dee: 20000, Eve: 20000, Rich: 777 });
  assert.deepEqual(['Ann', 'Bob', 'Cat', 'Dee', 'Eve'].map((n) => s.who(n).leprechaun.refunded), [0, 7500, 15000, 15000, 15000]);
  for (const n of ['Ann', 'Bob', 'Cat', 'Dee', 'Eve']) assert.ok(s.who(n).leprechaun.pardonedAt >= ENDS_AT, n);
  assert.equal(s.who('Rich').leprechaun, undefined);
  const lines = s.ledger('leprechaun-pardon');
  assert.equal(lines.length, 4);
  assert.equal(lines.reduce((a, r) => a + r.amt, 0), 52500);
  assert.match(lines[0].note, /Heeshee Mazode apprehended the leprechaun/);
  const view = (await s.call(c.Cat, 'GET', '/api/leprechaun')).body;
  assert.equal(view.result.kept, GOLD); assert.ok(view.result.pardonedAt); assert.equal(view.result.refunded, 15000);
  assert.equal((await s.call(c.Ann, 'GET', '/api/me')).body.gold.result.refunded, 0, '#1 is pardoned too, with nothing extra');
  await s.stop();
});

test('pardon: debt and the worksheet lockout are gone, and players can buy into tables again', async () => {
  let s = await boot();
  const { dir } = s;
  const c = await claimedFive(s);
  s.money('Cat', 2000); s.money('Dee', 1000); // both go deep in the red at 9:00
  await settleInProcess(s, c);
  assert.ok(s.who('Cat').bankroll < 0 && s.who('Dee').bankroll < 0);
  let r = await s.call(c.Cat, 'POST', '/api/tables', { name: 'Nope', settings: { buyIn: 100 } });
  assert.notEqual(r.status, 200, 'in debt: buy-in locked');
  assert.equal((await s.call(c.Dee, 'GET', '/api/me')).body.gold.debt > 0, true);
  await s.close();
  s = await reboot(dir, ENDS_AT + 600e3);
  assert.equal(s.who('Cat').bankroll, 2000); assert.equal(s.who('Dee').bankroll, 1000);
  const me = (await s.call(c.Cat, 'GET', '/api/me')).body;
  assert.equal(me.gold.debt, 0);
  r = await s.call(c.Cat, 'POST', '/api/tables', { name: 'Back', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2 } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.doesNotThrow(() => s.service.accounts.requireFunds(s.who('Dee'), 1));
  const sheet = (await s.call(c.Dee, 'GET', '/api/foreman-math')).body;
  assert.equal(sheet.debt, 0); assert.equal(sheet.questions.length, 0);
  await s.stop();
});

test('pardon: restarts never refund twice or push twice, even with the event file lost', async () => {
  let s = await boot();
  const { dir } = s;
  const c = await claimedFive(s);
  for (const n of NAMES) s.money(n, 20000);
  await settleInProcess(s, c);
  await s.close();
  s = await reboot(dir, ENDS_AT + 600e3);
  const after = banks(s);
  assert.equal(s.ledger('leprechaun-pardon').length, 4);
  assert.equal(pardons(s).length, 5, 'one pardon push per claimant');
  for (const x of pardons(s)) { assert.match(x.payload.body, /apprehended by the Heeshee Mazode/); assert.match(x.payload.body, /keeps their \$15,000/); assert.equal(x.payload.title, PARDON_PUSH.title); }
  s.leprechaun.pardon(); await s.leprechaun.idle();
  assert.deepEqual(banks(s), after); assert.equal(pardons(s).length, 5);
  await s.close();
  s = await reboot(dir, ENDS_AT + 1200e3);
  s.leprechaun.pardon(); await s.leprechaun.idle();
  assert.deepEqual(banks(s), after); assert.equal(s.ledger('leprechaun-pardon').length, 4); assert.equal(s.pushes.length, 0);
  await s.close(); fs.rmSync(path.join(dir, 'leprechaun-gold.json'));
  s = await reboot(dir, ENDS_AT + 1800e3);
  assert.deepEqual(banks(s), after); assert.equal(s.ledger('leprechaun-pardon').length, 4); assert.equal(s.pushes.length, 0);
  await s.stop();
});

test('pardon: someone who already cleared the debt with the Foreman\u2019s worksheet is not paid twice', async () => {
  let s = await boot();
  const { dir } = s;
  const c = await claimedFive(s);
  s.money('Dee', 1000); // #4: 9:00 takes 15,000, leaving -14,000
  await settleInProcess(s, c);
  assert.equal(s.who('Dee').bankroll, -14000);
  await s.call(c.Dee, 'GET', '/api/foreman-math');
  const key = s.leprechaun.doc.worksheets[s.who('Dee').id].problems.map((q) => String(q.answer));
  const r = await s.call(c.Dee, 'POST', '/api/foreman-math', { answers: key });
  assert.equal(r.body.passed, true); assert.equal(s.who('Dee').bankroll, 0);
  await s.close();
  s = await reboot(dir, ENDS_AT + 600e3);
  assert.equal(s.who('Dee').bankroll, 1000, 'back to where they were before 9:00, not 1,000 + 14,000');
  assert.equal(s.who('Dee').leprechaun.refunded, 1000);
  assert.equal(s.ledger('leprechaun-pardon').find((x) => x.p === s.who('Dee').id).amt, 1000);
  await s.stop();
});
