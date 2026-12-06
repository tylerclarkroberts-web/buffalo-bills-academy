// Hoedown money and clocks (server/party/index.js + money.js), over HTTP against a throwaway server. Play money.
// Covered: buy-ins held and counted in net worth, never negative, lobby refunds, cancel, the pot paid by standing and
// summing to exactly the pot, side bets (pari-mutuel, one per game, closed once you start, refunded when nobody backed
// the winner), 24-hour clocks (timeout = plain auto-roll and a zero score, three in a row = autopilot, everyone gone =
// every dollar back), leaving mid-game, the reminder alert, crash recovery, and ledger/bankroll agreement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { splitPot, splitBets, TYPES } from '../server/party/money.js';
import { partyTurns, TURN_SECS, REMIND_BEFORE_MS, MAX_MISSES, LIVE_WAIT_MS, PRESENT_MS, COUNTDOWN_MS, LIVE_GRACE_MS } from '../server/party/index.js';
import { MG, MINIGAMES } from '../server/party/minigames.js';
import { describeTurn, GAMES } from '../server/turnCopy.js';

const DAY = 86400e3;
function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}
async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-money-'));
  let clock = Date.UTC(2026, 11, 5, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_ALLOWLIST: '*' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ledger = () => (fs.existsSync(path.join(dataDir, 'ledger.jsonl')) ? fs.readFileSync(path.join(dataDir, 'ledger.jsonl'), 'utf8') : '').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  app.party.seedFn = () => 4242;
  return { app, mk, ledger, dataDir, party: app.party, advance: (ms) => { clock += ms; }, now: () => clock };
}
const bank = (app, p) => app.service.store.players[p.id].bankroll;
const setBank = (app, p, v) => { const pl = app.service.store.players[p.id]; app.service.accounts.ensure(pl); app.service.accounts.change(pl, v - pl.bankroll, 'dev', 'test cash'); };

/** Play every person's moves the plain way until the game ends (or `until` says stop). */
async function drive(env, players, code, { until = () => false, bet = null, score = () => 500 } = {}) {
  for (let guard = 0; guard < 600; guard++) {
    const t = env.party.table(code);
    if (t.status !== 'playing' || until(t)) return t;
    const g = t.g;
    if (g.phase === 'turn') {
      const seat = g.order[g.turnIdx], who = players.find((p) => p.id === t.seats[seat].id);
      const r = g.pending ? await who.api.post(`/party/tables/${code}/decide`, { choice: g.pending.kind === 'fork' ? g.pending.options[0] : g.pending.kind === 'buckle' }) : await who.api.post(`/party/tables/${code}/roll`);
      assert.equal(r.status, 200, JSON.stringify(r.body));
    } else if (g.phase === 'minigame' && t.live?.n === g.mg.n && t.live.state !== 'async') {
      // A live round: bets first, then everyone into the lobby, the countdown, and everyone's run at once.
      const live = players.filter((p) => { const seat = t.seats.findIndex((s) => s.id === p.id); return seat >= 0 && !t.seats[seat].left && !t.seats[seat].away; });
      if (bet) for (const p of live) await bet(p, t);
      for (const p of live) await p.api.post(`/party/tables/${code}/here`);
      env.advance(COUNTDOWN_MS + 1);
      const go = await live[0].api.post(`/party/tables/${code}/here`); assert.equal(go.body.state, 'running', JSON.stringify(go.body));
      env.advance(MG[g.mg.id].minMs + 10);
      for (const p of live) { const seat = t.seats.findIndex((s) => s.id === p.id); const sc = await p.api.post(`/party/tables/${code}/score`, { n: g.mg.n, score: Math.min(MG[g.mg.id].max, score(p, seat, g)) }); assert.equal(sc.status, 200, JSON.stringify(sc.body)); }
    } else if (g.phase === 'minigame') {
      for (const p of players) {
        const seat = t.seats.findIndex((s) => s.id === p.id);
        if (seat < 0 || t.seats[seat].left || g.mg.scores[seat] !== undefined) continue;
        if (bet) await bet(p, t);
        const st = await p.api.post(`/party/tables/${code}/play`, { n: g.mg.n }); assert.equal(st.status, 200, JSON.stringify(st.body));
        env.advance(MG[g.mg.id].minMs + 10);
        const sc = await p.api.post(`/party/tables/${code}/score`, { n: g.mg.n, score: Math.min(MG[g.mg.id].max, score(p, seat, g)) }); assert.equal(sc.status, 200, JSON.stringify(sc.body));
        if (env.party.table(code).g.phase !== 'minigame' || env.party.table(code).g.mg?.n !== g.mg.n) break;
      }
    }
  }
  throw new Error('game did not finish');
}
/** Turn this round's mini game into a play-anytime one (for tests about async runs). */
function asyncRound(env, tb) { if (MG[tb.g.mg.id].live) { tb.g.mg.id = 'minecart'; tb.live = null; env.party.clockOn(tb); } return tb; }
const totalMoney = (app, ps) => ps.reduce((a, p) => a + bank(app, p), 0) + ps.reduce((a, p) => a + app.party.escrow(app.service.store.players[p.id]), 0);

test('pot and bet splits are whole cents and always add up to exactly what was put in', () => {
  const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
  assert.equal(sum(splitPot(100001, [['a'], ['b'], ['c'], ['d']], [0.6, 0.3, 0.1])), 100001);
  const tie = splitPot(30000, [['a', 'b'], ['c']], [0.7, 0.3]); // a and b share 1st+2nd; c (3rd of 3) gets nothing
  assert.deepEqual([tie.get('a'), tie.get('b'), tie.get('c')], [15000, 15000, 0]);
  assert.equal(sum(splitPot(1001, [['a', 'b', 'c']], [0.6, 0.3, 0.1])), 1001);
  const b = splitBets([{ pid: 'a', amount: 10, pick: 0 }, { pid: 'b', amount: 25, pick: 1 }, { pid: 'c', amount: 100, pick: 1 }], [1]);
  assert.equal(sum(b), 13500); assert.equal(b.get('a'), undefined); assert.ok(b.get('c') > b.get('b'));
  assert.equal(splitBets([{ pid: 'a', amount: 10, pick: 0 }], [1]), null);
});

test('24-hour turns, and Hoedown is an alert game with its own reminder copy', () => {
  assert.equal(TURN_SECS, 86400);
  assert.equal(GAMES.party, 'THE GFR Party');
  const d = describeTurn({ game: 'party', code: 'ABCDE', table: 'T', phase: 'minigame', mg: 'Quick Draw', deadline: 1, left: 3600e3, remind: true });
  assert.match(d.title, /^Reminder: Mini game time/); assert.equal(d.path, '/party/ABCDE');
});

test('a buy-in is held from the bankroll, counts toward net worth, and can never go negative', async (t) => {
  const env = await setup(t); const { app } = env;
  const a = await env.mk('Ann'), b = await env.mk('Bob');
  setBank(app, a, 1000); setBank(app, b, 40);
  const made = await a.api.post('/party/tables', { buyIn: 250, rounds: 6 });
  assert.equal(made.status, 200);
  assert.equal(made.body.settings.clock, TURN_SECS);
  assert.equal(bank(app, a), 750); assert.equal(made.body.pot, 250);
  const me = await a.api.get('/me');
  assert.equal(me.body.worth.partyEscrow, 250); assert.equal(me.body.worth.total, 1000);
  const no = await b.api.post(`/party/tables/${made.body.code}/join`);
  assert.equal(no.status, 402); assert.equal(bank(app, b), 40);
  assert.equal(env.party.table(made.body.code).seats.length, 1);
  const txn = app.service.store.players[a.id].txns.at(-1);
  assert.equal(txn.type, TYPES.buyin); assert.match(txn.note, /\[HD:.+:buyin:/);
});

test('leaving the lobby or a cancel hands every buy-in back, once', async (t) => {
  const env = await setup(t); const { app } = env;
  const a = await env.mk('Ann'), b = await env.mk('Bob'), c = await env.mk('Cy');
  for (const p of [a, b, c]) setBank(app, p, 1000);
  const { body: { code } } = await a.api.post('/party/tables', { buyIn: 100 });
  await b.api.post(`/party/tables/${code}/join`); await c.api.post(`/party/tables/${code}/join`);
  assert.equal(env.party.table(code).seats.length, 3);
  await c.api.post(`/party/tables/${code}/leave`);
  assert.equal(bank(app, c), 1000); assert.equal(bank(app, a), 900);
  await c.api.post(`/party/tables/${code}/join`); // back in, pays again, new key
  assert.equal(bank(app, c), 900);
  const r = await a.api.post(`/party/tables/${code}/cancel`); assert.equal(r.status, 200);
  const again = await a.api.post(`/party/tables/${code}/cancel`); assert.equal(again.status, 409);
  for (const p of [a, b, c]) assert.equal(bank(app, p), 1000);
  assert.equal(env.party.money.balance(env.party.table(code), 'pot'), 0);
});

test('a buy-in game needs two people; CPUs fill seats but never take a dollar', async (t) => {
  const env = await setup(t); const { app } = env;
  const a = await env.mk('Ann'); setBank(app, a, 1000);
  const { body: { code } } = await a.api.post('/party/tables', { buyIn: 50, cpu: 2 });
  const r = await a.api.post(`/party/tables/${code}/start`);
  assert.equal(r.status, 409); assert.match(r.body.error, /two people/);
  const free = await a.api.post('/party/tables', { buyIn: 0, cpu: 3 });
  const s = await a.api.post(`/party/tables/${free.body.code}/start`);
  assert.equal(s.status, 200); assert.equal(s.body.settings.bets, false);
});

test('a full game: the pot is paid by standing, side bets settle pari-mutuel, and not a cent appears or vanishes', async (t) => {
  const env = await setup(t); const { app } = env;
  const ps = [await env.mk('Ann'), await env.mk('Bob'), await env.mk('Cy')];
  for (const p of ps) setBank(app, p, 2000);
  const { body: { code } } = await ps[0].api.post('/party/tables', { buyIn: 500, rounds: 6, cpu: 1 });
  await ps[1].api.post(`/party/tables/${code}/join`); await ps[2].api.post(`/party/tables/${code}/join`);
  assert.equal((await ps[0].api.post(`/party/tables/${code}/start`)).status, 200);
  const start = totalMoney(app, ps);
  assert.equal(start, 6000);
  let bets = 0;
  const final = await drive(env, ps, code, {
    bet: async (p, tb) => { const r = await p.api.post(`/party/tables/${code}/bet`, { pick: (bets++) % tb.g.mg.teams.length, amount: 25 }); assert.equal(r.status, 200, JSON.stringify(r.body)); },
    score: (p, seat, g) => Math.min(MG[g.mg.id].max, 100 + ((seat * 97 + g.mg.n * 31) % 300)),
  });
  assert.equal(final.status, 'done');
  assert.equal(env.party.money.balance(final, 'pot'), 0);
  for (const m of env.party.money.moves(final)) assert.equal(m.state, 'done');
  for (let n = 1; n <= 6; n++) assert.equal(env.party.money.balance(final, `bet:${n}`), 0, `bet pool ${n} settled`);
  const paid = final.payouts.reduce((a, x) => a + x.amount, 0);
  assert.equal(Math.round(paid * 100), 150000);
  { const sums = {}; for (const m of env.party.money.moves(final)) sums[m.pool] = (sums[m.pool] || 0) + m.amount; assert.ok(Math.abs(totalMoney(app, ps) - start) < 0.001, 'money conserved ' + JSON.stringify(ps.map((p) => app.service.store.players[p.id].txns.filter((x) => !String(x.type).startsWith('party')).map((x) => x.type + ':' + x.amount))) + ' ' + JSON.stringify(sums) + JSON.stringify(final.payouts)); }
  for (const p of ps) assert.equal(app.party.escrow(app.service.store.players[p.id]), 0);
  // the BBA ledger agrees with every bankroll
  const last = {}; for (const e of env.ledger()) last[e.p ?? e.playerId] = e.bal ?? e.balance;
  for (const p of ps) if (last[p.id] !== undefined) assert.ok(Math.abs(last[p.id] - bank(app, p)) < 0.005);
  const types = new Set(env.ledger().map((e) => e.type));
  for (const ty of [TYPES.buyin, TYPES.bet, TYPES.win]) assert.ok(types.has(ty), `${ty} in the ledger`);
});

test('side bets: one per game, only listed sizes, closed once you start your run, refunded if nobody backed the winner', async (t) => {
  const env = await setup(t); const { app } = env;
  const ps = [await env.mk('Ann'), await env.mk('Bob')];
  for (const p of ps) setBank(app, p, 1000);
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 6, cpu: 1 });
  await ps[1].api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  // This case is about an async round (bets close when you start your own run); live rounds close at the countdown
  // and have their own test. So keep the first mini game off the live list, whatever the board walk rolled.
  env.party.table(code).g.played = MINIGAMES.filter((m) => m.live).map((m) => m.id);
  const tb = await drive(env, ps, code, { until: (x) => x.g.phase === 'minigame' });
  const n = tb.g.mg.n, cpuSeat = tb.seats.findIndex((s) => s.bot);
  const A = ps[0], B = ps[1];
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: 0, amount: 33 })).status, 400);
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: 9, amount: 25 })).status, 400);
  setBank(app, A, 5);
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: 0, amount: 10 })).status, 402);
  assert.equal(bank(app, A), 5);
  setBank(app, A, 1000);
  // both back the CPU's opponents; then the CPU wins it
  const aSeat = tb.seats.findIndex((s) => s.id === A.id), bSeat = tb.seats.findIndex((s) => s.id === B.id);
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: aSeat, amount: 50 })).status, 200);
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: bSeat, amount: 10 })).status, 409);
  await B.api.post(`/party/tables/${code}/play`, { n });
  assert.equal((await B.api.post(`/party/tables/${code}/bet`, { pick: bSeat, amount: 10 })).status, 409, 'closed after starting');
  assert.equal(bank(app, A), 950);
  const view = (await A.api.get(`/party/tables/${code}`)).body;
  assert.deepEqual(view.game.mg.bets.mine, { pick: aSeat, amount: 50 });
  assert.equal(view.game.mg.myScore, null);
  assert.equal(view.game.mg.scores, undefined, 'scores stay hidden until everyone has played');
  await A.api.post(`/party/tables/${code}/play`, { n });
  env.advance(MG[tb.g.mg.id].minMs + 10);
  await A.api.post(`/party/tables/${code}/score`, { n, score: 0 });
  await B.api.post(`/party/tables/${code}/score`, { n, score: 0 });
  const after = env.party.table(code);
  assert.ok(after.g.mgDone.at(-1).winners.includes(cpuSeat) || after.g.mgDone.at(-1).winners.length === 0);
  assert.equal(bank(app, A), 1000, 'nobody backed the winner: bet returned');
  assert.equal(env.party.money.balance(after, `bet:${n}`), 0);
});

test('mini game scores: once each, start first, not impossibly fast, never above the max', async (t) => {
  const env = await setup(t); const { app } = env;
  const ps = [await env.mk('Ann'), await env.mk('Bob')];
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 6 });
  await ps[1].api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  const tb = asyncRound(env, await drive(env, ps, code, { until: (x) => x.g.phase === 'minigame' }));
  const n = tb.g.mg.n, m = MG[tb.g.mg.id], A = ps[0];
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n, score: 10 })).status, 409);
  const st = await A.api.post(`/party/tables/${code}/play`, { n });
  assert.equal(st.body.seed, tb.g.mg.seed);
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n, score: 10 })).status, 409, 'too quick');
  env.advance(m.minMs + 1);
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n, score: m.max + 1 })).status, 409);
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n, score: 10 })).status, 200);
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n, score: 10 })).status, 409);
});

test('a run gets one fresh start on a new course (a dropped connection); a third start counts as 0', async (t) => {
  const env = await setup(t);
  const ps = [await env.mk('Ann'), await env.mk('Bob')];
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 6 });
  await ps[1].api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  const tb = asyncRound(env, await drive(env, ps, code, { until: (x) => x.g.phase === 'minigame' }));
  const n = tb.g.mg.n, A = ps[0], seat = tb.seats.findIndex((s) => s.id === A.id);
  const first = (await A.api.post(`/party/tables/${code}/play`, { n })).body;
  const again = (await A.api.post(`/party/tables/${code}/play`, { n })).body;
  assert.notEqual(again.seed, first.seed, 'a restart is a different course');
  assert.equal(again.restarts, 0);
  const third = await A.api.post(`/party/tables/${code}/play`, { n });
  assert.equal(third.status, 200); assert.equal(third.body.forfeit, true);
  assert.equal(env.party.table(code).g.mg.scores[seat], 0);
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n, score: 10 })).status, 409, 'no score after the forfeit');
});

test('the 24-hour clock: a missed roll is rolled for you (no items spent), a missed run scores 0, a reminder goes out 4 hours before', async (t) => {
  const env = await setup(t); const { app } = env;
  const ps = [await env.mk('Ann'), await env.mk('Bob')];
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 6 });
  await ps[1].api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  const tb = env.party.table(code);
  assert.equal(tb.deadline - env.now(), DAY);
  const seat = tb.g.order[0], s = tb.seats[seat];
  tb.g.players[seat].items = ['lasso'];
  const facts = partyTurns(tb, env.now());
  assert.equal(facts.length, 1); assert.equal(facts[0].playerId, s.id); assert.equal(facts[0].remind, undefined);
  const seen = []; const was = env.party.onChange; env.party.onChange = (x, actor) => { seen.push(partyTurns(x, env.now())); was?.(x, actor); };
  env.advance(DAY - REMIND_BEFORE_MS + 1000); env.party.tick();
  assert.equal(seen.length, 1); assert.equal(seen[0][0].remind, true); assert.match(seen[0][0].key, /:remind$/);
  env.party.tick(); assert.equal(seen.length, 1, 'one reminder only');
  env.advance(REMIND_BEFORE_MS); env.party.tick();
  assert.equal(tb.seats[seat].misses, 1);
  assert.ok(!tb.g.feed.some((e) => e.k === 'item' && e.seat === seat), 'timeouts never spend your items');
  assert.ok(tb.g.feed.some((e) => e.k === 'roll' && e.seat === seat));
  // Bob moves; then the mini game: Ann plays, Bob sleeps through it
  await drive(env, ps, code, { until: (x) => x.g.phase === 'minigame' }); asyncRound(env, tb);
  const n = tb.g.mg.n, A = ps.find((p) => p.id === s.id), other = tb.seats.findIndex((x) => x.id !== s.id && !x.bot);
  await A.api.post(`/party/tables/${code}/play`, { n }); env.advance(MG[tb.g.mg.id].minMs + 1);
  await A.api.post(`/party/tables/${code}/score`, { n, score: 100 });
  env.advance(DAY + 1); env.party.tick();
  const res = tb.g.mgDone.at(-1);
  assert.equal(res.n, n); assert.equal(res.scores[other], 0); assert.equal(tb.seats[other].misses, 1);
});

test('three timeouts in a row hand your seat to autopilot; everyone gone = every buy-in and open bet back', async (t) => {
  const env = await setup(t); const { app } = env;
  const ps = [await env.mk('Ann'), await env.mk('Bob')];
  for (const p of ps) setBank(app, p, 1000);
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 10, buyIn: 100 });
  await ps[1].api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  const tb = await drive(env, ps, code, { until: (x) => x.g.phase === 'minigame' });
  await ps[0].api.post(`/party/tables/${code}/bet`, { pick: 0, amount: 25 });
  assert.equal(bank(app, ps[0]), 875);
  for (let i = 0; i < 12 && tb.status === 'playing'; i++) { env.advance(DAY + 1); env.party.tick(); }
  assert.equal(tb.status, 'abandoned');
  assert.ok(tb.seats.filter((s) => !s.bot).every((s) => s.away));
  for (const p of ps) assert.equal(bank(app, p), 1000);
  assert.ok(MAX_MISSES === 3);
});

test('leaving mid-game forfeits your buy-in; the last person seated takes the pot', async (t) => {
  const env = await setup(t); const { app } = env;
  const ps = [await env.mk('Ann'), await env.mk('Bob')];
  for (const p of ps) setBank(app, p, 1000);
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 6, buyIn: 250 });
  await ps[1].api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  const r = await ps[1].api.post(`/party/tables/${code}/leave`);
  assert.equal(r.status, 200);
  const tb = env.party.table(code);
  assert.equal(tb.status, 'done');
  assert.equal(bank(app, ps[0]), 1250); assert.equal(bank(app, ps[1]), 750);
  assert.equal((await ps[1].api.post(`/party/tables/${code}/leave`)).status, 409);
});

test('crash recovery: a credit that never landed is paid once, a debit that never landed is dropped, a landed one is kept', async (t) => {
  const env = await setup(t); const { app, party } = env;
  const a = await env.mk('Ann'); setBank(app, a, 1000);
  const { body: { code } } = await a.api.post('/party/tables', { buyIn: 100 });
  const tb = party.table(code);
  tb.money.moves.push({ key: `HD:${code}:x:credit`, pid: a.id, amount: 40, type: TYPES.refund, pool: 'pot', note: 'test credit', state: 'pending' });
  tb.money.moves.push({ key: `HD:${code}:x:debit`, pid: a.id, amount: -30, type: TYPES.bet, pool: 'bet:1', note: 'test debit', state: 'pending' });
  app.service.accounts.change(app.service.store.players[a.id], 15, TYPES.betWin, `landed [HD:${code}:x:landed]`);
  tb.money.moves.push({ key: `HD:${code}:x:landed`, pid: a.id, amount: 15, type: TYPES.betWin, pool: 'bet:1', note: 'landed', state: 'pending' });
  const before = bank(app, a);
  party.reconcile(); party.reconcile();
  assert.equal(bank(app, a), before + 40);
  assert.equal(tb.money.moves.find((m) => m.key.endsWith('debit')), undefined);
  assert.equal(tb.money.moves.find((m) => m.key.endsWith('landed')).state, 'done');
  assert.equal(tb.money.moves.find((m) => m.key.endsWith('credit')).state, 'done');
  assert.equal(party.money.move(tb, { key: `HD:${code}:x:credit`, pid: a.id, amount: 40, type: TYPES.refund, pool: 'pot', note: 'again' }), false, 'same key never pays twice');
});

test('party turns only alert tables with two or more people, and never touch Slack', async (t) => {
  const env = await setup(t); const { app } = env;
  const a = await env.mk('Ann');
  const { body: { code } } = await a.api.post('/party/tables', { cpu: 2 });
  await a.api.post(`/party/tables/${code}/start`);
  assert.deepEqual(partyTurns(env.party.table(code), env.now()), []);
  assert.equal(app.service.slack.bichosSource !== undefined, true);
  const src = fs.readFileSync(new URL('../server/party/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /slack/i.test(src) ? /slack\.\w+\(/ : /$^/);
});
