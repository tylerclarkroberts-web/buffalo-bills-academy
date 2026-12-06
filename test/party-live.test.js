// Hoedown live mini games (server/party/index.js syncLive/here): half the games are played by everyone at once. The
// round opens a lobby for up to 48 hours, starts by itself the moment every active person is in it (a 4-second
// countdown that anyone leaving cancels), closes scores a minute after the run, and falls back to a play-anytime run
// on a fresh 24-hour clock if the table never gathers. Side bets lock at the start. Play money, throwaway server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { partyTurns, TURN_SECS, LIVE_WAIT_MS, PRESENT_MS, COUNTDOWN_MS, LIVE_GRACE_MS, REMIND_BEFORE_MS } from '../server/party/index.js';
import { MG, MINIGAMES } from '../server/party/minigames.js';
import { describeTurn } from '../server/turnCopy.js';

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

/** Two people (and optionally a CPU) at a fresh table, driven to the first mini game, made live (Quick Draw). */
async function liveRound(t, { cpu = 0, people = 2, bets = true } = {}) {
  const env = await setup(t);
  const ps = []; for (let i = 0; i < people; i++) ps.push(await env.mk(['Ann', 'Bob', 'Cy'][i]));
  for (const p of ps) setBank(env.app, p, 1000);
  const { body: { code } } = await ps[0].api.post('/party/tables', { rounds: 6, bets, cpu });
  for (const p of ps.slice(1)) await p.api.post(`/party/tables/${code}/join`);
  await ps[0].api.post(`/party/tables/${code}/start`);
  const tb = await drive(env, ps, code, { until: (x) => x.g.phase === 'minigame' });
  if (!MG[tb.g.mg.id].live) { tb.g.mg.id = 'quickdraw'; tb.live = null; }
  env.party.syncLive(tb);
  const seatOf = (p) => tb.seats.findIndex((s) => s.id === p.id);
  const here = (p, body) => p.api.post(`/party/tables/${code}/here`, body);
  return { env, ps, code, tb, seatOf, here };
}

test('about half the mini games are live, half play-anytime; the bug games are split one each', () => {
  const live = MINIGAMES.filter((m) => m.live).map((m) => m.id);
  assert.ok(Math.abs(live.length - MINIGAMES.length / 2) <= 1, `${live.length} of ${MINIGAMES.length} live`);
  assert.ok(live.includes('derby') && !live.includes('jar'), 'one bug game of each kind');
});

test('a live round opens a 48-hour lobby, shows who is in, nudges the rest (again when someone joins), and starts by itself the moment everyone is there', async (t) => {
  const { env, ps, code, tb, seatOf, here } = await liveRound(t);
  const [A, B] = ps;
  assert.equal(tb.live.state, 'gathering'); assert.equal(tb.deadline - env.now(), LIVE_WAIT_MS);
  // nobody in yet: both get a lobby nudge
  let facts = partyTurns(tb, env.now());
  assert.deepEqual(facts.map((f) => f.phase), ['lobby', 'lobby']); assert.ok(facts.every((f) => f.here === 0));
  const copy = describeTurn(facts[0]); assert.match(copy.title, /live|lobby/i);
  // the view says it's live and nobody can start a run by hand
  assert.equal((await A.api.get(`/party/tables/${code}`)).body.live.state, 'gathering');
  assert.equal((await A.api.post(`/party/tables/${code}/play`, { n: tb.g.mg.n })).status, 409);
  // Ann walks in: only Bob is nudged now, with a new key (so a new alert) that counts Ann
  const seen = []; const was = env.party.onChange; env.party.onChange = (x, a) => { seen.push(partyTurns(x, env.now())); was?.(x, a); };
  const r1 = (await here(A)).body;
  assert.deepEqual(r1.present, [seatOf(A)]); assert.equal(r1.state, 'gathering');
  assert.equal(seen.length, 1); assert.equal(seen[0].length, 1); assert.equal(seen[0][0].playerId, B.id); assert.equal(seen[0][0].here, 1); assert.match(seen[0][0].key, /lobby1/);
  // a side bet is still fine while gathering
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: 0, amount: 10 })).status, 200);
  // Bob walks in: countdown, and the same seed for both
  const r2 = (await here(B)).body;
  assert.equal(r2.state, 'countdown'); assert.equal(r2.startAt, env.now() + COUNTDOWN_MS); assert.equal(r2.seed, tb.g.mg.seed);
  assert.equal(partyTurns(tb, env.now()).length, 0, 'nobody is nudged once it is starting');
  assert.equal((await B.api.post(`/party/tables/${code}/bet`, { pick: 1, amount: 10 })).status, 409, 'bets lock at the start');
  env.advance(COUNTDOWN_MS);
  const r3 = (await here(A, { score: 0, progress: 0 })).body;
  assert.equal(r3.state, 'running');
  assert.equal(tb.plays[tb.g.mg.n][seatOf(A)], r2.startAt); assert.equal(tb.plays[tb.g.mg.n][seatOf(B)], r2.startAt);
  // live scores flow to the others while it runs
  env.advance(5000); await here(A, { score: 420, progress: 0.4 });
  assert.equal((await here(B, { score: 300, progress: 0.3 })).body.rivals[seatOf(A)].score, 420);
  env.advance(MG[tb.g.mg.id].minMs);
  for (const p of ps) assert.equal((await p.api.post(`/party/tables/${code}/score`, { n: tb.g.mg.n, score: p === A ? 1800 : 1200 })).status, 200);
  assert.equal(tb.g.phase, 'turn'); assert.equal(tb.g.mgDone.at(-1).winners[0], seatOf(A));
  assert.equal(tb.deadline - env.now(), TURN_SECS * 1000, 'the board is back on its 24-hour clock');
});

test('leaving during the countdown (closing the page, or the heartbeat going stale) sends it back to the lobby', async (t) => {
  const { env, ps, tb, here } = await liveRound(t);
  const [A, B] = ps;
  await here(A); assert.equal((await here(B)).body.state, 'countdown');
  assert.equal((await here(B, { gone: true })).body.state, 'gathering');
  assert.equal(tb.live.cancelled, 1);
  await here(B); assert.equal(tb.live.state, 'countdown');
  env.advance(PRESENT_MS); // nobody heard from Ann for a while; Bob's beat checks the room
  assert.equal((await here(B)).body.state, 'gathering');
  await here(A); assert.equal(tb.live.state, 'countdown');
  env.advance(COUNTDOWN_MS); await here(B); assert.equal(tb.live.state, 'running');
});

test('dropping out mid-run scores 0 (not a missed turn) once the run closes; a late score is refused', async (t) => {
  const { env, ps, code, tb, seatOf, here } = await liveRound(t);
  const [A, B] = ps;
  await here(A); await here(B); env.advance(COUNTDOWN_MS); await here(A);
  assert.equal(tb.live.state, 'running');
  env.advance(MG[tb.g.mg.id].minMs + 10);
  { const r = await A.api.post(`/party/tables/${code}/score`, { n: tb.g.mg.n, score: 900 }); assert.equal(r.status, 200, JSON.stringify(r.body)); }
  assert.equal(tb.g.phase, 'minigame', 'still waiting on Bob');
  env.advance(MG[tb.g.mg.id].secs * 1000 + LIVE_GRACE_MS); env.party.tick();
  const res = tb.g.mgDone.at(-1);
  assert.equal(res.scores[seatOf(B)], 0); assert.equal(tb.seats[seatOf(B)].misses || 0, 0);
  assert.equal(tb.g.phase, 'turn');
  assert.equal((await B.api.post(`/party/tables/${code}/score`, { n: res.n, score: 10 })).status, 409);
});

test('nobody gathers in 48 hours: the round turns into a play-anytime run on a fresh 24-hour clock, so the board never stalls', async (t) => {
  const { env, ps, code, tb, seatOf, here } = await liveRound(t);
  const [A, B] = ps;
  await here(A); // Ann waits; Bob never shows
  env.advance(LIVE_WAIT_MS - REMIND_BEFORE_MS + 1000); env.party.tick();
  const late = partyTurns(tb, env.now()).filter((f) => f.playerId === B.id);
  assert.equal(late.length, 1); assert.equal(late[0].remind, true);
  env.advance(REMIND_BEFORE_MS); env.party.tick();
  assert.equal(tb.live.state, 'async'); assert.equal(tb.deadline - env.now(), TURN_SECS * 1000);
  const facts = partyTurns(tb, env.now());
  assert.ok(facts.every((f) => f.phase === 'minigame' && f.fallback && /:async:/.test(f.key)));
  assert.equal(tb.seats[seatOf(B)].misses || 0, 0, 'not showing up for a live game is not a missed turn');
  // now it plays like any other mini game
  const st = await A.api.post(`/party/tables/${code}/play`, { n: tb.g.mg.n }); assert.equal(st.status, 200);
  env.advance(MG[tb.g.mg.id].minMs + 1);
  assert.equal((await A.api.post(`/party/tables/${code}/score`, { n: tb.g.mg.n, score: 700 })).status, 200);
  env.advance(TURN_SECS * 1000 + 1); env.party.tick();
  assert.equal(tb.g.mgDone.at(-1).scores[seatOf(B)], 0); assert.equal(tb.seats[seatOf(B)].misses, 1);
});

test('one person against CPUs: the lobby is just you, so it starts when you open it', async (t) => {
  const { env, ps, tb, here } = await liveRound(t, { people: 1, cpu: 1, bets: false });
  assert.equal(partyTurns(tb, env.now()).length, 0, 'no alerts at a solo table');
  assert.equal((await here(ps[0])).body.state, 'countdown');
  env.advance(COUNTDOWN_MS); assert.equal((await here(ps[0])).body.state, 'running');
});

test('side bets on a live game still settle and conserve money', async (t) => {
  const { env, ps, code, tb, here } = await liveRound(t);
  const [A, B] = ps, a0 = bank(env.app, A), b0 = bank(env.app, B);
  const pickOf = (p) => tb.g.mg.teams.findIndex((tm) => tm.includes(tb.seats.findIndex((s) => s.id === p.id)));
  assert.equal((await A.api.post(`/party/tables/${code}/bet`, { pick: pickOf(A), amount: 50 })).status, 200);
  assert.equal((await B.api.post(`/party/tables/${code}/bet`, { pick: pickOf(B), amount: 25 })).status, 200);
  await here(A); await here(B); env.advance(COUNTDOWN_MS); await here(A);
  env.advance(MG[tb.g.mg.id].minMs + 10);
  await A.api.post(`/party/tables/${code}/score`, { n: tb.g.mg.n, score: 2000 });
  await B.api.post(`/party/tables/${code}/score`, { n: tb.g.mg.n, score: 100 });
  assert.equal(bank(env.app, A) - a0, 25, 'Ann backed herself, won, and takes the whole pool');
  assert.equal(bank(env.app, B) - b0, -25);
});

test('solo vs 3 CPU cousins: a 15-round game plays every one of the 15 mini games, and each live one starts the moment you walk into its lobby', async (t) => {
  const env = await setup(t);
  const A = await env.mk('Tyler');
  const { body: { code } } = await A.api.post('/party/tables', { rounds: 15, buyIn: 0, bets: false, cpu: 3 });
  assert.equal((await A.api.post(`/party/tables/${code}/start`)).status, 200);
  const starts = [];
  for (let guard = 0; guard < 2000; guard++) {
    const tb = env.party.table(code);
    if (tb.status !== 'playing') break;
    const g = tb.g;
    if (g.phase === 'minigame' && tb.live?.n === g.mg.n && tb.live.state === 'gathering' && !starts.includes(g.mg.n)) {
      // only the human is ever waited on: the cousins are already in
      const r = await A.api.post(`/party/tables/${code}/here`);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.ok(['countdown', 'running'].includes(r.body.state), `${g.mg.id} lobby: ${r.body.state}`);
      starts.push(g.mg.n);
    }
    await drive(env, [A], code, { until: (x) => x.g.phase === 'minigame' && x.live?.n === x.g.mg.n && x.live.state === 'gathering' && !starts.includes(x.g.mg.n) });
  }
  const tb = env.party.table(code);
  assert.equal(tb.status, 'done');
  const played = tb.g.mgDone.map((r) => r.id);
  assert.deepEqual([...new Set(played)].sort(), MINIGAMES.map((m) => m.id).sort(), 'all 15 games came up once');
  assert.equal(starts.length, MINIGAMES.filter((m) => m.live).length, 'every live game opened a lobby');
});
