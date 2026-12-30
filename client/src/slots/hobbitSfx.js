// Custom Web Audio API dopamine synthesizer for "The Hobbit Hole" slot machine.
// Zero external audio files; mute state persisted in localStorage.
const MUTE_KEY = 'bba.hobbitSlots.muted';
let ctx = null;
let master = null;
let noiseBuffer = null;
let memoryMuted = null;

export function isMuted() {
  if (memoryMuted !== null) return memoryMuted;
  try {
    const own = localStorage.getItem(MUTE_KEY);
    // A first visit follows the other slot machine's choice; an explicit Hobbit Hole choice wins.
    return (own ?? localStorage.getItem('bba.slots.muted')) === '1';
  } catch { return false; }
}

function output(on) {
  if (!ctx || !master) return;
  try {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(on ? 0.9 : 0, ctx.currentTime);
  } catch { /* audio is optional */ }
}

export function silenceHobbit() {
  // Replace the output bus so already scheduled notes cannot play after muting or leaving.
  if (!ctx || !master) return;
  try {
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.disconnect();
    master = ctx.createGain();
    master.gain.value = isMuted() ? 0 : 0.9;
    master.connect(ctx.destination);
  } catch { /* audio is optional */ }
}

export function setMuted(v) {
  const m = !!v;
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); memoryMuted = null; } catch { memoryMuted = m; }
  if (m) silenceHobbit();
  else { output(true); unlockHobbit(); }
}

function resume(c) {
  if (c.state === 'running' || c.state === 'closed') return;
  try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* retry on the next gesture */ }
}

function ac() {
  if (isMuted()) return null;
  try {
    if (!ctx || ctx.state === 'closed') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      noiseBuffer = null;
    }
    resume(ctx);
    return ctx;
  } catch { return null; }
}

/** Called synchronously inside the spin tap, before any network request (iOS Safari). */
export function unlockHobbit() {
  try {
    const c = ac();
    if (!c) return false;
    if (c.state !== 'running' || !c.__bbaPrimed) {
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, c.sampleRate || 22050);
      src.connect(c.destination);
      src.onended = () => { try { src.disconnect(); } catch { /* ignore */ } };
      src.start(0);
      c.__bbaPrimed = true;
    }
    resume(c);
    return c.state === 'running';
  } catch { return false; }
}

function deferUntilRunning(c, replay) {
  try {
    const requested = Date.now();
    const bus = master;
    Promise.resolve(c.resume()).then(() => {
      if (c === ctx && c.state === 'running' && !isMuted() && bus === master && Date.now() - requested < 300) replay();
    }).catch(() => {});
  } catch { /* audio is optional */ }
}

function tone(freq, dur, opts = {}) {
  const { type = 'sine', gain = 0.12, delay = 0, slideTo = null } = opts;
  try {
    const c = ac();
    if (!c) return;
    // A resumed context can start a moment later. Drop anything older so no burst plays after returning.
    if (c.state !== 'running') { deferUntilRunning(c, () => tone(freq, dur, opts)); return; }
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
    g.connect(master);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch { /* a sound failure must never interrupt a paid spin */ }
}

function noise(dur, opts = {}) {
  const { vol = 0.1, at = 0, lp = 1600 } = opts;
  try {
    const c = ac();
    if (!c) return;
    if (c.state !== 'running') { deferUntilRunning(c, () => noise(dur, opts)); return; }
    if (!noiseBuffer) {
      noiseBuffer = c.createBuffer(1, Math.ceil(c.sampleRate * 0.3), c.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = c.currentTime + at;
    const src = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    src.buffer = noiseBuffer;
    f.type = 'lowpass'; f.frequency.value = lp;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  } catch { /* audio is optional */ }
}

export const hobbitSfx = {
  spinStart() {
    // A short wooden clack followed by a run of reel ticks.
    noise(0.12, { vol: 0.10, lp: 1600 });
    tone(320, 0.10, { type: 'triangle', gain: 0.13, slideTo: 520 });
    for (let i = 0; i < 11; i++) {
      const at = 0.04 + i * 0.078;
      noise(0.035, { vol: 0.065, at, lp: 2600 });
      tone(520 + (i % 4) * 65, 0.055, { type: 'triangle', gain: 0.065, delay: at, slideTo: 430 });
    }
  },
  reelStop(reelIdx = 0) {
    const base = 330 + reelIdx * 44;
    noise(0.065, { vol: 0.13, lp: 2200 });
    tone(base, 0.11, { type: 'triangle', gain: 0.15, slideTo: base * 0.62 });
    tone(base * 2, 0.07, { type: 'sine', gain: 0.065, delay: 0.015 });
  },
  scatterLand(count = 1) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const f = notes[Math.min(notes.length - 1, Math.max(0, count - 1))];
    tone(f, 0.18, { type: 'triangle', gain: 0.14 });
    tone(f * 1.5, 0.22, { type: 'sine', gain: 0.09, delay: 0.05 });
  },
  anticipation(step = 1) {
    const base = 220 * 2 ** ((Math.max(1, step) - 1) * 2 / 12);
    for (let i = 0; i < 6; i++) {
      tone(base + i * 55, 0.085, { type: 'sawtooth', gain: 0.045, delay: i * 0.07 });
    }
  },
  secret() {
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
      tone(f, 0.22, { type: 'triangle', gain: 0.11, delay: i * 0.065 });
    });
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
  // tiered win celebrations: warm triangle/sine stingers in the basement's key, fuller as the tier rises
  celebrate(tier = 'nice') {
    if (tier === 'nice') { [659.25, 783.99, 987.77].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.08, delay: i * 0.09 })); return; }
    if (tier === 'big') { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tone(f, 0.3, { type: 'triangle', gain: 0.085, delay: i * 0.1 }); tone(f * 2, 0.16, { type: 'sine', gain: 0.025, delay: i * 0.1 }); }); return; }
    [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => { tone(f, 0.42, { type: 'triangle', gain: 0.085, delay: i * 0.11 }); tone(f / 2, 0.5, { type: 'sine', gain: 0.04, delay: i * 0.11 }); });
    [1567.98, 1975.53, 2349.32].forEach((f, i) => tone(f, 0.9, { type: 'sine', gain: 0.03, delay: 0.8 + i * 0.05 }));
  },
  winTick(step = 0) {
    tone(680 + (step % 8) * 45, 0.04, { type: 'sine', gain: 0.06 });
  },
};
