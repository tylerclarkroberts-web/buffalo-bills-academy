// Bichos terrain: a 1-bit pixel map (Uint8Array, 1 = dirt) of cartoon islands over water. Built from the match
// seed alone, then every explosion's crater is carved in order, so the server keeps only the seed and the list
// of craters. Deterministic everywhere (core.js).
import { noise2, hash2 } from './core.js';

export const W = 1600, H = 720, WATER0 = 664;
export const THEMES = ['granero', 'minas', 'jardin', 'desierto'];

const SHAPES = {
  granero: { islands: [2, 3], cave: 0.80, rough: 0.85 },
  minas: { islands: [2, 3], cave: 0.72, rough: 0.95 },
  jardin: { islands: [3, 4], cave: 0.83, rough: 0.8 },
  desierto: { islands: [2, 3], cave: 0.86, rough: 0.75 },
};

export function generate(seed, theme = 'granero') {
  const sh = SHAPES[theme] || SHAPES.granero;
  const m = new Uint8Array(W * H);
  const s1 = seed | 0, s2 = (seed ^ 0x5bd1e995) | 0, s3 = (seed ^ 0x27d4eb2f) | 0;
  // two to four islands across the sea, each a rounded hump with its own crest height
  const n = sh.islands[0] + Math.floor(hash2(1, 2, s3) * (sh.islands[1] - sh.islands[0] + 1));
  const span = (W - 120) / n, isl = [];
  for (let i = 0; i < n; i++) {
    const cx = 60 + span * (i + 0.5) + (hash2(i, 3, s3) - 0.5) * span * 0.25;
    isl.push({ cx, hw: span * (0.5 + hash2(i, 4, s3) * 0.12), lift: hash2(i, 5, s3) * 0.16 });
  }
  const prof = new Float64Array(W), lift = new Float64Array(W);
  for (let x = 0; x < W; x++) {
    let best = 0, l = 0;
    for (const it of isl) { const u = (x - it.cx) / it.hw; const p = 1 - u * u; if (p > best) { best = p; l = it.lift; } }
    prof[x] = best; lift[x] = l;
  }
  for (let y = 60; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = prof[x];
      if (p <= -0.35) continue;
      const fbm = noise2(x / 130, y / 110, s1) * 0.6 + noise2(x / 48, y / 40, s2) * 0.28 + noise2(x / 16, y / 14, s1 + 9) * 0.12;
      const d = p * 0.9 + (y - H * (0.75 - lift[x])) / H * 1.2 + (fbm - 0.5) * sh.rough;
      if (d <= 0.55) continue;
      if (y > H * 0.42 && noise2(x / 70, y / 42, s2 + 3) > sh.cave && d < 1.4) continue; // tunnels and caves
      m[y * W + x] = 1;
    }
  }
  dropCrumbs(m, 500);
  return m;
}

/** Remove floating specks smaller than `min` pixels (a flood fill per piece). */
function dropCrumbs(m, min) {
  const seen = new Uint8Array(W * H), stack = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || seen[i]) continue;
    let sp = 0, n = 0; const piece = [];
    stack[sp++] = i; seen[i] = 1;
    while (sp) {
      const j = stack[--sp]; piece.push(j); n++;
      const x = j % W;
      if (x > 0 && m[j - 1] && !seen[j - 1]) { seen[j - 1] = 1; stack[sp++] = j - 1; }
      if (x < W - 1 && m[j + 1] && !seen[j + 1]) { seen[j + 1] = 1; stack[sp++] = j + 1; }
      if (j >= W && m[j - W] && !seen[j - W]) { seen[j - W] = 1; stack[sp++] = j - W; }
      if (j < W * (H - 1) && m[j + W] && !seen[j + W]) { seen[j + W] = 1; stack[sp++] = j + W; }
    }
    if (n < min) for (const j of piece) m[j] = 0;
  }
}

export const solidAt = (m, x, y) => {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || x >= W || y >= H) return false;
  if (y < 0) return false;
  return m[y * W + x] === 1;
};

/** Carve a crater and sweep any tiny disconnected dust specks inside its box. Returns the bounding box touched. */
export function carve(m, cx, cy, r) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  const r2 = r * r;
  for (let dy = -r; dy <= r; dy++) {
    const y = cy + dy; if (y < 0 || y >= H) continue;
    for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx; if (x < 0 || x >= W) continue;
      if (dx * dx + dy * dy <= r2) m[y * W + x] = 0;
    }
  }
  const bx0 = Math.max(0, cx - r - 8), by0 = Math.max(0, cy - r - 8);
  const bx1 = Math.min(W - 1, cx + r + 8), by1 = Math.min(H - 1, cy + r + 8);
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
  if (bw > 2 && bh > 2) {
    const seen = new Uint8Array(bw * bh), stack = new Int32Array(bw * bh);
    for (let ly = 0; ly < bh; ly++) for (let lx = 0; lx < bw; lx++) {
      const si = ly * bw + lx, p = (by0 + ly) * W + (bx0 + lx);
      if (m[p] !== 1 || seen[si]) continue;
      let sp = 0, anchored = false; const comp = [];
      stack[sp++] = si; seen[si] = 1;
      while (sp) {
        const cur = stack[--sp], clx = cur % bw, cly = (cur / bw) | 0;
        comp.push((by0 + cly) * W + (bx0 + clx));
        if (clx === 0 || clx === bw - 1 || cly === 0 || cly === bh - 1) anchored = true;
        if (clx > 0 && !seen[cur - 1] && m[(by0 + cly) * W + (bx0 + clx - 1)] === 1) { seen[cur - 1] = 1; stack[sp++] = cur - 1; }
        if (clx < bw - 1 && !seen[cur + 1] && m[(by0 + cly) * W + (bx0 + clx + 1)] === 1) { seen[cur + 1] = 1; stack[sp++] = cur + 1; }
        if (cly > 0 && !seen[cur - bw] && m[(by0 + cly - 1) * W + (bx0 + clx)] === 1) { seen[cur - bw] = 1; stack[sp++] = cur - bw; }
        if (cly < bh - 1 && !seen[cur + bw] && m[(by0 + cly + 1) * W + (bx0 + clx)] === 1) { seen[cur + bw] = 1; stack[sp++] = cur + bw; }
      }
      if (!anchored && comp.length <= 24) for (const q of comp) m[q] = 0;
    }
  }
  return { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
}

/** The map as of a list of craters [[x, y, r], ...]. */
export function build(seed, theme, carves = [], upTo = carves.length) {
  const m = generate(seed, theme);
  for (let i = 0; i < upTo; i++) { const c = carves[i]; carve(m, c[0], c[1], c[2]); }
  return m;
}

/** Spots on dry land where a bug fits, spread apart. `taken`: [{x,y}] to stay clear of. */
export function standingSpots(m, seed, n, { water = WATER0, apart = 70, taken = [] } = {}) {
  const out = [];
  for (let tries = 0; out.length < n && tries < 4000; tries++) {
    const x = 40 + Math.floor(hash2(tries, 17, seed) * (W - 80));
    // scan down from the sky for the first surface with headroom
    for (let y = 30; y < water - 12; y++) {
      if (solidAt(m, x, y) && !solidAt(m, x, y - 1)) {
        let room = true;
        for (let k = 2; k < 22 && room; k++) if (solidAt(m, x, y - k) || solidAt(m, x - 6, y - k) || solidAt(m, x + 6, y - k)) room = false;
        if (room && [...out, ...taken].every((p) => Math.abs(p.x - x) > apart || Math.abs(p.y - (y - 8)) > 60)) out.push({ x, y: y - 8 });
        break;
      }
    }
  }
  return out;
}
