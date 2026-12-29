// After a big-pot cutscene on a showdown hand, the showdown result follows. Fold wins are unchanged, and only hands
// that reached showdown are ever in the reveal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../server/engine/game.js';
import { makeTable, act, riggedDeck } from './helpers.js';
import { showdownAfterBig, payoffOrder, payoffBeats, payoffMood, mainWinnerSeats } from '../client/src/table/showdownAfterBig.js';

const start = (t, ctx, deck) => { ctx.deck = deck; ctx.bigHandsOpen = true; G.startGame(t, t.hostId, ctx); delete ctx.deck; };
const has = (obj, cards) => cards.filter((c) => JSON.stringify(obj).includes(`"${c}"`));

function bigShowdownWithFold() {
  // Ann, Bob, Cat, Dan. Ann folds AA preflop. Bob, Cat, Dan go all-in and see a showdown.
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat', 'Dan'], { buyIn: 5000, bigBlind: 20, smallBlind: 10 });
  // deal order from seat 1: Bob, Cat, Dan, Ann (x2)
  start(t, ctx, riggedDeck(['Ks', '7c', 'Qc', 'As', 'Kh', '2d', 'Qd', 'Ah'], ['Kd', '7d', '9s', '3h', '4c']));
  const turn = () => t.seats[t.hand.toAct].name;
  let guard = 0;
  while (t.hand && guard++ < 40) {
    const n = turn();
    if (n === 'Ann') { act(t, n, 'fold'); continue; }
    try { act(t, n, 'allin'); } catch { act(t, n, 'call'); }
  }
  return t;
}

test('a big showdown hand: the showdown record follows the cutscene, with every shown hand', () => {
  const t = bigShowdownWithFold();
  assert.equal(t.bigHand?.endedBy, 'showdown');
  const v = G.viewFor(t, 'p1', 3000, true);
  const sd = showdownAfterBig(v.bigHand, v.showdown);
  assert.ok(sd, 'showdown follows the show');
  assert.equal(sd.number, v.bigHand.number);
  assert.deepEqual(sd.reveals.map((r) => r.name).sort(), ['Bob', 'Cat', 'Dan']);
  assert.equal(sd.board.length, 5);
  assert.ok(sd.pots.length >= 1);
});

test('folded cards never appear in the reveal after the animation', () => {
  const t = bigShowdownWithFold();
  for (const id of ['p0', 'p1', 'p2', 'p3', 'watcher']) {
    const v = G.viewFor(t, id, 3000, true);
    const sd = showdownAfterBig(v.bigHand, v.showdown);
    assert.ok(sd);
    const order = payoffOrder(sd);
    assert.ok(!order.some((r) => r.name === 'Ann'), 'the folder is not in the reveal');
    assert.deepEqual(has(order, ['As', 'Ah']), [], `${id}: Ann's folded AA never drawn`);
    assert.deepEqual(has(sd, ['As', 'Ah']), [], `${id}: Ann's folded AA never in the record`);
  }
});

test('a big fold win: nothing follows the cutscene (no hands to show)', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat'], { buyIn: 5000, bigBlind: 20, smallBlind: 10 });
  start(t, ctx, riggedDeck(['Ks', '7c', 'As', 'Kh', '2d', 'Ah'], ['Kd', '7d', '9s', '3h', '4c']));
  const turn = () => t.seats[t.hand.toAct].playerId;
  G.act(t, turn(), { type: 'raise', amount: 1500 }, { now: 2000, bigHandsOpen: true });
  G.act(t, turn(), { type: 'call' }, { now: 2001, bigHandsOpen: true });
  G.act(t, turn(), { type: 'call' }, { now: 2002, bigHandsOpen: true });
  while (t.hand) G.act(t, turn(), { type: 'fold' }, { now: 2100, bigHandsOpen: true });
  assert.equal(t.bigHand.endedBy, 'fold');
  const v = G.viewFor(t, 'p0', 3000, true);
  assert.equal(v.showdown.kind, 'fold');
  assert.equal(showdownAfterBig(v.bigHand, v.showdown), null);
});

test('a record from another hand, a fold record, or no record never follows the show', () => {
  const sd = { number: 5, kind: 'showdown', reveals: [{ seat: 0, cards: ['As', 'Ah'] }] };
  assert.equal(showdownAfterBig({ number: 6, endedBy: 'showdown' }, sd), null);
  assert.equal(showdownAfterBig({ number: 5, endedBy: 'fold' }, sd), null);
  assert.equal(showdownAfterBig({ number: 5, endedBy: 'showdown' }, { number: 5, kind: 'fold' }), null);
  assert.equal(showdownAfterBig({ number: 5 }, null), null);
  assert.equal(showdownAfterBig(null, sd), null);
  assert.equal(showdownAfterBig({ number: 5 }, { number: 5, kind: 'showdown', reveals: [] }), null);
});

test('reveal order: losing shown hands first, weakest first, the winner last', () => {
  const t = bigShowdownWithFold();
  const sd = t.lastShowdown;
  const order = payoffOrder(sd);
  const win = mainWinnerSeats(sd);
  assert.equal(order.length, sd.reveals.length);
  assert.deepEqual([...order].map((r) => r.seat).sort(), sd.reveals.map((r) => r.seat).sort(), 'same hands, reordered');
  const flags = order.map((r) => win.has(r.seat));
  const firstWin = flags.indexOf(true);
  assert.ok(flags.slice(firstWin).every(Boolean), 'winners come last');
  assert.equal(order[order.length - 1].name, 'Bob', 'Bob has trip kings');
});

test('the reveal lands within about 3.2 s for 2 to 9 shown hands', () => {
  for (let n = 1; n <= 9; n++) {
    const b = payoffBeats(n);
    assert.ok(b.end <= 3500 && b.end >= 2000, `${n}: ${b.end}`);
    assert.ok(b.flipAt[n - 1] < b.stamp && b.stamp < b.pot && b.pot < b.end);
    for (let i = 1; i < n; i++) assert.ok(b.flipAt[i] > b.flipAt[i - 1]);
  }
});

test('mood: winner sees the win beat, a shown loser the lost beat, a folder or watcher neither', () => {
  const t = bigShowdownWithFold();
  const sd = t.lastShowdown;
  const id = (name) => t.seats.find((s) => s?.name === name)?.playerId || ({ Ann: 'p0', Bob: 'p1', Cat: 'p2', Dan: 'p3' })[name];
  assert.equal(payoffMood(sd, id('Bob')), 'win');
  assert.equal(payoffMood(sd, id('Cat')), 'lose');
  assert.equal(payoffMood(sd, id('Ann')), 'watch');
  assert.equal(payoffMood(sd, null), 'watch');
});

test('the table page plays the payoff after the show and does not mark a showdown seen before it', () => {
  const src = readFileSync(new URL('../client/src/TablePage.jsx', import.meta.url), 'utf8');
  assert.match(src, /onDone=\{bigDone\}/);
  assert.match(src, /showdownAfterBig\(bigPlay, view\?\.showdown\)/);
  assert.match(src, /<ShowdownPayoff /);
  assert.match(src, /if \(bigDue\.endedBy === 'fold'\) \{/);
  const payoff = readFileSync(new URL('../client/src/table/ShowdownPayoff.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(payoff, /pastCards|ownHoles|muck/, 'the payoff never reads hidden cards itself');
});
