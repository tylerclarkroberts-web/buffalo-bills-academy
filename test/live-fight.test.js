import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeFight } from '../client/src/barn/liveFight.js';

test('late fight polls cannot rewind the moves or reopen a finished fight', () => {
  const hit = { hp: [20, 8] }, venom = { type: 'venom', hp: [20, 0] };
  const first = { id: 'fight', live: true, from: 0, rounds: [hit] };
  const advanced = mergeFight(first, { id: 'fight', live: true, from: 1, rounds: [venom] });
  assert.deepEqual(advanced.rounds, [hit, venom]);
  assert.equal(mergeFight(advanced, first), advanced);

  const finished = mergeFight(advanced, { id: 'fight', live: false, from: 2, rounds: [], result: 'won', xpEarned: 9 });
  assert.equal(finished.result, 'won');
  assert.equal(finished.xpEarned, 9);
  assert.equal(mergeFight(finished, advanced), finished);

  const next = { id: 'next', live: true, from: 0, rounds: [] };
  assert.deepEqual(mergeFight(finished, next), next);
});
