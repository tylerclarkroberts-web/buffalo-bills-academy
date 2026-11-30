import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basePose, eventPose, fidgetPose, pickPose, advicePose, crispScale, crispBox, FRAME_SIZE, POSE_FRAMES, FIDGET_SLOT, BIG_POT_BB } from '../client/src/table/calhounPose.js';

const seat = (i, o = {}) => ({ seat: i, name: `P${i}`, stack: 1000, inHand: true, folded: false, allIn: false, ...o });
const view = ({ me = 0, toAct = 1, pot = 30, seats, number = 7, hand = true, lastHand = null } = {}) => ({
  settings: { bigBlind: 20, maxPlayers: 6 }, me: { seat: me },
  seats: seats || [seat(0), seat(1), seat(2), null, null, null],
  hand: hand ? { number, street: 'flop', pot, toAct } : null, lastHand,
});

test('base pose: sits by default, points on your turn, stands for big pots and all-ins', () => {
  assert.equal(basePose(view()), 'sit');
  assert.equal(basePose(view({ toAct: 0 })), 'point');
  assert.equal(basePose(view({ pot: BIG_POT_BB * 20 })), 'idle');
  assert.equal(basePose(view({ seats: [seat(0), seat(1, { allIn: true }), seat(2), null, null, null] })), 'idle');
  assert.equal(basePose(view({ toAct: 0, pot: 9999 })), 'point', 'your turn beats the big-pot stand');
  assert.equal(basePose(view({ hand: false })), 'sit');
  assert.equal(basePose(view({ me: null, toAct: 0 })), 'sit', 'spectators never get pointed at');
  assert.equal(basePose(view({ toAct: 0, seats: [seat(0, { folded: true }), seat(1), seat(2), null, null, null] })), 'sit');
});

test('events: a fold shrugs, a big pot dragged exhales, a busted all-in shrugs, nothing else reacts', () => {
  const a = view();
  assert.equal(eventPose(a, view({ seats: [seat(0), seat(1, { folded: true }), seat(2), null, null, null] })), 'shrug');
  assert.equal(eventPose(a, view({ toAct: 2 })), null, 'a check or call is no event');
  assert.equal(eventPose(null, a), null, 'first paint never reacts');
  const won = (amount) => view({ hand: false, lastHand: { number: 7, winners: [{ seat: 2, amount }] } });
  assert.equal(eventPose(a, won(BIG_POT_BB * 20)), 'exhale');
  assert.equal(eventPose(a, won(60)), null, 'small pots get no reaction');
  const shove = view({ seats: [seat(0), seat(1, { allIn: true }), seat(2), null, null, null] });
  assert.equal(eventPose(shove, won(60)), 'shrug', 'the all-in lost: bad beat');
  const shoveWon = view({ hand: false, lastHand: { number: 7, winners: [{ seat: 1, amount: 900 }] } });
  assert.equal(eventPose(shove, shoveWon), 'exhale');
  // a new hand's folds aren't compared against the old hand's
  assert.equal(eventPose(view({ number: 7 }), view({ number: 8, seats: [seat(0), seat(1, { folded: true }), seat(2), null, null, null] })), null);
});

test('fidget: one short savor (sometimes a fresh light first) per 30 s slot, same for every viewer', () => {
  for (const code of ['ABCD', 'XYZW', 'Q7Q7']) {
    for (let slot = 100; slot < 140; slot++) {
      const frames = [];
      for (let t = 0; t < FIDGET_SLOT; t += 250) frames.push(fidgetPose(code, slot * FIDGET_SLOT + t));
      const on = frames.filter(Boolean);
      assert.ok(on.length >= 8 && on.length <= 14, `${code}/${slot}: ${on.length} quarter-seconds`);
      assert.ok(on.every((f) => f === 'light' || f === 'savor'));
      assert.equal(on.at(-1), 'savor', 'always ends on a savor, then back to sitting');
      const first = frames.findIndex(Boolean);
      assert.ok(first >= 20 && first < 100, 'starts 5-25 s into its slot, so fidgets land roughly 20-40 s apart');
      assert.equal(frames[0], null);
    }
  }
  assert.equal(fidgetPose('ABCD', 123456789), fidgetPose('ABCD', 123456789));
});

test('priority: smoke > tapped > reaction > table state > fidget > sit', () => {
  assert.equal(pickPose({}), 'sit');
  assert.equal(pickPose({ fidget: 'savor' }), 'savor');
  assert.equal(pickPose({ base: 'point', fidget: 'savor' }), 'point');
  assert.equal(pickPose({ event: 'shrug', base: 'point' }), 'shrug');
  assert.equal(pickPose({ tapped: true, event: 'exhale' }), 'idle');
  assert.equal(pickPose({ smoke: 'light', tapped: true }), 'light');
  assert.equal(advicePose({ marginal: true }), 'shrug');
  assert.equal(advicePose({ marginal: false }), 'point');
});

test('every pose frame exists, and is the size the code sizes it by', () => {
  for (const k of POSE_FRAMES) {
    const buf = readFileSync(new URL(`../client/public/calhoun/${k}.png`, import.meta.url));
    assert.equal(buf.readUInt32BE(16), FRAME_SIZE[k][0], `${k} width`);
    assert.equal(buf.readUInt32BE(20), FRAME_SIZE[k][1], `${k} height`);
  }
});

test('crisp sizing snaps to whole art pixels and keeps every frame on one scale', () => {
  assert.equal(crispScale(124, 248, 2), 1);
  assert.equal(crispScale(248, 248, 1), 1);
  assert.equal(crispScale(500, 248, 1), 2);
  assert.equal(crispScale(124, 248, 1), 0.5);
  assert.equal(crispScale(130, 248, 3), 1.5, 'a 3x phone between steps takes the half step');
  assert.equal(crispScale(260, 248, 3), 3, 'close to a whole number: take it');
  assert.equal(crispScale(0, 248, 2), 1);
  const s = crispScale(120, 248, 2);
  const sit = crispBox('sit', s, 2), stand = crispBox('idle', s, 2);
  assert.equal(sit.height, 124); assert.equal(stand.height, 125.5);
  assert.equal(sit.width, 86);
});

test('give button: bummed mine smokes show the pocket count, Smoke Shop ones their name', async () => {
  const { giveLabel } = await import('../client/src/table/calhounPose.js');
  assert.equal(giveLabel({ id: 'mine-bummed', name: 'Bummed Smoke', count: 3, from: 'mines' }), 'Give him a Bummed Smoke · 3 left');
  assert.equal(giveLabel({ id: 'tob-rollie', name: 'Hand-Rolled Cigarette', count: 1, from: 'shop' }), 'Give him your Hand-Rolled Cigarette');
});
