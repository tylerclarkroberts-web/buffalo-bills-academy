// The Early Shift walk down to the time clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAMBER, PLATFORM, WALK, marker, story, track } from '../client/src/mines/earlyShift.js';

test('the Early Shift track descends to the flat bridge, with a 45–60 second approach to the clock', () => {
  assert.ok((PLATFORM - 2) / WALK >= 45 && PLATFORM / WALK <= 60);
  assert.equal(marker(0), 0);
  assert.equal(marker(PLATFORM), story.length - 1);
  assert.doesNotMatch(story.flat().join(' '), /time machine|time travel|million years/i);
  for (let d = 1; d <= PLATFORM; d++) {
    const a = track(d - 1), b = track(d);
    assert.equal(b.z, -d);
    assert.ok(Math.abs(a.x - b.x) < .5 && Math.abs(a.yaw - b.yaw) < .09);
    assert.ok(d <= CHAMBER ? b.y < a.y : b.y === 0 && b.x === 0);
  }
});
