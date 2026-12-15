import { test } from 'node:test';
import assert from 'node:assert/strict';
import { denLevels, denSound } from '../client/src/valley/denAudio.js';
import { resident } from '../server/valley/den.js';

test('rock muffles the valley, never danger cues, and the inside respects both sliders and stalking silence', () => {
  const sliders = { music: 60, ambient: 40, effects: 80 };
  const doorway = denLevels(sliders, 0.5);
  const deep = denLevels(sliders, 1);
  assert.ok(sliders.music > doorway.music && doorway.music > deep.music);
  assert.ok(sliders.ambient > doorway.ambient && doorway.ambient > deep.ambient);
  assert.equal(deep.effects, 80);
  assert.equal(deep.motif, 60);
  assert.equal(deep.room, 40);
  assert.equal(denLevels({ ...sliders, ambient: 0 }, 1).room, 0);
  assert.equal(denLevels({ ...sliders, music: 0 }, 1).motif, 0);
  assert.deepEqual(denLevels(sliders, 1, true), { ...deep, room: 0, motif: 0 });
  assert.deepEqual(denLevels(sliders), { ...sliders, room: 0, motif: 0 });
});

test('water, timber and the low phrase leave gaps between sounds even on frequent snapshots', (t) => {
  const tone = t.mock.fn();
  const noise = t.mock.fn();
  const play = t.mock.fn(() => false);
  const den = denSound(tone, noise, play);
  for (let i = 0; i < 20; i++) {
    den.room(i / 10);
    den.motif(i / 10);
  }
  assert.equal(tone.mock.callCount(), 4);
  assert.equal(noise.mock.callCount(), 1);
  assert.equal(play.mock.callCount(), 0);
  den.room(3.3);
  assert.equal(play.mock.calls[0].arguments[0], 'scrape');
  assert.ok(noise.mock.callCount() >= 2);
  den.reset();
  den.motif(0);
  assert.equal(tone.mock.calls.at(-2).arguments[0], 0);
});

test('the visitor is heard once on the right side of the camera, never late or after a silenced reveal', (t) => {
  const tone = t.mock.fn();
  const noise = t.mock.fn();
  const play = t.mock.fn(() => false);
  const den = denSound(tone, noise, play);
  const miner = { x: resident.x - 3, z: resident.z, yaw: 0 };
  const frame = (reveal, time, audible = true) => den.reveal({ den: { reveal }, time }, miner, 60, audible);
  frame(1, 0.9);
  frame(1, 1, false);
  frame(1, 1.1);
  frame(2, 2.9);
  assert.equal(play.mock.callCount(), 0);
  frame(3, 3.1);
  den.reset();
  frame(3, 3.2);
  miner.yaw = Math.PI;
  frame(6, 6);
  assert.deepEqual(play.mock.calls.map(({ arguments: [sample, at, , pan] }) => [sample, at, Math.sign(pan)]), [
    ['silk', 60, 1],
    ['silk', 60, -1],
  ]);
  assert.equal(noise.mock.callCount(), 4);
  assert.equal(tone.mock.callCount(), 2);
});

test('motifPlay replaces the procedural den tones when ready and falls back when absent', (t) => {
  const tone = t.mock.fn();
  const noise = t.mock.fn();
  const play = t.mock.fn(() => false);
  let ready = true;
  const motifPlay = t.mock.fn(() => ready);
  const den = denSound(tone, noise, play, motifPlay);

  den.motif(1);
  den.motif(10);
  assert.equal(motifPlay.mock.callCount(), 1);
  assert.equal(tone.mock.callCount(), 0);

  ready = false;
  den.motif(50);
  assert.equal(motifPlay.mock.callCount(), 2);
  assert.equal(tone.mock.callCount(), 2);
});
