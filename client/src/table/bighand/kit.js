// Drawing kit for the big-hand bowling show: a perspective lane, cartoon bowlers wearing real avatar heads,
// pins, balls, chrome banners and particles. Everything is a pure function of time, so every screen matches.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Progress of t through [a, b], 0..1. */
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const easeOut = (x) => 1 - (1 - x) ** 3;
export const easeIn = (x) => x * x * x;
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const backOut = (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
export const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const FONT = (px, fam = 'Anton, Impact, "Arial Narrow", sans-serif') => `${Math.round(px)}px ${fam}`;
const MONO = 'VT323, "Courier New", monospace';

/** Lane space: x -1..1 across the boards, z 0 (foul line, near) .. 1 (pin deck, far). */
export function lane(S, x, z) {
  const near = Math.min(S.W * 0.47, S.H * 0.66), far = near * 0.42;
  const s = lerp(1, 0.58, z);
  return { x: S.W / 2 + x * lerp(near, far, z), y: lerp(S.H * 0.95, S.H * 0.42, z), s, half: lerp(near, far, z) };
}

function poly(g, pts, fill) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill();
}
export function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }

export function sky(g, S, t, { top = '#14052e', bottom = '#3a0a4f', stars = 90, beams = true } = {}) {
  const bg = g.createLinearGradient(0, 0, 0, S.H);
  bg.addColorStop(0, top); bg.addColorStop(1, bottom);
  g.fillStyle = bg; g.fillRect(-60, -60, S.W + 120, S.H + 120);
  for (let i = 0; i < stars; i++) {
    g.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * (1 + rnd(i, 3) * 2) + i));
    const r = (0.6 + rnd(i, 2) * 1.6) * S.U;
    g.fillStyle = ['#fff', '#8ff6ff', '#ffd1f4', '#ffe88a'][i % 4];
    g.fillRect(rnd(i) * S.W, rnd(i, 1) * S.H * 0.75, r, r);
  }
  g.globalAlpha = 1;
  if (!beams) return;
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const ox = (i % 2 ? 0.92 : 0.08) * S.W, a = Math.PI / 2 + Math.sin(t * (0.7 + i * 0.13) + i * 2) * 0.75;
    const len = S.H * 1.2, spread = 0.045;
    const grad = g.createLinearGradient(ox, 0, ox + Math.cos(a) * len, Math.sin(a) * len);
    const col = ['255,40,190', '40,220,255', '170,90,255'][i % 3];
    grad.addColorStop(0, `rgba(${col},.34)`); grad.addColorStop(1, `rgba(${col},0)`);
    poly(g, [[ox, -10], [ox + Math.cos(a - spread) * len, Math.sin(a - spread) * len], [ox + Math.cos(a + spread) * len, Math.sin(a + spread) * len]], grad);
  }
  g.restore();
}

/** The oiled wooden lane, neon gutters, arrows and the LANE 13 pinsetter housing. */
export function alley(g, S, t, { housing = true } = {}) {
  const P = (x, z) => { const p = lane(S, x, z); return [p.x, p.y]; };
  // gutters
  poly(g, [P(-1.2, 0), P(-1.2, 1), P(1.2, 1), P(1.2, 0)], '#0b0614');
  const wood = g.createLinearGradient(0, lane(S, 0, 1).y, 0, S.H);
  wood.addColorStop(0, '#8a4a1c'); wood.addColorStop(0.55, '#c98a42'); wood.addColorStop(1, '#e7b46a');
  poly(g, [P(-1, -0.12), P(-1, 1), P(1, 1), P(1, -0.12)], wood);
  g.lineWidth = Math.max(1, S.U);
  for (let i = -9; i <= 9; i++) {
    const [x1, y1] = P(i / 10, -0.12), [x2, y2] = P(i / 10, 1);
    g.strokeStyle = i % 2 ? 'rgba(80,35,8,.35)' : 'rgba(255,224,170,.18)';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  // oil shine
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, w, a] of [[-0.45, 0.12, 0.13], [0.25, 0.2, 0.09]]) {
    poly(g, [P(x, 0), P(x * 0.9, 1), P(x * 0.9 + w * 0.6, 1), P(x + w, 0)], `rgba(255,255,255,${a})`);
  }
  g.restore();
  // arrows
  for (let i = -3; i <= 3; i++) {
    const z = 0.34 - Math.abs(i) * 0.035, x = i * 0.24;
    const lit = (Math.floor(t * 6) + i + 3) % 4 === 0;
    poly(g, [P(x - 0.045, z), P(x, z + 0.075), P(x + 0.045, z), P(x, z + 0.02)], lit ? '#4ff5ff' : '#7b2d1c');
  }
  // neon rails
  g.save(); g.lineCap = 'round';
  for (const side of [-1.2, 1.2]) {
    const [x1, y1] = P(side, -0.12), [x2, y2] = P(side, 1);
    g.shadowBlur = 18 * S.U; g.shadowColor = side < 0 ? '#ff2fb9' : '#2fe6ff'; g.strokeStyle = g.shadowColor; g.lineWidth = 5 * S.U;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  g.restore();
  if (housing) {
    const a = lane(S, -1.2, 1), b = lane(S, 1.2, 1), h = Math.min(S.H * 0.17, 100 * S.U), y = a.y - h * 1.75;
    g.fillStyle = '#08040f'; g.fillRect(a.x, y + h, b.x - a.x, h * 0.75);
    g.fillStyle = '#25103f'; rrect(g, a.x - 8 * S.U, y, b.x - a.x + 16 * S.U, h, 10 * S.U); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = 2 * S.U; g.stroke();
    for (let i = 0; i < 13; i++) {
      g.fillStyle = (Math.floor(t * 5) + i) % 3 ? '#5b2b76' : '#ffe36b';
      g.beginPath(); g.arc(lerp(a.x, b.x, i / 12), y + h, 3 * S.U, 0, TAU); g.fill();
    }
    neon(g, S, 'LANE 13', S.W / 2, y + h * 0.5, h * 0.56, '#2fe6ff');
  }
}

export function neon(g, S, text, x, y, size, color = '#ff2fb9', alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.font = FONT(size); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 22 * S.U; g.fillStyle = color; g.fillText(text, x, y);
  g.shadowBlur = 6 * S.U; g.fillStyle = '#fff'; g.fillText(text, x, y);
  g.restore();
}

/** Chrome bevelled strike banner. p: 0..1 entrance. Shrinks to fit the screen. */
export function banner(g, S, text, y, { p = 1, size = 76, colors = ['#fff7b0', '#ff9b1f', '#c3124f'], tilt = -0.05, t = 0 } = {}) {
  if (p <= 0) return;
  g.save(); g.translate(S.W / 2, y);
  let px = size * S.U;
  g.font = FONT(px);
  const fit = Math.min(1, (S.W * 0.9) / (g.measureText(text).width + px * 0.3));
  const k = backOut(clamp(p)) * fit * (1 + Math.sin(t * 9) * 0.025);
  g.scale(k, k); g.rotate(tilt);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (let d = 9; d > 0; d -= 3) { g.fillStyle = '#2a0838'; g.fillText(text, d * S.U * 0.6, d * S.U); }
  g.lineWidth = px * 0.2; g.strokeStyle = '#14021f'; g.strokeText(text, 0, 0);
  g.lineWidth = px * 0.1; g.strokeStyle = '#eef6ff'; g.strokeText(text, 0, 0);
  const grad = g.createLinearGradient(0, -px / 2, 0, px / 2);
  grad.addColorStop(0, colors[0]); grad.addColorStop(0.49, colors[1]); grad.addColorStop(0.53, colors[2]); grad.addColorStop(1, colors[0]);
  g.fillStyle = grad; g.fillText(text, 0, 0);
  g.restore();
}

export function popup(g, S, text, x, y, age, { color = '#7dff6b', size = 22, life = 1 } = {}) {
  if (age < 0 || age > life) return;
  g.save(); g.globalAlpha = 1 - easeIn(age / life);
  g.font = FONT(size * S.U * (0.7 + 0.3 * backOut(clamp(age * 6)))); g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width / 2 + 6;
  const px = clamp(x, w, S.W - w);
  g.lineWidth = 5 * S.U; g.lineJoin = 'round'; g.strokeStyle = '#14021f';
  g.strokeText(text, px, y - age * 46 * S.U); g.fillStyle = color; g.fillText(text, px, y - age * 46 * S.U);
  g.restore();
}

export function nametag(g, S, name, x, y, color = '#fff') {
  g.save(); g.font = `${Math.round(17 * S.U)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = String(name || '?').slice(0, 11).toUpperCase();
  const w = g.measureText(label).width + 10 * S.U, cx = clamp(x, w / 2 + 2, S.W - w / 2 - 2);
  g.fillStyle = 'rgba(8,3,18,.82)'; rrect(g, cx - w / 2, y - 9 * S.U, w, 18 * S.U, 4 * S.U); g.fill();
  g.fillStyle = color; g.fillText(label, cx, y + S.U);
  g.restore();
}

/** An avatar portrait (60×72 art) centred on (x, y), h tall. */
export function head(g, a, x, y, h, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const w = h * (a.img ? a.img.width / a.img.height : 1);
  if (a.img) g.drawImage(a.img, -w / 2, -h / 2, w, h);
  else {
    g.fillStyle = a.color; g.beginPath(); g.arc(0, 0, h * 0.4, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.font = FONT(h * 0.45); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(a.name || '?')[0].toUpperCase(), 0, 0);
  }
  g.restore();
}

/** Parody space-marine helmet: green shell, raised gold visor so you can still tell who it is. */
export function helmet(g, x, y, h) {
  g.save(); g.translate(x, y);
  const r = h * 0.55;
  g.lineJoin = 'round'; g.lineWidth = h * 0.035; g.strokeStyle = '#18240f';
  const shell = g.createLinearGradient(-r, -r, r, r);
  shell.addColorStop(0, '#a9c46a'); shell.addColorStop(0.5, '#5d7a32'); shell.addColorStop(1, '#34481b');
  // dome
  g.beginPath(); g.moveTo(-r * 1.02, -r * 0.05); g.lineTo(-r * 0.86, -r * 0.82); g.lineTo(-r * 0.34, -r * 1.14); g.lineTo(r * 0.34, -r * 1.14);
  g.lineTo(r * 0.86, -r * 0.82); g.lineTo(r * 1.02, -r * 0.05); g.lineTo(r * 0.72, -r * 0.34); g.lineTo(-r * 0.72, -r * 0.34); g.closePath();
  g.fillStyle = shell; g.fill(); g.stroke();
  // cheek guards and chin
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * r * 1.02, -r * 0.1); g.lineTo(s * r * 0.98, r * 0.62); g.lineTo(s * r * 0.52, r * 1.02); g.lineTo(s * r * 0.3, r * 0.82); g.lineTo(s * r * 0.7, r * 0.42); g.lineTo(s * r * 0.72, -r * 0.3); g.closePath();
    g.fillStyle = shell; g.fill(); g.stroke();
    g.fillStyle = '#222'; g.beginPath(); g.arc(s * r * 0.92, r * 0.12, r * 0.13, 0, TAU); g.fill();
  }
  // gold visor, flipped up over the brow
  const gold = g.createLinearGradient(-r, -r, r, -r * 0.3);
  gold.addColorStop(0, '#ff8a00'); gold.addColorStop(0.45, '#ffe27a'); gold.addColorStop(0.55, '#fff6c8'); gold.addColorStop(1, '#e07b00');
  g.beginPath(); g.moveTo(-r * 0.78, -r * 0.82); g.quadraticCurveTo(0, -r * 1.02, r * 0.78, -r * 0.82); g.lineTo(r * 0.62, -r * 0.42); g.quadraticCurveTo(0, -r * 0.62, -r * 0.62, -r * 0.42); g.closePath();
  g.fillStyle = gold; g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(-r * 0.45, -r * 0.82, r * 0.3, r * 0.07);
  g.restore();
}

function limb(g, pts, w, color) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = '#14021f'; g.lineWidth = w + Math.max(2, w * 0.28); g.stroke();
  g.strokeStyle = color; g.lineWidth = w; g.stroke();
}

/**
 * A cartoon bowler. (x, y) is between the feet, h the standing height. armL/armR: hand angle in radians from
 * straight down (positive = outwards). squat 0..1. rot spins around the hips.
 * Extras: helmet, shades, chain, bib, mask, guns (finger guns), bigShoes, rot.
 */
export function bowler(g, S, a, x, y, h, { armL = 0.35, armR = 0.35, squat = 0, spread = 0.14, rot = 0, lean = 0, flip = 1, helmet: helm = false, shades = false, chain = false, bib = false, mask = null, bigShoes = false, guns = false, tag = true, pants = '#2b2f6e' } = {}) {
  g.save(); g.translate(x, y - h * 0.34); g.rotate(rot); g.translate(0, h * 0.34); g.scale(flip, 1);
  const drop = squat * h * 0.17, hipY = -h * 0.3 + drop, neckY = hipY - h * 0.27;
  const sx = lean * h * 0.2;
  for (const s of [-1, 1]) {
    const foot = [s * h * (spread + squat * 0.05), -h * 0.02];
    const knee = [s * h * (spread * 0.8 + squat * 0.2), (hipY + foot[1]) / 2 + squat * h * 0.02];
    limb(g, [[s * h * 0.07, hipY], knee, foot], h * 0.09, pants);
    const sw = h * (bigShoes ? 0.24 : 0.13);
    g.fillStyle = '#f4f1ea'; g.strokeStyle = '#14021f'; g.lineWidth = h * 0.015;
    rrect(g, foot[0] - sw / 2 + s * sw * 0.18, -h * 0.055, sw, h * 0.065, h * 0.03); g.fill(); g.stroke();
    g.fillStyle = '#d4213d'; rrect(g, foot[0] - sw * 0.22 + s * sw * 0.18, -h * 0.052, sw * 0.44, h * 0.03, h * 0.01); g.fill();
  }
  // shirt
  g.fillStyle = a.color; g.strokeStyle = '#14021f'; g.lineWidth = h * 0.018;
  g.beginPath(); g.moveTo(sx - h * 0.17, neckY); g.lineTo(sx + h * 0.17, neckY); g.lineTo(h * 0.11, hipY + h * 0.03); g.lineTo(-h * 0.11, hipY + h * 0.03); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(sx * 0.5 - h * 0.022, neckY + h * 0.02, h * 0.044, hipY - neckY);
  if (chain) { g.strokeStyle = '#ffd23b'; g.lineWidth = h * 0.025; g.beginPath(); g.moveTo(sx - h * 0.09, neckY); g.quadraticCurveTo(sx, neckY + h * 0.24, sx + h * 0.09, neckY); g.stroke(); g.fillStyle = '#ffd23b'; g.beginPath(); g.arc(sx, neckY + h * 0.14, h * 0.04, 0, TAU); g.fill(); }
  if (bib) { g.fillStyle = '#bfe9ff'; g.beginPath(); g.arc(sx, neckY + h * 0.07, h * 0.11, 0, Math.PI); g.fill(); g.stroke(); g.fillStyle = '#ff5fa8'; g.font = FONT(h * 0.07); g.textAlign = 'center'; g.fillText('BABY', sx, neckY + h * 0.14); }
  for (const [s, ang] of [[-1, armL], [1, armR]]) {
    const sh = [sx + s * h * 0.15, neckY + h * 0.045];
    const el = [sh[0] + s * Math.sin(ang * 0.8) * h * 0.14, sh[1] + Math.cos(ang * 0.8) * h * 0.14];
    const hand = [el[0] + s * Math.sin(ang) * h * 0.15, el[1] + Math.cos(ang) * h * 0.15];
    limb(g, [sh, el, hand], h * 0.062, a.color);
    g.fillStyle = '#f1c9a0'; g.strokeStyle = '#14021f'; g.lineWidth = h * 0.012; g.beginPath(); g.arc(hand[0], hand[1], h * 0.042, 0, TAU); g.fill(); g.stroke();
    if (guns) limb(g, [hand, [hand[0] + s * h * 0.11, hand[1] - h * 0.02]], h * 0.028, '#f1c9a0');
  }
  const hy = neckY - h * 0.17, hh = h * 0.44;
  head(g, a, sx, hy, hh);
  if (mask) { g.strokeStyle = mask; g.lineWidth = hh * 0.13; g.beginPath(); g.ellipse(sx - hh * 0.15, hy - hh * 0.02, hh * 0.13, hh * 0.1, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(sx + hh * 0.15, hy - hh * 0.02, hh * 0.13, hh * 0.1, 0, 0, TAU); g.stroke(); g.beginPath(); g.arc(sx, hy - hh * 0.04, hh * 0.47, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
  if (shades) { g.fillStyle = '#0a0a12'; for (const s of [-1, 1]) { rrect(g, sx + s * hh * 0.15 - hh * 0.13, hy - hh * 0.08, hh * 0.26, hh * 0.13, hh * 0.04); g.fill(); } g.fillRect(sx - hh * 0.05, hy - hh * 0.06, hh * 0.1, hh * 0.03); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(sx - hh * 0.24, hy - hh * 0.06, hh * 0.07, hh * 0.025); }
  if (helm) helmet(g, sx, hy, hh);
  g.restore();
  if (tag) nametag(g, S, a.name, x, y + 11 * S.U, '#ffe36b');
}

/** A striped bowling pin with the loser's face on it. (x, y) is its base. */
export function pin(g, S, a, x, y, h, { rot = 0, shiver = 0, t = 0, tag = true, dizzy = false, foam = 0 } = {}) {
  const sh = shiver ? Math.sin(t * 46 + h) * shiver * h * 0.025 : 0;
  g.save(); g.translate(x + sh, y - h * 0.5); g.rotate(rot); g.translate(0, h * 0.5);
  const w = h * 0.5;
  const body = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  body.addColorStop(0, '#b9b3c4'); body.addColorStop(0.35, '#fff'); body.addColorStop(1, '#a9a2b8');
  g.beginPath(); g.moveTo(-w * 0.24, 0);
  g.bezierCurveTo(-w * 0.72, -h * 0.16, -w * 0.42, -h * 0.36, -w * 0.2, -h * 0.52);
  g.bezierCurveTo(-w * 0.08, -h * 0.62, -w * 0.42, -h * 0.98, 0, -h);
  g.bezierCurveTo(w * 0.42, -h * 0.98, w * 0.08, -h * 0.62, w * 0.2, -h * 0.52);
  g.bezierCurveTo(w * 0.42, -h * 0.36, w * 0.72, -h * 0.16, w * 0.24, 0);
  g.closePath(); g.fillStyle = body; g.fill(); g.lineWidth = h * 0.018; g.strokeStyle = '#14021f'; g.stroke();
  g.fillStyle = '#d4213d'; for (const d of [0.5, 0.575]) g.fillRect(-w * 0.205, -h * d, w * 0.41, h * 0.035);
  head(g, a, 0, -h * 0.79, h * 0.46);
  if (foam > 0) { g.fillStyle = '#fffbe8'; for (let i = 0; i < 11 * foam; i++) { g.beginPath(); g.arc((rnd(i, 4) - 0.5) * w * 0.9, -h * (0.88 + rnd(i, 5) * 0.2 - (i % 3) * 0.04), h * (0.05 + rnd(i, 6) * 0.05), 0, TAU); g.fill(); } }
  g.restore();
  if (dizzy) for (let i = 0; i < 3; i++) star(g, x + Math.cos(t * 5 + i * 2.1) * h * 0.3, y - h * 1.08 + Math.sin(t * 5 + i * 2.1) * h * 0.07, h * 0.07, '#ffe36b');
  if (tag) nametag(g, S, a.name, x, y + 11 * S.U);
}

export function ball(g, x, y, r, rot, { colors = ['#8ff6ff', '#1760d6', '#0a1240'], glow = null, fire = 0, skull = false, disco = false } = {}) {
  g.save(); g.translate(x, y);
  if (fire) for (let i = 0; i < 16; i++) {
    const k = (rot * 0.35 + rnd(i)) % 1;
    g.globalAlpha = (1 - k) * 0.85;
    g.fillStyle = ['#fff2a8', '#ffb31f', '#ff4d12'][i % 3];
    g.beginPath(); g.arc((rnd(i, 1) - 0.5) * r * 1.9 * (1 + k), -k * r * 3 * fire + r * 0.2, r * (0.55 - k * 0.4), 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  if (glow) { g.shadowColor = glow; g.shadowBlur = r * 0.9; }
  const grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r);
  grad.addColorStop(0, colors[0]); grad.addColorStop(0.55, colors[1]); grad.addColorStop(1, colors[2]);
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.shadowBlur = 0;
  g.rotate(rot);
  if (disco) { g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { g.fillStyle = rnd(i + 9, j + Math.floor(rot * 3)) > 0.82 ? '#fff' : 'rgba(10,20,60,.16)'; g.fillRect(i * r * 0.2, j * r * 0.2, r * 0.17, r * 0.17); } g.restore(); }
  else if (skull) {
    g.fillStyle = '#1a0500'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.08, r * 0.2, r * 0.24, 0, 0, TAU); g.ellipse(r * 0.3, -r * 0.08, r * 0.2, r * 0.24, 0, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(0, r * 0.12); g.lineTo(-r * 0.1, r * 0.32); g.lineTo(r * 0.1, r * 0.32); g.fill();
    for (let i = -3; i <= 3; i++) g.fillRect(i * r * 0.13 - r * 0.045, r * 0.45, r * 0.09, r * 0.24);
  } else { g.fillStyle = 'rgba(0,0,0,.7)'; for (const [dx, dy] of [[-0.18, -0.38], [0.14, -0.45], [0.02, -0.14]]) { g.beginPath(); g.arc(dx * r, dy * r, r * 0.11, 0, TAU); g.fill(); } }
  g.restore();
}

export function star(g, x, y, r, color = '#fff', rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, d = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  g.closePath(); g.fillStyle = color; g.fill(); g.restore();
}

/** Stars and splinters thrown from a hit. age in seconds. */
export function burst(g, S, x, y, age, { n = 40, seed = 1, speed = 320, life = 1.1, gravity = 420 } = {}) {
  if (age < 0 || age > life) return;
  g.save(); g.globalAlpha = 1 - easeIn(age / life);
  for (let i = 0; i < n; i++) {
    const a = rnd(i, seed) * TAU, v = (0.3 + rnd(i, seed + 1) * 0.9) * speed * S.U;
    const px = x + Math.cos(a) * v * age, py = y + Math.sin(a) * v * age + gravity * S.U * age * age;
    const c = ['#ffe36b', '#ff4fc3', '#4ff5ff', '#fff'][i % 4];
    if (i % 2) star(g, px, py, (4 + rnd(i, seed + 2) * 7) * S.U, c, age * 8 + i);
    else { g.fillStyle = c; g.fillRect(px, py, 4 * S.U, 9 * S.U); }
  }
  g.restore();
}

export function shockwave(g, S, x, y, age, size = 240) {
  if (age < 0 || age > 0.7) return;
  g.save(); g.globalAlpha = 1 - age / 0.7; g.strokeStyle = '#fff'; g.lineWidth = (12 - age * 14) * S.U;
  for (const k of [1, 0.6]) { g.beginPath(); g.ellipse(x, y, easeOut(age / 0.7) * size * S.U * k, easeOut(age / 0.7) * size * S.U * 0.34 * k, 0, 0, TAU); g.stroke(); }
  g.restore();
}

/** Repeating fireworks between times a and b. */
export function fireworks(g, S, t, a, b, seed = 3) {
  if (t < a || t > b) return;
  for (let i = 0; i < 14; i++) {
    const at = a + i * 0.42, age = t - at;
    if (age < 0 || age > 1.2) continue;
    burst(g, S, (0.12 + rnd(i, seed) * 0.76) * S.W, (0.12 + rnd(i, seed + 1) * 0.3) * S.H, age, { n: 34, seed: i + seed, speed: 170, life: 1.2, gravity: 90 });
  }
}

export function confetti(g, S, t, from, n = 90) {
  if (t < from) return;
  const cols = ['#ffe36b', '#ff4fc3', '#4ff5ff', '#7dff6b', '#fff'];
  for (let i = 0; i < n; i++) {
    const age = t - from - rnd(i, 7) * 1.4;
    if (age < 0) continue;
    const y = ((age * (90 + rnd(i, 8) * 130) * S.U) % (S.H + 40)) - 20, x = rnd(i, 9) * S.W + Math.sin(age * 3 + i) * 18 * S.U;
    g.save(); g.translate(x, y); g.rotate(age * 5 + i); g.fillStyle = cols[i % 5]; g.fillRect(-3 * S.U, -6 * S.U, 6 * S.U, 12 * S.U * Math.abs(Math.cos(age * 4 + i))); g.restore();
  }
}

export function chip(g, x, y, r, color, turn = 0) {
  g.save(); g.translate(x, y); g.scale(Math.max(0.2, Math.abs(Math.cos(turn))), 1);
  g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.28; g.setLineDash([r * 0.5, r * 0.55]); g.beginPath(); g.arc(0, 0, r * 0.82, 0, TAU); g.stroke();
  g.restore();
}

export function text(g, S, str, x, y, size, color = '#fff', font = FONT) {
  g.save(); g.font = font(size * S.U); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5 * S.U; g.lineJoin = 'round'; g.strokeStyle = '#14021f';
  g.strokeText(str, x, y); g.fillStyle = color; g.fillText(str, x, y); g.restore();
}
export const mono = (px) => `${Math.round(px)}px ${MONO}`;

export function crt(g, S, t) {
  g.save(); g.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = 0; y < S.H; y += 3) g.fillRect(0, y, S.W, 1);
  g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, ((t * 90) % (S.H + 80)) - 80, S.W, 60);
  const v = g.createRadialGradient(S.W / 2, S.H / 2, Math.min(S.W, S.H) * 0.35, S.W / 2, S.H / 2, Math.max(S.W, S.H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = v; g.fillRect(0, 0, S.W, S.H);
  g.restore();
}
