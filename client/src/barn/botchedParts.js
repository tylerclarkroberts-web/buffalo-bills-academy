// Botched bugs, direction A: a cute monster gone wrong. Each species has one clean 64x64 base sprite (botchedSprites.js,
// used ONLY when a bug came back botched) with anchor spots marked on it, and every quirk is a set of small pixel parts
// placed by those anchors, in one shared quirk palette. So a new species needs a base and its anchors; the six quirks
// come for free.
//
// The parts: the two Stage II quirks that are just wrong (lazy: heavy lids and drool; berserk: too many red eyes, a split
// grin and one swollen, veined forearm; haywire: eyes that do not match and sparking feelers) and the three Stage III ones
// where the insect believes it is a person (polite: round glasses, a bow tie, a little moustache and a neat parting;
// salaried: a comb-over, a long necktie and bags under its eyes; squeamish: wide pinprick eyes, a cowlick and sweat).
// Every one of them keeps the tell: one forearm on backwards, ending in a pale human hand with the thumb on the wrong side.
//
// The idle is a GBA one: a two-frame breathe (the body above the waist settles one pixel) and, on the last two beats of
// the loop, the quirk's tell frame swapped in (a slow blink and a Z, the extra eyes all looking, the eyes swapping, a blink
// behind the glasses, a glance to the side, the pupils darting). Pure functions on a 64 grid of '#rrggbb' or null.
import { BOTCHED_BASE } from './botchedSprites.js';

/** The one small palette every quirk part is painted from (plus each species' own skin, skinDark and ink). */
export const QUIRK_PAL = {
  red: '#e83838', redDark: '#8e1c2a', white: '#fffff4', pupil: '#1c1424', hand: '#f4d6ba', handDark: '#c8967a',
  vein: '#7a2a6e', tie: '#283c78', tieLight: '#5a78c8', gold: '#e8b830', bow: '#c02840', hair: '#3a2a20',
  sweat: '#8ad0ff', spark: '#fff060', drool: '#c4ecff', glass: '#dff2ff',
};
const Q = QUIRK_PAL;
/** The species drawn this way. */
export const hasBotchedBase = (id) => Object.prototype.hasOwnProperty.call(BOTCHED_BASE, id);
/** Where a worn accessory finds the eyes (sprite.js eyeSpot's shape): the row through them, their middle, the right eye's column. */
export function botchedEyeSpot(id) {
  const [[x0, y0, , h0], [x1, , w1]] = BOTCHED_BASE[id].anchors.eyes;
  return { x: Math.round((x0 + x1 + w1 - 1) / 2), y: y0 + (h0 >> 1), right: x1 + (w1 >> 1) };
}
/** The beats (of botchedArt.js's eight) that show the quirk's tell frame. */
export const TELL_BEATS = [6, 7];

/** The clean base, as a 64 grid of colours. */
export function baseGrid(id) {
  const b = BOTCHED_BASE[id];
  return b.rows.map((r) => [...r].map((ch) => (ch === '.' ? null : b.pal[parseInt(ch, 16)])));
}

// ---- drawing on the grid ----
const kit = (g) => {
  const N = g.length;
  const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && y >= 0 && x < N && y < N) g[y][x] = c; };
  const get = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? g[y][x] : null);
  /** A pixel pattern: rows of characters, '.' leaves what is there, others look up `col`. */
  const stamp = (pat, x0, y0, col, flip = false) => pat.forEach((row, j) => [...(flip ? [...row].reverse().join('') : row)].forEach((ch, i) => { if (ch !== '.') set(x0 + i, y0 + j, col[ch]); }));
  const line = (pts, c) => { for (let k = 0; k + 1 < pts.length; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c); } };
  const ell = (cx, cy, rx, ry, c, only = null) => { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && (!only || only(x, y))) set(x, y, c); };
  const box = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (get(x, y)) set(x, y, c); };
  /** A limb `w` pixels thick in colour `c`, with a 1px outline `o` wherever it meets the clear background. */
  const limb = (pts, c, o, w = 2) => {
    const mine = new Set();
    for (let k = 0; k + 1 < pts.length; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) mine.add(`${Math.round(x - (w - 1) / 2 + a)},${Math.round(y - (w - 1) / 2 + b)}`); } }
    const out = new Set();
    for (const p of mine) { const [x, y] = p.split(',').map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = `${x + dx},${y + dy}`; if (!mine.has(q) && !get(x + dx, y + dy)) out.add(q); } }
    for (const p of out) { const [x, y] = p.split(',').map(Number); set(x, y, o); }
    for (const p of mine) { const [x, y] = p.split(',').map(Number); set(x, y, c); }
  };
  return { g, set, get, stamp, line, ell, box, limb };
};

// ---- eyes: every quirk repaints both eye boxes ----
/** Wipes an eye box back to skin, keeping the silhouette outline where the box touches the edge. */
const wipe = (K, [x, y, w, h], a) => { for (let Y = y; Y < y + h; Y++) for (let X = x; X < x + w; X++) { const c = K.get(X, Y); if (c && c !== a.ink) K.set(X, Y, a.skin); else if (c === a.ink && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => K.get(X + dx, Y + dy))) K.set(X, Y, a.skin); } };
/** A round eye filling its box: outline, then `fill`, then whatever `inner` draws. */
function roundEye(K, [x, y, w, h], ink, fill, inner) {
  const cx = x + (w - 1) / 2, cy = y + (h - 1) / 2;
  K.ell(cx, cy, w / 2, h / 2, ink); K.ell(cx, cy, w / 2 - 1, h / 2 - 1, fill);
  if (inner) inner(cx, cy);
}
const shut = (K, [x, y, w, h], a) => { const cy = y + Math.floor(h / 2); K.line([[x + 1, cy], [x + w - 2, cy]], a.ink); K.set(x, cy - 1, a.ink); K.set(x + w - 1, cy - 1, a.ink); };

/** Pupils' look offset in whole pixels. */
const EYES = {
  /** The base's own black Pokémon eye, with heavy lids over the top half. */
  lazy(K, b, a, { tell, side }) {
    if (tell) { shut(K, b, a); return; }
    const [x, y, w, h] = b;
    roundEye(K, b, a.ink, Q.pupil, (cx, cy) => { K.set(cx - 1, cy + 1, Q.white); });
    const lid = y + Math.ceil(h / 2) - (side ? 0 : 1); // one lid sags lower than the other
    for (let Y = y; Y < lid; Y++) for (let X = x; X < x + w; X++) if (K.get(X, Y) && K.get(X, Y) !== a.ink) K.set(X, Y, a.skinDark);
    K.line([[x + 1, lid], [x + w - 2, lid]], a.ink);
  },
  /** Red, slanted down to the middle, with a pinhole pupil. */
  berserk(K, b, a, { tell, side }) {
    const [x, y, w, h] = b, look = tell ? (side ? -1 : 1) : 0;
    roundEye(K, b, a.ink, Q.red, (cx, cy) => { K.set(cx + look, cy + 1, Q.pupil); K.set(cx + look - 1, cy - 1 + 1, Q.white); K.line([[x + 1, y + h - 2], [x + w - 2, y + h - 2]], Q.redDark); });
    // the brow: a hard line falling toward the nose, skin above it
    const inner = side ? x : x + w - 1, outer = side ? x + w - 1 : x;
    K.line([[outer, y], [inner, y + 2]], a.ink);
    for (let X = x; X < x + w; X++) { const t = Math.abs(X - outer) / (w - 1), lim = y + Math.round(t * 2); for (let Y = y - 1; Y < lim; Y++) if (K.get(X, Y)) K.set(X, Y, a.skin); }
    K.line([[outer, y - 1], [inner, y + 1]], a.ink);
  },
  /** One eye a red spiral, the other a pinprick; on the tell beats they swap. */
  haywire(K, b, a, { tell, side }) {
    const big = (side === 0) !== tell;
    if (big) roundEye(K, b, a.ink, Q.white, (cx, cy) => { K.ell(cx, cy, 1.6, 1.6, Q.red); K.set(cx, cy, Q.pupil); K.set(cx + 1, cy - 1, Q.white); });
    else { const [x, y, w, h] = b, cx = x + (w - 1) / 2, cy = y + (h - 1) / 2; K.ell(cx, cy, 1.6, 1.6, a.ink); K.set(cx, cy, Q.white); }
  },
  /** The base eye, tidy, behind round glasses; it blinks on the tell. */
  polite(K, b, a, { tell }) {
    if (tell) shut(K, b, a);
    else roundEye(K, b, a.ink, Q.pupil, (cx, cy) => { K.set(cx - 1, cy - 1, Q.white); K.set(cx, cy - 1, Q.white); });
  },
  /** Tired: the pupils glance off to the side on the tell, bags underneath. */
  salaried(K, b, a, { tell }) {
    const [x, y, w, h] = b, look = tell ? -1 : 0;
    roundEye(K, [x, y + 1, w, h - 1], a.ink, Q.white, (cx, cy) => { K.set(cx + look, cy, Q.pupil); K.set(cx + look - 1, cy, Q.pupil); K.set(cx + look, cy + 1, Q.pupil); K.set(cx + look - 1, cy + 1, Q.pupil); });
    for (let X = x; X < x + w; X++) if (K.get(X, y)) K.set(X, y, a.skinDark); // a heavy flat lid
    K.line([[x + 1, y + h], [x + w - 2, y + h]], a.skinDark); // and the bags
  },
  /** Wide white eyes, tiny pupils that dart. */
  squeamish(K, b, a, { tell, side }) {
    const look = tell ? (side ? 1 : 1) : 0, up = tell ? -1 : 0;
    roundEye(K, b, a.ink, Q.white, (cx, cy) => { K.set(cx + look, cy + up, Q.pupil); });
  },
};

// ---- the tell every botched bug shares: a forearm on backwards, ending in a pale human hand, thumb on the wrong side ----
const HAND = ['.o.o.o..', 'oPoPoPo.', 'oPPPPPoo', 'oPPPPPPo', '.opPPoPo', '..oPPo..'];
function backwardsHand(K, a, lift = 0) {
  const [ex, ey] = a.elbow, [wx, wy] = a.wrist;
  K.limb([[ex, ey], [wx, wy - lift]], a.skin, a.ink, 2); // the forearm bends the way an elbow does not
  K.limb([[wx - 1, wy - lift], [wx, wy - lift - 1]], Q.hand, a.ink, 2); // a pale wrist where the shell stops
  K.stamp(HAND, wx - 4, wy - lift - 7, { o: a.ink, P: Q.hand, p: Q.handDark });
}

// ---- the quirks ----
const GRIN = ['ooooooooo', 'oWMWMWMWo', 'oMWMWMWMo', '.ooo.ooo.']; // split down the middle
const DROP = ['.s.', 'sss', 'sws', '.s.'];
const Z = ['zzz', '.z.', 'zzz'];
const BOWTIE = ['o.....o', 'oBo.oBo', 'oBBoBBo', 'oBo.oBo', 'o.....o'];
const SPARK = ['.y.', 'yWy', '.y.'];
const mouthBox = (K, a, w = 6, h = 3) => K.box(a.mouth[0] - (w >> 1) + 1, a.mouth[1] - 1, w, h, a.skin);

const QUIRK_PARTS = {
  lazy(K, a, { tell, drip }) {
    mouthBox(K, a);
    K.line([[a.mouth[0] - 1, a.mouth[1]], [a.mouth[0] + 2, a.mouth[1] + 1]], a.ink); // a slack, crooked mouth
    for (let i = 1; i <= 1 + drip; i++) K.set(a.mouth[0] + 2, a.mouth[1] + 1 + i, Q.drool);
    if (tell) K.stamp(Z, a.eyes[1][0] + a.eyes[1][2] + 1, a.eyes[1][1] - 5, { z: Q.white });
  },
  berserk(K, a, { tell }) {
    // the forearm that is not on backwards has swollen up, veined
    const [cx, cy, rx, ry] = a.swell;
    K.ell(cx, cy, rx + 1, ry + 1, a.ink); K.ell(cx, cy, rx, ry, a.skin);
    K.ell(cx, cy, rx, ry, a.skinDark, (x, y) => ((x - cx + 1.2) / rx) ** 2 + ((y - cy + 1.2) / ry) ** 2 > 1); // its shadow side
    K.line([[cx - 1, cy - ry + 1], [cx + 1, cy - 1], [cx - 1, cy + 1], [cx, cy + ry - 1]], Q.vein);
    K.line([[cx + 1, cy - 1], [cx + 2, cy - 2]], Q.vein); K.line([[cx - 1, cy + 1], [cx - 2, cy + 2]], Q.vein);
    // a cluster of extra red eyes on the brow, and the split grin
    for (const [x, y, n] of a.extra) { // on the tell they all open and look at you
      if (n === 5) K.stamp(['.ooo.', 'oRWRo', 'orKro', '.ooo.'], x - 2, y - 1, { o: a.ink, R: Q.red, r: Q.redDark, W: tell ? Q.white : Q.red, K: Q.pupil });
      else K.stamp(['.o.', 'oRo', '.o.'], x - 1, y - 1, { o: a.ink, R: tell ? Q.red : Q.redDark });
    }
    mouthBox(K, a, 9, 4);
    K.stamp(GRIN, a.mouth[0] - 4, a.mouth[1] - 1, { o: a.ink, W: Q.white, M: Q.redDark });
  },
  haywire(K, a, { tell, beat }) {
    mouthBox(K, a);
    K.line([[a.mouth[0] - 2, a.mouth[1] + 1], [a.mouth[0], a.mouth[1]], [a.mouth[0] + 1, a.mouth[1] + 1], [a.mouth[0] + 3, a.mouth[1] - 1]], a.ink); // a zigzag mouth
    const [p, q] = a.tips, at = tell ? q : beat % 2 ? p : null;
    if (at) K.stamp(SPARK, at[0] - 1, at[1] - 1, { y: Q.spark, W: Q.white });
    if (tell) K.stamp(SPARK, p[0] - 1, p[1] - 1, { y: Q.spark, W: Q.white });
  },
  polite(K, a, { tell }) {
    const [[x0, y0, w0, h0], [x1, y1, w1, h1]] = a.eyes;
    for (const [x, y, w, h] of a.eyes) { const cx = x + (w - 1) / 2, cy = y + (h - 1) / 2; for (let t = 0; t < 48; t++) { const r = (t / 48) * Math.PI * 2; K.set(cx + Math.cos(r) * (w / 2 + 0.5), cy + Math.sin(r) * (h / 2 + 0.5), Q.gold); } }
    K.line([[x0 + w0, y0 + (h0 >> 1)], [x1 - 1, y1 + (h1 >> 1)]], Q.gold); // the bridge
    mouthBox(K, a);
    K.line([[a.mouth[0] - 2, a.mouth[1] - 1], [a.mouth[0] + 3, a.mouth[1] - 1]], Q.hair); // a small moustache
    K.set(a.mouth[0] - 3, a.mouth[1], Q.hair); K.set(a.mouth[0] + 4, a.mouth[1], Q.hair);
    K.line([[a.mouth[0], a.mouth[1] + 1], [a.mouth[0] + 1, a.mouth[1] + 1]], a.ink); // a prim little smile
    const [cl, cr, cy] = a.crown; // a neat side parting
    K.line([[cl + 2, cy + 1], [cr - 2, cy + 1]], Q.hair); K.line([[cl + 1, cy + 2], [cl + 5, cy + 2]], Q.hair); K.set(cl + 6, cy + 2, a.skin);
    K.stamp(BOWTIE, a.neck[0] - 2, a.neck[1] - 2, { o: a.ink, B: Q.bow });
    void tell;
  },
  salaried(K, a, { tell }) {
    const [cl, cr, cy] = a.crown; // three long strands combed over from one side
    for (let i = 0; i < 3; i++) K.line([[cl + 1, cy + 3 - i], [Math.round((cl + cr) / 2), cy + 1 - i], [cr - 2 - i * 2, cy + 2 - i + (tell && i === 2 ? -2 : 0)]], Q.hair);
    mouthBox(K, a);
    K.line([[a.mouth[0] - 1, a.mouth[1]], [a.mouth[0] + 2, a.mouth[1]]], a.ink); // a flat, tired mouth
    const [nx, ny] = a.neck, L = a.tie; // the knot and a long tie down the chest
    K.stamp(['ooooo', 'oTTTo', '.oTo.'], nx - 1, ny - 1, { o: a.ink, T: Q.tie });
    for (let i = 2; i < L; i++) { K.set(nx, ny + i, a.ink); K.set(nx + 1, ny + i, (i % 3 === 0 ? Q.tieLight : Q.tie)); K.set(nx + 2, ny + i, Q.tie); K.set(nx + 3, ny + i, a.ink); K.set(nx + 1, ny + i - 1 + 1, i % 3 === 0 ? Q.tieLight : Q.tie); }
    K.stamp(['oTTo', '.oo.'], nx, ny + L, { o: a.ink, T: Q.tie });
    if (tell) K.stamp(DROP, a.eyes[0][0] - 3, a.eyes[0][1] - 2, { s: Q.sweat, w: Q.white });
  },
  squeamish(K, a, { tell, drop }) {
    mouthBox(K, a);
    K.line([[a.mouth[0] - 2, a.mouth[1] + 1], [a.mouth[0] - 1, a.mouth[1]], [a.mouth[0], a.mouth[1] + 1], [a.mouth[0] + 1, a.mouth[1]], [a.mouth[0] + 2, a.mouth[1] + 1], [a.mouth[0] + 3, a.mouth[1]]], a.ink); // a wobbling frown
    const [cl, cr, cy] = a.crown, mid = Math.round((cl + cr) / 2); // a nervous cowlick
    K.line([[mid - 1, cy + 1], [mid, cy - 1], [mid + 2, cy - 2]], Q.hair); K.set(mid + 1, cy + 1, Q.hair);
    K.stamp(DROP, a.eyes[1][0] + a.eyes[1][2] - 1, a.eyes[1][1] - 4 + (drop % 3), { s: Q.sweat, w: Q.white });
    if (tell) K.stamp(DROP, a.eyes[0][0] - 2, a.eyes[0][1] - 3, { s: Q.sweat, w: Q.white });
  },
};

/**
 * Species `id`'s botched sprite for quirk `q` at idle beat `beat` (0-7; beat 0 is the still picture): a new 64 grid.
 * Odd beats breathe, the TELL_BEATS show the tell. Only for species with a base (hasBotchedBase).
 */
export function botchedGrid(id, q, beat = 0) {
  const a = BOTCHED_BASE[id].anchors, b = ((beat % 8) + 8) % 8, tell = TELL_BEATS.includes(b);
  const g = baseGrid(id), K = kit(g);
  backwardsHand(K, a, q === 'polite' && tell ? 2 : 0); // the polite one gives a little wave
  a.eyes.forEach((box, side) => { wipe(K, box, a); EYES[q](K, box, a, { tell, side }); });
  QUIRK_PARTS[q](K, a, { tell, beat: b, drip: b >> 1, drop: b });
  // the breathe: everything above the waist settles one pixel on odd beats; the waist row gives way so the feet stay put
  if (b % 2 === 0) return g;
  const out = g.map((row) => row.slice());
  for (let y = a.waist; y >= 1; y--) out[y] = g[y - 1].slice();
  out[0] = new Array(64).fill(null);
  return out;
}
