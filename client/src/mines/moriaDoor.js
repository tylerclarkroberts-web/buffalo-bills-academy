// The Doors of Durin, as carved into a Shaft 7 tunnel wall (a parody: the hammer is a pickaxe, the small print is a
// lie). Built from the placement in moria.js. Two layers: the dark stone leaves, and the moonlit lines on top, which
// breathe until somebody says the word and then flare and swing open onto a stair going down.
import * as THREE from 'three';
import { doorReveal } from './moria.js';

const W = 1.7, H = 2.4, TEX_W = 176, TEX_H = 248;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function seeded(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

/** The slab: blue-black stone, chisel speckle, the seam down the middle. */
function stoneTexture() {
  const r = seeded(91);
  return canvasTex(TEX_W, TEX_H, (g, w, h) => {
    g.fillStyle = '#0b1016'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 10 + Math.floor(r() * 26); g.fillStyle = 'rgb(' + v + ',' + (v + 4) + ',' + (v + 10) + ')'; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 2), 1); }
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, Math.floor(r() * h), w, 1); }
    g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(w / 2 - 1, 0, 2, h); // where the two leaves meet
  });
}

/** Faux-elvish: stems, bows and little curls above, close enough to Tengwar at three metres in the dark. */
function glyph(g, x, y, s, r) {
  g.beginPath();
  const tall = r() < 0.35, down = r() < 0.3;
  g.moveTo(x, y - (tall ? s * 1.3 : s * 0.5)); g.lineTo(x, y + (down ? s * 1.1 : s * 0.5));
  const bows = r() < 0.5 ? 1 : 2;
  for (let b = 0; b < bows; b++) { const bx = x + b * s * 0.55; g.moveTo(bx, y - s * 0.45); g.quadraticCurveTo(bx + s * 0.75, y - s * 0.45, bx + s * 0.55, y + s * 0.05); g.quadraticCurveTo(bx + s * 0.4, y + s * 0.5, bx, y + s * 0.42); }
  if (r() < 0.55) { g.moveTo(x + s * 0.1, y - s * 1.05); g.arc(x + s * 0.2, y - s * 1.05, s * 0.18, Math.PI, 0); }
  if (r() < 0.25) { g.moveTo(x + s * 0.6, y - s * 1.2); g.lineTo(x + s * 0.62, y - s * 1.1); }
  g.stroke();
}

/** The lines that glow: arch, pillars, the two trees, the crown and its seven stars, a pickaxe on an anvil, the star. */
function runeTexture() {
  const r = seeded(7);
  return canvasTex(TEX_W, TEX_H, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2, archY = 88, archR = 64, pillarL = cx - archR, pillarR = cx + archR, base = h - 14;
    const ink = (width, alpha, draw) => { g.save(); g.strokeStyle = 'rgba(255,255,255,' + alpha + ')'; g.fillStyle = 'rgba(255,255,255,' + alpha + ')'; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; draw(); g.restore(); };
    const art = (k) => {
      // the arch: two bands with the inscription running between them
      g.beginPath(); g.arc(cx, archY, archR + 12, Math.PI, 0); g.stroke();
      g.beginPath(); g.arc(cx, archY, archR, Math.PI, 0); g.stroke();
      // pillars and their capitals
      for (const px of [pillarL, pillarR]) {
        g.beginPath(); g.moveTo(px - 6, archY + 4); g.lineTo(px - 6, base); g.moveTo(px + 6, archY + 4); g.lineTo(px + 6, base); g.stroke();
        g.beginPath(); g.rect(px - 10, archY - 2, 20, 6); g.rect(px - 10, base - 6, 20, 6); g.stroke();
        g.beginPath(); g.moveTo(px - 3, archY + 14); g.lineTo(px - 3, base - 10); g.moveTo(px + 3, archY + 14); g.lineTo(px + 3, base - 10); g.stroke();
      }
      g.beginPath(); g.moveTo(pillarL + 12, base); g.lineTo(pillarR - 12, base); g.stroke();
      // the trees: trunks climbing the pillars, crowns curling in over the door
      for (const side of [-1, 1]) {
        const px = cx + side * archR;
        g.beginPath(); g.moveTo(px - side * 9, base - 2);
        g.bezierCurveTo(px - side * 18, base - 50, px + side * 4, base - 90, px - side * 12, archY + 30);
        g.bezierCurveTo(px - side * 22, archY + 10, px - side * 40, archY + 22, px - side * 38, archY + 44);
        g.stroke();
        for (let b = 0; b < 4; b++) { // branches that curl into little scrolls
          const by = archY + 30 + b * 22, bx = px - side * (14 + b * 3);
          g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx - side * 20, by - 14, bx - side * 30, by - 2);
          g.arc(bx - side * 26, by - 2, 4, side > 0 ? 0 : Math.PI, side > 0 ? Math.PI * 1.6 : -Math.PI * 0.6, side < 0); g.stroke();
          for (let l = 0; l < 3; l++) { const lx = bx - side * (8 + l * 8), ly = by - 6 - l * 2; g.beginPath(); g.ellipse(lx, ly, 3.2, 1.4, side * 0.6, 0, Math.PI * 2); g.stroke(); }
        }
      }
      // the crown, and seven stars over it
      const cy = archY - 22;
      g.beginPath(); g.moveTo(cx - 14, cy + 8); g.lineTo(cx - 14, cy - 4); g.lineTo(cx - 7, cy + 2); g.lineTo(cx, cy - 8); g.lineTo(cx + 7, cy + 2); g.lineTo(cx + 14, cy - 4); g.lineTo(cx + 14, cy + 8); g.closePath(); g.stroke();
      for (let s = 0; s < 7; s++) { const a = Math.PI + (s + 0.5) / 7 * Math.PI, sx = cx + Math.cos(a) * 34, sy = cy + 4 + Math.sin(a) * 30; g.beginPath(); g.moveTo(sx - 3, sy); g.lineTo(sx + 3, sy); g.moveTo(sx, sy - 3); g.lineTo(sx, sy + 3); g.stroke(); }
      // a pickaxe over an anvil, because this is a mine
      const ay = archY + 18;
      g.beginPath(); g.moveTo(cx - 13, ay + 10); g.lineTo(cx + 13, ay + 10); g.lineTo(cx + 9, ay + 15); g.lineTo(cx + 5, ay + 15); g.lineTo(cx + 5, ay + 20); g.lineTo(cx - 5, ay + 20); g.lineTo(cx - 5, ay + 15); g.lineTo(cx - 9, ay + 15); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(cx - 2, ay + 8); g.lineTo(cx + 8, ay - 12); g.moveTo(cx - 6, ay - 10); g.quadraticCurveTo(cx + 6, ay - 18, cx + 16, ay - 6); g.stroke();
      // the star of the House of Fëanor, now the Employee of the Month
      const sy = archY + 72;
      g.beginPath(); for (let p = 0; p < 16; p++) { const a = p / 16 * Math.PI * 2, rr = p % 2 ? 4 : (p % 4 ? 9 : 15); g.lineTo(cx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } g.closePath(); g.stroke();
      if (k) for (let p = 0; p < 8; p++) { const a = p / 8 * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 18, sy + Math.sin(a) * 18); g.lineTo(cx + Math.cos(a) * 24, sy + Math.sin(a) * 24); g.stroke(); }
    };
    ink(5, 0.16, () => art(false)); // the glow around each line
    ink(1.6, 1, () => art(true));
    // the inscription, round the arch
    ink(1.2, 1, () => {
      const rr = seeded(3);
      for (let i = 0; i < 30; i++) {
        const a = Math.PI + 0.12 + (i / 29) * (Math.PI - 0.24), gx = cx + Math.cos(a) * (archR + 6), gy = archY + Math.sin(a) * (archR + 6);
        g.save(); g.translate(gx, gy); g.rotate(a + Math.PI / 2); glyph(g, -2, 0, 3.4, rr); g.restore();
      }
    });
    // and the small print at the foot, which nobody reads until it is too late
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = 'bold 7px monospace'; g.textAlign = 'center';
    g.fillText('NO GOBLINS PAST THIS POINT', cx, base + 10);
    void r;
  });
}

/**
 * The door for a placement { x, y, dx, dy } (tile, into the rock). Its group sits on the wall face with +z toward the
 * tunnel, like the mine's other wall pieces, so the scene's entrance checks work on it unchanged.
 */
export function buildMoriaDoor(at, { tile = 2.2, wallH = 2.6, wallMat } = {}) {
  const group = new THREE.Group(); group.name = 'moria-door';
  const rotation = Math.atan2(-at.dx, -at.dy);
  group.position.set((at.x + at.dx / 2) * tile, 0, (at.y + at.dy / 2) * tile); group.rotation.y = rotation;
  const normal = new THREE.Vector2(Math.sin(rotation), Math.cos(rotation));
  const stone = stoneTexture(), runes = runeTexture();
  const rock = wallMat || new THREE.MeshLambertMaterial({ color: '#1b1f18' });
  // The wall around the opening (the scene drops this face's plain rock plane).
  const side = (tile - W) / 2;
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(side, wallH), rock); m.position.set(s * (W / 2 + side / 2), wallH / 2, 0); group.add(m); }
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH - H), rock); m.position.set(0, H + (wallH - H) / 2, 0); group.add(m); }
  // A carved stone frame standing proud of the wall: jambs, a lintel, a step.
  const frameMat = new THREE.MeshLambertMaterial({ color: '#5d6670', map: wallMat?.map || null, flatShading: true });
  const frame = [];
  const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat); m.position.set(x, y, z); group.add(m); frame.push(m); return m; };
  for (const s of [-1, 1]) { box(0.16, H + 0.06, 0.16, s * (W / 2 + 0.06), (H + 0.06) / 2, 0.06); box(0.24, 0.12, 0.2, s * (W / 2 + 0.06), H + 0.06, 0.07); }
  box(W + 0.4, 0.1, 0.22, 0, H + 0.14, 0.06);
  box(W + 0.3, 0.06, 0.34, 0, 0.03, 0.12);
  // Behind the leaves: a dark passage with steps going down, and a cold light somewhere at the bottom.
  const depth = 1.6, hole = new THREE.Group(); group.add(hole);
  const dark = new THREE.MeshLambertMaterial({ color: '#0a0e14', side: THREE.BackSide });
  const passage = new THREE.Mesh(new THREE.BoxGeometry(W, H, depth), dark); passage.position.set(0, H / 2, -depth / 2 - 0.01); hole.add(passage);
  const stepMat = new THREE.MeshLambertMaterial({ color: '#4a5866' });
  for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.12, 0.34), stepMat); st.position.set(0, -0.06 - i * 0.14 + 0.12, -0.25 - i * 0.34); hole.add(st); }
  const deep = new THREE.PointLight('#7ab8ff', 0, 3.2, 1.6); deep.position.set(0, 0.5, -depth + 0.2); hole.add(deep);
  // The two leaves, hinged at the outside edges, each wearing its half of the carving.
  const leaves = [];
  const runeMat = new THREE.MeshBasicMaterial({ map: runes, transparent: true, opacity: 0.55, color: '#9fd4ff', blending: THREE.AdditiveBlending, depthWrite: false });
  const fading = [runeMat];
  const stoneMat = new THREE.MeshLambertMaterial({ map: stone, color: '#9aa6b4', emissive: '#03070c', transparent: true }); fading.push(stoneMat);
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(s * W / 2, 0, 0.02); group.add(hinge);
    const half = (mat, z) => {
      const geo = new THREE.PlaneGeometry(W / 2, H), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, s < 0 ? uv.getX(i) * 0.5 : 0.5 + uv.getX(i) * 0.5);
      const m = new THREE.Mesh(geo, mat); m.position.set(-s * W / 4, H / 2, z); hinge.add(m); return m;
    };
    const slab = half(stoneMat, 0); half(runeMat, 0.004);
    const backMat = new THREE.MeshLambertMaterial({ color: '#141a22', transparent: true }); fading.push(backMat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(W / 2, H, 0.08), backMat); back.position.set(-s * W / 4, H / 2, -0.045); hinge.add(back);
    leaves.push({ hinge, side: s, slab });
  }
  frameMat.transparent = true; fading.push(frameMat);
  for (const m of frame) m.renderOrder = 1;
  const veilMat = rock.clone(); veilMat.transparent = true; veilMat.depthWrite = false;
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(tile, wallH), veilMat); veil.position.set(0, wallH / 2, 0.012); veil.renderOrder = 3; group.add(veil);
  // A hit target covering the whole doorway (the leaves move; this does not).
  const target = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ visible: false })); target.position.set(0, H / 2, 0.03); group.add(target);
  const glow = new THREE.PointLight('#8fcaff', 2.2, 3.6, 2); glow.position.set(0, 1.5, 0.7); group.add(glow);
  return { group, slab: target, normal, leaves, runeMat, glow, deep, at, state: 'closed', open: 0, flare: 0, veil, veilMat, fading, reveal: 0, shown: 0 };
}

/** One frame of the door: the moonlight breathes; a flare fades; an opening door grinds round. */
export function stepMoriaDoor(door, now, dt, reduce = false) {
  if (!door) return;
  door.flare = Math.max(0, door.flare - dt * 0.35);
  const breathe = reduce ? 0 : 0.12 * Math.sin(now / 900) + 0.05 * Math.sin(now / 2300);
  const closed = door.state === 'closed';
  // Closed, the Doors fade with distance; once they have opened they stay as they were.
  const want = closed ? doorReveal(door.dist ?? Infinity) : 1;
  door.reveal = want;
  // ease toward it so a step never pops
  const ease = reduce ? 1 : Math.min(1, dt * 6);
  door.shown += (want - door.shown) * ease;
  if (Math.abs(want - door.shown) < 0.004) door.shown = want;
  const show = closed ? door.shown : 1;
  door.veil.visible = closed && show < 0.999;
  door.veilMat.opacity = 1 - show;
  for (const mat of door.fading) mat.opacity = show;
  door.runeMat.opacity = Math.min(1, 0.55 + breathe + door.flare * 0.6) * show;
  door.runeMat.color.setRGB(0.62 + door.flare * 0.38, 0.83 + door.flare * 0.17, 1);
  door.glow.intensity = (2.2 + breathe * 4 + door.flare * 9) * show;
  const openWant = door.state === 'open' || door.state === 'entered' ? 1 : 0;
  if (door.opening != null) {
    const k = Math.min(1, (now - door.opening) / (reduce ? 300 : 3200));
    door.open = openWant ? (k < 0.08 ? 0 : 1 - (1 - (k - 0.08) / 0.92) ** 2) : 1 - k;
    if (k >= 1) door.opening = null;
  } else door.open = openWant;
  const shudder = door.opening != null && !reduce ? Math.sin(now / 23) * 0.004 : 0;
  for (const l of door.leaves) l.hinge.rotation.y = -l.side * (door.open * 1.75 + shudder); // they swing in, away from you
  door.deep.intensity = door.open * (6 + (reduce ? 0 : 0.8 * Math.sin(now / 400)));
}
