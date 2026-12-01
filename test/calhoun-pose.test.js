import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basePose, watching, eventPose, fidgetPose, pickPose, advicePose, crispScale, crispBox, FRAME_SIZE, POSE_FRAMES, SEATED, STANDING, FIDGETS, FIDGET_SLOT, BIG_POT_BB, REF_H } from '../client/src/table/calhounPose.js';

const seat = (i, o = {}) => ({ seat: i, name: `P${i}`, stack: 1000, inHand: true, folded: false, allIn: false, ...o });
const view = ({ me = 0, toAct = 1, pot = 30, seats, number = 7, hand = true, lastHand = null } = {}) => ({
  settings: { bigBlind: 20, maxPlayers: 6 }, me: { seat: me },
  seats: seats || [seat(0), seat(1), seat(2), null, null, null],
  hand: hand ? { number, street: 'flop', pot, toAct } : null, lastHand,
});

test('at the table he always sits: your turn, big pots and all-ins only change which seated frame', () => {
  assert.equal(basePose(view()), 'sit');
  assert.equal(basePose(view({ toAct: 0 })), 'sit', 'your turn: he sits and watches you');
  assert.equal(watching(view({ toAct: 0 })), true);
  assert.equal(watching(view()), false);
  assert.equal(basePose(view({ pot: BIG_POT_BB * 20 })), 'sit-sword');
  assert.equal(basePose(view({ seats: [seat(0), seat(1, { allIn: true }), seat(2), null, null, null] })), 'sit-sword');
  assert.equal(basePose(view({ toAct: 0, pot: 9999 })), 'sit', 'your turn beats the katana');
  assert.equal(basePose(view({ hand: false })), 'sit');
  assert.equal(watching(view({ me: null, toAct: 0 })), false, 'spectators are never watched');
});

test('events: a fold or a busted all-in sends him back to whittling, a big pot dragged gets a smoke', () => {
  const a = view();
  assert.equal(eventPose(a, view({ seats: [seat(0), seat(1, { folded: true }), seat(2), null, null, null] })), 'sit-carve');
  assert.equal(eventPose(a, view({ toAct: 2 })), null, 'a check or call is no event');
  assert.equal(eventPose(null, a), null, 'first paint never reacts');
  const won = (amount) => view({ hand: false, lastHand: { number: 7, winners: [{ seat: 2, amount }] } });
  assert.equal(eventPose(a, won(BIG_POT_BB * 20)), 'sit-smoke');
  assert.equal(eventPose(a, won(60)), null, 'small pots get no reaction');
  const shove = view({ seats: [seat(0), seat(1, { allIn: true }), seat(2), null, null, null] });
  assert.equal(eventPose(shove, won(60)), 'sit-carve', 'the all-in lost: bad beat');
  const shoveWon = view({ hand: false, lastHand: { number: 7, winners: [{ seat: 1, amount: 900 }] } });
  assert.equal(eventPose(shove, shoveWon), 'sit-smoke');
  assert.equal(eventPose(view({ number: 7 }), view({ number: 8, seats: [seat(0), seat(1, { folded: true }), seat(2), null, null, null] })), null);
});

test('fidget: one seated variation per 42 s slot, held 6-15 s, gaps ~20-40 s, rotating, same for every viewer', () => {
  for (const code of ['ABCD', 'XYZW', 'Q7Q7']) {
    let prevEnd = null, prevFrame = null;
    for (let slot = 100; slot < 160; slot++) {
      const frames = [];
      for (let t = 0; t < FIDGET_SLOT; t += 250) frames.push(fidgetPose(code, slot * FIDGET_SLOT + t));
      const on = frames.map((f, i) => [f, i]).filter(([f]) => f);
      const held = on.length * 250;
      assert.ok(held >= 6000 && held <= 15250, `${code}/${slot}: held ${held} ms`);
      assert.equal(new Set(on.map(([f]) => f)).size, 1, 'one variation per fidget');
      const f = on[0][0], start = slot * FIDGET_SLOT + on[0][1] * 250;
      assert.ok(FIDGETS.includes(f));
      assert.notEqual(f, prevFrame, 'never the same one twice running');
      if (prevEnd != null) { const gap = start - prevEnd; assert.ok(gap >= 19000 && gap <= 43000, `gap ${gap}`); }
      prevEnd = start + held; prevFrame = f;
      assert.equal(frames[0], null);
      // tobacco opted out: everything but the smoke
      const ns = fidgetPose(code, slot * FIDGET_SLOT + on[0][1] * 250, { noSmoke: true });
      assert.ok(FIDGETS.includes(ns) && ns !== 'sit-smoke');
    }
  }
  assert.equal(fidgetPose('ABCD', 123456789), fidgetPose('ABCD', 123456789));
});

test('fidget pool: the seven seated variations all come up, the four new ones join it, smoke-free viewers get the other six', () => {
  assert.deepEqual(FIDGETS, ['sit-smoke', 'sit-sword', 'sit-carve', 'sit-glove', 'sit-book', 'sit-revolver', 'sit-satchel']);
  for (const k of FIDGETS) assert.ok(SEATED.includes(k), `${k} is a seated frame`);
  const seen = new Set(), seenNs = new Set();
  for (let slot = 0; slot < 50; slot++) {
    const w = slot * FIDGET_SLOT + 16500; // every slot's fidget is on 16-16.5 s in
    seen.add(fidgetPose('ABCD', w)); seenNs.add(fidgetPose('ABCD', w, { noSmoke: true }));
  }
  assert.deepEqual([...seen].sort(), [...FIDGETS].sort());
  assert.deepEqual([...seenNs].sort(), FIDGETS.filter((k) => k !== 'sit-smoke').sort());
});

test('priority: gift > reaction > your turn > table state > fidget > sit; every table pose is a seated frame', () => {
  assert.equal(pickPose({}), 'sit');
  assert.equal(pickPose({ fidget: 'sit-sword' }), 'sit-sword');
  assert.equal(pickPose({ watch: true, fidget: 'sit-carve' }), 'sit');
  assert.equal(pickPose({ base: 'sit-sword', fidget: 'sit-carve' }), 'sit-sword');
  assert.equal(pickPose({ event: 'sit-carve', watch: true }), 'sit-carve');
  assert.equal(pickPose({ gift: 'sit-smoke', event: 'sit-carve' }), 'sit-smoke');
  assert.equal(pickPose({ gift: 'sit-smoke', noSmoke: true }), 'sit-carve', 'no smoking for players who opted out');
  assert.equal(pickPose({ event: 'sit-smoke', noSmoke: true }), 'sit-carve');
  for (const gift of [null, 'sit-smoke']) for (const event of [null, 'sit-carve', 'sit-smoke']) for (const base of ['sit', 'sit-sword'])
    for (const watch of [false, true]) for (const fidget of [null, ...FIDGETS]) for (const noSmoke of [false, true])
      assert.ok(SEATED.includes(pickPose({ gift, event, base, watch, fidget, noSmoke })));
  assert.equal(advicePose({ marginal: true }), 'shrug', 'standing frames are for the panel');
  assert.equal(advicePose({ marginal: false }), 'point');
  assert.ok(!SEATED.some((k) => STANDING.includes(k)));
});

test('every pose frame exists, and is the size the code sizes it by', () => {
  for (const k of POSE_FRAMES) {
    const buf = readFileSync(new URL(`../client/public/calhoun/${k}.png`, import.meta.url));
    assert.equal(buf.readUInt32BE(16), FRAME_SIZE[k][0], `${k} width`);
    assert.equal(buf.readUInt32BE(20), FRAME_SIZE[k][1], `${k} height`);
  }
});

test('seated frames share one canvas so swaps never jump', () => {
  for (const k of SEATED) assert.deepEqual(FRAME_SIZE[k], FRAME_SIZE.sit, k);
});

test('crisp sizing snaps to whole art pixels and keeps every frame on one scale', () => {
  assert.equal(REF_H, 248);
  assert.equal(crispScale(124, 248, 2), 1);
  assert.equal(crispScale(248, 248, 1), 1);
  assert.equal(crispScale(500, 248, 1), 2);
  assert.equal(crispScale(124, 248, 1), 0.5);
  assert.equal(crispScale(130, 248, 3), 1.5, 'a 3x phone between steps takes the half step');
  assert.equal(crispScale(260, 248, 3), 3, 'close to a whole number: take it');
  assert.equal(crispScale(0, 248, 2), 1);
  const s = crispScale(120, REF_H, 2);
  assert.deepEqual(crispBox('sit', s, 2), { width: 91, height: 131 });
  assert.deepEqual(crispBox('sit-carve', s, 2), crispBox('sit', s, 2));
  assert.equal(crispBox('idle', s, 2).height, 125);
});

test('give button: bummed mine smokes show the pocket count, Smoke Shop ones their name', async () => {
  const { giveLabel } = await import('../client/src/table/calhounPose.js');
  assert.equal(giveLabel({ id: 'mine-bummed', name: 'Bummed Smoke', count: 3, from: 'mines' }), 'Give him a Bummed Smoke · 3 left');
  assert.equal(giveLabel({ id: 'tob-rollie', name: 'Hand-Rolled Cigarette', count: 1, from: 'shop' }), 'Give him your Hand-Rolled Cigarette');
});
