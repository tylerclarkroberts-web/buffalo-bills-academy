// The Barn's Stage III shell sits on a walking winch. Build the plate, joints,
// regional kit and wings directly into the same skinned mesh as the bug.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shinyPal } from '../../../server/engine/shiny.js';
import { flyingPet } from '../../../server/valley/flight.js';
import { stageThreeBuild } from '../barn/evolutionArt.js';
import { regionOf } from '../barn/evolutionWear.js';
import { partnerWear } from './partnerWear.js';
import { attachment } from './partnerTools.js';
import { Anatomy } from './models.js';
import { paintBrow, paintSpecimen } from './markings.js';
import { partnerSignal, signalClock } from './signals.js';

const { sin, cos, PI, min, max } = Math;
const sides = [-1, 1];
// One Barn pixel in metres. The bind pose is about as tall as the miner.
const px = 0.032;
const iron = 0x747180,
  rubber = 0x2b2a33,
  brass = 0xbc7a3f,
  rim = 0xf8bf68,
  silver = 0xccd5de;
const acid = 0xbc62ff,
  lamp = 0xffdc57,
  red = 0xc8322a,
  leather = 0x6c421e,
  straw = 0xcca656;
const bone = 0xf5ead3,
  green = 0x3c8a3c,
  blue = 0x3058c0;
const axis = new T.Vector3(1, 0, 0);
const forward = new T.Quaternion().setFromAxisAngle(axis, PI / 2);

function pin(f, x, y, z, r, shell = rubber) {
  f.rod([x, y, z], [x, y, z + r], r, r, shell, 9);
  f.rod([x, y, z + r], [x, y, z + r * 1.23], r * 0.68, r * 0.68, brass, 8);
  f.rod([x, y, z + r * 1.23], [x, y, z + r * 1.41], r * 0.29, r * 0.29, rim, 6);
}

// The regional silhouette is visible even from the chase camera.
function headwear(f, region, w, y) {
  const band = (h, radius, top, depth, c) => f.rod([0, y + h, 0.1], [0, y + h + depth, 0.1], radius, top, c, 16);
  if (region === 'chinese') {
    band(-0.045, w * 1.58, 0, 0.23, straw);
    f.oval(0, y + 0.19, 0.1, 0.03, 0.03, 0.03, red);
  } else if (region === 'shaft94' || region === 'appalachian') {
    const c = region === 'shaft94' ? red : rubber;
    f.oval(0, y, 0.13, w * 1.25, 0.042, w * 1.26, c, 14, 4);
    f.oval(0, y + 0.04, 0.1, w, 0.13, w, c, 14, 6);
    pin(f, 0, y + 0.058, w + 0.04, 0.075, brass);
    f.oval(0, y + 0.058, w + 0.145, 0.05, 0.05, 0.018, lamp);
  } else if (region === 'kirkton' || region === 'thai') {
    band(-0.02, w, w * 0.96, 0.078, brass);
    if (region === 'thai') band(0.05, w * 0.92, 0.03, 0.19, lamp);
    else
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4;
        f.rod(
          [sin(a) * w * 0.8, y + 0.04, 0.1 + cos(a) * w * 0.8],
          [sin(a) * w, y + (i % 2 ? 0.15 : 0.23), 0.1 + cos(a) * w],
          0.07,
          0,
          lamp
        );
      }
    f.oval(0, y + 0.04, w + 0.1, 0.038, 0.046, 0.029, red);
  } else if (region === 'canadian') {
    f.oval(0, y + 0.016, 0.1, w, 0.13, w, red);
    band(-0.04, w * 1.04, w * 1.05, 0.06, bone);
    f.oval(0, y + 0.17, 0.1, 0.058, 0.058, 0.058, bone);
  } else if (region === 'norse' || region === 'japanese') {
    f.oval(0, y, 0.1, w, 0.13, w, iron, 12, 6);
    band(-0.03, w * 1.1, w, 0.06, brass);
    for (const s of sides) {
      const helm = region === 'norse';
      const x = helm ? w : 0.04,
        z = helm ? 0.1 : 0.1 + w;
      const bend = [s * (x + 0.1), y + 0.08, z];
      f.rod([s * x, y, z], bend, 0.06, 0.05, helm ? bone : lamp);
      f.rod(bend, [s * (x + 0.14), y + 0.22, z], 0.05, 0, helm ? bone : lamp);
    }
  } else if (['maasai', 'brazilian', 'polynesian', 'egyptian'].includes(region)) {
    const egypt = region === 'egyptian';
    band(-0.035, w, w * 1.03, 0.088, egypt ? blue : red);
    band(0.024, w * 1.04, w * 1.04, 0.02, lamp);
    if (egypt) {
      for (const s of sides) f.box(s * w, y - 0.115, 0.09, 0.067, 0.31, 0.29, straw, s * 0.16);
    } else {
      const n = region === 'maasai' ? 1 : 5;
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? 0.1 : (i - 2) * 0.09;
        f.rod(
          [x, y, -0.03],
          [1.55 * x, y + 0.32 - Math.abs(x) * 0.55, -0.11],
          0.055,
          0,
          region === 'polynesian' ? green : [red, green, lamp][i % 3]
        );
      }
    }
  } else if (region) {
    const color = region === 'outback' ? leather : region === 'bavarian' ? green : straw;
    const brim = w * (region === 'mexican' ? 1.9 : 1.44);
    f.oval(0, y, 0.1, brim, 0.041, brim * 0.94, color, 16, 4);
    band(0.006, w * 0.86, w * 0.64, region === 'mexican' ? 0.22 : 0.14, color);
    band(0.024, w * 0.86, w * 0.84, 0.037, color === straw ? leather : straw);
    if (region === 'outback')
      for (const a of [-1.49, -0.77, 0.77, 1.49]) {
        const x = (brim - 0.026) * sin(a),
          z = 0.1 + (brim - 0.026) * cos(a) * 0.94;
        f.rod([x, y, z], [x, y - 0.093, z], 0.009, 0.008, rubber);
        f.rod([x, y - 0.093, z], [x, y - 0.16, z], 0.026, 0.026, straw, 6);
      }
    if (region === 'bavarian') f.rod([0.135, y + 0.05, 0.08], [0.24, y + 0.27, 0.03], 0.035, 0.009, bone);
  }
}

function backRig(f, frame, seed) {
  const dir = seed % 2 ? 1 : -1;
  if (frame.back === 'wheel') {
    const x = dir * 0.45;
    f.rod([0.29 * dir, 1.2, -0.13], [x, 1.48, -0.24], 0.095, 0.072, rubber);
    f.rod([x, 1.48, -0.306], [x, 1.48, -0.21], 0.187, 0.187, iron, 16);
    for (const z of [-0.312, -0.2]) {
      f.oval(x, 1.48, z, 0.145, 0.145, 0.021, brass, 12, 6);
      for (const angle of [0, PI / 2]) f.box(x, 1.48, z, 0.29, 0.046, 0.054, rubber, angle);
      f.oval(x, 1.48, z, 0.047, 0.047, 0.051, rim);
    }
  } else if (frame.back === 'mast') {
    const x = dir * 0.38;
    f.rod([x, 1.18, -0.14], [x, 1.82, -0.27], 0.039, 0.018, rubber);
    f.oval(x, 1.82, -0.27, 0.057, 0.065, 0.057, lamp);
  } else if (frame.back === 'stack' || frame.back === 'tanks') {
    const tanks = frame.back === 'tanks';
    for (const s of sides) {
      if (!tanks && s < 0 && seed % 3) continue;
      const x = s * 0.3,
        y = tanks ? 1.61 : s > 0 ? 1.68 : 1.51;
      f.rod([x, 1.07, -0.21], [x, y, -0.21], 0.11, 0.082, tanks ? brass : rubber, 10);
      for (const h of [1.23, y - 0.066])
        f.rod([x, h, -0.21], [x, h + 0.05, -0.21], 0.11, 0.11, tanks ? rubber : brass, 10);
      if (tanks) f.oval(x, y, -0.21, 0.082, 0.077, 0.082, iron);
      else f.rod([x, y, -0.21], [x, y + 0.03, -0.21], 0.103, 0.103, iron, 10);
    }
  }
}

const sharedTool = { claw: 'grabber', hammer: 'jackhammer', pick: 'pick', drill: 'drill', saw: 'saw' };
function handTool(f, parent, tool, x, y, z) {
  if (sharedTool[tool]) return attachment(f, parent, [x, y, z], sharedTool[tool], lamp);
  const tip = f.joint(x, y, z, parent);
  f.rod([x, y, z], [x, y - 0.088, z], 0.11, 0.089, brass, 9);
  if (tool === 'lamp') {
    f.oval(x, y - 0.157, z, 0.108, 0.12, 0.106, lamp);
    for (const s of sides) f.rod([x + 0.09 * s, y - 0.05, z], [x + 0.09 * s, y - 0.24, z], 0.017, 0.017, rubber);
    f.rod([x, y - 0.24, z], [x, y - 0.29, z], 0.105, 0.095, brass, 8);
  } else if (tool === 'nozzle') {
    f.rod([x, y - 0.08, z], [x, y - 0.177, z], 0.098, 0.085, iron, 9);
    f.rod([x, y - 0.16, z], [x, y - 0.31, z], 0.082, 0.026, silver, 8);
    f.oval(x, y - 0.13, z + 0.085, 0.052, 0.064, 0.021, acid);
  } else {
    f.box(x, y - 0.16, z, 0.305, 0.2, 0.13, iron);
    f.box(x, y - 0.25, z + 0.045, 0.325, 0.051, 0.109, brass);
    if (tool === 'scoop')
      for (const i of [-1, 0, 1]) f.box(x + i * 0.114, y - 0.28, z + 0.078, 0.05, 0.052, 0.058, silver);
  }
  return { tip };
}

function frameHead(f, id, look, plan, palette, botched, region, torso, feelers, eyes, style, specimen) {
  const [ink, dusk, main, light, accent] = palette;
  const sharp = plan === 'mantis' || plan === 'crawler';
  const face = sharp ? 0.273 : 0.231,
    h = 1.54;
  const head = f.joint(0, h, 0.1, torso);
  head.name = 'head';
  const tint = botched ? [rubber, 0xcabea4, bone] : [ink, main, light];
  if (f.models) f.part(sharp ? 'Predator' : 'Head', [0, h, 0.1], [face, 0.189, 0.227], tint);
  else f.oval(0, h, 0.1, face, 0.189, 0.227, tint[1], 10, 6);
  for (const s of sides) {
    const crab = id === 'callichimaera',
      watch = id === 'secondhand';
    const r = botched ? (s < 0 ? 0.089 : 0.052) : crab || watch ? 0.109 : plan === 'flier' || sharp ? 0.082 : 0.059;
    const eye = [
      s * face * (crab ? 1.27 : 0.67),
      h + (crab ? 0.073 : botched ? 0.039 * s : 0.004),
      crab ? 0.193 : 0.253,
    ];
    if (crab) f.rod([0, h, 0.1], eye, 0.083, 0.057, dusk);
    eyes.push(f.joint(...eye, head));
    f.oval(...eye, r * 1.19, r * 1.19, r * 0.92, botched ? rubber : watch ? rim : light, 8, 4);
    if (watch && !botched) {
      // Second Hand's clock faces peek out from under the miner's visor.
      f.oval(eye[0], eye[1], eye[2] + 0.048, r, r, 0.065, bone, 12, 6);
      f.oval(eye[0], eye[1] + 0.023, eye[2] + 0.09, r * 0.63, r * 0.68, 0.042, ink, 10, 5);
    } else if (f.models) f.part('Eye', [eye[0], eye[1], eye[2] + 0.027], [r, r, r], tint);
    else f.oval(eye[0], eye[1], eye[2] + 0.038, r, r, r * 0.88, 0x0a0911);
    f.oval(eye[0] - 0.02, eye[1] + 0.028, eye[2] + 0.035 + r * 0.94, 0.02, 0.021, 0.017, botched ? acid : bone, 5, 3);
    f.bind(head);
    const base = [s * face * 0.83, h + 0.045, 0.13],
      bend = [s * 0.38, h + 0.26, 0.11];
    const jaw = look.kind === 'stag' || look.jaws || look.horn;
    feelers.push({ s, bone: f.joint(...base, head) });
    if (id === 'archaea' || id === 'pulmonoscorpius') {
      const elbow = [s * 0.44, h + 0.113, 0.167];
      f.rod(base, elbow, 0.063, 0.067, dusk, 7);
      if (f.models) f.part('Pincer', elbow, [s * 0.126, 0.11, 0.121], tint);
      else f.oval(...elbow, 0.116, 0.11, 0.115, main, 7, 4);
      for (const k of sides)
        f.rod([elbow[0] + k * 0.069, elbow[1], elbow[2]], [s * 0.41 + k * 0.047, h + 0.294, 0.23], 0.062, 0, accent);
    } else if (jaw) {
      f.rod(base, bend, 0.065, 0.053, dusk, 7);
      f.rod(bend, [s * 0.235, h + 0.425, 0.16], 0.069, 0.011, main, 7);
      f.rod([s * 0.344, h + 0.237, 0.116], [s * 0.25, h + 0.243, 0.22], 0.042, 0.008, accent, 5);
    } else {
      const length = look.kind === 'longhorn' || look.kind === 'roach' ? 0.64 : 0.415;
      f.rod(base, bend, 0.023, 0.015, dusk);
      f.rod(bend, [s * length, h + 0.342, -0.029], 0.018, 0.012, ink);
      f.oval(s * length, h + 0.342, -0.029, 0.027, 0.044, 0.026, accent, 6, 4);
    }
    f.bind(head);
  }
  if (look.snout || plan === 'weevil' || id === 'opabinia') {
    const tip = [0, h + (look.snout ? 0.12 : -0.21), 0.53];
    f.rod([0, h - 0.051, 0.228], tip, 0.083, 0.036, dusk, 8);
    f.oval(...tip, 0.044, 0.069, 0.054, accent, 7, 4);
  }
  if (botched) {
    f.oval(0, h - 0.082, 0.302, 0.1, 0.049, 0.03, rubber);
    for (const i of [-1, 0, 1]) f.box(0.045 * i, h - 0.067, 0.335, 0.036, i === 1 ? 0.067 : 0.035, 0.03, bone);
  }
  paintBrow(f, head, specimen, h, 0.1, face, 0.189, 0.227);
  const hat = partnerWear(f, style, {
    head,
    root: torso,
    hy: h,
    hw: face,
    hh: 0.189,
    hd: 0.227,
    y: 1.13,
    d: 0.28,
    eyeX: face * 0.67,
    eyeZ: 0.388,
  });
  if (!hat && !botched) headwear(f, region, face, h + 0.132);
  return head;
}

export function makePartnerFrame(data, models) {
  const id = data.species,
    look = BY_ID[id]?.look || {},
    style = data.style || {};
  const { plan, frame: S, tool, seed } = stageThreeBuild({ ...look, id });
  const region = regionOf(id);
  const botched = style.botched || data.botched,
    shiny = data.shiny || style.shiny;
  const base = look.pal || ['#111111', '#333333', '#666666', '#999999', '#cc3333'];
  const palette = style.bugskin?.pal || (shiny ? shinyPal(base, id) : base);
  const [ink, dusk, main, light, accent] = palette;
  const color = new T.Color(main);
  if (data.specimen?.tint) color.offsetHSL(data.specimen.tint * 0.013, 0.015, data.specimen.tint * 0.012);
  const shell = [ink, color, light];
  const flyer = flyingPet({ ...data, evo: 2 });
  const f = new Anatomy(models),
    arms = [],
    legs = [],
    eyes = [],
    feelers = [],
    wings = [];
  let mounted;
  const hipY = 0.69,
    knee = 0.37,
    ankle = 0.066;
  const thighLength = hipY - knee,
    shinLength = knee - ankle,
    legLength = thighLength + shinLength;
  const root = f.joint(0, hipY, 0),
    torso = f.joint(0, 0.86, 0, root);
  const width = S.ct * px,
    belt = S.wr * px,
    hip = S.hip * px;
  const shoulder = (31.5 - S.sx) * px,
    working = botched ? 1 : -1;
  const stripes = look.stripe || look.bands || look.stripes || look.grooves;
  const spots = look.dots || look.rings || look.spots || look.marbled || look.knobs || look.blots;
  // A cast iron yoke, winch drum, sight glass and the original shell on the chest.
  f.bind(root);
  f.box(0, 0.706, 0, hip * 2, 0.16, 0.32, region === 'appalachian' ? blue : region === 'kirkton' ? red : iron);
  if (region === 'kirkton' || region === 'polynesian' || region === 'japanese') {
    for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
      f.box(
        i * hip * 0.285,
        0.69,
        0.165,
        hip * 0.173,
        region === 'polynesian' ? 0.241 : 0.152,
        0.026,
        region === 'japanese' ? rubber : i % 2 ? green : straw
      );
    }
    f.box(0, 0.674, 0.181, hip * 1.94, 0.022, 0.015, region === 'japanese' ? red : lamp);
  } else f.oval(0, 0.701, 0.155, 0.118, 0.11, 0.045, main);
  f.rod([0, 0.728, 0], [0, 0.976, 0], belt * 0.9, belt, rubber, 10);
  for (const y of [0.776, 0.833, 0.887])
    f.rod([0, y, 0], [0, y + 0.029, 0], belt, belt, region === 'chinese' ? red : brass, 10);
  pin(f, 0, 0.833, belt - 0.056, 0.092);
  f.oval(0, 0.833, belt + 0.076, 0.046, 0.066, 0.028, acid);
  f.bind(torso);
  f.rod([0, 1.208, 0], [0, 1.476, 0.093], 0.12, 0.099, rubber, 9);
  f.oval(0, 1.357, 0.055, 0.188, 0.052, 0.149, brass);
  if (models) f.part('Thorax', [0, 1.135, 0], [width, 0.25, 0.261], [rubber, iron, silver]);
  else f.oval(0, 1.135, 0, width, 0.25, 0.261, iron, 12, 6);
  f.box(0, 1.228, 0, width * 1.96, 0.119, 0.298, iron);
  const chest = width * 0.47;
  const striped = S.rolls || look.kind === 'millipede';
  // Shell halves curl around the breastplate. The split and accent ridge
  // remain visible above the waist and below the visor from the mine path.
  f.oval(0, 1.12, 0.211, chest + 0.03, 0.224, 0.114, rubber, 10, 5);
  if (striped && models) f.part('Banded', [0, 1.124, 0.21], [chest, 0.136, 0.207], shell, forward);
  else if (S.wings) {
    pin(f, 0, 1.129, 0.181, 0.165, brass);
    f.oval(0, 1.129, 0.412, 0.089, 0.089, 0.017, bone, 10, 4);
    f.box(0.021, 1.144, 0.435, 0.036, 0.094, 0.021, rubber, -0.59);
  } else {
    for (const s of sides) f.oval(s * chest * 0.49, 1.12, 0.232, chest * 0.535, 0.215, 0.112, color, 9, 5);
    f.rod([0, 0.965, 0.322], [0, 1.279, 0.322], 0.019, 0.021, ink);
    if (stripes || spots)
      for (const s of sides)
        for (const k of [-1, 0, 1]) {
          f.oval(
            s * chest * 0.48,
            1.12 + k * 0.111,
            0.34 - 0.017 * k * k,
            spots ? 0.041 : chest * 0.45,
            0.032,
            0.019,
            accent,
            6,
            3
          );
        }
  }
  // Ribbed pump and three glowing inspection slits on the back.
  f.oval(0, 1.118, -0.172, width * 0.72, 0.217, 0.128, dusk, 10, 6);
  f.box(0, 1.14, -0.263, width * 0.72, 0.288, 0.112, rubber);
  for (const k of [-1, 0, 1]) {
    f.box(0, 1.147 + k * 0.073, -0.317, width * 0.6, 0.047, 0.031, iron);
    f.box(0, 1.147 + k * 0.073, -0.333, width * 0.48, 0.018, 0.012, k ? brass : acid);
  }
  for (const s of sides) {
    f.rod(
      [s * width * 0.36, 0.93, 0.125],
      [s * width * 0.78, 1.23, 0.14],
      0.071,
      0.104,
      region === 'outback' ? leather : iron,
      7
    );
    pin(f, s * width * 0.61, 1.182, 0.217, 0.04);
    f.rod([s * 0.05, 0.934, -0.149], [s * width * 0.58, 1.243, -0.215], 0.027, 0.029, brass);
  }
  if (region === 'shaft94' || region === 'thai' || region === 'maasai') {
    const a = [working * width * 0.71, 1.296, 0.305],
      b = [-working * belt, 0.986, 0.305];
    f.rod(a, b, 0.046, 0.046, region === 'shaft94' ? lamp : red);
    if (region === 'shaft94')
      for (const t of [0.2, 0.41, 0.62, 0.83]) {
        f.box(a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, 0.351, 0.043, 0.065, 0.016, rubber, working * 0.58);
      }
  }
  if (region === 'appalachian') {
    f.box(0, 1.017, 0.33, 0.346, 0.173, 0.063, blue);
    for (const s of sides) {
      f.rod([s * 0.25, 1.267, 0.178], [s * 0.121, 1.091, 0.302], 0.036, 0.036, blue);
      f.oval(s * 0.121, 1.083, 0.365, 0.027, 0.027, 0.02, rim, 5, 3);
    }
  }
  if (region === 'paleo') {
    for (const s of sides) f.rod([s * 0.18, 1.28, 0.28], [0, 1.118, 0.355], 0.018, 0.018, leather);
    f.box(0, 1.077, 0.36, 0.151, 0.157, 0.023, bone);
    f.box(0, 1.07, 0.375, 0.072, 0.027, 0.014, red);
  }
  backRig(f, S, seed);
  for (const s of sides) {
    const x = s * hip * 0.88;
    const thigh = f.joint(x, hipY, 0, root);
    const r = S.th * px * 0.5;
    f.rod([x, hipY, 0], [x, knee, 0], r, r * 0.78, iron, 8);
    f.oval(x, 0.554, r * 0.64, r * 0.68, 0.125, r * 0.42, color, 8, 4);
    const shin = f.joint(x, knee, 0, thigh);
    const lower = S.sh * px * 0.5;
    f.rod([x, knee, 0], [x, ankle, 0], lower * 0.84, 0.06, rubber, 8);
    f.rod([x, knee - 0.06, 0], [x, ankle + 0.069, 0], lower, lower * 0.802, iron, 8);
    f.rod([x, 0.31, lower * 0.84], [x, 0.169, lower * 0.9], 0.032, 0.033, brass);
    pin(f, x, knee, 0, 0.128, dusk);
    const foot = f.joint(x, ankle, 0, shin);
    f.box(x, 0.044, 0.036, 0.336, 0.088, 0.354, rubber);
    f.oval(x, 0.088, 0.066, 0.177, 0.088, 0.221, iron, 9, 5);
    f.box(x, 0.042, 0.222, 0.332, 0.043, 0.035, rim);
    for (const k of [-1, 1]) f.box(x + k * 0.057, 0.048, 0.244, 0.027, 0.062, 0.02, rubber);
    if (S.fins) f.oval(x + s * 0.17, 0.043, 0.095, 0.142, 0.033, 0.176, accent, 7, 4);
    legs.push({ s, thigh, shin, foot });

    const sx = s * shoulder,
      elbow = sx + s * 0.089;
    const upper = f.joint(sx, 1.22, 0, torso);
    const sr = S.sr * px;
    f.oval(sx, 1.22, 0, sr, sr * 0.89, sr, iron, 10, 6);
    f.oval(sx, 1.293, 0, sr * 0.86, sr * 0.666, sr * 0.91, accent, 9, 5);
    if (models)
      f.part('Thorax', [sx, 1.314, 0], [sr * 0.823, sr * 0.635, sr * 0.88], [dusk, color, stripes ? accent : light]);
    else f.oval(sx, 1.314, 0, sr * 0.823, sr * 0.635, sr * 0.88, color, 9, 5);
    if (stripes || spots || look.eyespot)
      f.oval(sx, 1.334, sr * 0.675, sr * 0.27, sr * 0.256, sr * 0.173, accent, 7, 4);
    if (S.crest) f.rod([sx, 1.42, 0], [sx + s * 0.065, 1.61, 0], 0.095, 0, accent);
    for (const k of [-1, 0, 1])
      f.oval(sx + k * sr * 0.52, 1.17, 0.91 * sr * (1 - 0.14 * k * k), 0.025, 0.025, 0.03, brass, 5, 3);
    const arm = S.ua * px * 0.46;
    f.rod([sx, 1.22, 0], [elbow, 0.797, 0], arm, arm * 0.82, rubber, 8);
    for (const k of sides)
      f.rod([sx + k * arm * 0.5, 1.13, arm * 0.73], [elbow + k * arm * 0.5, 0.809, arm * 0.73], 0.037, 0.03, brass, 6);
    if (s === working && !S.scythes) {
      f.rod([sx - s * arm * 0.49, 1.14, arm * 0.71], [sx - s * arm * 0.77, 0.972, arm * 1.04], 0.026, 0.026, acid);
      f.rod([sx - s * arm * 0.77, 0.972, arm * 1.04], [elbow, 0.797, 0.094], 0.026, 0.026, acid);
    }
    const fore = f.joint(elbow, 0.797, 0, upper);
    const wrist = elbow + s * 0.041;
    pin(f, elbow, 0.797, 0, S.ua * px * 0.48, dusk);
    if (S.scythes) {
      const pivot = [sx + s * 0.236, 1.121, 0.16];
      f.rod([elbow, 0.797, 0], pivot, 0.085, 0.069, iron, 7);
      pin(f, ...pivot, 0.082);
      const joint = [pivot[0] + s * 0.024, 0.8, 0.241];
      f.rod(pivot, joint, 0.105, 0.077, iron, 6);
      f.rod(joint, [elbow + s * 0.067, 0.42, 0.32], 0.081, 0, silver, 6);
      for (const h of [0.991, 0.873, 0.767])
        f.rod([pivot[0], h, 0.216], [pivot[0] - s * 0.136, h - 0.074, 0.25], 0.035, 0, accent);
    } else {
      const radius = S.fa * px * 0.52;
      f.rod([elbow, 0.797, 0], [wrist, 0.481, 0.068], radius * 0.78, radius, iron, 8);
      f.oval(wrist, 0.605, 0.15, radius * 0.78, 0.118, 0.055, main, 8, 4);
      f.rod([wrist, 0.521, 0.054], [wrist, 0.473, 0.072], radius * 1.065, radius * 1.065, brass, 9);
      if (s === working) {
        f.rod([elbow, 0.808, 0.089], [wrist + s * 0.079, 0.5, 0.149], 0.026, 0.026, acid);
        mounted = handTool(f, fore, tool, wrist, 0.498, 0.073);
        mounted.tip.name = 'mining-' + tool;
      } else {
        f.oval(wrist, 0.394, 0.099, 0.152, 0.153, 0.154, iron, 9, 5);
        for (const i of [-1, 0, 1]) f.box(wrist + i * 0.079, 0.376, 0.216, 0.068, 0.108, 0.072, rubber);
        if (region === 'norse') {
          f.rod([wrist, 0.494, 0.226], [wrist, 0.494, 0.283], 0.206, 0.206, leather, 14);
          f.rod([wrist, 0.494, 0.281], [wrist, 0.494, 0.307], 0.174, 0.174, blue, 14);
          f.box(wrist, 0.494, 0.31, 0.325, 0.046, 0.023, bone);
          f.box(wrist, 0.494, 0.31, 0.046, 0.325, 0.023, bone);
          f.oval(wrist, 0.494, 0.32, 0.061, 0.061, 0.051, brass);
        }
        if (region === 'mexican' || region === 'brazilian') {
          const ball = region === 'brazilian';
          f.oval(wrist, 0.487, 0.284, 0.119, 0.131, 0.097, ball ? bone : red);
          if (ball) f.oval(wrist, 0.487, 0.371, 0.053, 0.054, 0.025, rubber, 5, 3);
          else f.box(wrist, 0.487, 0.373, 0.118, 0.04, 0.02, lamp);
        }
        if (region === 'outback')
          for (const k of sides)
            f.rod(
              [wrist + s * 0.093, 0.421, 0.269],
              [wrist - s * 0.126, 0.421 + k * 0.146, 0.269],
              0.047,
              0.031,
              leather
            );
        if (region === 'kirkton' || region === 'paleo') {
          const amber = region === 'kirkton';
          const x = wrist + s * 0.066;
          f.rod([x, 0.229, 0.262], [x, 1.033, 0.262], 0.03, 0.031, amber ? brass : leather, 6);
          if (amber) {
            f.oval(x, 1.087, 0.262, 0.089, 0.096, 0.089, lamp);
            f.oval(x - 0.033, 1.121, 0.338, 0.031, 0.036, 0.027, bone, 6, 3);
          } else f.rod([x - s * 0.101, 1.033, 0.262], [x + s * 0.184, 1.033, 0.262], 0.074, 0.02, silver, 6);
        }
        if (region === 'chinese' || region === 'appalachian') {
          const lantern = region === 'chinese';
          f.rod([wrist, 0.32, 0.146], [wrist, 0.217, 0.147], 0.054, 0.055, leather);
          f.oval(wrist, 0.196, 0.143, 0.105, 0.116, 0.105, lantern ? red : leather);
          f.box(wrist, 0.196, 0.237, 0.118, 0.035, 0.037, lantern ? lamp : bone);
        }
        if (region === 'shaft94') {
          // Match the county field book in the Barn portrait.
          f.box(wrist, 0.344, 0.261, 0.19, 0.251, 0.094, red);
          f.box(wrist - s * 0.077, 0.344, 0.261, 0.038, 0.255, 0.101, leather);
          f.box(wrist, 0.37, 0.31, 0.091, 0.038, 0.013, lamp);
          f.box(wrist, 0.222, 0.261, 0.152, 0.02, 0.07, bone);
        }
      }
    }
    if (S.arms4) {
      f.bind(torso);
      const branch = [s * 0.373, 0.798, -0.08];
      f.rod([s * 0.231, 1.077, -0.07], branch, 0.068, 0.056, iron);
      f.rod(branch, [s * 0.357, 0.61, 0.159], 0.061, 0.047, brass);
      for (const k of sides) f.rod([s * 0.357, 0.61, 0.159], [s * 0.357 + k * 0.068, 0.49, 0.22], 0.035, 0.014, rubber);
    }
    arms.push({ upper, fore, s });
    if (flyer)
      for (const j of [-1, 1]) {
        const origin = [s * 0.177, 1.218 + j * 0.066, -0.227],
          broad = look.kind === 'moth' || id === 'kalligramma';
        const end = [s * (j > 0 ? 1.525 : 1.23), origin[1] + 0.238 * j, -0.364];
        wings.push({ s, j, bone: f.joint(...origin, torso) });
        if (models)
          f.wing(broad ? 'Moth' : 'Wing', origin, end, broad ? 0.407 : 0.167, 0.054, [
            dusk,
            light,
            broad ? accent : bone,
          ]);
        else {
          f.oval(s * 0.791, end[1] - 0.106 * j, -0.301, 0.627, 0.032, broad ? 0.407 : 0.167, light);
          f.rod(origin, end, 0.035, 0.02, dusk);
        }
      }
  }
  const head = frameHead(
    f,
    id,
    look,
    plan,
    [ink, dusk, color, light, accent],
    botched,
    region,
    torso,
    feelers,
    eyes,
    style,
    data.specimen
  );
  const mesh = f.rig();
  paintSpecimen(mesh, data.specimen);
  const scale = 0.91 * ((data.specimen?.scale || 100) / 100) * (data.exhibit ? 0.73 : 1);
  mesh.scale.setScalar(scale);
  mesh.geometry.computeBoundingBox();
  const top = mesh.geometry.boundingBox.max.y;
  const signal = signalClock();
  let gait = 0,
    attack = 0,
    previous = 0;

  return {
    mesh,
    portraitRig: { head, eyes, arms },
    height: top * scale,
    radius: 0.94 * scale,
    airborne: flyer,
    swimmer: !!S.fins,
    span: flyer ? 1.525 * scale : 0,
    shiny,
    mouth(out) {
      return head.localToWorld(out.set(0, -0.055, 0.229));
    },
    pose(t, dt, speed, state, reduced, altitude = state.altitude) {
      t += (seed % 997) * 0.021;
      const down = state.hp === 0,
        still = down || reduced;
      const lift = flyer && !down ? min(1, max(0, (altitude ?? 1) / 0.58)) : 0;
      const move = down ? 0 : min(1, Math.sqrt(speed)) * (1 - lift);
      if (move) gait = (gait + dt * min(4.8, speed / (0.81 * scale * move))) % 1;
      const sample = max(0, state.attack || 0);
      attack = previous !== sample ? sample : max(0, attack - dt);
      previous = sample;
      const wind = state.swing ? 0.9 : min(1, state.wind || 0);
      const hit = state.swing ? 0 : min(1, attack / 0.2) ** 2;
      const brace = state.guard > 0 || state.ready > 0;
      const hurt = min(1, (state.hurt || 0) * 4);
      mesh.material.emissive.setRGB(hurt * 0.75 + wind * 0.17, hurt * 0.13, brace ? 0.5 : 0);
      const phase = gait * 2 * PI;
      const idle = still ? 0 : sin(t * 2.69);
      const turn = still ? 0 : sin(t * 1.71) * max(0, cos(t * 0.94)) * (1 - move);
      const reach = hit * (reduced ? 0.065 : 0.124);
      root.position.z = reach - wind * 0.069;
      const rest =
        0.613 -
        (down ? 0.17 : brace ? 0.084 : wind * 0.055) +
        (still ? 0 : 0.018 * move * cos(phase * 2) + idle * 0.009);
      // A hard forward lunge shortens the reach to the planted rear boot.
      const extension = 0.2025 * move + Math.abs(root.position.z);
      root.position.y = min(rest, ankle + Math.sqrt(legLength ** 2 - extension ** 2));
      torso.position.z = 0;
      torso.rotation.set(
        (down ? 0.45 : brace ? 0.2 : hit * 0.26 - wind * 0.12) + 0.15 * lift - 0.09 * hurt,
        0.119 * move * sin(phase) - working * 0.26 * hit,
        still ? 0 : 0.036 * move * sin(phase)
      );
      head.rotation.set((down ? 0.47 : brace ? 0.23 : idle * 0.057) - 0.14 * lift, 0.337 * turn, -turn * 0.101);
      const blink = down ? 0.073 : still ? 1 : 1 - 0.91 * max(0, 1 - Math.abs((t % 4.77) - 1.4) * 8);
      for (const eye of eyes) eye.scale.y = blink;
      for (const { bone, s } of feelers) bone.rotation.y = s * (brace ? 0.68 : still ? 0 : 0.097 * sin(t * 4 + s));
      const order = !still && signal(state, dt);
      if (order) partnerSignal(state.command, order, torso, head, feelers);
      for (const { bone, s, j } of wings) {
        const flap = still ? 0 : sin(t * 18.5 + j * 0.38);
        bone.rotation.set(
          0.72 - 0.45 * lift,
          s * (0.63 - 0.55 * lift),
          s * (0.18 + 0.15 * j + lift * (0.13 + 0.55 * flap))
        );
      }
      if (mounted) {
        mounted.tip.rotation.x = -0.11 - hit * 0.27;
        if (!still && mounted.wheel) mounted.wheel.rotation.z -= dt * (1.6 + wind * 7 + hit * 23);
        if (!still && tool === 'drill') mounted.tip.rotation.y += dt * (0.72 + wind * 8 + hit * 18);
      }
      for (const { upper, fore, s } of arms) {
        const swing = s * move * 0.37 * sin(phase) + idle * 0.043;
        const work = s === working || S.scythes;
        upper.rotation.set(
          down ? -0.96 : brace ? -0.62 : swing + lift * 0.26 + (work ? 0.39 * wind - 0.85 * hit : 0.29 * hit),
          0,
          s * (0.069 + 0.12 * wind + (down ? 0.31 : 0))
        );
        const flex = work ? 0.58 * wind + 0.32 * hit : 0.17 * move;
        fore.rotation.x = S.scythes ? hit * 0.45 - wind * 0.31 : down || brace ? -0.85 : -0.195 - flex;
      }
      // Walk each sole back through stance at travel speed. Fold the two
      // pistons toward the target and undo both rotations at the boot.
      for (const { s, thigh, shin, foot } of legs) {
        const step = (gait + (s > 0 ? 0.5 : 0)) % 1,
          stride = step * 2;
        const swing = max(0, stride - 1);
        const z =
          (0.5 - min(1, stride) + swing * swing * (3 - 2 * swing)) * 0.405 * move - root.position.z - lift * 0.135;
        const drop = root.position.y - ankle - 0.142 * move * sin(PI * swing) - 0.102 * lift;
        const d = min(legLength, Math.hypot(drop, z)),
          sign = S.digi ? -1 : 1;
        thigh.rotation.x =
          Math.atan2(-z, drop) -
          sign * Math.acos(min(1, (d * d + thighLength ** 2 - shinLength ** 2) / (2 * thighLength * d)));
        shin.rotation.x =
          sign * Math.acos(min(1, (d * d - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength)));
        foot.rotation.x = -thigh.rotation.x - shin.rotation.x + lift * 0.44;
      }
    },
  };
}
