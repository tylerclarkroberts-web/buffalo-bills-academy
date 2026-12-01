// Calhoun the Cowboy Cricket: the hand-reading math (equity, outs, pot odds, the pick) and the cigarette-for-advice endpoint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as G from '../server/engine/game.js';
import { countOuts, potOdds, maxCall, handKey, preflopTier, drawsOf, holdemAdvice } from '../server/engine/calhoun.js';
import { computeEquity } from '../server/engine/equity.js';
import { createApp } from '../server/app.js';
import { CALHOUN, CALHOUN_CIGS, BUMMED } from '../server/calhoun.js';
import { makeTable, riggedDeck, act, toActName } from './helpers.js';

test('pot odds: the call as a share of the final pot; max call is where equity breaks even', () => {
  assert.equal(potOdds(60, 20), 0.25);
  assert.equal(potOdds(100, 0), 0);
  assert.ok(Math.abs(potOdds(15, 10) - 0.4) < 1e-9);
  // 25% equity into a 100 pot: e*(P+B) = B*(1-e) + ... => B = eP/(1-2e) = 50
  assert.equal(maxCall(100, 0.25), 50);
  assert.equal(maxCall(100, 0.5), Infinity);
  assert.equal(maxCall(100, 0), 0);
});

test('outs: flush draw 9, open-ender 8, gutshot 4, exact odds and the rule of 4 and 2', () => {
  const fd = countOuts(['Ah', 'Kh'], ['2h', '7h', 'Qc']);
  assert.deepEqual(fd.kinds, [{ name: 'Flush', n: 9 }, { name: 'Top pair', n: 6 }]);
  assert.equal(fd.count, 15); assert.equal(fd.unseen, 47);
  const flushOnly = countOuts(['5h', '4h'], ['Ah', 'Kh', 'Qc']); // no straight help, no overcards
  assert.deepEqual(flushOnly.kinds, [{ name: 'Flush', n: 9 }]);
  assert.equal(flushOnly.riverPct, Math.round((1 - (38 * 37) / (47 * 46)) * 100)); // 35%
  assert.equal(flushOnly.nextPct, Math.round((9 / 47) * 100)); // 19%
  assert.deepEqual(flushOnly.rule, { times: 4, approx: 36 });
  const oe = countOuts(['8s', '9d'], ['6c', '7h', 'Kc']);
  assert.equal(oe.count, 8); assert.deepEqual(drawsOf(oe), ['open-ended straight draw']);
  const gut = countOuts(['Ts', '9d'], ['6c', '7h', 'Kc']);
  assert.equal(gut.count, 4); assert.deepEqual(drawsOf(gut), ['gutshot straight draw']);
  const turn = countOuts(['5h', '4h'], ['Ah', 'Kh', 'Qc', '2s']); // turn: one card to come, a 3 makes the wheel too
  assert.equal(turn.rule.times, 2);
  assert.equal(turn.count, 9 + 3); // 9 hearts + three non-heart 3s
  assert.equal(turn.nextPct, Math.round((12 / 46) * 100));
  assert.equal(turn.riverPct, turn.nextPct);
  assert.equal(countOuts(['Ah', 'Kh'], []), null, 'no outs preflop');
  assert.equal(countOuts(['Ah', 'Kh'], ['2h', '7h', 'Qc', '3s', '9d']), null, 'no outs on the river');
});

test('outs never count a card that only pairs the board for everybody', () => {
  const pp = countOuts(['9c', '9d'], ['Kh', '7s', '2c']); // pocket nines: only the two other nines help
  assert.equal(pp.count, 2); assert.deepEqual(pp.kinds, [{ name: 'Three of a kind', n: 2 }]);
  const set = countOuts(['9c', '9d'], ['9h', '7s', '2c']); // a set: seven cards fill it up
  assert.equal(set.count, 7); assert.deepEqual(set.kinds.map((k) => k.name), ['Four of a kind', 'Full house']);
  const under = countOuts(['3c', '4d'], ['Kh', 'Qs', '9c']); // pairing an underpair card is not an out
  assert.equal(under.count, 0);
});

test('equity is honest: aces vs one random hand about 85%, a made nut flush on the river exact', () => {
  const aa = computeEquity({ hole: ['As', 'Ad'], board: [], opponents: 1, trials: 20000, seed: 7 });
  assert.ok(Math.abs(aa.equity - 0.852) < 0.015, `aces ${aa.equity}`);
  const nut = computeEquity({ hole: ['Ah', '2h'], board: ['Kh', '9h', '4h', '7c', '8d'], opponents: 1 });
  assert.equal(nut.exact, true); assert.equal(nut.equity, 1);
});

test('starting hands: shorthand and tiers', () => {
  assert.equal(handKey(['Kd', 'Ad']), 'AKs'); assert.equal(handKey(['7c', '2h']), '72o'); assert.equal(handKey(['9s', '9h']), '99');
  assert.equal(preflopTier(['As', 'Ad']).tier, 1); assert.equal(preflopTier(['Qh', 'Jh']).tier, 3);
  assert.equal(preflopTier(['7c', '2h']).tier, 5); assert.equal(preflopTier(['5s', '5d']).tier, 3);
  assert.equal(preflopTier(['9s', '8s']).tier, 4); // ranked by all-in equity against a random hand: top 3 / 8 / 20 / 50%
});

function hand(names, holes, board, settings = {}) {
  const { t } = makeTable(names, { buyIn: 1000, bigBlind: 10, smallBlind: 5, ...settings });
  // deal order is left of the button, two rounds
  const n = names.length; const order = [];
  for (let r = 0; r < 2; r++) for (let k = 1; k <= n; k++) order.push(holes[k % n][r]);
  G.startGame(t, 'p0', { now: 1000, deck: riggedDeck(order, board) });
  return t;
}
const viewOf = (t, i) => G.viewFor(t, t.seats[i].playerId, 2000);

test('preflop picks: aces open for the chart\'s 2.5 big blinds on the button, 7-2 offsuit folds from the front', () => {
  const t = hand(['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay'], [['As', 'Ad'], ['Kd', 'Qs'], ['Jc', 'Td'], ['7c', '2h'], ['8s', '8d'], ['5c', '6c']], ['2d', '3d', '4c', '9s', 'Kh']);
  // button Ann (seat 0), blinds Bob and Cat; Dan (seat 3) is first to act with 7-2 offsuit
  assert.equal(t.hand.toAct, 3); assert.deepEqual(t.hand.players[3].hole, ['7c', '2h']);
  const bad = holdemAdvice(viewOf(t, 3), { trials: 2000, seed: 1 });
  assert.equal(bad.best.type, 'fold'); assert.equal(bad.tier.name, 'Weak'); assert.equal(bad.position.name, 'Early');
  assert.equal(bad.position.after, 5);
  act(t, 'Dan', 'fold'); act(t, 'Eve', 'fold'); act(t, 'Fay', 'fold');
  const aces = holdemAdvice(viewOf(t, 0), { trials: 2000, seed: 1 });
  assert.equal(aces.best.type, 'raise'); assert.equal(aces.best.amount, 25); assert.equal(aces.position.name, 'Button');
  assert.equal(aces.price.toCall, 10); assert.equal(aces.price.needPct, Math.round((10 / 25) * 100));
  assert.ok(aces.options.every((o) => o.ev === null), 'no one-street chip EVs preflop');
  assert.ok(aces.voice.open && aces.voice.close && aces.voice.lesson.length >= 3);
});

test('postflop picks: call a flush draw at the right price, fold it at a bad one, never fold when checking is free', () => {
  const t = hand(['Ann', 'Bob'], [['5h', '4h'], ['Kc', 'Kd']], ['Ah', 'Kh', 'Qc', '2s', '9d']);
  // heads-up: Ann on the button posts the small blind and acts first preflop
  act(t, 'Ann', 'call'); act(t, 'Bob', 'check');
  assert.equal(t.hand.street, 'flop'); assert.equal(toActName(t), 'Bob');
  act(t, 'Bob', 'raise', 10); // half-pot bet: 10 into 20, so the pot shows 30 and the call is 10 of 40
  const cheap = holdemAdvice(viewOf(t, 0), { trials: 3000, seed: 3 });
  assert.equal(cheap.price.toCall, 10); assert.equal(cheap.price.pot, 30); assert.equal(cheap.price.needPct, 25);
  assert.ok(cheap.equity.pct > 25, `equity ${cheap.equity.pct}`); assert.equal(cheap.best.type, 'call');
  assert.equal(cheap.outs.count, 9); assert.deepEqual(cheap.draws, ['flush draw']);
  const callOpt = cheap.options.find((o) => o.type === 'call');
  assert.ok(Math.abs(callOpt.ev - ((cheap.equity.pct / 100) * 40 - 10)) <= 1, 'EV of calling = equity x final pot - price');
  assert.match(callOpt.why, /need 25%/);

  const t2 = hand(['Ann', 'Bob'], [['Ts', '9d'], ['Kc', 'Kd']], ['6c', '7h', 'Ks', '2s', '3h']);
  act(t2, 'Ann', 'call'); act(t2, 'Bob', 'check'); act(t2, 'Bob', 'raise', 200); // a gutshot facing an overbet: 200 into 20
  const pricey = holdemAdvice(viewOf(t2, 0), { trials: 3000, seed: 3 });
  assert.equal(pricey.best.type, 'fold'); assert.ok(pricey.price.needPct > pricey.equity.pct);
  assert.ok(pricey.voice.lesson.some((l) => /bigger than the pot/.test(l)), 'warns that big bets mean real hands');

  const t3 = hand(['Ann', 'Bob'], [['7c', '2d'], ['Kc', 'Kd']], ['Ah', 'Kh', 'Qc', '3s', '9d']);
  act(t3, 'Ann', 'call'); act(t3, 'Bob', 'check'); act(t3, 'Bob', 'check');
  const free = holdemAdvice(viewOf(t3, 0), { trials: 3000, seed: 3 });
  assert.equal(free.best.type, 'check'); assert.ok(!free.options.some((o) => o.type === 'fold'), 'fold is not offered when checking is free');
});

test('a monster on the river raises for value and says why', () => {
  const t = hand(['Ann', 'Bob'], [['Ah', '2h'], ['Kc', 'Kd']], ['Kh', '9h', '4h', '7c', '8d']);
  act(t, 'Ann', 'call'); act(t, 'Bob', 'check');
  act(t, 'Bob', 'check'); act(t, 'Ann', 'check'); act(t, 'Bob', 'check'); act(t, 'Ann', 'check');
  assert.equal(t.hand.street, 'river');
  act(t, 'Bob', 'raise', 20);
  const a = holdemAdvice(viewOf(t, 0), { trials: 2000, seed: 2 });
  assert.equal(a.equity.pct, 100); assert.equal(a.equity.exact, true);
  assert.equal(a.best.type, 'raise'); assert.equal(a.best.amount, 60);
  assert.equal(a.outs, null);
  const raise = a.options.find((o) => o.type === 'raise'), call = a.options.find((o) => o.type === 'call');
  assert.ok(raise.ev > call.ev); assert.match(raise.why, /everybody folds/); assert.match(raise.why, /win 100% against the hands that call/);
});

test('advice only reads your own view: no other hole card anywhere in it, even if one were smuggled into the view', () => {
  const t = hand(['Ann', 'Bob', 'Cat'], [['Ah', 'Kh'], ['Qs', 'Qd'], ['7c', '7d']], ['2h', '7h', 'Jc', '3s', '9c']);
  const v = viewOf(t, 0);
  assert.equal(v.seats[1].cards, null); assert.equal(v.seats[2].cards, null);
  const a = holdemAdvice(v, { trials: 1000, seed: 5 });
  const txt = JSON.stringify(a);
  for (const c of ['Qs', 'Qd', '7c', '7d']) assert.ok(!txt.includes(`"${c}"`), `leaked ${c}`);
  // smuggled cards on another seat change nothing: the math only looks at your seat and the board
  const sneaky = structuredClone(v); sneaky.seats[1].cards = ['Qs', 'Qd'];
  assert.deepEqual(holdemAdvice(sneaky, { trials: 1000, seed: 5 }).equity, a.equity);
  assert.equal(holdemAdvice({ ...v, me: { ...v.me, seat: null } }), null, 'spectators get nothing');
});

// ---------- the endpoint ----------
async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calhoun-'));
  const clock = { t: 1_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, now: () => clock.t, devLogin: true, env: {}, snapshots: false });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const client = (token) => {
    const call = async (method, url, body) => {
      const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, body: await res.json() };
    };
    return { get: (url) => call('GET', url), post: (url, body = {}) => call('POST', url, body) };
  };
  const player = async (name) => { const { body } = await client().post('/players', { name }); return { ...body, api: client(body.token) }; };
  return { service, clock, client, player };
}

test('POST /tables/:code/calhoun: a cigarette buys a read for the street; re-asks are free; a new street costs another', async (t) => {
  const s = await boot(t);
  const ann = await s.player('Ann'); const bob = await s.player('Bob'); const eve = await s.player('Eve');
  const tb = await ann.api.post('/tables', { name: 'Porch', settings: { buyIn: 200, smallBlind: 1, bigBlind: 2, maxPlayers: 3, turnSeconds: 1000, nextHandDelaySeconds: 0 } });
  const code = tb.body.code;
  assert.equal((await eve.api.post(`/tables/${code}/calhoun`)).status, 403, 'not seated');
  await bob.api.post(`/tables/${code}/join`);
  assert.equal((await ann.api.post(`/tables/${code}/calhoun`)).status, 409, 'no hand yet');
  await ann.api.post(`/tables/${code}/start`);
  s.clock.t += 5000;
  const table = s.service.store.getTable(code);
  const bobHole = table.hand.players.find((p) => p && p.playerId === bob.id).hole;

  const broke = await ann.api.post(`/tables/${code}/calhoun`);
  assert.equal(broke.status, 402); assert.equal(broke.body.code, 'needCig');
  let v = (await ann.api.get(`/tables/${code}`)).body;
  assert.deepEqual(v.calhoun.cigs, []); assert.equal(v.calhoun.paid, false); assert.equal(v.calhoun.cheapest.id, CALHOUN_CIGS[0]);

  // a cigarette is the ordinary General Store purchase, play money
  const before = (await ann.api.get('/me')).body.bankroll;
  assert.equal((await ann.api.post('/shop/buy', { id: 'tob-rollie' })).status, 200);
  assert.equal((await ann.api.post('/shop/buy', { id: 'tob-filtered' })).status, 200);
  assert.equal((await ann.api.get('/me')).body.bankroll, before - 150 - 250);
  assert.equal((await ann.api.post('/shop/buy', { id: 'tob-cheroot' })).status, 200);
  s.clock.t += 5000;

  const r = await ann.api.post(`/tables/${code}/calhoun`);
  assert.equal(r.status, 200);
  assert.equal(r.body.spent, 'tob-rollie', 'the cheapest cigarette first'); assert.equal(r.body.free, false);
  assert.deepEqual(r.body.cigs.map((c) => c.id), ['tob-filtered'], 'cigars and pipes are never taken');
  assert.equal(r.body.advice.street, 'preflop'); assert.equal(r.body.advice.hole.length, 2);
  for (const c of bobHole) assert.ok(!JSON.stringify(r.body).includes(`"${c}"`) || r.body.advice.hole.includes(c), 'no other player\'s card');
  assert.equal((await ann.api.get('/me')).body.bankroll, before - 150 - 250 - 350, 'advice itself moves no money');

  assert.equal((await ann.api.post(`/tables/${code}/calhoun`)).status, 429, 'let the man finish his drag');
  s.clock.t += CALHOUN.gapMs + 1;
  const again = await ann.api.post(`/tables/${code}/calhoun`);
  assert.equal(again.status, 200); assert.equal(again.body.free, true); assert.equal(again.body.spent, null);
  v = (await ann.api.get(`/tables/${code}`)).body;
  assert.equal(v.calhoun.paid, true); assert.deepEqual(v.calhoun.cigs.map((c) => c.id), ['tob-filtered']);

  // spectators and the other player can't see Ann's read or spend her cigarette
  assert.equal((await eve.api.post(`/tables/${code}/calhoun`)).status, 403);
  assert.equal((await bob.api.post(`/tables/${code}/calhoun`)).status, 402);

  // play to the flop: a new street needs a new cigarette
  const actor = () => { const tt = s.service.store.getTable(code); return tt.seats[tt.hand.toAct].playerId === ann.id ? ann : bob; };
  while (s.service.store.getTable(code).hand.street === 'preflop') {
    const who = actor(); const tv = (await who.api.get(`/tables/${code}`)).body;
    await who.api.post(`/tables/${code}/action`, { type: tv.legal.canCheck ? 'check' : 'call', handNumber: tv.hand.number });
  }
  s.clock.t += CALHOUN.gapMs + 1;
  assert.equal((await ann.api.post(`/tables/${code}/tobacco`, { off: true })).status, 200); // host: Smoke Shop off here
  const flop = await ann.api.post(`/tables/${code}/calhoun`);
  assert.equal(flop.status, 200); assert.equal(flop.body.spent, 'tob-filtered');
  assert.equal(flop.body.pocketed, true, 'with the Smoke Shop off he pockets it for later; the advice still comes'); assert.equal(flop.body.advice.street, 'flop');
  assert.equal(flop.body.advice.board.length, 3);
  s.clock.t += CALHOUN.gapMs + 1;
  assert.equal((await ann.api.post(`/tables/${code}/calhoun`)).body.free, true);
});

test('rate limit: at most a handful a minute even when free', async (t) => {
  const s = await boot(t);
  const ann = await s.player('Ann'); const bob = await s.player('Bob');
  const code = (await ann.api.post('/tables', { name: 'Porch', settings: { buyIn: 200, smallBlind: 1, bigBlind: 2, maxPlayers: 2, turnSeconds: 1000, nextHandDelaySeconds: 0 } })).body.code;
  await bob.api.post(`/tables/${code}/join`); await ann.api.post(`/tables/${code}/start`);
  await ann.api.post('/shop/buy', { id: 'tob-rollie' });
  let ok = 0, limited = 0;
  for (let i = 0; i < CALHOUN.perMin + 3; i++) {
    s.clock.t += CALHOUN.gapMs + 1;
    const r = await ann.api.post(`/tables/${code}/calhoun`);
    if (r.status === 200) ok++; else if (r.status === 429) limited++;
  }
  assert.equal(ok, CALHOUN.perMin); assert.equal(limited, 3);
});

test('all-in: just the odds, no options to pick from', () => {
  const t = hand(['Ann', 'Bob'], [['Ah', 'Ad'], ['Kc', 'Kd']], ['2h', '7s', 'Jc', '3s', '9c']);
  act(t, 'Ann', 'allin', 1000); // Ann shoves; she has no decision left while Bob thinks
  const a = holdemAdvice(viewOf(t, 0), { trials: 2000, seed: 9 });
  assert.equal(a.best.type, 'none'); assert.deepEqual(a.options, []); assert.ok(a.equity.pct > 80);
});

test('smokes bummed off the old-timers in the mine pay Calhoun first, then the cheapest Smoke Shop one', async (t) => {
  const s = await boot(t);
  const ann = await s.player('Ann'); const bob = await s.player('Bob');
  const code = (await ann.api.post('/tables', { name: 'Porch', settings: { buyIn: 200, smallBlind: 1, bigBlind: 2, maxPlayers: 2, turnSeconds: 1000, nextHandDelaySeconds: 0 } })).body.code;
  await bob.api.post(`/tables/${code}/join`); await ann.api.post(`/tables/${code}/start`);
  const npcs = s.service.mines.npcs;
  // two pocketed down the mine (npcMiners.pickup's count), plus a Hand-Rolled from the store
  npcs.row(ann.id).smokes = 2; npcs.save();
  await ann.api.post('/shop/buy', { id: 'tob-rollie' });
  let v = (await ann.api.get(`/tables/${code}`)).body;
  assert.deepEqual(v.calhoun.cigs.map((c) => [c.id, c.count, c.from]), [[BUMMED, 2, 'mines'], ['tob-rollie', 1, 'shop']], 'offer panel sees the bummed count first');
  const bankroll = (await ann.api.get('/me')).body.bankroll;
  const actor = () => { const tt = s.service.store.getTable(code); return tt.seats[tt.hand.toAct].playerId === ann.id ? ann : bob; };
  const nextStreet = async () => { const st = s.service.store.getTable(code).hand.street; while (s.service.store.getTable(code).hand?.street === st) { const who = actor(); const tv = (await who.api.get(`/tables/${code}`)).body; await who.api.post(`/tables/${code}/action`, { type: tv.legal.canCheck ? 'check' : 'call', handNumber: tv.hand.number }); } };
  const spends = [];
  for (let i = 0; i < 3; i++) {
    s.clock.t += CALHOUN.gapMs + 1;
    const r = await ann.api.post(`/tables/${code}/calhoun`);
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.free, false);
    spends.push(r.body.spent);
    if (i < 2) await nextStreet();
  }
  assert.deepEqual(spends, [BUMMED, BUMMED, 'tob-rollie']);
  assert.equal(npcs.smokes(ann.id), 0, 'the mine pocket is empty now');
  assert.equal((await ann.api.get('/me')).body.bankroll, bankroll, 'no money moves');
  v = (await ann.api.get(`/tables/${code}`)).body;
  assert.deepEqual(v.calhoun.cigs, []);
  // bob's mine smokes are his own: Ann can't spend them
  npcs.row(bob.id).smokes = 1; npcs.save();
  await nextStreet(); s.clock.t += CALHOUN.gapMs + 1;
  const broke = await ann.api.post(`/tables/${code}/calhoun`);
  assert.equal(broke.status, 402); assert.equal(npcs.smokes(bob.id), 1);
  assert.equal(npcs.spendSmoke(ann.id), false, 'an empty pocket spends nothing');
});

// ---------- stack depth, fold equity and who actually calls ----------
function shortSpot(hole, { stacks = {}, before = () => {}, buyIn = 500 } = {}) {
  const names = ['Brian', 'Taylor', 'KornHog', 'Ike', 'Tyler', 'Moe'];
  const holes = [['As', 'Kd'], ['5c', '5d'], ['9c', '8c'], ['Jd', '4s'], hole, ['6s', '6d']];
  const { t } = makeTable(names, { buyIn, bigBlind: 2, smallBlind: 1 });
  for (const [i, st] of Object.entries(stacks)) t.seats[i].stack = st;
  const order = []; for (let r = 0; r < 2; r++) for (let k = 1; k <= 6; k++) order.push(holes[k % 6][r]);
  G.startGame(t, 'p0', { now: 1000, deck: riggedDeck(order, ['2d', '3c', '8h', '9s', 'Kd']) });
  before(t);
  return holdemAdvice(viewOf(t, 4), { trials: 4000, seed: 11 });
}

test('Tyler\'s spot: QTs with 3 chips (1.5 big blinds), pot 3, call 2, 5 opponents: all in, never fold', () => {
  const a = shortSpot(['Qh', 'Th'], { stacks: { 4: 3 } });
  assert.equal(a.price.pot, 3); assert.equal(a.price.toCall, 2); assert.equal(a.equity.opponents, 5);
  assert.equal(a.stack.bb, 1.5); assert.equal(a.stack.pushFold, true);
  assert.notEqual(a.best.type, 'fold');
  assert.ok(['raise', 'call'].includes(a.best.type));
  assert.equal(a.best.type, 'raise'); assert.equal(a.best.amount, 3); assert.match(a.best.label, /all-in/);
  const raise = a.options.find((o) => o.type === 'raise'), fold = a.options.find((o) => o.type === 'fold'), call = a.options.find((o) => o.type === 'call');
  assert.equal(typeof raise.ev, 'number', 'the shove gets a real chip value like the others');
  assert.ok(raise.ev > fold.ev && raise.ev >= call.ev, JSON.stringify(a.options.map((o) => [o.type, o.ev])));
  assert.equal(fold.verdict, 'worse');
  assert.match(fold.why, /blinds cost 3/, 'folding is not free this short');
  assert.match(raise.why, /against the hands that (call|do)/i);
  assert.ok(raise.eqCalled > Math.round(100 * 3 / 12) - 10 && a.equity.pct > a.price.lineNeedPct, `win ${a.equity.pct}% vs need ${a.price.lineNeedPct}%`);
  assert.ok(raise.why.length <= 130, 'short enough to read whole');
  assert.ok(a.equity.pct > a.equity.random, 'equity is against the players likely to call, not all 5 random hands');
  assert.ok(a.voice.lesson.some((l) => /push-or-fold/.test(l)) && a.voice.lesson.some((l) => /can't wait/.test(l)));
  assert.doesNotMatch(a.voice.close, /fold/i, 'no fold quip when he says shove');
  assert.match(a.voice.close, /short|shove|all of it|push/i);
  // and when it's his turn (the first player folded): still all in
  assert.equal(shortSpot(['Qh', 'Th'], { stacks: { 4: 3 }, before: (t) => act(t, 'Ike', 'fold') }).best.type, 'raise');
});

test('push or fold under 12 big blinds: AJo shoves with 10, 72o folds with 8', () => {
  const aj = shortSpot(['Ac', 'Jh'], { stacks: { 4: 20 }, before: (t) => act(t, 'Ike', 'fold') });
  assert.equal(aj.best.type, 'raise'); assert.equal(aj.best.amount, 20);
  const r = aj.options.find((o) => o.type === 'raise'); assert.ok(r.fold > 15, `fold equity ${r.fold}%`);
  const trash = shortSpot(['7c', '2h'], { stacks: { 4: 16 } });
  assert.equal(trash.best.type, 'fold'); assert.match(trash.voice.close, /fold|let it go|toss/i);
});

test('deep stacks: QTs folds to a big raise; 72o still folds; no one-street chip EVs deep preflop', () => {
  const vsRaise = shortSpot(['Qh', 'Th'], { before: (t) => act(t, 'Ike', 'raise', 30) });
  assert.equal(vsRaise.stack.pushFold, false); assert.equal(vsRaise.best.type, 'fold');
  assert.ok(vsRaise.options.every((o) => o.ev === null));
  const raise = vsRaise.options.find((o) => o.type === 'raise');
  assert.match(raise.why, /everybody folds/); assert.match(raise.why, /against the hands that call/);
  const seven = shortSpot(['7c', '2h']);
  assert.equal(seven.best.type, 'fold');
});
