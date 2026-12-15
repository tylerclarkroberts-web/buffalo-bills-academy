// Hoedown toolkit: what every mini game shares. Seeded randomness (everyone gets the same course), particles, pops,
// screen shake, low-poly cowpokes, Barn sprites, little synthesized sounds and phone buzzes.
import { looks, shade } from '../avatar/genbust.js';
import { drawRider } from './retro/sprites.js';
import { bugFrame, planOf, colourOf } from './p5/bug.js';
import { paintedBug } from './p5/art.js';
import { P5, shout } from './p5/style.js';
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
      const fill = /^rgba?\(/.test(p.c) || [PAL.sand, PAL.sand2, PAL.ink].includes(p.c) ? P5.paper : p.c;
      shout(ctx, p.text, p.x, p.y, fs, { fill: red ? P5.paper : fill, shadow: red ? P5.ink : P5.red, stroke: P5.ink, align: 'center', rot: -0.08 * (1 - Math.min(1, k * 4)) - 0.04 });
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (this.flashT > 0) { ctx.globalAlpha = this.flashT / 0.12 * 0.5; ctx.fillStyle = this.flashC; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  }
}

export { headSprite } from './retro/sprites.js';

// ------------------------------------------------------------------ bugs
const bugCache = new Map();
/** The bug's real Barn sprite (species + evolution look) as a canvas, or null. Head points up. */
export function bugSprite(bug) {
  if (!bug?.sp) return null;
  const key = `${bug.sp}|${bug.style?.evo || 0}|${bug.style?.botched || 0}|${bug.style?.variety || ''}`;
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
  tap: () => { tone(588, 0.06, 'triangle', 0.09, 162); tone(880, 0.1, 'sine', 0.05, 0, 0.035); },
  // Pizzicato bass and a bright plucked answer. Short enough for a single turn.
  yourTurn: () => {
    [147, 220, 294].forEach((f, i) => tone(f, 0.23, 'triangle', 0.09, -4, i * 0.2));
    [587, 740, 880, 1175].forEach((f, i) => {
      tone(f, i === 3 ? 0.4 : 0.2, 'triangle', 0.07, -5, i * 0.1 + 0.08);
      tone(f * 2, 0.09, 'sine', 0.025, -9, i * 0.1 + 0.08);
    });
  },
  hop: (left) => {
    const f = [988, 880, 740, 659, 587, 494, 440][left % 7];
    tone(f * 0.8, 0.14, 'triangle', 0.1, f * 0.35);
    tone(f / 2, 0.11, 'sine', 0.045, -30, 0.065);
  },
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
/** Button travel follows the press. Keep L and R legible on short screens. */
export function pad(ctx, x, y, w, h, { color = PAL.clay, label = '', sub = '', press = 0, dim = false } = {}) {
  ctx.save();
  const top = y + press * 5, light = !dim && color === PAL.cream;
  const face = ctx.createLinearGradient(0, top, 0, top + h);
  face.addColorStop(0, dim ? '#777c9d' : light ? '#fffef8' : '#ff947c');
  face.addColorStop(.4, dim ? '#505379' : light ? '#ffeebe' : '#d82a21');
  face.addColorStop(1, dim ? '#32375f' : light ? '#f4b145' : '#a62232');
  ctx.fillStyle = '#151637'; roundRect(ctx, x, y + 6, w, h, 15); ctx.fill();
  roundRect(ctx, x, top, w, h, 15); ctx.fillStyle = face; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#201b46'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = Math.round(h * .42) + 'px Anton, Impact, sans-serif';
  const center = x + w / 2, baseline = top + h * (sub ? .37 : .5);
  ctx.fillStyle = light ? '#e3a33c' : '#341944'; ctx.fillText(label, center, baseline + 2);
  ctx.fillStyle = light ? '#201b46' : PAL.cream; ctx.fillText(label, center, baseline);
  ctx.font = '700 ' + Math.max(10, Math.round(h * .13)) + 'px Inter, sans-serif';
  if (sub) ctx.fillText(sub, center, top + h * .76, w - 12);
  ctx.restore();
}

/** Both the tag and its text must fit, including for long player and bug names. */
export function plate(ctx, x, y, text, { size = 11, bg = P5.ink, fg = P5.paper, align = 'center', font = 'Inter', weight = 800 } = {}) {
  ctx.save();
  ctx.font = weight + ' ' + size + 'px ' + font + ', sans-serif';
  const line = font === 'Inter' ? String(text).toUpperCase() : String(text);
  const max = ctx.canvas.width / ctx.getTransform().a - 10;
  const w = Math.min(max, ctx.measureText(line).width + size * 1.4), h = size * 1.85;
  const l = clamp(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, 5, max + 5 - w);
  roundRect(ctx, l, y - h / 2, w, h, h * .4);
  ctx.fillStyle = bg === P5.ink ? '#201b46' : bg; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#171431'; ctx.stroke();
  ctx.fillStyle = [PAL.cream, PAL.gold, PAL.teal, '#ff6fae'].includes(bg) ? '#201b46' : fg;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(line, l + w / 2, y + .5, w - size);
  ctx.restore();
}

export function meter(ctx, x, y, w, h, k, { color = PAL.gold, label = '', track = '#313163' } = {}) {
  ctx.save(); k = clamp(k, 0, 1);
  ctx.fillStyle = '#151637'; roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
  ctx.fillStyle = track; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * k, h);
  ctx.fillStyle = '#ffffff66'; ctx.fillRect(x, y, w * k, h * .35);
  ctx.fillStyle = '#17163491'; for (let i = 1; i < 10; i++) ctx.fillRect(x + w * i / 10, y, 1, h);
  if (label) {
    ctx.font = '700 10px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = '#151637'; ctx.strokeText(label.toUpperCase(), x, y - 4, w);
    ctx.fillStyle = P5.paper; ctx.fillText(label.toUpperCase(), x, y - 4, w);
  }
  ctx.restore();
}

/** A saguaro, base at (x, y). */
export function cactus(ctx, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, size / 100);
  for (const [l, t, w, h] of [[-42,-71,15,36],[26,-85,15,36],[-42,-43,38,14],[7,-57,34,14],[-13,-100,26,100]]) {
    ctx.fillStyle = '#124c44'; ctx.fillRect(l, t, w, h);
    ctx.fillStyle = '#37a75d'; ctx.fillRect(l, t, w * .65, h);
    ctx.fillStyle = '#b7db51'; ctx.fillRect(l, t, w * .3, h);
  }
  ctx.restore();
}
export { looks, shade };

/** The old game coordinates measure from feet to shoulders. Keep those anchors
 * for props and effects, and use the same three stride frames as the overhead games. */
export function cowpoke(ctx, head, x, y, s, color = PAL.clay, { arm = 1.2, legs = 0, lean = 0, flip = false, gun = false, bob = 0, shadow = true } = {}) {
  if (shadow) softShadow(ctx, x, y + 2, s * 0.28, s * 0.05, 0.38);
  ctx.save(); ctx.translate(x, y + bob); if (flip) ctx.scale(-1, 1); ctx.rotate(lean);
  const mode = arm > 2 ? 'hop' : arm <= 0.5 ? 'reach' : null;
  drawRider(ctx, head, color, s * 1.38, legs, mode);
  if (gun) {
    const u = s / 100;
    ctx.translate((mode === 'reach' ? 49 : 33) * u, (mode === 'reach' ? -56 : -26) * u);
    ctx.rotate(arm);
    ctx.fillStyle = P5.ink; ctx.fillRect(0, -3 * u, 20 * u, 6 * u);
    ctx.fillStyle = '#9aa0aa'; ctx.fillRect(0, -3 * u, 20 * u, 1.6 * u);
    ctx.fillStyle = P5.red; roundRect(ctx, -3 * u, -4.5 * u, 9 * u, 9 * u, 2 * u); ctx.fill();
  }
  ctx.restore();
}

/** Calhoun's pixel portrait (public art), loaded once. */
const imgs = {};
export function img(src) { if (!imgs[src]) { const i = new Image(); i.src = src; imgs[src] = i; } return imgs[src]; }
export const ready = (i) => i && i.complete && i.naturalWidth > 0;
