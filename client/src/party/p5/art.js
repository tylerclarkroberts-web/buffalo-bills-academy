// Painted art for THE GFR Party: generated in the house anime style, converted to webp by scripts/party-art.mjs and
// shipped under /party-art. Nothing here is fetched until a screen asks for it (lazy per screen).
//
// The cast: 18 painted cowpokes, a 3 x 6 grid of skin (light / medium / deep) by hair (dark short, silver short,
// bearded, dark long, light long, bald or buzzed). A player's avatar traits pick the cell, so the same person always
// gets the same portrait; anyone whose traits do not fit cleanly still lands on one deterministic cell. Connor and
// Breiden (and Holly) have bespoke portraits.
import { traitsOf } from './anime.js';
import { cleanPick, DEFAULT_PICK } from '../../../../server/party/roster.js';

const BASE = '/party-art';
const ANIME_DIR = `${BASE}/anime`;
const set = (kind, ids, suffix = '') => Object.fromEntries(ids.map((id) => [id, `${ANIME_DIR}/${kind}-${id}${suffix}.webp`]));
/** The anime set: everything under /party-art/anime, one file per id (backgrounds also get a small -lo twin). */
const BG_IDS = ['quickdraw', 'lasso', 'derby', 'minecart', 'smoke', 'whack', 'jar', 'tumble', 'bottles', 'chili', 'cowmilk', 'spank', 'holly', 'vespa', 'keetch', 'allout-bg', 'finale-bg'];
const EV_IDS = ['calhoun', 'acid', 'charity', 'faun', 'flood', 'foreman', 'heeshee', 'stampede', 'tumbleweed'];
const ANIME = {
  board: `${ANIME_DIR}/board.webp`, boardLo: `${ANIME_DIR}/board-lo.webp`,
  bg: set('bg', BG_IDS), bgLo: set('bg', BG_IDS, '-lo'),
  ev: set('ev', EV_IDS),
  cast: set('cast', [
    'L1', 'L2', 'L3', 'L4', 'L5', 'L6',
    'M1', 'M2', 'M3', 'M4', 'M5', 'M6',
    'D1', 'D2', 'D3', 'D4', 'D5', 'D6',
    'breiden', 'connor', 'holly',
  ]),
};
export const ART = {
  title: `${ANIME_DIR}/title.webp`,
  board: ANIME.board, boardLo: ANIME.boardLo,
  bg: (id) => ANIME.bg[id] || `${BASE}/bg/${id}.webp`, bgLo: (id) => ANIME.bgLo[id] || `${BASE}/bg/${id}-lo.webp`,
  ev: (id) => ANIME.ev[id] || `${BASE}/ev/${id}.webp`,
  cast: (k) => ANIME.cast[k] || `${BASE}/cast/${k}.webp`, head: (k) => ANIME.cast[k] || `${BASE}/cast/${k}-head.webp`,
  bug: (plan) => `${BASE}/bugs/${plan}.webp`,
};
/** Mini games that have a painted background (all 15). */
export const BG_GAMES = ['quickdraw', 'lasso', 'derby', 'minecart', 'smoke', 'whack', 'jar', 'tumble', 'bottles', 'chili', 'cowmilk', 'spank', 'holly', 'vespa', 'keetch'];
/** Event card art by event id (and the hazards). */
export const EV_ART = { faun: 'faun', foreman: 'foreman', tumbleweed: 'tumbleweed', heeshee: 'heeshee', calhoun: 'calhoun', stampede: 'stampede',
  acid: 'acid', charity: 'charity', flood: 'flood', buckle: 'calhoun' };

const lum = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); if (Number.isNaN(n)) return 0.5; return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

/** The cast cell for a person: 'L1'..'D6' (or a bespoke key). */
export function castOf(person) {
  if (person?.cast) return person.cast;
  const name = String(person?.name || '').toLowerCase();
  if (/^connor\b/.test(name)) return 'connor';
  if (/^breiden\b/.test(name)) return 'breiden';
  const T = traitsOf(person);
  const l = lum(T.skin);
  const skin = l > 0.68 ? 'L' : l > 0.45 ? 'M' : 'D';
  const hl = lum(T.hair), red = /^#b8/i.test(String(T.hair));
  let hair;
  if (T.style === 'long' || T.style === 'bun') hair = hl > 0.45 || red ? 5 : 4;
  else if (T.style === 'bald' || T.style === 'buzz') hair = 6;
  else if (T.beard) hair = 3;
  else if (hl > 0.55) hair = 2;
  else hair = 1;
  return `${skin}${hair}`;
}
/**
 * Cast keys for everyone at one table, so no two seats share a portrait: a taken cell moves to the nearest free hair
 * group in the same skin tone (then the neighbouring tone). Deterministic by seat order.
 */
export function castTable(people) {
  const used = new Set(), out = [];
  const ORDER = { L: ['L', 'M', 'D'], M: ['M', 'L', 'D'], D: ['D', 'M', 'L'] };
  for (const p of people) {
    let k = castOf({ ...p, cast: null });
    if (used.has(k) && /^[LMD]\d$/.test(k)) {
      const h = Number(k[1]); let found = null;
      for (const sk of ORDER[k[0]]) { for (let d = 1; d <= 5 && !found; d++) for (const hh of [h + d, h - d]) { const c = `${sk}${((hh - 1 + 6) % 6) + 1}`; if (!used.has(c)) { found = c; break; } } if (found) break; }
      k = found || k;
    }
    used.add(k); out.push(k);
  }
  return out;
}
/** Head-chip URL for a person. */
export const headOf = (person) => ART.head(castOf(person));
/** Transparent character paintings for the lobby picker, board, cut-ins and mini-game sprites. */
export const CHARS = `${BASE}/chars`;
/**
 * What a seat looks like: a picked character wins over the cast cell. `me` is today's behaviour (your own painted
 * portrait), `bug` hands the seat to your partner bug, and a named character uses its own painting when one exists.
 * `src` is the head chip and `full` the whole portrait (cut-ins, the finale); either is null when nothing is painted.
 */
export function lookOf(person) {
  const pick = cleanPick(person?.pick) || DEFAULT_PICK;
  if (pick === 'me') { const k = castOf(person); return { kind: 'me', pick, src: ART.head(k), full: ART.cast(k) }; }
  if (pick === 'bug') return { kind: 'bug', pick, src: null, full: null };
  const painting = `${CHARS}/${pick}.webp`;
  return { kind: 'char', pick, src: painting, full: painting };
}

// ---------------------------------------------------------------- image cache (canvas use)
const cache = new Map();
/** An <img> for `url`, loading once; `.ok` is true when it can be drawn. */
export function img(url) {
  let im = cache.get(url);
  if (!im) {
    im = new Image(); im.decoding = 'async'; im.ok = false;
    im.ready = new Promise((res) => { im.onload = () => { im.ok = true; res(im); }; im.onerror = () => res(im); });
    im.src = url; cache.set(url, im);
  }
  return im;
}
/** Start loading a mini game's background (call on the intro card so it is there by the countdown). */
export function preloadBg(id) { if (BG_GAMES.includes(id)) { img(ART.bgLo(id)); img(ART.bg(id)); } }

/**
 * Paint a mini game's background, cover-fit to w x h (focus: where to keep in frame, 0..1 per axis), with an optional
 * ink scrim so the play pieces stay readable. Returns false while nothing is loaded (draw your vector backdrop then).
 */
export function paintBg(ctx, id, w, h, { fx = 0.5, fy = 0.5, dim = 0.25, tint = null } = {}) {
  const hi = img(ART.bg(id)), lo = hi.ok ? null : img(ART.bgLo(id));
  const im = hi.ok ? hi : lo?.ok ? lo : null;
  if (!im) return false;
  const iw = im.naturalWidth, ih = im.naturalHeight, s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, (w - dw) * fx, (h - dh) * fy, dw, dh);
  if (dim > 0) { ctx.fillStyle = `rgba(11,11,13,${dim})`; ctx.fillRect(0, 0, w, h); }
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h); }
  ctx.restore();
  return true;
}

// ---------------------------------------------------------------- painted bugs (tinted, with a sticker outline)
const bugCache = new Map();
/** A painted bug sprite tinted to `col`, `size` px square with a white sticker rim, or null until the art loads. */
export function paintedBug(plan, col, size) {
  const im = img(ART.bug(plan));
  if (!im.ok) return null;
  const sb = Math.max(12, Math.round(size / 8) * 8), key = `${plan}|${col}|${sb}`;
  let c = bugCache.get(key);
  if (c) return c;
  const d = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1), S = Math.round(sb * d), pad = Math.round(S * 0.08);
  // tint: multiply the pale painting by the species colour, keep the alpha
  const t = document.createElement('canvas'); t.width = t.height = S; const tx = t.getContext('2d');
  tx.drawImage(im, pad, pad, S - 2 * pad, S - 2 * pad);
  tx.globalCompositeOperation = 'multiply'; tx.fillStyle = col; tx.fillRect(0, 0, S, S);
  tx.fillStyle = '#a7a1be';
  tx.beginPath(); tx.moveTo(S * 0.7, 0); tx.lineTo(S, 0); tx.lineTo(S, S); tx.lineTo(S * 0.35, S); tx.closePath(); tx.fill();
  tx.globalCompositeOperation = 'destination-in'; tx.drawImage(im, pad, pad, S - 2 * pad, S - 2 * pad);
  // rim: the silhouette in paper, nudged round 8 ways, under the tinted bug
  c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const sil = document.createElement('canvas'); sil.width = sil.height = S; const sx = sil.getContext('2d');
  sx.drawImage(im, pad, pad, S - 2 * pad, S - 2 * pad); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, S, S);
  const r = Math.max(1.25, S * 0.018);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; x.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); }
  x.drawImage(t, 0, 0);
  c.size = sb; bugCache.set(key, c);
  if (bugCache.size > 200) bugCache.delete(bugCache.keys().next().value);
  return c;
}
