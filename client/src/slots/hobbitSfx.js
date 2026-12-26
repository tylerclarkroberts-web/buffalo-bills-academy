// Custom Web Audio API dopamine synthesizer for "The Hobbit Hole" slot machine.
// Zero external audio files; mute state persisted in localStorage.
const MUTE_KEY = 'bba.hobbitSlots.muted';
let ctx = null;
let muted = (() => {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
})();

export function isMuted() { return muted; }
export function setMuted(v) {
  muted = !!v;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
}

function ac() {
  if (muted) return null;
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, delay = 0, slideTo = null } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const hobbitSfx = {
  spinStart() {
    tone(140, 0.09, { type: 'sawtooth', gain: 0.08, slideTo: 240 });
    tone(280, 0.07, { type: 'triangle', gain: 0.06, delay: 0.04, slideTo: 190 });
  },
  reelStop(reelIdx = 0) {
    const base = 165 + reelIdx * 28;
    tone(base, 0.075, { type: 'triangle', gain: 0.11, slideTo: base * 0.65 });
    tone(base * 2.1, 0.03, { type: 'square', gain: 0.035 });
  },
  scatterLand(count = 1) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const f = notes[Math.min(notes.length - 1, Math.max(0, count - 1))];
    tone(f, 0.18, { type: 'triangle', gain: 0.14 });
    tone(f * 1.5, 0.22, { type: 'sine', gain: 0.09, delay: 0.05 });
  },
  anticipation() {
    for (let i = 0; i < 6; i++) {
      tone(220 + i * 55, 0.08, { type: 'sawtooth', gain: 0.045, delay: i * 0.065 });
    }
  },
  bunkCreak(step = 1) {
    // Creaky 2x4 wood groan + escalating chord tone
    tone(110 + step * 18, 0.16, { type: 'sawtooth', gain: 0.08, slideTo: 82 + step * 24 });
    const chord = [330, 392, 493.88, 587.33, 783.99];
    const f = chord[Math.min(4, Math.max(0, step - 1))];
    tone(f, 0.22, { type: 'triangle', gain: 0.12, delay: 0.04 });
  },
  fiveInOneBed() {
    const arp = [392, 493.88, 587.33, 783.99, 987.77, 1174.66];
    arp.forEach((f, i) => {
      tone(f, 0.26, { type: 'triangle', gain: 0.13, delay: i * 0.065 });
      tone(f * 0.5, 0.26, { type: 'sawtooth', gain: 0.05, delay: i * 0.065 });
    });
  },
  cheapRentTrigger() {
    // Cash register cha-ching + neon buzz fanfare
    tone(880, 0.12, { type: 'square', gain: 0.09 });
    tone(1318.5, 0.24, { type: 'triangle', gain: 0.13, delay: 0.08 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      tone(f, 0.22, { type: 'sine', gain: 0.11, delay: 0.16 + i * 0.06 });
    });
  },
  winSmall() {
    tone(523.25, 0.12, { type: 'triangle', gain: 0.11 });
    tone(659.25, 0.16, { type: 'triangle', gain: 0.11, delay: 0.08 });
    tone(783.99, 0.2, { type: 'sine', gain: 0.10, delay: 0.16 });
  },
  winBig() {
    const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => {
      tone(f, 0.22, { type: 'triangle', gain: 0.13, delay: i * 0.075 });
      tone(f * 0.5, 0.18, { type: 'sine', gain: 0.06, delay: i * 0.075 });
    });
  },
  jackpotTrigger() {
    [261.63, 392, 523.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.26, { type: 'square', gain: 0.07, delay: i * 0.09 }));
  },
  flip(step = 1) {
    const f = 440 * 2 ** ((step * 2) / 12);
    tone(f, 0.09, { type: 'triangle', gain: 0.11, slideTo: f * 1.6 });
  },
  jackpot() {
    [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => tone(f, 0.26, { type: 'triangle', gain: 0.12, delay: i * 0.11 }));
    for (let i = 0; i < 14; i++) tone(1760 + (i % 4) * 220, 0.06, { type: 'sine', gain: 0.05, delay: 0.5 + i * 0.07 });
  },
  winTick(step = 0) {
    tone(680 + (step % 8) * 45, 0.04, { type: 'sine', gain: 0.06 });
  },
};
