import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { library, Anatomy } from './models.js';
import { Facets } from './facets.js';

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
    stride: 2.7,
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
    stride: 4.5,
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
    stride: 3.1,
    legs: [
      [0.56, 2.2, -0.81, 1.22, -0.22, 0.16, -0.88, 0.42],
      [0.44, 2.02, 1.23, 1.11, 0.92, 0.12, 1.55, 0.21],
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
    stride: 4.2,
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

function skull(f, pivot, species, form) {
  const rex = species === 'tyrannosaurus',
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
  const snout = rex ? 1.72 : horns ? 1.74 : duck ? 1.5 : 1.25;
  const slope = rex ? -0.02 : horns ? -0.57 : duck ? -0.28 : -0.08;
  const wide = rex ? 0.56 : horns ? 0.66 : duck ? 0.34 : 0.46;
  const low = rex ? -0.19 : horns ? -0.17 : -0.2;
  oval(0, 0.08, 0.29, wide, 0.51, 0.63, flank);
  oval(0, 0.17 + slope * 0.57, snout * 0.58, wide * 0.84, rex ? 0.45 : 0.33, snout * 0.46, flank, slope * 0.42);
  oval(0, 0.09 + slope, snout * 0.86, wide * 0.71, rex ? 0.33 : 0.27, snout * 0.2, horns ? hoof : flank, slope * 0.19);
  if (duck) {
    rod([0, 0.21, 0.45], [0, 0.85, -0.64], 0.29, 0.22, 0xaf4125);
    rod([0, 0.85, -0.64], [0, 0.79, -1.5], 0.22, 0.12, 0xe25822);
    oval(0, 0.79, -1.49, 0.11, 0.124, 0.136, 0xf6a32e);
    rod([0, 0.57, 0.19], [0, 1.02, -0.68], 0.097, 0.084, horn);
    oval(0, slope - 0.09, snout, 0.41, 0.12, 0.36, hoof, -0.04);
  } else if (!rex && !horns) {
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
    }
  }
  if (horns) rod([0, -0.18, 1.4], [0, 0.34, 1.77], 0.155, 0.009, horn);
  const jaw = f.joint(...p(0, low, 0.31), head);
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
  for (const s of sides) {
    if (biped) {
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

function stride(leg, cycle, pace, drive, run, bob) {
  const { hip, knee, ankle, upper, lower, start, end, rise, reach, front } = leg;
  const t = (cycle + leg.phase) % 1;
  const stance = 0.6 - 0.26 * run;
  // Follow the ground backwards at the speed of the body, then swing over.
  const swing = max(0, (t - stance) / (1 - stance));
  const lift = sin(PI * swing) ** 2;
  const offset = t < stance ? stance * 0.5 - t : -0.5 * stance * cos(PI * swing);
  const down = rise + bob - rise * drive * lift * (0.18 + 0.09 * run);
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

export function makeDinosaur(species) {
  const form = forms[species];
  const { height, length, body } = form;
  const rex = species === 'tyrannosaurus',
    giant = species === 'brachiosaurus';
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
  // Close the tip of the tail. Horns, eye ridges and jaws all inherit
  // the last vertebra through a single pivot at the base of the skull.
  f.bind(bones[0]);
  f.oval(0, body[0][1], body[0][0], 0.047, 0.051, 0.07, form.color[0], 6, 4);
  const { head, jaw } = skull(f, bones.at(-1), species, form);
  const { legs, arms } = limbs(f, root, form);
  const mesh = f.rig();
  mesh.name = species;
  mesh.castShadow = mesh.receiveShadow = true;
  let cycle = 0,
    drive = 0,
    graze = 0,
    alert = 0,
    run = 0,
    lunge = 0;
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
      const geometry = detail.geometry();
      mesh.geometry.dispose();
      mesh.geometry = geometry;
      mesh.boundingSphere = mesh.boundingBox = null;
    },
    pose(time, dt, speed, state, reduced, meal) {
      const { mode, wind = 0 } = state;
      const ease = 1 - Math.exp(-dt * 8);
      drive += (clamp(speed / 0.94) - drive) * ease;
      run += ((rex ? clamp((speed - 4) / 6) : 0) - run) * ease;
      graze += ((mode === 'graze' ? 1 : 0) - graze) * (1 - Math.exp(-dt * 2.8));
      alert += ((mode === 'alert' ? 1 : 0) - alert) * ease;
      const pace = form.stride + run * 5;
      cycle = (cycle + (dt * max(0, speed)) / pace) % 1;
      const phase = cycle * 2 * PI;
      const moving = reduced ? 0 : drive;
      const bite = rex && mode === 'bite' ? clamp(wind) : 0;
      // The bite lands on the server's beat. Uncoil more slowly on recovery.
      lunge = meal ? meal.reach : max(clamp((bite - 0.36) / 0.49), lunge * (1 - ease));
      const nod = sin(phase * 2);
      // Pitch the pelvis into the bite and tuck the legs under the body.
      // Counter-rotate the hips to keep the feet planted. The tail rises as
      // a counterweight while the muzzle drops to the miner's height.
      const lean = 0.26 * lunge;
      root.rotation.x = lean;
      const bob = -height * 0.013 * moving * (1 + nod) - 0.18 * lunge;
      root.position.y = root.userData.pivot.y + bob;
      root.position.x = height * 0.005 * moving * sin(phase);
      const idle = reduced ? 0 : 1;
      const turn = (mode === 'search' ? 0.29 : 0.12) * sin(time * 1.42) * (1 - drive) * idle;
      for (const leg of legs) {
        stride(leg, cycle, pace, drive, run, bob);
        leg.hip.rotation.x -= lean;
      }
      for (const { arm, s } of arms) arm.rotation.x = 0.2 * moving * s * cos(phase) - 0.35 * alert;
      tail.forEach((bone, i) => {
        bone.rotation.y = 0.085 * sin(phase - 0.88 * i) * moving + 0.072 * sin(time * 1.46 - 0.7 * i) * idle;
        bone.rotation.x = 0.037 * sin(phase * 2 - i) * moving + 0.023 * idle * sin(time * 1.31 - i) + 0.023 * run;
      });
      const lowering = (giant ? 0.32 : species === 'triceratops' ? 0.45 : 1.44) * graze;
      const sway = 0.032 * idle * sin(time * 1.87) + 0.072 * moving * nod;
      neck.forEach((bone, i) => {
        bone.rotation.y = (turn + 0.064 * moving * cos(phase - 0.38 * i)) / neck.length;
        bone.rotation.x = (sway + lowering - 0.23 * alert + run * 0.34 + (0.61 - 0.31 * run) * lunge) / neck.length;
      });
      head.rotation.x =
        (giant ? 0.11 : -0.29) * lowering + 0.064 * idle * graze * sin(time * 4.4) - 0.23 * lunge - 0.18 * alert;
      head.rotation.y = turn;
      head.rotation.z = 0.063 * idle * sin(time * 1.7) * (1 - drive);
      const snap = clamp(bite * 3) * clamp((0.95 - bite) * 5);
      jaw.rotation.x = rex
        ? 0.11 + 0.67 * alert + 0.12 * run + 0.59 * snap + 0.041 * idle * sin(time * 5)
        : 0.028 + 0.079 * graze * (0.5 + 0.5 * idle * sin(time * 5.7));
      if (meal) {
        head.rotation.set(-0.23 * lunge - 0.56 * meal.tip, meal.shake, -0.46 * meal.shake);
        for (const bone of neck) {
          bone.rotation.x = (0.61 * lunge - 0.33 * meal.tip) / neck.length;
          bone.rotation.y = (0.5 * meal.shake) / neck.length;
        }
        jaw.rotation.x = meal.gape;
      }
    },
  };
}
