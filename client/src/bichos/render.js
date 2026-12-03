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
// Presentation only: the sim's 1-bit map (m) is never changed here. The art is painted at TS× the map size with
// anti-aliased contours (a softened copy of the mask, thresholded with a ramp), a thin ink line on the sides and
// underneath, a lit grass lip on top, and a soft bevel lit from the upper left, so the islands stay sharp when the
// camera scales them up on a phone.
export const TS = 2;
const LIGHT_X = -0.55, LIGHT_Y = -0.83;
const sstep = (a, b, v) => { const k = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return k * k * (3 - 2 * k); };
export class TerrainArt {
  constructor(theme, seed) {
    this.th = THEMES[theme] || THEMES.granero; this.theme = theme; this.seed = seed | 0;
    this.canvas = document.createElement('canvas'); this.canvas.width = W * TS; this.canvas.height = H * TS;
    this.ctx = this.canvas.getContext('2d');
    this.base = null; this.scorch = new Uint8Array(W * H);
    this.col = new Uint8ClampedArray(W * H * 3); this.edge = new Float32Array(W * H); this.soft = new Float32Array(W * H);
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
      // large, soft strata so the dirt reads as rock layers rather than flat noise
      const strata = noise2(x / 220, y / 26, sd + 11) - 0.5; r *= 1 + strata * 0.16; g *= 1 + strata * 0.16; b *= 1 + strata * 0.16;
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
  /** Box-blur the mask over a rectangle (radius k) into `out`: the softened copy the contour and bevel are read from. */
  blur(out, k, x0, y0, x1, y1) {
    const m = this.m, w = x1 - x0 + 1, tmp = new Float32Array(w * (y1 - y0 + 1 + 2 * k)), n = 2 * k + 1;
    for (let y = y0 - k; y <= y1 + k; y++) {
      const row = (y - (y0 - k)) * w;
      if (y < 0 || y >= H) continue;
      let acc = 0;
      for (let x = x0 - k; x <= x0 + k; x++) if (x >= 0 && x < W) acc += m[y * W + x];
      for (let x = x0; x <= x1; x++) {
        tmp[row + x - x0] = acc / n;
        const a = x + k + 1, b = x - k; if (a < W) acc += m[y * W + a]; if (b >= 0) acc -= m[y * W + b];
      }
    }
    for (let x = x0; x <= x1; x++) {
      let acc = 0;
      for (let j = 0; j < n; j++) acc += tmp[j * w + x - x0];
      for (let y = y0; y <= y1; y++) {
        out[y * W + x] = acc / n;
        acc += tmp[(y - y0 + n) * w + x - x0] || 0; acc -= tmp[(y - y0) * w + x - x0];
      }
    }
  }
  region(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
    const m = this.m, b = this.base, th = this.th, col = this.col, edge = this.edge, soft = this.soft;
    // inputs one ring wider than the box, so bilinear reads at its border are fresh
    const ex0 = Math.max(0, x0 - 2), ey0 = Math.max(0, y0 - 2), ex1 = Math.min(W - 1, x1 + 2), ey1 = Math.min(H - 1, y1 + 2);
    this.blur(edge, 1, ex0, ey0, ex1, ey1);
    this.blur(soft, 4, ex0, ey0, ex1, ey1);
    // 1× colour: texture, depth shading, grass lip, scorch (the ink and bevel come at TS×)
    for (let x = ex0; x <= ex1; x++) {
      let run = 0; for (let y = Math.max(0, ey0 - 27); y < ey0; y++) run = m[y * W + x] === 1 ? Math.min(run + 1, 99) : 0;
      for (let y = ey0; y <= ey1; y++) {
        const p = y * W + x, i = p * 3;
        if (m[p] !== 1) { run = 0; col[i] = th.line[0]; col[i + 1] = th.line[1]; col[i + 2] = th.line[2]; continue; }
        const da = run; run = Math.min(run + 1, 99);
        let r = b[p * 4], g = b[p * 4 + 1], bl = b[p * 4 + 2];
        if (da < 26) {
          if (da <= 1) [r, g, bl] = th.top[0];
          else if (da <= 4) [r, g, bl] = th.top[1];
          else if (da <= 7 && ((x * 7 + y * 3) % 5 !== 0 || da <= 6)) [r, g, bl] = th.top[2]; // the lip drips a little
          if (da <= 7) { const blade = ((x * 2654435761) >>> 0) % 7; const k = 0.9 + blade * 0.03; r *= k; g *= k; bl *= k; } // blades
        }
        const shade = da >= 26 ? 0.84 : 1 - da / 26 * 0.16;
        r *= shade; g *= shade; bl *= shade;
        if (this.scorch[p]) { r *= 0.55; g *= 0.48; bl *= 0.45; }
        col[i] = r; col[i + 1] = g; col[i + 2] = bl;
      }
    }
    // TS× output
    const X0 = x0 * TS, Y0 = y0 * TS, X1 = x1 * TS + TS - 1, Y1 = y1 * TS + TS - 1, ow = X1 - X0 + 1, oh = Y1 - Y0 + 1;
    const img = this.ctx.createImageData(ow, oh), o = img.data;
    const ink = th.line;
    const bil = (f, u, v) => {
      const ix = Math.max(0, Math.min(W - 2, Math.floor(u))), iy = Math.max(0, Math.min(H - 2, Math.floor(v))), fx = Math.max(0, Math.min(1, u - ix)), fy = Math.max(0, Math.min(1, v - iy)), q = iy * W + ix;
      return (f[q] * (1 - fx) + f[q + 1] * fx) * (1 - fy) + (f[q + W] * (1 - fx) + f[q + W + 1] * fx) * fy;
    };
    for (let Y = Y0; Y <= Y1; Y++) {
      const v = (Y + 0.5) / TS - 0.5, py = Math.min(H - 1, (Y / TS) | 0);
      for (let X = X0; X <= X1; X++) {
        const oi = ((Y - Y0) * ow + (X - X0)) * 4;
        const u = (X + 0.5) / TS - 0.5, f = bil(edge, u, v);
        const a = sstep(0.2, 0.4, f);
        if (a <= 0) { o[oi + 3] = 0; continue; }
        const px = Math.min(W - 1, (X / TS) | 0), p = py * W + px;
        if (f >= 0.56 && soft[p] >= 0.999) { const ci = p * 3; o[oi] = col[ci]; o[oi + 1] = col[ci + 1]; o[oi + 2] = col[ci + 2]; o[oi + 3] = 255; continue; } // deep inside: no edge work
        // outward normal from the soft field (per map pixel; the camera's smoothing blends it)
        const gx = (px < W - 1 ? soft[p + 1] : 0) - (px > 0 ? soft[p - 1] : 0), gy = (py < H - 1 ? soft[p + W] : 0) - (py > 0 ? soft[p - W] : 0), gl = Math.hypot(gx, gy);
        const nx = gl > 1e-4 ? -gx / gl : 0, ny = gl > 1e-4 ? -gy / gl : 0;
        let r, g, bl;
        if (f < 0.56) { // the rim: ink on the sides and underneath, a lit grass edge on top
          if (ny < -0.45) { const tp = th.top[0]; const k = f < 0.38 ? 0.55 : 1.12; r = tp[0] * k; g = tp[1] * k; bl = tp[2] * k; }
          else { r = ink[0]; g = ink[1]; bl = ink[2]; }
        } else {
          const ci = p * 3; r = col[ci]; g = col[ci + 1]; bl = col[ci + 2];
          const sf = bil(soft, u, v), near = 1 - sf; // 0 deep inside, up to ~0.5 at the edge
          const lit = (nx * LIGHT_X + ny * LIGHT_Y) * near * 0.9; // bevel: faces toward the light brighten, away darken
          const k = 1 + lit * 0.55 - near * 0.12;
          r *= k; g *= k; bl *= k;
        }
        o[oi] = r; o[oi + 1] = g; o[oi + 2] = bl; o[oi + 3] = a * 255;
      }
    }
    this.ctx.putImageData(img, X0, Y0);
  }
}

// ------------------------------------------------------------------ scenery
// Three parallax layers painted once at the screen's pixel density: sky (sun, clouds), a hazy far ridge and the near
// silhouettes. drawBackdrop slides each by a different share of the camera's travel.
export function paintBackdrop(theme, w, h, seed = 1, dpr = 1) {
  const th = THEMES[theme] || THEMES.granero;
  const rnd = (k) => hash2(k, 99, seed);
  const layer = (lw) => { const c = document.createElement('canvas'); c.width = Math.ceil(lw * dpr); c.height = Math.ceil(h * dpr); const x = c.getContext('2d'); x.scale(dpr, dpr); c.lw = lw; return [c, x]; };
  // sky
  const [sky, x] = layer(Math.ceil(w * 1.15)), sw = sky.lw;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, th.sky[2]); g.addColorStop(0.5, th.sky[1]); g.addColorStop(0.85, th.sky[0]); g.addColorStop(1, th.sky[0]);
  x.fillStyle = g; x.fillRect(0, 0, sw, h);
  if (theme === 'granero' || theme === 'desierto') {
    const sx = sw * 0.7, sy = h * 0.3, halo = x.createRadialGradient(sx, sy, 30, sx, sy, 190);
    halo.addColorStop(0, 'rgba(255,244,200,.55)'); halo.addColorStop(1, 'rgba(255,244,200,0)');
    x.fillStyle = halo; x.fillRect(0, 0, sw, h);
    const disc = x.createRadialGradient(sx - 10, sy - 10, 4, sx, sy, 44);
    disc.addColorStop(0, theme === 'granero' ? '#fffbe6' : '#ffffff'); disc.addColorStop(1, theme === 'granero' ? '#ffe7a6' : '#fff1c4');
    x.fillStyle = disc; x.beginPath(); x.arc(sx, sy, 44, 0, 6.3); x.fill();
  }
  if (theme === 'jardin' || theme === 'granero') { // soft clouds, lit from above
    for (let k = 0; k < 8; k++) {
      const cx = rnd(k) * sw, cy = h * (0.08 + rnd(k + 20) * 0.3), s = 26 + rnd(k + 40) * 44;
      const cg = x.createLinearGradient(0, cy - s, 0, cy + s * 0.5);
      if (theme === 'jardin') { cg.addColorStop(0, 'rgba(255,255,255,.95)'); cg.addColorStop(1, 'rgba(220,236,250,.8)'); }
      else { cg.addColorStop(0, 'rgba(255,232,214,.42)'); cg.addColorStop(1, 'rgba(255,190,170,.18)'); }
      x.fillStyle = cg;
      x.beginPath();
      for (let j = 0; j < 5; j++) { const bx = cx + (j - 2) * s * 0.45, by = cy + Math.abs(j - 2) * 5, br = s * (0.5 - Math.abs(j - 2) * 0.08); x.moveTo(bx + br, by); x.arc(bx, by, br, 0, 6.3); }
      x.rect(cx - s * 1.1, cy, s * 2.2, s * 0.32);
      x.fill();
    }
  }
  if (theme === 'minas') { for (let k = 0; k < 70; k++) { const a = 0.05 + rnd(k + 7) * 0.18; x.fillStyle = `rgba(180,255,190,${a})`; x.beginPath(); x.arc(rnd(k) * sw, rnd(k + 9) * h * 0.75, 0.6 + rnd(k + 3) * 1.6, 0, 6.3); x.fill(); } }
  // far ridge, fading into haze
  const [far, fx] = layer(Math.ceil(w * 1.5)), fw = far.lw;
  fx.fillStyle = th.far;
  const ridge = (c, ww, base, amp, freq, s) => { c.beginPath(); c.moveTo(0, h); for (let px = 0; px <= ww; px += 4) c.lineTo(px, base - amp * noise2(px / freq, 0.5, s)); c.lineTo(ww, h); c.closePath(); c.fill(); };
  if (theme === 'desierto') {
    for (let k = 0; k < 7; k++) { const mx = rnd(k) * fw, mw = 90 + rnd(k + 5) * 140, mh = 70 + rnd(k + 8) * 90; fx.fillRect(mx, h * 0.72 - mh, mw, mh + h); fx.fillRect(mx - 14, h * 0.72 - mh + 10, mw + 28, 14); }
  } else if (theme === 'minas') {
    for (let k = 0; k < 30; k++) { const sx = rnd(k) * fw, sw2 = 14 + rnd(k + 2) * 30, sh = 40 + rnd(k + 4) * 140; fx.beginPath(); fx.moveTo(sx - sw2, 0); fx.lineTo(sx + sw2, 0); fx.lineTo(sx, sh); fx.fill(); }
    ridge(fx, fw, h * 0.82, 120, 140, seed + 3);
  } else ridge(fx, fw, h * 0.78, 110, 160, seed + 3);
  fx.globalCompositeOperation = 'source-atop';
  const haze = fx.createLinearGradient(0, h * 0.45, 0, h); haze.addColorStop(0, 'rgba(255,255,255,0)'); haze.addColorStop(1, th.sky[0]);
  fx.globalAlpha = 0.55; fx.fillStyle = haze; fx.fillRect(0, 0, fw, h); fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over';
  // near silhouettes
  const [near, nx] = layer(Math.ceil(w * 1.9)), nw = near.lw;
  nx.fillStyle = th.near;
  if (theme === 'granero') {
    for (let k = 0; k < 4; k++) { const bx = nw * (0.08 + k * 0.25) + rnd(k + 60) * 60, by = h * 0.84; nx.fillRect(bx, by - 90, 110, 120); nx.beginPath(); nx.moveTo(bx - 10, by - 88); nx.lineTo(bx + 55, by - 140); nx.lineTo(bx + 120, by - 88); nx.fill(); nx.fillRect(bx + 130, by - 150, 34, 180); nx.beginPath(); nx.arc(bx + 147, by - 150, 17, Math.PI, 0); nx.fill(); }
  } else if (theme === 'jardin') {
    for (let k = 0; k < 18; k++) { const fxp = rnd(k + 70) * nw, fh = 120 + rnd(k + 71) * 200; nx.fillRect(fxp, h - fh, 6, fh); nx.beginPath(); nx.ellipse(fxp + 3, h - fh, 26, 12, rnd(k) * 2, 0, 6.3); nx.fill(); }
    nx.globalAlpha = 0.6; for (let k = 0; k < 11; k++) { const fxp = rnd(k + 90) * nw, fh = 160 + rnd(k + 91) * 150; nx.fillStyle = ['#ff7ab0', '#ffd23d', '#ffffff'][k % 3]; for (let q = 0; q < 6; q++) { nx.beginPath(); nx.ellipse(fxp + Math.cos(q) * 14, h - fh + Math.sin(q) * 14, 12, 7, q, 0, 6.3); nx.fill(); } nx.fillStyle = '#7a4a1a'; nx.beginPath(); nx.arc(fxp, h - fh, 7, 0, 6.3); nx.fill(); } nx.globalAlpha = 1;
  } else if (theme === 'desierto') {
    for (let k = 0; k < 9; k++) { const cx = rnd(k + 30) * nw, ch = 60 + rnd(k + 31) * 70, by = h * 0.9; nx.fillRect(cx - 6, by - ch, 12, ch + 40); nx.fillRect(cx - 24, by - ch * 0.6, 8, ch * 0.35); nx.fillRect(cx - 24, by - ch * 0.6 + ch * 0.3, 24, 8); nx.fillRect(cx + 16, by - ch * 0.75, 8, ch * 0.3); nx.fillRect(cx, by - ch * 0.75 + ch * 0.26, 24, 8); }
  } else {
    for (let k = 0; k < 5; k++) { const hx = rnd(k + 50) * nw, by = h * 0.86; nx.fillRect(hx, by - 120, 6, 150); nx.fillRect(hx + 40, by - 120, 6, 150); for (let j = 0; j < 5; j++) { nx.save(); nx.translate(hx + 23, by - 120 + j * 26); nx.rotate(j % 2 ? 0.55 : -0.55); nx.fillRect(-28, -2, 56, 4); nx.restore(); } nx.beginPath(); nx.arc(hx + 23, by - 124, 16, 0, 6.3); nx.fill(); } // headframes
  }
  nx.globalCompositeOperation = 'source-atop';
  const nh = nx.createLinearGradient(0, h * 0.55, 0, h); nh.addColorStop(0, 'rgba(0,0,0,0)'); nh.addColorStop(1, 'rgba(0,0,0,.22)');
  nx.fillStyle = nh; nx.fillRect(0, 0, nw, h); nx.globalCompositeOperation = 'source-over';
  return { sky, far, near, w, h, dpr };
}
/** Draw the three layers for a camera that is `t` (0..1) of the way across the map. */
export function drawBackdrop(ctx, bd, t, vw) {
  const k = Math.max(0, Math.min(1, t));
  for (const c of [bd.sky, bd.far, bd.near]) ctx.drawImage(c, -k * (c.lw - vw), 0, c.lw, bd.h); // wider layers travel further: depth
}

// ------------------------------------------------------------------ bugs
const spriteCache = new Map();
export function bugSprite(sp, style) {
  const key = `${sp}|${style?.evo || 0}|${style?.botched ? 1 : 0}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  let c = null;
  try { const kind = BY_ID[sp]; if (kind && sp !== 'steeze') c = spriteCanvas(kind, style || null, undefined, 2); } catch { c = null; }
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

export function drawBugBody(ctx, b, team, { t, walk = 0, held = null, panic = false, dazed = false } = {}) {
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
  const jitter = panic && ground && !walk ? Math.sin(t / 28 + b.id) * 0.7 : 0;
  ctx.translate(Math.round(b.x) + jitter, b.y + R - BUG_TALL / 2 + bob);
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
  if (ground && panic) {
    for (let i = 0; i < 2; i++) {
      const sp = (t / 320 + b.id * 0.37 + i * 0.5) % 1;
      const sx = b.x + (i ? 1 : -1) * (8 + sp * 7), sy = b.y - 8 - sp * 10;
      ctx.save(); ctx.globalAlpha = 1 - sp;
      ctx.fillStyle = '#8fdcff'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(sx, sy, 2.1, 0, 6.3); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  } else if (ground && dazed) {
    for (let i = 0; i < 2; i++) {
      const a = t / 180 + i * Math.PI;
      const sx = b.x + Math.cos(a) * 8, sy = b.y - 13 + Math.sin(a) * 2.5;
      ctx.fillStyle = '#ffd23d'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(sx, sy, 2, 0, 6.3); ctx.fill(); ctx.stroke();
    }
  }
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
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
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
  ctx.fillStyle = 'rgba(12,9,7,.9)';
  roundRect(ctx, box.x - nw / 2, box.y, nw, 13, 4); ctx.fill();
  roundRect(ctx, box.x - hw / 2, box.y + 15, hw, 13, 4); ctx.fill();
  if (mine) {
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    roundRect(ctx, box.x - nw / 2, box.y, nw, 13, 4); ctx.stroke();
    roundRect(ctx, box.x - hw / 2, box.y + 15, hw, 13, 4); ctx.stroke();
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
export function drawAim(ctx, b, { a, power = 0, lastPower = 0, chargeable = false, kind = 'shot', speed = 0, rope = null }, color) {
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
  if (chargeable && lastPower > 0) {
    const t = Math.max(5, Math.min(100, lastPower)) / 100;
    const idx = t * 15, dLast = 12 + idx * 3.4, rLast = 1.5 + idx * 0.32 + 1.5;
    if (power === 0 && speed > 0) {
      let x = ox, y = oy, vx = dx * speed * t, vy = dy * speed * t;
      for (let f = 1; f <= 26; f++) {
        vy += 0.13; x += vx; y += vy;
        if (f % 3 === 0) {
          ctx.beginPath(); ctx.arc(x, y, 1.3, 0, 6.3);
          ctx.fillStyle = `rgba(255,246,200,${0.32 * (1 - f / 30)})`; ctx.fill();
        }
      }
    }
    const lx = b.x + dx * dLast, ly = b.y + dy * dLast;
    ctx.lineWidth = 3; ctx.strokeStyle = '#120c08'; ctx.beginPath(); ctx.arc(lx, ly, rLast, 0, 6.3); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffe36b'; ctx.beginPath(); ctx.arc(lx, ly, rLast, 0, 6.3); ctx.stroke();
  }
  if (power > 0) {
    const n = Math.round(power / 100 * 16); // the charge cone, fat end out
    for (let i = 0; i < n; i++) { const d = 12 + i * 3.4, r = 1.5 + i * 0.32; ctx.fillStyle = `hsl(${55 - i * 3.4}, 100%, ${58 - i}%)`; ctx.beginPath(); ctx.arc(b.x + dx * d, b.y + dy * d, r, 0, 6.3); ctx.fill(); }
    if (speed > 0) { // the first stretch of the flight at this power
      let x = ox, y = oy, vx = dx * speed * power / 100, vy = dy * speed * power / 100;
      for (let f = 1; f <= 26; f++) { vy += 0.13; x += vx; y += vy; if (f % 3 === 0) dot(x, y, 1.6, `rgba(255,236,140,${1 - f / 30})`); }
    }
    const pct = Math.round(power);
    ctx.font = '800 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = '#120c08'; ctx.strokeText(`${pct}%`, b.x, b.y - 26);
    ctx.fillStyle = pct > 90 ? '#ff6b5a' : '#ffe36b'; ctx.fillText(`${pct}%`, b.x, b.y - 26);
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
  ctx.save();
  switch (o.t) {
    case 'shell': ctx.rotate(ang); ctx.fillStyle = '#3d4a3a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(2, -3.5); ctx.lineTo(-7, -3.5); ctx.lineTo(-7, 3.5); ctx.lineTo(2, 3.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-5, -2.5, 8, 1.2); ctx.fillStyle = '#ff5a2a'; ctx.fillRect(-7, -1.5, 3, 3); break;
    case 'gren': ink('#3f8a3a', 4.5); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-1.5, -1.5, 1.4, 0, 6.3); ctx.fill(); ctx.fillStyle = '#c9c9c9'; ctx.fillRect(-1.5, -7, 3, 3); break;
    case 'pinata': ctx.rotate(t / 120); for (let i = 0; i < 6; i++) { ctx.fillStyle = ['#ff3d8b', '#ffd23d', '#3ed4e0', '#8aff5a', '#c86bff', '#ff8a3d'][i]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 7, i * 1.047, i * 1.047 + 0.8); ctx.fill(); } ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 6.3); ctx.stroke(); break;
    case 'candy': ink(['#ff3d8b', '#ffd23d', '#3ed4e0', '#8aff5a', '#c86bff'][o.id % 5], 3); break;
    case 'platano': case 'plat2': ctx.rotate(t / 90); ctx.strokeStyle = '#120c08'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 2, 7, 3.6, 5.8); ctx.stroke(); ctx.strokeStyle = o.t === 'platano' ? '#ffd23d' : '#f6e05a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 2, 7, 3.6, 5.8); ctx.stroke(); break;
    case 'santa': if (!o.rest) { ctx.strokeStyle = 'rgba(255,232,120,.28)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.3); ctx.stroke(); } ctx.shadowColor = '#ffe680'; ctx.shadowBlur = 12; ink('#ffcf3a', 5.5); ctx.shadowBlur = 0; ctx.fillStyle = '#7a4a10'; ctx.fillRect(-1, -9, 2, 6); ctx.fillRect(-3, -7, 6, 2); break;
    case 'dyn': ctx.fillStyle = '#d02a2a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.fillRect(-3, -8, 6, 12); ctx.strokeRect(-3, -8, 6, 12); ctx.strokeStyle = '#d8c8a8'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(4, -12, 2, -14); ctx.stroke(); if ((t / 60 | 0) % 2) { ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(2, -14, 2.5, 0, 6.3); ctx.fill(); } break;
    case 'mine': ctx.fillStyle = '#2a2a30'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 1, 6, 3.5, 0, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.fillStyle = o.fuse > 0 ? ((t / 80 | 0) % 2 ? '#ff3030' : '#300') : o.arm > 0 ? '#665' : ((t / 500 | 0) % 2 ? '#5aff7a' : '#1a5a2a'); ctx.beginPath(); ctx.arc(0, -1.5, 1.8, 0, 6.3); ctx.fill(); break;
    case 'drum': ctx.fillStyle = '#4ac04a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2; ctx.fillRect(-6, -8, 12, 16); ctx.strokeRect(-6, -8, 12, 16); ctx.fillStyle = '#1a3a1a'; ctx.fillRect(-6, -3, 12, 2); ctx.fillRect(-6, 2, 12, 2); ctx.fillStyle = '#ffe24a'; ctx.font = '8px system-ui'; ctx.textAlign = 'center'; ctx.fillText('☣', 0, -4); break;
    case 'crate': {
      if (!o.rest) {
        ctx.rotate(Math.max(-0.28, Math.min(0.28, (o.vx || 0) * 0.18 + Math.sin(t / 240 + o.id) * 0.08)));
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(-14, -24); ctx.moveTo(7, -7); ctx.lineTo(14, -24); ctx.stroke(); ctx.fillStyle = o.what === 'hp' ? '#fff' : '#ff9a3d'; ctx.strokeStyle = '#120c08'; ctx.beginPath(); ctx.arc(0, -24, 16, Math.PI, 0); ctx.fill(); ctx.stroke();
      }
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
  if (o.fuse > 0 && (o.t === 'gren' || o.t === 'pinata' || o.t === 'platano' || o.t === 'santa' || o.t === 'dyn' || o.t === 'mine')) {
    const sec = Math.ceil(o.fuse / 60), fy = o.t === 'dyn' ? -19 : -12;
    ctx.font = '800 9.5px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.8; ctx.strokeStyle = '#120c08'; ctx.strokeText(String(sec), 0, fy);
    ctx.fillStyle = sec <= 1 ? '#ff5b4b' : '#fff6e0'; ctx.fillText(String(sec), 0, fy);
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
  for (let x = x0; x <= x1 + 4; x += 4) ctx.lineTo(x, level + Math.sin(x / 38 + t / (front ? 480 : 700) + ph) * 3.5 + Math.sin(x / 13 + t / 300) * 1.2 + (front ? 6 : 0));
  ctx.lineTo(x1, bottom); ctx.closePath(); ctx.fill();
  if (front) {
    ctx.strokeStyle = th.waveHi; ctx.lineWidth = 2; ctx.globalAlpha = 0.7; ctx.beginPath();
    for (let x = x0; x <= x1 + 4; x += 4) { const y = level + Math.sin(x / 38 + t / 480) * 3.5 + Math.sin(x / 13 + t / 300) * 1.2 + 6; if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
