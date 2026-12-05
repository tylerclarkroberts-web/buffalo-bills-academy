// Hoedown toolkit: what every mini game shares. Seeded randomness (everyone gets the same course), particles, pops,
// screen shake, the player's own head (photo or generated bust) under a cowboy hat, their bug's real sprite, little
// synthesized sounds and phone buzzes. Pure canvas 2D, no files.
import { headParts, looks, shade } from '../avatar/genbust.js';
import { avatarSrc } from '../avatar/Bust.jsx';
import { spriteCanvas } from '../barn/sprite.js';
import { BY_ID } from '../../../server/engine/creatures.js';

export const TAU = Math.PI * 2;
export const PAL = { ink: '#1d130c', paper: '#f6ecd9', sand: '#ecd3a4', sand2: '#d9b47a', clay: '#c8553a', clay2: '#9c3b27', sage: '#2f8f83', teal: '#1f6f73', gold: '#f2b84b', gold2: '#c98a1b', dusk: '#40264a', night: '#1a1024', sky: '#f7c77e', cream: '#fff8ea', red: '#e0453a', green: '#57b85a', blue: '#3b82c4' };
export const SEAT_COLORS = ['#e0453a', '#3b82c4', '#f2b84b', '#57b85a'];

export function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), back: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }, elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1) };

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
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of this.pops) {
      const k = 1 - p.life / p.max, s = k < 0.15 ? ease.back(k / 0.15) : 1;
      ctx.globalAlpha = p.life < 0.25 ? p.life / 0.25 : 1;
      ctx.font = `${Math.round(p.size * s)}px Anton, Impact, sans-serif`;
      ctx.lineWidth = 5; ctx.strokeStyle = p.stroke; ctx.lineJoin = 'round'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.text, p.x, p.y);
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
  const S = 128, c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * 1.15);
  const ctx = c.getContext('2d');
  const hat = person?.hatColor || '#6b4426';
  const src = avatarSrc(person?.id, person?.avatar);
  const paint = (img) => {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save(); ctx.translate(0, S * 0.15);
    if (img) { ctx.save(); ctx.beginPath(); ctx.ellipse(S / 2, S * 0.55, S * 0.4, S * 0.46, 0, 0, TAU); ctx.clip(); ctx.drawImage(img, S * 0.08, S * 0.06, S * 0.84, S * 0.92); ctx.restore(); }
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

/** Draw a western sky with a sun, layered mesas and ground. Cached per size. */
const skyCache = new Map();
export function desert(ctx, w, h, { horizon = 0.55, seed = 3, night = false } = {}) {
  const key = `${w}x${h}|${horizon}|${seed}|${night}`;
  let c = skyCache.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d'); x.scale(2, 2);
    const hy = h * horizon, r = rng(seed);
    const sky = x.createLinearGradient(0, 0, 0, hy);
    if (night) { sky.addColorStop(0, '#120a1d'); sky.addColorStop(1, '#4a2a4f'); } else { sky.addColorStop(0, '#f6d29a'); sky.addColorStop(0.6, '#f3b57a'); sky.addColorStop(1, '#ec9c6b'); }
    x.fillStyle = sky; x.fillRect(0, 0, w, hy + 2);
    x.fillStyle = night ? '#f4ecd2' : '#fff1c9'; x.beginPath(); x.arc(w * 0.72, hy * 0.42, Math.min(w, h) * 0.09, 0, TAU); x.fill();
    if (night) { x.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 40; i++) x.fillRect(r() * w, r() * hy * 0.8, 1.5, 1.5); }
    const layer = (col, base, amp, step) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, hy); let px = 0; while (px < w + step) { const top = base - amp * (0.4 + r() * 0.6); const ww = step * (0.6 + r() * 0.8); x.lineTo(px, hy); x.lineTo(px + ww * 0.12, top); x.lineTo(px + ww * 0.88, top); x.lineTo(px + ww, hy); px += ww + step * r() * 0.6; } x.lineTo(w, hy); x.closePath(); x.fill(); };
    layer(night ? '#3a2347' : '#e08a62', hy, h * 0.12, w * 0.35);
    layer(night ? '#2b1a36' : '#c8553a', hy, h * 0.07, w * 0.22);
    const g = x.createLinearGradient(0, hy, 0, h); g.addColorStop(0, night ? '#4a3240' : '#e9c58c'); g.addColorStop(1, night ? '#2a1c26' : '#d8ab6c');
    x.fillStyle = g; x.fillRect(0, hy, w, h - hy);
    x.fillStyle = night ? 'rgba(0,0,0,.12)' : 'rgba(156,59,39,.08)';
    for (let i = 0; i < 60; i++) { const yy = hy + r() * (h - hy), s = 1 + (yy - hy) / (h - hy) * 3; x.fillRect(r() * w, yy, s * 3, s); }
    skyCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}

/** A saguaro, base at (x, y). */
export function cactus(ctx, x, y, s, col = '#3d8a57') {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = Math.max(1, s * 0.05);
  const arm = (ax, ay, dir) => { ctx.beginPath(); roundRect(ctx, ax, ay - s * 0.35, s * 0.16, s * 0.35, s * 0.08); ctx.fill(); ctx.stroke(); ctx.beginPath(); roundRect(ctx, dir > 0 ? ax - s * 0.2 : ax, ay - s * 0.06, s * 0.36, s * 0.14, s * 0.07); ctx.fill(); };
  arm(-s * 0.42, -s * 0.35, 1); arm(s * 0.26, -s * 0.5, -1);
  ctx.beginPath(); roundRect(ctx, -s * 0.13, -s, s * 0.26, s, s * 0.13); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = shade(col, 0.2); ctx.lineWidth = Math.max(0.8, s * 0.025); ctx.beginPath(); ctx.moveTo(0, -s * 0.92); ctx.lineTo(0, -s * 0.05); ctx.stroke();
  ctx.restore();
}
export { looks, shade };

/**
 * A cowpoke: the player's own head (hat on) on a little body in their seat colour. (x, y) = feet. s = height.
 * pose: { arm: angle of the gun arm (0 = straight out right), legs: stride phase, lean, flip }.
 */
export function cowpoke(ctx, head, x, y, s, color = PAL.clay, { arm = 1.2, legs = 0, lean = 0, flip = false, gun = false, bob = 0 } = {}) {
  ctx.save(); ctx.translate(x, y + bob); if (flip) ctx.scale(-1, 1); ctx.rotate(lean);
  const u = s / 100, dark = shade(color, -0.3), denim = '#33465e', boot = '#3b2414';
  // legs
  const leg = (ph, sx) => { const a = Math.sin(ph) * 0.5; ctx.save(); ctx.translate(sx * u, -42 * u); ctx.rotate(a); ctx.fillStyle = denim; roundRect(ctx, -6 * u, 0, 12 * u, 36 * u, 5 * u); ctx.fill(); ctx.fillStyle = boot; roundRect(ctx, -7 * u, 32 * u, 18 * u, 9 * u, 3 * u); ctx.fill(); ctx.restore(); };
  leg(legs, -7); leg(legs + Math.PI, 7);
  // back arm
  ctx.save(); ctx.translate(-10 * u, -74 * u); ctx.rotate(0.35 + Math.sin(legs) * 0.3); ctx.fillStyle = dark; roundRect(ctx, -5 * u, 0, 10 * u, 30 * u, 5 * u); ctx.fill(); ctx.restore();
  // torso: a vest over a shirt
  ctx.fillStyle = color; roundRect(ctx, -17 * u, -82 * u, 34 * u, 44 * u, 10 * u); ctx.fill();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-17 * u, -78 * u); ctx.lineTo(-4 * u, -50 * u); ctx.lineTo(-17 * u, -42 * u); ctx.fill(); ctx.beginPath(); ctx.moveTo(17 * u, -78 * u); ctx.lineTo(4 * u, -50 * u); ctx.lineTo(17 * u, -42 * u); ctx.fill();
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(-17 * u, -46 * u, 34 * u, 6 * u); ctx.fillStyle = PAL.gold; ctx.fillRect(-4 * u, -46 * u, 8 * u, 6 * u);
  // neckerchief
  ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.moveTo(-9 * u, -82 * u); ctx.lineTo(9 * u, -82 * u); ctx.lineTo(0, -70 * u); ctx.fill();
  // gun arm
  ctx.save(); ctx.translate(12 * u, -76 * u); ctx.rotate(-arm + Math.PI / 2); ctx.fillStyle = color; roundRect(ctx, -5 * u, 0, 10 * u, 30 * u, 5 * u); ctx.fill();
  ctx.fillStyle = '#e9b48a'; ctx.beginPath(); ctx.arc(0, 32 * u, 5 * u, 0, TAU); ctx.fill();
  if (gun) { ctx.fillStyle = '#2b2b30'; ctx.fillRect(-3 * u, 30 * u, 6 * u, 20 * u); ctx.fillStyle = '#6b4426'; ctx.fillRect(-4 * u, 28 * u, 8 * u, 8 * u); }
  ctx.restore();
  // head
  if (head) { const hw = 56 * u; ctx.drawImage(head, -hw / 2, -82 * u - hw * 1.02, hw, hw * 1.15); }
  ctx.restore();
}

/** Calhoun's pixel portrait (public art), loaded once. */
const imgs = {};
export function img(src) { if (!imgs[src]) { const i = new Image(); i.src = src; imgs[src] = i; } return imgs[src]; }
export const ready = (i) => i && i.complete && i.naturalWidth > 0;
