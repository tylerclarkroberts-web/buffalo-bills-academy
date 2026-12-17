// EL HALO: low-poly characters, all original. The horde (luchadores, mariachis, granjeros and padres, all cartoon
// party-crashers who go off like piñatas), the hero for the title screen and the other players (armoured suit, a
// sombrero-brim crest that reads as a halo, a striped serape cape) and the first-person guns.
// Each body is merged into one vertex-coloured mesh; only legs/arms that swing are separate.
import * as THREE from 'three';
import { rotaryBarrels } from './minigun.js';
import { inlay } from './finishes.js';
import { suspension } from './ride.js';
import { rig } from './cast.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GUN_MESHES, GUN_Q } from './gunMeshes.js';

const BRIGHT = [[0.98, 0.3, 0.6], [0.2, 0.8, 0.8], [1, 0.82, 0.15], [0.62, 0.36, 0.95], [1, 0.5, 0.12], [0.4, 0.88, 0.3], [0.25, 0.5, 1]];

function painted(g, c) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Every part is a box with its edges rounded off and shaded smooth, so bodies, hats and guns catch the light along
// their edges like carved wood and moulded plastic, not like stacked cartons. Slivers too thin to show it stay plain.
const B = (w, h, d, x, y, z, c) => { const m = Math.min(w, h, d); return painted((m < 0.07 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, m * 0.36)).translate(x, y, z), c); };
// Whatever stands on the ground hands its root over here, with the size of its footprint, and the world puts a
// shadow under it (world.js empties this list every frame, so nothing lingers).
export const GROUNDED = [];
const grounded = (root, r, rz = r) => { if (GROUNDED.length < 256) GROUNDED.push({ root, r, rz }); return root; };
const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true });

function limb(geoms, x, y, z, m) { // a pivoting limb: geometry hangs below its pivot
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  pivot.add(new THREE.Mesh(mergeGeometries(geoms), m));
  return pivot;
}

// ---- the horde: cartoon party-crashers, built from rounded blocks like everything else. Each gets swinging legs and arms.
const SKIN = [[0.95, 0.78, 0.62], [0.87, 0.66, 0.5], [0.76, 0.52, 0.36], [0.62, 0.42, 0.28]];
const pickR = (R, a) => a[Math.floor(R() * a.length)];

// A body: hips at 0.95, shoulders at 1.55, head at 1.75. `top` and `legs` colours, extra geometry merged in.
function person(R, { shirt, pants, boots = [0.25, 0.15, 0.1], skin = pickR(R, SKIN), bulk = 1, extra = [], armExtra = [[], []], sleeve = shirt, hand = skin, faceExtra = [] }) {
  const g = [];
  const w = 0.5 * bulk;
  g.push(B(w, 0.4, 0.31 * bulk, 0, 1.39, 0, shirt));                         // chest
  g.push(B(w * 0.88, 0.3, 0.27 * bulk, 0, 1.11, 0, shirt));                  // waist
  g.push(B(0.17, 0.12, 0.17, 0, 1.61, 0, skin.map((v) => v * 0.92)));         // neck
  g.push(B(w * 0.95, 0.18, 0.28 * bulk, 0, 0.96, 0, pants));                 // hips
  g.push(B(0.36, 0.38, 0.36, 0, 1.8, 0, skin));                              // head
  g.push(B(0.06, 0.07, 0.03, -0.08, 1.84, -0.185, [1, 1, 1])); g.push(B(0.06, 0.07, 0.03, 0.08, 1.84, -0.185, [1, 1, 1]));
  g.push(B(0.03, 0.04, 0.02, -0.08, 1.835, -0.2, [0.05, 0.05, 0.05])); g.push(B(0.03, 0.04, 0.02, 0.08, 1.835, -0.2, [0.05, 0.05, 0.05]));
  g.push(B(0.07, 0.08, 0.06, 0, 1.76, -0.2, skin.map((v) => v * 0.9)));       // nose
  g.push(...faceExtra, ...extra);
  const m = mat();
  const root = grounded(new THREE.Group(), 0.44 * bulk); root.add(new THREE.Mesh(mergeGeometries(g), m));
  const legs = [], arms = [];
  for (const sd of [-1, 1]) {
    const l = limb([B(0.19, 0.42, 0.2, 0, -0.2, 0, pants), B(0.16, 0.4, 0.17, 0, -0.56, 0, pants), B(0.19, 0.14, 0.3, 0, -0.81, -0.05, boots)], sd * 0.13, 0.88, 0, m); root.add(l); legs.push(l);
    const a = limb([B(0.16, 0.26, 0.17, 0, -0.1, 0, sleeve), B(0.13, 0.26, 0.14, 0, -0.33, 0, sleeve), B(0.12, 0.13, 0.13, 0, -0.5, 0, hand), ...armExtra[sd > 0 ? 1 : 0]], sd * (w / 2 + 0.08), 1.55, 0, m); root.add(a); arms.push(a);
  }
  return { root, legs, arms, mats: [m] };
}

export function makeLuchador(R) { // masked wrestler: bare chest, tights, a cape, a huge belt
  const mask = pickR(R, BRIGHT); let trim = pickR(R, BRIGHT); if (trim === mask) trim = [1, 1, 1];
  const tights = pickR(R, BRIGHT), skin = pickR(R, SKIN);
  const extra = [
    B(0.38, 0.4, 0.38, 0, 1.8, 0, mask),                                     // the mask over the head
    B(0.05, 0.3, 0.42, 0, 2.0, 0, trim),                                      // crest
    B(0.56, 0.14, 0.34, 0, 1.02, 0, [1, 0.8, 0.2]), B(0.22, 0.18, 0.06, 0, 1.02, -0.18, [1, 0.92, 0.45]), // championship belt
    painted(new THREE.BoxGeometry(0.6, 0.85, 0.04).translate(0, -0.42, 0).rotateX(-0.15).translate(0, 1.58, 0.2), trim), // cape
    B(0.1, 0.12, 0.42, 0, 1.31, 0, skin.map((v) => v * 0.92)),               // chest line
  ];
  const faceExtra = [];
  for (const s of [-1, 1]) {
    faceExtra.push(painted(new THREE.BoxGeometry(0.14, 0.09, 0.03).rotateZ(s * 0.35).translate(s * 0.08, 1.85, -0.2), trim));
    faceExtra.push(painted(new THREE.ConeGeometry(0.05, 0.2, 4).rotateZ(s * 1.2).translate(s * 0.22, 1.9, -0.02), trim));
  }
  const b = person(R, { shirt: skin, pants: tights, boots: [1, 1, 1], skin, bulk: 1.22, extra, faceExtra, sleeve: skin, hand: trim });
  return { ...b, kind: 'luchador' };
}

export function makeMariachi(R) { // charro suit, sombrero, a trumpet that fires notes
  const suit = R() < 0.5 ? [0.1, 0.1, 0.12] : [0.95, 0.93, 0.88], silver = [0.85, 0.86, 0.9], bow = pickR(R, [[0.9, 0.12, 0.2], [0.1, 0.6, 0.55], [1, 0.6, 0.1]]);
  const skin = pickR(R, SKIN), brim = suit[0] > 0.5 ? [0.92, 0.85, 0.6] : [0.12, 0.1, 0.12];
  const extra = [
    painted(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 14).translate(0, 2.0, 0), brim),                 // sombrero brim
    painted(new THREE.CylinderGeometry(0.17, 0.24, 0.36, 10).translate(0, 2.18, 0), brim),
    painted(new THREE.TorusGeometry(0.6, 0.03, 4, 16).rotateX(Math.PI / 2).translate(0, 2.02, 0), silver),
    B(0.2, 0.08, 0.05, 0, 1.56, -0.17, bow),                                                              // bow tie
    B(0.16, 0.04, 0.03, 0, 1.73, -0.2, [0.15, 0.08, 0.05]),                                               // mustache
  ];
  for (let i = 0; i < 4; i++) extra.push(B(0.04, 0.04, 0.03, 0.12, 1.45 - i * 0.12, -0.16, silver));
  const legStud = suit.map((v) => (v > 0.5 ? 0.75 : 0.3));
  const trumpet = [painted(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6).rotateX(Math.PI / 2).translate(0, -0.5, -0.24), [1, 0.8, 0.25]),
    painted(new THREE.ConeGeometry(0.1, 0.16, 8, 1, true).rotateX(-Math.PI / 2).translate(0, -0.5, -0.5), [1, 0.85, 0.3])];
  const b = person(R, { shirt: suit, pants: suit, boots: [0.12, 0.08, 0.06], skin, extra, armExtra: [[], trumpet] });
  b.root.children[0].geometry = mergeGeometries([b.root.children[0].geometry, B(0.02, 0.5, 0.02, -0.19, 0.6, 0, legStud), B(0.02, 0.5, 0.02, 0.19, 0.6, 0, legStud)]);
  return { ...b, kind: 'mariachi' };
}

export function makeGranjero(R) { // farmer: straw hat, checked shirt, overalls, a pitchfork, a grudge about his fence
  const shirt = pickR(R, [[0.85, 0.2, 0.2], [0.2, 0.45, 0.8], [0.95, 0.6, 0.15]]), denim = [0.25, 0.38, 0.62], straw = [0.95, 0.82, 0.45];
  const extra = [
    painted(new THREE.CylinderGeometry(0.5, 0.52, 0.05, 12).translate(0, 2.0, 0), straw),
    painted(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 10).translate(0, 2.12, 0), straw),
    B(0.44, 0.04, 0.44, 0, 2.06, 0, [0.7, 0.2, 0.15]),
    B(0.42, 0.42, 0.33, 0, 1.18, 0, denim),                                   // overall bib
    B(0.06, 0.34, 0.33, -0.15, 1.5, 0, denim), B(0.06, 0.34, 0.33, 0.15, 1.5, 0, denim),
    B(0.18, 0.05, 0.03, 0, 1.72, -0.2, [0.25, 0.15, 0.08]),                  // mustache
  ];
  for (let i = 0; i < 3; i++) extra.push(B(0.52, 0.04, 0.32, 0, 1.3 + i * 0.13, 0, shirt.map((v) => v * 0.7)));
  const fork = [painted(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 5).rotateX(Math.PI / 2).translate(0, -0.5, -0.35), [0.6, 0.42, 0.25])];
  for (const dx of [-0.08, 0, 0.08]) fork.push(B(0.02, 0.02, 0.24, dx, -0.5, -1.28, [0.75, 0.76, 0.8]));
  fork.push(B(0.2, 0.025, 0.025, 0, -0.5, -1.16, [0.75, 0.76, 0.8]));
  const b = person(R, { shirt, pants: denim, boots: [0.35, 0.22, 0.12], bulk: 1.15, extra, armExtra: [[], fork] });
  return { ...b, kind: 'granjero' };
}

export function makePadre(R) { // the padre: festive robe, censer on a chain, and (of course) a little golden halo
  const robe = pickR(R, [[0.5, 0.2, 0.6], [0.15, 0.15, 0.2], [0.75, 0.15, 0.25]]), gold = [1, 0.82, 0.25];
  const extra = [
    B(0.56, 0.95, 0.4, 0, 0.98, 0, robe),                                    // robe to the ankles
    B(0.12, 1.1, 0.03, -0.12, 1.1, -0.21, gold), B(0.12, 1.1, 0.03, 0.12, 1.1, -0.21, gold), // stole
    B(0.16, 0.06, 0.03, 0, 1.62, -0.17, [1, 1, 1]),                          // collar
    painted(new THREE.TorusGeometry(0.2, 0.025, 4, 14).rotateX(Math.PI / 2).translate(0, 2.18, 0), gold),
    B(0.38, 0.06, 0.38, 0, 2.0, 0, [0.35, 0.22, 0.15]),                      // hair ring
  ];
  const censer = [painted(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 3).translate(0, -0.75, -0.06), [0.7, 0.7, 0.7]),
    painted(new THREE.OctahedronGeometry(0.1, 0).translate(0, -1.0, -0.06), gold)];
  const b = person(R, { shirt: robe, pants: robe, boots: [0.15, 0.1, 0.08], extra, armExtra: [censer, []] });
  return { ...b, kind: 'padre' };
}

export const ENEMY_MAKERS = { luchador: makeLuchador, mariachi: makeMariachi, granjero: makeGranjero, padre: makePadre };

// ---- other players (and your lobby preview): the armoured hero in your colours, dressed in the look you picked
export const PLAYER_COLORS = [[0.1, 0.65, 0.65], [0.95, 0.35, 0.55], [1, 0.75, 0.15], [0.55, 0.4, 0.95], [0.4, 0.8, 0.3], [1, 0.5, 0.15], [0.3, 0.55, 1], [0.95, 0.95, 0.95]];
const PONCHO = [[[0.95, 0.35, 0.55], [1, 0.85, 0.2]], [[0.1, 0.68, 0.66], [0.95, 0.95, 0.9]], [[1, 0.65, 0.1], [0.85, 0.15, 0.2]], [[0.12, 0.1, 0.12], [0.9, 0.2, 0.3]], null, [[0.95, 0.9, 0.8], [0.3, 0.2, 0.6]]];
const HAT = [[0.93, 0.8, 0.5], [0.12, 0.1, 0.12], [0.96, 0.95, 0.9], [0.8, 0.15, 0.2], [0.2, 0.55, 0.3], [0.2, 0.35, 0.8]];
const NECK = [[0.85, 0.12, 0.2], [0.2, 0.4, 0.85], [0.12, 0.1, 0.12], [0.55, 0.25, 0.75], [0.25, 0.65, 0.3], [1, 0.55, 0.1]];
const BOOT = [[0.42, 0.25, 0.13], [0.1, 0.09, 0.1], [0.72, 0.62, 0.35], [1, 0.8, 0.22]];
export const LOOK_SWATCH = { poncho: [[0.95, 0.35, 0.55], [0.1, 0.68, 0.66], [1, 0.65, 0.1], [0.12, 0.1, 0.12], [0.62, 0.36, 0.95], [0.95, 0.9, 0.8]], hatColor: HAT, cuelloColor: NECK, botas: BOOT };
// the outfit as merged geometry: poncho over the armour, a sombrero, a mustache on the visor, a bandana or serape
export function outfitGeoms(look, c, drape = false) {
  const [poncho, hat, hatC, stache, neck, neckC] = look; const g = [];
  const hc = HAT[hatC] || HAT[0], trim = hatC === 1 ? [0.85, 0.85, 0.9] : [0.85, 0.15, 0.2];
  // poncho: a wide drape over the shoulders with bands and fringe
  const pc = PONCHO[poncho];
  const bandCols = pc ? [pc[0], pc[1], pc[0], pc[1], pc[0]] : SERAPE.slice(0, 5);
  const fabric = (u, v, side) => {
    const fold = Math.cos(u * Math.PI * 5);
    return [u * (.51 + v * .05), 1.94 - v * .6 - Math.abs(u) * .075 + v * fold * .025,
      side * (.24 + v * .065 + fold * .02 - u * u * .052)];
  };
  if (drape) {
    // Fold each band over the shoulders. Matching edge samples leave no cracks
    // between the checks, and the scalloped edge follows the fringe.
    const positions = [], colors = [];
    function stitch(u, v, side, col) {
      positions.push(...fabric(u, v, side));
      colors.push(...col);
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) for (let i = 0; i < 24; i++) {
        const col = poncho === 5 ? pc[(Math.floor(i / 4) + j + 1) % 2] : bandCols[j];
        for (const [du, dv] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
          stitch(-side * ((i + du) / 12 - 1), (j + dv) / 5, side, col);
        }
      }
    }
    for (let i = 0; i < 24; i++) {
      for (const [du, side] of [[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]]) {
        stitch((i + du) / 12 - 1, 0, side, bandCols[0]);
      }
    }
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    cloth.computeVertexNormals();
    g.push(cloth);
  } else for (let i = 0; i < 5; i++) {
    const y = 1.86 - i * 0.12, w = 0.96 + i * 0.02;
    if (poncho === 5) { for (let k = 0; k < 6; k++) g.push(B(w / 6, 0.12, 0.6, -w / 2 + w / 12 + k * w / 6, y, 0, (k + i) % 2 ? pc[0] : pc[1])); }
    else g.push(B(w, 0.12, 0.58, 0, y, 0, bandCols[i]));
  }
  for (let i = 0; i < 10; i++) for (const side of [-1, 1]) {
    const [x, y, z] = drape ? fabric((i + 1.5) / 6 - 1, 1, side) : [-.45 + i * .1, 1.31, side * .27];
    g.push(B(.03, .1, .03, x, y - .04, z, pc ? pc[1] : SERAPE[i % SERAPE.length]));
  }
  g.push(B(0.2, 0.06, 0.6, 0, 1.94, 0, pc ? pc[1] : [1, 0.85, 0.2])); // neck hole edge
  // sombrero (plus Wave 5 / 10 / 15 milestone crowns & masks)
  if (hat === 0) { // charro: wide brim with a rolled edge, tall crown, trim
    g.push(painted(new THREE.CylinderGeometry(0.62, 0.64, 0.05, 16).translate(0, 2.34, 0), hc));
    g.push(painted(new THREE.TorusGeometry(0.62, 0.04, 4, 18).rotateX(Math.PI / 2).translate(0, 2.38, 0), hc));
    g.push(painted(new THREE.CylinderGeometry(0.16, 0.22, 0.34, 10).translate(0, 2.53, 0), hc));
    g.push(painted(new THREE.TorusGeometry(0.21, 0.025, 4, 12).rotateX(Math.PI / 2).translate(0, 2.4, 0), trim));
  } else if (hat === 1) { // ranchero: medium brim, pinched crown
    g.push(painted(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 14).translate(0, 2.33, 0), hc));
    g.push(B(0.36, 0.22, 0.34, 0, 2.45, 0, hc)); g.push(B(0.06, 0.06, 0.36, 0, 2.56, 0, hc.map((v) => v * 0.8)));
    g.push(B(0.38, 0.04, 0.36, 0, 2.38, 0, trim));
  } else if (hat === 2) { // sombrerón: enormous brim, cone crown, pompoms
    g.push(painted(new THREE.CylinderGeometry(0.86, 0.88, 0.05, 18).translate(0, 2.34, 0), hc));
    g.push(painted(new THREE.ConeGeometry(0.26, 0.5, 10).translate(0, 2.6, 0), hc));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.push(painted(new THREE.SphereGeometry(0.035, 4, 3).translate(Math.cos(a) * 0.86, 2.3, Math.sin(a) * 0.86), BRIGHT[i % BRIGHT.length])); }
  } else if (hat === 4) { // lucha mask crest + angled eye wings (Wave 5 unlock)
    g.push(B(0.46, 0.44, 0.48, 0, 2.09, 0, hc));
    g.push(B(0.06, 0.26, 0.52, 0, 2.32, 0, trim));
    for (const s of [-1, 1]) {
      g.push(painted(new THREE.BoxGeometry(0.16, 0.09, 0.04).rotateZ(s * 0.35).translate(s * 0.11, 2.15, -0.25), trim));
      g.push(painted(new THREE.ConeGeometry(0.05, 0.18, 4).rotateZ(s * 1.1).translate(s * 0.26, 2.24, 0), trim));
    }
  } else if (hat === 5) { // corona de flores de La Doña (Wave 10 unlock)
    g.push(painted(new THREE.TorusGeometry(0.24, 0.055, 5, 14).rotateX(Math.PI / 2).translate(0, 2.32, 0), [0.12, 0.08, 0.06]));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.push(painted(new THREE.DodecahedronGeometry(0.075, 0).translate(Math.cos(a) * 0.26, 2.36 + (i % 2) * 0.03, Math.sin(a) * 0.26), BRIGHT[i % BRIGHT.length]));
    }
  } else if (hat === 6) { // cuernos de El Toro (Wave 15 unlock)
    g.push(B(0.46, 0.09, 0.48, 0, 2.26, 0, [0.85, 0.15, 0.2]));
    g.push(B(0.14, 0.11, 0.06, 0, 2.26, -0.25, [1, 0.82, 0.2]));
    for (const s of [-1, 1]) {
      g.push(painted(new THREE.CylinderGeometry(0.045, 0.065, 0.28, 7).rotateZ(s * -1.3).translate(s * 0.3, 2.28, -0.02), [0.95, 0.9, 0.78]));
      g.push(painted(new THREE.ConeGeometry(0.045, 0.28, 7).rotateZ(s * -0.45).translate(s * 0.44, 2.42, -0.05), [0.95, 0.9, 0.78]));
    }
  } else g.push(B(0.06, 0.18, 0.4, 0, 2.32, 0, c)); // no hat: the helmet ridge shows
  // mustache or calavera visor grin
  const mc = [0.18, 0.1, 0.05], z = -0.245;
  if (stache === 0) { g.push(B(0.22, 0.045, 0.03, 0, 1.97, z, mc)); for (const s of [-1, 1]) g.push(B(0.05, 0.12, 0.03, s * 0.13, 2.02, z, mc)); }
  else if (stache === 1) { g.push(B(0.22, 0.05, 0.03, 0, 1.97, z, mc)); for (const s of [-1, 1]) g.push(B(0.045, 0.2, 0.03, s * 0.11, 1.88, z, mc)); }
  else if (stache === 2) g.push(B(0.2, 0.018, 0.03, 0, 1.97, z, mc));
  else if (stache === 4) { // sugar-skull grin + marigold cheek dots (Wave 10 unlock)
    g.push(B(0.26, 0.09, 0.03, 0, 1.93, z, [0.97, 0.96, 0.92]));
    for (let k = -2; k <= 2; k++) g.push(B(0.02, 0.07, 0.034, k * 0.05, 1.93, z, [0.12, 0.08, 0.1]));
    for (const s of [-1, 1]) g.push(B(0.05, 0.05, 0.032, s * 0.16, 2.02, z, [1, 0.68, 0.15]));
  }
  // around the neck
  const nc = NECK[neckC] || NECK[0];
  if (neck === 1) { g.push(painted(new THREE.ConeGeometry(0.22, 0.26, 3).rotateX(Math.PI).rotateY(Math.PI / 6).scale(1, 1, 0.35).translate(0, 1.76, -0.3), nc)); g.push(B(0.46, 0.06, 0.46, 0, 1.93, 0, nc)); }
  else if (neck === 2) { for (let i = 0; i < 5; i++) g.push(painted(new THREE.BoxGeometry(0.16, 1.0, 0.04).rotateZ(0.7).translate(-0.05 + i * 0.03, 1.55 - i * 0.02, -0.31 - i * 0.002), i % 2 ? nc : SERAPE[(i + 2) % SERAPE.length])); }
  return g;
}
export function makePlayerModel(colorIdx, name, look = [0, 0, 0, 0, 1, 0, 0], cast) {
  const c = PLAYER_COLORS[colorIdx % PLAYER_COLORS.length];
  const armor = [0.78, 0.45, 0.28].map((v, i) => v * 0.6 + c[i] * 0.4), armor2 = armor.map((v) => v * 0.75), under = [0.2, 0.18, 0.2], gold = [1, 0.78, 0.25];
  const boot = BOOT[look[6]] || BOOT[0];
  if (cast?.player) {
    const straps = look[6] === 2 ? [.35, .28, .12] : boot;
    const hero = rig(cast.player, [armor, c, boot, straps], 'player');
    grounded(hero.root, 0.52);
    const cloth = mat();
    hero.body.add(new THREE.Mesh(mergeGeometries(outfitGeoms(look, c, true)), cloth));
    hero.mesh.material.addEventListener('dispose', () => cloth.dispose());
    hero.mats.push(cloth);
    return equip(hero, name, c);
  }
  const g = [
    B(0.6, 0.34, 0.34, 0, 1.2, 0, under), B(0.72, 0.55, 0.42, 0, 1.6, 0, armor), B(0.5, 0.18, 0.06, 0, 1.68, -0.23, c),
    B(0.42, 0.4, 0.44, 0, 2.08, 0, armor), B(0.36, 0.14, 0.05, 0, 2.08, -0.22, gold),
    ...outfitGeoms(look, c),
  ];
  const m = mat();
  const root = grounded(new THREE.Group(), 0.52); const body = new THREE.Group(); root.add(body);
  body.add(new THREE.Mesh(mergeGeometries(g), m));
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const lg = [B(0.22, 0.48, 0.24, 0, -0.24, 0, under), B(0.24, 0.4, 0.28, 0, -0.64, 0, boot), B(0.25, 0.08, 0.34, 0, -0.93, -0.03, boot.map((v) => v * 0.7))];
    if (look[6] === 2) for (let k = 0; k < 3; k++) lg.push(B(0.25, 0.04, 0.29, 0, -0.5 - k * 0.12, 0, [0.35, 0.28, 0.12]));
    const l = limb(lg, s * 0.16, 0.98, 0, m); body.add(l); legs.push(l);
    const ag = [B(0.3, 0.2, 0.45, 0, 0.0, 0, armor2), B(0.17, 0.5, 0.17, 0, -0.3, 0, under), B(0.2, 0.22, 0.2, 0, -0.6, 0, armor)];
    const a = limb(ag, s * 0.48, 1.86, 0, m); body.add(a); arms.push(a);
  }
  return equip({ root, body, legs, arms, mats: [m] }, name, c);
}

function equip(hero, name, c) {
  const { root, arms } = hero;
  const gunMount = new THREE.Group();
  gunMount.position.set(0, -0.58, -0.16);
  if (hero.mesh) {
    // Cancel the wrist's bind rotation for objects carried in that hand.
    gunMount.position.z *= -1;
    gunMount.rotation.y = Math.PI;
  }
  const wrist=hero.elbows?.[1] || arms[1];
  if (wrist !== arms[1]) gunMount.position.sub(wrist.position);
  wrist.add(gunMount);
  gunMount.add(makeThirdPersonGun('rifle'));
  let tag = null;
  if (name) { tag = makeNameTag(name, c); tag.position.set(0, 2.95, 0); root.add(tag); }
  return { ...hero, tag, gunMount };
}
export function makeNameTag(name, c = [1, 1, 1]) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const x = cv.getContext('2d');
  x.font = 'bold 30px VT323, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.min(250, x.measureText(name).width + 24);
  x.fillStyle = 'rgba(20,8,24,0.6)'; x.fillRect(128 - w / 2, 6, w, 36);
  x.fillStyle = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`; x.fillRect(128 - w / 2, 38, w, 4);
  x.fillStyle = '#fff'; x.fillText(name, 128, 24);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(1.6, 0.3, 1); sp.renderOrder = 5;
  return sp;
}

// a musical note, the mariachis' ammunition
export function makeNote() {
  return new THREE.Mesh(mergeGeometries([painted(new THREE.SphereGeometry(0.12, 6, 4).scale(1.2, 0.9, 0.6), [1, 0.3, 0.75]),
    B(0.03, 0.34, 0.03, 0.12, 0.17, 0, [1, 0.3, 0.75]), B(0.14, 0.05, 0.03, 0.18, 0.32, 0, [1, 0.3, 0.75])]), new THREE.MeshBasicMaterial({ vertexColors: true }));
}
// what the horde throws at you: 0 a mariachi's note, 1 a granjero's pitchfork, 2 the padre's censer on its chain,
// 3 a chupacabra's spit. Each one is about the size of the thing it came from.
export function makeEnemyShot(kind) {
  if (kind === 1) return new THREE.Mesh(mergeGeometries([ // the pitchfork, thrown handle first
    painted(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 5).rotateX(Math.PI / 2).translate(0, 0, 0.12), [0.6, 0.42, 0.25]),
    B(0.05, 0.05, 0.07, 0, 0, -0.33, [0.75, 0.76, 0.8]),
    B(0.17, 0.025, 0.025, 0, 0, -0.38, [0.75, 0.76, 0.8]),
    B(0.02, 0.02, 0.26, -0.07, 0, -0.48, [0.75, 0.76, 0.8]),
    B(0.02, 0.02, 0.26, 0, 0, -0.48, [0.75, 0.76, 0.8]),
    B(0.02, 0.02, 0.26, 0.07, 0, -0.48, [0.75, 0.76, 0.8])]), mat());
  if (kind === 2) return new THREE.Mesh(mergeGeometries([ // the swinging censer: a gold ball, its chain going up
    painted(new THREE.OctahedronGeometry(0.12, 0), [1, 0.82, 0.25]),
    painted(new THREE.TorusGeometry(0.085, 0.02, 4, 10).rotateX(Math.PI / 2), [1, 0.82, 0.25]),
    painted(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 3).translate(0, 0.33, 0), [0.7, 0.7, 0.7])]), mat());
  if (kind === 3) return new THREE.Mesh(mergeGeometries([ // the spit: dark, thin and already stinking
    painted(new THREE.SphereGeometry(0.1, 6, 5).scale(1.15, 0.9, 1), [0.18, 0.07, 0.09]),
    painted(new THREE.SphereGeometry(0.045, 5, 4).translate(0.08, 0.05, 0.02), [0.28, 0.09, 0.11]),
    painted(new THREE.SphereGeometry(0.035, 5, 4).translate(-0.06, 0.06, -0.03), [0.28, 0.09, 0.11])]), mat());
  return makeNote();
}

// Serape stripes, top to bottom.
const SERAPE = [[0.85, 0.12, 0.2], [1, 0.55, 0.1], [1, 0.85, 0.2], [0.1, 0.6, 0.55], [0.3, 0.2, 0.6], [0.95, 0.35, 0.55], [1, 0.85, 0.2], [0.85, 0.12, 0.2]];

// A gun shape from the open model packs (baked by scripts/el-halo-guns.mjs), in our colours: `len` long with its muzzle
// at `at`. `wide` fattens a slim model so it reads in the hand. `colors` maps the pack's material names to ours.
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function gunModel(id, at, len, wide, colors, onlyGroups = null) {
  const d = GUN_MESHES[id], q = new Int16Array(bytes(d.v)), pos = new Float32Array(q.length), k = [len * wide / GUN_Q, len / GUN_Q, len / GUN_Q];
  for (let i = 0; i < q.length; i++) pos[i] = q[i] * k[i % 3] + at[i % 3];
  const fullIdx = new Uint16Array(bytes(d.i));
  let idx = fullIdx, slices = d.m;
  if (onlyGroups) {
    const keep = []; let off = 0; slices = [];
    for (const [name, n] of d.m) {
      const cnt = n * 3;
      if (onlyGroups.includes(name)) { for (let j = 0; j < cnt; j++) keep.push(fullIdx[off + j]); slices.push([name, n]); }
      off += cnt;
    }
    idx = new Uint16Array(keep);
  }
  const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.BufferAttribute(pos, 3)); src.setIndex(new THREE.BufferAttribute(idx, 1));
  const g = toCreasedNormals(src, 0.7), col = new Float32Array(g.attributes.position.count * 3); let v = 0; // round barrels shade round, hard edges stay hard
  for (const [name, n] of slices) for (let j = 0; j < n * 3; j++) col.set(colors[name], v++ * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Enamel, brushed grain and a cool reflection along glancing edges. Keep the grain
// in object space so it stays painted on through every pose. Only the close-up
// view pays for this finish, and all the moving pieces share a single shader.
function enamel(shader, shield, shelter) {
  shader.uniforms.localLight = shelter;
  shader.uniforms.shieldPulse = shield;
  const varying = 'varying vec3 vPaint;\n';
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vPaint = position;
  `);
  shader.fragmentShader = 'uniform vec2 shieldPulse; uniform vec4 localLight;\n' + varying + shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 p = fract(floor(vPaint * vec3(1300., 1300., 255.)) * .1031);
    p += dot(p, p.yzx + 33.33);
    float grain = fract((p.x + p.y) * p.z) - .5;
    float edge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
    vec3 sky = mix(vec3(.07,.035,.025), vec3(.31,.60,.85), smoothstep(-.3,.65,normal.y));
    outgoingLight *= (.58 + .42 * vColor.rgb) * (1. + grain * .18);
    // A broad sky reflection with a narrow highlight at the horizon.
    vec3 reflected = reflect(-normalize(vViewPosition), normal);
    float gloss = .14 + .6 * max(vColor.b - vColor.g, 0.) + edge*edge*.33;
    float horizon = 1. - smoothstep(.0,.19,abs(reflected.y-.18));
    float gleam = smoothstep(.21, .85, reflected.y);
    vec3 light = mix(localLight.rgb * vec3(.32,.62,.92), vec3(1.), localLight.a);
    outgoingLight += light * (sky * edge * edge * .56 + gloss *
      (vec3(.29,.42,.62) * gleam + vec3(.66,.54,.39) * horizon));
    if (vColor.b > .4 && vColor.g < .12 && vColor.r > .42)
      outgoingLight += vColor.rgb * (.4 + .65*edge);
    if (vColor.r < .04 && min(vColor.g, vColor.b) > .48) outgoingLight += vec3(.04,.8,1.);
    // Shield contact catches the edges. A full recharge sends one line of
    // light away from the visor, continuous across the hands and the casing.
    float sweep = 1. - smoothstep(.0, .075, abs(vViewPosition.z - shieldPulse.y));
    float ripple = .5+.5*cos(72.*length(vViewPosition.xy-vec2(-.21,.12))-shieldPulse.x*16.);
    outgoingLight += vec3(.04,.74,.9) * (shieldPulse.x * (edge*edge + ripple*.46) + sweep * (.16 + edge*.42));
    #include <opaque_fragment>
  `);
}

// Fold the optional Blender ornament into the existing body draw. World copies
// stay light, and the original view is intact if the library arrives late.
export function fitSunCrest(vm, sol) {
  const body = vm.rifle.children[0], crest = sol.near.toNonIndexed();
  const { color } = crest.attributes;
  const paint = new Float32Array(color.count * 3);
  for (let i = 0; i < paint.length; i++) paint[i] = color.array[i] / 255;
  crest.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  const original = body.geometry;
  body.geometry = mergeGeometries([original, crest]);
  original.dispose();
  crest.dispose();
}

// First-person weapons, built pointing down -Z, sitting lower right of the camera. Seven take their shape from open
// models (above); the two alien guns, the machete, launcher, hammer and jeep gun are sculptural canyon hardware.
// Each weapon group keeps `children[0]` as its pure main body mesh, with articulated moving sub-parts and sculpted
// gauntlets attached as child nodes in `out.parts[id]`.
export function makeViewModels({ display = false } = {}) {
  const sand = [0.82, 0.68, 0.48], dark = [0.22, 0.2, 0.22], teal = [0.1, 0.68, 0.66], gold = [1, 0.78, 0.25], glove = [0.52, 0.28, 0.18], palm = [0.36, 0.2, 0.13];
  const steel = [0.62, 0.64, 0.7], violet = [0.48, 0.22, 0.82], lime = [0.55, 1, 0.35], pink = [1, 0.35, 0.75], olive = [0.4, 0.42, 0.25], red = [0.85, 0.15, 0.2], wood = [0.5, 0.3, 0.16], iron = [0.11, 0.11, 0.13];
  const cyl = (r0, r1, h, seg, x, y, z, c, rot = 'x') => { const g = new THREE.CylinderGeometry(r1, r0, h, Math.max(seg, 12)); if (rot === 'x') g.rotateX(Math.PI / 2); else if (rot === 'z') g.rotateZ(Math.PI / 2); return painted(g.translate(x, y, z), c); };
  const cone = (r, h, seg, x, y, z, c, rot = 'x', dir = 1) => { const g = new THREE.ConeGeometry(r, h, Math.max(seg, 6)); if (rot === 'x') g.rotateX(dir * Math.PI / 2); else if (rot === 'z') g.rotateZ(dir * Math.PI / 2); return painted(g.translate(x, y, z), c); };
  const B = (w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0) => { const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.26); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return painted(g.translate(x, y, z), c); };
  const orb = (rx, ry, rz, x, y, z, c) => painted(new THREE.SphereGeometry(1, 18, 12).scale(rx, ry, rz).translate(x, y, z), c);
  const ring = (r, t, x, y, z, c) => painted(new THREE.TorusGeometry(r, t, 5, 16).translate(x, y, z), c);

  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 68, specular: 0x766c62 });
  const shield = { value: new THREE.Vector2(0, -1) };
  const shelter = { value: new THREE.Vector4(1,1,1,1) };
  if (!display) m.onBeforeCompile = shader => enamel(shader, shield, shelter);
  const glowMat = (color, opacity = 0.95) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: false });
  const shellGeom = (scale = 1) => mergeGeometries([
    cyl(0.015 * scale, 0.015 * scale, 0.056 * scale, 10, 0, 0, 0, red),
    cyl(0.0165 * scale, 0.0165 * scale, 0.018 * scale, 10, 0, 0, 0.032 * scale, gold),
    cyl(0.0175 * scale, 0.0175 * scale, 0.006 * scale, 10, 0, 0, 0.042 * scale, gold),
  ]);
  const meshPart = (geoms, pos = [0, 0, 0], rot = [0, 0, 0], extra = {}) => {
    const p = Array.isArray(geoms) ? new THREE.Mesh(mergeGeometries(geoms), m) : geoms;
    p.position.set(...pos); p.rotation.set(...rot);
    p.userData = { home: { x: pos[0], y: pos[1], z: pos[2], rx: rot[0], ry: rot[1], rz: rot[2] }, ...extra };
    return p;
  };
  const groupPart = (pos = [0, 0, 0], rot = [0, 0, 0], extra = {}) => {
    const g = new THREE.Group();
    g.position.set(...pos); g.rotation.set(...rot);
    g.userData = { home: { x: pos[0], y: pos[1], z: pos[2], rx: rot[0], ry: rot[1], rz: rot[2] }, ...extra };
    return g;
  };

  // Sculpted armored gauntlet + serape cuff forearm (`side = 1` right trigger hand, `-1` left support/reload hand).
  // Across all poses only the two mirrored gloves need vertex buffers.
  const gauntlets = new Map();
  const makeGauntlet = s => {
    if (gauntlets.has(s)) return new THREE.Mesh(gauntlets.get(s), m);
    const gs = [
      B(0.078, 0.058, 0.115, 0, 0, 0, palm),                                      // palm core
      B(0.084, 0.022, 0.1, 0, 0.032, 0.004, teal),                                // dorsal armor plate
      B(0.072, 0.014, 0.046, 0, 0.041, -0.022, gold),                             // knuckle guard plate
      // Individually curled digits and four inlaid knuckles share the glove draw.
      ...Array.from({length:4}, (_,i) => {
        const x = s * (i - 1.5) * .019, z = -.069 + .003 * Math.abs(i-1);
        return [
          painted(new THREE.BoxGeometry(.017, .033, .043).rotateX(-.32).translate(x,-.009,z), glove),
          painted(new THREE.BoxGeometry(.016, .024, .029).rotateX(.52).translate(x,-.03,z+.008), palm),
          painted(new THREE.BoxGeometry(.015,.012,.029).translate(x,.024,-.059), i===0 ? gold : teal),
        ];
      }).flat(),
      B(0.03, 0.032, 0.064, -s * 0.046, 0.014, -0.026, glove, 0.18, s * 0.3),     // wrapped thumb
      B(0.068, 0.056, 0.04, 0, -0.002, 0.068, iron),                              // wrist joint
      painted(new THREE.CylinderGeometry(.039, .047, .096, 8).scale(1,1,.83)
        .rotateX(Math.PI/2).translate(s*.008,-.006,.122), olive),                    // tapered bracer
      B(0.098, 0.076, 0.038, s * 0.01, -0.006, 0.182, SERAPE[1]),                 // serape band 1
      B(0.102, 0.078, 0.038, s * 0.012, -0.006, 0.224, SERAPE[3]),                // serape band 2
      B(0.094, 0.068, 0.14, s * 0.015, -0.01, 0.305, dark),                       // sleeve extension
    ];
    const geometry = mergeGeometries(gs);
    gauntlets.set(s, geometry);
    return new THREE.Mesh(geometry, m);
  };
  const handPart = (side, [x, y, z], rot = [0, 0, 0], hidden = false) => {
    const g = groupPart([x, y, z], rot, { isHand: true });
    g.userData.home.hidden = !!hidden;
    g.add(makeGauntlet(side));
    g.visible = !hidden;
    return g;
  };

  const muzzle = { rifle: [0, 0.01, -0.52], pistol: [0, 0.02, -0.24], chispas: [0, 0.005, -0.29], agujas: [0, 0.006, -0.30], rafaga: [0, 0.01, -0.5], escopeta: [0, 0.02, -0.72], escopetita: [0, 0, -0.32],
    francotirador: [0, 0.01, -0.88], machete: [0, 0.02, -0.7], laser: [0, 0.02, -0.6], cohetes: [-0.068, 0.03, -0.616], martillo: [0, 0, -0.72], torreta: [0, 0.02, -0.84] };

  const G = {
    rifle: [ // RIFLE DE ASALTO: bullpup workhorse with gold trim & lit counter
      gunModel('rifle', muzzle.rifle, 0.9, 1.6, { Main: sand, MainLight: teal, MainDark: iron }),
      B(0.012, 0.02, 0.38, 0.062, 0.03, -0.09, gold), B(0.012, 0.02, 0.38, -0.062, 0.03, -0.09, gold),
      B(0.048, 0.016, 0.068, 0, 0.082, 0.12, [0.25, 0.96, 0.92]),
    ],
    pistol: [ // PISTOLA: heavy chrome & gold sidearm
      gunModel('pistol', muzzle.pistol, 0.5, 1.3, { Metal: [0.78, 0.8, 0.84], LightMetal: gold, Black: [0.95, 0.9, 0.78] }),
    ],
    chispas: [ // PISTOLA DE CHISPAS: sculpted twin-cowl alien plasma pistol
      orb(0.064, 0.056, 0.155, 0, 0.004, -0.03, violet),
      orb(0.046, 0.032, 0.14, 0, 0.048, -0.02, [0.34, 0.14, 0.56]),
      orb(0.038, 0.024, 0.12, 0, -0.042, -0.03, [0.25, 0.11, 0.44]),
      B(0.022, 0.018, 0.14, 0.058, 0.015, -0.03, teal), B(0.022, 0.018, 0.14, -0.058, 0.015, -0.03, teal),
      cyl(0.02, 0.026, 0.14, 14, 0, 0.005, -0.22, dark),
      B(0.058, 0.14, 0.072, 0, -0.105, 0.075, [0.28, 0.12, 0.46], 0.28),
      B(0.018, 0.05, 0.07, 0, -0.065, -0.005, dark),
      B(0.066, 0.022, 0.082, 0, -0.165, 0.095, gold, 0.28),
    ],
    agujas: [ // AGUJAS: faceted alien carbine carapace
      orb(0.076, 0.058, 0.17, 0, 0, -0.01, [0.34, 0.18, 0.46]),
      orb(0.052, 0.038, 0.125, 0, -0.046, -0.09, [0.24, 0.12, 0.34]),
      B(0.095, 0.026, 0.16, 0, 0.026, -0.02, [0.44, 0.22, 0.58]),
      cyl(0.028, 0.036, 0.12, 14, 0, 0.006, -0.24, pink),
      ring(0.044, 0.01, 0, 0.006, -0.18, pink), ring(0.038, 0.009, 0, 0.006, -0.24, teal),
      B(0.06, 0.145, 0.075, 0, -0.115, 0.085, [0.24, 0.13, 0.35], 0.28),
      B(0.068, 0.02, 0.082, 0, -0.175, 0.108, pink, 0.28),
    ],
    rafaga: [ // RIFLE DE RÁFAGA: bone-white tactical bullpup with prominent 2x optic on raised rail
      gunModel('rafaga', muzzle.rafaga, 1.16, 1.5, { Main: [0.9, 0.88, 0.8], MainLight: red, MainDark: iron }),
      B(0.038, 0.026, 0.28, 0, 0.092, -0.18, dark),
      gunModel('scope', [0, 0.122, -0.42], 0.48, 1.15, { Black: iron, DarkMetal: iron, Glass: teal }), // the mesh runs back from its front end: seated on the rail
      painted(new THREE.TorusGeometry(0.031, 0.005, 5, 16).scale(1.15, 1, 1).translate(0, 0.122, -0.418), teal), // objective bezel
      painted(new THREE.TorusGeometry(0.031, 0.005, 5, 16).scale(1.15, 1, 1).translate(0, 0.122, 0.055), steel), // eyepiece trim
    ],
    escopeta: [ // ESCOPETA: clean tactical pump gun with under-barrel tube & front bead
      gunModel('escopeta', muzzle.escopeta, 1.22, 1.85, { LightMetal: steel, Metal: dark, DarkMetal: iron }),
      cyl(0.015, 0.015, 0.44, 12, 0, -0.014, -0.44, dark),
      cyl(0.004, 0.004, 0.01, 8, 0, 0.036, -0.705, gold, 'y'),
    ],
    escopetita: [ // LA ESCOPETITA: clean oiled-walnut stock & steel frame (barrels pivot separately below)
      gunModel('escopetita', muzzle.escopetita, 0.6, 1.2, { Wood: wood, Metal: steel, Black: iron }, ['Wood', 'Metal', 'Black']),
    ],
    francotirador: [ // FRANCOTIRADOR: anti-materiel canyon rifle with long shroud & scope
      gunModel('francotirador', muzzle.francotirador, 1.48, 1.4, { LightMetal: olive, Metal: dark, DarkMetal: iron, Black: iron, Glass: teal, Grey: steel }),
    ],
    machete: [ // MACHETE DE ENERGÍA: contoured hilt & gold D-guard projector
      cyl(0.022, 0.025, 0.22, 12, 0, -0.02, 0.09, wood),
      ...[0, 1, 2, 3].map((i) => ring(0.026, 0.006, 0, -0.02, 0.02 + i * 0.045, [0.22, 0.13, 0.08])),
      B(0.048, 0.052, 0.048, 0, -0.02, 0.21, gold),                               // pommel
      B(0.11, 0.056, 0.042, 0, -0.015, -0.035, gold),                             // crossguard
      B(0.032, 0.036, 0.18, 0, -0.078, 0.07, gold),                               // knuckle bow
      B(0.024, 0.068, 0.026, 0, -0.05, 0.16, gold),
      B(0.042, 0.046, 0.11, 0, 0.01, -0.09, dark),                                // plasma projector throat
      B(0.02, 0.022, 0.14, 0.026, 0.015, -0.11, teal), B(0.02, 0.022, 0.14, -0.026, 0.015, -0.11, teal),
    ],
    laser: [ // CAÑÓN LÁSER: heavy bullpup thermal beam cannon
      gunModel('laser', muzzle.laser, 0.95, 2.2, { Main: [0.85, 0.85, 0.82], MainDark: iron, MainLight: red, Black: iron }),
      cyl(0.062, 0.062, 0.11, 16, 0, 0.02, -0.54, iron),
      ring(0.064, 0.01, 0, 0.02, -0.51, gold),
    ],
    cohetes: [ // LANZACOHETES: heavy twin-tube shoulder rocket launcher
      cyl(0.078, 0.084, 0.96, 16, -0.068, 0.03, -0.12, olive),
      cyl(0.078, 0.084, 0.96, 16, 0.128, 0.03, -0.12, olive),
      cyl(0.058, 0.058, 0.98, 12, -0.068, 0.03, -0.12, iron),
      cyl(0.058, 0.058, 0.98, 12, 0.128, 0.03, -0.12, iron),
      ring(0.086, 0.016, -0.068, 0.03, -0.60, dark), ring(0.086, 0.016, 0.128, 0.03, -0.60, dark),
      cone(0.098, 0.16, 12, -0.068, 0.03, 0.41, dark, 'x', -1), cone(0.098, 0.16, 12, 0.128, 0.03, 0.41, dark, 'x', -1), // exhaust cones
      B(0.37, 0.055, 0.1, 0.03, 0.03, -0.48, [1, 0.65, 0.1]),                     // marigold band
      B(0.36, 0.045, 0.09, 0.03, 0.03, 0.08, dark),                               // rear clamp
      B(0.055, 0.1, 0.16, -0.18, 0.07, -0.18, dark), cyl(0.026, 0.026, 0.18, 10, -0.18, 0.07, -0.18, olive),
      cyl(0.02, 0.02, 0.02, 10, -0.18, 0.07, -0.275, teal),                       // side optical sight
      B(0.075, 0.16, 0.08, 0.03, -0.135, -0.08, dark, 0.15),                      // grip
      B(0.075, 0.12, 0.075, -0.08, -0.11, -0.34, dark, -0.15),                    // foregrip
      B(0.24, 0.07, 0.24, 0.03, -0.09, 0.26, [0.16, 0.14, 0.14]),                 // padded shoulder rest
    ],
    martillo: [ // MARTILLO DE GRAVEDAD: iron-shod oak haft & bronze collars
      cyl(0.028, 0.032, 0.94, 12, 0, -0.05, -0.08, wood),
      ...[0, 1, 2, 3, 4].map((i) => ring(0.034, 0.008, 0, -0.05, 0.04 + i * 0.055, [0.22, 0.13, 0.08])),
      cyl(0.04, 0.04, 0.08, 12, 0, -0.05, -0.44, gold),                           // head collar
      cyl(0.038, 0.038, 0.07, 12, 0, -0.05, 0.36, steel),                         // pommel ferrule
      cone(0.034, 0.12, 8, 0, -0.05, 0.45, steel, 'x', -1),                       // spike pommel
    ],
    torreta: [ // Split jacket leaves the rotating cluster and sight line open.
      B(.22,.17,.48,0,0,.02,olive), B(.24,.046,.42,0,.105,.02,dark),
      B(.077,.059,.4,0,.126,.024,iron), B(.046,.018,.28,0,.158,.029,steel),
      ...[-1,1].flatMap(s => [
        B(.1,.2,.047,s*.152,.042,-.22,olive,0,-s*.29),
        B(.011,.196,.054,s*.192,.042,-.208,gold,0,-s*.29),
        B(.022,.057,.044,s*.037,.167,-.123,iron),
        B(.011,.01,.013,s*.037,.188,-.1,teal),
        cyl(.021,.022,.14,8,s*.126,.012,.27,wood,'y'),
        ...[-1,1].map(k=>B(.058,.023,.087,s*.117,.012+k*.068,.248,steel)),
        ...[0,1,2].map(i=>cyl(.009,.009,.018,6,s*.146,.002+i*.045,-.195,steel)),
      ]),
      B(.26,.035,.035,0,-.03,.27,dark), B(.05,.052,.04,0,.02,.27,red),
    ],
  };

  inlay(G, painted);
  const home = { rifle: [0.17, -0.17, -0.42, 0.6], pistol: [0.16, -0.15, -0.36, 0.75], chispas: [0.16, -0.15, -0.36, 0.75], agujas: [0.17, -0.16, -0.38, 0.7], rafaga: [0.16, -0.16, -0.4, 0.58],
    escopeta: [0.17, -0.17, -0.38, 0.6], escopetita: [0.17, -0.15, -0.34, 0.75], francotirador: [0.16, -0.16, -0.38, 0.55], machete: [0.2, -0.2, -0.34, 0.7], laser: [0.2, -0.2, -0.4, 0.55],
    cohetes: [0.18, -0.2, -0.36, 0.6], martillo: [0.44, -0.27, -0.41, 0.61], torreta: [0, -0.22, -0.5, 0.7] };

  const out = { shield, shelter, flash: null, flashMat: null, glow: null, slashArc: null, slashMat: null, throwRig: null, muzzle: {}, home: {}, guns: {}, parts: {}, casings: null };

  // Build articulated sub-parts & gauntlets for every weapon
  const addPart = (id, name, node) => { out.guns[id].add(node); (out.parts[id] ||= {})[name] = node; };
  for (const [id, gs] of Object.entries(G)) {
    const o = new THREE.Group();
    o.add(new THREE.Mesh(mergeGeometries(gs), m));
    o.visible = false;
    out.guns[id] = o;
    out.muzzle[id] = new THREE.Vector3(...muzzle[id]);
    out.home[id] = new THREE.Vector3(home[id][0], home[id][1], home[id][2]);
    o.scale.setScalar(home[id][3]);
  }

  // ---- 7 baked guns: moving parts (pump & bolt from baked pack + slide/mag/handle/barrels/latch/cell/fins/shell)
  addPart('escopeta', 'pump', meshPart([gunModel('escopeta_pump', muzzle.escopeta, 1.22, 1.85, { Black: wood })]));
  addPart('escopeta', 'shell', meshPart([shellGeom(1.35)], [0, -0.14, 0.02], [0.2, 0, 0], { reloadOnly: true }));
  out.parts.escopeta.shell.visible = false;

  addPart('francotirador', 'bolt', meshPart([gunModel('francotirador_bolt', muzzle.francotirador, 1.48, 1.4, { DarkMetal: steel })]));
  addPart('francotirador', 'mag', meshPart([B(0.06, 0.14, 0.14, 0, 0, 0, iron, 0.08), B(0.066, 0.025, 0.148, 0, -0.068, 0.005, olive, 0.08)], [0, -0.15, -0.04]));

  addPart('pistol', 'slide', meshPart([
    B(0.072, 0.044, 0.34, 0, 0, 0, [0.84, 0.86, 0.9]),
    B(0.02, 0.022, 0.032, -0.018, 0.026, 0.135, gold), B(0.02, 0.022, 0.032, 0.018, 0.026, 0.135, gold),
    B(0.018, 0.02, 0.026, 0, 0.025, -0.145, [0.3, 0.95, 0.9]),
    // Cloisonné and a line of turquoise inlay on the white enamel.
    B(.045, .005, .246, 0, .021, .002, iron),
    B(.008, .006, .229, 0, .022, .002, [.01, .85, 1]),
    ...[-1, 1].flatMap(s => [B(.004, .004, .231, s*.017, .023, .002, gold),
      ...Array.from({ length: 5 }, (_, i) => B(.007, .029, .009, s*.035, 0, .045+i*.018, iron, -.4))]),
  ], [0, 0.036, 0.01]));
  addPart('pistol', 'mag', meshPart([B(0.046, 0.14, 0.064, 0, 0, 0, dark, 0.25), B(0.056, 0.022, 0.072, 0, -0.065, 0.018, gold, 0.25)], [0, -0.11, 0.165]));

  addPart('rifle', 'mag', meshPart([B(0.06, 0.16, 0.11, 0, 0, 0, dark, -0.16), B(0.064, 0.025, 0.114, 0, -0.075, -0.01, teal, -0.16)], [0, -0.14, 0.24]));
  addPart('rifle', 'handle', meshPart([B(0.05, 0.026, 0.028, 0, 0, 0, steel), cyl(0.012, 0.012, 0.045, 8, -0.028, 0, 0, dark, 'z')], [-0.064, 0.036, -0.17]));

  addPart('rafaga', 'mag', meshPart([B(0.054, 0.15, 0.105, 0, 0, 0, dark, -0.14), B(0.058, 0.025, 0.11, 0, -0.07, -0.01, red, -0.14)], [0, -0.14, 0.40]));
  addPart('rafaga', 'handle', meshPart([B(0.048, 0.024, 0.026, 0, 0, 0, steel), cyl(0.012, 0.012, 0.042, 8, -0.026, 0, 0, red, 'z')], [-0.056, 0.036, -0.10]));

  addPart('escopetita', 'latch', meshPart([B(0.022, 0.016, 0.068, 0, 0, 0, steel), B(0.04, 0.012, 0.022, 0, 0.006, 0.028, steel)], [0, 0.028, 0.075]));
  const dbBarrels = groupPart([0, -0.024, 0.055]);
  dbBarrels.add(new THREE.Mesh(mergeGeometries([
    gunModel('escopetita', [0, 0.024, -0.375], 0.6, 1.2, { DarkMetal: dark, DarkWood: [0.38, 0.22, 0.11] }, ['DarkMetal', 'DarkWood']),
    cyl(0.0035, 0.0035, 0.009, 8, 0, 0.05, -0.36, gold, 'y'),
  ]), m));
  addPart('escopetita', 'barrels', dbBarrels);
  const dbShell = meshPart([
    cyl(0.013, 0.013, 0.062, 10, -0.017, 0, 0, red), cyl(0.015, 0.015, 0.015, 10, -0.017, 0, 0.032, gold),
    cyl(0.013, 0.013, 0.062, 10, 0.017, 0, 0, red), cyl(0.015, 0.015, 0.015, 10, 0.017, 0, 0.032, gold),
  ], [0, 0.032, 0.095], [0, 0, 0], { reloadOnly: true });
  dbBarrels.add(dbShell);
  out.parts.escopetita.shell = dbShell;
  dbShell.visible = false;

  addPart('laser', 'cell', meshPart([cyl(0.042, 0.042, 0.18, 12, 0, 0, 0, red), cyl(0.046, 0.046, 0.03, 12, 0, 0, 0.075, iron), cyl(0.046, 0.046, 0.03, 12, 0, 0, -0.075, iron)], [-0.062, -0.03, -0.08]));
  const lFins = groupPart([0, 0.02, -0.34]);
  const lFinL = meshPart([B(0.022, 0.075, 0.19, 0, 0, 0, iron), B(0.026, 0.018, 0.17, -0.004, 0.015, 0, red)], [-0.078, 0, 0]);
  const lFinR = meshPart([B(0.022, 0.075, 0.19, 0, 0, 0, iron), B(0.026, 0.018, 0.17, 0.004, 0.015, 0, red)], [0.078, 0, 0]);
  lFins.add(lFinL, lFinR); lFins.userData.left = lFinL; lFins.userData.right = lFinR;
  addPart('laser', 'fins', lFins);
  const laserCore = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), glowMat(0xff3a4a, 0.92));
  laserCore.position.set(0, 0.02, -0.605);
  laserCore.userData = { home: { x: 0, y: 0.02, z: -0.605, rx: 0, ry: 0, rz: 0 } };
  addPart('laser', 'core', laserCore);

  // ---- 6 sculpted procedural weapons: moving sub-parts & glowing unlit cores
  addPart('chispas', 'upper', meshPart([
    B(0.064, 0.026, 0.16, 0, 0, 0, [0.42, 0.18, 0.72], -0.06),
    ring(0.032, 0.008, 0, -0.01, -0.04, lime), ring(0.025, 0.007, 0, -0.01, -0.08, lime),
  ], [0, 0.038, -0.22]));
  addPart('chispas', 'lower', meshPart([
    B(0.056, 0.024, 0.14, 0, 0, 0, [0.34, 0.14, 0.6], 0.06),
    B(0.016, 0.022, 0.12, 0, 0.012, -0.02, teal),
  ], [0, -0.032, -0.21]));
  addPart('chispas', 'cell', meshPart(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 12).rotateX(Math.PI / 2), glowMat(0x88ff4d)), [0, 0.01, -0.08]));

  addPart('agujas', 'cell', meshPart([cyl(0.03, 0.03, 0.14, 12, 0, 0, 0, [0.22, 0.1, 0.32]), cyl(0.022, 0.022, 0.12, 10, 0, 0, 0, pink)], [0, -0.06, -0.08]));
  const needleCluster = groupPart([0, 0.052, -0.02]);
  const needleMeshes = [];
  const needleMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const needleGeo = new THREE.ConeGeometry(0.013, 0.125, 5); needleGeo.translate(0, 0.062, 0);
  // Bright crystalline tips over deep pink facets on the crown.
  const crystal = needleGeo.attributes.position, candy = new Float32Array(crystal.count * 3);
  for (let i = 0; i < crystal.count; i++) {
    const k = crystal.getY(i) / .125, face = crystal.getX(i) / .013;
    candy.set([1, .025 + .89*k, .38 + .2*face + .52*k], 3*i);
  }
  needleGeo.setAttribute('color', new THREE.BufferAttribute(candy, 3));
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 4), col = i % 4, sd = row ? 1 : -1;
    const nd = new THREE.Mesh(needleGeo, needleMat);
    const nx = sd * (0.028 + (col % 2) * 0.008), ny = -Math.abs(col - 1.5) * 0.006, nz = -0.10 + col * 0.065;
    nd.position.set(nx, ny, nz); nd.rotation.set(-0.22, 0, -sd * 0.34);
    nd.userData = { homeY: ny, i };
    needleCluster.add(nd); needleMeshes.push(nd);
  }
  needleCluster.userData.needles = needleMeshes;
  addPart('agujas', 'crystals', needleCluster);

  // The edge bends up into a single luminous plume. Give both sides real
  // facets and keep the bright vein attached during the existing swing.
  const bladeG = [];
  const arc = [[-.01,.003,.025],[-.16,.014,.065],[-.39,.044,.079],[-.54,.096,.064],[-.646,.187,.002]];
  for (let i=1; i<arc.length; i++) {
    const [az,ay,aw] = arc[i-1], [bz,by,bw] = arc[i];
    for (const s of [-1,1]) {
      const a = [s*.02,ay,az], b = [s*.02,by,bz];
      for (const side of [-1,1]) {
        const edgeA = [0,ay+side*aw,az], edgeB = [0,by+side*bw,bz];
        const tri = [a,b,edgeA, edgeA,b,edgeB];
        if (side*s < 0) tri.reverse();
        const g = new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.Float32BufferAttribute(tri.flat(),3));
        g.computeVertexNormals();
        const face = painted(g,side===1 ? [.07,.54,.89] : [.03,.15,.39]);
        for (let v=0; v<tri.length; v++) {
          if (tri[v][0] === 0) face.attributes.color.setXYZ(v,.01,.98,1);
        }
        bladeG.push(face);
      }
    }
  }
  for (let i=0; i<6; i++) {
    const p = new THREE.OctahedronGeometry(1).scale(.03,.013,.02).translate(0,.012+i*.009,-.121-i*.062);
    bladeG.push(painted(p,i%2 ? gold : [.095,.165,.323]));
  }
  addPart('machete', 'blade', meshPart(bladeG, [0, 0, -0.08]));
  const macheteCore = new THREE.Mesh(new THREE.OctahedronGeometry(.027), glowMat(0xc6ffff));
  macheteCore.position.set(0,.034,-.178);
  addPart('machete', 'core', macheteCore);

  addPart('cohetes', 'mag', meshPart([
    cyl(0.062, 0.062, 0.44, 12, -0.098, 0, 0, olive), cyl(0.062, 0.062, 0.44, 12, 0.098, 0, 0, olive),
    B(0.27, 0.06, 0.08, 0, 0, 0.18, [1, 0.65, 0.1]),
    cone(0.045, 0.11, 8, -0.098, 0, -0.26, steel, 'x', -1), cone(0.045, 0.11, 8, 0.098, 0, -0.26, steel, 'x', -1),
  ], [0.03, 0.03, -0.18]));
  addPart('cohetes', 'handle', meshPart([B(0.16, 0.035, 0.055, 0, 0, 0, steel), B(0.045, 0.05, 0.045, 0, 0.03, 0, [1, 0.65, 0.1])], [0.03, 0.145, -0.06]));

  // The slam sweeps through the YZ plane. Turn the two end plates into
  // that arc, with the mask on the left cheek and its horns along the haft.
  const mHead = groupPart([0, -0.05, -0.6], [-Math.PI / 2, -Math.PI / 2, 0]);
  mHead.add(new THREE.Mesh(mergeGeometries([
    B(0.38, 0.24, 0.24, 0, 0, 0, [.18,.09,.28]),
    B(0.4, 0.06, 0.26, 0, 0.115, 0, dark),
    B(0.06, 0.25, 0.26, -0.18, 0, 0, dark), B(0.06, 0.25, 0.26, 0.18, 0, 0, dark), // strike plates
    B(0.18, 0.12, 0.26, 0, 0, 0, gold),                                              // bronze crest frame
    // A little storm god, with gold ear discs and amethyst brows.
    B(.161,.158,.038,0,.013,.142,[.084,.053,.142]),
    ...[-1,1].flatMap(s => [
      B(.087,.026,.026,s*.051,.073,.165,gold,0,0,s*.35),
      B(.059,.029,.013,s*.045,.042,.166,[.74,.054,.96],0,0,s*.32),
      cyl(.049,.049,.035,8,s*.139,.019,.127,gold),
      cyl(.035,.032,.015,8,s*.139,.019,.148,[.45,.063,.92]),
      B(.03,.19,.027,s*.192,.007,.137,[.48,.083,.911]),
      B(.018,.196,.279,s*.216,.004,0,gold),
      ...[-1,0,1].map(i=>B(.016,.052,.048,s*.226,0,.075*i,[.48,.083,.91],.6)),
      cone(.052,.117,6,s*.105,.18,.014,gold,'y',1),
    ]),
    ...[-1,0,1].map(i=>B(.021,.037,.021,i*.033,-.056,.163,gold)),
  ]), m));
  addPart('martillo', 'head', mHead);
  const mCore = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.255, 14).rotateZ(Math.PI / 2), glowMat(0xa65eff));
  mHead.add(mCore);
  out.parts.martillo.core = mCore;

  const tBarrel = groupPart([0,.02,-.22]);
  const cluster = new THREE.Mesh(rotaryBarrels(painted),m);
  cluster.scale.setScalar(.62);
  tBarrel.add(cluster);
  addPart('torreta', 'barrel', tBarrel);
  addPart('torreta', 'belt', meshPart([
    B(.13,.18,.19,-.219,-.018,.04,olive), B(.14,.03,.2,-.219,.069,.04,iron),
    ...Array.from({length:7},(_,i) => {
      const x = -.252+i*.024, y = .096+.03*Math.sin(i*.49);
      return [cyl(.01,.01,.084,8,x,y,.063,gold),cyl(.011,.011,.014,8,x,y,.06,dark),
        cyl(.004,.01,.023,8,x,y,.012,wood)];
    }).flat(),
  ]));

  // Attach articulated gauntlets onto every weapon
  const HAND_POSE = {
    rifle: { r: [0.02, -0.115, 0.08], l: [-0.028, -0.105, -0.34] },
    pistol: { r: [0.01, -0.115, 0.18], l: [-0.02, -0.34, 0.18, [0, 0, 0], true] },
    chispas: { r: [0.01, -0.12, 0.09], l: [-0.02, -0.34, 0.12, [0, 0, 0], true] },
    agujas: { r: [0.01, -0.125, 0.10], l: [-0.02, -0.34, 0.12, [0, 0, 0], true] },
    rafaga: { r: [0.02, -0.115, 0.11], l: [-0.03, -0.115, -0.32] },
    escopeta: { r: [0.02, -0.085, 0.24], l: [-0.02, -0.085, -0.35] },
    escopetita: { r: [0.01, -0.085, 0.21], l: [-0.02, -0.34, 0.18, [0, 0, 0], true] },
    francotirador: { r: [0.02, -0.105, 0.22], l: [-0.03, -0.085, -0.16] },
    machete: { r: [0, -0.035, 0.10], l: [-0.03, -0.34, 0.14, [0, 0, 0], true] },
    laser: { r: [0.02, -0.155, -0.02], l: [-0.04, -0.115, -0.32] },
    cohetes: { r: [0.03, -0.14, 0.07], l: [-0.05, -0.11, -0.28] },
    martillo: { r: [0.01, -0.075, 0.17], l: [-0.015, -0.065, -0.12] },
    torreta: { r: [0.13, -0.055, 0.25], l: [-0.13, -0.055, 0.25] },
  };
  for (const [id, hp] of Object.entries(HAND_POSE)) {
    addPart(id, 'rightHand', handPart(1, hp.r, [0, 0, 0], false));
    addPart(id, 'leftHand', handPart(-1, hp.l.slice(0, 3), hp.l[3] || [0, 0, 0], !!hp.l[4]));
  }

  // Thin tapered sparks leave the edge of the barrel and the tracer visible.
  const fm = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: .62, depthWrite: false, blending: THREE.AdditiveBlending });
  const flash = new THREE.Group();
  const flame = new THREE.ConeGeometry(.034, .17, 7).rotateX(-Math.PI / 2).translate(0, 0, -.085);
  const core = new THREE.OctahedronGeometry(.025).scale(1, 1, 1.7);
  const sparks = [.095,.061,.079].map((length,i) =>
    new THREE.OctahedronGeometry(1).scale(length,.008,.008).rotateZ(i*Math.PI/3));
  flash.add(new THREE.Mesh(mergeGeometries([flame.toNonIndexed(), core, ...sparks]), fm));
  flash.visible = false; out.flash = flash; out.flashMat = fm;
  out.glow = new THREE.PointLight(0xffd060, 0, 1.8, 1.4);

  // First-person melee crescent ribbon (visible briefly at strike peak on slash/slam/bash)
  const slashGeo = new THREE.RingGeometry(0.32, 0.56, 20, 1, -0.45, Math.PI * 1.15);
  const slashMat = new THREE.MeshBasicMaterial({ color: 0x88faff, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.visible = false;
  out.slashArc = slashArc; out.slashMat = slashMat;

  // Off-hand grenade throw rig (left gauntlet holding toggleable piñata or pegajosa)
  const throwRig = new THREE.Group();
  const throwHand = makeGauntlet(-1); throwHand.position.set(0, -0.04, 0.05); throwRig.add(throwHand);
  const throwFrag = makePinata(BRIGHT[0]); throwFrag.scale.setScalar(0.62); throwFrag.position.set(0.02, 0.04, -0.08); throwRig.add(throwFrag);
  const throwSticky = makeSticky(); throwSticky.scale.setScalar(0.65); throwSticky.position.set(0.02, 0.04, -0.08); throwSticky.visible = false; throwRig.add(throwSticky);
  throwRig.visible = false; throwRig.userData = { frag: throwFrag, sticky: throwSticky };
  out.throwRig = throwRig;

  // spent brass and shotgun shells: thrown from the port, gone in half a second
  const brassGeo = B(0.014, 0.014, 0.042, 0, 0, 0, [0.95, 0.74, 0.28]), shellGeo = shellGeom(1.3);
  const spent = (geo, n) => Array.from({ length: n }, () => { const c = new THREE.Mesh(geo, m); c.visible = false; return c; });
  out.casings = { brass: spent(brassGeo, 6), shell: spent(shellGeo, 2) };
  // back-compat names
  out.rifle = out.guns.rifle; out.pistol = out.guns.pistol;
  return out;
}
// one gun as a world object (on the truck, ground, or in third-person hands): hands & transient reload props stripped
let displayKit = null; // built once; displays share its geometry (never dispose a display's geometry)
function cloneCleanGun(id) {
  if (!displayKit) displayKit = makeViewModels({ display: true });
  const src = displayKit.guns[id] || displayKit.guns.rifle, g = src.clone(true);
  const drop = [];
  g.traverse((c) => { if (c.userData?.isHand || c.userData?.reloadOnly) drop.push(c); });
  for (const c of drop) c.parent?.remove(c);
  g.visible = true; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  return g;
}
export function makeWeaponDisplay(id) {
  const g = cloneCleanGun(id);
  g.scale.setScalar(2.2);
  const o = new THREE.Group(); o.add(g); o.userData.shared = true; return o;
}
const TP_CFG = {
  rifle: [0.88, [0, 0.02, -0.14]], pistol: [0.95, [0, 0.04, -0.18]], chispas: [1.0, [0, 0.03, -0.12]], agujas: [0.95, [0, 0.03, -0.12]],
  rafaga: [0.8, [0, 0.02, -0.16]], escopeta: [0.82, [0, 0.01, -0.18]], escopetita: [0.95, [0, 0.03, -0.16]], francotirador: [0.76, [0, 0.02, -0.18]],
  machete: [0.95, [0, 0.02, -0.12]], laser: [0.78, [0, 0.02, -0.12]], cohetes: [0.82, [0.02, 0.08, -0.05]], martillo: [0.92, [0, 0.04, -0.18]], torreta: [0.8, [0, 0.02, -0.12]],
};
export function makeThirdPersonGun(id = 'rifle') {
  const g = cloneCleanGun(id);
  const [sc, [x, y, z]] = TP_CFG[id] || TP_CFG.rifle;
  g.scale.setScalar(sc); g.position.set(x, y, z);
  const o = new THREE.Group(); o.add(g); o.userData.shared = true;
  o.userData.muzzle = (displayKit.muzzle[id] || displayKit.muzzle.rifle).clone().multiplyScalar(sc).add(g.position);
  return o;
}

// The hands and the world use different lenses. Match the screen position of
// the animated barrel, keeping its view-space depth in the world camera.
export function viewMuzzle(gun, tip, hands, camera) {
  camera.updateWorldMatrix(true, false);
  if (!gun) return camera.localToWorld(new THREE.Vector3(0, 0, -0.5)); // scoped
  hands.updateWorldMatrix(true, false);
  const p = gun.localToWorld(tip.clone()).applyMatrix4(hands.matrixWorldInverse);
  const depth = Math.max(camera.near + 0.01, -p.z);
  p.applyMatrix4(hands.projectionMatrix);
  p.z = 0;
  p.applyMatrix4(camera.projectionMatrixInverse);
  return p.multiplyScalar(-depth / p.z).applyMatrix4(camera.matrixWorld);
}

export function makePinata(color) { // the grenade: a little star piñata with points
  const g = [painted(new THREE.OctahedronGeometry(0.12, 0), color)];
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  dirs.forEach(([x, y, z], i) => { const c = new THREE.ConeGeometry(0.04, 0.14, 4); c.translate(0, 0.14, 0); c.rotateX(Math.PI / 2); c.lookAt(new THREE.Vector3(x, y, z)); g.push(painted(c, BRIGHT[i % BRIGHT.length])); });
  return new THREE.Mesh(mergeGeometries(g), mat());
}

export function makePickup(kind, w) {
  const glowRing = (hex) => {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false }),
    );
    r.position.y = 0.02;
    return r;
  };
  if (kind === 'ammo') {
    const g = new THREE.Group();
    const mCase = new THREE.Mesh(mergeGeometries([
      B(0.52, 0.24, 0.32, 0, 0.14, 0, [0.16, 0.42, 0.36]),
      B(0.54, 0.07, 0.34, 0, 0.28, 0, [0.22, 0.56, 0.5]),
      B(0.54, 0.025, 0.34, 0, 0.23, 0, [1, 0.78, 0.18]),
      B(0.08, 0.06, 0.35, -0.18, 0.24, 0, [0.75, 0.78, 0.82]),
      B(0.08, 0.06, 0.35, 0.18, 0.24, 0, [0.75, 0.78, 0.82]),
      B(0.18, 0.04, 0.06, 0, 0.34, 0, [0.25, 0.28, 0.32]),
      ...[-0.12, -0.04, 0.04, 0.12].map((x) => painted(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8).translate(x, 0.33, 0.11), [0.96, 0.76, 0.24])),
    ]), mat());
    g.add(mCase, glowRing(0xffc83a));
    return g;
  }
  if (kind === 'health') {
    const g = new THREE.Group();
    const pack = new THREE.Mesh(mergeGeometries([
      B(0.46, 0.18, 0.34, 0, 0.12, 0, [0.96, 0.96, 0.98]),
      B(0.48, 0.04, 0.36, 0, 0.05, 0, [0.85, 0.22, 0.3]),
      B(0.24, 0.035, 0.075, 0, 0.22, 0, [0.95, 0.15, 0.24]),
      B(0.075, 0.035, 0.24, 0, 0.22, 0, [0.95, 0.15, 0.24]),
      B(0.14, 0.04, 0.03, 0, 0.12, -0.18, [0.95, 0.15, 0.24]),
      B(0.04, 0.12, 0.03, 0, 0.12, -0.18, [0.95, 0.15, 0.24]),
      B(0.14, 0.04, 0.03, 0, 0.12, 0.18, [0.95, 0.15, 0.24]),
      B(0.04, 0.12, 0.03, 0, 0.12, 0.18, [0.95, 0.15, 0.24]),
      painted(new THREE.CylinderGeometry(0.065, 0.075, 0.2, 8).translate(-0.18, 0.26, -0.06), [0.35, 0.92, 0.45]),
      B(0.12, 0.035, 0.06, 0.08, 0.225, 0, [0.22, 0.24, 0.28]),
    ]), mat());
    g.add(pack, glowRing(0xff4d6d));
    return g;
  }
  if (kind === 'sticky') {
    const g = new THREE.Group();
    const n = makeSticky(); n.position.y = 0.18; n.scale.setScalar(1.22);
    g.add(n, glowRing(0x4df6ff));
    return g;
  }
  if (kind === 'chaleco') {
    const g = new THREE.Group();
    const vest = new THREE.Mesh(mergeGeometries([
      B(0.44, 0.42, 0.18, 0, 0.28, 0, [0.12, 0.62, 0.72]),
      B(0.32, 0.26, 0.05, 0, 0.31, -0.1, [0.2, 0.85, 0.92]),
      B(0.32, 0.26, 0.05, 0, 0.31, 0.1, [0.2, 0.85, 0.92]),
      B(0.15, 0.13, 0.22, -0.25, 0.44, 0, [0.1, 0.45, 0.56]),
      B(0.15, 0.13, 0.22, 0.25, 0.44, 0, [0.1, 0.45, 0.56]),
      B(0.46, 0.07, 0.22, 0, 0.12, 0, [0.16, 0.2, 0.26]),
      B(0.1, 0.09, 0.05, 0, 0.33, -0.13, [1, 0.85, 0.3]),
      B(0.1, 0.09, 0.05, 0, 0.33, 0.13, [1, 0.85, 0.3]),
    ]), mat());
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), glowMat(0x6effff));
    core.position.set(0, 0.33, 0);
    g.add(vest, core, glowRing(0x4dc8ff));
    return g;
  }
  if (kind === 'camo') {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0x7ef9ff, transparent: true, opacity: 0.42, wireframe: false, fog: false }),
    );
    shell.scale.set(0.95, 1.35, 0.95);
    shell.position.y = 0.36;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat(0xd4ffff));
    core.position.y = 0.36;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.022, 6, 20).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x9fffff, transparent: true, opacity: 0.72, fog: false }),
    );
    halo.position.y = 0.36;
    g.add(shell, core, halo, glowRing(0x7ef9ff));
    return g;
  }
  if (kind === 'overshield') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat(0x88ffd2));
    core.scale.set(1, 1.35, 1); core.position.y = 0.36;
    const cage = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.026, 6, 20).rotateX(Math.PI / 3),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, fog: false }),
    );
    cage.position.y = 0.36;
    const cage2 = cage.clone(); cage2.rotation.y = Math.PI / 2;
    g.add(core, cage, cage2, glowRing(0x5dffb0));
    return g;
  }
  if (kind === 'equip') {
    const g = new THREE.Group();
    const col = w === 'burbuja' ? 0x52e6ff : w === 'regenerador' ? 0x5dff9e : 0x8a7dff;
    const hex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.14, 6).translate(0, 0.14, 0),
      new THREE.MeshBasicMaterial({ color: col, fog: false }),
    );
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat(0xffffff));
    crown.position.y = 0.32;
    g.add(hex, crown, glowRing(col));
    return g;
  }
  if (kind === 'weapon') { // a gun somebody dropped: the same model the truck shows, lying on the dirt
    const o = makeWeaponDisplay(w || 'rifle'), g = o.children[0];
    o.userData.shared = true; // the geometry belongs to the truck's gun: never disposed under it
    if (g) { g.scale.setScalar(1); g.rotation.set(0, 0.55, Math.PI / 2); g.position.set(0, 0.06, 0); }
    return o;
  }
  const g = new THREE.Group();
  const fg = makePinata([1, 0.45, 0.72]); fg.position.y = 0.2; fg.scale.setScalar(1.24);
  g.add(fg, glowRing(0xff9632));
  return g;
}

// ---- the night things. Original designs; each has eyes that glow (unlit) so they read in the dark.
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
function eyes(root, color, pts, size = 0.05) {
  const m = glowMat(color), geo = new THREE.SphereGeometry(size, 6, 4), group = new THREE.Group();
  for (const p of pts) { const e = new THREE.Mesh(geo, m); e.position.set(...p); group.add(e); }
  root.add(group); return group;
}
// four-legged body helper: legs[0..1] swing one way, arms[0..1] (the other two legs) the other
function quad(R, { body, len, hgt, leg, col, col2, extra = [] }) {
  const m = mat(); const root = grounded(new THREE.Group(), 0.34, len * 0.62);
  root.add(new THREE.Mesh(mergeGeometries([...body, ...extra]), m));
  const legs = [], arms = [];
  for (const [i, sx, sz] of [[0, -1, -1], [1, 1, 1], [2, 1, -1], [3, -1, 1]]) {
    const l = limb([B(0.09, leg, 0.1, 0, -leg / 2, 0, col), B(0.12, 0.06, 0.16, 0, -leg, -0.04, col2)], sx * 0.16, hgt, sz * len * 0.38, m);
    root.add(l); (i < 2 ? legs : arms).push(l);
  }
  return { root, legs, arms, mats: [m] };
}
export function makeChupacabra(R) { // gaunt grey-green hunched thing, spines down its back, a long snout full of teeth
  const skin = [0.42, 0.48, 0.4], dark = [0.2, 0.22, 0.2], spine = [0.45, 0.08, 0.1], bone = [0.92, 0.9, 0.82];
  const body = [B(0.32, 0.36, 1.0, 0, 0.82, 0, skin), B(0.26, 0.3, 0.3, 0, 0.92, -0.5, skin), B(0.2, 0.2, 0.42, 0, 0.98, -0.78, skin), B(0.16, 0.08, 0.3, 0, 0.88, -0.86, dark)];
  for (let i = 0; i < 4; i++) body.push(B(0.34, 0.03, 0.05, 0, 0.75, -0.3 + i * 0.16, dark)); // ribs
  for (let i = 0; i < 9; i++) body.push(painted(new THREE.ConeGeometry(0.035, 0.22 + (i % 3) * 0.08, 4).translate(0, 1.08 + (i % 3) * 0.03, -0.6 + i * 0.15), spine));
  for (let i = 0; i < 6; i++) body.push(B(0.015, 0.06, 0.015, (i % 2 ? 1 : -1) * 0.07, 0.83, -0.95 - Math.floor(i / 2) * 0.04, bone)); // teeth
  body.push(B(0.05, 0.05, 0.5, 0, 0.75, 0.68, skin)); // tail
  const q = quad(R, { body, len: 1.0, hgt: 0.68, leg: 0.68, col: skin, col2: dark });
  q.eyes = eyes(q.root, 0xff2a1a, [[-0.07, 1.03, -0.9], [0.07, 1.03, -0.9]], 0.035);
  q.kind = 'quad'; return q;
}
export function makeLlorona() { // a weeping woman in a white gown, long black hair over her face, floating
  const white = [0.95, 0.95, 0.97], hair = [0.05, 0.04, 0.05], skin = [0.82, 0.84, 0.86];
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.86, emissive: 0x334455 });
  const g = [painted(new THREE.ConeGeometry(0.62, 1.6, 9, 1, true).translate(0, 0.85, 0), white), B(0.42, 0.5, 0.3, 0, 1.55, 0, white),
    B(0.32, 0.36, 0.32, 0, 1.9, 0, skin), B(0.38, 0.6, 0.1, 0, 1.72, -0.17, hair), B(0.4, 0.75, 0.36, 0, 1.75, 0.04, hair), B(0.5, 0.06, 0.4, 0, 2.08, 0, hair),
    painted(new THREE.ConeGeometry(0.5, 1.3, 7, 1, true).translate(0, 1.55, 0.05), [0.9, 0.9, 0.95])];
  const root = new THREE.Group(); root.add(new THREE.Mesh(mergeGeometries(g), m));
  const arms = [];
  for (const s of [-1, 1]) { const a = limb([B(0.1, 0.62, 0.1, 0, -0.3, 0, white), B(0.07, 0.18, 0.05, 0, -0.68, 0, skin)], s * 0.26, 1.75, 0, m); root.add(a); arms.push(a); }
  const legs = [new THREE.Group(), new THREE.Group()];
  const ey = eyes(root, 0x9fd8ff, [[-0.06, 1.92, -0.23], [0.06, 1.92, -0.23]], 0.025);
  return { root, legs, arms, mats: [m], eyes: ey, kind: 'float' };
}
export function makeCucuy() { // the thing under the bed: huge, hunched, shaggy dark fur, a wide grin, yellow eyes
  const fur = [0.13, 0.1, 0.1], fur2 = [0.2, 0.15, 0.13], teeth = [0.95, 0.92, 0.8];
  const g = [B(1.0, 1.0, 0.7, 0, 1.6, 0.05, fur), B(0.8, 0.5, 0.6, 0, 0.95, 0, fur2), B(0.62, 0.55, 0.6, 0, 2.35, -0.12, fur), B(0.46, 0.12, 0.05, 0, 2.2, -0.43, [0.3, 0.02, 0.04])];
  for (let i = 0; i < 8; i++) g.push(B(0.04, 0.08, 0.03, -0.18 + i * 0.05, 2.22, -0.45, teeth));
  for (let i = 0; i < 14; i++) g.push(painted(new THREE.ConeGeometry(0.08, 0.3, 4).rotateX(-0.6 - (i % 3) * 0.2).translate(-0.45 + (i % 7) * 0.15, 2.0 + Math.floor(i / 7) * 0.2, 0.35), fur2));
  const b = person(() => 0.5, { shirt: fur, pants: fur2, boots: fur, skin: fur, bulk: 1.6, extra: g, sleeve: fur, hand: fur2 });
  b.root.children[0].geometry = mergeGeometries([B(0.01, 0.01, 0.01, 0, 0, 0, fur), ...g]); // no human face under it all
  for (const a of b.arms) { a.scale.set(1.3, 2.0, 1.3); a.position.y = 2.1; }
  for (const l of b.legs) l.scale.set(1.5, 1.1, 1.5);
  b.eyes = eyes(b.root, 0xffd21a, [[-0.14, 2.42, -0.43], [0.14, 2.42, -0.43]], 0.055);
  return { ...b, kind: 'cucuy' };
}
export function makeNahual(R) { // shapeshifter: a cloaked man in a coyote-skull mask / a lean grey coyote. Both built, one shown.
  const cloak = [0.18, 0.13, 0.12], bone = [0.9, 0.86, 0.75], grey = [0.45, 0.42, 0.38], dark = [0.2, 0.18, 0.16];
  const man = person(R, { shirt: cloak, pants: cloak, boots: dark, skin: bone, extra: [B(0.62, 1.2, 0.42, 0, 1.1, 0.02, cloak), painted(new THREE.ConeGeometry(0.1, 0.32, 4).rotateX(-Math.PI / 2).translate(0, 1.8, -0.32), bone),
    painted(new THREE.ConeGeometry(0.06, 0.2, 3).translate(-0.12, 2.06, 0), bone), painted(new THREE.ConeGeometry(0.06, 0.2, 3).translate(0.12, 2.06, 0), bone)] });
  const wbody = [B(0.3, 0.32, 0.95, 0, 0.78, 0, grey), B(0.26, 0.26, 0.3, 0, 0.92, -0.55, grey), B(0.14, 0.13, 0.3, 0, 0.88, -0.78, grey),
    painted(new THREE.ConeGeometry(0.05, 0.16, 3).translate(-0.08, 1.12, -0.55), grey), painted(new THREE.ConeGeometry(0.05, 0.16, 3).translate(0.08, 1.12, -0.55), grey),
    B(0.08, 0.08, 0.55, 0, 0.82, 0.68, dark), B(0.34, 0.06, 0.6, 0, 0.97, -0.05, dark)];
  const wolf = quad(R, { body: wbody, len: 0.95, hgt: 0.64, leg: 0.64, col: grey, col2: dark });
  const root = new THREE.Group(); root.add(man.root, wolf.root); wolf.root.visible = false;
  const me = eyes(man.root, 0xff8a1a, [[-0.07, 1.84, -0.2], [0.07, 1.84, -0.2]], 0.03), we = eyes(wolf.root, 0xff8a1a, [[-0.07, 0.96, -0.72], [0.07, 0.96, -0.72]], 0.03);
  return { root, man, wolf, legs: man.legs, arms: man.arms, mats: [...man.mats, ...wolf.mats], eyes: me, eyes2: we, kind: 'nahual' };
}
export function makeLechuza() { // an owl the size of a person with a pale woman's face, wide wings, hooked talons
  const brown = [0.42, 0.3, 0.2], cream = [0.9, 0.84, 0.72], face = [0.88, 0.86, 0.84], dark = [0.15, 0.1, 0.08];
  const g = [painted(new THREE.SphereGeometry(0.4, 7, 5).scale(1, 1.25, 0.9).translate(0, 0.5, 0), brown), painted(new THREE.SphereGeometry(0.3, 6, 4).scale(1, 1.1, 0.5).translate(0, 0.45, -0.28), cream),
    painted(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 10).rotateX(Math.PI / 2).translate(0, 0.86, -0.33), face), B(0.42, 0.3, 0.12, 0, 1.02, -0.18, dark),
    B(0.05, 0.08, 0.05, 0, 0.8, -0.38, [0.7, 0.5, 0.3]), B(0.04, 0.2, 0.04, -0.12, 0.05, 0, dark), B(0.04, 0.2, 0.04, 0.12, 0.05, 0, dark)];
  const m = mat(); const root = grounded(new THREE.Group(), 0.6); root.add(new THREE.Mesh(mergeGeometries(g), m));
  const arms = [];
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.3, 0.7, 0); const wing = new THREE.Mesh(mergeGeometries([B(1.1, 0.06, 0.5, s * 0.55, 0, 0.05, brown), B(0.9, 0.05, 0.3, s * 0.5, -0.04, 0.3, cream)]), m); w.add(wing); root.add(w); arms.push(w); }
  const ey = eyes(root, 0xffffff, [[-0.08, 0.9, -0.37], [0.08, 0.9, -0.37]], 0.03);
  return { root, legs: [new THREE.Group(), new THREE.Group()], arms, mats: [m], eyes: ey, kind: 'fly' };
}
// ---- v3: the luchador volador and La Doña (the heavyweight, still type id gordo)
export function makeVolador(R) { // a white eagle mask with a gold beak and feathered brows, a long red cape notched like wing tips
  const gold = [1, 0.8, 0.2], white = [0.97, 0.96, 0.94], red = [0.85, 0.1, 0.18], tights = pickR(R, [[0.1, 0.25, 0.75], [0.12, 0.12, 0.14], [0.85, 0.1, 0.18]]), skin = pickR(R, SKIN);
  const extra = [
    B(0.39, 0.41, 0.39, 0, 1.8, 0, white),                                   // the mask
    painted(new THREE.ConeGeometry(0.07, 0.2, 4).rotateX(-Math.PI / 2).translate(0, 1.76, -0.28), gold), // beak
    B(0.56, 0.14, 0.34, 0, 1.02, 0, gold), B(0.22, 0.18, 0.06, 0, 1.02, -0.18, [1, 0.92, 0.45]),
    B(0.1, 0.12, 0.42, 0, 1.31, 0, skin.map((v) => v * 0.92)),
  ];
  for (let i = 0; i < 4; i++) extra.push(painted(new THREE.BoxGeometry(0.2, 0.95 - i * 0.1, 0.04).translate(0, -0.45, 0).rotateZ((i - 1.5) * 0.18).rotateX(-0.2).translate((i - 1.5) * 0.14, 1.6, 0.22), i % 2 ? red : [0.65, 0.05, 0.12])); // cape feathers
  const faceExtra = [];
  for (const s of [-1, 1]) {
    faceExtra.push(painted(new THREE.BoxGeometry(0.16, 0.06, 0.03).rotateZ(s * 0.5).translate(s * 0.09, 1.88, -0.2), gold));         // feathered brows
    faceExtra.push(painted(new THREE.BoxGeometry(0.03, 0.26, 0.2).rotateZ(s * 0.6).translate(s * 0.24, 1.98, 0.02), white));           // little wing crests
    faceExtra.push(painted(new THREE.BoxGeometry(0.03, 0.18, 0.16).rotateZ(s * 0.6).translate(s * 0.26, 1.98, 0.02), gold));
  }
  const b = person(R, { shirt: skin, pants: tights, boots: [1, 0.8, 0.2], skin, bulk: 1.2, extra, faceExtra, sleeve: skin, hand: white });
  return { ...b, kind: 'volador' };
}
export function makeGordo(R) { // La Doña: a huge, proud woman in a flowered huipil, a layered skirt, a rebozo and braids with ribbons. Fun and powerful, not a caricature. Same heavyweight scale as before. The dress covers her; nothing is drawn as bare skin below the neck.
  const skin = pickR(R, SKIN);
  const huipil = pickR(R, [[0.96, 0.55, 0.18], [0.2, 0.62, 0.58], [0.85, 0.18, 0.42], [0.95, 0.88, 0.55]]); // a bright, clearly-a-blouse colour
  const yoke = pickR(R, [[0.15, 0.42, 0.48], [0.75, 0.12, 0.28], [0.2, 0.35, 0.7]]);
  const skirtA = pickR(R, [[0.72, 0.1, 0.2], [0.12, 0.38, 0.52], [0.16, 0.42, 0.36]]);
  const skirtB = pickR(R, [[0.95, 0.62, 0.14], [0.88, 0.22, 0.48], [0.2, 0.55, 0.52]]);
  const skirtC = pickR(R, [[0.14, 0.28, 0.55], [0.78, 0.12, 0.28], [0.82, 0.72, 0.18]]);
  const rebozo = pickR(R, [[0.14, 0.4, 0.46], [0.48, 0.14, 0.4], [0.68, 0.16, 0.2]]);
  const stripe = pickR(R, [[0.95, 0.75, 0.15], [0.95, 0.9, 0.75], [0.9, 0.2, 0.35]]);
  const ribbon = pickR(R, [[0.9, 0.15, 0.35], [0.95, 0.75, 0.15], [0.15, 0.58, 0.52]]);
  const hair = pickR(R, [[0.12, 0.07, 0.04], [0.2, 0.11, 0.06], [0.08, 0.05, 0.03]]);
  const flowers = [[0.95, 0.12, 0.22], [1, 0.55, 0.08], [0.9, 0.2, 0.55], [0.15, 0.4, 0.9], [0.15, 0.65, 0.25], [1, 0.9, 0.15], [0.98, 0.98, 0.95]];
  const leaf = [0.18, 0.48, 0.18];
  const m = mat(), root = grounded(new THREE.Group(), 1.2), body = new THREE.Group(); root.add(body);
  const g = [
    // a full, powerful figure — the huipil covers every bit of the torso
    painted(new THREE.SphereGeometry(0.72, 10, 8).scale(1.15, 0.95, 0.95).translate(0, 1.12, 0), huipil),
    painted(new THREE.SphereGeometry(0.55, 9, 7).scale(1.25, 0.9, 1.0).translate(0, 1.58, 0.04), huipil),
    B(1.2, 0.7, 0.75, 0, 1.5, 0.02, huipil),
    B(0.7, 0.2, 0.62, 0, 1.86, 0, yoke), // square embroidered yoke / neckline
    // three layered, flared skirt tiers plus a light hem — a full, heavy skirt
    painted(new THREE.CylinderGeometry(1.12, 0.82, 0.46, 12).translate(0, 0.28, 0), skirtC),
    painted(new THREE.CylinderGeometry(0.96, 0.74, 0.4, 12).translate(0, 0.62, 0), skirtB),
    painted(new THREE.CylinderGeometry(0.8, 0.64, 0.38, 12).translate(0, 0.94, 0), skirtA),
    painted(new THREE.CylinderGeometry(1.15, 1.12, 0.1, 12).translate(0, 0.08, 0), [0.97, 0.95, 0.9]),
    // a proud, kind face (ordinary proportions — not a mask, not a caricature)
    B(0.48, 0.48, 0.44, 0, 2.04, -0.02, skin),
    B(0.09, 0.08, 0.03, -0.11, 2.08, -0.24, [1, 1, 1]), B(0.09, 0.08, 0.03, 0.11, 2.08, -0.24, [1, 1, 1]),
    B(0.045, 0.045, 0.02, -0.11, 2.075, -0.255, [0.12, 0.08, 0.06]), B(0.045, 0.045, 0.02, 0.11, 2.075, -0.255, [0.12, 0.08, 0.06]),
    B(0.09, 0.1, 0.08, 0, 1.98, -0.23, skin.map((v) => v * 0.9)),
    B(0.16, 0.035, 0.03, 0, 1.9, -0.23, [0.72, 0.35, 0.38]),
    // dark hair, a center part, two long braids with ribbons
    painted(new THREE.SphereGeometry(0.3, 8, 6).scale(1.2, 0.9, 1.1).translate(0, 2.24, 0.04), hair),
    B(0.02, 0.22, 0.3, 0, 2.24, -0.08, skin),
  ];
  // flower embroidery on the huipil: little blossoms and leaves, front and sides
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2, fx = Math.sin(ang) * 0.55, fz = -0.38 + Math.cos(ang) * 0.12, fy = 1.35 + (i % 4) * 0.12;
    const fc = flowers[i % flowers.length];
    g.push(B(0.12, 0.12, 0.05, fx, fy, fz, fc));
    g.push(B(0.08, 0.05, 0.04, fx + 0.09, fy - 0.05, fz, leaf));
  }
  // rebozo shawl: draped over the shoulders, striped, hanging down the back
  g.push(B(1.45, 0.18, 0.75, 0, 1.82, 0.1, rebozo));
  g.push(B(0.6, 1.25, 0.14, -0.38, 1.12, 0.48, rebozo));
  g.push(B(0.6, 0.09, 0.16, -0.38, 1.12, 0.48, stripe));
  g.push(B(0.6, 0.09, 0.16, -0.38, 0.7, 0.48, stripe));
  // braids
  for (const sd of [-1, 1]) {
    g.push(painted(new THREE.CylinderGeometry(0.08, 0.06, 1.15, 6).rotateZ(sd * 0.22).translate(sd * 0.32, 1.52, 0.32), hair));
    g.push(B(0.16, 0.11, 0.09, sd * 0.2, 2.14, 0.2, ribbon)); // ribbon at the crown
    g.push(B(0.14, 0.16, 0.09, sd * 0.48, 1.02, 0.36, ribbon)); // ribbon at the tip
  }
  body.add(new THREE.Mesh(mergeGeometries(g), m));
  const legs = [], arms = [];
  for (const sd of [-1, 1]) {
    // little shoes peeking from under the hem; legs stay for the walk cycle
    const l = limb([B(0.22, 0.28, 0.26, 0, -0.16, 0, skirtC), B(0.24, 0.1, 0.32, 0, -0.34, -0.04, [0.2, 0.12, 0.08])], sd * 0.28, 0.22, 0, m); root.add(l); legs.push(l);
    const a = limb([
      B(0.24, 0.3, 0.24, 0, -0.12, 0, huipil), // short huipil sleeve
      painted(new THREE.CylinderGeometry(0.13, 0.11, 0.42, 7).translate(0, -0.42, 0), skin),
      B(0.16, 0.16, 0.16, 0, -0.68, 0, skin),
    ], sd * 0.85, 1.72, 0, m); body.add(a); arms.push(a);
  }
  return addHealthBar({ root, body, legs, arms, mats: [m], kind: 'gordo' });
}

function addHealthBar(model) {
  const { root } = model;
  // a health bar over her head (unlit, always faces the camera)
  const bar = new THREE.Group(); bar.position.y = 2.75;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.16), new THREE.MeshBasicMaterial({ color: 0x220810, transparent: true, opacity: 0.75, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.1).translate(0.62, 0, 0), new THREE.MeshBasicMaterial({ color: 0xff3d5a, transparent: true, depthTest: false })); fg.position.x = -0.62; // (transparent too, so it draws after the backing)
  bg.renderOrder = 6; fg.renderOrder = 7; bar.add(bg, fg); root.add(bar);
  return { ...model, bar, barFg: fg };
}
ENEMY_MAKERS.volador = makeVolador; ENEMY_MAKERS.gordo = makeGordo;

// Pigments in the Blender library are multiplied by these linear RGB dyes.
// Keep the old makers available immediately, including during a failed load.
function costume(type, R) {
  const skin = pickR(R, SKIN), white = [1, .97, .87], gold = [1, .56, .055], red = [.88, .032, .066];
  const black = [.043, .032, .066], blue = [.013, .21, .62], teal = [.009, .47, .392];
  const colors = [red, blue, teal, [.55, .041, .64], [.98, .123, .392], [1, .31, .026]];
  switch (type) {
    case 'luchador': {
      const mask = pickR(R, colors);
      const trim = pickR(R, [white, gold, teal, red]);
      return [skin, mask, trim === mask ? white : trim, pickR(R, [black, blue, mask])];
    }
    case 'volador': return [skin, white, red, pickR(R, [blue, black, red])];
    case 'mariachi': return [skin, R() < .5 ? black : white, pickR(R, [red, teal, gold])];
    case 'granjero': return [skin, pickR(R, [red, blue, gold]), red];
    case 'padre': return [skin, pickR(R, [[.33, .058, .47], black, red])];
    case 'gordo': return [skin, pickR(R, colors), pickR(R, [gold, red]), pickR(R, [blue, teal]), pickR(R, [black, red, teal])];
    default: return [];
  }
}

export function makeEnemy(type, R, cast) {
  if (!cast?.[type] || (type === 'nahual' && !cast.wolf)) return ENEMY_MAKERS[type](R);
  const kind = { chupacabra: 'quad', lechuza: 'fly', llorona: 'float' }[type] || type;
  const model = rig(cast[type], costume(type, R), kind);
  if (type === 'nahual') {
    const wolf = rig(cast.wolf, [], 'quad'), root = new THREE.Group();
    root.add(model.root, wolf.root);
    wolf.root.visible = false;
    grounded(model.root, .44);
    grounded(wolf.root, .34, .59);
    return { ...model, root, man: model, wolf, mats: [...model.mats, ...wolf.mats],
      lod(far) { model.lod(far); wolf.lod(far); } };
  }
  if (type !== 'llorona') {
    const radius = { gordo: 1.2, lechuza: .6, cucuy: .7, luchador: .54, volador: .53, chupacabra: .34 }[type] || .44;
    grounded(model.root, radius, type === 'chupacabra' ? .62 : radius);
  }
  if (type === 'volador' || type === 'luchador') model.cape = model.mesh.skeleton.bones[5];
  return type === 'gordo' ? addHealthBar(model) : model;
}

// ---- the town's harmless locals: street dogs and the elote man
const DOG_COATS = [[[0.72, 0.52, 0.3], [0.95, 0.88, 0.75]], [[0.2, 0.17, 0.15], [0.75, 0.6, 0.42]], [[0.9, 0.82, 0.62], [0.98, 0.95, 0.9]], [[0.55, 0.35, 0.2], [0.3, 0.2, 0.12]], [[0.6, 0.58, 0.55], [0.9, 0.9, 0.88]], [[0.82, 0.6, 0.3], [0.45, 0.3, 0.18]]];
export function makeDog(i = 0, cast) {
  if (cast?.dog) {
    const dog = rig(cast.dog, DOG_COATS[i % DOG_COATS.length], 'dog');
    const bones = dog.mesh.skeleton.bones;
    grounded(dog.root, 0.2, 0.44);
    return { ...dog, legs: bones.slice(1, 5), head: bones[5], tail: bones[6], phase: i * 1.7 };
  }
  // a skinny low-poly mutt: faces -Z, legs swing, tail wags, the head dips to sniff
  const [coat, patch] = DOG_COATS[i % DOG_COATS.length], m = mat(), root = grounded(new THREE.Group(), 0.2, 0.44);
  const body = [B(0.24, 0.24, 0.62, 0, 0.5, 0, coat), B(0.2, 0.06, 0.3, 0, 0.62, -0.05, patch), B(0.2, 0.2, 0.22, 0, 0.6, -0.32, coat)];
  root.add(new THREE.Mesh(mergeGeometries(body), m));
  const head = new THREE.Group(); head.position.set(0, 0.66, -0.4);
  head.add(new THREE.Mesh(mergeGeometries([B(0.2, 0.18, 0.2, 0, 0.04, -0.06, coat), B(0.12, 0.1, 0.16, 0, 0.0, -0.22, patch), B(0.05, 0.04, 0.03, 0, 0.03, -0.31, [0.08, 0.06, 0.06]),
    painted(new THREE.ConeGeometry(0.05, 0.12, 3).translate(-0.07, 0.17, -0.03), coat), painted(new THREE.ConeGeometry(0.05, 0.12, 3).translate(0.07, 0.17, -0.03), coat),
    B(0.03, 0.03, 0.02, -0.05, 0.08, -0.165, [0.05, 0.05, 0.05]), B(0.03, 0.03, 0.02, 0.05, 0.08, -0.165, [0.05, 0.05, 0.05])]), m));
  root.add(head);
  const tail = new THREE.Group(); tail.position.set(0, 0.58, 0.3); tail.add(new THREE.Mesh(painted(new THREE.BoxGeometry(0.04, 0.04, 0.26).translate(0, 0.04, 0.12).rotateX(-0.6), coat), m)); root.add(tail);
  const legs = [];
  for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) { const l = limb([B(0.06, 0.4, 0.07, 0, -0.2, 0, coat), B(0.07, 0.04, 0.09, 0, -0.4, -0.02, patch)], sx * 0.08, 0.42, sz * 0.24, m); root.add(l); legs.push(l); }
  return { root, legs, head, tail, phase: i * 1.7 };
}
export function makeEloteCart() { // a little steel cart with a striped umbrella, a pot of steaming corn, chili, lime and mayo; the vendor beside it
  const m = mat(), root = grounded(new THREE.Group(), 0.9, 0.62);
  const steel = [0.78, 0.8, 0.82], dark = [0.2, 0.2, 0.22], corn = [1, 0.85, 0.25], husk = [0.62, 0.78, 0.35];
  const g = [B(1.3, 0.7, 0.7, 0, 0.75, 0, steel), B(1.36, 0.06, 0.76, 0, 1.12, 0, [0.6, 0.62, 0.65]), B(1.3, 0.25, 0.04, 0, 0.6, -0.36, [0.95, 0.3, 0.5]),
    painted(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 5).translate(0.55, 1.6, 0.25), [0.85, 0.85, 0.85]),
    painted(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10).rotateZ(Math.PI / 2).translate(-0.6, 0.22, 0.32), dark), painted(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10).rotateZ(Math.PI / 2).translate(0.6, 0.22, 0.32), dark),
    B(0.06, 0.06, 0.7, -0.75, 0.95, 0.55, [0.85, 0.85, 0.85]),                                            // handle
    painted(new THREE.CylinderGeometry(0.26, 0.24, 0.32, 10).translate(-0.3, 1.3, 0), steel),           // the pot
    B(0.12, 0.18, 0.12, 0.25, 1.24, -0.12, [0.85, 0.12, 0.1]), B(0.12, 0.14, 0.12, 0.42, 1.22, -0.12, [0.96, 0.95, 0.9]), // chili, mayo
    painted(new THREE.SphereGeometry(0.06, 5, 4).translate(0.3, 1.2, 0.15), [0.45, 0.8, 0.25]), painted(new THREE.SphereGeometry(0.06, 5, 4).translate(0.42, 1.2, 0.18), [0.45, 0.8, 0.25])];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.push(painted(new THREE.CylinderGeometry(0.045, 0.05, 0.34, 6).rotateZ(0.3 * Math.cos(a)).rotateX(0.3 * Math.sin(a)).translate(-0.3 + Math.cos(a) * 0.1, 1.55, Math.sin(a) * 0.1), corn)); }
  for (let i = 0; i < 4; i++) g.push(painted(new THREE.CylinderGeometry(0.04, 0.045, 0.3, 6).rotateZ(Math.PI / 2).translate(0.05, 1.19, 0.12 - i * 0.09), i % 2 ? corn : husk)); // a few on the grill
  root.add(new THREE.Mesh(mergeGeometries(g), m));
  const umb = new THREE.Group(); umb.position.set(0.55, 2.65, 0.25);
  const panels = []; for (let i = 0; i < 8; i++) panels.push(painted(new THREE.ConeGeometry(1.15, 0.45, 2, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? [1, 1, 1] : [0.95, 0.2, 0.25]));
  for (let i = 0; i < 16; i++) {
    const a = (i + .5) * Math.PI / 8;
    const scallop = new THREE.CircleGeometry(.224, 7, Math.PI, Math.PI).translate(0, -.222, 1.124).rotateY(a);
    panels.push(painted(scallop, (i & 2) ? [1, .96, .78] : [.93, .07, .13]));
  }
  umb.add(new THREE.Mesh(mergeGeometries(panels), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }))); // eight panels, one mesh
  root.add(umb);
  // the vendor: white apron, straw hat, a big mustache. Arms move (fanning the grill, holding up an elote).
  const v = person(() => 0.3, { shirt: [0.92, 0.3, 0.3], pants: [0.25, 0.3, 0.45], boots: [0.25, 0.18, 0.12], skin: SKIN[2],
    extra: [B(0.46, 0.6, 0.04, 0, 1.05, -0.17, [0.98, 0.98, 0.98]), painted(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 12).translate(0, 2.0, 0), [0.95, 0.82, 0.45]),
      painted(new THREE.CylinderGeometry(0.18, 0.2, 0.2, 10).translate(0, 2.1, 0), [0.95, 0.82, 0.45]), B(0.22, 0.06, 0.04, 0, 1.72, -0.2, [0.12, 0.08, 0.06])],
    armExtra: [[painted(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 6).translate(0, -0.62, -0.05), corn)], [B(0.22, 0.02, 0.16, 0, -0.6, -0.08, [0.6, 0.45, 0.25])]] });
  v.root.position.set(-0.2, 0, 0.75); v.root.rotation.y = Math.PI; root.add(v.root);
  return { root, vendor: v, umb };
}
// a little speech bubble (sprite) for shouts: the elote man's calls, the volador's ¡ÁGUILA!
export function makeBubble(text, { color = '#2a1420', bg = '#fff8f0', w = 2.4 } = {}) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const x = cv.getContext('2d');
  x.fillStyle = bg; x.strokeStyle = color; x.lineWidth = 8;
  x.beginPath(); x.roundRect ? x.roundRect(8, 8, 496, 112, 40) : x.rect(8, 8, 496, 112); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(230, 116); x.lineTo(256, 152); x.lineTo(282, 116); x.closePath(); x.fill(); x.beginPath(); x.moveTo(230, 120); x.lineTo(256, 152); x.lineTo(282, 120); x.stroke();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 64; x.font = `bold ${fs}px VT323, "Arial Black", sans-serif`;
  while (x.measureText(text).width > 460 && fs > 30) { fs -= 4; x.font = `bold ${fs}px VT323, "Arial Black", sans-serif`; }
  x.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(w, w * 160 / 512, 1); sp.renderOrder = 8;
  return sp;
}
// where a leap will land: a pulsing ring on the ground
export function makeLandRing(color = 0xff3040) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  g.add(ring, fill); g.userData = { ring, fill }; return g;
}
ENEMY_MAKERS.chupacabra = makeChupacabra; ENEMY_MAKERS.llorona = makeLlorona; ENEMY_MAKERS.cucuy = makeCucuy; ENEMY_MAKERS.nahual = makeNahual; ENEMY_MAKERS.lechuza = makeLechuza;

// ---- the supply truck: a white pickup cab with a maroon bed, a black roof rack, a mattress up top, a washer
// leaning off the dropped tailgate, chairs and boxes, all tied down with yellow rope. Faces -Z.
// Add the baked seats, grille, axles and wheel hubs to the existing chassis
// without adding draws or changing any of the vehicle's attachment points.
export function fitTrim(vehicle, shape) {
  const body = vehicle.root.children[0];
  const trim = shape.near.toNonIndexed();
  const c = trim.attributes.color;
  const paint = new THREE.Float32BufferAttribute(new Float32Array(c.count * 3), 3);
  for (let i = 0; i < c.count; ++i) paint.setXYZ(i, c.getX(i), c.getY(i), c.getZ(i));
  trim.setAttribute('color', paint);
  const original = body.geometry;
  if (original.attributes.wheel && !trim.attributes.wheel) {
    // The original delivery GLB predates wheel IDs. Only the four hub
    // assemblies sit outside the axle ends at this height.
    const pos = trim.attributes.position, ids = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (Math.abs(x) > 1.03 && Math.hypot(pos.getY(i) - .42, z - (z < 0 ? -1.85 : 1.6)) < .3)
        ids[i] = 1 + Number(x > 0) + 2 * Number(z > 0);
    }
    trim.setAttribute('wheel', new THREE.BufferAttribute(ids, 1));
  }
  body.geometry = mergeGeometries([original, trim]);
  original.dispose();
}

function tagWheels(parts) {
  for (const part of parts) {
    const ids = new Uint8Array(part.attributes.position.count).fill(part.userData.wheel || 0);
    part.setAttribute('wheel', new THREE.BufferAttribute(ids, 1));
  }
}

export function makeTruck() {
  const white = [0.94, 0.94, 0.92], maroon = [0.62, 0.1, 0.16], black = [0.08, 0.08, 0.09], glass = [0.18, 0.24, 0.3], chrome = [0.75, 0.76, 0.8], tire = [0.1, 0.1, 0.1], rope = [1, 0.85, 0.15];
  const g = [
    B(1.9, 0.55, 1.4, 0, 0.95, -2.0, white), B(1.92, 0.25, 0.1, 0, 0.75, -2.72, chrome), B(1.4, 0.2, 0.06, 0, 1.0, -2.71, black), // hood, bumper, grille
    B(0.22, 0.14, 0.06, -0.72, 1.05, -2.72, [1, 1, 0.8]), B(0.22, 0.14, 0.06, 0.72, 1.05, -2.72, [1, 1, 0.8]),
    B(1.9, 1.35, 1.25, 0, 1.35, -0.75, white), B(1.92, 0.5, 1.0, 0, 1.75, -0.72, glass), B(1.7, 0.5, 0.06, 0, 1.75, -1.4, glass), // cab, windows, windshield
    B(1.94, 0.12, 0.06, 0, 1.15, -1.2, maroon), // a red stripe at the door
    B(1.9, 0.7, 2.7, 0, 0.95, 1.25, maroon), B(1.6, 0.06, 2.6, 0, 1.0, 1.25, [0.25, 0.08, 0.1]), B(1.92, 0.08, 2.72, 0, 1.32, 1.25, [0.5, 0.08, 0.12]), // bed
    B(1.9, 0.08, 0.7, 0, 0.62, 2.95, maroon), // the tailgate, dropped open
    B(1.94, 0.12, 4.6, 0, 0.55, 0.15, black), // chassis
  ];
  for (const x of [-.9, .9]) for (const z of [-1.85, 1.6]) {
    for (const [r, width, sides, color] of [[.42, .32, 10, tire], [.2, .34, 8, chrome]]) {
      const part = painted(new THREE.CylinderGeometry(r, r, width, sides).rotateZ(Math.PI / 2).translate(x, .42, z), color);
      part.userData.wheel = 1 + Number(x > 0) + 2 * Number(z > 0);
      g.push(part);
    }
  }
  // roof rack: posts up from the bed rails and a frame over the cab
  for (const [x, z] of [[-0.92, -0.2], [0.92, -0.2], [-0.92, 2.5], [0.92, 2.5], [-0.92, 1.1], [0.92, 1.1]]) g.push(B(0.07, 1.25, 0.07, x, 1.95, z, black));
  for (const z of [-0.2, 1.1, 2.5]) g.push(B(1.92, 0.07, 0.07, 0, 2.55, z, black));
  for (const x of [-0.92, 0.92]) g.push(B(0.07, 0.07, 3.6, x, 2.55, 0.85, black));
  g.push(B(1.92, 0.06, 0.06, 0, 1.6, 2.5, black));
  // cargo: mattress on the rack, a striped one leaning, a washer off the back, chairs, boxes, a little tv
  g.push(B(1.85, 0.25, 2.2, 0, 2.72, 0.7, [0.95, 0.95, 0.98]), B(1.87, 0.08, 2.22, 0, 2.62, 0.7, [0.2, 0.3, 0.75]));
  g.push(painted(new THREE.BoxGeometry(1.5, 1.1, 0.2).rotateX(-0.5).translate(0.1, 2.0, 2.3), [0.8, 0.82, 0.9]));
  for (let i = 0; i < 5; i++) g.push(painted(new THREE.BoxGeometry(1.52, 0.08, 0.21).rotateX(-0.5).translate(0.1, 1.6 + i * 0.2, 2.3 - i * 0.1), i % 2 ? [0.95, 0.6, 0.65] : [0.75, 0.82, 0.95]));
  g.push(painted(new THREE.BoxGeometry(0.75, 0.95, 0.72).rotateX(0.35).translate(0.45, 1.2, 3.05), [0.92, 0.92, 0.85]), painted(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10).rotateX(Math.PI / 2 + 0.35).translate(0.45, 1.25, 3.42), [0.4, 0.45, 0.5]));
  g.push(B(0.5, 0.08, 0.5, -0.45, 1.6, 0.6, [0.9, 0.2, 0.45]), B(0.5, 0.6, 0.08, -0.45, 1.9, 0.85, [0.9, 0.2, 0.45]), B(0.05, 0.5, 0.05, -0.65, 1.35, 0.4, black), B(0.05, 0.5, 0.05, -0.25, 1.35, 0.4, black));
  g.push(B(0.6, 0.5, 0.5, 0.4, 1.6, 0.3, [0.7, 0.55, 0.35]), B(0.5, 0.4, 0.45, 0.45, 2.05, 0.35, [0.65, 0.5, 0.3]), B(0.45, 0.35, 0.35, -0.5, 1.55, 1.6, [0.25, 0.25, 0.28]));
  // yellow rope criss-crossing the load
  for (const [ax, ay, az, bx, by, bz] of [[-0.95, 1.35, 0, 0.95, 2.85, 1.6], [0.95, 1.35, 0, -0.95, 2.85, 1.6], [-0.95, 1.35, 2.4, 0.9, 1.7, 3.2], [-0.95, 2.6, -0.2, 0.95, 2.6, 2.5]]) {
    const len = Math.hypot(bx - ax, by - ay, bz - az), geo = new THREE.BoxGeometry(0.035, 0.035, len);
    const o = new THREE.Object3D(); o.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); o.lookAt(bx, by, bz); o.updateMatrix(); geo.applyMatrix4(o.matrix); g.push(painted(geo, rope));
  }
  tagWheels(g);
  const root = grounded(new THREE.Group(), 1.3, 3.0); root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  const show = new THREE.Group(); show.position.set(0, 3.6, 0.7); root.add(show); // the gun on offer spins up here
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.8, fog: false })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.3; show.add(ring);
  return { root, show, ride: suspension(root.children[0], .9, .42, -1.85, 1.6) };
}

// ---- EL TORO: an open 4x4 with bull horns on the grille, a roll cage and a gun on a post in the back. Faces -Z.
export function makeJeep() {
  const body = [.045, .36, .38], body2 = [.018, .26, .31], black = [.026, .022, .034], horn = [0.95, 0.9, 0.78], red = [0.85, 0.15, 0.2];
  const g = [B(1.9, 0.55, 3.8, 0, 0.85, 0, body), B(1.8, 0.4, 1.2, 0, 1.25, -1.2, body2), B(1.6, 0.25, 0.08, 0, 1.0, -1.92, black), B(1.94, 0.1, 3.84, 0, 1.13, 0, red),
    B(0.25, 0.4, 0.4, -0.4, 1.2, 0.0, black), B(0.5, 0.08, 0.4, -0.4, 1.0, 0.0, black), B(0.25, 0.4, 0.4, 0.4, 1.2, 0.0, black), B(0.5, 0.08, 0.4, 0.4, 1.0, 0.0, black), // seats
    B(0.32, 0.035, 0.035, 0.4, 1.32, -0.62, [0.75, 0.76, 0.8])]; // shotgun seat grab handle
  for (const s of [-1, 1]) { const h = new THREE.ConeGeometry(0.08, 0.7, 5); h.rotateZ(s * -1.2); h.translate(s * 0.45, 1.25, -2.0); g.push(painted(h, horn)); }
  for (const [x, z] of [[-1, -1.25], [1, -1.25], [-1, 1.25], [1, 1.25]]) {
    const tyre = painted(new THREE.CylinderGeometry(.5, .5, .38, 10).rotateZ(Math.PI/2).translate(x, .5, z), black);
    tyre.userData.wheel = 1 + Number(x > 0) + 2 * Number(z > 0);
    g.push(tyre);
  }
  for (const [x, z] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) g.push(B(0.07, 1.1, 0.07, x, 1.65, z, black));
  g.push(B(1.9, 0.07, 0.07, 0, 2.2, -0.5, black), B(1.9, 0.07, 0.07, 0, 2.2, 0.5, black), B(0.07, 0.07, 1.0, -0.9, 2.2, 0, black), B(0.07, 0.07, 1.0, 0.9, 2.2, 0, black));
  g.push(painted(new THREE.CylinderGeometry(0.1, 0.12, 0.8, 6).translate(0, 1.5, 1.15), black)); // gun post
  tagWheels(g);
  const root = grounded(new THREE.Group(), 1.35, 2.4); root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  const turret = new THREE.Group(); turret.position.set(0, 1.95, 1.15); root.add(turret);
  const tj = [
    B(0.28, 0.24, 0.65, 0, 0, -0.05, [0.4, 0.42, 0.25]),
    B(0.32, 0.06, 0.56, 0, 0.14, -0.05, black),
    B(0.58, 0.38, 0.04, 0, 0.1, -0.42, [0.4, 0.42, 0.25]),
    B(0.14, 0.18, 0.22, -0.21, -0.02, -0.02, [0.35, 0.37, 0.22]),
    B(0.32, 0.04, 0.04, 0, -0.02, 0.32, black),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tj.push(painted(new THREE.CylinderGeometry(0.024, 0.024, 0.85, 8).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.036, 0.02 + Math.sin(a) * 0.036, -0.78), [0.55, 0.57, 0.62]));
  }
  tj.push(painted(new THREE.CylinderGeometry(0.072, 0.072, 0.1, 10).rotateX(Math.PI / 2).translate(0, 0.02, -1.1), black));
  turret.add(new THREE.Mesh(mergeGeometries(tj), mat()));
  turret.userData.muzzle = new THREE.Vector3(0, 0.02, -1.205);
  return { root, turret, ride: suspension(root.children[0]) };
}

// ---- grenades and projectiles
export function makeSticky() { // la pegajosa: a glowing blue spiky ball
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0x3fd8ff })));
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), new THREE.MeshBasicMaterial({ color: 0x9ff4ff, wireframe: true, transparent: true, opacity: 0.7 })));
  return g;
}
export function makeRocket() {
  const g = new THREE.Group();
  const body = [
    painted(new THREE.CylinderGeometry(0.06, 0.06, 0.54, 8).rotateX(Math.PI / 2), [0.38, 0.42, 0.24]),
    painted(new THREE.ConeGeometry(0.064, 0.18, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.36), [1, 0.62, 0.1]),
    painted(new THREE.BoxGeometry(0.18, 0.015, 0.12).translate(0, 0, 0.22), [0.24, 0.26, 0.28]),
    painted(new THREE.BoxGeometry(0.015, 0.18, 0.12).translate(0, 0, 0.22), [0.24, 0.26, 0.28]),
  ];
  g.add(new THREE.Mesh(mergeGeometries(body), mat()));
  const plumeOuter = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.48, 7).rotateX(Math.PI / 2).translate(0, 0, 0.51), new THREE.MeshBasicMaterial({ color: 0xff6a18, transparent: true, opacity: 0.85 }));
  const plumeCore = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6).rotateX(Math.PI / 2).translate(0, 0, 0.42), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }));
  g.add(plumeOuter, plumeCore);
  return g;
}
export function makeNeedle() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.38, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.14), new THREE.MeshBasicMaterial({ color: 0xff4fc0 })));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 5).rotateX(Math.PI / 2).translate(0, 0, 0.11), new THREE.MeshBasicMaterial({ color: 0xa2289a })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 5).rotateX(Math.PI / 2).translate(0, 0, -0.04), new THREE.MeshBasicMaterial({ color: 0xffd4f6 })));
  return g;
}
export function makeBleedRing() { // over a downed friend: a ring that empties as the bleed-out clock runs
  const g = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0x220810, transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide }));
  const fg = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0xff3d5a, depthTest: false, side: THREE.DoubleSide }));
  bg.renderOrder = 6; fg.renderOrder = 7; g.add(bg, fg);
  const cross = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(0.1, 0.36), new THREE.PlaneGeometry(0.36, 0.1)]), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, side: THREE.DoubleSide })); cross.renderOrder = 7; g.add(cross);
  g.userData.fg = fg; g.userData.k = 1;
  return g;
}
export function setBleed(ring, k) {
  k = Math.max(0, Math.min(1, k)); if (Math.abs(ring.userData.k - k) < 0.01) return; ring.userData.k = k;
  const fg = ring.userData.fg; fg.geometry.dispose(); fg.geometry = new THREE.RingGeometry(0.34, 0.42, 32, 1, Math.PI / 2, Math.max(0.001, Math.PI * 2 * k));
  fg.material.color.setRGB(1, 0.24 + 0.6 * k, 0.35 * k);
}

// ---- La Michoacana chili peppers and their powers (all original art)
export function makeChile(color = [0.9, 0.15, 0.12]) {
  const c = color, dark = c.map((v) => v * 0.65), shine = c.map((v) => Math.min(1, v * 1.25 + 0.08));
  const body = painted(new THREE.ConeGeometry(0.22, 0.82, 7).translate(0, 0.41, 0), c);
  const tip = painted(new THREE.SphereGeometry(0.1, 6, 4).translate(0, 0.03, 0.02), dark);
  const mid = painted(new THREE.SphereGeometry(0.22, 7, 5).translate(0, 0.26, 0), shine);
  const stem = painted(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 5).translate(0.03, 0.9, 0), [0.22, 0.42, 0.14]);
  const leaf = B(0.22, 0.04, 0.11, 0.14, 0.9, 0, [0.28, 0.62, 0.2]);
  return new THREE.Mesh(mergeGeometries([body, tip, mid, stem, leaf]), mat());
}

// A festive carnival mallet: round candy-striped head, a little chile on top, a gold star on the face.
// An original shape — not a rectangular mascot mallet from any other game.
export function makeFiestaMallet() {
  const wood = [0.45, 0.28, 0.12], woodD = [0.32, 0.18, 0.08];
  const stripeA = [0.95, 0.15, 0.2], stripeB = [1, 0.85, 0.15], star = [1, 0.82, 0.2], chile = [0.15, 0.7, 0.25];
  const g = [
    B(0.09, 1.15, 0.09, 0, 0.5, 0, wood),
    B(0.12, 0.08, 0.12, 0, 0.04, 0, woodD),
    painted(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 10).translate(0, 1.18, 0), stripeA),
    painted(new THREE.TorusGeometry(0.33, 0.05, 6, 12).translate(0, 1.18, 0), stripeB),
    painted(new THREE.TorusGeometry(0.22, 0.045, 6, 12).translate(0, 1.18, 0), stripeB),
    painted(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10).translate(0, 1.38, 0), stripeB),
    painted(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10).translate(0, 0.98, 0), stripeB),
    painted(new THREE.ConeGeometry(0.08, 0.22, 6).translate(0, 1.52, 0), chile),
    painted(new THREE.CylinderGeometry(0.02, 0.025, 0.08, 5).translate(0, 1.66, 0), [0.2, 0.4, 0.12]),
    B(0.16, 0.16, 0.05, 0, 1.18, -0.34, star),
    B(0.06, 0.26, 0.05, 0, 1.18, -0.34, star),
    B(0.26, 0.06, 0.05, 0, 1.18, -0.34, star),
  ];
  const root = new THREE.Group();
  root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  return root;
}

// Stylized water horse: a rushing wave given a mane, a snout and a curling tail.
export function makeWaterHorse() {
  const body = [0.25, 0.7, 1], foam = [0.85, 0.95, 1], deep = [0.08, 0.35, 0.75], mane = [0.55, 0.88, 1];
  const g = [
    B(0.55, 0.45, 1.3, 0, 0.5, 0, body),
    B(0.4, 0.35, 0.7, 0, 0.7, -0.7, body),
    B(0.28, 0.22, 0.4, 0, 0.72, -1.05, deep),
    B(0.12, 0.1, 0.22, 0, 0.68, -1.28, foam),
    B(0.08, 0.18, 0.08, -0.1, 0.92, -0.85, foam),
    B(0.08, 0.18, 0.08, 0.1, 0.92, -0.85, foam),
    B(0.18, 0.55, 0.12, 0, 1.05, -0.35, mane),
    B(0.14, 0.4, 0.1, 0.12, 1.0, -0.1, mane),
    B(0.14, 0.45, 0.1, -0.12, 1.05, 0.15, mane),
    B(0.12, 0.35, 0.1, 0, 0.95, 0.4, foam),
    B(0.22, 0.18, 0.35, 0, 0.28, 0.7, deep),
    B(0.3, 0.22, 0.25, 0.05, 0.45, 0.95, body),
    B(0.12, 0.28, 0.12, 0.18, 0.7, 1.05, foam),
  ];
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(mergeGeometries(g), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.78, depthWrite: false }));
  root.add(mesh);
  root.userData.mesh = mesh;
  return root;
}

// Oak tepache barrel lying sideways along X so rotating around X rolls it down the stairs along Z.
export function makeBarrel() {
  const wood = [0.56, 0.34, 0.16], darkWood = [0.4, 0.22, 0.1], iron = [0.16, 0.16, 0.19], froth = [0.98, 0.8, 0.22], crown = [0.22, 0.65, 0.24];
  const g = [
    painted(new THREE.CylinderGeometry(0.42, 0.42, 0.96, 12).rotateZ(Math.PI / 2), wood),
    painted(new THREE.CylinderGeometry(0.38, 0.38, 1.0, 12).rotateZ(Math.PI / 2), darkWood),
    painted(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 12).rotateZ(Math.PI / 2).translate(-0.34, 0, 0), iron),
    painted(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 12).rotateZ(Math.PI / 2).translate(0.34, 0, 0), iron),
    painted(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 8).translate(0, 0.42, 0), froth),
    painted(new THREE.ConeGeometry(0.07, 0.18, 5).translate(0, 0.52, 0), crown),
  ];
  const root = grounded(new THREE.Group(), 0.55);
  root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  return root;
}

// Thick molten Salsa Valentina puddle painted across a doorway or staircase step.
export function makeSalsaPuddle(radius = 1.75) {
  const mk = (r, color, opacity, y) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    m.position.y = y;
    m.renderOrder = 2;
    return m;
  };
  const root = new THREE.Group();
  const base = mk(radius, 0xb8160c, 0.84, 0.04);
  const core = mk(radius * 0.68, 0xee3b12, 0.9, 0.05);
  const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius, 18).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  rim.position.y = 0.045; rim.renderOrder = 2;
  root.add(base, core, rim);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, d = radius * (0.28 + (i % 3) * 0.18);
    const seed = mk(0.08, 0xffd24a, 0.9, 0.055);
    seed.position.x = Math.cos(a) * d; seed.position.z = Math.sin(a) * d;
    root.add(seed);
  }
  root.userData.mats = root.children.map((c) => ({ mat: c.material, op: c.material.opacity }));
  return root;
}

// A chunk of what used to be somebody: three blocks at odd angles, with the colour baked into the vertices.
// Cheap enough to throw eight of them at a time when an enemy comes apart.
export function makeGib(color = [0.8, 0.3, 0.2], size = 0.22, seed = 0) {
  const lit = color.map((v) => Math.min(1, v * 1.3 + 0.04)), dark = color.map((v) => v * 0.55);
  const a = seed * 1.9, b = seed * 2.7;
  const g = [
    painted(new THREE.BoxGeometry(size, size * 0.72, size * 0.86).rotateY(a).rotateX(b), color),
    painted(new THREE.BoxGeometry(size * 0.64, size * 0.5, size * 0.68).rotateZ(a * 1.4).translate(size * 0.38, size * 0.24, -size * 0.18), lit),
    painted(new THREE.BoxGeometry(size * 0.52, size * 0.42, size * 0.44).rotateY(-b * 1.2).translate(-size * 0.34, -size * 0.2, size * 0.3), dark),
  ];
  return new THREE.Mesh(mergeGeometries(g), mat());
}

// Deployed one-shot tactical field (Carpa Escudo / Regenerador / Chispa EMP).
export function makeEquipField(kind, radius = 3.4) {
  const root = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.3, 0.16, 6).translate(0, 0.08, 0),
    new THREE.MeshBasicMaterial({ color: kind === 'burbuja' ? 0x52e6ff : kind === 'regenerador' ? 0x4dff9e : 0x7b7dff }),
  );
  root.add(base);
  if (kind === 'burbuja') {
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshBasicMaterial({ color: 0x52e6ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    );
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshBasicMaterial({ color: 0x9ef4ff, wireframe: true, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    dome.position.y = 0.6; wire.position.y = 0.6;
    root.add(dome, wire);
    root.userData.dome = dome;
  } else {
    const col = kind === 'regenerador' ? 0x4dff9e : 0x7892ff;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.18, radius, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.position.y = 0.06;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: col, fog: false }),
    );
    core.position.y = 0.42;
    root.add(ring, core);
    root.userData.core = core; root.userData.ring = ring;
  }
  return root;
}
