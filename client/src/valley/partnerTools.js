// Stage II's left-hand mining attachment. All coordinates are bind-space metres.
// The arm and head of the tool move separately, without any extra draw calls.
import { STAGE_TWO_MOUNT, STAGE_TWO_TOOL } from '../barn/stageTwoArt.js';

const steel = 0xc5d2d9,
  graphite = 0x313545,
  bronze = 0xc18239;
const sides = [-1, 1];
const { cos, sin, PI } = Math;

function hinge(f, p, r, shell) {
  const [x, y, z] = p;
  f.oval(x, y, z, r, r, r, graphite, 8, 4);
  for (const s of sides) {
    f.rod([x, y, z + s * r * 0.35], [x, y, z + s * r * 0.89], r * 0.95, r * 0.75, shell, 8);
    f.rod([x, y, z + s * r * 0.84], [x, y, z + s * r * 1.04], r * 0.48, r * 0.38, steel, 6);
  }
}

export function attachment(f, parent, [x, y, z], tool, accent) {
  const tip = f.joint(x, y, z, parent);
  const p = (u, v, w = 0) => [x + u, y - v, z + w];
  const axle = (from, to, a, b, color) => f.rod(p(0, from), p(0, to), a, b, color, 8);
  axle(-0.01, 0.07, 0.054, 0.044, graphite);
  axle(0.02, 0.045, 0.061, 0.061, bronze);
  if (tool === 'saw' || tool === 'core') {
    axle(0.05, 0.15, 0.042, 0.032, steel);
    const hub = p(0, 0.16);
    const wheel = f.joint(...hub, tip);
    const saw = tool === 'saw',
      r = saw ? 0.157 : 0.14;
    f.rod(p(0, 0.16, -0.035), p(0, 0.16, 0.035), r, r, steel, 16);
    for (const s of sides) {
      f.rod(p(0, 0.16, s * 0.036), p(0, 0.16, s * 0.047), r * 0.77, r * 0.72, graphite, 16);
      f.rod(p(0, 0.16, s * 0.048), p(0, 0.16, s * 0.065), r * 0.4, r * 0.38, steel, 8);
      f.rod(p(0, 0.16, s * 0.066), p(0, 0.16, s * 0.074), r * 0.19, r * 0.19, bronze, 6);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      if (saw)
        f.rod(
          p(0.14 * cos(a), 0.16 + 0.14 * sin(a)),
          p(0.19 * cos(a + 0.14), 0.16 + 0.19 * sin(a + 0.14)),
          0.034,
          0,
          steel,
          4
        );
      else
        f.rod(
          p(0.092 * cos(a), 0.16 + 0.092 * sin(a), -0.046),
          p(0.092 * cos(a), 0.16 + 0.092 * sin(a), 0.046),
          0.017,
          0.017,
          steel,
          5
        );
    }
    return { tip, wheel };
  }
  if (tool === 'pick' || tool === 'lamp-pick') {
    axle(0.04, 0.2, 0.034, 0.031, steel);
    f.box(x, y - 0.183, z, 0.104, 0.083, 0.088, bronze);
    for (const s of sides) {
      const bend = p(s * 0.119, 0.199);
      f.rod(p(0, 0.18), bend, 0.06, 0.04, s > 0 ? steel : graphite, 6);
      f.rod(bend, p(s * (s > 0 ? 0.26 : 0.18), s > 0 ? 0.27 : 0.215), 0.04, 0, steel, 6);
    }
    if (tool === 'lamp-pick') {
      f.oval(...p(-0.075, 0.165), 0.074, 0.071, 0.07, accent);
      f.oval(...p(-0.075, 0.165, 0.053), 0.046, 0.048, 0.035, 0xfff6bd);
    }
  } else if (tool === 'grabber') {
    axle(0.04, 0.13, 0.04, 0.052, steel);
    hinge(f, p(0, 0.126), 0.065, bronze);
    for (const s of sides) {
      f.rod(p(0, 0.13), p(s * 0.103, 0.224), 0.051, 0.039, steel, 6);
      f.rod(p(s * 0.103, 0.224), p(s * 0.049, 0.36), 0.045, 0.003, graphite);
    }
  } else if (tool === 'shovel') {
    axle(0.045, 0.185, 0.033, 0.034, bronze);
    f.rod(p(0, 0.154), p(0, 0.33), 0.071, 0.13, steel, 6);
    f.rod(p(0, 0.33), p(0, 0.395), 0.13, 0.026, graphite, 6);
    f.rod(p(0, 0.18, 0.047), p(0, 0.333, 0.1), 0.034, 0.014, bronze);
  } else if (tool === 'sledge') {
    axle(0.04, 0.23, 0.035, 0.039, steel);
    f.box(x, y - 0.216, z, 0.32, 0.145, 0.157, graphite);
    for (const s of sides) f.box(x + s * 0.151, y - 0.216, z, 0.057, 0.168, 0.176, steel);
    f.box(x, y - 0.216, z, 0.087, 0.155, 0.167, bronze);
  } else if (tool === 'jackhammer') {
    axle(0.04, 0.19, 0.081, 0.073, steel);
    axle(0.07, 0.16, 0.087, 0.084, graphite);
    axle(0.18, 0.21, 0.078, 0.069, bronze);
    axle(0.21, 0.31, 0.036, 0.035, steel);
    axle(0.31, 0.39, 0.048, 0, graphite);
  } else {
    const drill = tool === 'drill';
    axle(0.06, 0.385, drill ? 0.092 : 0.056, 0, graphite);
    if (drill)
      for (let i = 0; i < 4; i++)
        axle(0.07 + i * 0.06, 0.106 + i * 0.06, 0.104 - 0.017 * i, 0.082 - 0.017 * i, i % 2 ? bronze : steel);
    else axle(0.069, 0.14, 0.06, 0.047, steel);
  }
  return { tip };
}

export function workingArm(f, id, p, arms) {
  const { root, head, y, w, h, hy, hd, main, light, dusk, accent } = p;
  const mount = STAGE_TWO_MOUNT[id],
    tool = STAGE_TWO_TOOL[id];
  let parent,
    wrist,
    tilt = 0;
  if (mount === 'arm') {
    const lifted = [
      'pachyrhynchus',
      'deroplatys',
      'empusa',
      'lethocerus',
      'peruphasma',
      'onymacris',
      'gyrinus',
      'notonecta',
      'platymeris',
      'mantispa',
    ].includes(id);
    for (const s of sides) {
      const machine = s < 0;
      const a = [s * w * 0.78, y + h * 0.44, 0.06];
      const b = [s * (w + 0.22), a[1] + (lifted ? 0.11 : -0.12), 0.14];
      const c = [s * (w + 0.29), b[1] + (lifted ? 0.24 : -0.15), 0.29];
      const shoulder = f.joint(...a, root);
      hinge(f, a, 0.105, dusk);
      if (f.models) f.limb('Femur', a, b, 0.1, [dusk, main, light]);
      else f.rod(a, b, 0.093, 0.076, main, 7);
      f.rod([a[0], a[1], a[2] + 0.07], [b[0], b[1], b[2] + 0.055], 0.029, 0.026, light, 6);
      const elbow = f.joint(...b, shoulder);
      hinge(f, b, 0.089, main);
      f.rod(b, c, 0.062, 0.038, machine ? steel : dusk, 7);
      if (machine) {
        f.rod([b[0] - 0.061, b[1], b[2]], [c[0] - 0.04, c[1], c[2]], 0.033, 0.02, bronze, 6);
        hinge(f, c, 0.063, steel);
        wrist = c;
        parent = elbow;
        tilt = lifted ? PI - 0.16 : -0.12;
      } else {
        const blade = ['pseudocreobotra', 'deroplatys', 'empusa', 'mantispa', 'platymeris'].includes(id);
        const fist = ['gryllotalpa', 'heteropteryx', 'pyrrhocoris', 'dryococelus'].includes(id);
        if (blade) {
          const end = [c[0] - 0.1, c[1] + 0.25, c[2] + 0.09];
          f.rod(c, end, 0.083, 0.009, light, 5);
          f.rod(c, [c[0] - 0.065, c[1] + 0.14, c[2] + 0.08], 0.059, 0, main, 5);
        } else if (fist) hinge(f, c, 0.12, main);
        else {
          f.oval(...c, 0.073, 0.072, 0.084, main, 7, 4);
          for (const edge of sides)
            f.rod(
              [c[0] + edge * 0.044, c[1], c[2]],
              [c[0] - 0.036 + edge * 0.021, c[1] + (lifted ? 0.1 : -0.1), c[2] + 0.091],
              0.035,
              0.005,
              dusk
            );
        }
      }
      arms.push({ s, shoulder, elbow, lifted });
    }
  } else if (mount === 'body') {
    const off = id === 'pseudopulex' ? -0.28 : 0;
    const base = [off * 0.53, hy, -0.025];
    parent = f.joint(...base, head);
    wrist = [off, hy + p.hh + 0.084, 0];
    f.rod(base, wrist, 0.085, 0.069, main, 7);
    hinge(f, wrist, 0.069, steel);
    tilt = PI + (off ? -0.49 : 0);
  } else {
    // A hooked, segmented tail. The worms trail theirs along the ground.
    const high = id === 'pulmonoscorpius' || id === 'chimerarachne';
    const start = [0, y - h * 0.55, -p.d * 0.54];
    const bend = [0.47, high ? y + 0.08 : 0.254, -0.37];
    const crest = [0.55, high ? hy + 0.22 : 0.13, -0.16];
    wrist = high ? [0.3, hy + 0.42, 0.12 - hd] : [0.72, 0.19, 0.13];
    parent = f.joint(...start, root);
    for (const [a, b] of [
      [start, bend],
      [bend, crest],
      [crest, wrist],
    ]) {
      f.rod(a, b, 0.097, 0.087, dusk, 8);
      for (const u of [0.26, 0.68, 1]) {
        const q = a.map((v, i) => v + (b[i] - v) * u);
        f.oval(...q, 0.119, 0.116, 0.115, main, 7, 4);
        f.oval(q[0], q[1], q[2] + 0.094, 0.048, 0.048, 0.043, accent, 6, 3);
      }
    }
    tilt = high ? -0.87 : 1.98;
  }
  const { tip, wheel } = attachment(f, parent, wrist, tool, accent);
  tip.name = 'mining-' + tool;
  return function drive(t, dt, still, wind, hit, brace) {
    const sign = tilt > 1 ? -1 : 1;
    tip.rotation.z = tilt + sign * (brace * 0.16 - hit * 0.25);
    tip.rotation.x = sign * (-0.21 + wind * 0.31 - hit * 0.72 - brace * 0.28);
    if (wheel && !still) wheel.rotation.z -= dt * (1.3 + wind * 9 + hit * 19);
    if (mount === 'tail') parent.rotation.y = still ? 0 : 0.12 * sin(t * 2.4) - wind * 0.19 + hit * 0.37;
  };
}
