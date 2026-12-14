import * as T from 'three';
import { medic } from '../../../server/valley/catalog.js';
import { surface, plots } from '../../../server/valley/land.js';
import { acidSeep, acidFizz, freightCart } from './freight.js';
import { Facets } from './facets.js';
import { campsites, furnishing } from './campsites.js';
import { blade, crystal, fern } from './landscape.js';
import { stationFinish } from './fieldMaterials.js';
import { campFern } from './gorgeFlora.js';
import { foliageAtlas, sheet } from './foliageAtlas.js';

const timber = 0x8c4826, oak = 0xc47c3f, iron = 0x364157, steel = 0x7892a2;
const gold = 0xffaa26, ivory = 0xffecaa, ink = 0x272032, red = 0xbd312a, bright = 0x83fff0;
const { sin, cos, PI } = Math, sides = [-1, 1];

function clock(f, x, y, z, r, side) {
  for (const [depth, size, tint] of [[0, 1.05, iron], [0.11, 1, gold], [0.16, 0.87, ivory]]) {
    f.oval(x, y, z + side * depth, r * size, r * size, 0.12, tint, 24, 10);
  }
  for (let j = 0; j < 12; j++) {
    const a = j * PI / 6;
    f.box(x + sin(a) * r * 0.71, y + cos(a) * r * 0.71, z + side * 0.259, 0.066, 0.18 * r, 0.04, ink, -a);
  }
  for (const k of sides) f.rod([x, y, z + side * 0.31], [x + r * k * 0.51, y + r * (k === 1 ? 0.21 : 0.54), z + side * 0.31], 0.049, 0.027, k > 0 ? red : ink);
}

function pole(f, x, z, h) {
  f.rod([x, -0.08, z], [x, h, z], 0.084, 0.057, timber);
  f.box(x, h, z, 0.35, 0.53, 0.35, 0xffec81);
  f.box(x, h - 0.29, z, 0.42, 0.09, 0.42, iron);
  f.rod([x, h + 0.26, z], [x, h + 0.47, z], 0.36, 0.066, iron, 4);
}

function fence(f, x, z, w) {
  for (const s of sides) {
    f.box(x + w * s, 0.55, z, 0.19, 1.15, 0.2, timber);
    f.box(x, 0.62 + s * 0.25, z, 2 * w, 0.16, 0.15, oak);
  }
}

// A pair of work lights and the surveyor's abandoned luggage frame the first view.
function platform(f, plants) {
  for (const s of sides) {
    pole(f, s * 5.1, 2, 3.73);
    if (s > 0) fence(f, s * 7.3, 1.8, 1.86);
    const x = s * 6.6;
    f.box(x, 0.69, 4, 2.24, 1.38, 1.77, timber);
    for (const side of sides) {
      f.box(x + side * 0.91, 0.68, 4, 0.133, 1.45, 1.84, steel);
      f.box(x, 0.69 + side * 0.55, 4.91, 2.28, 0.154, 0.081, oak);
    }
    f.box(x, 0.75, 4.93, 1.8, 0.16, 0.085, oak, s * 0.59);
    for (let j = 0; j < 3; j++) {
      const p = x + s * (2 + j * 0.27);
      f.rod([p, 0, 4], [p + s * 0.78, 1.85 + j * 0.57, 4.11], 0.47, 0.064, j === 1 ? 0x32ced0 : 0x23a496, 5);
    }
    for (let j = s < 0 ? 3 : 0; j < 7; j++) {
      campFern(plants, new T.Vector3(s * (5.12 + 3.7 * sin(j * 7) ** 2), 0, j * 1.42 - 1), 1.07 + 0.28 * cos(j));
    }
    // Old iron gantry. The walking boot is straight down the track.
    const gx = s * 4.3;
    f.box(gx, 3.86, -9, 0.47, 7.72, 0.53, iron);
    f.rod([gx, 4.4, -9], [s * 1.67, 7.15, -9], 0.22, 0.22, timber);
    for (let j = 0; j < 6; j++) f.box(gx, 0.55 + j * 0.61, -8.67, 0.54, 0.29, 0.16, gold, s * 0.23);
    f.box(gx, 0.29, -9, 1.09, 0.58, 1.13, steel);
    f.box(gx, 4.06, -8.61, 0.85, 0.83, 0.34, iron);
    f.oval(gx, 4.06, -8.37, 0.32, 0.32, 0.16, bright);
    for (let j = 0; j < 3; j++) {
      const z = -6 - j * 6;
      const h = 5.3 + j * 1.2;
      const start = s * (10 + j * 1.74);
      f.rod([start, -0.03, z], [start + s * 1.29, h, z], 0.34, 0.19, timber, 7);
      campFern(plants, new T.Vector3(start + s * 1.29, h, z), 3.75 + .43 * sin(start), true);
      campFern(plants, new T.Vector3(start, 0, z), 1.76);
    }
  }
  f.box(0, 7.31, -9, 9.77, 0.54, 0.79, iron);
  f.box(0, 7.31, -8.55, 3.17, 1.78, 0.29, timber);
  f.box(0, 7.31, -8.39, 2.93, 1.57, 0.08, 0x243439);
  f.box(-0.62, 7.31, -8.3, 0.22, 1.22, 0.084, ivory);
  f.box(-0.76, 7.76, -8.3, 0.39, 0.21, 0.081, ivory, 0.46);
  f.box(0.75, 7.31, -8.3, 0.211, 1.22, 0.089, ivory);
  for (let j = -1; j < 2; j++) f.box(0.43, 7.31 + j * 0.51, -8.3, 0.86, 0.19, 0.082, ivory);
  for (let i = 0; i < 300; i++) {
    const a = i * 2.4, r = 2.81 + 10 * (sin(i * 423.54) * 0.5 + 0.5);
    f.oval(sin(a) * r, 0.009, cos(a) * r, 0.048 + (i % 8) * 0.02, 0.032, 0.081, [0xb7874e, 0xf5cd83, 0xcb9655][i % 3], 4, 3);
  }
}

function medicTent(f) {
  const { x, z } = medic;
  const canvas = 0xfff3d6, mint = 0x65cfa9, teal = 0x107564, pink = 0xe9767c;
  const box = (dx, y, dz, ...args) => f.box(x + dx, y, z + dz, ...args);
  box(0, .08, 0, 4.6, .16, 3.8, oak);
  box(0, 1.24, -1.74, 4.2, 2.4, .1, canvas);
  for (const s of sides) {
    box(s * 2.05, 1.24, 0, .09, 2.4, 3.52, canvas);
    box(s * 1.16, 2.85, 0, 2.64, .17, 4.1, canvas, -s * .44);
    box(s * 1.16, 2.85, 2.06, 2.64, .22, .1, teal, -s * .44);
    box(s * 1.86, 1.28, 1.76, .46, 2.5, .29, mint, s * .15);
    box(s * 1.86, 1.19, 1.76, .51, .14, .34, gold);
    box(0, 3.55, s * 2.09, 1.14, 1.14, .12, teal);
    for (const w of [.26, .83]) box(0, 3.55, s * 2.17, w, 1.09 - w, .06, canvas);
  }
  // Hikari leans on the counter in her Bug Center uniform.
  const skin = 0xffd9bb, rose = 0xc95469, cream = 0xfffaf5;
  const oval = (dx, y, dz, ...args) => f.oval(x + dx, y, z + dz, ...args);
  oval(0, 1.03, .2, .47, .64, .32, mint);
  oval(0, 1.44, .26, .19, .24, .19, skin);
  for (const s of sides) {
    oval(s * .35, 1.36, .31, .21, .21, .21, mint);
    f.rod([x + s * .4, 1.34, z + .35], [x + s * .47, 1.19, z + .74], .16, .115, mint, 8);
    oval(s * .45, 1.21, .76, .14, .12, .12, cream);
    oval(s * .4, 1.2, .93, .13, .09, .19, skin);
    box(s * .13, 1.39, .52, .14, .31, .05, cream, -s * .78);
    oval(s, 1.34, 1, .15, .23, .15, s > 0 ? mint : red);
    box(s, 1.58, 1, .19, .1, .19, canvas);
  }
  oval(0, 1.29, .54, .07, .08, .04, gold);
  oval(0, 1.99, .16, .59, .61, .5, rose, 12, 8);
  oval(0, 1.93, .39, .48, .48, .41, skin, 16, 10);
  for (const s of sides) {
    oval(s * .46, 1.98, .41, .12, .37, .19, pink);
    oval(s * .18, 1.92, .765, .055, .087, .035, 0x542b3c);
    oval(s * .18 - .012, 1.95, .798, .018, .022, .012, cream);
    oval(s * .28, 1.82, .704, .07, .036, .023, 0xf28c86);
    box(s * .045, 1.755, .776, .102, .025, .02, rose, s * .35);
    oval(s * .25, 2.25, .57, .24, .21, .17, pink, 10, 6, -.07);
    f.rod([x + s * .22, 2.53, z + .38], [x + s * .35, 2.79, z + .4], .028, .02, teal);
    oval(s * .35, 2.79, .4, .055, .062, .055, mint);
  }
  oval(-.085, 2.26, .64, .215, .195, .16, 0xf88c92, 10, 6, -.085);
  for (let i = 0; i < 6; i++) {
    const dx = .51 + .035 * (i % 2);
    oval(dx, 1.82 - i * .11, .51 + .05 * i, .124 - .008 * i, .11, .1, i % 2 ? pink : rose);
  }
  oval(.54, 1.3, .78, .104, .053, .1, gold);
  oval(0, 2.49, .34, .44, .2, .33, cream, 12, 6);
  box(0, 2.5, .638, .57, .22, .07, cream);
  for (const w of [.06, .18]) box(0, 2.5, .682, w, .24 - w, .025, teal);
  box(0, .57, 1, 2.9, 1, .73, teal);
  box(0, 1.08, 1, 3.1, .13, .94, oak);
}

function elevator(f) {
  f.box(0, 0.15, 0, 5.7, 0.3, 4.02, steel);
  f.box(0, 2.65, 0.31, 4.96, 5.31, 0.28, iron);
  f.box(0, 2.55, 0, 4.42, 4.45, 0.2, 0x0e6a77);
  for (const s of sides) {
    f.box(s * 2.46, 3.64, 0, 0.52, 7.28, 3.68, iron);
    f.box(s * 2.46, 3.6, -1.85, 0.29, 7.18, 0.16, 0xe68723);
    for (let j = 0; j < 5; j++) {
      f.box(s * 2.46, 0.76 + j * 1.44, -1.96, 0.33, 0.32, 0.1, ink, 0.33);
      f.box(s * 2.46, 1.4 + j * 1.44, -1.96, 0.32, 0.085, 0.14, steel);
    }
    for (let i = 0; i < 2; i++) {
      const x = s * (1.41 + i * 0.36);
      f.rod([x, 5, 0], [x, 10, 0], 0.09, 0.09, iron);
    }
  }
  f.box(0, 5.26, 0, 5.69, 0.89, 3.84, timber);
  f.box(0, 6.57, 0, 5.68, 0.34, 3.87, iron);
  f.box(0, 9.86, 0, 4.4, 0.32, 1.28, iron);
  for (const s of sides) {
    f.rod([s * 2.44, 6.31, -1.33], [s * 1.62, 9.93, -0.4], 0.16, 0.16, steel);
    f.rod([s * 2.44, 6.31, 1.33], [s * 1.62, 9.93, 0.4], 0.16, 0.16, steel);
  }
  clock(f, 0, 6.14, -2.09, 1.29, -1);
  f.box(-2.45, 1.45, -2.14, 0.9, 1.26, 0.42, red);
  f.box(-2.45, 1.64, -2.39, 0.71, 0.46, 0.11, ivory);
  f.box(-2.45, 1.23, -2.39, 0.65, 0.11, 0.11, ink);
  f.box(-2.45, 2.19, -2.13, 0.49, 0.51, 0.08, ivory);
}

const canvasColors = [
  [0xd28b3c, 0xeaab53, 0xf1bf61], [0xb1521f, 0xf1821b, 0xffc131],
  [0x076869, 0x0b9682, 0x5fd7bc], [0x623f91, 0x9b64c5, 0xda9aef],
  [0x598a91, 0xe5fff1, 0xc694ee],
  [0x180f21, 0x652247, 0xff9142],
];
function tent(f, canvas, tier) {
  const [shade, sun, flap] = canvasColors[canvas] || canvasColors[0];
  for (const s of sides) {
    f.box(s * 0.91, 1.23, 0, 0.134, 3.08, 4.07, s === 1 ? shade : sun, s * 0.66);
    const a = new T.Vector3(s * 1.81, 0, 1.94), b = new T.Vector3(0, 2.44, 1.94);
    f.tri(a, b, new T.Vector3(0, 0, 1.94), 0x522f2a);
    f.tri(a, b, new T.Vector3(s * 1.06, 0, 2.24), flap);
    f.rod([s * 1.8, 0, 2.23], [0, 2.44, 2.23], 0.064, 0.056, timber);
    f.box(s * 0.92, 1.23, 1.51, 0.17, 3.13, 0.22, ivory, s * 0.66);
  }
  f.tri(new T.Vector3(-1.81, 0, -1.94), new T.Vector3(0, 2.44, -1.94), new T.Vector3(1.81, 0, -1.94), sun);
  f.rod([0, 2.44, -2.37], [0, 2.44, 2.37], 0.081, 0.083, timber);
  if (tier >= 2) {
    f.rod([0, 2.44, -1.66], [0, 4.22, -1.66], 0.069, 0.063, iron);
    f.tri(new T.Vector3(0, 4.14, -1.66), new T.Vector3(1.52, 3.86, -1.66),
      new T.Vector3(0, 3.39, -1.66), sun);
    f.rod([0, 2.04, 2.28], [0, 2.43, 2.28], 0.03, 0.03, iron);
    f.oval(0, 1.87, 2.28, 0.17, 0.26, 0.17, ivory);
  }
  if (tier >= 3) {
    for (const s of sides) {
      f.box(s * 0.97, 1.31, -0.51, 0.17, 2.8, 1.91, iron, s * 0.66);
      for (let i = -1; i <= 1; i++)
        f.box(s * 1.07, 1.34, -0.51 + 0.58 * i, 0.05, 2.52, 0.49, 0x23708c, s * 0.66);
    }
  }
  if (tier >= 4) {
    f.rod([0, 2.46, 0.93], [0, 3.36, 0.93], 0.21, 0.16, steel);
    f.rod([0, 3.32, 0.93], [-0.69, 4.16, 1.21], 0.12, 0.86, gold, 10);
    f.rod([-0.69, 4.16, 1.21], [-1.19, 4.73, 1.43], 0.05, 0.04, iron);
    f.oval(-1.19, 4.73, 1.43, 0.15, 0.15, 0.15, bright);
  }
}

// Game heading maps to local +Z. Toes and crushed stems point down the trail.
function trail(f, kind) {
  const peat = 0x643e2c, clay = 0xdc9453, straw = 0xffd074;
  const base = (x, z, w, d) => f.oval(x, 0.023, z, w, 0.121, d, peat, 10, 4);
  if (kind === 'prints') {
    for (let j = 0; j < 4; j++) {
      const x = (j % 2 ? 1 : -1) * 0.27, z = -0.62 + j * 0.39;
      base(x, z, 0.42, 0.45);
      f.oval(x, 0.091, z, 0.36, 0.093, 0.39, clay, 9, 4);
      f.oval(x, 0.17, z - 0.072, 0.164, 0.032, 0.12, ink, 7, 3);
      for (let k = -1; k <= 1; k++) {
        f.rod([x + k * 0.112, 0.185, z + 0.059], [x + k * 0.19, 0.174, z + 0.292 - k * k * 0.08], 0.061, 0.012, ink, 5);
      }
    }
  } else if (kind === 'molt') {
    // Splayed pairs of empty plates, split along the spine.
    base(0, 0, 0.59, 0.82);
    for (const s of sides) for (let j = 0; j < 5; j++) {
      const z = 0.52 - j * 0.26, w = 1 - j * j * 0.032, x = s * 0.44 * w;
      f.rod([x, 0.12, z], [x * 0.87, 0.43 * w, z], 0.117, 0.17, 0xb96725);
      f.rod([x * 0.87, 0.43 * w, z], [s * 0.076, 0.67 * w, z - 0.13], 0.176, 0.077, j % 2 ? straw : ivory);
      if (j < 3) {
        f.rod([x, 0.22, z], [x * 1.7, 0.12, z + 0.05], 0.065, 0.048, clay);
        f.rod([x * 1.7, 0.12, z + 0.05], [x * 1.89, 0.06, z + 0.24], 0.049, 0, ivory);
      }
    }
  } else if (kind === 'nest') {
    base(0, 0, 0.86, 0.85);
    for (let i = 0; i < 20; i++) {
      const a = i * PI / 10, h = 0.14 + (i % 3) * 0.054;
      f.rod([0.78 * sin(a), h, 0.78 * cos(a)], [0.88 * sin(a + 1.26), h + 0.11, 0.88 * cos(a + 1.26)], 0.093, 0.047, [clay, timber, straw][i % 3], 4);
    }
    // Each jagged lip is open to the dark lining underneath.
    for (const [x, z, r] of [[-0.29, -0.14, 0.29], [0.27, -0.2, 0.244], [0.065, 0.32, 0.2]]) {
      const lip = (i) => new T.Vector3(x + r * sin(i * PI / 5), 0.24 + r * (i % 2 ? 1.27 : 0.72), z + r * cos(i * PI / 5));
      for (let i = 0; i < 10; i++) {
        const a = lip(i), b = lip(i + 1);
        const low = (p) => new T.Vector3(p.x, 0.26, p.z);
        f.tri(a, b, low(b), ivory);
        f.tri(a, low(a), low(b), ivory);
        f.tri(low(a), low(b), new T.Vector3(x, 0.06, z), 0xf7c982);
      }
      f.oval(x, 0.22, z, r * 0.98, 0.058, r * 0.98, 0x99582e, 8, 3);
    }
  } else {
    const gnawed = kind === 'feeding';
    base(0, 0, 0.61, 0.54);
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.31, z = -0.27 + 0.13 * i, h = gnawed ? 1.35 - i * i * 0.56 : 0.45 - i * 0.14;
      f.rod([x, 0.01, z], [x, h, z], 0.099, 0.07, 0x558028);
      f.rod([x, h, z], [x - 0.038, h + 0.139, z], 0.072, 0.013, straw);
      if (gnawed) {
        // The bite is still leaking sap. Leave the torn scraps at its foot.
        f.oval(x, h - 0.033, z + 0.081, 0.067, 0.112, 0.061, gold, 6, 4);
        f.oval(x, 0.151, 0.139 + 0.071 * i, 0.116, 0.033, 0.092, i ? 0xb6d536 : straw, 5, 3);
      } else {
        f.rod([x, h, z], [x * 1.25, 0.16, 0.83], 0.064, 0.033, 0x899039);
        f.rod([x, h, z], [x, h - 0.051, z + 0.16], 0.069, 0.062, ivory);
      }
      for (const s of sides) {
        const start = new T.Vector3(x, h * 0.46, z);
        const tip = new T.Vector3(x + s * 0.48, gnawed ? h * 0.8 : 0.12, gnawed ? z + 0.16 : 0.79);
        const rib = start.clone().lerp(tip, 0.45);
        f.rod(start.toArray(), tip.toArray(), 0.034, 0.015, straw, 4);
        for (const side of sides) {
          // A scalloped bite out of one edge, or blades flattened by a passing animal.
          let prev = start;
          for (let j = 1; j <= 6; j++) {
            const p = start.clone().lerp(tip, j / 6);
            const width = sin(j * PI / 6) * (gnawed && j === 3 && side === 1 ? 0.022 : 0.17);
            if (gnawed) p.z += width * side;
            else p.x += width * side;
            p.y -= width * 0.34;
            f.tri(prev, rib, p, side === 1 ? 0xb6d536 : 0x68a639);
            prev = p;
          }
        }
      }
    }
  }
}

// Nest the bait in a rosette of cupped leaves.
function lure(f, kind) {
  const base = new T.Vector3();
  for (let i = 0; i < 8; i++) blade(f, i * PI / 4, base, 0.86, 0.37, 0.32, 0x397139, 0xb8df4a);
  if (kind === 'pollen') {
    for (let i = 0; i < 9; i++) {
      const a = i * 2 * PI / 9;
      f.rod([0, 0.29, 0], [0.48 * sin(a), 0.49, 0.48 * cos(a)], 0.067, 0.156, i % 2 ? 0xff5797 : 0xff8771);
    }
    f.oval(0, 0.45, 0, 0.36, 0.27, 0.36, gold);
    for (let i = 0; i < 12; i++) {
      const r = 0.28 * Math.sqrt(i / 12);
      f.oval(r * sin(i * 2.4), 0.69 - r * r, r * cos(i * 2.4), 0.08, 0.095, 0.08, 0xffec42, 5, 3);
    }
  } else if (kind === 'sap') {
    f.oval(0, 0.34, 0, 0.54, 0.09, 0.54, 0xcf3f0b);
    f.rod([-0.28, 0.27, 0], [0.17, 0.95, 0], 0.24, 0.19, timber, 7);
    f.rod([0.17, 0.95, 0], [0.18, 0.97, 0], 0.148, 0.153, ivory, 7);
    for (const s of sides) {
      f.rod([0.14, 0.91, s * 0.16], [-0.01, 0.51, s * 0.23], 0.068, 0.11, gold);
      f.oval(-0.03, 0.51, s * 0.23, 0.18, 0.167, 0.16, 0xff7b04);
      f.oval(-0.09, 0.61, s * 0.34, 0.049, 0.061, 0.04, ivory, 5, 3);
    }
  } else {
    f.oval(0, 0.34, 0, 0.54, 0.08, 0.54, 0x21bceb);
    for (let i = 0; i < 6; i++) {
      const x = sin(i * 2.4), z = cos(i * 2.4), h = i ? 0.52 + 0.19 * sin(i) : 0.85;
      const tip = [i ? x * 0.33 : 0, h, i ? z * 0.33 : 0];
      f.rod([x * 0.19, 0.32, z * 0.19], tip, 0.118, 0.139, i % 2 ? bright : 0x74c7fa, 4);
      f.rod(tip, [tip[0], h + 0.134, tip[2]], 0.139, 0, 0xd8ffff, 4);
    }
  }
}

function prop(kind, canvas, tier) {
  const f = new Facets();
  switch (kind) {
    case 'portal': elevator(f); break;
    case 'acid': acidSeep(f); break;
    case 'fizz': acidFizz(f); break;
    case 'tent': tent(f, canvas, tier); break;
    case 'lamp': pole(f, 0, 0, 2.01); break;
    case 'fern': fern(f, 12, new T.Vector3(), 0.91); break;
    case 'fence': fence(f, 0, 0, 1.29); break;
    case 'pen':
      for (const s of sides) {
        fence(f, 0, s * 1.65, 1.68);
        for (const y of [0.39, 0.89]) f.box(s * 1.68, y, 0, 0.17, 0.15, 3.3, oak);
        for (const k of sides) f.box(s * 1.68, 1.16, k * 1.65, 0.24, 0.11, 0.24, gold);
        f.box(0, 0.63, s * 1.71, 1.32, 0.59, 0.11, 0x117672);
        f.oval(0, 0.63, s * 1.78, 0.11, 0.22, 0.05, gold);
        for (const k of sides) f.oval(k * 0.21, 0.69, s * 1.78, 0.15, 0.1, 0.05, ivory);
      }
      f.rod([-1.07, 0.02, -1.09], [-1.07, 0.32, -1.09], 0.31, 0.49, iron, 8);
      f.rod([-1.07, 0.32, -1.09], [-1.07, 0.34, -1.09], 0.42, 0.42, bright, 8);
      break;
    case 'cabin':
      for (let j = 0; j < 9; j++) f.box(0, 0.17 + j * 0.34, 0, 4.36, 0.33, 4.36, j % 2 ? timber : oak);
      for (const s of sides) {
        f.box(s * 1.19, 3.61, 0, 0.22, 3.22, 5.21, 0x52766e, s * 0.98);
        f.box(s * 1.37, 1.7, 2.21, 0.87, 0.94, 0.099, ivory);
        f.box(s * 1.37, 1.7, 2.29, 0.097, 1, 0.081, timber);
      }
      f.box(0, 1.19, 2.27, 1.21, 2.39, 0.12, iron);
      f.box(1.22, 4, -0.41, 0.52, 1.76, 0.54, iron);
      break;
    case 'bench':
    case 'chair': {
      const w = kind === 'bench' ? 1.34 : 0.58;
      for (const s of sides) {
        for (const j of sides) f.box(s * (w - 0.14), 0.31, j * 0.36, 0.14, 0.61, 0.14, iron);
        f.box(s * (w - 0.14), 1.14, -0.36, 0.14, 1.03, 0.14, iron);
      }
      f.box(0, 0.64, 0, w * 2, 0.19, 0.91, oak);
      f.box(0, 1.33, -0.36, w * 2, 0.54, 0.16, oak);
      break;
    }
    case 'dish':
      f.rod([0, 0, 0], [0, 2.33, 0], 0.4, 0.16, iron);
      f.rod([0, 2.26, 0], [0.42, 2.86, 0.5], 0.07, 1.32, steel, 12);
      f.rod([0.42, 2.86, 0.5], [1.02, 3.65, 1.15], 0.082, 0.034, gold);
      f.oval(1.02, 3.65, 1.15, 0.16, 0.16, 0.16, red);
      break;
    case 'photo':
      f.box(0, 0.21, 0, 1.56, 0.32, 0.76, iron);
      for (const s of sides) f.box(s * 0.88, 1.09, 0, 0.11, 2.14, 0.14, timber);
      f.box(0, 2.11, 0, 1.94, 0.14, 0.16, oak);
      for (const s of sides) f.box(0.57 * s, 1.9, 0, 0.036, 0.36, 0.035, gold);
      f.box(0, 1.21, 0, 1.59, 1.16, 0.093, ivory);
      f.box(0, 0.76, 0.057, 0.71, 0.063, 0.025, timber);
      break;
    case 'plate':
    case 'jaw':
      f.box(0, 0.25, 0, 1.58, 0.5, 1.04, iron);
      f.box(0, 0.3, 0.54, 0.71, 0.21, 0.065, gold);
      if (kind === 'plate') {
        for (let j = 0; j < 4; j++) {
          f.oval(0, 0.76 + j * 0.31, -0.11 * j, 0.81 - j * 0.064, 0.35, 0.26, j % 2 ? 0x42aa9c : 0x147880, 10, 5);
          for (const s of sides) f.oval(s * 0.39, 0.74 + j * 0.31, 0.23 - 0.11 * j, 0.084, 0.082, 0.084, gold, 6, 3);
        }
      } else for (const s of sides) {
        f.rod([s * 0.34, 0.52, 0], [s * 0.74, 1.46, 0], 0.22, 0.16, 0xad5728);
        f.rod([s * 0.74, 1.46, 0], [s * 0.16, 2.15, 0.13], 0.164, 0, ivory);
        f.rod([s * 0.59, 1.16, 0], [s * 0.18, 1.44, 0.1], 0.11, 0, ivory);
      }
      break;
    case 'trophy':
      f.box(0, 0.41, 0, 1.13, 0.85, 1.13, iron);
      f.rod([0, 0.79, 0], [0, 1.91, 0], 0.14, 0.56, gold, 10);
      for (const s of sides) f.oval(0.52 * s, 1.62, 0, 0.25, 0.33, 0.087, gold);
      break;
    case 'seat':
      f.oval(0, 0.16, 0, 1.22, 0.57, 0.94, 0x897572, 8, 4, 0.19);
      f.oval(0.32, 0.13, -0.63, 0.89, 0.87, 0.58, 0x607645, 6, 4);
      fern(f, 8, new T.Vector3(-0.77, 0.28, -0.46), 0.89);
      break;
    case 'case':
    case 'relic': {
      const echo = kind === 'case';
      const body = echo ? 0x9b4ad7 : 0x1778ab, tip = echo ? 0xffbbff : 0x8ff6ff;
      f.oval(0, 0.02, 0, 1.09, 0.55, 0.96, 0x403551, 7, 4);
      crystal(f, [0, 0, 0], [0.26, echo ? 2.9 : 2.25, 0.15], 0.55, body, tip);
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4;
        crystal(f, [0.37 * sin(a), 0.21, 0.37 * cos(a)], [sin(a), 1.32 + 0.51 * cos(a), cos(a)], 0.29, body, tip);
      }
      break;
    }
    case 'card':
      f.oval(0, 0.14, 0, 0.85, 0.51, 0.69, 0x73412b, 7, 4);
      f.oval(0, 0.94, 0, 0.67, 1.16, 0.48, 0xf68c0e, 7, 5, 0.27);
      for (const s of sides) {
        f.rod([-0.24, 0.38, s * 0.39], [0.23, 1.79, s * 0.38], 0.08, 0.026, 0xffeb61);
        for (let j = 0; j < 4; j++) {
          const x = -0.17 + j * 0.096, y = 0.61 + j * 0.29;
          f.rod([x, y, s * 0.48], [x - 0.38, y + 0.26, s * 0.36], 0.091, 0, 0xffdd42);
        }
      }
      break;
    case 'wood':
      f.rod([-0.86, 0.13, -0.31], [0.91, 0.28, 0.32], 0.25, 0.13, timber, 7);
      f.rod([-0.18, 0.19, -0.09], [0.34, 0.51, -0.65], 0.18, 0.09, oak);
      f.rod([0.25, 0.46, -0.53], [0.13, 0.68, -0.76], 0.071, 0.015, timber);
      fern(f, 5, new T.Vector3(0.61, 0.27, 0.21), 0.43);
      break;
    case 'fiber':
      fern(f, 13, new T.Vector3(), 0.86, 0x648023, 0xe3cc4d);
      for (let i = 0; i < 5; i++) {
        const a = 2.4 * i, x = 0.35 * sin(a), z = 0.35 * cos(a), y = 0.99 + 0.29 * cos(i);
        f.rod([0, 0, 0], [x, y, z], 0.043, 0.03, 0xafa03a);
        f.oval(x, y, z, 0.137, 0.29, 0.136, 0xffefb3, 6, 4);
        for (const s of sides) f.rod([x, y, z], [x + s * 0.16, y + 0.32, z], 0.075, 0, ivory);
      }
      break;
    case 'stone':
      for (const s of sides) f.oval(s * 0.29, 0.26, 0, 0.46, s < 0 ? 0.68 : 0.38, 0.55, 0xbccacc, 6, 4);
      break;
    case 'prints':
    case 'feeding':
    case 'molt':
    case 'nest':
    case 'brush':
      trail(f, kind);
      break;
    case 'pollen':
    case 'sap':
    case 'brine':
      lure(f, kind);
      break;
    case 'track':
      for (let i = 0; i < 5; i++) f.oval(sin(i * 2.4) * 0.53, 0.21, cos(i * 2.4) * 0.53, 0.11, 0.069, 0.18, bright);
      break;
    case 'resin':
      for (let i = -1; i <= 1; i++) f.rod([i * 0.2, 0.01, 0], [i * 0.51, 1.43 - i * i * 0.5, 0.04], 0.29, 0, i ? 0xf38520 : 0xffcd36, 6);
      break;
    default:
      furnishing(f, kind);
  }
  return f.geometry();
}

export function makeCamp(scene, atlas = foliageAtlas()) {
  const models = new Map(), material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const preview = new T.MeshBasicMaterial({ color: 0x7cfff1, transparent: true, opacity: 0.54 });
  const objects = new Map(), furnishings = new Map();
  const postcard = new T.PlaneGeometry(1.41, 0.88);
  const image = new T.MeshBasicMaterial({ side: T.DoubleSide });
  let snapshot = null, sea = 0;
  // Furniture stays on the flat survey pads. Share one draw across all eight
  // sites per shape and only upload transforms when an actual piece changes.
  const transform = new T.Matrix4();
  const place = ({ kind, x, z, yaw }) => {
    let batch = furnishings.get(kind);
    if (!batch) {
      if (!models.has(kind)) models.set(kind, prop(kind));
      const mesh = new T.InstancedMesh(models.get(kind), material, plots.length * 32);
      mesh.name = 'Camp ' + kind;
      scene.add(mesh);
      batch = { mesh, rows: [], used: 0 };
      furnishings.set(kind, batch);
    }
    const i = batch.used++, old = batch.rows[i];
    if (old && old.x === x && old.z === z && old.yaw === yaw) return;
    batch.rows[i] = { x, z, yaw };
    transform.makeRotationY(PI - (yaw || 0)).setPosition(x, surface(x, z, sea), z);
    batch.mesh.setMatrixAt(i, transform);
    batch.changed = true;
  };
  const release = (mesh) => {
    mesh.removeFromParent();
    mesh.dispose();
  };
  const set = (key, kind, x, z, yaw, source, plot) => {
    let item = objects.get(key);
    const model = kind === 'tent' ? 'tent:' + (plot?.canvas || 0) + ':' + (plot?.tier || 1) : kind;
    if (!models.has(model)) models.set(model, prop(kind, plot?.canvas, plot?.tier));
    if (!item) {
      const mesh = new T.Mesh(models.get(model), source === 'draft' ? preview : material);
      objects.set(key, item = { mesh });
      scene.add(mesh);
    }
    item.mesh.geometry = models.get(model);
    if (kind === 'photo' && !item.print) {
      item.print = new T.Mesh(postcard, image);
      item.print.position.set(0, 1.29, 0.061);
      item.mesh.add(item.print);
    }
    if (item.print) item.print.visible = kind === 'photo';
    const heading = PI - (yaw || 0);
    const { position } = item.mesh;
    const y = surface(x, z, sea);
    if (position.x !== x || position.z !== z || position.y !== y || item.heading !== heading) {
      position.set(x, y, z);
      item.mesh.rotation.set(0, heading, 0, 'YXZ');
      item.heading = heading;
      if (source === 'sign' || source === 'bait' || source === 'nest') {
        // Lie flat on the bank without twisting the trail off its bearing.
        const rise = (dx, dz) =>
          surface(x + dx, z + dz, sea) - surface(x - dx, z - dz, sea);
        const dx = 0.5 * sin(heading), dz = 0.5 * cos(heading);
        item.mesh.rotation.x = -Math.atan(rise(dx, dz));
        item.mesh.rotation.z = Math.atan(rise(dz, -dx) * cos(item.mesh.rotation.x));
      }
    }
    item.keep = true;
    return item;
  };
  const hub = new T.Group(), f = new Facets();
  scene.add(hub);
  hub.position.y = 1.45;
  const plants = sheet(new Facets());
  platform(f, plants);
  medicTent(f);
  const safe = new T.Mesh(new T.RingGeometry(67.79, 68, 196).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0xffcc47, transparent: true, opacity: 0.88 }));
  safe.position.y = 0.071;
  hub.add(safe);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * PI / 4, x = sin(a) * 19, z = cos(a) * 19;
    pole(f, x, z, 3.72);
    const next = a + PI / 4, endX = sin(next) * 19, endZ = cos(next) * 19;
    const path = (t) => new T.Vector3(x + t * (endX - x), 3.85 - 0.56 * sin(t * PI), z + t * (endZ - z));
    for (let k = 0; k < 13; k++) {
      // Tie the pennants to the uprights instead of stringing them through the lift.
      if (i === 7 && k >= 4 && k <= 8) continue;
      const p = path(k / 13), q = path((k + 1) / 13);
      f.rod(p.toArray(), q.toArray(), 0.026, 0.026, timber, 3);
      if (k % 2) f.tri(p, q, path((k + 0.5) / 13).add(new T.Vector3(0, -0.64, 0)), [gold, red, 0x16b9af][k % 3]);
    }
    for (let j = 0; j < 4; j++) {
      const dx = sin(a + 0.035 * (j - 1.5)), dz = cos(a + 0.035 * (j - 1.5));
      campFern(plants, new T.Vector3(dx * 21, 0, dz * 21), 1.44);
    }
  }
  const updateSites = campsites(hub, f, material);
  const updateCart = freightCart(hub);
  // Survey tram rails vanish through the camp and stop at the reversed time clock.
  for (const s of sides) {
    f.box(s * 1.14, 0.053, -25, 0.1, 0.074, 81, iron);
    f.box(s * 1.14, 0.096, -25, 0.13, 0.028, 81, steel);
  }
  for (let i = 0; i < 46; i++) {
    const z = 15 - i * 1.77;
    f.box(0, 0.012, z, 2.86 + .12 * cos(i), 0.062, 0.25, [timber, 0x75402a, 0x925835][i % 3]);
    for (const s of sides) f.box(s * 1.29, .052, z, .083, .042, .081, iron);
  }
  const station = new T.Mesh(f.geometry(), material);
  const leaves = new T.Mesh(plants.geometry(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: atlas, alphaTest: .36 }));
  leaves.name = 'Station ferns';
  stationFinish(station, leaves, scene);
  station.castShadow = station.receiveShadow = leaves.castShadow = leaves.receiveShadow = true;
  hub.add(station, leaves);
  // The thirteen brass ticks run backwards. The whole dial sits on one face,
  // so the view through the back of the lift still cuts away behind the miner.
  const dial = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec2 face;
      void main() {
        face = 2. * uv - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 face;
      void main() {
        float radius = length(face);
        float angle = atan(face.y, face.x + .00001);
        float whorl = 3. * angle - radius * 12. + time * .8;
        float ripples = cos(whorl) * .1 + cos(2. * whorl + time) * .035;
        float band = fract(4. * radius + ripples + time * .21);
        float edge = 1. - smoothstep(.006, .043, abs(radius - .96));
        float tick = smoothstep(.92, .99, cos(13. * angle - time * 1.3))
          * step(.78, radius) * step(radius, .89);
        vec3 light = vec3(.01, .14, .21) + vec3(.02, .52, .59) * (ripples + pow(band, 3.) * .65);
        light += vec3(.24, .95, .92) * (edge + pow(max(0., 1. - radius), 4.) * 3.);
        gl_FragColor = vec4(mix(light, vec3(1., .67, .19), tick), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const disc = new T.Mesh(new T.CircleGeometry(2.11, 64), dial);
  disc.position.set(0, 2.52, 17.63);
  disc.rotation.y = PI;
  hub.add(disc);
  const loops = [];
  for (let j = 0; j < 2; j++) {
    const ring = new T.Mesh(new T.RingGeometry(1.94, 2, 64, 1, j * PI * 0.5, 4.91),
      new T.MeshBasicMaterial({ color: j % 2 ? 0xd3fff8 : 0x26e0f8, side: T.DoubleSide }));
    ring.position.set(0, 2.52, 17.53 - j * 0.14);
    loops.push(ring);
    hub.add(ring);
  }
  return {
    update(s, me, draft, t, landing = false) {
      sea = s.sea || 0;
      hub.visible = Math.hypot(me.x, me.z) < 174;
      if (hub.visible) {
        updateSites(s, t);
        dial.uniforms.time.value = t;
        set('hub', 'portal', 0, 18, PI);
        loops.forEach((loop, j) => {
          loop.rotation.z = t * (j % 2 ? 1 : -1);
          loop.scale.setScalar(0.41 + 0.24 * j + sin(t * 2 + j) * 0.049);
        });
      }
      for (const o of s.plots) for (const [i, piece] of o.layout.entries()) {
        if (piece.kind === 'tent' || piece.kind === 'photo')
          set('plot:' + o.id + ':' + i, piece.kind, piece.x, piece.z, piece.yaw, 'plot', o);
        else place(piece);
      }
      for (const [kind, batch] of furnishings) {
        const { mesh, used } = batch;
        if (!used) {
          release(mesh);
          furnishings.delete(kind);
        } else if (mesh.count !== used || batch.changed) {
          mesh.count = batch.rows.length = used;
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
          batch.changed = false;
        }
        batch.used = 0;
      }
      let cart;
      for (const n of s.nodes) {
        if (n.kind === 'trace' || n.kind === 'keepsake') continue;
        if (Math.hypot(n.x - me.x, n.z - me.z) > 71) continue;
        if (n.kind === 'cart') {
          if (!landing) cart = n;
          continue;
        }
        if (n.kind === 'acid') {
          const fizz = set('fizz:' + n.id, 'fizz', n.x, n.z, t * 0.73, n.kind);
          fizz.mesh.position.y += 0.15 * sin(t * 2.7 + n.x);
        }
        const model = n.kind === 'sign' ? n.clue || 'prints' : n.kind === 'bait' ? n.bait || 'pollen' : n.kind === 'chair' ? 'seat' : n.kind;
        const yaw = n.kind === 'chair' ? -PI / 4 : n.yaw ?? n.x;
        set('node:' + n.id, model, n.x, n.z, yaw, n.kind);
      }
      updateCart(cart, s, t);
      if (draft) set('draft', draft.kind, draft.x, draft.z, draft.yaw, 'draft');
      for (const [key, item] of objects) {
        if (!item.keep) {
          item.mesh.removeFromParent();
          objects.delete(key);
        } else item.keep = false;
      }
    },
    // One in-world postcard from the overlook. No screen capture, upload or player media.
    exposePostcard(renderer) {
      if (snapshot || !hub.visible || !models.has('photo')) return;
      const camera = new T.PerspectiveCamera(47, 1.6, 0.1, 620);
      camera.position.set(-8, 9, 19);
      camera.lookAt(1, 3.17, -6);
      const hidden = [];
      scene.traverse(o => {
        if ((o.isSkinnedMesh || o.material === image) && o.visible) {
          hidden.push(o);
          o.visible = false;
        }
      });
      snapshot = new T.WebGLRenderTarget(256, 160);
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(snapshot);
        renderer.render(scene, camera);
        image.map = snapshot.texture;
        image.needsUpdate = true;
      } finally {
        renderer.setRenderTarget(previous);
        for (const o of hidden) o.visible = true;
      }
    },
    dispose() {
      snapshot?.dispose();
      image.dispose();
      postcard.dispose();
      for (const item of objects.values()) item.mesh.removeFromParent();
      for (const { mesh } of furnishings.values()) release(mesh);
      for (const g of models.values()) g.dispose();
      preview.dispose();
    },
  };
}
