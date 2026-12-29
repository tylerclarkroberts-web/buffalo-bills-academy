// Original retro chiptune Web Audio SFX for Shaft 13 GBA-style trainer battles.
// Pure Web Audio oscillators & noise; zero external assets or third-party melodies.
let ac = null;
const SOUND_KEY = 'bba.duelSound';

export function readDuelSound() {
  try {
    return typeof localStorage === 'undefined' ? true : localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}

let enabled = readDuelSound();

export function setDuelSound(v) {
  enabled = !!v;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch { /* ignore */ }
  return enabled;
}

export function isDuelSoundOn() {
  return enabled;
}

function getCtx() {
  if (!enabled || typeof window === 'undefined') return null;
  if (!ac) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try { ac = new AudioCtx(); } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}

function sq(f0, f1, dur, { wave = 'square', vol = 0.065, at = 0 } = {}) {
  const a = getCtx();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(Math.max(30, f0), t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function chipNoise(dur, { vol = 0.08, at = 0, lp = 2400 } = {}) {
  const a = getCtx();
  if (!a) return;
  const t = a.currentTime + at;
  const len = Math.max(1, Math.ceil(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let hold = 0;
  for (let i = 0; i < len; i++) {
    if (i % 4 === 0) hold = Math.random() * 2 - 1; // stepped retro noise
    d[i] = hold * (1 - i / len);
  }
  const src = a.createBufferSource();
  src.buffer = buf;
  const flt = a.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.value = lp;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(flt).connect(g).connect(a.destination);
  src.start(t);
}

export function playTransition() {
  // Snappy retro battle encounter sweep
  const notes = [330, 440, 587, 440, 659, 880];
  notes.forEach((f, i) => sq(f, f * 1.04, 0.075, { wave: 'square', vol: 0.055, at: i * 0.06 }));
}

export function playSendOut() {
  // Crisp capsule pop + ascending sparkle
  chipNoise(0.07, { vol: 0.07, at: 0, lp: 3400 });
  sq(392, 784, 0.12, { wave: 'square', vol: 0.06, at: 0.04 });
  sq(587, 1175, 0.14, { wave: 'triangle', vol: 0.07, at: 0.12 });
}

export function playCursor() {
  sq(740, 740, 0.035, { wave: 'square', vol: 0.045, at: 0 });
}

export function playDenied() {
  sq(210, 175, 0.11, { wave: 'square', vol: 0.055, at: 0 });
}

export function playHit(critical = false, eff = 1) {
  if (critical) {
    chipNoise(0.18, { vol: 0.11, at: 0, lp: 3200 });
    sq(480, 95, 0.18, { wave: 'square', vol: 0.08, at: 0 });
    sq(960, 1440, 0.09, { wave: 'square', vol: 0.06, at: 0.04 });
  } else if (eff > 1.1) {
    chipNoise(0.14, { vol: 0.095, at: 0, lp: 2800 });
    sq(520, 180, 0.14, { wave: 'square', vol: 0.075, at: 0 });
    sq(880, 660, 0.1, { wave: 'square', vol: 0.055, at: 0.05 });
  } else if (eff < 0.9) {
    chipNoise(0.09, { vol: 0.06, at: 0, lp: 1000 });
    sq(190, 110, 0.12, { wave: 'triangle', vol: 0.07, at: 0 });
  } else {
    chipNoise(0.11, { vol: 0.085, at: 0, lp: 2200 });
    sq(310, 110, 0.12, { wave: 'square', vol: 0.07, at: 0 });
  }
}

export function playHeal() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    sq(f, f, 0.09, { wave: 'triangle', vol: 0.06, at: i * 0.065 })
  );
}

export function playFaint() {
  sq(392, 98, 0.36, { wave: 'square', vol: 0.065, at: 0 });
  chipNoise(0.16, { vol: 0.07, at: 0.24, lp: 900 });
}

export function playVictory() {
  const melody = [
    [523.25, 0.11], [659.25, 0.11], [783.99, 0.11], [1046.5, 0.24],
    [783.99, 0.11], [1046.5, 0.38],
  ];
  let t = 0;
  for (const [f, d] of melody) {
    sq(f, f, d, { wave: 'square', vol: 0.055, at: t });
    sq(f * 0.5, f * 0.5, d, { wave: 'triangle', vol: 0.05, at: t });
    t += d + 0.02;
  }
}

export function playDefeat() {
  const melody = [[330, 0.15], [293.66, 0.15], [261.63, 0.16], [196, 0.38]];
  let t = 0;
  for (const [f, d] of melody) {
    sq(f, f * 0.98, d, { wave: 'triangle', vol: 0.065, at: t });
    t += d + 0.02;
  }
}
