// Hoedown toolkit: what every mini game shares. Seeded randomness (everyone gets the same course), particles, pops,
// screen shake, the player's own head (photo or generated bust) under a cowboy hat, their bug's real sprite, little
// synthesized sounds and phone buzzes. Pure canvas 2D, no files.
import { looks, shade } from '../avatar/genbust.js';
import { animeHead } from './p5/anime.js';
import { bugFrame, planOf, colourOf } from './p5/bug.js';
import { paintedBug } from './p5/art.js';
import { backdrop, P5, shout } from './p5/style.js';
import { spriteCanvas } from '../barn/sprite.js';
import { BY_ID } from '../../../server/engine/creatures.js';

export const TAU = Math.PI * 2;
/** shade() for any colour: 6-digit hex is lightened/darkened, anything else comes back as it was. */
export const tint = (c, f) => (/^#[0-9a-f]{6}$/i.test(c) ? shade(c, f) : c);
// THE GFR Party house palette (see p5/style.js for what each colour is for). Names kept so every game picks it up.
export const PAL = { ink: '#0b0b0d', paper: '#efe9de', sand: '#2a0f12', sand2: '#1a090b', clay: '#e5161d', clay2: '#a90d13', sage: '#26262c', teal: '#17d6e6', gold: '#ffd21f', gold2: '#c99a00', dusk: '#2a0b0e', night: '#0b0b0d', sky: '#e5161d', cream: '#ffffff', red: '#e5161d', green: '#36e08a', blue: '#22a6ff' };
export const SEAT_COLORS = ['#e5161d', '#22a6ff', '#ff9f1c', '#36e08a'];

export function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), back: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }, elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1) };

/** A star path centred at (x, y). */
export function star(ctx, x, y, R, r, n = 5) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
/** A heart path centred at (x, y), `s` wide. */
export function heart(ctx, x, y, s) { const k = s / 2; ctx.beginPath(); ctx.moveTo(x, y + k * 0.9); ctx.bezierCurveTo(x - k * 1.6, y - k * 0.1, x - k * 0.7, y - k * 1.3, x, y - k * 0.45); ctx.bezierCurveTo(x + k * 0.7, y - k * 1.3, x + k * 1.6, y - k * 0.1, x, y + k * 0.9); ctx.closePath(); }
export function roundRect(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ------------------------------------------------------------------ juice
/** Particles, floating text, shake and flashes for one game. Call update(dt) and draw(ctx) every frame. */
export class Juice {
  constructor() { this.parts = []; this.pops = []; this.shakeT = 0; this.shakeA = 0; this.flashT = 0; this.flashC = '#fff'; this.rings = []; }
  burst(x, y, { n = 14, colors = [P5.red, P5.paper, P5.ink], speed = 220, life = 0.7, size = 5, gravity = 500, spread = TAU, angle = -Math.PI / 2, shape = 'sq' } = {}) {
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread, s = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: size * (0.6 + Math.random() * 0.8), c: colors[i % colors.length], g: gravity, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, shape });
    }
  }
  dust(x, y, n = 6) { this.burst(x, y, { n, colors: ['rgba(255,255,255,.85)', 'rgba(11,11,13,.8)'], speed: 70, life: 0.5, size: 7, gravity: -30, shape: 'ci' }); }
  ring(x, y, c = PAL.cream, r = 40) { this.rings.push({ x, y, c, r, t: 0 }); }
  pop(x, y, text, { c = PAL.cream, size = 26, life = 0.9, stroke = PAL.ink } = {}) { this.pops.push({ x, y, text, c, size, life, max: life, stroke }); }
  shake(a = 8, t = 0.25) { this.shakeA = Math.max(this.shakeA, a); this.shakeT = Math.max(this.shakeT, t); }
  flash(c = '#fff', t = 0.12) { this.flashC = c; this.flashT = t; }
  update(dt) {
    for (const p of this.parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const p of this.pops) { p.life -= dt; p.y -= 40 * dt; }
    this.pops = this.pops.filter((p) => p.life > 0);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 0.45);
    this.shakeT = Math.max(0, this.shakeT - dt); if (!this.shakeT) this.shakeA = 0;
    this.flashT = Math.max(0, this.flashT - dt);
  }
  /** Wrap the world draw: applies shake. */
  begin(ctx) { ctx.save(); if (this.shakeT > 0) { const a = this.shakeA * (this.shakeT / 0.25); ctx.translate((Math.random() - 0.5) * a * 2, (Math.random() - 0.5) * a * 2); } }
  end(ctx, w, h) {
    for (const r of this.rings) { const k = r.t / 0.45, rr = r.r * (0.4 + k); ctx.globalAlpha = 1 - k * 0.8; ctx.strokeStyle = P5.ink; ctx.lineWidth = 7 * (1 - k) + 2; ctx.beginPath(); ctx.arc(r.x, r.y, rr, 0, TAU); ctx.stroke(); ctx.strokeStyle = r.c; ctx.lineWidth = 4 * (1 - k) + 1; ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6); ctx.fillStyle = p.c;
      if (p.shape === 'ci') { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.4 - p.life / p.max), 0, TAU); ctx.fill(); }
      else if (p.shape === 'glow') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = p.size * 2.2, g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.restore(); }
      else if (p.shape === 'star') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); star(ctx, 0, 0, p.size, p.size * 0.45, 5); ctx.fill(); ctx.strokeStyle = P5.ink; ctx.lineWidth = Math.max(1, p.size * 0.16); ctx.stroke(); ctx.restore(); }
      else if (p.shape === 'heart') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.2); heart(ctx, 0, 0, p.size); ctx.fill(); ctx.restore(); }
      else if (p.shape === 'drop') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx) - Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, 0, p.size * 0.45, p.size, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); const z = p.size; ctx.beginPath(); ctx.moveTo(-z * 0.7, -z * 0.4); ctx.lineTo(z * 0.8, -z * 0.15); ctx.lineTo(-z * 0.2, z * 0.6); ctx.closePath(); ctx.fill(); if (p.c !== P5.ink) { ctx.strokeStyle = P5.ink; ctx.lineWidth = Math.max(1, z * 0.18); ctx.stroke(); } ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of this.pops) {
      // kinetic type: italic Anton, ink outline, a hard red (or ink) offset shadow, slight tilt that settles
      const k = 1 - p.life / p.max, s = k < 0.15 ? ease.back(k / 0.15) : 1;
      ctx.globalAlpha = p.life < 0.25 ? p.life / 0.25 : 1;
      const fs = Math.round(p.size * s * 1.08), red = p.c === P5.red || p.c === PAL.clay || p.c === PAL.red;
      const fill = /^rgba?\(/.test(p.c) ? P5.paper : p.c;
      shout(ctx, p.text, p.x, p.y, fs, { fill: red ? P5.paper : fill, shadow: red ? P5.ink : P5.red, stroke: P5.ink, align: 'center', rot: -0.08 * (1 - Math.min(1, k * 4)) - 0.04 });
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (this.flashT > 0) { ctx.globalAlpha = this.flashT / 0.12 * 0.5; ctx.fillStyle = this.flashC; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  }
}

// ------------------------------------------------------------------ heads and hats
/** The player's head as a canvas: their anime character (see p5/anime.js). */
export function headSprite(person, onReady) { // eslint-disable-line no-unused-vars
  // Everyone is drawn as their anime character (traits from their own avatar); photos are never painted into games.
  return animeHead(person);
}
export function drawHat(ctx, x, y, w, color = '#6b4426', band = '#1d130c') {
  const dark = shade(color, -0.28), lite = shade(color, 0.18);
  ctx.save(); ctx.translate(x, y);
  // brim
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.56, w * 0.12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-w * 0.56, -w * 0.02); ctx.quadraticCurveTo(-w * 0.5, w * 0.1, 0, w * 0.08); ctx.quadraticCurveTo(w * 0.5, w * 0.1, w * 0.56, -w * 0.02); ctx.quadraticCurveTo(w * 0.62, -w * 0.12, w * 0.5, -w * 0.08); ctx.quadraticCurveTo(0, w * 0.02, -w * 0.5, -w * 0.08); ctx.quadraticCurveTo(-w * 0.62, -w * 0.12, -w * 0.56, -w * 0.02); ctx.fill();
  // crown
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-w * 0.27, -w * 0.02); ctx.quadraticCurveTo(-w * 0.31, -w * 0.3, -w * 0.18, -w * 0.38); ctx.quadraticCurveTo(0, -w * 0.3, w * 0.18, -w * 0.38); ctx.quadraticCurveTo(w * 0.31, -w * 0.3, w * 0.27, -w * 0.02); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lite; ctx.beginPath(); ctx.moveTo(-w * 0.2, -w * 0.06); ctx.quadraticCurveTo(-w * 0.24, -w * 0.28, -w * 0.15, -w * 0.34); ctx.lineTo(-w * 0.1, -w * 0.08); ctx.fill();
  ctx.fillStyle = band; ctx.fillRect(-w * 0.27, -w * 0.1, w * 0.54, w * 0.07);
  ctx.restore();
}

// ------------------------------------------------------------------ bugs
const bugCache = new Map();
/** The bug's real Barn sprite (species + evolution look) as a canvas, or null. Head points up. */
export function bugSprite(bug) {
  if (!bug?.sp) return null;
  const key = `${bug.sp}|${bug.style?.evo || 0}|${bug.style?.botched ? 1 : 0}|${bug.style?.variety || ''}`;
  if (bugCache.has(key)) return bugCache.get(key);
  let c = null; try { const kind = BY_ID[bug.sp]; if (kind && bug.sp !== 'steeze') c = spriteCanvas(kind, bug.style || null, undefined, 2); } catch { c = null; }
  bugCache.set(key, c);
  return c;
}
/** Draw a bug centred at (x, y), `size` px long, pointing `angle` (0 = right). Falls back to a simple beetle. */
export function drawBug(ctx, bug, x, y, size, angle = 0, { t = 0, squash = 0 } = {}) {
  // The house-style vector bug: the species' body plan and its sprite's colour, inked.
  const plan = planOf(bug?.sp), col = colourOf(bug, bugSprite(bug));
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
  const wob = Math.sin(t * 22) * 0.04;
  ctx.scale(1 + wob - squash * 0.2, 1 - wob + squash * 0.2);
  // The painted species art when it has loaded (legs and feelers included, so it draws a little bigger), else the
  // inked vector plan.
  const pb = paintedBug(plan, col, size * 1.3);
  if (pb) { const S = size * 1.3; ctx.rotate(Math.sin(t * 30) * 0.05); ctx.drawImage(pb, -S / 2, -S / 2, S, S); ctx.restore(); return; }
  const f = bugFrame(plan, col, size * 0.92, t), k = (size * 0.92) / (Math.max(8, Math.round((size * 0.92) / 6) * 6));
  ctx.drawImage(f.c, (-f.s / 2) * k, (-f.s / 2) * k, f.s * k, f.s * k);
  ctx.restore();
}

// ------------------------------------------------------------------ sound and buzz
let ac = null;
const MUTE = 'hoedown.mute';
export const muted = () => { try { return localStorage.getItem(MUTE) === '1'; } catch { return false; } };
export const setMuted = (v) => { try { localStorage.setItem(MUTE, v ? '1' : '0'); } catch { /* private mode */ } };
/** Hush while drawing thumbnails and replays nobody asked to hear. */
export const hush = { on: false };
function audio() { if (hush.on || muted()) return null; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch { return null; } }
function tone(f, dur = 0.1, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  const c = audio(); if (!c) return;
  const t0 = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur = 0.2, f = 1200, type = 'bandpass', vol = 0.2, delay = 0) {
  const c = audio(); if (!c) return;
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; g.gain.value = vol;
  s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(c.currentTime + delay);
}
export const sfx = {
  tap: () => tone(660, 0.05, 'square', 0.04),
  tick: () => tone(1200, 0.03, 'square', 0.03),
  coin: () => { tone(988, 0.07, 'square', 0.05); tone(1319, 0.18, 'square', 0.05, 0, 0.07); },
  bad: () => tone(220, 0.25, 'sawtooth', 0.06, -120),
  bang: () => { noise(0.35, 700, 'lowpass', 0.55); tone(90, 0.2, 'sine', 0.2, -50); },
  thud: () => { noise(0.12, 300, 'lowpass', 0.4); tone(110, 0.12, 'sine', 0.15, -40); },
  whoosh: () => noise(0.22, 1600, 'bandpass', 0.18),
  glass: () => { noise(0.25, 4000, 'highpass', 0.25); tone(2400, 0.08, 'triangle', 0.04); tone(3100, 0.12, 'triangle', 0.03, 0, 0.04); },
  jump: () => tone(380, 0.16, 'square', 0.05, 380),
  step: () => tone(520 + Math.random() * 80, 0.04, 'triangle', 0.05),
  count: (n) => tone(n ? 523 : 1046, n ? 0.12 : 0.35, 'square', 0.06),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'square', 0.05, 0, i * 0.09)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.06, 0, i * 0.13)),
  fanfare: () => { [523, 523, 523, 698, 880, 784, 1047].forEach((f, i) => tone(f, i === 6 ? 0.6 : 0.14, 'square', 0.05, 0, [0, 0.12, 0.24, 0.36, 0.6, 0.78, 0.96][i])); },
  drum: () => { for (let i = 0; i < 14; i++) noise(0.05, 500, 'lowpass', 0.25, i * 0.06); },
  chirp: () => { tone(4200, 0.04, 'sine', 0.03); tone(4600, 0.04, 'sine', 0.03, 0, 0.07); tone(4200, 0.04, 'sine', 0.03, 0, 0.14); },
  dice: () => { for (let i = 0; i < 6; i++) noise(0.04, 2200, 'bandpass', 0.15, i * 0.05); },
  slurp: () => tone(300, 0.18, 'sine', 0.08, 500),
  sizzle: () => noise(0.5, 3000, 'highpass', 0.12),
  puff: (k = 0) => { noise(0.3, 500 + k * 220, 'bandpass', 0.3); tone([262, 330, 392, 523][k % 4], 0.3, 'triangle', 0.07); },
};
export function buzz(p = 12) { try { if (!hush.on && !muted()) navigator.vibrate?.(p); } catch { /* not on this phone */ } }

/** The device's pixel ratio (capped at 3): offscreen art is painted at this so nothing is upscaled. */
export const DPR = () => Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
/** An offscreen canvas `w`×`h` CSS px at device resolution; `paint(ctx)` draws in CSS px. */
export function offscreen(w, h, paint) {
  const d = DPR(), c = document.createElement('canvas'); c.width = Math.ceil(w * d); c.height = Math.ceil(h * d);
  const x = c.getContext('2d'); x.scale(d, d); paint(x); return c;
}
/** A smooth ridge line (value noise): returns y for x across [0, w]. */
/** A scene backdrop in the house style (red sky, ink rays, halftone sun, ink skyline and ground). */
export function desert(ctx, w, h, { horizon = 0.55, seed = 3, night = false, sunX = 0.72, kind = 'mesa' } = {}) {
  backdrop(ctx, w, h, { horizon, seed, sky: night ? 'ink' : 'red', sunX, kind });
}
export function softShadow(ctx, x, y, rx, ry, a = 0.32) {
  // a hard ink shadow, the way cel art does it
  ctx.save(); ctx.fillStyle = `rgba(0,0,0,${Math.min(0.7, a * 1.6)})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); ctx.restore();
}
/** The finishing pass every game gets: a warm vignette and a whisper of top light. Cached per size. */
const vigCache = new Map();
export function vignette(ctx, w, h, strength = 1) {
  const key = `${w}x${h}|${strength}|${DPR()}`;
  let c = vigCache.get(key);
  if (!c) {
    c = offscreen(w, h, (x) => {
      const g = x.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.42 * strength})`); x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    if (vigCache.size > 8) vigCache.clear();
    vigCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}
/**
 * An on-screen button in the house style: a slanted ink slab with a hard offset shadow, a coloured face, a bold italic
 * label. `press` 0..1 pushes it into its shadow. `dim` greys it out (not your turn to press it).
 */
export function pad(ctx, x, y, w, h, { color = PAL.clay, label = '', sub = '', press = 0, dim = false, r = 20, font = 0.42 } = {}) { // eslint-disable-line no-unused-vars
  const col = dim ? '#3a3a40' : color, sk = h * 0.08, dy = press * 5, o = 6 - press * 5;
  const lightFace = /^#(f|e|d)/i.test(col) && col !== P5.red;
  const fg = lightFace ? P5.ink : P5.paper;
  const path = (ox, oy) => { ctx.beginPath(); ctx.moveTo(x + sk + ox, y + oy); ctx.lineTo(x + w + ox, y + oy + h * 0.04); ctx.lineTo(x + w - sk + ox, y + h + oy); ctx.lineTo(x + ox, y + h - h * 0.04 + oy); ctx.closePath(); };
  ctx.save();
  path(o, o + dy); ctx.fillStyle = P5.ink; ctx.fill();
  path(0, dy); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = P5.ink; ctx.lineJoin = 'miter'; ctx.stroke();
  // a thin paper inner rule and a corner of halftone
  ctx.save(); path(0, dy); ctx.clip();
  ctx.fillStyle = lightFace ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.14)'; for (let yy = y + dy + h * 0.55; yy < y + dy + h; yy += 5) for (let xx = x + w * 0.62 + ((yy / 5) % 2) * 2.5; xx < x + w; xx += 5) { ctx.beginPath(); ctx.arc(xx, yy, 1.1 + (xx - x - w * 0.62) / (w * 0.38) * 0.9, 0, TAU); ctx.fill(); }
  ctx.restore();
  const fs = Math.round(h * font);
  ctx.save(); ctx.translate(x + w / 2, y + dy + h / 2 - (sub ? fs * 0.22 : 0)); ctx.transform(1, 0, -0.16, 1, 0, 0);
  ctx.font = `${fs}px Anton, Impact, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (!lightFace) { ctx.fillStyle = P5.ink; ctx.fillText(label, 2.5, 2.5); }
  ctx.fillStyle = fg; ctx.fillText(label, 0, 0);
  ctx.restore();
  if (sub) { ctx.font = `800 ${Math.round(h * 0.13)}px Inter, sans-serif`; ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = 0.9; ctx.fillText(sub.toUpperCase(), x + w / 2, y + dy + h / 2 + fs * 0.5); ctx.globalAlpha = 1; }
  ctx.textBaseline = 'alphabetic'; ctx.restore();
}
/** A label in the house style: a slanted ink tag with paper type (or any bg/fg). */
export function plate(ctx, x, y, text, { size = 11, bg = P5.ink, fg = P5.paper, align = 'center', font = 'Inter', weight = 800 } = {}) {
  ctx.save(); const f = font === 'Inter' ? `${weight === 700 ? 800 : weight} ${size}px Inter, sans-serif` : `${weight} ${size}px ${font}, sans-serif`; ctx.font = f;
  const tw = ctx.measureText(text).width, pw = tw + size * 1.4, ph = size * 1.8, sk = ph * 0.22;
  const lx = align === 'center' ? x - pw / 2 : align === 'right' ? x - pw : x;
  const solid = /^rgba\(29,19,12/.test(bg) || /^rgba\(0,0,0/.test(bg) ? P5.ink : bg;
  ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.moveTo(lx + sk + 3, y - ph / 2 + 3); ctx.lineTo(lx + pw + sk + 3, y - ph / 2 + 3); ctx.lineTo(lx + pw - sk + 3, y + ph / 2 + 3); ctx.lineTo(lx - sk + 3, y + ph / 2 + 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = solid; ctx.beginPath(); ctx.moveTo(lx + sk, y - ph / 2); ctx.lineTo(lx + pw + sk, y - ph / 2); ctx.lineTo(lx + pw - sk, y + ph / 2); ctx.lineTo(lx - sk, y + ph / 2); ctx.closePath(); ctx.fill();
  if (solid !== P5.ink) { ctx.strokeStyle = P5.ink; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.fillStyle = solid === P5.paper || solid === '#ffffff' || solid === P5.gold ? P5.ink : fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(font === 'Inter' ? String(text).toUpperCase() : text, lx + pw / 2, y + 0.5); ctx.restore();
}
/** A meter in the house style: an ink track with a paper rim, a slanted coloured fill, hard tick marks. */
export function meter(ctx, x, y, w, h, k, { color = PAL.gold, label = '', track = 'rgba(29,19,12,.35)' } = {}) { // eslint-disable-line no-unused-vars
  ctx.save(); k = clamp(k, 0, 1);
  ctx.fillStyle = P5.ink; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#2a2a30'; ctx.fillRect(x, y, w, h);
  if (k > 0) { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * k + h * 0.5, y); ctx.lineTo(x + w * k - h * 0.2, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.save(); ctx.clip(); ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x, y, w, Math.max(1, h * 0.3)); ctx.restore(); }
  ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 1; i < 10; i++) ctx.fillRect(x + (w * i) / 10, y, 1, h);
  if (label) { ctx.font = `800 ${Math.max(9, Math.round(h * 0.95))}px Inter, sans-serif`; ctx.fillStyle = P5.paper; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.shadowColor = P5.ink; ctx.shadowOffsetX = 1.5; ctx.shadowOffsetY = 1.5; ctx.fillText(String(label).toUpperCase(), x, y - 4); }
  ctx.restore();
}

/** A saguaro, base at (x, y). */
export function cactus(ctx, x, y, s, col = P5.ink) { // eslint-disable-line no-unused-vars
  // an ink saguaro with a red rim light on one side
  ctx.save(); ctx.translate(x, y);
  const shape = () => { ctx.beginPath(); roundRect(ctx, -s * 0.13, -s, s * 0.26, s, s * 0.13); roundRect(ctx, -s * 0.42, -s * 0.7, s * 0.16, s * 0.35, s * 0.08); roundRect(ctx, -s * 0.42, -s * 0.41, s * 0.36, s * 0.14, s * 0.07); roundRect(ctx, s * 0.26, -s * 0.85, s * 0.16, s * 0.35, s * 0.08); roundRect(ctx, s * 0.06, -s * 0.56, s * 0.36, s * 0.14, s * 0.07); };
  ctx.fillStyle = P5.red; ctx.save(); ctx.translate(-Math.max(1.5, s * 0.03), 0); shape(); ctx.fill(); ctx.restore();
  ctx.fillStyle = P5.ink; shape(); ctx.fill();
  ctx.restore();
}
export { looks, shade };

/**
 * A cowpoke in the house style: the player's anime head on an inked, cel-shaded body (jacket in their colour, ink
 * trousers, red neckerchief, hard shadows). (x, y) = feet, s = height.
 * pose: { arm: angle of the gun arm (0 = straight out right), legs: stride phase, lean, flip }.
 */
export function cowpoke(ctx, head, x, y, s, color = PAL.clay, { arm = 1.2, legs = 0, lean = 0, flip = false, gun = false, bob = 0, shadow = true } = {}) {
  if (shadow) softShadow(ctx, x, y + 2, s * 0.24, s * 0.05, 0.38);
  ctx.save(); ctx.translate(x, y + bob); if (flip) ctx.scale(-1, 1); ctx.rotate(lean);
  const u = s / 100, dark = tint(color, -0.38), lw = Math.max(1.2, 2.2 * u), skin = '#f1c7a0';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const inkS = () => { ctx.strokeStyle = P5.ink; ctx.lineWidth = lw; ctx.stroke(); };
  const limb = (x0, y0, w0, h0, fill, shade2) => { ctx.fillStyle = fill; roundRect(ctx, x0, y0, w0, h0, w0 / 2); ctx.fill(); if (shade2) { ctx.save(); roundRect(ctx, x0, y0, w0, h0, w0 / 2); ctx.clip(); ctx.fillStyle = shade2; ctx.fillRect(x0 + w0 * 0.55, y0, w0, h0); ctx.restore(); } roundRect(ctx, x0, y0, w0, h0, w0 / 2); inkS(); };
  // legs: ink trousers, boots with a paper toe glint
  const leg = (ph, sx, back) => {
    const a = Math.sin(ph) * 0.5; ctx.save(); ctx.translate(sx * u, -42 * u); ctx.rotate(a);
    limb(-6 * u, 0, 12 * u, 36 * u, back ? '#141418' : '#22222a', back ? null : '#141418');
    ctx.fillStyle = P5.ink; ctx.beginPath(); roundRect(ctx, -7 * u, 31 * u, 19 * u, 10 * u, 3 * u); ctx.fill();
    ctx.fillStyle = P5.paper; ctx.fillRect(5 * u, 32.5 * u, 4 * u, 1.6 * u);
    ctx.restore();
  };
  leg(legs + Math.PI, 7, true); leg(legs, -7, false);
  // back arm
  ctx.save(); ctx.translate(-12 * u, -76 * u); ctx.rotate(0.35 + Math.sin(legs) * 0.3); limb(-5 * u, 0, 10 * u, 30 * u, dark); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, 31 * u, 4.6 * u, 0, TAU); ctx.fill(); inkS(); ctx.restore();
  // torso: a cropped jacket in their colour with ink lapels, a hard shadow down the right, a belt with a gold buckle
  ctx.fillStyle = color; roundRect(ctx, -17 * u, -82 * u, 34 * u, 44 * u, 8 * u); ctx.fill();
  ctx.save(); roundRect(ctx, -17 * u, -82 * u, 34 * u, 44 * u, 8 * u); ctx.clip(); ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(4 * u, -84 * u); ctx.lineTo(20 * u, -84 * u); ctx.lineTo(20 * u, -36 * u); ctx.lineTo(9 * u, -36 * u); ctx.closePath(); ctx.fill(); ctx.restore();
  roundRect(ctx, -17 * u, -82 * u, 34 * u, 44 * u, 8 * u); inkS();
  ctx.fillStyle = P5.paper; ctx.beginPath(); ctx.moveTo(-6 * u, -82 * u); ctx.lineTo(6 * u, -82 * u); ctx.lineTo(0, -58 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.moveTo(-17 * u, -78 * u); ctx.lineTo(-4 * u, -54 * u); ctx.lineTo(-15 * u, -44 * u); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(17 * u, -78 * u); ctx.lineTo(4 * u, -54 * u); ctx.lineTo(15 * u, -44 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = P5.ink; ctx.fillRect(-17 * u, -46 * u, 34 * u, 6.5 * u);
  ctx.fillStyle = P5.gold; ctx.fillRect(-5 * u, -47 * u, 10 * u, 8.5 * u); ctx.strokeStyle = P5.ink; ctx.lineWidth = 1.2 * u; ctx.strokeRect(-5 * u, -47 * u, 10 * u, 8.5 * u);
  // neckerchief
  ctx.fillStyle = P5.red; ctx.beginPath(); ctx.moveTo(-10 * u, -83 * u); ctx.lineTo(10 * u, -83 * u); ctx.lineTo(0, -66 * u); ctx.closePath(); ctx.fill(); ctx.strokeStyle = P5.ink; ctx.lineWidth = 1.4 * u; ctx.stroke();
  // front (gun) arm
  ctx.save(); ctx.translate(13 * u, -76 * u); ctx.rotate(-arm + Math.PI / 2); limb(-5 * u, 0, 10 * u, 30 * u, color, dark);
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, 32 * u, 5 * u, 0, TAU); ctx.fill(); ctx.strokeStyle = P5.ink; ctx.lineWidth = 1.4 * u; ctx.stroke();
  if (gun) { ctx.fillStyle = P5.ink; ctx.fillRect(-3 * u, 30 * u, 6 * u, 20 * u); ctx.fillStyle = '#9aa0aa'; ctx.fillRect(-3 * u, 30 * u, 1.6 * u, 20 * u); ctx.fillStyle = P5.red; roundRect(ctx, -4.5 * u, 27 * u, 9 * u, 9 * u, 2 * u); ctx.fill(); }
  ctx.restore();
  // head
  if (head) { const hw = 62 * u; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(head, -hw / 2, -80 * u - hw * 1.0, hw, hw * 1.15); }
  ctx.restore();
}

/** Calhoun's pixel portrait (public art), loaded once. */
const imgs = {};
export function img(src) { if (!imgs[src]) { const i = new Image(); i.src = src; imgs[src] = i; } return imgs[src]; }
export const ready = (i) => i && i.complete && i.naturalWidth > 0;
