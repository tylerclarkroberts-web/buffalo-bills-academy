import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { library, Anatomy } from './models.js';
import { Facets } from './facets.js';
import { dinosaurStride } from './motion.js';

const { PI, sin, cos, hypot, atan2, min, max } = Math;
const sides = [-1, 1];
const horn = 0xf2deb0,
  hoof = 0x3a302b,
  ink = 0x191720;
const clamp = (x) => min(1, max(0, x));

// Vertebrae from the tip of the tail to the base of the skull, in metres.
// Each ring gives forward position, elevation, width radius and depth radius.
// Limb measurements give hip, knee and ankle pivots in the sagittal plane.
const forms = {
  stegosaurus: {
    height: 3.72,
    length: 8.2,
    color: [0x344544, 0x63815b, 0xf5c877, 0xa53b28],
    body: [
      [-4.7, 0.929, 0.02, 0.026],
      [-4, 1.075, 0.14, 0.163],
      [-3.25, 1.264, 0.27, 0.284],
      [-2.6, 1.479, 0.4, 0.396],
      [-1.92, 1.677, 0.67, 0.645],
      [-1.23, 1.711, 0.91, 0.903],
      [-0.6, 1.66, 1.11, 0.998],
      [0.4, 1.574, 1.16, 1.041],
      [1.2, 1.608, 0.98, 0.903],
      [1.78, 1.476, 0.76, 0.662],
      [2.21, 1.317, 0.62, 0.55],
      [2.53, 1.056, 0.48, 0.482],
    ],
    neck: 8,
    head: 0.58,
    legs: [
      [0.72, 1.703, -1.24, 0.946, -0.83, 0.189, -1.4, 0.48],
      [0.77, 1.6, 1.38, 0.869, 0.94, 0.172, 1.55, 0.38],
    ],
  },
  ankylosaurus: {
    height: 2.37,
    length: 7.5,
    color: [0x433044, 0x875846, 0xdba863, 0x302934],
    body: [
      [-4.042, 0.756, 0.017, 0.021],
      [-3.44, 0.875, 0.12, 0.133],
      [-2.795, 1.029, 0.232, 0.231],
      [-2.236, 1.204, 0.344, 0.322],
      [-1.651, 1.365, 0.576, 0.525],
      [-1.058, 1.393, 0.783, 0.735],
      [-0.516, 1.351, 0.955, 0.812],
      [0.344, 1.281, 0.998, 0.847],
      [1.032, 1.309, 0.843, 0.735],
      [1.531, 1.372, 0.654, 0.539],
      [1.901, 1.414, 0.533, 0.448],
      [2.176, 1.372, 0.413, 0.392],
    ],
    neck: 8,
    head: 0.78,
    legs: [
      [0.619, 1.386, -1.066, 0.77, -0.714, 0.154, -1.204, 0.413],
      [0.662, 1.302, 1.187, 0.707, 0.808, 0.14, 1.333, 0.327],
    ],
  },
  pachycephalosaurus: {
    height: 2.91,
    length: 6.05,
    color: [0x48324f, 0x965040, 0xe1aa56, 0x292137],
    body: [
      [-3.315, 2.03, 0.021, 0.025],
      [-2.768, 2.0, 0.056, 0.056],
      [-2.235, 1.922, 0.083, 0.087],
      [-1.761, 1.845, 0.123, 0.141],
      [-1.288, 1.751, 0.181, 0.209],
      [-0.77, 1.659, 0.277, 0.281],
      [-0.266, 1.581, 0.401, 0.465],
      [0.192, 1.566, 0.392, 0.477],
      [0.636, 1.643, 0.324, 0.403],
      [1.038, 1.767, 0.256, 0.279],
      [1.35, 2.0, 0.221, 0.237],
      [1.663, 2.216, 0.197, 0.217],
      [2.094, 2.263, 0.218, 0.251],
    ],
    neck: 8,
    head: 0.65,
    legs: [[0.329, 1.597, -0.266, 1.039, 0.265, 0.132, -0.281, 0.265]],
    arm: [
      [0.253, 1.659, 0.622, 0.121],
      [0.579, 1.26, 0.406, 0.11],
      [0.599, 1.37, 0.956, 0.081],
    ],
  },
  dilophosaurus: {
    height: 3.23,
    length: 6.95,
    color: [0x183939, 0x45815c, 0xccec62, 0x153044],
    body: [
      [-3.696, 2.135, 0.023, 0.026],
      [-3.086, 2.103, 0.063, 0.059],
      [-2.491, 2.021, 0.092, 0.091],
      [-1.963, 1.94, 0.137, 0.148],
      [-1.435, 1.842, 0.201, 0.22],
      [-0.858, 1.744, 0.309, 0.295],
      [-0.297, 1.663, 0.447, 0.489],
      [0.214, 1.646, 0.437, 0.502],
      [0.709, 1.728, 0.361, 0.424],
      [1.141, 1.858, 0.285, 0.293],
      [1.474, 2.103, 0.246, 0.249],
      [1.807, 2.331, 0.219, 0.228],
      [2.272, 2.38, 0.243, 0.264],
    ],
    neck: 8,
    head: 0.61,
    legs: [[0.366, 1.679, -0.297, 1.092, 0.295, 0.139, -0.314, 0.295]],
    arm: [
      [0.282, 1.744, 0.693, 0.127],
      [0.645, 1.325, 0.452, 0.116],
      [0.668, 1.441, 1.066, 0.085],
    ],
  },
  allosaurus: {
    height: 3.99,
    length: 10.15,
    color: [0x342e3c, 0x995638, 0xf6c56a, 0x1c2032],
    body: [
      [-6.273, 1.792, 0.025, 0.036],
      [-5.42, 1.968, 0.139, 0.168],
      [-4.444, 2.096, 0.213, 0.272],
      [-3.551, 2.232, 0.344, 0.424],
      [-2.542, 2.36, 0.5, 0.608],
      [-1.492, 2.456, 0.672, 0.776],
      [-0.656, 2.432, 0.836, 0.96],
      [0.164, 2.432, 0.861, 0.976],
      [0.82, 2.464, 0.697, 0.848],
      [1.476, 2.576, 0.508, 0.616],
      [1.894, 2.896, 0.459, 0.576],
      [2.222, 3.152, 0.435, 0.52],
      [2.493, 3.2, 0.41, 0.464],
    ],
    neck: 8,
    head: 0.8,
    legs: [[0.64, 2.448, -0.672, 1.512, 0.066, 0.184, -0.648, 0.533]],
    arm: [
      [0.48, 2.47, 1.25, 0.18],
      [0.67, 1.85, 1.15, 0.14],
      [0.61, 1.75, 1.86, 0.1],
    ],
  },
  triceratops: {
    height: 3.4,
    length: 9.2,
    color: [0x286460, 0x53907d, 0xe0ba71, 0x24464a],
    body: [
      [-4.7, 1.08, 0.02, 0.03],
      [-4, 1.25, 0.14, 0.19],
      [-3.25, 1.47, 0.27, 0.33],
      [-2.6, 1.72, 0.4, 0.46],
      [-1.92, 1.95, 0.67, 0.75],
      [-1.23, 1.99, 0.91, 1.05],
      [-0.6, 1.93, 1.11, 1.16],
      [0.4, 1.83, 1.16, 1.21],
      [1.2, 1.87, 0.98, 1.05],
      [1.78, 1.96, 0.76, 0.77],
      [2.21, 2.02, 0.62, 0.64],
      [2.53, 1.96, 0.48, 0.56],
    ],
    neck: 8,
    head: 1,
    legs: [
      [0.72, 1.98, -1.24, 1.1, -0.83, 0.22, -1.4, 0.48],
      [0.77, 1.86, 1.38, 1.01, 0.94, 0.2, 1.55, 0.38],
    ],
  },
  brachiosaurus: {
    height: 11,
    length: 17.5,
    color: [0x154b5c, 0x488f8b, 0xf3ce81, 0xe8a347],
    body: [
      [-11.4, 1.55, 0.04, 0.045],
      [-9.5, 1.65, 0.19, 0.18],
      [-7.35, 2.08, 0.3, 0.3],
      [-5.6, 2.52, 0.51, 0.46],
      [-4.1, 2.81, 0.77, 0.76],
      [-3, 3.1, 1.07, 1.08],
      [-2.15, 3.32, 1.34, 1.47],
      [-0.56, 3.51, 1.68, 1.89],
      [0.99, 3.9, 1.58, 1.92],
      [1.9, 4.27, 1.24, 1.55],
      [2.54, 4.89, 1.11, 1.13],
      [3.14, 5.78, 0.9, 0.89],
      [3.6, 6.96, 0.72, 0.74],
      [3.96, 8.29, 0.53, 0.61],
      [4.26, 9.38, 0.47, 0.5],
      [4.65, 10.1, 0.41, 0.47],
      [5.02, 10.32, 0.35, 0.4],
    ],
    neck: 9,
    head: 0.88,
    legs: [
      [1, 3.48, -2.02, 1.99, -1.54, 0.31, -2.11, 0.69],
      [1.05, 4.02, 1.77, 2.1, 1.26, 0.33, 1.85, 0.61],
    ],
  },
  parasaurolophus: {
    height: 4,
    length: 9.2,
    color: [0x8a3625, 0xce7837, 0xf3d990, 0x572438],
    body: [
      [-5.45, 1.31, 0.03, 0.05],
      [-4.75, 1.48, 0.12, 0.18],
      [-3.8, 1.72, 0.24, 0.37],
      [-2.74, 1.95, 0.37, 0.58],
      [-1.83, 2.11, 0.52, 0.83],
      [-1, 2.15, 0.7, 1.05],
      [-0.31, 2.04, 0.87, 1.11],
      [0.54, 2, 0.81, 0.91],
      [1.24, 2.14, 0.6, 0.7],
      [1.65, 2.4, 0.46, 0.56],
      [1.9, 2.92, 0.32, 0.38],
      [2.22, 3.24, 0.29, 0.33],
      [2.56, 3.3, 0.28, 0.29],
    ],
    neck: 8,
    head: 0.79,
    legs: [
      [0.56, 2.2, -0.81, 1.22, -0.22, 0.16, -0.88, 0.42],
      [0.44, 2.02, 1.23, 1.11, 0.92, 0.12, 1.55, 0.21],
    ],
  },
  brontosaurus: {
    height: 16,
    length: 28.25,
    color: [0x244157, 0x548593, 0xe3c990, 0x183244],
    body: [
      [-18.12, 2.07, 0.035, 0.04],
      [-15.3, 1.9, 0.16, 0.17],
      [-12.29, 2.16, 0.28, 0.27],
      [-9.62, 2.98, 0.53, 0.57],
      [-7.03, 3.81, 0.91, 0.96],
      [-4.81, 4.37, 1.43, 1.58],
      [-2.76, 4.56, 2.05, 2.11],
      [-0.57, 4.31, 2.32, 2.48],
      [1.29, 4.31, 2.01, 2.13],
      [2.51, 4.63, 1.65, 1.67],
      [3.68, 5.54, 1.38, 1.38],
      [4.51, 6.83, 1.21, 1.14],
      [5.05, 8.44, 1.03, 0.97],
      [5.35, 10.12, 0.89, 0.85],
      [5.59, 11.79, 0.74, 0.74],
      [5.86, 13.07, 0.65, 0.67],
      [6.37, 14.19, 0.56, 0.57],
      [7.18, 14.99, 0.51, 0.52],
      [8.25, 15.25, 0.48, 0.5],
    ],
    neck: 9,
    head: 1.16,
    jaw: [-0.19, 0.3],
    legs: [
      [1.46, 4.55, -2.95, 2.55, -2.24, 0.46, -3.15, 1.02],
      [1.39, 4.22, 1.87, 2.34, 1.34, 0.42, 2.16, 0.84],
    ],
  },
  velociraptor: {
    height: 1.7,
    length: 4.14,
    color: [0x203947, 0x487886, 0xe6b265, 0x2b2226],
    body: [
      [-2.24, 1.31, 0.014, 0.016],
      [-1.87, 1.29, 0.038, 0.036],
      [-1.51, 1.24, 0.056, 0.056],
      [-1.19, 1.19, 0.083, 0.091],
      [-0.87, 1.13, 0.122, 0.135],
      [-0.52, 1.07, 0.187, 0.181],
      [-0.18, 1.02, 0.271, 0.3],
      [0.13, 1.01, 0.265, 0.308],
      [0.43, 1.06, 0.219, 0.26],
      [0.61, 1.14, 0.173, 0.18],
      [0.73, 1.29, 0.149, 0.153],
      [0.85, 1.43, 0.133, 0.14],
      [1.05, 1.46, 0.147, 0.162],
    ],
    neck: 8,
    head: 0.36,
    jaw: [-0.05, 0.098],
    legs: [[0.222, 1.03, -0.18, 0.67, 0.179, 0.085, -0.19, 0.179]],
    arm: [
      [0.171, 1.07, 0.42, 0.078],
      [0.391, 0.813, 0.274, 0.071],
      [0.405, 0.884, 0.646, 0.052],
    ],
  },
  spinosaurus: {
    height: 5.8,
    length: 14.57,
    color: [0x283d35, 0x608263, 0xe0c180, 0x162931],
    body: [
      [-8.45, 1.26, 0.028, 0.086],
      [-7.48, 1.36, 0.088, 0.52],
      [-6.4, 1.61, 0.173, 0.69],
      [-5.18, 1.88, 0.269, 0.8],
      [-4.04, 2.17, 0.45, 0.87],
      [-2.74, 2.44, 0.63, 0.87],
      [-1.41, 2.58, 0.81, 1.13],
      [-0.23, 2.57, 0.97, 1.22],
      [0.98, 2.56, 0.94, 1.19],
      [1.79, 2.64, 0.77, 0.92],
      [2.42, 2.77, 0.61, 0.62],
      [2.97, 3.02, 0.5, 0.51],
      [3.36, 3.24, 0.44, 0.458],
      [3.68, 3.25, 0.42, 0.46],
    ],
    neck: 9,
    head: 1,
    jaw: [-0.135, 0.315],
    legs: [[0.7, 2.6, -1.22, 1.56, -0.29, 0.23, -1.31, 0.58]],
    arm: [
      [0.61, 2.61, 1.74, 0.292],
      [1, 1.59, 1.29, 0.227],
      [1.01, 1.22, 2.24, 0.173],
    ],
    sail: [
      [3, 2.67],
      [4, 3.48],
      [5, 4.43],
      [6, 5.45],
      [7, 5.78],
      [8, 5.39],
      [9, 4.91],
      [10, 3.81],
      [11, 3.54],
    ],
  },
  tyrannosaurus: {
    height: 4.95,
    length: 12.4,
    color: [0x482f30, 0x9f5337, 0xe4ac6f, 0x211f2b],
    body: [
      [-7.65, 2.24, 0.03, 0.045],
      [-6.61, 2.46, 0.17, 0.21],
      [-5.42, 2.62, 0.26, 0.34],
      [-4.33, 2.79, 0.42, 0.53],
      [-3.1, 2.95, 0.61, 0.76],
      [-1.82, 3.07, 0.82, 0.97],
      [-0.8, 3.04, 1.02, 1.2],
      [0.2, 3.04, 1.05, 1.22],
      [1, 3.08, 0.85, 1.06],
      [1.8, 3.22, 0.62, 0.77],
      [2.31, 3.62, 0.56, 0.72],
      [2.71, 3.94, 0.53, 0.65],
      [3.04, 4, 0.5, 0.58],
    ],
    neck: 8,
    head: 1,
    legs: [[0.78, 3.06, -0.82, 1.89, 0.08, 0.23, -0.79, 0.65]],
  },
};

// Extrude a single continuous skin. A row follows its own bone. Both sides
// of each joint share the same painted edge, even at full neck extension.
function hide(f, points, bones, palette, count = 20) {
  const [back, flank, belly, stripe] = palette.map((n) => new T.Color(n));
  const tint = new T.Color();
  let previous;
  for (let i = 0; i < points.length; i++) {
    const [z, y, width, depth] = points[i];
    const before = points[max(i - 1, 0)],
      after = points[min(i + 1, points.length - 1)];
    const angle = atan2(after[1] - before[1], after[0] - before[0]);
    const bone = bones[i];
    const row = [];
    for (let j = 0; j < count; j++) {
      const a = (j * 2 * PI) / count,
        h = cos(a);
      const v = new T.Vector3(width * sin(a), y + depth * h * cos(angle), z - depth * h * sin(angle));
      const variation = sin(i * 31.49 + cos(a) * 81.54);
      const band = cos(PI * i + 1.4 * h + 0.31 * variation);
      tint
        .copy(flank)
        .lerp(back, clamp(h * 1.5))
        .lerp(belly, clamp(-0.23 - h * 1.6));
      tint.lerp(stripe, clamp((band - 0.25) * 2) * clamp(h * 1.5 + 0.5) * 0.88);
      tint.multiplyScalar(1 + 0.09 * variation);
      row.push({ v, bone, color: tint.clone() });
    }
    // Short flecks along the flanks break up the larger bands. Each
    // fleck rides the same vertebra as its patch of hide.
    if (width > 0.37 && i < points.length - 2) {
      f.bind(bone);
      for (const s of sides)
        for (const n of [2, 3, 4]) {
          const b = (n * PI) / 10;
          const u = 0.052 * width * (1 + 0.36 * sin(i * 4 + n));
          const h = depth * cos(b);
          const a = sin(b) * width;
          f.oval(
            a * s,
            y + h * cos(angle),
            z - h * sin(angle),
            u,
            u,
            u * 1.42,
            n === 4 ? palette[2] : palette[3],
            5,
            3
          );
        }
    }
    if (previous) {
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        facet(previous[j], row[k], previous[k]);
        facet(previous[j], row[j], row[k]);
      }
    }
    previous = row;
  }
  function facet(a, b, c) {
    const first = f.points.length;
    f.tri(a.v, b.v, c.v, 0xffffff);
    let i = first;
    for (const { bone, color } of [a, b, c]) {
      f.indices[(i / 3) * 4] = bone.userData.index;
      color.toArray(f.colors, i);
      i += 3;
    }
  }
}

// Keep the silhouette and the bending tail visible before the close-up arrives.
// Match the painted sail's edge points to the same vertebrae as the skin.
function sail(f, form, bones) {
  let last;
  for (const [i, top] of form.sail) {
    const [z, y] = form.body[i];
    const row = [0, 0.82, 1].map((p) => new T.Vector3(0, y + p * (top - y), z - p * 0.22));
    if (last) {
      for (let j = 0; j < 2; j++) {
        const tint = j ? form.color[3] : i % 2 ? 0xe0642e : 0xdd8532;
        const first = f.indices.length;
        f.bind(bones[i]);
        f.tri(last[j], row[j], row[j + 1], tint);
        f.bind(bones[i - 1]);
        f.tri(last[j], row[j + 1], last[j + 1], tint);
        f.indices[first] = bones[i - 1].userData.index;
        f.indices[first + 16] = bones[i].userData.index;
      }
    }
    last = row;
  }
}

function skull(f, pivot, species, form) {
  const rex = species === 'tyrannosaurus',
    spino = species === 'spinosaurus',
    hunter = form.legs.length === 1,
    horns = species === 'triceratops',
    duck = species === 'parasaurolophus';
  const [back, flank, light] = form.color;
  const [z0, y0] = form.body.at(-1);
  const p = (x, y, z) => [x * form.head, y0 + y * form.head, z0 + z * form.head];
  function oval(x, y, z, a, b, c, color, tilt = 0) {
    f.oval(...p(x, y, z), a * form.head, b * form.head, c * form.head, color, 10, 6, tilt * form.head);
  }
  const rod = (a, b, r, t, c) => f.rod(p(...a), p(...b), r * form.head, t * form.head, c, 8);
  const head = f.joint(...p(0, 0, 0), pivot);
  const snout = spino ? 2.26 : rex ? 1.72 : horns ? 1.74 : species === 'brachiosaurus' ? 1.25 : 1.5;
  const slope = hunter ? -0.02 : horns ? -0.57 : duck ? -0.28 : -0.08;
  const wide = spino ? 0.39 : rex ? 0.56 : horns ? 0.66 : duck ? 0.34 : 0.46;
  const [low, hinge] = form.jaw ? form.jaw.map((v) => v / form.head) : [rex ? -0.19 : horns ? -0.17 : -0.2, 0.31];
  oval(0, 0.08, 0.29, wide, 0.51, 0.63, flank);
  oval(0, 0.17 + slope * 0.57, snout * 0.58, wide * 0.84, rex ? 0.45 : 0.33, snout * 0.46, flank, slope * 0.42);
  oval(0, 0.09 + slope, snout * 0.86, wide * 0.71, rex ? 0.33 : 0.27, snout * 0.2, horns ? hoof : flank, slope * 0.19);
  if (duck) {
    rod([0, 0.21, 0.45], [0, 0.85, -0.64], 0.29, 0.22, 0xaf4125);
    rod([0, 0.85, -0.64], [0, 0.79, -1.5], 0.22, 0.12, 0xe25822);
    oval(0, 0.79, -1.49, 0.11, 0.124, 0.136, 0xf6a32e);
    rod([0, 0.57, 0.19], [0, 1.02, -0.68], 0.097, 0.084, horn);
    oval(0, slope - 0.09, snout, 0.41, 0.12, 0.36, hoof, -0.04);
  } else if (spino) {
    oval(0, 0.44, 0.71, 0.13, 0.318, 0.37, 0xae4526, -0.1);
  } else if (!hunter && !horns) {
    oval(0, 0.41, 0.69, 0.32, 0.31, 0.38, back, -0.06);
  }
  for (const s of sides) {
    if (horns) {
      const rim = 0xb44e37;
      oval(s * 0.54, 0.45, -0.18, 0.86, 0.99, 0.245, back, -0.24);
      oval(s * 0.57, 0.5, -0.045, 0.74, 0.85, 0.22, rim, -0.25);
      oval(s * 0.73, 0.84, 0.038, 0.36, 0.39, 0.136, 0xe38e3d, -0.16);
      oval(s * 0.73, 0.84, 0.114, 0.22, 0.245, 0.099, ink, -0.09);
      oval(s * 0.73, 0.84, 0.184, 0.094, 0.119, 0.052, horn);
      for (let j = 0; j < 7; j++) {
        const a = 0.18 + j * 0.35,
          x = s * (0.52 + 0.75 * sin(a)),
          y = 0.47 + 0.94 * cos(a),
          z = -0.22 - 0.23 * cos(a);
        rod([x, y, z], [x + s * 0.21 * sin(a), y + 0.26 * cos(a), z - 0.13], 0.124, 0.008, horn);
      }
      rod([s * 0.36, 0.31, 0.56], [s * 0.58, 0.87, 1.3], 0.21, 0.116, 0xc49664);
      rod([s * 0.58, 0.87, 1.3], [s * 0.63, 1.11, 2.02], 0.12, 0.002, horn);
      rod([s * 0.51, -0.14, 0.4], [s * 0.98, -0.38, 0.19], 0.16, 0.01, horn);
    }
    const eyeY = rex ? 0.31 : 0.19,
      eyeZ = rex ? 0.56 : 0.49;
    oval(s * wide * 0.92, eyeY, eyeZ, 0.122, 0.171, 0.214, ink, 0.034);
    oval(s * wide, eyeY, eyeZ + 0.025, 0.105, 0.112, 0.113, rex ? 0xff812f : 0xfabc43);
    oval(s * (wide + 0.064), eyeY, eyeZ + 0.054, 0.057, 0.084, 0.061, ink);
    oval(s * (wide + 0.097), eyeY + 0.041, eyeZ + 0.09, 0.022, 0.024, 0.021, 0xfffbe0);
    rod([s * wide * 0.92, eyeY + 0.17, 0.32], [s * wide * 0.94, eyeY + 0.095, 0.78], 0.12, 0.069, back);
    oval(s * wide * 0.6, slope + 0.19, snout * 0.923, 0.051, 0.061, 0.116, ink, 0.02);
    if (rex) {
      oval(s * 0.45, -0.01, 0.28, 0.193, 0.3, 0.323, back);
      rod([s * 0.36, 0.6, 0.49], [s * 0.28, 0.55, 1.24], 0.128, 0.05, back);
      for (let i = 0; i < 9; i++) {
        const z = 0.61 + i * 0.125;
        const x = s * (0.404 - 0.084 * (z - 0.65) ** 2);
        rod([x, -0.114, z], [x * 0.86, -0.285 - 0.077 * sin(2 * i) ** 2, z - 0.039], 0.058, 0.006, horn);
      }
    } else if (hunter) {
      const count = spino ? 14 : 8;
      for (let i = 0; i < count; i++) {
        const t = i / count,
          z = 0.48 + (snout - 0.48) * t;
        const x = s * wide * (0.69 - 0.24 * t);
        rod([x, -0.062, z], [x, -0.23 - 0.05 * sin(i * 3), z - 0.046], 0.044, 0, horn);
      }
    }
  }
  if (horns) rod([0, -0.18, 1.4], [0, 0.34, 1.77], 0.155, 0.009, horn);
  const jaw = f.joint(...p(0, low, hinge), head);
  jaw.name = 'Mandible';
  head.name = 'Skull';
  oval(0, low - 0.025, 0.355, wide * 0.87, 0.264, 0.387, flank);
  if (duck) oval(0, slope - 0.22, snout, 0.36, 0.093, 0.327, hoof, -0.04);
  oval(0, low - 0.084 + slope * 0.51, 0.53 * snout, wide * 0.78, 0.205, 0.53 * snout, light, slope * 0.51);
  oval(
    0,
    low - 0.05 + slope * 0.92,
    0.89 * snout,
    wide * 0.61,
    0.125,
    snout * 0.16,
    horns || duck ? hoof : light,
    slope * 0.13
  );
  if (rex) {
    oval(0, low + 0.13, 0.96, 0.39, 0.062, 0.69, 0x6f262e);
    oval(0, low + 0.19, 1.02, 0.235, 0.044, 0.47, 0xc76163);
    for (const s of sides)
      for (let i = 0; i < 8; i++) {
        const x = s * (0.34 - i * 0.008),
          z = 0.64 + i * 0.127;
        rod([x, low + 0.046, z], [x, low + 0.2, z - 0.024], 0.052, 0.003, horn);
      }
  }
  return { head, jaw };
}
// In the bind pose, +Z is forward. A positive X rotation moves the foot
// backward. Separate knee and toe bones let a foot stay level during stance.
function limbs(f, root, form) {
  const legs = [],
    arms = [];
  const [back, flank, light] = form.color;
  const biped = form.legs.length === 1;
  const raptor = form === forms.velociraptor;
  for (const s of sides) {
    if (form.arm) {
      const [[x, y, z, r], [ex, ey, ez, er], [wx, wy, wz, wr]] = form.arm;
      const arm = f.joint(s * x, y, z, root);
      arms.push({ arm, s });
      f.rod([s * x, y, z], [s * ex, ey, ez], r, er, flank, 8);
      f.oval(s * ex, ey, ez, er, er, er, flank);
      f.rod([s * ex, ey, ez], [s * wx, wy, wz], er, wr, back, 8);
      for (const digit of [-1, 0, 1]) {
        const tip = [s * (wx + digit * wr), wy - wr * 1.1, wz + wr * 1.87];
        f.rod([s * wx, wy, wz], tip, wr * 0.42, wr * 0.39, back);
        f.rod(tip, [tip[0], wy - wr * 2.66, wz + wr * 2.13], wr * 0.39, 0, hoof);
      }
      if (raptor)
        for (let i = 0; i < 6; i++) {
          const t = i / 6;
          f.rod(
            [s * ex, ey + t * (wy - ey), ez + t * (wz - ez)],
            [s * 0.72, 0.63 - t * 0.2, wz * t - 0.22],
            0.061,
            0.005,
            i % 2 ? light : back,
            4
          );
        }
    } else if (biped) {
      const arm = f.joint(s * 0.51, 2.91, 1.65, root);
      arms.push({ arm, s });
      f.rod([s * 0.51, 2.91, 1.65], [s * 0.81, 2.39, 1.45], 0.175, 0.114, flank, 7);
      f.rod([s * 0.81, 2.39, 1.45], [s * 0.79, 2.32, 1.93], 0.116, 0.094, light, 7);
      for (const i of [-1, 1])
        f.rod([s * 0.79 + i * 0.052, 2.32, 1.92], [s * 0.77 + i * 0.11, 2.18, 2.12], 0.054, 0.003, hoof);
    }
    form.legs.forEach(([width, hy, hz, ky, kz, ay, az, r], index) => {
      const x = width * s;
      const hip = f.joint(x, hy, hz, root);
      const thigh = [x, hy, hz],
        kneePos = [x, ky, kz],
        footPos = [x, ay, az];
      f.rod(thigh, kneePos, r * 0.8, r * 0.555, flank, 10);
      f.oval(
        x,
        hy * 0.63 + ky * 0.37,
        hz * 0.63 + kz * 0.37,
        r,
        (hy - ky) * 0.87,
        r * 1.21,
        flank,
        12,
        7,
        (hz - kz) * 0.48
      );
      f.oval(x, ky, kz, r * 0.67, r * 0.66, r * 0.78, flank);
      const knee = f.joint(...kneePos, hip);
      const hock = [
        x,
        ky * 0.44 + ay * 0.56,
        kz * 0.44 + az * 0.56 - (index === 0 ? r * (biped ? 0.91 : 0.53) : r * 0.21),
      ];
      f.rod(kneePos, hock, 0.63 * r, 0.52 * r, flank, 10);
      f.oval(...hock, r * 0.54, r * 0.55, r * 0.53, flank);
      f.rod(hock, footPos, 0.52 * r, 0.47 * r, back, 10);
      const ankle = f.joint(...footPos, knee);
      ankle.name = (s > 0 ? 'Left' : 'Right') + (index ? ' forefoot' : ' hindfoot');
      f.oval(x, ay, az, r * 0.56, ay * 0.94, r * 0.68, back);
      for (let j = -1; j <= 1; j++) {
        if (raptor && j === -s) {
          const knuckle = [x - s * 0.11, 0.21, az + 0.16];
          const tip = [x - s * 0.14, 0.24, az + 0.29];
          f.rod(footPos, knuckle, 0.055, 0.05, back);
          f.rod(knuckle, tip, 0.05, 0.03, hoof);
          f.rod(tip, [x - s * 0.16, 0.14, az + 0.37], 0.03, 0.001, hoof);
          continue;
        }
        const toe = x + j * r * 0.42;
        const reach = (biped ? 1.31 : 0.9) * r - (j ? 0.153 * r : 0);
        f.rod([x + j * r * 0.21, ay, az], [toe, 0.51 * ay, az + reach * 0.77], ay * 0.66, ay * 0.44, back, 7);
        f.rod(
          [toe, 0.51 * ay, az + reach * 0.77],
          [toe + j * 0.12 * r, 0.06 * ay, az + reach],
          ay * 0.49,
          biped ? 0 : 0.065 * r,
          hoof,
          7
        );
      }
      legs.push({
        s,
        hip,
        knee,
        ankle,
        phase: (s > 0 ? 0.5 : 0) + index * 0.26,
        front: !!index,
        upper: hypot(hy - ky, kz - hz),
        lower: hypot(ky - ay, az - kz),
        start: atan2(kz - hz, hy - ky),
        end: atan2(az - kz, ky - ay),
        rise: hy - ay,
        reach: az - hz,
      });
    });
  }
  return { legs, arms };
}

function stride(leg, cycle, pace, drive, run, bob, favor) {
  const { hip, knee, ankle, upper, lower, start, end, rise, reach, front } = leg;
  const t = (cycle + leg.phase) % 1;
  const stance = 0.6 - 0.26 * run;
  // Follow the ground backwards at the speed of the body, then swing over.
  const swing = max(0, (t - stance) / (1 - stance));
  const lift = sin(PI * swing) ** 2;
  const offset = t < stance ? stance * 0.5 - t : -0.5 * stance * cos(PI * swing);
  const down = rise + bob - rise * (drive * lift * (0.18 + 0.09 * run) + favor * 0.106);
  const forward = reach + offset * pace * drive;
  const d = min(upper + lower - 0.0001, hypot(down, forward));
  const angle = atan2(forward, down);
  const bend =
    Math.acos(max(-1, min(1, (d * d - upper * upper - lower * lower) / (2 * upper * lower)))) * (front ? -1 : 1);
  const thigh = angle + atan2(lower * sin(bend), upper + lower * cos(bend));
  hip.rotation.x = start - thigh;
  knee.rotation.x = end - start + bend;
  ankle.rotation.x = -hip.rotation.x - knee.rotation.x + 0.45 * lift * drive;
}

export async function loadDinosaurModels(load = (url) => new GLTFLoader().loadAsync(url)) {
  const heads = [],
    bodies = [];
  for (const [name, form] of Object.entries(forms)) {
    heads.push(name + '_Skull', name + '_Mandible');
    bodies.push(name + '_Body');
    for (const side of ['Left', 'Right']) {
      const part = name + '_' + side;
      if (form.legs.length === 1) bodies.push(part + 'Arm');
      form.legs.forEach((_, i) => {
        for (const joint of ['Hip', 'Knee', 'Foot']) bodies.push(part + (i ? 'Fore' : 'Hind') + joint);
      });
    }
  }
  const parts = await Promise.all([
    library(load, new URL('./assets/dinosaur-heads.glb', import.meta.url), heads),
    library(load, new URL('./assets/dinosaur-bodies.glb', import.meta.url), bodies),
  ]);
  return Object.assign({}, ...parts);
}

// Iris centres in skull-local coordinates from valley-dinosaur-heads.py.
// Each pair of eyelids uses a single scale joint, including after refinement.
const eyes = {
  stegosaurus: [0.442, 0.176, 0.421],
  ankylosaurus: [0.442, 0.176, 0.421],
  pachycephalosaurus: [0.442, 0.176, 0.421],
  dilophosaurus: [0.391, 0.189, 0.418],
  allosaurus: [0.531, 0.29, 0.559],
  tyrannosaurus: [0.531, 0.29, 0.559],
  spinosaurus: [0.433, 0.216, 0.414],
  velociraptor: [0.391, 0.189, 0.418],
  triceratops: [0.585, 0.143, 0.502],
  brachiosaurus: [0.442, 0.176, 0.421],
  parasaurolophus: [0.349, 0.196, 0.439],
  brontosaurus: [0.461, 0.207, 0.45],
};
function details(f, species, head, jaw, root, bones) {
  const form = forms[species],
    size = form.head;
  const { y, z } = head.userData.pivot;
  const [xEye, yEye, zEye] = eyes[species];
  const lids = f.joint(0, y + yEye * size, z + zEye * size, head);
  const saliva =
    form.legs.length === 1 &&
    f.joint(0, jaw.userData.pivot.y - 0.16 * size, z + (species === 'spinosaurus' ? 1.75 : 1.19) * size, jaw);
  lids.name = 'Eyelids';
  if (saliva) saliva.name = 'Saliva';
  const fan = species === 'dilophosaurus' && f.joint(0, y, z, head);
  const paint = (geo) => {
    // Keep the silhouettes on the same joints in both levels of detail.
    geo.bind(head);
    if (species === 'pachycephalosaurus') {
      geo.oval(0, y + 0.29, z + 0.16, 0.37, 0.34, 0.43, 0xffdc9b, 14, 8);
      for (let i = -4; i <= 4; i++) {
        const x = 0.34 * sin(i * 0.45),
          back = 0.32 * cos(i * 0.45);
        geo.rod([x, y + 0.19, z - back], [x * 1.34, y + 0.31, z - back * 1.6], 0.091, 0.009, horn);
      }
    }
    if (species === 'allosaurus' || fan)
      for (const side of sides) {
        geo.oval(side * size * 0.32, y + 0.51 * size, z + 0.61 * size, 0.085, 0.32, 0.46, fan ? 0xff9636 : 0xda4023);
        geo.rod(
          [side * size * 0.29, y + 0.53 * size, z + 0.8 * size],
          [side * 0.35, y + 0.84 * size, z + 0.27 * size],
          0.118,
          0.015,
          horn
        );
      }
    if (fan) {
      geo.bind(fan);
      for (const side of sides)
        for (let i = -6; i <= 6; i++) {
          const angle = i * 0.214,
            dx = side * cos(angle),
            dy = sin(angle);
          const r = 0.85 + 0.09 * cos(i * 2);
          geo.rod([0, y, z], [dx * r, y + dy * r, z - 0.21], 0.16, 0.085, i % 2 ? 0xb72e19 : 0xee6324, 6);
          geo.oval(dx * r, y + dy * r, z - 0.21, 0.084, 0.085, 0.04, 0xffd84c, 6, 4);
        }
    }
    if (species === 'stegosaurus' || species === 'ankylosaurus') {
      const plates = species === 'stegosaurus';
      form.body.slice(2, 11).forEach(([pos, h, w, d], j) => {
        geo.bind(bones[j + 2]);
        if (plates) {
          const rise = 0.23 + 0.63 * sin(j * 0.394);
          geo.oval((j % 2 ? 1 : -1) * 0.14, h + d + rise * 0.29, pos, 0.13, rise, 0.35, 0xc04a28, 8, 5);
          geo.oval((j % 2 ? 1 : -1) * 0.14, h + d + rise * 0.97, pos, 0.09, rise * 0.35, 0.21, 0xf3a13c, 7, 4);
        } else
          for (let i = -3; i <= 3; i++) {
            const x = w * sin(i * 0.44),
              top = h + d * cos(i * 0.44);
            geo.oval(x, top, pos, 0.225, 0.195, 0.27, i % 2 ? 0x603e38 : 0x986241, 5, 3);
            if (Math.abs(i) === 3) geo.rod([x, top, pos], [1.47 * x, top + 0.25, pos - 0.13], 0.144, 0.01, horn);
          }
      });
      geo.bind(bones[0]);
      const [tip, h] = form.body[0];
      for (const side of sides) {
        if (plates)
          for (const offset of [0.26, 0.77])
            geo.rod([0, h + 0.1, tip + offset], [side * 1.04, h + 0.64, tip + offset - 0.33], 0.14, 0.009, horn);
        else geo.oval(side * 0.24, h, tip + 0.17, 0.42, 0.32, 0.51, 0xc18d58, 10, 6);
      }
    }
    geo.bind(lids);
    const eye = lids.userData.pivot;
    for (const side of sides)
      geo.oval(
        side * xEye * size,
        eye.y,
        eye.z + 0.042 * size,
        0.153 * size,
        0.151 * size,
        0.177 * size,
        form.color[0],
        9,
        5
      );
    if (saliva) {
      geo.bind(saliva);
      const lip = saliva.userData.pivot;
      for (const side of sides) {
        const x = side * 0.119 * size,
          length = (side < 0 ? 0.49 : 0.34) * size;
        geo.rod([x, lip.y, lip.z], [x, lip.y - length, lip.z], 0.012 * size, 0.006 * size, 0xadc9ba);
        geo.oval(x, lip.y - length, lip.z, 0.014 * size, 0.024 * size, 0.014 * size, 0xe0f6e5, 5, 3);
      }
    }
  };
  paint(f);
  const joints = f.bones;
  return {
    fan,
    refine(geo) {
      geo.bones = joints;
      paint(geo);
      // Two asymmetric ticks ride the ribs in the detailed mesh.
      geo.bind(root);
      const [z, y, width, depth] = form.body[7];
      for (const side of sides) {
        const r = (side === 1 ? 0.111 : 0.079) * size;
        const x = side * 0.955 * width,
          h = y + 0.307 * depth;
        geo.oval(x, h, z, r * 0.84, r, r * 1.23, 0x8e3424);
        geo.oval(x + side * 0.1 * r, h, z + r, r * 0.7, r * 0.68, r * 0.72, ink, 6, 4);
        geo.oval(x + side * 0.75 * r, h + 0.25 * r, z, r * 0.11, r * 0.26, r * 0.59, 0xe69341, 5, 3);
        for (const dir of sides)
          for (let i = 0; i < 4; i++) {
            const joint = z + r * (i * 0.51 - 0.62),
              bend = joint + r * (i - 1.3) * 0.49;
            geo.rod([x, h, joint], [x + side * 0.41 * r, h + dir * 1.18 * r, bend], r * 0.15, r * 0.1, ink, 4);
            geo.rod(
              [x + side * 0.41 * r, h + dir * 1.18 * r, bend],
              [x - side * 0.53 * r, h + dir * 1.64 * r, bend],
              r * 0.1,
              r * 0.024,
              ink,
              4
            );
          }
      }
    },
    pose(time, state, reduced, feeding) {
      const phase = time + (state.id?.charCodeAt(state.id.length - 1) || 0) * 0.71;
      const blink = reduced ? 0 : clamp(1 - Math.abs((phase % 4.93) - 0.16) * 7.75);
      lids.scale.y = 0.002 + 0.998 * blink;
      lids.position.y = (yEye + 0.159 * (1 - blink)) * size;
      if (!saliva) return;
      const wet = state.mode === 'stalk' || state.mode === 'chase' || state.mode === 'alert' || feeding > 0.4;
      const length = wet ? (reduced ? 0.58 : 0.73 + 0.21 * sin(phase * 4.2)) : 0.001;
      saliva.scale.set(wet ? 1 : 0.001, length, 1);
      saliva.rotation.x = -jaw.rotation.x - head.rotation.x + (wet && !reduced ? 0.07 * sin(phase * 4.8) : 0);
    },
  };
}

export function makeDinosaur(species) {
  const form = forms[species];
  const { height, length, body } = form;
  const hunter = form.legs.length === 1,
    raptor = species === 'velociraptor',
    spino = species === 'spinosaurus',
    bronto = species === 'brontosaurus',
    giant = bronto || species === 'brachiosaurus';
  const f = new Facets();
  const root = f.joint(0, form.legs[0][1], form.legs[0][2]);
  const bones = body.map(() => root),
    tail = [],
    neck = [];
  for (let i = 4; i >= 0; i--) {
    const [z, y] = body[i + 1];
    bones[i] = f.joint(0, y, z, bones[i + 1]);
    tail.push(bones[i]);
  }
  for (let i = form.neck + 1; i < body.length; i++) {
    const [z, y] = body[i - 1];
    bones[i] = f.joint(0, y, z, bones[i - 1]);
    neck.push(bones[i]);
  }
  hide(f, body, bones, form.color);
  if (spino) sail(f, form, bones);
  if (raptor)
    for (const s of sides)
      for (let i = 0; i < 3; i++) {
        f.bind(bones[i]);
        const [z, y] = body[i];
        f.rod([0, y, z], [s * (0.12 + 0.05 * i), y, z - 0.23], 0.059, 0.003, form.color[2 + (i % 2)], 5);
      }
  // Close the tip of the tail. Horns, eye ridges and jaws all inherit
  // the last vertebra through a single pivot at the base of the skull.
  f.bind(bones[0]);
  f.oval(0, body[0][1], body[0][0], 0.047, 0.051, 0.07, form.color[0], 6, 4);
  const { head, jaw } = skull(f, bones.at(-1), species, form);
  const { legs, arms } = limbs(f, root, form);
  const detailPose = details(f, species, head, jaw, root, bones);
  const mesh = f.rig();
  mesh.name = species;
  mesh.castShadow = mesh.receiveShadow = true;
  let cycle = 0,
    drive = 0,
    graze = 0,
    alert = 0,
    smelling = 0,
    feeding = 0,
    stalking = 0,
    run = 0,
    lunge = 0,
    paddle = 0,
    pounce = 0,
    lastWind = 0,
    lastTime = 0;
  return {
    mesh,
    height,
    length,
    head,
    jaw,
    refine(shapes) {
      const detail = new Anatomy(shapes);
      const part = (name, joint, spine) => detail.painted(shapes[species + '_' + name], joint, spine);
      part('Skull', head);
      part('Mandible', jaw);
      part('Body', root, bones);
      for (const { s, arm } of arms) part(s > 0 ? 'LeftArm' : 'RightArm', arm);
      for (const { s, front, hip, knee, ankle } of legs) {
        const name = (s > 0 ? 'Left' : 'Right') + (front ? 'Fore' : 'Hind');
        part(name + 'Hip', hip);
        part(name + 'Knee', knee);
        part(name + 'Foot', ankle);
      }
      detailPose.refine(detail);
      const geometry = detail.geometry();
      mesh.geometry.dispose();
      mesh.geometry = geometry;
      mesh.boundingSphere = mesh.boundingBox = null;
    },
    pose(time, dt, speed, state, reduced, meal, steer = 0) {
      const { mode, wind = 0 } = state;
      if (species === 'dilophosaurus') {
        const spread = mode === 'spit' ? 0.45 + 0.55 * wind : mode === 'alert' ? 0.58 : 0.14;
        detailPose.fan.scale.set(spread, spread, 1);
      }
      const ease = 1 - Math.exp(-dt * 8);
      drive += (clamp(speed / 0.94) - drive) * ease;
      run += ((hunter ? clamp((speed - 4) / 6) : 0) - run) * ease;
      graze += ((mode === 'graze' ? 1 : 0) - graze) * (1 - Math.exp(-dt * 2.8));
      alert += ((mode === 'alert' ? 1 : 0) - alert) * ease;
      smelling += ((mode === 'search' || mode === 'investigate' ? 1 : 0) - smelling) * ease;
      feeding += ((mode === 'feed' ? 1 : 0) - feeding) * ease;
      stalking += ((mode === 'stalk' ? 1 : 0) - stalking) * ease;
      const pace = dinosaurStride(species, run);
      cycle = (cycle + (dt * max(0, speed)) / pace) % 1;
      const phase = cycle * 2 * PI;
      let bite = hunter && mode === 'bite' ? clamp(wind) : 0;
      if (raptor) {
        // Smooth the short airborne portion between server samples, never
        // through the landing, another strike or an earlier clock sample.
        if (time < lastTime || bite < lastWind) lunge = 0;
        if (!reduced && lastWind && bite >= lastWind && bite < 1 && time >= lastTime) {
          pounce += (bite - pounce) * (1 - Math.exp(-24 * dt));
        } else pounce = bite;
        lastWind = bite;
        lastTime = time;
        bite = pounce;
      }
      // Pounce displacement comes from the server. Compress the legs before
      // launch, tuck them up, then extend them ahead of the landing.
      const spring = raptor ? clamp((bite - 0.61) / 0.36) : 0;
      const leap = reduced ? 0 : 4 * spring * (1 - spring);
      const crouch = raptor ? clamp(bite * 2.7) * (1 - clamp(spring * 6)) : 0;
      const swim = spino && state.swimming ? 1 : 0;
      if (swim && !reduced) paddle = (paddle + dt * (2.7 + 1.9 * drive)) % (2 * PI);
      const moving = reduced ? 0 : drive * (1 - leap) * (1 - swim);
      // The bite lands on the server's beat. Uncoil more slowly on recovery.
      const strike = raptor ? clamp((bite - 0.8) * 5) : clamp((bite - 0.36) / 0.49);
      lunge = meal ? meal.reach : max(strike, lunge * (1 - ease));
      const nod = sin(phase * 2);
      // Counter-rotate the hips to keep the feet planted as the muzzle drops.
      // A swimmer reaches across the water without burying its head.
      const pitch = spino ? (swim ? 0.035 : 0.142) : raptor ? 0.18 : 0.26;
      const tug = reduced ? 0 : feeding * clamp(2 * Math.sin(time * 3.8) - 1);
      const lean = pitch * (lunge + feeding - 0.56 * tug + 0.43 * smelling) + 0.11 * crouch - 0.15 * leap;
      const curve = reduced ? 0 : steer * (1 - leap);
      root.rotation.x = lean;
      root.rotation.z = -0.065 * curve * moving;
      // Dip on the injured hind side and lift that foot prematurely.
      const limp = state.wounded ? moving * clamp(0.5 - 0.62 * sin(phase)) : 0;
      const bob =
        -height * 0.009 * limp -
        height * 0.013 * moving * (1 + nod) -
        (raptor ? 0.09 : 0.18) * (lunge + feeding) -
        0.2 * crouch -
        (raptor ? 0.12 : 0.06) * stalking;
      root.position.y = root.userData.pivot.y + bob + 0.61 * leap;
      root.position.x = height * (0.005 * moving * sin(phase) - 0.008 * limp);
      const idle = reduced ? 0 : 1;
      const turn =
        0.19 * curve + idle * ((0.12 + 0.17 * smelling) * sin(time * 1.42) * (1 - drive) + 0.13 * tug * sin(time * 8));
      for (const leg of legs) {
        stride(leg, cycle, pace * (1 - leg.s * curve * 0.18), drive, run, bob, !leg.front && leg.s > 0 ? limp : 0);
        leg.hip.rotation.x -= lean;
        if (swim) {
          leg.hip.rotation.x = 0.48 + 0.19 * leg.s * idle * sin(time * 4);
          leg.knee.rotation.x = 0.65;
          leg.ankle.rotation.x = -0.17;
        } else if (leap) {
          leg.hip.rotation.x -= (0.44 + spring * 1.11 + leg.s * 0.23) * leap;
          leg.knee.rotation.x += 0.51 * (1 - spring) * leap;
          leg.ankle.rotation.x += 0.89 * leap;
        }
      }
      for (const { arm, s } of arms) {
        arm.rotation.x = 0.2 * moving * s * cos(phase) - 0.35 * alert - 0.41 * leap;
        if (spino) arm.rotation.x += swim * (0.84 + 0.32 * s * idle * sin(time * 4.1)) - 0.33 * lunge;
        arm.rotation.z = raptor ? s * (0.17 * moving + 0.76 * alert + 1.53 * leap) : 0;
      }
      tail.forEach((bone, i) => {
        bone.rotation.y = swim
          ? 0.22 * sin(paddle - 0.75 * i) * idle
          : 0.085 * sin(phase - 0.88 * i) * moving + 0.072 * sin(time * 1.46 - 0.7 * i) * idle;
        if (mode === 'sweep') bone.rotation.y += 0.39 * sin(6.28 * wind);
        bone.rotation.y -= curve * (0.055 + 0.014 * i);
        bone.rotation.x = 0.037 * sin(phase * 2 - i) * moving + 0.023 * idle * sin(time * 1.31 - i) + 0.023 * run;
      });
      const lowering =
        (mode === 'charge' ? 0.9 : 0) +
        (bronto ? 0.71 : giant ? 0.32 : species === 'triceratops' ? 0.45 : 1.44) * graze;
      const sway = 0.032 * idle * sin(time * 1.87) + 0.072 * moving * nod;
      const bend = spino ? (swim ? 0.12 : 0.41) : raptor ? 0.29 : 0.61;
      const scent = smelling * (0.62 + 0.08 * idle * sin(time * 6.3));
      const dip =
        run * (spino ? 0.19 : 0.34) * (1 - swim) +
        stalking * 0.26 +
        (swim ? 0.14 : spino ? 0.29 : 0.72) * (scent + feeding - 0.65 * tug);
      neck.forEach((bone, i) => {
        bone.rotation.y = (turn + 0.064 * moving * cos(phase - 0.38 * i)) / neck.length;
        bone.rotation.x = (sway + lowering - 0.23 * alert + dip * (1 - lunge) + bend * lunge) / neck.length;
      });
      head.rotation.x =
        (giant ? 0.11 : -0.29) * lowering + 0.064 * idle * graze * sin(time * 4.4) - 0.23 * lunge - 0.18 * alert;
      head.rotation.x += 0.16 * scent - 0.18 * tug;
      head.rotation.y = turn;
      head.rotation.z = 0.063 * idle * sin(time * 1.7) * (1 - drive);
      const snap = clamp(bite * 3) * clamp((0.95 - bite) * (raptor ? 9 : 5));
      jaw.rotation.x = hunter
        ? 0.11 + 0.67 * alert + 0.12 * run + 0.59 * snap + 0.041 * idle * sin(time * 5)
        : 0.028 + 0.079 * graze * (0.5 + 0.5 * idle * sin(time * 5.7));
      jaw.rotation.x += feeding * (0.21 + 0.17 * idle * sin(time * 7.6)) - 0.088 * tug;
      if (mode === 'spit') jaw.rotation.x += 0.66 * wind;
      if (mode === 'listen') head.rotation.z += 0.17;
      detailPose.pose(time, state, reduced, feeding);
      if (meal) {
        head.rotation.set(-0.23 * lunge - 0.56 * meal.tip, meal.shake, -0.46 * meal.shake);
        for (const bone of neck) {
          bone.rotation.x = (bend * lunge - 0.33 * meal.tip) / neck.length;
          bone.rotation.y = (0.5 * meal.shake) / neck.length;
        }
        jaw.rotation.x = meal.gape;
      }
    },
  };
}
