// Synthesized Web Audio sound effects for Shaft 13 Trainer Card Duels.
// Zero external asset dependencies; respects user mute preference.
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

function tone(f0, f1, dur, { wave = 'triangle', vol = 0.1, at = 0 } = {}) {
  const a = getCtx();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(Math.max(24, f0), t);
  o.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function noiseBurst(dur, { vol = 0.09, at = 0, lp = 1800 } = {}) {
  const a = getCtx();
  if (!a) return;
  const t = a.currentTime + at;
  const len = Math.max(1, Math.ceil(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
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

export function playIntro() {
  // Dramatic brass-horn / gong face-off sting
  tone(110, 98, 0.55, { wave: 'sawtooth', vol: 0.08, at: 0 });
  tone(220, 220, 0.42, { wave: 'triangle', vol: 0.1, at: 0.04 });
  tone(330, 440, 0.36, { wave: 'triangle', vol: 0.09, at: 0.14 });
  noiseBurst(0.24, { vol: 0.07, at: 0, lp: 900 });
}

export function playSummon() {
  // Gilded summoning slam + rising chord
  noiseBurst(0.16, { vol: 0.09, at: 0, lp: 1200 });
  tone(92, 58, 0.24, { wave: 'sine', vol: 0.14, at: 0 });
  tone(261.6, 392, 0.28, { wave: 'triangle', vol: 0.08, at: 0.06 });
  tone(392, 523.25, 0.34, { wave: 'triangle', vol: 0.08, at: 0.14 });
  tone(523.25, 783.99, 0.38, { wave: 'sine', vol: 0.06, at: 0.22 });
}

export function playCard() {
  // Crisp trading-card flick
  noiseBurst(0.055, { vol: 0.07, at: 0, lp: 3200 });
  tone(640, 980, 0.065, { wave: 'triangle', vol: 0.05, at: 0.01 });
}

export function playHit(critical = false) {
  if (critical) {
    noiseBurst(0.22, { vol: 0.13, at: 0, lp: 2600 });
    tone(160, 44, 0.28, { wave: 'sawtooth', vol: 0.13, at: 0 });
    tone(880, 1320, 0.14, { wave: 'square', vol: 0.07, at: 0.03 });
    tone(660, 110, 0.26, { wave: 'sawtooth', vol: 0.08, at: 0.09 });
  } else {
    noiseBurst(0.11, { vol: 0.09, at: 0, lp: 1500 });
    tone(145, 56, 0.16, { wave: 'triangle', vol: 0.11, at: 0 });
  }
}

export function playGuard() {
  // Bronze shield / trap card activation clang
  tone(420, 620, 0.18, { wave: 'triangle', vol: 0.09, at: 0 });
  tone(840, 820, 0.22, { wave: 'sine', vol: 0.07, at: 0.04 });
}

export function playHeal() {
  tone(392, 523.25, 0.18, { wave: 'sine', vol: 0.08, at: 0 });
  tone(523.25, 659.25, 0.22, { wave: 'sine', vol: 0.08, at: 0.1 });
}

export function playLpTick() {
  tone(780, 640, 0.025, { wave: 'square', vol: 0.022, at: 0 });
}

export function playFinalBlow() {
  noiseBurst(0.36, { vol: 0.14, at: 0, lp: 1800 });
  tone(130, 36, 0.45, { wave: 'sawtooth', vol: 0.14, at: 0 });
  tone(520, 140, 0.35, { wave: 'triangle', vol: 0.09, at: 0.06 });
}

export function playVictory() {
  const notes = [392, 493.88, 587.33, 783.99];
  notes.forEach((f, idx) => {
    tone(f, f * 1.005, idx === 3 ? 0.55 : 0.18, { wave: 'triangle', vol: 0.09, at: idx * 0.11 });
  });
}

export function playDefeat() {
  const notes = [293.66, 261.63, 220, 164.81];
  notes.forEach((f, idx) => {
    tone(f, f * 0.98, idx === 3 ? 0.55 : 0.2, { wave: 'triangle', vol: 0.08, at: idx * 0.14 });
  });
}
