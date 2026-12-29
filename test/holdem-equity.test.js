import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeEquity, equityColor, equityFacts, fastScore7, formatEquity, madeHandName, DEFAULT_TRIALS } from '../server/engine/equity.js';
import { parseRange } from '../server/engine/hand-classes.js';
import { cardInt, score as botScore } from '../server/bots/eval.js';
import { RANKS, SUITS } from '../server/engine/cards.js';

describe('holdem equity', () => {
  it('AA vs KK preflop is ~81.9% (known exact fixture)', () => {
    const r = computeEquity({ hole: ['As', 'Ah'], board: [], opponents: 1, opponentRanges: [parseRange('KK')] });
    assert.ok(r.equity > 0.805 && r.equity < 0.835, `AA vs KK equity ${r.equity}`);
    assert.equal(r.ranged, true);
  });

  it('AKs vs QQ preflop is ~46.0% (known exact fixture)', () => {
    const r = computeEquity({ hole: ['As', 'Ks'], board: [], opponents: 1, opponentRanges: [parseRange('QQ')] });
    assert.ok(r.equity > 0.445 && r.equity < 0.475, `AKs vs QQ equity ${r.equity}`);
    assert.equal(r.ranged, true);
  });

  it('3-way spot: AA vs KK vs QQ is ~66.9% and AA vs 2 random is ~73.4%', () => {
    const ranged3 = computeEquity({
      hole: ['As', 'Ah'],
      board: [],
      opponents: 2,
      opponentRanges: [parseRange('KK'), parseRange('QQ')],
    });
    assert.ok(ranged3.equity > 0.65 && ranged3.equity < 0.69, `AA vs KK vs QQ equity ${ranged3.equity}`);

    const rand3 = computeEquity({ hole: ['As', 'Ah'], board: [], opponents: 2 });
    assert.ok(rand3.equity > 0.72 && rand3.equity < 0.75, `AA vs 2 random equity ${rand3.equity}`);
  });

  it('AA, KK, AKs, and 72o vs one random hand preflop match published equities closely', () => {
    const aa = computeEquity({ hole: ['As', 'Ah'], board: [], opponents: 1 });
    assert.ok(aa.equity > 0.842 && aa.equity < 0.862, `AA equity ${aa.equity}`);
    const kk = computeEquity({ hole: ['Ks', 'Kh'], board: [], opponents: 1 });
    assert.ok(kk.equity > 0.814 && kk.equity < 0.834, `KK equity ${kk.equity}`);
    const aks = computeEquity({ hole: ['As', 'Ks'], board: [], opponents: 1 });
    assert.ok(aks.equity > 0.660 && aks.equity < 0.680, `AKs equity ${aks.equity}`);
    const trash = computeEquity({ hole: ['7c', '2d'], board: [], opponents: 1 });
    assert.ok(trash.equity > 0.336 && trash.equity < 0.356, `72o equity ${trash.equity}`);
  });

  it('a made nut on the river is 100% exact (quad aces, no ties possible)', () => {
    const r = computeEquity({ hole: ['As', 'Ah'], board: ['Ac', 'Ad', 'Kc', '2d', '3s'], opponents: 1 });
    assert.equal(r.exact, true);
    assert.equal(r.equity, 1);
    assert.equal(r.win, 1);
    assert.equal(r.tie, 0);
  });

  it('a nut flush on the river is 100% exact both heads-up and 3-way', () => {
    const one = computeEquity({ hole: ['As', 'Ks'], board: ['2s', '7s', '9s', '4d', 'Jc'], opponents: 1 });
    assert.equal(one.exact, true);
    assert.equal(one.win, 1);
    assert.equal(one.equity, 1);
    const two = computeEquity({ hole: ['As', 'Ks'], board: ['2s', '7s', '9s', '4d', 'Jc'], opponents: 2 });
    assert.equal(two.exact, true);
    assert.equal(two.win, 1);
    assert.equal(two.equity, 1);
  });

  it('exact ties split equity properly on the river (50% HU, 33.3% 3-way)', () => {
    const board = ['As', 'Ks', 'Qs', 'Js', 'Ts']; // royal flush on board
    const hu = computeEquity({ hole: ['7c', '2d'], board, opponents: 1 });
    assert.equal(hu.exact, true);
    assert.equal(hu.win, 0);
    assert.equal(hu.tie, 1);
    assert.equal(hu.equity, 0.5);

    const three = computeEquity({ hole: ['7c', '2d'], board, opponents: 2 });
    assert.equal(three.exact, true);
    assert.equal(three.win, 0);
    assert.equal(three.tie, 1);
    assert.ok(Math.abs(three.equity - 1 / 3) < 1e-12, `3-way split equity ${three.equity}`);
  });

  it('uses exact enumeration for HU river, 3-way river, HU turn, and HU flop', () => {
    const flop = computeEquity({ hole: ['Ah', 'Kh'], board: ['2h', '7h', '9c'], opponents: 1 });
    assert.equal(flop.exact, true);
    assert.equal(flop.trials, 1070190);
    assert.ok(flop.equity > 0.69 && flop.equity < 0.72, `draw equity ${flop.equity}`);

    const turn = computeEquity({ hole: ['Ah', 'Kh'], board: ['2h', '7h', '9c', '3d'], opponents: 1 });
    assert.equal(turn.exact, true);
    assert.equal(turn.trials, 45540);
  });

  it('uncontested (everyone else folded) is 100%', () => {
    const r = computeEquity({ hole: ['7c', '2d'], board: ['As', 'Kd', 'Qh'], opponents: 0 });
    assert.equal(r.exact, true);
    assert.equal(r.equity, 1);
  });

  it('is deterministic with zero jitter even without an explicit seed, and ignores leaked keys', () => {
    const base = { hole: ['As', 'Kd'], board: ['2c', '9h', 'Td'], opponents: 2 };
    const a = computeEquity(base);
    const b = computeEquity(base);
    assert.equal(a.equity, b.equity);
    assert.equal(a.win, b.win);
    assert.equal(a.tie, b.tie);
    assert.equal(a.trials, b.trials);

    const leaked = computeEquity({ ...base, opponentCards: [['Qc', 'Qd']], opponentHoles: [['Qc', 'Qd']], deck: ['Qc'] });
    assert.equal(a.equity, leaked.equity);
    assert.equal(a.win, leaked.win);
  });

  it('fastScore7 matches server/bots/eval.js bit-for-bit across random 7-card hands', () => {
    const full = [];
    for (const s of SUITS) for (const r of RANKS) full.push(cardInt(r + s));
    let seed = 123456;
    const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
    for (let t = 0; t < 2000; t++) {
      const d = full.slice();
      for (let i = 0; i < 7; i++) {
        const j = i + (next() % (52 - i));
        const tmp = d[i]; d[i] = d[j]; d[j] = tmp;
      }
      const fast = fastScore7(d[0], d[1], d[2], d[3], d[4], d[5], d[6]);
      const ref = botScore(d.slice(0, 7), 7);
      assert.equal(fast, ref);
    }
  });

  it('equityFacts only copies this player\'s hole, board, live opponent count, and public action ranges (never opponent cards)', () => {
    const view = {
      me: { seat: 0, playerId: 'me' },
      settings: { bigBlind: 10 },
      hand: { number: 12, street: 'flop', board: ['2c', '3d', '9h'], buttonSeat: 1, sbSeat: 1, bbSeat: 0, pot: 60 },
      seats: [
        { seat: 0, inHand: true, folded: false, cards: ['As', 'Kh'] },
        { seat: 1, inHand: true, folded: false, cards: ['Qc', 'Qd'] },
        { seat: 2, inHand: true, folded: true, cards: ['Jc', 'Jd'] },
        { seat: 3, inHand: false, folded: false, cards: ['Tc', 'Td'] },
      ],
    };
    const facts = equityFacts(view);
    assert.deepEqual(facts, { hole: ['As', 'Kh'], board: ['2c', '3d', '9h'], opponents: 1 });
    const blob = JSON.stringify(facts);
    assert.equal(blob.includes('Qc'), false);
    assert.equal(blob.includes('Qd'), false);
    assert.equal(blob.includes('Jc'), false);
    assert.equal(blob.includes('Td'), false);
    const withLeak = computeEquity({ ...facts, opponentCards: [['Qc', 'Qd']], trials: 1500, seed: 3 });
    const clean = computeEquity({ ...facts, trials: 1500, seed: 3 });
    assert.equal(withLeak.equity, clean.equity);
  });

  it('public betting actions narrow opponent ranges realistically without leaking cards', () => {
    // Bottom pair A4 on Q9427r river: vs random is ~58%, vs 3-barrel shove should drop well below 35%
    const baseView = {
      me: { seat: 0 },
      settings: { bigBlind: 10 },
      hand: { number: 9, street: 'river', board: ['Qs', '9h', '4d', '2c', '7s'], buttonSeat: 1, sbSeat: 1, bbSeat: 0, pot: 640 },
      seats: [
        { seat: 0, inHand: true, folded: false, cards: ['As', '4h'] },
        { seat: 1, inHand: true, folded: false, cards: ['Qd', 'Kd'] }, // smuggled card must be ignored
      ],
      log: [
        { hand: 9, seq: 1, ev: { k: 'act', seat: 1, a: 'raise', amt: 30, to: 30, pot: 40 } },
        { hand: 9, seq: 2, ev: { k: 'act', seat: 0, a: 'call', amt: 20, to: 30, pot: 60 } },
        { hand: 9, seq: 3, ev: { k: 'deal', street: 'flop' } },
        { hand: 9, seq: 4, ev: { k: 'act', seat: 1, a: 'bet', amt: 40, to: 40, pot: 100 } },
        { hand: 9, seq: 5, ev: { k: 'act', seat: 0, a: 'call', amt: 40, to: 40, pot: 140 } },
        { hand: 9, seq: 6, ev: { k: 'deal', street: 'turn' } },
        { hand: 9, seq: 7, ev: { k: 'act', seat: 1, a: 'bet', amt: 100, to: 100, pot: 240 } },
        { hand: 9, seq: 8, ev: { k: 'act', seat: 0, a: 'call', amt: 100, to: 100, pot: 340 } },
        { hand: 9, seq: 9, ev: { k: 'deal', street: 'river' } },
        { hand: 9, seq: 10, ev: { k: 'act', seat: 1, a: 'allin', amt: 300, to: 300, allIn: true, pot: 640 } },
      ],
    };

    const facts = equityFacts(baseView);
    assert.equal(JSON.stringify(facts).includes('Qd'), false);
    assert.equal(JSON.stringify(facts).includes('Kd'), false);
    const ranged = computeEquity(facts);
    const unranged = computeEquity({ hole: facts.hole, board: facts.board, opponents: facts.opponents });

    assert.equal(ranged.exact, true);
    assert.equal(ranged.ranged, true);
    assert.ok(unranged.equity > 0.55, `unranged bottom pair ${unranged.equity}`);
    assert.ok(ranged.equity < 0.30 && ranged.equity > 0.08, `ranged bottom pair vs 3-barrel ${ranged.equity}`);

    // Changing smuggled opponent cards must produce identical output
    const altView = structuredClone(baseView);
    altView.seats[1].cards = ['3c', '5c'];
    assert.equal(computeEquity(equityFacts(altView)).equity, ranged.equity);
  });

  it('hides after a fold, with no hole cards, or at showdown', () => {
    const base = {
      me: { seat: 0 },
      hand: { street: 'turn', board: ['2c', '3d', '9h', 'As'] },
      seats: [{ seat: 0, inHand: true, folded: false, cards: ['Kd', 'Kh'] }, { seat: 1, inHand: true, folded: false }],
    };
    assert.ok(equityFacts(base));
    assert.equal(equityFacts({ ...base, seats: [{ ...base.seats[0], folded: true }, base.seats[1]] }), null);
    assert.equal(equityFacts({ ...base, seats: [{ ...base.seats[0], cards: null }, base.seats[1]] }), null);
    assert.equal(equityFacts({ ...base, hand: { ...base.hand, street: 'showdown' } }), null);
    assert.equal(equityFacts({ ...base, hand: null }), null);
  });

  it('formatEquity rounds the win percentage and colors the bar from red through yellow to green', () => {
    const f = formatEquity({ equity: 0.852, tie: 0.012, win: 0.84, exact: true, ranged: false, trials: 990 });
    assert.equal(f.winPct, 85);
    assert.equal(f.tiePct, 1);
    assert.equal(f.exact, true);
    assert.match(f.color, /^rgb\(/);
    const rgb = (s) => s.match(/\d+/g).map(Number);
    const lo = rgb(equityColor(0)), mid = rgb(equityColor(0.5)), hi = rgb(equityColor(1));
    assert.ok(lo[0] > lo[1] && lo[1] < mid[1], `low ${lo} should be red, mid ${mid} yellower`);
    assert.ok(mid[0] > 180 && mid[1] > 150, `mid ${mid} should be yellow`);
    assert.ok(hi[1] > hi[0] && hi[1] >= mid[1] - 20 && hi[0] < mid[0], `high ${hi} should be greener than mid ${mid}`);
    assert.equal(formatEquity({ equity: 0.2, tie: 0, win: 0.2 }).winPct, 20);
  });

  it('names the current made hand from hole cards and the visible board', () => {
    assert.equal(madeHandName(['As', 'Kh']), 'High card, Ace');
    assert.equal(madeHandName(['8s', '8d']), 'Pair of 8s');
    assert.equal(madeHandName(['Ks', 'Kd']), 'Pair of Kings');
    assert.equal(madeHandName(['Jh', 'Js'], ['Jc', '4d', '4s', '2c', '9h']), 'Full house, Jacks over 4s');
    assert.equal(madeHandName(['Jd', '4h'], ['Js', '4c', '9s', '2d', '8c']), 'Two pair, Jacks and 4s');
    assert.equal(madeHandName(['5s', '6h'], ['7d', '8c', '9s', '2h', 'Kd']), 'Straight, 9 high');
    assert.equal(madeHandName(['As', '2s'], ['7s', '9s', '4s', 'Jd', '3c']), 'Flush, Ace high');
    assert.equal(madeHandName(['Qs', 'Qh'], ['Qd', '3c', '3s', '9d', '2h']), 'Full house, Queens over 3s');
    assert.equal(madeHandName(['5s', '6s'], ['7s', '8s', '9s', '2d', 'Kc']), 'Straight flush, 9 high');
    assert.equal(madeHandName(['As', 'Ks'], ['Qs', 'Js', 'Ts', '2d', '3c']), 'Royal flush');
    assert.equal(madeHandName(['As', '7d'], ['Ah', 'Kc', '2d', '9s', '3c']), 'Pair of Aces');
  });

  it('default trial count is high-sample (>= 20,000)', () => {
    assert.ok(DEFAULT_TRIALS >= 20000);
  });
});
