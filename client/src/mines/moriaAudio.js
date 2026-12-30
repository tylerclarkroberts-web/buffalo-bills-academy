import { musicDuck } from '../audio/fmBus.js';
// The Doors and the Chamber, out loud. All synthesised, like the rest of the mine's sound: grinding stone, moonlit
// chimes, a bucket and chain banging all the way down a very deep well, the crash at the bottom echoing back up,
// a long silence, the drums in the deep and the goblins. Deliberately LOUD; a compressor keeps it from clipping.
export class MoriaAudio {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return this.ctx; }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    const c = this.ctx = new AC();
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6; this.comp.attack.value = 0.003; this.comp.release.value = 0.25;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1;
    this.comp.connect(this.master); this.master.connect(c.destination);
    // a big stone room: a long noise-tail impulse, and a slow echo for the well
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(3.6, 2.4);
    this.verbIn = c.createGain(); this.verbIn.gain.value = 0.9; this.verbIn.connect(this.verb); this.verb.connect(this.comp);
    this.echo = c.createDelay(2); this.echo.delayTime.value = 0.42; const fb = c.createGain(); fb.gain.value = 0.5; const echoLp = c.createBiquadFilter(); echoLp.type = 'lowpass'; echoLp.frequency.value = 900;
    this.echoIn = c.createGain(); this.echoIn.gain.value = 0.8;
    this.echoIn.connect(this.echo); this.echo.connect(echoLp); echoLp.connect(fb); fb.connect(this.echo); echoLp.connect(this.comp); echoLp.connect(this.verbIn);
    if (c.state === 'suspended') c.resume().catch(() => {});
    return c;
  }
  setMuted(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05); }
  impulse(len, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * len), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay; }
    return b;
  }
  noise(len) {
    const c = this.ctx, n = Math.max(1, Math.floor(c.sampleRate * len)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; return s;
  }
  /** out: a gain wired dry to the compressor and wet to the room (and optionally the well echo). */
  out(gain, { wet = 0.4, echo = 0, pan = 0, at } = {}) {
    const c = this.ctx, g = c.createGain(); g.gain.value = gain;
    let node = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.comp);
    if (wet) { const w = c.createGain(); w.gain.value = wet; node.connect(w); w.connect(this.verbIn); }
    if (echo) { const e = c.createGain(); e.gain.value = echo; node.connect(e); e.connect(this.echoIn); }
    void at; return g;
  }
  burst(t, { len = 0.1, type = 'bandpass', freq = 2000, q = 1, gain = 0.6, decay = 0.08, wet = 0.4, echo = 0, pan = 0 } = {}) {
    const c = this.ctx, s = this.noise(len + 0.05), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay + 0.01);
    s.connect(f); f.connect(g); g.connect(this.out(1, { wet, echo, pan })); s.start(t); s.stop(t + len + 0.06);
  }
  tone(t, { freq = 440, to, type = 'sine', gain = 0.3, attack = 0.005, decay = 0.4, wet = 0.4, echo = 0, pan = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + decay);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g); g.connect(this.out(1, { wet, echo, pan })); o.start(t); o.stop(t + attack + decay + 0.05);
  }
  clang(t, { gain = 0.35, base = 700, wet = 0.5, echo = 0, pan = 0, lp = 8000 } = {}) { // struck iron: inharmonic partials
    for (const [m, g, d] of [[1, 1, 0.5], [1.53, 0.6, 0.35], [2.61, 0.45, 0.25], [3.9, 0.25, 0.18]]) this.tone(t, { freq: Math.min(lp, base * m), gain: gain * g, decay: d, wet, echo, pan, type: 'triangle' });
    this.burst(t, { freq: Math.min(lp, 3500), q: 0.8, gain: gain * 0.9, decay: 0.05, wet, echo, pan });
  }

  // ---- the Doors ----
  wrong() { const c = this.ensure(); if (!c) return; const t = c.currentTime; this.tone(t, { freq: 90, to: 60, type: 'square', gain: 0.12, decay: 0.25, wet: 0.6 }); this.burst(t, { type: 'lowpass', freq: 300, gain: 0.3, decay: 0.12 }); }
  mellon() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    [1568, 2093, 2637, 3136, 3951].forEach((f, i) => this.tone(t + i * 0.09, { freq: f, gain: 0.09, attack: 0.01, decay: 2.2, wet: 0.9, pan: (i - 2) * 0.3 }));
    this.tone(t, { freq: 784, gain: 0.08, attack: 0.3, decay: 2.5, wet: 0.9 });
    // the leaves grinding round: rough low noise, shuddering, for three seconds
    const s = this.noise(3.6), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t + 0.25); g.gain.exponentialRampToValueAtTime(0.9, t + 0.6); g.gain.setValueAtTime(0.9, t + 3.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
    lfo.frequency.value = 13; lg.gain.value = 120; lfo.connect(lg); lg.connect(f.frequency);
    s.connect(f); f.connect(g); g.connect(this.out(1, { wet: 0.5 })); s.start(t + 0.25); s.stop(t + 3.7); lfo.start(t); lfo.stop(t + 3.7);
    this.tone(t + 0.25, { freq: 48, to: 38, gain: 0.5, attack: 0.3, decay: 3.1, wet: 0.3 });
    this.burst(t + 3.4, { type: 'lowpass', freq: 160, gain: 0.9, decay: 0.5, wet: 0.7 }); // and the thud as they stop
  }

  // ---- the chamber ----
  ambience() {
    const c = this.ensure(); if (!c || this.wind) return;
    const s = this.noise(4); s.loop = true; const f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 220; f.Q.value = 0.7; g.gain.value = 0.05; lfo.frequency.value = 0.07; lg.gain.value = 0.035; lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(musicDuck(c, this.out(1, { wet: 0.3 }))); s.start(); lfo.start(); this.wind = { s, lfo, g };
    const drip = () => { if (!this.ctx || !this.wind) return; const t = this.ctx.currentTime; this.tone(t, { freq: 1300 + Math.random() * 700, to: 500, gain: 0.05, decay: 0.12, wet: 0.9, pan: Math.random() * 1.6 - 0.8 }); this.dripT = setTimeout(drip, 1400 + Math.random() * 3000); };
    this.dripT = setTimeout(drip, 900);
  }
  stopAmbience() { clearTimeout(this.dripT); if (this.wind) { try { this.wind.s.stop(); this.wind.lfo.stop(); } catch { /* already stopped */ } } this.wind = null; }
  windDown(to = 0.015) { if (this.wind) this.wind.g.gain.setTargetAtTime(to, this.ctx.currentTime, 0.3); }
  swing(hit) {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.burst(t, { freq: 900, q: 0.7, gain: 0.18, decay: 0.16, wet: 0.2, len: 0.2 });
    if (hit === 'stone') this.clang(t + 0.08, { gain: 0.25, base: 1300, wet: 0.6 });
    if (hit === 'goblin') { this.burst(t + 0.06, { type: 'lowpass', freq: 500, gain: 0.8, decay: 0.12 }); this.shriek(t + 0.1, 0.35, 0.6); }
  }
  /** The big one: the skeleton goes over, the bucket and chain follow, and it all bangs a long way down. */
  fall() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.windDown(0.0001);
    // bones and his armour on the stone rim
    for (let i = 0; i < 9; i++) this.burst(t + i * 0.035 + Math.random() * 0.02, { freq: 2200 + Math.random() * 2500, q: 4, gain: 0.5, decay: 0.05, wet: 0.5, pan: -0.3 });
    this.clang(t + 0.05, { gain: 0.5, base: 620, wet: 0.7, pan: -0.2 });
    this.clang(t + 0.22, { gain: 0.4, base: 940, wet: 0.7, pan: -0.25 });
    // the bucket tips in, the windlass shrieks round and the chain rattles out
    const tb = t + 0.55;
    this.clang(tb, { gain: 0.55, base: 410, wet: 0.7 });
    const crank = c.createOscillator(), cg = c.createGain(), cf = c.createBiquadFilter();
    crank.type = 'sawtooth'; crank.frequency.setValueAtTime(140, tb); crank.frequency.exponentialRampToValueAtTime(420, tb + 1.8);
    cf.type = 'bandpass'; cf.frequency.value = 1400; cf.Q.value = 6;
    cg.gain.setValueAtTime(0.0001, tb); cg.gain.exponentialRampToValueAtTime(0.12, tb + 0.1); cg.gain.exponentialRampToValueAtTime(0.0001, tb + 2.2);
    crank.connect(cf); cf.connect(cg); cg.connect(this.out(1, { wet: 0.4 })); crank.start(tb); crank.stop(tb + 2.3);
    for (let i = 0; i < 46; i++) this.burst(tb + i * 0.045, { freq: 3000 + Math.random() * 2000, q: 6, gain: 0.22 * (1 - i / 60), decay: 0.02, wet: 0.3 });
    // banging off the walls on the way down: each knock deeper, darker and further away
    let at = tb + 0.2;
    for (let i = 0; i < 13; i++) {
      const far = i / 13, lp = 6000 * (1 - far) + 400;
      this.clang(at, { gain: 0.5 * (1 - far * 0.6), base: 380 + Math.random() * 300, wet: 0.6 + far * 0.3, echo: 0.3 + far * 0.4, pan: i % 2 ? 0.35 : -0.35, lp });
      this.burst(at, { type: 'lowpass', freq: lp * 0.5, gain: 0.5 * (1 - far * 0.5), decay: 0.09, wet: 0.6, echo: 0.3 });
      at += 0.16 + far * 0.08;
    }
    // the bottom: an enormous crash and splash, booming back up the shaft
    const tz = t + 3.6;
    this.tone(tz, { freq: 95, to: 28, gain: 1.0, attack: 0.005, decay: 1.8, wet: 0.8, echo: 0.9 });
    this.burst(tz, { type: 'lowpass', freq: 700, q: 0.7, gain: 1.0, decay: 1.4, len: 1.5, wet: 0.9, echo: 1 });
    this.burst(tz + 0.02, { type: 'bandpass', freq: 1800, q: 0.6, gain: 0.6, decay: 0.7, len: 0.8, wet: 0.8, echo: 0.8 }); // the splash
    this.clang(tz + 0.05, { gain: 0.45, base: 300, wet: 0.9, echo: 0.9, lp: 1500 });
  }
  /** BOOM. A great skin drum, a long way down, in a very big room. */
  drum(n = 0) {
    const c = this.ensure(); if (!c) return; const t = c.currentTime + 0.01;
    const g = Math.min(1, 0.75 + n * 0.02);
    this.tone(t, { freq: 72, to: 38, gain: g, attack: 0.004, decay: 0.9, wet: 1.0 });
    this.tone(t, { freq: 140, to: 70, gain: g * 0.35, attack: 0.002, decay: 0.25, wet: 0.9 });
    this.burst(t, { type: 'lowpass', freq: 420, gain: g * 0.8, decay: 0.3, wet: 1.0 });
  }
  slam() { const c = this.ensure(); if (!c) return; const t = c.currentTime; this.tone(t, { freq: 60, to: 30, gain: 1, decay: 0.8, wet: 0.9 }); this.burst(t, { type: 'lowpass', freq: 900, gain: 1, decay: 0.4, wet: 0.9 }); this.clang(t + 0.03, { gain: 0.3, base: 250, wet: 0.8, lp: 900 }); }
  /** Soft waveshaper curve for raspy, guttural orc/goblin throat grit. */
  _gritCurve() {
    if (this._curve) return this._curve;
    const n = 256, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + 18) * x * 20 * (Math.PI / 180)) / (Math.PI + 18 * Math.abs(x));
    }
    this._curve = curve;
    return curve;
  }
  /** Deep, raspy, guttural goblin/orc voice: low sawtooth+triangle vocal cords through grit waveshaper & throat formant + breathy snarl. */
  shriek(t0, len = 0.55 + Math.random() * 0.4, gain = 0.34, pan = Math.random() * 1.8 - 0.9, panic = false) {
    const c = this.ensure(); if (!c) return; const t = t0 ?? c.currentTime;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), vib = c.createOscillator(), vg = c.createGain();
    const shaper = c.createWaveShaper(), f = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    const base = panic ? (150 + Math.random() * 95) : (88 + Math.random() * 88);
    o1.type = 'sawtooth'; o2.type = 'triangle';
    o1.frequency.setValueAtTime(base, t);
    o1.frequency.linearRampToValueAtTime(base * (panic ? 1.48 : 1.18 + Math.random() * 0.25), t + len * 0.24);
    o1.frequency.exponentialRampToValueAtTime(Math.max(55, base * 0.64), t + len);
    o2.frequency.setValueAtTime(base * 0.52, t);
    o2.frequency.exponentialRampToValueAtTime(Math.max(40, base * 0.38), t + len);
    vib.frequency.value = 28 + Math.random() * 18; vg.gain.value = base * 0.16;
    vib.connect(vg); vg.connect(o1.frequency);
    shaper.curve = this._gritCurve(); shaper.oversample = '2x';
    f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(panic ? 580 + Math.random() * 240 : 340 + Math.random() * 240, t);
    f.frequency.linearRampToValueAtTime(panic ? 820 + Math.random() * 220 : 520 + Math.random() * 210, t + len * 0.35);
    f.frequency.exponentialRampToValueAtTime(280 + Math.random() * 120, t + len);
    lp.type = 'lowpass'; lp.frequency.value = panic ? 1450 : 1050;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o1.connect(shaper); o2.connect(shaper); shaper.connect(f); f.connect(lp); lp.connect(g);
    g.connect(this.out(1, { wet: 0.7, pan }));
    o1.start(t); o2.start(t); vib.start(t);
    o1.stop(t + len + 0.06); o2.stop(t + len + 0.06); vib.stop(t + len + 0.06);
    // Layered raspy breathy hiss/snarl
    this.burst(t + 0.01, { type: 'bandpass', freq: panic ? 920 : 620, q: 1.4, gain: gain * 0.55, attack: 0.03, decay: len * 0.75, wet: 0.65, pan });
  }
  hit() { const c = this.ensure(); if (!c) return; const t = c.currentTime; this.burst(t, { type: 'lowpass', freq: 380, gain: 1, decay: 0.16, wet: 0.3 }); this.burst(t + 0.01, { freq: 2600, q: 1.5, gain: 0.4, decay: 0.07 }); if (Math.random() < 0.6) this.shriek(t + 0.02, 0.3, 0.3); }
  /** Your bug scrapping with a goblin: a quick chitter and a thump. */
  bugHit() { const c = this.ensure(); if (!c) return; const t = c.currentTime; for (let i = 0; i < 3; i++) this.tone(t + i * 0.045, { freq: 2400 + i * 300, to: 1800, type: 'square', gain: 0.05, decay: 0.04, wet: 0.3 }); this.burst(t, { type: 'lowpass', freq: 700, gain: 0.35, decay: 0.08 }); }
  /** The pack piles onto your bug: angry chittering. */
  bugStruggle() { const c = this.ensure(); if (!c) return; const t = c.currentTime; for (let i = 0; i < 9; i++) this.tone(t + i * 0.07, { freq: 2800 - i * 90, to: 1500, type: 'square', gain: 0.06, decay: 0.05, wet: 0.4 }); }
  /** Your bug squeaking and chittering as it is dragged over the rim and down the well, fading away below. */
  bugWell() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    for (let i = 0; i < 12; i++) { const k = i / 12; this.tone(t + i * 0.11, { freq: 2600 - k * 900 + (i % 2) * 400, to: 1200 - k * 500, type: 'square', gain: 0.09 * (1 - k * 0.85), decay: 0.08, wet: 0.7, echo: 0.5 }); }
    this.burst(t + 1.3, { type: 'lowpass', freq: 400, gain: 0.4, decay: 0.3, wet: 0.9, echo: 0.6 });
  }
  dead() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.tone(t, { freq: 80, to: 30, gain: 1, decay: 1.4, wet: 0.8 }); this.burst(t, { type: 'lowpass', freq: 600, gain: 1, decay: 0.6, wet: 0.8 });
    this.tone(t + 0.3, { freq: 3800, gain: 0.05, attack: 0.4, decay: 4, wet: 0.2 }); // the ringing in your ears
    for (let i = 0; i < 5; i++) this.shriek(t + 0.2 + i * 0.18, 0.6, 0.22);
  }
  /** Hidden stone door grinding open into the deep tunnel. */
  secretDoor() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.tone(t, { freq: 62, to: 38, type: 'sawtooth', gain: 0.45, attack: 0.08, decay: 1.1, wet: 0.85, echo: 0.5 });
    this.burst(t, { type: 'bandpass', freq: 240, Q: 1.2, gain: 0.65, attack: 0.06, decay: 1.0, wet: 0.8 });
  }
  /** Reunited with your lost bug in the vaulted hall: bright happy chitter! */
  bugFound() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    const notes = [880, 1175, 1480, 1760];
    notes.forEach((f, i) => this.tone(t + i * 0.065, { freq: f, to: f * 1.08, type: 'triangle', gain: 0.14, decay: 0.18, wet: 0.6 }));
  }
  /** Goblins panicking and scrambling up the pillars into the dark vaults — raspy orc chorus receding upward. */
  goblinsPanic() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    for (let i = 0; i < 8; i++) this.shriek(t + i * 0.13, 0.34 + (i % 3) * 0.18, 0.26 * (1 - i * 0.08), (i % 2 ? 0.8 : -0.8) * (0.4 + Math.random() * 0.5), true);
  }
  /** Falling stone / boulder crashing down from the vaulted ceiling onto the stone floor. */
  rockCrash(dist = 14, radius = 0.8) {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    const prox = Math.max(0.18, Math.min(1.0, (1.15 - dist / 42) * (0.65 + radius * 0.45)));
    this.tone(t, { freq: 92 + Math.random() * 26, to: 28, type: 'triangle', gain: 0.85 * prox, attack: 0.005, decay: 0.48, wet: 0.85, echo: 0.6 });
    this.burst(t, { type: 'lowpass', freq: 520 + radius * 220, gain: 0.9 * prox, attack: 0.004, decay: 0.42, wet: 0.85, echo: 0.55 });
    this.burst(t + 0.03, { type: 'bandpass', freq: 1350, q: 0.9, gain: 0.38 * prox, attack: 0.01, decay: 0.32, wet: 0.7 });
  }
  /** Catastrophic ceiling collapse crushing the miner before they reach the bridge. */
  crushed() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.tone(t, { freq: 72, to: 18, type: 'sine', gain: 1.0, attack: 0.005, decay: 1.4, wet: 0.9, echo: 0.8 });
    this.burst(t, { type: 'lowpass', freq: 680, gain: 1.0, attack: 0.005, decay: 1.1, wet: 0.9, echo: 0.7 });
    this.burst(t + 0.08, { type: 'bandpass', freq: 1100, q: 0.7, gain: 0.75, attack: 0.01, decay: 0.9, wet: 0.85 });
  }
  /** Giant earth-shaking Balrog footstep: sub-bass THOOM + cavern echo. */
  balrogStep(dist = 20) {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    const prox = Math.max(0.3, Math.min(1.15, 1.25 - dist / 55));
    this.tone(t, { freq: 58, to: 22, type: 'sine', gain: 1.0 * prox, attack: 0.015, decay: 0.95, wet: 0.9, echo: 0.7 });
    this.tone(t, { freq: 112, to: 36, type: 'triangle', gain: 0.55 * prox, attack: 0.01, decay: 0.55, wet: 0.75 });
    this.burst(t, { type: 'lowpass', freq: 220, gain: 0.8 * prox, decay: 0.55, wet: 0.9, echo: 0.6 });
  }
  /** Balrog emergence / bridge roar: monstrous growl + crackling flame. */
  balrogRoar() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.tone(t, { freq: 92, to: 38, type: 'sawtooth', gain: 0.65, attack: 0.12, decay: 1.8, wet: 0.9, echo: 0.6 });
    this.tone(t + 0.05, { freq: 138, to: 52, type: 'sawtooth', gain: 0.4, attack: 0.15, decay: 1.5, wet: 0.85 });
    this.burst(t, { type: 'bandpass', freq: 520, Q: 0.8, gain: 0.7, attack: 0.1, decay: 1.9, wet: 0.9, echo: 0.5 });
  }
  /** Slipping off the narrow Bridge of Khazad-dûm into the abyss. */
  bridgeFall() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    this.tone(t, { freq: 220, to: 42, type: 'sine', gain: 0.45, attack: 0.05, decay: 1.5, wet: 0.9 });
    this.burst(t, { type: 'bandpass', freq: 480, Q: 1.0, gain: 0.6, attack: 0.1, decay: 1.6, wet: 0.9 });
  }
  /** Escaped across the bridge into the light! */
  escaped() {
    const c = this.ensure(); if (!c) return; const t = c.currentTime;
    [330, 440, 554.37, 659.25].forEach((f, i) => this.tone(t + i * 0.09, { freq: f, type: 'triangle', gain: 0.16, attack: 0.04, decay: 1.2, wet: 0.75 }));
  }
  close() { clearTimeout(this.dripT); this.wind = null; const c = this.ctx; this.ctx = null; c?.close?.().catch(() => {}); }
}
