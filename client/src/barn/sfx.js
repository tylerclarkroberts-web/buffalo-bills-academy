import { musicDuck } from '../audio/fmBus.js';
// The Barn (v30+): synthesized Web Audio (including per-move Stadium signatures), plus the ring announcer's clips.
import { LINES } from './announcer.js';
let ac = null, on = false, clip = null;
const hush = () => { clip?.pause(); clip = null; };
export function announce(key, interrupt = true) {
  const n = LINES[key]?.length; if (!on || !n) return;
  if (!interrupt && clip && !clip.paused && !clip.ended) return;
  hush(); clip = new Audio(`/barn/announcer/${key}-${1 + Math.floor(Math.random() * n)}.mp3`);
  clip.play().catch(() => {});
}
announce.stop = hush;
const ctx = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); } if (ac.state === 'suspended') ac.resume(); return ac; };
export const SOUND_KEY = 'bba.barnSound';
export function readStoredSound() {
  try { return typeof localStorage === 'undefined' ? true : localStorage.getItem(SOUND_KEY) !== '0'; }
  catch { return true; }
}
export const setSound = (v) => { on = !!v; if (!on) { music.stop(); hush(); } };
export function writeStoredSound(v) {
  const next = !!v;
  setSound(next);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(SOUND_KEY, next ? '1' : '0'); } catch { /* private */ }
  return next;
}
export const soundOn = () => on;
function tone(f0, f1, dur, { wave = 'sine', vol = 0.12, at = 0 } = {}) {
  const a = on && ctx(); if (!a) return;
  const t = a.currentTime + at; const o = a.createOscillator(), g = a.createGain();
  o.type = wave; o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.1, at = 0, lp = 2000, swell = false } = {}) {
  const a = on && ctx(); if (!a) return;
  const t = a.currentTime + at; const b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (swell ? Math.sin((Math.PI * i) / d.length) : 1 - i / d.length);
  const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; const g = a.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
const semi = (f, n) => f * 2 ** (n / 12);
function flutter(f, dur, { vol = 0.05, at = 0, rate = 42 } = {}) {
  const a = on && ctx(); if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), l = a.createOscillator(), depth = a.createGain(), am = a.createGain(), env = a.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.3, t + dur);
  l.frequency.value = rate; depth.gain.value = 0.5; am.gain.value = 0.5; l.connect(depth).connect(am.gain);
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(vol, t + 0.05); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(am).connect(env).connect(a.destination); o.start(t); l.start(t); o.stop(t + dur + 0.02); l.stop(t + dur + 0.02);
}
export function voice(v, mood = 1) {
  if (!v) return;
  v.pattern.forEach((n, i) => { const f = semi(v.base, n) * (0.9 + mood * 0.1); tone(f, Math.max(30, f + v.glide), 0.16, { wave: v.wave, vol: 0.07, at: i * 0.13 }); tone(f * 1.01, f * 0.5, 0.12, { wave: 'sine', vol: 0.03, at: i * 0.13 + 0.02 }); });
  noise(0.08 * v.pattern.length, { vol: 0.03, lp: 600 });
}

const STEP = 0.1;
const ROOTS = [110, 87.31, 98, 82.41];
const CHORDS = [[0, 3, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12]];
const RIFF = [0, 1, 2, 3, 2, 1, 2, 3], CLIMB = [0, 1, 2, 3, 3, 2, 3, 3];
let band = null;
export const music = {
  start() {
    const a = on && ctx(); if (!a || band) return;
    const out = a.createGain(); out.gain.setValueAtTime(0.0001, a.currentTime); out.gain.exponentialRampToValueAtTime(1, a.currentTime + 0.3); out.connect(musicDuck(a, a.destination)); // Bunkmeister FM quiets the barn band
    const hiss = a.createBuffer(1, Math.ceil(a.sampleRate * 0.2), a.sampleRate), d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const note = (f0, f1, t, dur, wave, vol) => {
      const o = a.createOscillator(), g = a.createGain(); o.type = wave; o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
    };
    const tap = (t, dur, vol, pass, freq) => {
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = hiss; f.type = pass; f.frequency.value = freq;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.02);
    };
    const play = (step, t) => {
      const bar = Math.floor(step / 16) % 4, s = step % 16, root = ROOTS[bar];
      if ([0, 3, 6, 8, 11, 14].includes(s)) note(root, root, t, 0.16, 'triangle', 0.09);
      if (s % 2 === 0) { const f = semi(root * 4, CHORDS[bar][(bar === 3 ? CLIMB : RIFF)[s / 2]]); note(f, f, t, 0.11, 'square', 0.022); }
      if (s % 8 === 0 || (bar === 3 && s === 10)) note(150, 45, t, 0.12, 'sine', 0.12);
      if (s % 8 === 4) tap(t, 0.09, 0.05, 'lowpass', 3000);
      if (s % 2 === 0) tap(t, 0.03, 0.018, 'highpass', 7000);
    };
    let step = 0, next = a.currentTime + 0.06;
    const ahead = () => { while (next < a.currentTime + 0.25) { play(step++, next); next += STEP; } };
    band = { out, timer: setInterval(ahead, 60) }; ahead();
  },
  stop() {
    if (!band) return;
    const { out, timer } = band; band = null; clearInterval(timer);
    out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0.0001, ac.currentTime, 0.06);
    setTimeout(() => out.disconnect(), 500);
  },
};

export const sfx = {
  feed() { for (let i = 0; i < 4; i++) { noise(0.06, { vol: 0.12, at: i * 0.12, lp: 900 }); tone(180, 90, 0.08, { wave: 'square', vol: 0.04, at: i * 0.12 }); } tone(90, 50, 0.4, { wave: 'sawtooth', vol: 0.06, at: 0.55 }); },
  play() { tone(300, 900, 0.18, { wave: 'triangle', vol: 0.08 }); tone(900, 300, 0.18, { wave: 'triangle', vol: 0.08, at: 0.2 }); tone(500, 1400, 0.12, { wave: 'sine', vol: 0.06, at: 0.42 }); },
  clean() { noise(0.9, { vol: 0.08, lp: 5000 }); for (let i = 0; i < 5; i++) tone(1200 + i * 200, 2400, 0.05, { vol: 0.03, at: 0.1 + i * 0.14 }); },
  warm() { tone(120, 160, 0.6, { wave: 'sine', vol: 0.06 }); noise(0.5, { vol: 0.03, lp: 400 }); },
  heatLamp() { tone(60, 62, 0.55, { wave: 'sine', vol: 0.05 }); noise(0.03, { vol: 0.09, lp: 4200 }); tone(520, 380, 0.08, { wave: 'triangle', vol: 0.04, at: 0.14 }); },
  egg() { tone(220, 200, 0.12, { wave: 'triangle', vol: 0.06 }); tone(240, 210, 0.1, { wave: 'triangle', vol: 0.05, at: 0.18 }); },
  hatch() { for (let i = 0; i < 6; i++) noise(0.04, { vol: 0.14, at: i * 0.09, lp: 3000 }); tone(200, 800, 0.5, { wave: 'square', vol: 0.06, at: 0.6 }); },
  fossilHatch() { for (let i = 0; i < 7; i++) noise(0.05, { vol: 0.15, at: i * 0.08, lp: 1800 + i * 250 }); tone(95, 48, 0.65, { wave: 'sawtooth', vol: 0.07, at: 0.05 }); [330, 440, 660].forEach((f, i) => tone(f, f * 1.02, 0.45, { wave: 'triangle', vol: 0.05, at: 0.52 + i * 0.08 })); },
  pickup() { tone(400, 600, 0.12, { wave: 'triangle', vol: 0.08 }); tone(600, 900, 0.12, { wave: 'triangle', vol: 0.06, at: 0.12 }); },
  whack(tier = 0) { noise(0.12 + tier * 0.05, { vol: 0.16, lp: 1800 }); tone(240 - tier * 40, 60, 0.22, { wave: 'square', vol: 0.07 }); },
  whiff() { noise(0.25, { vol: 0.05, lp: 7000 }); tone(900, 400, 0.2, { wave: 'sine', vol: 0.03 }); },
  bell() { [0, 0.35].forEach((at) => { tone(1320, 1300, 0.9, { wave: 'sine', vol: 0.08, at }); tone(2640, 2600, 0.6, { wave: 'sine', vol: 0.03, at }); }); },
  nope() { tone(160, 120, 0.2, { wave: 'square', vol: 0.05 }); },
  intro() { for (let i = 0; i < 16; i++) noise(0.05, { vol: 0.04 + i * 0.006, at: 0.25 + i * 0.075 * (1 - i / 40), lp: 700 }); tone(98, 92, 1.4, { wave: 'sine', vol: 0.13, at: 1.75 }); tone(196, 184, 1.1, { wave: 'triangle', vol: 0.05, at: 1.75 }); noise(1.3, { vol: 0.05, at: 1.8, lp: 1500, swell: true }); },
  charge(tier = 1) { tone(110, 480 + tier * 120, 0.55 + tier * 0.08, { wave: 'sawtooth', vol: 0.04 }); noise(0.5, { vol: 0.04, lp: 2500, swell: true }); },
  buzz() { flutter(150, 0.5); },
  hop() { tone(180, 520, 0.16, { wave: 'sine', vol: 0.08 }); },
  dash() { noise(0.32, { vol: 0.07, lp: 1100, swell: true }); tone(90, 60, 0.25, { wave: 'triangle', vol: 0.05, at: 0.12 }); },
  snap() { tone(2200, 700, 0.05, { wave: 'square', vol: 0.05, at: 0.22 }); noise(0.04, { vol: 0.1, lp: 6000, at: 0.22 }); },
  spray() { for (let i = 0; i < 3; i++) { noise(0.09, { vol: 0.12, at: 0.2 + i * 0.09, lp: 3500 }); tone(600, 200, 0.08, { wave: 'square', vol: 0.03, at: 0.2 + i * 0.09 }); } },
  roll() { noise(0.45, { vol: 0.08, lp: 320 }); tone(70, 110, 0.4, { wave: 'triangle', vol: 0.05 }); },
  wriggle() { tone(160, 260, 0.14, { wave: 'sine', vol: 0.06 }); tone(260, 140, 0.18, { wave: 'sine', vol: 0.06, at: 0.14 }); },
  // Per-move Stadium cues
  flame() { noise(0.42, { vol: 0.13, lp: 1600, swell: true }); tone(160, 85, 0.36, { wave: 'sawtooth', vol: 0.06 }); tone(420, 180, 0.28, { wave: 'triangle', vol: 0.05, at: 0.08 }); },
  wave() { noise(0.46, { vol: 0.11, lp: 2400, swell: true }); tone(240, 480, 0.22, { wave: 'sine', vol: 0.06 }); tone(480, 190, 0.24, { wave: 'sine', vol: 0.05, at: 0.22 }); },
  sonic() { tone(880, 920, 0.34, { wave: 'sine', vol: 0.06 }); tone(1320, 1280, 0.32, { wave: 'triangle', vol: 0.05, at: 0.03 }); tone(660, 640, 0.28, { wave: 'sine', vol: 0.04, at: 0.09 }); },
  beam() { tone(620, 1760, 0.24, { wave: 'sawtooth', vol: 0.045 }); tone(1240, 2480, 0.26, { wave: 'sine', vol: 0.05, at: 0.04 }); noise(0.18, { vol: 0.06, lp: 7000, at: 0.14 }); },
  jaws() { noise(0.09, { vol: 0.17, lp: 3200 }); tone(280, 75, 0.11, { wave: 'square', vol: 0.08 }); noise(0.08, { vol: 0.14, at: 0.08, lp: 4500 }); },
  horn() { tone(110, 260, 0.22, { wave: 'sawtooth', vol: 0.06 }); noise(0.18, { vol: 0.11, lp: 1400, at: 0.06 }); },
  dive() { tone(780, 210, 0.28, { wave: 'sine', vol: 0.07 }); noise(0.24, { vol: 0.08, lp: 5000, swell: true }); },
  shadow() { noise(0.22, { vol: 0.06, lp: 4500, swell: true }); tone(520, 220, 0.18, { wave: 'triangle', vol: 0.05, at: 0.12 }); },
  slash() { noise(0.14, { vol: 0.12, lp: 6500 }); tone(1600, 420, 0.11, { wave: 'sawtooth', vol: 0.05 }); noise(0.12, { vol: 0.1, at: 0.08, lp: 7000 }); },
  clank() { tone(1180, 1140, 0.18, { wave: 'triangle', vol: 0.08 }); tone(1760, 1700, 0.2, { wave: 'sine', vol: 0.05, at: 0.02 }); noise(0.04, { vol: 0.08, lp: 6500 }); },
  superHit() { tone(150, 55, 0.24, { wave: 'sine', vol: 0.11 }); [0, 4, 7].forEach((n, i) => tone(semi(440, n), semi(440, n), 0.14, { wave: 'triangle', vol: 0.05, at: 0.02 + i * 0.03 })); },
  trait() { tone(660, 660, 0.1, { wave: 'triangle', vol: 0.06 }); tone(990, 990, 0.14, { wave: 'triangle', vol: 0.06, at: 0.08 }); },
  pierce() { tone(1900, 420, 0.16, { wave: 'square', vol: 0.05 }); noise(0.12, { vol: 0.1, lp: 8000 }); },
  guard() { tone(720, 700, 0.18, { wave: 'triangle', vol: 0.08 }); tone(1080, 1060, 0.22, { wave: 'triangle', vol: 0.05, at: 0.02 }); noise(0.06, { vol: 0.08, lp: 5000 }); },
  venom() { [0, 0.09, 0.2].forEach((at, i) => tone(320 - i * 50, 110, 0.12, { wave: 'sine', vol: 0.08, at })); },
  heal() { [0, 4, 7, 12].forEach((n, i) => tone(semi(523, n), semi(523, n), 0.22, { wave: 'triangle', vol: 0.06, at: i * 0.07 })); },
  weaken() { tone(420, 150, 0.45, { wave: 'sawtooth', vol: 0.04 }); tone(300, 110, 0.5, { wave: 'sawtooth', vol: 0.03, at: 0.08 }); },
  drain() { [0, 0.13, 0.26, 0.39].forEach((at, i) => tone(240 + i * 40, 520 + i * 60, 0.11, { wave: 'sine', vol: 0.07, at })); },
  brace() { noise(0.7, { vol: 0.05, lp: 6000, swell: true }); tone(140, 420, 0.7, { wave: 'triangle', vol: 0.04 }); },
  bounce() { for (let i = 0; i < 3; i++) { noise(0.08, { vol: 0.16, at: i * 0.085, lp: 4200 }); tone(520, 160, 0.07, { wave: 'square', vol: 0.04, at: i * 0.085 }); } noise(0.5, { vol: 0.06, at: 0.26, lp: 7000 }); },
  spines() { [0, 0.04, 0.08, 0.12].forEach((at, i) => tone(1400 + i * 300, 1500 + i * 300, 0.05, { wave: 'triangle', vol: 0.05, at })); },
  prick() { tone(1800, 2400, 0.09, { wave: 'square', vol: 0.05 }); tone(700, 300, 0.2, { wave: 'sawtooth', vol: 0.04, at: 0.09 }); },
  lay() { tone(520, 180, 0.12, { wave: 'sine', vol: 0.08 }); noise(0.05, { vol: 0.06, lp: 900, at: 0.1 }); },
  jam() { for (let i = 0; i < 9; i++) { noise(0.03, { vol: 0.09, at: i * 0.045 + (i > 5 ? 0.08 : 0), lp: 9000 }); tone(3000 + (i % 3) * 700, 2600, 0.02, { wave: 'square', vol: 0.02, at: i * 0.045 }); } },
  crit() { noise(0.35, { vol: 0.22, lp: 2600 }); tone(220, 40, 0.4, { wave: 'square', vol: 0.09 }); noise(0.25, { vol: 0.07, at: 0.18, lp: 1200 }); },
  parry() { noise(0.14, { vol: 0.05, lp: 3200 }); tone(660, 990, 0.12, { wave: 'triangle', vol: 0.06, at: 0.04 }); },
  counter() { noise(0.08, { vol: 0.16, lp: 5500 }); tone(520, 1380, 0.16, { wave: 'square', vol: 0.07 }); tone(1040, 1560, 0.18, { wave: 'triangle', vol: 0.06, at: 0.07 }); },
  interrupt() { tone(480, 140, 0.14, { wave: 'sawtooth', vol: 0.08 }); noise(0.09, { vol: 0.13, lp: 4200 }); },
  shatter() { for (let i = 0; i < 4; i++) { noise(0.05, { vol: 0.12, at: i * 0.035, lp: 8500 }); tone(1800 - i * 260, 620, 0.09, { wave: 'square', vol: 0.04, at: i * 0.035 }); } },
  surge() { [0, 4, 7, 12, 16].forEach((n, i) => tone(semi(330, n), semi(330, n) * 1.02, 0.28, { wave: 'triangle', vol: 0.055, at: i * 0.045 })); noise(0.25, { vol: 0.06, lp: 4500, swell: true }); },
  towel() { noise(0.28, { vol: 0.08, lp: 1800, swell: true }); tone(140, 65, 0.16, { wave: 'sine', vol: 0.09, at: 0.24 }); tone(1320, 1300, 0.7, { wave: 'sine', vol: 0.06, at: 0.32 }); },
  ko() { tone(640, 70, 0.7, { wave: 'square', vol: 0.06 }); noise(0.2, { vol: 0.18, at: 0.62, lp: 600 }); tone(70, 40, 0.3, { wave: 'sine', vol: 0.14, at: 0.62 }); noise(1.4, { vol: 0.06, at: 0.7, lp: 1600, swell: true }); },
  fanfare() { [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.6], [12, 0.72]].forEach(([n, at], i) => tone(semi(392, n), semi(392, n), i > 4 ? 0.5 : 0.14, { wave: 'square', vol: 0.045, at })); },
  shiny() { [12, 16, 19, 24].forEach((n, i) => tone(semi(523, n), semi(523, n), i === 3 ? 0.28 : 0.1, { wave: 'triangle', vol: 0.07, at: i * 0.075 })); },
  jarThunk() { noise(0.08, { vol: 0.12, lp: 650 }); tone(190, 75, 0.14, { wave: 'triangle', vol: 0.1 }); },
  jarWobble(step = 1) { const f = 220 + step * 55; tone(f, f * 1.18, 0.09, { wave: 'triangle', vol: 0.07 }); tone(f * 0.92, f * 1.25, 0.1, { wave: 'sine', vol: 0.06, at: 0.12 }); },
  jarClick() { tone(1600, 900, 0.04, { wave: 'square', vol: 0.07 }); [0, 4, 7, 12].forEach((n, i) => tone(semi(523, n), semi(523, n), 0.16, { wave: 'triangle', vol: 0.06, at: 0.06 + i * 0.05 })); },
  lidPop() { tone(260, 1450, 0.18, { wave: 'sawtooth', vol: 0.08 }); noise(0.14, { vol: 0.12, lp: 4500, at: 0.14 }); },
  sulk() { [0, -1, -2, -3].forEach((n, i) => tone(semi(233, n), semi(233, n) * (i === 3 ? 0.92 : 0.99), i === 3 ? 0.8 : 0.3, { wave: 'sawtooth', vol: 0.045, at: i * 0.32 })); },
};
