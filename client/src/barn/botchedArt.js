// Botched rebuilds, drawn like a Pokémon FireRed/LeafGreen battle sprite that should not exist. This is the fallback for a
// species with no base sprite of its own yet: one with a base is drawn by botchedParts.js instead (sprite.js, render).
//
// A bug that came back from the Bug Center wrong (`style.botched`, one of lazy / berserk / haywire at Stage II, or polite /
// salaried / squeamish at Stage III, where it thinks it is a man) keeps its machine body, cel-shaded like the clean Stage II
// art (flat tones, a dark coloured 1px outline, one highlight), but gets a too-human face painted over the porcelain
// mask, hand-placed pixel by pixel, with a tell of its own and a small GBA-style idle: a two-frame breathe plus the tell as a
// frame swap (a blink, a glance, a sweat drop, a forearm in one of three poses). No dithering, no wobble, no glitch:
// the uncanny is in the drawing. Only a bug whose `botched` is one of those six words is touched: every clean bug, and
// the old `botched: true` shape the tests still pin, is drawn exactly as before.
//
// Everything is written in the sprite's 64-grid coordinates and sampled onto whatever grid it is given (64 or 128).

export const QUIRK_ART = ['lazy', 'berserk', 'haywire', 'polite', 'salaried', 'squeamish'];
/** The quirk word if this is one we draw uncannily, else null (false, true, undefined and unknown words keep the old art). */
export const uncannyOf = (botched) => (typeof botched === 'string' && QUIRK_ART.includes(botched) ? botched : null);
/** Idle poses in a loop. Beat 0 is the rest pose, which is also what a still picture shows. */
export const BEATS = 8;
/** How long each beat lasts: the lazy ones drag, the berserk one will not hold still. */
export const BEAT_MS = { lazy: 480, berserk: 110, haywire: 220, polite: 400, salaried: 380, squeamish: 240 };
export const beatOf = (botched, t) => { const q = uncannyOf(botched); return q ? Math.floor(Math.max(0, t) / BEAT_MS[q]) % BEATS : 0; };

const at8 = (a, b) => a[((b % BEATS) + BEATS) % BEATS];
/** Everything that changes from beat to beat. `squash`: the head and shoulders settle one cell (the breathe). `dx`: a jitter, in grid pixels. */
export function poseOf(q, b = 0) {
  switch (q) {
    case 'lazy': return { squash: at8([0, 0, 1, 1, 0, 0, 1, 1], b), lidL: at8([0.5, 0.5, 0.5, 0.5, 1, 1, 0.75, 0.5], b), lidR: at8([0.16, 0.16, 0.16, 0.16, 0.5, 0.7, 0.85, 0.3], b), drip: at8([1, 1, 2, 2, 3, 3, 4, 2], b), look: [0, 0.6], arm: 0 };
    case 'berserk': return { squash: at8([0, 1, 0, 1, 0, 1, 0, 1], b), dx: at8([0, 1, 0, -1, 0, 1, 0, -1], b), arm: 0, look: [0, 0] };
    case 'haywire': return { squash: at8([0, 0, 1, 1, 0, 0, 1, 1], b), arm: at8([0, 0, 0.6, 0.6, 0, -0.6, -0.6, 0], b), spin: at8([0, 0, 2, 2, 4, 4, 6, 6], b), look: at8([[0, 0], [0, 0], [0.6, 0.3], [0.6, 0.3], [-0.7, -0.4], [-0.7, -0.4], [0.2, 0.8], [0.2, 0.8]], b) };
    case 'polite': return { squash: at8([0, 0, 0, 1, 1, 0, 0, 0], b), blink: b === 6, look: [0, 0], arm: 0 };
    case 'salaried': return { squash: at8([0, 0, 0, 0, 1, 1, 0, 0], b), look: at8([[0, 0], [0, 0], [-0.8, 0.7], [-0.8, 0.7], [-0.8, 0.7], [0, 0], [0, 0], [0, 0]], b), blink: b === 5, arm: 0 };
    case 'squeamish': return { squash: at8([0, 1, 0, 1, 0, 1, 0, 1], b), look: at8([[0, 0], [0.8, -0.3], [0.8, -0.3], [0, 0], [-0.8, -0.3], [-0.8, -0.3], [0, 0], [0, 0]], b), drop: b, arm: 0 };
    default: return { look: [0, 0], arm: 0 };
  }
}
/** How far the left arm swings on its elbow, in radians (evolutionArt.js draws the arm itself, before it is shaded). */
export const armOf = (botched, beat = 0) => poseOf(uncannyOf(botched), beat).arm || 0;

// ---- colour helpers ----
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };

// Three skin tones each (light, base, shade) and a deep one for the nose: a warm one for most, and a colour of its own where the quirk has one.
const TONES = { lazy: ['#eee4ec', '#d8c8d6', '#a898b4', '#74607c'], berserk: ['#fbd8c0', '#f0b496', '#c47c6a', '#8c4a44'], haywire: ['#f8eedd', '#e8d5bd', '#bda48f', '#8c7566'],
  polite: ['#fff0dc', '#f6dcc0', '#d0a890', '#8c6a5c'], salaried: ['#ece4d0', '#d6caae', '#a89c84', '#6e6454'], squeamish: ['#e4f2c8', '#c4dca4', '#8cac7c', '#58744c'] };
const skinOf = (q) => { const [hi, base, sh, deep] = TONES[q]; return { hi, base, sh, deep, line: '#2a1a24', blush: '#e88c94', lip: '#b5545e', white: '#f6f1ea', teeth: '#fffaf0' }; };
let SKIN = skinOf('haywire'); // the face being drawn (drawFace sets it; drawing is synchronous)
let PX = 1; // one grid pixel, in 64-grid units: the outline's width

/** A drawing layer over a colour grid, in 64-grid coordinates: a pixel's centre is its 64-grid index, as in sprite.js. */
function layer(g) {
  const N = g.length, f = N / 64, at = (X) => (X + 0.5) / f - 0.5;
  const put = (X, Y, c) => { if (c && X >= 0 && Y >= 0 && X < N && Y < N) g[Y][X] = c; };
  const each = (x0, y0, x1, y1, fn) => {
    for (let Y = Math.max(0, Math.floor((y0 + 0.5) * f - 0.5) - 1); Y <= Math.min(N - 1, Math.ceil((y1 + 0.5) * f - 0.5) + 1); Y++)
      for (let X = Math.max(0, Math.floor((x0 + 0.5) * f - 0.5) - 1); X <= Math.min(N - 1, Math.ceil((x1 + 0.5) * f - 0.5) + 1); X++) fn(X, Y, at(X), at(Y));
  };
  const paint = (X, Y, x, y, col) => put(X, Y, typeof col === 'function' ? col(x, y) : col);
  return {
    f,
    ell(cx, cy, rx, ry, col) { each(cx - rx, cy - ry, cx + rx, cy + ry, (X, Y, x, y) => { const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) paint(X, Y, x, y, col); }); },
    poly(pts, col) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      each(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (X, Y, x, y) => {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j]; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; }
        if (inside) paint(X, Y, x, y, col);
      });
    },
    /** whole 64-grid cells: x, y are cell indices, w by h cells */
    rect(x, y, w, h, col) { for (let Y = Math.round(y * f); Y < Math.round((y + h) * f); Y++) for (let X = Math.round(x * f); X < Math.round((x + w) * f); X++) paint(X, Y, at(X), at(Y), col); },
    line(x0, y0, x1, y1, col, w = 1) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
      for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n - (w - 1) / 2), Math.round(y0 + ((y1 - y0) * i) / n - (w - 1) / 2), w, w, col);
    },
    get: (X, Y) => g[Y]?.[X] ?? null,
  };
}

// ---- the face ----
const faceSkin = (x, y) => { const d = ((x - 32.5) / 8.6) * 0.6 + ((y - 14.8) / 8.4) * 0.8; return d > 0.7 ? SKIN.sh : d < -0.62 ? SKIN.hi : SKIN.base; }; // a flat shadow crescent low right, a lit patch high left

/** One eye. `o`: lid (0 open .. 1 shut), look [x, y], iris colour, ir/pr radii, red veins, angry slant (+1 left eye, -1 right), spiral beat. */
function eye(L, cx, cy, rx, ry, o = {}) {
  L.ell(cx, cy, rx + PX, ry + PX, o.rim || '#5a3e44');
  L.ell(cx, cy, rx, ry, SKIN.white);
  if (o.red) for (const [a, b] of [[-0.6, -0.15], [0.55, 0.3], [-0.2, 0.62], [0.35, -0.6], [0.0, 0.2]]) L.rect(Math.round(cx + a * rx), Math.round(cy + b * ry), 1, 1, '#cf3434');
  const [lx, ly] = o.look || [0, 0];
  const ix = cx + lx * rx * 0.45, iy = cy + ly * ry * 0.4, ir = o.ir ?? Math.min(rx, ry) * 0.72, pr = o.pr ?? ir * 0.5;
  if (o.spiral !== undefined) {
    L.ell(cx, cy, rx * 0.82, ry * 0.82, '#0c0a10'); L.ell(cx, cy, rx * 0.58, ry * 0.58, '#f0e8e0'); L.ell(cx, cy, rx * 0.32, ry * 0.32, '#0c0a10');
    const a = (o.spiral * Math.PI) / 4;
    L.rect(Math.round(cx + Math.cos(a) * rx * 0.7), Math.round(cy + Math.sin(a) * ry * 0.7), 1, 1, '#f0e8e0'); L.rect(Math.round(cx - Math.cos(a) * rx * 0.7), Math.round(cy - Math.sin(a) * ry * 0.7), 1, 1, '#0c0a10');
  } else {
    L.ell(ix, iy, ir, ir, o.iris || '#4a7a9a'); L.ell(ix, iy, pr, pr, '#0c0a10');
    L.rect(Math.round(ix - ir * 0.45), Math.round(iy - ir * 0.55), 1, 1, '#ffffff');
    if (o.glint2) L.rect(Math.round(ix + ir * 0.35), Math.round(iy + ir * 0.3), 1, 1, '#ffffff');
  }
  const lid = Math.max(0, Math.min(1, o.lid || 0)), lim = cy - ry + lid * 2 * ry;
  if (lid > 0 && !o.slant) L.ell(cx, cy, rx, ry, (x, y) => (y < lim - 0.9 ? SKIN.sh : y < lim ? SKIN.line : null));
  if (o.slant) { // an angry lid: low on the side by the nose
    const s = (x) => cy - ry * 0.55 + (o.slant > 0 ? x - cx : cx - x) * 0.85;
    L.ell(cx, cy, rx, ry, (x, y) => (y < s(x) - 0.9 ? SKIN.sh : y < s(x) ? SKIN.line : null));
  }
}
const brow = (L, pts, col = '#2f2022', w = 1) => { for (let i = 0; i + 1 < pts.length; i++) L.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], col, w); };
const drop = (L, x, y) => { L.ell(x, y, 0.9, 1.2, '#bfeaff'); L.rect(Math.round(x), Math.round(y - 2), 1, 1, '#bfeaff'); L.rect(Math.round(x - 0.3), Math.round(y - 0.4), 1, 1, '#ffffff'); };

/** A human face where the porcelain mask was (the old one sat inside x 25–40, y 7–22), too big, too round, ears and all. */
function drawFace(L, q, p) {
  SKIN = skinOf(q); PX = 1 / L.f;
  L.ell(32.5, 14.7, 8.6 + PX, 8.4 + PX, SKIN.line); // a one-pixel outline round everything
  L.ell(23.6, 14.6, 1.5 + PX, 2.3 + PX, SKIN.line); L.ell(41.4, 14.6, 1.5 + PX, 2.3 + PX, SKIN.line); // ears
  L.poly([[26.4, 19.4], [32.5, 24.2], [38.6, 19.4]], SKIN.line);
  L.ell(23.7, 14.6, 1.5, 2.3, faceSkin); L.ell(41.3, 14.6, 1.5, 2.3, faceSkin); L.rect(23, 14, 1, 1, SKIN.deep); L.rect(41, 14, 1, 1, SKIN.deep);
  L.ell(32.5, 14.7, 8.6, 8.4, faceSkin);
  L.poly([[27.4, 19.6], [32.5, 23.4], [37.6, 19.6]], faceSkin); // a jaw a size too long
  L.rect(32, 15, 1, 2, SKIN.sh); L.rect(31, 17, 3, 1, SKIN.deep); L.rect(33, 16, 1, 1, SKIN.deep); // a nose that is nearly not there
  const look = p.look || [0, 0];
  if (q === 'lazy') {
    L.ell(29.2, 15.5, 2.9, 0.9, '#a4869a'); L.ell(35.8, 15.5, 2.9, 0.9, '#a4869a'); // bags
    eye(L, 29.2, 12.8, 2.7, 2.2, { lid: p.lidL, look, iris: '#7a8a6a', pr: 0.9 });
    eye(L, 35.8, 12.2, 2.7, 2.2, { lid: p.lidR, look: [0.7, -0.6], iris: '#7a8a6a', pr: 0.9 }); // this one opens wrong, higher and later
    brow(L, [[26.2, 10.4], [31.6, 10.8]]); brow(L, [[34.6, 8.6], [39.6, 9.2]]);
    L.ell(32.7, 19.6, 3, 2.2, SKIN.line); L.ell(32.7, 20.6, 1.9, 1.0, '#d8707a'); L.rect(31, 17, 3, 1, SKIN.deep);
    const dx = 35.5; L.line(dx, 20.5, dx, 22 + p.drip, '#cfeeff'); L.rect(Math.round(dx) - 1, Math.round(22 + p.drip), 2, 1, '#cfeeff');
  } else if (q === 'berserk') {
    L.ell(29.2, 12.8, 3.3, 2.5, '#d8564e'); L.ell(35.8, 12.8, 3.3, 2.5, '#d8564e');
    eye(L, 29.2, 12.6, 2.3, 1.7, { slant: 1, red: true, iris: '#e0701a', pr: 0.55, ir: 1.3 });
    eye(L, 35.8, 12.6, 2.3, 1.7, { slant: -1, red: true, iris: '#e0701a', pr: 0.55, ir: 1.3 });
    brow(L, [[26, 8.4], [28.8, 9.2], [31.8, 10.8]], '#5a1e22'); brow(L, [[39, 8.4], [36.2, 9.2], [33.2, 10.8]], '#5a1e22');
    eye(L, 32.5, 6.6, 1.7, 1.0, { iris: '#ffcf3a', pr: 0.4, ir: 0.8, red: false }); // a third eye, small, awake
    for (const [x, y] of [[34.5, 4.8], [35.5, 5.8], [35.5, 6.8], [36.5, 5], [34, 6.4]]) L.rect(Math.round(x), Math.round(y), 1, 1, '#c8505a'); // a vein
    L.poly([[27.2, 18], [32.5, 17.2], [37.8, 18], [37, 21.8], [32.5, 22.6], [28, 21.8]], SKIN.line);
    for (let x = 28; x <= 37; x++) { if (x % 2 === 0) L.rect(x, 18, 1, 2, SKIN.teeth); else L.rect(x, 20, 1, 2, SKIN.teeth); }
    L.rect(31, 18, 1, 3, SKIN.teeth); L.rect(34, 18, 1, 3, SKIN.teeth);
  } else if (q === 'haywire') {
    eye(L, 29, 11.6, 3.5, 3.3, { spiral: p.spin });
    eye(L, 37.6, 15.2, 1.5, 1.5, { look: [p.look[0], p.look[1]], iris: '#c0c040', pr: 0.55, ir: 1 });
    eye(L, 33.6, 6.8, 1.9, 1.3, { look: [-p.look[0], p.look[1]], iris: '#ff6a72', pr: 0.5, ir: 1, lid: 0.3 });
    eye(L, 26.6, 18.4, 1.3, 1.3, { look: [p.look[1], p.look[0]], iris: '#7af6ff', pr: 0.5, ir: 0.9 });
    brow(L, [[25.4, 6.4], [28, 5.4], [31.8, 6.6]]);
    L.poly([[27, 20.4], [29.6, 17.8], [32, 20], [34.6, 17.2], [37.8, 19.6], [37.4, 21.6], [34.4, 19.6], [32, 22.2], [29.6, 20.2], [27.4, 22.4]], SKIN.line);
    L.rect(29, 19, 1, 1, SKIN.teeth); L.rect(31, 20, 1, 2, SKIN.teeth); L.rect(35, 18, 1, 2, SKIN.teeth); L.rect(36, 19, 1, 1, SKIN.teeth); // teeth, uneven
  } else if (q === 'polite') {
    L.ell(26.8, 17.2, 1.9, 1.2, SKIN.blush); L.ell(38.2, 17.2, 1.9, 1.2, SKIN.blush);
    const lid = p.blink ? 1 : 0;
    eye(L, 29.2, 12.6, 2.6, 2.6, { lid, iris: '#3a6a4a', ir: 1.9, pr: 1, glint2: true });
    eye(L, 35.8, 12.6, 2.6, 2.6, { lid, iris: '#3a6a4a', ir: 1.9, pr: 1, glint2: true });
    brow(L, [[26.8, 9.6], [28.8, 8.4], [31.2, 9.2]], '#3a2a24'); brow(L, [[33.8, 9.2], [36.2, 8.4], [38.2, 9.6]], '#3a2a24');
    L.poly([[29, 18.2], [32.5, 21.4], [36, 18.2], [32.5, 19.4]], SKIN.line); L.poly([[30.2, 18.9], [32.5, 20.3], [34.8, 18.9], [32.5, 19.5]], SKIN.teeth); // a smile a size too wide
    L.ell(32.5, 8.4, 9, 4.4, (x, y) => (y < 9.6 ? '#3a2a24' : null)); L.rect(28, 5, 1, 3, '#8a6a58'); L.rect(30, 4, 5, 1, '#8a6a58'); L.line(27, 8, 29, 6, SKIN.sh); // neat parted hair
    L.rect(24, 9, 2, 3, '#3a2a24'); L.rect(39, 9, 2, 3, '#3a2a24');
    L.poly([[32.5, 24.6], [28.4, 22.4], [28.4, 26.8]], '#b02030'); L.poly([[32.5, 24.6], [36.6, 22.4], [36.6, 26.8]], '#b02030'); L.rect(32, 23, 2, 3, '#d8404e'); // a bow tie
  } else if (q === 'salaried') {
    L.ell(29.2, 15.4, 2.6, 0.8, '#a08e86'); L.ell(35.8, 15.4, 2.6, 0.8, '#a08e86');
    for (const cx of [29.2, 35.8]) { L.ell(cx, 12.8, 4.2, 3.7, '#8a7a3a'); L.ell(cx, 12.8, 3.4, 2.9, faceSkin); }
    L.rect(32, 12, 1, 1, '#8a7a3a');
    const lid = p.blink ? 1 : 0.38;
    eye(L, 29.2, 12.8, 2.4, 1.8, { lid, look, iris: '#6a5a4a', pr: 0.8, ir: 1.2 }); eye(L, 35.8, 12.8, 2.4, 1.8, { lid, look, iris: '#6a5a4a', pr: 0.8, ir: 1.2 });
    L.rect(26, 11, 2, 1, '#e8f4ff'); L.rect(37, 11, 2, 1, '#e8f4ff'); // a glint on each lens
    brow(L, [[26.2, 8.8], [31.2, 8.8]], '#6a6a6a'); brow(L, [[33.8, 8.8], [38.8, 8.8]], '#6a6a6a');
    L.line(29.6, 19.8, 35.4, 19.8, SKIN.line); L.rect(29, 20, 1, 1, SKIN.line); L.rect(36, 20, 1, 1, SKIN.line);
    for (let i = 0; i < 6; i++) L.line(27 + i * 2, 5.6 + (i % 2), 28.4 + i * 2, 5 + (i % 2), '#9a9a9a'); // a few hairs combed over the top
    L.rect(24, 9, 2, 3, '#9a9a9a'); L.rect(39, 9, 2, 3, '#9a9a9a');
    L.poly([[32.5, 23], [31, 25], [32.5, 34], [34, 25]], '#233a7a'); L.rect(32, 23, 1, 2, '#1a2a60'); // a necktie
    L.line(28, 22, 32, 31, '#3a8ac0'); L.line(37, 22, 33, 31, '#3a8ac0'); L.rect(30, 32, 5, 4, '#f4f4f4'); L.rect(30, 32, 5, 1, '#3a8ac0'); L.rect(31, 34, 3, 1, '#9a9a9a'); // lanyard and badge
  } else if (q === 'squeamish') {
    eye(L, 29.2, 12.4, 3.1, 3.1, { look, iris: '#9ab8c0', ir: 1.5, pr: 0.7 });
    eye(L, 35.8, 12.4, 3.1, 3.1, { look, iris: '#9ab8c0', ir: 1.5, pr: 0.7 });
    brow(L, [[26.2, 9.4], [28.8, 7.8], [31.2, 7.2]]); brow(L, [[38.8, 9.4], [36.2, 7.8], [33.8, 7.2]]);
    for (let i = 0; i < 7; i++) L.rect(29 + i, 19 + (i % 2 ? -1 : 0), 1, 1, SKIN.line); L.rect(31, 20, 3, 1, SKIN.deep); // a trembling mouth
    const d = p.drop % 4; drop(L, 25.4, 8 + d * 2.4); drop(L, 40.4, 11 + ((d + 2) % 4) * 2.2); L.rect(33, 6, 1, 1, '#bfeaff'); L.rect(30, 5, 1, 1, '#bfeaff');
  }
}

// ---- the GBA finish: a mild tint, and the idle ----
const GRADE = { lazy: ['#7080c0', 0.07], berserk: ['#ff3030', 0.07], haywire: ['#c060ff', 0.05], polite: ['#ffe0c8', 0.05], salaried: ['#a09a90', 0.1], squeamish: ['#98c878', 0.09] };

/**
 * The sprite's own cel-shaded grid `src` (64 or 128 a side) with the face painted on, the idle pose for `beat` and a mild
 * tint for quirk `q`. A new grid; `src` is not touched. Poses only ever move whole rows or whole pixels, so it stays crisp pixel art.
 */
export function uncanny(src, { quirk: q, beat = 0 }) {
  beat = ((beat % BEATS) + BEATS) % BEATS;
  const N = src.length, f = N / 64, p = poseOf(q, beat);
  const g = src.map((row) => row.slice());
  drawFace(layer(g), q, p);

  // the breathe: the head and shoulders settle one cell, the row at the waist is dropped so the feet stay put
  const cut = 33 * f, move = p.squash ? f : 0;
  const out = Array.from({ length: N }, (_, Y) => { const S = move && Y < cut ? Y - move : Y; return S >= 0 ? g[S].slice() : new Array(N).fill(null); });
  // a jitter: the whole sprite one grid pixel to the side (never out of the frame)
  if (p.dx) {
    let lo = N, hi = -1; for (const row of out) for (let X = 0; X < N; X++) if (row[X]) { lo = Math.min(lo, X); hi = Math.max(hi, X); }
    const d = Math.max(-lo, Math.min(N - 1 - hi, p.dx));
    if (d) for (const row of out) { const was = row.slice(); for (let X = 0; X < N; X++) row[X] = was[X - d] ?? null; }
  }

  const [tint, amt] = GRADE[q];
  for (const row of out) for (let X = 0; X < N; X++) if (row[X]) row[X] = mix(row[X], tint, amt);
  return out;
}
