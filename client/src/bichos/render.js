// Bichos renderer: cartoon islands with chunky outlines and a grass (or sand, or crust) lip, scorched craters,
// parallax scenery, a wobbling sea, bugs with team name tags, and all the fireworks. Pure canvas 2D, no assets.
import { W, H } from '../../../server/bichos/terrain.js';
import { noise2, hash2 } from '../../../server/bichos/core.js';
import { R } from '../../../server/bichos/sim.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { spriteCanvas } from '../barn/sprite.js';

export const THEMES = {
  granero: { label: 'El Granero', sub: 'Barn at sundown', sky: ['#ffb35c', '#ff7a6b', '#7b4a9e'], far: '#6a3b6e', near: '#3e2346', water: ['#3aa6c9', '#1d5a86'], waveHi: '#bdf1ff',
    soil: [107, 68, 36], soil2: [138, 92, 48], fleck: [214, 170, 82], top: [[134, 214, 74], [88, 168, 44], [52, 118, 30]], line: [32, 20, 12] },
  minas: { label: 'Las Minas', sub: 'Acid lake, deep down', sky: ['#1a0f2a', '#2c1a40', '#0b0714'], far: '#2a1d3c', near: '#170f24', water: ['#6cff5a', '#1e8a3a'], waveHi: '#e4ffd0',
    soil: [58, 52, 74], soil2: [78, 70, 98], fleck: [170, 90, 255], top: [[160, 150, 190], [120, 108, 150], [84, 74, 110]], line: [14, 10, 22] },
  jardin: { label: 'El Jardín', sub: 'Bug\'s-eye garden', sky: ['#8fd8ff', '#c6efff', '#eafaff'], far: '#8cc79a', near: '#4f9a5e', water: ['#4fa8ff', '#1f5fc0'], waveHi: '#e2f3ff',
    soil: [92, 58, 34], soil2: [118, 78, 46], fleck: [170, 160, 150], top: [[120, 230, 70], [70, 186, 46], [40, 130, 34]], line: [30, 18, 10] },
  desierto: { label: 'El Desierto', sub: 'Mesas and mescal', sky: ['#ffd27a', '#ff9f5a', '#e2604a'], far: '#d48452', near: '#9c4f34', water: ['#2fd0c4', '#127a86'], waveHi: '#d6fffa',
    soil: [196, 132, 76], soil2: [172, 108, 60], fleck: [236, 196, 130], top: [[250, 218, 140], [226, 186, 108], [190, 146, 80]], line: [70, 34, 18] },
};

// ------------------------------------------------------------------ terrain
export class TerrainArt {
  constructor(theme, seed) {
    this.th = THEMES[theme] || THEMES.granero; this.theme = theme; this.seed = seed | 0;
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.base = null; this.scorch = new Uint8Array(W * H); this.img = this.ctx.createImageData(W, H);
  }
  /** Paint the whole map once (texture, buried junk, edges). */
  paint(m) {
    this.m = m;
    const th = this.th, base = new Uint8ClampedArray(W * H * 4), sd = this.seed;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let [r, g, b] = th.soil;
      const n = noise2(x / 14, y / 14, sd) * 0.5 + noise2(x / 5, y / 5, sd + 1) * 0.3 + hash2(x, y, sd) * 0.2;
      const mix = (c, t) => { r += (c[0] - r) * t; g += (c[1] - g) * t; b += (c[2] - b) * t; };
      mix(th.soil2, n);
      if (this.theme === 'granero') { if (noise2(x / 2.5 + y / 9, y / 16, sd + 2) > 0.74) mix(th.fleck, 0.85); }
      else if (this.theme === 'minas') { const v = Math.abs(noise2(x / 46, y / 38, sd + 3) - 0.5); if (v < 0.018) mix(th.fleck, 0.9); else if (v < 0.03) mix(th.fleck, 0.35); if (hash2(x >> 2, y >> 2, sd + 4) > 0.985) mix([90, 255, 140], 0.9); }
      else if (this.theme === 'jardin') { if (noise2(x / 6, y / 6, sd + 5) > 0.78) mix(th.fleck, 0.8); if (Math.abs(noise2(x / 30, y / 70, sd + 6) - 0.5) < 0.012) mix([70, 44, 24], 0.9); }
      else { const band = noise2(x / 300, y / 9, sd + 7); mix(th.fleck, band > 0.6 ? 0.45 : band < 0.3 ? -0.15 : 0); }
      base[i] = r; base[i + 1] = g; base[i + 2] = b; base[i + 3] = 255;
    }
    this.base = base;
    this.junk();
    this.region(0, 0, W - 1, H - 1);
  }
  /** Buried junk (bones, horseshoes, crystals, bottle caps): pure decoration, stamped into the dirt colours. */
  junk() {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const t = this.theme;
    for (let k = 0; k < 70; k++) {
      const px = hash2(k, 1, this.seed) * W, py = H * 0.35 + hash2(k, 2, this.seed) * H * 0.62, rot = hash2(k, 3, this.seed) * 6.28, s = 0.8 + hash2(k, 4, this.seed) * 0.9;
      x.save(); x.translate(px, py); x.rotate(rot); x.scale(s, s); x.lineCap = 'round';
      const kind = Math.floor(hash2(k, 5, this.seed) * 3);
      if (t === 'minas') {
        if (kind === 0) { x.fillStyle = '#7dff9a'; x.beginPath(); x.moveTo(0, -12); x.lineTo(6, 0); x.lineTo(0, 10); x.lineTo(-6, 0); x.fill(); x.fillStyle = '#d4ffe0'; x.fillRect(-1, -8, 2, 10); }
        else if (kind === 1) { x.strokeStyle = '#a08a60'; x.lineWidth = 3; x.beginPath(); x.moveTo(-12, 0); x.lineTo(12, 0); x.stroke(); x.strokeStyle = '#555'; x.beginPath(); x.moveTo(-14, -6); x.lineTo(-8, 6); x.stroke(); } // a lost pickaxe
        else { x.fillStyle = '#c070ff'; x.beginPath(); x.arc(0, 0, 5, 0, 6.3); x.fill(); }
      } else if (t === 'desierto') {
        if (kind === 0) { x.fillStyle = '#efe6d2'; x.beginPath(); x.arc(0, 0, 8, 0, 6.3); x.fill(); x.fillStyle = '#3a2416'; x.fillRect(-4, -2, 3, 3); x.fillRect(1, -2, 3, 3); x.fillRect(-3, 4, 6, 2); } // cow skull, roughly
        else if (kind === 1) { x.strokeStyle = '#2f8a3a'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 10); x.lineTo(0, -10); x.moveTo(0, 0); x.lineTo(6, -4); x.stroke(); }
        else { x.fillStyle = '#8a5a3a'; x.fillRect(-7, -3, 14, 6); }
      } else if (t === 'granero') {
        if (kind === 0) { x.strokeStyle = '#9aa0a8'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 7, 0.4, 5.9); x.stroke(); } // horseshoe
        else if (kind === 1) { x.strokeStyle = '#eee5cf'; x.lineWidth = 3; x.beginPath(); x.moveTo(-10, 0); x.lineTo(10, 0); x.stroke(); x.fillStyle = '#eee5cf'; for (const e of [-10, 10]) { x.beginPath(); x.arc(e, -2, 3, 0, 6.3); x.arc(e, 2, 3, 0, 6.3); x.fill(); } } // bone
        else { x.fillStyle = '#b22a2a'; x.fillRect(-6, -6, 12, 12); x.fillStyle = '#fff'; x.fillRect(-6, -1, 12, 2); } // a feed-sack scrap
      } else {
        if (kind === 0) { x.fillStyle = '#d8d2c8'; x.beginPath(); x.ellipse(0, 0, 8, 5, 0, 0, 6.3); x.fill(); }
        else if (kind === 1) { x.strokeStyle = '#5c3a1c'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -14); x.quadraticCurveTo(6, 0, -2, 14); x.stroke(); }
        else { x.fillStyle = '#c0392b'; x.beginPath(); x.arc(0, 0, 6, 0, 6.3); x.fill(); x.fillStyle = '#fff'; x.fillRect(-1, -1, 2, 2); } // a bottle cap
      }
      x.restore();
    }
    const d = x.getImageData(0, 0, W, H).data, b = this.base;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { const a = d[i + 3] / 255 * 0.85; b[i] += (d[i] - b[i]) * a; b[i + 1] += (d[i + 1] - b[i + 1]) * a; b[i + 2] += (d[i + 2] - b[i + 2]) * a; }
  }
  /** A crater: scorch its rim, then repaint the box around it. */
  crater(cx, cy, r) {
    const R2 = (r + 5) * (r + 5);
    for (let y = Math.max(0, cy - r - 5); y <= Math.min(H - 1, cy + r + 5); y++) for (let x = Math.max(0, cx - r - 5); x <= Math.min(W - 1, cx + r + 5); x++) {
      const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= R2) this.scorch[y * W + x] = 1;
    }
    this.region(cx - r - 12, cy - r - 12, cx + r + 12, cy + r + 30);
  }
  region(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
    const m = this.m, b = this.base, o = this.img.data, th = this.th;
    const solid = (x, y) => x >= 0 && x < W && y >= 0 && y < H && m[y * W + x] === 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const p = y * W + x, i = p * 4;
      if (m[p] !== 1) { o[i + 3] = 0; continue; }
      let r = b[i], g = b[i + 1], bl = b[i + 2];
      // depth shading: darker further below open air
      let da = 0; while (da < 26 && solid(x, y - da - 1)) da++;
      if (da < 26) {
        if (da <= 1) { [r, g, bl] = th.top[0]; }
        else if (da <= 4) { [r, g, bl] = th.top[1]; }
        else if (da <= 7 && ((x * 7 + y * 3) % 5 !== 0 || da <= 6)) { [r, g, bl] = th.top[2]; } // the lip drips a little
      }
      const shade = da >= 26 ? 0.82 : 1 - da / 26 * 0.18;
      r *= shade; g *= shade; bl *= shade;
      if (this.scorch[p]) { r *= 0.55; g *= 0.48; bl *= 0.45; }
      // chunky outline on every side but the top lip
      const edge = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y + 1) || (!solid(x, y - 1) && da > 1);
      const edge2 = !edge && (!solid(x - 2, y) || !solid(x + 2, y) || !solid(x, y + 2));
      if (edge && da > 1) { [r, g, bl] = th.line; }
      else if (edge2 && da > 3) { r *= 0.7; g *= 0.7; bl *= 0.7; }
      o[i] = r; o[i + 1] = g; o[i + 2] = bl; o[i + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }
}

// ------------------------------------------------------------------ scenery
export function paintBackdrop(theme, w, h, seed = 1) {
  const th = THEMES[theme] || THEMES.granero;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, th.sky[2]); g.addColorStop(0.55, th.sky[1]); g.addColorStop(1, th.sky[0]);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const rnd = (k) => hash2(k, 99, seed);
  if (theme === 'jardin' || theme === 'granero') { // clouds
    x.fillStyle = theme === 'jardin' ? 'rgba(255,255,255,.85)' : 'rgba(255,220,200,.35)';
    for (let k = 0; k < 9; k++) { const cx = rnd(k) * w, cy = h * (0.08 + rnd(k + 20) * 0.3), s = 30 + rnd(k + 40) * 50; for (let j = 0; j < 5; j++) { x.beginPath(); x.arc(cx + (j - 2) * s * 0.45, cy + Math.abs(j - 2) * 6, s * (0.5 - Math.abs(j - 2) * 0.08), 0, 6.3); x.fill(); } }
  }
  if (theme === 'granero' || theme === 'desierto') { x.fillStyle = theme === 'granero' ? 'rgba(255,240,190,.9)' : 'rgba(255,250,220,.95)'; x.beginPath(); x.arc(w * 0.72, h * 0.32, 46, 0, 6.3); x.fill(); }
  if (theme === 'minas') { x.fillStyle = 'rgba(180,255,190,.08)'; for (let k = 0; k < 40; k++) { x.beginPath(); x.arc(rnd(k) * w, rnd(k + 9) * h * 0.7, 1 + rnd(k + 3) * 2, 0, 6.3); x.fill(); } }
  // far layer
  x.fillStyle = th.far;
  const ridge = (base, amp, freq, s) => { x.beginPath(); x.moveTo(0, h); for (let px = 0; px <= w; px += 8) x.lineTo(px, base - amp * noise2(px / freq, 0.5, s)); x.lineTo(w, h); x.fill(); };
  if (theme === 'desierto') {
    for (let k = 0; k < 6; k++) { const mx = rnd(k) * w, mw = 90 + rnd(k + 5) * 140, mh = 70 + rnd(k + 8) * 90; x.fillRect(mx, h * 0.72 - mh, mw, mh + h); x.fillRect(mx - 14, h * 0.72 - mh + 10, mw + 28, 14); }
  } else if (theme === 'minas') {
    for (let k = 0; k < 26; k++) { const sx = rnd(k) * w, sw = 14 + rnd(k + 2) * 30, sh = 40 + rnd(k + 4) * 140; x.beginPath(); x.moveTo(sx - sw, 0); x.lineTo(sx + sw, 0); x.lineTo(sx, sh); x.fill(); }
    ridge(h * 0.82, 120, 140, seed + 3);
  } else ridge(h * 0.78, 110, 160, seed + 3);
  x.fillStyle = th.near;
  if (theme === 'granero') {
    for (let k = 0; k < 3; k++) { const bx = w * (0.15 + k * 0.33) + rnd(k + 60) * 60, by = h * 0.84; x.fillRect(bx, by - 90, 110, 120); x.beginPath(); x.moveTo(bx - 10, by - 88); x.lineTo(bx + 55, by - 140); x.lineTo(bx + 120, by - 88); x.fill(); x.fillRect(bx + 130, by - 150, 34, 180); x.beginPath(); x.arc(bx + 147, by - 150, 17, Math.PI, 0); x.fill(); }
  } else if (theme === 'jardin') {
    for (let k = 0; k < 14; k++) { const fx = rnd(k + 70) * w, fh = 120 + rnd(k + 71) * 200; x.fillRect(fx, h - fh, 6, fh); x.beginPath(); x.ellipse(fx + 3, h - fh, 26, 12, rnd(k) * 2, 0, 6.3); x.fill(); }
    x.globalAlpha = 0.6; for (let k = 0; k < 9; k++) { const fx = rnd(k + 90) * w, fh = 160 + rnd(k + 91) * 150; x.fillStyle = ['#ff7ab0', '#ffd23d', '#ffffff'][k % 3]; for (let p = 0; p < 6; p++) { x.beginPath(); x.ellipse(fx + Math.cos(p) * 14, h - fh + Math.sin(p) * 14, 12, 7, p, 0, 6.3); x.fill(); } x.fillStyle = '#7a4a1a'; x.beginPath(); x.arc(fx, h - fh, 7, 0, 6.3); x.fill(); } x.globalAlpha = 1;
  } else if (theme === 'desierto') {
    for (let k = 0; k < 7; k++) { const cx = rnd(k + 30) * w, ch = 60 + rnd(k + 31) * 70, by = h * 0.9; x.fillRect(cx - 6, by - ch, 12, ch + 40); x.fillRect(cx - 24, by - ch * 0.6, 8, ch * 0.35); x.fillRect(cx - 24, by - ch * 0.6 + ch * 0.3, 24, 8); x.fillRect(cx + 16, by - ch * 0.75, 8, ch * 0.3); x.fillRect(cx, by - ch * 0.75 + ch * 0.26, 24, 8); }
  } else {
    for (let k = 0; k < 4; k++) { const hx = rnd(k + 50) * w, by = h * 0.86; x.fillRect(hx, by - 120, 6, 150); x.fillRect(hx + 40, by - 120, 6, 150); for (let j = 0; j < 5; j++) { x.save(); x.translate(hx + 23, by - 120 + j * 26); x.rotate(j % 2 ? 0.55 : -0.55); x.fillRect(-28, -2, 56, 4); x.restore(); } x.beginPath(); x.arc(hx + 23, by - 124, 16, 0, 6.3); x.fill(); } // headframes
  }
  return c;
}

// ------------------------------------------------------------------ bugs
const spriteCache = new Map();
export function bugSprite(sp, style) {
  const key = `${sp}|${style?.evo || 0}|${style?.botched ? 1 : 0}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  let c = null;
  try { const kind = BY_ID[sp]; if (kind && sp !== 'steeze') c = spriteCanvas(kind, style || null, undefined, 1); } catch { c = null; }
  spriteCache.set(key, c);
  return c;
}

export function drawBug(ctx, b, team, { t, active = false, aim = null, labels = true, weapon = null } = {}) {
  const color = team.color;
  if (!b.alive) { drawGrave(ctx, b.x, b.y + R, color); return; }
  const spr = bugSprite(b.sp, b.style);
  const bob = b.st === 'ground' ? Math.round(Math.sin(t / 260 + b.id) * 0.8) : 0;
  const S = 34;
  ctx.save();
  ctx.translate(Math.round(b.x), Math.round(b.y + R + 3 + bob));
  if (b.face < 0) ctx.scale(-1, 1);
  if (b.st === 'air' && b.knock) ctx.rotate(((t / 60) % 6.28));
  if (spr) { ctx.imageSmoothingEnabled = false; ctx.drawImage(spr, -S / 2, -S + 3, S, S); }
  else { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, -8, 9, 7, 0, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(4, -12, 3, 3); }
  ctx.restore();
  if (b.st === 'rope' && b.rope) { ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.moveTo(b.rope.ax, b.rope.ay); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
  if (labels) {
    const name = b.name, hp = String(Math.max(0, Math.round(b.hp)));
    ctx.font = '700 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const y0 = b.y - R - 34;
    const pad = (s, w2) => { const w = ctx.measureText(s).width + 8; return [w, w2]; };
    const [nw] = pad(name); const [hw] = pad(hp);
    // the active bug's tags step back while it aims high, so the crosshair reads
    ctx.globalAlpha = aim && aim.a > 25 ? 0.3 : 1;
    ctx.fillStyle = 'rgba(10,8,14,.78)';
    roundRect(ctx, b.x - nw / 2, y0 - 7, nw, 13, 3); ctx.fill();
    roundRect(ctx, b.x - hw / 2, y0 + 8, hw, 13, 3); ctx.fill();
    ctx.fillStyle = color; ctx.fillText(name, b.x, y0); ctx.fillText(hp, b.x, y0 + 15);
    ctx.globalAlpha = 1;
  }
  if (active) {
    const yy = b.y - R - 58 + Math.sin(t / 140) * 4;
    ctx.fillStyle = color; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(b.x - 8, yy - 8); ctx.lineTo(b.x + 8, yy - 8); ctx.lineTo(b.x, yy + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (aim) drawAim(ctx, b, aim, color);
  if (weapon && b.st === 'ground') { ctx.font = '14px system-ui, "Apple Color Emoji", "Segoe UI Emoji"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(weapon, b.x + b.face * 12, b.y - 2); }
}

export function drawAim(ctx, b, { a, power = 0, show = true }, color) {
  const rad = a * Math.PI / 180, dx = Math.cos(rad) * b.face, dy = -Math.sin(rad);
  if (power > 0) { // the charge cone, fat end out
    const n = Math.round(power / 100 * 16);
    for (let i = 0; i < n; i++) { const d = 12 + i * 3.4, r = 1.5 + i * 0.32; ctx.fillStyle = `hsl(${55 - i * 3.4}, 100%, ${58 - i}%)`; ctx.beginPath(); ctx.arc(b.x + dx * d, b.y + dy * d, r, 0, 6.3); ctx.fill(); }
  }
  if (!show) return;
  const cx = b.x + dx * 58, cy = b.y + dy * 58;
  ctx.strokeStyle = '#120c08'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 6.3); ctx.stroke();
  ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 6.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 11, cy); ctx.lineTo(cx - 4, cy); ctx.moveTo(cx + 4, cy); ctx.lineTo(cx + 11, cy); ctx.moveTo(cx, cy - 11); ctx.lineTo(cx, cy - 4); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy + 11); ctx.stroke();
}

export function drawGrave(ctx, x, y, color) {
  ctx.save(); ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = '#8a8f96'; ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-7, -12); ctx.arc(0, -12, 7, Math.PI, 0); ctx.lineTo(7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.fillRect(-1.5, -16, 3, 11); ctx.fillRect(-4.5, -13, 9, 3);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ------------------------------------------------------------------ objects
export function drawObj(ctx, o, t, team) {
  ctx.save(); ctx.translate(o.x, o.y);
  const ang = Math.atan2(o.vy || 0, o.vx || 1);
  const ink = (fill, r = 4) => { ctx.fillStyle = fill; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.3); ctx.fill(); ctx.stroke(); };
  switch (o.t) {
    case 'shell': ctx.rotate(ang); ctx.fillStyle = '#3d4a3a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(2, -3.5); ctx.lineTo(-7, -3.5); ctx.lineTo(-7, 3.5); ctx.lineTo(2, 3.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ff5a2a'; ctx.fillRect(-7, -1.5, 3, 3); break;
    case 'gren': ink('#3f8a3a', 4.5); ctx.fillStyle = '#c9c9c9'; ctx.fillRect(-1.5, -7, 3, 3); break;
    case 'pinata': ctx.rotate(t / 120); for (let i = 0; i < 6; i++) { ctx.fillStyle = ['#ff3d8b', '#ffd23d', '#3ed4e0', '#8aff5a', '#c86bff', '#ff8a3d'][i]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 7, i * 1.047, i * 1.047 + 0.8); ctx.fill(); } ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 6.3); ctx.stroke(); break;
    case 'candy': ink(['#ff3d8b', '#ffd23d', '#3ed4e0', '#8aff5a', '#c86bff'][o.id % 5], 3); break;
    case 'platano': case 'plat2': ctx.rotate(t / 90); ctx.strokeStyle = '#120c08'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 2, 7, 3.6, 5.8); ctx.stroke(); ctx.strokeStyle = o.t === 'platano' ? '#ffd23d' : '#f6e05a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 2, 7, 3.6, 5.8); ctx.stroke(); break;
    case 'santa': ctx.shadowColor = '#ffe680'; ctx.shadowBlur = 12; ink('#ffcf3a', 5.5); ctx.shadowBlur = 0; ctx.fillStyle = '#7a4a10'; ctx.fillRect(-1, -9, 2, 6); ctx.fillRect(-3, -7, 6, 2); break;
    case 'dyn': ctx.fillStyle = '#d02a2a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.fillRect(-3, -8, 6, 12); ctx.strokeRect(-3, -8, 6, 12); ctx.strokeStyle = '#d8c8a8'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(4, -12, 2, -14); ctx.stroke(); if ((t / 60 | 0) % 2) { ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(2, -14, 2.5, 0, 6.3); ctx.fill(); } break;
    case 'mine': ctx.fillStyle = '#2a2a30'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 1, 6, 3.5, 0, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.fillStyle = o.fuse > 0 ? ((t / 80 | 0) % 2 ? '#ff3030' : '#300') : o.arm > 0 ? '#665' : ((t / 500 | 0) % 2 ? '#5aff7a' : '#1a5a2a'); ctx.beginPath(); ctx.arc(0, -1.5, 1.8, 0, 6.3); ctx.fill(); break;
    case 'drum': ctx.fillStyle = '#4ac04a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2; ctx.fillRect(-6, -8, 12, 16); ctx.strokeRect(-6, -8, 12, 16); ctx.fillStyle = '#1a3a1a'; ctx.fillRect(-6, -3, 12, 2); ctx.fillRect(-6, 2, 12, 2); ctx.fillStyle = '#ffe24a'; ctx.font = '8px system-ui'; ctx.textAlign = 'center'; ctx.fillText('☣', 0, -4); break;
    case 'crate': {
      if (!o.rest) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(-14, -24); ctx.moveTo(7, -7); ctx.lineTo(14, -24); ctx.stroke(); ctx.fillStyle = o.what === 'hp' ? '#fff' : '#ff9a3d'; ctx.strokeStyle = '#120c08'; ctx.beginPath(); ctx.arc(0, -24, 16, Math.PI, 0); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = o.what === 'hp' ? '#f4f0e8' : '#b07a3a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2; ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16);
      if (o.what === 'hp') { ctx.fillStyle = '#e02a2a'; ctx.fillRect(-2, -6, 4, 12); ctx.fillRect(-6, -2, 12, 4); } else { ctx.strokeStyle = '#6a4418'; ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke(); ctx.font = '700 7px Inter'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('?', 0, 3); }
      break;
    }
    case 'bomb': ctx.rotate(ang); ctx.fillStyle = '#222'; ctx.strokeStyle = '#120c08'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 3, 0, 0, 6.3); ctx.fill(); ctx.stroke(); break;
    case 'roach': {
      ctx.scale(o.face < 0 ? -1 : 1, 1);
      const leg = Math.sin(t / 40) * 2;
      ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.2; for (const lx of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx - 2 + leg * (lx === 0 ? -1 : 1), 5); ctx.stroke(); }
      ctx.fillStyle = '#6a3a14'; ctx.beginPath(); ctx.ellipse(0, -1, 8, 4.5, 0, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#3a1e08'; ctx.beginPath(); ctx.arc(7, -1, 2.6, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, -3); ctx.quadraticCurveTo(14, -9, 18, -6); ctx.stroke(); ctx.fillStyle = '#c33'; ctx.fillRect(-9, -8, 3, 4); // a tiny sombrero band
      break;
    }
    case 'swarm': {
      for (let i = 0; i < 9; i++) { const ox = Math.sin(t / 50 + i * 1.7) * 18 + (i - 4) * 9, oy = Math.cos(t / 37 + i) * 8; ctx.fillStyle = '#1a1414'; ctx.beginPath(); ctx.ellipse(ox, oy, 4, 2, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(220,240,255,.7)'; ctx.beginPath(); ctx.ellipse(ox - 1, oy - 3 + Math.sin(t / 6 + i) * 1.5, 3, 1.5, -0.4, 0, 6.3); ctx.fill(); }
      break;
    }
    default: ink('#999', 3);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the sea
export function drawWater(ctx, th, level, t, x0, x1, bottom, front) {
  const g = ctx.createLinearGradient(0, level, 0, level + 220);
  g.addColorStop(0, th.water[0]); g.addColorStop(1, th.water[1]);
  ctx.fillStyle = g; ctx.globalAlpha = front ? 0.82 : 1;
  ctx.beginPath(); ctx.moveTo(x0, bottom);
  const ph = front ? 0 : 2;
  for (let x = x0; x <= x1 + 8; x += 8) ctx.lineTo(x, level + Math.sin(x / 38 + t / (front ? 480 : 700) + ph) * 3.5 + Math.sin(x / 13 + t / 300) * 1.2 + (front ? 6 : 0));
  ctx.lineTo(x1, bottom); ctx.closePath(); ctx.fill();
  if (front) {
    ctx.strokeStyle = th.waveHi; ctx.lineWidth = 2; ctx.globalAlpha = 0.7; ctx.beginPath();
    for (let x = x0; x <= x1 + 8; x += 8) { const y = level + Math.sin(x / 38 + t / 480) * 3.5 + Math.sin(x / 13 + t / 300) * 1.2 + 6; if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
