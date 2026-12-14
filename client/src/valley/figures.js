// Briar Isle's one-skinned-mesh approach with articulated arthropod anatomy.
// Authored in local metres, looking down +Z. The scene turns each rig to game yaw.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shinyPal } from '../../../server/engine/shiny.js';
import { shiftPal } from '../barn/varietyArt.js';
import { Facets } from './facets.js';
import { stepLength } from '../../../server/valley/catalog.js';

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

function boot(f, x, y, z, s) {
  f.oval(x, y, z + 0.12 * s, 0.36 * s, 0.16 * s, 0.64 * s, 0x342620);
  f.oval(x, y + 0.13 * s, z + 0.18 * s, 0.34 * s, 0.24 * s, 0.58 * s, 0xcd8231);
  f.rod([x, y + 0.09 * s, z - 0.13 * s], [x, y + 0.83 * s, z - 0.13 * s], 0.29 * s, 0.37 * s, 0xb35e26, 9);
  for (let j = 0; j < 3; j++) {
    f.box(x, y + (0.34 + j * 0.14) * s, z + 0.2 * s, 0.39 * s, 0.045 * s, 0.08 * s, ivory, j % 2 ? 0.18 : -0.18);
  }
  f.oval(x, y + 0.81 * s, z - 0.13 * s, 0.39 * s, 0.1 * s, 0.39 * s, gold);
  f.oval(x, y + 0.84 * s, z - 0.13 * s, 0.3 * s, 0.09 * s, 0.3 * s, 0x3d2317);
}

export function makeBug(data, wild = false) {
  const id = data.species,
    look = BY_ID[id]?.look ?? {},
    kind = look.kind;
  const style = data.style || {},
    evo = data.evo || style.evo || 0;
  const shiny = data.shiny || style.shiny;
  const base = look.pal || ['#152b36', '#224952', '#318c85', '#7feeca', '#ffb435'];
  const variety = evo === 1 ? style.variety : null;
  const [ink, dusk, main, light, accent] = style.bugskin?.pal || shiftPal(shiny ? shinyPal(base, id) : base, variety);
  const color = new T.Color(main).lerp(new T.Color(light), 0.19);
  const f = new Facets(),
    legs = [],
    wings = [],
    segments = [],
    jaws = [],
    eyes = [];
  const is = (...kinds) => kinds.includes(kind);
  const flyer =
    ['kalligramma', 'titanomyrma', 'meganeura', 'megachile', 'ampulex'].includes(id) ||
    is('dragonfly', 'lacewing', 'moth', 'cicada', 'lanternfly', 'caddisfly', 'queen-ant');
  const crawler =
    ['arthropleura', 'hallucigenia', 'anomalocaris', 'opabinia', 'isotelus'].includes(id) || is('larva', 'millipede');
  const swimmer = id === 'anomalocaris' || id === 'opabinia';
  const armored = id === 'isotelus',
    crab = id === 'callichimaera';
  const ant = id === 'ceratomyrmex' || id === 'titanomyrma' || is('ant');
  const scorpion = id === 'pulmonoscorpius',
    sea = id === 'jaekelopterus',
    spider = id === 'chimerarachne';
  const mantis = is('mantis') || id === 'secondhand',
    parasite = id === 'uniontick';
  const hopper = is('cricket', 'frogleg', 'leafhopper', 'treehopper') || id === 'pseudopulex';
  const stick = is('stick', 'tree-lobster');
  const y = armored ? 0.26 : crawler ? 0.34 : stick ? 0.69 : spider ? 0.47 : 0.52;
  const root = f.joint(0, y, 0);
  const headY = y + (mantis || look.neck ? 0.7 : hopper ? 0.13 : 0.04);
  const nose = crawler ? 0.88 : mantis ? 0.6 : 0.64;
  const face = mantis || crab ? 0.37 : armored ? 0.51 : id === 'hallucigenia' ? 0.19 : 0.29;

  function leg(s, i, z, wide, step, height, long = false) {
    if (variety?.base) return;
    const hip = [s * 0.17, y, z],
      knee = [s * wide * 0.7, height, z + step * 0.45];
    const ankle = [s * wide, 0.055, z + step];
    const upper = f.joint(...hip, root);
    f.rod(hip, knee, long ? 0.13 : 0.075, long ? 0.16 : 0.057, long ? main : dusk);
    f.oval(...knee, 0.076, 0.078, 0.076, light, 5, 3);
    const lower = f.joint(...knee, upper);
    f.rod(knee, ankle, 0.062, 0.027, dusk);
    f.rod(ankle, [s * (wide + 0.1), 0.02, z + step + 0.11], 0.049, 0.013, ink);
    if (sea || crab) f.oval(...ankle, 0.14, 0.06, 0.21, light, 6, 3);
    legs.push({ s, upper, lower, offset: (s < 0 ? PI : 0) + i * (crawler ? 1.28 : PI) });
  }

  if (crawler) {
    const count = id === 'arthropleura' ? 14 : 9;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1),
        z = 0.64 - t * (count === 14 ? 2.93 : 1.92);
      const w = (armored ? 0.66 : swimmer ? 0.38 : id === 'hallucigenia' ? 0.17 : 0.4) * (1 - 0.52 * t ** 3);
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      f.oval(0, y, z, w, armored ? 0.24 : 0.21, 0.245, i % 2 ? main : color, 8, 4);
      f.oval(0, y + 0.165, z, w * 0.36, 0.088, 0.15, i % 3 ? light : accent, 6, 3);
      for (const s of sides) {
        f.bind(bone);
        if (swimmer) {
          f.oval(s * w * 1.36, y, z - 0.11, w * 0.96, 0.066, 0.22, i % 2 ? accent : light, 7, 3, 0.08);
        } else {
          if (id === 'hallucigenia') f.rod([s * w * 0.5, y, z], [s * 0.36, y + 0.86, z - 0.21], 0.085, 0, ivory);
          if (id === 'arthropleura') f.oval(s * w, y, z, 0.17, 0.13, 0.2, dusk, 5, 3);
          leg(s, i, z, w + (armored ? 0.07 : 0.24), -0.15, y);
        }
      }
    }
  } else {
    const width = stick ? 0.15 : crab ? 0.78 : parasite ? 0.72 : spider ? 0.39 : 0.36;
    f.oval(0, y, 0.21, width, 0.32, 0.41, color);
    if (ant || mantis || look.neck) f.rod([0, y, 0.17], [0, headY, nose], 0.22, 0.16, main);
    const abdomen = parasite ? 0.92 : crab ? 0.54 : ant ? 0.385 : stick || is('dragonfly') ? 0.155 : 0.46;
    const length = stick || is('dragonfly') ? 1.09 : ant ? 0.49 : 0.63;
    const bulge = parasite ? 0.85 : id === 'pseudopulex' || look.shell ? 0.63 : stick ? 0.14 : 0.37;
    const h = y + max(0, bulge - 0.37);
    if (ant) f.rod([0, y, 0.19], [0, y, -0.76], 0.095, 0.13, dusk);
    const back = ant ? -0.69 : -0.37;
    f.oval(0, h, back, abdomen, bulge, length, ant ? dusk : main, 12, 7);
    for (const s of sides) {
      f.oval(s * abdomen * 0.42, h + bulge * 0.37, back, abdomen * 0.57, bulge * 0.7, length * 0.98, color, 9, 5);
      const stripe = look.bands || look.stripe || variety?.pat === 'stripes' || id === 'darwinylus';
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

  const head = f.joint(0, headY, nose, root);
  f.oval(0, headY, nose, face, face * 0.82, face, color, 10, 6);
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
    f.oval(...eye, r * 1.14, r * 1.17, r, light, 7, 4);
    f.oval(eye[0], eye[1], eye[2] + 0.047, r, r, r, 0x0c1324, 8, 5);
    f.oval(eye[0] - r * 0.24, eye[1] + r * 0.41, eye[2] + r * 0.88, r * 0.32, r * 0.32, r * 0.33, glint, 5, 3);
    f.bind(head);
    if (!raised && !spider && !scorpion && !parasite && !is('dragonfly')) {
      const a = [s * 0.13, headY + 0.16, nose],
        b = [s * 0.27, headY + 0.37, nose + 0.17];
      const c = [s * (is('longhorn', 'roach') ? 0.97 : 0.48), headY + 0.49, nose + (ant ? 0.64 : 0.42)];
      f.rod(a, b, 0.035, 0.027, dusk);
      f.rod(b, c, 0.026, 0.018, dusk);
      f.oval(...c, 0.043, 0.053, 0.045, accent, 5, 3);
    }
    if (mantis || scorpion || sea || crab || is('antlion')) {
      const arm = f.joint(s * 0.2, y + 0.16, 0.32, root);
      jaws.push({ bone: arm, s });
      const elbow = [s * 0.71, y + (mantis ? 0.68 : 0.12), 0.65];
      const palm = [s * 0.8, y + (mantis ? 0.96 : 0.14), 1.19];
      f.rod([s * 0.2, y + 0.16, 0.32], elbow, 0.13, 0.081, dusk);
      f.rod(elbow, palm, 0.13, 0.18, color);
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
    } else if (id === 'ceratomyrmex') {
      f.rod([s * 0.12, headY - 0.1, nose], [s * 0.13, headY - 0.11, nose + 0.6], 0.11, 0.091, dusk);
      f.rod([s * 0.13, headY - 0.11, nose + 0.6], [s * 0.09, headY + 0.36, nose + 0.4], 0.092, 0, ivory);
    } else if (id !== 'opabinia') {
      const big = id === 'anomalocaris' || look.jaws || is('stag');
      const jaw = f.joint(s * 0.11, headY - 0.1, nose + 0.1, head);
      jaws.push({ bone: jaw, s });
      const mid = [s * (big ? 0.37 : 0.18), headY - 0.13, nose + (big ? 0.54 : 0.26)];
      f.rod([s * 0.11, headY - 0.1, nose + 0.08], mid, 0.079, 0.066, dusk);
      f.rod(mid, [s * 0.064, headY - (swimmer ? 0.49 : 0.09), mid[2] + (big ? 0.36 : 0.14)], 0.071, 0.003, ivory);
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
      f.rod([x * 0.55, y + 0.13, z], [x, y + 0.65, z], 0.044, 0.012, dusk);
      f.oval(x, y + 0.6, z, 0.23, 0.12, 0.26, [0x8aa439, 0x794121, 0xba9639][i % 3], 6, 3, 0.11);
    }
    if (data.boot) boot(f, 0, y + 0.68, -0.16, 1.43);
  }
  if (id === 'darwinylus') {
    for (let i = 0; i < 12; i++)
      f.oval(sin(i * 0.69) * 0.44, y + 0.31, -0.38 + cos(i * 0.69) * 0.48, 0.078, 0.069, 0.075, gold, 6, 4);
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
      f.rod([0, y + yy, z0], [0, y + h, z], w, i === path.length - 1 ? 0 : w, i === path.length - 1 ? accent : main, 7);
      f.oval(0, y + yy, z0, w * 1.22, w * 1.1, w * 1.21, color, 7, 4);
    }
    if (sea) f.oval(0, y + 0.09, -1.71, 0.3, 0.054, 0.44, light);
  }
  if (flyer)
    for (const s of sides) {
      const bone = f.joint(s * 0.13, y + 0.21, 0.13, root);
      wings.push({ bone, s });
      for (const j of [-1, 1]) {
        const broad = id === 'kalligramma' || is('moth');
        const w = j > 0 ? 0.95 : 0.77,
          h = y + 0.29,
          z = j * (broad ? 0.52 : 0.26);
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
  f.bind(root);
  if (id === 'secondhand' || parasite) {
    const h = y + (parasite ? 1.38 : 0.75),
      radius = parasite ? 0.65 : 0.46;
    f.oval(0, h, -0.38, radius, radius, 0.17, gold, 16, 8);
    for (const s of sides) {
      const z = -0.38 + s * 0.15;
      f.oval(0, h, z, radius * 0.84, radius * 0.84, 0.065, ivory, 16, 8);
      for (let j = 0; j < 12; j++) {
        const angle = (j * PI) / 6;
        f.box(
          sin(angle) * radius * 0.71,
          h + cos(angle) * radius * 0.71,
          z + s * 0.046,
          0.035,
          0.063,
          0.031,
          ink,
          -angle
        );
      }
      for (const k of sides)
        f.rod(
          [0, h, z + s * 0.08],
          [radius * 0.39 * k, h + radius * (k > 0 ? 0.45 : 0.22), z + s * 0.08],
          0.03,
          0.01,
          ink
        );
    }
  }
  const wheels = [];
  let rotor;
  if (evo) {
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
      f.rod(back, top, 0.17, 0.2, metal, 7);
      f.oval(...top, 0.16, 0.14, 0.16, style.botched ? 0xe070ff : gold, 7, 3);
      if (evo > 1) {
        const elbow = [s * 0.88, y + 0.48, 0.34],
          claw = [s * 1.06, y + 0.39, s < 0 && style.botched ? -0.3 : 0.85];
        f.rod(back, elbow, 0.13, 0.11, steel);
        f.rod(elbow, claw, 0.13, 0.2, iron);
        f.oval(...claw, 0.19, 0.2, 0.22, metal);
      }
    }
    f.bind(head);
    f.oval(0, headY + 0.21, nose, face * 1.2, 0.15, face * 1.26, metal);
    f.oval(0, headY + 0.24, nose + face, 0.098, 0.098, 0.098, glint);
  }

  const mesh = f.rig();
  const scale = wild ? scaleOf[id] || 1 : evo > 1 ? 0.97 : 0.81;
  mesh.scale.setScalar(scale);
  const lift = rotor ? 0.28 : variety?.base ? 0 : flyer ? 0.87 : swimmer ? 0.32 : 0;
  mesh.geometry.computeBoundingBox();
  const height = mesh.geometry.boundingBox.max.y * scale + lift;
  const offset = [...String(data.id || id)].reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 1009, 0) * 0.031;
  let phase = offset,
    liftNow = lift;
  return {
    mesh,
    height,
    radius: scale,
    shiny,
    airborne: !!(flyer || rotor),
    swimmer,
    pose(t, dt, speed, state, reduced) {
      t += offset;
      const asleep = state.behavior === 'sleep' || state.hp === 0;
      const grazing = state.behavior === 'feed' || state.behavior === 'graze';
      const fleeing = state.behavior === 'flee';
      const move = asleep ? 0 : fleeing ? 1 : min(1, speed * 0.54);
      const hit = max(0, min(1, (state.hurt || 0) * 4));
      const strike = max(0, min(1, (state.attack || 0) * 5)),
        wind = state.wind || 0;
      phase += dt * (fleeing ? 19 : 2 + min(16, speed * 3.7));
      if (rotor && !reduced) rotor.rotation.y = t * 12;
      for (const w of wheels) w.rotation.x = phase;
      const feeding = state.behavior === 'feed';
      const dip = grazing
        ? (feeding ? 0.33 : 0.09) + (reduced ? 0 : (feeding ? 0.28 : 0.07) * sin(t * (feeding ? 5.4 : 2.7)))
        : 0;
      const aloft = state.behavior === 'feed' || asleep ? 0 : lift;
      liftNow += (aloft - liftNow) * (1 - Math.exp(-dt * 5));
      const hop = hopper && move > 0.2 && !reduced ? 0.28 * move * max(0, sin(phase * 0.48)) ** 2 : 0;
      root.position.y =
        (asleep ? y * 0.71 : y + liftNow + hop) +
        (reduced
          ? 0
          : (flyer && !asleep ? 0.11 : 0.026) * sin(t * (asleep ? 1.63 : 3.2)) + move * 0.034 * cos(phase * 2));
      root.position.z = strike * 0.31 - wind * 0.18 - hit * 0.1;
      root.rotation.x = strike * 0.18 - wind * 0.26 + dip * 0.56 + (fleeing ? 0.15 : 0);
      root.rotation.z = !state.hp && state.hp !== undefined ? 1.32 : hit * 0.18;
      head.rotation.x = dip + (asleep ? 0.4 : 0);
      head.rotation.y = reduced || asleep ? 0 : sin(t * 1.61) * 0.21 * (1 - move);
      for (const eye of eyes)
        eye.scale.y = asleep ? 0.096 : reduced ? 1 : 1 - 0.91 * max(0, 1 - Math.abs((t % 4.7) - 1.4) * 7);
      for (const { bone, s } of wings)
        bone.rotation.z = s * (asleep ? 0.09 : 0.45 + (reduced ? 0 : sin(t * 15) * 0.56));
      for (const { bone, s } of jaws)
        bone.rotation.y =
          s *
          (wind * 0.54 - strike * 0.33 + (reduced || asleep ? 0 : grazing ? 0.14 * sin(t * 12) : 0.044 * sin(t * 3)));
      for (const seg of segments) {
        seg.bone.position.x = sin(phase - seg.i * 0.56) * seg.t * (swimmer ? 0.25 : 0.13) * (0.2 + move);
        seg.bone.rotation.z = sin(t * 4 - seg.i * 0.63) * (swimmer ? 0.42 : 0.081);
        seg.bone.rotation.x = scorpion ? strike * 0.83 - wind * 0.17 : 0;
      }
      for (const { s, offset, upper, lower } of legs) {
        const a = phase + offset;
        upper.rotation.y = s * sin(a) * 0.38 * move;
        const curl = (asleep ? 0.44 : flyer ? 0.28 : 0) + max(0, cos(a)) * move * 0.31;
        upper.rotation.z = s * curl;
        lower.rotation.z = -s * curl * 1.43;
      }
      mesh.material.emissive.setRGB(hit * 0.75 + wind * 0.17, hit * 0.13, state.guard ? 0.5 : 0);
    },
  };
}

export function makeMiner(id) {
  const f = new Facets(),
    root = f.joint(0, 0.91, 0),
    limbs = [];
  const torso = f.joint(0, 0.94, 0, root);
  let seed = 0;
  for (const char of String(id)) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const jacket = [0x167570, 0x3760a7, 0xb83e2b, 0x675c96, 0x5c773b][seed % 5];
  const canvas = 0xab5e2d,
    boots = 0x4e3025,
    skin = [0xe4aa76, 0xab6d40, 0x78452d][seed % 3];
  f.rod([0, 0.82, 0], [0, 1.36, 0], 0.21, 0.286, jacket, 9);
  f.oval(0, 0.92, 0, 0.25, 0.079, 0.24, boots);
  f.oval(0, 1.39, 0, 0.24, 0.09, 0.26, 0xe44823);
  const pack = f.joint(0, 1.32, -0.25, torso);
  f.box(0, 1.13, -0.264, 0.48, 0.46, 0.23, canvas);
  f.box(0, 1.11, -0.395, 0.38, 0.25, 0.051, 0xd4924c);
  f.rod([-0.305, 1.35, -0.32], [0.305, 1.35, -0.32], 0.104, 0.104, 0x849a6a, 8);
  const neck = f.joint(0, 1.41, 0, torso);
  f.oval(0, 1.616, 0.02, 0.241, 0.241, 0.231, skin, 10, 7);
  f.oval(0, 1.648, -0.065, 0.252, 0.238, 0.211, 0x493025);
  f.oval(0, 1.76, 0, 0.282, 0.208, 0.284, gold, 11, 6);
  f.oval(0, 1.756, 0.046, 0.326, 0.035, 0.329, gold, 11, 4);
  f.oval(0, 1.801, 0, 0.292, 0.069, 0.295, iron);
  f.rod([0, 1.83, 0.23], [0, 1.83, 0.34], 0.092, 0.092, steel, 8);
  f.oval(0, 1.83, 0.345, 0.077, 0.077, 0.028, glint);
  for (const s of sides) {
    f.bind(neck);
    f.oval(s * 0.093, 1.61, 0.233, 0.033, 0.05, 0.019, 0x27202c);
    f.bind(pack);
    f.rod([s * 0.245, 1.18, -0.26], [s * 0.245, 0.98, -0.26], 0.062, 0.062, steel, 8);
    f.box(s * 0.142, 1.16, -0.424, 0.042, 0.42, 0.026, boots);
    f.box(s * 0.142, 1.14, -0.444, 0.062, 0.065, 0.019, gold);
    const hip = f.joint(s * 0.124, 0.86, 0, root);
    f.rod([s * 0.124, 0.88, 0], [s * 0.13, 0.48, 0.015], 0.135, 0.103, 0x293746, 7);
    const knee = f.joint(s * 0.13, 0.48, 0.015, hip);
    f.rod([s * 0.13, 0.5, 0.015], [s * 0.135, 0.15, 0], 0.109, 0.098, 0x2f4658, 7);
    f.rod([s * 0.135, 0.15, 0], [s * 0.135, 0.31, 0], 0.115, 0.122, boots, 7);
    const ankle = f.joint(s * 0.135, 0.15, 0, knee);
    f.box(s * 0.135, 0.033, 0.054, 0.224, 0.061, 0.32, 0x282729);
    f.oval(s * 0.135, 0.15, 0.01, 0.116, 0.1, 0.12, boots, 7, 4);
    f.oval(s * 0.135, 0.107, 0.056, 0.128, 0.107, 0.183, boots);
    const arm = f.joint(s * 0.267, 1.318, 0, torso);
    f.oval(s * 0.267, 1.26, 0, 0.134, 0.149, 0.134, jacket);
    f.rod([s * 0.267, 1.29, 0], [s * 0.36, 1.03, -0.066], 0.12, 0.091, jacket);
    const elbow = f.joint(s * 0.36, 1.03, -0.066, arm);
    f.rod([s * 0.36, 1.03, -0.066], [s * 0.365, 0.85, 0.14], 0.091, 0.075, skin);
    f.oval(s * 0.365, 0.83, 0.16, 0.103, 0.119, 0.096, canvas);
    limbs.push({ s, arm, elbow, knee, hip, ankle });
  }
  const mesh = f.rig();
  let phase = 0,
    activity = 0,
    sprint = 0,
    dip = 0;
  return {
    mesh,
    height: 2,
    radius: 0.6,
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
    pose(t, dt, speed, state, reduced, slope = 0, depth = 0) {
      // Blend cadence and posture independently. A stopped miner settles into
      // a neutral planted pose even when the last packet was halfway through a step.
      const ease = 1 - Math.exp(-15 * dt);
      activity += (min(1, speed / 2.3) - activity) * ease;
      sprint += ((state.running ? 1 : 0) - sprint) * ease;
      dip += ((state.dodge > 0 ? 1 : 0) - dip) * ease;
      const wade = min(1, depth / 0.62);
      phase = (phase + dt * min(15.6, (speed * PI) / stepLength({ depth, running: state.running }))) % (2 * PI);
      const stride = activity * (1 - 0.62 * dip);
      const twist = cos(phase) * stride;
      const strideLength = 0.292 + 0.096 * sprint - 0.087 * wade;
      const drop = stride * (0.019 + strideLength * strideLength * 0.76 * cos(phase) ** 2) + dip * 0.19;
      const breath = reduced ? 0 : 0.008 * sin(t * 2.62);
      root.position.y = 0.906 - drop;
      root.position.x = (reduced ? 0 : 0.037) * sin(phase) * stride;
      root.rotation.y = -0.135 * twist;
      torso.position.y = 0.03 + breath;
      torso.rotation.x =
        0.055 * activity + 0.24 * sprint + 0.64 * dip + 0.22 * slope * activity + (state.partner?.hp === 0 ? 0.1 : 0);
      torso.rotation.z = reduced ? 0 : -0.051 * stride * sin(phase);
      torso.rotation.y = 0.29 * twist;
      pack.position.y = 0.38 + (reduced ? 0 : 0.028 * sin(phase * 2 - 0.8) * stride);
      neck.rotation.x = -torso.rotation.x * 0.81;
      neck.rotation.y = -0.14 * twist + (reduced ? 0 : 0.12 * (1 - activity) * sin(t * 1.7));
      for (const { s, hip, knee, ankle, arm, elbow } of limbs) {
        const a = phase + (s < 0 ? PI : 0);
        const swing = max(0, -sin(a));
        const fore = stride * strideLength * cos(a) - 0.12 * sprint * swing;
        const lift = stride * (0.115 + 0.19 * sprint + 0.17 * wade) * swing;
        // Two-link leg solve. The boot levels out on contact, rolls off the
        // toe, then clears the river surface or rising ground on the return.
        const down = max(0.25, 0.709 - drop - lift - fore * slope);
        const d = min(0.7099, Math.hypot(fore, down));
        const bend = Math.acos((d * d - 0.38 * 0.38 - 0.33 * 0.33) / (2 * 0.38 * 0.33));
        const thigh = -Math.atan2(fore, down) - Math.atan2(0.33 * sin(bend), 0.38 + 0.33 * cos(bend));
        hip.rotation.x = thigh;
        knee.rotation.x = bend;
        ankle.rotation.x = -thigh - bend + swing * stride * (0.38 + 0.57 * sprint) - Math.atan(slope);
        arm.rotation.x = cos(a) * stride * (0.48 + 0.28 * sprint) + 0.16 * sprint - 0.31 * dip;
        arm.rotation.z = s * (0.053 + 0.17 * wade * activity + 0.2 * dip);
        elbow.rotation.x = -0.09 * activity - 0.64 * sprint - 0.32 * dip - 0.12 * stride * cos(a);
      }
      mesh.material.emissive.setRGB(min(0.6, (state.hurt || 0) * 3), 0, 0);
    },
  };
}
