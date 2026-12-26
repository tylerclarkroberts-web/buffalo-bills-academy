// Anti-bot and exploit hardening: blackjack dealing and pacing, mine movement and shift caps, the Foreman, circuit
// rematches and the API's write pacing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Blackjack, GUNTRAD_PACE_MS, GUNTRAD_ACTION_MS } from '../server/blackjack/index.js';
import { freshDeck, GUNTRAD_RULES, VEGAS_RULES } from '../server/blackjack/rules.js';
import { cleanSettings } from '../server/blackjack/table.js';
import { mainEdge, guntradProblems, MAIN_FLOOR } from '../server/blackjack/edge.js';
import { simulate, mulberry } from '../server/blackjack/sim.js';
import { Barn } from '../server/barn.js';
import { Mines, MAX_SHIFTS_PER_DAY } from '../server/mines.js';
import { Pvp, PVP } from '../server/pvp.js';
import { Shop } from '../server/shop.js';
import { makeMaze, FIRST_POOL_STEPS } from '../server/engine/maze.js';
import { Foreman, makeProblem, numberWord, ASIDES, WRONG_COOLDOWN_MS } from '../server/foreman.js';
import { Circuit, REMATCH_COOLDOWN_MS } from '../server/circuit.js';
import { xpFor } from '../server/engine/creatures.js';
import { pacer, API_PACE } from '../server/apiPace.js';
import { createApp } from '../server/app.js';

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-harden-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// ---------------- blackjack ----------------
// the engine deals with deck.pop(): player, dealer up, player, dealer hole, then hits
const rig = (p1, up, p2, hole, extra = []) => {
  const used = new Set([p1, up, p2, hole, ...extra]);
  return [...freshDeck().filter((c) => !used.has(c)), ...extra.slice().reverse(), hole, p2, up, p1];
};
function casino(t, opts = {}, dir = tmp(t)) {
  const f = { dir, now: 1_800_000_000_000 };
  const store = new Store(dir);
  store.players.a ||= { id: 'a', name: 'Ann', bankroll: 5000, txns: [] };
  store.players.h ||= { id: 'h', name: 'House', bankroll: 5000, txns: [] };
  const accounts = new Accounts({ store, now: () => f.now });
  const r = mulberry(5);
  f.store = store; f.a = store.players.a;
  f.bj = new Blackjack({ store, accounts, getPlayer: (id) => store.players[id], now: () => f.now, tickMs: 0, rng: (n) => Math.floor(r() * n), ...opts });
  f.open = (settings = {}) => {
    const house = settings.house === 'me';
    const v = f.bj.create(house ? store.players.h : f.a, { settings: { buyIn: 500, minBet: 5, bots: 0, ...settings } });
    if (house) f.bj.join(f.a, v.code, true);
    f.bj.start(house ? store.players.h : f.a, v.code);
    return f.bj.table(v.code);
  };
  return f;
}

for (const house of ['guntrad', 'me']) {
  for (const [up, hole] of [['Th', 'Ac'], ['Ac', 'Th']]) {
    test(`player blackjack against a dealer blackjack pushes (house ${house}, dealer shows ${up})`, (t) => {
      const f = casino(t); const tb = f.open({ house });
      const seat = tb.seats.findIndex((s) => s?.id === 'a');
      tb.deck = rig('As', up, 'Kd', hole);
      f.bj.bet(f.a, tb.code, { bet: 25 });
      if (up === 'Ac') f.bj.insure(f.a, tb.code, false);
      assert.equal(tb.last.results[0].out, 'push');
      assert.equal(tb.last.results[0].net, 0);
      assert.equal(tb.seats[seat].chips, 500);
    });
  }
}

test('Guntrad hits soft 17 and offers no double after split; player-dealt games keep Vegas rules', (t) => {
  assert.deepEqual([GUNTRAD_RULES.s17, GUNTRAD_RULES.das], [false, false]);
  assert.deepEqual([cleanSettings({ house: 'guntrad' }).rules.s17, cleanSettings({ house: 'guntrad' }).rules.das], [false, false]);
  assert.deepEqual([cleanSettings({ house: 'me' }).rules.s17, cleanSettings({ house: 'me' }).rules.das], [true, true]);
  const f = casino(t); const tb = f.open();
  tb.deck = rig('Th', '6s', '8d', 'Ac', ['2c']); // dealer soft 17, must draw
  f.bj.bet(f.a, tb.code, { bet: 25 });
  f.bj.act(f.a, tb.code, 'stand');
  assert.equal(tb.last.dealerTotal, 19);
  assert.equal(tb.deck.length, 52, 'fresh deck for the next round');
});

test('the default Guntrad game keeps a small house edge; Vegas rules with a fresh deck would not and are refused', () => {
  const edge = mainEdge(GUNTRAD_RULES, true).edge;
  assert.ok(edge >= MAIN_FLOOR && edge <= 0.0025, `edge ${edge}`);
  assert.deepEqual(guntradProblems(cleanSettings({ house: 'guntrad' })), []);
  assert.ok(mainEdge(VEGAS_RULES, true).edge < 0);
  assert.ok(guntradProblems(cleanSettings({ house: 'guntrad', rules: VEGAS_RULES })).length);
});

test('the edge simulator deals rounds again (bots only)', () => {
  const fresh = simulate({ rounds: 200, seed: 3 });
  assert.equal(fresh.shuffles, 200);
  assert.notEqual(fresh.net, 0);
  assert.ok(simulate({ rounds: 200, seed: 3, cut: true }).shuffles < 60);
});

test('Guntrad tables left open under the old rules move to the current ones', (t) => {
  const f = casino(t); const tb = f.open();
  tb.rules = { ...VEGAS_RULES }; f.bj.save();
  const again = casino(t, {}, f.dir);
  assert.deepEqual([again.bj.table(tb.code).rules.s17, again.bj.table(tb.code).rules.das], [false, false]);
});

test('Guntrad paces new rounds and moves per player', (t) => {
  const f = casino(t, { paceMs: GUNTRAD_PACE_MS, actionMs: GUNTRAD_ACTION_MS }); const tb = f.open();
  const slow = (e) => e.status === 429;
  tb.deck = rig('5h', '6c', '6d', '9s', ['2c', 'Th']);
  f.bj.bet(f.a, tb.code, { bet: 5 });
  f.bj.act(f.a, tb.code, 'hit');
  assert.throws(() => f.bj.act(f.a, tb.code, 'stand'), slow);
  f.now += GUNTRAD_ACTION_MS;
  f.bj.act(f.a, tb.code, 'stand');
  assert.throws(() => f.bj.bet(f.a, tb.code, { bet: 5 }), slow);
  f.now += GUNTRAD_PACE_MS - GUNTRAD_ACTION_MS;
  f.bj.bet(f.a, tb.code, { bet: 5 });
});

// ---------------- mines ----------------
function shaft(t) {
  const dir = tmp(t), clock = { now: Date.parse('2026-11-12T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now }), barn = new Barn({ store, accounts, now });
  const shop = new Shop({ store, accounts, barn, now });
  const mines = new Mines({ store, accounts, barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  mines.owned = (id) => shop.doc.inv[id]?.own;
  const pvp = new Pvp({ store, accounts, mines, shop, barn, avatars: null, now, randInt: () => 0 });
  const p = store.players.m = { id: 'm', name: 'Miner', kind: 'password', login: { username: 'm' }, createdAt: clock.now - 30 * 86400e3 };
  accounts.ensure(p); p.mining.shifts = 10;
  return { clock, mines, pvp, p };
}

test('reporting more often never moves a miner faster than running', (t) => {
  const f = shaft(t), s = f.mines.start(f.p, { rulesVersion: 2 });
  const { grid } = makeMaze(s.seed, s.cells, FIRST_POOL_STEPS[s.cells]);
  // tile-by-tile route from the lift, long enough to outrun any banked slack
  const prev = new Map([['1,1', null]]), queue = [[1, 1]]; let end = null;
  while (queue.length) {
    const [x, y] = queue.shift(); end = [x, y];
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      if (grid[y + dy]?.[x + dx] === 0 && !prev.has(k)) { prev.set(k, [x, y]); queue.push([x + dx, y + dy]); }
    }
  }
  const route = []; for (let c = end; c; c = prev.get(c.join(','))) route.unshift(c);
  const steps = route.slice(1).flatMap(([x, y], i) => [0.5, 1].map((k) => ({ x: route[i][0] + (x - route[i][0]) * k, y: route[i][1] + (y - route[i][1]) * k })));
  assert.ok(steps.length > 12);
  const tick = (pos) => f.pvp.tick(f.p, { rulesVersion: 2, shiftId: s.shiftId, yaw: 0, ...pos });
  tick({ x: 1, y: 1, fresh: true });
  let moved = 0; while (moved < steps.length && !tick(steps[moved]).snap) moved++;
  assert.ok(moved * 0.5 <= PVP.slackTiles + 0.01, `${moved} half-tile steps with no time passing`);
  for (; moved < steps.length; moved++) { f.clock.now += 250; assert.equal(tick(steps[moved]).snap, undefined, 'walking is fine'); }
});

test(`a miner gets ${MAX_SHIFTS_PER_DAY} shifts in a rolling day`, (t) => {
  const f = shaft(t);
  assert.equal(MAX_SHIFTS_PER_DAY, 30);
  const spread = (n) => Array.from({ length: n }, (_, i) => f.clock.now - (i + 1) * 40 * 60_000);
  f.p.mining.recentStarts = spread(MAX_SHIFTS_PER_DAY);
  assert.throws(() => f.mines.start(f.p, { rulesVersion: 2 }), (e) => e.status === 429 && /come back tomorrow/.test(e.message));
  f.p.mining.recentStarts = spread(MAX_SHIFTS_PER_DAY - 1);
  assert.ok(f.mines.start(f.p, { rulesVersion: 2 }).shiftId);
});

// ---------------- the Foreman ----------------
const words = new Map(Array.from({ length: 100 }, (_, n) => [numberWord(n), String(n)]));
const undo = (text) => ASIDES.reduce((s, a) => s.replace(`${a} `, ''), text).replace(/[A-Za-z]+(?:-[a-z]+)?/g, (w) => words.get(w.toLowerCase()) ?? w);

test('the Foreman rewords every sum and spells some numbers out without changing what it asks', () => {
  const kinds = new Set(); let spelled = 0, aside = 0;
  for (let i = 0; i < 4000; i++) {
    const p = makeProblem(); kinds.add(p.kind);
    const shown = undo(p.text).match(/\d+/g).map(Number);
    const wanted = p.plain.match(/\d+/g).map(Number);
    for (const n of wanted) assert.ok(shown.includes(n), `${n} missing from "${p.text}" (${p.plain})`);
    assert.ok(!p.text.includes('{'), p.text);
    if (undo(p.text).toLowerCase() !== p.text.toLowerCase()) spelled++;
    if (ASIDES.some((a) => p.text.startsWith(a))) aside++;
  }
  assert.equal(kinds.size, 8);
  assert.ok(spelled > 1000 && aside > 800);
});

test('a wrong answer costs a short breather', (t) => {
  const store = new Store(tmp(t)); let now = 1_800_000_000_000;
  const accounts = new Accounts({ store, now: () => now });
  const p = store.players.a = { id: 'a', name: 'Ann' }; accounts.ensure(p);
  const foreman = new Foreman({ store, accounts, now: () => now });
  const id = foreman.scold('a', 'quit').pending.id;
  const right = () => String(foreman.pending('a').problem.answer);
  assert.equal(foreman.answer(p, id, '999999').correct, false);
  assert.throws(() => foreman.answer(p, id, right()), (e) => e.status === 429);
  now += WRONG_COOLDOWN_MS;
  assert.equal(foreman.answer(p, id, right()).correct, true);
});

// ---------------- circuit ----------------
test('a new rematch waits out the cooldown', (t) => {
  const store = new Store(tmp(t)); let now = 1_800_000_000_000; const clock = () => now;
  const accounts = new Accounts({ store, now: clock });
  const barn = new Barn({ store, accounts, now: clock, incubateMs: 1 });
  const circuit = new Circuit({ store, barn, accounts, now: clock });
  store.players.p = { id: 'p', name: 'P', bankroll: 100 };
  barn.layEgg('p'); now += 5; barn.view('p');
  barn.bugs('p').at(-1).xp = xpFor(10); barn.save();
  circuit.me('p').done = { foff: 1, salad: 1 };
  const rematch = () => circuit.fight('p', 'P', { stop: 'salad', rematch: true });
  rematch();
  now += 10_000; barn.fights.sweep();
  assert.throws(rematch, (e) => e.status === 429 && /Rematch in 20 seconds/.test(e.message));
  now += REMATCH_COOLDOWN_MS - 10_000;
  assert.ok(rematch());
});

// ---------------- API pacing ----------------
test('writes are paced per player; reads are not', () => {
  let now = 0, passed = 0, refused = 0;
  const mw = pacer({ now: () => now });
  const res = { set() {}, status() { return { json() { refused++; } }; } };
  const hit = (method, id = 'a') => mw({ method, player: { id }, ip: 'x' }, res, () => passed++);
  for (let i = 0; i < API_PACE.burst + 5; i++) hit('POST');
  assert.deepEqual([passed, refused], [API_PACE.burst, 5]);
  hit('GET'); hit('POST', 'b');
  assert.equal(passed, API_PACE.burst + 2);
  now += 1000;
  for (let i = 0; i < API_PACE.perSec + 5; i++) hit('POST');
  assert.equal(passed, API_PACE.burst + 2 + API_PACE.perSec);
});

test('the app paces a write flood when pacing is on', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-harden-'));
  const { app, shutdown } = createApp({ dataDir, devLogin: true, env: {}, apiPacing: {} });
  const server = app.listen(0); t.after(() => { shutdown(); server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.address().port}/api/players`;
  const codes = [];
  for (let i = 0; i < API_PACE.burst + 20; i++) codes.push((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status);
  assert.ok(codes.includes(429));
  assert.notEqual(codes[0], 429);
});
