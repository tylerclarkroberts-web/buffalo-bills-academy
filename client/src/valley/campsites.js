// Shaft 13's survey camp. Static workbenches and foundations share the plaza
// mesh. Only the fire, wind cups and occupied plots need updates.
import * as T from 'three';
import { plots } from '../../../server/valley/land.js';
import { originalBook } from '../../../server/valley/catalog.js';
import { Facets } from './facets.js';

const wood = 0x8c4826, oak = 0xc47c3f, iron = 0x364157, steel = 0x7892a2;
const brass = 0xffb13d, cream = 0xffecaa, teal = 0x098685, red = 0xc93327;
const { sin, cos, PI } = Math, sides = [-1, 1], V = T.Vector3;

function firepit(f, x, z) {
  for (let i = 0; i < 9; i++) {
    const a = i * PI * 2 / 9;
    f.oval(x + 0.77 * sin(a), 0.14, z + 0.77 * cos(a), 0.32, 0.26, 0.32, i % 2 ? iron : steel, 6, 3);
  }
  for (const s of sides) {
    f.rod([x - 0.5, 0.12, z - s * 0.44], [x + 0.5, 0.31, z + s * 0.44], 0.16, 0.16, wood);
    f.rod([x + s * 0.76, 0.02, z], [x + s * 0.61, 1.67, z], 0.055, 0.041, iron);
    f.rod([x, 1.57, z], [x + 0.37 * s, 1.21, z], 0.027, 0.027, brass);
  }
  f.rod([x - 0.87, 1.58, z], [x + 0.87, 1.58, z], 0.038, 0.038, iron);
  f.oval(x, 1, z, 0.44, 0.32, 0.44, iron, 10, 5);
  f.rod([x, 1.16, z], [x, 1.24, z], 0.44, 0.45, steel, 10);
  f.rod([x, 1.24, z], [x, 1.25, z], 0.4, 0.4, 0xec6f24, 10);
}

function flames(f, x, z) {
  for (let i = 0; i < 7; i++) {
    const dx = sin(i * 2.4), dz = cos(i * 2.4);
    f.rod([x + dx * 0.29, 0.23, z + dz * 0.29], [x + dx * 0.38, 0.79 - i * 0.047, z + dz * 0.33],
      0.21, 0, i % 2 ? 0xff6b22 : 0xffcc34);
  }
}

function mast(f, x, z) {
  f.rod([x, 0, z], [x, 4.82, z], 0.15, 0.063, iron);
  for (let i = 0; i < 8; i++) f.box(x, 1.04 + 0.23 * i, z, 0.83, 0.16, 0.81, i % 2 ? cream : oak);
  f.box(x, 2.92, z, 1.04, 0.24, 1.05, teal);
  for (let i = 0; i < 4; i++)
    f.rod([x, 3.92 - i * 0.23, z], [x, 4.08 - i * 0.23, z], 0.13, 0.13, brass, 6);
}

function windCups(f, x, y, z) {
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3, dx = x + sin(a) * 0.89, dz = z + cos(a) * 0.89;
    f.rod([x, y, z], [dx, y, dz], 0.05, 0.046, iron);
    f.rod([dx, y, dz], [dx + cos(a) * 0.31, y, dz - sin(a) * 0.31], 0.08, 0.27, red, 8);
  }
  f.oval(x, y, z, 0.14, 0.2, 0.14, brass);
}

export function furnishing(f, kind) {
  switch (kind) {
    case 'stove':
      firepit(f, 0, 0);
      flames(f, 0, 0);
      break;
    case 'station':
      mast(f, 0, 0);
      windCups(f, 0, 4.68, 0);
      break;
    case 'beacon':
      f.rod([0, 0, 0], [0, 4.3, 0], 0.49, 0.21, iron, 6);
      f.rod([0, 4.27, 0], [0, 4.54, 0], 0.42, 0.91, brass, 8);
      f.rod([0, 4.55, 0], [0, 5.55, 0], 0.54, 0.59, 0x7effff, 8);
      f.rod([0, 5.53, 0], [0, 6.04, 0], 0.94, 0.05, red, 8);
      for (const s of sides) f.box(s * 0.59, 5.02, 0, 0.11, 1.09, 0.11, iron);
      for (let j = 0; j < 6; j++) f.box(0, 0.47 + j * 0.48, 0, 0.72, 0.061, 0.69, steel);
      break;
    case 'awning':
      for (const s of sides) {
        for (const j of sides) f.box(s * 1.52, 1.32, j * 1.19, 0.12, 2.64, 0.12, wood);
        for (let i = -2; i <= 2; i++) {
          f.box(s * 0.86, 2.93, i * 0.67, 1.93, 0.08, 0.67, i % 2 ? cream : teal, -s * 0.45);
          f.box(s * 1.72, 2.39, i * 0.67, 0.08, 0.31, 0.67, i % 2 ? cream : teal);
        }
      }
      break;
    case 'hammock':
      for (const s of sides) {
        f.rod([s * 1.87, 0, 0], [s * 2.12, 2.1, 0], 0.15, 0.11, wood);
        for (const k of sides) f.rod([s * 2.09, 1.82, 0], [s * 1.53, 1.18, k * 0.51], 0.04, 0.04, cream);
      }
      for (let j = -3; j < 4; j++) {
        const x = j * 0.44;
        f.box(x, 0.61 + x * x * 0.25, 0, 0.56, 0.11, 1.06, j % 2 ? red : cream, x * 0.45);
      }
      f.oval(1.11, 1.07, 0, 0.32, 0.18, 0.41, brass);
      break;
    case 'path':
      for (let j = -2; j <= 2; j++) f.box(0, 0.026, j * 0.37, 1.46, 0.076, 0.31, j % 2 ? oak : wood);
      break;
  }
}

// A specimen lamp, open field book and resin jars beside the weather mast.
function research(f) {
  for (const s of sides) {
    for (const k of sides) f.box(12 + s * 1.91, 0.58, 11 + k * 0.66, 0.15, 1.16, 0.15, wood);
    f.box(13, 1.25, 11 + s * 0.33, 0.84, 0.08, 0.57, cream);
    for (let i = 0; i < 4; i++) f.box(13, 1.3, 11 + s * (0.19 + i * 0.09), 0.56, 0.02, 0.035, iron);
  }
  f.box(12, 1.14, 11, 4.21, 0.18, 1.63, oak);
  for (let i = 0; i < 3; i++) {
    const x = 10.42 + i * 0.61, h = 0.61 + i % 2 * 0.31;
    f.rod([x, 1.24, 11.27], [x, 1.24 + h, 11.27], 0.25, 0.22, [teal, brass, red][i], 8);
    f.rod([x, 1.24 + h, 11.27], [x, 1.34 + h, 11.27], 0.2, 0.2, iron, 8);
  }
  f.rod([13.86, 1.2, 10.42], [13.86, 2.92, 10.42], 0.087, 0.064, iron);
  f.rod([13.86, 2.92, 10.42], [13.16, 2.76, 11], 0.075, 0.071, iron);
  f.rod([13.16, 2.76, 11], [13.16, 2.52, 11], 0.11, 0.41, teal, 8);
  f.oval(13.16, 2.52, 11, 0.29, 0.21, 0.29, cream);
  mast(f, 12, 9.13);
}

function board() {
  const f = new Facets();
  for (const s of sides) {
    f.box(2.32 * s, 1.49, 0, 0.19, 3, 0.21, wood);
    f.box(2.32 * s, 3, 0, 0.24, 0.17, 0.26, brass);
    f.box(0, 1.91 + 0.69 * s, 0, 5.08, 0.19, 0.45, oak);
    f.box(s * 1.56, 1.09, -0.28, 0.12, 0.32, 0.6, iron);
  }
  f.box(0, 1.91, 0, 4.62, 1.31, 0.24, iron);
  f.box(0, 1.32, -0.51, 4.43, 0.14, 0.71, oak);
  return f.geometry();
}

function award() {
  const f = new Facets();
  f.box(0, 0.08, 0, 0.47, 0.16, 0.46, 0x37323a);
  f.rod([0, 0.16, 0], [0, 0.45, 0], 0.14, 0.063, 0xeeeeee);
  f.rod([0, 0.37, 0], [0, 0.88, 0], 0.11, 0.32, 0xffffff, 8);
  for (const s of sides) f.oval(s * 0.27, 0.68, 0, 0.14, 0.17, 0.051, 0xffffff, 5, 3);
  return f.geometry();
}

function paintSign(ctx, i, owner, own) {
  ctx.save();
  ctx.translate((i % 2) * 512, Math.floor(i / 2) * 128);
  const cream = '#fff3c4', gold = '#ffcb54';
  ctx.fillStyle = own ? '#075759' : owner ? '#243140' : '#433430';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = own ? gold : cream;
  ctx.fillRect(8, 8, 112, 112);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#302321';
  ctx.font = '900 102px Georgia, serif';
  ctx.fillText(i + 1, 64, 96);
  ctx.fillStyle = cream;
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText(owner ? owner.name : 'Vacant', 314, 62, 356);
  ctx.fillStyle = own ? gold : '#e7be89';
  ctx.font = 'bold 31px sans-serif';
  ctx.fillText(owner ? (own ? 'YOUR CAMP' : 'TIER ' + owner.tier) + '  /  ' + owner.count + ' SPECIES' : 'SURVEY LOT', 314, 106, 350);
  ctx.restore();
}

// One shared sheet of painted boards, updated only on occupation or collection
// changes. The shelf faces the tent, the address faces the plaza.
function addresses(hub, f, material) {
  const boards = new T.InstancedMesh(board(), material, plots.length);
  const milestones = [1, 5, 12, originalBook.length];
  const cups = new T.InstancedMesh(award(), material, plots.length * 4);
  const canvas = typeof document !== 'undefined' && document.createElement('canvas');
  if (canvas) Object.assign(canvas, { width: 1024, height: 512 });
  const ctx = canvas && canvas.getContext('2d');
  const atlas = ctx && new T.CanvasTexture(canvas);
  if (atlas) atlas.colorSpace = T.SRGBColorSpace;
  const faces = new T.BufferGeometry(), positions = [], uv = [];
  const origins = plots.map(({ x, z }, i) => {
    const eastWest = Math.abs(x) > Math.abs(z);
    const heading = eastWest ? -Math.sign(x) * PI / 2 : z > 0 ? PI : 0;
    const origin = new T.Matrix4().makeRotationY(heading).setPosition(
      eastWest ? x - Math.sign(x) * 15.18 : x + Math.sign(x) * 4.81, 0,
      eastWest ? z - Math.sign(z) * 4.79 : z - Math.sign(z) * 15.18
    );
    boards.setMatrixAt(i, origin);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [1, 1], [0, 1], [0, 0]]) {
      positions.push(...new V((u - 0.5) * 4.41, 1.36 + v * 1.1, 0.135).applyMatrix4(origin).toArray());
      uv.push(((i % 2) + u) / 2, 1 - (Math.floor(i / 2) + 1 - v) / 4);
    }
    // The boundary stakes sit outside the saved layout, even on a full site.
    for (const s of sides) for (const k of sides) {
      const px = x + s * 14.22, pz = z + k * 14.22;
      f.box(px, 0.37, pz, 0.21, 0.81, 0.21, wood);
      f.box(px, 0.76, pz, 0.23, 0.18, 0.23, brass);
      f.box(px - s * 1.72, 0.47, pz, 3.45, 0.14, 0.12, oak);
      f.box(px, 0.47, pz - k * 1.72, 0.12, 0.14, 3.45, oak);
    }
    return origin;
  });
  faces.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  faces.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  faces.computeVertexNormals();
  const signs = new T.Mesh(faces, new T.MeshLambertMaterial({
    map: atlas || null, emissiveMap: atlas || null, emissive: 0x969696, side: T.DoubleSide
  }));
  signs.name = 'Survey lot addresses';
  cups.name = 'Collection cups';
  hub.add(boards, signs, cups);
  const previous = [], owners = new Array(plots.length);
  const offset = new T.Matrix4(), color = new T.Color();
  return (state) => {
    let changed = false;
    owners.fill(null);
    for (const plot of state.plots) owners[plot.slot] = plot;
    for (let i = 0; i < plots.length; i++) {
      const owner = owners[i];
      const own = !!owner && owner.id === state.me;
      const last = previous[i];
      if (last && last.own === own && last.name === owner?.name && last.tier === owner?.tier && last.count === owner?.count && last.complete === owner?.originalComplete) continue;
      previous[i] = { own, name: owner?.name, tier: owner?.tier, count: owner?.count, complete: owner?.originalComplete };
      if (ctx) paintSign(ctx, i, owner, own);
      changed = true;
    }
    if (!changed) return;
    if (atlas) atlas.needsUpdate = true;
    cups.count = 0;
    previous.forEach(({ count, complete }, i) => {
      milestones.forEach((n, j) => {
        if (!(count >= n) || (j === 3 && complete === false)) return;
        offset.makeTranslation((1.5 - j) * 1.01, 1.39, -0.54).premultiply(origins[i]);
        cups.setMatrixAt(cups.count, offset);
        cups.setColorAt(cups.count++, color.setHex([0xdd803f, 0xb5cded, brass, 0x52ffed][j]));
      });
    });
    cups.visible = cups.count > 0;
    if (cups.visible) {
      cups.instanceMatrix.needsUpdate = cups.instanceColor.needsUpdate = true;
      cups.computeBoundingSphere();
    }
  };
}

export function campsites(hub, f, material) {
  const update = addresses(hub, f, material);
  firepit(f, -12, 11);
  research(f);
  for (const s of sides) {
    const z = 11 + s * 2.37;
    f.rod([-13.47, 0.29, z], [-10.53, 0.29, z], 0.31, 0.31, wood, 8);
    f.rod([-10.53, 0.29, z], [-10.5, 0.29, z], 0.23, 0.23, oak, 8);
  }
  const rotor = new Facets(), coals = new Facets();
  windCups(rotor, 0, 0, 0);
  flames(coals, 0, 0);
  const cups = new T.Mesh(rotor.geometry(), material);
  const fire = new T.Mesh(coals.geometry(), new T.MeshBasicMaterial({ vertexColors: true }));
  cups.position.set(12, 4.68, 9.13);
  fire.position.set(-12, 0, 11);
  hub.add(cups, fire);

  // Feathered light pools cost one draw and no extra lights on other meshes.
  const wash = new Facets();
  for (const [x, z, w, d, tint] of [[-12, 11, 3.6, 3.6, 0xff6820], [0, 15.8, 4.8, 3.6, 0x35d9ff]]) {
    const point = i => new V(x + sin(i * PI / 12) * w, 0.052, z + cos(i * PI / 12) * d);
    for (let i = 0; i < 24; i++) wash.tri(new V(x, 0.052, z), point(i), point(i + 1), tint);
  }
  const floor = wash.geometry();
  const colors = floor.getAttribute('color'), rgba = [];
  for (let i = 0; i < colors.count; i++) rgba.push(colors.getX(i), colors.getY(i), colors.getZ(i), i % 3 ? 0 : 1);
  floor.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
  hub.add(new T.Mesh(floor, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.53, blending: T.AdditiveBlending, depthWrite: false,
  })));
  return (s, t) => {
    update(s);
    cups.rotation.y = t * 2.7;
    fire.scale.y = 1 + sin(t * 9) * 0.13 + sin(t * 17) * 0.07;
  };
}
