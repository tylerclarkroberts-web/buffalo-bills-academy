// The anime avatar system. Every player's look comes from their own Academy avatar traits (the same seeded skin,
// hair colour, hair style, shirt and beard the generated bust uses, plus their seat's hat colour), redrawn as an inked,
// cel-shaded anime character in the house style. Three outputs share one drawing:
//   animeHead(person)          the head + hat, a canvas (board pieces, HUD chips, mini game sprites)
//   animeBust(person, w, h)    a shoulders-up portrait for turn cut-ins, the lobby and the podium
//   drawAnimeHead(ctx, T, S)   paint one at any size
// Photos are never used: a photo avatar still gets a drawn character from its account's seeded traits and skin tone.
import { looks, shade } from '../../avatar/genbust.js';
import { shirtOf } from '../../avatar/wear.js';
import { HEAD_VB, hasWear, wearKey, headWearSvg, svgImg } from './avatar.js';
import { P5, TAU, halftone } from './style.js';

const EYES = ['#3a2416', '#1f2a44', '#2f4a2c', '#4a2a4a', '#222'];
/** The traits for a person: from their avatar seed (or account id) and skin tone, plus their hat colour. */
export function traitsOf(person) {
  const seed = person?.avatar?.seed || person?.id || 'x';
  const L = looks(seed, person?.avatar?.skinTone);
  const r = L.r;
  const wear = person?.avatar?.wear;
  return { skin: L.skin, hair: L.hair, shirt: shirtOf(wear, L.shirt), style: L.style, beard: L.beard, brows: L.brows, wide: L.wide, hat: person?.hatColor || person?.hat || '#6b4426', eye: EYES[Math.floor(r() * EYES.length)], smirk: r() < 0.5 ? 1 : -1, key: `${seed}|${L.skin}|${person?.hatColor || person?.hat || ''}|${wearKey(wear)}` };
}

const ink = (ctx, w) => { ctx.strokeStyle = P5.ink; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };

/**
 * Paint the head in a box S wide and 1.15·S tall (hat crown at the top, neck and collar at the bottom). Front view,
 * angular jaw, big inked eyes, hard cel shadow on the right with halftone in it.
 */
export function drawAnimeHead(ctx, T, S, { mood = 'cool', collar = true, skipHat = false } = {}) {
  const u = S / 100, lw = 2.2 * u;
  const skinD = shade(T.skin, -0.22), hairD = shade(T.hair, -0.35), hairL = shade(T.hair, 0.35);
  const P = (pts) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a * u, b * u) : ctx.moveTo(a * u, b * u))); ctx.closePath(); };
  ctx.save();
  const W = T.wide || 1, X = (x) => 50 + (x - 50) * W;
  // back hair (long / bun)
  if (T.style === 'long') { ctx.fillStyle = T.hair; P([[X(26), 42], [X(22), 70], [X(20), 104], [X(34), 98], [X(40), 80], [X(60), 80], [X(66), 98], [X(80), 104], [X(78), 70], [X(74), 42]]); ctx.fill(); ink(ctx, lw); ctx.stroke(); }
  if (T.style === 'bun') { ctx.fillStyle = T.hair; ctx.beginPath(); ctx.arc(X(76) * u, 44 * u, 9 * u, 0, TAU); ctx.fill(); ink(ctx, lw); ctx.stroke(); }
  // neck and collar
  if (collar) {
    ctx.fillStyle = skinD; P([[44, 80], [56, 80], [57, 100], [43, 100]]); ctx.fill(); ink(ctx, lw * 0.8); ctx.stroke();
    ctx.fillStyle = T.shirt; P([[24, 115], [30, 98], [43, 94], [50, 104], [57, 94], [70, 98], [76, 115]]); ctx.fill(); ink(ctx, lw); ctx.stroke();
    ctx.fillStyle = P5.paper; P([[43, 94], [50, 104], [45, 108], [38, 98]]); ctx.fill(); ink(ctx, lw * 0.7); ctx.stroke();
    P([[57, 94], [50, 104], [55, 108], [62, 98]]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = P5.red; P([[47, 101], [53, 101], [51, 112], [49, 112]]); ctx.fill(); ink(ctx, lw * 0.6); ctx.stroke();
    ctx.fillStyle = shade(T.shirt, -0.3); P([[62, 98], [70, 98], [76, 115], [66, 115]]); ctx.fill();
  }
  // ears
  ctx.fillStyle = T.skin; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(X(50 + s * 21) * u, 60 * u, 3.4 * u, 6 * u, s * 0.2, 0, TAU); ctx.fill(); ink(ctx, lw * 0.8); ctx.stroke(); }
  // face: angular jaw down to a pointed chin
  const face = [[X(30), 38], [X(70), 38], [X(71.5), 56], [X(69), 68], [X(60), 80], [50, 86], [X(40), 80], [X(31), 68], [X(28.5), 56]];
  ctx.fillStyle = T.skin; P(face); ctx.fill();
  // hard cel shadow on the right side plus halftone inside it
  ctx.save(); P(face); ctx.clip();
  ctx.fillStyle = skinD; P([[X(58), 36], [X(74), 36], [X(74), 90], [50, 90], [X(58), 80], [X(63), 66], [X(60), 54]]); ctx.fill();
  halftone(ctx, X(56) * u, 50 * u, 20 * u, 40 * u, { color: shade(T.skin, -0.4), gap: 2.6 * u, max: 0.9 * u, min: 0, dir: 'down', alpha: 0.5 });
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 36 * u, 100 * u, 10 * u); // under the brim
  ctx.restore();
  P(face); ink(ctx, lw); ctx.stroke();
  if (T.beard) { ctx.save(); P(face); ctx.clip(); halftone(ctx, X(30) * u, 68 * u, 42 * W * u, 20 * u, { color: hairD, gap: 1.8 * u, max: 0.55 * u, min: 0.35 * u, dir: 'down', alpha: 0.9 }); ctx.restore(); }
  // eyes: almond whites, coloured iris, pupil, two highlights, a heavy upper lash with an outer flick
  const eye = (cx, s) => {
    const ex = X(cx) * u, ey = 59.5 * u, ew = 7.2 * u, eh = 5.6 * u;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(ex - ew, ey + 0.4 * u); ctx.quadraticCurveTo(ex, ey - eh * 1.2, ex + ew, ey - 0.8 * u * s); ctx.quadraticCurveTo(ex, ey + eh, ex - ew, ey + 0.4 * u); ctx.closePath();
    ctx.fillStyle = P5.paper; ctx.fill(); ctx.clip();
    const ix = ex + s * 0.6 * u;
    ctx.fillStyle = T.eye; ctx.beginPath(); ctx.ellipse(ix, ey, 4.2 * u, 5.2 * u, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(T.eye, 0.5); ctx.beginPath(); ctx.ellipse(ix, ey + 1.8 * u, 2.4 * u, 1.6 * u, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.ellipse(ix, ey, 1.6 * u, 2.2 * u, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = P5.paper; ctx.beginPath(); ctx.arc(ix - 1.4 * u, ey - 1.6 * u, 1.1 * u, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(ix + 1.3 * u, ey + 1.4 * u, 0.5 * u, 0, TAU); ctx.fill();
    ctx.restore();
    // lash line
    ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.moveTo(ex - ew - 0.6 * u, ey + 0.8 * u); ctx.quadraticCurveTo(ex, ey - eh * 1.45, ex + ew + 1.6 * u * s, ey - 2.2 * u - (s > 0 ? 0.8 * u : 0)); ctx.lineTo(ex + ew * 0.9 * s + (s > 0 ? 0 : -1 * u), ey - 0.4 * u); ctx.quadraticCurveTo(ex, ey - eh * 0.85, ex - ew + 0.4 * u, ey + 0.6 * u); ctx.closePath(); ctx.fill();
    ink(ctx, 0.7 * u); ctx.beginPath(); ctx.moveTo(ex - ew * 0.6, ey + eh * 0.7); ctx.quadraticCurveTo(ex, ey + eh * 0.95, ex + ew * 0.7, ey + eh * 0.55); ctx.stroke();
    // brow: a sharp angled stroke
    ctx.fillStyle = T.brows ? hairD : P5.ink; ctx.beginPath(); const by = 51.5 * u, bx0 = ex - ew * 1.05 * s, bx1 = ex + ew * 1.1 * s;
    ctx.moveTo(bx0, by + 1.2 * u); ctx.lineTo(bx1, by - (mood === 'mad' ? -1.8 : 1.2) * u); ctx.lineTo(bx1, by + (mood === 'mad' ? 3.6 : 0.6) * u); ctx.lineTo(bx0, by + 2.8 * u); ctx.closePath(); ctx.fill();
  };
  eye(40, -1); eye(60, 1);
  // nose and mouth
  ink(ctx, 1.1 * u); ctx.beginPath(); ctx.moveTo(51 * u, 63 * u); ctx.lineTo(52.4 * u, 69.5 * u); ctx.lineTo(50 * u, 70.5 * u); ctx.stroke();
  if (mood === 'shout') { ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.moveTo(44 * u, 75 * u); ctx.lineTo(56 * u, 74.5 * u); ctx.lineTo(52 * u, 81 * u); ctx.lineTo(47 * u, 81 * u); ctx.closePath(); ctx.fill(); ctx.fillStyle = P5.red; ctx.fillRect(47.5 * u, 78.5 * u, 4.5 * u, 2 * u); }
  else { ink(ctx, 1.4 * u); ctx.beginPath(); const sm = T.smirk; ctx.moveTo(45 * u, 76 * u - sm * 0.6 * u); ctx.quadraticCurveTo(50 * u, 77.6 * u, 55 * u, 75.4 * u + sm * 0.6 * u); ctx.stroke(); }
  // front hair by style
  const hair = (pts) => { ctx.fillStyle = T.hair; P(pts); ctx.fill(); ink(ctx, lw * 0.9); ctx.stroke(); };
  if (T.style !== 'bald' && T.style !== 'buzz') {
    if (T.style === 'quiff') hair([[X(28), 40], [X(30), 50], [X(36), 46], [X(40), 52], [X(46), 44], [X(56), 48], [X(62), 42], [X(68), 50], [X(72), 40], [X(66), 34], [X(40), 32]]);
    else hair([[X(27), 38], [X(28), 58], [X(33), 48], [X(36), 56], [X(41), 45], [X(45), 55], [X(50), 44], [X(55), 54], [X(59), 45], [X(64), 55], [X(67), 47], [X(72), 58], [X(73), 38], [X(50), 32]]);
    // a highlight streak
    ctx.strokeStyle = hairL; ctx.lineWidth = 1.6 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X(36) * u, 42 * u); ctx.lineTo(X(44) * u, 41 * u); ctx.moveTo(X(55) * u, 41 * u); ctx.lineTo(X(60) * u, 42 * u); ctx.stroke();
    // side locks past the ears
    if (T.style === 'long' || T.style === 'short' || T.style === 'bun') { hair([[X(27), 42], [X(25), 62], [X(29), 70], [X(31), 52]]); hair([[X(73), 42], [X(75), 62], [X(71), 70], [X(69), 52]]); }
  } else if (T.style === 'buzz') { ctx.fillStyle = hairD; P([[X(29), 40], [X(30), 47], [X(70), 47], [X(71), 40]]); ctx.fill(); }
  // the hat: inked crown with a pinch, a red band, a curled brim, hard shading on the right
  if (!skipHat) {
    const hc = T.hat, hcD = shade(hc, -0.35), hcL = shade(hc, 0.3);
    ctx.save(); ctx.translate(50 * u, 40 * u);
    const brim = () => { ctx.beginPath(); ctx.moveTo(-44 * u, -3 * u); ctx.quadraticCurveTo(-46 * u, -9 * u, -36 * u, -7 * u); ctx.quadraticCurveTo(0, -1 * u, 36 * u, -7 * u); ctx.quadraticCurveTo(46 * u, -9 * u, 44 * u, -3 * u); ctx.quadraticCurveTo(30 * u, 6 * u, 0, 6 * u); ctx.quadraticCurveTo(-30 * u, 6 * u, -44 * u, -3 * u); ctx.closePath(); };
    brim(); ctx.fillStyle = hc; ctx.fill(); ink(ctx, lw); ctx.stroke();
    ctx.save(); brim(); ctx.clip(); ctx.fillStyle = hcD; ctx.fillRect(-46 * u, 1 * u, 92 * u, 8 * u); ctx.restore();
    const crown = () => { ctx.beginPath(); ctx.moveTo(-23 * u, -3 * u); ctx.quadraticCurveTo(-27 * u, -22 * u, -17 * u, -31 * u); ctx.quadraticCurveTo(-8 * u, -26 * u, 0, -29 * u); ctx.quadraticCurveTo(8 * u, -26 * u, 17 * u, -31 * u); ctx.quadraticCurveTo(27 * u, -22 * u, 23 * u, -3 * u); ctx.quadraticCurveTo(0, 0, -23 * u, -3 * u); ctx.closePath(); };
    crown(); ctx.fillStyle = hc; ctx.fill();
    ctx.save(); crown(); ctx.clip();
    ctx.fillStyle = hcD; ctx.beginPath(); ctx.moveTo(6 * u, -34 * u); ctx.lineTo(30 * u, -34 * u); ctx.lineTo(30 * u, 2 * u); ctx.lineTo(10 * u, 2 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = hcL; ctx.beginPath(); ctx.moveTo(-18 * u, -26 * u); ctx.lineTo(-13 * u, -27 * u); ctx.lineTo(-15 * u, -6 * u); ctx.lineTo(-20 * u, -6 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = P5.ink; ctx.fillRect(-26 * u, -10 * u, 52 * u, 6.5 * u); ctx.fillStyle = P5.red; ctx.fillRect(-26 * u, -9 * u, 52 * u, 3 * u);
    ctx.restore();
    crown(); ink(ctx, lw); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const headCache = new Map(), bustCache = new Map();
/** The head as a canvas, 320 px wide (sharp at 3× up to ~100 CSS px), 1.15 tall. */
export function animeHead(person, { mood = 'cool', onReady } = {}) {
  const T = traitsOf(person), key = `${T.key}|${mood}`;
  const wear = person?.avatar?.wear;
  if (!hasWear(person)) {
    if (headCache.has(key)) return headCache.get(key).canvas;
    const S = 320, c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * 1.15);
    drawAnimeHead(c.getContext('2d'), T, S, { mood });
    headCache.set(key, { canvas: c, ready: true });
    return c;
  }
  let entry = headCache.get(key);
  if (!entry) {
    const S = 320, H = Math.round(S * 1.15), c = document.createElement('canvas'); c.width = S; c.height = H;
    const ctx = c.getContext('2d');
    const skipHat = !!wear?.hat;
    drawAnimeHead(ctx, T, S, { mood, skipHat });
    entry = { canvas: c, ready: false, waiters: new Set() };
    headCache.set(key, entry);
    if (onReady) entry.waiters.add(onReady);
    const hwIm = svgImg(headWearSvg(wear, false));
    if (!hwIm) {
      entry.ready = true;
      for (const fn of entry.waiters) fn();
      entry.waiters.clear();
    } else {
      hwIm.ready.then(() => {
        if (hwIm.ok) {
          ctx.clearRect(0, 0, S, H);
          drawAnimeHead(ctx, T, S, { mood, skipHat });
          const u = S / 100, hs = 1.38 * u;
          ctx.drawImage(hwIm, 50 * u + (HEAD_VB.x - 30) * hs, 59.5 * u + (HEAD_VB.y - 36) * hs, HEAD_VB.w * hs, HEAD_VB.h * hs);
        }
        entry.ready = true;
        for (const fn of entry.waiters) fn();
        entry.waiters.clear();
      });
    }
  } else if (!entry.ready && onReady) {
    entry.waiters.add(onReady);
  }
  return entry.canvas;
}
/**
 * A shoulders-up portrait for cut-ins: the head larger, a jacket in the shirt colour with lapels, a red neckerchief,
 * an ink outline that reads on red. `w`×`h` CSS px, painted at 3×.
 */
export function animeBust(person, w = 200, h = 240, { mood = 'cool' } = {}) {
  const T = traitsOf(person), key = `${T.key}|${w}x${h}|${mood}`;
  if (bustCache.has(key)) return bustCache.get(key);
  const d = 3, c = document.createElement('canvas'); c.width = w * d; c.height = h * d;
  const ctx = c.getContext('2d'); ctx.scale(d, d);
  // shoulders
  const sh = T.shirt, shD = shade(sh, -0.32);
  ctx.save(); ctx.lineJoin = 'round';
  ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(w * 0.02, h); ctx.lineTo(w * 0.1, h * 0.8); ctx.quadraticCurveTo(w * 0.3, h * 0.68, w * 0.42, h * 0.7); ctx.lineTo(w * 0.58, h * 0.7); ctx.quadraticCurveTo(w * 0.7, h * 0.68, w * 0.9, h * 0.8); ctx.lineTo(w * 0.98, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shD; ctx.beginPath(); ctx.moveTo(w * 0.6, h * 0.72); ctx.quadraticCurveTo(w * 0.72, h * 0.7, w * 0.9, h * 0.8); ctx.lineTo(w * 0.98, h); ctx.lineTo(w * 0.66, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = P5.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(w * 0.02, h); ctx.lineTo(w * 0.1, h * 0.8); ctx.quadraticCurveTo(w * 0.3, h * 0.68, w * 0.42, h * 0.7); ctx.lineTo(w * 0.58, h * 0.7); ctx.quadraticCurveTo(w * 0.7, h * 0.68, w * 0.9, h * 0.8); ctx.lineTo(w * 0.98, h); ctx.stroke();
  // lapels in ink, the neckerchief in red
  ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.moveTo(w * 0.4, h * 0.7); ctx.lineTo(w * 0.5, h * 0.9); ctx.lineTo(w * 0.36, h); ctx.lineTo(w * 0.3, h); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w * 0.6, h * 0.7); ctx.lineTo(w * 0.5, h * 0.9); ctx.lineTo(w * 0.64, h); ctx.lineTo(w * 0.7, h); ctx.closePath(); ctx.fill();
  ctx.restore();
  // the head on top
  const S = w * 0.98;
  ctx.save(); ctx.translate((w - S) / 2, -h * 0.04); drawAnimeHead(ctx, T, S, { mood, collar: false }); ctx.restore();
  ctx.fillStyle = P5.red; ctx.strokeStyle = P5.ink; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.74); ctx.lineTo(w * 0.58, h * 0.74); ctx.lineTo(w * 0.5, h * 0.88); ctx.closePath(); ctx.fill(); ctx.stroke();
  bustCache.set(key, c);
  return c;
}
