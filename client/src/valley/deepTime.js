import * as T from 'three';
import { Facets, randomStream } from './facets.js';
import { height } from '../../../server/valley/land.js';
import { nearestPass, traces } from '../../../server/valley/traces.js';

const { sin, cos, PI, abs } = Math;
const bone = 0xdbc394,
  gold = 0xffb744,
  mud = 0x513526,
  shale = 0x635557;
const sides = [-1, 1];

// The trackway crosses Boot Marsh. Grass was flattened on impact.
const steps = [
  [-5, -18],
  [0, -1],
  [1.5, 16],
];
export function trampled(x, z) {
  const dx = x - traces[0].x,
    dz = z - traces[0].z;
  return abs(dx) < 12 && abs(dz) < 30 && steps.some(([u, v]) => (dx - u) ** 2 + (dz - v + 3) ** 2 * 0.68 < 34);
}

function landmark(site) {
  const f = new Facets(),
    rng = randomStream(1951 + site.area);
  const floor = height(site.x, site.z);
  const ground = (x, z) => height(site.x + x, site.z + z) - floor;
  const rock = (x, z, r, color) => f.oval(x, ground(x, z) + r * 0.12, z, r, r * 0.45, r * 0.83, color, 7, 4, 0.09 * r);
  const slab = (x, z, r) => rock(x, z, r, shale);
  function print(x, z) {
    // One side of a three-toed print, from heel to claw. Mirror it, then
    // sample the slope under each ring so the splayed toes follow the mud.
    const half = [
      [0, 2.6],
      [1.1, 2.4],
      [2, 1.6],
      [2.3, 0.35],
      [2.85, -1.3],
      [4.85, -4.4],
      [5.1, -5.8],
      [4.02, -5.4],
      [1.38, -2.35],
      [1.07, -5.2],
      [0.67, -7.95],
      [0, -9.6],
    ];
    const ridge = half.concat(
      half
        .slice(1, -1)
        .reverse()
        .map(([u, v]) => [-u, v])
    );
    const path = [];
    for (let i = 0; i < ridge.length; i++) {
      const [u, v] = ridge[i],
        [a, b] = ridge[(i + 1) % ridge.length];
      const cuts = Math.ceil(Math.hypot(a - u, b - v) / 0.68);
      for (let j = 0; j < cuts; j++) path.push([u + ((a - u) * j) / cuts, v + ((b - v) * j) / cuts]);
    }
    let prev;
    for (let i = 0; i <= 13; i++) {
      const r = i < 11 ? i * 0.093 : [0.99, 1.04, 1.13][i - 11];
      const hue = i <= 9 ? 0x49372b : [0x281b19, mud, 0xae7751, 0x7e5036][i - 10];
      const row = path.map(([u, v]) => {
        const a = x + u * r,
          b = z + v * r;
        const y = i <= 10 ? 0.087 : i === 13 ? -0.065 : 0.16 + rng() * 0.16;
        return new T.Vector3(a, ground(a, b) + y, b);
      });
      if (prev)
        for (let j = 0; j < path.length; j++) {
          const k = (j + 1) % path.length;
          if (i > 1) f.tri(prev[j], row[j], prev[k], hue, 0.88 + rng() * 0.18);
          f.tri(row[j], row[k], prev[k], hue, 0.91 + rng() * 0.14);
        }
      prev = row;
    }
    for (const [u, v] of path) if (rng() < 0.25) rock(x + u * 1.12, z + v * 1.12, 0.12 + rng() * 0.28, 0x7c5234);
  }
  switch (site.area) {
    case 0:
      for (const [x, z] of steps) print(x, z);
      // A lone heel and toe point into the gigantic track.
      for (const z of [1.52, 1.77]) rock(0.3, z, 0.14, mud);
      break;
    case 1:
      // An empty moult. The flanks curl away from the split top seam.
      for (let i = -3; i <= 3; i++)
        for (const s of sides) {
          const z = i * 0.74 - 1.5,
            r = 1.22 - i * i * 0.052,
            y = ground(s * r, z);
          const color = i % 2 ? 0x9e5027 : 0xb67232;
          f.oval(s * r, y + r * 0.63, z, r * 0.49, r * 0.85, 0.62, color, 9, 5, -0.18);
          f.rod([s * r, y + r, z], [s * r * 1.45, y + r * 1.7, z - 0.4], 0.3, 0.025, 0xf3c576);
          f.rod([s * r, y + 0.24, z], [s * (r + 1.04), y + 0.64, z + 0.22], 0.18, 0.13, bone);
          f.rod(
            [s * (r + 1.04), y + 0.64, z + 0.22],
            [s * (r + 1.86), ground(s * (r + 1.86), z + 0.5), z + 0.5],
            0.13,
            0.012,
            bone
          );
        }
      break;
    case 2:
      for (let i = 0; i < 13; i++) {
        const x = sin(i * 2.4) * Math.sqrt(i) * 1.5,
          z = cos(i * 2.4) * Math.sqrt(i) * 1.2,
          y = ground(x, z);
        slab(x, z, 1.3);
        const r = 0.58 + rng() * 0.34;
        for (let j = 0; j < 9; j++) {
          const w = (1 - (j * j) / 82) * r;
          f.oval(x, y + 0.65, z + (j - 3) * 0.15, w * 0.63, 0.13, 0.125, j === 0 ? bone : 0xc58f5f, 8, 4);
          f.oval(x, y + 0.76, z + (j - 3) * 0.15, w * 0.23, 0.08, 0.1, 0x956339, 6, 3);
        }
      }
      break;
    case 3:
      for (let i = -5; i <= 5; i++) {
        const x = i * 1.4,
          y = ground(x, -1),
          r = 3.55 - 0.074 * i * i;
        f.oval(x, y + 0.16, -1, 0.95, 0.83, 0.87, 0xb9a37e);
        for (const s of sides) {
          let a = [x, y + 0.4, -1];
          for (let j = 1; j <= 9; j++) {
            const t = (j / 9) * 2.76;
            const b = [x - 0.32 * sin(t), y + 0.4 + r * (1 - cos(t)) * 0.93, -1 + s * r * sin(t)];
            f.rod(a, b, 0.36 - 0.026 * (j - 1), 0.36 - 0.026 * j, bone, 7);
            a = b;
          }
        }
      }
      break;
    case 4:
      for (let i = 0; i < 11; i++) {
        const x = sin(i * 2.4) * (3 + i * 0.48),
          z = cos(i * 2.4) * (3 + i * 0.48),
          y = ground(x, z);
        const h = 1.6 + rng() * 4.6;
        f.rod([x, y - 1, z], [x + 0.24, y + h, z], 1.63, 1, 0x80644a, 12);
        for (let j = 0; j < 8; j++) {
          const point = [x + 0.24, y + h + j * 0.017, z];
          f.rod(
            point,
            [x + 0.24, point[1] + 0.018, z],
            1 - j * 0.114,
            1 - j * 0.114,
            j === 4 ? 0x432641 : j % 2 ? bone : 0xb37742,
            16
          );
        }
      }
      break;
    case 5:
      for (let i = 0; i < 6; i++) {
        const x = sin(i * 2.4) * 3,
          z = cos(i * 2.4) * 3 - 1,
          y = ground(x, z);
        f.oval(x, y + 0.37, z, 1.12, 1.62, 1.15, 0xc3c09c, 11, 8);
        f.oval(x, y + 1.93, z, 0.51, 0.094, 0.52, 0x3c302a, 9, 4);
        for (let k = 0; k < 10; k++) {
          const a = (k * PI) / 5;
          f.rod(
            [x + sin(a) * 0.48, y + 1.8, z + cos(a) * 0.48],
            [x + sin(a) * 0.63, y + 2 + rng() * 0.3, z + cos(a) * 0.63],
            0.18,
            0.025,
            bone
          );
        }
      }
      break;
    case 6:
      for (let i = 0; i < 21; i++) rock((rng() - 0.5) * 6, rng() * 3 - 3, 0.55 + rng(), 0xb7cec3);
      f.oval(0, 0.56, -0.87, 0.9, 0.34, 1.47, 0xd3e8d8);
      f.oval(0, 0.79, -0.87, 0.65, 0.14, 1.16, 0x69808a);
      for (let i = 0; i < 6; i++) f.box(0, 0.925, -1.65 + i * 0.29, 0.75, 0.03, 0.09, 0x435066);
      break;
    case 7:
      for (let j = 0; j < 28; j++) {
        const x = rng() * 8 - 4,
          z = rng() * 3 - 4,
          y = ground(x, z),
          h = 0.62 + 4 * rng();
        const tip = [x + 0.17 * x, y + h, z - 0.43];
        f.rod([x, y - 0.4, z], tip, 0.68, 0.45, j % 2 ? 0xa04217 : 0xd47022, 6);
        f.rod(tip, [tip[0] + 0.03 * x, tip[1] + 0.58, tip[2] - 0.1], 0.45, 0, gold, 6);
      }
      break;
  }
  for (let i = 0; i < 28; i++) rock((rng() - 0.5) * 10, (rng() - 0.5) * 8, 0.09 + 0.28 * rng(), i % 2 ? shale : bone);
  const mesh = new T.Mesh(f.geometry(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.name = 'Trace · ' + site.name;
  mesh.position.set(site.x, floor, site.z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// A distant shadow with jointed spars and a trailing membrane. Rigid spars
// lead the downstroke and the finger joints fold on the recovery stroke.
function flier() {
  const f = new Facets();
  const root = f.joint(0, 0, 0);
  const charcoal = 0x332835,
    skin = 0x6e4541;
  f.oval(0, 0, 0, 1.6, 1.6, 5.2, charcoal, 10, 6);
  f.rod([0, 0.2, 3.7], [0, 2.4, 6.8], 1.1, 0.67, charcoal);
  f.oval(0, 2.4, 7, 0.92, 0.92, 1.3, charcoal);
  f.rod([0, 2.55, 7.2], [0, 2, 11.3], 0.86, 0.01, 0x9e6737);
  f.rod([0, 2.65, 7], [0, 4.2, 4], 0.71, 0.035, 0x994836);
  f.rod([0, 0.1, -3.9], [0, 0.27, -9], 0.71, 0.035, charcoal);
  const arms = [];
  for (const s of sides) {
    const arm = f.joint(s * 0.94, 0, 1.8, root);
    const wrist = f.joint(s * 9, 1, 2.6, arm);
    arms.push({ arm, wrist, s });
    const sections = [
      [0.85, 0, 2, -4.1],
      [5, 1.4, 3.2, -4.4],
      [9, 1, 2.6, -4.3],
      [13, 0.44, 1.9, -3.9],
      [18, 0.2, -1.4, -4.5],
      [22, 0.58, -5.7, -5.7],
    ];
    let last;
    for (let i = 0; i < sections.length; i++) {
      const [x, y, z, v] = sections[i];
      const a = new T.Vector3(x * s, y, z),
        b = new T.Vector3(x * s, y - 0.53, v);
      const joint = i === 0 ? root : i <= 2 ? arm : wrist;
      if (last) {
        f.bind(joint);
        f.rod(last.a.toArray(), a.toArray(), 0.49 - i * 0.065, 0.41 - i * 0.065, charcoal, 5);
        const offset = f.indices.length;
        f.tri(last.a, last.b, a, skin);
        f.tri(a, last.b, b, i % 2 ? skin : 0x795352);
        for (const j of [0, 1, 4]) f.indices[offset + 4 * j] = last.joint.userData.index;
      }
      last = { a, b, joint };
    }
  }
  const mesh = f.rig();
  mesh.name = 'High passage';
  return { mesh, arms };
}

export function makeDeepTime(scene) {
  const fossils = new Map(),
    flight = [];
  return {
    update(time, me, low, reduced, hide) {
      for (const site of traces) {
        const d = Math.hypot(site.x - me.x, site.z - me.z);
        let mesh = fossils.get(site.area);
        if (!mesh && d < 137) {
          mesh = landmark(site);
          fossils.set(site.area, mesh);
          scene.add(mesh);
        }
        if (mesh) mesh.visible = d < 137;
      }
      const pass = !hide && nearestPass(time, me);
      const count = pass ? (pass.flock && !low ? 3 : 1) : 0;
      // Render the adjacent lanes too, so crossing a lane boundary can't swap
      // an animal overhead for one on the far side of the horizon.
      const total = count * 3;
      while (flight.length < total) {
        const item = flier();
        scene.add(item.mesh);
        flight.push(item);
      }
      for (let i = 0; i < flight.length; i++) {
        const { mesh, arms } = flight[i];
        mesh.visible = i < total;
        if (!mesh.visible) continue;
        const j = i % count,
          lane = pass.lane + Math.floor(i / count) - 1;
        const cross = lane * 160 + (j === 1 ? 41 : j === 2 ? -34 : 0);
        const along = (pass.turn ? pass.x : pass.z) - j * pass.flip * 17;
        const x = pass.turn ? along : cross,
          z = pass.turn ? cross : along;
        const d = Math.hypot(me.x - x, me.z - z);
        if (d > 172) {
          mesh.visible = false;
          continue;
        }
        const phase = lane * 1.9 + j * 2 + pass.age * 1.86;
        const edge = Math.max(0, Math.min(1, (172 - d) / 38, (185 - abs(pass.gap)) / 19));
        mesh.scale.setScalar((j ? 0.61 : 1) * edge);
        const level = 44 + 4 * sin(lane * 3.4 + pass.age * 0.16) + j * 4;
        mesh.position.set(x, Math.max(level, height(x, z) + 21), z);
        mesh.rotation.y = pass.turn ? (pass.flip * PI) / 2 : pass.flip > 0 ? 0 : PI;
        mesh.rotation.z = reduced ? 0 : sin(phase * 0.31) * 0.1;
        for (const { arm, wrist, s } of arms) {
          arm.rotation.z = s * (0.1 + (reduced ? 0.04 : 0.29 * sin(phase)));
          wrist.rotation.z = s * (-0.12 + (reduced ? 0.01 : 0.35 * sin(phase - 1.16)));
        }
      }
    },
  };
}
