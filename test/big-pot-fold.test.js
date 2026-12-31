import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BIG_POT_DOLLARS, BIG_WIN_PARODIES_LIVE, FOLD_SCENES, SCENES, bigHandRecord, pickFoldScene, pickScene, sceneFor } from '../server/bigHand.js';
import * as G from '../server/engine/game.js';
import { makeTable, riggedDeck } from './helpers.js';

const seats = ['a', 'b', 'c', 'd'].map((id) => ({ playerId: id, name: id.toUpperCase() }));
const foldResult = (amount) => ({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount }], pots: [{ amount, winners: [0] }], shown: {} });

test('the fold rotation starts with the three retreat scenes, and none of them is a showdown scene', () => {
  assert.deepEqual(FOLD_SCENES.slice(0, 3).map((s) => s.id), ['french-retreat', 'orc-flight', 'saloon-getaway']);
  const showdown = new Set([...SCENES.top30, ...SCENES.top5].map((s) => s.id));
  for (const s of FOLD_SCENES) assert.ok(!showdown.has(s.id));
});

test('the record says whether the big pot was won by a fold or at showdown', () => {
  const contributed = { a: 900, b: 600, c: 200 };
  assert.equal(bigHandRecord({ number: 3, bb: 20, endedAt: 1, seats, result: foldResult(1700), contributed, endedBy: 'fold' }).endedBy, 'fold');
  assert.equal(bigHandRecord({ number: 3, bb: 20, endedAt: 1, seats, result: foldResult(1700), contributed }).endedBy, 'showdown');
});

test('fold wins qualify over a $1,000 contested pot and not at $1,000, same as showdowns', () => {
  assert.equal(BIG_POT_DOLLARS, 1000);
  // winner put in 1000, the folder matched 1000: contested pot is 2000... build exact boundaries instead
  const at = (pot, bb = 20) => bigHandRecord({ number: 3, bb, endedAt: 1, seats, result: foldResult(pot * 1.5), contributed: { a: pot, b: pot / 2 }, endedBy: 'fold' });
  assert.equal(at(999), null);
  assert.equal(at(1000), null); // exactly $1,000 is not over $1,000
  assert.equal(at(1001)?.pot, 1001);
  assert.equal(at(1001)?.endedBy, 'fold');
  assert.equal(at(5000)?.tier, 'top5'); // a mega fold still gets a retreat comedy
  assert.equal(at(5000, 10)?.tier, 'top5'); // v296: $5/$10 qualifies, same as showdowns
});

test('a fold win picks one of the fold scenes; a showdown keeps its own scene', () => {
  const seen = new Set();
  for (let n = 1; n <= 60; n++) {
    const fold = sceneFor({ endedBy: 'fold', tier: 'top30', number: n }, 'TBL001');
    assert.ok(FOLD_SCENES.includes(fold));
    assert.deepEqual(fold, pickFoldScene('TBL001', n));
    assert.deepEqual(fold, sceneFor({ endedBy: 'fold', tier: 'top5', number: n }, 'TBL001'));
    seen.add(fold.id);
    assert.deepEqual(sceneFor({ endedBy: 'showdown', tier: 'top30', number: n }, 'TBL001'), pickScene('top30', 'TBL001', n));
    assert.deepEqual(sceneFor({ tier: 'top5', number: n }, 'TBL001'), pickScene('top5', 'TBL001', n)); // records stored before this change
  }
  assert.equal(BIG_WIN_PARODIES_LIVE, true);
  assert.equal(seen.size, FOLD_SCENES.length, 'with the parodies live, fold wins rotate through every fold show');
  assert.deepEqual([...seen].sort(), FOLD_SCENES.map((s) => s.id).sort());
});

test('the engine marks a big fold-out as a fold and a big showdown as a showdown', () => {
  {
    const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat'], { buyIn: 5000, bigBlind: 20, smallBlind: 10, turnSeconds: 60 });
    ctx.bigHandsOpen = true;
    G.startGame(t, t.hostId, ctx);
    const by = (name) => t.seats.find((x) => x?.name === name).playerId;
    const turn = () => t.seats[t.hand.toAct].playerId;
    G.act(t, turn(), { type: 'raise', amount: 1500 }, { now: 2000, bigHandsOpen: true });
    G.act(t, turn(), { type: 'call' }, { now: 2001, bigHandsOpen: true });
    G.act(t, turn(), { type: 'call' }, { now: 2002, bigHandsOpen: true });
    while (t.hand) G.act(t, turn(), { type: 'fold' }, { now: 2100, bigHandsOpen: true });
    assert.ok(t.bigHand, 'big fold recorded');
    assert.equal(t.bigHand.endedBy, 'fold');
    assert.ok(t.bigHand.pot >= 1000);
    assert.ok(FOLD_SCENES.includes(sceneFor(t.bigHand, t.code)));
    assert.equal(G.viewFor(t, by('Ann'), 2200, true).bigHand.endedBy, 'fold');
  }
  {
    const { t, ctx } = makeTable(['Ann', 'Bob'], { buyIn: 1000, bigBlind: 20, smallBlind: 10, turnSeconds: 60 });
    ctx.deck = riggedDeck(['2c', 'As', '7d', 'Ad'], ['Ah', 'Ks', '9c', '4d', '3s']);
    ctx.bigHandsOpen = true;
    G.startGame(t, t.hostId, ctx);
    delete ctx.deck;
    while (t.hand) G.act(t, t.seats[t.hand.toAct].playerId, { type: 'allin' }, { now: 2000, bigHandsOpen: true });
    assert.equal(t.bigHand.endedBy, 'showdown');
    assert.ok(!FOLD_SCENES.includes(sceneFor(t.bigHand, t.code)));
  }
});

test('every fold scene has a 3D show and sound cues, and every sound it asks for exists', () => {
  const read = (f) => readFileSync(new URL('../client/src/table/bighand/' + f, import.meta.url), 'utf8');
  const shows = read('foldScenes.js').split('export const FOLD_SHOWS = {')[1] + read('bigWinScenes.js').split('export const BIG_WIN_SHOWS = {')[1];
  const ids = FOLD_SCENES.map((s) => s.id);
  assert.deepEqual([...shows.matchAll(/^  '([a-z0-9-]+)':/gm)].map((m) => m[1]).filter((id) => id !== 'power-level').sort(), [...ids].sort());
  const cues = read('foldCues.js') + read('bigWinCues.js');
  for (const id of ids) assert.ok(cues.includes("'" + id + "':"), id);
  const sounds = new Set([...read('sfx.js').matchAll(/case '(\w+)':/g)].map((m) => m[1]));
  const asked = [...cues.matchAll(/\[[\d.]+, '([a-z]+)'\]/g), ...cues.matchAll(/ramp\([^)]*'(\w+)'\)/g)].map((m) => m[1]);
  assert.deepEqual(asked.filter((n) => !sounds.has(n)), []);
  assert.match(read('show3d.js'), /FOLD_SHOWS\[sceneId\]/);
  assert.match(read('BigHandShow.jsx'), /sceneFor\(big, code\)/);
});
