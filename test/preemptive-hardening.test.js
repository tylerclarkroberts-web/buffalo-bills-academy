import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { normalizeSettings } from '../server/engine/game.js';
import { PokerStatus } from '../server/pokerStatus.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { xpFor } from '../server/engine/creatures.js';
import { eggSpot } from '../server/engine/maze.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { placeMoriaDoor } from '../server/engine/moria-door.js';
import { pathBetween } from '../client/src/mines/bugGuide.js';
import { MAX_RATED_PAIR_BOUTS_PER_DAY } from '../server/barn.js';
import { Colonia, MIN_RESIGN_TURNS, WIN_CASH } from '../server/colonia/index.js';
import { TourneyChamps, HEADSUP_CUP_COOLDOWN_MS } from '../server/tourneyChamps.js';
import { findAnomalies } from '../server/admin/report.js';

async function bootApp(t, opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hardening-'));
  const clock = { now: Date.UTC(2026, 11, 20, 18, 0, 0) };
  const built = createApp({
    dataDir,
    now: () => clock.now,
    devLogin: true,
    env: { MINE_TRAINING: '0', BARN_INCUBATE_MS: '1', COLONIA_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', ...(opts.env || {}) },
    ...(opts.appOpts || {}),
  });
  const server = await new Promise((r) => { const s = built.app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(async () => {
    clearInterval(built.bj?.timer);
    built.shutdown();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = (cookie = '') => async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
  };
  const anon = client();
  const devLogin = async (name) => {
    const r = await anon('POST', '/auth/dev', { name, email: `${name.toLowerCase()}@example.test` });
    assert.equal(r.status, 200);
    return { id: r.body.id, api: client(r.headers.get('set-cookie').split(';')[0]) };
  };
  const register = async (username, password = 'salsa on the porch 99') => {
    const r = await anon('POST', '/auth/register', { username, password, name: username });
    return { status: r.status, id: r.body?.id, body: r.body, api: r.headers.get('set-cookie') ? client(r.headers.get('set-cookie').split(';')[0]) : null };
  };
  return { ...built, clock, anon, devLogin, register, dataDir };
}

test('PokerStatus blocks heads-up and 3-player ring chip ping-pong and clamps Holdem buyIn', (t) => {
  assert.equal(normalizeSettings({ buyIn: 100_000 }).buyIn, 100_000);
  assert.throws(() => normalizeSettings({ buyIn: 100_001 }), /Buy-in/);
  assert.throws(() => normalizeSettings({ bigBlind: 60_000, buyIn: 100_000 }), /Big blind/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-ps-pingpong-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.UTC(2026, 11, 20, 18, 0, 0) };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const ps = new PokerStatus({ store, accounts, now: () => clock.now });

  // Heads-up ping-pong: Alice wins $4,000, then Bob wins $4,000 back, repeated 10x
  ps.recordHandOutcome({ tableCode: 'HU1', handNumber: 1, pot: 8000, deltas: { a: 4000, b: -4000 } });
  ps.recordHandOutcome({ tableCode: 'HU1', handNumber: 2, pot: 8000, deltas: { a: -4000, b: 4000 } });
  assert.equal(ps.status('a').progress, 4000);
  assert.equal(ps.status('b').progress, 0, 'winning back chips you just lost to the same opponent mints 0 progress');
  for (let i = 0; i < 10; i++) {
    ps.recordHandOutcome({ tableCode: 'HU1', handNumber: 3 + i * 2, pot: 8000, deltas: { a: 4000, b: -4000 } });
    ps.recordHandOutcome({ tableCode: 'HU1', handNumber: 4 + i * 2, pot: 8000, deltas: { a: -4000, b: 4000 } });
  }
  assert.equal(ps.status('a').progress, 4000, 'ping-pong never advances beyond true high-water profit');
  assert.equal(ps.status('a').level, 1);
  assert.equal(ps.status('b').progress, 0);

  // 3-player ring cycling: X -> Y -> Z -> X
  for (let i = 0; i < 6; i++) {
    ps.recordHandOutcome({ tableCode: 'RING', handNumber: i * 3 + 1, pot: 6000, deltas: { x: -3000, y: 3000 } });
    ps.recordHandOutcome({ tableCode: 'RING', handNumber: i * 3 + 2, pot: 6000, deltas: { y: -3000, z: 3000 } });
    ps.recordHandOutcome({ tableCode: 'RING', handNumber: i * 3 + 3, pot: 6000, deltas: { z: -3000, x: 3000 } });
  }
  assert.equal(ps.status('x').progress, 0, 'ring cycling never mints net global profit');
  assert.equal(ps.status('y').progress, 3000, 'only the first genuine net peak counts');
  assert.equal(ps.status('z').progress, 3000);
});

test('password greenhorn Sybil gate blocks p2p outflows until 24h + 3 mine shifts and limits /auth/register', async (t) => {
  const { service, clock, register, devLogin } = await bootApp(t);
  const vet = await devLogin('Veteran');
  const syb1 = await register('sybil_one');
  assert.equal(syb1.status, 200);
  const syb2 = await register('sybil_two');
  assert.equal(syb2.status, 200);
  const syb3 = await register('sybil_three');
  assert.equal(syb3.status, 200);
  const syb4 = await register('sybil_four');
  assert.equal(syb4.status, 429, 'default register limit is 3/hr per IP');

  // Give both players bugs for trade & bout checks
  service.barn.adopt(vet.id, { wildId: 'wv1', battleId: 'bv1', species: 'pyrops', level: 5 });
  service.barn.adopt(syb1.id, { wildId: 'ws1', battleId: 'bs1', species: 'pyrops', level: 5 });
  const vetBugId = service.barn.bugs(vet.id)[0].bornAt;
  const sybBugId = service.barn.bugs(syb1.id)[0].bornAt;

  // Cash bug trade blocked, $0 swap allowed
  const cashTrade = await syb1.api('POST', '/api/barn/trades', { to: vet.id, want: [vetBugId], money: 200 });
  assert.equal(cashTrade.status, 403);
  const freeTrade = await syb1.api('POST', '/api/barn/trades', { to: vet.id, give: [sybBugId], want: [vetBugId], money: 0 });
  assert.equal(freeTrade.status, 200, JSON.stringify(freeTrade.body));

  // Staked Barn bout blocked, $0 bout allowed
  const stakedBout = await syb1.api('POST', '/api/barn/bouts', { bug: sybBugId, stake: 50 });
  assert.equal(stakedBout.status, 403);
  const freeBout = await syb1.api('POST', '/api/barn/bouts', { bug: sybBugId, stake: 0 });
  assert.equal(freeBout.status, 200, JSON.stringify(freeBout.body));

  // Player-banked BJ & BJ tip blocked; Guntrad BJ allowed
  const pBj = await syb1.api('POST', '/api/bj/tables', { name: 'Alt BJ', settings: { house: 'player', buyIn: 100 } });
  assert.equal(pBj.status, 403);
  const gBj = await syb1.api('POST', '/api/bj/tables', { name: 'Guntrad BJ', settings: { house: 'guntrad', buyIn: 100 } });
  assert.equal(gBj.status, 200, JSON.stringify(gBj.body));
  const vet2 = await devLogin('VetGuest');
  const vetBj = await vet.api('POST', '/api/bj/tables', { name: 'Vet House', settings: { house: 'player', buyIn: 100, houseBank: 500 } });
  assert.equal(vetBj.status, 200);
  const setHouse = await vet.api('POST', `/api/bj/tables/${vetBj.body.code}/house`, { playerId: vet.id });
  assert.equal(setHouse.status, 200, JSON.stringify(setHouse.body));
  const vetJoin = await vet2.api('POST', `/api/bj/tables/${vetBj.body.code}/join`, { ack: true });
  assert.equal(vetJoin.status, 200, JSON.stringify(vetJoin.body));
  const vetStart = await vet.api('POST', `/api/bj/tables/${vetBj.body.code}/start`, {});
  assert.equal(vetStart.status, 200, JSON.stringify(vetStart.body));
  assert.equal((await syb1.api('POST', `/api/bj/tables/${vetBj.body.code}/join`, { ack: true })).status, 403);
  assert.equal((await syb1.api('POST', `/api/bj/tables/${vetBj.body.code}/tip`, { amount: 25, id: 'tip1' })).status, 403);

  // Money GFR Party blocked; free/no-bet GFR Party allowed
  assert.equal((await syb1.api('POST', '/api/party/tables', { name: 'Money Party', buyIn: 100, bets: true })).status, 403);
  assert.equal((await syb1.api('POST', '/api/party/tables', { name: 'Free Party', buyIn: 0, bets: false })).status, 200);

  // Hold'em > $100 blocked; first $100 allowed; second $100 blocked
  assert.equal((await syb1.api('POST', '/api/tables', { name: 'High', settings: { buyIn: 500, smallBlind: 5, bigBlind: 10 } })).status, 403);
  const t100 = await syb1.api('POST', '/api/tables', { name: 'Small 1', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2 } });
  assert.equal(t100.status, 200, JSON.stringify(t100.body));
  const t100b = await syb1.api('POST', '/api/tables', { name: 'Small 2', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2 } });
  assert.equal(t100b.status, 403, 'cannot dump multiple $100 buy-ins while greenhorn');

  // Graduate syb1: 24h + 3 finished shifts -> cash trade now allowed!
  const sp = service.store.players[syb1.id];
  sp.mining = { ...(sp.mining || {}), shifts: 3 };
  clock.now += 25 * 3600e3;
  const graduated = await syb1.api('POST', '/api/barn/trades', { to: vet.id, want: [vetBugId], money: 50 });
  assert.equal(graduated.status, 200, JSON.stringify(graduated.body));
});

test('Moria & Egg endpoints reject lobby/elevator spoofing and require reaching the door or egg', async (t) => {
  const { service, clock, devLogin } = await bootApp(t, { appOpts: { vein: () => ({ veinMs: 60000, cells: 7 }), scareInt: (n) => n - 1 } });
  const u = await devLogin('Explorer');
  service.barn.forceEgg = true;
  const start = await u.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  const shift = service.mines.doc.active[u.id];
  const maze = shiftMaze(shift);
  const door = placeMoriaDoor(maze);
  assert.ok(door, 'maze has a Doors of Durin spot');

  // Without entering Moria, all Moria mutating routes fail with 409
  assert.equal((await u.api('POST', '/api/mines/moria/bug-found')).status, 409);
  assert.equal((await u.api('POST', '/api/mines/moria/bug-taken', { shiftId: shift.id })).status, 409);
  // Trying to claim moria:true from the elevator is ignored by pvp/tick
  await u.api('POST', '/api/mines/pvp/tick', { rulesVersion: 2, shiftId: shift.id, x: maze.start.x, y: maze.start.y, yaw: 0, moria: true });
  assert.equal(service.pvp.enteredMoriaDoor(u.id, shift.id), false);
  assert.equal((await u.api('POST', '/api/mines/moria/bug-found')).status, 409);

  // Egg cannot be picked up from the elevator
  assert.equal((await u.api('POST', '/api/mines/egg', { shiftId: shift.id })).status, 409);

  // Walk to the Doors of Durin via real pvp/tick steps -> moria:true is now accepted
  const toDoor = pathBetween(maze.grid, maze.start.x, maze.start.y, door.x, door.y);
  for (const [sx, sy] of toDoor) {
    clock.now += 1000;
    await u.api('POST', '/api/mines/pvp/tick', { rulesVersion: 2, shiftId: shift.id, x: sx, y: sy, yaw: 0 });
  }
  clock.now += 1000;
  const moriaTick = await u.api('POST', '/api/mines/pvp/tick', { rulesVersion: 2, shiftId: shift.id, x: door.x, y: door.y, yaw: 0, moria: true });
  assert.equal(service.pvp.enteredMoriaDoor(u.id, shift.id), true, JSON.stringify({ door, start: maze.start, toDoorLen: toDoor.length, pr: service.pvp.presence.get(u.id), tickStatus: moriaTick.status, tickSnap: moriaTick.body?.snap }));
  assert.equal((await u.api('POST', '/api/mines/moria/bug-found')).status, 200);
  assert.equal((await u.api('POST', '/api/mines/moria/mythril')).status, 200);

  // Egg succeeds once standing near eggSpot
  const spot = eggSpot(maze, shift.seed);
  service.pvp.presence.set(u.id, { shiftId: shift.id, key: `${shift.seed}:${shift.cells}:${shift.tier || 0}`, x: spot.x, y: spot.y, yaw: 0, at: clock.now, startedAt: shift.startedAt, seen: new Map(), notice: null });
  assert.equal((await u.api('POST', '/api/mines/egg', { shiftId: shift.id })).status, 200);
});

test('Barn bout early forfeit grants 0 XP / no W-L even with stake, and 6th pair bout/day is exhibition', async (t) => {
  const { service, clock, devLogin } = await bootApp(t);
  const a = await devLogin('BoutA');
  const b = await devLogin('BoutB');
  service.barn.adopt(a.id, { wildId: 'ba1', battleId: 'bba1', species: 'pyrops', level: 5 });
  service.barn.adopt(b.id, { wildId: 'bb1', battleId: 'bbb1', species: 'pyrops', level: 5 });
  const aBug = service.barn.bugs(a.id)[0].bornAt;
  const bBug = service.barn.bugs(b.id)[0].bornAt;

  // Staked turn-0 forfeit: cash settles, XP = 0, no battleLog record
  const b0 = service.store.players[a.id].bankroll;
  await a.api('POST', '/api/barn/bouts', { bug: aBug, stake: 10 });
  const openId = service.store.players[a.id].barnBouts.open.id;
  const joined = await b.api('POST', `/api/barn/bouts/${openId}/join`, { bug: bBug });
  assert.equal(joined.status, 200, JSON.stringify(joined.body));
  const fightId = joined.body.live;
  const ff = await b.api('POST', `/api/barn/fight/${fightId}/forfeit`, {});
  assert.equal(ff.status, 200, JSON.stringify(ff.body));
  assert.ok(service.store.players[a.id].bankroll > b0, 'stake still settled');
  assert.equal(service.store.players[a.id].barnBouts.lastBout.xpEarned, 0, 'early forfeit awards 0 XP even when staked');
  assert.equal(service.barn.battleLog.doc.byPlayer?.[a.id]?.length || 0, 0, 'early forfeit excluded from battleLog');

  // Direct settle test: 5 rated bouts count, 6th bout in same Denver day is unrated (0 XP, no battleLog)
  const makeFight = (id, winner = 0) => ({
    id, kind: 'barn', format: 'bout', over: { winner, reason: null, watched: [true, true] },
    S: { rounds: [{ by: 0, hp: [100, 70] }, { by: 1, hp: [80, 70] }, { by: 0, hp: [80, 0] }], maxHp: [100, 100], startHp: [100, 100], hp: [80, 0], side: [{}, {}] },
    lineOf: () => 0.5,
  });
  const mkEnt = (id, bornAt) => ({ id, bornAt, fighter: { name: 'Bug', species: 'pyrops', level: 5 } });
  const loggedBefore = Object.values(service.barn.battleLog.doc.entries || {}).length;
  for (let i = 1; i <= MAX_RATED_PAIR_BOUTS_PER_DAY; i++) {
    service.barn.settle(makeFight(`rated-${i}`), [mkEnt(a.id, aBug), mkEnt(b.id, bBug)], [5, 5], `s${i}`);
    assert.ok(service.store.players[a.id].barnBouts.lastBout.xpEarned > 0, `bout ${i} awards XP`);
  }
  service.barn.settle(makeFight('unrated-6'), [mkEnt(a.id, aBug), mkEnt(b.id, bBug)], [5, 5], 's6');
  assert.equal(service.store.players[a.id].barnBouts.lastBout.xpEarned, 0, '6th bout between same pair awards 0 XP');
  assert.equal(Object.values(service.barn.battleLog.doc.entries || {}).length, loggedBefore + MAX_RATED_PAIR_BOUTS_PER_DAY);
  clock.now += 26 * 3600e3;
  service.barn.settle(makeFight('nextday-1'), [mkEnt(a.id, aBug), mkEnt(b.id, bBug)], [5, 5], 's7');
  assert.ok(service.store.players[a.id].barnBouts.lastBout.xpEarned > 0, 'pair cap resets next Denver day');
});

test('Colonia early walk-off pays $0/0 XP and repeat friend cash wins vs same foe are capped', () => {
  const clock = { now: Date.UTC(2026, 11, 20, 18, 0, 0) };
  const store = { players: { a: { id: 'a', name: 'A', bankroll: 0, txns: [] }, b: { id: 'b', name: 'B', bankroll: 0, txns: [] } }, loadDoc: () => ({ tables: {} }), saveDoc() {} };
  const accounts = { change: (p, amt, type, note) => { p.bankroll += amt; p.txns.push({ amount: amt, type, note }); return p.bankroll; } };
  const col = new Colonia({ store, accounts, now: () => clock.now, tickMs: 0 });

  // Early resignation on turn 1 pays nothing
  const early = { code: 'EARLY', status: 'over', state: { turn: MIN_RESIGN_TURNS - 1 }, seats: [{ id: 'a', name: 'A', played: true }, { id: 'b', name: 'B', played: true, left: true }], result: { winner: 0 } };
  col.prepareWinCash(early);
  assert.equal(early.result.cashPending, undefined, 'early resignation pays no cash');

  // Legitimate conquest win vs B pays $600 once; second win vs B same day is capped
  const w1 = { code: 'WIN1', status: 'over', state: { turn: 4 }, seats: [{ id: 'a', name: 'A', played: true }, { id: 'b', name: 'B', played: true }], result: { winner: 0 } };
  col.doc.tables.WIN1 = w1;
  col.prepareWinCash(w1);
  col.settlePendingCash(w1);
  assert.equal(store.players.a.bankroll, WIN_CASH.friends);

  const w2 = { code: 'WIN2', status: 'over', state: { turn: 4 }, seats: [{ id: 'a', name: 'A', played: true }, { id: 'b', name: 'B', played: true }], result: { winner: 0 } };
  col.doc.tables.WIN2 = w2;
  col.prepareWinCash(w2);
  assert.equal(w2.result.cashPending, undefined);
  assert.equal(w2.result.cash.capped, true);
  assert.equal(store.players.a.bankroll, WIN_CASH.friends);
});

test('TourneyChamps cools down 1v1 heads-up sweeps against the same victim while keeping multi-victim sweeps', () => {
  const clock = { now: Date.UTC(2026, 11, 20, 18, 0, 0) };
  const store = { players: { a: { id: 'a', name: 'A' }, b: { id: 'b', name: 'B' }, c: { id: 'c', name: 'C' } }, loadDoc: () => ({ wins: [], tally: {}, last: {} }), saveDoc() {} };
  const champs = new TourneyChamps({ store, now: () => clock.now });
  const hu = (id, at) => ({
    code: 'TC1', tourney: 'cellar', seats: [{ playerId: 'a', stack: 200 }, { playerId: 'b', stack: 0 }],
    sweep: { id, at, winner: { seat: 0, playerId: 'a', name: 'A' }, victims: [{ seat: 1, playerId: 'b', name: 'B' }] },
  });
  assert.ok(champs.record(hu('s1', clock.now)));
  assert.equal(champs.record(hu('s2', clock.now + 60e3)), null, 'repeat 1v1 sweep within cooldown ignored');
  assert.equal(champs.total('a'), 1);

  const multi = {
    code: 'TC2', tourney: 'cellar', seats: [{ playerId: 'a', stack: 300 }, { playerId: 'b', stack: 0 }, { playerId: 'c', stack: 0 }],
    sweep: { id: 'm1', at: clock.now + 60e3, winner: { seat: 0, playerId: 'a', name: 'A' }, victims: [{ seat: 1, playerId: 'b', name: 'B' }, { seat: 2, playerId: 'c', name: 'C' }] },
  };
  assert.ok(champs.record(multi), 'multi-victim sweep still counts');
  clock.now += HEADSUP_CUP_COOLDOWN_MS + 1000;
  assert.ok(champs.record(hu('s3', clock.now)), 'after cooldown, 1v1 sweep counts again');
  assert.equal(champs.total('a'), 3);
});

test('admin report flags p2p-inflow and poker-status-surge anomalies', () => {
  const now = Date.UTC(2026, 11, 20, 18, 0, 0);
  const anomalies = findAnomalies({
    players: [{ id: 'p1', name: 'Sus', bankroll: 20000, txns: [], stats: {} }],
    rows: [],
    ledger: [
      { p: 'p1', amt: 1500, type: 'barn-trade', note: 'Bug trade', t: now - 1000, source: 'bugs', sub: 'trade' },
      { p: 'p1', amt: 1200, type: 'barn-win', note: 'Bout win', t: now - 900, source: 'bugs', sub: 'bout' },
      { p: 'p1', amt: 10000, type: 'poker-status-plinko', note: 'Poker Status Level 2 Plinko', t: now - 800, source: 'poker', sub: 'status' },
    ],
    access: { players: {} },
    bj: {},
    bjSeat: {},
    docs: {},
    nameOf: () => 'Sus',
    minesRows: [],
    geo: () => null,
    now,
  });
  assert.ok(anomalies.some((a) => a.kind === 'p2p-inflow' && a.sev === 'high'));
  assert.ok(anomalies.some((a) => a.kind === 'poker-status-surge' && a.sev === 'high'));
});
