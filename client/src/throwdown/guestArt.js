// Art for guest fighters drawn as people (server/throwdown/fighters.js, look.sprite). The painted poses are a PRIVATE OVERLAY
// that is never in git: they are served from client/public/<sprite.base>/ (idle.png, punch.png, jump.png, hurt.png and
// portrait.png), copied in at deploy time like the other private art. When a file is missing (the public repo, CI, a
// dev machine without the overlay) every pose is a plain dark silhouette instead, and the game plays exactly the same.
import * as THREE from 'three';
import { GUEST_BY_ID } from '../../../server/throwdown/fighters.js';

export const POSES = ['idle', 'punch', 'jump', 'hurt'];
export const spriteOf = (sp) => GUEST_BY_ID[sp]?.look?.sprite || null;
const CACHE = new Map(); // sp -> Promise<art>
const HAVE = new Map();  // sp -> art once loaded

const hasDom = () => typeof document !== 'undefined' && typeof Image !== 'undefined';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** A plain silhouette of a stocky bruiser for one pose, in the pose's own pixel size (feet on the bottom edge). */
function silhouette(S, pose) {
  const [w, h] = S.size[pose];
  const c = canvas(w, h), g = c.getContext('2d');
  const body = S.color || '#2c3556', ink = '#120a10';
  const limb = (x1, y1, x2, y2, t) => { g.beginPath(); g.moveTo(x1 * w, y1 * h); g.lineTo(x2 * w, y2 * h); g.lineWidth = t * w; g.lineCap = 'round'; g.stroke(); };
  const draw = (fn) => { g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 0; fn(true); g.strokeStyle = body; g.fillStyle = body; fn(false); };
  const P = {
    idle: { head: [0.5, 0.12, 0.11], torso: [[0.3, 0.2], [0.72, 0.2], [0.66, 0.6], [0.36, 0.6]], arms: [[0.3, 0.26, 0.16, 0.42], [0.7, 0.26, 0.86, 0.38]], legs: [[0.42, 0.58, 0.18, 0.93], [0.58, 0.58, 0.76, 0.93]], feet: [[0.14, 0.95], [0.8, 0.95]] },
    punch: { head: [0.38, 0.12, 0.1], torso: [[0.26, 0.2], [0.52, 0.2], [0.5, 0.58], [0.28, 0.58]], arms: [[0.46, 0.27, 0.9, 0.25]], legs: [[0.36, 0.56, 0.2, 0.93], [0.46, 0.56, 0.6, 0.93]], feet: [[0.18, 0.95], [0.62, 0.95]] },
    jump: { head: [0.48, 0.15, 0.1], torso: [[0.28, 0.24], [0.66, 0.24], [0.62, 0.55], [0.34, 0.55]], arms: [[0.3, 0.3, 0.12, 0.45], [0.66, 0.3, 0.84, 0.1]], legs: [[0.42, 0.55, 0.14, 0.92], [0.58, 0.55, 0.62, 0.8]], feet: [[0.12, 0.93], [0.64, 0.82]] },
    hurt: { head: [0.28, 0.1, 0.12], torso: [[0.2, 0.18], [0.5, 0.18], [0.62, 0.5], [0.34, 0.5]], arms: [[0.4, 0.3, 0.85, 0.38], [0.5, 0.2, 0.85, 0.26]], legs: [[0.5, 0.5, 0.38, 0.9], [0.58, 0.5, 0.72, 0.88]], feet: [[0.34, 0.95], [0.74, 0.93]] },
  }[pose];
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
  const poses = {};
  for (const n of POSES) { const [w, h] = S.size[n]; poses[n] = pose(S, hasDom() ? silhouette(S, n) : null, w, h); }
  return { ok: false, poses, portrait: hasDom() ? portraitPlaceholder(S) : '' };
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
