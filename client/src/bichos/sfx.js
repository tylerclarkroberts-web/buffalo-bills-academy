// Tiny synthesized sounds (no files). Off when muted; the switch is remembered on this device.
let ctx = null, chg = null;
const KEY = 'bichos.mute';
export const muted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setMuted = (v) => { if (v) chargeStop(); try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ } };
function ac() {
  if (muted()) return null;
  try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; } catch { return null; }
}
function noise(c, dur) { const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = c.createBufferSource(); s.buffer = b; return s; }
export function boom(size = 36) {
  const c = ac(); if (!c) return;
  const s = noise(c, 0.5 + size / 120), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'lowpass'; f.frequency.value = 300 + size * 10; g.gain.value = Math.min(0.9, 0.3 + size / 120);
  s.connect(f); f.connect(g); g.connect(c.destination); s.start();
}
export function blip(freq = 520, dur = 0.08, type = 'square', vol = 0.08) {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur);
}
export function whoosh() { const c = ac(); if (!c) return; const s = noise(c, 0.25), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1400; g.gain.value = 0.25; s.connect(f); f.connect(g); g.connect(c.destination); s.start(); }
export function aleluya() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.9, 'sine', 0.07), i * 90)); }
export function splash() { const c = ac(); if (!c) return; const s = noise(c, 0.4), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 900; g.gain.value = 0.2; s.connect(f); f.connect(g); g.connect(c.destination); s.start(); }
export function chargeStop(cancelled = false) {
  if (chg) {
    const { o, g, c } = chg; chg = null;
    try {
      const t = c.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o.stop(t + 0.035);
    } catch { /* already stopped */ }
  }
  if (cancelled) blip(210, 0.06, 'sine', 0.05);
}
export function chargeStart(dur = 1.5) {
  chargeStop();
  const c = ac(); if (!c) return;
  const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(190, t);
  o.frequency.exponentialRampToValueAtTime(680, t + dur);
  f.type = 'lowpass'; f.frequency.value = 1400;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.06, t + 0.025);
  g.gain.setValueAtTime(0.06, t + dur);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
  o.connect(f); f.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + 0.05);
  chg = { o, g, c };
}
export function bounce(kind = 'gren') {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  if (kind === 'platano' || kind === 'pinata') {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(440, t + 0.07);
    g.gain.setValueAtTime(0.055, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.075);
  } else if (kind === 'santa') {
    blip(760, 0.08, 'triangle', 0.05);
  } else {
    blip(480 + Math.random() * 140, 0.045, 'triangle', 0.048);
  }
}
