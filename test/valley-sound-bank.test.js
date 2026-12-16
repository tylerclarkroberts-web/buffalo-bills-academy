import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { soundBank, cuts, sessionBank, sessionCuts, fieldBank, fieldCuts } from '../client/src/valley/soundBank.js';
import { lyriaBank, LYRIA_TRACKS } from '../client/src/valley/lyriaBank.js';
import { sfxBank, VALLEY_SFX, VALLEY_CC0_SFX } from '../client/src/valley/sfxBank.js';
import { soundscape } from '../client/src/valley/audio.js';
import { ritualAudio } from '../client/src/mines/ritualAudio.js';
import { foremanStoryAudio } from '../client/src/mines/foremanAudio.js';
import { underscore } from '../client/src/valley/score.js';
import { biomeAmbience, fieldSounds, forestSound } from '../client/src/valley/fieldSounds.js';
import { dinosaurSound } from '../client/src/valley/dinosaurAudio.js';
import { conditions } from '../server/valley/catalog.js';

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

test('footfalls fade to silence before the long crash, without trimming the same cut for a bite', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('sample'));
  const { ctx, bank, play, voices } = recorder();
  const envelope = [];
  const gain = ctx.createGain;
  ctx.createGain = () => ({
    ...gain(),
    gain: {
      setValueAtTime: (...args) => envelope.push(args),
      linearRampToValueAtTime: (...args) => envelope.push(args),
      exponentialRampToValueAtTime: (...args) => envelope.push(args),
    },
  });
  await bank.load(ctx);
  play('ambient')('step2', 2, 0.25, -0.3, 0.75, 920, { offset: 0.5, decay: 0.5 });
  play('effects')('step2', 3, 0.25, 0.3, 1.74);
  assert.deepEqual(voices[0].args, [2, cuts.step2[0] + 0.5, 0.375]);
  assert.deepEqual(envelope, [[0, 2], [0.25, 2.025], [0.0025, 2.475], [0, 2.5]]);
  assert.deepEqual(voices[1].args, [3, ...cuts.step2]);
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

test('the separate session recording keeps its own slices and leaves warning samples available on failure', async (t) => {
  const { bank, ctx, voices, play } = recorder();
  const session = sessionBank();
  let missing = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (missing && url.pathname.endsWith('shaft-session.mp3')) return new Response(null, { status: 404 });
    return new Response(await readFile(url));
  });
  assert.deepEqual(await Promise.all([bank.load(ctx), session.load(ctx)]), [true, false]);
  const route = () => {};
  assert.equal(session.play(ctx, {}, route, 'flight', 0, 1), false);
  assert.ok(play('effects')('roar', 0, 1));
  missing = false;
  assert.ok(await session.load(ctx));
  assert.equal(voices.length, 1);
  let end = 0;
  for (const [name, [start, length]] of Object.entries(sessionCuts)) {
    assert.ok(!Object.hasOwn(cuts, name) && start >= end && length > 0);
    assert.ok(session.play(ctx, {}, route, name, 5, 1));
    assert.deepEqual(voices.at(-1).args, [5, start, length]);
    end = start + length + 0.124;
  }
});

test('spider warns twice on the correct side, even before the samples are ready', () => {
  const p = { x: 0, z: 0, yaw: 0 };
  const s = { wilds: [{ x: -3, z: 0, species: 'chimerarachne', watching: true }] };
  for (const available of [false, true]) {
    const plays = [],
      fallback = [];
    const field = fieldSounds(
      () => {},
      (...args) => fallback.push(args),
      (...args) => {
        plays.push(args);
        return available;
      }
    );
    field.pounce(s, p, 1, { wilds: [] });
    field.pounce(s, p, 1.1, s);
    assert.deepEqual(
      plays.map(([name, at]) => [name, at]),
      [
        ['silk', 1],
        ['hook', 1.18],
      ]
    );
    assert.ok(plays.every((a) => a[3] < 0));
    assert.deepEqual(
      fallback.map((a) => a[0]),
      available ? [] : [1, 1.18]
    );
  }
});

test('a swimming Spinosaurus makes a wake only on a new stroke and stops when the miner dives', () => {
  const calls = [];
  const dino = dinosaurSound(
    () => {},
    () => {},
    (name) => {
      calls.push(name);
      return true;
    }
  );
  const p = { x: 0, z: 0, yaw: 0 };
  for (let i = 0; i <= 24; i++) {
    const d = { id: 1, species: 'spinosaurus', swimming: true, x: 1 + i * 0.6, z: 2 };
    p.dive = i > 13 ? 1 : 0;
    dino.ambient({ time: i / 10, dinosaurs: [d] }, p, i / 10, true);
  }
  assert.deepEqual(calls, ['wake', 'tail']);
});

test('field beds overlap, stop for a stalk and keep rain independent of the insect chorus', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(await readFile(url)));
  const { ctx, voices } = recorder();
  const bank = fieldBank(),
    forest = forestSound(bank);
  const start = ctx.createGain;
  const gains = [];
  ctx.createGain = () => {
    const node = start();
    node.gain.setTargetAtTime = (value, at) => gains.push([value, at]);
    return node;
  };
  const frame = (at, night = false, quiet = false, weather = 'clear') => {
    ctx.currentTime = at;
    return forest.update(ctx, {}, { night, weather }, false, quiet);
  };
  assert.equal(frame(0), false);
  assert.ok(await bank.load(ctx));
  assert.equal(voices.length, 0);
  assert.equal(frame(1), true);
  frame(12);
  assert.equal(voices.length, 1);
  frame(12.2);
  assert.deepEqual(
    voices.map((v) => v.args),
    [
      [1, ...fieldCuts.canopy],
      [12.2, ...fieldCuts.canopy],
    ]
  );
  frame(14, true);
  assert.deepEqual(voices.at(-1).args, [14, ...fieldCuts.swamp]);
  frame(16, true, true);
  assert.deepEqual(gains.at(-1), [0, 16]);
  frame(33, true, true);
  assert.equal(voices.length, 3);
  frame(34, true, true, 'rain');
  assert.deepEqual(voices.at(-1).args, [34, ...fieldCuts.rain]);
  assert.ok(voices.at(-1).source.next.next.gain.value > 0);
  frame(35, true, false, 'storm');
  assert.equal(voices.length, 4);
  assert.ok(gains.at(-1)[0] > 0);
  forest.reset();
  frame(36, true);
  assert.equal(voices.length, 5);
  assert.ok(voices.every((v) => !v.source.loop));
});

test('lyriaBank rejects SPA HTML and 404s, remains retryable, and plays with envelope and 1-arg start', async (t) => {
  const voices = [];
  const gainEvents = [];
  const node = {
    connect(next) {
      this.next = next;
      return next;
    },
  };
  const ctx = {
    decodeAudioData: async () => ({ duration: 24 }),
    createBiquadFilter: () => ({ ...node, frequency: {} }),
    createStereoPanner: () => ({ ...node, pan: {} }),
    createGain: () => ({
      ...node,
      gain: {
        setValueAtTime: (...args) => gainEvents.push(['set', ...args]),
        linearRampToValueAtTime: (...args) => gainEvents.push(['ramp', ...args]),
      },
    }),
    createBufferSource: () => ({
      ...node,
      start(...args) {
        voices.push({ action: 'start', args, source: this });
      },
      stop(...args) {
        voices.push({ action: 'stop', args, source: this });
      },
    }),
  };

  let htmlFallback = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/hunt.mp3') && htmlFallback) {
      return new Response('<html>SPA fallback</html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    if (url.endsWith('/hunt.mp3')) {
      return new Response('audio-bytes', { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    }
    return new Response(null, { status: 404 });
  });

  const bank = lyriaBank('/valley/lyria/', { hunt: LYRIA_TRACKS.hunt, overworld: LYRIA_TRACKS.overworld });
  assert.equal(await bank.load(ctx), false);
  assert.equal(bank.has('hunt'), false);
  assert.equal(bank.play(ctx, {}, 'hunt', 5, 0.26), null);

  htmlFallback = false;
  assert.equal(await bank.load(ctx), true);
  assert.equal(bank.has('hunt'), true);
  assert.equal(bank.has('overworld'), false);

  const destination = {};
  const playing = bank.play(ctx, destination, 'hunt', 10, 0.26, { pan: -0.25, cutoff: 1800 });
  assert.equal(playing.name, 'hunt');
  assert.equal(playing.end, 34);
  assert.deepEqual(voices[0].args, [10]);
  assert.equal(voices[1].action, 'stop');
  assert.ok(voices[1].args[0] > 34);
  assert.equal(voices[0].source.next.frequency.value, 1800);
  assert.equal(voices[0].source.next.next.next.pan.value, -0.25);
  assert.equal(voices[0].source.next.next.next.next, destination);
  assert.deepEqual(gainEvents, [
    ['set', 0, 10],
    ['ramp', 0.26, 12.5],
    ['set', 0.26, 30],
    ['ramp', 0, 34],
  ]);
});

test('soundscape cues the gate and plays the procedural score if recordings are missing', async (t) => {
  const { ctx, oscStarts } = mixerContext(t, []);
  const mix = soundscape();
  await mix.enable(ctx);
  mix.cue('gate');
  assert.ok(oscStarts.length >= 1, 'gate cue schedules oscillator on effects');
  const before = oscStarts.length;
  mix.update(
    { time: 1, wilds: [], weather: 'clear', night: false, safe: false, haul: [], items: {}, dinosaurs: [] },
    { id: 'me', x: 0, z: 100, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 }
  );
  assert.ok(oscStarts.length > before, 'procedural underscore plays when Lyria is unavailable');
});

async function scoreMixer(t) {
  const { ctx, started, oscStarts } = mixerContext(t, ['.mp3']);
  const bank = lyriaBank();
  const tracks = t.mock.method(bank, 'play');
  const mix = soundscape(bank, { load: async () => false, has: () => false, play: () => false });
  await mix.enable(ctx);
  await bank.load(ctx);
  const frame = (time, state = {}, miner = {}) => {
    ctx.currentTime = time;
    mix.update(
      { time, wilds: [], weather: 'clear', safe: false, haul: [], items: {}, dinosaurs: [], ...state },
      { id: 'me', x: 0, z: 100, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0, ...miner }
    );
  };
  const plays = () => tracks.mock.calls.map(({ result }) => result.name);
  const cutsPlayed = ([offset, length]) => started.filter((args) => args[1] === offset && args[2] === length);
  return { mix, frame, plays, tracks, cutsPlayed, oscStarts };
}

test('a minute running across camp, water and weather keeps one song through passing threats', async (t) => {
  const { frame, plays, tracks, cutsPlayed, oscStarts } = await scoreMixer(t);
  frame(0);
  const song = tracks.mock.calls[0].result;
  const cancel = t.mock.method(song.gain, 'cancelScheduledValues');
  const bug = { id: 'w1', x: 2, z: 100, species: 'arthropleura' };
  frame(1, { wilds: [{ ...bug, watching: true }] });
  frame(2, { wilds: [{ ...bug, wind: 1, aim: { x: 0, z: 100 } }] });
  assert.ok(oscStarts.includes(2), 'the warning sounds on the first dangerous snapshot');
  frame(3, { hunt: 'w1', wilds: [bug] });
  frame(4);
  for (let time = 5; time <= 60; time++) {
    frame(
      time,
      { safe: time < 16, night: time >= 16 && time < 38, weather: time >= 49 ? 'ash' : 'clear' },
      { running: true, x: time * 3, dive: time >= 38 && time < 49 ? 1 : 0 }
    );
  }
  assert.equal(cancel.mock.callCount(), 0);
  assert.deepEqual(plays(), ['overworld']);
  assert.equal(cutsPlayed(fieldCuts.camp).length + cutsPlayed(fieldCuts.dusk).length, 0);
  frame(120, { weather: 'rift' });
  assert.deepEqual(plays(), ['overworld', 'cataclysm']);
});

test('a sustained hunt crossfades from the current level and a contest survives a brief break', async (t) => {
  const { frame, plays, tracks } = await scoreMixer(t);
  frame(0);
  const { gain } = tracks.mock.calls[0].result;
  gain.value = 0.12; // Partway through the opening swell.
  const cancel = t.mock.method(gain, 'cancelScheduledValues');
  const hold = t.mock.method(gain, 'setValueAtTime');
  const fade = t.mock.method(gain, 'linearRampToValueAtTime');
  const bug = { id: 'w1', x: 2, z: 100, species: 'arthropleura' };
  const hunt = { hunt: 'w1', wilds: [bug] };
  const contest = { ...hunt, wilds: [{ ...bug, contest: { id: 'p2' } }] };
  frame(1, hunt);
  frame(2.9, hunt);
  assert.deepEqual(plays(), ['overworld']);
  frame(3, hunt);
  assert.deepEqual(cancel.mock.calls[0].arguments, [3]);
  assert.deepEqual(hold.mock.calls[0].arguments, [0.12, 3]);
  assert.deepEqual(fade.mock.calls[0].arguments, [0, 6]);
  frame(8, contest);
  frame(10, contest);
  frame(11);
  frame(14, contest);
  frame(17, contest);
  frame(40, contest);
  frame(43, hunt);
  frame(45, hunt);
  assert.deepEqual(plays(), ['overworld', 'hunt', 'rival']);
  frame(65, hunt);
  assert.deepEqual(plays(), ['overworld', 'hunt', 'rival', 'hunt']);
});

test('a short dip cannot take the next song, but settling underwater still brings in the muffled cue', async (t) => {
  const { frame, plays, tracks, cutsPlayed } = await scoreMixer(t);
  frame(0, { night: true });
  assert.equal(cutsPlayed(fieldCuts.dusk).length, 1);
  frame(120, {}, { dive: 1 });
  frame(122);
  frame(124, {}, { dive: 1 });
  frame(127, {}, { dive: 1 });
  assert.deepEqual(plays(), []);
  frame(128, {}, { dive: 1 });
  assert.deepEqual(plays(), ['den']);
  assert.equal(tracks.mock.calls[0].arguments[5].cutoff, 620);
});

test('a predator can lose and regain sight without restarting pursuit music, and pause clears the wait', async (t) => {
  const { mix, frame, cutsPlayed, plays } = await scoreMixer(t);
  const rex = { id: 'rex', species: 'tyrannosaurus', x: 3, z: 110, targeting: true, mode: 'chase' };
  const chase = { dinosaurs: [rex] };
  frame(0, { safe: true });
  frame(1, chase);
  frame(2, chase);
  assert.equal(cutsPlayed(sessionCuts.flight).length, 0);
  frame(3, chase);
  frame(5, { dinosaurs: [{ ...rex, mode: 'search' }] });
  frame(8, chase);
  frame(11, chase);
  assert.deepEqual(cutsPlayed(sessionCuts.flight), [[3, ...sessionCuts.flight]]);
  assert.deepEqual(plays(), []);
  mix.pause();
  frame(12, { safe: true });
  assert.equal(cutsPlayed(fieldCuts.camp).length, 2);
});

test('sfxBank trims encoder silence via onset, rejects HTML/404s, remains retryable, and uses 2-arg start', async (t) => {
  const voices = [];
  const node = {
    connect(next) {
      this.next = next;
      return next;
    },
  };
  const samples = new Float32Array(4410);
  samples.fill(1, 2221);
  const ctx = {
    decodeAudioData: async () => ({
      sampleRate: 44100,
      getChannelData: () => samples,
    }),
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

  let htmlFallback = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/mineGate.mp3') && htmlFallback) {
      return new Response('<html>SPA fallback</html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    if (url.endsWith('/mineGate.mp3')) {
      return new Response('sfx-bytes', { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    }
    return new Response(null, { status: 404 });
  });

  const bank = sfxBank('/valley/sfx/', { mineGate: VALLEY_SFX.mineGate, punchClock: VALLEY_SFX.punchClock });
  const route = (level, pan, channel) => Object.assign(level, { pan, channel });
  assert.equal(await bank.load(ctx), false);
  assert.equal(bank.has('mineGate'), false);
  assert.equal(bank.play(ctx, {}, route, 'mineGate', 3, 0.36), false);

  htmlFallback = false;
  assert.equal(await bank.load(ctx), true);
  assert.equal(bank.has('mineGate'), true);
  assert.equal(bank.has('punchClock'), false);

  assert.equal(bank.play(ctx, 'effects', route, 'mineGate', 4.5, 0.36, -0.2, 0.95, 1600), true);
  assert.equal(voices.length, 1);
  assert.equal(voices[0].args.length, 2);
  assert.equal(voices[0].args[0], 4.5);
  assert.ok(Math.abs(voices[0].args[1] - (2221 - 16) / 44100) < 1e-6);
  assert.equal(voices[0].source.playbackRate.value, 0.95);
  assert.equal(voices[0].source.next.frequency.value, 1600);
  assert.deepEqual([voices[0].source.next.next.gain.value, voices[0].source.next.next.pan], [0.36, -0.2]);

  // Ambient beds keep onset = 0 so their 2s equal-power fade-in is preserved, and expose duration().
  const bedSamples = new Float32Array(44100 * 14);
  bedSamples.fill(0.5, 44100);
  const bedCtx = {
    ...ctx,
    decodeAudioData: async () => ({
      sampleRate: 44100,
      duration: 14,
      getChannelData: () => bedSamples,
    }),
  };
  t.mock.method(globalThis, 'fetch', async () => new Response('bed-bytes', { status: 200 }));
  const bedBank = sfxBank('/valley/sfx/', { ambJungle: VALLEY_CC0_SFX.ambJungle });
  assert.equal(await bedBank.load(bedCtx), true);
  assert.equal(bedBank.duration('ambJungle'), 14);
  voices.length = 0;
  assert.equal(bedBank.play(bedCtx, 'ambient', route, 'ambJungle', 6, 0.16), true);
  assert.deepEqual(voices[0].args, [6, 0]);
});

test('fieldSounds routes bug classes, non-spider pounces, and dino breaths/meals while keeping fallbacks', () => {
  const plays = [];
  const noises = [];
  let available = true;
  const field = fieldSounds(
    () => {},
    (...args) => noises.push(args),
    (...args) => {
      plays.push(args);
      return available;
    }
  );
  const p = { x: 0, z: 0, yaw: 0, hp: 100 };

  // Marine, winged, and terrestrial nearby wild bugs.
  field.ambient({ safe: false, wilds: [{ x: 3, z: 0, species: 'isotelus' }] }, p, 3, { wilds: [] }, false);
  field.ambient({ safe: false, wilds: [{ x: 3, z: 0, species: 'hallucinochrysa' }] }, p, 6, { wilds: [] }, false);
  field.ambient({ safe: false, wilds: [{ x: 3, z: 0, species: 'arthropleura' }] }, p, 9, { wilds: [] }, false);

  // Non-spider pounce uses mandibleSnap; spider pounce still uses silk/hook.
  field.pounce({ wilds: [{ x: 2, z: 0, species: 'arthropleura', watching: true }] }, p, 10, { wilds: [] });
  field.pounce({ wilds: [{ x: 2, z: 0, species: 'chimerarachne', watching: true }] }, p, 11, { wilds: [] });

  // Raptor & Spinosaurus stalking breath + dinosaur meal crunch.
  field.ambient(
    {
      safe: false,
      wilds: [],
      dinosaurs: [
        { id: 'r1', species: 'velociraptor', stalking: true, x: 5, z: 0, fade: 1, pack: 1 },
        { id: 's1', species: 'spinosaurus', mode: 'search', meal: true, x: 6, z: 0, fade: 1 },
      ],
    },
    p,
    12,
    { wilds: [], animals: [] },
    false
  );

  assert.deepEqual(
    plays.map(([name]) => name),
    ['carapaceWet', 'bugBuzz', 'chitinClick', 'mandibleSnap', 'mandibleSnap', 'silk', 'hook', 'raptorHiss', 'throat', 'dinoCrunch']
  );

  // Procedural noise fallback triggers when SFX aren't loaded yet.
  plays.length = 0;
  noises.length = 0;
  available = false;
  field.pounce({ wilds: [{ x: 2, z: 0, species: 'arthropleura', watching: true }] }, p, 14, { wilds: [] });
  assert.equal(noises.length, 2);
});

function mixerContext(t, assets = ['valley-sounds.mp3']) {
  const prevDocument = globalThis.document;
  globalThis.document = { hidden: false };
  t.after(() => {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  });

  const started = [];
  const oscStarts = [];
  const noiseStarts = [];
  const makeGain = () => ({
    gain: {
      value: 1,
      cancelScheduledValues() {},
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
    },
    connect(n) {
      return n;
    },
    disconnect() {},
  });
  const ctx = {
    state: 'running',
    currentTime: 5,
    sampleRate: 48000,
    destination: {},
    resume: async () => {},
    decodeAudioData: async () => ({ duration: 60 }),
    createGain: makeGain,
    createDelay: () => ({ delayTime: {}, connect(n) { return n; } }),
    createBiquadFilter: () => ({
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
      type: '',
      connect(n) { return n; },
    }),
    createStereoPanner: () => ({ pan: { value: 0, setTargetAtTime() {} }, connect(n) { return n; } }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createOscillator: () => ({
      type: 'sine',
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      start: (at) => oscStarts.push(at),
      stop() {},
      connect(n) { return n; },
    }),
    createBufferSource: () => ({
      playbackRate: {},
      start(...args) {
        started.push(args);
        if (args.length <= 2 && !this.buffer?.duration) noiseStarts.push(args);
      },
      stop() {},
      connect(n) { return n; },
    }),
  };

  t.mock.method(globalThis, 'fetch', async (url) => {
    if (assets.some((asset) => String(url).endsWith(asset))) return new Response('bank-bytes', { status: 200 });
    return new Response(null, { status: 404 });
  });

  const noLyria = { load: async () => false, has: () => false, play: () => null };
  return { ctx, started, oscStarts, noiseStarts, noLyria };
}

test('the time machine follows the punch and a reversing cart, including each end stop', async t => {
  const { ctx, noLyria, oscStarts } = mixerContext(t, []);
  const clips = [];
  const mix = soundscape(noLyria, {
    load: async () => true,
    play(_ctx, channel, route, name, time, gain, pan, rate) {
      clips.push({ name, channel, rate });
      return true;
    },
  });
  await mix.enable(ctx);
  const move = (distance, progress, ride = true) => {
    ctx.currentTime += .25;
    mix.tunnel(distance, progress, ride);
  };
  move(0, 0, false);
  move(77, 0, false);
  move(110, 0, false);
  assert.equal(clips.length, 0, 'walking past the nursery does not open the machine');
  for (const progress of [.1, .25, .63, .9, 1]) move(110, progress, false);
  assert.deepEqual(clips.map(c => c.name), ['mineGate', 'railJoint1']);

  mix.stopScene();
  clips.length = 0;
  for (const distance of [0, 74, 78, 88, 88, 81, 73, 72, 79, 97, 101]) move(distance, 0);
  assert.deepEqual(clips.map(c => c.name), ['mineGate', 'mineGate', 'fieldHit', 'mineGate', 'railJoint1']);
  assert.ok(clips[1].rate < clips[0].rate, 'closing has a lower pitch');
  const before = oscStarts.length;
  mix.sceneCue('charge');
  mix.sceneCue('rift');
  mix.sceneCue('shut');
  assert.deepEqual(clips.slice(-2).map(c => c.name), ['timeRift', 'railJoint0']);
  assert.equal(clips.at(-1).channel, clips.at(-2).channel, 'a skip cuts the portal and cage together');
  assert.ok(oscStarts.length > before);
  mix.disable();
  mix.sceneCue('rift');
  move(75, 0);
  assert.equal(clips.at(-1).name, 'railJoint0');
});

test('bug warns at the plate, falls only after confirmation and chirps on a safe return', t => {
  const { ctx } = mixerContext(t, []);
  Object.assign(document, { addEventListener() {}, removeEventListener() {} });
  // Record the pitch curves of the little reed, independently of music or
  // optional recordings. A muted or missing score must not swallow the call.
  const calls = [];
  ctx.createPeriodicWave = () => ({});
  const oscillator = ctx.createOscillator;
  ctx.createOscillator = () => {
    const pitches = [];
    return {
      ...oscillator(), detune: {},
      setPeriodicWave() { calls.push(pitches); },
      frequency: {
        setValueAtTime(hz) { pitches.push(hz); },
        exponentialRampToValueAtTime(hz) { pitches.push(hz); },
      },
    };
  };
  const levels = { music: 0, effects: 90, ambient: 0 };
  for (const still of [false, true]) {
    const score = ritualAudio(ctx, levels, still);
    const tick = elapsed => score.tick({ elapsed });
    score.cue({ phase: 'trap' });
    tick(still ? .65 : 1.25);
    tick(still ? .72 : 1.32);
    assert.equal(calls.length, 2, 'a single double pip');
    calls.length = 0;
    score.cue({ phase: 'saving' });
    tick(2);
    assert.deepEqual(calls, []);
    score.cue({ phase: 'fall' });
    tick(still ? .04 : 1.35);
    tick(still ? .4 : 2.45);
    assert.equal(calls.length, still ? 1 : 2);
    assert.ok(calls.at(-1).at(-1) < calls[0][0]);
    calls.length = 0;
    score.cue({ phase: 'fall' });
    tick(still ? .46 : 3);
    assert.deepEqual(calls, [], 'unmuting after impact does not replay the cry');
    score.dispose();
  }
  const office = foremanStoryAudio(ctx, levels);
  office.arrive(false);
  assert.deepEqual(calls, []);
  office.arrive(true);
  assert.equal(calls.length, 2);
  assert.ok(calls.at(-1).at(-1) > calls[0][0]);
  office.dispose();
});

test('the camp mixer plays a short contact only while the walker can be seen', async (t) => {
  const { ctx, started, noLyria } = mixerContext(t);
  const mix = soundscape(noLyria);
  await mix.enable(ctx);
  const frame = (time, x, hidden) => {
    ctx.currentTime = time;
    const d = { id: 'giant', species: 'brontosaurus', x, z: 0, speed: 1.42, fade: 1 };
    mix.update(
      { time, weather: 'clear', safe: true, dinosaurs: [d], wilds: [], haul: [], items: {} },
      { x: 66, z: 0, yaw: 0, hp: 100, partner: { hp: 50 } },
      undefined,
      undefined,
      hidden
    );
  };
  const steps = () => started.filter((args) => args.length === 3 && args[1] < cuts.roar[0]);
  for (let i = 0; i < 60; i++) frame(10 + i / 10, 75 + i * 0.142, i < 30);
  assert.equal(steps().length, 1);
  const [[at, offset, length]] = steps();
  assert.ok(at > 15 && offset > 0.4 && length < 0.45);
});

test('camp weather follows fresh flashes, varies cracks vs distant rolls without synth overlays, and keeps volcano rumbles at the vents', async (t) => {
  const { ctx, noiseStarts, noLyria } = mixerContext(t);
  const clips = [];
  const mix = soundscape(noLyria, {
    load: async () => true,
    has: () => false,
    play(_ctx, _channel, _route, name, at, gain, pan, rate, cutoff) {
      clips.push({ name, at, gain, pan, rate, cutoff });
      return true;
    },
  });
  await mix.enable(ctx);
  const frame = (time, camp = true) => {
    ctx.currentTime = time;
    mix.update(
      { time, ...conditions(time), safe: camp, dinosaurs: [], wilds: [], haul: [], items: {} },
      { x: camp ? 0 : 575, z: camp ? 8 : -568, yaw: 0, hp: 100, partner: { hp: 50 } }
    );
  };
  frame(1206);
  frame(1215);
  assert.equal(clips.length, 0);
  for (const strike of [1232, 1241, 1250, 1267]) {
    frame(strike - 0.1);
    const beforeStrikeNoise = noiseStarts.length;
    frame(strike);
    assert.equal(noiseStarts.length, beforeStrikeNoise, 'no synthetic noise layered over thunder clip at ' + strike);
    frame(strike + 0.1);
  }
  const thunderClips = clips.filter((c) => c.name.startsWith('thunder'));
  assert.equal(thunderClips.length, 4, 'every fresh flash triggers a close crack or distant roll');
  assert.ok(thunderClips.some((c) => c.name.startsWith('thunderRoll')), 'includes distant rolling thunder');
  for (let i = 0; i < 600; i++) frame(1840 + i / 10);
  assert.equal(clips.filter((c) => c.name.startsWith('volcanoRumble')).length, 0, 'no volcanic rumbles at camp');
  for (let i = 0; i < 600; i++) frame(1900 + i / 10, false);
  const rumbles = clips.filter((c) => c.name.startsWith('volcanoRumble'));
  assert.ok(rumbles.length >= 3);
  assert.ok(new Set(rumbles.map((r) => r.name)).size >= 2, 'rotates multiple volcano rumble recordings');
  for (let i = 1; i < rumbles.length; i++) assert.ok(rumbles[i].at - rumbles[i - 1].at > 5);
});

test('biomeAmbience switches beds by region, hushing jungle and marsh during stalking while keeping wind and river', () => {
  const gains = new Map();
  const plays = [];
  const makeGain = () => {
    const g = {
      value: 0,
      setTargetAtTime(v) {
        this.value = v;
      },
    };
    return { gain: g, connect(n) { return n; } };
  };
  const ac = {
    currentTime: 10,
    createGain() {
      const node = makeGain();
      return node;
    },
    createStereoPanner: () => ({ pan: { value: 0, setTargetAtTime(v) { this.value = v; } }, connect(n) { return n; } }),
  };
  const sfx = {
    has: () => true,
    duration: () => 14,
    play(_ac, dest, _route, name, at) {
      plays.push({ name, at, dest });
      gains.set(name, dest.gain.value);
      return true;
    },
  };
  const biomes = biomeAmbience(sfx);
  // Amberwood (jungle) by day
  let status = biomes.update(ac, {}, { weather: 'clear', night: false, safe: false, sea: 0 }, { x: 180, z: 180, yaw: 0, depth: 0, dive: 0 }, () => 0, false, false);
  assert.ok(plays.some((p) => p.name === 'ambJungle') && gains.get('ambJungle') > 0.1);
  assert.equal(status.hasWind, false);
  // Stalking quiet silences jungle bed
  biomes.update(ac, {}, { weather: 'clear', night: false, safe: false, sea: 0 }, { x: 180, z: 180, yaw: 0, depth: 0, dive: 0 }, () => 0, false, true);
  assert.equal(plays.find((p) => p.name === 'ambJungle').dest.gain.value, 0);
  // Cinder Ridge storm activates wind bed; Dead Sea activates coast bed; Boot Marsh activates marsh; river proximity activates river
  ac.currentTime = 25;
  status = biomes.update(ac, {}, { weather: 'storm', night: false, safe: false, sea: 0 }, { x: 520, z: -520, yaw: 0, depth: 0, dive: 0 }, () => 0, false, true);
  assert.equal(status.hasWind, true);
  assert.ok(plays.some((p) => p.name === 'ambWind'));
  status = biomes.update(ac, {}, { weather: 'clear', night: false, safe: false, sea: 0 }, { x: -180, z: -180, yaw: 0, depth: 0, dive: 0 }, () => 0, false, false);
  assert.equal(status.hasCoast, true);
  assert.ok(plays.some((p) => p.name === 'ambCoast'));
  status = biomes.update(ac, {}, { weather: 'clear', night: false, safe: false, sea: 0 }, { x: -120, z: 120, yaw: 0, depth: 0, dive: 0 }, () => 0.4, false, false);
  assert.equal(status.hasRiver, true);
  assert.ok(plays.some((p) => p.name === 'ambMarsh'));
  assert.ok(plays.some((p) => p.name === 'ambRiver'));
});

test('soundscape routes VALLEY_SFX clips, CC0 foley without synth noise overlays, and falls back to bank cuts for herbivore dino calls', async (t) => {
  const { ctx, started, oscStarts, noLyria } = mixerContext(t);
  const noSfx = { load: async () => false, has: () => false, play: () => false };
  const fallbackMix = soundscape(noLyria, noSfx);
  await fallbackMix.enable(ctx);
  fallbackMix.update(
    {
      time: 1,
      wilds: [],
      weather: 'clear',
      night: false,
      safe: false,
      haul: [],
      items: {},
      dinosaurs: [{ id: 'p1', species: 'parasaurolophus', x: 10, z: 0, mode: 'walk' }],
    },
    { id: 'me', x: 0, z: 0, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 }
  );
  assert.ok(started.some((args) => args.length === 3 && args[1] === cuts.bellow[0]));

  // Loaded sfx path: gate, punch, faunBleat, and crest all route through sfx.play.
  const sfxCalls = [];
  const mockSfx = {
    load: async () => true,
    has: () => true,
    play: (_ctx, _channel, _route, name) => {
      sfxCalls.push(name);
      return true;
    },
  };
  const sfxMix = soundscape(noLyria, mockSfx);
  await sfxMix.enable(ctx);
  sfxMix.sceneCue('wheels');
  sfxMix.sceneCue('wheelsFast');
  sfxMix.sceneCue('joint');
  sfxMix.sceneCue('brake');
  sfxMix.sceneCue('wheels', 0.4);
  sfxMix.sceneCue('wheelsFast', 0.9);
  sfxMix.sceneCue('joint', 0.5);
  sfxMix.sceneCue('brake', 0.6);
  sfxMix.stopScene();
  assert.equal(sfxCalls.filter(n => n === 'mineCart').length, 4);
  sfxMix.cue('gate');
  sfxMix.cue('punch');
  sfxMix.cue('dodge');
  sfxMix.cue('drip');
  sfxMix.cue('landing');
  sfxMix.cue('step');
  sfxMix.cue('wade');
  sfxMix.cue('shipment');
  const oscBeforePlay = oscStarts.length;
  sfxMix.cue('gate');
  sfxMix.cue('dodge');
  assert.equal(oscStarts.length, oscBeforePlay, 'no synth oscillators fired over loaded CC0 gate/dodge clips');
  sfxMix.update(
    { time: 1, wilds: [], weather: 'clear', night: false, safe: false, haul: [], items: {}, dinosaurs: [] },
    { id: 'me', x: 180, z: 180, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 }
  );
  sfxMix.update(
    {
      time: 1.2,
      wilds: [],
      weather: 'clear',
      night: false,
      safe: false,
      haul: [],
      items: {},
      faun: { line: 'Hello', wave: 0 },
      dinosaurs: [{ id: 'p1', species: 'parasaurolophus', x: 10, z: 0, mode: 'walk' }],
    },
    { id: 'me', x: 0, z: 0, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 }
  );
  const miner = { id: 'me', x: -2, z: -75, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 };
  const state = { time: 2, wilds: [], weather: 'clear', night: false, safe: false, haul: [], items: {}, dinosaurs: [] };
  sfxMix.update(state, miner, null, { radio: 2 });
  sfxMix.update(state, miner, null, { radio: 2 });
  assert.equal(sfxCalls.filter(n => n === 'inspector').length, 1);
  sfxMix.update(state, miner, null, { done: true });
  sfxMix.disable();
  sfxMix.sceneCue('wheels');
  assert.equal(sfxCalls.filter(n => n === 'mineCart').length, 5);
  assert.ok(sfxCalls.includes('mineGate'));
  assert.ok(sfxCalls.includes('punchClock'));
  assert.ok(sfxCalls.includes('faunBleat'));
  assert.ok(sfxCalls.includes('crest'));
  assert.ok(sfxCalls.includes('clothDash0') || sfxCalls.includes('clothDash1'));
  assert.ok(sfxCalls.includes('waterDrip0') || sfxCalls.includes('waterDrip1'));
  assert.ok(sfxCalls.includes('bootStep0') || sfxCalls.includes('bootStep1'));
  assert.ok(sfxCalls.includes('wadeStep0') || sfxCalls.includes('wadeStep1'));
  assert.ok(sfxCalls.includes('cardStamp'));
  assert.ok(sfxCalls.includes('ambJungle'));
});
