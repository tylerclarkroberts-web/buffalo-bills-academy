import * as T from 'three';
import { height } from '../../../server/valley/land.js';
import { caseFiles } from '../../../server/valley/mystery.js';
import { Facets } from './facets.js';

export const caseShotMs = 5000;
const { sin, cos, PI } = Math;
const iron = 0x344051,
  steel = 0x89a0a8,
  black = 0x191c2a,
  rust = 0x98412e;
const oak = 0xa3643e,
  brass = 0xffb338,
  paper = 0xffe4ae,
  red = 0xd53722,
  mint = 0x8ffff7;
const sides = [-1, 1];

function cable(f, points, color = black, r = 0.05) {
  for (let i = 1; i < points.length; i++) f.rod(points[i - 1], points[i], r, r, color);
}

function radio(f, bulbs, x, y, z) {
  f.box(x, y, z, 1.5, 0.91, 0.53, iron);
  f.box(x, y, z + 0.27, 1.4, 0.8, 0.05, rust);
  for (let i = -2; i <= 2; i++) f.box(x - 0.32, y + 0.115 * i, z + 0.31, 0.53, 0.066, 0.05, black);
  bulbs.box(x + 0.29, y + 0.15, z + 0.31, 0.52, 0.19, 0.07, paper);
  for (let j = 0; j < 8; j++) f.box(x + 0.08 + 0.06 * j, y + 0.2, z + 0.35, 0.02, 0.062, 0.01, iron);
  for (const s of sides) {
    f.box(x + 0.68 * s, y, z + 0.26, 0.09, 0.93, 0.22, steel);
    const k = x + 0.29 + s * 0.17;
    f.rod([k, y - 0.15, z + 0.3], [k, y - 0.15, z + 0.43], 0.11, 0.1, black, 10);
    f.box(k, y - 0.126, z + 0.43, 0.025, 0.12, 0.028, paper, s * 0.62);
  }
  cable(
    f,
    [
      [x - 0.36, y + 0.43, z],
      [x - 0.33, y + 0.66, z],
      [x + 0.33, y + 0.66, z],
      [x + 0.36, y + 0.43, z],
    ],
    steel
  );
  f.rod([x - 0.62, y + 0.41, z], [x - 1.06, y + 2.05, z], 0.041, 0.019, steel);
  bulbs.oval(x - 1.06, y + 2.05, z, 0.08, 0.08, 0.08, mint, 5, 3);
}

function cart(f, bulbs) {
  for (let i = -4; i <= 4; i++) f.box(i * 0.7, 0, 0, 0.33, 0.22, 1.64, oak, 0.14 * sin(i));
  for (const s of sides) {
    f.box(0.1, 0.14, s * 0.55, 6.3, 0.13, 0.12, steel);
    const x = s * 0.77;
    f.rod([x, 0.52, 0.3], [x, 0.52, 0.7], 0.36, 0.36, black, 12);
    f.rod([x, 0.52, 0.7], [x, 0.52, 0.73], 0.23, 0.23, steel, 10);
    f.rod([x, 0.52, 0.73], [x, 0.52, 0.82], 0.1, 0.1, rust, 6);
    f.box(s * 1.02, 1.2, 0.53, 0.15, 0.92, 0.1, steel, -s * 0.19);
  }
  f.box(0, 1.13, 0, 2.14, 0.89, 1.03, rust);
  f.box(0, 0.76, 0, 2.21, 0.19, 1.16, iron);
  f.box(0, 1.59, 0, 2.58, 0.16, 1.26, iron);
  for (let i = -1; i <= 1; i++) f.box(i * 0.43, 1.18, 0.53, 0.22, 0.52, 0.06, brass, -0.52);
  radio(f, bulbs, 0.21, 2.12, 0.16);
  cable(f, [
    [0.83, 1.99, 0.42],
    [1.4, 1.57, 0.65],
    [1.62, 0.38, 0.54],
    [2.16, 0.16, 0.68],
    [2.62, 0.1, 1.36],
  ]);
}

function punchClock(f, bulbs) {
  // Carved dial under a crust of faceted amber, with a pair of duplicate timecards.
  for (let i = 0; i < 13; i++) {
    const x = 1.36 * cos(i * 2.4);
    f.rod([x, -0.3, 0.08], [x * 1.38, 0.52 + 2.22 * sin(i) ** 2, 0.12], 0.54, 0.02, i % 2 ? brass : 0xc76518, 5);
  }
  f.box(0, 1.47, 0.15, 1.84, 2.81, 0.61, 0x69423a);
  f.box(0, 1.56, 0.49, 1.7, 2.59, 0.11, 0xc18545);
  for (const [r, z, c] of [
    [0.84, 0.6, iron],
    [0.74, 0.72, brass],
    [0.69, 0.79, paper],
  ])
    f.rod([0, 2.18, 0.51], [0, 2.18, z], r, r, c, 18);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    f.box(0.58 * sin(a), 2.18 + 0.58 * cos(a), 0.81, 0.04, 0.132, 0.028, black, -a);
  }
  f.rod([0, 2.18, 0.84], [-0.17, 2.52, 0.84], 0.047, 0.032, black);
  f.rod([0, 2.18, 0.86], [0.24, 2.64, 0.86], 0.036, 0.023, red);
  bulbs.oval(0, 2.18, 0.89, 0.079, 0.079, 0.062, mint);
  f.box(0, 1.25, 0.61, 1.43, 0.19, 0.21, black);
  for (const s of sides) {
    const x = s * 0.31;
    f.box(x, 0.9, 0.76, 0.49, 0.69, 0.045, paper);
    f.box(x, 1.13, 0.79, 0.4, 0.091, 0.016, red);
    for (let j = 0; j < 4; j++) f.box(x, 0.99 - j * 0.087, 0.79, 0.34, 0.029, 0.014, iron);
    f.box(x - 0.12, 0.64, 0.79, 0.071, 0.071, 0.014, black);
  }
}

function station(f, bulbs) {
  for (let j = -4; j <= 4; j++) f.box(0, 1.71 + j * 0.35, -0.13, 4.6, 0.33, 0.34, j % 2 ? oak : 0x81442e);
  f.box(0, 3.41, 0, 5.26, 0.28, 2.43, 0x304946, 0.06);
  f.box(0, 3.32, 1.19, 5.21, 0.16, 0.14, 0x437665, 0.06);
  f.box(0, 1, 0.41, 4.67, 0.2, 1.61, oak);
  for (const s of sides) {
    f.box(s * 2.14, 1.5, 0.52, 0.25, 3.95, 0.34, iron);
    f.box(s * 1.59, 1.83, 0.18, 0.72, 1.6, 0.29, 0x2a5552);
    for (let j = 0; j < 4; j++) f.box(s * 1.59, 1.47 + j * 0.26, 0.34, 0.62, 0.078, 0.09, steel);
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.61,
      y = 2.08 + i * 0.14;
    f.box(x, y, 0.23, 0.54, 0.81, 0.06, paper, -i * 0.09);
    f.box(x, y + 0.34, 0.27, 0.22, 0.13, 0.04, brass);
    for (let j = 0; j < 5; j++) f.box(x, y + 0.18 - j * 0.084, 0.28, 0.38, 0.027, 0.03, iron, -i * 0.09);
    f.box(x + 0.08, y - 0.22, 0.31, 0.28, 0.089, 0.04, red, 0.26);
  }
  for (let j = 0; j < 5; j++) f.box(0.46 + j * 0.02, 1.145 + 0.082 * j, 0.69, 1.21, 0.08, 0.72, j % 2 ? paper : oak);
  f.rod([-1.11, 3.29, 0.68], [-1.11, 2.88, 0.68], 0.053, 0.053, black);
  f.rod([-1.11, 2.97, 0.68], [-1.11, 2.72, 0.68], 0.12, 0.33, 0x4a7e71, 8);
  bulbs.oval(-1.11, 2.72, 0.68, 0.18, 0.18, 0.18, paper);
}

function wreck(f, bulbs) {
  // Match the camp lift's yellow uprights and segmented arch, torn away
  // across the crown where the return wire used to run.
  for (const s of sides) {
    f.box(2.38 * s, 1.39, -0.22, 0.58, 4.38 + s * 1.98, 1.5, iron, s * 0.17);
    f.box(2.38 * s, 1.39, 0.55, 0.34, 4.39 + s * 1.98, 0.06, brass, s * 0.17);
    for (let i = 0; i < (s < 0 ? 2 : 4); i++)
      f.box(s * (2.56 - i * 0.17), 0.42 + i * 0.99, 0.64, 0.4, 0.29, 0.14, black, -0.22);
    f.box(s * 1.4, 0.35, 0, 2.58, 0.19, 1.66, rust, 0.24 * s);
  }
  for (let j = 0; j < 19; j++) {
    if (j >= 5 && j <= 9) continue;
    const a = (j * PI) / 18,
      x = 2.52 * cos(a),
      y = 0.61 + 2.52 * sin(a);
    f.box(x, y, 0.55, 0.69, 0.39, 0.69, j % 2 ? iron : steel, a);
    const light = j === 4 || j === 10;
    (light ? bulbs : f).box(x, y, 0.92, 0.34, 0.15, 0.084, light ? mint : rust, a);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 0.38;
    f.box(-1.16 + i * 0.64, 0.24 + 0.28 * cos(i * 3), 0.63, 0.82, 0.39, 0.61, iron, a);
    f.box(-1.16 + i * 0.64, 0.24 + 0.28 * cos(i * 3), 0.97, 0.39, 0.23, 0.14, brass, a);
  }
  cable(
    f,
    [
      [-0.43, 3.12, 0.77],
      [-0.1, 3.1, 1.02],
      [0.21, 2.82, 1.1],
      [0.31, 2.47, 1.21],
    ],
    rust,
    0.085
  );
  cable(
    f,
    [
      [1.88, 2.23, 0.81],
      [1.46, 2.08, 0.88],
      [1.26, 1.43, 1],
      [0.66, 1.01, 1.21],
      [0.46, -0.21, 1.39],
    ],
    black,
    0.08
  );
  cable(
    bulbs,
    [
      [-0.04, 2.9, 1.08],
      [-0.14, 2.62, 1.09],
      [0.02, 2.59, 1.1],
      [-0.02, 2.4, 1.09],
    ],
    mint,
    0.022
  );
}

function returnLine(f, bulbs) {
  f.box(0, 1.18, 0, 2.26, 2.62, 0.85, iron);
  f.box(0, 1.21, 0.41, 2.08, 2.33, 0.12, black);
  f.box(0, 2.45, 0, 2.61, 0.21, 1.39, rust);
  f.box(0, 1.01, 0.53, 2.23, 0.14, 1, steel);
  radio(f, bulbs, 0, 1.54, 0.65);
  for (const s of sides) {
    f.box(s * 1.58, 1.21, 0.41, 0.85, 2.31, 0.19, rust);
    for (let j = 0; j < 5; j++) f.box(s * 1.58, 1.4 + 0.14 * j, 0.51, 0.61, 0.059, 0.13, iron);
    f.box(s * 1.6, 0.81, 0.52, 0.47, 0.47, 0.06, brass, PI / 4);
    f.box(s * 1.6, 0.85, 0.56, 0.071, 0.27, 0.04, black);
    f.box(s * 1.6, 0.64, 0.56, 0.071, 0.071, 0.04, black);
    cable(
      f,
      [
        [s * 0.51, 1.12, 0.79],
        [s * 0.61, 0.79, 1.09],
        [s * 0.91, 0.36, 1.34],
        [s * 1.74, 0.14, 1.83],
        [s * 2.21, -0.21, 2.97],
      ],
      s > 0 ? rust : black,
      0.087
    );
  }
}

// Wide shot, then a reverse-angle detail. Keep both compositions high enough
// in frame for captions. The dial, paperwork and split cable get their own cuts.
const shots = [
  [cart, 1.59, 4.3, 0.21, 2.13, 1.91],
  [punchClock, 1.52, 4.7, 0, 1.78, 2.93],
  [station, 1.93, 5.4, 0, 2.13, 2.1],
  [wreck, 1.9, 6.2, 0.52, 2.52, 2.95],
  [returnLine, 1.54, 4.6, 0.11, 1.64, 1.94],
];

function makeSite(site, index) {
  const group = new T.Group();
  const facets = new Facets(),
    bulbs = new Facets();
  const [build] = shots[index];
  build(facets, bulbs);
  const body = new T.Mesh(
    facets.geometry(),
    new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      emissive: 0x211d1a,
    })
  );
  const light = new T.Mesh(bulbs.geometry(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  group.add(body, light);
  // The Glasswood crystal leans forward over the ledge.
  const z = site.z - (build === station ? 0.96 : 1.72);
  group.position.set(site.x, height(site.x, z), z);
  return { site, group, light };
}

function cutaway(film, origin, reduced, camera, center) {
  const [, level, wide, x, y, near] = shots[film.index];
  const progress = (performance.now() - film.start) / caseShotMs;
  const detail = !reduced && progress >= 1;
  const t = reduced ? 0.5 : Math.max(0, Math.min(1, progress - (detail ? 1 : 0)));
  const ease = t * t * (3 - 2 * t);
  const zoom = Math.max(1, Math.min(1.65, 0.98 / camera.aspect));
  const dir = film.index % 2 ? -1 : 1;
  const reach = zoom * (detail ? near : wide) * (1.13 - 0.13 * ease);
  const angle = dir * (detail ? -0.25 + 0.18 * ease : 0.53 - 0.41 * ease);
  center.copy(origin);
  center.x += detail ? x : 0;
  center.z += detail ? 0.69 : 0.2;
  center.y += (detail ? y : level) - reach * 0.081;
  camera.position.copy(center);
  camera.position.x += reach * sin(angle);
  camera.position.z += reach * cos(angle);
  camera.position.y += reach * (detail ? 0.15 : 0.34 - 0.25 * ease);
}

export function makeMystery(scene) {
  const sites = caseFiles.map(makeSite);
  for (const { group } of sites) scene.add(group);
  return (s, view, dt, camera, center) => {
    const film = view.discovery;
    const me = s.players.find((p) => p.id === s.me);
    const signal = s.nodes.find((n) => n.kind === 'case');
    for (let i = 0; i < sites.length; i++) {
      const { group, light, site } = sites[i];
      const active = signal?.id === site.id;
      const playing = film?.index === i && !view.film && !view.preview;
      const hidden = i === sites.length - 1 && !active && (s.home.dossier ?? 0) <= i;
      group.visible = playing || (!hidden && (me.x - site.x) ** 2 + (me.z - site.z) ** 2 < 210 ** 2);
      if (!group.visible) continue;
      light.visible = active || playing;
      light.material.color.setScalar(view.reduced ? 1 : 0.73 + 0.27 * sin(s.time * 3));
      if (playing) cutaway(film, group.position, view.reduced, camera, center);
    }
  };
}
