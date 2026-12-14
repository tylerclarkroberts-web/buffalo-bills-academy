// The server owns the interaction and the time of the catch. Small prey
// and hatchlings have no target, collision, inventory or independent clock.
import * as T from 'three';
import { surface, waterLevel, height } from '../../../server/valley/land.js';
import { Facets } from './facets.js';

const { sin, cos, min, max, PI } = Math;
const V = T.Vector3;
const sides = [-1, 1];
const clamp = (t) => min(1, max(0, t));
const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Broad overlapping shields, close-set dorsal eyes and hinged paddles,
// in the colours of the adult Bothriolepis in the gorge.
function fry() {
  const f = new Facets(),
    root = f.joint(0, 0, 0);
  const navy = 0x102e41,
    jade = 0x3fbfa7,
    sand = 0xffc951;
  f.oval(0, -0.028, 0.081, 0.157, 0.073, 0.302, 0xffe5ad);
  f.oval(0, 0.014, 0.03, 0.18, 0.132, 0.269, 0x10546a, 10, 6);
  for (let j = 0; j < 3; j++) {
    f.oval(0, 0.056, 0.135 - 0.105 * j, 0.17 - 0.009 * j, 0.093, 0.109, j === 1 ? navy : jade, 9, 5);
    f.oval(0, 0.145, 0.135 - 0.105 * j, 0.034, 0.008, 0.042, sand, 6, 3);
  }
  f.oval(0, 0.004, 0.276, 0.153, 0.1, 0.164, 0x168083, 10, 5);
  f.oval(0, 0.012, 0.393, 0.112, 0.034, 0.058, sand);
  const paddles = sides.map((s) => {
    f.bind(root);
    f.oval(s * 0.064, 0.087, 0.29, 0.038, 0.031, 0.043, sand);
    f.oval(s * 0.065, 0.099, 0.303, 0.027, 0.025, 0.03, navy);
    const fin = f.joint(s * 0.125, 0, 0.154, root);
    f.rod([s * 0.125, 0, 0.154], [s * 0.333, -0.061, 0.025], 0.055, 0.033, sand);
    f.rod([s * 0.333, -0.061, 0.025], [s * 0.452, -0.048, -0.195], 0.037, 0.006, jade);
    return fin;
  });
  const tail = f.joint(0, 0, -0.14, root);
  f.rod([0, 0, -0.118], [0, 0.005, -0.436], 0.104, 0.045, jade, 8);
  f.tri(new V(0, 0.06, -0.173), new V(0, 0.191, -0.236), new V(0, 0.039, -0.336), sand);
  const fluke = f.joint(0, 0, -0.41, tail);
  f.rod([0, 0, -0.385], [0, 0.042, -0.578], 0.048, 0.016, navy);
  for (const s of sides) {
    const tip = new V(0, 0.14 * s + 0.04, -0.685);
    f.tri(new V(0, 0, -0.41), new V(0, 0.042, -0.578), tip, 0xee832e);
    f.tri(new V(0, 0.042, -0.578), new V(0, 0.01, -0.657), tip, sand);
  }
  const mesh = f.rig();
  mesh.name = 'Armored fry';
  return {
    mesh,
    pose(t) {
      tail.rotation.y = 0.46 * sin(t);
      fluke.rotation.y = 0.61 * sin(t - 0.84);
      paddles[0].rotation.y = -(paddles[1].rotation.y = 0.43 * sin(0.5 * t));
    },
  };
}

function jewel() {
  const f = new Facets(),
    root = f.joint(0, 0, 0);
  const wings = [],
    legs = [];
  const ink = 0x27203c,
    gold = 0xffc14f;
  f.oval(0, 0, -0.11, 0.157, 0.129, 0.225, 0x653aa5);
  f.oval(0, 0.018, 0.077, 0.165, 0.146, 0.123, 0x1ac7ad);
  f.oval(0, 0.014, 0.207, 0.119, 0.102, 0.102, ink);
  for (const s of sides) {
    f.bind(root);
    f.oval(s * 0.079, 0.042, 0.257, 0.046, 0.047, 0.052, gold);
    f.rod([s * 0.054, 0.09, 0.229], [s * 0.166, 0.16, 0.39], 0.014, 0.004, ink, 4);
    for (let i = 0; i < 3; i++) {
      const z = 0.12 - i * 0.109;
      legs.push(f.joint(s * 0.094, 0, z, root));
      const knee = [s * 0.234, 0.011, 1.38 * z];
      f.rod([s * 0.094, 0, z], knee, 0.021, 0.012, ink, 4);
      f.rod(knee, [s * 0.29, -0.165, 1.95 * z], 0.014, 0.008, gold, 4);
    }
    wings.push(f.joint(s * 0.012, 0.137, 0.056, root));
    f.oval(s * 0.084, 0.104, -0.122, 0.086, 0.062, 0.202, 0x198eae, 8, 5, 0.029);
    f.oval(s * 0.091, 0.158, -0.114, 0.041, 0.012, 0.132, 0x68f1c8, 6, 4, 0.02);
    f.tri(new V(s * 0.047, 0.118, 0.064), new V(s * 0.146, 0.116, -0.09), new V(s * 0.16, 0.061, -0.376), 0xb6ddff);
  }
  const mesh = f.rig();
  mesh.name = 'Jewel skitterer';
  return {
    mesh,
    pose(t) {
      for (let i = 0; i < 6; i++) legs[i].rotation.y = (i % 2 ? 0.38 : -0.38) * sin(t);
      wings[0].rotation.z = -(wings[1].rotation.z = -0.58 - 0.5 * sin(t * 1.47));
    },
  };
}

// One rig for the whole clutch. A nymph and its shell share an origin
// but move independently as each one wriggles out of the leaf litter.
function clutch() {
  const f = new Facets(),
    root = f.joint(0, 0, 0);
  const brood = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      r = 0.156 * Math.sqrt(i);
    const dx = r * sin(a),
      dz = r * cos(a);
    const shell = f.joint(dx, 0, dz, root);
    f.oval(dx, 0.153, dz, 0.12, 0.174, 0.12, i % 2 ? 0xffecbe : 0xf4ffdb, 8, 6);
    f.oval(dx, 0.315, dz, 0.051, 0.017, 0.047, 0xe1ae5e, 6, 3);
    for (let j = 0; j < 4; j++) {
      const t = a + j * 1.61;
      f.oval(dx + 0.106 * cos(t), 0.207 + 0.032 * sin(t * 4), dz + 0.106 * sin(t), 0.019, 0.022, 0.019, 0x97613a, 4, 3);
    }
    const nymph = f.joint(dx, 0, dz, root);
    f.oval(dx, 0.064, dz - 0.032, 0.09, 0.068, 0.128, 0x297761, 6, 4);
    f.oval(dx, 0.117, dz - 0.052, 0.065, 0.024, 0.075, 0xe4da67, 6, 3);
    f.oval(dx, 0.068, dz + 0.09, 0.08, 0.062, 0.069, 0x30344a, 6, 4);
    for (const s of sides) {
      f.rod([dx + s * 0.03, 0.106, dz + 0.13], [dx + s * 0.097, 0.16, dz + 0.21], 0.011, 0.002, 0x373037, 3);
      for (let j = -1; j <= 1; j++)
        f.rod([dx, 0.08, dz + j * 0.058], [dx + s * 0.147, 0, dz + j * 0.099], 0.017, 0.006, 0x582f2e, 3);
    }
    brood.push({ dx, dz, a, shell, nymph });
  }
  const mesh = f.rig();
  mesh.name = 'Leaf litter brood';
  return {
    mesh,
    pose({ kind, x, z, progress: p }, sea, reduced) {
      const floor = surface(x, z, sea);
      mesh.position.set(x, floor, z);
      for (let i = 0; i < brood.length; i++) {
        const { dx, dz, a, shell, nymph } = brood[i];
        const laid = kind === 'lay' ? smooth(p, i * 0.125, i * 0.125 + 0.21) : 1;
        const out = kind === 'lay' ? 0 : clamp((p - 0.66 - 0.023 * i) / (0.34 - 0.023 * i));
        const release = smooth(out, 0, 0.22),
          gone = smooth(out, 0.7, 1);
        const y = surface(x + dx, z + dz, sea) - floor;
        shell.position.y = y;
        shell.scale.setScalar(max(0.001, laid * (1 - 0.32 * release) * (1 - gone)));
        shell.rotation.z = reduced ? 0 : sin(out * 31) * (1 - release) * 0.29 + release * 0.58;
        const run = reduced ? 0 : 1.72 * out * out;
        const angle = a + (reduced ? 0 : 0.13 * sin(19 * out));
        const u = dx + sin(angle) * run,
          v = dz + cos(angle) * run;
        nymph.position.set(
          u,
          surface(x + u, z + v, sea) -
            floor +
            (reduced ? 0 : 0.22 * sin(PI * smooth(out, 0, 0.34)) + 0.025 * Math.abs(sin(out * 53))),
          v
        );
        nymph.rotation.y = angle;
        nymph.scale.setScalar(max(0.001, release * (1 - gone)));
      }
    },
  };
}

// Small surface break as a fry leaves the water. The expanding ring and
// individual droplets share a draw, and run only for the airborne beat.
function splash() {
  const f = new Facets(),
    ring = f.joint(0, 0, 0);
  const drops = [];
  const edge = (a, r) => new V(r * sin(a), 0, r * cos(a));
  for (let i = 0; i < 24; i++) {
    f.bind(ring);
    const a = (PI * i) / 12,
      b = a + PI / 12;
    f.tri(edge(a, 0.96), edge(a, 1), edge(b, 0.96), 0xbffaff);
    f.tri(edge(b, 0.96), edge(a, 1), edge(b, 1), 0xbffaff);
    if (i % 2 === 0) {
      drops.push(f.joint(0, 0, 0, ring));
      f.oval(0, 0, 0, 0.026, 0.061, 0.026, 0xe4fffa, 4, 3);
    }
  }
  const mesh = f.rig();
  mesh.name = 'Fry splash';
  mesh.material.transparent = true;
  mesh.material.depthWrite = false;
  mesh.renderOrder = 3;
  return {
    mesh,
    pose(x, y, z, p) {
      mesh.position.set(x, y + 0.02, z);
      const radius = 0.21 + p * 0.97;
      ring.scale.set(radius, 1, radius);
      mesh.material.opacity = 0.84 * (1 - p);
      for (let i = 0; i < drops.length; i++) {
        const a = i * 2.4;
        const d = (p * (0.51 + 0.22 * sin(i))) / radius;
        const h = 3.1 * p * (0.81 + 0.18 * sin(i * 4) - p);
        drops[i].position.set(d * cos(a), h, d * sin(a));
        drops[i].scale.setScalar(h > 0 ? 1 : 0.001);
      }
    },
  };
}

// One reusable rig per simultaneous sighting. Hidden meshes remain in the
// scene so disposeTree releases their buffers and skeletons on departure.
export function wildMeals(scene) {
  const mouth = new V();
  const pools = new Map();
  function take(build) {
    let pool = pools.get(build);
    if (!pool) {
      pool = { count: 0, rigs: [] };
      pools.set(build, pool);
    }
    const i = pool.count++;
    if (!pool.rigs[i]) {
      const rig = build();
      rig.mesh.receiveShadow = true;
      scene.add(rig.mesh);
      pool.rigs.push(rig);
    }
    const rig = pool.rigs[i];
    rig.mesh.visible = true;
    return rig;
  }
  return {
    begin() {
      for (const pool of pools.values()) pool.count = 0;
    },
    draw(w, figure, sea, reduced) {
      const event = w.interaction;
      if (!event) return;
      const { kind, progress: p, x, z } = event;
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(p)) return;
      if (kind === 'eggs' || kind === 'lay') {
        take(clutch).pose(event, sea, reduced);
        return;
      }
      const fish = kind === 'fish';
      if ((!fish && kind !== 'prey') || !figure || p >= 0.95) return;
      const rig = take(fish ? fry : jewel);
      const { mesh } = rig;
      const grab = fish ? 0.55 : 0.46;
      const contact = smooth(p, grab - 0.105, grab);
      const gulp = smooth(p, grab + 0.18, 0.95);
      const swim = reduced ? 0 : min(p, grab - 0.105);
      const angle = (swim * 2 * PI) / (grab - 0.105);
      const level = waterLevel(x, z, sea);
      // Contract the last loop against a shoal so the fry breaks the
      // surface at the shared spot, even when the tide is falling.
      const radius = fish ? min(0.62, max(0, level - height(x, z) - 0.09)) : 0.41;
      let px = x + radius * sin(angle),
        pz = z + radius * (1 - cos(angle)) * 0.47;
      if (fish) {
        for (let i = 0; i < 3 && height(px, pz) > level - 0.095; i++) {
          px = (x + px) * 0.5;
          pz = (z + pz) * 0.5;
        }
      }
      const y = fish
        ? max(height(px, pz) + 0.09, level - 0.16 + 0.06 * sin(2 * angle))
        : surface(px, pz, sea) + 0.18 + 0.058 * (1 - cos(3 * angle));
      mesh.position.set(px, y, pz);
      figure.mouth(mouth);
      mesh.position.lerp(mouth, contact);
      const turn = figure.mesh.rotation.y + PI / 2;
      const heading = PI / 2 - angle;
      const twist = Math.atan2(sin(turn - heading), cos(turn - heading));
      const struggle = reduced ? 0 : sin((p - grab) * 77) * contact * (1 - gulp);
      mesh.rotation.set(0.17 * struggle, heading + twist * contact, 0.38 * struggle, 'YXZ');
      if (!reduced && fish) {
        mesh.position.y += 2.08 * contact * (1 - contact);
        mesh.rotation.x -= 0.7 * sin(2 * PI * contact);
        if (p > 0.455 && p < 0.61) take(splash).pose(px, level, pz, (p - 0.455) / 0.155);
      }
      const scale = smooth(p, 0, 0.073) * (1 - gulp);
      mesh.scale.setScalar(max(0.001, scale));
      rig.pose(reduced ? 0 : p * (fish ? 97 : 116));
    },
    end() {
      for (const { rigs, count } of pools.values()) {
        for (let i = count; i < rigs.length; i++) rigs[i].mesh.visible = false;
      }
    },
  };
}
