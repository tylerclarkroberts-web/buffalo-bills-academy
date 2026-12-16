// EL HALO: La Presa's secrets, drawn. The cracked slab on El Paso Alto and the miners' passage behind it, the hatch and
// LA ABUELA on the crest, the gatehouse (the control room), the bunker behind the cave's steel door, the lake, and the
// flood. Where things are and what is open live in server/elhalo/map.js; world.js calls these and game.js moves them.
import * as THREE from 'three';
import valve from './assets/valve.json' with { type: 'json' };
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, SECRET, VOIDS, DAM, CRACK, KEYPAD, KEY_SPOT, GATEHOUSE, LEVER, MINIGUN, FLOOD, floodFront, floodLevel, creekWaterY, canyonSpanX, damPoint, terrain } from '../../../../server/elhalo/map.js';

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
  lines.forEach((t, i) => g.fillText(t, cv.width / 2, cv.height * (i + 0.5) / lines.length, cv.width * .93));
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: !bg, alphaTest: bg ? 0 : 0.3 }));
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
  // Cable trays, service skirting and the engineer's desk.
  const enamel = [.08,.26,.23];
  for (const z of [g.z0 + w, g.z1 - w]) {
    box(g.x0+w,g.x1-w,g.y,g.y+.96,z-.04,z+.04,enamel);
    box(g.x0+w,g.x1-w,g.y+.96,g.y+1,z-.045,z+.045,[.82,.47,.1]);
    for (const h of [2.88,3.02]) box(g.x0+w,g.x1-w,g.y+h,g.y+h+.06,z-.09,z+.09,STEEL);
  }
  box(g.x1-w-.04,g.x1-w,g.y,g.y+.96,g.z0+w,g.z1-w,enamel);
  for (const x of [1.06,2.44]) for (const z of [-86.84,-86.16]) box(x,x+.08,g.y,g.y+.74,z,z+.08,STEEL);
  box(1,2.6,g.y+.74,g.y+.8,-86.9,-86,WOOD);
  box(1.16,1.67,g.y+.8,g.y+.84,-86.64,-86.22,CREAM);
  for (const h of [.8,.94]) {
    box(2.04,2.48,g.y+h,g.y+h+.13,-86.76,-86.22,enamel);
    box(2.18,2.34,g.y+h+.03,g.y+h+.1,-86.22,-86.21,CREAM);
  }
  cyl(1.86,-86.28,.071,.08,g.y+.8,g.y+.97,CREAM);
  cyl(1.86,-86.28,.068,.068,g.y+.97,g.y+.974,[.12,.05,.02]);
  // the bunker's steel door frame and its keypad, set into the cave's back wall
  box(37.8, 38.1, 0.4, 3.45, 5.25, 5.55, CONC); box(37.8, 38.1, 0.4, 3.45, 7.45, 7.75, CONC); box(37.8, 38.1, 3.18, 3.45, 5.25, 7.75, CONC);
  const k = KEYPAD.panel;
  box(k.x - 0.06, k.x + 0.04, k.y - 0.28, k.y + 0.22, k.z - 0.16, k.z + 0.16, STEEL);
  box(k.x - 0.08, k.x - 0.05, k.y + 0.05, k.y + 0.17, k.z - 0.11, k.z + 0.11, [0.2, 0.7, 0.35]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(k.x - 0.08, k.x - 0.05, k.y - 0.22 + i * 0.065, k.y - 0.17 + i * 0.065, k.z - 0.09 + j * 0.065, k.z - 0.04 + j * 0.065, [0.75, 0.72, 0.62]);
}
// Recessed instruments face the player. The work light stays on after sundown.
function switchboard(map) {
  const parts = [], { x, y } = LEVER, z = GATEHOUSE.z0 + GATEHOUSE.wall;
  const panel = (a,b,h,k,d,e,color) => parts.push(boxG(x+a,x+b,y+h,y+k,z+d,z+e,color));
  panel(-.88,.88,2.52,2.62,0,.56,STEEL);
  panel(-.74,.74,2.46,2.52,.28,.49,[2.4,1.8,.92]);
  for (const [i,offset] of [-.35,0,.35].entries()) {
    for (const [r,d,color] of [[.156,.14,STEEL],[.13,.164,CREAM]]) {
      parts.push(paint(new THREE.CylinderGeometry(r,r,.04,16).rotateX(Math.PI/2).translate(x+offset,y+1.99,z+d),color));
    }
    parts.push(paint(new THREE.BoxGeometry(.015,.113,.01).translate(0,.038,0)
      .rotateZ(.85-i*.71).translate(x+offset,y+1.99,z+.19),[.58,.03,.01]));
    panel(offset-.054,offset+.054,1.68,1.73,.12,.16,i === 2 ? [2,.34,.04] : [1.1,2,.63]);
  }
  for (const side of [-.48,.48]) {
    panel(side-.15,side+.15,.22,1.38,.4,.425,[.12,.18,.18]);
    for (let h = .38; h < 1.23; h += .1) panel(side-.124,side+.124,h,h+.035,.425,.45,STEEL);
  }
  // Ribbed rubber mat and a service pipe along the far wall.
  for (let i = 0; i < 14; i++) panel(-.91,.91,.006,.024,.39+i*.09,.474+i*.09,[.12,.14,.15]);
  riser(parts,2.54,y+1.4,-84.3,-Math.PI/2);
  parts.push(paint(new THREE.CylinderGeometry(.086,.086,.8,10).translate(2.54,y+3.2,-84.3),[.12,.32,.29]));
  return interior(parts, [
    { p: new THREE.Vector3(x,y+2.36,z+.75), r: 3.6, k: 2.5, tint: [1,.82,.5] },
    { p: new THREE.Vector3(1.6,y+2,-85), r: 4.4, k: 1.25, tint: COOL },
  ], map);
}

// ---- the carved insides: one unlit mesh each, lantern-lit by vertex colour (the sun does not reach in there)
// Bake lamp colour and falloff once, including on phones. Project the canyon's
// cracked stone across neighbouring pieces so seams don't restart the grain.
function interior(pieces, lights, map, contact) {
  const g = mergeGeometries(pieces), { position: p, normal: n, color: c } = g.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const v = new THREE.Vector3(), normal = new THREE.Vector3(), delta = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    normal.fromBufferAttribute(n, i);
    const flat = Math.abs(normal.y) > .7;
    if (c.getX(i) > 1) continue; // luminous glass takes a single texel
    if (flat) uv.setXY(i, v.x * .24 + v.z * .08, v.z * .24 - v.x * .08);
    else uv.setXY(i, (Math.abs(normal.z) > Math.abs(normal.x) ? v.x : v.z) * .31, v.y * .31);
    let red = .048, green = .061, blue = .086;
    for (const lamp of lights) {
      delta.subVectors(lamp.p, v);
      const d = delta.length();
      if (d >= lamp.r) continue;
      const k = lamp.k * (1 - d / lamp.r) ** 2 * (.28 + .72 * Math.max(0, normal.dot(delta) / (d || 1)));
      red += k * lamp.tint[0]; green += k * lamp.tint[1]; blue += k * lamp.tint[2];
    }
    const shade = contact ? contact(v) : 1;
    c.setXYZ(i, c.getX(i) * red * shade, c.getY(i) * green * shade, c.getZ(i) * blue * shade);
  }
  g.setAttribute('uv', uv);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, map, fog: false }));
}
const AMBER = [1, .54, .21], COOL = [.57, .84, 1];
function riser(pieces, x, y, z, yaw) {
  const colors = { iron: [.12,.32,.29], brass: [.86,.52,.16], red: [.92,.075,.028], rust: [.43,.17,.08] };
  for (const [name, [vertices, indices]] of Object.entries(valve)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    const faces = g.toNonIndexed().scale(.001,.001,.001).rotateY(yaw).translate(x,y,z);
    faces.computeVertexNormals();
    pieces.push(paint(faces, colors[name]));
  }
}
// a box laid along a sloping stretch: u across, v along (from 0 at its start), y up from the floor line
function along(s, u0, u1, v0, v1, y0, y1, col, segs = 1, flat = false) {
  const len = v1 - v0, pitch = flat ? 0 : Math.atan2(s.by - s.ay, s.len);
  const g = paint(new THREE.BoxGeometry(u1 - u0, y1 - y0, len, Math.ceil(u1 - u0), Math.ceil(y1 - y0), segs).translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2), col);
  // Keep uprights plumb and the ends square at changes of grade.
  const slope = new THREE.Matrix4().set(1,0,0,0, 0,1,Math.sin(pitch),0, 0,0,Math.cos(pitch),0, 0,0,0,1);
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(s.tx, s.tz)).multiply(slope);
  return g.applyMatrix4(m).translate(s.ax, s.ay, s.az);
}
export function buildPassage(map) {
  const random = rng(1962);
  const pieces = [], lights = [], v = VOIDS[0];
  v.segs.forEach((s0, i) => {
    let s = s0;
    if (i === 0) { const cut = Math.max(0, (-36.1 - s.ax) / s.tx); s = { ...s, ax: s.ax + s.tx * cut, az: s.az + s.tz * cut, len: s.len - cut }; } // from the rock face in
    const L = Math.hypot(s.len, s.by - s.ay), hw = s.hw, open = !s.ceil, H = open ? DAM.crest - s.ay + 0.2 : s.ceil, segs = Math.max(1, Math.ceil(L / .55));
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
    if (!open) {
      // Scree gathers against the sill timbers, away from the walking line.
      const pitch = Math.atan2(s.by - s.ay, s.len);
      for (let t = .3; t < L; t += .28 + random() * .8) {
        const side = random() < .5 ? -1 : 1, radius = .05 + random() * .15;
        const stone = new THREE.IcosahedronGeometry(radius).scale(1,.66,1.3).rotateY(random() * 6);
        stone.translate(side * (hw - random() * .27), .01, t).rotateX(-pitch).rotateY(Math.atan2(s.tx,s.tz)).translate(s.ax,s.ay,s.az);
        pieces.push(paint(stone, random() < .5 ? ROCKD : SAND));
      }
      for (const u of [-.46,.46]) pieces.push(along(s,u-.034,u+.034,0,L,0,.045,STEEL,segs));
      for (let t = .22; t < L; t += .83 + random() * .18)
        pieces.push(along(s,-.68,.68,t,t+.14,-.03,.022,WOOD));
    }
    if (!open) for (let t = 1.5; t < L - 0.5; t += 3) { // mine timbers, and a lantern on every third
      for (const sd of [-1, 1]) pieces.push(along(s, sd * hw - 0.12, sd * hw + 0.12, t - 0.12, t + 0.12, 0, H, WOOD));
      pieces.push(along(s, -hw, hw, t - 0.12, t + 0.12, H - 0.25, H, WOOD));
      if (Math.round(t / 3) % 3 === 1) {
        const f = t / L, p = new THREE.Vector3(s.ax + s.tx * s.len * f, s.ay + (s.by - s.ay) * f + H - 0.55, s.az + s.tz * s.len * f);
        pieces.push(paint(new THREE.BoxGeometry(0.18, 0.26, 0.18).translate(p.x, p.y, p.z), [1.6, 1.15, 0.5]));
        pieces.push(boxG(p.x-.02,p.x+.02,p.y+.13,p.y+.36,p.z-.02,p.z+.02,STEEL));
        for (const y of [-.15,.13]) pieces.push(boxG(p.x-.13,p.x+.13,p.y+y,p.y+y+.035,p.z-.13,p.z+.13,STEEL));
        lights.push({ p, r: 6.7, k: 2.3, tint: AMBER });
      }
    }
  });
  const top = VOIDS[0].segs.at(-1); lights.push({ p: new THREE.Vector3(top.bx, DAM.crest + 1, top.bz), r: 11, k: 1.8, tint: COOL }); // daylight down the hatch
  return interior(pieces, lights, map);
}
export function buildBunker(map) {
  const pieces = [], lights = [], f = 0.58, lo = -1.4, ceil = 1.4;
  const room = { x0: 46.6, x1: 54.4, z0: 3.6, z1: 9.4 };
  // corridor and stair down (along the bunker chain's first stretches), then the room
  const [c1, c2] = VOIDS[1].segs;
  for (const s of [c1, c2]) {
    const L = Math.hypot(s.len, s.by - s.ay), segs = Math.ceil(L / .45);
    pieces.push(along(s, -1.0, 1.0, s === c1 ? 1.3 : -0.4, L + 0.4, -0.3, 0, [0.42, 0.42, 0.4], segs));
    for (const sd of [-1, 1]) pieces.push(along(s, sd < 0 ? -1.2 : 0.8, sd < 0 ? -0.8 : 1.2, s === c1 ? 1.3 : -0.4, L + 0.4, -0.3, 2.9, CONC, segs));
    pieces.push(along(s, -1.2, 1.2, s === c1 ? 1.3 : -0.4, L + 0.4, 2.5, 2.8, CONC, segs));
    for (const side of [-1, 1]) {
      const u = side * .77;
      pieces.push(along(s,u-.04,u+.04,s === c1 ? 1.3 : 0,L,.83,1.01,[.85,.37,.04],segs));
      pieces.push(along(s,u-.045,u+.045,s === c1 ? 1.3 : 0,L,.1,.8,[.07,.23,.24],segs));
    }
    if (s === c2) for (let i = 0; i < 12; i++) {
      const y = (s.by - s.ay) * i / 12;
      pieces.push(along(s,-.8,.8,i*.3,(i+1)*.3,y-.22,y,CONC,1,true));
      pieces.push(along(s,-.78,.78,i*.3+.26,(i+1)*.3,y,y+.01,STEEL,1,true));
    }
  }
  const W = (x0, x1, y0, y1, z0, z1, c = CONC) => pieces.push(paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, Math.ceil((x1 - x0) * 3), Math.ceil((y1 - y0) * 3), Math.ceil((z1 - z0) * 3)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c));
  W(room.x0, room.x1, lo - 0.3, lo, room.z0, room.z1, [0.46, 0.46, 0.43]); // floor
  W(room.x0, room.x1, ceil, ceil + 0.3, room.z0, room.z1); // ceiling
  W(room.x0, room.x1, lo, ceil, room.z0 - 0.3, room.z0); W(room.x0, room.x1, lo, ceil, room.z1, room.z1 + 0.3);
  W(room.x1, room.x1 + 0.3, lo, ceil, room.z0, room.z1);
  W(room.x0 - 0.3, room.x0, lo, ceil, room.z0, 5.7); W(room.x0 - 0.3, room.x0, lo, ceil, 7.3, room.z1);
  // Two-tone wainscot, expansion joints and the water supply behind the cot.
  const teal = [.08,.29,.27], ochre = [.91,.46,.06];
  for (const [bottom, top, color] of [[lo,-.46,teal],[-.46,-.39,ochre]]) {
    for (const z of [3.61,9.39]) W(46.6,54.4,bottom,top,z-.015,z+.015,color);
    W(54.36,54.4,bottom,top,3.6,9.4,color);
    for (const [a,b] of [[3.6,5.7],[7.3,9.4]]) W(46.6,46.64,bottom,top,a,b,color);
  }
  for (const z of [3.64,9.36]) for (let x = 47; x < 54; x += 1.6)
    W(x,x+.07,lo,ceil,z-.038,z+.038,STEEL);
  riser(pieces,49.4,0,3.8,0);
  riser(pieces,54.2,0,8.5,-Math.PI/2);
  for (const z of [4,8.9]) {
    pieces.push(paint(new THREE.CylinderGeometry(.085,.085,7.8,10).rotateZ(Math.PI/2).translate(50.5,1.1,z),teal));
    for (let x = 47; x < 54; x += 1.6) W(x,x+.075,.99,ceil,z-.1,z+.1,STEEL);
  }
  for (const y of [lo+.15,lo+1.25]) W(48,52,y,y+.1,9.05,9.4,WOOD);
  for (const x of [48,50,51.9]) W(x,x+.09,lo,.12,9.22,9.34,STEEL);
  for (const [x,z,y] of [[47.3,4.3,lo],[48,4.2,lo],[47.4,5,lo],[47.35,4.4,lo+.6]]) {
    W(x-.32,x+.32,y,y+.6,z-.32,z+.32,[.55,.31,.12]);
    for (const u of [-.23,.23]) W(x+u-.03,x+u+.03,y,y+.61,z-.33,z+.33,STEEL);
  }
  for (const x of [52.26,54.06]) for (const z of [3.75,4.38]) W(x,x+.065,lo,-.84,z,z+.065,STEEL);
  W(52.2,54.2,-1.08,-1,3.7,4.5,STEEL);
  W(52.2,54.2,-1,-.87,3.7,4.5,[.34,.42,.19]);
  W(53.72,54.13,-.87,-.75,3.8,4.4,CREAM);
  for (const x of [52.4,52.5]) W(x,x+.045,-1.02,-.86,3.69,4.51,ochre);
  // Slotted trench drain below the leaking riser.
  W(49,49.76,lo,lo+.006,4.52,4.83,[.03,.04,.04]);
  for (let x = 49; x < 49.76; x += .07) W(x,x+.032,lo+.006,lo+.012,4.52,4.83,STEEL);
  // Brass key against dark enamel, with its own inspection lamp.
  W(54.32,54.39,-.51,.22,6.19,6.81,ochre);
  W(54.31,54.32,-.47,.18,6.23,6.77,[.045,.07,.08]);
  W(54.24,54.32,-.07,-.04,6.48,6.52,STEEL);
  for (const [x,y,z,tint] of [[40.5,f+2.5,6.5,AMBER],[49,ceil,6.1,COOL],[53.9,ceil,6.5,AMBER]]) {
    W(x-.17,x+.17,y-.12,y,z-.57,z+.57,STEEL);
    W(x-.09,x+.09,y-.17,y-.12,z-.5,z+.5,tint === COOL ? [1.3,2,2.5] : [3,1.7,.54]);
    lights.push({ p: new THREE.Vector3(x,y-.32,z), r: tint === COOL ? 7 : 5, k: 2.4, tint });
  }
  return interior(pieces, lights, map, ({x,y,z}) => {
    if (x < room.x0) return 1;
    const edge = Math.min(54.4-x, z-3.6, 9.4-z, z < 5.7 || z > 7.3 ? x-46.6 : 1);
    const under = Math.min(Math.max(52.2-x,z-4.5), Math.max(x-48.3,z-5.32));
    const distance = y < lo+.01 ? Math.min(edge,under) : Math.min(y-lo,ceil-y);
    const leak = Math.hypot((x-49.4)*1.55, z-4.06);
    const damp = y < lo+.02 ? .48 + .52 * THREE.MathUtils.smoothstep(leak,.45,1.26) : 1;
    return damp * (.36 + .64 * THREE.MathUtils.smoothstep(distance,0,.52));
  });
}

// Shallow standing water. Trace only the two overhead pipes and strip lights
// in the reflected view, so even phones need no second render of the scene.
export function buildLeaks(bunker, random = rng(2701)) {
  const floor = -1.394, fall = Math.sqrt(2 * (1.015 - floor) / 9.81);
  const dropShape = new THREE.SphereGeometry(.018, 6, 4).scale(1, 2.7, 1);
  const glass = new THREE.MeshBasicMaterial({ color: 0xb4e4ef });
  const leaks = [[49.72, 4, 1], [52.65, 8.9, -1]].map(([x,z,side], i) => {
    const drop = new THREE.Mesh(dropShape, glass);
    drop.visible = false;
    const age = { value: 2 };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.85), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { age, impact: { value: new THREE.Vector2(x,z) } },
      vertexShader: `
        varying vec3 point;
        void main() {
          point = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
        }`,
      fragmentShader: `
        uniform float age;
        uniform vec2 impact;
        varying vec3 point;
        float strip(vec2 offset) {
          return 1. - smoothstep(.05,.22,length(max(abs(offset)-vec2(.055,.42),0.)));
        }
        void main() {
          vec2 p = point.xz;
          vec2 q = p - impact;
          vec2 center = vec2(impact.x, impact.y < 6. ? 4.52 : 8.38);
          float edge = length((p-center)*vec2(1.,1.36))
                     + .105*sin(p.x*9.+p.y*5.) + .056*cos(p.y*21.-p.x*7.) + .025*sin(p.x*48.);
          if (edge > 1.) discard;
          float d = length(q);
          float wave = (d - age*.72)*55.;
          float ring = (1.-smoothstep(0.,11.,abs(wave))) * (1.-smoothstep(.1,.9,age));
          vec3 n = normalize(vec3(q.x*.22*ring*cos(wave),1.,q.y*.22*ring*cos(wave)));
          vec3 ray = reflect(normalize(point-cameraPosition),n);
          vec2 slope = ray.xz/max(.05,ray.y);
          vec2 ceiling = p + slope*2.63;
          vec2 pipe = p + slope*2.49;
          float line = min(abs(pipe.y-4.),abs(pipe.y-8.9));
          vec3 col = mix(vec3(.028,.065,.09),vec3(.18,.26,.31),clamp(ray.y,0.,1.));
          col += strip(ceiling-vec2(49.,6.1))*vec3(.77,1.,1.2);
          col += strip(ceiling-vec2(53.9,6.5))*vec3(1.,.62,.26);
          // At grazing angles the ray hits painted skirting before the ceiling.
          float wall = (ray.z < 0. ? point.z-3.62 : 9.38-point.z)/max(.001,abs(ray.z));
          vec3 hit = point + wall*ray;
          if (hit.y < 1.4) {
            col = mix(vec3(.016,.085,.086),vec3(.28,.31,.3),smoothstep(-.49,-.38,hit.y));
            col += vec3(.43,.24,.03)*(1.-smoothstep(.025,.07,abs(hit.y+.425)));
            col *= .25+.75*smoothstep(.025,.09,abs(mod(hit.x-47.+.76,1.6)-.8));
            if (ray.z<0.) {
              col *= .24+.76*smoothstep(.08,.14,abs(hit.x-49.4));
              float wheel = abs(length(hit.xy-vec2(49.4,0.))-.22);
              col += vec3(.52,.035,.015)*(1.-smoothstep(.016,.05,wheel));
            }
          }
          if (abs(pipe.x-50.5)<3.9 && hit.y>1.) col *= .32 + .68*smoothstep(.055,.13,line);
          col += .24 * ring * max(0.,sin(wave));
          gl_FragColor = vec4(col, (.59+.26*ring)*(1.-smoothstep(.93,1.,edge)));
          #include <colorspace_fragment>
        }`,
    }));
    water.rotation.x = -Math.PI/2;
    water.position.set(x, floor, z + side*.52);
    bunker.add(water,drop);
    return { x,z,drop,age,remaining: .35 + i*.87 };
  });
  return (dt, reduced, hit) => {
    for (const leak of leaks) {
      const { x,z,drop,age } = leak;
      age.value = reduced ? 2 : Math.min(2, age.value + dt);
      leak.remaining -= dt;
      if (leak.remaining <= 0) {
        hit(x,z);
        if (!reduced) age.value = 0;
        leak.remaining = fall + .42 + random()*2.9;
      }
      drop.visible = !reduced && leak.remaining < fall;
      if (drop.visible) drop.position.set(x, 1.015 - 4.905*(fall-leak.remaining)**2, z);
    }
  };
}

// ---- the pieces that change: the slab (or its rubble), the bunker's door, the key, the control room's door and lever,
// LA ABUELA (who turns with her gunner), the lake and the flood
export function buildSecrets(scene, { mat, tex, lowEnd = false }) {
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
  const key = new THREE.Mesh(mergeGeometries([paint(new THREE.TorusGeometry(0.07, 0.018, 6, 12), [1, 0.78, 0.25]).translate(0, 0, 0), paint(new THREE.BoxGeometry(0.03, 0.22, 0.03).translate(0, -0.17, 0), [1, 0.78, 0.25]), paint(new THREE.BoxGeometry(0.03, 0.03, 0.07).translate(0, -0.24, 0.04), [1, 0.78, 0.25])]), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  key.position.set(KEY_SPOT.hook.x - 0.08, KEY_SPOT.hook.y - 0.08, KEY_SPOT.hook.z); key.rotation.y = Math.PI / 2; scene.add(key);
  // the control room: a steel door (gone once the key turns up), the lever, and a note from the engineer
  const g = GATEHOUSE, gateDoor = group([boxG(g.x0 - 0.02, g.x0 + 0.08, g.y, g.y + 2.3, g.door.z0, g.door.z1, [0.42, 0.45, 0.4])]);
  const lever = new THREE.Group(); lever.position.set(LEVER.x, g.y + 1.1, g.z0 + g.wall + 0.45); scene.add(lever);
  lever.add(new THREE.Mesh(mergeGeometries([paint(new THREE.BoxGeometry(0.08, 0.75, 0.08).translate(0, 0.37, 0), STEEL), paint(new THREE.BoxGeometry(0.42, 0.12, 0.12).translate(0, 0.78, 0), [0.9, 0.12, 0.1])]), new THREE.MeshBasicMaterial({ vertexColors: true })));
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
  const passage = buildPassage(tex.rock), bunker = buildBunker(tex.concrete);
  const leaks = buildLeaks(bunker);
  scene.add(passage, bunker, switchboard(tex.plaster));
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
      // The sealed interiors cannot be seen from the canyon.
      passage.visible = SECRET.crack;
      bunker.visible = SECRET.bunker;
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
  return { set, deep, leaks, abuela, abuelaGun, flood, lake, passage, bunker };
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
