// Thorax Throwdown sounds: all synthesized on the spot (no samples), quiet by default, one mute switch on this device.
let ctx = null, master = null, noiseBuf = null;
const KEY = 'tt.mute';
export const muted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setMuted = (m) => { try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* private mode */ } if (master) master.gain.value = m ? 0 : 0.5; };
function ac() {
  if (ctx) return ctx;
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    ctx = new C(); master = ctx.createGain(); master.gain.value = muted() ? 0 : 0.5; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
  return ctx;
}
export function unlock() { const c = ac(); if (c?.state === 'suspended') c.resume().catch(() => {}); }
function tone(f0, f1, dur, type = 'square', vol = 0.2, delay = 0) {
  const c = ac(); if (!c || muted()) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.3, freq = 1800, delay = 0) {
  const c = ac(); if (!c || muted()) return;
  const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
export const sfx = {
  hit(dmg, launch) { noise(0.08 + dmg * 0.006, 0.25 + Math.min(0.3, dmg * 0.02), launch ? 900 : 2200); tone(launch ? 160 : 260, 60, 0.12 + dmg * 0.006, 'square', 0.16); if (launch) tone(1200, 300, 0.25, 'sawtooth', 0.08, 0.02); },
  shield() { tone(900, 1300, 0.07, 'triangle', 0.12); },
  shieldBreak() { tone(800, 90, 0.5, 'sawtooth', 0.18); noise(0.4, 0.25, 1200); },
  jump(double) { tone(double ? 520 : 380, double ? 900 : 640, 0.09, 'triangle', 0.1); },
  land() { noise(0.05, 0.1, 500); },
  whiff() { noise(0.06, 0.07, 3200); },
  proj() { tone(700, 300, 0.12, 'sawtooth', 0.08); },
  ko() { noise(0.9, 0.45, 600); tone(220, 40, 0.8, 'square', 0.22); tone(1800, 200, 0.6, 'sawtooth', 0.07, 0.05); },
  count(go) { tone(go ? 880 : 440, go ? 880 : 440, go ? 0.45 : 0.14, 'square', 0.14); if (go) tone(1320, 1320, 0.45, 'square', 0.08); },
  game() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.22, 'square', 0.12, i * 0.09)); },
  tick() { tone(1400, 1400, 0.03, 'square', 0.05); },
};
