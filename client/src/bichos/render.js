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

/**
 * A bug on the battlefield. Barn sprites are drawn top-down with the head up, so here the sprite lies along the
 * ground with its head toward where it faces, squashed a little as if seen from low down. That gives every bug a
 * facing you can read at a glance. Walking runs a four-beat crawl tied to distance covered (so it never moonwalks):
 * the body bobs and rocks, and its front, middle and back thirds step out of phase so the legs shuffle.
 */
export const BUG_LEN = 36, BUG_TALL = 22;

/** '#rgb' / '#rrggbb' to an rgba() string; anything else is returned as-is. */
export function colorAlpha(c, a) {
  const s = String(c || '#ffffff');
  if (s[0] === '#' && (s.length === 7 || s.length === 4)) {
    const n = s.length === 4 ? [...s.slice(1)].map((x) => x + x).join('') : s.slice(1);
    return `rgba(${parseInt(n.slice(0, 2), 16)},${parseInt(n.slice(2, 4), 16)},${parseInt(n.slice(4, 6), 16)},${a})`;
  }
  return s;
}

/**
 * Who's who on the islands: the viewing player's bugs get a clear team-color halo and outline; opponents get only
 * a thin dark ring, so they never share that glow. Drawn under the body, on phones and during replays alike.
 */
export function drawTeamGlow(ctx, b, color, mark) {
  if (!b || !b.alive || b.st === 'gone' || !mark) return;
  ctx.save();
  ctx.translate(Math.round(b.x), b.y + 3);
  if (mark === 'ally') {
    const g = ctx.createRadialGradient(0, -4, 3, 0, -2, 28);
    g.addColorStop(0, colorAlpha(color, 0.62));
    g.addColorStop(0.45, colorAlpha(color, 0.38));
    g.addColorStop(1, colorAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, -3, 28, 20, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, -4, 17, 13, 0, 0, 6.3); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.25;
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(12,8,5,.72)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, -4, 15, 11.5, 0, 0, 6.3); ctx.stroke();
  }
  ctx.restore();
}

export function drawBugBody(ctx, b, team, { t, walk = 0, held = null } = {}) {
  const color = team.color;
  if (!b.alive) { drawGrave(ctx, b.x, b.y + R, color); return; }
  const spr = bugSprite(b.sp, b.style);
  const face = b.face < 0 ? -1 : 1;
  ctx.save();
  if (b.st === 'rope' && b.rope) {
    // hang from the silk: head toward the anchor
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.rope.ay - b.y, b.rope.ax - b.x) + Math.PI / 2);
    paintSprite(ctx, spr, color, null, 0, 0);
    ctx.restore();
    return;
  }
  const ground = b.st === 'ground';
  const ph = walk ? (Math.abs(b.x) / 7) * Math.PI : 0; // one step every 7 px
  const bob = ground ? (walk ? -Math.abs(Math.sin(ph)) * 2.2 : Math.sin(t / 380 + b.id) * 0.5) : 0;
  const rock = walk ? Math.sin(ph) * 0.07 : 0;
  ctx.translate(Math.round(b.x), b.y + R - BUG_TALL / 2 + bob);
  if (b.st === 'air' && b.knock) ctx.rotate((t / 70) % (Math.PI * 2));
  else if (b.st === 'air') ctx.rotate(face * Math.max(-0.5, Math.min(0.5, (b.vy || 0) * 0.08)));
  ctx.rotate(rock);
  if (ground) { // a soft contact shadow
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, BUG_TALL / 2 - 1 - bob, BUG_LEN * 0.38, 2.2, 0, 0, 6.3); ctx.fill();
  }
  ctx.scale(1, BUG_TALL / BUG_LEN);
  ctx.rotate(face * Math.PI / 2); // sprite head (up) -> facing side
  paintSprite(ctx, spr, color, walk ? ph : null, 0, 0);
  ctx.restore();
  if (held && ground) { // the weapon in hand, along the aim
    ctx.save(); ctx.translate(b.x + face * 13, b.y + R - 9);
    ctx.scale(face, 1); ctx.rotate(-(held.a || 0) * Math.PI / 180 * 0.6);
    ctx.font = '13px system-ui, "Apple Color Emoji", "Segoe UI Emoji"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.scale(face, 1); ctx.fillText(held.icon, 0, 0);
    ctx.restore();
  }
}
/** The sprite centred on 0,0 at BUG_LEN a side; with a walk phase its three body thirds step out of time. */
function paintSprite(ctx, spr, color, ph, ox, oy) {
  const S = BUG_LEN;
  ctx.imageSmoothingEnabled = false;
  if (!spr) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, 0, 9, 14, 0, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke(); ctx.imageSmoothingEnabled = true; return; }
  const N = spr.width;
  if (ph === null || ph === undefined) { ctx.drawImage(spr, ox - S / 2, oy - S / 2, S, S); ctx.imageSmoothingEnabled = true; return; }
  // head, thorax, abdomen bands (sprite rows), each nudged sideways (legs) and along the body on its own beat
  const bands = [[0, 0.36], [0.36, 0.66], [0.66, 1]];
  bands.forEach(([a, z], i) => {
    const sy = Math.round(a * N), sh = Math.round(z * N) - sy;
    const k = Math.sin(ph + i * 2.1);
    const dx = k * 1.6, dy = Math.cos(ph + i * 2.1) * 0.9;
    ctx.drawImage(spr, 0, sy, N, sh, ox - S / 2 + dx, oy - S / 2 + (sy / N) * S + dy, S, (sh / N) * S + 0.6);
  });
  ctx.imageSmoothingEnabled = true;
}

/**
 * Name and HP tags, laid out so they never overlap: each tag sits over its bug and climbs above any tag it would
 * touch. Returns the top edge per bug id (speech bubbles and damage numbers go above it).
 */
export function layoutTags(ctx, bugs, view) {
  ctx.font = '700 10px Inter, system-ui, sans-serif';
  const placed = [], tops = new Map();
  const list = bugs.slice().sort((p, q) => q.y - p.y); // lower bugs first; higher ones climb over them
  const clash = (x, y, w) => placed.find((r) => Math.abs(r.x - x) < (r.w + w) / 2 + 2 && y < r.y + 28 + 2 && y + 28 + 2 > r.y);
  for (const b of list) {
    const w = Math.max(ctx.measureText(b.name).width, ctx.measureText(String(b.hp)).width) + 10;
    if (view && (b.x < view.x - 8 || b.x > view.x + view.w + 8 || b.y < view.y - 40 || b.y > view.y + view.h + 8)) continue; // off screen: no tag
    let x = b.x, y = b.y - 16 - 28; // the tag pair is 28 tall; its bottom 3px over the bug's back
    if (view) x = Math.min(Math.max(x, view.x + w / 2 + 4), view.x + view.w - w / 2 - 4); // keep it on screen
    for (let guard = 0; guard < 8; guard++) { const hit = clash(x, y, w); if (!hit) break; y = hit.y - 30; }
    if (view && y < view.y + 2) { // no room above (under the HUD): hang it below the bug instead
      y = b.y + 14;
      for (let guard = 0; guard < 8; guard++) { const hit = clash(x, y, w); if (!hit) break; y = hit.y + 30; }
    }
    placed.push({ x, y, w }); tops.set(b.id, { x, y, w });
  }
  return tops;
}
export function drawTags(ctx, b, color, box, alpha = 1, { mine = false } = {}) {
  if (!box) return;
  const name = b.name, hp = String(Math.max(0, Math.round(b.hp)));
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.font = '700 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const nw = ctx.measureText(name).width + 10, hw = ctx.measureText(hp).width + 10;
  if (Math.abs(box.y - (b.y - 44)) > 2 || Math.abs(box.x - b.x) > 2) { // a leader line when the tag had to move
    const below = box.y > b.y;
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(box.x, below ? box.y : box.y + 28); ctx.lineTo(b.x, below ? b.y + 10 : b.y - 14); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(14,10,8,.86)';
  roundRect(ctx, box.x - nw / 2, box.y, nw, 13, 3); ctx.fill();
  roundRect(ctx, box.x - hw / 2, box.y + 15, hw, 13, 3); ctx.fill();
  if (mine) {
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    roundRect(ctx, box.x - nw / 2, box.y, nw, 13, 3); ctx.stroke();
    roundRect(ctx, box.x - hw / 2, box.y + 15, hw, 13, 3); ctx.stroke();
  }
  ctx.fillStyle = color; ctx.fillText(name, box.x, box.y + 7); ctx.fillText(hp, box.x, box.y + 22);
  ctx.restore();
}
/** The bouncing arrow over the bug whose go it is. */
export function drawActiveArrow(ctx, b, color, t, top) {
  const yy = top - 12 + Math.sin(t / 140) * 3;
  ctx.fillStyle = color; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(b.x - 8, yy - 8); ctx.lineTo(b.x + 8, yy - 8); ctx.lineTo(b.x, yy + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
}

/**
 * The aim: a dotted guide from the bug to the crosshair, the charge cone, and while charging a short preview of the
 * first stretch of the flight (no wind: reading the wind is still your job). `kind` changes the guide for the rope
 * (a silk line to where it would catch), the chancla (its reach) and plain aim.
 */
export function drawAim(ctx, b, { a, power = 0, kind = 'shot', speed = 0, rope = null }, color) {
  const rad = a * Math.PI / 180, dx = Math.cos(rad) * b.face, dy = -Math.sin(rad);
  const ox = b.x + dx * 11, oy = b.y + dy * 11;
  const dot = (x, y, r, fill = '#fff') => { ctx.beginPath(); ctx.arc(x, y, r + 1.2, 0, 6.3); ctx.fillStyle = 'rgba(18,12,8,.75)'; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fillStyle = fill; ctx.fill(); };
  if (kind === 'rope') {
    const end = rope || { x: b.x + dx * 320, y: b.y + dy * 320, hit: false };
    ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(18,12,8,.6)'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = end.hit ? '#ffffff' : 'rgba(255,255,255,.45)'; ctx.stroke(); ctx.restore();
    if (end.hit) { // where the silk will catch
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.lineTo(end.x + Math.cos(q) * 7, end.y + Math.sin(q) * 7); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(end.x, end.y, 4, 0, 6.3); ctx.stroke();
    } else { ctx.fillStyle = '#ff6b5a'; ctx.font = '800 9px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('too far', end.x, end.y - 6); }
    return;
  }
  if (kind === 'swat') { // the chancla reaches a short way in front
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x + b.face * 12, b.y, 15, 0, 6.3); ctx.stroke(); ctx.restore();
  }
  // dotted guide to the crosshair
  for (let d = 18; d <= 46; d += 7) dot(b.x + dx * d, b.y + dy * d, 1.4, 'rgba(255,255,255,.9)');
  if (power > 0) {
    const n = Math.round(power / 100 * 16); // the charge cone, fat end out
    for (let i = 0; i < n; i++) { const d = 12 + i * 3.4, r = 1.5 + i * 0.32; ctx.fillStyle = `hsl(${55 - i * 3.4}, 100%, ${58 - i}%)`; ctx.beginPath(); ctx.arc(b.x + dx * d, b.y + dy * d, r, 0, 6.3); ctx.fill(); }
    if (speed > 0) { // the first stretch of the flight at this power
      let x = ox, y = oy, vx = dx * speed * power / 100, vy = dy * speed * power / 100;
      for (let f = 1; f <= 26; f++) { vy += 0.13; x += vx; y += vy; if (f % 3 === 0) dot(x, y, 1.6, `rgba(255,236,140,${1 - f / 30})`); }
    }
  }
  const cx = b.x + dx * 58, cy = b.y + dy * 58;
  ctx.strokeStyle = '#120c08'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 6.3); ctx.stroke();
  ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 6.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 11, cy); ctx.lineTo(cx - 4, cy); ctx.moveTo(cx + 4, cy); ctx.lineTo(cx + 11, cy); ctx.moveTo(cx, cy - 11); ctx.lineTo(cx, cy - 4); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy + 11); ctx.stroke();
}

/** Seda Ninja: the silk from anchor to bug, with a little web knot where it caught. */
export function drawSilk(ctx, b) {
  const r = b.rope; if (!r) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(18,12,8,.55)'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(r.ax, r.ay); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = '#fbfbf6'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = '#fbfbf6'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3 + 0.3; ctx.beginPath(); ctx.moveTo(r.ax, r.ay); ctx.lineTo(r.ax + Math.cos(q) * 6, r.ay + Math.sin(q) * 6); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(r.ax, r.ay, 3.5, 0, 6.3); ctx.stroke();
  ctx.restore();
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
    case 'roach': { // La Cucaracha: a side-on roach in a sombrero, six legs scuttling
      ctx.scale(o.face < 0 ? -1.35 : 1.35, 1.35);
      const ph = t / 55;
      ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      [-5, 0, 5].forEach((lx, i) => { const k = Math.sin(ph + i * 2.1) * 2.2; ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + k, 3); ctx.lineTo(lx + k * 1.4 - 1, 5.5); ctx.stroke(); });
      ctx.fillStyle = '#7a4418'; ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(-1, -1.5, 8.5, 4.6, -0.05, 0, 6.3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,170,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6, -3.5); ctx.quadraticCurveTo(-1, -5.5, 4, -3.5); ctx.stroke();
      ctx.fillStyle = '#3a1e08'; ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(7.5, -1, 3, 0, 6.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(8.6, -1.8, 1.1, 0, 6.3); ctx.fill();
      ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(9.5, -3); ctx.quadraticCurveTo(15, -10 + Math.sin(ph) * 1.5, 19, -7); ctx.moveTo(9, -3.5); ctx.quadraticCurveTo(13, -12, 17, -11 + Math.cos(ph) * 1.5); ctx.stroke();
      // sombrero
      ctx.fillStyle = '#f2c14e'; ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(1, -6, 9, 2.2, 0, 0, 6.3); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3, -6.5); ctx.quadraticCurveTo(1, -15, 5, -6.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d0342c'; ctx.fillRect(-2.6, -8.4, 7.2, 1.6);
      // fuse spark: it's live
      if ((t / 90 | 0) % 2) { ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(-9.5, -2, 1.8, 0, 6.3); ctx.fill(); }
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
