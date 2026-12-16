// The Barn's clean Stage II creatures stand on their own feet. Build the
// same silhouette in the round, using the same paints and mining attachments.
import * as T from 'three';
import { STAGE_TWO_PAL, stageTwoLens } from '../barn/stageTwoArt.js';
import { shinyPal } from '../../../server/engine/shiny.js';
import { isValleySpecies } from '../../../server/engine/bug-types.js';
import { flyingPet } from '../../../server/valley/flight.js';
import { Anatomy } from './models.js';
import { paintBrow, paintSpecimen } from './markings.js';
import { signalClock, partnerSignal } from './signals.js';
import { partnerWear } from './partnerWear.js';
import { workingArm } from './partnerTools.js';
import { relicCrest } from './relicCrests.js';
import { modernCrest } from './modernCrests.js';

const { sin, cos, min, max, PI } = Math;
const sides = [-1, 1],
  metal = 0xbcc8d1,
  brass = 0xe09b38;
const V = T.Vector3;

// Measurements follow the 64-unit Barn drawings. The offset above the
// shoulders leaves space for the necks on stalked and predatory forms.
const frames = {
  // shell radii, head radii, neck, clearance
  beetle: [13, 14, 10, 7, 0, 8],
  dart: [10, 15, 7, 6, 0, 8],
  round: [16, 15, 8, 6, 0, 7],
  crane: [14, 11, 6, 5, 21, 7],
  lantern: [11, 12, 8, 6, 0, 10],
  mantis: [5, 10, 8, 5, 12, 7],
  hammer: [10, 11, 9, 6, 0, 14],
  tank: [18, 14, 10, 7, 0, 8],
  spindle: [5, 15, 7, 5, 4, 10],
  ant: [8, 11, 9, 7, 3, 10],
  wing: [8, 11, 8, 6, 0, 13],
  lance: [7, 8, 10, 6, 0, 16],
  arachnid: [14, 14, 9, 7, 0, 9],
  worm: [9, 12, 8, 6, 1, 9],
  tower: [11, 19, 10, 7, 0, 5],
  pelican: [11, 10, 7, 6, 12, 9],
};
const builds = {
  dart: 'graphocephala chrysochroa pyrrhocoris photuris eophyllium',
  round: 'pachyrhynchus polyphylla phanaeus dasymutilla gromphadorhina heteropteryx dytiscus uniontick pseudopulex',
  crane: 'trachelophorus',
  lantern: 'pyrops phrictus umbonia bocydium ceroplophana',
  mantis: 'pseudocreobotra empusa mantispa',
  hammer: 'sagra dryococelus deroplatys gigatitan halobates onymacris gyrinus',
  tank: 'isotelus jaekelopterus anomalocaris phloeodes opabinia',
  spindle: 'peruphasma nemoptera platymeris',
  ant: 'solenopsis odontomachus colobopsis',
  wing: 'ampulex megachile brevisana bertholdia darwinylus kalligramma mazothairos jeholopsyche sirenobethylus',
  lance: 'meganeura meganeuropsis',
  arachnid: 'chimerarachne mongolarachne megamonodontium douglassarachne deinocroton',
  worm: 'phrixothrix arachnocampa',
  tower: 'arthropleura euphoberia mazoscolopendra marrella hallucigenia',
  pelican: 'archaea',
};
const frameFor = Object.fromEntries(
  Object.entries(builds).flatMap(([shape, ids]) => ids.split(' ').map((id) => [id, shape]))
);

function body(f, id, p, shape) {
  const { root, head, w, h, d, y, hw, hh, hd, hy, main, light, accent, dusk, ink } = p;
  f.bind(root);
  const painted = [dusk, main, light];
  const segmented =
    shape === 'tower' || shape === 'ant' || shape === 'worm' || shape === 'spindle' || shape === 'lance';
  if (segmented) {
    const count = shape === 'tower' ? 6 : shape === 'ant' ? 2 : shape === 'lance' ? 1 : 3;
    for (let i = 0; i < count; i++) {
      const r = h / count,
        t = (i + 0.5) / count;
      const size = shape === 'ant' && i === 1 ? 0.66 : 0.84 + 0.19 * sin(PI * t);
      const cy = y - h + 2 * r * (i + 0.5),
        cx = id === 'arthropleura' ? sin(i * 1.35) * 0.12 : 0;
      f.oval(cx, cy, 0, w * size, r * (count === 1 ? 1 : 1.28), d * size, main, 12, 6);
      if (count > 2) f.oval(cx, cy + r * 0.45, 0, w * size * 0.965, r * 0.32, d * size * 0.966, light, 10, 3);
    }
    if (shape === 'lance') {
      p.tail = f.joint(0, y - h * 0.65, 0, root);
      for (let i = 0; i < 6; i++) {
        const z = -i * 0.095;
        const r = 0.085 - i * 0.006;
        const a = [0, y - h * 0.65 - i * 0.171, z],
          b = [0, a[1] - 0.169, z - 0.095];
        f.rod(a, b, r, r * 0.92, main, 9);
        f.rod(a, [0, a[1] - 0.04, z - 0.022], r * 1.06, r * 1.1, accent, 9);
      }
    }
  } else {
    // The painted breastplate is round even on the detailed model. Only
    // the ridged wing cases face the rear camera, sitting flush at the hips.
    const belly = id === 'brachinus' ? accent : main;
    f.oval(0, y, 0, w, h, d, belly, f.models ? 20 : 12, f.models ? 12 : 8);
    if (f.models) {
      const turn = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -PI / 2);
      for (const s of sides)
        f.part(
          'Elytron',
          [s * w * 0.382, y, -d * 0.4],
          [s * w * 0.49, d * 0.54, h * 0.875],
          [dusk, belly, light],
          turn
        );
    } else {
      for (const s of sides) f.oval(s * w * 0.38, y, -d * 0.4, w * 0.49, h * 0.875, d * 0.54, belly, 8, 5);
    }
  }

  const neck = shape === 'mantis' || shape === 'crane' || shape === 'pelican';
  const r = neck ? 0.073 : min(0.15, w * 0.57);
  f.rod([0, y + h * 0.42, 0], [0, hy, 0.12], r * 1.12, r, neck ? main : dusk, 9);
  if (neck) {
    f.rod([0, y + h * 0.86, 0.04], [0, y + h + 0.02, 0.063], r * 1.46, r * 1.41, dusk, 9);
    f.rod([0, hy - hh * 0.91, 0.113], [0, hy - hh * 0.68, 0.115], r * 1.36, r * 1.38, metal, 9);
  }
  f.bind(head);
  if (f.models) f.part(shape === 'mantis' ? 'Predator' : 'Head', [0, hy, 0.12], [hw, hh, hd], painted);
  else f.oval(0, hy, 0.12, hw, hh, hd, main, 12, 7);
  // Round out the beetle's brow where the Blender sculpt has deep sockets.
  if (f.models) f.oval(0, hy - 0.008, 0.132, hw * 0.963, hh * 0.9, hd * 0.92, main, 14, 8);
  const { right, glow } = stageTwoLens(id);
  const eyeR = min(hh * 0.425, hw * 0.267, 0.081);
  let eye;
  for (const s of sides) {
    const lens = (s > 0) === right;
    const x = s * hw * 0.425,
      cy = hy + 0.005,
      z = 0.12 + hd * 0.727;
    if (!lens) eye = f.joint(x, cy, z, head);
    else f.bind(head);
    const iris = lens ? (glow === 'C' ? 0x22deef : 0xf3324d) : 0x100e19;
    f.oval(x, cy, z, eyeR * 1.2, eyeR * 1.2, eyeR * 0.96, lens ? metal : ink, 10, 6);
    if (lens) {
      f.rod([x, cy, z + eyeR * 0.47], [x, cy, z + eyeR * 0.87], eyeR * 1.1, eyeR, 0x677286, 10);
      f.rod([x, cy, z + eyeR * 0.82], [x, cy, z + eyeR * 0.97], eyeR, eyeR * 0.89, metal, 10);
    }
    f.oval(
      x,
      cy,
      z + eyeR * (lens ? 0.94 : 0.53),
      eyeR * (lens ? 0.75 : 1),
      eyeR * (lens ? 0.75 : 1),
      eyeR * (lens ? 0.51 : 0.81),
      iris,
      10,
      5
    );
    f.oval(x - eyeR * 0.22, cy + eyeR * 0.32, z + eyeR * 1.28, 0.018, 0.018, 0.017, 0xffffff, 6, 4);
  }
  if (isValleySpecies(id)) relicCrest(f, id, p);
  else modernCrest(f, id, p);
  p.eyeX = hw * 0.425;
  p.eyeZ = 0.12 + hd * 0.727 + eyeR * 1.46;
  return eye;
}

// Resting wings fan out behind the shoulder instead of disappearing edge-on.
// When the partner takes off, the same hinges roll the vanes into a downstroke.
function fan(f, id, p, flies) {
  const { w, h, d, y, root, main, dusk, accent, light, ink } = p;
  const wings = [];
  const lance = id === 'meganeura' || id === 'meganeuropsis';
  const petals = id === 'pseudocreobotra' || id === 'bertholdia' || id === 'kalligramma';
  const lamp = id === 'pyrops' || id === 'phrictus';
  if (!flies && !petals && !lamp && !['photuris', 'peruphasma'].includes(id)) return wings;
  const pairs =
    id === 'mazothairos'
      ? 3
      : lance || lamp || ['titanomyrma', 'bertholdia', 'kalligramma', 'sirenobethylus', 'jeholopsyche'].includes(id)
        ? 2
        : 1;
  for (const s of sides)
    for (let j = 0; j < pairs; j++) {
      const spread = j / (pairs - 1 || 1);
      const x = s * w * 0.51,
        z = -d * 0.48;
      const cy = y + h * (0.4 - 0.49 * spread);
      const bone = f.joint(x, cy, z, root);
      const reach = lance ? 1.06 : id === 'peruphasma' ? 0.4 : lamp ? 0.59 : 0.67;
      const rise = lance
        ? 0.25 - spread * 0.39
        : lamp
          ? 0.38 - spread * 0.67
          : id === 'photuris' || id === 'brevisana'
            ? -0.49
            : 0.49 - spread * 0.86;
      const shell =
        id === 'pseudocreobotra' ? light : id === 'peruphasma' ? accent : lamp && j ? accent : lance ? 0xc5f9f1 : main;
      const start = [x, cy, z],
        end = [x + s * reach, cy + rise, z - 0.19];
      wings.push({ s, bone, j });
      const length = Math.hypot(reach, rise);
      const chord = lance ? 0.127 : lamp ? 0.265 : 0.27;
      if (petals) {
        const cx = x + s * 0.396,
          mid = cy + (pairs > 1 ? rise * 0.7 : 0.27);
        const r = pairs > 1 ? 0.3 : 0.39;
        f.rod(start, [cx, mid, z - 0.13], 0.095, 0.082, dusk);
        f.oval(cx, mid, z - 0.13, r, r * 1.12, 0.109, shell, 12, 7);
        for (const side of sides) {
          const mark = [cx, mid, z - 0.13 + side * 0.084];
          f.oval(...mark, r * 0.63, r * 0.63, 0.065, id === 'pseudocreobotra' ? main : dusk, 10, 5);
          f.oval(cx, mid, mark[2] + side * 0.032, r * 0.425, r * 0.425, 0.058, accent, 10, 5);
          f.oval(cx, mid, mark[2] + side * 0.076, r * 0.185, r * 0.19, 0.04, id === 'bertholdia' ? light : ink, 8, 4);
        }
      } else {
        if (lamp) {
          // Broad, peaked mantles with a convex center and a contrasting
          // inset on each face. Carry the orange hindwing below the green.
          const at = (u, v, bow = 0) => new V(x + s * u, cy + v, z - 0.28 * u + bow);
          const rim = j
            ? [
                [0, 0.045],
                [0.51, -0.03],
                [0.665, -0.248],
                [0.406, -0.389],
                [0.06, -0.22],
              ]
            : [
                [0, 0.07],
                [0.62, 0.416],
                [0.694, 0.142],
                [0.438, -0.067],
                [0.07, -0.108],
              ];
          const peak = at(0.344, j ? -0.15 : 0.11);
          for (const side of sides) {
            const apex = peak.clone();
            apex.z += side * 0.086;
            for (let k = 0; k < rim.length; k++) {
              const u = at(...rim[k]),
                v = at(...rim[(k + 1) % rim.length]);
              const a = u.clone().lerp(apex, 0.22),
                b = v.clone().lerp(apex, 0.22);
              if (side * s > 0) {
                f.tri(v, u, a, shell);
                f.tri(a, b, v, shell);
                f.tri(a, apex, b, j ? accent : light);
              } else {
                f.tri(u, v, b, shell);
                f.tri(a, u, b, shell);
                f.tri(b, apex, a, j ? accent : light);
              }
            }
          }
          const point = at(...rim[1]);
          f.rod(start, point.toArray(), 0.048, 0.024, j ? dusk : metal, 6);
          f.oval(...point, 0.041, 0.045, 0.046, light, 6, 4);
        } else if (f.models) {
          const vec = new V(...end).sub(new V(...start));
          const q = new T.Quaternion()
            .setFromUnitVectors(new V(s, 0, 0), vec.clone().normalize())
            .multiply(new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -PI / 2));
          f.part(
            lance || pairs === 3 ? 'Wing' : 'Moth',
            start,
            [s * vec.length(), 0.068, chord],
            [dusk, shell, light],
            q
          );
        } else {
          // Follow the spar all the way to its tip while the detailed wing loads.
          const span = new V(...end).sub(new V(...start));
          const across = new V(-rise, s * reach, 0).multiplyScalar((chord * 0.77) / length);
          const mid = new V(...start).addScaledVector(span, 0.5);
          const front = mid.clone(), back = mid.clone();
          front.z += 0.048;
          back.z -= 0.048;
          let prev = new V(...end);
          for (let i = 1; i <= 12; i++) {
            const a = i * PI / 6;
            const next = mid.clone().addScaledVector(span, 0.5 * cos(a)).addScaledVector(across, sin(a));
            f.tri(front, prev, next, shell);
            f.tri(back, next, prev, shell);
            prev = next;
          }
        }
        if (!lamp) f.rod(start, end, 0.047, 0.014, light, 6);
        if (lance || id === 'mazothairos') f.oval(...end, 0.055, 0.055, 0.055, brass, 7, 4);
      }
      f.oval(...start, 0.091, 0.088, 0.092, metal, 7, 4);
    }
  return wings;
}

function legsOf(f, id, p, shape) {
  const { root, w, h, y, main, dusk, ink, accent, light } = p;
  const legs = [];
  const long = shape === 'lance',
    stilt = ['halobates', 'onymacris', 'peruphasma'].includes(id);
  const heavy = ['sagra', 'dryococelus'].includes(id);
  const many = shape === 'arachnid' || shape === 'pelican' || id === 'halobates' || id === 'pseudopulex';
  const count = many ? 3 : shape === 'tower' || stilt || shape === 'ant' || id === 'pulmonoscorpius' ? 2 : 1;
  const hip = y - h * (long ? 0.22 : 0.49);
  const r = long || shape === 'mantis' || stilt ? 0.042 : w > 0.4 ? 0.085 : 0.068;
  for (const s of sides)
    for (let i = 0; i < count; i++) {
      const z = (i - (count - 1) * 0.5) * 0.29;
      const dx = (stilt ? 0.51 : many ? 0.4 : heavy ? 0.33 : long ? 0.24 : 0.18) * (1 - 0.18 * Math.abs(z));
      const a = [s * w * 0.6, hip + i * 0.026, z * 0.61];
      const b = [s * (w * 0.69 + dx), hip * 0.625, z * 1.2 + 0.151];
      const c = [s * (w * 0.74 + dx * 0.81), 0.055, z * 1.74];
      const upper = f.joint(...a, root);
      if (f.models) f.limb('Femur', a, b, heavy ? 0.18 : r * 1.13, [ink, main, light]);
      else f.rod(a, b, heavy ? 0.179 : r * 1.27, r, main, 7);
      if (heavy) f.oval(...b, 0.17, 0.175, 0.153, main, 8, 5);
      const lower = f.joint(...b, upper);
      f.oval(...b, r * 1.26, r * 1.24, r * 1.26, dusk, 7, 4);
      f.oval(b[0], b[1], b[2] + r, r * 0.67, r * 0.68, r * 0.44, metal, 6, 3);
      if (f.models) f.limb('Tibia', b, c, r * 0.85, [ink, dusk, main]);
      else f.rod(b, c, r * 0.86, r * 0.55, dusk, 6);
      const shoe = f.joint(...c, lower);
      f.oval(c[0], c[1], c[2] + 0.033, r * 1.41, 0.055, r * 1.83, dusk, 8, 4);
      f.rod(c, [c[0] + s * r * 0.54, c[1] - 0.027, c[2] + r * 2.13], r * 0.69, 0.012, stilt ? accent : main, 5);
      legs.push({ upper, lower, shoe, offset: (s > 0 ? 0.5 : 0) + i * 0.5 });
    }
  return legs;
}

// Preserve the outward splay of each leg. Solve its swing in the YZ plane
// with constant segment lengths, then undo both joint rotations at the sole.
function walk(legs, root, phase, motion, air) {
  for (const { upper, lower, shoe, offset } of legs) {
    const step = (phase + offset) % 1,
      swing = max(0, step * 2 - 1);
    const a = lower.position,
      b = shoe.position;
    const l = Math.hypot(a.y, a.z),
      r = Math.hypot(b.y, b.z);
    const footLift = 0.119 * motion * sin(PI * swing) + 0.084 * air;
    const drop = max(0.075, root.position.y + upper.position.y - shoe.userData.pivot.y - footLift);
    const advance = (0.5 - min(1, step * 2) + swing * swing * (3 - 2 * swing)) * 0.313 * motion;
    const z = a.z + b.z + advance - root.position.z - air * 0.172;
    const d = min(l + r - 0.0001, max(Math.abs(l - r) + 0.0001, Math.hypot(drop, z)));
    const start = Math.atan2(-a.z, -a.y),
      end = Math.atan2(-b.z, -b.y);
    const bend = Math.acos(T.MathUtils.clamp((d * d - l * l - r * r) / (2 * l * r), -1, 1));
    const thigh = Math.atan2(-z, drop) - Math.atan2(r * sin(bend), l + r * cos(bend));
    upper.rotation.x = thigh - start;
    lower.rotation.x = bend + start - end;
    shoe.rotation.x = -upper.rotation.x - lower.rotation.x + 0.53 * air + 0.24 * motion * sin(PI * swing);
  }
}

export function makeStageTwo(data, models) {
  const id = data.species,
    style = data.style || {};
  const shape = frameFor[id] || 'beetle';
  const [w, h, hw, hh, neck, clear] = frames[shape].map((v) => v * 0.031);
  const y = h + clear,
    d = w * 0.846,
    hy = y + h + hh * 0.74 + neck,
    hd = hw * 0.79;
  const shiny = !!(data.shiny || style.shiny);
  const base = STAGE_TWO_PAL[id];
  const [ink, dusk, pigment, light, accent] = style.bugskin?.pal || (shiny ? shinyPal(base, id) : base);
  const tint = data.specimen?.tint || 0;
  const main = new T.Color(pigment).offsetHSL(tint * 0.013, tint ? 0.015 : 0, tint * 0.012);
  const f = new Anatomy(models),
    feet = f.joint(0, y, 0);
  const root = f.joint(0, y, 0, feet),
    head = f.joint(0, hy, 0.12, root);
  head.name = 'head';
  const p = { root, head, ink, dusk, main, light, accent, metal, brass, glow: 0xfff9ab, y, w, h, d, hy, hw, hh, hd };
  const eye = body(f, id, p, shape);
  paintBrow(f, head, data.specimen, hy, 0.12, hw, hh, hd);
  partnerWear(f, style, p);
  const flies = flyingPet(data);
  const wings = fan(f, id, p, flies);
  const legs = legsOf(f, id, { ...p, root: feet }, shape),
    arms = [];
  const drive = workingArm(f, id, p, arms);
  const mesh = f.rig();
  paintSpecimen(mesh, data.specimen);
  const scale = 0.825 * ((data.specimen?.scale || 100) / 100) * (data.exhibit ? 0.73 : 1);
  mesh.scale.setScalar(scale);
  mesh.geometry.computeBoundingBox();
  const bounds = mesh.geometry.boundingBox;
  const signal = signalClock();
  const seed = [...String(data.id || id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 0) * 0.024;
  let gait = 0,
    flight = seed,
    previous = 0,
    attack = 0;
  return {
    mesh,
    portraitRig: { head, eyes: [eye], arms },
    shiny,
    height: bounds.max.y * scale,
    radius: scale,
    airborne: flies,
    span: flies ? bounds.max.x * scale : 0,
    swimmer: ['opabinia', 'anomalocaris', 'pambdelurion', 'aegirocassis'].includes(id),
    mouth(out) {
      return head.localToWorld(out.set(0, -hh * 0.4, hd));
    },
    pose(t, dt, speed, state, reduced, altitude = state.altitude) {
      t += seed;
      const down = state.hp === 0,
        still = reduced || down;
      const air = flies && !down ? T.MathUtils.clamp((altitude ?? 0) / 0.64, 0, 1) : 0;
      // The lance trails down in flight and swings clear of the soil as it lands.
      if (p.tail) p.tail.rotation.x = 1.22 * (1 - air) + 0.28 * air;
      const move = down ? 0 : min(1, Math.sqrt(speed)) * (1 - air);
      if (move) gait = (gait + dt * min(5.15, speed / (0.626 * scale * move))) % 1;
      const sample = state.attack || 0;
      attack = sample !== previous ? sample : max(0, attack - dt);
      previous = sample;
      const wind = state.swing ? 0.88 : state.wind || 0;
      const strike = state.swing ? 0 : min(1, attack / 0.2) ** 2;
      const hit = min(1, (state.hurt || 0) * 4);
      const brace = state.guard > 0 || state.ready > 0 ? 1 : 0;
      const idle = still ? 0 : sin(t * 2.38);
      const step = sin(2 * PI * gait) * move;
      const glance = still ? 0 : sin(t * 1.7) * max(0, cos(t * 0.81)) * (1 - move);
      feet.position.y =
        y + idle * 0.011 - (down ? 0.142 : 0.057 * brace + 0.037 * wind) - (still ? 0 : 0.023 * step * step);
      feet.position.z = (strike * 0.128 - wind * 0.061) * (reduced ? 0.42 : 1);
      root.position.z = 0;
      root.rotation.set(
        down ? 0.65 : 0.14 * brace + strike * 0.22 - 0.12 * wind + 0.31 * air - hit * 0.13,
        0.107 * step + 0.17 * strike,
        still ? 0 : 0.049 * step - 0.36 * air * (state.bank || 0)
      );
      head.rotation.set(down ? 0.53 : 0.182 * brace - 0.135 * air - 0.037 * idle, 0.32 * glance, 0.09 * glance);
      eye.scale.y = down ? 0.114 : still ? 1 : 1 - 0.91 * max(0, 1 - Math.abs((t % 4.7) - 1.4) * 8);
      const order = !still && signal(state, dt);
      if (order) partnerSignal(state.command, order, root, head, []);
      for (const { s, shoulder, elbow, lifted } of arms) {
        const work = s < 0 ? 1 : -0.24;
        const sign = lifted ? -1 : 1;
        shoulder.rotation.set(
          (0.32 * step * s + 0.042 * idle + work * (0.57 * wind - 0.99 * strike) - 0.29 * brace) * sign,
          s * (brace * 0.63 - 0.16 * wind),
          s * (0.04 + 0.18 * wind + 0.12 * air - 0.23 * brace)
        );
        elbow.rotation.x = sign * (down ? 0.37 : -0.073 * idle - 0.41 * brace - 0.35 * strike);
      }
      drive(t, dt, still, wind, strike, brace);
      if (!still) flight = (flight + dt * (shape === 'lance' ? 26 : 16)) % (2 * PI);
      for (const { s, bone, j } of wings) {
        const beat = still ? 0 : sin(flight - j * 0.58);
        bone.rotation.set(
          -air * 1.18,
          s * (0.35 - 0.24 * air + (down ? 0.92 : 0.27 * brace)),
          s * (0.057 * idle + air * beat * 0.68),
          'ZYX'
        );
      }
      walk(legs, feet, gait, move, air);
      mesh.material.emissive.setRGB(hit * 0.75 + wind * 0.17, hit * 0.13, brace * 0.5);
    },
  };
}
