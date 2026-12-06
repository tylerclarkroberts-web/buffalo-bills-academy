// Colonia's board: flat-shaded diamonds on a 2D canvas, with the Barn's own bug sprites standing on them, and a
// small timeline that acts out what just happened (walks, blows, deaths, captures) on top of the settled state.
import { TRIBES, PICK, maxHp } from '../../../server/colonia/rules.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { spriteCanvas } from '../barn/sprite.js';

export const TW = 76, TH = 38;
export const COLORS = ['#e8543a', '#3a8fe8', '#e8b93a', '#a866e8'];
const INK = '#1b120b';
const LAND = { // top, left face, right face (rgb), and how high the tile stands
  field: [[165, 216, 96], [111, 156, 58], [91, 132, 48], 0],
  forest: [[120, 190, 86], [79, 138, 56], [66, 117, 47], 0],
  rock: [[196, 188, 174], [141, 133, 119], [119, 112, 99], 7],
  water: [[92, 195, 238], [58, 143, 192], [47, 122, 168], -4],
};
const DEPTH = 12;
// the ground each tribe's land takes on: red clay, slate, deep moss, sulphur
const SOIL = { ants: '#d9623a', ironclads: '#8a8ea6', sticks: '#1f7a3a', bombardiers: '#e0b528' };
/** The sprite of the Barn species that plays this unit for this tribe (cached by the Barn), or null if it cannot be drawn. */
export function unitSprite(type, tribe) { try { return spriteCanvas(BY_ID[(TRIBES[tribe] || TRIBES.ants).cast[type]], null, undefined, 2); } catch { return null; } }

/** Top corner of a tile's diamond, before the camera. Works for the in-between places a walking bug passes through. */
export const toScreen = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];
/** The tile under a point (camera already taken off). */
export const toTile = (px, py) => { const u = px / (TW / 2), v = py / (TH / 2); return [Math.floor((u + v) / 2), Math.floor((v - u) / 2)]; };

/** A steady 0..1 for a tile, so its tufts and trees sit in the same place every frame. */
function hash(x, y, k = 0) { let n = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
const rgb = ([r, g, b], f = 1) => `rgb(${Math.min(255, r * f) | 0},${Math.min(255, g * f) | 0},${Math.min(255, b * f) | 0})`;
function diamond(c, sx, sy) { c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + TW / 2, sy + TH / 2); c.lineTo(sx, sy + TH); c.lineTo(sx - TW / 2, sy + TH / 2); c.closePath(); }
function poly(c, pts, fill, stroke) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.2; c.stroke(); } }
function label(c, text, x, y, size, fill, stroke) {
  c.font = `800 ${size}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (stroke) { c.lineWidth = 3; c.strokeStyle = stroke; c.lineJoin = 'round'; c.strokeText(text, x, y); }
  c.fillStyle = fill; c.fillText(text, x, y);
}

function tree(c, x, y, s) {
  c.fillStyle = '#6b4526'; c.fillRect(x - 1.5, y - 3, 3, 5);
  for (const [dy, w] of [[-3, 1], [-3 - s * 0.55, 0.72]]) {
    poly(c, [[x, y + dy - s], [x + s * 0.62 * w, y + dy], [x - s * 0.62 * w, y + dy]], '#2f6b2a');
    poly(c, [[x, y + dy - s], [x, y + dy], [x - s * 0.62 * w, y + dy]], '#3f8736'); // the lit side
  }
}
function bush(c, x, y, r) { // a round-topped tree, so the woods are not all pines
  c.fillStyle = '#6b4526'; c.fillRect(x - 1.5, y - 4, 3, 6);
  c.beginPath(); c.arc(x, y - 4 - r * 0.8, r, 0, 7); c.fillStyle = '#2f6b2a'; c.fill();
  c.beginPath(); c.arc(x - r * 0.25, y - 4 - r, r * 0.68, 0, 7); c.fillStyle = '#4c9a3f'; c.fill();
}
function decor(c, t, x, y, sx, cy) {
  const f = hash(x, y, 22) < 0.5 ? -1 : 1; // half the tiles are mirrored
  if (t.t === 'field' && !t.res && !t.b && !t.road && t.m === undefined) {
    const flowers = hash(x, y, 20) < 0.3;
    c.strokeStyle = 'rgba(60,110,35,.55)'; c.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const gx = sx + (hash(x, y, k) - 0.5) * 34, gy = cy + (hash(x, y, k + 9) - 0.5) * 12;
      if (flowers) { c.fillStyle = ['#fff6e0', '#ffd23a', '#ff9ac2'][k]; c.fillRect(gx - 1.5, gy - 1.5, 3, 3); }
      else { c.beginPath(); c.moveTo(gx - 2.5, gy - 3.5); c.lineTo(gx, gy); c.lineTo(gx + 2.5, gy - 3.5); c.stroke(); }
    }
  }
  if (t.t === 'forest') {
    const v = Math.floor(hash(x, y, 21) * 3); // all pines, a round tree at the back, or round trees in front
    [[11, -3, 14], [-15, 1, 12], [-1, 7, 11]].forEach(([dx, dy, s], k) => {
      const tx = sx + f * dx + (hash(x, y, k) - 0.5) * 5, ts = s + hash(x, y, k + 5) * 3;
      if ((v === 1 && !k) || (v === 2 && k)) bush(c, tx, cy + dy, ts * 0.55); else tree(c, tx, cy + dy, ts);
    });
  }
  if (t.t === 'rock') {
    const X = (d) => sx + f * d, [lit, dark, lit2, dark2] = f > 0 ? ['#b8af9f', '#8f8779', '#aaa192', '#857d70'] : ['#8f8779', '#b8af9f', '#857d70', '#aaa192']; // the light stays on the left
    poly(c, [[X(-3), cy - 21], [X(-3), cy + 5], [X(-20), cy + 4]], lit); poly(c, [[X(-3), cy - 21], [X(15), cy + 3], [X(-3), cy + 5]], dark);
    if (hash(x, y, 23) < 0.7) { poly(c, [[X(12), cy - 9], [X(12), cy + 6], [X(3), cy + 6]], lit2); poly(c, [[X(12), cy - 9], [X(21), cy + 5], [X(12), cy + 6]], dark2); }
  }
  if (t.t === 'water') { c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5; [[-10, -2], [8, 4]].forEach(([dx, dy], k) => { const wx = sx + f * dx + (hash(x, y, k) - 0.5) * 8; c.beginPath(); c.moveTo(wx - 6, cy + dy); c.quadraticCurveTo(wx, cy + dy - 3, wx + 6, cy + dy); c.stroke(); }); }
  if (t.res === 'crumb') {
    c.beginPath(); c.ellipse(sx, cy + 3, 8, 6.5, 0, 0, 7); c.fillStyle = '#dba55c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke();
    c.fillStyle = '#6b3d1e'; for (const [dx, dy] of [[-3, 1], [2, 5], [3, 0]]) c.fillRect(sx + dx - 1, cy + dy, 2, 2);
  }
  if (t.res === 'aphid') for (const [dx, dy] of [[-4, 11], [7, 12], [1, 16]]) {
    c.beginPath(); c.ellipse(sx + dx, cy + dy - 4, 4.5, 3.2, 0, 0, 7); c.fillStyle = '#c8f56a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke();
    c.fillStyle = INK; c.fillRect(sx + dx + 2, cy + dy - 5, 1.2, 1.2);
  }
  if (t.res === 'fish') for (const [dx, dy, f] of [[-8, 1, 1], [7, 7, -1]]) {
    poly(c, [[sx + dx - 7 * f, cy + dy], [sx + dx - 12 * f, cy + dy - 4], [sx + dx - 12 * f, cy + dy + 4]], '#ff9d4d', INK);
    c.beginPath(); c.ellipse(sx + dx, cy + dy, 7.5, 4, 0, 0, 7); c.fillStyle = '#ffb36b'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = INK; c.fillRect(sx + dx + 3.5 * f - 0.6, cy + dy - 1.5, 1.3, 1.3);
  }
  if (t.b === 'port') { // a short pier on posts
    c.fillStyle = '#6b4526'; for (const dx of [-12, 0, 12]) c.fillRect(sx + dx - 1.5, cy + 2, 3, 9);
    c.fillStyle = '#c08a4e'; c.strokeStyle = INK; c.lineWidth = 1.3; c.beginPath(); c.roundRect(sx - 16, cy - 3, 32, 8, 2); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(27,18,11,.45)'; c.lineWidth = 1; for (const dx of [-8, 0, 8]) { c.beginPath(); c.moveTo(sx + dx, cy - 3); c.lineTo(sx + dx, cy + 5); c.stroke(); }
  }
  if (t.ruin) { // two broken pillars and a glint
    c.fillStyle = '#d6d0c2'; c.strokeStyle = INK; c.lineWidth = 1.3;
    for (const [dx, h] of [[-8, 15], [6, 9]]) { c.beginPath(); c.rect(sx + dx - 4, cy + 8 - h, 8, h); c.fill(); c.stroke(); c.beginPath(); c.rect(sx + dx - 5.5, cy + 6, 11, 3.5); c.fill(); c.stroke(); }
    label(c, '✦', sx + 1, cy - 12, 12, '#fff36b', INK);
  }
  if (t.res === 'quartz') for (const [dx, h] of [[-9, 11], [0, 16], [8, 9]]) {
    poly(c, [[sx + dx, cy + 9 - h], [sx + dx + 4, cy + 12 - h], [sx + dx + 4, cy + 9], [sx + dx - 4, cy + 9], [sx + dx - 4, cy + 12 - h]], '#7fe3ff', INK);
    poly(c, [[sx + dx, cy + 9 - h], [sx + dx + 4, cy + 12 - h], [sx + dx + 4, cy + 9], [sx + dx, cy + 9]], '#3fb6e0');
  }
  const blob = (dx, dy, rx, ry, fill) => { c.beginPath(); c.ellipse(sx + dx, cy + dy, rx, ry, 0, Math.PI, 0); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke(); };
  if (t.b === 'mine') { // a pit with a prop and the quartz it has dug
    c.beginPath(); c.ellipse(sx, cy + 6, 11, 5.5, 0, 0, 7); c.fillStyle = INK; c.fill();
    c.strokeStyle = '#6b4526'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(sx - 11, cy + 6); c.lineTo(sx - 9, cy - 5); c.lineTo(sx + 9, cy - 5); c.lineTo(sx + 11, cy + 6); c.stroke();
    poly(c, [[sx + 13, cy + 9], [sx + 16, cy + 1], [sx + 19, cy + 9]], '#7fe3ff', INK);
  }
  if (t.b === 'tap') { c.fillStyle = '#c9c2b4'; c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.roundRect(sx - 4, cy + 4, 9, 8, 2); c.fill(); c.stroke(); c.fillStyle = '#f0a92b'; c.fillRect(sx - 2.5, cy + 5.5, 6, 2.5); }
  if (t.b === 'compost') { blob(0, 10, 14, 11, '#6b4a2a'); c.fillStyle = '#7fd43a'; for (const [dx, dy] of [[-6, 3], [2, 1], [6, 6], [-1, 6]]) c.fillRect(sx + dx, cy + dy, 2.5, 2.5); }
  if (t.b === 'works') { c.fillStyle = '#a8692f'; c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.roundRect(sx - 9, cy - 6, 18, 17, 4); c.fill(); c.stroke(); c.fillStyle = '#f0a92b'; c.fillRect(sx - 9, cy - 1, 18, 3); c.fillRect(sx - 9, cy + 5, 18, 2); }
  if (t.b === 'kiln') { blob(0, 11, 13, 16, '#b5533a'); c.beginPath(); c.ellipse(sx, cy + 11, 5, 6, 0, Math.PI, 0); c.closePath(); c.fillStyle = '#ffb23a'; c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(sx + 3, cy - 12, 3.5, 0, 7); c.arc(sx + 7, cy - 18, 2.5, 0, 7); c.fill(); }
  if (t.b === 'brood') for (const [dx, dy] of [[-8, 6], [0, 2], [8, 6], [-3, 10], [5, 11]]) { c.beginPath(); c.ellipse(sx + dx, cy + dy, 4.5, 6, 0, 0, 7); c.fillStyle = '#fff6e0'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); }
  if (t.b === 'stone') { c.fillStyle = '#d6d0c2'; c.strokeStyle = INK; c.lineWidth = 1.3; for (const [dx, dy, w] of [[-12, 4, 24], [-8, -3, 16], [-4, -10, 8]]) { c.beginPath(); c.rect(sx + dx, cy + dy, w, 7); c.fill(); c.stroke(); } }
  if (t.b === 'canopy') { c.strokeStyle = '#6b4526'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(sx - 9, cy + 10); c.lineTo(sx - 9, cy - 4); c.moveTo(sx + 9, cy + 10); c.lineTo(sx + 9, cy - 4); c.stroke(); c.fillStyle = '#c08a4e'; c.strokeStyle = INK; c.lineWidth = 1.3; c.beginPath(); c.roundRect(sx - 14, cy - 7, 28, 6, 2); c.fill(); c.stroke(); blob(0, -7, 12, 8, '#7fd43a'); }
  if (t.b === 'vent') { blob(0, 11, 13, 10, '#e0b528'); c.beginPath(); c.ellipse(sx, cy + 2, 5, 2.5, 0, 0, 7); c.fillStyle = INK; c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(sx - 2, cy - 7, 4, 0, 7); c.arc(sx + 3, cy - 14, 3, 0, 7); c.fill(); }
  if (t.b === 'garden') for (const [dx, dy, r] of [[-7, 4, 7], [7, 7, 5.5]]) {
    c.fillStyle = '#f3e7c8'; c.fillRect(sx + dx - 1.5, cy + dy - 2, 3, 7);
    c.beginPath(); c.ellipse(sx + dx, cy + dy - 2, r, r * 0.75, 0, Math.PI, 0); c.closePath(); c.fillStyle = '#d8402f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#fff'; c.fillRect(sx + dx - 3, cy + dy - 5, 2, 2); c.fillRect(sx + dx + 1.5, cy + dy - 4, 1.5, 1.5);
  }
}
/** A mound grows with its level: a wider dome, then side chambers, with its owner's flag and level beside it. */
const HILL = { ants: '#c4613c', ironclads: '#aeaaa0', sticks: '#93703f', bombardiers: '#d8b03a' }; // clay, stone, twigs, sulphur
function mound(c, m, sx, cy, tribe) {
  const L = Math.min(m.level, 5), R = 21 + L * 2.2, base = cy + 9;
  const dome = (x, r) => { c.beginPath(); c.ellipse(x, base, r, r * 0.82, 0, Math.PI, 0); c.closePath(); c.fillStyle = HILL[tribe] || '#b9824f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); };
  const rim = (a, k) => [sx + Math.cos(a) * R * k, base + Math.sin(a) * R * 0.82 * k]; // a point on the big dome, k of the way out
  if (L >= 2) dome(sx - R * 0.72, R * 0.5);
  if (L >= 3) dome(sx + R * 0.72, R * 0.5);
  dome(sx, R);
  c.beginPath(); c.ellipse(sx - R * 0.28, base - R * 0.42, R * 0.34, R * 0.2, -0.5, 0, 7); c.fillStyle = 'rgba(255,225,170,.35)'; c.fill();
  if (tribe === 'ants') { c.fillStyle = '#7d3220'; for (const [a, k] of [[-2.6, 0.7], [-1.9, 0.5], [-1.2, 0.75], [-0.6, 0.6], [-0.3, 0.85]]) { const [px, py] = rim(a, k); c.fillRect(px - 1.5, py - 1.5, 3, 3); } }
  if (tribe === 'ironclads') { // laid stone: courses and joints
    c.strokeStyle = 'rgba(27,18,11,.4)'; c.lineWidth = 1.2;
    for (const k of [0.5, 0.78]) { c.beginPath(); c.ellipse(sx, base, R * k, R * 0.82 * k, 0, Math.PI, 0); c.stroke(); }
    for (const a of [-2.5, -1.9, -1.2, -0.6]) { c.beginPath(); c.moveTo(...rim(a, 0.78)); c.lineTo(...rim(a, 1)); c.stroke(); }
  }
  if (tribe === 'sticks') for (const [a, l] of [[-2.4, 9], [-1.85, 14], [-1.3, 12], [-0.75, 9]]) { // twigs poke out of the pile
    const [px, py] = rim(a, 0.85), ex = px + Math.cos(a) * l, ey = py + Math.sin(a) * l;
    c.strokeStyle = '#5a3a1c'; c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(px, py); c.lineTo(ex, ey); c.stroke();
    c.fillStyle = '#4c9a3f'; c.fillRect(ex - 2, ey - 2, 4, 4);
  }
  if (tribe === 'bombardiers') { // a crater that smokes
    c.beginPath(); c.ellipse(sx, base - R * 0.78, R * 0.3, R * 0.09, 0, 0, 7); c.fillStyle = INK; c.fill();
    c.fillStyle = 'rgba(255,255,255,.65)'; c.beginPath(); c.arc(sx + 2, base - R * 0.78 - 9, 5, 0, 7); c.arc(sx + 7, base - R * 0.78 - 18, 3.5, 0, 7); c.fill();
  }
  c.beginPath(); c.ellipse(sx, base, 7.5, 7, 0, Math.PI, 0); c.closePath(); c.fillStyle = INK; c.fill();
  const fx = sx - R * 0.55, fy = base - R * 0.6; // the flag flies on the left; a bug's health sits on the right
  c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, fy + 6); c.lineTo(fx, fy - 20); c.stroke();
  c.fillStyle = m.owner >= 0 ? COLORS[m.owner] : '#efe6d0'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(fx - 21, fy - 21, 21, 14, 2); c.fill(); c.stroke();
  label(c, `${m.cap >= 0 ? '★' : ''}${m.level}`, fx - 10.5, fy - 13.5, 11, m.owner >= 0 ? '#fff' : INK);
  if (m.wall) { c.fillStyle = '#a9a294'; c.strokeStyle = INK; c.lineWidth = 1.4; for (let k = -3; k <= 3; k++) { const wx = sx + k * (R / 3.2), wy = base + 5 - Math.abs(k) * 1.6; c.beginPath(); c.roundRect(wx - 5, wy - 4, 10, 8, 1.5); c.fill(); c.stroke(); } }
  if (m.picks?.length) label(c, '!', sx + R * 0.7, base - R * 0.9, 18, '#fff36b', INK);
}
/** A mark for each kind of bug, drawn around (0,0), so they can be told apart at board size. Grunts go without. */
export const BADGE = {
  shield: (c) => poly(c, [[-4, -4.5], [4, -4.5], [4, 1], [0, 5], [-4, 1]], '#8fb7e8', INK),
  spitter: (c) => { poly(c, [[0, -5.5], [3.4, 0.5], [-3.4, 0.5]], '#4fae2a'); c.beginPath(); c.arc(0, 1.5, 3.6, 0, 7); c.fill(); },
  hopper: (c) => { c.strokeStyle = INK; c.lineWidth = 1.8; for (const d of [-3.5, 0.5]) { c.beginPath(); c.moveTo(d, -4); c.lineTo(d + 4, 0); c.lineTo(d, 4); c.stroke(); } },
  bomber: (c) => { c.beginPath(); c.arc(-0.5, 1, 4, 0, 7); c.fillStyle = INK; c.fill(); c.fillStyle = '#ff7a2b'; c.fillRect(2, -5.5, 3, 3); },
  scout: (c) => { c.beginPath(); c.ellipse(0, 0, 5.2, 3.3, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); c.beginPath(); c.arc(0, 0, 1.8, 0, 7); c.fillStyle = INK; c.fill(); },
  stinger: (c) => poly(c, [[0, -6], [3, 4], [-3, 4]], '#ffd23a', INK),
  borer: (c) => { poly(c, [[-4.5, -4], [4.5, -4], [0, 5.5]], '#b9b3a6', INK); c.beginPath(); c.moveTo(-2.8, -1); c.lineTo(2.8, -1); c.stroke(); },
  nurse: (c) => { c.fillStyle = '#e23b3b'; c.fillRect(-1.7, -5, 3.4, 10); c.fillRect(-5, -1.7, 10, 3.4); },
  giant: (c) => poly(c, [[-5, 4], [-5, -3], [-2.5, 0], [0, -5], [2.5, 0], [5, -3], [5, 4]], '#ffd23a', INK),
};
function bug(c, u, sx, uy, alpha, hot, tribe, lean = 0) {
  const big = u.type === 'giant' ? 1.5 : u.type === 'scout' ? 0.8 : 1;
  if (u.hp === undefined) c.globalAlpha = alpha; // a dying bug's disc goes with it
  if (u.raft) { c.fillStyle = '#a8692f'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(sx - 25, uy + 3, 50, 15, 5); c.fill(); c.stroke(); c.strokeStyle = 'rgba(27,18,11,.4)'; c.lineWidth = 1; for (const dx of [-12, 0, 12]) { c.beginPath(); c.moveTo(sx + dx, uy + 4); c.lineTo(sx + dx, uy + 17); c.stroke(); } }
  c.beginPath(); c.ellipse(sx, uy + 9, 17 * big, 9 * big, 0, 0, 7); c.fillStyle = COLORS[u.owner]; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); // team colour underfoot
  const spr = unitSprite(u.type, tribe);
  c.globalAlpha = alpha; // only the bug fades (spent, or dying); its team colour stays readable
  if (spr) { c.imageSmoothingEnabled = false; c.save(); c.translate(sx, uy + 9); c.rotate(lean); c.drawImage(spr, -18 * big, 4 - 36 * big, 36 * big, 36 * big); c.restore(); }
  c.globalAlpha = 1;
  if (u.hp !== undefined) {
    c.fillStyle = INK; c.beginPath(); c.roundRect(sx + 8, uy + 5, 21, 13, 4); c.fill(); // beside the bug, where the bug in front cannot cover it
    label(c, String(u.hp), sx + 18.5, uy + 12, 10, u.hp <= maxHp(u) / 2 ? '#ff9a8a' : '#fff');
    if (u.vet) label(c, '★', sx - 15, uy - 12, 13, '#ffd23a', INK);
    if (BADGE[u.type]) { // its kind, on the other side from its health
      c.beginPath(); c.arc(sx - 19, uy + 11, 8.5, 0, 7); c.fillStyle = '#fff6e0'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
      c.save(); c.translate(sx - 19, uy + 11); BADGE[u.type](c); c.restore();
    }
  }
  if (hot) { c.beginPath(); c.arc(sx, uy - 3, 23, 0, 7); c.strokeStyle = '#ff2b2b'; c.lineWidth = 3; c.stroke(); }
}

// ---------------------------------------------------------------- acting out events
const DUR = { move: 240, attack: 520 }, QUIET = new Set(['end', 'research', 'left']);
const ease = (p) => p * p * (3 - 2 * p), mix = (a, b, p) => a + (b - a) * p;
/** Lay the events end to end. `end` is when the last one finishes (ms). */
export function makeTimeline(events) {
  let at = 0;
  const slots = events.filter((e) => !QUIET.has(e.k)).map((e) => { const s = { e, at, dur: DUR[e.k] || 340 }; at += s.dur; return s; });
  return { slots, end: at };
}
/**
 * Where everything is `t` ms into a timeline: bugs that have yet to walk wait where they started, the one whose
 * turn it is moves, and bugs that die in it stay on the board until their blow lands.
 */
function scene(tl, t) {
  const pos = new Map(), unborn = new Set(), dead = new Map(), marks = [];
  const hold = (id, x, y) => { if (!pos.has(id)) pos.set(id, { x, y }); };
  for (const s of tl.slots) {
    const e = s.e, p = (t - s.at) / s.dur, now = p >= 0 && p < 1, later = p < 0;
    if (e.k === 'move') { // a walk bobs, and leans the way it is going
      if (now) { const d = Math.sin(Math.PI * p); pos.set(e.id, { x: mix(e.fx, e.x, ease(p)), y: mix(e.fy, e.y, ease(p)), bob: d, lean: Math.sign(e.x - e.fx - e.y + e.fy) * d * 0.2 }); } else if (later) hold(e.id, e.fx, e.fy);
    }
    if (e.k === 'attack') {
      if (e.killed) dead.set(e.foeId, { type: e.foeType, owner: e.foe, x: e.x, y: e.y, s });
      if (e.died) dead.set(e.id, { type: e.type, owner: e.p, x: e.fx, y: e.fy, s });
      if (later) { hold(e.id, e.fx, e.fy); hold(e.foeId, e.x, e.y); }
      if (now) {
        if (Math.max(Math.abs(e.x - e.fx), Math.abs(e.y - e.fy)) > 1) { // from range a shot flies and the shooter stays put
          pos.set(e.id, { x: e.fx, y: e.fy });
          if (p < 0.3) marks.push({ shot: Math.sin(Math.PI * p / 0.3), x: mix(e.fx, e.x, p / 0.3), y: mix(e.fy, e.y, p / 0.3) });
        } else {
          const q = e.took && p > 0.5 ? 0.35 + 0.65 * ease((p - 0.5) * 2) : 0.35 * Math.sin(Math.PI * p); // lunge, then back (or on in, if it took the ground)
          pos.set(e.id, { x: mix(e.fx, e.x, q), y: mix(e.fy, e.y, q) });
        }
        pos.set(e.foeId, { x: e.x + (p > 0.3 && p < 0.6 ? Math.sin(p * 60) * 0.06 : 0), y: e.y });
        if (p > 0.3) marks.push({ text: `-${e.dmg}`, x: e.x, y: e.y, p: (p - 0.3) / 0.7, color: '#ff5a4a' });
        if (p > 0.45 && e.back) marks.push({ text: `-${e.back}`, x: e.fx, y: e.fy, p: (p - 0.45) / 0.55, color: '#ffb23a' });
        if (p > 0.5 && e.killed) marks.push({ dust: (p - 0.5) * 2, x: e.x, y: e.y });
        if (p > 0.5 && e.died) marks.push({ dust: (p - 0.5) * 2, x: e.fx, y: e.fy });
      }
    }
    if (e.k === 'train' || e.choice === 'giant') { if (later) unborn.add(e.id); if (now) marks.push({ ring: COLORS[e.p], x: e.x, y: e.y, p }); }
    if (e.k === 'pick' && now) marks.push({ text: PICK[e.choice].name, x: e.x, y: e.y, p, color: '#fff36b' });
    if (e.k === 'ruin' && now) marks.push({ text: e.reward === 'sugar' ? '+8 sugar' : e.reward === 'tech' ? 'A tech!' : '★ Veteran', x: e.x, y: e.y, p, color: '#fff36b' });
    if (e.k === 'road' && now) marks.push({ ring: '#e2c58f', x: e.x, y: e.y, p });
    if (e.vet && p > 0.6 && now) marks.push({ text: '★ Veteran', x: e.x, y: e.y, p: (p - 0.6) / 0.4, color: '#ffd23a' });
    if (e.k === 'capture' && now) { marks.push({ ring: COLORS[e.p], x: e.x, y: e.y, p }); marks.push({ text: 'Taken!', x: e.x, y: e.y, p, color: '#fff', size: 24 }); }
    if ((e.k === 'gather' || e.k === 'build') && now) { marks.push({ ring: '#fff', x: e.x, y: e.y, p }); marks.push({ text: `+${e.pop}`, x: e.mx, y: e.my, p, color: '#b8ff7a' }); }
  }
  const ghosts = [];
  for (const [id, d] of dead) {
    const p = (t - d.s.at) / d.s.dur; if (p >= 1) continue;
    ghosts.push({ id, type: d.type, owner: d.owner, ...(pos.get(id) || d), alpha: p > 0.5 ? 1 - (p - 0.5) * 2 : 1 });
  }
  return { pos, unborn, ghosts, marks };
}

export function draw(c, g, { ox, oy, w, h, sel, moves = [], hits = [], me, anim = null, hop = 1 }) {
  c.clearRect(0, 0, w, h);
  const at = (list, x, y) => list.some((t) => t.x === x && t.y === y);
  const tile = (x, y) => (x >= 0 && y >= 0 && x < g.size && y < g.size ? g.tiles[y * g.size + x] : null);
  const ownerAt = (x, y) => { const t = tile(x, y), m = t && t.own !== undefined ? g.mounds[t.own] : null; return m ? m.owner : -1; };
  for (let y = 0; y < g.size; y++) for (let x = 0; x < g.size; x++) {
    const t = tile(x, y), [bx, by] = toScreen(x, y), sx = bx + ox;
    if (sx < -TW || sx > w + TW || by + oy < -TH * 3 || by + oy > h + TH) continue;
    if (!t) { // unexplored: cloud cover
      diamond(c, sx, by + oy); c.fillStyle = rgb([196, 190, 214], 0.9 + hash(x, y) * 0.14); c.fill();
      c.fillStyle = 'rgba(236,232,246,.85)';
      for (let k = 0; k < 2; k++) { c.beginPath(); c.ellipse(sx + (hash(x, y, k) - 0.5) * 30, by + oy + TH / 2 + (hash(x, y, k + 3) - 0.5) * 10, 15 + hash(x, y, k + 6) * 7, 7.5, 0, 0, 7); c.fill(); }
      continue;
    }
    const [top, left, right, lift] = LAND[t.t], sy = by + oy - lift, cy = sy + TH / 2;
    poly(c, [[sx - TW / 2, cy], [sx, sy + TH], [sx, sy + TH + DEPTH + lift], [sx - TW / 2, cy + DEPTH + lift]], rgb(left));
    poly(c, [[sx + TW / 2, cy], [sx, sy + TH], [sx, sy + TH + DEPTH + lift], [sx + TW / 2, cy + DEPTH + lift]], rgb(right));
    diamond(c, sx, sy); c.fillStyle = rgb(top, 0.95 + hash(x, y) * 0.1); c.fill(); c.strokeStyle = 'rgba(27,18,11,.1)'; c.lineWidth = 1; c.stroke();
    const o = ownerAt(x, y);
    if (o >= 0) {
      diamond(c, sx, sy); c.globalAlpha = t.t === 'water' ? 0.1 : 0.24; c.fillStyle = SOIL[g.players[o]?.tribe] || COLORS[o]; c.fill(); c.globalAlpha = 1;
      // a border wherever the land next door is not this colony's
      const P = [[sx, sy + 3], [sx + TW / 2 - 6, cy], [sx, sy + TH - 3], [sx - TW / 2 + 6, cy]];
      c.strokeStyle = COLORS[o]; c.lineWidth = 2.5; c.lineCap = 'round';
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], k) => { if (ownerAt(x + dx, y + dy) !== o) { c.beginPath(); c.moveTo(...P[k]); c.lineTo(...P[(k + 1) % 4]); c.stroke(); } });
    }
    if (t.road) { // a worn patch, with a spur to every trail or mound next door
      c.strokeStyle = '#e2c58f'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx - 3, cy); c.lineTo(sx + 3, cy); c.stroke();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const n = (dx || dy) && tile(x + dx, y + dy); if (n && (n.road || n.m !== undefined)) { c.beginPath(); c.moveTo(sx, cy); c.lineTo(sx + (dx - dy) * TW / 4, cy + (dx + dy) * TH / 4); c.stroke(); } }
    }
    if (t.t === 'water') { // sand and a line of foam wherever the next tile is dry land
      const P = [[sx, sy], [sx + TW / 2, cy], [sx, sy + TH], [sx - TW / 2, cy]], inn = ([px, py]) => [mix(px, sx, 0.2), mix(py, cy, 0.2)];
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], k) => {
        const n = tile(x + dx, y + dy); if (!n || n.t === 'water') return;
        const a = P[k], b = P[(k + 1) % 4], a2 = inn(a), b2 = inn(b);
        poly(c, [a, b, b2, a2], '#ecdca6'); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(...a2); c.lineTo(...b2); c.stroke();
      });
    }
    decor(c, t, x, y, sx, cy);
    if (t.m !== undefined && g.mounds[t.m]) mound(c, g.mounds[t.m], sx, cy, g.players[g.mounds[t.m].owner]?.tribe);
    if (sel && sel.x === x && sel.y === y) { diamond(c, sx, sy); c.strokeStyle = '#fff36b'; c.lineWidth = 3; c.stroke(); }
    if (at(moves, x, y)) { c.beginPath(); c.arc(sx, cy, 7, 0, 7); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(); }
  }
  // the bugs go on last, back to front, so one caught mid-walk is never half under a tile
  const sc = anim ? scene(anim.tl, anim.t) : null;
  const cast = g.units.filter((u) => !sc?.unborn.has(u.id)).map((u) => ({ ...u, ...(sc?.pos.get(u.id) || {}), alpha: u.owner === me && g.up === me && u.acted && !u.esc && !sc ? 0.45 : 1 }));
  if (sc) cast.push(...sc.ghosts.filter((d) => !g.units.some((u) => u.id === d.id)));
  const spot = (x, y) => { const rx = Math.round(x), ry = Math.round(y), t = tile(rx, ry), [bx, by] = toScreen(x, y); return t && { sx: bx + ox, cy: by + oy + TH / 2 - LAND[t.t][3], onMound: t.m !== undefined }; };
  const previews = [];
  for (const u of cast.sort((a, b) => a.x + a.y - b.x - b.y)) {
    const s = spot(u.x, u.y); if (!s) continue; // nothing is drawn in the fog
    const lift = !sc && hop < 1 && sel && sel.x === u.x && sel.y === u.y ? Math.sin(Math.PI * hop) * 9 : (u.bob || 0) * 7; // a picked bug hops once; a walking one bobs
    const uy = s.cy - (s.onMound ? 28 : 9) - lift, hit = !sc && hits.find((d) => d.x === u.x && d.y === u.y);
    bug(c, u, s.sx, uy, u.alpha, !!hit, g.players[u.owner]?.tribe, u.lean);
    if (hit && hit.dmg !== undefined) previews.push([s.sx, uy - 34, hit]);
  }
  for (const [px, py, d] of previews) { // what the blow would do, written on the target
    const a = `-${Math.min(d.dmg, d.hp)}`, b = d.dmg >= d.hp ? 'KO' : d.back ? `you -${d.back}` : '';
    c.font = '800 12px Inter, system-ui, sans-serif'; const wa = c.measureText(a).width, wb = b ? c.measureText(b).width : 0, W = wa + wb + (b ? 20 : 14);
    c.fillStyle = INK; c.beginPath(); c.roundRect(px - W / 2, py - 10, W, 20, 6); c.fill();
    label(c, a, px - W / 2 + 7 + wa / 2, py, 12, '#ff8a7a'); if (b) label(c, b, px + W / 2 - 7 - wb / 2, py, 12, '#ffd08a');
  }
  for (const m of sc?.marks || []) {
    const s = spot(m.x, m.y); if (!s) continue;
    if (m.ring) { c.globalAlpha = 1 - m.p; c.beginPath(); c.ellipse(s.sx, s.cy, 14 + m.p * 30, 7 + m.p * 15, 0, 0, 7); c.strokeStyle = m.ring; c.lineWidth = 4; c.stroke(); c.globalAlpha = 1; }
    if (m.text) { c.globalAlpha = Math.min(1, 2.2 - m.p * 2.2); label(c, m.text, s.sx, s.cy - 34 - m.p * 22, m.size || 17, m.color, INK); c.globalAlpha = 1; }
    if (m.shot !== undefined) { c.beginPath(); c.arc(s.sx, s.cy - 14 - m.shot * 24, 5, 0, 7); c.fillStyle = '#c8f56a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(); }
    if (m.dust !== undefined) { // a bug that dies goes in a puff
      c.fillStyle = `rgba(222,208,178,${1 - m.dust})`;
      for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(s.sx + Math.cos(k * 1.05) * (8 + m.dust * 20), s.cy - 8 + Math.sin(k * 1.05) * (4 + m.dust * 9) - m.dust * 8, 6 - m.dust * 3, 0, 7); c.fill(); }
    }
  }
}
