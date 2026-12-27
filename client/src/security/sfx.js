// Back Room sounds, all synthesized. Silent until the browser has let audio start (a tap or a key).
let ctx = null;
function audio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx.state === 'running' ? ctx : null;
  } catch { return null; }
}
function tone(freq, { type = 'sine', gain = 0.15, at = 0, len = 0.15, to = null } = {}) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + len);
}
export const click = () => tone(1400, { type: 'square', gain: 0.04, len: 0.04 });
export const buzz = () => tone(110, { type: 'sawtooth', gain: 0.12, len: 0.35 });
export const clunk = () => { tone(180, { type: 'square', gain: 0.12, len: 0.12, to: 60 }); tone(90, { gain: 0.3, at: 0.08, len: 0.3, to: 40 }); };
export const thud = (at = 0) => { tone(95, { gain: 0.5, at, len: 0.55, to: 30 }); tone(320, { type: 'square', gain: 0.07, at, len: 0.06 }); };
export const steps = (n = 6, gap = 0.32) => { for (let i = 0; i < n; i++) tone(i % 2 ? 70 : 85, { gain: 0.3, at: i * gap, len: 0.14, to: 35 }); };
export const intercom = () => { for (let i = 0; i < 9; i++) tone(500 + ((i * 373) % 900), { type: 'sawtooth', gain: 0.025, at: i * 0.05, len: 0.045 }); };
export const chime = () => [523, 659, 784].forEach((f, i) => tone(f, { gain: 0.1, at: i * 0.12, len: 0.5 }));

/** The fluorescent tube. Returns a stop function. */
export function hum() {
  const a = audio();
  if (!a) return null;
  const g = a.createGain(); g.gain.value = 0.012; g.connect(a.destination);
  const oscillators = [120, 241].map((f) => { const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); o.start(); return o; });
  return () => { for (const o of oscillators) o.stop(); g.disconnect(); };
}
