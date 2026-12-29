import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOLD_REGRET_LIVE,
  FOLD_REGRET_CUTSCENE_POT,
  FOLD_REGRET_SCENE,
  evaluateFoldRegret,
  showdownContestedPot,
} from '../server/foldRegret.js';
import { BIG_POT_DOLLARS } from '../server/bigHand.js';
import * as G from '../server/engine/game.js';
import { regretWatched, markRegretWatched } from '../client/src/table/bighand/watched.js';
import { makeTable } from './helpers.js';

function makeShowdown(overrides = {}) {
  return {
    number: 7,
    kind: 'showdown',
    endedAt: 1700000000000,
    board: ['Ks', 'Kh', '9d', '4c', '2s'],
    reveals: [
      { seat: 0, playerId: 'p0', name: 'Alice', cards: ['As', 'Qs'], hand: 'Pair of Kings', best: ['Ks', 'Kh', 'As', 'Qs', '9d'] },
      { seat: 1, playerId: 'p1', name: 'Bob', cards: ['9c', '8c'], hand: 'Two Pair, Kings and Nines', best: ['Ks', 'Kh', '9d', '9c', '8c'] },
    ],
    pots: [
      { label: 'Main pot', amount: 1200, uncalled: false, winners: [{ seat: 1, amount: 1200 }] },
    ],
    ...overrides,
  };
}

test('constants: FOLD_REGRET_LIVE defaults true and cutscene threshold matches BIG_POT_DOLLARS', () => {
  assert.equal(FOLD_REGRET_LIVE, true);
  assert.equal(FOLD_REGRET_CUTSCENE_POT, BIG_POT_DOLLARS);
  assert.equal(FOLD_REGRET_SCENE.id, 'bookshelf-regret');
  assert.ok(FOLD_REGRET_SCENE.ms >= 8000);
});

test('evaluateFoldRegret: triggers win when folded hand beats all shown hands on a 5-card showdown', () => {
  const sd = makeShowdown();
  const r = evaluateFoldRegret({ showdown: sd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(r);
  assert.equal(r.outcome, 'win');
  assert.equal(r.pot, 1200);
  assert.equal(r.cutscene, true);
  assert.equal(r.handName, 'Full House, Kings full of Fours');
  assert.equal(r.bestCards.length, 5);
  assert.deepEqual(r.foldedCards, ['Kd', '4d']);
  assert.deepEqual(r.bestShown.names, ['Bob']);
  assert.match(r.why, /Full House beats Two Pair/);
});

test('evaluateFoldRegret: triggers split (lighter treatment, no cutscene) when folded hand ties best shown hand', () => {
  const tieSd = makeShowdown({
    board: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'],
    reveals: [
      { seat: 0, playerId: 'p0', name: 'Alice', cards: ['2c', '3d'], hand: 'Royal Flush' },
      { seat: 1, playerId: 'p1', name: 'Bob', cards: ['4c', '5d'], hand: 'Royal Flush' },
    ],
    pots: [{ label: 'Main pot', amount: 3000, uncalled: false, winners: [{ seat: 0, amount: 1500 }, { seat: 1, amount: 1500 }] }],
  });
  const r = evaluateFoldRegret({ showdown: tieSd, foldedCards: ['6c', '7d'], playerId: 'p2', live: true });
  assert.ok(r);
  assert.equal(r.outcome, 'split');
  assert.equal(r.splitWays, 3);
  assert.equal(r.splitEstimate, 1000);
  assert.equal(r.cutscene, false, 'splits never trigger the 3D cutscene');
});

test('evaluateFoldRegret: returns null when folded hand would have lost', () => {
  const sd = makeShowdown();
  const r = evaluateFoldRegret({ showdown: sd, foldedCards: ['3h', '7c'], playerId: 'p2', live: true });
  assert.equal(r, null);
});

test('evaluateFoldRegret: fairness guards — never triggers without real showdown, 5 board cards, or with mucked/voluntary reveals', () => {
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown({ kind: 'fold' }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown({ board: ['Ks', 'Kh', '9d', '4c'] }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown({ reveals: [makeShowdown().reveals[0]] }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  const volSd = makeShowdown();
  volSd.reveals[0].voluntary = true;
  assert.equal(evaluateFoldRegret({ showdown: volSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown(), foldedCards: ['As', 'Qs'], playerId: 'p0', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown(), foldedCards: ['Kd', '4d'], playerId: 'p2', live: false }), null);
});

test('evaluateFoldRegret: threshold logic and uncalled bet exclusion', () => {
  const smallSd = makeShowdown({
    pots: [
      { label: 'Main pot', amount: FOLD_REGRET_CUTSCENE_POT - 1, uncalled: false, winners: [{ seat: 1, amount: FOLD_REGRET_CUTSCENE_POT - 1 }] },
      { label: 'Uncalled bet', amount: 500, uncalled: true, winners: [{ seat: 1, amount: 500 }] },
    ],
  });
  assert.equal(showdownContestedPot(smallSd), FOLD_REGRET_CUTSCENE_POT - 1);
  const smallR = evaluateFoldRegret({ showdown: smallSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(smallR);
  assert.equal(smallR.pot, FOLD_REGRET_CUTSCENE_POT - 1);
  assert.equal(smallR.cutscene, false);

  const exactSd = makeShowdown({
    pots: [{ label: 'Main pot', amount: FOLD_REGRET_CUTSCENE_POT, uncalled: false, winners: [{ seat: 1, amount: FOLD_REGRET_CUTSCENE_POT }] }],
  });
  const exactR = evaluateFoldRegret({ showdown: exactSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(exactR);
  assert.equal(exactR.cutscene, true);
});

test('regretWatched / markRegretWatched tracks seen state per hand and table', () => {
  const mem = new Map();
  const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const r = { handNumber: 12, endedAt: 99999 };
  assert.equal(regretWatched('ABC', r, store), false);
  markRegretWatched('ABC', r, store);
  assert.equal(regretWatched('ABC', r, store), true);
  assert.equal(regretWatched('ABC', { handNumber: 13, endedAt: 99999 }, store), false);
});

test('engine integration: private to folder only, ignores other folders mucked cards, zero money or timing changes', () => {
  const { t, players, ctx } = makeTable(['Alice', 'Bob', 'Charlie', 'Dana'], {
    smallBlind: 10, bigBlind: 20, buyIn: 2000, turnSeconds: 30, nextHandDelaySeconds: 5,
  }, 1700000000000);
  ctx.bigHandsOpen = false;

  G.startGame(t, players[0].id, ctx);
  assert.ok(t.hand);
  const h = t.hand;
  const seatById = {};
  h.players.forEach((p, i) => { if (p) seatById[p.playerId] = i; });

  // Craft exact hands + board (burn, Ks, Kh, 9d, burn, 4c, burn, 2s; popped from end of h.deck):
  // Alice (p0): As Qs -> Pair of Kings
  // Bob (p1): 9c 8c -> Two Pair, Kings and Nines (wins showdown)
  // Charlie (p2): Kd 4d -> Full House, Kings full of Fours (folds!)
  // Dana (p3): Kc 9s -> Full House, Kings full of Nines (also folds!)
  h.players[seatById.p0].hole = ['As', 'Qs'];
  h.players[seatById.p1].hole = ['9c', '8c'];
  h.players[seatById.p2].hole = ['Kd', '4d'];
  h.players[seatById.p3].hole = ['Kc', '9s'];
  h.deck = ['3c', '5c', '2s', '6c', '4c', '7c', '9d', 'Kh', 'Ks', '8h'];

  const totalChipsBefore = t.seats.filter(Boolean).reduce((s, x) => s + x.stack, 0) +
    h.players.filter(Boolean).reduce((s, p) => s + p.total, 0);

  let guard = 0;
  while (t.hand && guard++ < 40) {
    const curSeat = t.hand.toAct;
    const pid = t.seats[curSeat].playerId;
    if (pid === 'p2' || pid === 'p3') {
      G.act(t, pid, { type: 'fold' }, ctx);
    } else {
      const p = t.hand.players[curSeat];
      const need = t.hand.currentBet - p.bet;
      if (need > 0) G.act(t, pid, { type: 'call' }, ctx);
      else G.act(t, pid, { type: 'check' }, ctx);
    }
    ctx.now += 1000;
  }

  assert.equal(t.hand, null, 'hand should have finished');
  assert.equal(t.lastShowdown?.kind, 'showdown');
  assert.deepEqual(t.lastShowdown.board, ['Ks', 'Kh', '9d', '4c', '2s']);

  const stacksSnapshot = t.seats.filter(Boolean).map((s) => [s.playerId, s.stack]);
  const nextHandAtBefore = t.nextHandAt;

  const vAlice = G.viewFor(t, 'p0', ctx.now);
  const vBob = G.viewFor(t, 'p1', ctx.now);
  const vCharlie = G.viewFor(t, 'p2', ctx.now);
  const vDana = G.viewFor(t, 'p3', ctx.now);
  const vSpectator = G.viewFor(t, 'spectator', ctx.now);

  assert.equal(vAlice.me.foldRegret, null);
  assert.equal(vBob.me.foldRegret, null);
  assert.equal(vSpectator.me.foldRegret, null);

  assert.ok(vCharlie.me.foldRegret, 'Charlie should see their own foldRegret');
  assert.equal(vCharlie.me.foldRegret.outcome, 'win');
  assert.equal(vCharlie.me.foldRegret.handName, 'Full House, Kings full of Fours');
  assert.deepEqual(vCharlie.me.foldRegret.foldedCards, ['Kd', '4d']);
  assert.equal(vCharlie.me.foldRegret.cutscene, false, 'small pot below $1,000 -> overlay only');
  assert.ok(!JSON.stringify(vCharlie).includes('9s'), 'Dana mucked card 9s must never appear in Charlie view');

  assert.ok(vDana.me.foldRegret, 'Dana should see their own foldRegret');
  assert.equal(vDana.me.foldRegret.outcome, 'win');
  assert.equal(vDana.me.foldRegret.handName, 'Full House, Kings full of Nines');
  assert.deepEqual(vDana.me.foldRegret.foldedCards, ['Kc', '9s']);
  assert.ok(!JSON.stringify(vDana).includes('4d'), 'Charlie mucked card 4d must never appear in Dana view');

  // Fold-ended hand never triggers foldRegret for anyone
  const { t: tFold, players: pFold, ctx: ctxFold } = makeTable(['Alice', 'Bob', 'Charlie'], { smallBlind: 10, bigBlind: 20, buyIn: 2000 }, 1700000000000);
  G.startGame(tFold, pFold[0].id, ctxFold);
  let fg = 0;
  while (tFold.hand && fg++ < 10) {
    const pid = tFold.seats[tFold.hand.toAct].playerId;
    G.act(tFold, pid, { type: 'fold' }, ctxFold);
  }
  assert.equal(tFold.lastShowdown?.kind, 'fold');
  for (const p of pFold) assert.equal(G.viewFor(tFold, p.id, ctxFold.now).me.foldRegret, null);

  // Stacks, total chips, and nextHandAt are completely untouched
  assert.deepEqual(t.seats.filter(Boolean).map((s) => [s.playerId, s.stack]), stacksSnapshot);
  assert.equal(t.seats.filter(Boolean).reduce((s, x) => s + x.stack, 0), totalChipsBefore);
  assert.equal(t.nextHandAt, nextHandAtBefore);
});
