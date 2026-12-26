// The leaderboard's game boards (server/gameBoards.js): a row for every player who has played, every stat the server
// keeps for that game, nothing private in the answer, and no row for anyone who never touched the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { gameBoard, bugStats, hasBugActivity, tableNets, earningsOf, GAME_IDS } from '../server/gameBoards.js';
import { NINES } from '../server/foff.js';
import { partyGate } from '../server/party/gate.js';
import { xpFor } from '../server/engine/creatures.js';

const P = (id, extra = {}) => ({ id, name: id.toUpperCase(), bankroll: 100, ...extra });
const zero = { w: 0, l: 0, d: 0, n: 0, pct: null };
const kinds = () => ({ bout: { ...zero }, wild: { ...zero }, raid: { ...zero }, circuit: { ...zero } });
const pen = (extra) => ({ stage: 'creature', species: 'lamprima', name: 'Lamprima', xp: xpFor(5), bornAt: 1, ...extra });

/** The boards' shared context, with only what each test seeds. */
const ctxOf = (players, over = {}) => ({
  service: { store: { players } },
  eligible: (p) => !p.hidden,
  avatars: { info: (p) => ({ kind: 'gen', seed: p.id }) },
  tourney: { champs: { total: (id) => over.cups?.[id] || 0 } },
  tableNets: () => over.nets || {},
  bj: { earnings: (id) => ({ net: over.bjNet?.[id] || 0, partial: !!over.bjPartial?.[id] }), doc: { seatTotals: over.bjTotals || {}, tables: over.bjTables || {} } },
  slots: { doc: { players: over.slots || {} } },
  scum: { doc: { tables: over.scum || {} } },
  elhalo: over.elhalo || null,
  bichos: { doc: { tables: over.bichos || {}, bonus: over.bichosBonus || {} } },
  colonia: { doc: { tables: over.colonia || {} } },
  throwdown: { doc: { records: over.throwdown || {} } },
  party: { doc: { tables: over.party || {} } },
  foff: { doc: { best: over.foffBest || {}, quests: over.foffQuests || {}, by: over.foffBy || {} }, board: () => ({ courses: over.courses || [], aces: [] }) },
  foffAces: () => over.aces || {},
  npcs: { doc: { by: over.npcs || {} } },
  typing: () => over.typing || {},
  valley: { world: { doc: { profiles: over.valley || {} } } },
  pokerBoard: { doc: over.watch || {} },
  barn: {
    bugs: (id) => over.pens?.[id] || [], farmBugs: (id) => over.farm?.[id] || [],
    battleLog: { statsOf: (id) => over.fights?.[id] || { total: { ...zero }, by: kinds() } },
    doc: { graves: over.graves || {}, dex: over.dex || {}, trades: over.trades || [] },
  },
  circuit: { doc: { players: over.circuit || {}, champion: over.champion || null } },
});
const statsOf = (board, id) => board.rows.find((r) => r.id === id)?.stats;

test('every game has a board; nobody who never played gets a row, and hidden players stay off', () => {
  const players = { a: P('a'), b: P('b', { hidden: true }) };
  for (const game of GAME_IDS) {
    const board = gameBoard(game, ctxOf(players));
    assert.equal(board.game, game);
    assert.deepEqual(board.rows, [], game);
  }
  assert.equal(gameBoard('nope', ctxOf(players)), null);
});

test("Hold'em: one pass over the tables, practice counted apart, and the watches name their holders", () => {
  const tables = [
    { econ: true, seats: [{ playerId: 'a', stack: 120 }], ledger: { a: { buyIn: 100, cashOut: 30 } }, hand: { players: [{ playerId: 'a', total: 5 }], blinds: [2] } },
    { econ: false, seats: [], ledger: { a: { buyIn: 0, cashOut: 999 }, b: { buyIn: 0, cashOut: 0 } } },
    { econ: true, seats: [{ playerId: 'b', stack: 0 }], ledger: { b: { buyIn: 50, cashOut: 20 } }, hand: { players: [{ playerId: 'zz', total: 5 }], blinds: [2] } },
  ];
  const nets = tableNets({ store: { allTables: () => tables } });
  assert.deepEqual(nets.a, { net: 57, tables: 1, practice: 1 });
  assert.deepEqual(nets.b, { net: -30, tables: 1, practice: 1 }, 'another seat occupant does not contribute chips');

  const players = { a: P('a', { stats: { handsPlayed: 10, handsWon: 4, biggestPot: 80, chipsWon: 300 }, moneyBy: { guntrad: -5 } }), b: P('b'), c: P('c') };
  const ctx = ctxOf(players, { nets, cups: { a: 2 }, watch: { holder: 'a', since: 7, second: 'zz', last: null } });
  const board = gameBoard('poker', ctx, 'a');
  assert.deepEqual(board.rows.map((r) => r.id), ['a', 'b']);
  assert.equal(board.me, 'a');
  assert.deepEqual(statsOf(board, 'a'), { net: 52, tables: 1, practice: 1, handsPlayed: 10, handsWon: 4, winRate: 0.4, biggestPot: 80, chipsWon: 300, guntrad: -5, cups: 2 });
  assert.deepEqual(statsOf(board, 'b'), { net: -30, tables: 1, practice: 1, handsPlayed: 0, handsWon: 0, winRate: null, biggestPot: 0, chipsWon: 0, guntrad: 0, cups: 0 });
  assert.deepEqual(board.status.holder, { id: 'a', name: 'A', avatar: { kind: 'gen', seed: 'a' }, net: 52, handsWon: 4 });
  assert.equal(board.status.since, 7);
  assert.equal(board.status.second, null, 'a watch holder who is not on the board is vacant');
});

test('the Money board earnings: every source, the same numbers the game boards show', () => {
  const ctx = { bj: { earnings: () => ({ net: 60, partial: false }) }, slots: { doc: { players: { a: { life: { won: 30.5, wagered: 50 } } } } }, tableNets: () => ({ a: { net: 25 } }) };
  const { earnings, blackjackPartial } = earningsOf({ id: 'a', mining: { earned: 200.25 }, invest: { realized: -12.5 }, moneyBy: { guntrad: -2, 'bj-tip': -5, 'barn-win': 10, elhalo: 5, fawn: 500 } }, ctx);
  assert.deepEqual(earnings, { mining: 200.25, poker: 23, blackjack: 55, slots: -19.5, investing: -12.5, bugs: 10, games: 5, gifts: 500, total: 761.25 });
  assert.equal(blackjackPartial, false);
});

test('blackjack, slots and SCUM: seat totals, lifetime figures and tips', () => {
  const players = { a: P('a', { moneyBy: { 'bj-tip': -5 } }), b: P('b'), c: P('c', { moneyBy: { scum: 12 } }), d: P('d') };
  const ctx = ctxOf(players, {
    bjNet: { a: 25 }, bjPartial: { d: true },
    bjTotals: { a: { tables: 1, rounds: 2, wagered: 40, won: 50, lost: 10, bj: 1, biggest: 30 } },
    bjTables: {
      T1: { seats: [{ id: 'a', stats: { rounds: 2, wagered: 40, won: 60, lost: 10, bj: 0, biggest: 45 } }, { id: 'bot', bot: true, stats: { rounds: 9 } }] },
      T2: { seats: [{ id: 'a', stats: { rounds: 1, wagered: 20, won: 20, lost: 10, bj: 0, biggest: 20 } }] },
    },
    slots: { b: { life: { spins: 5, wagered: 100, won: 130, biggest: 40 } } },
    scum: { S1: { seats: [{ id: 'c', stats: { rounds: 4, king: 2, scum: 1, skips: 1, skipped: 3 } }] } },
  });
  assert.deepEqual(statsOf(gameBoard('blackjack', ctx), 'a'), { net: 20, tips: -5, partial: false, tables: 3, rounds: 5, wagered: 100, won: 130, lost: 30, bj: 1, biggest: 45 });
  assert.deepEqual(gameBoard('blackjack', ctx).rows.map((r) => r.id), ['a'], 'a flag like "partial" never puts a row on a board');
  assert.deepEqual(statsOf(gameBoard('slots', ctx), 'b'), { net: 30, spins: 5, wagered: 100, won: 130, biggest: 40 });
  assert.deepEqual(statsOf(gameBoard('scum', ctx), 'c'), { net: 12, tables: 1, rounds: 4, king: 2, scum: 1, skips: 1, skipped: 3 });
});

test('El Halo, Bichos, Colonia, Throwdown and GFR Party', () => {
  const records = { a: { wave: 6, byDiff: { normal: 6, heroico: 0 } }, b: { wave: 6, byDiff: { normal: 3, heroico: 6 } }, c: { wave: 9, byDiff: { normal: 9, heroico: 0 } } };
  const elhalo = {
    bestRecordOf: (id) => records[id] || { wave: 0, byDiff: { normal: 0, heroico: 0 } },
    todayWavesOf: (id) => (id === 'a' ? [3, 6] : []),
    leaderboard: (rows, limit) => rows.filter((r) => r.stats.wave > 0).sort((x, y) => y.stats.wave - x.stats.wave || y.stats.heroic - x.stats.heroic).slice(0, limit).map((r) => ({ id: r.id, wave: r.stats.wave })),
  };
  const players = { a: P('a', { moneyBy: { elhalo: 40 } }), b: P('b'), c: P('c') };
  const ctx = ctxOf(players, {
    elhalo,
    bichos: { B1: { mode: 'friends', status: 'over', seats: [{ id: 'a' }, { id: 'bichobot-0', bot: true }], result: { winner: 0 } }, B2: { mode: 'tutorial', status: 'over', seats: [{ id: 'a' }], result: { winner: 0 } } },
    bichosBonus: { a: { tutorial: { at: 1 }, firstWin: { at: 2 } }, b: { tutorial: { at: 1, skipped: true } } },
    colonia: { C1: { status: 'over', seats: [{ id: 'b' }, { id: 'colonibot-0', bot: true }], result: { winner: 1 } } },
    throwdown: { c: { w: 3, l: 1, kos: 5, falls: 2, best: 61 } },
    party: { P1: { status: 'done', seats: [{ id: 'a' }, { id: 'b' }], g: {
      result: { standings: [{ seat: 0, buckles: 2, nuggets: 9, place: 1 }, { seat: 1, buckles: 1, nuggets: 4, place: 2 }] },
      players: [{ stats: { peak: 14, mgWins: 2, events: 1, reds: 2, blues: 3, moved: 20, bought: 2 } }, { stats: { peak: 8, mgWins: 0, events: 2, reds: 1, blues: 1, moved: 18, bought: 1 } }] } } },
  });
  const halo = gameBoard('elhalo', ctx);
  assert.deepEqual(halo.rows.map((r) => r.id), ['c', 'b', 'a']);
  assert.deepEqual(statsOf(halo, 'a'), { wave: 6, normal: 6, heroic: 0, today: 2, cash: 40 });
  assert.deepEqual(halo.status.leaders.map((l) => [l.id, l.wave]), [['c', 9], ['b', 6], ['a', 6]]);
  assert.deepEqual(statsOf(gameBoard('bichos', ctx), 'a'), { matches: 1, wins: 1, winRate: 1, tutorial: 'done', firstWin: 1, cash: 0 });
  assert.deepEqual(statsOf(gameBoard('bichos', ctx), 'b'), { matches: 0, wins: 0, winRate: null, tutorial: 'skipped', firstWin: 0, cash: 0 });
  assert.deepEqual(statsOf(gameBoard('colonia', ctx), 'b'), { games: 1, wins: 0, winRate: 0, cash: 0 });
  assert.deepEqual(statsOf(gameBoard('throwdown', ctx), 'c'), { matches: 4, wins: 3, losses: 1, winRate: 0.75, kos: 5, falls: 2, best: 61 });
  assert.deepEqual(statsOf(gameBoard('party', ctx), 'a'), { games: 1, wins: 1, podiums: 1, mgWins: 2, buckles: 2, peak: 14, events: 1, reds: 2, blues: 3, moved: 20, bought: 2, winRate: 1, net: 0 });
  assert.deepEqual(statsOf(gameBoard('party', ctx), 'b'), { games: 1, wins: 0, podiums: 1, mgWins: 0, buckles: 1, peak: 8, events: 2, reds: 1, blues: 1, moved: 18, bought: 1, winRate: 0, net: 0 });
});

test("Foff's party, Risk bets and the Acid Mines", () => {
  const players = {
    a: P('a', { moneyBy: { foff: 2000 } }),
    b: P('b', { conquest: { bets: { x: { state: 'won', terms: { stakeCents: 1000, grossCents: 2500 } }, y: { state: 'lost', terms: { stakeCents: 500 } }, z: { state: 'accepted', terms: { stakeCents: 200 } }, v: { state: 'rejected', terms: { stakeCents: 300 } } } }, moneyBy: { risk_stake: -15, risk_win: 25, risk_refund: 3 } }),
    c: P('c', { mining: { shifts: 4, earned: 100, best: 40, jackpots: 1, totalMs: 600000, timedShifts: 2, training: { trips: 3 } }, moneyBy: { pvp: -20 } }),
  };
  const ctx = ctxOf(players, {
    foffBest: { a: { 1: { strokes: 34, at: 5 }, 2: { strokes: 31, at: 6 } } }, aces: { a: 2 }, foffQuests: { a: { van: 1, banya: 2 } }, foffBy: { a: { at: 3 } },
    courses: [{ matchId: 1, course: NINES[0].course, nine: NINES[0].nine, record: { id: 'a', name: 'A', avatar: null, strokes: 34, at: 5 } }],
    npcs: { c: { smokes: 3, npc: { 'old-timer': { talks: 2, knockdowns: 1 }, other: { talks: 1 } } } },
    typing: { c: { wpm: 71.5, passes: 2 } },
    valley: { c: { book: ['x', 'y'], tagged: ['x'], samples: [0], reports: [1, 2], cards: ['c'], areas: [0, 1] } },
  });
  const foff = gameBoard('foff', ctx);
  assert.deepEqual(statsOf(foff, 'a'), { nines: 2, best: 31, course: NINES.find((n) => n.id === 2).course, aces: 2, quests: 2, medal: 1, cash: 2000 });
  assert.deepEqual(foff.status.courses, [{ matchId: 1, course: NINES[0].course, nine: NINES[0].nine, record: { id: 'a', name: 'A', avatar: null, strokes: 34, at: 5 } }]);
  assert.deepEqual(statsOf(gameBoard('risk', ctx), 'b'), { bets: 4, won: 1, lost: 1, open: 1, void: 1, staked: 17, returned: 25, net: 13 });
  assert.deepEqual(statsOf(gameBoard('mines', ctx), 'c'), { shifts: 4, earned: 100, best: 40, jackpots: 1, avg: 25, ms: 600000, timed: 2, training: 3, pvp: -20, smokes: 3, knockdowns: 1, talks: 3, wpm: 71.5, passes: 2, book: 2, tagged: 1, samples: 1, reports: 2, cards: 1, areas: 2 });
});

test('bug stats: every barn number, the strongest kept bug, and no XP', () => {
  const players = { a: P('a', { moneyBy: { 'barn-win': 100, 'barn-stake': -50, 'barn-bounty': 40, 'barn-trade': 5, circuit: 75, pvp: -30 } }), z: P('z') };
  const ctx = ctxOf(players, {
    pens: { a: [pen({ xp: xpFor(4), record: { w: 2, l: 1, d: 0 }, gym: { sessions: 3 } }), pen({ xp: xpFor(7), bornAt: 2, record: { w: 5, l: 2, d: 1 }, gym: { sessions: 1 } }), { stage: 'egg', bornAt: 3 }] },
    farm: { a: [pen({ xp: xpFor(9), bornAt: 4 })] },
    fights: { a: { total: { w: 3, l: 1, d: 0, n: 4, pct: 0.75 }, by: { ...kinds(), bout: { w: 3, l: 1, d: 0, n: 4, pct: 0.75 } } } },
    graves: { a: [{ name: 'x' }] }, dex: { a: { lamprima: 1, pyrops: 1 } },
    trades: [{ from: 'a', to: 'b', status: 'accepted' }, { from: 'b', to: 'a', status: 'open' }, { from: 'b', to: 'c', status: 'declined' }],
    circuit: { a: { done: { salad: 1, crouton: 2 }, ribbons: { 1: 5 }, cards: { boss1: 6 }, tolls: {} } },
  });
  const s = bugStats(players.a, ctx);
  assert.deepEqual(s.total, { w: 3, l: 1, d: 0, n: 4, pct: 0.75 });
  assert.equal(s.by.bout.n, 4); assert.equal(s.by.wild.n, 0);
  assert.equal(s.level, 7, 'the strongest bug kept in the barn; a farmed bug cannot hold the title');
  assert.deepEqual(s.bug.record, { w: 5, l: 2, d: 1 });
  assert.ok(s.bug.name && s.bug.speciesName);
  assert.equal('xp' in s.bug, false, 'XP stays private');
  assert.deepEqual([s.bugs, s.eggs, s.graves, s.dex, s.gym, s.trades, s.stops, s.ribbons, s.cards, s.champion], [3, 1, 1, 2, 4, 1, 2, 1, 1, false]);
  assert.deepEqual([s.net, s.bouts, s.bounties, s.tradeNet, s.circuitNet, s.pvpNet], [140, 50, 40, 5, 75, -30]);
  assert.equal(hasBugActivity(s), true);
  assert.equal(hasBugActivity(bugStats(players.z, ctx)), false, 'nothing bug-shaped: no row');
});

test('HTTP: every board answers, an unknown game is 404, and nothing private rides along', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-games-'));
  const running = createApp({ dataDir, env: { BJ_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, marketSources: {}, snapshots: false });
  const server = await new Promise((resolve) => { const s = running.app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { running.shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base), { service, elhalo } = running;
  const me = (await anon.post('/players', { name: 'Board Walker' })).body;
  const ace = service.createPlayer('Ace'), ghost = service.createPlayer('Ghost');
  const table = service.createTable(service.getPlayer(ace.id), { name: 'Thursday night', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, maxPlayers: 3 } });
  service.getTable(table.code).seats[0].stack = 125;
  service.getPlayer(ace.id).stats = { handsPlayed: 8, handsWon: 3, biggestPot: 60, chipsWon: 200 };
  service.pokerBoard.update();
  elhalo.claimWave(ace.id, 9, 'normal'); elhalo.claimWave(me.id, 6, 'heroico'); elhalo.claimWave(ghost.id, 99, 'heroico');
  service.getPlayer(ghost.id).hidden = true;
  running.bj.doc.earnings[me.id] = 12;

  for (const game of GAME_IDS) {
    if (game === 'party') { assert.equal((await anon.get('/games/party')).status, 404, 'a signed-out visitor never hears of the party'); continue; }
    const { status, body } = await anon.get(`/games/${game}`);
    assert.equal(status, 200, game); assert.equal(body.game, game); assert.equal(body.me, null);
  }
  assert.equal((await anon.get('/games/nope')).status, 404);
  const signedIn = client(base, me.token);
  assert.equal((await signedIn.get('/games/party')).status, 200, 'a signed-in player gets the party board');
  const poker = (await signedIn.get('/games/poker')).body;
  assert.equal(poker.me, me.id);
  assert.deepEqual(poker.rows.map((r) => [r.name, r.stats.net, r.stats.handsWon]), [['Ace', 25, 3]]);
  assert.equal(poker.status.holder.id, ace.id, 'the Roly Polyex holder is named on the board');
  const halo = (await anon.get('/games/elhalo')).body;
  assert.deepEqual(halo.rows.map((r) => [r.name, r.stats.wave, r.stats.heroic]), [['Ace', 9, 0], ['Board Walker', 6, 6]]);
  assert.deepEqual(halo.status.leaders.map((r) => r.name), ['Ace', 'Board Walker'], 'hidden players stay off every board');
  const blackjack = (await anon.get('/games/blackjack')).body;
  assert.deepEqual(blackjack.rows.map((r) => [r.name, r.stats.net]), [['Board Walker', 12]]);
  const text = JSON.stringify([poker, halo, blackjack, (await anon.get('/games/mines')).body, (await anon.get('/leaderboard')).body]);
  for (const secret of [table.code, 'Thursday night', 'txns', 'Escrow', 'tokenHash', '"xp"', 'conquest']) assert.ok(!text.includes(secret), secret);
});

test('THE GFR Party board is a 404 for anyone the party gate turns away', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-party-board-'));
  const running = createApp({ dataDir, env: { BJ_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_ALLOWLIST: 'placeholder' }, marketSources: {}, snapshots: false });
  const server = await new Promise((resolve) => { const s = running.app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { running.shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const tester = (await anon.post('/players', { name: 'Party Tester' })).body, stranger = (await anon.post('/players', { name: 'Stranger' })).body;
  running.service.partyOk.can = partyGate({ PARTY_ALLOWLIST: tester.id }).can; // ids are random per run: swap the live gate's list
  assert.equal((await client(base, tester.token).get('/games/party')).status, 200, 'the allowlist gets the party board');
  assert.equal((await client(base, stranger.token).get('/games/party')).status, 404, 'a stranger gets the same 404 as a made-up game');
  assert.equal((await anon.get('/games/party')).status, 404, 'so does a signed-out visitor');
  assert.equal((await client(base, stranger.token).get('/games/poker')).status, 200, 'every other board is untouched');
});
