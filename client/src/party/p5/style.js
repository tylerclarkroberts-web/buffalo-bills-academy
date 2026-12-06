// THE GFR Party house style ("direction A"): red, black and white, halftone, slanted panels, ransom-note type.
// Shared canvas helpers for the board, the overlays and every mini game. Everything is drawn at device resolution.
//
// Colour jobs, so red never means two things:
//   RED    the brand and "you / your turn / go"            (never money, never bad luck)
//   INK    panels, outlines, type
//   PAPER  type on ink, highlights
//   GOLD   money: coins, payouts, bets, the pot           (always with a coin glyph)
//   CYAN   bad luck: minus spaces, losses, "lose coins"   (always with a minus/skull glyph, hexagon shape)
//   HAZARD danger in mini games: yellow/black stripes, never plain red
export const P5 = { red: '#e5161d', red2: '#a90d13', red3: '#ff4b55', ink: '#0b0b0d', ink2: '#1c1c21', paper: '#ffffff', paper2: '#efe9de', gold: '#ffd21f', gold2: '#c99a00', cyan: '#17d6e6', cyan2: '#0a8f9c', grey: '#8a8a92' };
export const TAU = Math.PI * 2;
const DPR = () => Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ halftone
const patCache = new Map();
/** A repeating dot pattern (rotated 45°), `gap` CSS px between dots, dot radius `r`. Painted at device resolution. */
export function dots(ctx, color = P5.ink, gap = 6, r = 1.4) {
  const d = DPR(), key = `${color}|${gap}|${r}|${d}`;
  let p = patCache.get(key);
  if (!p) {
    const c = document.createElement('canvas'), s = Math.round(gap * d); c.width = s; c.height = s;
    const x = c.getContext('2d'); x.fillStyle = color;
    for (const [px, py] of [[0, 0], [s, 0], [0, s], [s, s], [s / 2, s / 2]]) { x.beginPath(); x.arc(px, py, r * d, 0, TAU); x.fill(); }
    p = { c, d }; patCache.set(key, p);
  }
  const pat = ctx.createPattern(p.c, 'repeat');
  pat.setTransform?.(new DOMMatrix().scale(1 / p.d));
  return pat;
}
/** Halftone that grows across a box: dots get bigger toward `to` (0 = top, 1 = bottom, or 'radial'). */
export function halftone(ctx, x, y, w, h, { color = P5.ink, gap = 7, max = 3.4, min = 0.2, dir = 'down', cx = 0.5, cy = 0.5, alpha = 1 } = {}) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = color; ctx.globalAlpha *= alpha;
  for (let j = 0, yy = y; yy < y + h + gap; yy += gap * 0.866, j++) {
    for (let xx = x + (j % 2 ? gap / 2 : 0); xx < x + w + gap; xx += gap) {
      let k;
      if (dir === 'down') k = (yy - y) / h; else if (dir === 'up') k = 1 - (yy - y) / h;
      else if (dir === 'right') k = (xx - x) / w; else if (dir === 'left') k = 1 - (xx - x) / w;
      else { const dx = (xx - (x + w * cx)) / w, dy = (yy - (y + h * cy)) / h; k = Math.min(1, Math.hypot(dx, dy) * 1.6); }
      const rr = min + (max - min) * Math.max(0, Math.min(1, k));
      if (rr > 0.15) { ctx.beginPath(); ctx.arc(xx, yy, rr, 0, TAU); ctx.fill(); }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ shapes
/** A slanted panel (parallelogram). skew is the horizontal shift of the top edge, in px. */
export function slab(ctx, x, y, w, h, { skew = 10, fill = P5.ink, stroke = null, lw = 3, shadow = null } = {}) {
  const path = () => { ctx.beginPath(); ctx.moveTo(x + skew, y); ctx.lineTo(x + w + skew, y); ctx.lineTo(x + w - skew, y + h); ctx.lineTo(x - skew, y + h); ctx.closePath(); };
  if (shadow) { ctx.save(); ctx.translate(5, 5); path(); ctx.fillStyle = shadow; ctx.fill(); ctx.restore(); }
  path(); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'miter'; ctx.stroke(); }
}
/** A jagged comic burst centred at (x, y). */
export function burst(ctx, x, y, R, r, n = 14, seed = 3) {
  const rr = rng(seed); ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU - Math.PI / 2, k = i % 2 ? r * (0.85 + rr() * 0.3) : R * (0.8 + rr() * 0.4); ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  ctx.closePath();
}
/** Radial speed rays from (x, y), alternating ink/red wedges. */
export function rays(ctx, x, y, R, { n = 22, a = P5.ink, b = null, spin = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    if (!b && i % 2) continue;
    const a0 = (i / n) * TAU + spin, a1 = ((i + 1) / n) * TAU + spin;
    ctx.fillStyle = i % 2 ? b : a; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a0) * R, y + Math.sin(a0) * R); ctx.lineTo(x + Math.cos(a1) * R, y + Math.sin(a1) * R); ctx.closePath(); ctx.fill();
  }
}
/** A hazard stripe band (danger, never plain red). */
export function hazard(ctx, x, y, w, h, { a = P5.gold, b = P5.ink, step = 14, off = 0 } = {}) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = a; ctx.fillRect(x, y, w, h); ctx.fillStyle = b;
  for (let s = x - h - step * 2 + (off % (step * 2)); s < x + w + h; s += step * 2) { ctx.beginPath(); ctx.moveTo(s, y + h); ctx.lineTo(s + h, y); ctx.lineTo(s + h + step, y); ctx.lineTo(s + step, y + h); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
/** A coin glyph (money cue), gold with an ink ring. */
export function coin(ctx, x, y, r) {
  ctx.save(); ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.arc(x + r * 0.12, y + r * 0.16, r * 1.08, 0, TAU); ctx.fill();
  ctx.fillStyle = P5.gold; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.lineWidth = Math.max(1, r * 0.16); ctx.strokeStyle = P5.ink; ctx.stroke();
  ctx.fillStyle = P5.ink; ctx.font = `900 ${Math.round(r * 1.3)}px Anton, Impact, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x, y + r * 0.06); ctx.restore();
}
/** A hexagon path (the bad-luck shape). */
export function hex(ctx, x, y, r, rot = 0) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = rot + (i / 6) * TAU; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); }

// ------------------------------------------------------------------ type
const RANSOM_FONTS = ['900 {s}px Anton, Impact, sans-serif', '900 italic {s}px Inter, sans-serif', '400 {s}px Anton, Impact, sans-serif', '700 {s}px "JetBrains Mono", monospace'];
/**
 * Ransom-note lettering: each letter in its own tilted box, alternating ink-on-paper, paper-on-ink and paper-on-red.
 * (x, y) is the anchor of the baseline middle (align 'center') or left edge. Returns the width drawn.
 */
export function ransom(ctx, text, x, y, size, { align = 'center', seed = 7, rot = -0.06, scheme = 'mix', gap = 0.06, maxW = 0 } = {}) {
  const r = rng(seed), chars = [...String(text)];
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  const items = chars.map((ch, i) => {
    const s = size * (0.86 + r() * 0.3), f = RANSOM_FONTS[Math.floor(r() * RANSOM_FONTS.length)].replace('{s}', Math.round(s));
    ctx.font = f; const w = ch === ' ' ? size * 0.32 : ctx.measureText(ch).width + size * 0.22;
    const pick = scheme === 'ink' ? (i % 2 ? 1 : 0) : scheme === 'red' ? (i % 3 === 1 ? 0 : 2) : Math.floor(r() * 3);
    return { ch, s, f, w, pick, tilt: (r() - 0.5) * 0.22, dy: (r() - 0.5) * size * 0.1 };
  });
  const total = items.reduce((a, it) => a + it.w + size * gap, -size * gap);
  if (maxW && total > maxW) { const k = maxW / total; ctx.scale(k, k); } // shrink to fit, never clip
  let cx = align === 'center' ? -total / 2 : align === 'right' ? -total : 0;
  for (const it of items) {
    if (it.ch !== ' ') {
      ctx.save(); ctx.translate(cx + it.w / 2, it.dy); ctx.rotate(it.tilt);
      const bh = it.s * 1.12, bw = it.w;
      const [bg, fg] = [[P5.paper, P5.ink], [P5.ink, P5.paper], [P5.red, P5.paper]][it.pick];
      ctx.fillStyle = P5.ink; ctx.fillRect(-bw / 2 + size * 0.05, -bh / 2 + size * 0.06, bw, bh);
      ctx.fillStyle = bg; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      if (bg === P5.paper) { ctx.strokeStyle = P5.ink; ctx.lineWidth = Math.max(1, size * 0.04); ctx.strokeRect(-bw / 2, -bh / 2, bw, bh); }
      ctx.font = it.f; ctx.fillStyle = fg; ctx.fillText(it.ch, 0, it.s * 0.04);
      ctx.restore();
    }
    cx += it.w + size * gap;
  }
  ctx.restore();
  return total;
}
/** Bold kinetic type: big italic Anton with an offset red (or ink) shadow and an ink outline. */
export function shout(ctx, text, x, y, size, { fill = P5.paper, shadow = P5.red, stroke = P5.ink, align = 'center', rot = -0.08, skew = -0.18 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = `400 ${Math.round(size)}px Anton, Impact, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'miter'; ctx.miterLimit = 3;
  const o = Math.max(2, size * 0.07);
  ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = stroke; ctx.strokeText(text, o, o); ctx.fillStyle = shadow; ctx.fillText(text, o, o);
  ctx.strokeText(text, 0, 0); ctx.fillStyle = fill; ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------------ backdrops
const bdCache = new Map();
/**
 * A P5 scene backdrop: a red (or ink) sky with ink rays, a halftone sun, a skyline silhouette (mesas, a town, a stadium
 * or a barn), and an ink ground with a red horizon edge. Cached per size at device resolution.
 */
export function backdrop(ctx, w, h, { horizon = 0.56, seed = 3, kind = 'mesa', sky = 'red', sunX = 0.7 } = {}) {
  const d = DPR(), key = `${w}x${h}|${horizon}|${seed}|${kind}|${sky}|${sunX}|${d}`;
  let c = bdCache.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil(w * d); c.height = Math.ceil(h * d);
    const x = c.getContext('2d'); x.scale(d, d);
    const hy = h * horizon, r = rng(seed);
    const top = sky === 'ink' ? P5.ink : sky === 'paper' ? P5.paper2 : P5.red, bot = sky === 'ink' ? '#2a0b0e' : sky === 'paper' ? P5.paper : '#ff3b44';
    const g = x.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, top === P5.red ? P5.red2 : top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, w, hy + 1);
    // rays from the sun
    const sx = w * sunX, sy = hy * 0.55;
    x.save(); x.globalAlpha = sky === 'paper' ? 0.08 : 0.22; rays(x, sx, sy, Math.max(w, h) * 1.2, { n: 28, a: sky === 'ink' ? P5.red : P5.ink }); x.restore();
    // halftone sun: a paper disc fading to dots
    x.fillStyle = sky === 'paper' ? P5.red : P5.paper; x.beginPath(); x.arc(sx, sy, w * 0.13, 0, TAU); x.fill();
    x.save(); x.beginPath(); x.arc(sx, sy, w * 0.3, 0, TAU); x.clip();
    halftone(x, sx - w * 0.3, sy - w * 0.3, w * 0.6, w * 0.6, { color: sky === 'paper' ? P5.red : P5.paper, gap: 7, max: 0, min: 3.4, dir: 'radial', alpha: 0.85 });
    x.restore();
    x.fillStyle = sky === 'paper' ? P5.red : P5.paper; x.beginPath(); x.arc(sx, sy, w * 0.11, 0, TAU); x.fill();
    // skyline silhouette in ink
    x.fillStyle = P5.ink; x.beginPath(); x.moveTo(0, hy);
    if (kind === 'mesa' || kind === 'town') {
      let px = 0; while (px < w) { const ww = 30 + r() * 70, hh = (kind === 'mesa' ? 30 + r() * 60 : 18 + r() * 40); x.lineTo(px, hy - hh * 0.3); x.lineTo(px + ww * 0.15, hy - hh); x.lineTo(px + ww * 0.85, hy - hh); x.lineTo(px + ww, hy - hh * 0.25); px += ww; }
    }
    if (kind === 'town') { for (let i = 0; i < 6; i++) { const bx = r() * w, bw = 26 + r() * 40, bh = 30 + r() * 40; x.rect(bx, hy - bh, bw, bh); x.moveTo(bx - 4, hy - bh); x.lineTo(bx + bw / 2, hy - bh - 14); x.lineTo(bx + bw + 4, hy - bh); } }
    if (kind === 'stadium') { x.moveTo(0, hy); x.lineTo(0, hy - h * 0.18); x.lineTo(w, hy - h * 0.22); x.lineTo(w, hy); for (let i = 0; i < 4; i++) { const lx = w * (0.1 + i * 0.27); x.rect(lx - 2, hy - h * 0.34, 4, h * 0.16); x.rect(lx - 16, hy - h * 0.36, 32, 10); } }
    if (kind === 'barn') { x.lineTo(0, hy - 20); x.quadraticCurveTo(w * 0.3, hy - 50, w * 0.6, hy - 24); x.lineTo(w, hy - 40); x.lineTo(w, hy); x.moveTo(w * 0.62, hy); x.lineTo(w * 0.62, hy - 70); x.lineTo(w * 0.72, hy - 96); x.lineTo(w * 0.82, hy - 70); x.lineTo(w * 0.82, hy); }
    x.lineTo(w, hy); x.closePath(); x.fill();
    // ground
    const gg = x.createLinearGradient(0, hy, 0, h); gg.addColorStop(0, '#16070a'); gg.addColorStop(1, P5.ink); x.fillStyle = gg; x.fillRect(0, hy, w, h - hy);
    x.fillStyle = P5.red; x.fillRect(0, hy, w, 3);
    // ground: slashing red perspective lines and a halftone glow off the horizon
    x.save(); x.strokeStyle = 'rgba(229,22,29,.35)'; x.lineWidth = 1.5;
    for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(w / 2 + i * 18, hy + 3); x.lineTo(w / 2 + i * w * 0.32, h); x.stroke(); }
    x.restore();
    halftone(x, 0, hy + 3, w, (h - hy) * 0.5, { color: P5.red, gap: 8, max: 2.6, min: 0, dir: 'up', alpha: 0.55 });
    c.cssW = w; c.cssH = h;
    bdCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}

// ------------------------------------------------------------------ floors
const floorCache = new Map();
/**
 * A full-screen "floor" for top-down and indoor games: a flat base, two slanted bands, a halftone wash from one corner
 * and a fine grain of slashes. kind 'ink' (dark, red accents), 'red' (red, ink accents), 'paper' (paper, red accents).
 */
export function floor(ctx, w, h, { kind = 'ink', seed = 1 } = {}) {
  const key = `${kind}|${w}|${h}|${seed}`;
  let c = floorCache.get(key);
  if (!c) {
    const d = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    c = document.createElement('canvas'); c.width = Math.round(w * d); c.height = Math.round(h * d); const x = c.getContext('2d'); x.scale(d, d);
    const base = kind === 'red' ? P5.red : kind === 'paper' ? P5.paper2 : '#141418', acc = kind === 'red' ? P5.red2 : kind === 'paper' ? 'rgba(229,22,29,.18)' : 'rgba(229,22,29,.22)';
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    x.fillStyle = acc; x.beginPath(); x.moveTo(0, h * 0.18); x.lineTo(w, h * 0.06); x.lineTo(w, h * 0.16); x.lineTo(0, h * 0.3); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(0, h * 0.82); x.lineTo(w, h * 0.7); x.lineTo(w, h * 0.74); x.lineTo(0, h * 0.86); x.closePath(); x.fill();
    halftone(x, 0, 0, w, h, { color: kind === 'red' ? P5.red2 : kind === 'paper' ? 'rgba(11,11,13,.5)' : P5.red, gap: 11, max: 0, min: 3, dir: 'radial', cx: 1, cy: 0, alpha: kind === 'ink' ? 0.4 : 0.5 });
    let a = (seed * 9301) >>> 0; const rnd = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296);
    x.strokeStyle = kind === 'paper' ? 'rgba(11,11,13,.08)' : 'rgba(255,255,255,.05)'; x.lineWidth = 1;
    for (let i = 0; i < 90; i++) { const px = rnd() * w, py = rnd() * h, l = 4 + rnd() * 8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + l, py - l * 0.4); x.stroke(); }
    floorCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}
