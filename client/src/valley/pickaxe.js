import * as T from 'three';
import { pickSections } from '../mines/pickProfile.js';

const { max, min } = Math;
const [tipX, tipY] = pickSections[0];
const x = -0.365, y = 0.825, z = 0.18;
const scale = 1.52;
const wood = 0xa86a36, hide = 0x543122, steel = 0xa9b6ba, iron = 0x354052, brass = 0xffb12e;

// Use the same diamond-section blade as Shaft 7, with thicker edges to
// read from the chase camera. Bind the whole tool into the miner's draw.
function tool(f, tint) {
  const rod = (a, b, r, end, color) => f.rod([x, y + a, z], [x, y + b, z], r, end, color, 8);
  rod(-0.23, 1.05, 0.064, 0.047, wood);
  rod(-0.21, 0.2, 0.074, 0.067, hide);
  rod(-0.268, -0.21, 0.066, 0.081, wood);
  for (const h of [-0.22, 0.19, 0.73]) rod(h, h + 0.031, 0.074, 0.074, brass);
  f.box(x, y + 0.93, z, 0.17, 0.194, 0.158, iron);
  let prev;
  for (const [u, v, height, depth] of pickSections) {
    const px = x + u * scale, py = y + v * scale;
    const h = height * 2.17, d = depth * 1.94;
    const ring = [
      new T.Vector3(px, py + h, z), new T.Vector3(px, py, z + d),
      new T.Vector3(px, py - h, z), new T.Vector3(px, py, z - d),
    ];
    if (prev) {
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4, top = !j || j === 3;
        const color = tint ? top ? tint.plate : tint.shell : top ? 0xe2f3fb : steel;
        f.tri(prev[j], prev[k], ring[k], color);
        f.tri(prev[j], ring[k], ring[j], color);
      }
    }
    prev = ring;
  }
  if (!tint) return;
  const vein = new T.Color(tint.vein).multiplyScalar(2.8);
  for (let i = 0; i < 6; i++) {
    const low = 0.085 + i * 0.137;
    rod(low, low + 0.15, 0.088, 0.066, tint.plate);
    rod(low, low + 0.028, 0.091, 0.084, vein);
  }
  for (const [u, v, h] of pickSections.slice(1, -1)) {
    const px = x + u * scale, py = y + v * scale - h * 2.17;
    f.rod([px, py + 0.043, z], [px - 0.035, py - 0.124 + 0.17 * Math.abs(u), z], 0.048, 0, 0xffe0af);
  }
  f.oval(x, y + 0.93, z, 0.183, 0.161, 0.134, tint.shell);
  f.oval(x, y + 0.93, z - 0.115, 0.116, 0.094, 0.042, new T.Color(tint.eye).multiplyScalar(2.9));
  f.oval(x, y + 0.93, z - 0.155, 0.026, 0.077, 0.017, 0x14091a, 6, 4);
  f.oval(x + 0.036, y + 0.96, z - 0.161, 0.02, 0.02, 0.01, 0xffffff, 5, 3);
}

// A squat, ribbed version of the cart's green carboy clips onto the bedroll.
function jug(f) {
  const glass = new T.Color(0xc5ff21).multiplyScalar(2.3);
  const band = (h, r, color) => f.rod([0, h, -0.59], [0, h + 0.065, -0.59], r, r, color, 10);
  f.oval(0, 1.1, -0.59, 0.244, 0.302, 0.214, glass, 10, 7);
  band(0.822, 0.19, iron);
  band(1.252, 0.211, iron);
  band(1.36, 0.116, brass);
  for (const s of [-1, 1])
    f.rod([s * 0.11, 0.873, -0.735], [s * 0.14, 1.29, -0.77], 0.023, 0.026, iron);
  f.box(0, 1.097, -0.809, 0.217, 0.071, 0.026, brass, -0.57);
}

export function miningGear(f, { root, torso, pack, neck, limbs }, chimera) {
  const [{ arm, elbow }, off] = limbs;
  const grip = f.joint(x, y, z, elbow);
  tool(f, chimera?.tint);
  const cargo = f.joint(0, 1.12, -0.59, pack);
  jug(f);
  let last = 0, vein, working = 0;
  const tip = new T.Vector3();
  return {
    hide() {
      cargo.scale.setScalar(0.0001);
      grip.scale.setScalar(0.0001);
    },
    pose(state, dt, reduced, swim, lead, grade) {
      const cut = state.mining?.paused || state.mining?.bug ? null : state.mining;
      cargo.scale.setScalar(state.hauling && state.partner?.hp !== 0 ? 1 : 0.0001);
      grip.scale.setScalar(swim || state.gesture || state.dodge > 0 ? 0.0001 : 1);
      // Count strokes from acknowledged progress, with at most one packet
      // of interpolation. Joining a miner mid-cut never replays old blows.
      const beats = cut && max(1, Math.round(cut.seconds / (chimera ? 0.64 : 0.89)));
      const sample = cut ? beats * min(1, cut.progress + lead / cut.seconds) : last;
      // A packet arriving a little late must not play a strike twice.
      const clock = cut && vein === cut.id && last - sample < 0.5 ? max(last, sample) : sample;
      const contact = cut && vein === cut.id && clock > last && clock - last < 1 &&
        Math.floor(clock + 0.31) !== Math.floor(last + 0.31);
      last = clock;
      vein = cut?.id;
      working = reduced || swim ? Number(!!cut) : T.MathUtils.damp(working, cut ? 1 : 0, cut ? 20 : 13, dt);
      const phase = clock % 1;
      const cock = T.MathUtils.smoothstep(phase, 0, 0.48);
      const bite = T.MathUtils.smoothstep(phase, 0.48, 0.69);
      const release = T.MathUtils.smoothstep(phase, 0.76, 1);
      const raised = reduced ? 0 : cock - bite;
      const dug = reduced ? 0.75 : bite - release;
      const yaw = reduced ? 0 : -0.22 * raised + 0.24 * dug;
      // The rear foot takes the windup. Tip the shoulder into the cut, then
      // let the free arm swing back as the wrist turns the steel point down.
      if (working > 0.001) {
        const brace = working * (0.22 - 0.13 * raised + 0.26 * dug);
        root.position.y -= 0.065 * brace;
        torso.rotation.x += brace;
        torso.rotation.y += working * yaw;
        neck.rotation.x += working * 0.32 - brace * 0.73;
        neck.rotation.y -= working * yaw;
        arm.rotation.x += working * (-1.07 - raised * 1.28 - dug * 0.35 - arm.rotation.x);
        arm.rotation.z += working * (-0.19 - 0.18 * raised - arm.rotation.z);
        elbow.rotation.x += working * (-0.13 - raised * 0.31 + dug * 0.22 - elbow.rotation.x);
        off.arm.rotation.z += working * (0.46 + 0.27 * raised);
        off.arm.rotation.x += working * (0.12 - 0.96 * raised + 0.38 * dug);
        off.elbow.rotation.x -= working * (0.58 - 0.29 * dug);
        for (const leg of limbs) {
          leg.hip.rotation.x -= brace * 0.51;
          leg.knee.rotation.x += brace * 1.02;
          leg.ankle.rotation.x -= brace * 0.51;
        }
      }
      // Counter-rotate the forearm so the haft can roll in the glove without
      // orbiting through the torso during a run or a hard downswing.
      const wrist = 0.59 - working * (0.11 + 1.41 * raised - (0.72 - grade) * dug);
      grip.rotation.set(wrist - torso.rotation.x - arm.rotation.x - elbow.rotation.x,
        0.48 + 1.04 * working, 0.63 - 0.66 * working, 'XZY');
      if (contact) return grip.localToWorld(tip.set(tipX * scale, tipY * scale, 0));
    },
  };
}
