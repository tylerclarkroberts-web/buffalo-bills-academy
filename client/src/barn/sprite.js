// Barn bugs (v33): original pixel-art sprites, drawn procedurally from each bug's `look` (no image assets).
// GBA-era style: a 64x64 grid, a small palette per bug (outline, dark, base, light, accent + eye/glint), a dark
// outline and simple top-left lighting, then scaled up with nearest-neighbour so the pixels stay crisp.
// Pure functions: spriteGrid() returns the colour grid (used by the client canvas and the node tests alike).
import { MAX_LEVEL } from '../../../server/engine/creatures.js';
import { spriteEye } from './spriteEye.js';
import { drawEvolution, stageTwoBody, stageTwoHand } from './evolutionArt.js';
import { STAGE_TWO, STAGE_TWO_PAL, celShade, drawStageTwo, stageTwoHandOf, upscale } from './stageTwoArt.js';
import { shinyPal } from '../../../server/engine/shiny.js';
import { isExtinct, typeOf } from '../../../server/engine/bug-types.js';
import { cleanVariety, varietyKey } from '../../../server/engine/variety.js';
import { drawBase, drawMarks, drawTool, shiftPal, survey, varietyRamps } from './varietyArt.js';
import { toolFor } from '../../../server/engine/tools.js';
import { beatOf, uncanny, uncannyOf } from './botchedArt.js';
import { botchedEyeSpot, botchedGrid, hasBotchedBase } from './botchedParts.js';
export const SPRITE = 64;
// Bigger sprites are drawn on a denser grid, up to FINE times: the same shapes, written in the same 64-grid coordinates,
// with smoother edges, a thinner outline and two more tones of shading. From three times up there is room for detail:
// knees, spurs, jointed feelers, more grooves and a glint on the shell. Small ones (thumbnails, far-off billboards) keep 64.
export const FINE = 6;
// A 3D scene's texture halves cleanly down to the 64 sprite, so it stops at four times.
export const TEXTURE_FINE = 4;
const DETAIL = 3;
/** The grid to draw a sprite on when it will be shown `s` pixels across: the densest that still gives each of its pixels a whole screen pixel. */
export const fineFor = (s) => Math.max(1, Math.min(FINE, Math.floor(s / SPRITE)));

// Missing levels keep the existing adult presentation for older callers and replays.
export function bugScale(level = MAX_LEVEL, species) {
  const n = Number.isFinite(level) ? Math.floor(level) : MAX_LEVEL;
  // The Lord Howe Island stick insect is a level-30 legendary: clearly larger than a regular bug.
  if (species === 'dryococelus') return 1.15 + Math.min(20, Math.max(0, n - 10)) * 0.03;
  // The Turkey Louse is 2–3 mm: render it noticeably tiny in the mine and in battle, at any level.
  if (species === 'menacanthus') return 0.42;
  const bounded = Math.max(1, Math.min(MAX_LEVEL, n));
  const base = 1 - (MAX_LEVEL - bounded) * 0.025;
  // Giants (Arthropleura ~2.6 m, Jaekelopterus ~2.5 m, etc.) visibly tower; Burmese amber spiderling draws small.
  if (species === 'arthropleura' || species === 'jaekelopterus') return base * 1.2;
  if (species === 'isotelus' || species === 'pulmonoscorpius' || species === 'anomalocaris') return base * 1.12;
  if (species === 'chimerarachne') return base * 0.82;
  return base;
}

// Development follows species, not adult silhouette: Mantispa is a lacewing; the Picasso bug is not a beetle.
const YOUNG_FORMS = {
  ceroplophana: 'grub', trachelophorus: 'legless-grub', eupholus: 'legless-grub', pachyrhynchus: 'legless-grub',
  chrysochroa: 'borer', lamprima: 'grub', onymacris: 'crawler', brachinus: 'crawler', macrodontia: 'borer',
  sagra: 'grub', manticora: 'crawler', polyphylla: 'grub', phanaeus: 'grub',
  mantispa: 'jawed-larva', nemoptera: 'jawed-larva', helicopsyche: 'caddis',
  pheropsophus: 'crawler', melanophila: 'borer', dytiscus: 'crawler', gyrinus: 'crawler', solenopsis: 'legless-grub', bertholdia: 'grub',
  phloeodes: 'borer', photuris: 'crawler', odontomachus: 'legless-grub', colobopsis: 'legless-grub', dasymutilla: 'legless-grub', ampulex: 'legless-grub', megachile: 'legless-grub',
  titanomyrma: 'legless-grub', ceratomyrmex: 'legless-grub', darwinylus: 'crawler', kalligramma: 'jawed-larva',
  mesophyletis: 'legless-grub', cascoplecia: 'legless-grub', jeholopsyche: 'crawler', sirenobethylus: 'legless-grub',
};
export const youngForm = (bug, level) => Number.isFinite(level) && level < 3 ? YOUNG_FORMS[bug.id] : undefined;

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };

/** Materials: each is a 3-step ramp [shadow, base, light]. */
function ramps(pal, v = null) {
  const [o, d, b, l, a] = pal;
  return {
    o, // outline
    B: [d, b, l],                                   // body
    D: [mix(o, d, 0.5), d, b],                      // dark parts: legs, joints
    A: [mix(a, o, 0.45), a, mix(a, '#ffffff', 0.35)], // accent
    L: [b, l, mix(l, '#ffffff', 0.5)],              // pale parts
    iris: ['#273b4f', '#415872', '#698a9e'],       // reflected light below the pupil
    E: ['#000000', '#141414', '#ffffff'],           // eyes
    e: ['#aab4c8', '#f8f8ff', '#ffffff'],           // the whites of a Stage II bug's eyes (stageTwoArt.js)
    W: [mix(b, '#ffffff', 0.35), mix(l, '#ffffff', 0.55), '#ffffff'], // glassy wing
    M: ['#373641', '#747180', '#b6b1ae'],             // iron
    J: ['#69402d', '#bc7a3f', '#f8bf68'],             // brass
    P: ['#746963', '#cabea4', '#f5ead3'],             // porcelain
    K: ['#141318', '#2b2a33', '#56535f'],             // black iron, rubber
    V: ['#4a1a80', '#9a3cf0', '#c070ff'],             // the purple acid
    Y: ['#c0760e', '#ffcf3a', '#fff6c4'],             // lamplight
    // cloth and kit, for what a stage three bug wears (evolutionWear.js): red, green, blue, straw, leather
    R: ['#7a1a16', '#c8322a', '#f07458'], N: ['#1c4a24', '#3c8a3c', '#84cc62'], U: ['#1a2c66', '#3058c0', '#74a0f0'],
    F: ['#80602a', '#cca656', '#f2dc98'], Q: ['#38220f', '#6c421e', '#a87038'], Z: ['#7c8794', '#ccd5de', '#ffffff'], // and bright steel
    ...varietyRamps({ B: [d, b, l], A: [mix(a, o, 0.45), a, mix(a, '#ffffff', 0.35)] }, v), // slime, pox, sweat, faint fruit, pattern ink and a Stage II bug's plating (varietyArt.js)
  };
}

// Every shape below is written in 64-grid coordinates. `f` is how many grid pixels each of those gets a side: at 1
// this is the 64x64 sprite as it always was; at 2 the same shapes are sampled twice as finely.
function canvas(f = 1) {
  const N = SPRITE * f, g = Array.from({ length: N }, () => new Array(N).fill(null));
  // which shape each pixel came from (0: a loose pixel), so the fine grid can crease where one body part overlaps another
  const part = Array.from({ length: N }, () => new Array(N).fill(0)); let shape = 0, cur = 0;
  const etch = Array.from({ length: N }, () => new Array(N).fill(false)); // 'T': a faint line engraved on whatever is there
  const shine = Array.from({ length: N }, () => new Array(N).fill(0)); // the shape a glint sits on, where the light catches it ('I' puts one anywhere)
  const at = (X) => (X + 0.5) / f - 0.5; // a grid pixel's centre, in 64-grid coordinates
  const one = (X, Y, m) => { if (X < 0 || X >= N) return; if (m === 'T') { etch[Y][X] = g[Y][X] !== null; return; } if (m === 'I') { shine[Y][X] = g[Y][X] === null ? 0 : part[Y][X]; return; } g[Y][X] = m; part[Y][X] = cur; etch[Y][X] = false; shine[Y][X] = 0; };
  const set = (X, Y, m, mirror) => { if (Y < 0 || Y >= N) return; one(X, Y, m); if (mirror) one(N - 1 - X, Y, m); };
  // one whole 64-grid pixel (an eye glint, a seam, a stripe): an f-by-f block
  const put = (x, y, m) => { cur = 0; const X = Math.round(x * f), Y = Math.round(y * f); for (let a = 0; a < f; a++) for (let b = 0; b < f; b++) set(X + a, Y + b, m); };
  const sym = (x, y, m) => { put(x, y, m); put(SPRITE - 1 - x, y, m); };
  const ell = (cx, cy, rx, ry, m, mirror = true) => {
    cur = ++shape;
    for (let Y = Math.floor((cy - ry) * f) - f; Y <= Math.ceil((cy + ry) * f) + f; Y++) for (let X = Math.floor((cx - rx) * f) - f; X <= Math.ceil((cx + rx) * f) + f; X++) {
      const dx = (at(X) - cx) / rx, dy = (at(Y) - cy) / ry; if (dx * dx + dy * dy <= 1.0) set(X, Y, m, mirror);
    }
    // a streak of light on the upper left of anything round and big enough to carry one
    const r = Math.min(rx, ry); if (f < DETAIL || r < 4.5 || !'BAL'.includes(m)) return;
    for (const mx of mirror && Math.abs(cx - 31.5) > rx ? [cx, SPRITE - 1 - cx] : [cx]) { // a pair either side of the middle gets one each
      const gx = mx - rx * 0.44, gy = cy - ry * 0.44;
      for (let Y = Math.floor((gy - r) * f); Y <= Math.ceil((gy + r) * f); Y++) for (let X = Math.floor((gx - r) * f); X <= Math.ceil((gx + r) * f); X++) {
        const dx = at(X) - gx, dy = at(Y) - gy, along = (dx - dy) / (r * 0.34), across = (dx + dy) / (r * 0.13);
        if (along * along + across * across <= 1 && part[Y]?.[X] === cur) shine[Y][X] = cur;
      }
    }
  };
  const line = (x0, y0, x1, y1, m, w = 1, mirror = true) => {
    cur = ++shape;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2 * f, k = w >> 1;
    for (let i = 0; i <= n; i++) { const u = (x0 + ((x1 - x0) * i) / n - k) * f, v = (y0 + ((y1 - y0) * i) / n - k) * f;
      for (let a = 0; a < w * f; a++) for (let b = 0; b < w * f; b++) { const Y = Math.round(v + b); set(Math.round(u + a), Y, m); if (mirror) set(Math.round(N - 1 - u - a), Y, m); } }
    // a thin dark limb (a shin, a feeler) is jointed: a ring across it every couple of pixels
    const len = Math.hypot(x1 - x0, y1 - y0); if (f < DETAIL || m !== 'D' || w !== 1 || len < 4) return;
    const nx = ((y1 - y0) / len) * 0.75, ny = (-(x1 - x0) / len) * 0.75;
    for (let d = 2.5; d < len - 1; d += 2.5) { const px = x0 + ((x1 - x0) * d) / len, py = y0 + ((y1 - y0) * d) / len; hair([[px - nx, py - ny], [px + nx, py + ny]], 'S', mirror); }
  };
  // a line one grid pixel wide, through 64-grid points: only the fine grid has room for it (grooves, claws, veins)
  const hair = (pts, m, mirror = true) => {
    if (f === 1) return;
    cur = 0;
    for (let j = 0; j + 1 < pts.length; j++) { const [x0, y0] = pts[j], [x1, y1] = pts[j + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 0.5) * 2 * f;
      for (let i = 0; i <= n; i++) { const X = Math.round((x0 + ((x1 - x0) * i) / n + 0.5) * f - 0.5); set(X, Math.round((y0 + ((y1 - y0) * i) / n + 0.5) * f - 0.5), m, mirror); } }
  };
  const poly = (pts, m, mirror = true) => { // scanline fill
    cur = ++shape;
    const ys = pts.map((p) => p[1]);
    for (let Y = Math.floor(Math.min(...ys) * f) - f; Y <= Math.ceil(Math.max(...ys) * f) + f; Y++) { const y = at(Y), xs = [];
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax)); }
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let X = Math.ceil((xs[i] + 0.5) * f - 0.5); X <= Math.floor((xs[i + 1] + 0.5) * f - 0.5); X++) set(X, Y, m, mirror); }
  };
  return { g, f, part, etch, shine, put, sym, ell, line, hair, poly };
}

// Six legs, drawn first so the body sits on top. `spread` widens them; `long` stretches them.
// A bug on wheels, a rotor, tracks or a slug's foot (variety) is drawn without them: its base goes underneath instead.
let NOLEGS = false;
const PHOTO = new Set(['steeze']); // drawn from a photo elsewhere: never decorated
function legs(c, { y = 34, spread = 1, long = 1, m = 'D', fore = null } = {}) {
  if (NOLEGS) return;
  const L = (x0, y0, x1, y1, x2, y2) => { c.line(x0, y0, x1, y1, m, 2); c.line(x1, y1, x2, y2, m, 1);
    const up = y2 < y1 ? -1 : 1; c.hair([[x2 - 1.4, y2 + 1.6 * up], [x2, y2 + 0.4 * up], [x2 + 1.2, y2 + 1.8 * up]], m); // two claws
    if (c.f < DETAIL) return;
    c.ell(x1 - 0.2, y1 - 0.2, 1.5, 1.5, m); // a knee
    const len = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / len, dy = (y2 - y1) / len, out = dy > 0 ? 1 : -1; // and two spurs on the outside of the shin
    for (const t of [0.4, 0.68]) { const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t; c.hair([[px, py], [px - dy * out * 1.7 + dx, py + dx * out * 1.7 + dy]], m); } };
  const s = spread, k = long;
  if (fore !== 'raptor') L(26, y - 6, 26 - 9 * s, y - 12 * k, 26 - 11 * s, y - 18 * k);
  L(25, y, 25 - 12 * s, y + 2, 25 - 15 * s, y + 9 * k);
  L(26, y + 6, 26 - 10 * s, y + 13 * k, 26 - 12 * s, y + 21 * k);
}
function antennae(c, { x = 29, y = 14, len = 10, bend = 4, m = 'D', fan = false, feather = false } = {}) {
  c.line(x, y, x - bend, y - len * 0.6, m, 1); c.line(x - bend, y - len * 0.6, x - bend - 3, y - len, m, 1);
  if (fan) { for (let i = 0; i < 4; i++) c.line(x - bend - 3, y - len, x - bend - 8 + i, y - len - 4 + i * 2, 'A', 1); }
  if (feather) { for (let i = 1; i < 5; i++) { const t = i / 5; c.put(x - bend * t - 2, y - len * 0.6 * t, m); c.sym(x - bend * t - 2, y - len * 0.6 * t, m); } }
}
/** Grooves down a wing case, following its curve (the fine grid only). */
function grooves(c, cy, rx, ry) {
  for (const t of c.f < DETAIL ? [0.36, 0.68] : [0.2, 0.36, 0.52, 0.68, 0.84]) { const pts = [];
    for (let y = cy - ry * 0.72; y <= cy + ry * 0.86; y += 1) pts.push([31.5 - rx * t * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)) - 0.5, y]);
    c.hair(pts, 'T'); }
}
function eyes(c, x, y, r = 2) {
  spriteEye(c, x, y, r);
  spriteEye(c, 63 - x, y, r);
}

const KINDS = {
  beetle(c, head, L, opt = {}) {
    const { ry = 15, rx = 14, cy = 38, headY = 17, pron = 7 } = opt;
    legs(c, { y: cy - 4, spread: L.frogleg ? 0.9 : 1 });
    if (L.frogleg) { c.line(22, cy + 6, 10, cy + 14, 'B', 4); c.line(10, cy + 14, 8, cy + 24, 'B', 3); c.line(8, cy + 24, 3, cy + 26, 'D', 2); }
    antennae(head, { y: headY - 2, fan: L.fan });
    if (L.rim) c.ell(32, cy, rx + 1.3, ry + 1.3, 'A'); // a pale margin round the wing cases
    c.ell(32, cy, rx, ry, 'B'); // elytra
    grooves(c, cy, rx, ry);
    for (let y = cy - ry + 3; y < cy + ry - 1; y++) c.put(31.5, y, 'S'); // the seam
    c.ell(32, cy - ry - 1, rx - 3, pron, 'B'); // pronotum
    head.ell(32, headY, 6, 5, 'B');
    if (PHOTO.has(L.id)) { head.ell(28, headY - 1, 1.5, 1.5, 'E'); head.sym(28, headY - 1, 'G'); }
    else eyes(head, 28, headY - 1, 1.5);
    if (L.sheen) for (let y = cy - ry + 4; y < cy + 6; y++) c.put(32 - rx * 0.5 + (y - cy) * 0.12, y, 'H');
    if (L.stripe) for (let y = cy - ry + 2; y < cy + ry - 2; y++) { c.put(32 - rx * 0.55, y, 'A'); }
    if (L.grooves) for (let k = 0; k < 3; k++) for (let y = cy; y < cy + ry - 2; y += 1) if (y % 2) c.put(32 - 3 - k * 3, y, 'S');
    if (L.marbled) [[24, 32], [27, 41], [22, 45], [28, 28], [25, 50], [20, 38]].forEach(([x, y]) => { c.ell(x, y, 2, 1.5, 'L'); });
    if (L.rings) [[24, 32], [32, 29], [26, 41], [32, 46], [22, 49]].forEach(([x, y]) => { c.ell(x, y, 2.5, 2.5, 'A'); c.sym(x, y, 'B'); });
    if (L.blots) { c.ell(25, cy - 4, 3, 3, 'A'); c.ell(26, cy + 7, 2.2, 2.2, 'A'); }
    if (L.knobs) [[25, 29], [28, 35], [22, 38], [27, 43], [23, 47], [28, 51]].forEach(([x, y]) => c.ell(x, y, 1.7, 1.3, 'L')); // a rough, knobbly shell
    if (L.lamp) c.ell(32, cy + ry - 3, rx * 0.62, 3.6, 'A'); // a firefly's lantern, at the tail
  },
};

const lookOf = (bug, level) => ({ ...(bug.look || {}), id: bug.id, young: !!youngForm(bug, level), kind: youngForm(bug, level) || (bug.id === 'helicopsyche' ? 'caddisfly' : bug.look?.kind) });
/** Where the bug's eyes are on the 64 grid: the row through them, their middle, and the right-hand eye's column. Null if it shows none. */
function eyeSpot(grid) {
  const at = []; grid.forEach((row, y) => row.forEach((m, x) => { if (m === 'E' || m === 'G' || m === 'iris') at.push([x, y]); }));
  if (!at.length) return null;
  const mid = (list, k) => (Math.min(...list.map((p) => p[k])) + Math.max(...list.map((p) => p[k]))) / 2, x = mid(at, 0);
  return { x: Math.round(x), y: Math.round(mid(at, 1)), right: Math.round(mid(at.filter((p) => p[0] >= x), 0)) };
}
/** Lays `u` under `c`: only where `c` has nothing. */
function under(c, u) {
  const N = c.g.length;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (c.g[y][x] === null && u.g[y][x] !== null) {
    c.g[y][x] = u.g[y][x]; c.part[y][x] = u.part[y][x] ? u.part[y][x] + 100000 : 0; c.etch[y][x] = u.etch[y][x]; c.shine[y][x] = u.shine[y][x] ? u.shine[y][x] + 100000 : 0;
  }
}
/**
 * `v`: the bug's own variety (server/engine/variety.js). Only a Stage II bug wears it: a base instead of its legs, its
 * ailments, a faint fruit, its colouring, and its species' mining tool in its free hand. Stage I (larva or grown) and
 * Stage III are drawn exactly as they always were.
 */
function spriteArt(L, fine, stage = 0, botched = false, capless = false, v = null, frame = 0) {
  if (stage !== 1 || PHOTO.has(L.id) || gbaStage(L, stage, botched)) v = null; // the new Stage II art is drawn bare: no base, marks, colouring or tool
  if (PHOTO.has(L.id) && botched) botched = true; // the photo bug is never given a quirk
  const beat = uncannyOf(botched) ? frame >> 1 : 0; frame &= 1; // a botched bug's idle beat rides above the rotor bit (botchedArt.js)
  const tool = v ? toolFor(L.id) : null;
  const paint = (f, only) => {
    const c = canvas(f); NOLEGS = !!v;
    try {
      if (gbaStage(L, stage, botched)) drawStageTwo(c, L, { nolegs: NOLEGS, body: !!only });
      else if (only) stageTwoBody(c, botched, L, { draw, capless });
      else if (stage) drawEvolution(c, stage, botched, L, { draw, capless, beat });
      else draw(c, L);
    } finally { NOLEGS = false; }
    return c;
  };
  const c = paint(fine);
  if (!v) return c;
  // placed by the 64 grid, so every size has them in the same spots: the base by the bug's own body, the rest by the whole machine
  const S = survey(fine === 1 ? c : paint(1)), body = survey(paint(1, true));
  const u = canvas(fine); drawBase(u, body, v.base, frame); under(c, u);
  drawMarks(c, S, v);
  if (tool) drawTool(c, S, tool.id, gbaStage(L, stage, botched) ? stageTwoHandOf(L.id) : stageTwoHand(L, botched));
  return c;
}
/** A Stage II bug drawn as its own monster (stageTwoArt.js): native on a 64 or 128 grid, cel-shaded, scaled up crisp. */
const gbaStage = (L, stage, botched) => stage === 1 && !botched && !!STAGE_TWO[L.id];
const stagedLook = (L, stage, botched) => (gbaStage(L, stage, botched) ? { ...L, pal: STAGE_TWO_PAL[L.id] } : L);
/** The drawn materials and their colours, `fine` x 64 a side. */
function render(L, fine, stage, botched, capless, v, frame, R) {
  const quirk = PHOTO.has(L.id) ? null : uncannyOf(botched); // the photo bug is never touched
  if (quirk && hasBotchedBase(L.id)) { // a botched rebuild with a base of its own: a cute monster gone wrong, its quirk's parts on it (botchedParts.js)
    return { art: null, body: upscale(botchedGrid(L.id, quirk, frame >> 1), SPRITE * fine) };
  }
  if (quirk) { // a botched rebuild with no base yet: cel-shaded like Stage II, on a 64 or 128 grid, scaled up crisp (botchedArt.js)
    const art = spriteArt(L, Math.min(2, fine), stage, botched, capless, v, frame);
    return { art, body: upscale(uncanny(celShade(art, R), { quirk, beat: frame >> 1 }), SPRITE * fine) };
  }
  if (!gbaStage(L, stage, botched)) { const art = spriteArt(L, fine, stage, botched, capless, v, frame); return { art, body: shade(art, R) }; }
  const maxFine = isExtinct(L.id) ? 4 : 2;
  const art = spriteArt(L, Math.min(maxFine, fine), stage, botched, capless, v, frame);
  return { art, body: upscale(celShade(art, R), SPRITE * fine) };
}
const varietyOf = (style) => (style?.variety ? cleanVariety(style.variety) : null);
const palFor = (L, style, v, shiny = false) => {
  if (style?.bugskin?.pal) return style.bugskin.pal; // a bought skin is worn as sold
  const base = shiftPal(L.pal ?? DEFAULT_PAL, PHOTO.has(L.id) ? null : v);
  return (shiny || style?.shiny) ? shinyPal(base, L.id) : base;
};

/**
 * Builds the natural sprite grid: rows of hex colours (or null for transparent), 64 x `fine` a side. `evo` (1 or 2)
 * gives the evolved body instead, `botched` the one that went wrong.
 */
export function spriteGrid(bug, level, fine = 1, evo = 0, botched = false, variety = null, frame = 0, shiny = false) { // `botched`: the quirk word (drawn uncannily, botchedArt.js), or true for the plain old botched shape
  const L = stagedLook(lookOf(bug, evo ? undefined : level), evo, botched), v = variety && evo === 1 && !gbaStage(L, evo, botched) ? cleanVariety(variety) : null; // a botched Stage II only
  return render(L, fine, evo, botched, false, v, frame, ramps(palFor(L, null, v, shiny), PHOTO.has(L.id) ? null : v)).body;
}

const DEFAULT_PAL = ['#111111', '#333333', '#666666', '#999999', '#cc3333'];
const OFF = { ell() {}, line() {}, poly() {}, put() {}, sym() {}, hair() {} };
/** The species' own drawing. `only`: 'head' or 'body' draws just that half of it (an evolved bug wears them apart). */
function draw(target, L, only) {
  const head = only === 'body' ? OFF : target, c = only === 'head' ? OFF : target;
  const k = L.kind;
  if (k === 'grub' || k === 'legless-grub') {
    if (k === 'grub') for (let i = 0; i < 3; i++) c.line(29 + i * 5, 28 + i * 2, 28 + i * 4, 35 + i * 2, 'D', 2, false);
    [[37, 48], [44, 42], [46, 33], [41, 25], [32, 23], [25, 28]].forEach(([x, y]) => c.ell(x, y, 7, 7, 'W', false));
    head.ell(24, 35, 7, 6, 'D', false); spriteEye(head, 21, 34, 1.5);
    head.line(21, 40, 18, 44, 'D', 2, false); head.line(26, 40, 23, 44, 'D', 2, false);
  } else if (k === 'borer' || k === 'crawler' || k === 'jawed-larva') {
    const wideHead = k === 'jawed-larva' || (k === 'crawler' && L.jaws);
    if (k !== 'borer') for (let i = 0; i < 3; i++) { c.line(27, 25 + i * 5, 21, 27 + i * 5, 'D', 1); c.line(21, 27 + i * 5, 19, 30 + i * 5, 'D', 1); }
    for (let i = 7; i >= 0; i--) c.ell(32, 25 + i * 4, Math.max(3, 7 - Math.max(0, i - 4)), 3.5, i % 2 ? 'W' : 'L');
    c.ell(32, 21, k === 'borer' ? 9 : 6, 5, 'L'); head.ell(32, 15, wideHead ? 8 : 5, 5, 'D'); eyes(head, wideHead ? 26 : 28, 14, 1);
    head.line(29, 11, 26, wideHead ? 4 : 8, 'D', 2); head.line(26, wideHead ? 4 : 8, 29, wideHead ? 2 : 6, 'D', 1);
  } else if (k === 'caddisfly') {
    legs(c, { y: 35, spread: 0.65, long: 0.75 }); c.ell(32, 40, 4, 14, 'D');
    c.poly([[31, 24], [23, 28], [17, 54], [30, 57]], 'B'); c.line(28, 29, 22, 51, 'L', 1);
    for (let y = 34; y <= 51; y += 4) c.line(22 - (y - 34) * 0.15, y, 19 - (y - 34) * 0.15, y + 1, 'L', 1);
    head.ell(32, 22, 5, 5, 'D'); eyes(head, 28, 21, 1); antennae(head, { y: 18, len: 15, bend: 6 });
  } else if (['chafer', 'jewel', 'darkling', 'ground', 'dung', 'shield', 'frogleg'].includes(k)) {
    if (L.spray) { for (let i = 0; i < 7; i++) c.ell(32 + (i % 2 ? 6 : -6), 58 - i * 0.5, 3 + (i % 3), 2, 'W'); }
    const opt = k === 'jewel' ? { rx: 11, ry: 17, cy: 38 } : k === 'ground' ? { rx: 10, ry: 13, cy: 40, headY: 19 } : k === 'shield' ? { rx: 16, ry: 15, cy: 38, pron: 8 }
      : k === 'darkling' ? { rx: 13, ry: 15, cy: 39 } : k === 'frogleg' ? { rx: 10, ry: 13, cy: 34, headY: 15 } : {};
    KINDS.beetle(c, head, L, opt);
    if (L.horn === 'clypeal') { head.line(32, 14, 32, 6, 'A', 2, false); head.line(32, 6, 34, 3, 'A', 1, false); head.sym(28, 12, 'A'); }
    if (L.horn === 'tall') { head.poly([[30, 15], [34, 15], [32, 2]], 'A', false); }
    if (k === 'dung') c.poly([[22, 20], [42, 20], [36, 24], [28, 24]], 'A', true);
    if (k === 'shield') c.poly([[24, 22], [40, 22], [32, 32]], 'A', false);
  } else if (k === 'stag' || k === 'tiger' || k === 'longhorn') {
    legs(c, { y: 36, spread: k === 'tiger' ? 1.15 : 1, long: k === 'longhorn' ? 1.2 : 1 });
    if (k === 'longhorn') { head.line(28, 15, 16, 4, 'D', 1); head.line(16, 4, 6, 8, 'D', 1); }
    else antennae(head, { y: 15, len: 9 });
    c.ell(32, 41, k === 'tiger' ? 11 : 12, 15, 'B'); grooves(c, 41, k === 'tiger' ? 11 : 12, 15); for (let y = 30; y < 54; y++) c.put(31.5, y, 'S');
    c.ell(32, 25, 9, 5, 'B'); head.ell(32, 17, 7, 5, 'B'); eyes(head, 27, 16, 1.5);
    if (L.sheen) for (let y = 30; y < 46; y++) c.put(26 + (y - 30) * 0.1, y, 'H');
    // mandibles
    const m = L.jaws ? 'A' : 'B';
    if (k === 'longhorn') { head.line(28, 13, 22, 4, m, 2); head.line(22, 4, 26, 0, m, 1); head.sym(23, 7, 'o'); }
    else if (k === 'tiger') { head.line(29, 13, 25, 7, m, 2); head.line(25, 7, 30, 4, m, 1); head.sym(26, 9, 'o'); }
    else { head.line(29, 13, 24, 6, m, 2); head.line(24, 6, 27, 2, m, 1); head.sym(25, 7, 'S'); }
  } else if (k === 'weevil') {
    legs(c, { y: 40, long: 1.05 });
    c.ell(32, 42, 11, 13, 'B'); if (!L.neck) grooves(c, 42, 11, 13);
    if (L.neck) { head.line(32, 30, 32, 10, 'D', 4, false); head.ell(32, 9, 4, 3, 'D'); head.line(29, 8, 25, 4, 'D', 1); eyes(head, 29, 8, 1); }
    else { c.ell(32, 27, 7, 5, 'B'); head.ell(32, 20, 4, 4, 'B'); head.line(32, 22, 32, 12, 'D', 3, false); eyes(head, 29, 20, 1.5); head.line(30, 15, 24, 11, 'D', 1); }
    if (L.bands) [36, 44, 50].forEach((y) => { for (let x = 22; x <= 32; x++) c.sym(x, y, 'A'); });
    if (L.dots) [[26, 36], [32, 41], [25, 46], [30, 51], [32, 32]].forEach(([x, y]) => c.ell(x, y, 2, 2, 'A'));
    if (L.neck) for (let y = 32; y < 53; y++) c.put(31.5, y, 'S');
    if (L.neck) c.ell(32, 42, 10, 12, 'A');
  } else if (k === 'treehopper' || k === 'leafhopper') {
    legs(c, { y: 44, long: 0.8 });
    c.poly([[32, 22], [22, 34], [24, 52], [32, 56]], 'B'); head.ell(32, 30, 9, 6, 'B'); eyes(head, 25, 30, 1.5);
    if (L.globes) { head.line(32, 24, 32, 10, 'D', 1, false); head.line(32, 12, 22, 6, 'D', 1); [[22, 6], [27, 4], [20, 12]].forEach(([x, y]) => { head.ell(x, y, 2.5, 2.5, 'L'); }); head.ell(32, 9, 2, 2, 'L', false); }
    if (L.thorn) { head.poly([[26, 30], [38, 30], [34, 6], [31, 5]], 'B', false); for (let y = 10; y < 30; y += 3) head.put(31, y, 'A'); }
    if (L.stripes) for (let y = 36; y < 54; y += 4) for (let x = 24; x <= 32; x++) c.sym(x, y, 'A');
    if (k === 'leafhopper') head.ell(32, 26, 7, 4, 'L');
  } else if (k === 'lanternfly') {
    c.poly([[30, 26], [8, 40], [10, 52], [30, 46]], 'B'); // forewing
    c.ell(16, 46, 5, 4, 'A');
    legs(c, { y: 40, long: 0.7 });
    c.ell(32, 40, 5, 13, 'D'); head.ell(32, 25, 6, 5, 'B'); eyes(head, 27, 25, 1.5);
    if (L.snout === 'long') { head.line(32, 20, 32, 4, 'A', 3, false); for (let y = 6; y < 20; y += 4) head.put(31, y, 'L'); }
    else { head.ell(32, 14, 4, 7, 'L', false); head.line(32, 8, 28, 3, 'A', 1); head.line(32, 8, 32, 2, 'A', 1, false); head.sym(30, 5, 'A'); }
  } else if (k === 'assassin') {
    legs(c, { y: 38, spread: 1.2, long: 1.2 });
    c.ell(32, 42, 10, 13, 'B'); c.poly([[26, 26], [38, 26], [36, 32], [28, 32]], 'B', false); head.ell(32, 20, 4, 6, 'B'); eyes(head, 28, 19, 1.5);
    head.line(32, 14, 32, 8, 'D', 1, false); antennae(head, { y: 15, len: 12, bend: 6 });
    if (L.spots) { c.ell(26, 40, 3, 3, 'A'); }
    if (L.cloak) { [[26, 36], [32, 33], [37, 38], [24, 44], [31, 42], [38, 46], [28, 50], [35, 51]].forEach(([x, y], i) => { c.ell(x, y, 3, 2, i % 2 ? 'L' : 'D', false); }); c.ell(32, 42, 2, 2, 'A', false); }
  } else if (k === 'caddis') {
    c.ell(32, 40, 15, 15, 'L'); c.ell(32, 40, 10, 10, 'B'); c.ell(32, 40, 5, 5, 'L'); c.ell(32, 40, 2, 2, 'D');
    head.ell(32, 22, 6, 5, 'D'); eyes(head, 29, 21, 1); head.line(27, 25, 21, 30, 'D', 2); head.line(28, 26, 24, 33, 'D', 1);
  } else if (k === 'larva') {
    if (L.threads) for (const [x, n] of [[7, 6], [14, 9], [20, 5]]) { c.line(x, 4, x, 4 + n * 6, 'W', 1); for (let i = 1; i <= n; i++) c.ell(x, 4 + i * 6, 1.3, 1.3, 'L'); } // a glowworm's snares: silk lines beaded with glue
    for (let i = 0; i < 10; i++) c.ell(32, 14 + i * 4.6, 8 - (i > 7 ? (i - 7) * 1.5 : 0), 3, i % 2 ? 'B' : 'D');
    head.ell(32, 10, 6, 4, 'B'); eyes(head, 29, 10, 1);
    if (L.threads) c.ell(32, 55, 5, 4.5, 'A'); // its one light, at the tail
    else { head.ell(28, 7, 1.5, 1.5, 'A'); for (let i = 1; i < 10; i++) c.ell(25, 14 + i * 4.6, 1.5, 1, 'L'); } // a railroad worm's red head lamps, and the row down each side
  } else if (k === 'tree-lobster') {
    // Top-down Dryococelus australis, after the dorsal museum reference: a long thin segmented
    // body, a small head, long antennae, slim fore/mid legs, and thick curved spiny hind femora.
    const joint = (x0, y0, x1, y1, x2, y2, w1 = 2, w2 = 1) => {
      c.line(x0, y0, x1, y1, 'D', w1); c.line(x1, y1, x2, y2, 'D', w2);
      c.hair([[x2 - 1.2, y2 + 1.4], [x2, y2 + 0.2], [x2 + 1.1, y2 + 1.6]], 'D');
    };
    if (!NOLEGS) { // on a base of its own (variety), it leaves its legs at home
    joint(29, 20, 24, 14, 21, 8, 1, 1);           // fore
    joint(29, 28, 22, 30, 16, 34, 2, 1);           // mid
    c.line(29, 36, 20, 42, 'D', 4);                // hind femur, swollen
    c.line(20, 42, 15, 50, 'D', 3);
    c.line(15, 50, 13, 58, 'D', 2);                // hind tibia
    c.hair([[12, 59.5], [13, 58.2], [14.2, 59.7]], 'D');
    c.put(22, 40, 'A'); c.put(20, 43, 'A'); c.put(18, 46, 'A'); // femoral spines
    }
    // Body: small head, long thorax, eight tapering abdominal segments.
    head.ell(32, 8, 3.4, 3.6, 'B');
    eyes(head, 29, 8, 1);
    head.line(31, 5, 28, 1, 'D', 1);
    antennae(head, { x: 30, y: 5, len: 10, bend: 2 });
    c.ell(32, 13, 3.2, 3.2, 'B');                  // prothorax
    c.ell(32, 20.5, 4.2, 5.6, 'B');                // mesothorax
    c.ell(32, 28, 4.6, 3.8, 'B');                  // metathorax
    const abs = [4.6, 4.8, 4.6, 4.2, 3.7, 3.1, 2.4, 1.7];
    let ay = 32.2;
    abs.forEach((rx, i) => {
      const ry = 2.15;
      c.ell(32, ay, rx, ry, i % 2 ? 'B' : 'D');
      ay += 3.15;
    });
    c.line(31, 56, 31, 61, 'D', 1); c.line(33, 56, 33, 61, 'D', 1); // cerci
    // A short glossy gleam on the thorax only — a full-length zipper reads as a skeleton.
    for (let y = 16; y < 30; y += 2) c.put(32, y, 'L');
  } else if (k === 'mantis' || k === 'stick') {
    const wide = L.leaf;
    if (L.eyespot) { c.ell(19, 44, 10, 13, 'L'); c.ell(19, 44, 4, 4, 'A'); c.ell(19, 44, 2, 2, 'S'); }
    legs(c, { y: 40, spread: 1, long: 1.3, fore: k === 'mantis' ? 'raptor' : null });
    c.ell(32, 46, wide ? 12 : k === 'stick' ? 9 : 6, k === 'stick' ? 14 : 12, 'B');
    if (wide) c.poly([[24, 24], [40, 24], [36, 36], [28, 36]], 'B', false), c.poly([[22, 26], [24, 24], [28, 36], [22, 32]], 'B');
    c.line(32, 34, 32, 22, 'B', wide ? 5 : 3, false); // prothorax
    head.poly([[24, 12], [40, 12], [32, 21]], 'B', false); eyes(head, 25, 12, 2);
    if (k === 'mantis') { c.line(29, 24, 22, 30, 'B', 2); c.line(22, 30, 24, 18, 'B', 2); for (let y = 20; y < 29; y += 2) c.sym(25, y, 'A'); }
    if (L.cone) head.poly([[30, 11], [34, 11], [33, 1], [31, 1]], 'A', false);
    antennae(head, { x: 29, y: 10, len: 9, bend: 5, feather: L.cone });
    if (L.spines) for (let y = 34; y < 60; y += 3) { c.sym(22 + ((y / 3) % 2), y, 'A'); }
    if (k === 'stick') c.ell(32, 44, 4, 8, 'A', false);
  } else if (k === 'lacewing') {
    if (L.spoons) { c.line(28, 40, 14, 60, 'D', 1); c.ell(13, 59, 3, 2.5, 'A'); }
    c.poly([[30, 26], [6, 22], [4, 36], [30, 38]], 'W'); for (let x = 8; x < 30; x += 4) c.line(x, 24, x, 37, 'L', 1);
    c.ell(32, 40, 3, 13, 'B'); c.ell(32, 25, 4, 4, 'B'); head.ell(32, 19, 4, 3, 'A'); eyes(head, 29, 19, 1.5);
    antennae(head, { y: 16, len: 12, bend: 4 }); legs(c, { y: 30, spread: 0.5, long: 0.7 });
  } else if (k === 'waterbug') {
    const rx = L.oars ? 9 : 14; // the rowers (a backswimmer, a water boatman) are slim, with oar legs and no grabbing arms
    legs(c, { y: 44, spread: L.oars ? 0.9 : 1.3, long: L.oars ? 0.8 : 1.1, fore: 'raptor' });
    if (L.oars) { c.line(23, 46, 5, 43, 'D', 2); c.ell(5, 43, 3.5, 1.6, 'A'); }
    else { c.line(24, 30, 14, 26, 'D', 3); c.line(14, 26, 18, 16, 'D', 2); c.line(18, 16, 22, 15, 'A', 1); }
    c.ell(32, 42, rx, 16, 'B'); grooves(c, 42, rx, 16); for (let y = 34; y < 57; y++) c.put(31.5, y, 'S'); c.ell(32, 26, rx - 4 + (L.oars ? 3 : 0), 5, 'B'); head.ell(32, 20, 5, 4, 'B'); eyes(head, 27, 19, 2);
  } else if (k === 'ant') {
    if (L.wings) { c.poly([[29, 25], [13, 33], [9, 50], [18, 55], [28, 38]], 'W'); c.line(27, 28, 13, 48, 'L', 1); } // a wasp's wings, swept back
    legs(c, { y: 30, spread: 1.15, long: 1.15 });
    if (L.thighs) { c.line(25, 30, 11, 32, 'A', 2); c.line(26, 36, 15, 45, 'A', 2); } // red thighs on the back two pairs
    head.line(29, 12, 22, 6, 'D', 1); head.line(22, 6, 16, 10, 'D', 1); // elbowed antennae
    c.ell(32, 47, 8, 10, 'B'); band(c, 47, 8, 10, [44, 49]); // the gaster
    if (L.goo) c.ell(32, 47, 5, 6.5, 'A'); // what an exploding ant keeps in it
    c.poly([[31, 56], [33, 56], [32, 61]], 'A', false); // and its sting
    c.ell(32, 35, 2.5, 2.5, 'D'); // the waist
    c.ell(32, 28, 5, 6, 'B'); head.ell(32, 16, 6.5, 6, 'B'); eyes(head, 27, 16, 1.5);
    if (L.fuzz) { c.ell(32, 28, 4, 5, 'A'); c.ell(32, 44, 6.5, 3.5, 'A'); c.ell(32, 52, 5, 2.5, 'A'); } // velvet: red on the thorax and in bands across the gaster
    if (L.trap) { head.line(29, 11, 17, 9, 'A', 2); head.line(17, 9, 15, 6, 'A', 1); head.hair([[30, 10], [28, 4]], 'D'); } // jaws held open at 180 degrees, and a trigger hair
    else { head.line(29, 10, 26, 6, 'A', 2); head.line(26, 6, 30, 4, 'A', 1); } // mandibles
  } else if (k === 'antlion') {
    legs(c, { y: 32, spread: 0.85, long: 0.7 });
    c.ell(32, 44, 12, 13, 'B'); band(c, 44, 12, 13, [37, 42, 47, 52]); // a very plump abdomen
    for (const [x, y] of [[21, 38], [19, 45], [21, 52]]) c.hair([[x, y], [x - 3, y + 1]], 'D'); // bristles
    c.ell(32, 29, 6, 4.5, 'B'); head.ell(32, 21, 5.5, 4.5, 'D'); eyes(head, 28, 20, 1); // a small thorax and a flat head
    head.line(29, 18, 21, 13, 'A', 2); head.line(21, 13, 21, 6, 'A', 1); head.line(21, 6, 25, 3, 'A', 1); // sickle jaws
  } else if (k === 'moth') {
    c.poly([[30, 24], [4, 30], [8, 50], [29, 44]], 'B'); c.poly([[29, 40], [12, 50], [18, 58], [30, 52]], 'L'); // forewing over hindwing
    c.poly([[25, 30], [12, 34], [20, 42]], 'W'); // the clear window in the forewing
    for (const [x, y] of [[9, 37], [15, 45]]) c.ell(x, y, 1.5, 1.5, 'A');
    c.ell(32, 40, 4, 14, 'L'); band(c, 40, 4, 14, [34, 38, 42, 46]); // a furry body
    head.ell(32, 24, 5, 4, 'D'); eyes(head, 28, 23, 1.5); antennae(head, { y: 20, len: 12, bend: 6, feather: true });
  } else if (k === 'cicada') {
    legs(c, { y: 30, spread: 0.8, long: 0.8 });
    c.poly([[26, 24], [16, 30], [13, 46], [19, 62], [27, 57]], 'W'); // long glassy wings, folded back past the tail
    c.line(25, 27, 17, 44, 'L', 1); c.line(17, 44, 21, 60, 'L', 1); c.line(24, 34, 23, 55, 'L', 1); // their veins
    c.ell(32, 38, 7, 13, 'B'); band(c, 38, 7, 13, [34, 39, 44, 48]);
    c.ell(32, 25, 10, 6, 'B'); head.ell(32, 17, 9, 4.5, 'D'); eyes(head, 26, 17, 2); // a broad head, the eyes set wide
    head.ell(32, 14, 1.5, 1.5, 'A', false); antennae(head, { x: 29, y: 13, len: 4, bend: 2 });
  } else if (k === 'skater') {
    if (!NOLEGS) {
    c.line(29, 26, 13, 11, 'D', 1); c.line(13, 11, 5, 13, 'D', 1); // short forelegs
    c.line(28, 32, 7, 30, 'D', 1); c.line(7, 30, 1, 22, 'D', 1); // the middle legs it rows with
    c.line(28, 38, 11, 52, 'D', 1); c.line(11, 52, 5, 61, 'D', 1); // hind legs, trailing
    for (const [x, y] of [[4, 14], [2, 21], [6, 61]]) c.ell(x, y, 2.5, 1, 'W'); // dimples where its feet rest on the water
    }
    c.ell(32, 34, 5, 9, 'B'); c.ell(32, 33, 2.5, 6, 'L'); head.ell(32, 23, 4, 3.5, 'B'); eyes(head, 28, 22, 1.5);
    antennae(head, { x: 30, y: 20, len: 8, bend: 5 });
  } else if (k === 'roach') {
    legs(c, { y: 34, spread: 1.05, long: 0.9 });
    head.line(29, 12, 20, 2, 'D', 1); head.line(20, 2, 8, 6, 'D', 1); // long antennae
    c.ell(32, 42, 12, 16, 'B'); band(c, 42, 12, 16, [33, 38, 43, 48, 53]); for (let y = 30; y < 57; y++) c.put(31.5, y, 'S'); // armoured segments, no wings
    c.ell(32, 22, 11, 7, 'D'); c.ell(27, 21, 2, 1.5, 'B'); // the shield over its head, with the male's two bumps
    head.ell(32, 14, 4, 3, 'D'); eyes(head, 29, 14, 1);
  } else if (k === 'dragonfly') {
    c.poly([[30, 23], [3, 15], [1, 23], [29, 29]], 'W'); c.poly([[30, 30], [4, 33], [2, 42], [29, 36]], 'W'); // two pairs of wings, held straight out
    c.line(29, 25, 4, 18, 'L', 1); c.line(29, 32, 5, 36, 'L', 1); // the leading vein of each
    for (let x = 8; x < 28; x += 5) { c.hair([[x, 17 + (x - 3) * 0.24], [x + 1, 24 + (x - 3) * 0.2]], 'L'); c.hair([[x, 34 - (x - 4) * 0.1], [x + 1, 41 - (x - 4) * 0.22]], 'L'); } // and the net of veins it is named for
    for (const [x, y] of [[6, 18], [7, 36]]) c.ell(x, y, 2, 1, 'A'); // a dark spot near each tip
    legs(c, { y: 24, spread: 0.45, long: 0.5, fore: 'raptor' }); // its front pair is tucked under the head
    c.ell(32, 44, 2.6, 18, 'B'); band(c, 44, 2.6, 18, [31, 36, 41, 46, 51, 56]); // a long, thin abdomen
    c.ell(32, 27, 5, 6.5, 'B'); // the thorax the wings hang from
    head.ell(32, 16, 6, 4.5, 'D'); eyes(head, 27, 15, 2.5); // a head that is mostly eyes
  } else if (k === 'cricket') {
    legs(c, { y: 36, spread: 0.8, long: 0.75, fore: 'raptor' });
    c.line(26, 24, 17, 21, 'B', 4); c.poly([[18, 16], [10, 14], [8, 22], [12, 26], [18, 24]], 'A'); // shovel forelegs
    c.line(30, 58, 26, 63, 'D', 1); // cerci
    c.ell(32, 46, 7, 13, 'L'); band(c, 46, 7, 13, [42, 46, 50, 54]);
    c.ell(32, 36, 6, 6, 'W'); c.ell(32, 25, 8, 8, 'B'); // short wings under a big collar
    head.ell(32, 15, 5, 4, 'B'); eyes(head, 28, 14, 1.5); antennae(head, { y: 12, len: 7, bend: 4 });
  } else if (k === 'snail') {
    // Coiled spiral shell on a soft gliding foot with twin eyestalks (wheel-exclusive rare snails).
    c.ell(32, 47, 13, 6, 'D', false);
    c.ell(32, 45, 11, 5, 'L', false);
    c.ell(35, 34, 14, 13, 'B', false);
    c.ell(36, 33, 10, 9.5, 'D', false);
    c.ell(37, 33, 7, 6.5, 'L', false);
    c.ell(38, 33, 3.6, 3.4, 'A', false);
    if (L.bands) {
      c.line(23, 31, 45, 29, 'A', 1.6, false);
      c.line(24, 38, 46, 37, 'L', 1.4, false);
    }
    if (L.spots) {
      c.ell(29, 28, 2.2, 2, 'L', false);
      c.ell(43, 31, 2, 1.8, 'A', false);
      c.ell(33, 41, 2.2, 1.8, 'L', false);
    }
    head.ell(19, 41, 5.5, 4.8, 'L', false);
    head.line(18, 37, 14, 28, 'D', 1.5, false);
    head.line(21, 37, 20, 27, 'D', 1.5, false);
    head.ell(14, 27, 2.2, 2.2, 'L', false);
    head.ell(20, 26, 2.2, 2.2, 'L', false);
    head.ell(14, 27, 1.1, 1.1, 'D', false);
    head.ell(20, 26, 1.1, 1.1, 'D', false);
    if (L.id === 'cypraea') {
      // Golden Cowrie: a smooth egg-shaped porcelain dome (no visible spire) with a pale dorsal seam,
      // a glossy highlight streak, and a dark velvety mantle curling up over both sides of the shell.
      c.ell(32, 47, 15, 6, 'D', false);
      c.ell(32, 46, 13, 4.5, 'L', false);
      c.ell(35, 34, 16, 12, 'D', false);
      c.ell(35, 33.5, 14.5, 10.5, 'B', false);
      c.ell(35, 33, 11, 8, 'L', false);
      c.line(24, 33, 46, 33, 'A', 1.2, false);
      c.line(28, 27, 36, 25.5, 'A', 1.8, false);
      c.put(39, 25, 'A'); c.put(40, 25, 'A');
      c.ell(21.5, 36, 3.2, 8, 'D', false);
      c.ell(49, 35, 3, 8, 'D', false);
      for (const y of [31, 35, 39]) c.put(21.5, y, 'L');
      head.ell(17, 43, 6, 4.5, 'L', false);
      head.line(15, 40, 10, 33, 'D', 1.4, false);
      head.line(18, 39.5, 17, 32, 'D', 1.4, false);
      head.ell(10, 32, 2, 2, 'L', false);
      head.ell(17, 31, 2, 2, 'L', false);
      head.ell(10, 32, 1, 1, 'D', false);
      head.ell(17, 31, 1, 1, 'D', false);
    } else if (L.id === 'papustyla') {
      // Emerald Green Snail: a tall conical jewel-green spire of stacked whorls with a pale golden lip and band.
      c.ell(32, 48, 14, 5.5, 'D', false);
      c.ell(31, 46.5, 12, 4, 'L', false);
      c.poly([[36, 11], [25, 40], [47, 40]], 'D', false);
      c.poly([[36, 14], [27.5, 38.5], [44.5, 38.5]], 'B', false);
      c.ell(36, 41, 12, 8, 'D', false);
      c.ell(36, 40.5, 10.5, 6.8, 'B', false);
      c.line(31, 22, 41, 21, 'L', 1.6, false);
      c.line(29, 28, 43, 27, 'L', 1.6, false);
      c.line(27.5, 34, 44.5, 33, 'A', 1.4, false);
      c.ell(36, 13, 2.2, 2.2, 'A', false);
      c.line(27, 45, 46, 45, 'A', 1.8, false);
      c.ell(45.5, 41, 2, 5, 'A', false);
      c.line(32, 18, 33, 30, 'L', 1.2, false);
      head.ell(18, 43, 5.5, 4.5, 'L', false);
      head.line(17, 39, 12, 29, 'D', 1.4, false);
      head.line(20, 39, 19, 28, 'D', 1.4, false);
      head.ell(12, 28, 2.1, 2.1, 'L', false);
      head.ell(19, 27, 2.1, 2.1, 'L', false);
      head.ell(12, 28, 1, 1, 'D', false);
      head.ell(19, 27, 1, 1, 'D', false);
    }
  } else if (k === 'louse') {
    // A cute, flattened little louse: short legs, straw body, a tiny pilgrim hat and a turkey wattle.
    legs(c, { y: 40, spread: 0.7, long: 0.5 });
    c.poly([[32, 48], [22, 58], [26, 52]], 'A'); // a little tail fan (mirrored)
    c.ell(32, 42, 11, 9, 'B'); band(c, 42, 11, 9, [38, 42, 46]); // flattened abdomen
    c.ell(32, 32, 8, 6, 'B'); // thorax
    head.ell(32, 24, 6, 5, 'B');
    eyes(head, 28, 23, 1.7);
    antennae(head, { y: 20, len: 5, bend: 3 });
    head.ell(32, 28, 1.6, 2.2, 'A', false); // red wattle
    head.ell(32, 17, 8, 1.5, 'D', false); // capotain brim
    head.ell(32, 13, 5, 4, 'D', false); // crown
    head.ell(32, 17, 1.7, 1.2, 'Y', false); // gold buckle
  } else if (k === 'millipede') {
    // Arthropleura: S-curved anthracite colossus with 12 diplosegments, wing-like paranota, carinae & jointed legs.
    const segs = 12;
    for (let i = segs - 1; i >= 0; i--) {
      const t = i / (segs - 1);
      const y = 20 + t * 37;
      const cx = 32 + Math.sin(t * Math.PI * 1.65) * 4.2;
      const w = i < 2 ? 12 + i * 1.5 : i > 8 ? 14 - (i - 8) * 2.1 : 15.2;
      if (!NOLEGS) {
        c.line(cx - w + 1, y, cx - w - 5, y + 1.8, 'D', 1.4, false); c.line(cx - w - 5, y + 1.8, cx - w - 6, y + 4.2, 'A', 1, false);
        c.line(cx + w - 1, y, cx + w + 5, y + 1.8, 'D', 1.4, false); c.line(cx + w + 5, y + 1.8, cx + w + 6, y + 4.2, 'A', 1, false);
        if (c.f >= 2 && i > 0) {
          c.hair([[cx - w + 1.5, y - 1.3], [cx - w - 4, y + 0.3], [cx - w - 5, y + 2.3]], 'D', false);
          c.hair([[cx + w - 1.5, y - 1.3], [cx + w + 4, y + 0.3], [cx + w + 5, y + 2.3]], 'D', false);
        }
      }
      c.poly([[cx - w - 2, y + 0.8], [cx - w + 4, y - 2.3], [cx + w - 4, y - 2.3], [cx + w + 2, y + 0.8], [cx + w - 2, y + 2.8], [cx - w + 2, y + 2.8]], i % 2 ? 'B' : 'D', false);
      c.ell(cx, y - 0.1, 5.2, 2.4, 'L', false);
      c.line(cx - w * 0.56, y + 1.3, cx + w * 0.56, y + 1.3, 'A', 1, false);
      c.hair([[cx - w + 3.5, y - 0.6], [cx + w - 3.5, y - 0.6]], 'T', false);
      c.hair([[cx - 2.5, y - 1.4], [cx - 2.5, y + 1.4]], 'T', false);
      c.hair([[cx + 2.5, y - 1.4], [cx + 2.5, y + 1.4]], 'T', false);
      c.hair([[cx - 1.2, y - 0.8], [cx + 1.2, y - 0.8]], 'I', false);
    }
    c.ell(35, 58, 7, 3, 'D', false);
    c.hair([[31, 58], [39, 58]], 'T', false);
    head.poly([[21, 18], [43, 18], [40, 10], [24, 10]], 'B', false);
    head.ell(32, 15, 10, 5.5, 'B');
    head.hair([[23, 12.5], [41, 12.5]], 'T', false);
    head.line(26, 11, 20, 4, 'D', 1.5); head.line(20, 4, 16, 6, 'A', 1.1);
    if (c.f >= DETAIL) for (const [ax, ay] of [[24, 8.5], [22, 6], [18, 4.8]]) head.ell(ax, ay, 0.85, 0.85, 'A');
    eyes(head, 25.5, 15, 1.7);
  } else if (k === 'trilobite') {
    // Isotelus rex: wide Ordovician horseshoe cephalon, facial sutures, faceted eye lobes, 8 thoracic pleura & pygidium.
    if (!NOLEGS) {
      for (const y of [28, 33, 38, 43, 48]) { c.line(20, y, 11, y + 2.4, 'D', 1.3); c.line(11, y + 2.4, 9, y + 4.2, 'A', 0.9); }
    }
    c.ell(32, 51, 14, 8, 'B');
    c.ell(32, 51, 10.5, 5.5, 'B');
    c.hair([[20, 52], [25, 56], [39, 56], [44, 52]], 'T', false);
    for (const [rx0, ry0, rx1, ry1] of [[24, 49, 19, 54], [27, 52, 23, 57]]) c.hair([[rx0, ry0], [rx1, ry1]], 'T');
    c.line(24, 52, 40, 52, 'S', 1, false);
    for (let i = 0; i < 8; i++) {
      const y = 25.5 + i * 3.25, w = 16.8 - i * 0.48;
      c.poly([[32 - w - 2, y + 1.8], [32 - w + 4, y - 1.6], [32 + w - 4, y - 1.6], [32 + w + 2, y + 1.8], [32 - w + 2, y + 2.0]], i % 2 ? 'L' : 'B', false);
      c.hair([[32 - w * 0.82, y + 0.5], [32 - w * 0.28, y - 0.5]], 'T');
      c.hair([[32 - w * 0.78, y + 1.1], [32 - w * 0.25, y + 1.1]], 'S');
    }
    c.ell(32, 38.5, 5.4, 14, 'B');
    c.hair([[29, 28], [29, 49]], 'T');
    for (const y of [28, 32, 36, 40, 44, 48]) { c.put(31.5, y, 'A'); c.hair([[30.5, y - 0.5], [32.5, y - 0.5]], 'I', false); }
    head.ell(32, 18, 18, 8.3, 'B');
    head.poly([[15, 19], [7, 38], [18, 25]], 'D'); // swept genal horns
    head.line(15, 21, 9, 36, 'A', 1);
    head.hair([[14, 21], [9.5, 34]], 'T');
    head.ell(32, 18, 5.8, 6.2, 'L');
    head.hair([[29, 11], [27.5, 16], [28.5, 22]], 'T'); // opisthoparian facial sutures
    head.ell(24.5, 17, 2.9, 2.2, 'A'); // crescentic holochroal eye lobe
    if (c.f >= DETAIL) {
      head.hair([[22.5, 16], [22.5, 18]], 'T');
      head.hair([[23.5, 15.8], [23.5, 18.2]], 'T');
      head.hair([[22, 17], [24, 17]], 'T');
    }
    head.hair([[29, 14], [34, 14]], 'I', false);
    eyes(head, 26, 17, 1.7);
  } else if (k === 'lobopod') {
    // Hallucigenia sparsa: Cambrian lobopodian with 7 pairs of cone-in-cone dorsal spines, annulations & clawed legs.
    for (let i = 0; i < 7; i++) {
      const y = 21 + i * 4.8, tipX = 11 - Math.sin(i * 0.45) * 4, tipY = y - 8 + i * 0.8;
      c.poly([[27, y - 1], [tipX, tipY], [27, y + 2]], 'A');
      c.ell(26, y, 2.1, 1.6, 'L');
      c.hair([[25, y - 0.8], [tipX + 2, tipY + 1]], 'I');
      for (const f of [0.28, 0.52, 0.74]) {
        const px = 26.5 + (tipX - 26.5) * f, py = y + (tipY - y) * f;
        c.hair([[px + 0.5, py - 1.2 * (1 - f)], [px - 1.1, py + 0.2], [px + 0.5, py + 1.2 * (1 - f)]], 'T');
      }
      if (!NOLEGS && i < 6) {
        c.line(27, y + 2, 20, y + 6, 'D', 1.4);
        c.line(20, y + 6, 17, y + 9, 'A', 1);
        c.hair([[17.2, y + 8.8], [15.5, y + 10]], 'A');
        c.hair([[17.8, y + 9.2], [17.4, y + 10.6]], 'A');
      }
    }
    for (let i = 0; i < 10; i++) c.ell(32, 20.5 + i * 3.7, 5.2 - (i > 7 ? (i - 7) * 0.8 : 0), 2.7, i % 2 ? 'B' : 'L');
    c.ell(32, 38, 5, 12.5, 'B');
    for (let y = 23; y <= 52; y += 2.5) c.hair([[28.2, y], [35.8, y]], 'T', false);
    c.ell(32, 55, 3.8, 3, 'D');
    head.ell(32, 14, 6.5, 5.5, 'B');
    if (c.f >= 2) { head.hair([[26, 17.5], [22, 19.5]], 'D'); head.hair([[26, 19.5], [22.5, 21.5]], 'D'); }
    head.ell(32, 8.5, 3.1, 2.1, 'A'); // needle-toothed circumoral mouth ring
    head.hair([[30, 8.5], [34, 8.5]], 'T', false);
    head.hair([[32, 7], [32, 10]], 'T', false);
    eyes(head, 28, 14, 1.6);
  } else if (k === 'queen-ant') {
    // Titanomyrma: Eocene giant queen with venated amber wings, mesosomal sutures, petiole, banded gaster & ocelli.
    c.poly([[28, 24], [4, 11], [3, 24], [25, 31]], 'W');
    c.line(27, 25, 6, 15, 'A', 1);
    c.ell(8.5, 14.5, 2.2, 1.1, 'D'); // pterostigma spot
    c.hair([[24, 25.5], [8, 19.5], [14, 24], [25, 27]], 'T');
    c.hair([[19, 21], [11, 14.5]], 'T');
    c.hair([[14, 20], [8, 23]], 'T');
    c.hair([[22, 23], [12, 18]], 'I');
    c.poly([[27, 32], [7, 34], [9, 45], [26, 40]], 'W');
    c.hair([[25, 34], [10, 38], [15, 42], [25, 39]], 'T');
    if (!NOLEGS) { legs(c, { y: 31, spread: 0.9, long: 0.9 }); c.hair([[23, 27], [15, 22]], 'T'); }
    c.ell(32, 48, 10.2, 11.6, 'B'); // 5-tergite swollen royal gaster
    band(c, 48, 10.2, 11.6, [41, 45, 49, 53]);
    for (const y of [43, 47, 51]) { c.line(24.5, y, 39.5, y, 'A', 1.3, false); c.hair([[24, y + 1.2], [40, y + 1.2]], 'T', false); }
    c.hair([[27, 42], [26, 49]], 'I');
    c.poly([[30.5, 59], [33.5, 59], [32, 62.2]], 'A', false); // acidopore sting-tip
    c.ell(32, 37, 3.2, 2.5, 'D'); // petiole node
    c.ell(32, 28, 8.2, 7.5, 'B'); c.ell(32, 27, 4.6, 4.5, 'L'); // broad winged mesosoma
    c.hair([[28, 22], [30, 30]], 'T'); // Mayrian furrows
    head.ell(32, 16, 7.6, 5.6, 'B');
    head.poly([[27, 12], [25, 5], [30, 8], [29, 12]], 'A'); // heavy serrated queen mandibles
    head.hair([[27, 6.5], [29, 8.5], [28, 10.5]], 'T');
    head.line(27, 11, 21, 5, 'D', 1.2);
    if (c.f >= DETAIL) { for (const [ox, oy] of [[30.5, 13], [32, 11.8], [33.5, 13]]) head.ell(ox, oy, 0.55, 0.55, 'A', false); }
    eyes(head, 27, 16, 1.8);
  } else if (k === 'flea') {
    // Pseudopulex: flat dinosaur-louse with splayed grasping legs, branching blood capillaries, pronotal comb & stylet.
    if (!NOLEGS) {
      c.line(26, 28, 13, 21, 'D', 1.8); c.line(13, 21, 8, 13, 'D', 1.3); c.line(8, 13, 11, 10, 'A', 1);
      c.line(23, 36, 9, 36, 'D', 2); c.line(9, 36, 5, 45, 'D', 1.4); c.line(5, 45, 9, 48, 'A', 1);
      c.line(24, 44, 12, 53, 'D', 2.2); c.line(12, 53, 10, 61, 'D', 1.5); c.line(10, 61, 14, 61, 'A', 1);
      c.hair([[15, 22], [13.5, 19.5]], 'A'); c.hair([[10.5, 36], [8.5, 39]], 'A'); c.hair([[14, 51], [12, 54]], 'A'); // tibial spurs
    }
    c.ell(32, 43, 13.4, 14.3, 'B');
    c.ell(32, 43, 7.4, 8.4, 'A'); // glowing blood meal core
    c.hair([[28, 39], [23, 34], [21, 32]], 'A');
    c.hair([[27, 44], [21, 44], [19.5, 46]], 'A');
    c.hair([[28, 48], [24, 52], [23, 55]], 'A'); // branching blood capillaries
    c.hair([[29, 38], [28, 43]], 'I');
    band(c, 43, 13.4, 14.3, [34, 38, 42, 46, 50]);
    for (const [x, y] of [[21, 35], [19, 41], [19, 47], [21, 53]]) c.poly([[x, y - 1], [x - 4.5, y + 1.5], [x + 1, y + 2]], 'A');
    c.ell(32, 26, 9, 5, 'D');
    for (const cx of [25, 27.5, 30]) c.hair([[cx, 23], [cx - 0.8, 26]], 'A'); // pronotal ctenidium comb teeth
    head.ell(32, 18, 6.2, 5, 'B');
    head.line(32, 13, 32, 2.5, 'A', 2.2, false);
    head.hair([[29.5, 15], [27.5, 9]], 'D'); // maxillary palps
    head.sym(30.5, 6, 'A'); head.sym(30.5, 9.5, 'A'); // serrated piercing stylet
    head.hair([[32, 4], [32, 12]], 'T', false);
    eyes(head, 28, 18, 1.6);
  } else if (k === 'tailed-spider') {
    // Chimerarachne yingi: amber arachnid with 4 spider leg pairs, tergite plates, spinnerets & sensory whip tail.
    if (!NOLEGS) {
      c.line(25, 22, 12, 16, 'D', 1.6); c.line(12, 16, 7, 10, 'D', 1.2);
      c.line(24, 25, 9, 25, 'D', 1.6); c.line(9, 25, 4, 30, 'D', 1.2);
      c.line(24, 29, 10, 35, 'D', 1.6); c.line(10, 35, 6, 43, 'D', 1.2);
      c.line(25, 33, 13, 44, 'D', 1.6); c.line(13, 44, 11, 53, 'D', 1.2);
      for (const [kx, ky] of [[12, 16], [9, 25], [10, 35], [13, 44]]) c.hair([[kx, ky - 0.8], [kx, ky + 0.8]], 'L'); // patella joint gleam
    }
    // whip flagellum tail + rear spinnerets
    c.line(32, 44, 36, 51, 'D', 2, false);
    c.line(36, 51, 33, 57, 'B', 1.5, false);
    c.line(33, 57, 43, 61, 'A', 1.2, false);
    for (const [tx, ty] of [[34.5, 48], [35.5, 52], [33.5, 56], [37, 58.5], [40.5, 60]]) c.line(tx, ty, tx + 2.3, ty + 1, 'A', 1, false);
    c.hair([[32, 44], [36, 51], [33, 57], [43, 61]], 'T', false);
    c.ell(32, 36, 9.6, 9.1, 'B');
    band(c, 36, 9.6, 9.1, [30.5, 34, 37.5, 41]);
    for (const y of [32, 36, 40]) { c.hair([[26, y], [38, y]], 'T', false); c.hair([[29, y - 1]], 'S'); }
    c.hair([[27.5, 32], [27.5, 36]], 'I');
    c.poly([[29, 44], [27, 48.5], [31, 46]], 'A'); // paired spinnerets
    c.hair([[29, 45], [27.5, 48]], 'L');
    head.ell(32, 21, 7.2, 6, 'B');
    head.hair([[27, 22], [31.5, 20.5]], 'T'); head.hair([[28, 19], [31.5, 20.5]], 'T'); // radial foveal carapace grooves
    head.line(29, 15, 28, 10, 'A', 2); // cyan-tipped chelicera fangs
    head.hair([[29, 14.5], [28.2, 10.5]], 'T');
    head.line(26, 17, 22, 11, 'L', 1.4); // pedipalps
    eyes(head, 28, 20, 1.6);
  } else if (k === 'eurypterid') {
    // Jaekelopterus: colossal serrated bolt-cutter claws (alternating denticles), scaled tergites, paddles & keeled telson.
    if (!NOLEGS) {
      c.line(24, 25, 16, 21, 'D', 1.6); c.line(16, 21, 11, 16, 'D', 1.2);
      c.poly([[24, 27], [8, 29], [5, 36], [16, 36], [25, 31]], 'A'); // broad toothed oar-paddle
      c.hair([[23, 29], [10, 32.5]], 'T'); c.hair([[18, 28], [16, 35]], 'T'); c.hair([[12, 29], [10, 35.5]], 'T');
      c.line(25, 34, 15, 42, 'D', 1.6);
    }
    c.poly([[32, 46], [24, 54], [32, 62], [40, 54]], 'A', false); // keeled rudder telson
    c.line(32, 47, 32, 60, 'D', 1.2, false);
    c.hair([[31.5, 48], [31.5, 59]], 'I', false);
    for (let i = 0; i < 8; i++) {
      const y = 26 + i * 2.95, w = 11.4 - i * 0.72;
      c.poly([[32 - w - 2, y + 1.4], [32 - w + 2, y - 1.8], [32 + w - 2, y - 1.8], [32 + w + 2, y + 1.4], [32, y + 2.2]], i % 2 ? 'B' : 'L', false);
      c.hair([[32 - w * 0.72, y + 0.2], [32 - w * 0.35, y - 0.6], [32, y + 0.4], [32 + w * 0.35, y - 0.6], [32 + w * 0.72, y + 0.2]], 'T', false); // cuticular scale chevrons
    }
    head.poly([[19, 24], [45, 24], [41, 14], [23, 14]], 'B', false);
    head.ell(32, 19, 7, 5, 'B', false);
    head.hair([[22, 16], [42, 16]], 'T', false);
    if (c.f >= DETAIL) head.ell(31.5, 19.5, 0.7, 0.7, 'A', false); // median ocelli tubercle
    head.poly([[26, 15], [18, 7], [21, 2], [25, 4], [28, 13]], 'A'); // giant toothed chelicerae
    head.sym(24, 6, 'L'); head.sym(25, 9, 'L'); head.sym(23, 4.5, 'L');
    head.hair([[25.5, 6.5], [27, 11]], 'T');
    head.hair([[20, 6], [22, 3.5]], 'I');
    eyes(head, 26, 18, 1.8);
  } else if (k === 'scorpion') {
    // Pulmonoscorpius: Devonian giant scorpion with carinate pincer claws, pectine combs & keeled venom stinger.
    if (!NOLEGS) legs(c, { y: 34, spread: 0.98, long: 0.85 });
    c.ell(32, 36, 9.6, 11.2, 'B');
    band(c, 36, 9.6, 11.2, [29, 33, 37, 41]);
    c.hair([[24.5, 31], [39.5, 31]], 'T', false); c.hair([[24, 36], [40, 36]], 'T', false);
    c.line(26, 33, 38, 33, 'A', 1, false);
    c.poly([[25, 44], [20, 47], [24, 48], [28, 45]], 'L'); // ventral pectine sensory fins
    c.hair([[21.5, 47], [25.5, 45]], 'T');
    for (const [tx, ty, rx, ry, m] of [[33, 49, 4.5, 3.4, 'D'], [38, 53.5, 4, 3.2, 'B'], [44.5, 52.5, 3.6, 3, 'D'], [49, 48, 3.3, 3, 'B']]) {
      c.ell(tx, ty, rx, ry, m, false);
      c.hair([[tx - rx * 0.6, ty], [tx + rx * 0.6, ty]], 'T', false);
    }
    c.ell(50, 41.5, 3.5, 3.3, 'A', false); c.poly([[49, 39], [43.5, 34.5], [47, 40]], 'A', false); // glowing stinger bulb
    c.hair([[45, 35.5], [49, 39.5]], 'I', false);
    head.ell(32, 20, 8.6, 6.2, 'B');
    head.hair([[26, 17], [31.5, 19], [37, 17]], 'T', false); // superciliary brow ridges
    head.line(24, 21, 14, 15, 'B', 2.8);
    head.poly([[15, 16], [10, 9], [16, 6], [21, 11], [19, 15]], 'A'); // broad carinate crusher pincer
    head.hair([[12, 9.5], [18, 13.5]], 'T');
    head.line(18, 10, 22, 11, 'L', 1.4);
    head.hair([[19, 10.2], [21.5, 10.8]], 'T');
    eyes(head, 27, 19, 1.7);
  } else if (k === 'debris-larva') {
    // A lacewing larva underneath a basket of forked fern hairs.
    legs(c, { y: 31, spread: 1.25 });
    for (let i = 7; i >= 0; i--) c.ell(31.5, 24 + i * 4, 11 - i * 0.65, 4, 'D');
    for (const [x, y, r] of [[20, 28, 6], [24, 36, 8], [16, 41, 5], [22, 47, 7], [28, 51, 6], [28, 30, 7]]) {
      c.ell(x, y, r, r, 'B');
      c.line(x + 3, y + 2, x - 6, y - 6, 'L', 2);
      for (const t of [0, 3, 6]) c.line(x + 2 - t, y + 1 - t, x - 3 - t, y - t, 'L');
      c.hair([[x - 1, y + 2], [x - 7, y + 5]], 'A');
    }
    head.ell(31.5, 19, 9, 7, 'D');
    head.poly([[24, 16], [19, 10], [24, 3], [23, 10], [28, 14]], 'A');
    eyes(head, 26, 18, 2.2);
  } else if (k === 'pollen-beetle') {
    KINDS.beetle(c, head, L, { cy: 39, rx: 9.5, ry: 17, pron: 5 });
    c.poly([[30, 24], [23, 26], [25, 48], [29, 51]], 'D');
    c.hair([[26, 27], [27, 40], [28, 45]], 'A');
    for (const [x, y, r] of [[17, 23, 1.8], [23, 25, 2.5], [26, 29, 1.2], [28, 48, 2], [16, 48, 2.8], [14, 52, 1.6], [20, 46, 1.3]]) {
      c.ell(x, y, r, r, 'L'); c.sym(x - 0.5, y - 0.5, 'W');
    }
  } else if (k === 'hell-ant') {
    legs(c, { y: 35, spread: 1.13 });
    c.ell(31.5, 49, 11, 10, 'D'); c.ell(31.5, 47, 9, 6, 'B');
    c.line(24, 47, 30, 51, 'L', 2); c.ell(31.5, 39, 4, 4, 'A');
    c.ell(31.5, 31, 7, 7.5, 'B');
    antennae(head, { x: 23, y: 22, bend: 10, len: 12 });
    head.ell(31.5, 20, 11, 8, 'B');
    head.poly([[24, 16], [20, 12], [22, 5], [29, 3], [24, 9], [29, 15]], 'A');
    head.poly([[29, 18], [29, 6], [34, 6], [34, 18]], 'D', false);
    head.ell(31.5, 7, 4, 2.5, 'L');
    eyes(head, 24.5, 20, 2.2);
  } else if (k === 'eyespots') {
    // Two broad pairs of scalloped wings with concentric false eyes.
    for (const [x, y, r] of [[18, 43, 12], [15, 24, 14]]) {
      c.ell(x, y, r - 1, r, 'D'); c.ell(x + 1, y, r - 2, r - 2, 'B');
      for (let i = -2; i <= 2; i++) c.hair([[29, 33], [x - 7, y + i * 4]], 'T');
      c.ell(x - 1, y, r * 0.53, r * 0.54, 'L');
      c.ell(x - 1, y, r * 0.41, r * 0.4, 'D');
      c.ell(x, y, r * 0.21, r * 0.21, 'A'); c.sym(x - 1, y - 1, 'W');
    }
    c.ell(31.5, 38, 4, 16, 'D'); c.ell(31.5, 30, 6, 8, 'L');
    antennae(head, { y: 16, len: 12, feather: true });
    head.ell(31.5, 19, 6, 5, 'B'); eyes(head, 28, 18, 1.6);
  } else if (k === 'opabiniid') {
    c.poly([[32, 47], [16, 60], [27, 57], [32, 61], [37, 57], [48, 60]], 'A', false);
    for (let i = 7; i >= 0; i--) {
      const y = 27 + 3.4 * i, x = 11 + i;
      c.poly([[32, y - 3], [x, y], [x + 4, y + 4], [32, y + 1]], i % 2 ? 'L' : 'B');
      c.ell(31.5, y, 10 - i * 0.7, 3.5, 'B'); c.hair([[27, y], [31.5, y + 1]], 'T');
    }
    head.ell(31.5, 20, 13, 9, 'B');
    head.line(21, 20, 13, 15, 'D', 3); head.ell(13, 15, 4, 4, 'L'); eyes(head, 13, 15, 2.2);
    head.ell(23, 12, 4, 4, 'L'); eyes(head, 23, 12, 2.1);
    head.ell(31.5, 9, 4, 4, 'A'); spriteEye(head, 31.5, 9, 2.5);
    head.line(31, 22, 31, 30, 'L', 5, false); head.line(31, 30, 40, 36, 'L', 4, false);
    head.poly([[39, 34], [46, 32], [44, 36], [49, 38], [41, 39]], 'A', false);
  } else if (k === 'paddle-crab') {
    for (const y of [34, 42]) {
      c.line(26, y, 13, y + 4, 'D', 3);
      c.poly([[16, y + 3], [8, y + 1], [3, y + 7], [6, y + 10], [14, y + 7]], 'L');
      c.hair([[6, y + 7], [13, y + 4]], 'T');
    }
    c.ell(31.5, 45, 7, 12, 'D'); c.ell(31.5, 32, 12, 14, 'B');
    for (const y of [36, 40, 48, 52]) c.line(27, y, 31, y + 1, 'L');
    c.line(25, 31, 8, 26, 'D', 3);
    c.poly([[10, 30], [4, 26], [5, 16], [9, 22], [13, 17], [13, 25]], 'A');
    head.ell(31.5, 22, 13, 8, 'L'); head.ell(21, 16, 7, 8, 'B'); eyes(head, 21, 15, 5);
    head.sym(22, 16, 'W');
  } else if (k === 'clock-mantis') {
    legs(c, { y: 37, fore: 'raptor' });
    c.ell(31.5, 46, 6, 12, 'B'); c.ell(31.5, 34, 10, 10, 'A'); c.ell(31.5, 34, 8, 8, 'D');
    for (let i = 0; i < 12; i++) c.put(31.5 + 6 * Math.cos(i * Math.PI / 6), 34 + 6 * Math.sin(i * Math.PI / 6), 'L');
    c.line(31.5, 34, 36, 31, 'A', 1, false); c.line(31.5, 34, 31.5, 29, 'L', 1, false);
    c.line(27, 29, 9, 36, 'D', 3);
    for (const [x, top, dir] of [[9, 7, 1], [54, 13, -1]]) {
      c.poly([[x, 38], [x - dir * 5, top + 6], [x + dir * 4, top], [x, top + 9], [x + dir * 4, 33]], 'L', false);
      c.ell(x, 35, 3, 3, 'A', false);
    }
    antennae(head, { y: 15, bend: 7, len: 11 });
    head.poly([[18, 13], [45, 13], [40, 22], [31.5, 26], [23, 22]], 'B', false);
    head.ell(24, 16, 5, 5, 'A'); eyes(head, 25.5, 16, 2.4);
  } else if (k === 'time-tick') {
    for (let i = 0; i < 4; i++) {
      const y = 23 + i * 7;
      c.line(24, y, 9, y + i * 2 - 4, 'D', 3);
      c.line(9, y + i * 2 - 4, 5, y + i * 6 - 12, 'D', 2);
      c.ell(9, y + i * 2 - 4, 2, 2, 'A');
    }
    c.ell(31.5, 39, 18, 20, 'B'); c.ell(31.5, 29, 14, 11, 'D');
    c.poly([[21, 29], [42, 29], [38, 41], [31.5, 44], [25, 41]], 'L', false);
    c.line(27, 33, 27, 38, 'D', 2, false);
    for (const y of [33, 36, 39]) c.line(32, y, 36, y, 'D', 1, false);
    c.line(36, 33, 36, 39, 'D', 1, false);
    head.line(31.5, 14, 31.5, 5, 'A', 3); head.ell(31.5, 17, 10, 7, 'B');
    eyes(head, 25, 16, 2.1);
  } else if (k === 'fork-back' || k === 'coal-centipede') {
    const forked = k === 'fork-back';
    for (let i = 9; i >= 0; i--) {
      const y = 19 + i * (forked ? 4.1 : 3.7), x = (forked ? 22 : 25) + Math.abs(i - 4) * 0.8;
      const knee = x - (forked ? 5 : 10 + 2 * Math.sin(i / 2));
      c.line(x + 2, y, knee, y + 1, 'D', 2);
      c.line(knee, y + 1, knee - 3, y + (forked ? 5 : 7), 'D', 1.5);
      c.ell(31.5, y, 33 - x, 4, 'B'); c.line(x + 1, y, 29, y - 1, 'L', 1.5);
      if (forked && i % 2 === 0) {
        c.poly([[x + 4, y], [x - 4, y - 1], [x - 13, y - 9], [x - 10, y - 2], [x - 15, y + 2], [x - 5, y + 2]], 'A');
      } else c.ell(x, y, 1.4, 1.4, 'A');
    }
    if (!forked) c.poly([[27, 49], [18, 53], [10, 61], [20, 56], [28, 54]], 'A');
    antennae(head, { x: 26, y: 14, bend: forked ? 5 : 14, len: 10 });
    head.ell(31.5, 14, forked ? 10 : 8, 6, 'D');
    if (!forked) head.poly([[25, 12], [25, 5], [31, 3], [28, 7], [29, 12]], 'A');
    head.ell(26.5, 14, 3.2, 3.3, 'L'); eyes(head, 26.5, 14, 2.1);
  } else if (k === 'six-wing') {
    for (const [top, x, y] of [[36, 8, 53], [28, 3, 24], [21, 14, 9]]) {
      c.poly([[32, top], [x + 4, y - 5], [x, y - 4], [x, y + 4], [x + 7, y + 7], [32, top + 6]], 'B');
      c.line(29, top + 1, x + 1, y - 3, 'L', 2);
      for (let j = 0; j < 4; j++) c.hair([[29, top + 3], [x + 3 + j, y - 2 + 2 * j]], 'T');
      c.ell(x + 4, y + 1, 2.2, 2.2, 'A');
    }
    c.ell(31.5, 44, 4.5, 16, 'D'); for (const y of [39, 44, 49, 54]) c.line(29, y, 32, y + 1, 'L', 2);
    c.ell(31.5, 29, 7, 11, 'B'); c.ell(31.5, 26, 3, 5, 'A');
    head.ell(31.5, 15, 7, 6, 'D'); head.line(31.5, 13, 31.5, 3, 'L', 2);
    eyes(head, 27.5, 14);
  } else if (k === 'walking-leaf') {
    legs(c, { y: 33, spread: 1.3, long: 1.14 });
    c.poly([[31.5, 61], [16, 52], [17, 48], [12, 43], [13, 29], [25, 22], [32, 22]], 'B');
    for (const y of [30, 36, 42, 48]) c.hair([[31.5, y + 5], [23, y + 2], [17, y - 1]], 'L');
    c.line(31.5, 22, 31.5, 57, 'D', 1);
    c.ell(21, 44, 2, 3, 'A'); c.ell(18, 35, 1, 1, 'A');
    c.poly([[25, 26], [19, 17], [21, 4], [24, 16], [30, 25]], 'L');
    head.ell(31.5, 19, 7, 8, 'B'); antennae(head, { y: 13, len: 10 });
    eyes(head, 27, 18);
  } else if (k === 'song-cricket' || k === 'titan-hopper') {
    const big = k === 'titan-hopper';
    legs(c, { y: 33, spread: 1.2, fore: 'raptor' });
    c.poly([[27, 38], [15, 26], [9, 24], [14, 39], [26, 46]], 'L');
    c.line(10, 25, 6, 53, 'D', 2.5);
    for (let y = 31; y < 50; y += 5) c.line(9, y, 5, y + 3, 'A');
    if (big) {
      c.line(27, 26, 14, 19, 'D', 5);
      c.poly([[16, 22], [5, 16], [6, 5], [10, 12], [18, 8], [15, 15], [20, 16]], 'A');
    } else c.line(27, 31, 11, 18, 'B', 2);
    c.ell(31.5, 38, 9, 21, 'D');
    c.poly([[32, 23], [23, 20], [big ? 13 : 18, 32], [big ? 14 : 24, 53], [30, 59]], 'B');
    for (const y of [29, 34, 39, 44]) c.line(29, y, big ? 17 : 22, y + 6, big ? 'L' : 'A', 1.5);
    c.ell(31.5, 24, 10, 8, 'D');
    antennae(head, { y: 15, len: 12, bend: big ? 4 : 16 });
    head.ell(31.5, 17, big ? 10 : 8, 7, 'B'); head.ell(24, 16, 3.8, 4.2, 'L'); eyes(head, 24, 16, 2.3);
  } else if (k === 'horn-fly' || k === 'tube-fly') {
    const horn = k === 'horn-fly';
    legs(c, { y: 36, spread: 1.2 });
    for (const [x, y] of (horn ? [[10, 31]] : [[15, 44], [8, 21]])) {
      c.ell(x + 3, y, horn ? 9 : 6, horn ? 14 : 12, 'W');
      c.poly([[29, 30], [x + 5, y - 6], [x + 2, y + 4], [30, 36]], 'L');
      c.hair([[29, 32], [x, y], [x + 3, y - 8]], 'T'); c.ell(x + 2, y + 4, 2.2, 2.5, 'A');
    }
    c.ell(31.5, 46, horn ? 8 : 4, 14, 'B');
    for (const y of [45, 50, 55]) c.line(horn ? 26 : 29, y, 32, y + 1, 'D', 1.6);
    c.ell(31.5, 33, 8, 8, 'D'); c.ell(31.5, 32, 5, 6, 'A');
    head.ell(31.5, 22, 8, 7, 'B'); head.ell(25, 21, 4.7, 5, 'L'); eyes(head, 25.5, 21, 3);
    head.line(31.5, 20, 31.5, horn ? 8 : 3, horn ? 'D' : 'A', horn ? 4 : 2);
    if (horn) {
      head.line(31.5, 11, 26, 8, 'D', 2); head.ell(26, 8, 2.1, 2.1, 'A'); head.ell(31.5, 5, 2.4, 2.4, 'A');
    } else antennae(head, { x: 25, y: 19, len: 13, bend: 5 });
  } else if (k === 'triangle-head') {
    legs(c, { y: 37, spread: 1.35, long: 0.98 });
    c.ell(31.5, 45, 7, 14, 'B');
    for (const y of [41, 46, 51]) c.line(27, y, 31, y + 2, 'L', 1.5);
    c.ell(31.5, 30, 5.5, 10, 'D'); c.ell(27, 29, 3, 3, 'A');
    antennae(head, { x: 22, y: 14, len: 10, bend: 3 });
    head.poly([[8, 10], [55, 10], [48, 18], [31.5, 27], [15, 18]], 'B', false);
    head.line(25, 13, 32, 13, 'L', 2); head.ell(15, 14, 6, 6, 'A'); eyes(head, 15, 14, 3.3);
  } else if (k === 'amber-weevil') {
    KINDS.beetle(c, head, L, { cy: 42, rx: 13, ry: 15, pron: 6, headY: 23 });
    for (const [x, y] of [[22, 39], [26, 45], [24, 50]]) c.ell(x, y, 2, 2, 'A');
    head.line(31.5, 21, 31.5, 4, 'D', 4); head.line(31, 18, 31, 5, 'L');
    head.ell(27, 22, 3.4, 3.4, 'L'); eyes(head, 27, 22, 2.1);
    head.line(30, 10, 21, 6, 'D', 2); head.line(21, 6, 16, 11, 'D', 2); head.ell(15, 12, 2, 3, 'A');
  } else if (k === 'lace-crab') {
    for (let i = 8; i >= 0; i--) {
      const x = 18 + i, y = 27 + i * 3.6;
      c.line(x + 8, y, x, y + 4, 'D', 1.5); c.ell(31.5, y, 9 - i * 0.65, 3, 'B');
      c.ell(x + 2, y + 3, 1.5, 1.5, 'A');
    }
    for (const [x, y] of [[4, 47], [14, 60]]) {
      c.poly([[26, 15], [x + 4, 14], [x, 22], [x, y], [x + 6, 26], [28, 23]], 'B');
      c.line(x + 3, 20, x + 1, y - 8, 'L');
    }
    antennae(head, { y: 17, bend: 8, len: 14 });
    head.poly([[15, 13], [48, 13], [32, 29]], 'L', false); eyes(head, 25, 18, 2.3);
  } else if (k === 'scale-slug') {
    c.ell(31.5, 37, 20, 21, 'D');
    for (let i = 5; i >= 0; i--) {
      const y = 23 + i * 5;
      for (const x of [18, 25, 31.5]) {
        c.ell(x, y + (x === 25 ? 2 : 0), 4, 5, 'B'); c.hair([[x - 1, y], [x, y + 3]], 'L');
      }
      c.poly([[21, y - 1], [3 + i, y - 10], [12, y + 2], [19, y + 5]], 'A');
    }
    head.ell(31.5, 15, 12, 8, 'B'); head.ell(23, 14, 5, 4, 'L'); eyes(head, 24, 14, 2.4);
  } else if (k === 'sieve-giant') {
    for (let i = 6; i >= 0; i--) {
      const y = 29 + i * 4.5, x = 3 + i * 2;
      c.poly([[29, y - 5], [x, y + 4], [x + 2, y + 8], [32, y + 1]], 'B');
      c.poly([[28, y - 2], [x + 2, y + 5], [21, y + 2]], 'L');
      c.ell(31.5, y, 11 - i, 3.6, 'D');
    }
    head.poly([[12, 27], [8, 15], [21, 13], [24, 4], [39, 4], [42, 13], [55, 15], [51, 27]], 'B', false);
    head.ell(31.5, 20, 11, 11, 'L');
    for (let j = 0; j < 5; j++) head.line(22 + j * 2, 13, 12 + j * 4, 4, 'A', 1.5);
    head.ell(15, 20, 4, 4, 'A'); eyes(head, 15, 20, 2.3);
  } else if (k === 'tin-clam') {
    c.ell(31.5, 43, 8, 15, 'D'); c.poly([[31, 52], [17, 60], [29, 59], [31, 57]], 'A');
    for (const y of [35, 39, 43, 47]) c.line(23, y, 10, y + 8, 'D', 2);
    c.ell(22, 34, 12, 18, 'B'); c.ell(21, 35, 9, 13, 'L');
    for (const x of [14, 20, 26]) c.hair([[27, 24], [x, 42]], 'T');
    c.line(23, 27, 10, 20, 'D', 4);
    c.poly([[10, 23], [3, 16], [5, 4], [10, 13], [17, 7], [16, 17]], 'A');
    head.ell(31.5, 18, 10, 7, 'D'); antennae(head, { y: 16, bend: 3, len: 10 }); head.ell(26, 17, 3, 3, 'L'); eyes(head, 26, 17);
  } else if (k === 'jurassic-spider') {
    for (const [x, y, u, v] of [[17, 10, 9, 3], [10, 18, 4, 34], [8, 38, 7, 52], [17, 43, 13, 60]]) {
      c.line(30, 29, x, y, 'D', 3); c.line(x, y, u, v, 'B', 2);
      c.ell(x, y, 3, 3, 'L'); c.ell((x + u) / 2, (y + v) / 2, 2, 3, 'A');
    }
    c.ell(31.5, 44, 12, 15, 'B'); c.poly([[22, 35], [32, 42], [24, 54], [31, 50]], 'A');
    c.ell(31.5, 28, 10, 10, 'D'); head.ell(31.5, 22, 9, 8, 'B');
    head.poly([[24, 20], [26, 9], [30, 7], [29, 15]], 'L'); eyes(head, 28, 19, 2.1); eyes(head, 24, 22, 1.4);
  } else if (k === 'pelican-spider') {
    // Held out at full reach, the jaws nearly meet in front of the elevated head.
    for (const [x, y, u, v] of [[17, 16, 10, 5], [10, 28, 4, 15], [9, 39, 5, 53], [17, 49, 16, 60]]) {
      c.line(31, 35, x, y, 'D', 3); c.line(x, y, u, v, 'B', 2); c.ell(x, y, 2, 2, 'L');
    }
    c.ell(31.5, 48, 10, 12, 'B'); c.ell(31.5, 45, 7, 6, 'L'); c.ell(29, 44, 2, 3, 'A');
    c.ell(31.5, 34, 7, 6, 'D'); c.ell(31.5, 27, 3, 9, 'B');
    head.poly([[29, 21], [21, 16], [19, 4], [24, 9], [25, 15], [29, 16]], 'L');
    head.poly([[19, 4], [28, 3], [24, 9]], 'A'); head.ell(31.5, 18, 6, 6, 'B');
    eyes(head, 28.5, 16); eyes(head, 26.5, 20, 1.2);
  } else if (k === 'trapdoor-spider') {
    for (const [x, y, u, v] of [[17, 11, 23, 5], [8, 23, 5, 11], [8, 37, 5, 49], [15, 45, 12, 57]]) {
      c.line(31, 31, x, y, 'D', 5); c.line(x, y, u, v, 'B', 4); c.ell(x, y, 3, 3, 'L');
      c.ell(u, v, 2.5, 3, 'D'); c.hair([[u - 1, v], [u + 1, v]], 'I');
    }
    c.ell(31.5, 44, 15, 16, 'D'); c.ell(31.5, 43, 12, 14, 'B');
    for (const y of [42, 47, 52]) c.line(24, y - 3, 31, y, 'D', 2);
    c.ell(31.5, 30, 13, 11, 'B'); c.ell(31.5, 28, 10, 9, 'L');
    head.poly([[24, 20], [26, 9], [30, 5], [30, 20]], 'A'); head.ell(31.5, 19, 10, 8, 'D');
    eyes(head, 28, 18, 2.7); eyes(head, 24, 21, 1.5); head.ell(29, 24, 1.4, 1, 'A');
  } else if (k === 'walking-briar') {
    for (const [x, y, u, v, s] of [[19, 13, 24, 4, -1], [10, 23, 4, 10, -1], [10, 39, 4, 52, 1], [19, 50, 24, 60, 1]]) {
      c.line(31, 31, x, y, 'D', 5); c.line(x, y, u, v, 'B', 3);
      c.poly([[x + 4, y], [x - 6, y + 7 * s], [x - 1, y - 2 * s]], 'A');
      c.poly([[x + 8, y - 2 * s], [x + 4, y + 7 * s], [x + 2, y - 2 * s]], 'L');
      c.ell(x, y, 2, 2, 'B');
    }
    c.ell(31.5, 34, 11, 15, 'B');
    for (const y of [33, 38, 43]) c.poly([[24, y - 3], [32, y + 1], [26, y + 1]], 'L');
    head.ell(31.5, 24, 8, 8, 'D'); head.ell(28, 22, 4, 4, 'A'); eyes(head, 28, 22, 2.4);
  } else if (k === 'flytrap-wasp') {
    legs(c, { y: 27, spread: 1.1, long: 0.85 });
    c.poly([[28, 23], [9, 14], [3, 17], [10, 30], [25, 34]], 'W');
    c.poly([[27, 28], [8, 34], [6, 44], [15, 41]], 'L'); c.hair([[5, 18], [24, 28], [10, 26]], 'T');
    c.ell(31.5, 26, 8, 10, 'B'); c.ell(31.5, 24, 5, 6, 'L'); c.ell(31.5, 36, 4, 5, 'D');
    c.ell(31.5, 43, 10, 6, 'B'); c.line(24, 42, 31, 44, 'L', 2);
    c.poly([[30, 45], [22, 40], [16, 49], [17, 59], [22, 61], [24, 52]], 'A');
    for (const y of [49, 53, 57]) c.line(22, y, 28, y + 1, 'L', 2);
    antennae(head, { y: 12, len: 9 }); head.ell(31.5, 15, 9, 6, 'B'); eyes(head, 25, 14, 2.8);
  } else if (k === 'dracula-tick') {
    for (const [x, y, u, v] of [[19, 14, 14, 6], [9, 23, 5, 14], [7, 31, 4, 39], [10, 40, 8, 52]]) {
      c.line(31, 26, x, y, 'D', 3); c.line(x, y, u, v, 'B', 2); c.ell(x, y, 2.5, 2, 'A');
    }
    c.ell(31.5, 36, 18, 23, 'D'); c.ell(31.5, 39, 16, 19, 'B'); c.ell(23, 32, 4, 6, 'L', false);
    c.ell(22, 40, 1.6, 2, 'W', false); c.hair([[44, 32], [45, 43], [41, 50]], 'T', false);
    head.ell(31.5, 11, 3, 8, 'A'); head.ell(26, 12, 2, 6, 'L');
    head.poly([[21, 20], [26, 13], [37, 13], [42, 20], [32, 30]], 'D', false);
    head.ell(27, 19, 3, 3, 'A'); eyes(head, 27, 19, 2);
  } else if (k === 'sky-hook') {
    legs(c, { y: 25, spread: 0.8, long: 0.7 });
    for (const [y, v] of [[28, 38], [21, 8]]) {
      c.poly([[29, y], [8, v - 3], [3, v], [5, v + 6], [13, v + 8], [30, y + 5]], 'W');
      c.line(28, y, 8, v - 2, 'B', 2); c.line(7, v, 12, v + 2, 'A', 2);
      for (const d of [1, 4, 7]) c.hair([[25, y + 2], [11, v + d]], 'T');
    }
    c.line(31.5, 30, 31.5, 58, 'D', 4); c.poly([[29, 53], [26, 60], [31, 57]], 'A');
    for (let y = 35; y <= 54; y += 4) c.ell(31.5, y, 3 - (y - 35) / 18, 1.5, 'B');
    c.ell(31.5, 26, 7, 11, 'B'); c.line(28, 20, 28, 30, 'L', 2);
    head.ell(31.5, 13, 9, 7, 'D'); head.ell(25, 12, 5, 6, 'A'); eyes(head, 25, 11, 3);
  } else if (k === 'buried-mouth') {
    for (let i = 6; i >= 0; i--) {
      const y = 27 + i * 4.5, x = 4 + i * 3;
      c.poly([[27, y - 4], [x, y], [x + 4, y + 6], [31, y + 4]], 'B');
      c.ell(31.5, y, 11 - i, 4, 'D'); c.line(x + 5, y + 1, x + 10, y, 'L', 1.5);
    }
    head.poly([[21, 21], [7, 18], [9, 5], [15, 15], [20, 13]], 'B');
    head.ell(31.5, 19, 16, 16, 'D'); head.ell(31.5, 19, 13, 13, 'A');
    head.ell(31.5, 19, 9, 9, 'D');
    for (let j = 0; j < 7; j++) {
      const a = (j + 0.5) * Math.PI / 7;
      const rim = (r, d) => [31.5 - r * Math.sin(a + d), 19 - r * Math.cos(a + d)];
      head.poly([rim(13, -0.16), rim(7, 0), rim(13, 0.16)], 'L');
      head.ell(...rim(5, 0), 1, 1, 'A');
    }
  } else if (k === 'sea-scythe') {
    // Pterygotus: broad swimming paddles, segmented abdomen, flat rudder telson & toothed pincers.
    c.poly([[31.5, 51], [20, 60], [31.5, 57], [43, 60]], 'A', false);
    for (let i = 0; i < 6; i++) {
      const y = 30 + i * 4, w = 13 - i * 1.4;
      c.ell(31.5, y, w, 3.5, i % 2 ? 'B' : 'D');
    }
    c.poly([[24, 30], [7, 36], [5, 42], [14, 41], [25, 34]], 'L');
    c.line(25, 25, 11, 20, 'D', 3); c.line(25, 28, 12, 27, 'D', 3);
    head.poly([[22, 18], [14, 6], [19, 4], [25, 12]], 'A');
    head.poly([[23, 12], [20, 9], [25, 9]], 'L');
    head.ell(31.5, 20, 12, 8, 'B'); eyes(head, 23, 17, 3);
  } else if (k === 'thunder-scorpion') {
    // Brontoscorpio: heavy Silurian scorpion with oversized pincers and glowing curled stinger.
    for (const [x, y, u, v] of [[18, 22, 11, 15], [13, 30, 6, 28], [13, 38, 6, 44], [18, 45, 13, 53]]) {
      c.line(30, 33, x, y, 'D', 4); c.line(x, y, u, v, 'B', 3);
    }
    c.ell(31.5, 35, 13, 15, 'D'); c.ell(31.5, 34, 10, 11, 'B');
    for (let i = 0; i < 4; i++) c.ell(31.5, 48 + i * 3, 5 - i * 0.6, 2.5, 'D');
    c.poly([[31.5, 57], [22, 59], [19, 51], [26, 53]], 'A', false);
    head.poly([[22, 21], [11, 12], [8, 4], [16, 6], [22, 14]], 'B');
    head.poly([[16, 6], [19, 2], [22, 10]], 'A');
    head.ell(31.5, 20, 11, 8, 'D'); eyes(head, 26, 18, 2.3);
  } else if (k === 'sweep-plow') {
    // Hibbertopterus: wide domed Carboniferous sweep-feeding sea scorpion.
    c.poly([[31.5, 53], [27, 61], [31.5, 58], [36, 61]], 'D', false);
    for (const [x, y, u, v] of [[14, 24, 5, 18], [10, 34, 4, 34], [13, 44, 7, 50]]) {
      c.line(26, 34, x, y, 'D', 5); c.line(x, y, u, v, 'B', 3.5);
    }
    c.ell(31.5, 36, 18, 17, 'D'); c.ell(31.5, 35, 15, 14, 'B');
    for (const y of [32, 38, 44]) c.line(20, y, 31.5, y + 1, 'L', 2);
    head.poly([[22, 19], [12, 10], [15, 5], [24, 13]], 'A');
    for (const x of [14, 17, 20]) head.line(x, 12, x - 2, 7, 'L', 1.5);
    head.ell(31.5, 20, 16, 10, 'B'); eyes(head, 24, 19, 2.4);
  } else if (k === 'trench-carapace') {
    // Hurdia: giant hollow front prow carapace, lateral swimming flaps & circular mouth.
    for (let i = 0; i < 6; i++) {
      const y = 31 + i * 4.5, w = 14 - i * 1.6;
      c.poly([[31.5, y - 2], [31.5 - w - 5, y + 1], [31.5 - w, y + 4], [31.5, y + 2]], i % 2 ? 'B' : 'L');
      c.ell(31.5, y, w * 0.65, 3, 'D');
    }
    head.poly([[31.5, 3], [16, 15], [18, 28], [31.5, 24]], 'B');
    head.poly([[31.5, 6], [20, 16], [22, 24], [31.5, 21]], 'L');
    head.ell(31.5, 24, 7, 5, 'A'); eyes(head, 21, 22, 2.6);
  } else if (k === 'santa-claws') {
    // Sanctacaris: five pairs of raptorial head claws and a wide tail fan.
    c.poly([[31.5, 49], [17, 59], [31.5, 55], [46, 59]], 'A', false);
    for (let i = 0; i < 5; i++) {
      const y = 29 + i * 4.2, w = 12 - i * 1.1;
      c.poly([[31.5, y - 1.5], [31.5 - w - 4, y + 2], [31.5 - w + 1, y + 4], [31.5, y + 2]], 'B');
      c.ell(31.5, y, w * 0.65, 2.8, 'D');
    }
    for (let i = 0; i < 5; i++) {
      const a = 0.25 + i * 0.26;
      head.line(25, 19, 25 - Math.cos(a) * 14, 19 - Math.sin(a) * 13, i % 2 ? 'A' : 'L', 2);
    }
    head.ell(31.5, 20, 11, 8, 'B'); eyes(head, 24, 18, 2.6);
  } else if (k === 'drum-wing') {
    // Clatrotitan: giant Triassic singing titanopteran with fluted sound-mirror forewings.
    legs(c, { y: 27, spread: 1.05, long: 0.9 });
    c.poly([[29, 24], [7, 13], [4, 24], [9, 41], [28, 36]], 'W');
    c.ell(16, 26, 7, 9, 'L'); c.ell(16, 26, 4, 6, 'A');
    for (const y of [21, 26, 31]) c.line(11, y, 22, y, 'B', 1.5);
    c.ell(31.5, 43, 6, 13, 'D'); c.ell(31.5, 29, 8, 9, 'B');
    head.poly([[26, 18], [18, 9], [22, 6], [28, 13]], 'A');
    antennae(head, { y: 11, len: 10 }); head.ell(31.5, 15, 8, 6, 'B'); eyes(head, 25, 14, 2.7);
  } else if (k === 'mantis-mayfly') {
    // Coxoplectoptera: delicate mayfly wings, triple tail filaments & raptorial mantis forelegs.
    c.line(31.5, 46, 25, 61, 'L', 1.5); c.line(31.5, 46, 31.5, 62, 'L', 1.5);
    c.poly([[29, 24], [7, 10], [4, 18], [12, 31], [28, 30]], 'W');
    c.poly([[28, 29], [12, 31], [10, 38], [27, 36]], 'L');
    c.ell(31.5, 40, 4.5, 11, 'D'); c.ell(31.5, 27, 6, 8, 'B');
    head.line(27, 21, 16, 14, 'B', 3); head.line(16, 14, 22, 6, 'A', 2.5);
    head.ell(31.5, 14, 7, 6, 'B'); eyes(head, 25, 13, 3);
  } else if (k === 'hercules-titan') {
    // Hercules Titan: colossal armored scarab with towering twin scissor horns.
    legs(c, { y: 31, spread: 1.25, long: 0.95 });
    c.ell(31.5, 43, 14, 15, 'B'); c.line(31.5, 29, 31.5, 57, 'L', 2);
    c.ell(31.5, 27, 12, 9, 'D');
    head.poly([[27, 20], [29, 4], [34, 4], [36, 20]], 'D');
    head.poly([[29, 8], [31.5, 2], [34, 8]], 'A');
    head.poly([[26, 21], [23, 10], [27, 14]], 'L');
    head.ell(31.5, 20, 8, 6, 'D'); eyes(head, 24, 19, 2.8);
  } else if (k === 'dread-emperor') {
    // Dread Emperor: colossal volcanic scorpion with serrated pincers and crimson stinger.
    legs(c, { y: 30, spread: 1.2, long: 0.95, count: 4 });
    c.ell(31.5, 36, 12, 13, 'D');
    for (const y of [31, 36, 41]) c.line(23, y, 40, y, 'A', 2);
    c.poly([[28, 46], [24, 57], [31.5, 61], [39, 57], [35, 46]], 'B');
    c.poly([[29, 57], [31.5, 49], [34, 57]], 'A');
    head.line(23, 25, 11, 16, 'B', 5); head.line(11, 16, 17, 6, 'A', 4.5);
    head.line(11, 16, 7, 9, 'D', 3.5);
    head.ell(31.5, 22, 10, 7, 'D'); eyes(head, 24, 20, 2.6);
  } else if (k === 'acidblood-flea') {
    // Acidblood Flea: enormous bloated neon-green acid abdomen, coiled catapult legs, bloodthirsty proboscis.
    c.line(24, 34, 8, 18, 'D', 4.5); c.line(8, 18, 12, 46, 'B', 3.5); c.line(12, 46, 5, 58, 'L', 2.5);
    c.ell(31.5, 40, 14, 17, 'B'); c.ell(31.5, 40, 10, 12, 'L');
    c.ell(27, 36, 3.5, 3.5, 'L'); c.ell(35, 44, 3, 3, 'L');
    c.ell(31.5, 24, 9, 8, 'D');
    head.poly([[29, 18], [31.5, 3], [34, 18]], 'A');
    head.ell(31.5, 17, 8, 6, 'D');
    head.ell(25, 15, 3.2, 3.2, 'A'); head.ell(38, 15, 3.2, 3.2, 'A');
  } else if (k === 'springtail') {
    legs(c, { y: 31, spread: 1.05, long: 0.9 });
    c.line(31.5, 48, 20, 60, 'A', 3); c.line(20, 60, 16, 57, 'D', 2);
    c.ell(31.5, 39, 15, 16, 'B'); c.ell(31.5, 34, 14, 9, 'L');
    c.line(21, 45, 32, 48, 'A', 3); c.ell(25, 38, 3, 2, 'W');
    head.line(27, 17, 20, 9, 'D', 2); head.line(20, 9, 10, 5, 'B', 3); head.ell(9, 5, 4, 3, 'A');
    head.ell(31.5, 19, 13, 10, 'B'); head.ell(24, 18, 5, 5, 'L'); eyes(head, 24, 18, 3.3);
  } else if (k === 'radiodont') {
    // Anomalocaris canadensis: 8 pairs of imbricated swimming flaps, stalked faceted eyes, tail fan & spiny tusks.
    c.poly([[32, 50], [21, 61], [27, 56], [32, 60], [37, 56], [43, 61]], 'A', false); // 3-vane V-shaped tail fan
    c.hair([[32, 51], [24, 59]], 'T'); c.hair([[32, 51], [32, 59]], 'T', false);
    for (let i = 0; i < 8; i++) {
      const y = 24.5 + i * 3.3, w = i < 2 ? 15 + i * 2.2 : 17.6 - (i - 2) * 1.95;
      c.poly([[32, y - 1.7], [32 - w - 3, y + 1.3], [32 - w + 1, y + 2.9], [32, y + 1.8]], i % 2 ? 'B' : 'L');
      c.hair([[32 - 3, y + 0.5], [32 - w, y + 1.2]], 'T');
      c.hair([[32 - 4, y - 0.6], [32 - w * 0.7, y - 0.2]], 'I');
    }
    c.ell(32, 37, 6.2, 14.5, 'B');
    c.ell(32, 35, 3.5, 9, 'L');
    for (let y = 27; y <= 46; y += 3) c.hair([[28.5, y], [35.5, y]], 'T', false); // somite bands
    head.ell(32, 18, 8, 5.6, 'B');
    head.ell(32, 22, 3.4, 2.2, 'D', false); // oral-cone hint under head shield
    head.line(24, 18, 15, 15, 'D', 2); head.ell(13.8, 15, 2.9, 2.4, 'A'); // stalked 16,000-lens eye pods
    if (c.f >= DETAIL) {
      head.hair([[12, 15], [15.5, 15]], 'T'); head.hair([[13.8, 13.5], [13.8, 16.5]], 'T');
      head.hair([[12.8, 13.9], [13.4, 14.3]], 'I');
    }
    head.poly([[28, 14], [22, 7], [26, 3], [29, 7], [30, 13]], 'A'); // curling spiny frontal appendages
    for (const [fx, fy] of [[24, 5.5], [25.2, 8], [26.2, 10.5], [27.2, 12.5]]) { head.sym(fx, fy, 'L'); head.hair([[fx, fy], [fx + 1.8, fy + 0.6]], 'T'); }
    eyes(head, 27.5, 18, 1.6);
  } else {
    KINDS.beetle(c, head, L);
  }
}
/** Bands across an oval body part, at the rows given: segment lines, kept inside its edge. */
function band(c, cy, rx, ry, rows) {
  for (const y of rows) { const w = rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)); for (let x = Math.ceil(33 - w); x <= 31; x++) c.sym(x, y, 'S'); }
}

function shade({ g, part, etch, shine }, R) {
  // `k`: how many grid pixels deep a one-pixel rim is drawn, so outlines and shading weigh the same on every fine grid
  const N = g.length, fine = N > SPRITE, k = N / SPRITE / 2, rim = Math.max(1, Math.round(k)); const out = Array.from({ length: N }, () => new Array(N).fill(null));
  const filled = (x, y) => x >= 0 && y >= 0 && x < N && y < N && g[y][x] !== null;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = g[y][x];
    if (m === null) { // outline any empty pixel within a rim of the sprite
      for (let dy = -rim; dy <= rim && !out[y][x]; dy++) for (let dx = Math.abs(dy) - rim; dx <= rim - Math.abs(dy); dx++) if (filled(x + dx, y + dy)) { out[y][x] = R.o; break; }
      continue;
    }
    if (m === 'o') { out[y][x] = R.o; continue; }
    if (m === 'S') { out[y][x] = R.B[0]; continue; }         // seams and grooves: body shadow
    if (m === 'H') { out[y][x] = R.L[2]; continue; }         // sheen streak
    if (m === 'G') { out[y][x] = '#ffffff'; continue; }      // eye glint
    const ramp = R[m] || R.B;
    // top-left light: lit if the pixel up-left is outside the same material, shaded if down-right is
    const same = (dx, dy) => filled(x + dx, y + dy) && g[y + dy][x + dx] === m;
    let lvl = 1;
    if (!fine) {
      if (!same(-1, -1) || !same(0, -2)) lvl = 2; else if (!same(1, 1) || !same(0, 2) || !same(2, 0)) lvl = 0;
      if (m === 'E') lvl = lvl === 2 ? 1 : lvl;
      out[y][x] = ramp[lvl];
      continue;
    }
    // A fine grid: the same top-left light, its rims as many pixels deep as it takes to weigh what they did, a
    // half-tone easing each rim into the base, and a crease where one part of the body overlaps another.
    const edge = (dx, dy, n) => { for (let i = 1, to = Math.round(n * k); i <= to; i++) if (!same(dx * i, dy * i)) return true; return false; };
    const lit = edge(-1, -1, 2) || edge(0, -1, 3), dim = edge(1, 1, 2) || edge(0, 1, 3) || edge(1, 0, 3);
    const p = part[y][x], over = (dx, dy) => same(dx, dy) && part[y + dy][x + dx] && part[y + dy][x + dx] !== p;
    let crease = false; for (let i = 1; p && i <= rim && !crease; i++) crease = over(0, i) || over(i, 0);
    if (m === 'E') out[y][x] = ramp[dim && !lit ? 0 : 1];
    else if (lit) out[y][x] = ramp[2];
    else if (dim || crease) out[y][x] = ramp[0];
    else if (edge(-1, -1, 4) || edge(0, -1, 5) || edge(-1, 0, 5)) out[y][x] = mix(ramp[1], ramp[2], 0.5);
    else if (edge(1, 1, 4) || edge(0, 1, 5) || edge(1, 0, 5)) out[y][x] = mix(ramp[1], ramp[0], 0.5);
    else out[y][x] = ramp[1];
    if (etch[y][x] && !lit) out[y][x] = mix(out[y][x], ramp[0], 0.45);
    if (shine[y][x] && shine[y][x] === p && !dim) out[y][x] = mix(ramp[2], '#ffffff', 0.5);
  }
  return out;
}

/** Draws the sprite into a canvas context, scaled with nearest-neighbour, centred in (x, y, size). */
export function paintSprite(ctx, grid, x, y, size) {
  const N = grid.length, px = Math.max(1, Math.floor(size / N)); const s = px * N;
  const ox = Math.round(x + (size - s) / 2), oy = Math.round(y + (size - s) / 2);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const v = grid[r][c]; if (v) { ctx.fillStyle = v; ctx.fillRect(ox + c * px, oy + r * px, px, px); } }
  return { px, s, ox, oy };
}

// ---- canvas helpers for the Barn and bouts (v33) ----
const cache = new Map();
// v34: store looks. A skin swaps the bug's palette; hats and accessories are tiny pixel overlays placed on the
// sprite's own outline (top of the head, eye line, middle). All cosmetic.
const WEARPIX = {
  tophat: { at: 'top', p: ['..kkkkkk..', '..kkkkkk..', '..kkkkkk..', '..rrrrrr..', 'kkkkkkkkkk'], k: { k: '#1c1a1c', r: '#b02030' } },
  cowboy: { at: 'top', p: ['...bbbb...', '..bbbbbb..', '..dddddd..', 'bbbbbbbbbb', '.bb....bb.'], k: { b: '#c8a26a', d: '#6a4a2a' } },
  crown: { at: 'top', p: ['y..y..y..y', 'yy.yyyy.yy', 'yyyyyyyyyy', 'yrryybbyyy', 'yyyyyyyyyy'], k: { y: '#f8d040', r: '#d03040', b: '#3080ff' } },
  party: { at: 'top', p: ['....w.....', '....p.....', '...ppp....', '...yyy....', '..ppppp...', '.yyyyyyy..'], k: { p: '#ff5fa0', y: '#ffe060', w: '#ffffff' } },
  bow: { at: 'topside', p: ['pp...pp', 'pppppp.', '.ppWpp.', 'pppppp.', 'pp...pp'], k: { p: '#ff4f90', W: '#ffd0e0' } },
  monocle: { at: 'eye', p: ['.yyy.', 'yccy.', 'yccy.', '.yyy.', '...y.', '...y.'], k: { y: '#e0b040', c: '#cfefff' } },
  shades: { at: 'eye', p: ['kkkkkkkkkkkk', 'kkkkk..kkkkk', '.kkk....kkk.'], k: { k: '#111111' } },
  bandana: { at: 'mid', p: ['rrrrrrrrrrrr', '.rrwrrrrwrr.', '..rrrrrrrr..', '....rrrr....'], k: { r: '#c02a2a', w: '#ffffff' } },
  cape: { at: 'back', p: ['rr', 'rrr', 'rrrr', 'rrrr', 'rrrrr', 'rrrrr', 'rrrrrr', 'rrrrrr'], k: { r: '#c02030' } },
  scarf: { at: 'mid', p: ['tttttttttttt', 'tttttttttttt', '........tt..', '........tt..', '........tt..'], k: { t: '#21a7a0' } },
  dapper: { at: 'lip', with: 'monocle', p: ['kk..kkkk..kk', '.kkkk..kkkk.'], k: { k: '#f0e6d0' } }, // the monocle, and a moustache under the eyes (pale: a dark one vanishes into the outline)
};
function bounds(grid) {
  const n = grid.length;
  let top = n, bot = 0, l = n, r = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (grid[y][x]) { top = Math.min(top, y); bot = Math.max(bot, y); l = Math.min(l, x); r = Math.max(r, x); }
  let tl = n, tr = 0; for (let y = top; y < top + 4 && y < n; y++) for (let x = 0; x < n; x++) if (grid[y][x]) { tl = Math.min(tl, x); tr = Math.max(tr, x); }
  return { top, bot, l, r, cx: Math.round((tl + tr) / 2) };
}
function overlay(ctx, grid, shape, eye) {
  const w = WEARPIX[shape]; if (!w) return;
  if (w.with) overlay(ctx, grid, w.with, eye);
  const b = bounds(grid); const pw = Math.max(...w.p.map((r) => r.length)), ph = w.p.length;
  const hgt = b.bot - b.top;
  let x = b.cx - Math.floor(pw / 2), y = b.top - ph + 1;
  if (w.at === 'topside') { x = b.cx + 2; y = b.top - 2; }
  // by the eyes (a bug that shows none: about where a face would be). A wide piece (shades) goes across both, a narrow
  // one (a monocle) on the right-hand eye, each with its lens on its second row; 'lip' is centred a little below them.
  const E = eye || { x: b.cx, y: b.top + Math.round(hgt * 0.22) + 1, right: b.cx + 4 };
  // Stretch the bridge for species with eyes at opposite corners of a wide head.
  if (shape === 'shades' && E.right - E.x > 6) {
    const spread = E.right - E.x;
    ctx.fillStyle = w.k.k;
    ctx.fillRect(E.x - spread, E.y - 1, spread * 2, 1);
    for (const lens of [E.x - spread, E.right]) ctx.fillRect(lens - 2, E.y - 1, 5, 3);
    return;
  }
  if (w.at === 'eye') { y = E.y - 1; x = pw > 6 ? E.x - Math.floor(pw / 2) : E.right - 1; }
  if (w.at === 'lip') { x = E.x - Math.floor(pw / 2); y = E.y + 4; }
  if (w.at === 'mid') y = b.top + Math.round(hgt * 0.42);
  if (w.at === 'back') { x = b.l - 2; y = b.top + Math.round(hgt * 0.3); }
  x = Math.max(0, Math.min(SPRITE - pw, x)); y = Math.max(0, Math.min(SPRITE - ph, y));
  w.p.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { ctx.fillStyle = w.k[ch]; ctx.fillRect(x + c, y + r, 1, 1); } }));
}
// v35: battle gear shows too, fitted to the sprite's own body (its centre run of pixels) and leg tips.
const bodyRun = (grid, y) => { if (!grid[y]?.[31]) return null; let a = 31, b = 32; while (a > 0 && grid[y][a - 1]) a--; while (b < SPRITE - 1 && grid[y][b + 1]) b++; return [a, b]; };
const legTip = (grid, y0, y1) => { let best = null; for (let y = Math.max(0, y0); y <= Math.min(SPRITE - 1, y1); y++) { const x = grid[y].findIndex(Boolean); if (x >= 0 && x < 31 && (!best || x < best[0])) best = [x, y]; } return best; };
function stamp(ctx, p, k, x, y, mirror = false) {
  p.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '.') return; ctx.fillStyle = k[ch]; ctx.fillRect(x + c, y + r, 1, 1); if (mirror) ctx.fillRect(SPRITE - 1 - x - c, y + r, 1, 1); }));
}
export const GEAR_SHAPES = ['shell', 'claws', 'boots', 'helmet', 'shield', 'mandibles', 'armor', 'bandage', 'mythril'];
function gearOverlay(ctx, grid, shape, evolved) {
  const b = bounds(grid), h = b.bot - b.top, at = (f) => b.top + Math.round(h * f);
  let head = b.top; while (head < b.bot && (bodyRun(grid, head)?.reduce((l, r) => r - l) ?? 0) < 5) head++;
  switch (shape) {
    case 'armor': { // legs join the body run on some rows, so plates stop at the body's usual width
      const widths = []; for (let y = at(0.35); y <= at(0.85); y++) { const run = bodyRun(grid, y); if (run) widths.push(run[1] - run[0]); }
      const half = Math.ceil((widths.sort((p, q) => p - q)[widths.length >> 1] || 8) / 2);
      for (let band = 0; band < 3; band++) for (let i = 0; i < 3; i++) {
        const y = at(0.4) + band * 5 + i, run = bodyRun(grid, y); if (!run || run[1] - run[0] < 4) continue;
        const l = Math.max(run[0], 32 - half) + 1, r = Math.min(run[1], 31 + half) - 1;
        ctx.fillStyle = ['#e2e6ea', '#a2a8b0', '#5e646c'][i]; ctx.fillRect(l, y, r - l + 1, 1);
        if (i === 1) { ctx.fillStyle = '#fff6c0'; ctx.fillRect(l + 1, y, 1, 1); ctx.fillRect(r - 1, y, 1, 1); }
      } break;
    }
    case 'shell': [[-6, 0.46], [5, 0.6], [-3, 0.78]].forEach(([dx, f]) => { const x = 32 + dx, y = at(f); if (grid[y]?.[x]) stamp(ctx, ['..w..', '..w..', 'wwyww', '..w..', '..w..'], { w: '#fff2b0', y: '#ffffff' }, x - 2, y - 2); }); break;
    case 'boots': (evolved ? [[0.86, 1]] : [[0.22, 0.45], [0.46, 0.68], [0.69, 1]]).forEach(([f0, f1]) => { const t = legTip(grid, at(f0), at(f1)); if (t) stamp(ctx, ['.BB', '.Bb', 'bbb', 'sss'], { B: '#d08848', b: '#9a5226', s: '#3a2010' }, t[0] - 1, t[1] - 2, true); }); break;
    case 'claws': { const t = legTip(grid, b.top, at(0.42)); if (t) stamp(ctx, ['s...', 'ss..', '.sS.', '.sSS', '..SS'], { s: '#f4f8fc', S: '#8a929c' }, t[0] - 2, t[1] - 3, true); break; }
    case 'mandibles': stamp(ctx, ['g..........g', 'gg........gg', 'Ggg......ggG', '.GGg....gGG.', '..GGg..gGG..'], { g: '#ffe070', G: '#b08a20' }, 26, head - 4); break;
    case 'helmet': stamp(ctx, ['.....ss.....', '...kkkkkk...', '.kkKkKkKkkk.', 'kKkKkKkKkKkk', 'kkkkkkkkkkkk', '.hhhhhhhhhh.'], { k: '#9a6e40', K: '#5c4028', s: '#4a3018', h: '#c89a5a' }, 26, head - 3); break;
    case 'shield': { const t = legTip(grid, at(0.38), at(0.52)) || [b.l, at(0.42)];
      stamp(ctx, ['...gg...', '..gggg..', '.ggVggg.', 'gggVgggG', 'ggggVggG', 'gggVgggG', '.ggVggG.', '..gVgG..', '...gG...', '...s....', '...s....'], { g: '#7cc050', G: '#3e7a2a', V: '#d8f0b0', s: '#5c4028' }, Math.max(0, t[0] - 5), t[1] - 4); break; }
    case 'mythril': { // Mythril Coat: fine silvery-blue true-silver mail over the body, with a faint rune band
      const widths = []; for (let y = at(0.35); y <= at(0.88); y++) { const run = bodyRun(grid, y); if (run) widths.push(run[1] - run[0]); }
      const half = Math.ceil((widths.sort((p, q) => p - q)[widths.length >> 1] || 8) / 2);
      for (let y = at(0.36); y <= at(0.88); y++) {
        const run = bodyRun(grid, y); if (!run || run[1] - run[0] < 4) continue;
        const l = Math.max(run[0], 32 - half), r = Math.min(run[1], 31 + half);
        for (let x = l; x <= r; x++) {
          const ring = (x + y) % 2 === 0;
          ctx.fillStyle = x <= l + 1 ? '#e6f2fb' : x >= r - 1 ? '#5d7186' : ring ? '#b9ccdd' : '#8fa6bd';
          ctx.fillRect(x, y, 1, 1);
        }
      }
      const by = at(0.6), run = bodyRun(grid, by);
      if (run) { const l = Math.max(run[0], 32 - half), r = Math.min(run[1], 31 + half); ctx.fillStyle = '#6d8298'; ctx.fillRect(l, by, r - l + 1, 1); ctx.fillStyle = '#6fb4e8'; for (let x = l + 2; x < r - 1; x += 3) ctx.fillRect(x, by, 1, 1); }
      break;
    }
    case 'bandage': stamp(ctx, ['......ww', '.....wpw', '....wppw', '...wrrw.', '..wrrw..', '.wppw...', 'wpw.....', 'ww......'], { w: '#f4ecdc', p: '#e0b098', r: '#c8433e' }, 33, at(0.48)); break;
    default: break;
  }
}
/** Scale2x (EPX): doubles a pixel grid, rounding its stair-step diagonals. An empty cell counts as a colour. */
function scale2x(src) {
  const n = src.length, at = (x, y) => src[y]?.[x] ?? null, out = Array.from({ length: n * 2 }, () => new Array(n * 2).fill(null));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = src[y][x], a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1);
    out[y * 2][x * 2] = c === a && c !== d && a !== b ? a : p;
    out[y * 2][x * 2 + 1] = a === b && a !== c && b !== d ? b : p;
    out[y * 2 + 1][x * 2] = d === c && d !== b && c !== a ? c : p;
    out[y * 2 + 1][x * 2 + 1] = b === d && b !== a && d !== c ? d : p;
  }
  return out;
}
/**
 * Hats and gear on a fine sprite. They are 64-grid pixel art (`wear`, one colour or null a cell): doubled with
 * their diagonals rounded as often as fits the grid, lit from the top left like the bug, and outlined wherever they
 * stand clear of it.
 * ponytail: Scale2x only doubles, so on the three-, five- and six-times grids the doubled layer is stretched to fit
 * and its pixels come out uneven. A Scale3x would fix three and six if it ever shows.
 */
function paintWear(ctx, wear, body, outline) {
  const N = body.length; let big = wear; while (big.length * 2 <= N) big = scale2x(big);
  const M = big.length, step = N / M, rim = M / SPRITE / 2, at = (v) => Math.round(v * step), on = (x, y) => !!big[y]?.[x];
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const v = big[y][x];
    if (v) ctx.fillStyle = !on(x, y - rim) || !on(x - rim, y) ? mix(v, '#ffffff', 0.3) : !on(x, y + rim) || !on(x + rim, y) ? mix(v, '#000000', 0.3) : v;
    else if (!body[at(y)][at(x)] && [1, rim].some((d) => on(x - d, y) || on(x + d, y) || on(x, y - d) || on(x, y + d))) ctx.fillStyle = outline;
    else continue;
    ctx.fillRect(at(x), at(y), at(x + 1) - at(x), at(y + 1) - at(y));
  }
}
/**
 * The bug's sprite, cached by species, life stage and look, with its accessories: 64x64, or 64 x `fine` a side for
 * bigger drawing (fineFor). Hats and gear are placed by the 64-grid outline either way.
 */
export function spriteCanvas(bug, style, level, fine = 1, frame = 0) {
  const stage = style?.evo === 2 ? 2 : style?.evo === 1 ? 1 : 0;
  const botched = stage > 0 && style?.botched ? style.botched : false; // the quirk word
  const artLevel = stage ? undefined : level;
  const key = `${bug.id}|${youngForm(bug, artLevel) || ''}|${style?.bugskin?.id || ''}|${style?.bughat?.shape || ''}|${style?.bugacc?.shape || ''}|${style?.gear?.shape || ''}|${style?.defense?.shape || ''}|${stage}|${botched}|${fine}|${stage === 1 ? varietyKey(varietyOf(style)) : ''}|${stage === 1 || uncannyOf(botched) ? frame : 0}|${style?.shiny ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);
  const L = stagedLook(lookOf(bug, artLevel), stage, botched), v = stage === 1 && !gbaStage(L, stage, botched) ? varietyOf(style) : null, R = ramps(palFor(L, style, v), PHOTO.has(L.id) ? null : v); // only a Stage II bug wears its variety
  frame = (v?.base === 'rotor' && stage === 1 ? frame & 1 : 0) | (uncannyOf(botched) ? (frame >> 1) << 1 : 0);
  const capless = !!style?.bughat?.shape || style?.gear?.shape === 'helmet' || style?.defense?.shape === 'helmet'; // one hat at a time: a bought one goes on instead of its own
  const { body } = render(L, fine, stage, botched, capless, v, frame, R), N = SPRITE * fine;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(N, N) : Object.assign(document.createElement('canvas'), { width: N, height: N });
  const ctx = c.getContext('2d');
  paintSprite(ctx, body, 0, 0, N);
  if (!style?.defense?.shape && !style?.gear?.shape && !style?.bugacc?.shape && !style?.bughat?.shape) {
    cache.set(key, c);
    return c;
  }
  // overlays write 64-grid pixels: straight onto the 64 canvas, or onto a layer the fine canvas then redraws
  const coarse = spriteArt(L, 1, stage, botched, capless, v, frame);
  const grid = fine === 1 ? body : uncannyOf(botched) ? render(L, 1, stage, botched, capless, v, frame, R).body : gbaStage(L, stage, botched) ? celShade(coarse, R) : shade(coarse, R);
  const wear = Array.from({ length: SPRITE }, () => new Array(SPRITE).fill(null)); let ink = null;
  const x = fine === 1 ? ctx : { set fillStyle(v) { ink = v; }, fillRect(px, py, w, h) { for (let r = py; r < py + h; r++) for (let q = px; q < px + w; q++) if (r >= 0 && r < SPRITE && q >= 0 && q < SPRITE) wear[r][q] = ink; } };
  if (style?.defense?.shape) gearOverlay(x, grid, style.defense.shape, stage); // defense gear goes on first, the attack item over it
  if (style?.gear?.shape) gearOverlay(x, grid, style.gear.shape, stage);
  if (style?.bugacc?.shape) overlay(x, grid, style.bugacc.shape, uncannyOf(botched) && !PHOTO.has(L.id) && hasBotchedBase(L.id) ? botchedEyeSpot(L.id) : eyeSpot(coarse.g));
  if (style?.bughat?.shape) overlay(x, grid, style.bughat.shape);
  if (fine !== 1) paintWear(ctx, wear, body, R.o);
  cache.set(key, c);
  return c;
}
/**
 * A three.js texture of the bug for a 3D scene (pass the THREE module): the finest sprite up close, stepping down to
 * the 64 one, so a bug drawn small or far off looks exactly as it always did. Every level stays pixel-crisp.
 */
export function bugTexture(THREE, bug, style, level) {
  const levels = [TEXTURE_FINE, 2, 1].map((fine) => spriteCanvas(bug, style, level, fine)), map = new THREE.CanvasTexture(levels[0]);
  map.mipmaps = levels; map.generateMipmaps = false; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestMipmapNearestFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
/** Draws a growing bug with nearest-neighbour pixels, a little idle bob and a hop when poked. */
export function drawBug(ctx, bug, { w, h, t = 0, still = false, poke = 0, flip = false, fill = 0.82, style = null, level }) {
  const adultSize = Math.max(1, Math.floor((Math.min(w, h) * fill) / SPRITE)) * SPRITE;
  const s = Math.round(adultSize * bugScale(level, bug.id)), px = s / SPRITE;
  const bob = still ? 0 : Math.round(Math.sin(t / 420) * px * 1.2);
  const hop = Math.round(Math.sin(Math.min(1, poke) * Math.PI) * px * 6);
  const ox = Math.round((w - s) / 2), oy = Math.round((h - adultSize) / 2 + h * 0.03) + adultSize - s + bob - hop;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(w / 2, (h + adultSize) / 2 + h * 0.02, s * 0.36 * (1 - hop / (s || 1)), s * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.imageSmoothingEnabled = false;
  if (flip) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  const rotor = still || style?.evo !== 1 || style?.variety?.base !== 'rotor' ? 0 : Math.floor(t / 90) % 2; // a Stage II rotor turns while it hovers
  const frame = rotor | (still || !style?.evo ? 0 : beatOf(style.botched, t) << 1); // and a botched bug's face does its idle
  ctx.drawImage(spriteCanvas(bug, style, level, fineFor(s), frame), ox, oy, s, s);
  if (isExtinct(bug.id) && s >= 96) {
    const u = Math.max(1, Math.round(px * 1.1));
    const ancient = typeOf(bug.id);
    const [outer, core] = ancient === 'amber' ? ['#ffb830', '#fff2a6'] : ancient === 'abyss' ? ['#38b6d6', '#baf6ff'] : ['#e05a3a', '#ffb07a'];
    const xs = [0.13, 0.87, 0.21, 0.81], ys = [0.68, 0.62, 0.30, 0.26];
    for (let i = 0; i < 4; i++) {
      const phase = still ? 0 : (t / 1800 + i * 0.27) % 1;
      if (!still && phase > 0.9) continue;
      const mx = Math.round(ox + s * xs[i] + (still ? 0 : Math.sin(t / 420 + i * 1.7) * u * 1.5));
      const my = Math.round(oy + s * ys[i] - phase * s * 0.22);
      ctx.fillStyle = outer;
      ctx.fillRect(mx - u, my, u * 3, u);
      ctx.fillRect(mx, my - u, u, u * 3);
      ctx.fillStyle = core;
      ctx.fillRect(mx, my, u, u);
    }
  }
  if (style?.shiny) {
    const u = Math.max(1, Math.round(px * 1.4));
    const phase = still ? 0 : t / 240;
    for (let i = 0; i < 3; i++) {
      const k = still ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(phase + i * 2.1));
      if (k < 0.45) continue;
      const sx = Math.round(ox + s * [0.16, 0.84, 0.78][i]), sy = Math.round(oy + s * [0.22, 0.18, 0.74][i]);
      ctx.fillStyle = i === 1 ? '#7af6ff' : '#fff6a0';
      ctx.fillRect(sx - u, sy - u * 3, u * 2, u * 6);
      ctx.fillRect(sx - u * 3, sy - u, u * 6, u * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - u, sy - u, u * 2, u * 2);
    }
  }
  ctx.restore();
  return { px, s, ox, oy };
}
const GRAVE = [
  '....oooooooo....', '..ooSSSSSSSSoo..', '.oSSSSSSSSSSHHo.', '.oSSSDDSSDDSSHo.', 'oSSSSSDDDDSSSSHo', 'oSSSSSSDDSSSSSHo',
  'oSSSSSSDDSSSSSHo', 'oSSSSSSDDSSSSSHo', 'oSSSSSSSSSSSSSHo', 'oSSDDDDDDDDDSSHo', 'oSSSSSSSSSSSSSHo', 'oSSDDDDDDDSSSSHo',
  'oSSSSSSSSSSSSSHo', 'oSSSSSSSSSSSSSHo', 'oGgGGgGGgGGGgGGo', 'gggggggggggggggg',
];
const GPAL = { o: '#1a1410', S: '#8a8f96', H: '#b8bec6', D: '#4e535a', G: '#4a8a2a', g: '#2e5e1a' };
/** A small pixel-art headstone for a bug that has died. */
export function drawGrave(ctx, { w, h }) {
  const px = Math.max(2, Math.floor((Math.min(w, h) * 0.62) / 16)); const s = px * 16;
  const ox = Math.round((w - s) / 2), oy = Math.round((h - s) / 2);
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const k = GRAVE[r][c]; if (k !== '.') { ctx.fillStyle = GPAL[k]; ctx.fillRect(ox + c * px, oy + r * px, px, px); } }
}
