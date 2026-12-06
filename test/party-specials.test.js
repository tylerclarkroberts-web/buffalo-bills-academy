// Hoedown's written-for-the-crew mini games: Birthday Spankings (one birthday kid, rotating), Shoot Your Shot (Holly
// walks off on everybody unless Breiden, by account, is playing; no bets), and Keetch Ball (everybody vs Connor, a
// server-side roll at 60% for the posse that skill nudges, bets on posse or Connor with honest odds).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import * as R from '../server/party/rules.js';
import { MG } from '../server/party/minigames.js';
import { CAST, loadCast, roleOf } from '../server/party/cast.js';

function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}
async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-special-'));
  let clock = Date.UTC(2026, 11, 5, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_ALLOWLIST: '*', PARTY_CAST: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  app.party.seedFn = () => 777;
  return { app, mk, party: app.party, advance: (ms) => { clock += ms; } };
}
const bank = (app, p) => app.service.store.players[p.id].bankroll;
const setBank = (app, p, v) => { const pl = app.service.store.players[p.id]; app.service.accounts.ensure(pl); app.service.accounts.change(pl, v - pl.bankroll, 'dev', 'test cash'); };

/** Start a table with these people, play the turns to the first mini game, then make it `id`. */
async function tableAt(env, people, id, opts = {}) {
  const [host, ...rest] = people;
  const made = await host.api.post('/party/tables', { rounds: 6, bets: true, ...opts });
  const code = made.body.code;
  for (const p of rest) assert.equal((await p.api.post(`/party/tables/${code}/join`)).status, 200);
  assert.equal((await host.api.post(`/party/tables/${code}/start`)).status, 200);
  for (let i = 0; i < 80; i++) {
    const t = env.party.table(code), g = t.g; if (g.phase !== 'turn') break;
    const seat = R.turnSeat(g), who = people.find((p) => p.id === t.seats[seat].id);
    if (g.pending) await who.api.post(`/party/tables/${code}/decide`, { choice: g.pending.kind === 'fork' ? g.pending.options[0] : false });
    else await who.api.post(`/party/tables/${code}/roll`);
  }
  const t = env.party.table(code);
  R.startMinigame(t.g, id); t.live = null; env.party.syncLive(t); env.party.clockOn(t);
  return { code, t, seatOf: (p) => t.seats.findIndex((s) => s.id === p.id) };
}
async function playAll(env, code, people, scoreOf) {
  const t = env.party.table(code), n = t.g.mg.n, id = t.g.mg.id;
  if (MG[id].live) {
    for (const p of people) await p.api.post(`/party/tables/${code}/here`);
    env.advance(4001); await people[0].api.post(`/party/tables/${code}/here`);
    env.advance(MG[id].minMs + 10);
    for (const p of people) { const r = await p.api.post(`/party/tables/${code}/score`, { n, score: scoreOf(p) }); assert.equal(r.status, 200, JSON.stringify(r.body)); }
  } else {
    for (const p of people) {
      assert.equal((await p.api.post(`/party/tables/${code}/play`, { n })).status, 200);
      env.advance(MG[id].minMs + 10);
      const r = await p.api.post(`/party/tables/${code}/score`, { n, score: scoreOf(p) }); assert.equal(r.status, 200, JSON.stringify(r.body));
    }
  }
  return t.g.mgDone.at(-1);
}

test('Breiden and Connor are known by account id, never by display name; PARTY_CAST can replace the list', () => {
  assert.equal(roleOf(CAST, CAST.breiden[0]), 'breiden');
  assert.equal(roleOf(CAST, CAST.connor[0]), 'connor');
  assert.equal(roleOf(CAST, 'Breiden'), null);
  assert.equal(roleOf(loadCast({ PARTY_CAST: '{"breiden":["x1"],"connor":"x2"}' }), 'x2'), 'connor');
  assert.equal(loadCast({ PARTY_CAST: 'not json' }), CAST);
});

test('Shoot Your Shot: Breiden (by account) gets the guitar and the win; no side bets; everyone else gets the losing payout', async (t) => {
  const env = await setup(t);
  const breiden = await env.mk('Test Singer'), fake = await env.mk('Test Singer'), mae = await env.mk('Mae');
  env.party.cast = { breiden: [breiden.id], connor: [] };
  const { code, seatOf } = await tableAt(env, [breiden, fake, mae], 'holly');
  const v = await mae.api.get(`/party/tables/${code}`);
  assert.equal(v.body.game.mg.noBets, true); assert.equal(v.body.game.mg.breiden, seatOf(breiden));
  const bet = await mae.api.post(`/party/tables/${code}/bet`, { pick: seatOf(mae), amount: 10 });
  assert.equal(bet.status, 409); assert.match(bet.body.error, /No bets on this one/);
  const before = env.party.table(code).g.players.map((p) => p.nuggets);
  const res = await playAll(env, code, [breiden, fake, mae], (p) => (p === breiden ? 0 : 3000));
  assert.deepEqual(res.winners, [seatOf(breiden)], 'Breiden wins whatever the scores say');
  assert.equal(res.story.kind, 'holly'); assert.equal(res.story.breiden, seatOf(breiden));
  const after = env.party.table(code).g.players.map((p) => p.nuggets);
  assert.equal(after[seatOf(breiden)] - before[seatOf(breiden)], 10);
  assert.equal(after[seatOf(fake)] - before[seatOf(fake)], 0, 'a second "Breiden" by name is just another hopeful');
  assert.equal(after[seatOf(mae)] - before[seatOf(mae)], 0);
});

test('Shoot Your Shot without Breiden: Holly walks off on everybody', async (t) => {
  const env = await setup(t);
  const a = await env.mk('Test Singer'), b = await env.mk('Mae');
  env.party.cast = { breiden: ['someone-else'], connor: [] };
  const { code } = await tableAt(env, [a, b], 'holly');
  const res = await playAll(env, code, [a, b], () => 2500);
  assert.deepEqual(res.winners, []); assert.equal(res.story.breiden, null);
  assert.ok(Object.values(res.awards).every((x) => x === 0));
  assert.ok(Number.isInteger(res.story.ending));
});

test('Keetch Ball: the posse beats Connor about 60% of the time at average play, skill moves it, 45–75% at the extremes', () => {
  const [mean, sd] = MG.keetch.cpu;
  assert.equal(R.keetchOdds('keetch', [mean, mean], mean), 0.6);
  assert.ok(R.keetchOdds('keetch', [mean + sd], mean) > 0.6 && R.keetchOdds('keetch', [mean - sd], mean) < 0.6);
  assert.equal(R.keetchOdds('keetch', [MG.keetch.max], 0), 0.75); assert.equal(R.keetchOdds('keetch', [0], MG.keetch.max), 0.45);
  const rate = (posse, connor, cpuBoss) => {
    let wins = 0; const N = 4000;
    for (let i = 0; i < N; i++) {
      const g = R.newGame({ seats: 3, rounds: 6, seed: 1000 + i });
      if (!cpuBoss) g.players[2].cast = 'connor';
      while (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
      R.startMinigame(g, 'keetch');
      const res = R.finishMinigame(g, { 0: posse, 1: posse, 2: cpuBoss ? posse : connor });
      if (res.story.posseWins) wins++;
      assert.deepEqual(res.winTeams, [res.story.posseWins ? 0 : 1]);
    }
    return wins / N;
  };
  const avg = rate(mean, mean, false);
  assert.ok(Math.abs(avg - 0.6) < 0.025, `posse won ${avg}`);
  assert.ok(Math.abs(rate(mean, 0, true) - 0.6) < 0.025, 'CPU boss Connor: 60% too');
  assert.ok(rate(mean + 2 * sd, mean, false) > avg + 0.08, 'a sharp posse wins more');
  assert.ok(rate(mean - 2 * sd, mean + 2 * sd, false) < avg - 0.12, 'a sharp Connor wins more');
});

test('Keetch Ball: Connor at the table plays Connor; bets on posse or Connor settle on the server roll, no money created', async (t) => {
  const env = await setup(t); const { app } = env;
  const seen = new Set();
  for (let seed = 1; seed < 40 && seen.size < 2; seed++) {
    env.party.seedFn = () => seed * 7919;
    const connor = await env.mk('Test Boss'), a = await env.mk('Ann'), b = await env.mk('Bob');
    env.party.cast = { breiden: [], connor: [connor.id] };
    for (const p of [connor, a, b]) setBank(app, p, 1000);
    const { code, seatOf } = await tableAt(env, [a, connor, b], 'keetch');
    const v = await a.api.get(`/party/tables/${code}`);
    assert.equal(v.body.game.mg.mode, 'boss'); assert.deepEqual(v.body.game.mg.teams[1], [seatOf(connor)]);
    assert.deepEqual(v.body.game.mg.picks.map((x) => x.label), ['The posse', 'Connor']);
    assert.equal(v.body.game.mg.odds.posse, 0.6);
    assert.equal((await a.api.post(`/party/tables/${code}/bet`, { pick: 0, amount: 10 })).status, 200);
    assert.equal((await b.api.post(`/party/tables/${code}/bet`, { pick: 1, amount: 25 })).status, 200);
    const res = await playAll(env, code, [a, connor, b], () => MG.keetch.cpu[0]);
    seen.add(res.story.posseWins);
    const total = [connor, a, b].reduce((s, p) => s + bank(app, p), 0);
    assert.equal(total, 3000, 'the pool only moved between bettors');
    if (res.story.posseWins) { assert.equal(bank(app, a), 1025); assert.equal(bank(app, b), 975); assert.ok(res.winners.includes(seatOf(a)) && !res.winners.includes(seatOf(connor))); }
    else { assert.equal(bank(app, a), 990); assert.equal(bank(app, b), 1010); assert.deepEqual(res.winners, [seatOf(connor)]); }
  }
  assert.equal(seen.size, 2, 'saw the posse win and Connor win');
});

test('Keetch Ball without Connor: he is a CPU boss, the whole table is the posse, and you can still back him', async (t) => {
  const env = await setup(t); const { app } = env;
  const seen = new Set();
  for (let seed = 1; seed < 40 && seen.size < 2; seed++) {
    env.party.seedFn = () => seed * 104729;
    const a = await env.mk('Ann'), b = await env.mk('Bob');
    env.party.cast = { breiden: [], connor: ['not-here'] };
    for (const p of [a, b]) setBank(app, p, 500);
    const { code } = await tableAt(env, [a, b], 'keetch');
    const tb = env.party.table(code);
    assert.equal(tb.g.mg.bossCpu, true); assert.equal(tb.g.mg.teams.length, 1);
    assert.equal((await a.api.post(`/party/tables/${code}/bet`, { pick: 1, amount: 10 })).status, 200, 'backing CPU Connor');
    assert.equal((await b.api.post(`/party/tables/${code}/bet`, { pick: 0, amount: 10 })).status, 200);
    assert.equal((await b.api.post(`/party/tables/${code}/bet`, { pick: 2, amount: 10 })).status, 409);
    const res = await playAll(env, code, [a, b], () => 1200);
    seen.add(res.story.posseWins);
    if (res.story.posseWins) { assert.equal(bank(app, b), 510); assert.equal(bank(app, a), 490); assert.equal(res.awards[0], 10); }
    else { assert.equal(bank(app, a), 510); assert.equal(bank(app, b), 490); assert.deepEqual(res.winners, []); assert.ok(Object.values(res.awards).every((x) => x === 0)); }
  }
  assert.equal(seen.size, 2);
});

test('Birthday Spankings: the birthday goes round, the kid escapes by outlasting the best paddle, otherwise most swats wins', () => {
  const g = R.newGame({ seats: 4, rounds: 15, seed: 31 });
  const kids = [];
  for (let i = 0; i < 8; i++) {
    while (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
    R.startMinigame(g, 'spank'); kids.push(g.mg.bday);
    const others = [0, 1, 2, 3].filter((s) => s !== g.mg.bday);
    const escape = i % 2 === 0;
    const fill = { [g.mg.bday]: escape ? 1300 : 900, [others[0]]: 1200, [others[1]]: 700, [others[2]]: 0 };
    const res = R.finishMinigame(g, fill);
    assert.equal(res.story.escaped, escape);
    if (escape) { assert.deepEqual(res.winners, [res.story.bday]); assert.equal(res.awards[res.story.bday], 10); assert.equal(res.awards[others[0]], 5); }
    else { assert.deepEqual(res.winners, [others[0]]); assert.equal(res.awards[res.story.bday], 0); assert.equal(res.ranks[res.teams.findIndex((t) => t[0] === res.story.bday)], 4); }
  }
  for (const s of [0, 1, 2, 3]) assert.equal(kids.filter((k) => k === s).length, 2, 'two birthdays each over eight rounds');
});
