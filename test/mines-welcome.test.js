// The Early Shift walk down to the time clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAMBER, PLATFORM, WALK, marker, story, track } from '../client/src/mines/earlyShift.js';
import { punchClock } from '../client/src/mines/shaftPayroll.js';
import { MineAudio } from '../client/src/mines/audio.js';

test('the sealed clock tracks sightings per miner, even without browser storage', () => {
  const now = Date.parse('2032-05-01T18:00:00Z'), later = now + 6 * 60 * 60 * 1000;
  const noRoll = () => assert.fail('first sightings and cooldowns are deterministic');
  assert.ok(punchClock('lin', now, noRoll));
  assert.ok(!punchClock('lin', later - 1, noRoll));
  assert.ok(punchClock('dan', later - 1, noRoll));
  assert.ok(!punchClock('lin', later, () => 1 / 3));
  assert.ok(punchClock('lin', later + 1, () => 0.32), 'a missed roll does not restart the cooldown');
  assert.ok(!punchClock('lin', later + 2, noRoll));
});

test('a muted payroll clock never starts the mine sound system', () => {
  const audio = new MineAudio();
  assert.equal(audio.payrollClunk(), undefined);
  assert.equal(audio.ctx, null);
  audio.ctx = { state: 'running' };
  audio.master = {};
  assert.equal(audio.payrollClunk(), undefined);
});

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

test('the railway connects the crack to the intake and keeps the destination for arrival', () => {
  const line = d => story[marker(d)][2];
  assert.match(line(0), /July 1994.*Heeshee Mazode.*Jafar.*Osama Kash/);
  assert.match(line(33), /sky.*crack.*First Acid/);
  assert.match(line(56), /Heeshee ordered.*dozer/);
  assert.match(line(78), /August 3, 1994.*wiring/);
  assert.match(line(87), /Follower sealed.*inspector died/);
  assert.match(line(99), /crushed eggs.*afternoon/);
  assert.match(line(PLATFORM), /blue sky.*First Acid/);
  assert.doesNotMatch(story.flat().join(' '), /heat line|rewind|another (?:me|him)|million years/i);
});
