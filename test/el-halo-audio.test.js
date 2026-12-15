import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FOLEY_URL, ELHALO_FOLEY, ELHALO_VOICES, FOLEY_CLIPS } from '../client/src/mines/elhalo/foleyBank.js';
import { ELHALO_LYRIA_URL, ELHALO_LYRIA, LYRIA_CLIPS } from '../client/src/mines/elhalo/lyriaBank.js';
import { Match } from '../server/elhalo/match.js';
import { floorAt, rng } from '../server/elhalo/map.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function mockWebAudio() {
  const prevWindow = globalThis.window;
  const started = [];
  const oscStarted = [];
  const panners = [];
  let closed = false;

  const param = (v = 0) => ({
    value: v,
    setValueAtTime(val) { this.value = val; },
    linearRampToValueAtTime(val) { this.value = val; },
    exponentialRampToValueAtTime(val) { this.value = val; },
    setTargetAtTime(val) { this.value = val; },
  });
  const node = (extra = {}) => ({
    ...extra,
    connect(next) { this.next = next; return next; },
  });

  class FakeAudioContext {
    constructor() {
      this.currentTime = 10;
      this.sampleRate = 8000;
      this.state = 'running';
      this.destination = { kind: 'dest' };
    }
    createGain() { return node({ gain: param(1) }); }
    createBiquadFilter() { return node({ type: 'lowpass', frequency: param(1000), gain: param(0), Q: param(1) }); }
    createStereoPanner() {
      const p = node({ pan: param(0) });
      panners.push(p);
      return p;
    }
    createConvolver() { return node({ buffer: null }); }
    createBuffer(_ch, len, sr) {
      const data = new Float32Array(len);
      return { sampleRate: sr, duration: len / sr, getChannelData: () => data };
    }
    createOscillator() {
      const o = node({
        type: 'sine',
        frequency: param(440),
        detune: param(0),
        start(t) { oscStarted.push({ t, type: this.type, f: this.frequency.value }); },
        stop() {},
      });
      return o;
    }
    createBufferSource() {
      const s = node({
        buffer: null,
        loop: false,
        playbackRate: param(1),
        start(...args) { started.push({ src: this, buf: this.buffer, loop: this.loop, args }); },
        stop() {},
      });
      return s;
    }
    decodeAudioData(bytes, ok) {
      const buf = { bytes, duration: 2.0, sampleRate: 8000, getChannelData: () => new Float32Array([0, 0.5, 0.2]) };
      if (ok) ok(buf);
      return Promise.resolve(buf);
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { closed = true; return Promise.resolve(); }
  }

  globalThis.window = { AudioContext: FakeAudioContext };
  return {
    started,
    oscStarted,
    panners,
    isClosed: () => closed,
    restore() {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    },
  };
}

test('El Halo foley & voice clips: every entry is present in client/public, compact, and credited', () => {
  assert.equal(FOLEY_URL, '/elhalo/foley/');
  assert.equal(FOLEY_CLIPS.length, 45);
  assert.equal(Object.keys(ELHALO_FOLEY).length, 35);
  assert.equal(Object.keys(ELHALO_VOICES).length, 10);

  const dir = path.join(ROOT, 'client/public/elhalo/foley');
  const credits = read('client/public/credits/El-Halo-Sounds-LICENSE.txt');
  const actual = fs.readdirSync(dir).sort();
  assert.deepEqual(actual, FOLEY_CLIPS.map((n) => `${n}.mp3`).sort(), 'foley dir matches FOLEY_CLIPS');

  let total = 0;
  for (const name of FOLEY_CLIPS) {
    const size = fs.statSync(path.join(dir, `${name}.mp3`)).size;
    total += size;
    assert.ok(size > 1000 && size < 120_000, `${name}.mp3 size is sensible (${size} B)`);
    assert.match(credits, new RegExp(`\\b${name}\\.mp3\\b`), `${name}.mp3 is credited`);
  }
  assert.ok(total < 1_000_000, `foley bank stays under 1 MB (${total} B)`);
});

test('El Halo Lyria tracks: every cue is present in client/public, non-empty, and credited', () => {
  assert.equal(ELHALO_LYRIA_URL, '/elhalo/lyria/');
  assert.deepEqual(LYRIA_CLIPS.sort(), ['gameover', 'mazo', 'nightfall']);

  const dir = path.join(ROOT, 'client/public/elhalo/lyria');
  const credits = read('client/public/credits/El-Halo-Sounds-LICENSE.txt');
  const actual = fs.readdirSync(dir).sort();
  assert.deepEqual(actual, LYRIA_CLIPS.map((n) => `${n}.mp3`).sort(), 'lyria dir matches LYRIA_CLIPS');

  for (const name of LYRIA_CLIPS) {
    const spec = ELHALO_LYRIA[name];
    assert.ok(spec.model && spec.prompt && spec.maxDuration > 0);
    const size = fs.statSync(path.join(dir, `${name}.mp3`)).size;
    assert.ok(size > 10_000, `${name}.mp3 is non-empty (${size} B)`);
    assert.match(credits, new RegExp(`\\b${name}\\.mp3\\b`), `${name}.mp3 is credited`);
  }
});

test('El Halo audio falls back to synths before decode, then switches seamlessly to loaded clips and cleans up', async (t) => {
  const mock = mockWebAudio();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const label = String(url);
    return new Response(Buffer.from(label), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  });

  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    assert.ok(audio);

    // Before extra banks arrive, every new/upgraded cue works procedurally without throwing
    assert.equal(audio.hasFoley('voiceTorta'), false);
    assert.equal(audio.hasLyria('mazo'), false);
    audio.torta();
    audio.boom();
    audio.gun('machete');
    audio.gun('martillo');
    audio.gun('cohetes');
    audio.bell();
    audio.chileSpawn();
    audio.mariachiNote();
    audio.mazoHit(true);
    audio.blockHit();
    audio.night();
    audio.death();
    audio.mazoStart();
    assert.equal(audio._mazoOn, true);
    audio.mazoStop();
    assert.ok(mock.oscStarted.length > 5, 'procedural oscillators fired before clip load');

    // Load Foley, voices, and Lyria tracks
    mock.started.length = 0;
    const loaded = await audio.loadExtra();
    assert.equal(loaded, true);
    assert.equal(audio.hasFoley('voiceTorta'), true);
    assert.equal(audio.hasFoley('rocketLaunch'), true);
    assert.equal(audio.hasFoley('waterfallLoop'), true);
    assert.equal(audio.hasLyria('mazo'), true);

    const playedNames = () => mock.started.filter((s) => s.buf?.bytes).map((s) => Buffer.from(s.buf.bytes).toString());

    audio.torta();
    audio.boom();
    audio.gun('cohetes');
    audio.schnuttin();
    audio.medal(2);
    audio.bell();
    audio.night();
    audio.death();
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/foley/voiceTorta.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/foley/boom.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/foley/rocketLaunch.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/foley/voiceSchnuttin.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/foley/voiceDoble.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/foley/plazaBell.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/lyria/nightfall.mp3')));
    assert.ok(playedNames().some((u) => u.endsWith('/elhalo/lyria/gameover.mp3')));

    // El Mazo uses the looping Lyria track
    mock.started.length = 0;
    audio.mazoStart();
    const mazoVoice = mock.started.find((s) => s.buf?.bytes && Buffer.from(s.buf.bytes).toString().endsWith('/elhalo/lyria/mazo.mp3'));
    assert.ok(mazoVoice && mazoVoice.loop === true);
    audio.mazoStop();

    // Spatial creek loop starts only when nearby and pans smoothly
    mock.started.length = 0;
    audio.setCreek(0, -0.5);
    assert.equal(mock.started.length, 0);
    audio.setCreek(0.14, -0.4);
    const creekVoice = mock.started.find((s) => s.buf?.bytes && Buffer.from(s.buf.bytes).toString().endsWith('/elhalo/foley/waterfallLoop.mp3'));
    assert.ok(creekVoice && creekVoice.loop === true);
    assert.ok(mock.panners.some((p) => Math.abs(p.pan.value + 0.4) < 0.01));

    audio.close();
    assert.equal(mock.isClosed(), true);
  } finally {
    mock.restore();
  }
});

test('Match keeps rocket fire on rk and emits rkl when the butler hangs dropped guns', () => {
  const m = new Match({ rnd: rng(9) });
  assert.ok(m.join('t', { name: 'T', nowMs: 0 }).ok);
  assert.ok(m.begin('t').ok);
  m.emptyWave = true; m.calm = true;
  for (let i = 0; i < 60; i++) m.tick(0.1);

  const t = m.players.get('t');
  t.x = 0; t.z = 0; t.y = floorAt(0, 0);
  t.slots = ['cohetes', 'escopeta'];
  t.P.weapons.cohetes = { mag: 2, reserve: 4 };
  t.P.weapons.escopeta = { mag: 4, reserve: 8 };
  t.w = 'cohetes';
  m.launch(t, { x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, 'rocket');
  const rk = m.snapshot().ev.filter((e) => e[0] === 'rk');
  assert.deepEqual(rk, [['rk', 't']]);

  t.w = 'escopeta';
  assert.ok(m.dropWeapon(t));
  m.startTruck();
  assert.deepEqual(m.snapshot().ev.filter((e) => e[0] === 'rkl'), [], 'stays on ground during truck break');
  m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  const rkl = m.snapshot().ev.filter((e) => e[0] === 'rkl');
  assert.deepEqual(rkl, [['rkl', 1]], 'butler racks loose gun when the next round starts');
});
