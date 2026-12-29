// Bunkmanji's sounds, all synthesized. Every voice is a little wrong on purpose: detuned, slowed, or too human.
// Each function takes the AudioContext and the node to play into, so the mines and the valley can share them.
const env = (ctx, out, at, peak, attack, release) => {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  g.connect(out);
  return g;
};
function tone(ctx, out, at, from, to, len, peak, type = 'sine', detune = 0, attack = 0.01) {
  const o = ctx.createOscillator(), g = env(ctx, out, at, peak, attack, len);
  o.type = type; o.detune.value = detune;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
  o.connect(g); o.start(at); o.stop(at + attack + len + 0.05);
}
const buffers = new WeakMap();
function hiss(ctx) {
  let b = buffers.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    buffers.set(ctx, b);
  }
  return b;
}
function noise(ctx, out, at, from, to, len, peak, type = 'lowpass', attack = 0.005) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = env(ctx, out, at, peak, attack, len);
  s.buffer = hiss(ctx); s.loop = true; f.type = type;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
  s.connect(f); f.connect(g); s.start(at); s.stop(at + attack + len + 0.05);
}

export const DRUM_BAR = 2.6;
/** BOOM... BOOM... BOOM-BOOM. Two skins a few cents apart, so the drum never quite agrees with itself. */
export function drumBar(ctx, out, at, intensity = 1) {
  const hit = (t, f, v) => {
    tone(ctx, out, t, f * 1.9, f * 0.72, 0.55, v, 'sine', 0, 0.004);
    tone(ctx, out, t + 0.014, f * 1.97, f * 0.75, 0.42, v * 0.45, 'triangle', -37, 0.004);
    noise(ctx, out, t, 900, 90, 0.12, v * 0.5);
  };
  hit(at, 66, 0.85);
  hit(at + 0.75, 62, 0.75);
  hit(at + 1.5, 72, 0.8);
  hit(at + 1.74, 55, 1);
  tone(ctx, out, at + 1.74, 41, 39, 1.1, 0.35 * intensity, 'sine', 0, 0.05); // something underneath breathing out
  tone(ctx, out, at + 0.2, 466, 440, 1.9, 0.035 * intensity, 'sine', 33, 0.9); // a sour overtone that is not the drum
  if (intensity > 0.6) for (const d of [0.38, 1.12, 2.15]) tone(ctx, out, at + d, 196, 150, 0.14, 0.12 * intensity, 'triangle', 41);
}

const CUES = {
  dig(ctx, out, t) { noise(ctx, out, t, 2600, 300, 0.14, 0.6); tone(ctx, out, t, 180, 70, 0.12, 0.3, 'square'); },
  burst(ctx, out, t) {
    noise(ctx, out, t, 1800, 60, 1.4, 1);
    tone(ctx, out, t, 90, 28, 1.6, 0.9);
    [233, 247, 311].forEach((f, i) => tone(ctx, out, t + 0.35 + i * 0.05, f, f * 0.94, 2.4, 0.16, 'sawtooth', i * 19, 0.6)); // the lid
    for (let i = 0; i < 3; i++) tone(ctx, out, t + 1.2 + i * 0.42, 620 - i * 90, 380 - i * 60, 0.3, 0.14, 'sine', 30);
  },
  // A police siren on dying tape: two voices drifting apart, sagging at the end of every whoop.
  siren(ctx, out, t) {
    for (let i = 0; i < 5; i++) {
      const at = t + i * 1.05, sag = 1 - i * 0.06;
      tone(ctx, out, at, 520 * sag, 910 * sag, 0.5, 0.16, 'sawtooth', 0, 0.06);
      tone(ctx, out, at + 0.5, 910 * sag, 380 * sag, 0.6, 0.16, 'sawtooth', 0, 0.04);
      tone(ctx, out, at + 0.07, 538 * sag, 860 * sag, 0.9, 0.09, 'square', -55, 0.2);
    }
    for (let i = 0; i < 26; i++) { // chittering that is nearly laughter
      const at = t + 1.1 + i * 0.13 + Math.random() * 0.06, f = 900 + Math.random() * 700;
      tone(ctx, out, at, f, f * (i % 3 ? 0.6 : 1.5), 0.07, 0.1, 'triangle');
    }
  },
  hooves(ctx, out, t) {
    for (let i = 0; i < 46; i++) { // a gait with a limp in it
      const at = t + i * 0.105 + (i % 3 ? Math.random() * 0.04 : 0.09), v = Math.min(1, 0.2 + i / 26) * (i > 36 ? 0.5 : 1);
      tone(ctx, out, at, 90 + Math.random() * 30, 34, 0.16, v * 0.6);
      noise(ctx, out, at, 420, 80, 0.1, v * 0.35);
    }
    [31, 33.2, 46.5].forEach((f) => tone(ctx, out, t, f, f * 0.97, 5, 0.4, 'sine', 0, 1.6)); // sub-bass beating against itself
  },
  taunt(ctx, out, t) { // a voice with no words in it, the same syllable twice
    [0, 0.22, 0.44, 0.9, 1.12, 1.6, 1.82].forEach((d, i) => tone(ctx, out, t + d, i < 3 ? 170 - i * 6 : 240, i < 3 ? 140 : 90, 0.19, 0.2, 'sawtooth', i > 4 ? 0 : i * 23, 0.03));
  },
  blunderbuss(ctx, out, t) { // flat and hollow, like a clap in a padded room, then ringing
    noise(ctx, out, t, 700, 620, 0.09, 1, 'bandpass', 0.001);
    tone(ctx, out, t, 130, 118, 0.11, 0.8, 'square', 0, 0.001);
    tone(ctx, out, t + 0.14, 2930, 2925, 2.2, 0.08);
    tone(ctx, out, t + 0.14, 2961, 2958, 2.2, 0.05);
  },
  water(ctx, out, t) {
    noise(ctx, out, t, 180, 900, 2.6, 0.5, 'lowpass', 1.4);
    noise(ctx, out, t + 2, 900, 120, 3.4, 0.4);
    [52, 55.5, 78].forEach((f) => tone(ctx, out, t + 0.5, f, f * 0.9, 5, 0.22, 'sine', 0, 1.5));
    for (let i = 0; i < 22; i++) { const at = t + 1 + Math.random() * 4.4, f = 140 + Math.random() * 260; tone(ctx, out, at, f, f * 2.4, 0.09, 0.14); }
  },
  roar(ctx, out, t) { // a lion, pitched down until there is a man in it
    const trem = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), lp = ctx.createBiquadFilter(), wave = ctx.createWaveShaper();
    wave.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 128 - 1) * 3.4));
    lp.type = 'lowpass'; lp.frequency.value = 620;
    lfo.frequency.value = 23; depth.gain.value = 0.45; lfo.connect(depth); depth.connect(trem.gain); trem.gain.value = 0.55;
    wave.connect(lp); lp.connect(trem); trem.connect(out);
    tone(ctx, wave, t, 118, 40, 1.9, 0.6, 'sawtooth', 0, 0.3);
    tone(ctx, wave, t, 121, 49, 1.9, 0.4, 'sawtooth', -48, 0.45);
    noise(ctx, wave, t + 0.1, 500, 180, 1.7, 0.35);
    tone(ctx, out, t + 2.15, 330, 205, 0.8, 0.09, 'triangle', 0, 0.2); // ...and something like “hello”
    tone(ctx, out, t + 3.0, 262, 196, 0.9, 0.08, 'triangle', 18, 0.25);
    lfo.start(t); lfo.stop(t + 2.6);
  },
  rescue(ctx, out, t) { [392, 523, 659, 784].forEach((f, i) => tone(ctx, out, t + i * 0.075, f, f * 1.01, 0.22, 0.16, 'square', i === 3 ? -20 : 0)); noise(ctx, out, t, 3000, 600, 0.12, 0.3, 'bandpass'); },
  hurt(ctx, out, t) { tone(ctx, out, t, 160, 42, 0.45, 0.8, 'square'); noise(ctx, out, t, 1400, 90, 0.35, 0.7); },
  dice(ctx, out, t) { for (let i = 0; i < 11; i++) { const at = t + i * i * 0.007 + i * 0.03; noise(ctx, out, at, 2400 + Math.random() * 1400, 1200, 0.03, 0.45 * (1 - i / 16), 'bandpass', 0.001); tone(ctx, out, at, 320, 180, 0.04, 0.12, 'triangle'); } },
  win(ctx, out, t) {
    [110, 165, 220, 277, 330, 440].forEach((f, i) => tone(ctx, out, t + i * 0.09, f, f, 3, 0.14, 'triangle', 0, 0.08));
    drumBar(ctx, out, t + 0.2, 1);
    tone(ctx, out, t + 3.4, 233, 220, 1.2, 0.07, 'sine', 45, 0.4); // one note that did not leave
  },
};
export const HAZARD_CUES = { monkeys_cop_car: 'siren', stampede: 'hooves', crazy_hunter: 'taunt', mine_flood: 'water', lion: 'roar' };
export function playCue(ctx, out, name) { CUES[name]?.(ctx, out, ctx.currentTime + 0.02); }

/** The distant drums: one bus per audio context; call often with how loud (0..1) and which side. Bars schedule themselves. */
export function createDrums(ctx, out) {
  const gain = ctx.createGain(), pan = ctx.createStereoPanner?.() || ctx.createGain();
  gain.gain.value = 0; gain.connect(pan); pan.connect(out);
  let next = 0;
  return {
    ctx,
    set(level, side = 0) {
      const t = ctx.currentTime;
      gain.gain.setTargetAtTime(level * 1.4, t, 0.12);
      pan.pan?.setTargetAtTime(Math.max(-0.85, Math.min(0.85, side)), t, 0.12);
      if (level > 0 && t >= next - 0.25) { const at = Math.max(t + 0.03, next); drumBar(ctx, gain, at, level); next = at + DRUM_BAR; }
    },
  };
}
