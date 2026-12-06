// House-style bugs: each Barn species redrawn as an inked, cel-shaded vector insect. The body plan comes from the
// species' order (beetles and true bugs get a shell, ants and wasps get segments, mantises and stick insects are long,
// moths, cicadas and lacewings get wings, roaches and crickets get long feelers) and the colour is sampled from the
// species' real Barn sprite, so a bug still reads as that bug.
import { BY_ID } from '../../../../server/engine/creatures.js';
import { shade } from '../../avatar/genbust.js';
import { P5, TAU } from './style.js';

const planCache = new Map(), colCache = new Map();
export function planOf(sp) {
  if (planCache.has(sp)) return planCache.get(sp);
  const o = String(BY_ID[sp]?.order || sp || '').toLowerCase();
  const p = /mantis|stick|mantidfly/.test(o) ? 'long' : /ant |^ant|wasp|formic/.test(o) ? 'ant' : /moth|cicada|lacewing|griffin|planthopper|fly/.test(o) ? 'wing' : /roach|cricket|gnat/.test(o) ? 'roach' : 'beetle';
  planCache.set(sp, p); return p;
}
/** The species' main colour, sampled from its sprite (the most saturated common colour), else a warm brown. */
export function colourOf(bug, sprite) {
  const key = bug?.sp || 'x';
  if (colCache.has(key)) return colCache.get(key);
  let col = '#7a4a2a';
  try {
    if (sprite) {
      const x = sprite.getContext('2d'), d = x.getImageData(0, 0, sprite.width, sprite.height).data, bins = new Map();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx < 40 || mx - mn < 30) continue; // skip outlines and greys
        const k = `${r >> 5}|${g >> 5}|${b >> 5}`, e = bins.get(k) || { n: 0, r: 0, g: 0, b: 0 }; e.n += 1 + (mx - mn) / 64; e.r += r; e.g += g; e.b += b; bins.set(k, e);
      }
      let best = null; for (const e of bins.values()) if (!best || e.n > best.n) best = e;
      if (best) {
        // recompute a plain average for the winning bin
        let R = 0, G = 0, B = 0, N = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const k = `${d[i] >> 5}|${d[i + 1] >> 5}|${d[i + 2] >> 5}`; if (bins.get(k) === best) { R += d[i]; G += d[i + 1]; B += d[i + 2]; N++; } }
        if (N) col = `#${[R, G, B].map((v) => Math.round(v / N).toString(16).padStart(2, '0')).join('')}`;
      }
    }
  } catch { /* tainted or missing */ }
  colCache.set(key, col); return col;
}

const ink = (ctx, w) => { ctx.strokeStyle = P5.ink; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };
/**
 * Draw the bug centred at (0, 0) pointing up (head at -y), `s` px long. `t` animates the legs.
 */
export function paintBug(ctx, plan, col, s, t = 0) {
  const u = s / 100, lw = Math.max(1, 2.6 * u), dark = shade(col, -0.38), lite = shade(col, 0.45);
  const legs = (ys, len, spread = 1) => {
    ink(ctx, Math.max(1, 3 * u));
    ys.forEach((y, i) => { const w = Math.sin(t * 22 + i * 2.1) * 6 * u; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 8 * u, y * u); ctx.lineTo(sd * (20 + len * 0.5) * u * spread, (y - 6) * u + w * sd); ctx.lineTo(sd * (24 + len) * u * spread, (y + 10) * u + w * sd); ctx.stroke(); } });
  };
  const antenna = (len, curl = 1) => { ink(ctx, Math.max(1, 2 * u)); for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 5 * u, -38 * u); ctx.quadraticCurveTo(sd * 18 * u * curl, (-46 - len * 0.4) * u, sd * (12 + len * 0.3) * u, (-40 - len) * u); ctx.stroke(); } };
  const blob = (x, y, rx, ry, fill = col, shadow = true) => {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x * u, y * u, rx * u, ry * u, 0, 0, TAU); ctx.fill();
    if (shadow) { ctx.save(); ctx.beginPath(); ctx.ellipse(x * u, y * u, rx * u, ry * u, 0, 0, TAU); ctx.clip(); ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse((x + rx * 0.45) * u, (y + ry * 0.2) * u, rx * u, ry * 1.1 * u, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ink(ctx, lw); ctx.beginPath(); ctx.ellipse(x * u, y * u, rx * u, ry * u, 0, 0, TAU); ctx.stroke();
  };
  const shine = (x, y, len) => { ctx.strokeStyle = P5.paper; ctx.lineWidth = Math.max(1, 2.4 * u); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x * u, y * u); ctx.lineTo(x * u, (y + len) * u); ctx.stroke(); };
  const eyes = (y, sep = 7) => { for (const sd of [-1, 1]) { ctx.fillStyle = P5.paper; ctx.beginPath(); ctx.ellipse(sd * sep * u, y * u, 3.4 * u, 4 * u, 0, 0, TAU); ctx.fill(); ink(ctx, Math.max(1, 1.2 * u)); ctx.stroke(); ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.arc(sd * sep * u, (y + 0.6) * u, 1.9 * u, 0, TAU); ctx.fill(); ctx.fillStyle = P5.paper; ctx.beginPath(); ctx.arc((sd * sep - 0.8) * u, (y - 0.6) * u, 0.7 * u, 0, TAU); ctx.fill(); } };
  ctx.save();
  if (plan === 'beetle') {
    legs([-8, 6, 20], 14); antenna(12);
    blob(0, -32, 12, 9, dark, false); blob(0, -20, 18, 9); // head, pronotum
    blob(0, 12, 24, 30); // elytra
    ink(ctx, lw); ctx.beginPath(); ctx.moveTo(0, -12 * u); ctx.lineTo(0, 40 * u); ctx.stroke();
    shine(-12, -2, 18); eyes(-34, 7);
  } else if (plan === 'roach') {
    legs([-6, 8, 22], 22, 1.1); antenna(34, 1.6);
    blob(0, 10, 20, 34); blob(0, -26, 16, 10, dark, false);
    ink(ctx, lw); ctx.beginPath(); ctx.moveTo(0, -14 * u); ctx.quadraticCurveTo(-6 * u, 18 * u, 0, 44 * u); ctx.stroke();
    shine(-10, -6, 24); eyes(-30, 7);
  } else if (plan === 'ant') {
    legs([-8, 2, 12], 18); antenna(16, 1.4);
    blob(0, 24, 15, 20); blob(0, -6, 9, 12); blob(0, -30, 12, 11, col);
    shine(-6, 14, 12); eyes(-32, 6);
  } else if (plan === 'long') {
    ink(ctx, Math.max(1, 3 * u)); for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 4 * u, -26 * u); ctx.lineTo(sd * 18 * u, -40 * u); ctx.lineTo(sd * 12 * u, -50 * u); ctx.stroke(); }
    legs([4, 22], 16, 1.1); antenna(12);
    blob(0, 22, 9, 28); blob(0, -12, 6, 16); blob(0, -34, 10, 8, col);
    shine(-3, 6, 24); eyes(-36, 7);
  } else {
    // wings: two big inked wings with a halftone-free flat fill, body down the middle
    const f = Math.sin(t * 30) * 0.15;
    for (const sd of [-1, 1]) { ctx.save(); ctx.rotate(sd * f); ctx.fillStyle = shade(col, 0.2); ctx.beginPath(); ctx.moveTo(sd * 4 * u, -14 * u); ctx.quadraticCurveTo(sd * 46 * u, -30 * u, sd * 40 * u, 10 * u); ctx.quadraticCurveTo(sd * 24 * u, 30 * u, sd * 4 * u, 8 * u); ctx.closePath(); ctx.fill(); ink(ctx, lw); ctx.stroke(); ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(sd * 26 * u, -6 * u, 5 * u, 0, TAU); ctx.fill(); ctx.restore(); }
    legs([-4, 8], 10); antenna(18, 1.3);
    blob(0, 10, 9, 26); blob(0, -26, 11, 10, col);
    shine(-3, -4, 18); eyes(-28, 6);
  }
  ctx.restore();
  void lite;
}

const frameCache = new Map();
/**
 * A cached frame of the bug with a paper sticker outline (so it reads on the dark floors), drawn at 3× for a
 * size bucket and one of 4 leg phases. Returns { c, s } where s is the CSS size of the canvas.
 */
export function bugFrame(plan, col, size, t = 0) {
  const sb = Math.max(8, Math.round(size / 6) * 6), fr = ((Math.floor(t * 22 / 1.6) % 4) + 4) % 4, key = `${plan}|${col}|${sb}|${fr}`;
  let e = frameCache.get(key);
  if (!e) {
    const d = 3, pad = 6, S = sb * 1.5 + pad * 2, px = Math.ceil(S * d);
    const base = document.createElement('canvas'); base.width = base.height = px; const b = base.getContext('2d'); b.scale(d, d); b.translate(S / 2, S / 2);
    paintBug(b, plan, col, sb, fr * 1.6 / 22 * 1);
    const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d');
    // the outline: the silhouette in paper, stamped around a ring, then the bug on top
    const sil = document.createElement('canvas'); sil.width = sil.height = px; const sx = sil.getContext('2d'); sx.drawImage(base, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = P5.paper; sx.fillRect(0, 0, px, px);
    const o = Math.max(2, sb * 0.045) * d; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; x.drawImage(sil, Math.cos(a) * o, Math.sin(a) * o); }
    x.drawImage(base, 0, 0);
    e = { c, s: S }; frameCache.set(key, e);
    if (frameCache.size > 600) frameCache.delete(frameCache.keys().next().value);
  }
  return e;
}
const bugCanvasCache = new Map();
/** A cached sticker of the bug (white outline + ink drop shadow), `px` CSS px square at 3×. */
export function bugSticker(bug, sprite, px = 96) {
  const plan = planOf(bug?.sp), col = colourOf(bug, sprite), key = `${bug?.sp}|${px}|${col}`;
  if (bugCanvasCache.has(key)) return bugCanvasCache.get(key);
  const d = 3, c = document.createElement('canvas'); c.width = c.height = px * d; const x = c.getContext('2d'); x.scale(d, d); x.translate(px / 2, px / 2);
  paintBug(x, plan, col, px * 0.8, 0);
  bugCanvasCache.set(key, c); return c;
}
