// Calhoun follows solved charts preflop: Nash push/fold up to 15 big blinds, solver ranges deeper.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/engine/game.js';
import { holdemAdvice } from '../server/engine/calhoun.js';
import { pushRange, callRange, rfi, chartSeat, lpNode, nodeChoice, topPct, rangeShare } from '../server/engine/preflop-charts.js';
import { CLASS_INDEX, parseRange } from '../server/engine/hand-classes.js';
import { makeTable, riggedDeck, act } from './helpers.js';

const NAMES = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy'];
const ix = (k) => CLASS_INDEX.get(k);
const FILL = [['2c', '7d'], ['3c', '8d'], ['4c', '9d'], ['5c', 'Td'], ['6c', 'Jd'], ['2s', '8h'], ['3s', '9h'], ['4s', 'Th'], ['5s', 'Jh'], ['6s', 'Qh'], ['7c', 'Qd']];
/**
 * A table of `n`, button on seat 0 (heads-up it is the small blind), every stack `bbs` big blinds (bb = 2), the hero on
 * `hero` with `hole`; `before` plays actions first. Returns Calhoun's advice for the hero.
 */
function spot({ n, hero, hole, bbs = 100, stacks = {}, before = () => {} }) {
  const names = NAMES.slice(0, n);
  const { t } = makeTable(names, { buyIn: bbs * 2, bigBlind: 2, smallBlind: 1, maxPlayers: 9 });
  for (const [i, st] of Object.entries(stacks)) t.seats[i].stack = st;
  const spare = FILL.filter((f) => !f.some((c) => hole.includes(c)));
  const holes = names.map((_, i) => (i === hero ? hole : spare.shift()));
  const order = []; for (let r = 0; r < 2; r++) for (let k = 1; k <= n; k++) order.push(holes[k % n][r]);
  G.startGame(t, 'p0', { now: 1000, deck: riggedDeck(order, ['Kd', '7s', '2h', '9c', '3d']) });
  before(t, names);
  return holdemAdvice(G.viewFor(t, t.seats[hero].playerId, 2000), { trials: 3000, seed: 5 });
}

test('the push/fold chart matches HoldemResources\' heads-up Nash solution (no ante)', () => {
  // published: K2o shoves up to 11.6, Q2o 7.0, J2o 4.6, 72o 1.6; the big blind calls K2o to 8.1, 22 to 15.0
  const push = (k, S) => pushRange(1, S)[ix(k)] === 1; const call = (k, S) => callRange(1, 0, S)[ix(k)] === 1;
  assert.ok(push('K2o', 11) && !push('K2o', 12)); assert.ok(push('Q2o', 7) && !push('Q2o', 7.5));
  assert.ok(push('J2o', 4.5) && !push('J2o', 5)); assert.ok(push('72o', 1.5) && !push('72o', 2));
  assert.ok(call('K2o', 8) && !call('K2o', 8.5)); assert.ok(call('22', 15) && !call('22', 15.5));
  // more players behind: tighter (10 BB: about 60% heads-up, 9% under the gun nine-handed)
  const share = (k) => rangeShare(pushRange(k, 10));
  assert.ok(share(1) > 0.55 && share(1) < 0.65, `${share(1)}`); assert.ok(share(8) > 0.07 && share(8) < 0.11, `${share(8)}`);
  for (let k = 1; k < 8; k++) assert.ok(share(k) >= share(k + 1) - 0.005, `k ${k}`);
});

test('Nash spots: SB 10 BB heads-up K2o shoves and 72o folds (72o only shoves under 2 BB); UTG 8 BB nine-handed 85o folds', () => {
  const k2 = spot({ n: 2, hero: 0, hole: ['Kc', '2d'], bbs: 10 });
  assert.equal(k2.best.type, 'raise'); assert.match(k2.best.label, /all-in/); assert.equal(k2.chart.src, 'nash');
  assert.match(k2.voice.lesson[0], /math-solved chart says shove the top \d+% from here/);
  const seven = spot({ n: 2, hero: 0, hole: ['7c', '2d'], bbs: 10 });
  assert.equal(seven.best.type, 'fold'); assert.equal(seven.chart.inRange, false);
  assert.match(seven.voice.close, /fold|let it go|toss/i);
  const sevenShort = spot({ n: 2, hero: 0, hole: ['7c', '2d'], bbs: 1.5 });
  assert.equal(sevenShort.best.type, 'raise');
  const utg = spot({ n: 9, hero: 3, hole: ['8c', '5d'], bbs: 8 });
  assert.equal(utg.position.after, 8); assert.equal(utg.best.type, 'fold'); assert.equal(utg.chart.kind, 'push');
  assert.equal(spot({ n: 9, hero: 3, hole: ['As', 'Th'], bbs: 8 }).best.type, 'raise', 'ATo shoves 8 BB under the gun (chart: up to 10)');
  assert.equal(spot({ n: 9, hero: 3, hole: ['As', '9h'], bbs: 8 }).best.type, 'fold', 'A9o only up to 7.5 there');
});

test('calling a short shove follows the Nash calling chart', () => {
  // heads-up, button (small blind) shoves; the big blind with K2o calls at 6 BB, folds at 10
  const at = (bbs) => spot({ n: 2, hero: 1, hole: ['Kh', '2s'], bbs, before: (t, nm) => act(t, nm[0], 'allin') });
  const six = at(6), ten = at(10);
  assert.equal(six.chart.kind, 'call-shove'); assert.equal(six.best.type, 'call');
  assert.equal(ten.best.type, 'fold'); assert.match(ten.voice.lesson[0], /Against a shove from the small blind, the math-solved chart calls with the top \d+%/);
});

test('deep stacks, 6-max: UTG opens AJo and folds K9o; the button opens wide', () => {
  const aj = spot({ n: 6, hero: 3, hole: ['Ac', 'Jd'] });
  assert.equal(aj.chart.kind, 'open'); assert.equal(aj.best.type, 'raise'); assert.equal(aj.best.amount, 4, 'the chart opens 2 BB under the gun');
  assert.equal(aj.stack.pushFold, false); assert.ok(aj.options.every((o) => o.ev === null));
  assert.match(aj.voice.lesson[0], /solver chart opens about 18% of hands/);
  const k9 = spot({ n: 6, hero: 3, hole: ['Kc', '9d'] });
  assert.equal(k9.best.type, 'fold'); assert.equal(k9.chart.inRange, false);
  const btn = (hole) => spot({ n: 6, hero: 0, hole, before: (t, nm) => { act(t, nm[3], 'fold'); act(t, nm[4], 'fold'); act(t, nm[5], 'fold'); } });
  const k5 = btn(['Kc', '7h']); // K7o: in the button's 43%
  assert.equal(k5.position.name, 'Button'); assert.equal(k5.best.type, 'raise'); assert.equal(k5.best.amount, 5);
  assert.ok(k5.chart.rangePct >= 40, `button opens ${k5.chart.rangePct}%`);
  for (const h of [['Qc', '9h'], ['Jc', '8c'], ['Kc', '7h'], ['9s', '7s'], ['Ac', '2h']]) assert.equal(btn(h).best.type, 'raise', h.join(''));
  assert.equal(btn(['7c', '2h']).best.type, 'fold');
  // and the same hands from under the gun fold
  assert.equal(spot({ n: 6, hero: 3, hole: ['Qc', '9h'] }).best.type, 'fold');
});

test('full ring: the early seats use the 9-max opening charts, tighter than 6-max', () => {
  const utg = rfi(chartSeat({ d: 6, n: 9 })); const lj = rfi(chartSeat({ d: 3, n: 9 }));
  assert.equal(utg.src, 'fullRing'); assert.ok(rangeShare(utg.w) < rangeShare(lj.w));
  assert.deepEqual(utg.w, parseRange('TT+, A3s+, K9s+, K7s, K5s, AJo+, KQo'));
  const a = spot({ n: 9, hero: 3, hole: ['9c', '9d'] });
  assert.equal(a.chart.src, 'fullRing'); assert.equal(a.best.type, 'fold', 'nines fold under the gun at a full table (raked 9-max chart)');
  assert.equal(spot({ n: 9, hero: 3, hole: ['Ac', 'Qd'] }).best.type, 'raise');
});

test('3-bet spots: the button 3-bets aces against a cutoff open, folds junk, the big blind defends; openers 4-bet or fold to a 3-bet', () => {
  // 6-max: Dan UTG, Eve HJ, Fay CO, Ann BTN, Bob SB, Cat BB. Fay (cutoff) opens to 5 (2.5 BB)
  const vsCo = (hero, hole) => spot({ n: 6, hero, hole, before: (t, nm) => { act(t, nm[3], 'fold'); act(t, nm[4], 'fold'); act(t, nm[5], 'raise', 5); if (hero === 2) { act(t, nm[0], 'fold'); act(t, nm[1], 'fold'); } } });
  const aa = vsCo(0, ['As', 'Ah']);
  assert.equal(aa.chart.kind, 'vs-open'); assert.equal(aa.best.type, 'raise'); assert.equal(aa.best.amount, 15, '3x in position');
  assert.match(aa.voice.lesson[0], /Against a cutoff open, the solver chart 3-bets \d+% and calls \d+%/);
  assert.match(aa.best.label, /Raise to 15/);
  assert.equal(vsCo(0, ['7c', '2h']).best.type, 'fold');
  const bbK9 = vsCo(2, ['Kc', '9h']);
  assert.equal(bbK9.position.name, 'Big blind'); assert.equal(bbK9.best.type, 'call', 'the big blind defends K9o');
  // the chart's own answer for every class is what he says
  const node = lpNode('BTN', [['CO', 'r']]);
  for (const h of [['Kh', 'Qh'], ['9c', '9d'], ['Ad', '5d']]) {
    const want = nodeChoice(node, ix(h[0][0] === h[1][0] ? h[0][0] + h[1][0] : h[0][0] + h[1][0] + (h[0][1] === h[1][1] ? 's' : 'o'))).action;
    const got = vsCo(0, h).best.type;
    assert.equal(got, want === 'allin' ? 'raise' : want, h.join(''));
  }
  // Dan opens UTG to 4, Ann on the button 3-bets to 12, back to Dan
  const vs3 = (hole) => spot({ n: 6, hero: 3, hole, before: (t, nm) => { act(t, nm[3], 'raise', 4); act(t, nm[4], 'fold'); act(t, nm[5], 'fold'); act(t, nm[0], 'raise', 12); act(t, nm[1], 'fold'); act(t, nm[2], 'fold'); } });
  const kk = vs3(['Kc', 'Kd']);
  assert.equal(kk.chart.kind, 'vs-3bet'); assert.equal(kk.best.type, 'raise', 'kings 4-bet'); assert.match(kk.voice.lesson[0], /Facing a 3-bet from the button/);
  const ajo = vs3(['Ac', 'Jd']);
  assert.ok(['fold', 'call'].includes(ajo.best.type), 'AJo does not 4-bet');
  assert.equal(vs3(['5c', '5d']).best.type === 'raise', false);
});

test('Tyler\'s QTs at 1.5 big blinds still shoves, and the lesson names the chart', () => {
  const names = ['Brian', 'Taylor', 'KornHog', 'Ike', 'Tyler', 'Moe'];
  const holes = [['As', 'Kd'], ['5c', '5d'], ['9c', '8c'], ['Jd', '4s'], ['Qh', 'Th'], ['6s', '6d']];
  const { t } = makeTable(names, { buyIn: 500, bigBlind: 2, smallBlind: 1 });
  t.seats[4].stack = 3;
  const order = []; for (let r = 0; r < 2; r++) for (let k = 1; k <= 6; k++) order.push(holes[k % 6][r]);
  G.startGame(t, 'p0', { now: 1000, deck: riggedDeck(order, ['2d', '3c', '8h', '9s', 'Kd']) });
  const a = holdemAdvice(G.viewFor(t, t.seats[4].playerId, 2000), { trials: 3000, seed: 11 });
  assert.equal(a.best.type, 'raise'); assert.equal(a.best.amount, 3); assert.equal(a.chart.kind, 'push');
  assert.equal(a.chart.hand, topPct(ix('QTs')));
  assert.match(a.voice.lesson[0], /push-or-fold\. The math-solved chart says shove the top \d+% from here with \d players behind you\. QTs sits in the top \d+% of hands, well inside it\./);
});

test('opponents hold the chart ranges: the shove\'s fold equity matches the Nash calling charts', () => {
  // button shoves 10 BB 6-max (first in): SB and BB call with their Nash ranges, so everybody folds about
  // (1 - SB calls) x (1 - BB calls) of the time
  const a = spot({ n: 6, hero: 0, hole: ['Ac', '7d'], bbs: 10, before: (t, nm) => { act(t, nm[3], 'fold'); act(t, nm[4], 'fold'); act(t, nm[5], 'fold'); } });
  assert.equal(a.chart.kind, 'push'); assert.equal(a.best.type, 'raise');
  const sb = rangeShare(callRange(2, 0, 10)), bb = rangeShare(callRange(2, 1, 10));
  const expect = (1 - sb) * (1 - bb);
  const raise = a.options.find((o) => o.type === 'raise');
  assert.ok(Math.abs(raise.fold / 100 - expect) < 0.06, `fold ${raise.fold}% vs chart ${Math.round(expect * 100)}%`);
});
