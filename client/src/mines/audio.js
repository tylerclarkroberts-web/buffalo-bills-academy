import { musicDuck } from '../audio/fmBus.js';
import { createDrums, playCue } from '../bunkmanji/sounds.js';
// Optional ambience for the mines: a low industrial hum and the odd drip (its own of each for every shaft), a geiger click, and, while the visitor
// is following you, a slow crossfade from the hum to synthesized strings (a tremolo violin cluster over a dissonant
// drone, slowly rising) with a quiet heartbeat. Nothing plays until the player turns sound on; everything runs
// through one master gain, so the sound toggle silences all of it. No stabs or screams: when he arrives the mine
// goes quiet, something tolls once, and the strings come in over the next few seconds.
// The hum, shaft by shaft in elevator order (Shaft 7, Shaft 13): deeper is lower, slower, and dissonant.
// Shaft 7 is an open fifth. Shaft 13 drops lower and adds a tritone and a semitone off the root.
// `voices` are [frequency, wave, level]; `cutoff` is the low-pass; `breath` and `sweep` are how it slowly opens and closes.
const HUMS = [
  { voices: [[55, 'sawtooth', 0.22], [110.6, 'square', 0.05], [82.4, 'triangle', 0.18]], cutoff: 260, breath: 0.18, sweep: 60 },
  { voices: [[36.7, 'sawtooth', 0.28], [73.9, 'square', 0.05], [51.9, 'triangle', 0.19], [38.9, 'sawtooth', 0.1], [37.3, 'sine', 0.14]], cutoff: 215, breath: 0.08, sweep: 90 },
];
// A drop landing somewhere off in the dark, shaft by shaft. Shaft 7: a bright plink now and then.
// Shaft 13: a heavy drop that hisses where it lands and echoes down the tunnel.
// `every` is seconds between drips, `pitch` where the note starts and `rise` where it ends up (as a multiple),
// `echo` and `tail` the tunnel's delay and how much of it comes back, `twice` the chance of a second drop.
const DRIPS = [
  { every: [5, 12], pitch: 520, rise: 2.4, len: 0.09, vol: 0.3, echo: 0.19, tail: 0.3, twice: 0.15 },
  { every: [6, 14], pitch: 140, rise: 0.65, len: 0.36, vol: 0.46, echo: 0.58, tail: 0.64, twice: 0.1, hiss: 0.45 },
];

export class MineAudio {
  /** Bunkmanji's drums, buried somewhere in the wall: `level` 0..1, and where it is (x metres right, z ahead). */
  bunkmanjiDrums(level, x = 0, z = 1) {
    if (!this.on || !this.ctx) return;
    if (this._bunk?.ctx !== this.ctx) this._bunk = createDrums(this.ctx, this.master);
    this._bunk.set(level, x / (Math.hypot(x, z) + 0.5));
  }
  bunkmanjiCue(name) { if (this.on && this.ctx) playCue(this.ctx, this.master, name); }
  constructor() { this.ctx = null; this.on = false; this.depth = 0; }
  /** Which shaft the hum is for (0 = Shaft 7, 1 = Shaft 13). Takes effect at once if sound is running. */
  setDepth(depth = 0) { this.depth = depth; if (this.ctx && this.hum?.depth !== depth) this.buildHum(); }
  /** Down the shaft: its hum, and its drips for as long as you are below. */
  enter(depth = 0) { this.setDepth(depth); this.below = true; this.nextDrip(); }
  /** Back at the shift office: the Shaft 7 hum, and nothing dripping. */
  leave() { this.below = false; clearTimeout(this.dripTimer); this.setDepth(0); }
  /** The bricked-up lift pulls against its brake, then somebody punches in. */
  payrollClunk() {
    const c = this.ctx;
    if (!this.on || !c || !this.master || c.state === 'closed') return;
    const out = c.createGain();
    out.connect(this.master);
    // Cable friction comes in uneven teeth as the winch winds up, then cuts dead.
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * 1.55), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < 0.84 * c.sampleRate; i++) {
      const u = i / c.sampleRate;
      const ratchet = Math.sin(56 * u + 90 * u * u + 0.5 * Math.sin(31 * u));
      d[i] = (Math.random() * 2 - 1) * u * (0.075 + 0.22 * ratchet ** 6);
    }
    // Both catches have a heavy strike, a loose latch and a smaller recoil.
    for (const [at, weight, lag] of [[0, 0.85, 0.092], [0.84, 1, 0.054]]) {
      for (const [offset, amount, decay] of [[0, 1.35, 27], [lag, 1.05, 68], [lag + 0.073, 0.44, 45], [0.2, 0.36, 8]]) {
        const start = Math.round((at + offset) * c.sampleRate);
        const stop = Math.min(d.length, start + 6 * c.sampleRate / decay);
        for (let i = start; i < stop; i++)
          d[i] += (Math.random() * 2 - 1) * weight * amount * Math.exp(-(i - start) * decay / c.sampleRate);
      }
    }
    // One faint return from the concrete shaft.
    const echo = Math.round(0.183 * c.sampleRate);
    for (let i = d.length - 1; i >= echo; i--) d[i] += d[i - echo] * 0.24;
    // Let the same blows ring through the motor, steel casing and brake.
    const src = c.createBufferSource(); src.buffer = buf;
    for (const [hz, q, level] of [
      [690, 1.4, 0.69], [79, 6, 5.6], [151, 27, 4.8], [236, 41, 2.5],
      [432, 115, 2.1], [973, 180, 1.25], [2159, 37, 0.5], [617, 344, 1.65],
    ]) {
      const f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; g.gain.value = level;
      src.connect(f); f.connect(g); g.connect(out);
    }
    const t = c.currentTime + 0.01;
    src.start(t);
    // The cables still vibrate after the brake catches.
    for (const hz of [121, 125]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(hz, t);
      o.frequency.exponentialRampToValueAtTime(hz * 1.07, t + 0.84);
      o.frequency.exponentialRampToValueAtTime(hz * 0.83, t + 2.56);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.112, t + 0.84);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.56);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 2.57);
    }
    // Fade this cue alone if the miner leaves the office between pulses.
    return () => out.gain.setTargetAtTime(0, c.currentTime, 0.008);
  }
  nextDrip() {
    const [a, b] = (DRIPS[this.depth] || DRIPS[0]).every;
    clearTimeout(this.dripTimer);
    this.dripTimer = setTimeout(() => { if (!this.below) return; this.drip(); this.nextDrip(); }, (a + Math.random() * (b - a)) * 1000);
  }
  /** One drip (sometimes two) and what the tunnel does with the sound. */
  drip() {
    if (!this.on || !this.ctx || this.dreadOn) return; // nothing drips while he is here
    const c = this.ctx, p = DRIPS[this.depth] || DRIPS[0];
    if (!this.dripBus) {
      const bus = (this.dripBus = c.createGain()), delay = (this.dripDelay = c.createDelay(1)), back = (this.dripBack = c.createGain());
      const damp = c.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 1800;
      const fmAmb = musicDuck(c, this.master); // drips are ambience: quiet while Bunkmeister FM plays
      bus.connect(fmAmb); bus.connect(delay); delay.connect(damp); damp.connect(back); back.connect(delay); back.connect(fmAmb);
    }
    this.dripDelay.delayTime.value = p.echo; this.dripBack.gain.value = p.tail;
    for (let k = 0, n = Math.random() < p.twice ? 2 : 1; k < n; k++) {
      const t = c.currentTime + k * (0.16 + Math.random() * 0.1), f = p.pitch * (0.85 + Math.random() * 0.3);
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * p.rise, t + p.len * 0.5);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p.vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + p.len);
      o.connect(g); g.connect(this.dripBus); o.start(t); o.stop(t + p.len + 0.02);
      if (p.hiss) { // acid on rock
        const buf = c.createBuffer(1, Math.ceil(c.sampleRate * p.hiss), c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
        const s = c.createBufferSource(); s.buffer = buf; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500;
        const hg = c.createGain(); hg.gain.value = 0.09; s.connect(hp); hp.connect(hg); hg.connect(this.dripBus); s.start(t + 0.03);
      }
    }
  }
  /** (Re)build the hum for the current shaft; the old one fades out under the new. */
  buildHum() {
    const c = this.ctx, t = c.currentTime, h = HUMS[this.depth] || HUMS[0], old = this.hum;
    if (old) {
      old.out.gain.setTargetAtTime(0, t, 0.5);
      setTimeout(() => { try { for (const o of old.oscs) o.stop(); old.out.disconnect(); } catch { /* already closed */ } }, 3000);
    }
    const out = c.createGain(); out.gain.value = old ? 0 : 1; if (old) out.gain.setTargetAtTime(1, t, 0.5); out.connect(this.humBus);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = h.cutoff; lp.connect(out);
    const oscs = h.voices.map(([f, type, v]) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f;
      const g = c.createGain(); g.gain.value = v; o.connect(g); g.connect(lp); o.start(); return o;
    });
    const lfo = c.createOscillator(); lfo.frequency.value = h.breath; const lg = c.createGain(); lg.gain.value = h.sweep;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); oscs.push(lfo);
    this.hum = { out, oscs, depth: this.depth };
  }
  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
      this.humBus = ctx.createGain(); this.humBus.gain.value = 1; this.humBus.connect(musicDuck(ctx, this.master)); // FM quiets the hum, not the sound effects
      this.buildHum();
    }
    this.ctx.resume();
    this.master.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.4);
    this.on = true;
    if (this.dreadOn) this.dread(true, { fresh: true });
    return true;
  }
  stop() { if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); this.on = false; }
  /** One geiger click: a couple of milliseconds of noise through a small speaker that rings a little. */
  tick(strength = 1) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx;
    if (!this.clickBuf) {
      const b = (this.clickBuf = c.createBuffer(1, Math.ceil(c.sampleRate * 0.012), c.sampleRate)), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.0015));
    }
    const s = c.createBufferSource(); s.buffer = this.clickBuf; s.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600 + Math.random() * 900; f.Q.value = 3;
    const g = c.createGain(); g.gain.value = 0.55 * strength;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime);
  }
  chunk() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const buf = c.createBuffer(1, c.sampleRate * 0.12, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = c.createBufferSource(); s.buffer = buf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900;
    const g = c.createGain(); g.gain.value = 0.5; s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
  }
  /** Crossfade the hum to the strings (on) or back (off). Remembered while muted; applied when sound comes on. */
  dread(on, { fresh = false } = {}) {
    const was = this.dreadOn; this.dreadOn = on;
    if (!this.ctx || (!fresh && was === on)) return;
    const c = this.ctx, t = c.currentTime;
    if (on) {
      if (!this.strings) this.buildStrings();
      const S = this.strings;
      // He is here: the hum drops out from under you, something tolls once a long way down, and only then the strings.
      this.humBus.gain.cancelScheduledValues(t); this.humBus.gain.setTargetAtTime(0.05, t, 0.12);
      if (!fresh) this.toll(t + 0.35);
      S.bus.gain.cancelScheduledValues(t); S.bus.gain.setTargetAtTime(2.2, t + (fresh ? 0 : 1.1), 0.9); // as loud as the hum it replaces
      // rising tension over ~30 s: the cluster brightens, slides up a little, the bow trembles faster
      for (const [param, from, to] of [[S.lp.frequency, 700, 2600], [S.detune, 0, 90], [S.trem.frequency, 6.5, 12]]) {
        param.cancelScheduledValues(t); param.setValueAtTime(from, t); param.linearRampToValueAtTime(to, t + 30);
      }
    } else if (this.strings) {
      this.strings.bus.gain.cancelScheduledValues(t); this.strings.bus.gain.setTargetAtTime(0, t, 1.2);
      this.humBus.gain.cancelScheduledValues(t); this.humBus.gain.setTargetAtTime(1, t, 1.2);
    }
  }
  /** One low toll, like a bell far too big for the tunnel: a few partials that do not agree, dying away over seconds. */
  toll(at) {
    const c = this.ctx, out = c.createGain(); out.gain.value = 0.6; out.connect(this.master);
    for (const [ratio, vol, secs] of [[1, 0.5, 6], [2.0, 0.3, 4.5], [2.76, 0.22, 3.2], [5.4, 0.09, 1.6]]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 46 * ratio;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + secs);
      o.connect(g); g.connect(out); o.start(at); o.stop(at + secs + 0.1);
    }
  }
  buildStrings() {
    const c = this.ctx;
    const bus = c.createGain(); bus.gain.value = 0; bus.connect(musicDuck(c, this.master)); // the visitor's strings are music
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.7; lp.connect(bus);
    // violins: a close cluster (D5, Eb5, E5, F5) of slightly detuned saws with a fast tremolo on their level
    const cluster = c.createGain(); cluster.gain.value = 0.5; cluster.connect(lp);
    const trem = c.createOscillator(); trem.frequency.value = 6.5;
    const tremDepth = c.createGain(); tremDepth.gain.value = 0.22; trem.connect(tremDepth); tremDepth.connect(cluster.gain); trem.start();
    const detune = c.createConstantSource ? c.createConstantSource() : null;
    if (detune) { detune.offset.value = 0; detune.start(); }
    for (const f of [587.3, 622.3, 659.3, 698.5]) for (const cents of [-7, 6]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
      if (detune) detune.connect(o.detune);
      const g = c.createGain(); g.gain.value = 0.05; o.connect(g); g.connect(cluster); o.start();
    }
    // cellos and basses: a low tritone drone (D2 against G#2) with a slow swell
    const drone = c.createGain(); drone.gain.value = 0.6; drone.connect(lp);
    const swell = c.createOscillator(); swell.frequency.value = 0.07; const sw = c.createGain(); sw.gain.value = 0.25;
    swell.connect(sw); sw.connect(drone.gain); swell.start();
    for (const [f, v] of [[73.4, 0.16], [103.8, 0.12], [146.8, 0.07]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const g = c.createGain(); g.gain.value = v; o.connect(g); g.connect(drone); o.start();
    }
    this.strings = { bus, lp, trem, detune: detune ? detune.offset : c.createGain().gain };
  }
  /** One quiet lub-dub. level 0..1: how close he is. */
  heartbeat(level = 0.5) {
    if (!this.on || !this.ctx || !this.dreadOn) return;
    const c = this.ctx, t = c.currentTime;
    for (const [at, v] of [[0, 1], [0.24, 0.7]]) {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(62, t + at); o.frequency.exponentialRampToValueAtTime(38, t + at + 0.16);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime((0.18 + 0.27 * level) * v, t + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.2);
      o.connect(g); g.connect(this.master); o.start(t + at); o.stop(t + at + 0.25);
    }
  }
  /** A loud goat bleat. Goes through the master gain, so the sound toggle silences it. Louder than a drip. */
  bleat() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 720; bp.Q.value = 3.4;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.18);
    g.gain.setValueAtTime(0.55, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    bp.connect(lp); lp.connect(g); g.connect(this.master);
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(340, t);
    o.frequency.exponentialRampToValueAtTime(250, t + 0.1);
    o.frequency.setValueAtTime(300, t + 0.16);
    o.frequency.exponentialRampToValueAtTime(200, t + 0.7);
    const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 8.5;
    const lg = c.createGain(); lg.gain.value = 22;
    lfo.connect(lg); lg.connect(o.frequency);
    // a second, slightly higher voice makes the "meh-eh-eh" nasal
    const o2 = c.createOscillator(); o2.type = 'square';
    o2.frequency.setValueAtTime(510, t);
    o2.frequency.exponentialRampToValueAtTime(380, t + 0.7);
    const g2 = c.createGain(); g2.gain.value = 0.18;
    o2.connect(g2); g2.connect(bp);
    o.connect(bp);
    o.start(t); o.stop(t + 0.8);
    o2.start(t); o2.stop(t + 0.8);
    lfo.start(t); lfo.stop(t + 0.8);
  }
  /** v79: noise through a filter sweep, the building block for the knife and the worm. */
  noise(len, from, to, vol, type = 'bandpass', dest = this.master) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime, buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 1.5;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = 2.5; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    const g = c.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(dest); s.start(t);
  }
  /** The pickaxe meets an old-timer: a dull thump and a little tin clank off his hard hat. */
  bonk() {
    this.noise(0.12, 420, 120, 0.7, 'lowpass');
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.02, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1180 + Math.random() * 200, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.2);
  }
  /**
   * The Chimera Pickaxe bites acid: an insect shriek. A chittering rasp (a sawtooth buzzed by a fast square, so it
   * clicks like mandibles) slides up into a frequency-modulated scream, over a hiss of wings. Sound off, nothing.
   */
  screech({ vol = 0.42 } = {}) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime, len = 0.38 + Math.random() * 0.14, base = 1150 + Math.random() * 500;
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    out.gain.setValueAtTime(vol, t + len * 0.55); out.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4; bp.frequency.setValueAtTime(base * 1.6, t); bp.frequency.exponentialRampToValueAtTime(base * 3.2, t + len * 0.6);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    bp.connect(hp); hp.connect(out); out.connect(this.master);
    // the shriek: a carrier swept up and wobbled by a modulator a little off a harmonic, so it beats and grates
    const car = c.createOscillator(); car.type = 'sawtooth'; car.frequency.setValueAtTime(base, t); car.frequency.exponentialRampToValueAtTime(base * 2.3, t + len * 0.45); car.frequency.exponentialRampToValueAtTime(base * 1.7, t + len);
    const mod = c.createOscillator(); mod.type = 'sine'; mod.frequency.setValueAtTime(base * 0.71, t); mod.frequency.exponentialRampToValueAtTime(base * 1.43, t + len);
    const depth = c.createGain(); depth.gain.setValueAtTime(base * 0.9, t); mod.connect(depth); depth.connect(car.frequency);
    // the chitter: the whole thing gated by a 38-45 Hz square, like a cicada's tymbal
    const gate = c.createGain(); gate.gain.value = 0.55;
    const tym = c.createOscillator(); tym.type = 'square'; tym.frequency.setValueAtTime(38 + Math.random() * 7, t);
    const tymG = c.createGain(); tymG.gain.value = 0.45; tym.connect(tymG); tymG.connect(gate.gain);
    car.connect(gate); gate.connect(bp);
    for (const o of [car, mod, tym]) { o.start(t); o.stop(t + len + 0.05); }
    // wings: a burst of high noise under it
    this.noise(len * 0.8, 5200, 9000, vol * 0.35);
  }
  /** The pick goes for someone: a hum that rips upward (an energy sword, give or take) and a wet hiss of breath. */
  lunge() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.Q.value = 6;
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(320, t + 0.22);
    o2.frequency.setValueAtTime(72.5, t); o2.frequency.exponentialRampToValueAtTime(331, t + 0.22);
    lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(4200, t + 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.master);
    o.start(t); o2.start(t); o.stop(t + 0.45); o2.stop(t + 0.45);
    this.noise(0.3, 900, 6000, 0.4);
  }
  /** A swing at nothing: air. */
  swish() { this.noise(0.14, 500, 2600, 0.3); }
  /** ...and he goes over: a body on rock. */
  thud() { this.noise(0.4, 260, 60, 0.9, 'lowpass'); }
  /** An acid worm lands on your face: a wet slap. */
  splat() { this.noise(0.22, 900, 140, 0.55, 'lowpass'); }
  /** The bowie knife: a bright whoosh up, then a ring. */
  slash() {
    this.noise(0.16, 1200, 7000, 0.5);
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.05, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(2900, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.4);
  }
  /**
   * v89: a little beat while you dance (116 bpm: thump, tick, clap, plus a plucked bass that walks around). Our own.
   * Only plays with the sound on; turning sound off mid-dance silences it on the next count.
   */
  danceBeat(on) {
    clearInterval(this.danceTimer); this.danceTimer = null;
    if (!on) return;
    let step = 0; const bass = [55, 0, 55, 65.4, 0, 73.4, 65.4, 0];
    const count = () => {
      if (!this.on || !this.ctx) { step++; return; }
      const c = this.ctx, t = c.currentTime + 0.02, s = step++ % 8;
      const tone = (type, f0, f1, len, vol) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = type;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); g.connect(this.danceBus || (this.danceBus = musicDuck(c, this.master))); o.start(t); o.stop(t + len + 0.02); // the dance beat is music
      };
      if (s % 2 === 0) tone('sine', 120, 40, 0.18, 0.5);         // thump
      else this.noise(0.04, 7000, 9000, 0.12, 'highpass', this.danceBus || (this.danceBus = musicDuck(c, this.master)));       // tick
      if (s === 2 || s === 6) this.noise(0.12, 1800, 900, 0.3, 'bandpass', this.danceBus || (this.danceBus = musicDuck(c, this.master)));  // clap
      if (bass[s]) tone('triangle', bass[s], bass[s] * 0.98, 0.22, 0.18);
    };
    count(); this.danceTimer = setInterval(count, 60000 / 116 / 2);
  }
  // ---------- Horror Night: all synthesized here, nothing recorded. Everything goes through the master gain. ----------
  /** A panner placed relative to you: x metres to your right, z metres ahead. Distance and side come through headphones. */
  spatial(x = 0, z = -10) {
    const c = this.ctx, p = c.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.rolloffFactor = 1.1; p.maxDistance = 60;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = 0; p.positionZ.value = -z; } else p.setPosition(x, 0, -z);
    // the tunnel answers back: a dark, short echo
    const dry = c.createGain(), wet = c.createGain(), dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter();
    dl.delayTime.value = 0.21 + Math.random() * 0.12; fb.gain.value = 0.38; lp.type = 'lowpass'; lp.frequency.value = 1700; wet.gain.value = 0.5;
    p.connect(dry); dry.connect(this.master); p.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(this.master);
    return p;
  }
  /** The breaker goes: a heavy clunk, the hum dies, the strings creep in. */
  lightsOut() {
    if (!this.on || !this.ctx) { this.dreadOn = true; return; }
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.35);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.55);
    this.noise(0.08, 3000, 800, 0.6);
    this.dread(true);
  }
  /** Someone screaming a long way off: a voice through two vowel formants, pitch climbing then cracking. */
  scream(x, z) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime, len = 1.4 + Math.random() * 1.1, f0 = 480 + Math.random() * 260, out = this.spatial(x, z);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(out);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.12); g.gain.setValueAtTime(0.5, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(lp);
    const bands = [[850, 6, 1], [1250, 8, 0.7], [2900, 10, 0.25]].map(([fc, q, v]) => {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fc; bp.Q.value = q;
      const bg = c.createGain(); bg.gain.value = v; bp.connect(bg); bg.connect(g); return bp;
    });
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.9, t + len * 0.45); o.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + len);
    const vib = c.createOscillator(); vib.frequency.value = 6 + Math.random() * 3; const vg = c.createGain(); vg.gain.value = f0 * 0.05; vib.connect(vg); vg.connect(o.frequency);
    for (const bp of bands) o.connect(bp);
    o.start(t); o.stop(t + len + 0.05); vib.start(t); vib.stop(t + len + 0.05);
  }
  /** Crying somewhere in the dark: a few catching breaths, then a thin wavering whimper. */
  sob(x, z) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t0 = c.currentTime, out = this.spatial(x, z), n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (0.32 + Math.random() * 0.1);
      const buf = c.createBuffer(1, Math.ceil(c.sampleRate * 0.22), c.sampleRate), d = buf.getChannelData(0);
      for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.sin(Math.PI * k / d.length);
      const s = c.createBufferSource(); s.buffer = buf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100 + i * 90; bp.Q.value = 2;
      const g = c.createGain(); g.gain.value = 0.32; s.connect(bp); bp.connect(g); g.connect(out); s.start(t);
    }
    const t = t0 + n * 0.38, len = 1.3 + Math.random() * 0.8, f = 300 + Math.random() * 80;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + len);
    const lfo = c.createOscillator(); lfo.frequency.value = 5.5; const lg = c.createGain(); lg.gain.value = 14; lfo.connect(lg); lg.connect(o.frequency);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(bp); bp.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05); lfo.start(t); lfo.stop(t + len + 0.05);
  }
  /** Whispering close by: breathy noise in syllables, never words. */
  whisper(x, z) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime, len = 1.2 + Math.random() * 1.2, out = this.spatial(x, z);
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = buf.getChannelData(0);
    let syl = 0, phase = 0;
    for (let k = 0; k < d.length; k++) {
      if (k % Math.floor(c.sampleRate / 40) === 0) { syl = Math.random() < 0.2 ? 0 : 0.4 + Math.random() * 0.6; }
      phase += (5 + Math.random()) / c.sampleRate;
      d[k] = (Math.random() * 2 - 1) * syl * (0.5 + 0.5 * Math.sin(phase * Math.PI * 2)) * Math.min(1, k / 2000, (d.length - k) / 4000);
    }
    const s = c.createBufferSource(); s.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 1200; bp.Q.value = 1.4;
    const g = c.createGain(); g.gain.value = 0.7; s.connect(bp); bp.connect(g); g.connect(out); s.start(t);
  }
  /** A heartbeat for Horror Night: level 0..1, how close the nearest one is. Louder and harder than the visitor's. */
  thump(level = 0) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    for (const [at, v] of [[0, 1], [0.22, 0.7]]) {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(66, t + at); o.frequency.exponentialRampToValueAtTime(36, t + at + 0.16);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime((0.12 + 0.55 * level) * v, t + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.22);
      o.connect(g); g.connect(this.master); o.start(t + at); o.stop(t + at + 0.26);
    }
  }
  /** The tamperers: a geiger counter full of static, crackling like a stepped-on radio. */
  tamperStatic(len = 0.5) {
    this.noise(len, 5200, 900, 0.32, 'highpass');
    if (!this.on || !this.ctx) return;
    for (let k = 0; k < 7; k++) setTimeout(() => this.tick(1.4), Math.random() * len * 1000);
  }
  /** Shoved into the rock: a body thud, a grunt of gravel and the meter rattling on its strap. */
  tamperShove(level = 1) {
    this.thump(level); this.noise(0.18, 700, 140, 0.55 * level, 'lowpass');
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.05;
    for (let k = 0; k < 3; k++) { const o = c.createOscillator(), g = c.createGain(), at = t + k * 0.045; o.type = 'square'; o.frequency.setValueAtTime(900 + Math.random() * 500, at);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.04, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06); o.connect(g); g.connect(this.master); o.start(at); o.stop(at + 0.08); }
  }
  /** The geiger being wrenched open: a metal screech, a spring twanging loose, then a blast of clicks. */
  tamperWrench() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(1900, t + 0.35); o.frequency.exponentialRampToValueAtTime(260, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.7);
    const s = c.createOscillator(), sg = c.createGain(); s.type = 'triangle'; s.frequency.setValueAtTime(140, t + 0.4); s.frequency.exponentialRampToValueAtTime(70, t + 1.1);
    sg.gain.setValueAtTime(0.0001, t + 0.4); sg.gain.exponentialRampToValueAtTime(0.25, t + 0.41); sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); s.connect(sg); sg.connect(this.master); s.start(t + 0.4); s.stop(t + 1.15);
    this.tamperStatic(0.9);
  }
  /** Running off down the tunnel: bare feet slapping rock, getting further away. */
  tamperScuttle() {
    if (!this.on || !this.ctx) return;
    for (let k = 0; k < 9; k++) setTimeout(() => this.noise(0.05, 900, 300, 0.45 * (1 - k / 10), 'lowpass'), k * 150);
  }
  /** The jump scare: a dissonant shriek of strings on top of a noise blast and a drop in the floor. */
  sting() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); g.connect(this.master);
    for (const f of [987, 1046, 1397, 1480, 2093]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.94, t + 1);
      const og = c.createGain(); og.gain.value = 0.16; o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.15);
    }
    const b = c.createOscillator(); b.type = 'sine'; b.frequency.setValueAtTime(120, t); b.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    const bg = c.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(1, t + 0.01); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    b.connect(bg); bg.connect(this.master); b.start(t); b.stop(t + 0.85);
    this.noise(0.35, 6000, 600, 0.7);
  }

  /**
   * Heeshee Mazode: wet breath, clicks, a warbling almost-voice. Distance falloff and stereo pan
   * (left/right of the lamp). Gore-free; no scream and no full-screen stab.
   */
  heesheeNoise({ kind = 'breath', dist = 8, pan = 0, vol = 0.4 } = {}) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const near = Math.max(0, Math.min(1, 1 - dist / 22));
    const v = Math.max(0.0001, vol * (0.15 + 0.85 * near * near));
    const panner = c.createStereoPanner(); panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t);
    const out = c.createGain(); out.gain.value = 1; panner.connect(out); out.connect(this.master);
    if (kind === 'click') {
      this._heesheeNoiseBurst(t, 0.06, 1800, 700, v * 0.7, panner);
      return;
    }
    if (kind === 'warble') {
      const o = c.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(90 + near * 40, t);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.7);
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 7 + near * 5;
      const lg = c.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      o.connect(g); g.connect(panner); o.start(t); o.stop(t + 0.9); lfo.start(t); lfo.stop(t + 0.9);
      return;
    }
    // wet breathing: filtered noise + a low pulse
    this._heesheeNoiseBurst(t, 0.45, 400, 140, v * 0.55, panner, 'lowpass');
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(52, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.4);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.28, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(panner); o.start(t); o.stop(t + 0.55);
  }
  _heesheeNoiseBurst(t, len, from, to, vol, dest, type = 'bandpass') {
    const c = this.ctx, buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = 1.8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t);
  }
  /** A low dread drone that swells as the Heeshee closes in. level 0..1. */
  heesheeDread(level = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, want = Math.max(0, Math.min(1, level));
    if (!this.on || want <= 0.02) {
      if (this._heeDrone) { this._heeDrone.gain.gain.setTargetAtTime(0, t, 0.4); }
      return;
    }
    if (!this._heeDrone) {
      const gain = c.createGain(); gain.gain.value = 0; gain.connect(musicDuck(c, this.master)); // the Heeshee dread drone is ambience
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.connect(gain);
      const oscs = [41, 46, 61].map((f, i) => {
        const o = c.createOscillator(); o.type = i ? 'sine' : 'sawtooth'; o.frequency.value = f;
        const g = c.createGain(); g.gain.value = i ? 0.12 : 0.06; o.connect(g); g.connect(lp); o.start(); return o;
      });
      this._heeDrone = { gain, oscs };
    }
    this._heeDrone.gain.gain.setTargetAtTime(0.0001 + want * 0.42, t, 0.25);
  }
  /**
   * The stolen bug's cry as it is carried off: a high, wavering rabbit-like shriek that
   * breaks into whimpers, panned and faded with distance. Gore-free; not a jump-scare sting.
   */
  heesheeSqueal({ dist = 4, pan = 0, vol = 0.75 } = {}) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const near = Math.max(0, Math.min(1, 1 - dist / 22));
    const v = Math.max(0.0001, vol * (0.1 + 0.9 * near * near));
    const panner = c.createStereoPanner(); panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t);
    const out = c.createGain(); out.gain.value = 1; panner.connect(out); out.connect(this.master);
    // Three cries: a sharp shriek, a shorter panic cry, then a fading whimper.
    const cries = [
      { at: 0,    len: 0.24, from: 2480, peak: 3180, then: 1760 },
      { at: 0.28, len: 0.16, from: 2860, peak: 3480, then: 1980 },
      { at: 0.5,  len: 0.36, from: 2140, peak: 1880, then: 880 },
    ];
    for (const cry of cries) {
      const start = t + cry.at;
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(cry.from, start);
      o.frequency.exponentialRampToValueAtTime(cry.peak, start + cry.len * 0.32);
      o.frequency.exponentialRampToValueAtTime(Math.max(80, cry.then), start + cry.len);
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 16 + Math.random() * 10;
      const lg = c.createGain(); lg.gain.value = 95; lfo.connect(lg); lg.connect(o.frequency);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = cry.peak; bp.Q.value = 2.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(v * 0.58, start + 0.012);
      g.gain.exponentialRampToValueAtTime(v * 0.22, start + cry.len * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, start + cry.len);
      o.connect(bp); bp.connect(g); g.connect(panner);
      o.start(start); o.stop(start + cry.len + 0.02);
      lfo.start(start); lfo.stop(start + cry.len + 0.02);
      const s = c.createOscillator(); s.type = 'sine';
      s.frequency.setValueAtTime(cry.from * 1.45, start);
      s.frequency.exponentialRampToValueAtTime(Math.max(200, cry.then * 1.25), start + cry.len);
      const sg = c.createGain();
      sg.gain.setValueAtTime(0.0001, start);
      sg.gain.exponentialRampToValueAtTime(v * 0.38, start + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.0001, start + cry.len);
      s.connect(sg); sg.connect(panner);
      s.start(start); s.stop(start + cry.len + 0.02);
    }
    this._heesheeNoiseBurst(t, 0.16, 4200, 1600, v * 0.22, panner);
  }
  /** The grab: a sharp sting and a wet slap, not a scream and not a full-screen scare. */
  heesheeSting() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'square';
    o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.22);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.35);
    this.noise(0.18, 900, 180, 0.45, 'lowpass');
  }
  /** Ceiling scratches and a low swell for the stick-insect intro. */
  stickScratch() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    for (let k = 0; k < 7; k++) {
      const start = t + k * (0.22 + Math.random() * 0.18);
      const buf = c.createBuffer(1, Math.ceil(c.sampleRate * 0.16), c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 1.4;
      const s = c.createBufferSource(); s.buffer = buf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800 + Math.random() * 1400; bp.Q.value = 3.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(0.22, start + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      s.connect(bp); bp.connect(g); g.connect(this.master); s.start(start);
    }
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(36, t + 1.8);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 2.3);
  }
  /** Cave-in rubble shift: rock rumble and a startled chitter. */
  rubbleAmbush() {
    this.noise(0.38, 320, 75, 0.85, 'lowpass');
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.08, o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1180, t + 0.14);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.22);
  }
  dispose() { clearInterval(this.danceTimer); clearTimeout(this.dripTimer); try { this._heeDrone?.oscs.forEach((o) => o.stop()); this.ctx?.close(); } catch { /* ignore */ } }
}
