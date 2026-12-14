import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { soundBank, cuts } from '../client/src/valley/soundBank.js';
import { underscore } from '../client/src/valley/score.js';
import { dinosaurSound } from '../client/src/valley/dinosaurAudio.js';

// Record each connection and start, without relying on a browser or a speaker.
function recorder() {
  const voices = [];
  const node = {
    connect(next) {
      this.next = next;
      return next;
    },
  };
  const ctx = {
    decodeAudioData: async (bytes) => ({ bytes }),
    createBiquadFilter: () => ({ ...node, frequency: {} }),
    createGain: () => ({ ...node, gain: {} }),
    createBufferSource: () => ({
      ...node,
      playbackRate: {},
      start(...args) {
        voices.push({ source: this, args });
      },
    }),
  };
  const route = (level, pan, channel) => Object.assign(level, { pan, channel });
  const bank = soundBank();
  const play =
    (channel) =>
    (...args) =>
      bank.play(ctx, channel, route, ...args);
  return { bank, ctx, play, voices };
}

test('a pending bank falls back immediately and never replays the missed roar after decoding', async (t) => {
  let release;
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    (url) =>
      new Promise((resolve) => {
        release = async () => resolve(new Response(await readFile(url)));
      })
  );
  const { bank, ctx, play, voices } = recorder();
  const effects = play('effects');
  const tone = t.mock.fn();
  const dino = dinosaurSound(tone, () => {}, effects);
  const rex = { id: 'rex', species: 'tyrannosaurus', mode: 'alert', x: 6, z: 0 };
  const me = { x: 0, z: 0, yaw: 0 };
  const ready = bank.load(ctx);
  const second = bank.load(ctx);
  dino.danger(rex, me, 10);
  assert.equal(tone.mock.calls[0].arguments[0], 10);
  await release();
  assert.ok(await ready);
  assert.ok(await second);
  assert.ok(await bank.load(ctx));
  assert.equal(fetch.mock.callCount(), 1);
  dino.danger(rex, me, 11);
  assert.equal(voices.length, 0);

  dino.danger(null, me, 12);
  dino.danger(rex, me, 17);
  assert.equal(voices.length, 1);
  const [{ source, args }] = voices;
  assert.ok(source.buffer.bytes.byteLength > 0);
  assert.deepEqual(args, [17, ...cuts.roar]);
  assert.ok(source.next.pan > 0);
  assert.equal(source.next.channel, 'effects');
});

test('offline, unsuccessful and undecodable responses remain retryable', async (t) => {
  const { bank, ctx, play, voices } = recorder();
  let attempt = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++attempt === 1) throw Error('offline');
    return new Response('sample', { status: attempt === 2 ? 404 : 200 });
  });
  const decode = t.mock.method(ctx, 'decodeAudioData', async () => {
    if (attempt < 4) throw Error('decode failed');
    return {};
  });
  for (let i = 0; i < 3; i++) {
    assert.equal(await bank.load(ctx), false);
    assert.equal(play('music')('cello', 1, 0.8), false);
  }
  assert.equal(voices.length, 0);
  assert.ok(await bank.load(ctx));
  assert.equal(decode.mock.callCount(), 2);
  assert.equal(play('music')('cello', 3, 0.8), true);
  assert.equal(voices.length, 1);
});

test('a filtered call and an overlapping score cue keep independent gains, pan, pitch and source slices', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('sample'));
  const { bank, ctx, play, voices } = recorder();
  assert.ok(await bank.load(ctx));
  play('ambient')('bellow', 8.5, 0.35, 0.7, 0.75, 1100);
  play('music')('steel', 8.75, 0.09, -0.6);
  const [a, b] = voices;
  assert.equal(a.source.buffer, b.source.buffer);
  assert.deepEqual(a.args, [8.5, ...cuts.bellow]);
  assert.deepEqual(b.args, [8.75, ...cuts.steel]);
  assert.equal(a.source.playbackRate.value, 0.75);
  assert.equal(b.source.playbackRate.value, 1);
  assert.equal(a.source.next.frequency.value, 1100);
  const call = a.source.next.next,
    music = b.source.next;
  assert.deepEqual([call.gain.value, call.pan, call.channel], [0.35, 0.7, 'ambient']);
  assert.deepEqual([music.gain.value, music.pan, music.channel], [0.09, -0.6, 'music']);
  let end = 0;
  for (const [start, length] of Object.values(cuts)) {
    assert.ok(start >= end && length > 0, 'cue overlaps the previous recording');
    end = start + length + 0.124;
  }
});

test('the score keeps rests and alternating accents, with a synthesized beat when samples are unavailable', (t) => {
  const samples = [];
  const tone = t.mock.fn(),
    noise = t.mock.fn();
  const play = (name, at, gain, pan, rate) => {
    assert.ok(Object.hasOwn(cuts, name) && gain > 0 && Math.abs(pan) <= 1 && rate > 0);
    samples.push({ name, at, gain, pan, rate });
    return true;
  };
  const score = (zone, tick) => underscore(zone, 10 + tick / 2, tick, play, tone, noise);
  score('camp', 0);
  const camp = samples.splice(0);
  score('grass', 0);
  assert.ok(camp.find((s) => s.name === 'cello').gain < samples.find((s) => s.name === 'cello').gain);
  samples.length = 0;
  score('grass', 24);
  assert.equal(samples.length, 0);
  for (let tick = 0; tick < 16; tick++) score('rival', tick);
  const pulses = samples.filter((s) => s.name === 'pulse');
  assert.deepEqual(
    pulses.map((s) => s.at),
    [10, 11.5, 13, 14, 15.5, 16.5]
  );
  assert.ok(pulses[0].pan > 0 && pulses[1].pan < 0);
  assert.equal(noise.mock.callCount(), 0);
  underscore('hunt', 23, 0, () => false, tone, noise);
  assert.equal(noise.mock.calls[0].arguments[0], 23);
});
