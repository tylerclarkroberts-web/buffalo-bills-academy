// Tiny synthesized sounds (no files). Off when muted; the switch is remembered on this device.
let ctx = null;
const KEY = 'bichos.mute';
export const muted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setMuted = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ } };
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
