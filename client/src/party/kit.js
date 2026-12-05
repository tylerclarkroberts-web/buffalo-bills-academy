// Hoedown toolkit: what every mini game shares. Seeded randomness (everyone gets the same course), particles, pops,
// screen shake, the player's own head (photo or generated bust) under a cowboy hat, their bug's real sprite, little
// synthesized sounds and phone buzzes. Pure canvas 2D, no files.
import { headParts, looks, shade } from '../avatar/genbust.js';
import { avatarSrc } from '../avatar/Bust.jsx';
import { spriteCanvas } from '../barn/sprite.js';
import { BY_ID } from '../../../server/engine/creatures.js';

export const TAU = Math.PI * 2;
/** shade() for any colour: 6-digit hex is lightened/darkened, anything else comes back as it was. */
export const tint = (c, f) => (/^#[0-9a-f]{6}$/i.test(c) ? shade(c, f) : c);
export const PAL = { ink: '#1d130c', paper: '#f6ecd9', sand: '#ecd3a4', sand2: '#d9b47a', clay: '#c8553a', clay2: '#9c3b27', sage: '#2f8f83', teal: '#1f6f73', gold: '#f2b84b', gold2: '#c98a1b', dusk: '#40264a', night: '#1a1024', sky: '#f7c77e', cream: '#fff8ea', red: '#e0453a', green: '#57b85a', blue: '#3b82c4' };
export const SEAT_COLORS = ['#e0453a', '#3b82c4', '#f2b84b', '#57b85a'];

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
  burst(x, y, { n = 14, colors = [PAL.gold, PAL.cream, PAL.clay], speed = 220, life = 0.7, size = 5, gravity = 500, spread = TAU, angle = -Math.PI / 2, shape = 'sq' } = {}) {
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread, s = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: size * (0.6 + Math.random() * 0.8), c: colors[i % colors.length], g: gravity, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, shape });
    }
  }
  dust(x, y, n = 6) { this.burst(x, y, { n, colors: ['rgba(236,211,164,.9)', 'rgba(217,180,122,.8)'], speed: 70, life: 0.5, size: 7, gravity: -30, shape: 'ci' }); }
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
    for (const r of this.rings) { const k = r.t / 0.45; ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.4 + k), 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6); ctx.fillStyle = p.c;
      if (p.shape === 'ci') { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.4 - p.life / p.max), 0, TAU); ctx.fill(); }
      else if (p.shape === 'glow') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = p.size * 2.2, g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.restore(); }
      else if (p.shape === 'star') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); star(ctx, 0, 0, p.size, p.size * 0.45, 5); ctx.fill(); ctx.restore(); }
      else if (p.shape === 'heart') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.2); heart(ctx, 0, 0, p.size); ctx.fill(); ctx.restore(); }
      else if (p.shape === 'drop') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx) - Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, 0, p.size * 0.45, p.size, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.18); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of this.pops) {
      const k = 1 - p.life / p.max, s = k < 0.15 ? ease.back(k / 0.15) : 1;
      ctx.globalAlpha = p.life < 0.25 ? p.life / 0.25 : 1;
      const fs = Math.round(p.size * s); ctx.font = `${fs}px Anton, Impact, sans-serif`; ctx.lineJoin = 'round';
      ctx.fillStyle = 'rgba(20,8,2,.35)'; ctx.fillText(p.text, p.x + 1, p.y + fs * 0.12);
      ctx.lineWidth = Math.max(4, fs * 0.2); ctx.strokeStyle = p.stroke; ctx.strokeText(p.text, p.x, p.y);
      const tg = ctx.createLinearGradient(0, p.y - fs / 2, 0, p.y + fs / 2); tg.addColorStop(0, tint(p.c, 0.35)); tg.addColorStop(0.55, p.c); tg.addColorStop(1, tint(p.c, -0.12));
      ctx.fillStyle = tg; ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (this.flashT > 0) { ctx.globalAlpha = this.flashT / 0.12 * 0.5; ctx.fillStyle = this.flashC; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  }
}

// ------------------------------------------------------------------ heads and hats
const headCache = new Map();
/** The player's head as a canvas (128 px), photo or generated, with a cowboy hat. Calls back when a photo loads. */
export function headSprite(person, onReady) {
  const key = `${person?.id}|${person?.avatar?.kind}|${person?.avatar?.v || ''}|${person?.avatar?.seed || ''}|${person?.avatar?.skinTone || ''}|${person?.hatColor || ''}`;
  if (headCache.has(key)) return headCache.get(key);
  const S = 320, c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * 1.15); // sharp at 3× up to ~100 px wide
  const ctx = c.getContext('2d');
  const hat = person?.hatColor || '#6b4426';
  const src = avatarSrc(person?.id, person?.avatar);
  const paint = (img) => {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save(); ctx.translate(0, S * 0.15);
    if (img) { ctx.save(); ctx.beginPath(); ctx.ellipse(S / 2, S * 0.55, S * 0.4, S * 0.46, 0, 0, TAU); ctx.clip(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, S * 0.08, S * 0.06, S * 0.84, S * 0.92);
      // a soft shade under the hat brim and a warm rim on the cheek, so a flat photo sits in the same light as the art
      const sh = ctx.createLinearGradient(0, S * 0.1, 0, S * 0.45); sh.addColorStop(0, 'rgba(40,20,8,.45)'); sh.addColorStop(1, 'rgba(40,20,8,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, S, S);
      ctx.restore(); }
    else drawGenHead(ctx, person?.avatar?.seed || person?.id || 'x', person?.avatar?.skinTone, S);
    ctx.restore();
    drawHat(ctx, S / 2, S * 0.36, S * 0.92, hat);
  };
  paint(null);
  if (src) { const img = new Image(); img.onload = () => { paint(img); onReady?.(); }; img.src = src; }
  headCache.set(key, c);
  return c;
}
function drawGenHead(ctx, seed, skinTone, S) {
  const h = headParts(seed, skinTone), { L, cx, cy } = h;
  ctx.save(); ctx.scale(S / 68, S / 84); ctx.translate(4, 12 - 6);
  const fill = (parts) => { for (const p of parts) { ctx.fillStyle = p.fill; ctx.fill(new Path2D(p.d)); ctx.strokeStyle = p.fill; ctx.lineWidth = 0.3; ctx.stroke(new Path2D(p.d)); } };
  fill(h.ears); fill(h.skin); fill(h.beard); fill(h.hair);
  ctx.fillStyle = '#1b1512';
  ctx.beginPath(); ctx.ellipse(cx - 7, cy, 2, 2.3, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + 7, cy, 2, 2.3, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = shade(L.skin, -0.18); ctx.beginPath(); ctx.moveTo(cx, cy + 1); ctx.lineTo(cx - 2.5, cy + 8); ctx.lineTo(cx + 2, cy + 8); ctx.fill();
  ctx.strokeStyle = shade(L.skin, -0.45); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - 5, cy + 13); ctx.quadraticCurveTo(cx, cy + 15.5, cx + 5, cy + 13); ctx.stroke();
  ctx.restore();
}
/** A cattleman hat: crown with a pinch, a band, a curled brim. (x, y) is where the brim sits on the head. */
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
  const spr = bugSprite(bug);
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
  const wob = Math.sin(t * 22) * 0.04;
  ctx.scale(1 + wob - squash * 0.2, 1 - wob + squash * 0.2);
  if (spr) { ctx.imageSmoothingEnabled = false; ctx.drawImage(spr, -size / 2, -size / 2, size, size); }
  else { ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.ellipse(0, 0, size * 0.28, size * 0.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#5a4430'; ctx.beginPath(); ctx.arc(0, -size * 0.38, size * 0.16, 0, TAU); ctx.fill(); }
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
function ridge(r, w, base, amp, waves = 5) {
  const k = Array.from({ length: waves + 2 }, () => r());
  return (x) => { const t = (x / w) * waves, i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f); const a = k[i] ?? k[0], b = k[i + 1] ?? k[0]; return base - amp * (a + (b - a) * s); };
}

/**
 * A western scene: a graded sky with a glowing sun, three ranges of hills fading into haze, a lit/shaded mesa line,
 * and textured ground with pebbles that cast shadows. Painted once per size at device resolution.
 */
const skyCache = new Map();
export function desert(ctx, w, h, { horizon = 0.55, seed = 3, night = false, sunX = 0.72 } = {}) {
  const key = `${w}x${h}|${horizon}|${seed}|${night}|${sunX}|${DPR()}`;
  let c = skyCache.get(key);
  if (!c) {
    c = offscreen(w, h, (x) => {
      const hy = h * horizon, r = rng(seed);
      const sky = x.createLinearGradient(0, 0, 0, hy);
      if (night) { sky.addColorStop(0, '#0d0718'); sky.addColorStop(0.55, '#2a1740'); sky.addColorStop(1, '#5b3459'); }
      else { sky.addColorStop(0, '#7fb6d6'); sky.addColorStop(0.35, '#cfe0d6'); sky.addColorStop(0.7, '#f8d9a4'); sky.addColorStop(1, '#f3b27a'); }
      x.fillStyle = sky; x.fillRect(0, 0, w, hy + 2);
      // sun (or moon) with a wide soft glow
      const sx = w * sunX, sy = hy * 0.42, sr = Math.min(w, h) * 0.075;
      const glow = x.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 7);
      glow.addColorStop(0, night ? 'rgba(244,236,210,.35)' : 'rgba(255,240,200,.85)'); glow.addColorStop(0.25, night ? 'rgba(200,170,220,.12)' : 'rgba(255,214,150,.35)'); glow.addColorStop(1, 'rgba(255,214,150,0)');
      x.fillStyle = glow; x.fillRect(0, 0, w, hy);
      const disc = x.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, sr * 0.1, sx, sy, sr);
      disc.addColorStop(0, '#fffdf2'); disc.addColorStop(1, night ? '#e9dfc0' : '#ffe9b0');
      x.fillStyle = disc; x.beginPath(); x.arc(sx, sy, sr, 0, TAU); x.fill();
      if (night) { for (let i = 0; i < 90; i++) { const a = 0.3 + r() * 0.7; x.fillStyle = `rgba(255,255,255,${a})`; const z = r() < 0.1 ? 1.6 : 0.9; x.beginPath(); x.arc(r() * w, r() * hy * 0.85, z, 0, TAU); x.fill(); } }
      else {
        // two long cirrus streaks
        x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineCap = 'round';
        for (let i = 0; i < 4; i++) { const cy = hy * (0.12 + r() * 0.3), cx = r() * w; x.lineWidth = 2 + r() * 4; x.beginPath(); x.moveTo(cx - w * 0.25, cy); x.quadraticCurveTo(cx, cy - 6, cx + w * 0.3, cy + 2); x.stroke(); }
      }
      // ranges, far to near: hazier and bluer far away, warmer and darker near
      const ranges = night ? [['#3d2752', 0.2], ['#33203f', 0.13], ['#271731', 0.08]] : [['#c9a5a0', 0.2], ['#c98a6e', 0.13], ['#b8603f', 0.075]];
      ranges.forEach(([col, amp], li) => {
        const y = ridge(r, w, hy + 1, h * amp, 4 + li * 2);
        x.fillStyle = col; x.beginPath(); x.moveTo(0, hy + 2); for (let px = 0; px <= w; px += 3) x.lineTo(px, y(px)); x.lineTo(w, hy + 2); x.closePath(); x.fill();
        // lit edge on the sun side
        x.strokeStyle = night ? 'rgba(255,255,255,.06)' : 'rgba(255,236,200,.35)'; x.lineWidth = 1.2; x.beginPath(); for (let px = 0; px <= w; px += 3) { const yy = y(px); if (px === 0) x.moveTo(px, yy); else x.lineTo(px, yy); } x.stroke();
        // haze over the far ranges
        if (li < 2) { const hz = x.createLinearGradient(0, hy - h * amp, 0, hy); hz.addColorStop(0, 'rgba(255,230,200,0)'); hz.addColorStop(1, night ? 'rgba(90,52,89,.35)' : 'rgba(250,215,170,.45)'); x.fillStyle = hz; x.fillRect(0, hy - h * amp, w, h * amp + 2); }
      });
      // a mesa with a lit face and a shaded face
      const mx = w * (0.15 + r() * 0.2), mw = w * 0.34, mh = h * 0.07;
      x.fillStyle = night ? '#2b1a36' : '#a84a2f'; x.beginPath(); x.moveTo(mx, hy + 1); x.lineTo(mx + mw * 0.12, hy - mh); x.lineTo(mx + mw * 0.82, hy - mh); x.lineTo(mx + mw, hy + 1); x.fill();
      x.fillStyle = night ? '#3a2347' : '#cf6a45'; x.beginPath(); x.moveTo(mx, hy + 1); x.lineTo(mx + mw * 0.12, hy - mh); x.lineTo(mx + mw * 0.34, hy - mh); x.lineTo(mx + mw * 0.26, hy + 1); x.fill();
      x.fillStyle = night ? 'rgba(255,255,255,.05)' : 'rgba(255,220,180,.5)'; x.fillRect(mx + mw * 0.12, hy - mh, mw * 0.7, 1.5);
      for (let i = 1; i < 4; i++) { x.fillStyle = 'rgba(80,30,15,.18)'; x.fillRect(mx + mw * 0.1, hy - mh + (mh / 4) * i, mw * 0.8, 1); }
      // ground: graded, then grain and pebbles with shadows
      const g = x.createLinearGradient(0, hy, 0, h);
      if (night) { g.addColorStop(0, '#4a3240'); g.addColorStop(1, '#22161f'); } else { g.addColorStop(0, '#efcf98'); g.addColorStop(0.4, '#e3b77a'); g.addColorStop(1, '#c99258'); }
      x.fillStyle = g; x.fillRect(0, hy, w, h - hy);
      const sh = x.createLinearGradient(0, hy, 0, hy + 14); sh.addColorStop(0, night ? 'rgba(0,0,0,.25)' : 'rgba(150,70,40,.22)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(0, hy, w, 14);
      for (let i = 0; i < 900; i++) { const yy = hy + r() ** 0.7 * (h - hy), k = (yy - hy) / (h - hy); x.fillStyle = r() < 0.5 ? (night ? 'rgba(0,0,0,.14)' : 'rgba(140,80,40,.12)') : (night ? 'rgba(255,255,255,.04)' : 'rgba(255,240,210,.18)'); x.fillRect(r() * w, yy, 0.8 + k * 1.6, 0.6 + k); }
      for (let i = 0; i < 26; i++) {
        const yy = hy + 10 + r() * (h - hy - 10), k = (yy - hy) / (h - hy), px = r() * w, pr = 1.2 + k * 4.5 * (0.5 + r());
        x.fillStyle = night ? 'rgba(0,0,0,.35)' : 'rgba(110,55,25,.25)'; x.beginPath(); x.ellipse(px + pr * 0.4, yy + pr * 0.45, pr * 1.1, pr * 0.45, 0, 0, TAU); x.fill();
        const pg = x.createLinearGradient(px - pr, yy - pr, px + pr, yy + pr); pg.addColorStop(0, night ? '#6a5260' : '#e8cfa6'); pg.addColorStop(1, night ? '#3a2a33' : '#a9835a');
        x.fillStyle = pg; x.beginPath(); x.ellipse(px, yy, pr, pr * 0.7, 0, 0, TAU); x.fill();
      }
    });
    if (skyCache.size > 24) skyCache.clear();
    skyCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}

/** A soft round shadow (radial falloff), centred at (x, y). */
export function softShadow(ctx, x, y, rx, ry, a = 0.32) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(30,14,6,${a})`); g.addColorStop(0.6, `rgba(30,14,6,${a * 0.55})`); g.addColorStop(1, 'rgba(30,14,6,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
}
/** The finishing pass every game gets: a warm vignette and a whisper of top light. Cached per size. */
const vigCache = new Map();
export function vignette(ctx, w, h, strength = 1) {
  const key = `${w}x${h}|${strength}|${DPR()}`;
  let c = vigCache.get(key);
  if (!c) {
    c = offscreen(w, h, (x) => {
      const g = x.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(20,8,2,0)'); g.addColorStop(1, `rgba(20,8,2,${0.38 * strength})`); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const t = x.createLinearGradient(0, 0, 0, h * 0.3); t.addColorStop(0, `rgba(255,236,200,${0.1 * strength})`); t.addColorStop(1, 'rgba(255,236,200,0)'); x.fillStyle = t; x.fillRect(0, 0, w, h * 0.3);
    });
    if (vigCache.size > 8) vigCache.clear();
    vigCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}
/**
 * A chunky on-screen button: drop shadow, a bevelled face with a gloss band, an inner rim, and a crisp label. `press`
 * 0..1 pushes it down. `dim` greys it out (not your turn to press it).
 */
export function pad(ctx, x, y, w, h, { color = PAL.clay, label = '', sub = '', press = 0, dim = false, r = 20, font = 0.42 } = {}) {
  const col = dim ? '#8b7d6c' : color, dark = tint(col, -0.38), lite = tint(col, 0.22), dy = press * 5;
  ctx.save();
  ctx.fillStyle = 'rgba(25,12,4,.35)'; roundRect(ctx, x + 2, y + 8, w - 4, h, r); ctx.fill();
  ctx.fillStyle = dark; roundRect(ctx, x, y + 6, w, h - 2, r); ctx.fill();
  const face = ctx.createLinearGradient(0, y + dy, 0, y + dy + h - 6); face.addColorStop(0, lite); face.addColorStop(0.55, col); face.addColorStop(1, tint(col, -0.12));
  ctx.fillStyle = face; roundRect(ctx, x, y + dy, w, h - 6, r); ctx.fill();
  ctx.save(); roundRect(ctx, x, y + dy, w, h - 6, r); ctx.clip();
  const gl = ctx.createLinearGradient(0, y + dy, 0, y + dy + h * 0.45); gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(x, y + dy, w, h * 0.45); ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5; roundRect(ctx, x + 2, y + dy + 2, w - 4, h - 10, r - 2); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.round(h * font); ctx.font = `${fs}px Anton, Impact, sans-serif`;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillText(label, x + w / 2, y + dy + (h - 6) / 2 + 2 - (sub ? fs * 0.25 : 0));
  ctx.fillStyle = PAL.cream; ctx.fillText(label, x + w / 2, y + dy + (h - 6) / 2 - (sub ? fs * 0.25 : 0));
  if (sub) { ctx.font = `600 ${Math.round(h * 0.13)}px Inter, sans-serif`; ctx.globalAlpha = 0.85; ctx.fillText(sub, x + w / 2, y + dy + (h - 6) / 2 + fs * 0.45); ctx.globalAlpha = 1; }
  ctx.textBaseline = 'alphabetic'; ctx.restore();
}
/** A rounded label plate (dark glass) with text: for in-world names and meters. */
export function plate(ctx, x, y, text, { size = 11, bg = 'rgba(29,19,12,.72)', fg = PAL.cream, align = 'center', font = 'Inter', weight = 700 } = {}) {
  ctx.save(); ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  const tw = ctx.measureText(text).width, pw = tw + size * 1.3, ph = size * 1.75;
  const lx = align === 'center' ? x - pw / 2 : align === 'right' ? x - pw : x;
  ctx.fillStyle = bg; roundRect(ctx, lx, y - ph / 2, pw, ph, ph / 2); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, lx + pw / 2, y + 0.5); ctx.restore();
}
/** A meter bar with a track, a gradient fill, a gloss and an optional label. */
export function meter(ctx, x, y, w, h, k, { color = PAL.gold, label = '', track = 'rgba(29,19,12,.35)' } = {}) {
  ctx.save(); k = clamp(k, 0, 1);
  ctx.fillStyle = track; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  if (k > 0) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, tint(color, 0.25)); g.addColorStop(1, tint(color, -0.15)); ctx.fillStyle = g; roundRect(ctx, x, y, Math.max(h, w * k), h, h / 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; roundRect(ctx, x + 2, y + 1.5, Math.max(0, w * k - 4), h * 0.32, h * 0.16); ctx.fill(); }
  if (label) { ctx.font = `700 ${Math.max(9, Math.round(h * 0.95))}px Inter, sans-serif`; ctx.fillStyle = PAL.cream; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 3; ctx.fillText(label, x + 2, y - 4); }
  ctx.restore();
}

/** A saguaro, base at (x, y). */
export function cactus(ctx, x, y, s, col = '#3d8a57') {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = tint(col, -0.35); ctx.lineWidth = Math.max(1, s * 0.05);
  const arm = (ax, ay, dir) => { ctx.beginPath(); roundRect(ctx, ax, ay - s * 0.35, s * 0.16, s * 0.35, s * 0.08); ctx.fill(); ctx.stroke(); ctx.beginPath(); roundRect(ctx, dir > 0 ? ax - s * 0.2 : ax, ay - s * 0.06, s * 0.36, s * 0.14, s * 0.07); ctx.fill(); };
  arm(-s * 0.42, -s * 0.35, 1); arm(s * 0.26, -s * 0.5, -1);
  ctx.beginPath(); roundRect(ctx, -s * 0.13, -s, s * 0.26, s, s * 0.13); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = tint(col, 0.2); ctx.lineWidth = Math.max(0.8, s * 0.025); ctx.beginPath(); ctx.moveTo(0, -s * 0.92); ctx.lineTo(0, -s * 0.05); ctx.stroke();
  ctx.restore();
}
export { looks, shade };

/**
 * A cowpoke: the player's own head (hat on) on a little body in their seat colour. (x, y) = feet. s = height.
 * pose: { arm: angle of the gun arm (0 = straight out right), legs: stride phase, lean, flip }.
 */
export function cowpoke(ctx, head, x, y, s, color = PAL.clay, { arm = 1.2, legs = 0, lean = 0, flip = false, gun = false, bob = 0, shadow = true } = {}) {
  if (shadow) softShadow(ctx, x, y + 2, s * 0.26, s * 0.06, 0.38);
  ctx.save(); ctx.translate(x, y + bob); if (flip) ctx.scale(-1, 1); ctx.rotate(lean);
  const u = s / 100, dark = tint(color, -0.32), lite = tint(color, 0.2), denim = '#34506f', denimD = '#22364d', boot = '#3b2414', ink = 'rgba(29,19,12,.85)', skin = '#e9b48a';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const limb = (x0, y0, w0, h0, fill, edge) => { ctx.fillStyle = fill; roundRect(ctx, x0, y0, w0, h0, w0 / 2); ctx.fill(); ctx.strokeStyle = edge || ink; ctx.lineWidth = 1.4 * u; ctx.stroke(); };
  // legs: denim with a shaded inner seam, boots with a heel and a toe shine
  const leg = (ph, sx, back) => {
    const a = Math.sin(ph) * 0.5; ctx.save(); ctx.translate(sx * u, -42 * u); ctx.rotate(a);
    const lg = ctx.createLinearGradient(-6 * u, 0, 6 * u, 0); lg.addColorStop(0, back ? denimD : denim); lg.addColorStop(1, back ? '#1a2a3c' : denimD);
    limb(-6 * u, 0, 12 * u, 36 * u, lg);
    ctx.fillStyle = boot; ctx.beginPath(); roundRect(ctx, -7 * u, 31 * u, 19 * u, 10 * u, 3.5 * u); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.4 * u; ctx.stroke();
    ctx.fillStyle = 'rgba(255,230,200,.35)'; ctx.fillRect(4 * u, 32.5 * u, 5 * u, 1.6 * u);
    ctx.restore();
  };
  leg(legs + Math.PI, 7, true); leg(legs, -7, false);
  // back arm
  ctx.save(); ctx.translate(-12 * u, -76 * u); ctx.rotate(0.35 + Math.sin(legs) * 0.3); limb(-5 * u, 0, 10 * u, 30 * u, dark); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, 31 * u, 4.6 * u, 0, TAU); ctx.fill(); ctx.restore();
  // torso: shirt, a vest with lapels, a tooled belt with a buckle that catches the light
  const tg = ctx.createLinearGradient(-17 * u, 0, 17 * u, 0); tg.addColorStop(0, lite); tg.addColorStop(0.5, color); tg.addColorStop(1, dark);
  ctx.fillStyle = tg; roundRect(ctx, -17 * u, -82 * u, 34 * u, 44 * u, 10 * u); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.6 * u; ctx.stroke();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-17 * u, -76 * u); ctx.lineTo(-3 * u, -50 * u); ctx.lineTo(-16 * u, -42 * u); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(17 * u, -76 * u); ctx.lineTo(3 * u, -50 * u); ctx.lineTo(16 * u, -42 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-13 * u, -78 * u, 3 * u, 30 * u);
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(-17 * u, -46 * u, 34 * u, 6.5 * u);
  const bg = ctx.createLinearGradient(0, -46 * u, 0, -39 * u); bg.addColorStop(0, '#ffe39a'); bg.addColorStop(1, PAL.gold2); ctx.fillStyle = bg; roundRect(ctx, -5 * u, -47 * u, 10 * u, 8.5 * u, 2 * u); ctx.fill();
  // neckerchief
  ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.moveTo(-10 * u, -82 * u); ctx.lineTo(10 * u, -82 * u); ctx.lineTo(0, -68 * u); ctx.closePath(); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.2 * u; ctx.stroke();
  // front (gun) arm
  ctx.save(); ctx.translate(13 * u, -76 * u); ctx.rotate(-arm + Math.PI / 2); limb(-5 * u, 0, 10 * u, 30 * u, color);
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, 32 * u, 5 * u, 0, TAU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.2 * u; ctx.stroke();
  if (gun) { ctx.fillStyle = '#2b2b30'; ctx.fillRect(-3 * u, 30 * u, 6 * u, 20 * u); ctx.fillStyle = '#8a8f99'; ctx.fillRect(-3 * u, 30 * u, 1.6 * u, 20 * u); ctx.fillStyle = '#6b4426'; roundRect(ctx, -4.5 * u, 27 * u, 9 * u, 9 * u, 2 * u); ctx.fill(); }
  ctx.restore();
  // head
  if (head) { const hw = 58 * u; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(head, -hw / 2, -82 * u - hw * 1.02, hw, hw * 1.15); }
  ctx.restore();
}

/** Calhoun's pixel portrait (public art), loaded once. */
const imgs = {};
export function img(src) { if (!imgs[src]) { const i = new Image(); i.src = src; imgs[src] = i; } return imgs[src]; }
export const ready = (i) => i && i.complete && i.naturalWidth > 0;
