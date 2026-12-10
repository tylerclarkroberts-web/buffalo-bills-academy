// Opening a table: what plays back and what does not (client/src/party/playback.js). Pure logic, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKLOG_LIMIT, nextSeen, replayFrom, startPlan } from '../client/src/party/playback.js';

const ev = (n, k) => ({ n, k });
const snap = (n, k = 'turn') => ({ n, k, snap: { pos: [n], nug: [0], buc: [0], items: [[]], bk: 0, traps: {}, gates: { bridge: true } } });

test('nothing new: the board just shows where it stands', () => {
  const plan = startPlan([snap(1, 'start'), ev(2, 'roll')], 2);
  assert.equal(plan.mode, 'truth');
  assert.equal(plan.missed, 0);
  assert.deepEqual(plan.queue, []);
});

test('a short backlog plays back from the last snapshot before it', () => {
  const feed = [snap(1, 'start'), ev(2, 'roll'), ev(3, 'step'), snap(4), ev(5, 'roll'), ev(6, 'step')];
  const plan = startPlan(feed, 4);
  assert.equal(plan.mode, 'replay');
  assert.deepEqual(plan.base, feed[3].snap, 'starts from the last snapshot before the first unseen event');
  assert.deepEqual(plan.queue.map((e) => e.n), [5, 6]);
  assert.equal(plan.missed, 2);

  const older = startPlan(feed, 2);
  assert.deepEqual(older.base, feed[0].snap, 'an older marker starts from the older snapshot');
  assert.deepEqual(older.queue.map((e) => e.n), [2, 3, 4, 5, 6], 'events already watched come back too, and play fast');
  assert.equal(older.missed, 4);
});

test('your first look at a game that has only just started plays the whole opening', () => {
  const plan = startPlan([snap(1, 'start'), ev(2, 'roll'), ev(3, 'step')], 0);
  assert.equal(plan.mode, 'replay');
  assert.deepEqual(plan.queue.map((e) => e.n), [1, 2, 3]);
});

test('a long backlog jumps to the board and keeps the replay on offer', () => {
  const feed = [snap(1, 'start'), ...Array.from({ length: BACKLOG_LIMIT + 4 }, (_, i) => ev(i + 2, 'step')), snap(BACKLOG_LIMIT + 6)];
  const plan = startPlan(feed, 0);
  assert.equal(plan.mode, 'truth');
  assert.equal(plan.missed, feed.length);
  assert.ok(plan.replay, 'the replay is still there for the asking');
  assert.deepEqual(plan.replay.queue.map((e) => e.n).slice(-1), [feed[feed.length - 1].n]);
});

test('a game you have never watched that is already under way does not replay from the start', () => {
  const plan = startPlan([snap(1, 'start'), ev(2, 'roll'), ev(3, 'step'), snap(4)], 0, { round: 3 });
  assert.equal(plan.mode, 'truth');
  assert.equal(plan.missed, 4);
});

test('a feed with no snapshot to start from just shows the board', () => {
  assert.equal(replayFrom([ev(1, 'roll'), ev(2, 'step')], 0), null);
  const plan = startPlan([ev(1, 'roll'), ev(2, 'step')], 0);
  assert.equal(plan.mode, 'truth');
});

test('the seen marker never moves backwards, and a walk-out costs at most the event you left on', () => {
  assert.equal(nextSeen(5, 3), 5);
  assert.equal(nextSeen(0, 4), 4);
  assert.equal(nextSeen(undefined, 'nope'), 0);
  const feed = [snap(1, 'start'), ev(2, 'roll'), ev(3, 'step'), ev(4, 'step')];
  // an event is marked seen when it starts animating, so leaving during event 3 leaves 3 as the marker
  const plan = startPlan(feed, nextSeen(0, 3));
  assert.equal(plan.missed, 1, 'only the event after the one you walked out on is new');
  assert.equal(plan.mode, 'replay');
});
