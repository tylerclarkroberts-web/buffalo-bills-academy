import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FOLEY_URL, ELHALO_FOLEY, ELHALO_VOICES, FOLEY_CLIPS } from '../client/src/mines/elhalo/foleyBank.js';
import { ELHALO_LYRIA_URL, ELHALO_LYRIA, LYRIA_CLIPS } from '../client/src/mines/elhalo/lyriaBank.js';
import { ELHALO_CC0_SOURCES } from '../scripts/elhalo-cc0-sfx.mjs';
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
    cancelScheduledValues() {},
    setValueAtTime(val) { this.initial ??= val; this.value = val; },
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
    createWaveShaper() { return node({ curve: null }); }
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
        start(t) { oscStarted.push({ t, type: this.type, f: this.frequency.value, osc: this }); },
        stop() { this.stopped = true; },
      });
      return o;
    }
    createBufferSource() {
      const s = node({
        buffer: null,
        loop: false,
        playbackRate: param(1),
        start(...args) { started.push({ src: this, buf: this.buffer, loop: this.loop, args }); },
        stop() { this.stopped = true; },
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
  assert.equal(FOLEY_CLIPS.length, 83);
  assert.equal(Object.keys(ELHALO_FOLEY).length, 73);
  assert.equal(Object.values(ELHALO_FOLEY).filter(s=>s.source==='supplied').length,16);
  assert.equal(Object.keys(ELHALO_VOICES).length, 10);

  const dir = path.join(ROOT, 'client/public/elhalo/foley');
  const credits = read('client/public/credits/El-Halo-Sounds-LICENSE.txt');
  const recorded = Object.entries(ELHALO_FOLEY).filter(([, spec]) => spec.source === 'cc0');
  assert.equal(recorded.length, 47);
  const sources = credits.split('Freesound CC0 1.0 sources:')[1];
  for (const [user, id] of ELHALO_CC0_SOURCES) {
    assert.ok(sources.includes(`https://freesound.org/people/${user}/sounds/${id}/`), `missing credit for ${id}`);
  }
  const actual = fs.readdirSync(dir).sort();
  assert.deepEqual(actual, FOLEY_CLIPS.map((n) => `${n}.mp3`).sort(), 'foley dir matches FOLEY_CLIPS');

  let total = 0, winter = 0;
  for (const name of FOLEY_CLIPS) {
    const size = fs.statSync(path.join(dir, `${name}.mp3`)).size;
    if (ELHALO_FOLEY[name]?.winter) winter += size;
    else total += size;
    assert.ok(size > 1000 && size < 300_000, `${name}.mp3 size is sensible (${size} B)`);
    assert.match(credits, new RegExp(`\\b${name}\\.mp3\\b`), `${name}.mp3 is credited`);
  }
  assert.ok(winter < 90_000, 'train recordings stay under 90 kB');
  assert.ok(total < 1_600_000, `foley bank stays under 1.6 MB (${total} B)`);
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
    audio.shutter(false);
    audio.orbitalBoom(-.6,1,0,false);
    audio.shutter(true);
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

    audio.orbitalBoom(.65,.95,.6,true,true,68,true);
    const echo=mock.started.find(s=>s.buf?.bytes && Buffer.from(s.buf.bytes).toString().endsWith('/foley/boom.mp3'));
    assert.ok(echo && Math.abs(echo.args[0]-10.215)<.001,'the booth hears the impact after the flash');
    assert.ok(mock.panners.some(p=>p.pan.value===.65));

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

    // Spatial creek & ambience loops start without onset trim and pan/fade cleanly
    mock.started.length = 0;
    audio.setCreek(0, -0.5);
    assert.equal(mock.started.length, 0);
    audio.setCreek(0.14, -0.4);
    const creekVoice = mock.started.find((s) => s.buf?.bytes && Buffer.from(s.buf.bytes).toString().endsWith('/elhalo/foley/waterfallLoop.mp3'));
    assert.ok(creekVoice && creekVoice.loop === true && creekVoice.args.length === 1);
    assert.ok(mock.panners.some((p) => Math.abs(p.pan.value + 0.4) < 0.01));

    mock.started.length = 0;
    audio.setAmbience({ active: false });
    assert.equal(mock.started.length, 0, 'the lobby does not start ambience');
    audio.setAmbience({ night: 0 });
    const wind = mock.started[0];
    assert.ok(wind.loop && wind.args.length === 1 && playedNames()[0].endsWith('/foley/canyonWindLoop.mp3'));
    const dayGain = wind.src.next.gain.value;
    audio.setAmbience({ climb: 1 });
    assert.ok(wind.src.next.gain.value > dayGain, 'stronger wind on the crest');
    audio.setAmbience({ night: 1 });
    const night = mock.started[1];
    assert.ok(night.loop && night.args.length === 1 && playedNames()[1].endsWith('/foley/canyonNightLoop.mp3'));
    assert.ok(dayGain > wind.src.next.gain.value);
    const nightGain = night.src.next.gain.value;
    audio.setAmbience({ night: 1, combat: 1, indoors: 1 });
    assert.ok(nightGain > night.src.next.gain.value && night.src.next.gain.value > 0);
    audio.setAmbience({ active: false });
    assert.equal(wind.src.next.gain.value, 0);
    assert.equal(night.src.next.gain.value, 0);
    audio.setAmbience({ night: 1 });
    assert.equal(mock.started.length, 2, 'resume reuses the same two loops');
    audio.plunge();
    audio.railClack(true);
    audio.railClack(false);
    assert.ok(mock.started.length > 2, 'splash and wheel sounds');

    // 3D stereo panning + CC0 gun handling, casings, movement, and olla break clips
    mock.started.length = 0;
    mock.oscStarted.length = 0;
    mock.panners.length = 0;
    await audio.loadExtra();
    audio.gun('rifle', 0.6, 0.4, 0, -0.65);
    audio.boom(0.55, 0.8, 0.2);
    audio.wail(-0.7, 0.75);
    audio.screech(-.83, .8, .6);
    audio.potBreak(0.45, 0.9);
    audio.bark(-0.5, 0.8);
    audio.torta(0.7, 0.8);
    for (const expectedPan of [-0.65, 0.55, -0.7, -.83, 0.45, -0.5, 0.7]) {
      assert.ok(mock.panners.some((p) => Math.abs(p.pan.value - expectedPan) < 0.01), `panned ${expectedPan}`);
    }

    mock.started.length = 0;
    mock.oscStarted.length = 0;
    audio.empty();
    audio.swap();
    audio.mech('magout');
    audio.mech('magin');
    audio.mech('shell');
    audio.mech('tubein');
    audio.casing('brass', 0);
    audio.casing('shell', 0);
    audio.footstep(false, 0.9);
    audio.footstep(true, 0.9);
    audio.land(0.8, true);
    audio.potBreak(0.45, 0.9);
    audio.waterSplash(0.3, 0.6);
    audio.waterSplash(0.3, 0.6);
    const urls = playedNames();
    assert.equal(urls.filter((u) => u.endsWith('/waterSplash.mp3')).length, 1, 'both wheels make one splash');
    for (const clip of ['dryFire', 'weaponSwap', 'magOut', 'magIn', 'shellLoad', 'tubeLoad', 'casingShell', 'canyonStep0', 'creekStep0', 'jumpLand']) {
      assert.ok(urls.some((u) => u.endsWith(`/elhalo/foley/${clip}.mp3`)), `${clip}.mp3 played`);
    }
    assert.ok(urls.some((u) => /\/elhalo\/foley\/casingBrass[01]\.mp3$/.test(u)));
    assert.ok(urls.some((u) => /\/elhalo\/foley\/potBreak[01]\.mp3$/.test(u)));
    assert.equal(mock.oscStarted.length, 0, 'CC0 clips suppress redundant procedural oscillator layers');

    audio.close();
    assert.ok([wind, night, creekVoice].every(({ src }) => src.stopped), 'all three loops stop on exit');
    assert.equal(mock.isClosed(), true);
  } finally {
    mock.restore();
  }
});

test('bunker machinery fades with distance and combat, reuses motors and stops on exit', async () => {
  const mock = mockWebAudio();
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    audio.setAmbience();
    assert.equal(mock.oscStarted.length, 0);
    audio.setAmbience({ machinery: 1 });
    const motors = mock.oscStarted.map(({ osc }) => osc);
    const gain = motors[0].next.gain, full = gain.value;
    assert.ok(full > 0);
    audio.setAmbience({ machinery: .5 });
    assert.equal(gain.value, full / 2);
    audio.setAmbience({ machinery: 1, combat: 1 });
    assert.ok(gain.value < full);
    audio.setAmbience({ active: false });
    assert.equal(gain.value, 0);
    audio.setAmbience({ machinery: 1 });
    assert.equal(mock.oscStarted.length, motors.length);
    audio.pipeDrop(-.5, .7);
    assert.ok(mock.panners.some(p => p.pan.value < 0));
    audio.close();
    assert.ok(motors.every(m => m.stopped));
  } finally { mock.restore(); }
});

test('bunker leaks strike separately and reduced motion preserves only the sound', async () => {
  const { buildLeaks } = await import('../client/src/mines/elhalo/secrets.js');
  const { Group } = await import('three');
  const room = new Group(), tick = buildLeaks(room, () => 1), hits = [];
  const hit = (x,z) => hits.push([x,z]);
  tick(.1, false, hit);
  const drops = room.children.filter(m => m.geometry.type === 'SphereGeometry');
  assert.ok(drops.some(d => d.visible));
  tick(.26, false, hit);
  assert.equal(hits.length, 1);
  tick(.9, true, hit);
  assert.equal(hits.length, 2);
  assert.notDeepEqual(hits[0], hits[1]);
  assert.ok(drops.every(d => !d.visible));
  assert.ok(room.children.filter(m => m.material.uniforms).every(m => m.material.uniforms.age.value > 1));
});

test('the supplied recordings play for the gates, surge, wrestling attacks, pump and sniper', async t => {
  const mock = mockWebAudio();
  t.mock.method(globalThis,'fetch', async url=>new Response(String(url)));
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    await audio.loadExtra();
    audio.siren();
    assert.equal(mock.oscStarted.length,0,'the old horns do not double the recording');
    audio.floodRoar();
    audio.surge();
    audio.grunt(false,-.8,1);
    audio.grunt(true,.7,.9);
    audio.grunt(false,.3,.6);
    audio.mech('pump');
    audio.gun('francotirador',.8);
    const clips = mock.started.filter(s=>s.buf?.bytes).map(s=>Buffer.from(s.buf.bytes).toString());
    assert.deepEqual(clips, ['gateSiren','spillway','surge','luchaPunch','luchaCharge','luchaPunch',
      'pumpRack','sniperCrack'].map(n=>FOLEY_URL+n+'.mp3'));
    assert.ok(mock.panners.some(p=>p.pan.value===-.8) && mock.panners.some(p=>p.pan.value===.7));
    audio.close();
  } finally {
    mock.restore();
  }
});

test('the fallback flood alarm starts two staggered horns and winds both down', async () => {
  const mock = mockWebAudio();
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    audio.siren();
    const [left,right] = mock.oscStarted;
    assert.deepEqual(mock.oscStarted.map(h=>h.type),['triangle','sawtooth']);
    assert.ok(right.t>left.t);
    for (const horn of [left,right]) {
      assert.ok(horn.osc.stopped);
      assert.equal(horn.osc.next.gain.value,0);
    }
    audio.close();
  } finally {
    mock.restore();
  }
});

test('El Halo laser winds down on cancel and rocket and beam have a local punch without decoded audio', async () => {
  const mock = mockWebAudio();
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    audio.charge();
    assert.equal(mock.oscStarted.length, 4);
    const bus = mock.oscStarted[0].osc.next.next;
    audio.stopCharge();
    assert.equal(bus.gain.value, 0);
    audio.charge();
    assert.equal(mock.oscStarted.at(-1).osc.next.next.gain.value, 1);
    audio.stopCharge();
    audio.laserImpact(.4,.8);
    for (const id of ['laser', 'cohetes']) {
      const start = mock.oscStarted.length;
      audio.gun(id, 0.8);
      const remote = mock.oscStarted.length - start;
      audio.gun(id);
      assert.ok(remote > 0 && mock.oscStarted.length - start > 2 * remote, id);
    }
    audio.close();
  } finally {
    mock.restore();
  }
});

test('El Halo gives local shotguns and sniper a slower body and three fading reflections', async (t) => {
  const mock = mockWebAudio();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async url => new Response(String(url)));
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    t.mock.timers.tick(1500);
    await new Promise(setImmediate);
    const shots = (id, vol) => {
      const start = mock.started.length;
      audio.gun(id, vol);
      return mock.started.slice(start).filter(s => s.buf.bytes).sort((a, b) => a.args[0] - b.args[0]);
    };
    const tails = [];
    for (const id of ['escopetita', 'escopeta', 'francotirador']) {
      const layers = shots(id, 1);
      assert.equal(layers.length, 5);
      assert.ok(layers[1].src.playbackRate.value < layers[0].src.playbackRate.value);
      tails.push(layers.at(-1).args[0] - layers[0].args[0]);
      assert.equal(shots(id, 0.8).length, 1, 'remote players keep their distance mix');
    }
    assert.ok(tails[0] < tails[1] && tails[1] < tails[2]);
    const paths = layers => layers.map(s => Buffer.from(s.buf.bytes).toString().split('/').pop());
    for (const id of ['rifle', 'rafaga', 'cuates', 'torreta', 'clavadora']) {
      const local = paths(shots(id, 1));
      assert.equal(local.length, 2, 'one close recording and one brief field layer');
      assert.match(local[1], /^magnum[012]\.mp3$/);
      assert.deepEqual(paths(shots(id, .6)), [local[0]]);
    }
    const takes = [0,1,2,0].map(i => {
      const layers = paths(shots('revolver', 1));
      assert.deepEqual(layers, Array(4).fill('magnum'+i+'.mp3'));
      return layers[0];
    });
    assert.equal(new Set(takes).size, 3);
    assert.deepEqual(paths(shots('revolver', .6)), ['magnum1.mp3']);
    audio.close();
  } finally {
    mock.restore();
  }
});

test('revolver uses the surviving Magnum take when the other recordings fail', async t => {
  const mock = mockWebAudio();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async url =>
    new Response(String(url), { status: url.endsWith('/magnum2.mp3') ? 200 : 404 }));
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    audio.gun('revolver');
    assert.ok(mock.oscStarted.length, 'the unloaded revolver has an immediate fallback');
    t.mock.timers.tick(1500);
    await new Promise(setImmediate);
    audio.gun('revolver');
    const clips = mock.started.filter(s => s.buf.bytes);
    assert.equal(clips.length, 4);
    for (const s of clips) assert.equal(Buffer.from(s.buf.bytes).toString(), '/elhalo/sfx/magnum2.mp3');
    audio.close();
  } finally {
    mock.restore();
  }
});

test('every season loads the train samples once and each cue uses its recording', async t=>{
  const mock=mockWebAudio(), fetched=[];
  t.mock.method(globalThis,'fetch',async url=>{ fetched.push(url); return new Response(url); });
  try {
    const {createAudio}=await import('../client/src/mines/elhalo/audio.js');
    const audio=createAudio();
    await audio.season(false);
    await audio.loadExtra();
    const trainRequests=()=>fetched.filter(url=>url.startsWith(FOLEY_URL+'train'));
    assert.equal(trainRequests().length,9);
    await audio.season(true);
    await audio.season(true);
    assert.equal(trainRequests().length,9);
    audio.trainWhistle(.5,.6);
    audio.trainChuff(1,false,-.5,.4);
    audio.trainChuff(9,true,-.5,.4);
    audio.trainClack(9,.7,.5);
    audio.trainBrake(.4,.6);
    audio.trainJoint(9,false,.2,.4);
    audio.trainJoint(6,true,.3,.5);
    audio.trainCreak(.6,-.5,.6);
    audio.trainDrain(.5,.4);
    assert.equal(mock.oscStarted.length,0);
    assert.deepEqual(mock.started.map(s=>Buffer.from(s.buf.bytes).toString()),
      ['trainWhistle','trainPuff','trainPuffAlt','trainRail','trainRelease',
        'trainJoint','trainRattle','trainCreak','trainDrain'].map(name=>FOLEY_URL+name+'.mp3'));
    assert.ok(mock.started[1].src.playbackRate.value < mock.started[2].src.playbackRate.value);
    assert.ok(mock.panners.some(p=>p.pan.value===.7));
    audio.close();
  } finally { mock.restore(); }
});

test('December loops the supplied recording, respects mute and leaves generated music off', async () => {
  const mock = mockWebAudio(), old=globalThis.Audio;
  let player;
  globalThis.Audio=class {
    constructor(src) { this.src=src; player=this; }
    getAttribute(k) { return this[k]; }
    paused=true;
    async play() { this.paused=false; }
    pause() { this.paused=true; }
  };
  try {
    const {createAudio}=await import('../client/src/mines/elhalo/audio.js');
    const audio=createAudio();
    audio.season(false,true);
    audio.music(true);
    assert.equal(audio.musicPlaying,false);
    audio.season(true);
    audio.setMusicLevel(0);
    audio.mazoStart();
    assert.equal(audio.musicPlaying,true);
    assert.equal(player.src,'/elhalo/feliz-navidad.mp3');
    assert.equal(player.loop,true);
    audio.setMusicLevel(2);
    assert.equal(audio.musicPlaying,false);
    audio.setMusicLevel(1);
    audio.setMuted(true);
    assert.equal(audio.musicPlaying,false);
    audio.setMuted(false);
    assert.equal(audio.musicPlaying,true);
    assert.equal(audio.setTension(1),0);
    assert.equal(mock.started.length,0);
    assert.equal(mock.oscStarted.length,0);
    audio.trainWhistle(.5,.6);
    const whistle=mock.oscStarted.length;
    assert.ok(whistle>0);
    audio.trainChuff(11,false,-.5,.4);
    audio.trainClack(11,.5,.5);
    audio.trainBell(-.5,.4);
    audio.trainBrake(-.5,.4);
    assert.ok(mock.oscStarted.length>whistle);
    audio.season(false);
    assert.equal(audio.musicPlaying,true);
    assert.equal(player.src,'/elhalo/musica.mp3');
    audio.season(true);
    assert.equal(audio.musicPlaying,true);
    assert.equal(player.src,'/elhalo/feliz-navidad.mp3');
    audio.close();
  } finally {
    if(old===undefined) delete globalThis.Audio;
    else globalThis.Audio=old;
    mock.restore();
  }
});

test('El Halo plays the recorded shot with weight under it and falls back per missing clip', async (t) => {
  const mock = mockWebAudio();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async (url) =>
    new Response(String(url), { status: url.endsWith('/rifle.mp3') ? 200 : 404 }));
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    t.mock.timers.tick(1500);
    await new Promise(setImmediate);
    audio.gun('rifle', 0.6, 0.4, 0, -0.65);
    assert.equal(Buffer.from(mock.started[0].buf.bytes).toString(), '/elhalo/sfx/rifle.mp3', 'the recording leads');
    assert.deepEqual(mock.oscStarted.map((o) => o.type), ['sine', 'triangle'], 'sub sweep and punch under it');
    const body = mock.started.slice(1);
    assert.ok(body.length === 2 && body.every((s) => !s.buf.bytes && s.loop), 'body and boom tail are looped noise');
    assert.equal(mock.panners[0].pan.value, -0.65);
    audio.gun('pistol', 0.6, 0, 0, 0.5);
    assert.ok(mock.oscStarted.length > 0, 'missing clip still has a synthesized cue');
    assert.equal(mock.panners[1].pan.value, 0.5);
    audio.close();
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
  assert.deepEqual(rk, [['rk', 't', m.shots[0].id]]);

  t.w = 'escopeta';
  assert.ok(m.dropWeapon(t));
  m.startTruck();
  assert.deepEqual(m.snapshot().ev.filter((e) => e[0] === 'rkl'), [], 'stays on ground during truck break');
  m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  const rkl = m.snapshot().ev.filter((e) => e[0] === 'rkl');
  assert.deepEqual(rkl, [['rkl', 2]], 'butler racks loose gun + staple sniper when the next round starts');
});

test('rocket and grenade reports travel after the flash, with a longer rocket tail and a separate acid splash', async t => {
  const mock = mockWebAudio();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis,'fetch',async url => new Response(String(url)));
  try {
    const { createAudio } = await import('../client/src/mines/elhalo/audio.js');
    const audio = createAudio();
    t.mock.timers.tick(1900);
    await new Promise(setImmediate);
    const report = kind => {
      const start = mock.started.length;
      audio.boom(.48,.8,.4,kind,34);
      return mock.started.slice(start).filter(s => s.buf.bytes).map(s => ({
        name: Buffer.from(s.buf.bytes).toString().split('/').pop(),
        at: s.args[0], pitch: s.src.playbackRate.value,
      }));
    };
    const rocket = report(2).filter(s=>s.name==='boom.mp3');
    assert.equal(rocket.length,2);
    assert.ok(Math.abs(rocket[0].at-10.108)<.001);
    for (const kind of [0,1,5]) {
      const frag = report(kind).filter(s=>s.name==='boom.mp3');
      assert.ok(frag[0].pitch>rocket[0].pitch);
      assert.ok(frag[1].at<rocket[1].at);
    }
    assert.deepEqual(report(6).map(s=>s.name),['waterSplash.mp3']);
    audio.close();
  } finally {
    mock.restore();
  }
});

test('the Focus Beam retunes a sustained voice and the launcher has a hollow falling note', async () => {
  const mock=mockWebAudio();
  try {
    const {createAudio}=await import('../client/src/mines/elhalo/audio.js');
    const audio=createAudio();
    audio.focus('me',1,0,0);
    const count=mock.oscStarted.length;
    const first=mock.oscStarted[0].osc.frequency.value;
    audio.ctx.currentTime+=.1;
    audio.focus('me',1,0,1);
    assert.equal(mock.oscStarted.length,count);
    assert.ok(mock.oscStarted[0].osc.frequency.value>first);
    audio.ctx.currentTime+=.4;
    audio.focus('me',1,0,0);
    assert.equal(mock.oscStarted.length,2*count);
    audio.gun('trabuco');
    const notes=mock.oscStarted.slice(2*count);
    assert.ok(notes.some(({ osc }) => osc.frequency.initial > 160 && osc.frequency.value < 60));
    for (const id of ['agujas','aguijon','arpon','plasma','carabina']) {
      const n=mock.oscStarted.length;
      audio.gun(id);
      assert.ok(mock.oscStarted.length>n,id+' has a fallback before recordings load');
    }
    audio.close();
  } finally {
    mock.restore();
  }
});
