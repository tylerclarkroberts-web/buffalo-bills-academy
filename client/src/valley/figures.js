// Briar Isle's one-skinned-mesh approach with articulated arthropod anatomy.
// Authored in local metres, looking down +Z. The scene turns each rig to game yaw.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shinyPal } from '../../../server/engine/shiny.js';
import { shiftPal } from '../barn/varietyArt.js';
import { Anatomy } from './models.js';
import { miningGear } from './pickaxe.js';
import { minerPortrait, shapeJaw, wrapPortrait } from './minerFace.js';
import { makeStageTwo } from './partnerStageTwo.js';
import { makePartnerFrame } from './partnerFrame.js';
import { bristles, buildHunter, undergrowth } from './hunterRigs.js';
import { buildPrehistoric, deepStrataRigs } from './prehistoricRigs.js';
import { signalClock, partnerSignal, minerSignal } from './signals.js';
import { stepLength } from '../../../server/valley/catalog.js';
import { STAGE_TWO } from '../barn/stageTwoArt.js';
import { paintBrow, paintSpecimen } from './markings.js';
import { MAX_WADE } from '../../../server/valley/land.js';

const { cos, sin, max, min, PI } = Math;
const sides = [-1, 1];
const ivory = 0xffefb4,
  steel = 0x8699a7,
  iron = 0x324455,
  gold = 0xffb936;
const scaleOf = {
  darwinylus: 0.95,
  hallucinochrysa: 0.97,
  arthropleura: 1.35,
  pulmonoscorpius: 1.38,
  pseudopulex: 0.78,
  chimerarachne: 1.08,
  titanomyrma: 1.17,
  ceratomyrmex: 1.2,
  kalligramma: 1.39,
  isotelus: 1.18,
  hallucigenia: 1.12,
  opabinia: 1.06,
  callichimaera: 1.21,
  jaekelopterus: 1.48,
  anomalocaris: 1.58,
  secondhand: 1.55,
  uniontick: 2.15,
};
const glint = 0xfffbdd;

// Bodies share the Barn's skin, stage parts and locomotion. Pivots are in the
// rest pose so even an off-centre snout follows the same head and helmet.
const fossilShape = {
  ...undergrowth,
  ...deepStrataRigs,
  euphoberia: { y: 0.33, nose: 0.97, face: 0.25, scale: 1.12 },
  mazothairos: { nose: 0.63, face: 0.24, scale: 1.17, flies: true },
  eophyllium: { y: 0.49, nose: 0.72, face: 0.24, scale: 1.04 },
  archaboilus: { y: 0.53, nose: 0.59, neck: 0.19, face: 0.31, scale: 1.12, hops: true },
  cascoplecia: { nose: 0.47, face: 0.33, scale: 0.93, flies: true },
  aethiocarenus: { y: 0.56, nose: 0.72, neck: 0.34, face: 0.43, scale: 1.09 },
  mesophyletis: { y: 0.42, nose: 0.61, neck: 0.13, face: 0.28, scale: 1.17 },
  jeholopsyche: { nose: 0.51, face: 0.21, scale: 1.25, flies: true },
  marrella: { y: 0.32, nose: 0.6, face: 0.38, scale: 1.13 },
  wiwaxia: { y: 0.31, nose: 0.74, face: 0.21, scale: 1.26 },
  aegirocassis: { y: 0.43, nose: 0.9, face: 0.49, scale: 1.57, swims: true },
  tokummia: { y: 0.39, nose: 0.61, face: 0.31, scale: 1.16 },
  mongolarachne: { y: 0.61, nose: 0.61, face: 0.33, scale: 1.34 },
  gigatitan: { nose: 0.59, neck: 0.34, face: 0.32, scale: 1.38, hops: true },
  mazoscolopendra: { y: 0.23, nose: 1.09, face: 0.27, scale: 1.24 },
  rhyniella: { y: 0.36, nose: 0.51, neck: 0.13, face: 0.34, scale: 0.81, hops: true },
};

// Paired, ridged sheets follow a tapered outline. The same two-sided facets
// make a translucent-looking wing, a fin, or a folded leaf case.
function blade(f, base, tip, halfWidth, ridge, outer, inner, vein) {
  const start = new T.Vector3(...base),
    end = new T.Vector3(...tip);
  const spine = start
    .clone()
    .lerp(end, 0.47)
    .add(new T.Vector3(...ridge));
  const across = new T.Vector3(...halfWidth);
  for (const s of sides) {
    const a = start
      .clone()
      .lerp(end, 0.31)
      .addScaledVector(across, s * 0.86);
    const b = start.clone().lerp(end, 0.68).addScaledVector(across, s);
    f.tri(start, a, spine, inner);
    f.tri(a, b, spine, outer);
    f.tri(spine, b, end, inner);
    if (vein) {
      f.rod(base, b.toArray(), 0.019, 0.007, vein, 4);
      f.rod(spine.toArray(), b.toArray(), 0.014, 0.006, vein, 4);
      f.rod(b.toArray(), tip, 0.012, 0.004, vein, 4);
    }
  }
  if (vein) f.rod(base, tip, 0.025, 0.009, vein, 4);
}

function fossilBody(id, f, root, leg, parts, palette) {
  const { wings, segments, eyes, jaws, feelers } = parts;
  const { ink, dusk, main, light, accent, color } = palette;
  const { y = 0.52, nose, neck = 0.04, face, flies } = fossilShape[id];
  const h = y + neck;
  const millipede = id === 'euphoberia',
    centipede = id === 'mazoscolopendra';
  const lace = id === 'marrella',
    sieve = id === 'aegirocassis';
  const spider = id === 'mongolarachne',
    hopper = id === 'archaboilus',
    titan = id === 'gigatitan';
  const leaf = id === 'eophyllium',
    alien = id === 'aethiocarenus',
    weevil = id === 'mesophyletis';
  const spring = id === 'rhyniella',
    clam = id === 'tokummia',
    slug = id === 'wiwaxia';
  const six = id === 'mazothairos',
    unicorn = id === 'cascoplecia';
  const line = (points, width, tint, tip = 0.01) => {
    const w = (i) => width + ((tip - width) * i) / (points.length - 1);
    for (let j = 1; j < points.length; j++) f.rod(points[j - 1], points[j], w(j - 1), w(j), tint);
  };
  // Each trunk ring carries its own legs, dorsal armour and swimming lobes.
  if (millipede || centipede || lace || sieve) {
    const n = millipede ? 11 : centipede ? 21 : 9;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        z = nose - 0.2 - t * (lace ? 1.5 : sieve ? 2.24 : 2.69);
      const w = (sieve ? 0.54 : lace ? 0.32 : millipede ? 0.36 : 0.24) * (1 - (lace ? 0.73 * t : 0.45 * t ** 3));
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      if (f.models) {
        f.part(
          'Carapace',
          [0, y, z],
          [w, sieve ? 0.28 : centipede ? 0.14 : 0.19, centipede ? 0.11 : 0.21],
          [ink, i % 2 ? main : color, light]
        );
      } else {
        f.oval(
          0,
          y,
          z,
          w,
          sieve ? 0.28 : centipede ? 0.14 : 0.19,
          centipede ? 0.11 : 0.21,
          i % 2 ? main : color,
          centipede ? 6 : 8,
          4
        );
      }
      for (const s of sides) {
        f.bind(bone);
        if (sieve) {
          for (const upper of [false, true]) {
            const dy = upper ? 0.13 : -0.13;
            if (f.models) {
              f.wing('Fin', [0, y + dy, z], [s * w * (upper ? 2 : 2.55), y + dy, z - 0.47], 0.19, 0.09, [
                ink,
                upper ? main : dusk,
                upper ? accent : light,
              ]);
            } else {
              blade(
                f,
                [0, y + dy, z],
                [s * w * (upper ? 2 : 2.55), y + dy, z - 0.47],
                [0, 0, 0.18],
                [0, 0.1, 0],
                upper ? main : dusk,
                upper ? accent : light
              );
            }
          }
        } else if (millipede) {
          const fork = [s * w, y + 0.36, z - 0.05];
          f.rod([s * w * 0.46, y, z], fork, 0.094, 0.06, dusk);
          for (const d of sides) f.rod(fork, [s * w * (1.05 + d * 0.38), y + 0.65, z - 0.22], 0.06, 0, accent);
          leg(s, i, z, w + 0.21, -0.17, y, false, bone);
        } else if (centipede && i === n - 1) {
          line(
            [
              [0, y, z],
              [s * 0.43, y + 0.04, z - 0.18],
              [s * 0.52, y + 0.32, z - 0.73],
            ],
            0.081,
            accent
          );
        } else {
          f.oval(s * w * 0.7, y + 0.073, z, 0.068, 0.058, 0.069, light, 4, 3);
          leg(s, i, z, w + (lace ? 0.22 : 0.4), -0.23, y + 0.08, false, bone);
        }
      }
    }
  } else if (slug) {
    if (f.models) {
      f.part('Abdomen', [0, 0.2, -0.07], [0.61, 0.21, 0.95], [ink, dusk, main]);
    } else {
      f.oval(0, 0.2, -0.07, 0.61, 0.21, 0.95, dusk, 12, 5);
    }
    for (let i = 0; i < 7; i++) {
      const t = i / 6,
        z = 0.64 - 1.35 * t,
        w = 0.7 - 0.28 * (t * 2 - 1) ** 2;
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      // Overlapping sclerites, with two rows of much longer dorsal spines.
      for (let j = -3; j <= 3; j++) {
        const x = w * sin(j * 0.47),
          top = y + w * cos(j * 0.47) * 0.7;
        if (f.models) {
          f.part('Carapace', [x, top, z], [0.19, 0.135, 0.26], [ink, (i + j) % 2 ? color : main, light]);
        } else {
          f.oval(x, top, z, 0.19, 0.135, 0.26, (i + j) % 2 ? color : main, 7, 4, 0.074);
        }
        if (Math.abs(j) === 1) {
          const end = [x * 1.9, top + w * 1.49, z - 0.57];
          f.rod([x, top, z], end, 0.115, 0.008, accent, 6);
          f.rod([x, top, z + 0.106], end, 0.029, 0, light);
        }
      }
    }
  } else if (clam) {
    for (let j = 0; j < 6; j++) {
      f.oval(0, y, -0.47 - j * 0.17, 0.32 - j * 0.04, 0.17, 0.15, j % 2 ? main : light);
      for (const s of sides) leg(s, j, 0.38 - j * 0.18, 0.83, 0.17 - j * 0.1, y);
      f.bind(root);
    }
    for (const s of sides) {
      const hinge = f.joint(0, y + 0.64, -0.19, root);
      wings.push({ bone: hinge, s, folded: true });
      if (f.models) {
        f.part('Elytron', [s * 0.27, y + 0.29, -0.14], [s * 0.42, 0.42, 0.95], [dusk, color, light]);
      } else {
        f.oval(s * 0.27, y + 0.29, -0.14, 0.42, 0.42, 0.95, main, 12, 7);
      }
      for (let j = -3; j <= 3; j++) {
        const arc = [0, 0.37, 0.74, 1.11, 1.48, 1.85].map((a) => [
          s * (0.27 + 0.42 * sin(a) * cos(j * 0.27)),
          y + 0.29 + 0.42 * cos(a),
          -0.14 + 0.95 * sin(a) * sin(j * 0.27),
        ]);
        line(arc, 0.029, light, 0.02);
      }
    }
  } else {
    const width = alien || leaf ? 0.21 : spring ? 0.37 : 0.31;
    if (f.models) {
      f.part('Thorax', [0, y, 0.19], [width, width * 0.94, 0.42], [ink, color, light]);
    } else {
      f.oval(0, y, 0.19, width, width * 0.94, 0.42, color, 10, 5);
    }
    f.rod([0, y, 0.24], [0, h, nose], width * 0.7, width * 0.47, dusk, 8);
    if (six || id === 'jeholopsyche' || alien) {
      const length = six ? 1.63 : 1.11;
      for (let i = 0; i < 7; i++) {
        const w = (alien ? 0.36 : 0.21) * (1 - i * 0.094);
        if (f.models) {
          f.part(
            'Carapace',
            [0, y, (-i * length) / 6],
            [w, w * (alien ? 0.52 : 1), length / 8],
            [ink, i % 2 ? dusk : main, accent]
          );
        } else {
          f.oval(0, y, (-i * length) / 6, w, w * (alien ? 0.52 : 1), length / 8, i % 2 ? dusk : main);
        }
      }
      if (six) for (const s of sides) f.rod([0, y, -length], [s * 0.34, y + 0.14, -length - 0.74], 0.042, 0, accent);
    } else if (leaf) {
      f.oval(0, y, -0.43, 0.47, 0.11, 0.89, main);
      line(
        [
          [0, y + 0.21, 0.21],
          [0, y + 0.15, -0.5],
          [0, y + 0.02, -1.56],
        ],
        0.034,
        light
      );
      blade(f, [0, y, 0.19], [0, y, -1.57], [0.71, 0.02, 0], [0, 0.15, 0], main, color);
      for (const s of sides) {
        for (let j = 0; j < 4; j++)
          f.rod(
            [0, y + 0.16, -j * 0.28],
            [s * [0.47, 0.61, 0.66, 0.35][j], y + 0.027, -0.43 - j * 0.27],
            0.02,
            0.006,
            light
          );
      }
    } else {
      const w = weevil || spider ? 0.51 : unicorn ? 0.33 : 0.36;
      const length = titan ? 0.99 : hopper ? 0.82 : spring || unicorn ? 0.43 : 0.63;
      const z = spider ? -0.62 : 0.09 - length * 0.84;
      const top = spider ? 0.54 : weevil ? 0.47 : 0.31;
      const cy = y + (weevil || spider ? 0.16 : 0);
      if (f.models) {
        f.part('Abdomen', [0, cy, z], [w, top, length], [ink, color, light]);
      } else {
        f.oval(0, cy, z, w, top, length, main, 12, 7);
      }
      for (const s of sides) {
        if (weevil) {
          if (f.models) {
            f.part('Elytron', [s * 0.24, cy + 0.11, z], [s * 0.27, 0.42, length], [dusk, color, light]);
            continue;
          } else {
            f.oval(s * 0.21, cy + 0.11, z, 0.3, 0.42, length, color, 10, 6);
          }
          for (let j = -2; j <= 2; j++)
            for (const x of [0.14, 0.3])
              f.oval(
                s * x,
                cy + 0.52 - j * j * 0.027 - (x > 0.2 ? 0.04 : 0),
                z + j * 0.19,
                0.043,
                0.027,
                0.042,
                dusk,
                5,
                3
              );
        } else if (spider || spring || unicorn) {
          if (f.models) continue;
          for (let i = -1; i <= 1; i++)
            f.oval(
              s * w * 0.48,
              cy + top * (0.86 - i * i * 0.15),
              z + length * i * 0.47,
              w * 0.23,
              0.05,
              0.105,
              i ? light : accent,
              7,
              4
            );
        } else {
          const bone = f.joint(s * 0.1, y + 0.29, 0.26, root);
          wings.push({ bone, s, folded: true });
          blade(
            f,
            [s * 0.1, y + 0.29, 0.26],
            [s * 0.12, y + 0.07, z - length - 0.26],
            [s * 0.275, -0.2, 0],
            [s * 0.25, 0.18, 0],
            titan ? light : color,
            titan ? dusk : main,
            titan ? accent : light
          );
          f.bind(root);
        }
      }
    }

    const n = spider ? 4 : titan ? 2 : 3;
    for (const s of sides) {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1),
          hind = t === 1 && (hopper || titan);
        const w = spider ? 1.47 : alien || leaf ? 1.16 : spring ? 0.64 : 0.86;
        const step = (0.47 - t * 1.04) * (spider ? 2.26 : leaf || alien ? 1.57 : 1);
        leg(
          s,
          i,
          0.29 - t * (titan || hopper ? 0.89 : 0.56),
          w + 0.14 * sin(t * PI),
          step,
          y + (hind ? 0.76 : spider ? 0.56 : 0.14),
          hind
        );
      }
      f.bind(root);
      if (spring) {
        const fork = f.joint(0, y, -0.5, root);
        wings.push({ bone: fork, s, fork: true });
        line(
          [
            [0, y, -0.5],
            [s * 0.13, 0.15, -0.63],
            [s * 0.24, 0.11, -0.1],
          ],
          0.078,
          accent
        );
      }
      if (!flies) continue;
      for (let j = 0; j < (six ? 3 : unicorn ? 1 : 2); j++) {
        const base = [s * 0.12, y + 0.19, j === 2 ? 0.48 : 0.28 - j * 0.27];
        const bone = f.joint(...base, root);
        wings.push({ bone, s, lag: j * 0.63 });
        const end =
          j === 2
            ? [s * 0.82, y + 0.25, 0.87]
            : [s * (six ? 2.09 : 1.58) * (1 - j * 0.13), y + 0.28, (six ? 0.07 : -0.33) - j * 0.84];
        if (f.models) {
          f.wing('Wing', base, end, j === 2 ? 0.14 : 0.31, 0.07, [dusk, j === 2 ? accent : color, light]);
        } else {
          blade(
            f,
            base,
            end,
            [s * (j === 2 ? -0.05 : 0.14), 0, j === 2 ? 0.13 : 0.27],
            [0, 0.11, 0],
            j === 2 ? accent : color,
            light,
            dusk
          );
          if (!six) f.oval(end[0] * 0.83, y + 0.3, end[2] * 0.84, 0.13, 0.046, 0.13, accent);
        }
      }
      if (unicorn) {
        f.bind(root);
        f.rod([0, y, 0], [s * 0.52, y + 0.15, -0.13], 0.041, 0.025, dusk);
        f.oval(s * 0.52, y + 0.15, -0.13, 0.098, 0.089, 0.098, accent);
      }
    }
  }

  const head = f.joint(0, h, nose, root);
  if (alien) {
    // Triangular shield with the two eyes at the widest corners.
    const front = new T.Vector3(0, h, nose + 0.22);
    const edge = [
      [-0.63, 0.22],
      [0, 0.27],
      [0.63, 0.22],
      [0.066, -0.34],
      [-0.066, -0.34],
    ].map(([x, dy]) => new T.Vector3(x, h + dy, nose));
    for (let i = 0; i < edge.length; i++) {
      const next = edge[(i + 1) % edge.length];
      f.tri(front, edge[i], next, i < 2 ? light : color);
      f.tri(new T.Vector3(0, h, nose - 0.18), next, edge[i], dusk);
    }
  } else {
    if (f.models) {
      f.part(
        spider || centipede || titan ? 'Predator' : 'Head',
        [0, h, nose],
        [face, face * (sieve || lace ? 0.52 : 0.85), face * 0.94],
        [ink, color, light]
      );
    } else {
      f.oval(0, h, nose, face, face * (sieve || lace ? 0.52 : 0.85), face * 0.94, color, 10, 6);
    }
  }
  if (unicorn) {
    // Three ocelli on a single horn above the much larger compound eyes.
    line(
      [
        [0, h, nose],
        [0, h + 0.45, nose],
        [0, h + 0.82, nose + 0.16],
      ],
      0.13,
      main,
      0.065
    );
    for (let i = -1; i <= 1; i++) f.oval(i * 0.094, h + (i ? 0.78 : 0.91), nose + 0.16, 0.104, 0.105, 0.095, accent);
  }
  if (sieve) blade(f, [0, h, nose - 0.32], [0, h + 0.12, nose + 0.99], [0.79, 0, 0], [0, 0.4, 0], main, light, dusk);
  if (weevil && f.models) {
    f.part('Rostrum', [0, h, nose], [0.135, 0.135, 1.71 - nose], [ink, color, light]);
  } else if (weevil)
    line(
      [
        [0, h, nose],
        [0, h + 0.12, 1.0],
        [0, h + 0.05, 1.47],
        [0, h - 0.27, 1.71],
      ],
      0.135,
      color,
      0.079
    );
  if (weevil) f.oval(0, h - 0.27, 1.71, 0.094, 0.078, 0.089, dusk);
  if (id === 'jeholopsyche' || six)
    line(
      [
        [0, h - 0.07, nose],
        [0, h - 0.24, nose + (six ? 0.77 : 1.51)],
      ],
      0.069,
      accent,
      0.025
    );
  for (const s of sides) {
    f.bind(head);
    if (sieve) {
      const sieveArm = f.joint(s * 0.26, h, nose, head);
      jaws.push({ bone: sieveArm, s });
      f.rod([s * 0.26, h, nose], [s * 0.58, h - 0.24, nose + 1.03], 0.094, 0.045, dusk);
      for (let j = 0; j < 11; j++) {
        const t = j / 10,
          x = s * (0.26 + t * 0.32);
        f.rod([x, h - t * 0.24, nose + t], [x + s * 0.14, h - 0.46 - 0.17 * t, nose + t - 0.14], 0.03, 0.009, accent);
      }
    } else if (lace) {
      for (const k of [0, 1])
        line(
          [
            [s * 0.19, h, nose],
            [s * (0.91 - k * 0.36), h + 0.19, 0.28],
            [s * (1.13 - k * 0.59), h + 0.21 + k * 0.21, -0.24],
            [s * (1.1 - k * 0.68), h + 0.17, -1.49 + 0.55 * k],
          ],
          0.115,
          k ? accent : main
        );
    }
    if (!slug) {
      const eye = [
        s * (alien ? 0.48 : sieve ? 0.65 : face * 0.76),
        h + (alien || clam ? 0.14 : 0.073),
        nose + (alien || sieve ? 0.05 : face * 0.61),
      ];
      const r = unicorn ? 0.215 : alien || clam || flies ? 0.132 : 0.095;
      if (sieve) f.rod([0, h, nose], eye, 0.112, 0.055, dusk);
      eyes.push(f.joint(...eye, head));
      f.oval(...eye, r * 1.16, r * 1.24, r, accent, 8, 4);
      if (f.models) {
        f.part('Eye', [eye[0], eye[1], eye[2] + r * 0.39], [r, r, r], [ink, main, light]);
      } else {
        f.oval(eye[0], eye[1], eye[2] + r * 0.35, r, r * 1.03, r, ink, 9, 5);
        f.oval(eye[0] - r * 0.27, eye[1] + r * 0.37, eye[2] + 1.2 * r, r * 0.34, r * 0.32, r * 0.31, glint, 5, 3);
      }
    }
    if (spider) {
      f.bind(head);
      for (let j = 0; j < 3; j++)
        f.oval(s * (0.074 + j * 0.061), h + (j ? 0.19 : 0.07), nose + (j ? 0.19 : 0.31), 0.055, 0.058, 0.054, ink);
    } else if (!slug && !sieve && !unicorn && !six) {
      const base = weevil ? [s * 0.064, h + 0.08, 1.18] : [s * face * 0.41, h + face * 0.46, nose];
      const b = f.joint(...base, head);
      feelers.push({ bone: b, s });
      const len = hopper || lace || centipede ? 1.31 : weevil || spring ? 0.55 : 0.87;
      const mid = [s * len * 0.4, h + (lace || centipede ? 0.17 : 0.57), base[2] + len * 0.45];
      const end = [s * len * 0.78, mid[1] + (hopper ? 0.41 : 0.07), base[2] + len];
      line([base, mid, end], spring ? 0.081 : 0.034, dusk, spring ? 0.041 : 0.009);
      if (spring || weevil || alien) f.oval(...end, 0.06, 0.061, 0.074, accent, 6, 4);
    }
    if (clam || titan || spider || centipede) {
      const base = [s * 0.14, h - 0.07, nose + 0.07];
      jaws.push({ bone: f.joint(...base, head), s });
      if (clam || titan) {
        const elbow = [s * 0.71, h - 0.04, nose + 0.12];
        const hand = [s * 0.74, h + (titan ? 0.54 : 0.11), nose + 0.58];
        line([base, elbow, hand], 0.083, dusk, 0.14);
        if (clam && f.models) f.part('Pincer', hand, [s * 0.17, 0.14, 0.17], [ink, color, accent]);
        else f.oval(...hand, 0.14, 0.13, 0.17, titan ? accent : color);
        if (titan) {
          f.rod(hand, [s * 0.69, h - 0.19, nose + 0.88], 0.125, 0.009, light);
          for (let j = 0; j < 5; j++)
            f.rod(
              [s * 0.74, h + 0.43 - j * 0.1, nose + 0.61 + j * 0.04],
              [s * 0.72, h + 0.39 - j * 0.12, nose + 0.43 + j * 0.04],
              0.036,
              0,
              accent
            );
        } else if (!f.models)
          for (const d of sides)
            f.rod(
              [hand[0] + d * 0.094, hand[1], hand[2]],
              [hand[0] + d * 0.052, hand[1], hand[2] + 0.36],
              0.079,
              0.01,
              accent
            );
      } else if (f.models) {
        f.part(
          'Jaw',
          base,
          [s * 0.41, 0.44, 0.45],
          [ink, main, accent],
          new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.34)
        );
      } else line([base, [s * 0.28, h - 0.14, nose + 0.39], [s * 0.11, h - 0.23, nose + 0.47]], 0.086, accent);
    }
  }
  return head;
}

// In rig space the substrate is y=0. The scene already tilts the whole rig to
// match hills, so the feet can track this plane independently of torso motion.
// Reuse the work vectors across every leg and actor in a frame.
const up = new T.Vector3(0, 1, 0);
const leftGrip = new T.Vector3(),
  rightGrip = new T.Vector3();
const foot = new T.Vector3(),
  kneeDir = new T.Vector3(),
  reachDir = new T.Vector3();
const inverse = new T.Quaternion(),
  bodyInverse = new T.Quaternion();

function plantLeg(root, leg, advance, lift, spread) {
  const { upper, lower, toe, femur, tibia, first, second, s } = leg;
  // Undo both the thorax pose and, on a millipede, the ring carrying the hip.
  foot.copy(toe);
  foot.x += spread * s;
  foot.y += lift;
  foot.z += advance;
  if (upper.parent !== root) {
    const ring = upper.parent;
    // Plant in the curved trunk's footprint, even when the tail doubles back.
    foot.sub(ring.userData.pivot).applyAxisAngle(up, ring.rotation.y).add(ring.position);
    foot.y += root.userData.pivot.y;
  }
  foot.sub(root.position).applyQuaternion(bodyInverse);
  if (upper.parent !== root) {
    foot.sub(upper.parent.position).applyQuaternion(inverse.copy(upper.parent.quaternion).invert());
  }
  foot.sub(upper.position);
  // Tuck an overextended leg inwards rather than letting its foot float.
  const limit = first + second - 0.0001;
  const planar = foot.x * foot.x + foot.z * foot.z;
  const available = limit * limit - foot.y * foot.y;
  if (planar > available && available > 0) {
    const k = Math.sqrt(available / planar);
    foot.x *= k;
    foot.z *= k;
  }
  const d = min(limit, max(Math.abs(first - second) + 0.0001, foot.length()));
  reachDir.copy(foot).normalize();
  const along = (d * d + first * first - second * second) / (2 * d);
  const bend = Math.sqrt(max(0, first * first - along * along));
  // The knee stays above and slightly outside the hip-to-foot line.
  kneeDir.set(s * 0.5, 1, 0);
  kneeDir.addScaledVector(reachDir, -kneeDir.dot(reachDir)).setLength(bend).addScaledVector(reachDir, along);
  foot.sub(kneeDir).normalize();
  upper.quaternion.setFromUnitVectors(femur, kneeDir.normalize());
  lower.quaternion.setFromUnitVectors(tibia, foot.applyQuaternion(inverse.copy(upper.quaternion).invert()));
}

export function makeBug(data, wild = false, models = null) {
  const id = data.species,
    look = BY_ID[id]?.look ?? {},
    kind = look.kind;
  const style = data.style || {},
    evo = data.evo || style.evo || 0;
  if (!wild && evo === 2) return makePartnerFrame(data, models);
  if (!wild && evo === 1 && !style.botched && !data.botched && Object.hasOwn(STAGE_TWO, id))
    return makeStageTwo(data, models);
  const shiny = data.shiny || style.shiny;
  const base = data.county ? ['#0d1017', '#211827', '#3b1d25', '#da481d', '#ffc864'] : look.pal || ['#152b36', '#224952', '#318c85', '#7feeca', '#ffb435'];
  const variety = evo === 1 ? style.variety : null;
  const palette = shiftPal(base, variety);
  const [ink, dusk, main, light, accent] = style.bugskin?.pal || (shiny ? shinyPal(palette, id) : palette);
  const color = new T.Color(main).lerp(new T.Color(light), 0.19);
  if (data.specimen?.tint) color.offsetHSL(data.specimen.tint * 0.013, 0.015, data.specimen.tint * 0.012);
  const f = new Anatomy(models),
    legs = [],
    wings = [],
    segments = [],
    jaws = [],
    eyes = [],
    feelers = [];
  const fossil = fossilShape[id];
  const is = (...kinds) => kinds.includes(kind);
  const beetle = id === 'darwinylus';
  const flyer =
    beetle ||
    fossil?.flies ||
    ['kalligramma', 'titanomyrma', 'meganeura', 'megachile', 'ampulex'].includes(id) ||
    is('dragonfly', 'lacewing', 'moth', 'cicada', 'lanternfly', 'caddisfly', 'queen-ant');
  const crawler =
    ['arthropleura', 'hallucigenia', 'anomalocaris', 'opabinia', 'isotelus'].includes(id) || is('larva', 'millipede');
  const swimmer = !!fossil?.swims || id === 'anomalocaris' || id === 'opabinia';
  const armored = id === 'isotelus',
    crab = id === 'callichimaera';
  const ant = id === 'ceratomyrmex' || id === 'titanomyrma' || is('ant');
  const scorpion = id === 'pulmonoscorpius',
    sea = id === 'jaekelopterus',
    spider = id === 'chimerarachne';
  const mantis = is('mantis') || id === 'secondhand',
    parasite = id === 'uniontick';
  const hopper = fossil?.hops || is('cricket', 'frogleg', 'leafhopper', 'treehopper') || id === 'pseudopulex';
  const stick = is('stick', 'tree-lobster');
  const many = crawler || ['mazoscolopendra', 'euphoberia', 'marrella', 'tokummia'].includes(id);
  const eight = fossil?.eight || spider || scorpion || sea || crab || parasite || id === 'mongolarachne';
  const broadWing = id === 'kalligramma' || is('moth');
  const clawed = scorpion || mantis || sea || crab || id === 'gigatitan' || id === 'tokummia';
  const y = fossil?.y ?? (armored ? 0.26 : crawler ? 0.34 : stick ? 0.69 : spider ? 0.47 : 0.52);
  const root = f.joint(0, y, 0);
  const headY = y + (fossil ? (fossil.neck ?? 0.04) : mantis || look.neck ? 0.7 : hopper ? 0.13 : 0.04);
  const nose = fossil?.nose ?? (crawler ? 0.88 : mantis ? 0.6 : 0.64);
  const face = fossil?.face ?? (mantis || crab ? 0.37 : armored ? 0.51 : id === 'hallucigenia' ? 0.19 : 0.29);

  function leg(s, i, z, wide, step, height, long = false, parent = root) {
    if (variety?.base) return;
    const hip = [s * 0.17, y, z],
      knee = [s * wide * 0.7, height, z + step * 0.45];
    const ankle = [s * wide, 0.055, z + step];
    const upper = f.joint(...hip, parent);
    const thin = parent !== root;
    if (f.models) {
      f.limb('Femur', hip, knee, long ? 0.16 : thin ? 0.057 : 0.089, [ink, long ? main : dusk, light]);
    } else {
      f.rod(
        hip,
        knee,
        long ? 0.13 : thin ? 0.05 : 0.075,
        long ? 0.16 : 0.057,
        long ? (id === 'gigatitan' ? light : main) : dusk,
        thin ? 4 : 5
      );
    }
    if (thin) f.oval(...knee, 0.049, 0.051, 0.049, light, 4, 3);
    else f.oval(...knee, 0.076, 0.078, 0.076, light, 5, 3);
    if (id === 'eophyllium') f.oval(...knee, 0.22, 0.048, 0.17, main, 7, 4);
    if (id === 'mongolarachne') f.rod(knee, [knee[0] * 1.04, knee[1] * 0.87, knee[2]], 0.086, 0.081, accent);
    const hairy = id === 'megamonodontium' || id === 'douglassarachne';
    if (hairy) bristles(f, hip, knee, s, id === 'douglassarachne', dusk, accent);
    const lower = f.joint(...knee, upper);
    if (hairy) bristles(f, knee, ankle, s, id === 'douglassarachne', main, accent);
    if (f.models) {
      f.limb('Tibia', knee, ankle, thin ? 0.053 : 0.073, [ink, dusk, accent]);
    } else {
      f.rod(knee, ankle, thin ? 0.05 : 0.062, 0.027, dusk, thin ? 4 : 5);
    }
    f.rod(ankle, [s * (wide + 0.1), 0.02, z + step + 0.11], 0.049, 0.013, ink, thin ? 3 : 5);
    if (id === 'mongolarachne') {
      for (let j = 1; j < 5; j++) {
        const b = knee.map((v, k) => v + ((ankle[k] - v) * j) / 6);
        f.rod(b, [b[0] + 0.11 * s, b[1] + 0.12, b[2] - 0.074], 0.028, 0, light, 3);
      }
    }
    if (sea || crab) f.oval(...ankle, 0.14, 0.06, 0.21, light, 6, 3);
    const femur = lower.position.clone();
    const toe = new T.Vector3(...ankle);
    const tibia = toe.clone().sub(lower.userData.pivot);
    const first = femur.length(),
      second = tibia.length();
    // Alternating tripods, offset pairs in arachnids, and travelling waves in long bodies.
    const delay = many ? (id === 'mazoscolopendra' ? 0.31 : 0.18) : eight ? 0.42 : 0.5;
    legs.push({
      s,
      upper,
      lower,
      offset: (s < 0 ? 0.5 : 0) + i * delay,
      toe,
      first,
      second,
      femur: femur.normalize(),
      tibia: tibia.normalize(),
      long,
    });
  }

  let head, hunterPose, hidden;
  if (deepStrataRigs[id]) {
    ({ head, pose: hunterPose } = buildPrehistoric(
      id,
      f,
      root,
      leg,
      { wings, segments, eyes, jaws, feelers },
      { ink, dusk, main, light, accent, color }
    ));
  } else if (undergrowth[id]) {
    ({ head, pose: hunterPose } = buildHunter(
      id,
      f,
      root,
      leg,
      { wings, segments, eyes, jaws, feelers, legs },
      { ink, dusk, main, light, accent, color },
      wild
    ));
  } else if (fossil) {
    head = fossilBody(
      id,
      f,
      root,
      leg,
      { wings, segments, eyes, jaws, feelers },
      { ink, dusk, main, light, accent, color }
    );
  } else if (crawler) {
    const count = id === 'arthropleura' ? 14 : 9;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1),
        z = 0.64 - t * (count === 14 ? 2.93 : 1.92);
      const w = (armored ? 0.66 : swimmer ? 0.38 : id === 'hallucigenia' ? 0.17 : 0.4) * (1 - 0.52 * t ** 3);
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      if (f.models) {
        f.part(
          'Carapace',
          [0, y, z],
          [w, armored ? 0.24 : 0.21, 0.245],
          [ink, i % 2 ? main : color, i % 3 ? light : accent]
        );
      } else {
        f.oval(0, y, z, w, armored ? 0.24 : 0.21, 0.245, i % 2 ? main : color, 8, 4);
        f.oval(0, y + 0.165, z, w * 0.36, 0.088, 0.15, i % 3 ? light : accent, 6, 3);
      }
      for (const s of sides) {
        f.bind(bone);
        if (swimmer) {
          if (f.models) {
            f.wing('Fin', [s * w * 0.43, y, z], [s * w * 2.34, y, z - 0.22], 0.235, 0.091, [
              dusk,
              color,
              i % 2 ? accent : light,
            ]);
          } else {
            f.oval(s * w * 1.36, y, z - 0.11, w * 0.96, 0.066, 0.22, i % 2 ? accent : light, 7, 3, 0.08);
          }
        } else {
          if (id === 'hallucigenia') f.rod([s * w * 0.5, y, z], [s * 0.36, y + 0.86, z - 0.21], 0.085, 0, ivory);
          if (id === 'arthropleura') f.oval(s * w, y, z, 0.17, 0.13, 0.2, dusk, 5, 3);
          if (data.county) {
            // Overlapping black flanges with a thin copper edge on each plate.
            const ridge = [s * w, y + .13, z + .095];
            const thorn = [s * (w + .21), y + .23, z - .18];
            f.rod(ridge, thorn, .112, .007, ink, 5);
            f.rod([s * .04, y + .204, z + .06], ridge, .026, .038, accent, 5);
          }
          leg(s, i, z, w + (armored ? 0.07 : 0.24), -0.15, y, false, id === 'arthropleura' ? bone : root);
        }
      }
    }
  } else {
    const width = stick ? 0.15 : crab ? 0.78 : parasite ? 0.72 : spider ? 0.39 : 0.36;
    if (f.models) {
      f.part('Thorax', [0, y, 0.21], [width, 0.32, 0.41], [ink, color, light]);
    } else {
      f.oval(0, y, 0.21, width, 0.32, 0.41, color);
    }
    if (ant || mantis || look.neck) f.rod([0, y, 0.17], [0, headY, nose], 0.22, 0.16, main);
    const abdomen = parasite ? 0.92 : crab ? 0.54 : ant ? 0.385 : stick || is('dragonfly') ? 0.155 : 0.46;
    const length = stick || is('dragonfly') ? 1.09 : ant ? 0.49 : 0.63;
    const bulge = parasite ? 0.85 : id === 'pseudopulex' || look.shell ? 0.63 : stick ? 0.14 : 0.37;
    const h = y + max(0, bulge - 0.37);
    if (ant) f.rod([0, y, 0.19], [0, y, -0.76], 0.095, 0.13, dusk);
    const back = ant ? -0.69 : -0.37;
    const stripe = look.bands || look.stripe || variety?.pat === 'stripes' || beetle;
    if (f.models) {
      f.part(stripe ? 'Banded' : 'Abdomen', [0, h, back], [abdomen, bulge, length], [ink, ant ? main : color, accent]);
    } else {
      f.oval(0, h, back, abdomen, bulge, length, ant ? dusk : main, 12, 7);
    }
    for (const s of sides) {
      // The last leg leaves its knee selected. Start each shell on the torso
      // before giving the pollen beetle its independently hinged cover.
      f.bind(root);
      if (beetle) {
        // The pollen travels on the hard front covers. A separate pair of
        // pleated hindwings unfolds from under them on the first upstroke.
        const base = [s * 0.18, h + 0.2, 0.06];
        wings.push({ bone: f.joint(...base, root), s, membrane: true });
        if (f.models) {
          f.wing('Fan', base, [s * 1.63, h + 0.24, -0.46], 0.41, 0.084, [dusk, ivory, light]);
        } else {
          blade(f, base, [s * 1.63, h + 0.24, -0.46], [0.09 * s, 0, 0.38], [0, 0.1, 0], ivory, light, dusk);
        }
        wings.push({ bone: f.joint(s * 0.21, h + 0.23, 0.13, root), s, cover: true });
        for (let j = 0; j < 6; j++)
          f.oval(
            s * (j % 2 ? 0.34 : 0.11),
            h + 0.39 - 0.08 * (j % 2) - (f.models ? 0.012 * (j - 2.5) ** 2 : 0),
            back + (j - 2.5) * 0.154,
            0.075,
            0.07,
            0.075,
            gold,
            6,
            4
          );
      }
      if (f.models) {
        if (beetle || look.shell || (!ant && !flyer && !clawed && !spider && !hopper && !stick))
          f.part(
            stripe ? 'Striped' : 'Elytron',
            [s * abdomen * 0.49, h + bulge * 0.37, back],
            [s * abdomen * 0.51, bulge * 0.7, length * 0.98],
            [ink, color, stripe ? accent : light]
          );
      } else {
        f.oval(s * abdomen * 0.42, h + bulge * 0.37, back, abdomen * 0.57, bulge * 0.7, length * 0.98, color, 9, 5);
        if (stripe) f.oval(s * abdomen * 0.46, h + bulge, back, 0.073, 0.04, length * 0.77, accent, 7, 3);
        else
          for (let j = -1; j <= 1; j++) {
            f.oval(
              s * abdomen * 0.56,
              h + bulge * (0.98 - j * j * 0.15),
              back + j * length * 0.53,
              0.079,
              0.048,
              0.09,
              j ? light : accent,
              6,
              3
            );
          }
      }
      const n = crab || scorpion || spider || parasite || sea ? 4 : mantis ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        leg(
          s,
          i,
          0.32 - t * 0.69,
          (is('skater') ? 1.48 : crab || spider || stick ? 1.15 : 0.85) + 0.11 * sin(t * PI),
          0.57 - t * 1.16,
          (spider ? 1.03 : 0.68) + (hopper && i === n - 1 ? 0.45 : 0),
          hopper && i === n - 1
        );
      }
    }
  }

  if (!fossil) {
    head = f.joint(0, headY, nose, root);
    if (f.models) {
      f.part(
        data.county || clawed || spider || ant || swimmer ? 'Predator' : 'Head',
        [0, headY, nose],
        [face, face * 0.82, face],
        [ink, color, light]
      );
    } else {
      f.oval(0, headY, nose, face, face * 0.82, face, color, 10, 6);
    }
    for (const s of sides) {
      f.bind(head);
      if (crab || swimmer || (is('treehopper') && look.globes)) {
        f.rod([0, headY, nose], [s * face * 1.37, headY + 0.33, nose + 0.08], 0.07, 0.053, dusk);
      }
      const raised = crab || swimmer;
      const r = crab ? 0.215 : flyer || mantis ? 0.14 : 0.101;
      const eye = [
        s * face * (raised ? 1.37 : 0.73),
        headY + (raised ? 0.33 : 0.082),
        nose + (raised ? 0.08 : face * 0.63),
      ];
      eyes.push(f.joint(...eye, head));
      if (data.county) {
        // A row of ocelli tucked under each brow.
        f.oval(...eye, .15, .09, .12, ink, 8, 4);
        for (let i = 0; i < 3; i++) {
          f.oval(eye[0] + s * (.073 * i - .05), eye[1] + .021 * i, eye[2] + .116 - .012 * i,
            .031, .032, .028, i ? 0xf35819 : 0xffdd96, 6, 4);
        }
        f.rod([s * .066, headY + .13, nose + .29], [s * .4, headY + .27, nose + .16], .064, .014, ink);
      } else if (f.models) {
        f.oval(...eye, r * 1.14, r * 1.17, r, light, 7, 4);
        f.part('Eye', [eye[0], eye[1], eye[2] + r * 0.39], [r, r, r], [ink, main, light]);
      } else {
        f.oval(...eye, r * 1.14, r * 1.17, r, light, 7, 4);
        f.oval(eye[0], eye[1], eye[2] + 0.047, r, r, r, 0x0c1324, 8, 5);
        f.oval(eye[0] - r * 0.24, eye[1] + r * 0.41, eye[2] + r * 0.88, r * 0.32, r * 0.32, r * 0.33, glint, 5, 3);
      }
      f.bind(head);
      if (!raised && !spider && !scorpion && !parasite && !is('dragonfly')) {
        const a = [s * 0.13, headY + 0.16, nose],
          b = [s * 0.27, headY + 0.37, nose + 0.17];
        const c = [s * (is('longhorn', 'roach') ? 0.97 : 0.48), headY + 0.49, nose + (ant ? 0.64 : 0.42)];
        feelers.push({ bone: f.joint(...a, head), s });
        f.rod(a, b, 0.035, 0.027, dusk);
        f.rod(b, c, 0.026, 0.018, dusk);
        f.oval(...c, 0.043, 0.053, 0.045, accent, 5, 3);
        f.bind(head);
      }
      if (mantis || scorpion || sea || crab || is('antlion')) {
        const arm = f.joint(s * 0.2, y + 0.16, 0.32, root);
        jaws.push({ bone: arm, s });
        const elbow = [s * 0.71, y + (mantis ? 0.68 : 0.12), 0.65];
        const palm = [s * 0.8, y + (mantis ? 0.96 : 0.14), 1.19];
        if (f.models) {
          f.limb('Femur', [s * 0.2, y + 0.16, 0.32], elbow, 0.15, [ink, dusk, color]);
          f.oval(...elbow, 0.118, 0.115, 0.114, dusk);
          f.limb('Femur', palm, elbow, 0.177, [dusk, color, light]);
        } else {
          f.rod([s * 0.2, y + 0.16, 0.32], elbow, 0.13, 0.081, dusk);
          f.rod(elbow, palm, 0.13, 0.18, color);
        }
        if (f.models && !mantis) {
          f.part('Pincer', palm, [s * 0.24, 0.19, 0.24], [ink, color, accent]);
        } else {
          f.oval(...palm, 0.24, 0.19, 0.24, color);
          for (const edge of [-1, 1]) {
            f.rod(
              [palm[0] + edge * 0.13, palm[1], palm[2]],
              [palm[0] + edge * 0.06, palm[1] - (mantis ? 0.62 : 0.06), 1.69],
              0.12,
              0,
              accent
            );
          }
        }
      } else if (id === 'ceratomyrmex') {
        jaws.push({ bone: f.joint(s * 0.12, headY - 0.1, nose, head), s });
        f.rod([s * 0.12, headY - 0.1, nose], [s * 0.13, headY - 0.11, nose + 0.6], 0.11, 0.091, dusk);
        f.rod([s * 0.13, headY - 0.11, nose + 0.6], [s * 0.09, headY + 0.36, nose + 0.4], 0.092, 0, ivory);
      } else if (id !== 'opabinia') {
        const big = data.county || id === 'anomalocaris' || look.jaws || is('stag');
        const jaw = f.joint(s * 0.11, headY - 0.1, nose + 0.1, head);
        jaws.push({ bone: jaw, s });
        if (data.county) {
          for (let i = 0; i < 4; i++) {
            const z = nose + .32 + .087 * i;
            f.rod([s * .256, headY - .1, z], [s * .094, headY - .02, z + .045], .054, .003, ivory, 5);
          }
        }
        if (f.models) {
          f.part(
            'Jaw',
            [s * 0.11, headY - 0.1, nose + 0.08],
            [s * (big ? 0.67 : 0.23), 0.41, big ? 0.82 : 0.34],
            [ink, dusk, ivory],
            new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), swimmer ? 0.42 : 0)
          );
        } else {
          const mid = [s * (big ? 0.37 : 0.18), headY - 0.13, nose + (big ? 0.54 : 0.26)];
          f.rod([s * 0.11, headY - 0.1, nose + 0.08], mid, 0.079, 0.066, dusk);
          f.rod(mid, [s * 0.064, headY - (swimmer ? 0.49 : 0.09), mid[2] + (big ? 0.36 : 0.14)], 0.071, 0.003, ivory);
        }
      }
    }
  }
  f.bind(head);
  if (id === 'opabinia') {
    for (let i = -1; i <= 1; i++) {
      const stalk = [i * 0.22, headY + 0.59 - Math.abs(i) * 0.08, nose];
      f.rod([0, headY, nose], stalk, 0.05, 0.038, light);
      f.oval(...stalk, 0.1, 0.11, 0.1, ink);
      f.oval(stalk[0], stalk[1], nose + 0.081, 0.038, 0.04, 0.035, glint, 5, 3);
    }
    f.rod([0, headY, nose], [0, headY - 0.14, 1.95], 0.12, 0.063, accent);
    for (const s of sides) f.rod([0, headY - 0.14, 1.95], [s * 0.13, headY, 2.2], 0.069, 0.01, light);
  }
  if (look.horn || look.snout || is('weevil', 'dung') || id === 'ceratomyrmex') {
    const h = is('weevil') ? -0.1 : id === 'ceratomyrmex' ? 0.33 : 0.61;
    f.rod([0, headY + 0.07, nose], [0, headY + h, nose + 0.46], 0.15, 0.08, color);
    f.rod([0, headY + h, nose + 0.46], [0, headY + h, nose + 0.72], 0.08, 0.02, light);
  }
  f.bind(root);
  if (look.thorn || look.globes) {
    for (const s of sides) {
      f.rod([0, y, 0], [s * 0.19, y + 0.9, -0.04], 0.15, 0.01, light);
      if (look.globes) f.oval(s * 0.19, y + 0.9, -0.04, 0.16, 0.16, 0.16, color);
    }
  }
  if (id === 'hallucinochrysa' || look.cloak) {
    for (let i = 0; i < 13; i++) {
      const x = 0.5 * sin(i * 2.4),
        z = -0.25 + 0.56 * cos(i * 2.4);
      if (f.models) {
        const stem = [x * 0.54, y + 0.48, z * 0.58];
        f.rod([x * 0.35, y + 0.13, z * 0.58], stem, 0.043, 0.019, dusk);
        f.wing('Leaf', stem, [x * 1.39, y + 0.78 + 0.15 * sin(i), z * 1.39], 0.24, 0.09, [
          0x372b17,
          [0x8aa439, 0x794121, 0xba9639][i % 3],
          0xdcc66d,
        ]);
      } else {
        f.rod([x * 0.55, y + 0.13, z], [x, y + 0.65, z], 0.044, 0.012, dusk);
        f.oval(x, y + 0.6, z, 0.23, 0.12, 0.26, [0x8aa439, 0x794121, 0xba9639][i % 3], 6, 3, 0.11);
      }
    }
  }
  if (scorpion || spider || sea) {
    const tail = f.joint(0, y, -0.67, root);
    segments.push({ bone: tail, i: 0, t: 1 });
    const path = scorpion
      ? [
          [-0.7, 0],
          [-1.11, 0.28],
          [-1.22, 0.78],
          [-1, 1.28],
          [-0.56, 1.41],
          [-0.23, 1.33],
          [-0.05, 1.02],
        ]
      : spider
        ? [
            [-0.78, 0],
            [-1.31, 0.27],
            [-1.87, 0.24],
            [-2.43, 0.62],
          ]
        : [
            [-0.72, 0],
            [-1.33, 0.09],
            [-2.06, 0.04],
          ];
    for (let i = 1; i < path.length; i++) {
      const [z0, yy] = path[i - 1],
        [z, h] = path[i],
        w = spider ? 0.044 : 0.14;
      if (f.models && scorpion) {
        f.limb(i === path.length - 1 ? 'Barb' : 'Femur', [0, y + yy, z0], [0, y + h, z], w * 1.32, [
          ink,
          color,
          i === path.length - 1 ? accent : light,
        ]);
      } else {
        f.rod(
          [0, y + yy, z0],
          [0, y + h, z],
          w,
          i === path.length - 1 ? 0 : w,
          i === path.length - 1 ? accent : main,
          7
        );
      }
      f.oval(0, y + yy, z0, w * 1.22, w * 1.1, w * 1.21, color, 7, 4);
    }
    if (sea) f.oval(0, y + 0.09, -1.71, 0.3, 0.054, 0.44, light);
  }
  if (flyer && !beetle && !fossil)
    for (const s of sides) {
      for (const j of [-1, 1]) {
        const bone = f.joint(s * 0.13, y + 0.21, 0.13 * j, root);
        wings.push({ bone, s, lag: j > 0 ? 0 : 0.49 });
        const broad = broadWing;
        const w = j > 0 ? 0.95 : 0.77,
          h = y + 0.29,
          z = j * (broad ? 0.52 : 0.26);
        if (f.models) {
          f.wing(
            broad ? 'Moth' : 'Wing',
            [s * 0.13, y + 0.21, 0.13 * j],
            [s * 2 * w, h, z * 1.36],
            broad ? 0.66 : 0.26,
            0.074,
            [ink, j > 0 ? color : main, broad ? accent : light]
          );
        } else {
          f.oval(s * w, h, z, w, 0.061, broad ? 0.65 : 0.255, j > 0 ? light : color, 12, 5);
          f.rod([0, h, 0], [s * 1.85 * w, h + 0.046, z], 0.037, 0.01, dusk);
          if (broad)
            for (const [r, tint, dy] of [
              [0.33, dusk, 0.039],
              [0.27, accent, 0.064],
              [0.16, ink, 0.09],
              [0.065, glint, 0.11],
            ]) {
              f.oval(s * 1.36 * w, h + dy, z, r, 0.04, r, tint, 10, 4);
            }
        }
      }
    }
  f.bind(root);
  const pupils = [];
  if (id === 'secondhand' || parasite) {
    // An eyespot on each side of the dorsal crest. Its pupil ticks in time.
    const h = y + (parasite ? 1.38 : 0.75),
      r = parasite ? 0.65 : 0.46;
    f.oval(0, h, -0.38, r, r * 1.17, 0.22, dusk, 11, 5);
    for (const s of sides) {
      const z = -0.38 + s * 0.18;
      f.oval(0, h, z, r * 0.76, r * 0.87, 0.12, parasite ? gold : 0xa57dff, 12, 5);
      for (let j = 0; j < 9; j++) {
        const a = (j * PI * 2) / 9;
        f.oval(sin(a) * r * 0.76, h + cos(a) * r * 0.88, z, 0.054, 0.074, 0.049, accent, 5, 3);
      }
      pupils.push({ bone: f.joint(0, h, z + s * 0.12, root), s });
      f.oval(0, h + r * 0.17, z + s * 0.09, 0.18 * r, 0.49 * r, 0.08, ink, 7, 4);
      f.oval(0, h + r * 0.39, z + s * 0.16, 0.055, 0.06, 0.044, ivory, 5, 3);
      f.bind(root);
    }
  }
  const wheels = [];
  let rotor;
  // Only botched Stage II still uses the original variety chassis.
  if (evo === 1) {
    const metal =
      {
        teal: 0x3bbbad,
        brass: gold,
        copper: 0xc6743c,
        red: 0xd14e36,
        gold,
        olive: 0x758340,
        gunmetal: iron,
        cream: ivory,
      }[variety?.metal] || steel;
    if (variety?.base) {
      f.box(0, 0.29, -0.08, 0.98, 0.21, 1.33, metal);
      if (variety.base === 'slug') {
        f.oval(0, 0.145, -0.21, 0.66, 0.19, 1.08, 0x8fbd50);
      } else if (variety.base === 'rotor') {
        rotor = f.joint(0, 0.13, 0, root);
        f.rod([0, 0, 0], [0, 0.33, 0], 0.16, 0.19, iron, 8);
        for (let i = 0; i < 4; i++) {
          const a = PI * i * 0.5;
          f.rod([0, 0.09, 0], [sin(a) * 0.98, 0.09, cos(a) * 0.98], 0.086, 0.062, gold);
        }
      } else {
        for (const s of sides) {
          f.bind(root);
          const tracks = variety.base === 'tracks';
          if (tracks) f.box(s * 0.52, 0.24, -0.11, 0.34, 0.46, 1.42, iron);
          for (const z of tracks ? [-0.62, -0.1, 0.41] : [-0.6, 0.43]) {
            const r = tracks ? 0.22 : 0.29;
            wheels.push(f.joint(s * 0.49, r, z, root));
            f.rod([s * 0.46, r, z], [s * 0.74, r, z], r, r, ink, 10);
            f.rod([s * 0.74, r, z], [s * 0.77, r, z], r * 0.68, r * 0.68, metal, 7);
            f.box(s * 0.788, r, z, 0.035, 0.064, r * 1.21, gold);
          }
        }
      }
      f.bind(root);
    }
    for (const s of sides) {
      const back = [s * 0.38, y + 0.31, -0.18],
        top = [s * 0.48, y + 0.73, -0.48];
      // Anchor the standard Barn rig to narrow trunks and flying thoraxes.
      if (fossil) {
        f.rod([0, y, -0.18], back, 0.1, 0.13, iron, 6);
        f.oval(...back, 0.15, 0.15, 0.15, metal, 7, 4);
      }
      f.rod(back, top, 0.17, 0.2, metal, 7);
      f.oval(...top, 0.16, 0.14, 0.16, style.botched ? 0xe070ff : gold, 7, 3);
    }
    f.bind(head);
    f.oval(0, headY + 0.21, nose, face * 1.2, 0.15, face * 1.26, metal);
    f.oval(0, headY + 0.24, nose + face, 0.098, 0.098, 0.098, glint);
  }

  paintBrow(f, head, data.specimen, headY, nose, face);
  const mesh = f.rig();
  paintSpecimen(mesh, data.specimen);
  const scale =
    (wild ? fossil?.scale || scaleOf[id] || 1 : 0.81) *
    ((data.specimen?.scale || 100) / 100) *
    (data.exhibit ? 0.73 : 1);
  mesh.scale.setScalar(scale);
  // Only static exhibits and older snapshots use a local hover. Live bugs
  // travel in world metres, independently of how large their mesh is.
  const lift = rotor ? 0.28 : variety?.base || beetle ? 0 : flyer ? 0.87 : swimmer ? 0.32 : 0;
  mesh.geometry.computeBoundingBox();
  const bounds = mesh.geometry.boundingBox;
  const height = (bounds.max.y + (Number.isFinite(data.altitude) ? 0 : lift)) * scale;
  // Let long-bodied encounters be selected along the trunk as well as the head.
  const radius = scale * (fossil ? min(1.38, max(1, (bounds.max.z - bounds.min.z) / 3.45)) : 1);
  const offset = [...String(data.id || id)].reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 1009, 0) * 0.031;
  const stride = many ? 0.61 : eight || stick ? 1.36 : hopper ? 1.54 : ant ? 0.87 : 1.05;
  const cadence = broadWing ? 11.5 : id === 'cascoplecia' ? 34 : id === 'mazothairos' ? 17 : beetle ? 29 : 23;
  const signal = signalClock();
  let gait = offset % 1,
    flight = offset,
    swimPhase = offset,
    liftNow = lift,
    bank = 0,
    pitch = 0,
    previousAttack = 0,
    attack = 0;

  // World-space contact point for food. Follow the posed skull, including a
  // swimming body's pitch, the mesh's terrain tilt and the specimen's size.
  const biteDepth = id === 'archaea' ? 1.25 : id === 'opabinia' ? 1.23 : id === 'anomalocaris' ? 0.68 : face + 0.065;
  const biteDrop = id === 'archaea' ? 0.21 : swimmer ? 0.22 : face * 0.35;
  const pincers = sea || scorpion || crab || id === 'tokummia';
  let grasp = 0;
  // Long, low-bodied animals reach the ground with a smaller head dip.
  const reachTilt = many
    ? min(1, (headY + lift - biteDrop - 0.09) / (0.1 * nose + 0.27 * biteDepth + 0.13 * y))
    : id === 'aethiocarenus'
      ? 1.56
      : 1;

  // Apply the gesture before planting the feet. The server supplies one
  // clock for both animals, irrespective of their different idle rhythms.
  function gesture({ kind, role = 0, progress: p }) {
    const ease = T.MathUtils.smoothstep;
    const hold = ease(p, 0, 0.1) * (1 - ease(p, 0.89, 1));
    if (kind === 'court') {
      // Answer each antenna flourish half a phrase later.
      const phrase = 3 * PI * p;
      const call = max(0, (role ? -1 : 1) * sin(2 * phrase)) * hold;
      root.position.y += y * 0.24 * call;
      root.rotation.x -= (many ? 0.05 : 0.14) * call;
      root.rotation.z += 0.12 * hold * sin(phrase);
      head.rotation.x -= 0.28 * call;
      head.rotation.y += 0.19 * hold * cos(phrase);
      for (const { s, bone } of feelers) {
        bone.rotation.x += call * (0.34 + 0.38 * sin(8 * phrase + s));
        bone.rotation.y += s * 0.33 * call * cos(6 * phrase);
      }
      for (const { s, bone, cover } of wings) {
        if (!cover) bone.rotation.z += s * 0.48 * call;
      }
    } else if (kind === 'mate' || kind === 'lay') {
      // A ripple travels down segmented abdomens. Short-bodied beetles
      // rock back over their planted rear legs instead.
      const laying = kind === 'lay';
      const beat = 6 * PI * p - (role ? 0.55 : 0);
      const settle = hold * (0.7 + 0.3 * sin(beat));
      root.position.y -= y * (laying ? 0.25 : 0.13) * settle;
      root.rotation.x -= (many ? 0.026 : 0.094) * settle;
      root.rotation.y -= laying ? 0.1 * sin(beat) * hold : 0.13 * settle;
      root.position.x += laying ? 0 : 0.095 * hold;
      head.rotation.x += 0.18 * settle;
      for (const seg of segments) {
        seg.bone.position.x += seg.t * hold * (0.05 * sin(beat - seg.t * PI) + (laying ? 0 : 0.09));
      }
    } else if (kind === 'duel') {
      // Four alternating pushes. Load the rear legs, meet the other
      // animal's mandibles and give ground a fraction after contact.
      const beat = 4 * p,
        phase = beat % 1;
      const pushing = Math.floor(beat) % 2 === role;
      const brace = ease(phase, 0, 0.26) * (1 - ease(phase, 0.3, 0.48));
      const push = ease(phase, 0.29, 0.5) * (1 - ease(phase, 0.62, 1));
      const yieldBack = ease(phase, 0.46, 0.64) * (1 - ease(phase, 0.66, 1));
      const force = pushing ? push - 0.44 * brace : -0.68 * yieldBack;
      root.position.z += 0.32 * force;
      root.position.y -= y * (0.14 * brace + 0.06 * hold);
      root.rotation.x += (many ? 0.06 : 0.15) * force;
      head.rotation.x -= 0.33 * force;
      head.rotation.z += (role ? 1 : -1) * 0.16 * push;
      for (const { s, bone } of jaws) {
        bone.rotation.y += s * (0.36 * brace - 0.23 * force);
        bone.rotation.x -= 0.22 * push;
      }
    } else if (kind === 'fish' || kind === 'prey') {
      // Compress, snap shut on contact, then lift the catch to feed.
      const fish = kind === 'fish';
      const d = p - (fish ? 0.55 : 0.46);
      const wait = ease(p, 0, 0.24) * (1 - ease(d, -0.065, 0));
      const snap = ease(d, -0.06, 0) * (1 - ease(d, 0.014, 0.13));
      const carry = ease(d, 0.01, 0.15) * (1 - ease(p, 0.88, 1));
      const chew = carry * sin(2 * PI * d * (fish ? 11 : 9));
      const dip = snap * reachTilt;
      root.position.y += y * (0.14 * carry - 0.22 * wait - 0.13 * dip);
      root.position.z += (fish ? 0.28 : 0.4) * snap - 0.13 * wait;
      root.rotation.x += (many ? 0.1 : 0.2) * (dip - 0.67 * carry);
      head.rotation.x += (many ? 0.17 : 0.29) * dip - 0.34 * carry + 0.1 * chew;
      head.rotation.y += wait * (fish ? 0.14 : 0.067) * sin(4 * PI * p);
      if (pincers) grasp = 1 - ease(d, 0.056, 0.17);
      const close = pincers ? 0.65 * grasp - 0.14 : 0.18;
      for (const { s, bone } of jaws) {
        bone.rotation.y += s * (0.26 * wait - close * (snap + carry) + 0.1 * chew);
        if (pincers) bone.rotation.x += 0.07 * snap - 0.14 * carry;
      }
    }
  }

  return {
    mesh,
    portraitRig: { head, eyes, legs },
    height,
    radius,
    shiny,
    airborne: !!((flyer && !variety?.base) || rotor),
    swimmer,
    span: flyer ? bounds.max.x * scale : 0,
    mouth(out) {
      head.localToWorld(out.set(0, -biteDrop, biteDepth));
      if (grasp) {
        // The pincers catch first, then pass the food to the mouth.
        const clam = id === 'tokummia';
        jaws[0].bone.localToWorld(leftGrip.set(-0.6, clam ? 0.18 : -0.06, clam ? 0.8 : 1.25));
        jaws[1].bone.localToWorld(rightGrip.set(0.6, clam ? 0.18 : -0.06, clam ? 0.8 : 1.25));
        out.lerp(leftGrip.lerp(rightGrip, 0.5), grasp);
      }
      return out;
    },
    pose(t, dt, speed, state, reduced, altitude = state.altitude, steering = 0, curl = 0) {
      t += offset;
      const flying = flyer && !variety?.base && Number.isFinite(altitude);
      const settled = !flying || altitude < 0.1;
      const asleep = (settled && state.behavior === 'sleep') || state.hp === 0;
      const interaction = wild && settled && !state.owner && state.interaction;
      const feeding = !interaction && settled && state.behavior === 'feed';
      const grazing = feeding || (!interaction && state.behavior === 'graze');
      const fleeing = state.behavior === 'flee' || state.behavior === 'scatter';
      const stalking = !interaction && ['stalk', 'chase', 'prowl', 'raid'].includes(state.behavior);
      const defending = !interaction && (state.behavior === 'defend' || state.behavior === 'spar');
      const alert = defending || state.behavior === 'alert';
      const lured = state.behavior === 'lured' || state.behavior === 'scavenge';
      const still = reduced || asleep;
      const braced = state.guard > 0 || state.ready > 0 || state.behavior === 'shelter';
      const hit = max(0, min(1, (state.hurt || 0) * 4));
      // A partner's attack timer includes its 150 ms wind-up. Wild damage,
      // conversely, starts when wind reaches one and the timer is issued.
      const sample = max(0, state.attack || 0);
      attack = sample !== previousAttack ? sample : max(0, attack - dt);
      previousAttack = sample;
      const wind = state.swing ? 0.88 : state.wind || 0;
      const strike = state.swing ? 0 : min(1, attack / (wild ? 0.36 : 0.2)) ** 2;
      const lunge = (reduced ? 0.43 : 1) * (strike * (clawed ? 0.32 : 0.43) - wind * 0.19);
      const move = asleep ? 0 : min(1, Math.sqrt(speed)) * (stalking ? 0.74 : 1);
      // A planted tarsus travels backwards by exactly the distance covered.
      // Cap the fastest partner sprints so a gait still reads on a phone.
      if (move) gait = (gait + dt * min(5.4, speed / (scale * stride * move))) % 1;
      const phase = 2 * PI * gait;
      const beat = sin(phase);
      const hop = hopper && !still && !variety?.base ? 0.41 * move * max(0, beat) : 0;
      const aloft = feeding || asleep ? 0 : lift;
      liftNow = flying ? 0 : reduced ? aloft : liftNow + (aloft - liftNow) * (1 - Math.exp(-dt * 7));
      // Leave the wings extended until the feet reach the ground. Bank into
      // a turn and raise the nose as the flight path steepens on a climb.
      const open = flying ? min(1, max(0, altitude) / 0.45) : lift > 0 ? liftNow / lift : 0;
      const airborne = flying && !still ? min(1, max(0, altitude - 0.36) / 1.44) : 0;
      const ease = airborne ? 1 - Math.exp(-dt * 13) : 1;
      if (airborne) {
        bank += (max(-0.78, min(0.78, state.bank || 0)) * airborne - bank) * ease;
        pitch += (-Math.atan2(state.climb || 0, max(4, speed)) * 0.58 * airborne - pitch) * ease;
      } else bank = pitch = 0;
      if (rotor && !reduced) rotor.rotation.y = t * 12;
      for (const wheel of wheels) wheel.rotation.x = phase;
      const dip = grazing ? (feeding ? 0.41 : 0.14) + (still ? 0 : 0.13 * sin(t * 6)) : 0;
      const breath = still ? 0 : sin(t * (many ? 1.9 : 2.76) + 0.37 * sin(t)) * (flyer ? 0.016 + 0.069 * open : 0.016);
      const turn =
        still || stalking || alert || interaction
          ? 0
          : Math.tanh(2.4 * sin(t * 1.49)) * max(0, cos(t * 0.83)) * (1 - move);
      const weave = still ? 0 : beat * move * (eight ? 0.064 : many ? 0.018 : 0.035);
      for (const { bone, s } of pupils) {
        // The Second Hand runs backwards. The Union Tick stops for lunch.
        const ticks = parasite && feeding ? 0 : Math.floor(t * 2) % 12;
        bone.rotation.z = still ? 0 : s * (parasite ? -1 : 1) * ((ticks * PI) / 6 + wind * PI);
      }
      root.position.x = weave;
      root.position.y =
        (asleep ? y * 0.76 + liftNow : y + liftNow + hop) +
        breath +
        (still ? 0 : move * 0.023 * cos(phase * 2)) -
        y * (braced ? 0.24 : stalking ? 0.23 : defending ? 0.14 : wind * 0.14) +
        (flyer ? open * (wind * 0.27 - strike * 0.29) : 0);
      root.position.z = lunge - hit * 0.12;
      root.rotation.x =
        (many ? 0.36 : 1) * (strike * 0.14 - wind * 0.17 + dip * 0.18) +
        (flyer ? move * (flying ? airborne : open) * 0.16 + pitch : fleeing ? 0.07 : 0);
      root.rotation.y = weave * (eight ? -1.24 : 0.69);
      const bend = still ? 0 : steering;
      root.rotation.z =
        state.hp === 0 ? 1.32 : hit * 0.18 + weave + bank - bend * (flyer ? 0.21 : 0.08) + (flyer && !still ? 0.08 * open * sin(t * 2.12) : 0);
      head.rotation.x = dip + (asleep ? 0.4 : braced ? 0.23 : strike * 0.17 - wind * 0.1);
      if (alert) head.rotation.x -= 0.19;
      if (!still && state.behavior === 'joy') {
        root.position.y += 0.43 * Math.abs(sin(t * 7));
        root.rotation.z += 0.19 * sin(t * 7);
        head.rotation.x -= 0.27;
      }
      if (lured) head.rotation.x += 0.21 + (still ? 0 : 0.087 * sin(t * 5.4));
      head.rotation.y = bend * 0.32 + turn * (mantis ? 0.51 : lured ? 0.11 : 0.27) - root.rotation.y;
      head.rotation.z = turn * 0.11 - bank * 0.57;
      const blink = still ? 1 : 1 - 0.91 * max(0, 1 - Math.abs((t % 4.7) - 1.4) * 8);
      for (const eye of eyes) eye.scale.y = asleep ? 0.096 : blink;
      if (id === 'mesophyletis') head.rotation.x += wind * 0.59;
      if (id === 'eophyllium') root.rotation.z += wind * 0.69;
      if (id === 'aethiocarenus') head.rotation.z += wind * 0.48;
      for (const { bone, s } of feelers) {
        const flick = still ? 0 : sin(t * 7.3 + s) * (0.065 + 0.14 * max(0, sin(t * 1.8 + s)));
        bone.rotation.y = s * (asleep ? -0.32 : wind * 0.23 + flick);
        bone.rotation.x = asleep ? 0.37 : flick * (lured ? 1.39 : 0.63) - dip - (alert ? 0.31 : 0);
      }
      const order = !wild && !still && signal(state, dt);
      if (order) partnerSignal(state.command, order, root, head, feelers);
      const glide = max(0, min(1, pitch * 2.6));
      flight = (flight + dt * cadence * (1 + 0.24 * move + 0.44 * wind - pitch)) % (2 * PI);
      for (const { bone, s, lag = 0, folded, fork, cover, membrane } of wings) {
        if (cover) {
          const spread = min(1, open * 1.65);
          bone.rotation.set(0.89 * spread, -s * 0.71 * spread, s * 0.19 * spread);
        } else if (fork) {
          bone.rotation.x = strike * 1.67 - wind * 0.34 + hop * 4;
        } else if (folded) {
          const strum = id === 'archaboilus' ? 0.08 + wind * 0.16 : 0.03;
          bone.rotation.z = s * (wind * 0.38 + (still ? 0 : sin(t * 13 + s) * (strum + move * 0.07)));
        } else {
          const wave = still ? 0 : sin(flight - lag) * (1 - glide * 0.81);
          const beatSize = broadWing ? 0.82 : id === 'cascoplecia' ? 0.39 : 0.62;
          if (membrane) bone.scale.setScalar(max(0.001, (open - 0.27) / 0.73));
          bone.rotation.z = s * (0.12 + open * (0.29 + wave * beatSize + wind * 0.21 - glide * 0.22));
          bone.rotation.y = s * (0.96 * (1 - open) + open * (0.17 * move + wave * 0.11));
          bone.rotation.x = still ? 0 : open * (0.23 - glide * 0.19) * cos(flight - lag);
        }
      }
      for (const { bone, s } of jaws) {
        const rattle = data.county && alert && !still ? .21 * max(0, sin(t * 2.3)) * max(0, cos(t * 19)) : 0;
        const chew = still ? 0 : grazing ? 0.21 * sin(t * 12) : 0.046 * sin(t * 3 + s) + rattle;
        bone.rotation.y = s * (wind * 0.5 - strike * 0.37 + chew - (braced ? 0.23 : 0) + (defending ? 0.29 : 0));
        bone.rotation.x = clawed ? -wind * 0.42 + strike * 0.27 - (braced ? 0.58 : 0) : 0.58 * chew;
      }
      if (swimmer) swimPhase = (swimPhase + dt * (3.7 + move * 1.6)) % (2 * PI);
      for (const seg of segments) {
        const wave = still ? 0 : sin((swimmer ? swimPhase : phase + t * 1.46) - seg.i * 0.59);
        seg.bone.position.x = wave * seg.t * (swimmer ? 0.21 : 0.09) * (0.32 + move);
        seg.bone.rotation.z = wave * (swimmer ? 0.43 : 0.08);
        seg.bone.rotation.y = wave * (spider || sea ? 0.33 : 0.08);
        if (id === 'arthropleura') {
          // Bend along an arc of constant length, trailing the head on turns.
          const arc = seg.t * (curl * 2.95 - bend * 1.4);
          const length = 2.93 * seg.t;
          if (Math.abs(arc) > 0.001) {
            seg.bone.position.x -= length * (1 - cos(arc)) / arc;
            seg.bone.position.z = 0.64 - length * sin(arc) / arc;
          } else seg.bone.position.z = seg.bone.userData.pivot.z;
          seg.bone.rotation.y += arc;
        }
        seg.bone.rotation.x = scorpion
          ? strike * 0.95 - wind * 0.36 + wave * 0.085
          : id === 'euphoberia'
            ? 0.36 * wind
            : 0;
      }
      grasp = 0;
      if (interaction && !still && !wind && !hit && !strike && !braced) gesture(interaction);
      bodyInverse.copy(root.quaternion).invert();
      for (const leg of legs) {
        const step = (gait + leg.offset) % 1;
        if (flyer && !asleep && (flying ? altitude > 0 : liftNow > 0.08)) {
          // Fold knees below the wing roots, then trail the feet behind them.
          // Both airborne wilds and hovering exhibits need downstroke clearance.
          const tuck = min(1, (flying ? altitude : liftNow) / 0.78);
          leg.upper.rotation.set(0, leg.s * 0.61 * tuck, -leg.s * 0.74 * tuck);
          leg.lower.rotation.set(0.65 * tuck, -leg.s * 0.19 * tuck, leg.s * 0.57 * tuck);
          continue;
        }
        if (liftNow > 0.08 || asleep) {
          leg.upper.rotation.set(0, leg.s * 0.19 * move, leg.s * (asleep ? 0.41 : 0.28 + 0.17 * move));
          leg.lower.rotation.set(0, 0, -leg.s * (0.63 + 0.15 * move));
          continue;
        }
        const swing = max(0, (step - 0.57) / 0.43);
        const reach = step <= 0.57 ? 0.285 - step : 0.57 * swing * swing * (3 - 2 * swing) - 0.285;
        const lift = sin(PI * swing) * move * (many ? 0.084 : eight ? 0.23 : 0.16);
        const push = leg.long ? -hop * 0.86 : 0;
        plantLeg(
          root,
          leg,
          reach * stride * move + push + lunge * 0.56,
          lift + hop * (leg.long ? 0.65 : 1.13),
          (braced || defending ? 0.08 : 0) + lift * 0.28
        );
      }
      if (hunterPose) {
        const hiddenNow =
          wild && !state.owner && !state.aim && !interaction && ['perch', 'buried', 'thicket'].includes(state.behavior)
            ? 1
            : 0;
        hidden = hidden === undefined || reduced ? hiddenNow : T.MathUtils.damp(hidden, hiddenNow, 12, dt);
        hunterPose({ hide: hidden, idle: still ? 0 : t, wind, strike, state, reduced, dt });
      }
      mesh.material.emissive.setRGB(
        hit * 0.75 + wind * (id === 'wiwaxia' ? 0.67 : 0.17),
        hit * 0.13,
        state.guard ? 0.5 : 0
      );
    },
  };
}

function spectacles(f, style) {
  const shades = style === 'shades', frame = shades ? 0x151520 : 0xaa6329;
  f.rod([-0.036, 1.59, 0.269], [0.036, 1.59, 0.269], 0.009, 0.009, frame);
  for (const s of sides) {
    const point = a => [s * (0.098 + 0.073 * cos(a)), 1.581 + 0.061 * sin(a), 0.239 - 0.026 * cos(a)];
    f.rod(point(0), [s * 0.227, 1.57, 0.015], 0.011, 0.007, frame);
    if (shades) {
      f.oval(s * 0.1, 1.58, 0.249, 0.094, 0.061, 0.026, frame, 10, 6);
      f.box(s * 0.1, 1.621, 0.251, 0.19, 0.019, 0.037, frame);
      f.box(s * 0.1 - 0.025, 1.593, 0.275, 0.013, 0.036, 0.003, steel, -0.5);
    } else {
      for (let i = 0; i < 14; i++) f.rod(point(i * PI / 7), point((i + 1) * PI / 7), 0.008, 0.008, frame);
    }
  }
}

// Blender packs the ears and hat into J3. Keep the ears with the face
// and let the rigid hat follow the brow without distorting its lamp.
function fitHelmet(mesh, neck, hat, dye) {
  const { color, skinIndex, position } = mesh.geometry.attributes;
  const tint = dye && new T.Color(dye);
  for (let i = 0; i < color.count; i++) {
    if (skinIndex.getX(i) !== hat.userData.index) continue;
    if (position.getY(i) < 1.65) {
      skinIndex.setX(i, neck.userData.index);
      continue;
    }
    // Only the gold shell and honey brim have blue below 3% of red.
    const r = color.getX(i);
    if (tint && color.getZ(i) < r * 0.03) color.setXYZ(i, r * tint.r, r * tint.g, r * tint.b);
  }
}

// Scale from the soles, then cancel the body proportions at the neck (J3)
// so changing weight never widens the portrait, glasses or hard hat.
export function sizeMiner(mesh, outfit) {
  const height = (outfit.height ?? 100) / 100, weight = (outfit.weight ?? 100) / 100;
  const head = (outfit.head ?? 100) / 100, depth = 1 + (weight - 1) * 0.8;
  mesh.scale.set(weight, height, depth);
  const wide = head * (outfit.headWidth ?? 100) / 100, tall = head * (outfit.headHeight ?? 100) / 100;
  mesh.skeleton.bones[3].scale.set(wide / weight, tall / height, head / depth);
  // The brim clears the widest hair, but the lamp stays circular.
  const hat = max(0.9 * head, wide);
  mesh.skeleton.bones.at(-1).scale.set(hat / wide, hat / tall, 1);
  shapeJaw(mesh.geometry, outfit.jaw);
  return { height: 1.41 * height + 0.26 * tall + 0.33 * hat, radius: 0.6 * weight };
}

export function makeMiner(id, models = null, colors, portrait = minerPortrait({ id, colors }), field) {
  const { outfit = {} } = portrait;
  const f = new Anatomy(models),
    root = f.joint(0, 0.91, 0),
    limbs = [];
  const torso = f.joint(0, 0.94, 0, root);
  let seed = 0;
  for (const char of String(id)) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const jacket = colors?.jacket ?? [0x167570, 0x3760a7, 0xb83e2b, 0x675c96, 0x5c773b][seed % 5];
  const canvas = 0xab5e2d,
    boots = 0x4e3025,
    skin = colors?.skin ?? [0xe4aa76, 0xab6d40, 0x78452d][seed % 3];
  const pack = f.joint(0, 1.32, -0.25, torso);
  const neck = f.joint(0, 1.41, 0, torso);
  for (const s of sides) {
    const hip = f.joint(s * 0.124, 0.86, 0, root);
    const knee = f.joint(s * 0.13, 0.48, 0.015, hip);
    const ankle = f.joint(s * 0.135, 0.15, 0, knee);
    const arm = f.joint(s * 0.267, 1.318, 0, torso);
    const elbow = f.joint(s * 0.36, 1.03, -0.066, arm);
    limbs.push({ s, arm, elbow, knee, hip, ankle });
  }
  if (models) f.dress(jacket, skin);
  const equipment = field && miningGear(f, { root, torso, pack, neck, limbs }, field.chimera);
  const hat = f.joint(0, 1.67, 0, neck);
  if (models) f.parts[neck.userData.index].bone = hat.userData.index;
  else {
    f.bind(torso);
    f.rod([0, 0.82, 0], [0, 1.36, 0], 0.21, 0.286, jacket, 9);
    f.oval(0, 0.92, 0, 0.25, 0.079, 0.24, boots);
    f.oval(0, 1.39, 0, 0.24, 0.09, 0.26, 0xe44823);
    f.bind(pack);
    f.box(0, 1.13, -0.264, 0.48, 0.46, 0.23, canvas);
    f.box(0, 1.11, -0.395, 0.38, 0.25, 0.051, 0xd4924c);
    f.rod([-0.305, 1.35, -0.32], [0.305, 1.35, -0.32], 0.104, 0.104, 0x849a6a, 8);
    // A rolled bedroll with bound ends, a canvas flap and a small brass clasp.
    f.box(0, 1.251, -0.405, 0.434, 0.12, 0.047, 0xa76736);
    f.box(0, 1.2, -0.43, 0.07, 0.074, 0.015, 0x613d24);
    f.box(0, 1.184, -0.44, 0.05, 0.027, 0.012, 0xe7b969);
    for (const s of sides) {
      f.rod([s * 0.17, 1.35, -0.32], [s * 0.209, 1.35, -0.32], 0.111, 0.111, 0x493524, 10);
      f.rod([s * 0.305, 1.35, -0.32], [s * 0.31, 1.35, -0.32], 0.069, 0.068, 0x62744e, 10);
      f.rod([s * 0.31, 1.35, -0.32], [s * 0.313, 1.35, -0.32], 0.038, 0.038, 0xb7b486, 8);
      f.bind(torso);
      f.rod([s * 0.177, 1.31, -0.19], [s * 0.19, 1.341, 0.18], 0.058, 0.057, boots, 7);
      f.rod([s * 0.19, 1.341, 0.18], [s * 0.178, 0.98, 0.155], 0.048, 0.044, boots, 7);
      f.bind(pack);
    }
    f.bind(hat);
    f.oval(0, 1.76, 0, 0.282, 0.208, 0.284, outfit.helmet ?? gold, 16, 8);
    f.oval(0, 1.85, 0, 0.052, 0.133, 0.25, outfit.helmet ?? 0xf2a927, 12, 6);
    f.box(0, 1.813, -0.287, 0.153, 0.052, 0.041, 0x6d5129);
    f.box(0, 1.817, -0.31, 0.118, 0.032, 0.012, 0xf7ca68);
    f.oval(0, 1.756, 0.046, 0.326, 0.035, 0.329, outfit.helmet ?? gold, 11, 4);
    f.oval(0, 1.801, 0, 0.292, 0.069, 0.295, iron);
    f.rod([0, 1.83, 0.23], [0, 1.83, 0.34], 0.092, 0.092, steel, 8);
    f.oval(0, 1.83, 0.345, 0.077, 0.077, 0.028, glint);
    for (const { s, hip, knee, ankle, arm, elbow } of limbs) {
      f.bind(neck);
      f.oval(s * 0.228, 1.58, -0.015, 0.039, 0.06, 0.035, skin, 7, 4);
      f.bind(pack);
      f.rod([s * 0.245, 1.18, -0.26], [s * 0.245, 0.98, -0.26], 0.062, 0.062, steel, 8);
      f.box(s * 0.142, 1.16, -0.424, 0.042, 0.42, 0.026, boots);
      f.box(s * 0.142, 1.14, -0.444, 0.062, 0.065, 0.019, gold);
      f.bind(hip);
      f.rod([s * 0.124, 0.88, 0], [s * 0.13, 0.48, 0.015], 0.135, 0.103, 0x293746, 7);
      f.bind(knee);
      f.rod([s * 0.13, 0.5, 0.015], [s * 0.135, 0.15, 0], 0.109, 0.098, 0x2f4658, 7);
      f.rod([s * 0.135, 0.15, 0], [s * 0.135, 0.31, 0], 0.115, 0.122, boots, 7);
      f.bind(ankle);
      f.box(s * 0.135, 0.033, 0.054, 0.224, 0.061, 0.32, 0x282729);
      f.oval(s * 0.135, 0.15, 0.01, 0.116, 0.1, 0.12, boots, 7, 4);
      f.oval(s * 0.135, 0.107, 0.056, 0.128, 0.107, 0.183, boots);
      f.bind(arm);
      f.oval(s * 0.267, 1.26, 0, 0.134, 0.149, 0.134, jacket);
      f.rod([s * 0.267, 1.29, 0], [s * 0.36, 1.03, -0.066], 0.12, 0.091, jacket);
      f.rod([s * 0.326, 1.159, -0.035], [s * 0.34, 1.124, -0.045], 0.122, 0.121, 0xfbbb47, 8);
      f.rod([s * 0.354, 1.075, -0.059], [s * 0.365, 1.021, -0.066], 0.103, 0.096, 0x473734, 8);
      f.bind(elbow);
      f.rod([s * 0.36, 1.03, -0.066], [s * 0.365, 0.85, 0.14], 0.091, 0.075, skin);
      f.oval(s * 0.365, 0.83, 0.16, 0.103, 0.119, 0.096, canvas);
      f.rod([s * 0.36, 0.927, 0.06], [s * 0.365, 0.89, 0.107], 0.092, 0.105, boots, 7);
    }
  }
  f.bind(neck);
  if (outfit.glasses && outfit.glasses !== 'none') spectacles(f, outfit.glasses);
  const { hair, style } = portrait;
  if (style !== 'bald') {
    if (models && style !== 'buzz') f.part('JHair', [0, 0, 0], [1, 1, 1], [hair, skin]);
    else f.oval(0, 1.61, -0.054, 0.232, 0.178, 0.197, hair, 16, 9);
    if (style === 'bun') f.oval(0, 1.536, -0.262, 0.11, 0.1, 0.104, hair);
    if (style === 'long') {
      for (const s of sides) f.oval(s * 0.191, 1.486, -0.093, 0.066, 0.19, 0.112, hair, 10, 7);
    }
  }
  let faceVertices;
  if (models) {
    f.part('JFace', [0, 0, 0], [1, 1, 1], []);
    faceVertices = models.JFace.position.count;
  } else {
    const start = f.points.length;
    f.oval(0, 1.596, 0.02, 0.227, 0.19, 0.214, 0xffffff, 16, 10);
    faceVertices = (f.points.length - start) / 3;
  }
  const mesh = f.rig();
  if (models) fitHelmet(mesh, neck, hat, outfit.helmet);
  wrapPortrait(mesh, portrait, faceVertices);
  const signal = signalClock();
  let phase = 0,
    stroke = 0,
    activity = 0,
    sprint = 0,
    sneak = 0,
    crawl = 0,
    crawlPhase = 0,
    seated = 0,
    wave = 0,
    dip = 0;
  return {
    mesh,
    portrait,
    ...sizeMiner(mesh, outfit),
    lampPosition(out) {
      return hat.localToWorld(out.set(0, 0.16, 0.352));
    },
    pack,
    // The scene carries the pelvis through space. Secondary joints lag the
    // impact, then go slack. This uses the same bones for both miner meshes.
    fall(t, flail, fold, limp, held = 0) {
      equipment?.hide();
      root.position.set(0, 0.91, 0);
      root.rotation.set(0, 0, 0);
      torso.position.y = 0.03;
      torso.rotation.set(0.6 * fold - 0.14 * flail, 0.18 * flail * sin(9 * t), 0.12 * fold);
      pack.position.y = 0.38;
      neck.rotation.set(0.46 * limp - 0.32 * flail, 0.36 * limp, -0.21 * fold);
      for (const { s, hip, knee, ankle, arm, elbow } of limbs) {
        const kick = s * flail * sin(12 * t);
        hip.rotation.set(-0.91 * fold - 0.25 * flail + 0.42 * kick - 0.12 * limp, 0, s * (0.14 + 0.1 * flail));
        knee.rotation.x = 1.66 * fold + 0.47 * flail + 0.41 * kick + 0.19 * limp;
        ankle.rotation.x = 0.34 * limp - 0.43 * fold;
        arm.rotation.set(-1.05 * flail - 0.59 * kick - 0.51 * fold, 0, s * (0.89 * flail + 0.28 * limp + 0.12));
        elbow.rotation.set(-0.65 * flail - 1.14 * fold - 0.15 * limp, 0, 0);
        // Reach past the muzzle. Leaving the upper arm spread sideways
        // would send the glove straight through the animal's nose.
        if (held && s < 0) {
          arm.rotation.x += (-1.48 + 0.21 * kick - arm.rotation.x) * held;
          arm.rotation.z *= 1 - held;
          elbow.rotation.x *= 1 - held;
        }
      }
    },
    // Add the arrival pose after the neutral stance. Opposing ankle rotations
    // keep the boots level as the weight comes down on bent knees.
    land(brace, crouch, look) {
      root.position.y -= 0.255 * crouch;
      torso.rotation.x += 0.52 * crouch + 0.14 * brace - 0.13 * look;
      neck.rotation.x -= 0.21 * look + 0.17 * crouch;
      neck.rotation.y -= 0.47 * look;
      for (const { s, arm, elbow, hip, knee, ankle } of limbs) {
        const bend = 0.76 * crouch + (0.4 + 0.21 * s) * brace;
        hip.rotation.x -= bend;
        knee.rotation.x += 2 * bend;
        ankle.rotation.x -= bend;
        arm.rotation.z += s * (0.94 * brace + 0.52 * crouch);
        arm.rotation.x -= 0.7 * brace + 0.6 * crouch;
        elbow.rotation.x -= 0.43 * brace;
      }
    },
    pose(t, dt, speed, state, reduced, slope = 0, depth = 0, lead = 0, grade = 0) {
      // Blend cadence and posture independently. A stopped miner settles into
      // a neutral planted pose even when the last packet was halfway through a step.
      const ease = 1 - Math.exp(-15 * dt);
      activity += (min(1, speed / 2.3) - activity) * ease;
      sprint += ((state.running && !state.sneaking ? 1 : 0) - sprint) * ease;
      sneak += ((state.sneaking ? 1 : 0) - sneak) * (reduced ? 1 : ease);
      crawl += ((state.burned ? 1 : 0) - crawl) * (reduced ? 1 : ease);
      if (crawl > 0.01) crawlPhase = (crawlPhase + dt * min(10, speed * 2.8)) % (2 * PI);
      dip += ((state.dodge > 0 ? 1 : 0) - dip) * ease;
      seated += ((state.gesture === 'sit' ? 1 : 0) - seated) * (reduced ? 1 : ease * 0.56);
      wave += ((state.gesture === 'wave' ? 1 : 0) - wave) * (reduced ? 1 : ease);
      const wade = min(1, depth / 0.62);
      const swim = min(1, max(0, (depth - MAX_WADE) / 0.22));
      // Feet leave the riverbed. Float upright at rest, then extend into
      // alternating overarm strokes with a quicker flutter kick.
      stroke = (stroke + dt * (2.6 + 2.7 * activity + 3 * dip)) % (2 * PI);
      // Hover over the bed with slow sculling and bent knees between strokes.
      const hover = min(1, (state.dive || 0) * 0.7) * (1 - activity);
      const pull = reduced ? 0 : activity + 0.29 * hover;
      const roll = swim * pull * sin(stroke);
      const descending = state.diving ? min(1, max(0, depth - 1.3 - (state.dive || 0))) : 0;
      const lean = 0.19 + 0.87 * activity + 0.13 * dip + 0.69 * hover + (reduced ? 0 : descending * 0.56);
      // Keep the helmet up in a ford. A dodge takes over the leg bend.
      const crouch = sneak * (1 - dip) * (1 - wade * 0.31);
      const step = stepLength({ depth, running: state.running, sneaking: state.sneaking });
      phase = (phase + dt * min(15.6, (speed * PI) / step)) % (2 * PI);
      const stride = activity * (1 - 0.62 * dip);
      const twist = cos(phase) * stride * (1 - 0.44 * sneak);
      const strideLength = 0.292 + 0.096 * sprint - 0.087 * wade - 0.064 * sneak;
      const bob = stride * (0.019 + strideLength * strideLength * 0.76 * cos(phase) ** 2);
      const drop = bob * (1 - 0.62 * sneak) + dip * 0.19 + 0.222 * crouch;
      const breath = reduced ? 0 : 0.008 * sin(t * 2.62);
      root.position.y = 0.906 - drop - seated * 0.64;
      root.position.x = (reduced ? 0 : 0.037) * sin(phase) * stride;
      root.rotation.y = -0.135 * twist;
      torso.position.y = 0.03 + breath;
      torso.rotation.x =
        0.055 * activity +
        0.24 * sprint +
        0.64 * dip +
        0.22 * slope * activity +
        0.47 * crouch +
        (state.partner?.hp === 0 ? 0.1 : 0);
      torso.rotation.z = reduced ? 0 : -0.051 * stride * sin(phase);
      torso.rotation.y = 0.29 * twist;
      pack.position.y = 0.38 + (reduced ? 0 : 0.028 * sin(phase * 2 - 0.8) * stride * (1 - 0.75 * sneak));
      neck.rotation.x = -torso.rotation.x * 0.81;
      neck.rotation.y = -0.14 * twist + (reduced ? 0 : 0.12 * (1 - activity) * sin(t * 1.7));
      if (swim) {
        root.position.y += swim * (0.925 + (reduced ? 0 : 0.027 * sin(stroke * 2)) - root.position.y);
        root.rotation.y *= 1 - swim;
        torso.rotation.x += (lean - torso.rotation.x) * swim;
        torso.rotation.z = (1 - swim) * torso.rotation.z + roll * 0.23;
        torso.rotation.y *= 1 - swim;
        neck.rotation.x = -torso.rotation.x * 0.92;
        neck.rotation.y = neck.rotation.y * (1 - swim) - 0.27 * roll;
      }
      for (const { s, hip, knee, ankle, arm, elbow } of limbs) {
        const a = phase + (s < 0 ? PI : 0);
        const swing = max(0, -sin(a));
        // Stagger the boots at rest and roll the leading foot down gently.
        const fore = stride * strideLength * cos(a) - 0.12 * sprint * swing + 0.107 * s * crouch * (1 - activity);
        const lift = stride * (0.115 + 0.19 * sprint + 0.17 * wade - 0.049 * crouch) * swing;
        // Two-link leg solve. The boot levels out on contact, rolls off the
        // toe, then clears the river surface or rising ground on the return.
        const down = max(0.25, 0.709 - drop - lift - fore * slope);
        const d = min(0.7099, Math.hypot(fore, down));
        const bend = Math.acos((d * d - 0.38 * 0.38 - 0.33 * 0.33) / (2 * 0.38 * 0.33));
        const thigh = -Math.atan2(fore, down) - Math.atan2(0.33 * sin(bend), 0.38 + 0.33 * cos(bend));
        hip.rotation.x = thigh;
        knee.rotation.x = bend;
        ankle.rotation.x = -thigh - bend + swing * stride * (0.38 + 0.57 * sprint - 0.24 * sneak) - Math.atan(slope);
        arm.rotation.x =
          cos(a) * stride * (0.48 + 0.28 * sprint - 0.23 * sneak) +
          0.16 * sprint -
          0.31 * dip -
          (0.49 + 0.16 * s) * crouch;
        arm.rotation.z = s * (0.053 + 0.17 * wade * activity + 0.2 * dip + 0.22 * crouch);
        elbow.rotation.x = -0.09 * activity - 0.64 * sprint - 0.32 * dip - 0.12 * stride * cos(a) - 0.44 * crouch;
        // Sit with boots forward and forearms resting on the knees.
        hip.rotation.x -= 1.92 * seated;
        knee.rotation.x += 0.98 * seated;
        ankle.rotation.x += 0.28 * seated;
        arm.rotation.x -= 0.71 * seated;
        elbow.rotation.x -= 0.42 * seated;
        if (s > 0) {
          arm.rotation.z += 2.34 * wave;
          elbow.rotation.z = wave * (0.56 + (reduced ? 0 : 0.49 * sin(t * 10)));
        }
        if (swim) {
          const reach = s * cos(stroke) * pull;
          const kick = s * sin(2 * stroke) * pull;
          hip.rotation.x += swim * (lean - 0.29 + 0.26 * kick - hip.rotation.x);
          knee.rotation.x += swim * (0.59 + 0.22 * hover - 0.33 * activity - 0.22 * kick - knee.rotation.x);
          ankle.rotation.x += swim * (0.46 - ankle.rotation.x);
          arm.rotation.x += swim * (-lean - 0.48 - 1.12 * reach - arm.rotation.x);
          arm.rotation.z += swim * (s * (0.49 + 0.46 * s * roll) - arm.rotation.z);
          elbow.rotation.x += swim * (-0.54 + 0.45 * reach - elbow.rotation.x);
        }
      }
      if (crawl > 0.01 && !swim) {
        const c = crawl;
        const movingCrawl = min(1, speed / 1.4);
        const sway = reduced ? 0 : sin(crawlPhase) * movingCrawl;
        root.position.y += c * (0.34 + (reduced ? 0 : 0.025 * Math.abs(sway)) - root.position.y);
        torso.rotation.x += c * (1.36 - torso.rotation.x);
        torso.rotation.z += c * (0.14 * sway - torso.rotation.z);
        torso.rotation.y += c * (0.18 * sway - torso.rotation.y);
        neck.rotation.x += c * (-1.04 - neck.rotation.x);
        for (const { s, hip, knee, ankle, arm, elbow } of limbs) {
          const reach = reduced ? 0 : sin(crawlPhase + (s < 0 ? PI : 0)) * movingCrawl;
          arm.rotation.x += c * (-1.45 + 0.55 * reach - arm.rotation.x);
          arm.rotation.z += c * (s * 0.28 - arm.rotation.z);
          elbow.rotation.x += c * (-0.52 - 0.35 * max(0, -reach) - elbow.rotation.x);
          hip.rotation.x += c * (-0.32 - 0.36 * reach - hip.rotation.x);
          knee.rotation.x += c * (0.92 + 0.35 * max(0, reach) - knee.rotation.x);
          ankle.rotation.x += c * (0.55 - ankle.rotation.x);
        }
      }
      const order = !reduced && !swim && !state.burned && !state.gesture && signal(state.partner, dt);
      if (order) minerSignal(state.partner.command, order, torso, limbs);
      if (state.burned) {
        const pulse = reduced ? 0.22 : 0.2 + 0.12 * sin(t * 4.5);
        mesh.material.emissive.setRGB(max(min(0.6, (state.hurt || 0) * 3), pulse * 1.15), pulse * 0.58, 0.03);
      } else {
        mesh.material.emissive.setRGB(min(0.6, (state.hurt || 0) * 3), 0, 0);
      }
      return equipment?.pose(state, dt, reduced, swim, lead, grade);
    },
  };
}
