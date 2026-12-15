import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { soundBank, cuts, sessionBank, sessionCuts, fieldBank, fieldCuts } from '../client/src/valley/soundBank.js';
import { lyriaBank, LYRIA_TRACKS } from '../client/src/valley/lyriaBank.js';
import { sfxBank, VALLEY_SFX } from '../client/src/valley/sfxBank.js';
import { soundscape } from '../client/src/valley/audio.js';
import { underscore } from '../client/src/valley/score.js';
import { fieldSounds, forestSound } from '../client/src/valley/fieldSounds.js';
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
  assert.deepEqual(
    gainEvents.map(([kind, value]) => [kind, value]),
    [
      ['set', 0.0001],
      ['ramp', 0.26],
      ['set', 0.26],
      ['ramp', 0.0001],
    ]
  );
});

test('soundscape cues gate and triggers Lyria hunt/rival/overworld/cataclysm tracks with procedural fallback', async (t) => {
  const prevDocument = globalThis.document;
  globalThis.document = { hidden: false };
  t.after(() => {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  });

  const oscStarts = [];
  const makeGain = () => {
    const g = {
      value: 1,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
    };
    return { gain: g, connect(n) { return n; }, disconnect() {} };
  };
  const ctx = {
    state: 'running',
    currentTime: 10,
    sampleRate: 48000,
    destination: {},
    resume: async () => {},
    createGain: makeGain,
    createDelay: () => ({ delayTime: {}, connect(n) { return n; } }),
    createBiquadFilter: () => ({
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      type: '',
      connect(n) { return n; },
    }),
    createStereoPanner: () => ({ pan: {}, connect(n) { return n; } }),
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
      start() {},
      stop() {},
      connect(n) { return n; },
    }),
  };

  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));

  // Fallback path when Lyria tracks are absent.
  const fallbackMix = soundscape();
  await fallbackMix.enable(ctx);
  fallbackMix.cue('gate');
  assert.ok(oscStarts.length >= 1, 'gate cue schedules oscillator on effects');
  const oscBefore = oscStarts.length;
  fallbackMix.update(
    { time: 1, wilds: [], weather: 'clear', night: false, safe: false, haul: [], items: {}, dinosaurs: [] },
    { id: 'me', x: 0, z: 100, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 }
  );
  assert.ok(oscStarts.length > oscBefore, 'procedural underscore plays when Lyria is unavailable');

  // Lyria path when tracks are loaded.
  const played = [];
  const available = new Set(['overworld', 'hunt', 'rival', 'cataclysm']);
  const mockLyria = {
    load: async () => true,
    has: (name) => available.has(name),
    play: (_ctx, _dest, name, at) => {
      played.push(name);
      return { name, gain: { setTargetAtTime() {} }, end: at + 25 };
    },
  };
  const lyriaMix = soundscape(mockLyria);
  await lyriaMix.enable(ctx);
  const step = (overrides = {}, pOverrides = {}) =>
    lyriaMix.update(
      { time: 2, wilds: [], weather: 'clear', night: false, safe: false, haul: [], items: {}, dinosaurs: [], ...overrides },
      { id: 'me', x: 0, z: 100, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0, ...pOverrides }
    );

  step();
  ctx.currentTime = 40;
  step({ hunt: 'w1', wilds: [{ id: 'w1', x: 2, z: 100, species: 'arthropleura', wind: 0 }] });
  ctx.currentTime = 45;
  step({ hunt: 'w1', wilds: [{ id: 'w1', x: 2, z: 100, species: 'arthropleura', contest: { id: 'p2' }, wind: 0 }] });
  ctx.currentTime = 50;
  step({ weather: 'rift' });

  assert.deepEqual(played, ['overworld', 'hunt', 'rival', 'cataclysm']);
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

test('soundscape routes VALLEY_SFX clips and falls back to bank cuts for herbivore dino calls', async (t) => {
  const prevDocument = globalThis.document;
  globalThis.document = { hidden: false };
  t.after(() => {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  });

  const started = [];
  const makeGain = () => ({
    gain: {
      value: 1,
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
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      type: '',
      connect(n) { return n; },
    }),
    createStereoPanner: () => ({ pan: {}, connect(n) { return n; } }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createOscillator: () => ({
      type: 'sine',
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      start() {},
      stop() {},
      connect(n) { return n; },
    }),
    createBufferSource: () => ({
      playbackRate: {},
      start(...args) {
        started.push(args);
      },
      stop() {},
      connect(n) { return n; },
    }),
  };

  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.pathname.endsWith('valley-sounds.mp3')) return new Response('bank-bytes', { status: 200 });
    return new Response(null, { status: 404 });
  });

  // Fallback path: sfx unavailable, parasaurolophus crest falls back to bank's bellow cut.
  const noLyria = { load: async () => false, has: () => false, play: () => null };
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
  sfxMix.update(
    { time: 1, wilds: [], weather: 'clear', night: false, safe: false, haul: [], items: {}, dinosaurs: [] },
    { id: 'me', x: 0, z: 0, yaw: 0, hp: 100, partner: { hp: 50 }, dive: 0, depth: 0 }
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
  assert.equal(sfxCalls.filter(n => n === 'mineCart').length, 4);
  assert.ok(sfxCalls.includes('mineGate'));
  assert.ok(sfxCalls.includes('punchClock'));
  assert.ok(sfxCalls.includes('faunBleat'));
  assert.ok(sfxCalls.includes('crest'));
});
