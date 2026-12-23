import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { RareHands, rareHandsOfTable, tierOf } from '../server/rareHands.js';

// The Rare Hand leaderboard (server/rareHands.js): full houses and better that won a showdown.

const P = { ann: 'p-ann', bo: 'p-bo', cy: 'p-cy', di: 'p-di' };
function players() {
  const mk = (id, name) => [id, { id, name, kind: 'google', google: { email: `${name}@example.com` }, bankroll: 1000, stats: { handsPlayed: 1, handsWon: 1, biggestPot: 0, chipsWon: 0 }, createdAt: 1 }];
  return Object.fromEntries([mk(P.ann, 'Ann'), mk(P.bo, 'Bo'), mk(P.cy, 'Cy'), mk(P.di, 'Di Lee')]);
}
let seq = 0;
const line = (hand, text, frame) => ({ t: 1_700_000_000_000 + (++seq) * 1000, hand, seq, text, ...(frame ? { frame } : {}) });

/** A table whose log is plain text lines, as a slimmed closed table keeps it. */
function textTable(code, hands, extra = {}) {
  const log = [];
  for (const [n, lines] of hands) { log.push(line(n, `--- Hand #${n} --- Ann has the button`)); for (const l of lines) log.push(line(n, l)); }
  return { id: code, code, name: `Table ${code}`, hostId: P.ann, settings: { buyIn: 200 }, status: 'closed', createdAt: 1, version: 1, seats: [], buttonSeat: 0,
    handNumber: hands.length, hand: null, lastHand: null, ledger: { [P.ann]: { name: 'Ann', buyIn: 200, cashOut: 0 }, [P.bo]: { name: 'Bo', buyIn: 200, cashOut: 0 }, [P.cy]: { name: 'Cy', buyIn: 200, cashOut: 0 }, [P.di]: { name: 'Di Lee', buyIn: 200, cashOut: 0 } },
    log, econ: true, visibility: 'public', ...extra };
}

function fixtureDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-rare-'));
  fs.mkdirSync(path.join(dir, 'tables'));
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify(players()));
  return dir;
}
function writeTable(dir, t) { fs.writeFileSync(path.join(dir, 'tables', `${t.code}.json`), JSON.stringify(t)); }

const FULL_HOUSE = [
  'Flop: Ts 5s Jh', 'Turn: Ts 5s Jh Td', 'River: Ts 5s Jh Td Qc',
  'Main pot (3150): Ann wins 3150 with Full House, Queens full of Tens',
  'Uncalled bet returned to Ann: 1850',
  'Ann shows Qh Qs (Full House, Queens full of Tens)',
  'Bo shows Js 9s (Two Pair, Jacks and Tens)',
  'Pot pushed',
];

test('tierOf knows the four rare tiers and nothing lower', () => {
  assert.equal(tierOf('Royal Flush'), 'royal');
  assert.equal(tierOf('Straight Flush, Jack high'), 'straightFlush');
  assert.equal(tierOf('Four of a Kind, Aces'), 'quads');
  assert.equal(tierOf('Full House, Kings full of Nines'), 'fullHouse');
  assert.equal(tierOf('Flush, Queen high'), null);
  assert.equal(tierOf('Straight, Jack high'), null);
  assert.equal(tierOf(null), null);
});

test('a full house from plain log text: pot without the uncalled bet, cards, the five that made it, and who it beat', () => {
  const t = textTable('TEXTA', [[7, FULL_HOUSE]]);
  const recs = rareHandsOfTable(t);
  assert.equal(recs.length, 1);
  const r = recs[0];
  assert.equal(r.playerId, P.ann);
  assert.equal(r.tier, 'fullHouse');
  assert.equal(r.handName, 'Full House, Queens full of Tens');
  assert.equal(r.pot, 3150);
  assert.equal(r.won, 3150);
  assert.deepEqual(r.cards, ['Qh', 'Qs']);
  assert.deepEqual([...r.best].sort(), ['Qc', 'Qh', 'Qs', 'Td', 'Ts']);
  assert.deepEqual(r.board, ['Ts', '5s', 'Jh', 'Td', 'Qc']);
  assert.deepEqual(r.beat.map((b) => [b.name, b.hand, b.playerId]), [['Bo', 'Two Pair, Jacks and Tens', P.bo]]);
});

test('royal flush, straight flush and quads are detected; a flush winner is not rare', () => {
  const t = textTable('TIERS', [
    [1, ['River: Ah Kh 2c 7d 3s', 'Main pot (100): Ann wins 100 with Royal Flush', 'Ann shows Qh Jh (Royal Flush)', 'Bo shows 2h 2d (Three of a Kind, Twos)', 'Pot pushed']],
    [2, ['River: 7h 9h Th 8h Ks', 'Main pot (1284): Bo wins 1284 with Straight Flush, Jack high', 'Side pot 1 (142): Bo wins 142 with Straight Flush, Jack high', 'Cy shows Qd Ac (High Card, Ace)', 'Bo shows Jh 2d (Straight Flush, Jack high)', 'Ann shows 9c Jc (Straight, Jack high)', 'Pot pushed']],
    [3, ['River: 3s Qs 3h 3c 3d', 'Main pot (160): Cy wins 160 with Four of a Kind, Threes', 'Bo shows 7s Kc (Four of a Kind, Threes)', 'Cy shows Ad 5c (Four of a Kind, Threes)', 'Pot pushed']],
    [4, ['River: 2h 5h 9h Jh 3c', 'Main pot (50): Ann wins 50 with Flush, Jack high', 'Ann shows Ah Kh (Flush, Ace high)', 'Bo shows 3d 4d (High Card, Nine)', 'Pot pushed']],
  ]);
  const recs = rareHandsOfTable(t).sort((a, b) => a.hand - b.hand);
  assert.deepEqual(recs.map((r) => [r.hand, r.name, r.tier, r.pot]), [[1, 'Ann', 'royal', 100], [2, 'Bo', 'straightFlush', 1426], [3, 'Cy', 'quads', 160]]);
  assert.deepEqual(recs[1].beat.map((b) => b.name).sort(), ['Ann', 'Cy']);
  assert.equal(recs[1].won, 1426, 'main pot plus side pot');
});

test('split pots: each winner is recorded with their share, the other winner is tied, not beaten', () => {
  const t = textTable('SPLIT', [[3, [
    'River: Ts 9s Th Jh 9c', 'Main pot (840): Ann wins 420 with Full House, Tens full of Nines; Bo wins 420 with Full House, Tens full of Nines',
    'Bo shows Td 7c (Full House, Tens full of Nines)', 'Cy shows Qd 9d (Full House, Nines full of Tens)', 'Ann shows 3d Tc (Full House, Tens full of Nines)', 'Pot pushed',
  ]]]);
  const recs = rareHandsOfTable(t);
  assert.equal(recs.length, 2);
  for (const r of recs) {
    assert.equal(r.split, true);
    assert.equal(r.pot, 840);
    assert.equal(r.won, 420);
    assert.deepEqual(r.beat.map((b) => [b.name, b.hand]), [['Cy', 'Full House, Nines full of Tens']]);
  }
  assert.deepEqual(recs.find((r) => r.name === 'Ann').tied.map((b) => b.name), ['Bo']);
});

test('multi-way showdowns list every beaten opponent; a side-pot winner who lost the main pot is marked', () => {
  const t = textTable('MULTI', [[9, [
    'River: Ks 2d Kh Kc Jh', 'Main pot (37): Ann wins 37 with Full House, Kings full of Eights', 'Side pot 1 (62): Bo wins 62 with Two Pair, Kings and Jacks',
    'Ann shows 8d 8s (Full House, Kings full of Eights)', 'Bo shows Th Jh (Two Pair, Kings and Jacks)', 'Di Lee shows 7c Ad (Three of a Kind, Kings)', 'Pot pushed',
  ]]]);
  const [r] = rareHandsOfTable(t);
  assert.equal(r.pot, 37);
  assert.deepEqual(r.beat.map((b) => [b.name, b.hand, !!b.wonSidePot]), [['Bo', 'Two Pair, Kings and Jacks', true], ['Di Lee', 'Three of a Kind, Kings', false]]);
  assert.equal(r.beat[1].playerId, P.di, 'names with spaces map to their player');
});

test('opponents who mucked leave no beaten hand, and the record says nobody showed', () => {
  const t = textTable('MUCK', [[4, ['River: 6d 6c 9c 6s 7d', 'Main pot (397): Ann wins 397 with Full House, Sixes full of Sevens', 'Ann shows 7h 5c (Full House, Sixes full of Sevens)', 'Pot pushed']]]);
  const [r] = rareHandsOfTable(t);
  assert.deepEqual(r.beat, []);
  assert.deepEqual(r.tied, []);
});

test('a rare hand that lost the showdown is not recorded, and bot practice tables never count', () => {
  const lost = textTable('LOST', [[2, ['Main pot (90): Bo wins 90 with Four of a Kind, Kings', 'Ann shows Qh Qs (Full House, Queens full of Kings)', 'Bo shows Kd Ks (Four of a Kind, Kings)', 'Pot pushed']]]);
  assert.deepEqual(rareHandsOfTable(lost).map((r) => r.name), ['Bo']);
  const bots = textTable('BOTS', [[7, FULL_HOUSE]], { bots: { count: 2 } });
  assert.deepEqual(rareHandsOfTable(bots), []);
  const folded = textTable('FOLD', [[3, ['Ann wins 40 (everyone else folded)', 'Ann shows Qh Qs from hand #3 (didn\'t have to)']]]);
  assert.deepEqual(rareHandsOfTable(folded), [], 'no showdown, no rare hand');
});

test('replay frames recover a hand whose pot line rolled out of the log, with player ids', () => {
  const t = textTable('FRAME', [[12, []]]);
  t.log = [
    line(12, 'Joe? shows Jd 5s (Full House, Jacks full of Threes)'.replace('Joe?', 'Ann')),
    line(12, 'Bo shows Qd Qh (Two Pair, Queens and Jacks)'),
    line(12, 'Pot pushed', { lastHand: { number: 12, board: ['Jh', '4c', 'Jc', '3h', '3s'], endedAt: 1_700_000_100_000,
      winners: [{ seat: 2, playerId: P.ann, name: 'Ann', amount: 775, hand: 'Full House, Jacks full of Threes' }],
      shown: { 1: { playerId: P.bo, name: 'Bo', cards: ['Qd', 'Qh'], hand: 'Two Pair, Queens and Jacks' }, 2: { playerId: P.ann, name: 'Ann', cards: ['Jd', '5s'], hand: 'Full House, Jacks full of Threes' } } } }),
  ];
  const [r] = rareHandsOfTable(t);
  assert.equal(r.id, `FRAME:12:${P.ann}`);
  assert.equal(r.pot, 775);
  assert.equal(r.at, 1_700_000_100_000);
  assert.deepEqual(r.beat.map((b) => [b.name, b.playerId]), [['Bo', P.bo]]);
  assert.equal(r.evidence, 'frame');
});

test('backfill at boot from saved tables, rare-hands.json keeps records after the table log is gone, across restarts', () => {
  const dir = fixtureDir();
  writeTable(dir, textTable('BACKA', [[7, FULL_HOUSE]]));
  writeTable(dir, textTable('BACKB', [[3, ['Main pot (160): Cy wins 160 with Four of a Kind, Threes', 'Bo shows 7s Kc (Four of a Kind, Threes)', 'Cy shows Ad 5c (Four of a Kind, Threes)', 'Pot pushed']]]));
  let store = new Store(dir);
  let rh = new RareHands({ store });
  let b = rh.board();
  assert.equal(b.totals.hands, 2);
  assert.deepEqual(b.leaderboard.map((r) => [r.name, r.count]), [['Cy', 1], ['Ann', 1]], 'same count: the better tier ranks first');
  assert.ok(fs.existsSync(path.join(dir, 'rare-hands.json')));

  // The tables lose their history (log rolled over / slimmed / table removed).
  for (const f of fs.readdirSync(path.join(dir, 'tables'))) fs.unlinkSync(path.join(dir, 'tables', f));
  store = new Store(dir);
  rh = new RareHands({ store });
  b = rh.board();
  assert.equal(b.totals.hands, 2, 'records survive the tables losing their logs');
  assert.equal(b.hands.find((h) => h.player.name === 'Ann').beat[0].name, 'Bo');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('counts per player and per tier, biggest pot and total pots; unknown players are left off', () => {
  const dir = fixtureDir();
  writeTable(dir, textTable('COUNTA', [[7, FULL_HOUSE], [8, ['Main pot (100): Ann wins 100 with Four of a Kind, Aces', 'Ann shows Ah Ad (Four of a Kind, Aces)', 'Bo shows 2c 3c (High Card, Queen)', 'Pot pushed']]]));
  writeTable(dir, textTable('COUNTB', [[1, ['Main pot (200): Ghost wins 200 with Full House, Aces full of Kings', 'Ghost shows Ac Ks (Full House, Aces full of Kings)', 'Bo shows 2c 3c (High Card, Queen)', 'Pot pushed']]]));
  const rh = new RareHands({ store: new Store(dir), eligible: (p) => !!(p.google || p.login) });
  const b = rh.board();
  assert.deepEqual(b.leaderboard.map((r) => r.name), ['Ann'], 'a winner with no account on file is not listed');
  const ann = b.leaderboard[0];
  assert.equal(ann.count, 2);
  assert.deepEqual(ann.tiers, { royal: 0, straightFlush: 0, quads: 1, fullHouse: 1 });
  assert.equal(ann.biggest, 3150);
  assert.equal(ann.totalWon, 3250);
  assert.deepEqual(b.totals.tiers, { royal: 0, straightFlush: 0, quads: 1, fullHouse: 1 });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('GET /api/poker/rare-hands is open, and a new rare hand is recorded when its table changes', async (t) => {
  const dir = fixtureDir();
  writeTable(dir, textTable('APIA', [[7, FULL_HOUSE]]));
  const { app, service, shutdown } = createApp({ dataDir: dir, devLogin: true, env: {} });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  t.after(() => { server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + server.address().port;
  let d = await (await fetch(base + '/api/poker/rare-hands')).json();
  assert.equal(d.totals.hands, 1);
  assert.equal(d.hands[0].player.name, 'Ann');
  assert.equal(d.tiers.quads, 'Four of a Kind');

  const live = service.store.getTable('APIA');
  const draft = structuredClone(live); {
    draft.log.push(line(9, 'Main pot (500): Bo wins 500 with Four of a Kind, Kings'), line(9, 'Bo shows Kd Ks (Four of a Kind, Kings)'), line(9, 'Ann shows 2c 3c (High Card, King)'), line(9, 'Pot pushed'));
  }
  service.store.saveTable(draft);
  service.onTableChanged(draft, null);
  assert.ok(live);
  d = await (await fetch(base + '/api/poker/rare-hands')).json();
  assert.equal(d.totals.hands, 2);
  assert.deepEqual(d.leaderboard.map((r) => r.name).sort(), ['Ann', 'Bo']);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'rare-hands.json'), 'utf8'));
  assert.equal(Object.keys(saved.hands).length, 2);
});
