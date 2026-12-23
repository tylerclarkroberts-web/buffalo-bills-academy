// A player with any chips left is never pushed to buy back in: they're dealt in, blind all-in for what they have,
// and the felt only offers "Buy back in" once the stack is really 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/engine/game.js';
import { rebuyBar } from '../client/src/rebuyBar.js';
import { makeTable, act, riggedDeck } from './helpers.js';

// Three-handed, first hand: seat 0 has the button, seat 1 posts 10, seat 2 posts 20; cards go out to 1, 2, 0.
const NAMES = ['Ann', 'Bob', 'Cat'];
const BOARD = ['2c', '7d', '9h', 'Js', '3c'];
const HI = ['As', 'Ad']; const MID = ['Ks', 'Kd']; const LO = ['4s', '5d'];
const deck3 = (ann, bob, cat) => riggedDeck([bob[0], cat[0], ann[0], bob[1], cat[1], ann[1]], BOARD);
const deck2 = (ann, bob) => riggedDeck([bob[0], ann[0], bob[1], ann[1]], BOARD); // heads-up: seat 0 is button and SB
const stacks = (t) => t.seats.filter(Boolean).map((s) => s.stack);
const view = (t, i) => G.viewFor(t, 'p' + i, 2000);

function setup(chips, deck, settings) {
  const { t, ctx } = makeTable(NAMES.slice(0, chips.length), settings);
  chips.forEach((c, i) => { t.seats[i].stack = c; });
  ctx.deck = deck;
  G.startGame(t, t.hostId, ctx);
  delete ctx.deck;
  return t;
}
/** Everyone who still has a decision calls or checks. */
function callDown(t) {
  for (let k = 0; t.hand && k < 40; k++) {
    const L = G.legalActions(t, t.hand.toAct);
    act(t, t.seats[t.hand.toAct].name, L.canCheck ? 'check' : 'call');
  }
  assert.equal(t.hand, null, 'hand finished');
}

test('any chips left: no felt rebuy bar, though a voluntary top-up is still allowed between hands', () => {
  for (const chips of [1, 5, 15, 20, 890]) {
    const { t } = makeTable(['Ann', 'Bob']);
    t.seats[0].stack = chips;
    const v = view(t, 0);
    assert.equal(v.seats[0].busted, false);
    assert.equal(v.me.canRebuy, true, 'top-up rule unchanged (You tab)');
    assert.equal(rebuyBar(v), null, 'stack ' + chips);
  }
  const { t } = makeTable(['Ann', 'Bob']);
  t.seats[0].stack = 0;
  assert.equal(rebuyBar(view(t, 0)), 'buy');
  assert.equal(rebuyBar(view(t, 1)), null);
});

test('after folding with most of a stack, the felt does not ask for a buy-in', () => {
  const t = setup([1000, 1000, 1000], deck3(HI, MID, LO));
  act(t, 'Ann', 'call'); act(t, 'Bob', 'fold');
  const v = view(t, 1);
  assert.equal(v.me.canRebuy, true);
  assert.equal(rebuyBar(v), null);
});

test('all-in with 0 behind is not busted until the hand is over', () => {
  const t = setup([1000, 1000, 8], deck3(HI, MID, LO)); // Cat's whole stack is the big blind
  assert.equal(t.hand.players[2].allIn, true);
  assert.equal(rebuyBar(view(t, 2)), null);
  callDown(t);
  assert.equal(t.seats[2].stack, 0);
  assert.equal(rebuyBar(view(t, 2)), 'buy');
});

test('tourney and rebuys-off notes also wait for 0 chips', () => {
  for (const chips of [1, 900]) {
    const { t } = makeTable(['Ann', 'Bob'], { maxRebuys: 0 });
    t.seats[0].stack = chips;
    assert.equal(rebuyBar(view(t, 0)), null);
    t.tourney = 'cellar'; // the service adds view.tourney for these tables
    assert.equal(rebuyBar({ ...view(t, 0), tourney: {} }), null);
  }
  const { t } = makeTable(['Ann', 'Bob'], { maxRebuys: 0 });
  t.seats[0].stack = 0;
  assert.equal(rebuyBar(view(t, 0)), 'off');
  t.tourney = 'cellar';
  assert.equal(rebuyBar({ ...view(t, 0), tourney: {} }), 'tourney');
  assert.equal(view(t, 0).me.canRebuy, false);
});

for (const chips of [1, 5, 10, 15, 19]) {
  for (const who of [1, 2]) { // 1 posts the small blind, 2 the big blind
    for (const wins of [true, false]) {
      test(`${chips} chips in the ${who === 1 ? 'small' : 'big'} blind: dealt in, all-in for what is left, ${wins ? 'wins' : 'loses'} with every chip accounted for`, () => {
        const start = [1000, 1000, 1000]; start[who] = chips;
        const hands = [wins ? MID : HI, LO, LO];
        if (wins) hands[who] = HI;
        const t = setup(start, deck3(...hands));
        const total = G.chipsOnTable(t);
        const posted = Math.min(chips, who === 1 ? 10 : 20);
        const p = t.hand?.players[who];
        if (t.hand) {
          assert.equal(p.total, posted);
          assert.equal(t.seats[who].sittingOut, false);
          assert.equal(t.seats[who].stack, chips - posted);
        }
        if (t.hand) callDown(t);
        assert.equal(G.chipsOnTable(t), total);
        assert.equal(stacks(t).reduce((a, b) => a + b), total);
        assert.ok(t.seats[who], 'kept the seat');
        if (wins) assert.ok(t.seats[who].stack > chips, 'won');
        else assert.equal(t.seats[who].stack, 0);
        assert.equal(rebuyBar(view(t, who)), wins ? null : 'buy');
      });
    }
  }
}

test('side pot: a short all-in small blind wins only the main pot', () => {
  const t = setup([1000, 5, 1000], deck3(LO, HI, MID));
  act(t, 'Ann', 'raise', 100); act(t, 'Cat', 'call');
  callDown(t);
  assert.deepEqual(stacks(t), [900, 15, 1090]); // main 3 x 5 to Bob, side 2 x 95 to Cat
  assert.equal(G.chipsOnTable(t), 2005);
});

test('heads-up: a small blind who has already covered a short big blind is never asked to fold those chips', () => {
  for (const [annWins, after] of [[true, [1005, 0]], [false, [995, 10]]]) {
    const t = setup([1000, 5], deck2(annWins ? HI : LO, annWins ? LO : HI)); // Ann posts 10, Bob is all-in for 5
    assert.equal(t.hand, null, 'nothing to decide: the board runs out');
    assert.deepEqual(stacks(t), after);
    assert.equal(G.chipsOnTable(t), 1005);
  }
});

test('3-handed: the small blind who covers a short big blind goes to showdown once the others fold', () => {
  const t = setup([1000, 1000, 5], deck3(MID, HI, LO));
  act(t, 'Ann', 'fold');
  assert.equal(t.hand, null);
  assert.deepEqual(stacks(t), [1000, 1005, 0]); // Bob's uncalled 5 came back with the pot
});

test('heads-up: a small blind who has not covered the short big blind still gets to decide', () => {
  const t = setup([1000, 15], deck2(LO, HI));
  assert.equal(t.hand.toAct, 0);
  assert.equal(G.legalActions(t, 0).toCall, 10);
  act(t, 'Ann', 'fold');
  assert.deepEqual(stacks(t), [990, 25]);
});

test('short small blind, heads-up: the uncalled part of the big blind comes back', () => {
  const t = setup([3, 1000], deck2(HI, LO));
  if (t.hand) callDown(t);
  assert.deepEqual(stacks(t), [6, 997]);
});
