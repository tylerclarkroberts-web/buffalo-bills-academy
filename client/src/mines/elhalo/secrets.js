// EL HALO: La Presa's secrets, drawn. The cracked slab on El Paso Alto and the miners' passage behind it, the hatch and
// LA ABUELA on the crest, the gatehouse (the control room), the bunker behind the cave's steel door, the lake, and the
// flood. Where things are and what is open live in server/elhalo/map.js; world.js calls these and game.js moves them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SECRET, VOIDS, DAM, CRACK, KEYPAD, KEY_SPOT, GATEHOUSE, LEVER, MINIGUN, FLOOD, floodFront, floodLevel, creekWaterY, canyonSpanX, damPoint, terrain } from '../../../../server/elhalo/map.js';

function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const boxG = (x0, x1, y0, y1, z0, z1, col) => paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), col);
// a canvas sign on a plane, facing +z unless turned
function sign(lines, w, h, { bg = '#2a1420', fg = '#ffc23a', font = 'bold 40px VT323, monospace', px = 256 } = {}) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w); const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => g.fillText(t, cv.width / 2, cv.height * (i + 0.5) / lines.length));
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv), transparent: !bg, alphaTest: bg ? 0 : 0.3 }));
}
const CONC_D = [0.55, 0.53, 0.49], SAND = [0.74, 0.46, 0.3], ROCKD = [0.36, 0.22, 0.16], WOOD = [0.42, 0.26, 0.15], STEEL = [0.28, 0.3, 0.32], CONC = [0.6, 0.58, 0.54], CREAM = [0.9, 0.86, 0.76];

// ---- the bits that never move: merged into the town. box/cyl are world.js's helpers.
export function secretParts({ box, cyl, arcBox }) {
  const { crest: Yc } = DAM;
  // El Paso Alto: a timber portal just inside the crack (you see it once the slab is gone)
  const fy = CRACK.y;
  for (const z of [-5.15, -2.85]) box(-37.6, -36.3, fy - 0.1, fy + 2.9, z - 0.13, z + 0.13, WOOD);
  box(-37.6, -36.3, fy + 2.75, fy + 3.05, -5.35, -2.65, WOOD);
  // the hatch at the top of the stair: a railing round three sides (the stair's own end is open)
  const [h0, h1] = [-0.425, -0.325], r0 = DAM.rf + 3.1, r1 = DAM.rf + 5.6;
  for (const r of [r0, r1]) { arcBox(r - 0.04, r + 0.04, Yc, Yc + 1, h0, h1, STEEL, 4); for (const a of [h0, (h0 + h1) / 2, h1]) arcBox(r - 0.05, r + 0.05, Yc, Yc + 1, a - 0.001, a + 0.001, STEEL, 1); }
  arcBox(r0, r1, Yc + 0.92, Yc + 1, h0 - 0.0008, h0 + 0.0008, STEEL, 1);
  // LA ABUELA's pedestal
  cyl(MINIGUN.x, MINIGUN.z, 0.45, 0.3, Yc, Yc + 0.9, STEEL, 10);
  // the gatehouse: walls (a door gap on the west), windows over the canyon, roof
  const g = GATEHOUSE, top = g.y + g.h, w = g.wall;
  box(g.x0, g.x1, g.y - 0.2, top, g.z1 - w, g.z1, CREAM); box(g.x0, g.x1, g.y - 0.2, top, g.z0, g.z0 + w, CREAM);
  box(g.x1 - w, g.x1, g.y - 0.2, top, g.z0, g.z1, CREAM);
  box(g.x0, g.x0 + w, g.y - 0.2, top, g.z0, g.door.z0, CREAM); box(g.x0, g.x0 + w, g.y - 0.2, top, g.door.z1, g.z1, CREAM);
  box(g.x0, g.x0 + w, g.y + 2.3, top, g.door.z0, g.door.z1, CREAM);
  for (const x of [-1.9, -0.1, 1.7]) { box(x - 0.6, x + 0.6, g.y + 1.4, g.y + 2.6, g.z1 - 0.02, g.z1 + 0.03, [0.12, 0.16, 0.2]); box(x - 0.6, x + 0.6, g.y + 1.4, g.y + 2.6, g.z1 - w - 0.03, g.z1 - w + 0.02, [0.12, 0.16, 0.2]); }
  box(g.x0 - 0.25, g.x1 + 0.25, top, top + 0.3, g.z0 - 0.25, g.z1 + 0.25, [0.62, 0.2, 0.12]);
  // inside: the lever's panel, a desk and the dials
  box(LEVER.x - 0.7, LEVER.x + 0.7, g.y, g.y + 1.5, g.z0 + w, g.z0 + w + 0.4, [0.38, 0.42, 0.4]);
  box(LEVER.x - 0.55, LEVER.x + 0.55, g.y + 1.5, g.y + 2.3, g.z0 + w, g.z0 + w + 0.12, [0.3, 0.33, 0.32]);
  for (const x of [-0.35, 0.05, 0.45]) cyl(LEVER.x + x - 0.1, g.z0 + w + 0.14, 0.12, 0.12, g.y + 1.75, g.y + 2.0, MWHITEISH, 10);
  box(1.0, 2.6, g.y, g.y + 0.8, -86.9, -86.0, WOOD); box(1.2, 1.6, g.y + 0.8, g.y + 1.05, -86.7, -86.3, [0.2, 0.22, 0.2]);
  // the bunker's steel door frame and its keypad, set into the cave's back wall
  box(37.8, 38.1, 0.4, 3.45, 5.25, 5.55, CONC); box(37.8, 38.1, 0.4, 3.45, 7.45, 7.75, CONC); box(37.8, 38.1, 3.18, 3.45, 5.25, 7.75, CONC);
  const k = KEYPAD.panel;
  box(k.x - 0.06, k.x + 0.04, k.y - 0.28, k.y + 0.22, k.z - 0.16, k.z + 0.16, STEEL);
  box(k.x - 0.08, k.x - 0.05, k.y + 0.05, k.y + 0.17, k.z - 0.11, k.z + 0.11, [0.2, 0.7, 0.35]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(k.x - 0.08, k.x - 0.05, k.y - 0.22 + i * 0.065, k.y - 0.17 + i * 0.065, k.z - 0.09 + j * 0.065, k.z - 0.04 + j * 0.065, [0.75, 0.72, 0.62]);
}
const MWHITEISH = [0.92, 0.9, 0.84];

// ---- the carved insides: one unlit mesh each, lantern-lit by vertex colour (the sun does not reach in there)
function interior(pieces, lights, base = 0.07) {
  const g = mergeGeometries(pieces), p = g.attributes.position, c = g.attributes.color, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); let k = base;
    for (const L of lights) k += L.k * Math.max(0, 1 - v.distanceTo(L.p) / L.r) ** 2;
    const mottle = Math.sin(v.x * 2.3 + v.y * 3.1) * Math.sin(v.z * 1.7 - v.y * 2.2); // the rock is never one flat colour
    k = Math.min(1.1, k) * (0.82 + 0.18 * mottle); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); // no canyon haze down here
}
// a box laid along a sloping stretch: u across, v along (from 0 at its start), y up from the floor line
function along(s, u0, u1, v0, v1, y0, y1, col, segs = 1, flat = false) {
  const len = v1 - v0, pitch = flat ? 0 : Math.atan2(s.by - s.ay, s.len);
  const g = paint(new THREE.BoxGeometry(u1 - u0, y1 - y0, len, 1, 1, segs).translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2), col);
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(s.tx, s.tz)).multiply(new THREE.Matrix4().makeRotationX(-pitch));
  return g.applyMatrix4(m).translate(s.ax, s.ay, s.az);
}
export function buildPassage() {
  const pieces = [], lights = [], v = VOIDS[0];
  v.segs.forEach((s0, i) => {
    let s = s0;
    if (i === 0) { const cut = Math.max(0, (-36.1 - s.ax) / s.tx); s = { ...s, ax: s.ax + s.tx * cut, az: s.az + s.tz * cut, len: s.len - cut }; } // from the rock face in
    const L = Math.hypot(s.len, s.by - s.ay), hw = s.hw, open = !s.ceil, H = open ? DAM.crest - s.ay + 0.2 : s.ceil, segs = Math.max(1, Math.ceil(L / 1.2));
    const ext = i === v.segs.length - 1 || i === 0 ? 0 : 0.7; // overlap at the bends
    pieces.push(along(s, -hw - 0.2, hw + 0.2, -ext, L + ext, -0.4, 0, ROCKD, segs)); // floor
    if (!open) {
      for (const sd of [-1, 1]) pieces.push(along(s, sd < 0 ? -hw - 0.6 : hw, sd < 0 ? -hw : hw + 0.6, -ext, L + ext, -0.4, H + 0.4, SAND, segs));
      pieces.push(along(s, -hw - 0.6, hw + 0.6, -ext, L + ext, H, H + 0.5, ROCKD, segs));
    } else { // the stairwell: level-topped walls up to the crest road, and level treads
      const run = s.len;
      for (const sd of [-1, 1]) pieces.push(along(s, sd < 0 ? -hw - 0.6 : hw, sd < 0 ? -hw : hw + 0.6, -0.6, run + 0.3, -0.6, DAM.crest - s.ay, CONC_D, segs, true));
      pieces.push(along(s, -hw - 0.6, hw + 0.6, -0.9, -0.6, -0.6, DAM.crest - s.ay - 0.8, CONC_D, 1, true));
      for (let st = 0; st < run; st += 0.3) pieces.push(along(s, -hw, hw, st, st + 0.3, -0.6, (s.by - s.ay) * Math.min(1, (st + 0.3) / run), [0.5, 0.48, 0.44], 1, true));
    }
    if (!open) for (let t = 1.5; t < L - 0.5; t += 3) { // mine timbers, and a lantern on every third
      for (const sd of [-1, 1]) pieces.push(along(s, sd * hw - 0.12, sd * hw + 0.12, t - 0.12, t + 0.12, 0, H, WOOD));
      pieces.push(along(s, -hw, hw, t - 0.12, t + 0.12, H - 0.25, H, WOOD));
      if (Math.round(t / 3) % 3 === 0) {
        const f = t / L, p = new THREE.Vector3(s.ax + s.tx * s.len * f, s.ay + (s.by - s.ay) * f + H - 0.55, s.az + s.tz * s.len * f);
        pieces.push(paint(new THREE.BoxGeometry(0.18, 0.26, 0.18).translate(p.x, p.y, p.z), [1.6, 1.15, 0.5]));
        lights.push({ p, r: 6.5, k: 0.85 });
      }
    }
  });
  const top = VOIDS[0].segs.at(-1); lights.push({ p: new THREE.Vector3(top.bx, DAM.crest + 1, top.bz), r: 11, k: 1.0 }); // daylight down the hatch
  const mesh = interior(pieces, lights);
  return mesh;
}
export function buildBunker() {
  const pieces = [], lights = [], f = 0.58, lo = -1.4, ceil = 1.4;
  const room = { x0: 46.6, x1: 54.4, z0: 3.6, z1: 9.4 };
  // corridor and stair down (along the bunker chain's first stretches), then the room
  const [c1, c2] = VOIDS[1].segs;
  for (const s of [c1, c2]) {
    const L = Math.hypot(s.len, s.by - s.ay), segs = Math.ceil(L / 1.2);
    pieces.push(along(s, -1.0, 1.0, s === c1 ? 1.3 : -0.4, L + 0.4, -0.3, 0, [0.42, 0.42, 0.4], segs));
    for (const sd of [-1, 1]) pieces.push(along(s, sd < 0 ? -1.2 : 0.8, sd < 0 ? -0.8 : 1.2, s === c1 ? 1.3 : -0.4, L + 0.4, -0.3, 2.9, CONC, segs));
    pieces.push(along(s, -1.2, 1.2, s === c1 ? 1.3 : -0.4, L + 0.4, 2.5, 2.8, CONC, segs));
    if (s === c2) for (let st = 0; st < L; st += 0.3) pieces.push(along(s, -0.8, 0.8, st, st + 0.3, -0.12, 0.04, [0.5, 0.5, 0.48]));
  }
  const W = (x0, x1, y0, y1, z0, z1, c = CONC) => pieces.push(paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, Math.ceil((x1 - x0) / 1.2), 1, Math.ceil((z1 - z0) / 1.2)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c));
  W(room.x0, room.x1, lo - 0.3, lo, room.z0, room.z1, [0.46, 0.46, 0.43]); // floor
  W(room.x0, room.x1, ceil, ceil + 0.3, room.z0, room.z1); // ceiling
  W(room.x0, room.x1, lo, ceil, room.z0 - 0.3, room.z0); W(room.x0, room.x1, lo, ceil, room.z1, room.z1 + 0.3);
  W(room.x1, room.x1 + 0.3, lo, ceil, room.z0, room.z1);
  W(room.x0 - 0.3, room.x0, lo, ceil, room.z0, 5.7); W(room.x0 - 0.3, room.x0, lo, ceil, 7.3, room.z1);
  // the gun rack on the north wall, crates, a cot, the key's hook
  W(48.0, 52.0, lo + 0.15, lo + 0.25, 9.05, 9.4, WOOD); W(48.0, 52.0, lo + 1.25, lo + 1.35, 9.05, 9.4, WOOD);
  for (const [x, z] of [[47.3, 4.3], [47.9, 4.2], [47.4, 4.9]]) W(x - 0.32, x + 0.32, lo, lo + 0.6, z - 0.32, z + 0.32, [0.48, 0.38, 0.2]);
  W(52.2, 54.2, lo, lo + 0.45, 3.7, 4.5, [0.3, 0.36, 0.22]);
  W(KEY_SPOT.hook.x - 0.05, KEY_SPOT.hook.x + 0.05, KEY_SPOT.hook.y - 0.05, KEY_SPOT.hook.y + 0.05, KEY_SPOT.hook.z - 0.04, KEY_SPOT.hook.z + 0.04, STEEL);
  for (const p of [[40.5, f + 2.3, 6.5], [50.5, ceil - 0.15, 6.5]]) { pieces.push(paint(new THREE.SphereGeometry(0.12, 8, 6).translate(...p), [1.7, 1.5, 0.9])); lights.push({ p: new THREE.Vector3(...p), r: 7, k: 0.8 }); }
  return interior(pieces, lights, 0.08);
}

// ---- the pieces that change: the slab (or its rubble), the bunker's door, the key, the control room's door and lever,
// LA ABUELA (who turns with her gunner), the lake and the flood
export function buildSecrets(scene, { mat, lowEnd = false }) {
  const { crest: Yc } = DAM, group = (parts) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); scene.add(m); return m; };
  // the cracked slab, chalked with an X
  const fy = CRACK.y, slabParts = [boxG(-36.3, -35.85, fy - 0.3, fy + 3.5, -5.6, -2.4, [0.71, 0.44, 0.29])];
  for (const [y0, z0, y1, z1] of [[fy + 3.3, -4.2, fy + 2.4, -3.7], [fy + 2.4, -3.7, fy + 1.6, -4.5], [fy + 1.6, -4.5, fy + 0.5, -3.9], [fy + 2.4, -3.7, fy + 1.9, -2.9]]) {
    const l = Math.hypot(y1 - y0, z1 - z0), g = new THREE.BoxGeometry(0.03, l, 0.05).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(-35.83, (y0 + y1) / 2, (z0 + z1) / 2);
    slabParts.push(paint(g, [0.18, 0.1, 0.07]));
  }
  for (const s of [-1, 1]) slabParts.push(paint(new THREE.BoxGeometry(0.02, 1.0, 0.09).rotateX(s * 0.8).translate(-35.82, fy + 1.4, -4.6), [0.95, 0.93, 0.88]));
  const slab = group(slabParts);
  const R = (() => { let s = 99; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })(), rubbleParts = [];
  for (let i = 0; i < 7; i++) { const r = 0.25 + R() * 0.35, g = new THREE.DodecahedronGeometry(r, 0); g.scale(1, 0.6, 1).rotateY(R() * 3).translate(-35.2 + R() * 1.4, fy + r * 0.3, -5.6 + R() * 1.0 + (i % 2) * 2.6); rubbleParts.push(paint(g, i % 2 ? SAND : [0.62, 0.38, 0.25])); }
  const rubble = group(rubbleParts);
  // the bunker's steel door, hazard-striped
  const doorParts = [boxG(37.9, 38.02, 0.58, 3.18, 5.55, 7.45, STEEL)];
  for (let i = 0; i < 5; i++) doorParts.push(paint(new THREE.BoxGeometry(0.02, 0.18, 0.45).rotateX(0.7).translate(37.88, 0.9, 5.75 + i * 0.4), i % 2 ? [0.1, 0.1, 0.1] : [0.95, 0.75, 0.1]));
  for (const y of [1.2, 2.6]) for (const z of [5.75, 7.25]) doorParts.push(paint(new THREE.SphereGeometry(0.035, 6, 4).translate(37.88, y, z), [0.5, 0.5, 0.5]));
  const bunkerDoor = group(doorParts);
  const plaque = sign(['EL AÑO DE LA PRESA…', '…AL REVÉS'], 0.9, 0.36, { font: 'bold 30px VT323, monospace' });
  plaque.position.set(KEYPAD.panel.x - 0.07, KEYPAD.panel.y - 0.6, KEYPAD.panel.z); plaque.rotation.y = -Math.PI / 2; scene.add(plaque);
  const key = new THREE.Mesh(mergeGeometries([paint(new THREE.TorusGeometry(0.07, 0.018, 6, 12), [1, 0.78, 0.25]).translate(0, 0, 0), paint(new THREE.BoxGeometry(0.03, 0.22, 0.03).translate(0, -0.17, 0), [1, 0.78, 0.25]), paint(new THREE.BoxGeometry(0.03, 0.03, 0.07).translate(0, -0.24, 0.04), [1, 0.78, 0.25])]), mat);
  key.position.set(KEY_SPOT.hook.x - 0.08, KEY_SPOT.hook.y - 0.08, KEY_SPOT.hook.z); key.rotation.y = Math.PI / 2; scene.add(key);
  // the control room: a steel door (gone once the key turns up), the lever, and a note from the engineer
  const g = GATEHOUSE, gateDoor = group([boxG(g.x0 - 0.02, g.x0 + 0.08, g.y, g.y + 2.3, g.door.z0, g.door.z1, [0.42, 0.45, 0.4])]);
  const lever = new THREE.Group(); lever.position.set(LEVER.x, g.y + 1.1, g.z0 + g.wall + 0.45); scene.add(lever);
  lever.add(new THREE.Mesh(mergeGeometries([paint(new THREE.BoxGeometry(0.08, 0.75, 0.08).translate(0, 0.37, 0), STEEL), paint(new THREE.BoxGeometry(0.42, 0.12, 0.12).translate(0, 0.78, 0), [0.9, 0.12, 0.1])]), mat));
  lever.rotation.x = 0.55;
  const note = sign(['COMPUERTAS', 'NO TOCAR LA PALANCA', '— EL INGE'], 1.1, 0.6, { bg: '#efe8d4', fg: '#3a2a1a', font: 'bold 34px VT323, monospace' });
  note.position.set(1.8, g.y + 2.0, g.z0 + g.wall + 0.02); scene.add(note);
  const nameplate = sign(['LA ABUELA'], 0.6, 0.15, { bg: '#f7c6d9', fg: '#5a1a33', font: 'bold 44px VT323, monospace' });
  // LA ABUELA: six barrels, a drum of rounds and a crocheted doily over it, on a swivel
  const abuela = new THREE.Group(); abuela.position.set(MINIGUN.x, Yc + 1.05, MINIGUN.z); scene.add(abuela);
  const gun = [paint(new THREE.BoxGeometry(0.34, 0.3, 0.7).translate(0, 0, 0.05), [0.2, 0.3, 0.22]), paint(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 10).rotateX(Math.PI / 2).translate(0, 0, -0.75), [0.15, 0.15, 0.16])];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; gun.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.08, Math.sin(a) * 0.08, -0.8), [0.22, 0.22, 0.24])); }
  gun.push(paint(new THREE.BoxGeometry(0.3, 0.26, 0.3).translate(0.32, -0.05, 0.05), [0.28, 0.32, 0.2]), paint(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 12).translate(0.32, 0.1, 0.05), [0.98, 0.88, 0.92]));
  for (const s of [-1, 1]) gun.push(paint(new THREE.BoxGeometry(0.05, 0.05, 0.3).translate(s * 0.2, 0, 0.45), STEEL));
  const abuelaGun = new THREE.Mesh(mergeGeometries(gun), mat); abuela.add(abuelaGun);
  nameplate.position.set(0, 0.17, 0.25); nameplate.rotation.x = -0.6; nameplate.rotation.y = Math.PI; abuela.add(nameplate);
  abuela.rotation.y = Math.PI - MINIGUN.a; // facing down the canyon
  const passage = buildPassage(), bunker = buildBunker();
  scene.add(passage, bunker);
  // the lake behind the dam: a curve of water hugging its back, out to the far hills
  const ring = new THREE.RingGeometry(DAM.rf + DAM.road - 0.3, DAM.rf + 70, lowEnd ? 24 : 48, 1, Math.PI / 2 - 0.95, 1.9).rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(ring, new THREE.MeshLambertMaterial({ color: 0x2f7d8a, emissive: 0x0b2c33 }));
  lake.position.set(DAM.cx, Yc - 1, DAM.cz); scene.add(lake);
  const flood = buildFlood(scene, lowEnd);
  // what the match has open, and the flood's clock
  let seen = '';
  function set(since) {
    const now = `${SECRET.crack}${SECRET.bunker}${SECRET.key}${SECRET.flood > 0}`;
    if (now !== seen) {
      seen = now;
      slab.visible = !SECRET.crack; rubble.visible = SECRET.crack;
      bunkerDoor.visible = !SECRET.bunker; key.visible = !SECRET.key; gateDoor.visible = !SECRET.key;
      lever.rotation.x = SECRET.flood ? -0.55 : 0.55;
    }
    const drained = SECRET.flood ? Math.min(1, Math.max(0, since - FLOOD.delay) / 9) : 0;
    lake.position.y = Yc - 1 - 4.5 * drained; // the reservoir goes down as it empties into the canyon
    flood.set(SECRET.flood ? since : -1);
  }
  // deep in the passage or the bunker the world outside is put away: the rock it runs through is drawn as solid faces
  // that would cut across the tunnel
  const pv = VOIDS[0], total = pv.segs.reduce((a, s) => a + s.len, 0);
  function deep(c) {
    if (c.x > 39.4 && c.x < 56 && c.z > 3 && c.z < 10 && c.y < 3.4) return true; // in the bunker, a step past its door
    let best = null, run = 0;
    for (const s of pv.segs) {
      const u = Math.max(0, Math.min(s.len, (c.x - s.ax) * s.tx + (c.z - s.az) * s.tz)), d = Math.hypot(c.x - (s.ax + s.tx * u), c.z - (s.az + s.tz * u));
      if (!best || d < best.d) best = { d, at: run + u, y: s.ay + (s.by - s.ay) * u / s.len };
      run += s.len;
    }
    return best.d < s0(pv) && c.y < best.y + 3.4 && best.at > 6 && best.at < total - 7;
  }
  const s0 = (v) => v.segs[0].hw + 0.5;
  return { set, deep, abuela, abuelaGun, flood, lake, passage, bunker };
}

// ---- the flood: a sheet of water down the canyon behind a white wall at its front. Level with the water line (the
// same height the server drowns you under), dropping back to the creek when it has passed.
function buildFlood(scene, lowEnd) {
  const dz = lowEnd ? 2 : 1, z0 = -78, rows = Math.ceil((80 - z0) / dz) + 1, pos = new Float32Array(rows * 2 * 3), idx = [];
  for (let i = 0; i < rows; i++) {
    const z = z0 + i * dz, [xa, xb] = canyonSpanX(Math.min(75.9, Math.max(-75.9, z)));
    pos.set([xa - 3, -50, z, xb + 3, -50, z], i * 6);
    if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, (i - 1) * 2 + 1, i * 2, i * 2 + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const sheet = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x3f93a3, emissive: 0x0d343b, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
  sheet.frustumCulled = false; sheet.visible = false; scene.add(sheet);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 16, 1), new THREE.MeshBasicMaterial({ color: 0xeefcff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  wall.visible = false; scene.add(wall);
  const t0 = performance.now();
  function set(since) {
    if (since < FLOOD.delay) { sheet.visible = wall.visible = false; return; }
    const front = floodFront(since), passed = Math.max(0, since - FLOOD.delay - (80 - FLOOD.z0) / FLOOD.speed - 2.5), ebb = Math.min(1, passed / 5);
    if (ebb >= 1) { sheet.visible = wall.visible = false; return; }
    const tt = (performance.now() - t0) / 1000;
    for (let i = 0; i < rows; i++) {
      const z = pos[i * 6 + 2], behind = front - z;
      let y = behind < 0 ? -50 : floodLevel(z) * (1 - ebb) + (creekWaterY(z) - 0.6) * ebb;
      if (behind >= 0 && behind < 12) y += 0.5 * (1 - behind / 12) * Math.sin(tt * 6 + z) + 0.3 * (1 - behind / 12); // a hump of water behind the front
      pos[i * 6 + 1] = pos[i * 6 + 4] = y;
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
    sheet.visible = true;
    const [xa, xb] = canyonSpanX(Math.min(75.9, Math.max(-75.9, front))), h = floodLevel(front) - terrain((xa + xb) / 2, front) + 1.6;
    wall.visible = front < 80 && ebb === 0;
    wall.scale.set(xb - xa + 6, Math.max(0.5, h), 1); wall.position.set((xa + xb) / 2, floodLevel(front) + 0.8 - h / 2, front);
  }
  return { set, sheet, wall };
}
