// Photo avatars + General Store wear for THE GFR Party: composites a player's 240x300 low-poly selfie PNG and their
// equipped store items (HeadWear + BodyWear) onto canvases with the Persona double sticker rim (paper + ink), keeping
// the non-photo anime / painted cast untouched. Pure JS (no .jsx imports) so Node tests can exercise it directly.
import { HeadWear, BodyWear, shirtOf } from '../../avatar/wear.js';
import { looks, shade, shoulderPaths } from '../../avatar/genbust.js';
import { img } from './art.js';
import { P5 } from './style.js';

export const WEAR_SLOTS = ['hat', 'eyes', 'face', 'neck', 'body', 'skin', 'acc'];
// Expanded viewBoxes prevent browser SVG rasterization from clipping wide sombreros, tall wizard hats, or balloons.
export const HEAD_VB = { x: -36, y: -68, w: 132, h: 156 };
export const BODY_VB = { x: -10, y: 10, w: 120, h: 105 };

export function hasPhoto(person) {
  return Boolean(person?.id && person?.avatar?.kind === 'photo');
}

export function photoUrl(person) {
  return hasPhoto(person) ? `/api/avatars/${encodeURIComponent(person.id)}.png?v=${person.avatar.v || 0}` : null;
}

export function hasWear(person) {
  const w = person?.avatar?.wear;
  return Boolean(w && WEAR_SLOTS.some((s) => w[s]));
}

export function wearKey(wear) {
  if (!wear) return '';
  return WEAR_SLOTS.map((s) => {
    const it = wear[s];
    if (!it) return '';
    const f = it.fit ? `${it.fit.x || 0},${it.fit.y || 0},${it.fit.s || 1}` : '';
    return `${s}:${it.shape || ''}:${it.c || ''}:${it.c2 || ''}:${f}`;
  }).filter(Boolean).join(';');
}

const ATTR_MAP = {
  className: 'class',
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeDashoffset: 'stroke-dashoffset',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
  clipPath: 'clip-path',
  fontSize: 'font-size',
  fontFamily: 'font-family',
  fontWeight: 'font-weight',
  textAnchor: 'text-anchor',
  dominantBaseline: 'dominant-baseline',
  transformOrigin: 'transform-origin',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kebab = (k) => ATTR_MAP[k] || k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

function styleStr(st) {
  if (!st || typeof st !== 'object') return '';
  return Object.entries(st).filter(([, v]) => v != null).map(([k, v]) => `${kebab(k)}:${v}`).join(';');
}

/** Serialize the static React element tree returned by HeadWear / BodyWear into SVG XML. */
export function elToSvg(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (Array.isArray(node)) return node.map(elToSvg).join('');
  if (typeof node === 'string' || typeof node === 'number') return esc(node);
  if (typeof node !== 'object') return '';
  if (typeof node.type === 'symbol') return elToSvg(node.props?.children);
  if (typeof node.type === 'function') return elToSvg(node.type(node.props || {}));
  if (typeof node.type !== 'string') return '';

  const tag = node.type;
  const props = node.props || {};
  let attrs = '';
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false || k === 'children' || k === 'key' || k === 'ref' || k === 'data-test' || k === 'aria-hidden') continue;
    if (k === 'style') {
      const s = typeof v === 'string' ? v : styleStr(v);
      if (s) attrs += ` style="${esc(s)}"`;
      continue;
    }
    const name = k === 'viewBox' || k === 'preserveAspectRatio' ? k : kebab(k);
    attrs += ` ${name}="${esc(v === true ? '' : v)}"`;
  }
  const inner = elToSvg(props.children);
  return inner ? `<${tag}${attrs}>${inner}</${tag}>` : `<${tag}${attrs}/>`;
}

/** HeadWear SVG with expanded viewBox so tall hats and wide brims never clip during Image rasterization. */
export function headWearSvg(wear, photo = true) {
  const tree = HeadWear({ wear, photo });
  if (!tree) return null;
  const body = elToSvg(tree.props?.children);
  if (!body) return null;
  const { x, y, w, h } = HEAD_VB;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w * 2}" height="${h * 2}" font-family="Inter, system-ui, sans-serif">${body}</svg>`;
}

/** Neck + faceted shoulders + BodyWear SVG with expanded viewBox. */
export function bodySvg(wear, shirt, skin) {
  const { x, y, w, h } = BODY_VB;
  const neck = `<rect x="42" y="62" width="16" height="22" fill="${esc(shade(skin, -0.25))}"/>`;
  const shoulders = shoulderPaths(shirtOf(wear, shirt)).map((p) => `<path d="${esc(p.d)}" fill="${esc(p.fill)}"/>`).join('');
  const bodyWear = elToSvg(BodyWear({ wear }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w * 2}" height="${h * 2}" font-family="Inter, system-ui, sans-serif">${neck}${shoulders}${bodyWear}</svg>`;
}

export function svgImg(svg) {
  return svg ? img(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`) : null;
}

/** Bust layout inside a w x h box, matching Bust.jsx proportions with top headroom for hats. */
export function bustLayout(w, h) {
  const u = Math.min(w / 100, h / 120) * 0.74;
  const ox = w / 2 - 50 * u;
  const oy = h - 113 * u;
  const hs = (81.4 / 84) * u;
  const eyeY = (oy + 36 * hs) / h;
  return { u, ox, oy, hs, eyeY };
}

export function paintPhotoBust(ctx, w, h, { photoImg, headWearImg, bodyImg, compactBody = false }) {
  const { u, ox, oy, hs } = bustLayout(w, h);
  if (bodyImg?.ok) {
    ctx.save();
    if (compactBody) {
      const sy = oy + 76 * u;
      ctx.beginPath();
      ctx.rect(0, 0, w, sy);
      ctx.rect(ox + 22 * u, sy, 56 * u, h - sy);
      ctx.clip();
    }
    ctx.drawImage(bodyImg, ox + BODY_VB.x * u, oy + BODY_VB.y * u, BODY_VB.w * u, BODY_VB.h * u);
    ctx.restore();
  }
  if (photoImg?.ok) {
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photoImg, ox + 50 * u - 33.6 * hs, oy, 67.2 * hs, 84 * hs);
    ctx.restore();
  }
  if (headWearImg?.ok) {
    ctx.drawImage(headWearImg, ox + 50 * u + (HEAD_VB.x - 30) * hs, oy + (HEAD_VB.y + 12) * hs, HEAD_VB.w * hs, HEAD_VB.h * hs);
  }
}

/** Stamp a dark ink outer rim + white paper inner rim behind rawCanvas so portraits pop on any background. */
export function stickerize(outCtx, rawCanvas, w, h, { inkR = 6, paperR = 3 } = {}) {
  const sil = (color) => {
    const s = document.createElement('canvas'); s.width = w; s.height = h;
    const x = s.getContext('2d');
    x.drawImage(rawCanvas, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
    return s;
  };
  const ring = (src, r) => {
    if (r <= 0) return;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      outCtx.drawImage(src, Math.cos(a) * r, Math.sin(a) * r);
    }
  };
  ring(sil(P5.ink), inkR);
  ring(sil(P5.paper), paperR);
  outCtx.drawImage(rawCanvas, 0, 0);
}

const headCache = new Map();
const bustCache = new Map();

function personKey(person) {
  const a = person?.avatar;
  return `${person?.id || ''}|${a?.kind || ''}|${a?.v || ''}|${a?.seed || ''}|${a?.skinTone || ''}|${wearKey(a?.wear)}`;
}

/**
 * Cached 320x368 head canvas for mini-games: immediately holds `fallbackFn(person)` so frame 0 is never blank,
 * then composites the photo cutout + HeadWear + Persona sticker outline once images load, notifying all waiters.
 */
export function photoHeadSprite(person, onReady, fallbackFn) {
  const key = personKey(person);
  let entry = headCache.get(key);
  if (!entry) {
    const W = 320, H = 368;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const fb = fallbackFn?.(person);
    if (fb) ctx.drawImage(fb, 0, 0, W, H);
    entry = { canvas: c, ready: false, ok: false, waiters: new Set() };
    headCache.set(key, entry);
    if (onReady) entry.waiters.add(onReady);

    const pIm = img(photoUrl(person));
    const wear = person?.avatar?.wear;
    const L = looks(person?.avatar?.seed || person?.id || 'x', person?.avatar?.skinTone);
    const bIm = svgImg(bodySvg(wear, L.shirt, L.skin));
    const hwIm = svgImg(headWearSvg(wear, true));
    const waits = [pIm.ready, ...(bIm ? [bIm.ready] : []), ...(hwIm ? [hwIm.ready] : [])];
    Promise.all(waits).then(() => {
      if (pIm.ok) {
        const raw = document.createElement('canvas'); raw.width = W; raw.height = H;
        paintPhotoBust(raw.getContext('2d'), W, H, { photoImg: pIm, headWearImg: hwIm, bodyImg: bIm, compactBody: true });
        ctx.clearRect(0, 0, W, H);
        stickerize(ctx, raw, W, H, { inkR: 7.5, paperR: 3.8 });
        entry.ok = true;
      }
      entry.ready = true;
      for (const fn of entry.waiters) fn();
      entry.waiters.clear();
    });
  } else if (!entry.ready && onReady) {
    entry.waiters.add(onReady);
  }
  return entry.canvas;
}

/**
 * Cached 3x retina shoulders-up portrait canvas (photo + BodyWear + HeadWear + sticker rim) for cut-ins & ALL-OUT.
 */
export function photoBust(person, w = 200, h = 240, onReady, fallbackFn) {
  const key = `${personKey(person)}|${w}x${h}`;
  let entry = bustCache.get(key);
  if (!entry) {
    const d = 3, W = Math.round(w * d), H = Math.round(h * d);
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.photoOk = false;
    const ctx = c.getContext('2d');
    const fb = fallbackFn?.(person);
    if (fb) ctx.drawImage(fb, 0, 0, W, H);
    entry = { canvas: c, ready: false, ok: false, waiters: new Set() };
    bustCache.set(key, entry);
    if (onReady) entry.waiters.add(onReady);

    const pIm = img(photoUrl(person));
    const wear = person?.avatar?.wear;
    const L = looks(person?.avatar?.seed || person?.id || 'x', person?.avatar?.skinTone);
    const bIm = svgImg(bodySvg(wear, L.shirt, L.skin));
    const hwIm = svgImg(headWearSvg(wear, true));
    const waits = [pIm.ready, ...(bIm ? [bIm.ready] : []), ...(hwIm ? [hwIm.ready] : [])];
    Promise.all(waits).then(() => {
      if (pIm.ok) {
        const raw = document.createElement('canvas'); raw.width = W; raw.height = H;
        paintPhotoBust(raw.getContext('2d'), W, H, { photoImg: pIm, headWearImg: hwIm, bodyImg: bIm });
        ctx.clearRect(0, 0, W, H);
        stickerize(ctx, raw, W, H, { inkR: W * 0.022, paperR: W * 0.011 });
        entry.ok = true;
        c.photoOk = true;
      }
      entry.ready = true;
      for (const fn of entry.waiters) fn();
      entry.waiters.clear();
    });
  } else if (!entry.ready && onReady) {
    entry.waiters.add(onReady);
  }
  return entry.canvas;
}
