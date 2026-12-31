import { musicDuck } from '../../audio/fmBus.js';
// EL HALO sound. The background music is Tyler's own track (re-encoded to 96 kbps and looped through WebAudio so its
// volume works on phones too and starts after a tap). Real gunshots live under client/public/elhalo/sfx/, supplied, CC0 and ElevenLabs
// Foley + character voices under client/public/elhalo/foley/, and Google Lyria cues under client/public/elhalo/lyria/
// (see client/public/credits/El-Halo-Sounds-LICENSE.txt). Until clips arrive (or if offline), procedural synths carry on.
import { FOLEY_URL, ELHALO_FOLEY, FOLEY_CLIPS } from './foleyBank.js';
import { ELHALO_LYRIA_URL, ELHALO_LYRIA, LYRIA_CLIPS } from './lyriaBank.js';
import { WEAPONS } from '../../../../server/elhalo/rules.js';

// The camera and the report share the same travel time, even when muted.
export const orbitalDelay = distance => Math.min(.48, distance / 340);

const regularFoley = FOLEY_CLIPS.filter(name => !ELHALO_FOLEY[name]?.winter);
const winterFoley = FOLEY_CLIPS.filter(name => ELHALO_FOLEY[name]?.winter);
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const MUSIC_URL = '/elhalo/musica.mp3';
export const CHRISTMAS_MUSIC_URL = '/elhalo/feliz-navidad.mp3';
export const MUSIC_LEVELS = [['ALTA', 0.5], ['BAJA', 0.18], ['OFF', 0]];
export const SFX_URL = '/elhalo/sfx/';
export { FOLEY_URL, FOLEY_CLIPS, ELHALO_LYRIA_URL, LYRIA_CLIPS };
// what each gun's round sounds like on tape: [clip, volume, pitch, cut after (s), how much the canyon throws back]
export const SHOTS = {
  pistol: ['pistola', 0.95, 1, 0.55, 0.32],
  rifle: ['rifle', 0.72, 1, 0.3, 0.16],
  rafaga: ['rafaga', 0.75, 1.04, 0.34, 0.2],
  torreta: ['torreta', 0.85, 0.9, 0.3, 0.16],
  escopeta: ['escopeta', 1, 1, 0.9, 0.42],
  escopetita: ['escopetita', 0.95, 1.06, 0.7, 0.36],
  francotirador: ['franco', 1, 1, 1.3, 0.55],
  cohetes: ['cohete', 0.55, 0.72, 0.9, 0.4],
  laser: ['laser', 0.85, 0.63, 0.72, 0.5],
  rayo: ['laser', .55, 1.42, .34, .18],
  chispas: ['chispas', 0.55, 1, 0.3, 0.18],
  agujas: ['agujas', 0.4, 1.25, 0.2, 0.1],
  revolver: ['magnum0', .72, .98, .94, .29],
  cuates: ['pistola', .68, 1.08, .145, .09],
  chata: ['escopetita', 0.92, 0.92, 0.6, 0.32],
  clavadora: ['torreta', 0.72, 1.2, 0.26, 0.16],
  plasma: ['chispas', 0.52, 1.18, 0.26, 0.14],
  carabina: ['chispas', 0.65, 0.92, 0.32, 0.22],
  aguijon: ['agujas', 0.68, 0.96, 0.3, 0.2],
  trabuco: ['cohete', 0.68, 0.94, 0.52, 0.3],
  lanzallamas: ['chispas', .38, 1.32, 0, 0], // igniter only
  haz: ['laser', 0.28, 1.55, 0.18, 0.1],
  acido: ['cohete', 0.62, 0.66, 0.65, 0.36],
  arpon: ['franco', 1, 0.72, 1.0, 0.48],
};
// the weight under a recorded firearm: [sub from Hz, sub to Hz, sub decay s, sub vol, body decay s, body vol, boom tail s]
export const WEIGHT = {
  pistol: [120, 46, 0.16, 0.9, 0.12, 0.4, 0.45],
  revolver: [102, 38, 0.22, 0.95, 0.16, 0.5, 0.62],
  cuates: [125, 58, 0.1, 0.62, 0.08, 0.28, 0.28],
  chata: [94, 38, 0.2, 0.95, 0.16, 0.48, 0.65],
  clavadora: [108, 46, 0.12, 0.75, 0.1, 0.36, 0.35],
  trabuco: [78, 34, 0.24, 0.92, 0.18, 0.42, 0.72],
  acido: [72, 32, 0.28, 0.94, 0.2, 0.46, 0.8],
  arpon: [68, 28, 0.32, 1, 0.26, 0.6, 1.25],
  rifle: [110, 45, 0.12, 0.8, 0.1, 0.35, 0.4],
  rafaga: [100, 42, 0.13, 0.85, 0.1, 0.38, 0.45],
  torreta: [95, 40, 0.14, 0.85, 0.1, 0.35, 0.45],
  escopeta: [82, 32, 0.26, 1, 0.22, 0.55, 0.9],
  escopetita: [92, 36, 0.21, 0.95, 0.18, 0.5, 0.75],
  francotirador: [78, 30, 0.3, 1, 0.24, 0.55, 1.2],
  cohetes: [70, 30, 0.3, 0.9, 0.2, 0.45, 0.9],
};
const MAGNUM = [SHOTS.revolver[0], 'magnum1', 'magnum2'];
export const CLIPS = [...new Set([...Object.values(SHOTS).map(c => c[0]), ...MAGNUM])];

// Keep the action and the first reflection short enough to clear the next burst.
// The travelling sound uses the same dry recording without the close layers.
const REPORTS = {
  revolver:  { drive: 1.12, rate: .66, level: .46, tail: .64, slap: .178 },
  pistol:    { drive: 1.05, body: 'pistola', rate: .81, level: .34, tail: .22, slap: .092 },
  chata:     { drive: 1.34, body: 'escopeta', rate: .73, level: .66, tail: .38, slap: .131 },
  rifle:     { drive: .95, action: .044, rate: 1.16, crack: 1.06, cut: .11, level: .42 },
  rafaga:    { drive: 1.04, action: .032, rate: .96, crack: 1.24, cut: .085, level: .44 },
  cuates:    { drive: .89, action: .023, rate: 1.33, crack: 1.42, cut: .061, level: .29 },
  torreta:   { drive: 1.13, action: .038, rate: .79, crack: .81, cut: .15, level: .49 },
  clavadora: { drive: .98, action: .041, rate: 1.48, crack: 1.62, cut: .073, level: .32 },
};

export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain(); master.gain.value = 0.8;
  // Gentle master limiter so 12 players firing and throwing grenades at once never clips.
  if (typeof ctx.createDynamicsCompressor === 'function') {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 12; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.14;
    master.connect(comp); comp.connect(ctx.destination);
  } else {
    master.connect(ctx.destination);
  }
  const duck = ctx.createGain(); duck.connect(master); // dips the music under your own shots; applyMusic owns music.gain
  const music = ctx.createGain(); music.gain.value = 0.22; music.connect(musicDuck(ctx, duck)); // Bunkmeister FM quiets El Halo's music
  const sfx = ctx.createGain(); sfx.gain.value = 0.55; sfx.connect(master);
  const fmAmb = musicDuck(ctx, sfx); // Bunkmeister FM quiets the creek, wind and night ambience; effects stay
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const nz = (dest, t, dur, { type = 'bandpass', f = 1200, q = 1, v = 0.5, f2 } = {}) => {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl).connect(g).connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  };
  const tone = (dest, t, dur, f, { type = 'sine', v = 0.3, f2, a = 0.004 } = {}) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
  };
  // a shot or blast heard from across the canyon: panned, quieter, and with the top end gone
  const bus = (vol = 1, far = 0, pan = 0) => {
    const v = Math.max(0.05, Math.min(1.5, Number(vol) || 1));
    const dest = panBus(pan);
    if (v >= 0.99 && far <= 0) return dest;
    const g = ctx.createGain(); g.gain.value = v;
    if (far > 0) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000 - 5200 * Math.min(1, far); g.connect(lp).connect(dest); } else g.connect(dest);
    return g;
  };
  // The recordings arrive after the canyon opens. Until one has (or if it never does) procedural synths carry on.
  const clips = {}, foley = {}, lyria = {};
  const onset = (buf) => { // encoders start with a few ms of padding: skip it, or every shot lands late
    if (typeof buf?.getChannelData !== 'function') return 0;
    const d = buf.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    if (!peak) return 0;
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.06) return Math.max(0, i - 16) / (buf.sampleRate || 44100);
    return 0;
  };
  const decodeUrl = (url) => {
    if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
    return fetch(url)
      .then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((b) => new Promise((ok, no) => { const p = ctx.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }));
  };
  const loadBank = (names, urlOf, store, withOnset = true) => {
    if (typeof fetch !== 'function') return Promise.resolve(false);
    return Promise.all(names.map((name) => {
      if (store[name]) return true;
      const trim = typeof withOnset === 'function' ? withOnset(name) : withOnset;
      return decodeUrl(urlOf(name))
        .then((buf) => { store[name] = { buf, at: trim ? onset(buf) : 0 }; return true; })
        .catch(() => false);
    })).then((r) => r.some(Boolean));
  };
  const loadClips = () => loadBank(CLIPS, (name) => `${SFX_URL}${name}.mp3`, clips, true);
  const loadFoley = (names = regularFoley) => loadBank(names, (name) => `${FOLEY_URL}${name}.mp3`, foley, (n) => !ELHALO_FOLEY[n]?.loop);
  const loadLyria = () => loadBank(LYRIA_CLIPS, (name) => `${ELHALO_LYRIA_URL}${name}.mp3`, lyria, false);
  const clipTimer = setTimeout(loadClips, 1500); // after the canyon itself has loaded
  // Make the warning and close-quarters tells available even on a late join.
  loadFoley(['gateSiren','luchaPunch','luchaCharge']);
  const foleyTimer = setTimeout(loadFoley, 1800);
  const lyriaTimer = setTimeout(loadLyria, 2400);

  const playEntry = (dest, entry, t, v = 1, rate = 1, cut = 0) => {
    if (!entry) return false;
    const s = ctx.createBufferSource(); s.buffer = entry.buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = v;
    const len = ((entry.buf.duration || 1) - entry.at) / rate;
    if (cut && cut < len) {
      g.gain.setValueAtTime(v, t + cut * 0.55);
      g.gain.linearRampToValueAtTime(0.0001, t + cut);
      s.connect(g).connect(dest);
      s.start(t, entry.at);
      s.stop(t + cut + 0.02);
    } else {
      s.connect(g).connect(dest);
      s.start(t, entry.at);
    }
    return true;
  };
  const clip = (dest, name, t, v = 1, rate = 1, cut = 0) => playEntry(dest, clips[name], t, v, rate, cut);
  const fclip = (dest, name, t, v = 1, rate = 1, cut = 0) => playEntry(dest, foley[name], t, v, rate, cut);

  // Raise the body of a heavy shot while rounding off just the loudest peaks.
  // Keep this on the shooter's own channel so a whole squad can't swamp the mix.
  let blastCurve;
  function driveShot(shot, dest, gain) {
    const drive = ctx.createGain();
    drive.gain.value = gain;
    const shape = ctx.createWaveShaper();
    blastCurve ??= Float32Array.from({ length: 2049 }, (_, i) => 1.85 * Math.tanh((i - 1024) / 900));
    shape.curve = blastCurve;
    shape.oversample = '2x';
    shot.connect(drive).connect(shape).connect(dest);
  }

  let cylinder = 0, fieldTake = 0;
  function nextMagnum() {
    for (let i = 0; i < MAGNUM.length; i++) {
      const name = MAGNUM[cylinder++ % MAGNUM.length];
      if (clips[name]) return name;
    }
    return 'magnum0';
  }

  function closeReport(shot, dest, id, name, t) {
    const profile = REPORTS[id];
    driveShot(shot, dest, profile.drive);
    // Blend a short slice of the field transient with the close mic. Keep
    // its long natural echo exclusive to the revolver.
    if (id !== 'revolver') {
      const field = MAGNUM[fieldTake++ % MAGNUM.length];
      clip(shot, field, t+.003, profile.action ? profile.level : .46,
        (profile.crack || (id === 'pistol' ? 1.19 : .84)) * (.98 + Math.random()*.04),
        profile.cut || (id === 'pistol' ? .17 : .27));
    }
    if (profile.action) {
      // A small metal return between rounds.
      fclip(shot, 'gunRack', t + profile.action, .19, profile.rate, .065);
      return;
    }
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = id === 'revolver' ? 1250 : 1750;
    body.connect(shot);
    clip(body, id === 'revolver' ? name : profile.body, t+.013, profile.level, profile.rate, profile.tail);
    const reflection = ctx.createBiquadFilter();
    reflection.type = 'bandpass';
    reflection.frequency.value = 1150;
    reflection.Q.value = .48;
    reflection.connect(shot);
    clip(reflection, name, t+profile.slap, .18, .9, profile.tail);
    if (id === 'pistol') fclip(shot, 'gunRack', t+.039, .24, 1.24, .09);
    if (id === 'revolver') {
      fclip(shot, 'dryFire', t, .27, .93, .055);
      clip(reflection, name, t+.356, .074, .76, .52);
    }
  }

  function heavyShot(shot, dest, id, name, t) {
    const sniper = id === 'francotirador', short = id === 'escopetita';
    driveShot(shot, dest, short ? 1.65 : 2.25);
    // The blast swells behind the crack. A slower copy gives the roar the same texture as the original.
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass'; body.frequency.value = sniper ? 2600 : 1450;
    body.connect(shot);
    clip(body, name, t + 0.024, 0.82, sniper ? 0.68 : 0.56, 1.2);
    nz(shot, t + 0.012, short ? 0.46 : 0.8, { type: 'lowpass', f: sniper ? 3800 : 2300, f2: 220, v: 0.84 });
    nz(shot, t + 0.04, sniper ? 1.95 : 1.55, { type: 'lowpass', f: 740, f2: 120, v: short ? 0.62 : 1.15 });
    if (sniper) {
      nz(shot, t + 0.022, 0.46, { f: 5200, f2: 420, q: 6, v: 0.88 });
      nz(shot, t + 0.06, 0.66, { f: 1850, f2: 590, q: 15, v: 0.65 });
    }

    // Stagger the reflections and progressively lose the top end down the canyon.
    const span = sniper ? 1.3 : short ? 0.72 : 1;
    for (const [delay, level, hz] of [[0.12, 0.29, 2800], [0.29, 0.16, 1700], [0.54, 0.08, 950]]) {
      const echo = ctx.createBiquadFilter();
      echo.type = 'lowpass'; echo.frequency.value = hz;
      const cut = ctx.createBiquadFilter();
      cut.type = 'highpass'; cut.frequency.value = 270;
      echo.connect(cut).connect(shot);
      nz(echo, t + delay * span, span * 1.25, { f: hz / 2, q: 0.55, v: level * 1.5 });
      clip(echo, name, t + delay * span, level, 0.78 - delay * 0.36, 1.2);
    }
  }

  // The canyon: one wall throws a round back after about a fifth of a second, the far one after twice that, and the
  // rest rolls away down the gorge. Built the first time somebody fires.
  let canyon = null;
  const canyonIn = () => {
    if (canyon) return canyon;
    const sr = ctx.sampleRate, n = Math.floor(sr * 1.5), ir = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const s = i / sr; lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.4 * Math.min(1, s / 1.2)); d[i] = lp * Math.exp(-s * 3.6) * Math.min(1, s / 0.03) * 0.35; }
      for (const [at, k] of [[0.19, 1.1], [0.42, 0.55], [0.66, 0.25]]) { // longer taps: echoes roll back as thumps, not clicks
        const i0 = Math.floor((at + ch * 0.011) * sr);
        for (let j = 0; j < 2400 && i0 + j < n; j++) d[i0 + j] += (Math.random() * 2 - 1) * k * Math.exp(-j / 900);
      }
    }
    const cv = ctx.createConvolver(); cv.buffer = ir;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800;
    const g = ctx.createGain(); g.gain.value = 1.7;
    cv.connect(lp).connect(g).connect(sfx);
    canyon = cv; return cv;
  };
  const canyonSend = (wet = 0.28, pan = 0, vol = 1, far = 0) => {
    const dry = bus(vol, far, pan);
    if (!(wet > 0)) return dry;
    const out = ctx.createGain();
    out.connect(dry);
    const s = ctx.createGain();
    s.gain.value = wet * Math.max(0.15, Math.min(1.2, Number(vol) || 1));
    out.connect(s).connect(canyonIn());
    return out;
  };
  // Stereo panning helper for directional incoming hits and world sources.
  const panBus = (pan = 0, dest = sfx) => {
    const p = Math.max(-0.9, Math.min(0.9, Number(pan) || 0));
    if (!p || !ctx.createStereoPanner) return dest;
    const sp = ctx.createStereoPanner();
    sp.pan.value = p;
    sp.connect(dest);
    return sp;
  };
  // A single soft limit on the whole barrage keeps overlapping shells
  // and delayed network bursts from stacking their full peaks.
  let impacts;
  function impactBus() {
    if (!impacts) {
      impacts=ctx.createGain();
      const out=ctx.createGain();
      // Leave headroom for gunfire and music during the return pass.
      out.gain.value=.74;
      driveShot(impacts,out,1.06);
      out.connect(sfx);
      const send=ctx.createGain();
      send.gain.value=.27;
      out.connect(send).connect(canyonIn());
    }
    return impacts;
  }
  const horn = (t, n, dur, v) => {
    const f = midi(n), out = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.05); lp.frequency.linearRampToValueAtTime(1700, t + dur);
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(v, t + 0.03); out.gain.setValueAtTime(v * 0.85, t + dur - 0.04); out.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.06);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.009, t + Math.min(0.25, dur));
    vib.connect(vg);
    for (const [type, det] of [['sawtooth', -6], ['sawtooth', 5], ['square', 0]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; vg.connect(o.frequency);
      const g = ctx.createGain(); g.gain.value = type === 'square' ? 0.25 : 0.5; o.connect(g).connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
    vib.start(t); vib.stop(t + dur + 0.1); lp.connect(out).connect(music);
  };
  const playStinger = (name, gain = 0.5) => {
    const entry = lyria[name], spec = ELHALO_LYRIA[name];
    if (!entry || !spec) return false;
    const t = ctx.currentTime, span = Math.min(spec.maxDuration || 8.5, Math.max(0.5, entry.buf.duration || 8.5));
    const s = ctx.createBufferSource(); s.buffer = entry.buf;
    const g = ctx.createGain();
    const fadeIn = Math.min(spec.fadeIn ?? 0.12, span * 0.25);
    const holdEnd = Math.max(fadeIn, span - (spec.fadeOut ?? 2.0));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + fadeIn);
    g.gain.setValueAtTime(gain, t + holdEnd);
    g.gain.linearRampToValueAtTime(0.0001, t + span);
    s.connect(g).connect(sfx);
    s.start(t);
    s.stop?.(t + span + 0.04);
    return true;
  };

  // The tension layer: a low pulse under the music that swells when the fight is hot. It is generated here,
  // like everything else, and it rides the music bus so the volume slider and MUTE take it with them.
  let tension = 0, tensionNodes = null;
  function ensureTension() {
    if (tensionNodes) return tensionNodes;
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 7;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 48;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 36;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1.6;   // the heartbeat
    const lfoG = ctx.createGain(); lfoG.gain.value = 240;
    lfo.connect(lfoG).connect(lp.frequency);
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(music);
    o.start(); o2.start(); lfo.start();
    tensionNodes = { g, o, lfo };
    return tensionNodes;
  }

  let muted = false, playing = false, level = 0, el = null;
  let mazoSrc = null, mazoGain = null, creekSrc = null, creekGain = null, creekPan = null;
  let windSrc = null, windGain = null, nightSrc = null, nightGain = null;
  let lastGrunt = -99, simultaneous = 0;
  let lastEloteVoice = -99, lastSplashAt = -99, lastMedalAt = -99;
  let casingAlt = 0, swingAlt = 0, potAlt = 0, stepAlt = 0, creekAlt = 0;
  let christmas=false, awaitingLobby=false;
  function bells(dest, notes, gap=.11) {
    notes.forEach((hz,i)=>{
      const t=ctx.currentTime+i*gap;
      tone(dest,t,.48,hz,{v:.16});
      tone(dest,t,.23,hz*2.71,{v:.048});
    });
  }
  function ensureEl() {
    if (typeof Audio === 'undefined') return null;
    const url = christmas ? CHRISTMAS_MUSIC_URL : MUSIC_URL;
    if (el) {
      if (el.getAttribute('src') !== url) { el.pause(); el.src = url; }
      return el;
    }
    el = new Audio(url); el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
    try { ctx.createMediaElementSource(el).connect(music); } catch { el.volume = 0.5; }
    return el;
  }
  function applyMusic() {
    // Wait for the server to lock the season before loading either recording.
    const gain=awaitingLobby ? 0 : MUSIC_LEVELS[level][1];
    music.gain.value = gain * (api._mazoOn && mazoSrc ? 0.35 : 1);
    if (playing && !muted && gain>0) ensureEl()?.play().catch(() => {});
    else if (el && !el.paused) el.pause();
  }
  let pumpGain = null, nextStroke = 0;
  const motors = [];
  let chargeBus = null;
  // Each fuel pulse extends one voice per shooter. Schedule the tail on the
  // audio clock so losing focus or missing a release can never leave a loop on.
  const burners = new Map(), beams = new Map();
  // Keep a single oscillator bank per shooter. Each pulse moves the stop
  // forward on the audio clock, even if the release event never arrives.
  function focus(id, vol, pan, power) {
    const t = ctx.currentTime;
    let voice = beams.get(id);
    if (!voice || voice.until < t) {
      const gain = ctx.createGain(), stereo = ctx.createStereoPanner?.();
      if (stereo) gain.connect(stereo).connect(sfx);
      else gain.connect(sfx);
      const waves = [.501, 1, 2.013].map(ratio => {
        const wave = ctx.createOscillator();
        wave.type = ratio<=1 ? 'triangle' : 'sine';
        wave.frequency.value = 156*ratio;
        wave.connect(gain);
        wave.start(t);
        return { wave, ratio };
      });
      voice = { gain, stereo, waves };
      beams.set(id,voice);
      waves[0].wave.onended = () => { if (beams.get(id)===voice) beams.delete(id); };
      clip(gain,'laser',t,.72,1.7,.11);
      nz(gain,t,.37,{type:'highpass',f:3700,f2:1200,v:.75});
    }
    voice.until = t+.19;
    voice.stereo?.pan.setTargetAtTime(pan,t,.025);
    const level = vol*(.095+.075*power);
    nz(voice.gain,t,.23,{ f:820+power*1250, f2:520, q:2.5, v:.79 });
    const g = voice.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(voice.level ?? 0,t);
    g.linearRampToValueAtTime(level,t+.022);
    g.setValueAtTime(level,voice.until);
    g.linearRampToValueAtTime(0,t+.27);
    voice.level = level;
    for (const {wave,ratio} of voice.waves) {
      wave.frequency.setTargetAtTime((156+143*power)*ratio,t,.047);
      wave.stop(t+.28);
    }
  }

  function alienShot(id,d,t,j,heat) {
    switch (id) {
      case 'trabuco': {
        // Gas escapes first. A hollow tube resonance drops into the chest note.
        const tube = ctx.createBiquadFilter();
        tube.type='lowpass'; tube.frequency.value=660;
        tube.connect(d);
        clip(tube,'cohete',t,.42,.74,.19);
        fclip(d,'tubeLoad',t+.095,.27,1.37,.115);
        nz(d,t,.073,{f:1520,f2:360,q:.67,v:.73});
        nz(d,t+.006,.34,{f:410*j,f2:108,q:2.7,v:1.7});
        tone(d,t,.42,186*j,{f2:48,v:.96,a:.008});
        tone(d,t+.019,.32,116*j,{f2:58,v:.67,a:.026});
        tone(d,t+.009,.22,337*j,{f2:105,v:.37,type:'triangle'});
        nz(d,t+.05,.59,{type:'lowpass',f:690,f2:95,v:.92});
        return;
      }
      case 'arpon':
        fclip(d,'gunRack',t,.83,.69,.39);
        clip(d,'franco',t+.014,.68,.86,.42);
        nz(d,t,.21,{type:'lowpass',f:3600,f2:380,v:1.2});
        tone(d,t+.008,.43,118*j,{f2:32,v:.82});
        tone(d,t+.023,.29,880*j,{f2:153,v:.23,type:'triangle'});
        return;
      case 'plasma':
        clip(d,'chispas',t,.34,1.32+j*.08,.12);
        nz(d,t,.09,{f:4300,f2:1200,q:1.7,v:.64});
        tone(d,t,.18,(740+heat*420)*j,{type:'triangle',f2:93,v:.44});
        tone(d,t,.13,167*j,{f2:64,v:.37});
        if (heat>.98) nz(d,t+.07,.95,{type:'highpass',f:5600,f2:820,v:.29});
        return;
      case 'carabina':
        clip(d,'rifle',t,.67,1.22*j,.18);
        clip(d,'chispas',t+.012,.39,.82*j,.26);
        nz(d,t,.062,{type:'highpass',f:2400,v:.54});
        tone(d,t,.19,220*j,{f2:71,v:.5});
        tone(d,t+.01,.19,1740*j,{f2:520,v:.13,type:'triangle'});
        return;
      case 'agujas': case 'aguijon': {
        const rifle = id==='aguijon';
        clip(d,'agujas',t,rifle ? .68 : .47,(rifle ? .86 : 1.22)*j,.22);
        nz(d,t,.065,{f:3500,f2:1350,v:.55});
        for (const f of [1920,2750,3890])
          tone(d,t,.15,f*j*(rifle ? .68 : 1),{f2:f*.36,v:.109});
        if (rifle) tone(d,t,.21,198,{f2:56,v:.58});
        return;
      }
    }
  }
  const api = {
    season(value, idle=false) {
      christmas=value;
      awaitingLobby=idle;
      if(christmas) {
        api.mazoStop();
        api.setTension(0);
      }
      applyMusic();
      if (!idle) return loadFoley(winterFoley);
    },
    winterAttack(type,pan,vol) {
      const d=bus(vol,0,pan), t=ctx.currentTime;
      if(type==='gordo') {
        for(const at of [0,.22,.44]) tone(d,t+at,.21,170,{type:'triangle',f2:92,v:.35});
      } else if(type==='llorona') {
        tone(d,t,1.4,660,{f2:1175,v:.18});
        tone(d,t,1.5,665,{f2:1185,v:.14});
      } else if(type==='granjero'||type==='luchador') {
        nz(d,t,.22,{f:2300,f2:430,q:1.2,v:.4});
      } else if(type==='mariachi') {
        tone(d,t,.11,350,{type:'triangle',f2:95,v:.28});
        nz(d,t,.05,{f:2300,v:.22});
      } else {
        bells(d,type==='padre'?[660,830,988]:type==='chupacabra'?[1245,1480,1245]:[988,1318]);
      }
    },
    chime(pan,vol,type) {
      const hz=({luchador:740,mariachi:440,granjero:660,padre:988,chupacabra:830,llorona:554,cucuy:147,nahual:330,volador:1175,gordo:196,lechuza:1320})[type]||660;
      bells(bus(vol,0,pan),[hz,hz*.75]);
    },
    focus,
    metalHit(pan,vol) {
      const t=ctx.currentTime, d=canyonSend(.26,pan,vol);
      fclip(d,'barrelKick',t,.48,1.32,.23);
      nz(d,t,.15,{f:1900,f2:340,v:.72});
      for (const f of [850,1370,2630]) tone(d,t,.44,f,{v:.12,f2:f*.92});
    },
    crystalHit(pan,vol) {
      const d=canyonSend(.29,pan,vol), t=ctx.currentTime;
      fclip(d,'potBreak1',t,.72,1.55,.48);
      for(let i=0;i<9;i++) tone(d,t+Math.random()*.14,.44,1380+Math.random()*4020,{v:.095});
      nz(d,t,.29,{f:4850,f2:960,v:.86});
    },
    crackle(vol, pan) {
      const t = ctx.currentTime, out = bus(vol,0,pan);
      nz(out,t,.29,{ type:'lowpass', f:540, f2:170, v:.25 });
      nz(out,t,.046,{ f:1200+Math.random()*2400, f2:500, v:.17 });
    },
    flame(id, vol = 1, pan = 0) {
      const t = ctx.currentTime;
      let voice = burners.get(id);
      if (!voice || t > voice.until) {
        const out = ctx.createGain(), stereo = ctx.createStereoPanner?.();
        if (stereo) out.connect(stereo).connect(sfx);
        else out.connect(sfx);
        const [spark, level, rate] = SHOTS.lanzallamas;
        if (!clip(out,spark,t,level,rate,.075)) nz(out,t,.048,{ f:3600, q:3, v:.56 });
        tone(out,t,.16,152,{ f2:48, v:.32 });
        nz(out,t+.02,.45,{ type:'lowpass', f:2400, f2:240, v:.85 });
        const source = ctx.createBufferSource();
        source.buffer = noise;
        source.loop = true;
        for (const [freq, level] of [[115,1.8],[420,.58],[1900,.14]]) {
          const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
          filter.type = 'bandpass';
          filter.frequency.value = freq;
          filter.Q.value = .78;
          gain.gain.value = level;
          source.connect(filter).connect(gain).connect(out);
        }
        source.start(t,Math.random());
        voice = { source, out, stereo };
        burners.set(id,voice);
        source.onended = () => { if (burners.get(id) === voice) burners.delete(id); };
      }
      const { source, out, stereo } = voice;
      if (stereo) stereo.pan.setTargetAtTime(pan,t,.02);
      source.playbackRate.setTargetAtTime(.88+Math.random()*.24,t,.04);
      nz(out,t+Math.random()*.085,.028,{ f:2100+Math.random()*2400, v:.16 });
      voice.until = t+.19;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(vol,t);
      out.gain.setValueAtTime(vol,voice.until);
      out.gain.linearRampToValueAtTime(vol*.21,t+.25);
      out.gain.linearRampToValueAtTime(vol*.38,t+.28);
      out.gain.linearRampToValueAtTime(0,t+.43);
      source.stop(t+.44);
    },
    ctx,
    hasFoley(name) { return !!foley[name]; },
    hasLyria(name) { return !!lyria[name]; },
    loadExtra() { return Promise.all([loadFoley(), loadLyria()]).then((r) => r.some(Boolean)); },
    resume() { if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {}); },
    setMuted(m) { muted = m; if (m) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); applyMusic(); },
    music(on) { if (on === playing) return; playing = on; applyMusic(); },  // call from a tap: browsers block autoplay
    setMusicLevel(i) { level = ((i % MUSIC_LEVELS.length) + MUSIC_LEVELS.length) % MUSIC_LEVELS.length; applyMusic(); return level; },
    get musicLevel() { return level; },
    get musicPlaying() { return !!el && !el.paused; },
    // 0 = quiet street, 1 = the whole canyon is on top of you. The caller smooths it; this just follows.
    setTension(x) {
      const v = christmas ? 0 : Math.max(0, Math.min(1, Number(x) || 0));
      tension = v;
      if (!v) { if (tensionNodes) tensionNodes.g.gain.value = 0; return 0; }
      const n = ensureTension(), t = ctx.currentTime;
      n.g.gain.setTargetAtTime(0.3 * v, t, 0.4);
      n.lfo.frequency.setTargetAtTime(1.5 + 2.8 * v, t, 0.7);
      n.o.frequency.setTargetAtTime(44 + 20 * v, t, 0.9);
      return v;
    },
    get tension() { return tension; },
    setCreek(vol = 0, pan = 0) {
      const v = muted ? 0 : Math.max(0, Math.min(0.28, Number(vol) || 0));
      const t = ctx.currentTime;
      if (!creekSrc) {
        if (v <= 0.005 || !foley.waterfallLoop) return;
        creekSrc = ctx.createBufferSource();
        creekSrc.buffer = foley.waterfallLoop.buf;
        creekSrc.loop = true;
        creekGain = ctx.createGain();
        creekGain.gain.value = 0;
        if (ctx.createStereoPanner) {
          creekPan = ctx.createStereoPanner();
          creekPan.pan.value = Math.max(-0.85, Math.min(0.85, Number(pan) || 0));
          creekSrc.connect(creekGain).connect(creekPan).connect(fmAmb);
        } else {
          creekSrc.connect(creekGain).connect(fmAmb);
        }
        creekSrc.start(t);
      }
      // setTargetAtTime returns undefined, so a `??` fallback would always run and step the gain over the ramp.
      if (creekGain.gain.setTargetAtTime) creekGain.gain.setTargetAtTime(v, t, 0.35);
      else creekGain.gain.value = v;
      if (creekPan) creekPan.pan.setTargetAtTime?.(Math.max(-0.85, Math.min(0.85, Number(pan) || 0)), t, 0.25);
    },
    pipeDrop(pan, vol) {
      const t = ctx.currentTime, dest = bus(vol, 0, pan);
      const pitch = 610 + Math.random()*220;
      tone(dest,t,.085,pitch,{ f2: pitch*1.85, v:.095 });
      nz(dest,t,.065,{ f:2900, q:1.4, v:.067 });
      tone(dest,t+.105,.13,pitch,{ f2: pitch*1.6, v:.024 });
    },
    setAmbience({ active = true, night = 0, combat = 0, indoors = 0, machinery = 0, climb = 0 } = {}) {
      const n = Math.max(0, Math.min(1, Number(night) || 0));
      const c = Math.max(0, Math.min(1, Number(combat) || 0));
      const ind = Math.max(0, Math.min(1, Number(indoors) || 0));
      const t = ctx.currentTime;
      const windV = muted || !active ? 0 : (0.062 + .115*climb) * (1 - 0.35 * n) * (1 - 0.55 * ind) * (1 - 0.45 * c);
      const nightV = muted || !active ? 0 : 0.085 * n * (1 - 0.45 * ind) * (1 - 0.5 * c);
      // Two slightly out-of-step motors beating through the concrete, with
      // an occasional pair of muffled piston strokes. Share the SFX mute.
      const pump = active && !muted ? machinery * (1 - .65*c) : 0;
      if (pump > .01 && !pumpGain) {
        pumpGain = ctx.createGain();
        pumpGain.gain.value = 0;
        pumpGain.connect(sfx);
        for (const hz of [59, 118.6, 177]) {
          const motor = ctx.createOscillator();
          motor.frequency.value = hz;
          motor.connect(pumpGain);
          motor.start(t);
          motors.push(motor);
        }
        nextStroke = t + 1;
      }
      if (pumpGain) pumpGain.gain.setTargetAtTime(.033*pump,t,active ? .55 : .08);
      if (pump > .12 && t >= nextStroke) {
        nextStroke = t + 3.4 + Math.random()*2.6;
        nz(pumpGain,t,.68,{ f:270, f2:105, q:2, v:5 });
        tone(pumpGain,t+.29,.5,145,{ f2:72, v:1.75, a:.025 });
      }
      if (!windSrc && windV > 0.004 && foley.canyonWindLoop) {
        windSrc = ctx.createBufferSource();
        windSrc.buffer = foley.canyonWindLoop.buf;
        windSrc.loop = true;
        windGain = ctx.createGain();
        windGain.gain.value = 0;
        windSrc.connect(windGain).connect(fmAmb);
        windSrc.start(t);
      }
      if (windGain) {
        if (windGain.gain.setTargetAtTime) windGain.gain.setTargetAtTime(windV, t, 0.6);
        else windGain.gain.value = windV;
      }
      if (!nightSrc && nightV > 0.004 && foley.canyonNightLoop) {
        nightSrc = ctx.createBufferSource();
        nightSrc.buffer = foley.canyonNightLoop.buf;
        nightSrc.loop = true;
        nightGain = ctx.createGain();
        nightGain.gain.value = 0;
        nightSrc.connect(nightGain).connect(fmAmb);
        nightSrc.start(t);
      }
      if (nightGain) {
        if (nightGain.gain.setTargetAtTime) nightGain.gain.setTargetAtTime(nightV, t, 0.6);
        else nightGain.gain.value = nightV;
      }
    },
    // the hammer falls on nothing: a dry mechanical click
    empty() {
      const t = ctx.currentTime;
      if (fclip(sfx, 'dryFire', t, 0.62, 0.96 + Math.random() * 0.08)) return;
      nz(sfx, t, 0.025, { f: 3400, q: 5, v: 0.4 }); tone(sfx, t, 0.03, 1150, { f2: 800, type: 'triangle', v: 0.1 }); tone(sfx, t, 0.05, 210, { f2: 120, v: 0.22 });
    },
    swap(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'weaponSwap', t, 0.56, 0.95 + Math.random() * 0.1)) return;
      nz(d, t, 0.08, { f: 2500, q: 3, v: 0.25 });
    },
    throw(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan), name = swingAlt++ % 2 ? 'meleeSwing1' : 'meleeSwing0';
      if (fclip(d, name, t, 0.58, 1.05 + Math.random() * 0.12)) return;
      nz(d, t, 0.2, { f: 600, f2: 2000, q: 1, v: 0.25 });
    },
    boom(pan = 0, vol = 1, far = 0, kind = null, distance = 0) {
      const t = ctx.currentTime + orbitalDelay(distance);
      if (kind === 6) {
        const d = canyonSend(.18,pan,vol,far);
        fclip(d,'waterSplash',t,.63,.82,.59);
        tone(d,t,.32,145,{f2:41,v:.68});
        nz(d,t,.34,{type:'lowpass',f:1600,f2:140,v:1.1});
        nz(d,t+.06,1.65,{type:'highpass',f:3100,f2:7100,v:.24});
        return;
      }
      if (kind === 0 || kind === 1 || kind === 2 || kind === 5) {
        const rocket = kind===2, pitch = .96+Math.random()*.08;
        const d = ctx.createBiquadFilter(), level = ctx.createGain();
        d.type = 'lowpass';
        d.frequency.value = 11500-10100*far;
        level.gain.value = vol;
        d.connect(level).connect(panBus(pan,impactBus()));
        // A short pressure front, then a slower body and reflections off the canyon.
        const span = rocket ? 1.57 : kind===5 ? 1.08 : .8;
        if (kind===0 || kind===1) clip(d,'escopeta',t,.48,1.27,.093);
        nz(d,t,.074,{ type:'highpass',f:rocket ? 1150 : 2400,f2:530,v:.53 });
        fclip(d,'boom',t+.008,.94,pitch/span);
        tone(d,t+.012,.47*span,rocket ? 97 : 144,{ f2:36,v:.76 });
        nz(d,t+.017,.94*span,{ type:'lowpass',f:2100,f2:120,v:1.08 });
        const echo = ctx.createBiquadFilter();
        echo.type = 'lowpass';
        echo.frequency.value = rocket ? 910 : 1560;
        echo.connect(d);
        fclip(echo,'boom',t+.16*span,.33,.79*pitch/span,1.1*span);
        if (rocket) {
          nz(d,t+.14,2.3,{type:'lowpass',f:510,f2:70,v:1.08});
          tone(d,t+.09,1.31,68,{f2:29,v:.44,a:.07});
        }
        if (far<.6) {
          for (let i=0; i<5; i++) nz(d,t+.13+Math.random()*.51*span,.087,
            { f:900+Math.random()*3200,q:2.8,v:.17 });
          if (rocket) fclip(d,'potBreak0',t+.36,.067,.73,.55);
        }
        return;
      }
      if (fclip(canyonSend(0.32, pan, vol, far), 'boom', t, 0.95, 0.96 + Math.random() * 0.08)) return;
      const d = bus(vol, far, pan);
      tone(d, t, 0.6, 90, { f2: 30, v: 1 }); nz(d, t, 0.7, { type: 'lowpass', f: 2500, f2: 200, v: 0.9 }); for (let k = 0; k < 6; k++) tone(d, t + 0.05 + k * 0.04, 0.12, 900 + k * 260, { type: 'triangle', v: 0.08 });
    },
    grunt(heavy, pan = 0, vol = 1) {
      const t = ctx.currentTime;
      // Simultaneous swings keep their own direction and pitch, with less gain in a crowd.
      simultaneous = t-lastGrunt<.12 ? simultaneous+1 : 1;
      if (simultaneous===1) lastGrunt=t;
      const d = canyonSend(.12,pan,vol/Math.sqrt(simultaneous));
      const rate = .91+Math.random()*.16;
      if (fclip(d,heavy ? 'luchaCharge' : 'luchaPunch',t,.88,rate)) return;
      if (fclip(d,heavy ? 'luchaPunch' : 'luchaCharge',t,.82,rate)) return;
      nz(d,t,.22,{f:570,f2:180,q:1.7,v:.5});
      tone(d,t,.16,145*rate,{type:'triangle',f2:61,v:.27});
    },
    smack(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'meleeHit', t, 0.82, 0.95 + Math.random() * 0.1)) return;
      nz(d, t, 0.12, { f: 400, q: 1, v: 0.8 }); tone(d, t, 0.1, 200, { f2: 80, v: 0.5 });
    },
    whoosh(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan), name = swingAlt++ % 2 ? 'meleeSwing1' : 'meleeSwing0';
      if (fclip(d, name, t, 0.62, 0.95 + Math.random() * 0.1)) return;
      nz(d, t, 0.18, { f: 500, f2: 1800, q: 2, v: 0.2 });
    },
    hitBeast() { tone(sfx, ctx.currentTime, 0.08, 700 + Math.random() * 300, { f2: 400, type: 'triangle', v: 0.18 }); },
    hitBot() { const t = ctx.currentTime; tone(sfx, t, 0.12, 1300 + Math.random() * 400, { type: 'square', v: 0.07 }); tone(sfx, t, 0.15, 2100, { type: 'triangle', v: 0.06 }); },
    die(kind, pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (kind === 'folklore') {
        tone(d, t, 0.45, 760, { f2: 240, type: 'sine', v: 0.22 });
        return nz(d, t + 0.04, 0.4, { type: 'bandpass', f: 1600, f2: 420, q: 3, v: 0.24 });
      }
      if (kind === 'beast') {
        tone(d, t, 0.26, 540, { f2: 180, type: 'sawtooth', v: 0.16 });
        return nz(d, t, 0.24, { type: 'bandpass', f: 1800, q: 1.8, v: 0.24 });
      }
      if (kind === 'heavy') {
        tone(d, t, 0.48, 180, { f2: 46, type: 'triangle', v: 0.35 });
        return nz(d, t, 0.36, { type: 'lowpass', f: 700, f2: 120, v: 0.35 });
      }
      tone(d, t, 0.3, 900, { f2: 1500, type: 'triangle', v: 0.25 }); nz(d, t + 0.05, 0.3, { type: 'highpass', f: 4000, v: 0.2 });
    },
    bolt(pan = 0, vol = 1) { tone(bus(vol, 0, pan), ctx.currentTime, 0.18, 600, { f2: 1400, type: 'sawtooth', v: 0.06 }); },
    mariachiNote(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'mariachiNote', t, 0.68, 0.94 + Math.random() * 0.14)) return;
      tone(d, t, 0.18, midi(76), { type: 'sawtooth', v: 0.12 });
      tone(d, t + 0.05, 0.18, midi(81), { type: 'triangle', v: 0.12 });
    },
    shieldHit(pan = 0, k = 0.6) {
      const t = ctx.currentTime, out = panBus(pan), amp = 0.65 + 0.35 * Math.max(0, Math.min(1, k));
      tone(out, t, 0.14, 2100, { f2: 820, type: 'sawtooth', v: 0.16 * amp });
      tone(out, t, 0.13, 1450, { f2: 560, type: 'sine', v: 0.22 * amp });
      nz(out, t, 0.06, { type: 'highpass', f: 2400, v: 0.28 * amp });
      tone(out, t, 0.1, 150, { f2: 56, type: 'triangle', v: 0.26 * amp });
    },
    hurt(pan = 0, k = 0.7) {
      const t = ctx.currentTime, out = panBus(pan), amp = 0.7 + 0.35 * Math.max(0, Math.min(1, k));
      tone(out, t, 0.16, 135, { f2: 40, type: 'sine', v: 0.45 * amp });
      tone(out, t, 0.14, 210, { f2: 72, type: 'triangle', v: 0.28 * amp });
      nz(out, t, 0.14, { type: 'bandpass', f: 480, q: 1.1, v: 0.55 * amp });
      nz(out, t, 0.06, { f: 1850, q: 1.5, v: 0.35 * amp });
    },
    shieldDown() {
      const t = ctx.currentTime;
      fclip(sfx, 'shieldDown', t, 0.9);
      // Distinct Halo-style electric shield pop crack + descending alert triad
      nz(sfx, t, 0.22, { type: 'bandpass', f: 2800, f2: 460, q: 1.5, v: 0.32 });
      [1120, 740, 440].forEach((hz, k) => tone(sfx, t + k * 0.065, 0.09, hz, { type: k === 0 ? 'sawtooth' : 'triangle', v: 0.18 }));
    },
    blockHit(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      tone(d, t, 0.09, 2400, { f2: 3400, type: 'sine', v: 0.12 });
      tone(d, t + 0.015, 0.07, 1750, { f2: 2600, type: 'triangle', v: 0.09 });
    },
    alarm() {
      const t = ctx.currentTime;
      tone(sfx, t, 0.065, 1360, { type: 'square', v: 0.14 });
      tone(sfx, t + 0.075, 0.065, 1080, { type: 'triangle', v: 0.17 });
    },
    camo() {
      const t = ctx.currentTime;
      nz(sfx, t, 0.45, { type: 'bandpass', f: 650, f2: 2600, q: 1.8, v: 0.24 });
      tone(sfx, t, 0.38, 480, { f2: 960, type: 'sine', v: 0.18, a: 0.04 });
      tone(sfx, t + 0.08, 0.32, 720, { f2: 1440, type: 'triangle', v: 0.12, a: 0.04 });
    },
    recharge() {
      const t = ctx.currentTime;
      if (fclip(sfx, 'shieldRecharge', t, 0.75)) return;
      tone(sfx, t, 1.1, 300, { f2: 1600, type: 'sine', v: 0.18, a: 0.08 });
    },
    pickup() { const t = ctx.currentTime; tone(sfx, t, 0.08, 1320, { type: 'triangle', v: 0.2 }); tone(sfx, t + 0.07, 0.12, 1760, { type: 'triangle', v: 0.2 }); },
    wave() { const t = ctx.currentTime; [74, 78, 81, 86].forEach((n, k) => horn(t + k * 0.12, n, 0.14 + (k === 3 ? 0.4 : 0), 0.22)); },
    death() {
      if (christmas) return bells(sfx,[784,659,494,392],.23);
      if (playStinger('gameover', 0.52)) return;
      const t = ctx.currentTime; [74, 73, 72, 71].forEach((n, k) => horn(t + k * 0.28, n - 12, 0.3 + (k === 3 ? 0.6 : 0), 0.22));
    },
    bell(pan = 0, vol = 1) {
      const t = ctx.currentTime;
      if (fclip(canyonSend(0.35, pan, vol), 'plazaBell', t, 0.88)) return;
      const d = bus(vol, 0, pan);
      [69, 76, 81].forEach((n, k) => tone(d, t, 1.2 - k * 0.2, midi(n), { type: 'sine', v: 0.18 / (k + 1) }));
    },
    chileSpawn(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      fclip(d, 'plazaBell', t, 0.55, 1.45, 0.55);
      [76, 80, 83, 88].forEach((n, k) => tone(d, t + k * 0.06, 0.42, midi(n), { type: 'triangle', v: 0.11 }));
    },
    // v3: the volador's shout, the big landings, La Doña's huff and ¡TORTA! shout, a street dog, the elote man's little horn
    aguila(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.24, pan, vol);
      const cry = fclip(d, 'aguilaCry', t, 0.85, 0.96 + Math.random() * 0.08);
      const shout = fclip(d, 'voiceAguila', t + 0.03, 0.85);
      if (cry || shout) return;
      horn(t, 79, 0.14, 0.2); horn(t + 0.14, 86, 0.5, 0.24); nz(d, t, 0.5, { f: 400, f2: 2200, q: 1.2, v: 0.25 });
    },
    thud(big, pan = 0, vol = 1) {
      const t = ctx.currentTime;
      if (big && fclip(canyonSend(0.25, pan, vol), 'donaThud', t, 0.95)) return;
      if (!big && fclip(canyonSend(0.18, pan, vol), 'donaThud', t, 0.62, 1.18)) return;
      const d = bus(vol, 0, pan);
      tone(d, t, big ? 0.9 : 0.6, big ? 48 : 70, { f2: 20, v: 1 }); nz(d, t, big ? 0.8 : 0.5, { type: 'lowpass', f: big ? 700 : 1100, f2: 80, v: 1 });
    },
    huff(sayAhiVoy = false, pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.18, pan, vol);
      if (sayAhiVoy && fclip(d, 'voiceAhiVoy', t, 0.88, 0.93)) return;
      tone(d, t, 0.5, 130, { f2: 85, type: 'sawtooth', v: 0.22, a: 0.05 }); nz(d, t, 0.4, { type: 'lowpass', f: 400, v: 0.4 });
    },
    torta(pan = 0, vol = 1) {
      const t = ctx.currentTime;
      if (fclip(canyonSend(0.26, pan, vol), 'voiceTorta', t, 1.0, 0.92)) return;
      const d = bus(vol, 0, pan);
      tone(d, t, 0.28, 220, { f2: 170, type: 'sawtooth', v: 0.24, a: 0.04 });
      tone(d, t, 0.28, 330, { f2: 250, type: 'square', v: 0.08, a: 0.04 });
      nz(d, t, 0.26, { type: 'lowpass', f: 800, v: 0.35 });
      tone(d, t + 0.26, 0.34, 290, { f2: 200, type: 'sawtooth', v: 0.26, a: 0.02 });
      tone(d, t + 0.26, 0.22, 440, { f2: 300, type: 'triangle', v: 0.1, a: 0.02 });
      horn(t + 0.26, 62, 0.3, 0.2);
      nz(d, t + 0.26, 0.3, { type: 'lowpass', f: 900, v: 0.32 });
    },
    bark(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'streetDogBark', t, 0.58, 0.92 + Math.random() * 0.16)) return;
      for (const k of [0, 0.16]) { tone(d, t + k, 0.09, 520, { f2: 300, type: 'square', v: 0.08 }); nz(d, t + k, 0.08, { f: 900, q: 2, v: 0.2 }); }
    },
    elote(lineIdx = -1, pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (!fclip(d, 'eloteHorn', t, 0.5)) {
        tone(d, t, 0.25, 1568, { type: 'triangle', v: 0.12 }); tone(d, t + 0.12, 0.35, 2093, { type: 'triangle', v: 0.1 });
      }
      if (lineIdx >= 0 && t - lastEloteVoice > 11) {
        const clipName = ['voiceElote1', 'voiceElote2', 'voiceElote3'][lineIdx % 3];
        if (fclip(d, clipName, t + 0.18, 0.55)) lastEloteVoice = t;
      }
    },
    bless(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'padreBless', t, 0.62)) return;
      [76, 81, 85].forEach((n, k) => tone(d, t + k * 0.06, 0.5, midi(n), { type: 'sine', v: 0.08, a: 0.05 }));
    },
    hitmark() { tone(sfx, ctx.currentTime, 0.04, 2600, { type: 'triangle', v: 0.06 }); },
    medal(runN = 2) {
      const t = ctx.currentTime;
      if (t - lastMedalAt < 0.3) return false;
      const name = runN === 2 ? 'voiceDoble' : runN === 3 ? 'voiceTriple' : runN > 3 ? 'voiceTanda' : null;
      if (name && fclip(sfx, name, t, 0.82)) { lastMedalAt = t; return true; }
      return false;
    },
    // ---- the guns. vol: 0..1 (how near), far: 0..1 (how muffled by the distance), low: 0..1 as the magazine runs dry.
    // Recorded shots drive the round with subtle pitch/filter variation and canyon slapback; synthesis adds weight and covers missing clips.
    gun(id, vol = 1, far = 0, low = 0, pan = 0, heat = 0) {
      if (id==='haz') return focus('preview',vol,pan,heat);
      if (id === 'machete') return api.slash(vol, far, pan);
      if (id === 'martillo') return api.slam(vol, far, pan);
      const alien = ['trabuco', 'arpon', 'plasma', 'carabina', 'agujas', 'aguijon'].includes(id);
      const t = ctx.currentTime, mine = vol >= 0.99 && far <= 0;
      const d = alien ? canyonSend(id === 'trabuco' ? .19 : .13, pan, vol, far) : bus(vol, far, pan);
      if (low > 0 && mine) tone(d, t, 0.03, 2100 + low * 900, { type: 'square', v: 0.045 });
      if (alien) return alienShot(id, d, t, .96 + Math.random() * .08, heat);
      const j = 0.95 + Math.random() * 0.1;
      const rec = SHOTS[id], shot = ctx.createGain();
      const name = id === 'revolver' ? nextMagnum() : rec?.[0];
      if (mine && REPORTS[id]) closeReport(shot, d, id, name, t);
      else if (mine && (id === 'escopeta' || id === 'escopetita' || id === 'francotirador')) heavyShot(shot, d, id, rec[0], t);
      else if (mine && id === 'cohetes') {
        driveShot(shot, d, 1.18);
        // The motor catches just after the launch and recedes past the end of the recording.
        tone(shot, t, 0.47, 135, { f2: 36, v: 0.62 });
        nz(shot, t + 0.015, 0.44, { f: 2100, f2: 360, q: 0.55, v: 0.95 });
        nz(shot, t + 0.075, 1.85, { type: 'lowpass', f: 720, f2: 105, v: 1.1 });
        nz(shot, t + 0.32, 2.1, { f: 1250, f2: 135, q: 0.8, v: 0.44 });
      } else if (mine && id === 'laser') {
        driveShot(shot, d, 1.75);
        nz(shot,t,.068,{f:6400,f2:1400,q:.64,v:.92});
        // Low fundamental plus an octave that carries on small speakers.
        tone(shot,t+.014,.88,105,{f2:31,v:.81});
        tone(shot,t+.045,.78,210,{f2:62,type:'triangle',v:.44});
        nz(shot,t+.08,1.12,{type:'lowpass',f:520,f2:68,v:.78});
        nz(shot,t+.23,1.28,{type:'lowpass',f:880,f2:135,v:.55});
        // A low pulse under the beam and two descending harmonics ringing out behind it.
        tone(shot, t, 0.52, 148, { f2: 39, v: 0.61 });
        for (const f of [278, 419]) tone(shot, t + 0.018, 0.74, f, { f2: f * 0.29, type: 'triangle', v: 0.22 });
        nz(shot, t + 0.035, 1.05, { f: 3100, f2: 240, q: 2, v: 0.55 });
        clip(shot, rec[0], t + 0.19, 0.21, 0.52, 1.1);
      } else {
        shot.connect(d);
        if (mine && rec) {
          shot.gain.value = 1.16;
          if (id === 'chispas' || id === 'agujas') tone(shot, t, 0.14, id === 'chispas' ? 240 : 340, { f2: 85, v: 0.22 });
        }
      }
      const wet = (rec ? rec[4] : 0.16) * (mine ? 1 : vol * (0.7 + far)); // the send skips the bus, so it takes the distance itself
      { const s = ctx.createGain(); s.gain.value = wet; shot.connect(s).connect(canyonIn()); }
      const space = id === 'laser' || id === 'chispas' || id === 'agujas';
      if (mine && (!space || id === 'laser')) { // your own round pushes the music back for a beat
        const g = duck.gain; g.cancelScheduledValues?.(t); g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0.6, t + 0.01); g.setTargetAtTime?.(1, t + 0.09, 0.25);
      }
      let tape = shot;
      if (rec && !space && clips[name]) {
        const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 170; shelf.gain.value = 7;
        const warmth = ctx.createBiquadFilter(); warmth.type = 'lowpass'; warmth.frequency.value = 11000 + Math.random() * 5000;
        shelf.connect(warmth).connect(shot);
        tape = shelf;
      }
      // Keep the old dry recording under the sniper's slower body and reflections.
      const pitchVariation = id === 'revolver' ? .014 : .045;
      const taped = (id === 'francotirador' && fclip(tape,'sniperCrack',t,.7,.98+Math.random()*.04))
        || (!!rec && clip(tape, name, t, rec[1], rec[2] * (1 + (Math.random()*2 - 1)*pitchVariation), rec[3]));
      if (taped) {
        if (id === 'cohetes') fclip(shot, 'rocketLaunch', t, 0.85, 0.96 + Math.random() * 0.08, mine ? 0.76 : 1.05);
        // the recordings are only the crack: a sub sweep, a punch small speakers can play, a body and a rolling boom go under it
        const w = WEIGHT[id];
        if (w) {
          const k = mine ? (REPORTS[id] ? .67 : 1) : .55, rapid = (WEAPONS[id]?.rate || 0) >= 9; // fast guns' tails would pile into mud
          tone(shot, t, w[2], w[0] * j, { f2: w[1], v: 0.55 * w[3] * k, a: 0.002 });
          tone(shot, t, w[2] * 0.6, w[0] * 2.2 * j, { f2: w[1] * 2.5, type: 'triangle', v: 0.22 * k, a: 0.002 });
          nz(shot, t + 0.004, w[4], { type: 'lowpass', f: 2400, f2: 260, v: 1.2 * w[5] * k });
          nz(shot, t + 0.03, w[6], { type: 'lowpass', f: 420, f2: 60, v: 0.16 * k * (rapid ? 0.5 : 1) });
        }
        return;
      }
      switch (id) {
        case 'revolver':
          nz(shot,t,.085,{ type:'highpass', f:2100, v:.88 });
          nz(shot,t+.01,.56,{ type:'lowpass', f:2200, f2:180, v:.92 });
          tone(shot,t,.24,122,{ f2:41, v:.64 });
          return nz(shot,t+.18,.62,{ f:680, f2:230, q:.6, v:.24 });
        case 'pistol': nz(shot, t, 0.03, { type: 'highpass', f: 3600, v: 0.45 }); nz(shot, t, 0.17, { f: 950 * j, q: 0.6, v: 0.8 }); tone(shot, t, 0.18, 128 * j, { f2: 38, v: 0.75 }); return nz(shot, t + 0.02, 0.28, { type: 'lowpass', f: 1500, f2: 300, v: 0.16 });
        case 'torreta': nz(shot, t, 0.025, { type: 'highpass', f: 3000, v: 0.3 }); nz(shot, t, 0.08, { f: 1050 * j, q: 0.6, v: 0.6 }); return tone(shot, t, 0.09, 105 * j, { f2: 42, v: 0.65, type: 'square' });
        case 'rafaga': nz(shot, t, 0.02, { type: 'highpass', f: 4200, v: 0.3 }); nz(shot, t, 0.07, { f: 1700 * j, q: 0.9, v: 0.5 }); return tone(shot, t, 0.08, 235 * j, { f2: 50, v: 0.45, type: 'square' });
        case 'escopeta': case 'escopetita': {
          const big = id === 'escopeta';
          nz(shot, t, 0.04, { type: 'highpass', f: 2600, v: 0.55 }); nz(shot, t, big ? 0.38 : 0.28, { type: 'lowpass', f: big ? 2300 : 3000, f2: big ? 260 : 420, v: 1 });
          tone(shot, t, big ? 0.3 : 0.22, (big ? 86 : 108) * j, { f2: big ? 30 : 40, v: big ? 1 : 0.85 }); return tone(shot, t, 0.1, 190 * j, { f2: 70, type: 'square', v: 0.25 });
        }
        case 'francotirador': nz(shot, t, 0.05, { type: 'highpass', f: 3000, v: 0.6 }); nz(shot, t, 0.42, { f: 700 * j, q: 0.5, v: 1 }); tone(shot, t, 0.34, 145 * j, { f2: 32, v: 1 }); return nz(shot, t + 0.05, 0.8, { type: 'highpass', f: 2500, v: 0.13 });
        case 'chispas': tone(shot, t, 0.16, 900 * j, { f2: 250, type: 'sawtooth', v: 0.15 }); tone(shot, t, 0.05, 1900 * j, { f2: 700, type: 'square', v: 0.05 }); nz(shot, t, 0.04, { f: 4200, q: 3, v: 0.14 }); return tone(shot, t, 0.1, 160 * j, { f2: 60, v: 0.35 });
        case 'agujas': tone(shot, t, 0.06, 2600 * j, { f2: 1700, type: 'triangle', v: 0.1 }); tone(shot, t, 0.05, 3400, { type: 'sine', v: 0.06 }); nz(shot, t, 0.02, { f: 5200, q: 4, v: 0.08 }); return tone(shot, t, 0.05, 220 * j, { f2: 90, v: 0.18 });
        case 'cohetes': {
          const launched = fclip(shot, 'rocketLaunch', t, 0.95, 0.96 + Math.random() * 0.08, 1.05);
          if (launched) return;
          nz(shot, t, 0.08, { type: 'lowpass', f: 600, v: 0.8 }); nz(shot, t, 0.6, { f: 380, f2: 1500, q: 0.7, v: 0.72 });
          return tone(shot, t, 0.26, 74, { f2: 38, v: 0.7 });
        }
        case 'rayo': return tone(shot, t, .26, 1580, { f2: 88, type: 'triangle', v: .52 });
        case 'laser': tone(shot, t, 0.5, 220, { f2: 1800, type: 'sawtooth', v: 0.2 }); nz(shot, t, 0.5, { f: 3000, q: 2, v: 0.3 }); return tone(shot, t, 0.4, 62, { f2: 30, v: 0.75 });
        default: // the rifle
          nz(shot, t, 0.02, { type: 'highpass', f: 4500, v: 0.22 }); nz(shot, t, 0.08, { f: 1550 * j, q: 0.7, v: 0.55 }); tone(shot, t, 0.09, 165 * j, { f2: 50, v: 0.5, type: 'square' });
          return nz(shot, t + 0.03, 0.16, { type: 'lowpass', f: 900, f2: 300, v: 0.07 });
      }
    },
    // the gun's own noises: magazines, shells, the pump, the bolt, a cell, the rocket tube
    mech(what) {
      const t = ctx.currentTime;
      switch (what) {
        case 'grab': return fclip(sfx, 'weaponSwap', t, 0.42, 1.06) || nz(sfx, t, 0.04, { f: 1700, q: 2, v: 0.1 });
        case 'cylinder':
          return fclip(sfx,'dryFire',t,.62,.86,.12) || nz(sfx,t,.07,{ f:2450, q:3, v:.36 });
        case 'emptyCylinder':
          for (let i=0; i<3; i++) api.casing('brass', .12+i*.054);
          return api.mech('cylinder');
        case 'magout':
          if (fclip(sfx, 'magOut', t, 0.62, 0.96 + Math.random() * 0.08)) return;
          nz(sfx, t, 0.05, { f: 2600, q: 4, v: 0.3 }); return tone(sfx, t, 0.08, 260, { f2: 120, v: 0.22 });
        case 'magin':
          if (fclip(sfx, 'magIn', t, 0.65, 0.96 + Math.random() * 0.08)) return;
          nz(sfx, t, 0.06, { f: 2000, q: 4, v: 0.36 }); nz(sfx, t + 0.012, 0.03, { f: 4200, q: 6, v: 0.2 }); return tone(sfx, t, 0.09, 190, { f2: 85, v: 0.38 });
        case 'rack':
          if (fclip(sfx, 'gunRack', t, 0.58, 1.04)) return;
          nz(sfx, t, 0.04, { f: 3400, q: 5, v: 0.3 }); tone(sfx, t, 0.05, 240, { f2: 130, v: 0.18 }); nz(sfx, t + 0.07, 0.05, { f: 2800, q: 5, v: 0.36 }); return tone(sfx, t + 0.07, 0.08, 170, { f2: 75, v: 0.34 });
        case 'shell':
          if (fclip(sfx, 'shellLoad', t, 0.6, 0.96 + Math.random() * 0.08)) return;
          nz(sfx, t, 0.05, { f: 1500, q: 3, v: 0.28 }); tone(sfx, t, 0.04, 420, { type: 'triangle', v: 0.1 }); return tone(sfx, t + 0.01, 0.06, 150, { f2: 90, v: 0.2 });
        case 'pump':
          if (fclip(sfx,'pumpRack',t,.77,1.12) || fclip(sfx,'shotgunPump',t,.62)) return;
          nz(sfx, t, 0.06, { f: 2200, q: 4, v: 0.32 }); tone(sfx, t, 0.08, 150, { f2: 80, v: 0.3 }); nz(sfx, t + 0.14, 0.07, { f: 2600, q: 4, v: 0.38 }); return tone(sfx, t + 0.14, 0.1, 130, { f2: 62, v: 0.42 });
        case 'bolt':
          if (fclip(sfx, 'gunRack', t, 0.58, 0.92)) return;
          nz(sfx, t, 0.05, { f: 3000, q: 5, v: 0.28 }); tone(sfx, t, 0.05, 230, { f2: 140, v: 0.14 }); nz(sfx, t + 0.17, 0.05, { f: 2400, q: 5, v: 0.3 }); nz(sfx, t + 0.3, 0.04, { f: 3300, q: 5, v: 0.26 }); return tone(sfx, t + 0.3, 0.08, 180, { f2: 85, v: 0.3 });
        case 'cell': nz(sfx, t, 0.04, { f: 2600, q: 4, v: 0.22 }); return tone(sfx, t, 0.14, 500, { f2: 1400, type: 'square', v: 0.06 });
        case 'vent': return nz(sfx, t, 0.5, { type: 'highpass', f: 3200, f2: 1500, v: 0.13 });
        case 'hum': return tone(sfx, t, 0.26, 220, { f2: 660, type: 'sawtooth', v: 0.05, a: 0.05 });
        case 'clunk':
          if (fclip(sfx, 'tubeLoad', t, 0.6, 1.05)) return;
          tone(sfx, t, 0.12, 140, { f2: 70, v: 0.4 }); return nz(sfx, t, 0.08, { type: 'lowpass', f: 800, v: 0.4 });
        case 'tubein':
          if (fclip(sfx, 'tubeLoad', t, 0.65, 0.96)) return;
          nz(sfx, t, 0.2, { f: 500, f2: 1400, q: 2, v: 0.25 }); tone(sfx, t + 0.18, 0.12, 130, { f2: 70, v: 0.4 }); return nz(sfx, t + 0.18, 0.07, { type: 'lowpass', f: 800, v: 0.35 });
        default: return undefined;
      }
    },
    // brass on the ground a moment later (slightly to the right of the ejection port)
    casing(kind, after = 0.35) {
      const t = ctx.currentTime + after, d = panBus(0.28 + Math.random() * 0.12);
      if (kind === 'shell') {
        if (fclip(d, 'casingShell', t, 0.44, 0.94 + Math.random() * 0.12)) return;
        tone(d, t, 0.05, 680, { f2: 520, type: 'triangle', v: 0.07 }); return nz(d, t, 0.04, { f: 1200, q: 2, v: 0.08 });
      }
      if (fclip(d, casingAlt++ % 2 ? 'casingBrass1' : 'casingBrass0', t, 0.36, 0.92 + Math.random() * 0.16)) return;
      const f = 4600 + Math.random() * 1400; [0, 0.07, 0.12].forEach((dt, k) => tone(d, t + dt, 0.05, f * (1 + k * 0.04), { v: 0.035 / (k + 1) }));
    },
    kill() { const t = ctx.currentTime; tone(sfx, t, 0.06, 620, { type: 'triangle', v: 0.13 }); tone(sfx, t + 0.055, 0.12, 930, { type: 'triangle', v: 0.12 }); },
    laserImpact(pan = 0, vol = 1) {
      const t=ctx.currentTime, d=canyonSend(.34,pan,vol*.67,1-vol);
      nz(d,t,.14,{f:4700,f2:720,q:.62,v:.84});
      tone(d,t+.02,.42,122,{f2:38,v:.58});
      nz(d,t+.06,.8,{f:1330,f2:186,q:.7,v:.44});
    },
    charge() {
      api.stopCharge();
      const t = ctx.currentTime, dur = WEAPONS.laser.charge;
      chargeBus = ctx.createGain();
      chargeBus.connect(sfx);
      for (const f of [44, 65.5, 88, 177]) {
        const osc = ctx.createOscillator(), envelope = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.7, t + dur*.72);
        osc.frequency.exponentialRampToValueAtTime(f * (f===44 ? 1.18 : 4.4), t + dur);
        envelope.gain.setValueAtTime(0, t);
        envelope.gain.linearRampToValueAtTime(f<=88 ? .18 : .115, t + dur - 0.04);
        envelope.gain.linearRampToValueAtTime(0, t + dur);
        osc.connect(envelope).connect(chargeBus);
        osc.start(t); osc.stop(t + dur);
      }
    },
    stopCharge() {
      if (!chargeBus) return;
      chargeBus.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
      chargeBus = null;
    },
    lunge(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'meleeSwing0', t, 0.72, 1.12)) return;
      nz(d, t, 0.25, { f: 400, f2: 2600, q: 1.5, v: 0.4 });
    },
    slash(vol = 1, far = 0, pan = 0) {
      const t = ctx.currentTime, d = bus(vol, far, pan);
      if (fclip(d, 'energySlash', t, 0.85, 0.95 + Math.random() * 0.1)) return;
      tone(d, t, 0.2, 1400, { f2: 300, type: 'sawtooth', v: 0.15 }); nz(d, t, 0.15, { f: 2600, q: 2, v: 0.4 });
    },
    slam(vol = 1, far = 0, pan = 0) {
      const t = ctx.currentTime, d = bus(vol, far, pan);
      if (fclip(d, 'gravitySlam', t, 0.95, 0.95 + Math.random() * 0.08)) return;
      tone(d, t, 0.7, 70, { f2: 25, v: 1 }); nz(d, t, 0.6, { type: 'lowpass', f: 900, f2: 100, v: 1 }); tone(d, t, 0.5, 500, { f2: 120, type: 'triangle', v: 0.2 });
    },
    mazoHit(big = false, pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'mazoHit', t, big ? 0.85 : 0.52, (big ? 0.92 : 1.08) + (Math.random() - 0.5) * 0.08)) return;
      tone(d, t, 0.18, big ? 320 : 420, { f2: big ? 680 : 760, type: 'triangle', v: 0.3 });
      api.smack(pan, vol);
    },
    stick(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'stickyLatch', t, 0.7)) return;
      tone(d, t, 0.08, 500, { type: 'square', v: 0.1 }); tone(d, t + 0.09, 0.08, 500, { type: 'square', v: 0.1 });
    },
    bounce(v = 0.6, pan = 0, vol = 1) { // the piñata off the ground: paper, and the candy inside
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'pinataBounce', t, 0.4 + 0.45 * v, 0.94 + Math.random() * 0.12)) return;
      tone(d, t, 0.06, 260, { f2: 170, type: 'triangle', v: 0.16 * v + 0.04 }); nz(d, t, 0.05, { f: 700, q: 1, v: 0.2 * v + 0.05 });
      for (let k = 0; k < 3; k++) nz(d, t + 0.02 + k * 0.03, 0.02, { f: 4800 + Math.random() * 1500, q: 6, v: 0.07 * v });
    },
    combine() {
      const t = ctx.currentTime;
      if (fclip(canyonSend(0.25), 'combine', t, 0.95)) return;
      for (let k = 0; k < 5; k++) tone(sfx, t + k * 0.03, 0.1, 3000 - k * 300, { type: 'triangle', v: 0.1 }); api.boom();
    },
    headshot() { const t = ctx.currentTime; tone(sfx, t, 0.07, 2900, { type: 'square', v: 0.09 }); tone(sfx, t + 0.05, 0.16, 4200, { type: 'sine', v: 0.14 }); },
    // the night things
    shriek(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.2, pan, vol);
      if (fclip(d, 'chupaShriek', t, 0.72, 0.94 + Math.random() * 0.12)) return;
      tone(d, t, 0.45, 1900, { f2: 3400, type: 'sawtooth', v: 0.09 }); tone(d, t, 0.45, 2300, { f2: 1500, type: 'square', v: 0.05 }); nz(d, t, 0.4, { f: 3500, q: 3, v: 0.25 });
    },
    wail(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.35, pan, vol);
      if (fclip(d, 'lloronaWail', t, 0.85, 0.96 + Math.random() * 0.08)) return;
      tone(d, t, 2.2, 520, { f2: 360, type: 'sine', v: 0.16, a: 0.4 }); tone(d, t + 0.05, 2.2, 780, { f2: 540, type: 'triangle', v: 0.06, a: 0.5 }); nz(d, t, 2.0, { f: 900, q: 6, v: 0.08 });
    },
    screech(pan = 0, vol = 1, behind = 0) {
      // Keep the dive cue dry and soften the high end behind the listener.
      const t = ctx.currentTime, d = bus(vol, behind * .8, pan);
      if (christmas) return bells(d,[1760,1480,1175,880],.09);
      if (fclip(d, 'lechuzaScreech', t, 0.78, 0.94 + Math.random() * 0.12)) return;
      tone(d, t, 0.6, 2400, { f2: 1200, type: 'sawtooth', v: 0.08 }); nz(d, t, 0.6, { f: 2800, q: 4, v: 0.3 });
    },
    growl(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'nahualGrowl', t, 0.78, 0.94 + Math.random() * 0.12)) return;
      tone(d, t, 0.9, 70, { f2: 55, type: 'sawtooth', v: 0.25 }); nz(d, t, 0.8, { type: 'lowpass', f: 300, v: 0.6 });
    },
    howl(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.28, pan, vol);
      if (fclip(d, 'nahualHowl', t, 0.8, 0.95 + Math.random() * 0.1)) return;
      tone(d, t, 1.4, 420, { f2: 760, type: 'triangle', v: 0.15, a: 0.3 });
    },
    trainWhistle(pan=0,vol=1) {
      const t=ctx.currentTime, d=canyonSend(.32,pan,vol);
      const rate=.88+Math.random()*.24, short=Math.random()<.45;
      if (fclip(d,'trainWhistle',t,.46+Math.random()*.14,rate,short?.44+Math.random()*.22:0)) return;
      const pattern=short ? [[0,.34+Math.random()*.14]] : [[0,.42+Math.random()*.1],[.58,.2+Math.random()*.08]];
      for(const [delay,duration] of pattern) {
        nz(d,t+delay,duration,{f:2700*rate,f2:1300*rate,q:.8,v:.1});
        for(const hz of [514,647,778]) tone(d,t+delay,duration,hz*rate,{f2:hz*rate*.92,v:.105,a:.065});
      }
    },
    trainChuff(speed,alternate,pan=0,vol=1) {
      const t=ctx.currentTime, d=bus(vol,0,pan);
      const pace=Math.min(1,speed/11), span=.21-.112*pace;
      const puff=alternate?'trainPuffAlt':'trainPuff';
      if (fclip(d,puff,t,alternate ? .25 : .35,.87+.37*pace)) return;
      nz(d,t,span,{type:'lowpass',f:1090+pace*530,f2:128,v:.47});
      nz(d,t+.022,span*.7,{f:2950,f2:880,q:.7,v:.105});
      tone(d,t,.085,98+pace*28,{f2:55,v:.16});
    },
    trainClack(speed,pan=0,vol=1) {
      if (!foley.trainRail) return api.railClack(false,pan,vol);
      fclip(canyonSend(.1,pan,vol),'trainRail',ctx.currentTime,.215,.96+.24*speed/11);
    },
    // Quiet accents under the main wheel beats. The whistle, brakes and
    // regular clacks still work if the extra winter bank hasn't arrived.
    trainJoint(speed,rattle,pan=0,vol=1) {
      const name=rattle?'trainRattle':'trainJoint';
      if (!foley[name]) return;
      const pace=Math.min(1,speed/11);
      fclip(bus(vol,0,pan),name,ctx.currentTime,(rattle ? .125 : .089)+.063*pace,.78+.29*pace);
    },
    trainCreak(bend,pan=0,vol=1) {
      if (foley.trainCreak) fclip(bus(vol,0,pan),'trainCreak',ctx.currentTime,.17+.1*bend,.84-.24*bend);
    },
    trainDrain(pan=0,vol=1) {
      if (foley.trainDrain) fclip(canyonSend(.12,pan,vol),'trainDrain',ctx.currentTime,.32,.95);
    },
    trainBell(pan=0,vol=1) {
      const t=ctx.currentTime, d=canyonSend(.24,pan,vol);
      for(const delay of [0,.36]) {
        nz(d,t+delay,.027,{f:3290,f2:920,v:.17});
        for(const [f,v] of [[812,.14],[1626,.07],[2263,.035]]) tone(d,t+delay,.78,f,{v,a:.005});
      }
    },
    trainBrake(pan=0,vol=1) {
      const t=ctx.currentTime, d=canyonSend(.14,pan,vol);
      if (fclip(d,'trainRelease',t,.41)) return;
      nz(d,t,.86,{type:'highpass',f:4180,f2:1180,v:.21});
      nz(d,t,.45,{f:1810,f2:770,q:9,v:.14});
      tone(d,t+.08,.18,97,{f2:48,v:.17});
    },
    honk(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.22, pan, vol);
      if (fclip(d, 'truckHorn', t, 0.78)) return;
      for (const k of [0, 0.25]) { tone(d, t + k, 0.2, 392, { type: 'square', v: 0.1 }); tone(d, t + k, 0.2, 494, { type: 'square', v: 0.08 }); }
    },
    engine(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'engineRev', t, 0.34, 0.92 + Math.random() * 0.14)) return;
      tone(d, t, 0.5, 55, { f2: 80, type: 'sawtooth', v: 0.08 });
    },
    roadkill(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'roadkill', t, 0.85, 0.95 + Math.random() * 0.1)) return;
      tone(d, t, 0.18, 120, { f2: 45, type: 'triangle', v: 0.5 }); nz(d, t, 0.14, { type: 'lowpass', f: 750, v: 0.45 });
    },
    beep(hi) { tone(sfx, ctx.currentTime, 0.12, hi ? 1320 : 880, { type: 'square', v: 0.08 }); },
    night() {
      if (christmas) return bells(sfx,[659,784,988,1318],.22);
      if (playStinger('nightfall', 0.52)) return;
      const t = ctx.currentTime; [62, 61, 57, 56].forEach((n, k) => tone(sfx, t + k * 0.35, 0.8, midi(n - 12), { type: 'triangle', v: 0.18, a: 0.1 }));
    },
    rumble(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'bufadoraGurgle', t, 0.72, 0.78)) return;
      nz(d, t, 1.1, { type: 'lowpass', f: 180, f2: 70, v: 0.7 }); tone(d, t, 1.0, 48, { f2: 32, type: 'sine', v: 0.28, a: 0.15 });
    },
    gurgle(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'bufadoraGurgle', t, 0.78, 1.05)) return;
      for (let k = 0; k < 5; k++) { nz(d, t + k * 0.14, 0.16, { f: 400 + k * 80, q: 4, v: 0.22 }); tone(d, t + k * 0.14, 0.12, 180 + k * 40, { f2: 90, type: 'sine', v: 0.08 }); }
    },
    blow(pan = 0, vol = 1) {
      const t = ctx.currentTime;
      if (fclip(canyonSend(0.35, pan, vol), 'bufadoraBlow', t, 0.95)) return;
      const d = bus(vol, 0, pan);
      nz(d, t, 1.6, { type: 'lowpass', f: 1400, f2: 280, v: 0.95 }); tone(d, t, 0.9, 70, { f2: 28, v: 0.7 }); nz(d, t, 0.7, { f: 900, f2: 2200, q: 1.2, v: 0.45 }); api.whoosh(pan, vol);
    },
    spicy() {
      const t = ctx.currentTime;
      nz(sfx, t, 0.35, { type: 'highpass', f: 1800, f2: 4000, v: 0.35 });
      tone(sfx, t, 0.2, 900, { f2: 500, type: 'sawtooth', v: 0.12 });
      tone(sfx, t + 0.08, 0.35, 420, { f2: 180, type: 'square', v: 0.1 });
      nz(sfx, t + 0.15, 0.5, { type: 'lowpass', f: 900, f2: 200, v: 0.28 });
    },
    schnuttin() {
      const t = ctx.currentTime;
      // A bouncy original fanfare that plays with the spoken title. Not a quote of any other jingle.
      [67, 71, 74, 79, 74, 83, 86].forEach((n, k) => tone(sfx, t + k * 0.09, 0.18, midi(n), { type: 'square', v: 0.16 }));
      tone(sfx, t + 0.7, 0.4, midi(79), { type: 'triangle', v: 0.12, a: 0.04 });
      nz(sfx, t, 0.3, { f: 1400, q: 2, v: 0.15 });
      fclip(sfx, 'voiceSchnuttin', t + 0.08, 0.95, 1.0);
    },
    hooves(pan=0,vol=1) {
      const d=canyonSend(.17,pan,vol), t=ctx.currentTime;
      for (const beat of [0,.105,.17,.29]) {
        tone(d,t+beat,.16,beat ? 113 : 84,{f2:39,v:beat ? .21 : .35});
        nz(d,t+beat,.13,{type:'lowpass',f:1900,f2:260,v:.19});
      }
      nz(d,t+.29,.21,{f:1800,f2:3400,q:.6,v:.12});
    },
    caballos(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(0.3, pan, vol);
      if (fclip(d, 'caballosStampede', t, 0.92)) return;
      nz(d, t, 2.4, { type: 'lowpass', f: 500, f2: 140, v: 0.95 });
      tone(d, t, 1.6, 60, { f2: 28, v: 0.7, a: 0.08 });
      nz(d, t + 0.4, 2.0, { f: 700, f2: 1800, q: 0.8, v: 0.45 });
      for (let k = 0; k < 8; k++) tone(d, t + 0.15 + k * 0.18, 0.3, 180 + (k % 3) * 40, { f2: 70, type: 'sine', v: 0.1 });
      horn(t + 0.2, 62, 0.8, 0.18); horn(t + 0.7, 67, 1.1, 0.2);
    },
    // La Presa: the floodgate siren, the wall of water, and the radio keypad's beep, buzz and clunk
    siren(vol = 1) {
      if (christmas) {
        const d=bus(vol,0,0), t=ctx.currentTime;
        nz(d,t,3,{type:'lowpass',f:105,f2:490,v:1.3});
        for (const n of [0,.27,.89,1.22]) nz(d,t+n,.24,{f:3600,f2:360,q:2,v:.85});
      }
      // Lock pins kick out in pairs, followed by the drop gates hitting their stops.
      const steel = canyonSend(.39,0,vol);
      for (const delay of [.72,.95,1.18]) {
        const t = ctx.currentTime+delay;
        nz(steel,t,.19,{type:'bandpass',f:990,f2:235,q:1.2,v:.3});
        nz(steel,t+1.65,.36,{type:'lowpass',f:280,f2:55,v:.64});
      }
      if (fclip(canyonSend(.28,0,vol),'gateSiren',ctx.currentTime,.69)) return;
      // Keep an audible warning if the recording couldn't be decoded.
      for (const side of [-1,1]) {
        const t = ctx.currentTime + (side > 0 ? .12 : 0);
        const horn = ctx.createOscillator(), gain = ctx.createGain();
        horn.type = side < 0 ? 'triangle' : 'sawtooth';
        const level = side < 0 ? .23 : .1;
        gain.gain.setValueAtTime(0,t);
        horn.frequency.setValueAtTime(265,t);
        for (let i = 0; i < 3; i++) {
          const start = t+i*1.36;
          gain.gain.linearRampToValueAtTime(level,start+.21);
          horn.frequency.exponentialRampToValueAtTime(705+side*7,start+.65);
          horn.frequency.exponentialRampToValueAtTime(352+side*4,start+1.36);
          gain.gain.linearRampToValueAtTime(.38*level,start+1.36);
        }
        horn.frequency.exponentialRampToValueAtTime(160,t+4.6);
        gain.gain.linearRampToValueAtTime(0,t+4.6);
        horn.connect(gain); gain.connect(canyonSend(.41,side*.45,vol));
        horn.start(t); horn.stop(t+4.61);
      }
    },
    surge() {
      if(!christmas) return fclip(sfx,'surge',ctx.currentTime,.92);
      const t=ctx.currentTime;
      nz(sfx,t,3.8,{type:'lowpass',f:250,f2:1550,v:1.1});
      for(let i=0;i<8;i++) nz(sfx,t+1.4+i*.13,.32,{f:1750-i*120,q:.9,v:.27});
    },
    floodRoar(vol = 1, pan = 0, near = 1) {
      const t = ctx.currentTime, d = canyonSend(0.35, 0, vol);
      if(!christmas) fclip(canyonSend(.32,pan,vol*near),'spillway',t,.78,.69);
      nz(d, t, 7, { type: 'lowpass', f: 300, f2: 900, v: 0.9 });
      nz(d, t + 0.4, 6.4, { type: 'bandpass', f: 1300, f2: 600, q: 0.7, v: 0.45 });
      tone(d, t, 6, 42, { f2: 30, v: 0.55, a: 0.6 });
    },
    beep() { const t = ctx.currentTime; tone(bus(0.5, 0, 0), t, 0.07, 1250, { type: 'sine', v: 0.12 }); },
    buzz() { const t = ctx.currentTime; tone(bus(0.6, 0, 0), t, 0.4, 110, { type: 'square', v: 0.14 }); },
    unlock() { const t = ctx.currentTime, d = bus(0.7, 0, 0); tone(d, t, 0.12, 660, { type: 'square', v: 0.08 }); tone(d, t + 0.12, 0.2, 990, { type: 'square', v: 0.08 }); nz(d, t + 0.32, 0.3, { type: 'lowpass', f: 400, f2: 150, v: 0.5 }); },
    // El Pilar de Otoño: radio squelch + massive cruiser horn echoing down the canyon, and giant orbital impacts
    orbitalCall(vol = 1) {
      const t = ctx.currentTime, b = bus(0.85 * vol, 0, 0), d = canyonSend(0.58, 0, vol);
      // Radio squelch + lock confirmation
      nz(b, t, 0.12, { type: 'bandpass', f: 2200, f2: 1600, q: 2.2, v: 0.26 });
      tone(b, t + 0.08, 0.09, 880, { type: 'square', v: 0.09 });
      tone(b, t + 0.19, 0.14, 1320, { type: 'square', v: 0.1 });
      // Massive low cruiser foghorn chord rolling through the canyon
      tone(d, t + 0.35, 3.6, 55, { f2: 49, type: 'sawtooth', v: 0.28, a: 0.35 });
      tone(d, t + 0.35, 3.6, 82.4, { f2: 74, type: 'sawtooth', v: 0.18, a: 0.4 });
      tone(d, t + 0.35, 3.8, 110, { f2: 98, type: 'triangle', v: 0.22, a: 0.45 });
      nz(d, t + 0.4, 3.2, { type: 'lowpass', f: 340, f2: 120, v: 0.42 });
      // Warning klaxon pulses
      for (let k = 0; k < 3; k++) {
        tone(d, t + 1.1 + k * 1.15, 0.45, 520, { f2: 390, type: 'sawtooth', v: 0.11, a: 0.04 });
      }
    },
    shutter(open) {
      const t=ctx.currentTime, d=bus(.76);
      nz(d,t,.48,{type:'bandpass',f:open?290:790,f2:open?700:260,q:1.9,v:.26});
      tone(d,t,.46,open?63:130,{type:'triangle',f2:open?140:48,v:.17,a:.045});
      for(let j=0;j<7;j++) nz(d,t+j*.059,.052,{f:1350+80*j,q:1.6,v:.16});
      nz(d,t+.462,.34,{type:'lowpass',f:1450,f2:190,v:.73});
      tone(d,t+.465,.33,119,{f2:44,v:.45});
    },
    orbitalBoom(pan = 0, vol = 1, far = 0, muffled = false, big = false, distance = 0, booth = false) {
      // The report lags the flash across the valley. Glass carries a sharper
      // crack than buried concrete and rings with the pressure wave.
      const t=ctx.currentTime+orbitalDelay(distance);
      const cutoff=booth ? 3800 : muffled ? 930 : 6700;
      const d=ctx.createBiquadFilter();
      d.type='lowpass';
      d.frequency.value=cutoff*(1-.63*Math.min(1,far));
      const level=ctx.createGain();
      level.gain.value=Math.max(.17,vol)*(big?1.12:.83);
      d.connect(level).connect(panBus(pan,impactBus()));
      const pitch=.92+.16*Math.random();
      nz(d,t,.16,{type:'highpass',f:1350,f2:360,v:.38});
      fclip(d,'boom',t+.015,.89,(big?.55:.69)*pitch,2.2);
      tone(d,t+.012,big?1.65:1.16,87*pitch,{f2:26,v:.96});
      tone(d,t+.022,.66,162*pitch,{type:'triangle',f2:43,v:.43});
      nz(d,t+.02,big?2.22:1.62,{type:'lowpass',f:2550,f2:93,v:1.26});
      // The ground heaves after a heavy hit, then debris comes down.
      if(big) {
        tone(d,t+.145,1.63,53*pitch,{f2:28,v:.57,a:.08});
        nz(d,t+.18,2.38,{type:'lowpass',f:690,f2:67,v:.93});
        for(let j=0;j<4;j++) nz(d,t+.31+Math.random()*.44,.2,{f:880+Math.random()*1710,q:2.3,v:.12});
      }
      if(booth || muffled) {
        nz(d,t+.048,.47,{f:booth?1320:525,f2:287,q:3.4,v:.27});
        if(booth) tone(d,t+.04,.31,329*pitch,{f2:265,type:'triangle',v:.098});
      }
    },
    railClack(up, pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(.16, pan, vol);
      for (const dt of [0,up ? .18 : .052]) {
        nz(d,t+dt,.065,{ type:'bandpass', f:1450, f2:510, q:1.7, v:.12 });
        tone(d,t+dt,.12,197+Math.random()*13,{ f2:110, v:.065 });
      }
      if (up) tone(d,t,.34,74,{type:'triangle', f2:89, v:.06});
    },
    plunge(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = canyonSend(.38, pan, vol);
      nz(d,t,.82,{type:'lowpass',f:550,f2:120,v:.78});
      nz(d,t+.14,1.45,{type:'bandpass',f:2300,f2:630,q:.6,v:.32});
      fclip(d,'waterSplash',t+.21,.6,.72);
    },
    waterSplash(pan = 0, vol = 1) {
      const t = ctx.currentTime;
      if (t - lastSplashAt < 0.18) return;
      lastSplashAt = t;
      const d = bus(vol, 0, pan);
      if (fclip(d, 'waterSplash', t, 0.65, 0.92 + Math.random() * 0.16)) return;
      nz(d, t, 0.4, { type: 'bandpass', f: 1400, f2: 500, q: 1.1, v: 0.35 });
    },
    potBreak(pan = 0, vol = 1) {
      const t = ctx.currentTime, name = potAlt++ % 2 ? 'potBreak1' : 'potBreak0';
      if (fclip(canyonSend(0.18, pan, vol), name, t, 0.72, 0.94 + Math.random() * 0.12)) return;
      const d = bus(vol, 0, pan);
      nz(d, t, 0.16, { type: 'highpass', f: 1800, f2: 900, v: 0.25 });
      tone(d, t, 0.09, 640, { f2: 260, type: 'triangle', v: 0.14 });
    },
    footstep(wet = false, vol = 1) {
      if (christmas && !wet) return nz(sfx,ctx.currentTime,.17,{f:1750,f2:330,q:.7,v:.31*vol});
      const t = ctx.currentTime, v = Math.max(0.15, Math.min(1, Number(vol) || 1));
      const clipName = wet ? (creekAlt++ % 2 ? 'creekStep1' : 'creekStep0') : `canyonStep${stepAlt++ % 3}`;
      if (fclip(sfx, clipName, t, (wet ? 0.34 : 0.22) * v, 0.93 + Math.random() * 0.14)) return;
      nz(sfx, t, wet ? 0.09 : 0.04, { type: 'bandpass', f: wet ? 1400 : 750, q: 1.4, v: (wet ? 0.14 : 0.08) * v });
    },
    land(hard = 0.5, wet = false) {
      const t = ctx.currentTime, h = Math.max(0.2, Math.min(1, Number(hard) || 0.5));
      const hit = fclip(sfx, 'jumpLand', t, 0.28 + 0.24 * h, 0.95 + Math.random() * 0.1);
      if (wet) fclip(sfx, 'creekStep0', t + 0.02, 0.38 * h, 0.92 + Math.random() * 0.12);
      if (hit) return;
      tone(sfx, t, 0.12, 95, { f2: 42, type: 'triangle', v: 0.28 * h });
      nz(sfx, t, 0.08, { type: 'lowpass', f: wet ? 1800 : 750, v: 0.22 * h });
    },
    // Lyria fairground hammer loop when decoded; frantic square-wave chiptune fallback otherwise.
    mazoStart() {
      if (christmas || api._mazoOn) return;
      api._mazoOn = true;
      if (lyria.mazo) {
        const t = ctx.currentTime;
        mazoSrc = ctx.createBufferSource();
        mazoSrc.buffer = lyria.mazo.buf;
        mazoSrc.loop = true;
        mazoGain = ctx.createGain();
        mazoGain.gain.setValueAtTime(0.0001, t);
        mazoGain.gain.linearRampToValueAtTime(0.38, t + 0.12);
        mazoSrc.connect(mazoGain).connect(sfx);
        mazoSrc.start(t);
        applyMusic();
        return;
      }
      const bar = 0.86;
      const play = () => {
        if (!api._mazoOn) return;
        const t0 = ctx.currentTime;
        const melody = [76, 81, 76, 84, 81, 76, 79, 72, 76, 81, 88, 84, 81, 79, 76, 72];
        melody.forEach((n, i) => tone(sfx, t0 + i * (bar / 16), 0.06, midi(n), { type: 'square', v: 0.11 }));
        [48, 48, 43, 48].forEach((n, i) => tone(sfx, t0 + i * (bar / 4), 0.16, midi(n), { type: 'triangle', v: 0.08 }));
        api._mazoTimer = setTimeout(play, bar * 1000);
      };
      play();
    },
    mazoStop() {
      api._mazoOn = false;
      if (api._mazoTimer) { clearTimeout(api._mazoTimer); api._mazoTimer = null; }
      if (mazoSrc) {
        const src = mazoSrc, g = mazoGain, t = ctx.currentTime;
        mazoSrc = null; mazoGain = null;
        if (g?.gain?.setTargetAtTime) g.gain.setTargetAtTime(0.0001, t, 0.08);
        try { src.stop(t + 0.25); } catch {}
        applyMusic();
      }
    },
    barrelKick(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'barrelKick', t, 0.8)) return;
      tone(d, t, 0.16, 130, { f2: 65, type: 'triangle', v: 0.5 });
      nz(d, t, 0.22, { f: 500, f2: 240, q: 1.4, v: 0.38 });
    },
    barrelBoom(pan = 0, vol = 1) {
      const t = ctx.currentTime;
      if (fclip(canyonSend(0.28, pan, vol), 'barrelBoom', t, 0.92)) return;
      const d = bus(vol, 0, pan);
      tone(d, t, 0.4, 110, { f2: 36, type: 'triangle', v: 0.8 });
      nz(d, t, 0.45, { type: 'bandpass', f: 950, f2: 220, q: 0.9, v: 0.75 });
      for (let k = 0; k < 4; k++) tone(d, t + 0.04 + k * 0.04, 0.09, 680 + k * 190, { type: 'triangle', v: 0.09 });
    },
    salsaPour(pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (fclip(d, 'salsaPour', t, 0.78)) return;
      nz(d, t, 0.35, { type: 'highpass', f: 1900, f2: 3600, v: 0.25 });
      for (let k = 0; k < 3; k++) tone(d, t + k * 0.06, 0.09, 260 + k * 55, { f2: 180, type: 'sine', v: 0.16 });
    },
    overshield() {
      const t = ctx.currentTime;
      [60, 64, 67, 72, 76].forEach((n, i) => tone(sfx, t + i * 0.09, 0.32, midi(n), { type: 'triangle', v: 0.18, a: 0.03 }));
      tone(sfx, t, 0.65, 190, { f2: 520, type: 'sine', v: 0.2, a: 0.08 });
      nz(sfx, t + 0.05, 0.35, { type: 'bandpass', f: 1600, f2: 3200, q: 2, v: 0.14 });
    },
    equip(kind, pan = 0, vol = 1) {
      const t = ctx.currentTime, d = bus(vol, 0, pan);
      if (kind === 'burbuja') {
        tone(d, t, 0.55, 220, { f2: 440, type: 'sine', v: 0.26, a: 0.04 });
        tone(d, t + 0.04, 0.45, 330, { f2: 660, type: 'triangle', v: 0.16 });
        nz(d, t, 0.25, { type: 'bandpass', f: 900, f2: 1800, q: 1.5, v: 0.18 });
      } else if (kind === 'regenerador') {
        [67, 71, 74, 79].forEach((n, i) => tone(d, t + i * 0.05, 0.28, midi(n), { type: 'sine', v: 0.16, a: 0.02 }));
        tone(d, t, 0.4, 392, { f2: 587, type: 'triangle', v: 0.14 });
      } else {
        nz(d, t, 0.28, { type: 'highpass', f: 1200, f2: 3400, v: 0.3 });
        tone(d, t, 0.24, 920, { f2: 240, type: 'sawtooth', v: 0.18 });
        tone(d, t + 0.05, 0.22, 1380, { f2: 420, type: 'square', v: 0.12 });
      }
    },
    close() {
      clearTimeout(clipTimer); clearTimeout(foleyTimer); clearTimeout(lyriaTimer);
      api.mazoStop();
      for (const motor of motors) motor.stop();
      motors.length = 0;
      if (creekSrc) { try { creekSrc.stop(); } catch {} creekSrc = null; creekGain = null; creekPan = null; }
      if (windSrc) { try { windSrc.stop(); } catch {} windSrc = null; windGain = null; }
      if (nightSrc) { try { nightSrc.stop(); } catch {} nightSrc = null; nightGain = null; }
      if (el) { el.pause(); el.src = ''; }
      ctx.close().catch(() => {});
    },
  };
  return api;
}
