// Art for guest fighters drawn as people (server/throwdown/fighters.js, look.sprite). The painted poses are a PRIVATE OVERLAY
// that is never in git: they are served from client/public/<sprite.base>/ (idle.png, punch.png, jump.png, hurt.png and
// portrait.png), copied in at deploy time like the other private art. When a file is missing (the public repo, CI, a
// dev machine without the overlay) every pose is a plain dark silhouette instead, and the game plays exactly the same.
// A sprite with `src` is one still image that is already public (the lobby faun's photo): every pose uses it, tilted by
// `lean`, and the portrait is cropped from it in the browser.
import * as THREE from 'three';
import { GUEST_BY_ID } from '../../../server/throwdown/fighters.js';
import { kindleArt } from './kindleArt.js';

export const POSES = ['idle', 'punch', 'jump', 'hurt'];
export const spriteOf = (sp) => GUEST_BY_ID[sp]?.look?.sprite || null;
/** A pose's pixel size: its own, or the idle one (one-image sprites have a single size). */
export const sizeOf = (S, pose) => S.size[pose] || S.size.idle;
/** How far a pose tilts, in radians toward where he faces (one-image sprites; painted poses don't need it). */
/** The comedy censor patch of a drawn sprite (`censor: { hip: [x, y], w, h, block }`, in fractions of the image): a
 *  rectangle fixed to the body, so it moves and tilts with him in every pose. Pure data, so the tests can check it. */
export function censorRect(S) {
  const C = S?.censor; if (!C) return null;
  const [w, h] = sizeOf(S, 'idle');
  return { x: (C.hip[0] - C.w / 2) * w, y: (C.hip[1] - C.h / 2) * h, w: C.w * w, h: C.h * h, block: C.block, imgW: w, imgH: h };
}
export const leanOf = (S, pose) => ((S?.src || S?.draw) && S.lean?.[pose]) || 0;
const CACHE = new Map(); // sp -> Promise<art>
const HAVE = new Map();  // sp -> art once loaded

const hasDom = () => typeof document !== 'undefined' && typeof Image !== 'undefined';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** A plain silhouette of a stocky bruiser for one pose, in the pose's own pixel size (feet on the bottom edge). */
function silhouette(S, pose) {
  const [w, h] = sizeOf(S, pose);
  const c = canvas(w, h), g = c.getContext('2d');
  const body = S.color || '#2c3556', ink = '#120a10';
  const limb = (x1, y1, x2, y2, t) => { g.beginPath(); g.moveTo(x1 * w, y1 * h); g.lineTo(x2 * w, y2 * h); g.lineWidth = t * w; g.lineCap = 'round'; g.stroke(); };
  const draw = (fn) => { g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 0; fn(true); g.strokeStyle = body; g.fillStyle = body; fn(false); };
  const P = {
    idle: { head: [0.5, 0.12, 0.11], torso: [[0.3, 0.2], [0.72, 0.2], [0.66, 0.6], [0.36, 0.6]], arms: [[0.3, 0.26, 0.16, 0.42], [0.7, 0.26, 0.86, 0.38]], legs: [[0.42, 0.58, 0.18, 0.93], [0.58, 0.58, 0.76, 0.93]], feet: [[0.14, 0.95], [0.8, 0.95]] },
    punch: { head: [0.38, 0.12, 0.1], torso: [[0.26, 0.2], [0.52, 0.2], [0.5, 0.58], [0.28, 0.58]], arms: [[0.46, 0.27, 0.9, 0.25]], legs: [[0.36, 0.56, 0.2, 0.93], [0.46, 0.56, 0.6, 0.93]], feet: [[0.18, 0.95], [0.62, 0.95]] },
    jump: { head: [0.48, 0.15, 0.1], torso: [[0.28, 0.24], [0.66, 0.24], [0.62, 0.55], [0.34, 0.55]], arms: [[0.3, 0.3, 0.12, 0.45], [0.66, 0.3, 0.84, 0.1]], legs: [[0.42, 0.55, 0.14, 0.92], [0.58, 0.55, 0.62, 0.8]], feet: [[0.12, 0.93], [0.64, 0.82]] },
    hurt: { head: [0.28, 0.1, 0.12], torso: [[0.2, 0.18], [0.5, 0.18], [0.62, 0.5], [0.34, 0.5]], arms: [[0.4, 0.3, 0.85, 0.38], [0.5, 0.2, 0.85, 0.26]], legs: [[0.5, 0.5, 0.38, 0.9], [0.58, 0.5, 0.72, 0.88]], feet: [[0.34, 0.95], [0.74, 0.93]] },
  }[S.src || S.draw ? 'idle' : pose];
  draw((outline) => {
    const grow = outline ? 0.02 : 0;
    g.beginPath(); g.arc(P.head[0] * w, P.head[1] * h, (P.head[2] + grow) * w, 0, Math.PI * 2); g.fill();
    g.beginPath(); P.torso.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath(); g.fill(); g.lineWidth = (0.04 + grow) * w; g.lineJoin = 'round'; g.stroke();
    for (const a of P.arms) limb(...a, 0.13 + grow);
    for (const l of P.legs) limb(...l, 0.15 + grow);
    for (const [x, y] of P.feet) { g.beginPath(); g.ellipse(x * w, (y - 0.015) * h, (0.1 + grow) * w, (0.035 + grow) * h, 0, 0, Math.PI * 2); g.fill(); }
  });
  return c;
}
function portraitPlaceholder(S) {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#120a10'; g.beginPath(); g.arc(128, 98, 66, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(128, 262, 122, 96, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = S.color || '#2c3556'; g.beginPath(); g.arc(128, 98, 60, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(128, 262, 116, 90, 0, 0, Math.PI * 2); g.fill();
  return c.toDataURL('image/png');
}

function texture(src) {
  const t = new THREE.Texture(src);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}
const pose = (S, src, w, h) => ({ tex: src ? texture(src) : null, w: w / S.pxPerUnit, h: h / S.pxPerUnit });

/** The plain-silhouette art, built at once (no network). Without a DOM (Node tests) the textures are null. */
export function placeholderArt(sp) {
  const S = spriteOf(sp);
  if (!S) return null;
  if (S.draw === 'kindle' && hasDom()) return kindleArt(S); // Geoff's Kindle is drawn here, so it never shows a silhouette
  const poses = {};
  for (const n of POSES) { const [w, h] = sizeOf(S, n); poses[n] = pose(S, hasDom() ? silhouette(S, n) : null, w, h); }
  return { ok: false, poses, portrait: hasDom() ? portraitPlaceholder(S) : '' };
}

/** Guntrad, drawn: flat low-poly-ish shapes for the body, and his face placed from the game's dealer picture
 *  (`faceCrop` [x, y, w, h] of it, clipped to an oval; the pixels are his, unchanged). Without the picture, a plain head. */
function drawFigure(S, face) {
  const [w, h] = S.size.idle, c = canvas(w, h), g = c.getContext('2d'), O = S.outfit || {};
  const poly = (pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = '#140c12'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); };
  // legs and shoes
  poly([[0.36, 0.6], [0.5, 0.6], [0.48, 0.95], [0.36, 0.95]], O.legs); poly([[0.5, 0.6], [0.64, 0.6], [0.64, 0.95], [0.52, 0.95]], O.legs);
  poly([[0.3, 0.94], [0.49, 0.94], [0.49, 0.99], [0.28, 0.99]], O.shoes); poly([[0.51, 0.94], [0.72, 0.94], [0.72, 0.99], [0.51, 0.99]], O.shoes);
  // arms (behind the torso), torso, then the outfit's front
  poly([[0.24, 0.3], [0.33, 0.29], [0.3, 0.55], [0.21, 0.55]], O.sleeves); poly([[0.67, 0.29], [0.76, 0.3], [0.79, 0.55], [0.7, 0.55]], O.sleeves);
  poly([[0.21, 0.54], [0.3, 0.54], [0.3, 0.6], [0.21, 0.6]], O.hands); poly([[0.7, 0.54], [0.79, 0.54], [0.79, 0.6], [0.7, 0.6]], O.hands);
  poly([[0.3, 0.27], [0.7, 0.27], [0.66, 0.62], [0.34, 0.62]], O.torso);
  if (O.shirt) poly([[0.44, 0.27], [0.56, 0.27], [0.53, 0.5], [0.47, 0.5]], O.shirt);
  if (O.stripe) { poly([[0.31, 0.36], [0.69, 0.36], [0.68, 0.39], [0.32, 0.39]], O.stripe); poly([[0.33, 0.58], [0.67, 0.58], [0.665, 0.61], [0.335, 0.61]], O.stripe); poly([[0.38, 0.62], [0.42, 0.62], [0.41, 0.94], [0.38, 0.94]], O.stripe); poly([[0.58, 0.62], [0.62, 0.62], [0.62, 0.94], [0.59, 0.94]], O.stripe); }
  if (O.bow) { poly([[0.42, 0.255], [0.5, 0.275], [0.42, 0.3]], O.bow); poly([[0.58, 0.255], [0.5, 0.275], [0.58, 0.3]], O.bow); }
  // the censor patch (Zero Suit Guntrad): a heavy pixel mosaic painted onto the same image as the body, over plain,
  // featureless skin (nothing is drawn under it), so it stays put through every pose and lean
  const R = censorRect(S);
  if (R) {
    const b = R.block, shades = ['#8d8d8d', '#b5b5b5', '#6f6f6f', '#a0a0a0', '#7c7c7c', '#c2c2c2'];
    for (let j = 0, row = 0; j < R.h - 0.5; j += b, row++) for (let i = 0, col = 0; i < R.w - 0.5; i += b, col++) {
      g.fillStyle = shades[(row * 7 + col * 3 + ((row * col) % 5)) % shades.length];
      g.fillRect(Math.round(R.x + i), Math.round(R.y + j), Math.min(b, R.w - i) + 0.5, Math.min(b, R.h - j) + 0.5);
    }
    g.strokeStyle = '#3a3a3a'; g.lineWidth = 2; g.strokeRect(R.x, R.y, R.w, R.h);
  }
  // the head: his face from the dealer picture, or a plain oval
  const hx = w * 0.5, hy = h * 0.15, ry = h * 0.125, rx = S.faceCrop ? ry * (S.faceCrop[2] / S.faceCrop[3]) : w * 0.17; // his face keeps its own proportions
  g.save(); g.beginPath(); g.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2); g.closePath();
  if (face) { g.clip(); const [fx, fy, fw, fh] = S.faceCrop; g.drawImage(face, fx, fy, fw, fh, hx - rx, hy - ry, rx * 2, ry * 2); }
  else { g.fillStyle = O.head || '#c9a27e'; g.fill(); }
  g.restore();
  g.beginPath(); g.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2); g.strokeStyle = '#140c12'; g.lineWidth = 3; g.stroke();
  return c;
}

const loadImage = (url) => new Promise((resolve) => {
  if (!hasDom()) return resolve(null);
  const im = new Image(); im.decoding = 'async';
  im.onload = () => resolve(im.naturalWidth > 8 ? im : null); im.onerror = () => resolve(null);
  im.src = url;
});

/** Load the private poses for a sprite guest. Resolves with the real art if every pose and the portrait load, else the
 *  silhouette art (`ok: false`). Never rejects. */
export function loadGuestArt(sp) {
  if (CACHE.has(sp)) return CACHE.get(sp);
  const S = spriteOf(sp);
  const run = (async () => {
    if (!S) return null;
    const fallback = placeholderArt(sp);
    if (S.draw && !hasDom()) { HAVE.set(sp, fallback); return fallback; } // Node tests: no canvas to draw on
    if (S.draw) { // a body drawn here, wearing the face from the game's own picture (never altered, only placed)
      const face = S.face ? await loadImage(S.face) : null;
      if (S.draw === 'kindle') { // Geoff's Kindle: drawn here per pose, no picture involved (client/src/throwdown/kindleArt.js)
        const art = kindleArt(S);
        HAVE.set(sp, art);
        return art;
      }
      const c = drawFigure(S, face);
      const one = { tex: texture(c), w: c.width / S.pxPerUnit, h: c.height / S.pxPerUnit };
      const pc = canvas(256, 256); const [x, y, cw, ch] = S.portrait; pc.getContext('2d').drawImage(c, x, y, cw, ch, 0, 0, 256, 256);
      const art = { ok: !!face, poses: Object.fromEntries(POSES.map((n) => [n, one])), portrait: pc.toDataURL('image/png') };
      HAVE.set(sp, art);
      return art;
    }
    if (S.src) { // one still image for every pose, and a cropped portrait
      const im = await loadImage(S.src);
      if (!im) { HAVE.set(sp, fallback); return fallback; }
      const tex = texture(im), one = { tex, w: im.naturalWidth / S.pxPerUnit, h: im.naturalHeight / S.pxPerUnit };
      const [x, y, cw, ch] = S.portrait || [0, 0, im.naturalWidth, im.naturalWidth];
      const c = canvas(256, 256); c.getContext('2d').drawImage(im, x, y, cw, ch, 0, 0, 256, 256);
      const art = { ok: true, poses: Object.fromEntries(POSES.map((n) => [n, one])), portrait: c.toDataURL('image/png') };
      HAVE.set(sp, art);
      return art;
    }
    const files = await Promise.all([...POSES, 'portrait'].map((n) => loadImage(`${S.base}/${n}.png`)));
    if (files.some((f) => !f)) { HAVE.set(sp, fallback); return fallback; }
    const poses = {};
    POSES.forEach((n, i) => { poses[n] = pose(S, files[i], files[i].naturalWidth, files[i].naturalHeight); });
    const art = { ok: true, poses, portrait: `${S.base}/portrait.png` };
    HAVE.set(sp, art);
    return art;
  })();
  CACHE.set(sp, run);
  return run;
}
/** The art if it has finished loading (else null). */
export const guestArtNow = (sp) => HAVE.get(sp) || null;
/** Select-screen portrait URL: his portrait crop, or a silhouette. */
export const guestPortrait = (sp) => loadGuestArt(sp).then((a) => a?.portrait || '');
