// Geoff's Kindle: an old, janky Kindle Keyboard e-reader (cracked e-ink, a stuck page jammed out of the top, a
// low-battery icon) standing on absurdly ripped, veiny human legs. Drawn in the browser on a canvas, one image per pose
// (idle, punch = the leg kick, jump = knees tucked while it drifts, hurt), plus a full-body select-screen portrait.
// No picture of anyone is involved: every shape here is original code. Shapes are in fractions of the image (x of width,
// y of height), feet on the bottom edge. Same flat, ink-outlined cartoon look as the other drawn guest (Guntrad's body).
import * as THREE from 'three';

const W = 400, H = 700;
const INK = '#17101a';
const SKIN = '#e3a87b', SKIN_SH = '#bd7c52', SKIN_HI = '#f6cba6', VEIN = '#6a82b6';
const BODY = '#b3ada0', BODY_SH = '#878176', SCREEN = '#dcd9cf', TEXT = '#5a5752';
const TILT = { idle: 0.035, punch: -0.12, jump: 0.08, hurt: 0.2 };
const LEGS = {"idle":[{"outline":[[0.44,0.36],[0.3,0.37],[0.2,0.42],[0.155,0.5],[0.17,0.575],[0.225,0.63],[0.25,0.655],[0.215,0.685],[0.17,0.75],[0.175,0.82],[0.215,0.875],[0.25,0.915],[0.265,0.95],[0.385,0.95],[0.395,0.9],[0.4,0.85],[0.43,0.79],[0.445,0.72],[0.425,0.665],[0.41,0.65],[0.45,0.6],[0.47,0.5],[0.47,0.4]],"foot":[[0.265,0.925],[0.385,0.925],[0.4,0.955],[0.37,0.985],[0.2,0.99],[0.1,0.985],[0.085,0.965],[0.11,0.945],[0.2,0.935]],"knee":[0.33,0.652],"shade":[[[0.43,0.37],[0.47,0.37],[0.47,0.6],[0.43,0.65],[0.415,0.6],[0.425,0.48]]],"hi":[[[0.25,0.42],[0.31,0.41],[0.3,0.5],[0.26,0.56],[0.225,0.52],[0.225,0.46]]],"veins":[[[[0.27,0.4],[0.25,0.46],[0.265,0.52],[0.245,0.585]],3],[[[0.25,0.46],[0.21,0.49]],2],[[[0.225,0.72],[0.215,0.78],[0.235,0.84]],3]]},{"outline":[[0.53,0.36],[0.66,0.365],[0.77,0.41],[0.83,0.48],[0.835,0.56],[0.79,0.625],[0.745,0.655],[0.785,0.685],[0.825,0.75],[0.82,0.82],[0.78,0.875],[0.745,0.915],[0.73,0.95],[0.61,0.95],[0.6,0.9],[0.595,0.85],[0.565,0.79],[0.55,0.72],[0.57,0.665],[0.585,0.65],[0.54,0.6],[0.515,0.5],[0.515,0.4]],"foot":[[0.61,0.925],[0.73,0.925],[0.8,0.935],[0.89,0.945],[0.915,0.965],[0.9,0.985],[0.8,0.99],[0.63,0.985],[0.6,0.955]],"knee":[0.665,0.652],"shade":[[[0.515,0.37],[0.555,0.37],[0.555,0.48],[0.565,0.6],[0.55,0.65],[0.515,0.6]]],"hi":[[[0.7,0.41],[0.76,0.44],[0.775,0.51],[0.75,0.565],[0.71,0.55],[0.7,0.48]]],"veins":[[[[0.7,0.39],[0.725,0.45],[0.71,0.51],[0.735,0.58]],3],[[[0.725,0.45],[0.77,0.475]],2],[[[0.77,0.72],[0.785,0.78],[0.765,0.845]],3]]}],"punch":[{"outline":[[0.46,0.36],[0.34,0.37],[0.25,0.42],[0.21,0.5],[0.225,0.575],[0.27,0.63],[0.29,0.655],[0.26,0.685],[0.225,0.75],[0.23,0.82],[0.265,0.875],[0.295,0.915],[0.31,0.95],[0.43,0.95],[0.44,0.9],[0.445,0.85],[0.47,0.79],[0.48,0.72],[0.465,0.665],[0.45,0.65],[0.485,0.6],[0.5,0.5],[0.5,0.4]],"foot":[[0.31,0.925],[0.43,0.925],[0.47,0.935],[0.55,0.945],[0.575,0.965],[0.56,0.985],[0.46,0.99],[0.33,0.985],[0.3,0.955]],"knee":[0.37,0.652],"shade":[[[0.455,0.37],[0.5,0.37],[0.5,0.6],[0.465,0.65],[0.445,0.6]]],"hi":[[[0.29,0.42],[0.35,0.41],[0.345,0.5],[0.31,0.56],[0.27,0.52],[0.27,0.46]]],"veins":[[[[0.31,0.4],[0.29,0.46],[0.305,0.52],[0.285,0.585]],3],[[[0.25,0.72],[0.24,0.78],[0.26,0.84]],3]]},{"outline":[[0.5,0.37],[0.58,0.345],[0.66,0.33],[0.72,0.345],[0.75,0.37],[0.8,0.36],[0.87,0.365],[0.915,0.375],[0.925,0.345],[0.95,0.315],[0.978,0.33],[0.988,0.39],[0.988,0.46],[0.962,0.505],[0.928,0.495],[0.915,0.455],[0.9,0.462],[0.84,0.468],[0.77,0.462],[0.72,0.5],[0.66,0.545],[0.6,0.575],[0.54,0.565],[0.5,0.53]],"foot":null,"toes":[[0.972,0.335,0.36],[0.978,0.36,0.385],[0.98,0.385,0.41]],"shade":[[[0.52,0.49],[0.62,0.535],[0.7,0.515],[0.66,0.545],[0.6,0.575],[0.54,0.565],[0.5,0.53]]],"hi":[[[0.57,0.355],[0.66,0.345],[0.7,0.365],[0.65,0.38],[0.57,0.375]]],"veins":[[[[0.55,0.375],[0.61,0.365],[0.66,0.375],[0.71,0.36]],3],[[[0.61,0.365],[0.63,0.345]],2],[[[0.8,0.375],[0.85,0.375],[0.9,0.385]],3]]}],"jump":[{"outline":[[0.45,0.36],[0.33,0.365],[0.22,0.39],[0.14,0.44],[0.115,0.5],[0.15,0.55],[0.21,0.565],[0.19,0.6],[0.17,0.66],[0.185,0.72],[0.22,0.765],[0.26,0.79],[0.36,0.8],[0.375,0.75],[0.38,0.7],[0.4,0.64],[0.405,0.59],[0.44,0.56],[0.47,0.48],[0.47,0.4]],"foot":[[0.25,0.785],[0.365,0.79],[0.37,0.83],[0.33,0.875],[0.25,0.905],[0.19,0.91],[0.175,0.885],[0.2,0.85],[0.235,0.815]],"knee":[0.27,0.575],"shade":[[[0.43,0.37],[0.47,0.37],[0.47,0.5],[0.44,0.56],[0.415,0.52]]],"hi":[[[0.22,0.405],[0.3,0.39],[0.31,0.44],[0.26,0.47],[0.2,0.455]]],"veins":[[[[0.24,0.39],[0.22,0.44],[0.235,0.49],[0.215,0.53]],3],[[[0.2,0.62],[0.19,0.68],[0.21,0.73]],3]]},{"outline":[[0.53,0.36],[0.65,0.365],[0.76,0.39],[0.85,0.44],[0.875,0.5],[0.84,0.55],[0.78,0.565],[0.8,0.6],[0.82,0.66],[0.805,0.72],[0.77,0.765],[0.73,0.79],[0.63,0.8],[0.615,0.75],[0.61,0.7],[0.59,0.64],[0.585,0.59],[0.55,0.56],[0.52,0.48],[0.52,0.4]],"foot":[[0.625,0.79],[0.74,0.785],[0.755,0.815],[0.79,0.85],[0.815,0.885],[0.8,0.91],[0.74,0.905],[0.66,0.875],[0.62,0.83]],"knee":[0.72,0.575],"shade":[[[0.52,0.37],[0.56,0.37],[0.565,0.52],[0.55,0.56],[0.52,0.5]]],"hi":[[[0.7,0.39],[0.78,0.405],[0.8,0.455],[0.75,0.47],[0.69,0.44]]],"veins":[[[[0.75,0.39],[0.77,0.44],[0.755,0.49],[0.775,0.53]],3],[[[0.79,0.62],[0.8,0.68],[0.78,0.73]],3]]}],"hurt":[{"outline":[[0.45,0.36],[0.34,0.37],[0.24,0.41],[0.17,0.47],[0.15,0.54],[0.18,0.6],[0.23,0.63],[0.19,0.66],[0.13,0.71],[0.1,0.77],[0.11,0.83],[0.15,0.87],[0.25,0.885],[0.27,0.84],[0.28,0.79],[0.31,0.73],[0.335,0.68],[0.32,0.64],[0.4,0.61],[0.46,0.52],[0.47,0.4]],"foot":[[0.14,0.855],[0.255,0.875],[0.25,0.91],[0.2,0.945],[0.1,0.965],[0.035,0.96],[0.02,0.935],[0.05,0.91],[0.11,0.885]],"knee":[0.25,0.645],"shade":[[[0.43,0.37],[0.47,0.37],[0.46,0.52],[0.4,0.61],[0.38,0.55]]],"hi":[[[0.24,0.42],[0.31,0.4],[0.31,0.46],[0.26,0.5],[0.2,0.475]]],"veins":[[[[0.26,0.4],[0.235,0.45],[0.25,0.5],[0.225,0.55]],3],[[[0.14,0.72],[0.12,0.78],[0.14,0.83]],3]]},{"outline":[[0.53,0.36],[0.64,0.37],[0.73,0.41],[0.79,0.47],[0.8,0.54],[0.765,0.6],[0.72,0.63],[0.76,0.67],[0.81,0.73],[0.83,0.8],[0.815,0.86],[0.78,0.9],[0.67,0.905],[0.665,0.86],[0.67,0.8],[0.65,0.74],[0.625,0.685],[0.63,0.645],[0.56,0.61],[0.515,0.51],[0.515,0.4]],"foot":[[0.665,0.89],[0.785,0.885],[0.83,0.9],[0.9,0.925],[0.915,0.95],[0.89,0.97],[0.78,0.965],[0.68,0.945],[0.655,0.915]],"knee":[0.7,0.645],"shade":[[[0.515,0.37],[0.555,0.37],[0.555,0.51],[0.56,0.61],[0.525,0.55]]],"hi":[[[0.67,0.4],[0.74,0.42],[0.75,0.48],[0.71,0.51],[0.66,0.47]]],"veins":[[[[0.7,0.4],[0.72,0.45],[0.705,0.5],[0.725,0.55]],3],[[[0.79,0.72],[0.805,0.78],[0.79,0.84]],3]]}]};

const P = (pts) => pts.map(([x, y]) => [x * W, y * H]);
function poly(g, pts, fill, ow = 5) {
  const p = P(pts); g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = fill; g.fill();
  if (ow) { g.strokeStyle = INK; g.lineWidth = ow; g.lineJoin = 'round'; g.stroke(); }
}
function line(g, pts, fill, w) {
  const p = P(pts); g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = fill; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
}

function drawLeg(ctx, L) {
  poly(ctx, L.outline, SKIN, 6);
  // muscle shading, highlights and veins, clipped to the leg
  const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d');
  mg.beginPath(); P(L.outline).forEach(([x, y], i) => (i ? mg.lineTo(x, y) : mg.moveTo(x, y))); mg.closePath(); mg.fillStyle = '#fff'; mg.fill();
  const lay = document.createElement('canvas'); lay.width = W; lay.height = H; const lg = lay.getContext('2d');
  for (const sh of L.shade || []) poly(lg, sh, SKIN_SH, 0);
  for (const hi of L.hi || []) poly(lg, hi, SKIN_HI, 0);
  for (const [v, w] of L.veins || []) line(lg, v, VEIN, w);
  lg.globalCompositeOperation = 'destination-in'; lg.drawImage(m, 0, 0);
  ctx.drawImage(lay, 0, 0);
  if (L.foot) poly(ctx, L.foot, SKIN, 5);
  for (const [tx, ty0, ty1] of L.toes || []) line(ctx, [[tx, ty0], [tx, ty1]], INK, 2);
  if (L.knee) {
    const [kx, ky] = L.knee; ctx.beginPath(); ctx.ellipse(kx * W, ky * H, 0.035 * W, 0.02 * H, 0, Math.PI * 1.11, Math.PI * 1.89);
    ctx.strokeStyle = SKIN_SH; ctx.lineWidth = 3; ctx.stroke();
  }
  // toes on a foot that points left or right along the ground
  const f = L.foot; if (!f) return;
  const xs = f.map((p) => p[0]), ys = f.map((p) => p[1]);
  const toeRight = Math.max(...xs) > 0.5 && xs.reduce((a, b) => a + b, 0) / xs.length > 0.6;
  const tipx = toeRight ? Math.max(...xs) : Math.min(...xs), topy = Math.min(...ys), boty = Math.max(...ys), d = toeRight ? -1 : 1;
  for (let i = 0; i < 3; i++) { const tx = tipx + d * (0.012 + i * 0.02); line(ctx, [[tx, topy + (boty - topy) * 0.35], [tx + d * 0.004, boty - 0.004]], INK, 2); }
}

function drawKindle(g, tilt, cx = 0.5, top = 0.035, w = 0.44, h = 0.345) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = top, y1 = top + h, cy = (y0 + y1) / 2;
  const T = (pts) => pts.map(([x, y]) => {
    const dx = x - cx, dy = (y - cy) * H / W, c = Math.cos(tilt), s = Math.sin(tilt);
    return [cx + dx * c - dy * s, cy + (dx * s + dy * c) * W / H];
  });
  const pg = (pts, fill, ow = 5) => poly(g, T(pts), fill, ow);
  const ln = (pts, fill, wdt) => line(g, T(pts), fill, wdt);
  // a stuck page jammed out of the top, curled over
  pg([[cx + w * 0.02, y0 + 0.012], [cx + w * 0.04, y0 - 0.03], [cx + w * 0.30, y0 - 0.036], [cx + w * 0.37, y0 - 0.012], [cx + w * 0.33, y0 - 0.004], [cx + w * 0.36, y0 + 0.012]], '#f7f2e6', 4);
  ln([[cx + w * 0.12, y0 - 0.022], [cx + w * 0.30, y0 - 0.026]], '#bdb6a4', 2);
  // chunky, scuffed body with a thick bezel
  const r = 0.035, ry = r * W / H;
  pg([[x0 + r, y0], [x1 - r, y0], [x1, y0 + ry], [x1, y1 - ry], [x1 - r, y1], [x0 + r, y1], [x0, y1 - ry], [x0, y0 + ry]], BODY, 6);
  ln([[x0 + w * 0.05, y0 + h * 0.86], [x0 + w * 0.11, y0 + h * 0.80]], BODY_SH, 3);
  ln([[x1 - w * 0.04, y0 + h * 0.10], [x1 - w * 0.10, y0 + h * 0.13]], BODY_SH, 3);
  ln([[x0 + w * 0.03, y0 + h * 0.40], [x0 + w * 0.07, y0 + h * 0.44]], BODY_SH, 3);
  // e-ink screen
  const sx0 = x0 + w * 0.11, sx1 = x1 - w * 0.11, sy0 = y0 + h * 0.065, sy1 = y0 + h * 0.62;
  pg([[sx0, sy0], [sx1, sy0], [sx1, sy1], [sx0, sy1]], SCREEN, 4);
  // low-battery icon, top right of the screen
  const bw = w * 0.12, bh = h * 0.04, bx1 = sx1 - w * 0.035, by0 = sy0 + h * 0.035;
  pg([[bx1 - bw, by0], [bx1, by0], [bx1, by0 + bh], [bx1 - bw, by0 + bh]], SCREEN, 2);
  pg([[bx1 + 0.002, by0 + bh * 0.3], [bx1 + 0.009, by0 + bh * 0.3], [bx1 + 0.009, by0 + bh * 0.7], [bx1, by0 + bh * 0.7]], INK, 0);
  pg([[bx1 - bw + 0.004, by0 + 0.003], [bx1 - bw + 0.004 + bw * 0.2, by0 + 0.003], [bx1 - bw + 0.004 + bw * 0.2, by0 + bh - 0.003], [bx1 - bw + 0.004, by0 + bh - 0.003]], '#d8342a', 0);
  // lines of text; one line is crooked (the stuck page)
  [0.24, 0.37, 0.50, 0.63, 0.76, 0.89].forEach((yy, i) => {
    const y = sy0 + (sy1 - sy0) * yy, xe = sx1 - w * 0.05 - (i === 2 || i === 5 ? w * 0.2 : 0), skew = i === 3 ? 0.014 : 0;
    ln([[sx0 + w * 0.05, y], [xe, y + skew]], TEXT, 4);
  });
  // cracks across the e-ink
  const sh = sy1 - sy0, sw = sx1 - sx0;
  ln([[sx0 + sw * 0.08, sy1], [sx0 + sw * 0.26, sy0 + sh * 0.62], [sx0 + sw * 0.20, sy0 + sh * 0.42], [sx0 + sw * 0.42, sy0 + sh * 0.20], [sx0 + sw * 0.38, sy0]], '#3a3633', 3);
  ln([[sx0 + sw * 0.26, sy0 + sh * 0.62], [sx0 + sw * 0.52, sy0 + sh * 0.72], [sx0 + sw * 0.94, sy0 + sh * 0.56]], '#3a3633', 2);
  ln([[sx0 + sw * 0.42, sy0 + sh * 0.20], [sx0 + sw * 0.62, sy0 + sh * 0.30]], '#3a3633', 2);
  // keyboard
  const ky0 = sy1 + h * 0.05, ky1 = y1 - h * 0.055, rows = 4, cols = 9, kw = (sx1 - sx0) / cols, kh = (ky1 - ky0) / rows;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
    const kx = sx0 + cI * kw + kw * 0.15, ky = ky0 + rI * kh + kh * 0.15;
    pg([[kx, ky], [kx + kw * 0.7, ky], [kx + kw * 0.7, ky + kh * 0.66], [kx, ky + kh * 0.66]], (rI * 3 + cI) % 7 ? '#3b3734' : '#5c5650', 0);
  }
}

/** One pose on a transparent canvas (W x H). */
export function drawKindlePose(pose = 'idle') {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  for (const L of LEGS[pose] || LEGS.idle) drawLeg(g, L);
  drawKindle(g, TILT[pose] ?? TILT.idle);
  return c;
}

function texture(src) {
  const t = new THREE.Texture(src);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

/** The art bundle guestArt.js hands to the renderer: a texture per pose and a 256px full-body portrait. */
export function kindleArt(S) {
  const poses = {};
  for (const n of ['idle', 'punch', 'jump', 'hurt']) { const c = drawKindlePose(n); poses[n] = { tex: texture(c), w: W / S.pxPerUnit, h: H / S.pxPerUnit }; }
  const pc = document.createElement('canvas'); pc.width = 256; pc.height = 256; const pg = pc.getContext('2d');
  const idle = poses.idle.tex.image, k = 248 / H, dw = W * k;
  pg.drawImage(idle, (256 - dw) / 2, 4, dw, 248);
  return { ok: true, poses, portrait: pc.toDataURL('image/png') };
}
