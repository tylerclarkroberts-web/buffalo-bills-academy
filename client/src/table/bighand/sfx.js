// Synthesized cutscene noises. They follow the table's music switch, volume and theme mute, and stay silent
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
      case 'drop': tone(1900, 120, 0, 1.0, 'sawtooth', 0.045); noise(0, 1.0, 1500, 0.14, true); break;
      case 'boom': tone(130, 28, 0, 0.7, 'sine', 0.28); noise(0, 0.6, 500, 0.3); break;
      case 'bass': tone(90, 30, 0, 1.3, 'sine', 0.3); tone(180, 45, 0, 0.5, 'square', 0.05); break;
      case 'rumble': noise(0, 1.8, 180, 0.34); tone(46, 30, 0, 1.6, 'triangle', 0.16); break;
      case 'clang': for (const f of [412, 1093, 1757, 2690]) tone(f, f * 0.98, 0, 0.55, 'square', 0.035); noise(0, 0.12, 6000, 0.22); break;
      case 'creak': tone(220, 340, 0, 0.35, 'sawtooth', 0.03); tone(330, 180, 0.3, 0.3, 'sawtooth', 0.025); break;
      case 'organ': organ([392, 523, 659, 784, 659, 784], 0.13, 0.2); break;
      case 'fanfare': organ([523, 523, 523, 698], 0.14, 0.24, 0.05); organ([880, 1046], 0.28, 0.5, 0.03); break;
      case 'choir': for (const f of [147, 220, 294, 349]) for (const d of [0.996, 1.004]) tone(f * d, f * d * 1.003, 0, 2.2, 'sawtooth', 0.016); break;
      case 'theremin': tone(420, 880, 0, 0.6, 'sine', 0.07); tone(880, 520, 0.6, 0.7, 'sine', 0.07); break;
      case 'boing': tone(180, 620, 0, 0.14, 'sine', 0.14); tone(620, 240, 0.14, 0.22, 'sine', 0.1); break;
      case 'squish': noise(0, 0.1, 700, 0.18); tone(240, 90, 0, 0.14, 'sine', 0.13); break;
      case 'womp': tone(233, 220, 0, 0.22, 'sawtooth', 0.05); tone(196, 110, 0.24, 0.5, 'sawtooth', 0.06); break;
      case 'horn': for (const f of [370, 466, 554]) { tone(f, f, 0, 0.18, 'sawtooth', 0.03); tone(f, f, 0.24, 0.5, 'sawtooth', 0.03); } break;
      case 'whoosh': noise(0, 0.55, 1800, 0.14, true); tone(200, 900, 0, 0.5, 'sine', 0.04); break;
      case 'firework': tone(500, 1600, 0, 0.25, 'sine', 0.04); noise(0.26, 0.45, 5200, 0.13); break;
      case 'charge': tone(90, 1400, 0, 1.6, 'sawtooth', 0.04); tone(92, 1420, 0, 1.6, 'square', 0.02); break;
      case 'laser': tone(2400, 180, 0, 0.9, 'sawtooth', 0.07); noise(0, 0.9, 4200, 0.12); break;
      case 'alarm': for (let i = 0; i < 3; i++) tone(880, 660, i * 0.2, 0.16, 'square', 0.035); break;
      case 'scratch': noise(0, 0.18, 3000, 0.2, true); tone(900, 140, 0, 0.3, 'sawtooth', 0.05); break;
      case 'beep': tone(1000, 1000, 0, 0.18, 'square', 0.045); break;
      case 'rev': tone(48, 140, 0, 0.55, 'sawtooth', 0.09); tone(52, 150, 0, 0.55, 'square', 0.04); noise(0, 0.55, 400, 0.12, true); break;
      case 'zap': tone(1500, 300, 0, 0.12, 'square', 0.04); break;
      // big-pot fold shows
      case 'accordion': [262, 330, 392, 330, 294, 349, 440, 349].forEach((n, i) => { tone(n, n, i * 0.16, 0.15, 'sawtooth', 0.03); tone(n * 1.006, n * 1.006, i * 0.16, 0.15, 'square', 0.015); }); break;
      case 'bugle': [392, 523, 659, 523, 659, 784].forEach((n, i) => tone(n, n, i * 0.13, 0.12, 'sawtooth', 0.04)); break;
      case 'warhorn': tone(98, 92, 0, 1.4, 'sawtooth', 0.07); tone(147, 139, 0, 1.4, 'sawtooth', 0.04); tone(196, 185, 0.1, 1.3, 'square', 0.015); break;
      case 'step': noise(0, 0.07, 500, 0.12); tone(120, 60, 0, 0.07, 'sine', 0.08); break;
      case 'gallop': noise(0, 0.06, 700, 0.14); tone(150, 70, 0, 0.06, 'sine', 0.09); noise(0.1, 0.05, 700, 0.1); break;
      case 'doors': noise(0, 0.25, 900, 0.16, true); tone(180, 260, 0, 0.3, 'sawtooth', 0.03); noise(0.32, 0.18, 900, 0.12); tone(250, 170, 0.32, 0.25, 'sawtooth', 0.025); break;
      case 'neigh': tone(900, 1300, 0, 0.18, 'sawtooth', 0.05); tone(1300, 600, 0.18, 0.45, 'sawtooth', 0.05); tone(650, 300, 0.5, 0.3, 'square', 0.02); break;
      case 'piano': [523, 659, 784, 659, 880, 784, 659, 523, 587, 494, 392].forEach((n, i) => { tone(n, n, i * 0.11, 0.1, 'triangle', 0.06); if (i % 2 === 0) tone(n / 2, n / 2, i * 0.11, 0.1, 'square', 0.015); }); break;
      // newer big-pot fold shows
      case 'noir': [220, 262, 311, 294, 262, 233].forEach((n, i) => tone(n, n * 0.995, i * 0.32, 0.5, 'triangle', 0.05)); tone(55, 52, 0, 2.0, 'sine', 0.12); break;
      case 'bonk': tone(520, 140, 0, 0.22, 'triangle', 0.22); tone(1040, 300, 0, 0.12, 'sine', 0.08); noise(0, 0.08, 2500, 0.18); break;
      case 'tweet': tone(2400, 3200, 0, 0.06, 'sine', 0.035); tone(3100, 2300, 0.07, 0.07, 'sine', 0.03); break;
      case 'zip': noise(0, 0.35, 5000, 0.1, true); tone(1800, 600, 0, 0.3, 'sine', 0.03); break;
      case 'drone': tone(48, 44, 0, 4.5, 'sawtooth', 0.05); tone(72, 70, 0, 4.5, 'sine', 0.06); tone(48.7, 45, 0, 4.5, 'sawtooth', 0.04); break;
      case 'breath': noise(0, 1.1, 600, 0.16, true); tone(140, 110, 0, 1.1, 'sine', 0.03); break;
      case 'ding': tone(1320, 1300, 0, 1.2, 'sine', 0.08); tone(2640, 2600, 0, 0.6, 'sine', 0.03); break;
      case 'chips': for (let i = 0; i < 14; i++) { noise(i * 0.07, 0.08, 4000, 0.12); tone(1800 + (i % 4) * 300, 900, i * 0.07, 0.06, 'triangle', 0.04); } break;
      case 'silence': break;
      case 'sting': for (const f of [1800, 1910, 2400, 2550, 3100]) tone(f, f * 0.92, 0, 1.1, 'sawtooth', 0.05); noise(0, 0.5, 6000, 0.25); tone(60, 30, 0, 0.9, 'sine', 0.3); break;
      case 'slide': for (let i = 0; i < 6; i++) tone(1400 + i * 80, 800, i * 0.05, 0.05, 'triangle', 0.04); break;
      case 'cough': noise(0, 0.16, 1200, 0.2); tone(220, 120, 0, 0.16, 'sawtooth', 0.06); break;
      case 'pop': tone(300, 1200, 0, 0.1, 'sine', 0.16); noise(0.02, 0.12, 3000, 0.16); break;
      case 'shriek': tone(1400, 2600, 0, 0.18, 'square', 0.04); tone(2600, 1500, 0.18, 0.3, 'square', 0.04); break;
      case 'static': noise(0, 0.35, 7000, 0.14, true); break;
      case 'chomp': noise(0, 0.12, 1500, 0.3); tone(160, 50, 0, 0.25, 'triangle', 0.25); noise(0.16, 0.1, 1500, 0.25); tone(140, 45, 0.16, 0.22, 'triangle', 0.2); break;
      case 'gulp': tone(400, 120, 0, 0.3, 'sine', 0.14); tone(120, 300, 0.3, 0.2, 'sine', 0.1); break;
      case 'organSwell':
        // Original procedural swelling pipe-organ chord (D minor / cosmic suspension)
        for (const [f, g] of [[73.42, 0.08], [146.83, 0.09], [220.0, 0.06], [293.66, 0.05], [349.23, 0.04]]) {
          tone(f, f * 1.003, 0, 2.3, 'sawtooth', g);
          tone(f * 0.997, f, 0.15, 2.15, 'triangle', g * 0.7);
        }
        break;
      case 'organChord':
        // Final dramatic low organ cadence on "FOLDED."
        for (const [f, g] of [[55.0, 0.11], [110.0, 0.1], [164.81, 0.07], [220.0, 0.06], [261.63, 0.05]]) {
          tone(f, f * 0.996, 0, 1.8, 'sawtooth', g);
          tone(f * 2, f * 1.99, 0.05, 1.6, 'triangle', g * 0.5);
        }
        break;
      case 'thud':
        tone(115, 42, 0, 0.22, 'sine', 0.28);
        noise(0, 0.14, 480, 0.22);
        break;
      case 'bookDrop':
        noise(0, 0.12, 1100, 0.2);
        tone(180, 70, 0, 0.18, 'triangle', 0.18);
        tone(1650, 1280, 0.14, 0.16, 'sine', 0.07);
        break;
      case 'cardSlide':
        noise(0, 0.26, 2600, 0.11, true);
        break;
      case 'scream': tone(300, 620, 0, 0.5, 'sawtooth', 0.05); tone(620, 540, 0.5, 1.2, 'sawtooth', 0.05); tone(310, 270, 0.5, 1.2, 'square', 0.02); break;
      default: break;
    }
  } catch { /* audio is optional */ }
}
