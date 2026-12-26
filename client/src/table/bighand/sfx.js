// Synthesized alley noises. They follow the table's music switch, volume and theme mute, and stay silent
// (never throw) when the browser won't start audio without a tap.
import * as music from '../music.js';

let ctx = null;
function audio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx ||= new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}
export const unlock = () => { audio(); };

export function level() {
  const st = music.state();
  return !st.on || st.themeMuted || !st.vol ? 0 : Math.min(1.4, st.vol / 0.25);
}

export function play(name) {
  const vol = level(), c = vol && audio();
  if (!c || c.state !== 'running') return;
  try {
    const t0 = c.currentTime;
    const tone = (f0, f1, at, dur, type = 'square', v = 0.07) => {
      const o = c.createOscillator(), g = c.createGain(), t = t0 + at;
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.03);
    };
    const noise = (at, dur, freq, v = 0.14, swell = false) => {
      const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (swell ? Math.sin(Math.PI * i / d.length) : 1 - i / d.length);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = v * vol;
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(t0 + at);
    };
    const organ = (notes, step, dur, v = 0.045) => notes.forEach((n, i) => [1, 2, 3].forEach((h) => tone(n * h, n * h, i * step, dur, h === 1 ? 'square' : 'sine', v / h)));
    switch (name) {
      case 'roll': noise(0, 0.9, 260, 0.3, true); tone(55, 75, 0, 0.9, 'triangle', 0.14); break;
      case 'crash': noise(0, 0.5, 3600, 0.25); for (let i = 0; i < 9; i++) tone(700 + i * 137 % 600, 300, i * 0.035, 0.09, 'triangle', 0.08); break;
      case 'boom': tone(130, 28, 0, 0.7, 'sine', 0.28); noise(0, 0.6, 500, 0.3); break;
      case 'organ': organ([392, 523, 659, 784, 659, 784], 0.13, 0.2); break;
      case 'fanfare': organ([523, 523, 523, 698], 0.14, 0.24, 0.05); organ([880, 1046], 0.28, 0.5, 0.03); break;
      case 'choir': for (const f of [147, 220, 294, 349]) for (const d of [0.996, 1.004]) tone(f * d, f * d * 1.003, 0, 2.2, 'sawtooth', 0.016); break;
      case 'boing': tone(180, 620, 0, 0.14, 'sine', 0.14); tone(620, 240, 0.14, 0.22, 'sine', 0.1); break;
      case 'squish': noise(0, 0.1, 700, 0.18); tone(240, 90, 0, 0.14, 'sine', 0.13); break;
      case 'womp': tone(233, 220, 0, 0.22, 'sawtooth', 0.05); tone(196, 110, 0.24, 0.5, 'sawtooth', 0.06); break;
      case 'horn': for (const f of [370, 466, 554]) { tone(f, f, 0, 0.18, 'sawtooth', 0.03); tone(f, f, 0.24, 0.5, 'sawtooth', 0.03); } break;
      case 'whoosh': noise(0, 0.55, 1800, 0.14, true); tone(200, 900, 0, 0.5, 'sine', 0.04); break;
      case 'firework': tone(500, 1600, 0, 0.25, 'sine', 0.04); noise(0.26, 0.45, 5200, 0.13); break;
      case 'rev': tone(48, 140, 0, 0.55, 'sawtooth', 0.09); tone(52, 150, 0, 0.55, 'square', 0.04); noise(0, 0.55, 400, 0.12, true); break;
      case 'splash': noise(0, 0.6, 2600, 0.13, true); break;
      case 'zap': tone(1500, 300, 0, 0.12, 'square', 0.04); break;
      default: break;
    }
  } catch { /* audio is optional */ }
}
