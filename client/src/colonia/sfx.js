// Colonia's few sounds, synthesized. One switch in the game menu; remembered.
const KEY = 'bba.coloniaSound';
let ctx = null;
export const soundOn = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setSound = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ } };
function tone(f0, f1, dur, type = 'triangle', vol = 0.1, at = 0) {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx ||= new AC(); if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
/** The sound of one game event (the same events the board acts out). */
export function play(e) {
  if (!soundOn()) return;
  try {
    if (e.k === 'move') tone(520, 380, 0.06, 'triangle', 0.05);
    else if (e.k === 'attack') { tone(180, 60, 0.14, 'sawtooth', 0.12, 0.15); if (e.killed || e.died) tone(300, 40, 0.35, 'square', 0.07, 0.28); }
    else if (e.k === 'capture') [392, 523, 659].forEach((f, i) => tone(f, f, 0.16, 'square', 0.07, i * 0.11));
    else if (e.k === 'train') tone(260, 520, 0.14, 'square', 0.06);
    else if (e.k === 'gather' || e.k === 'build' || e.k === 'road') tone(660, 990, 0.09, 'sine', 0.1);
    else if (e.k === 'pick' || e.k === 'ruin') [659, 880, 1175].forEach((f, i) => tone(f, f, 0.12, 'sine', 0.08, i * 0.07));
  } catch { /* no sound is fine */ }
}
