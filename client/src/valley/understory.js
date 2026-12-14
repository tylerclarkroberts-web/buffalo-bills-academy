// Small, ambient neighbours. No targets, loot, collision or network state.
import * as T from 'three';
import { Facets } from './facets.js';
import { blocked, height, randomStream, region, waterDepth, waterLevel } from '../../../server/valley/land.js';

const { sin, cos, floor, max, min, hypot, atan2 } = Math;
const fade = (v) => min(1, max(0, v));
const V = T.Vector3;

// All four models face +Z. The fish and its forked tail share a hinge.
function crawler() {
  const f = new Facets();
  for (let i = 0; i < 4; i++) {
    const z = 0.13 - i * 0.087,
      w = 0.118 - i * 0.013;
    f.oval(0, 0.061, z, w, w * 0.69, 0.09, [0x095669, 0x38ebac, 0x1890b6, 0x6745ca][i], 7, 3);
    f.oval(0, 0.06 + w * 0.62, z, 0.032, 0.017, 0.053, 0xd5f976, 5, 2);
    for (const side of [-1, 1]) f.rod([0, 0.085, z], [side * (w + 0.053), 0, z - 0.061], 0.032, 0, 0x22283e, 3);
  }
  for (const s of [-1, 1]) {
    f.oval(0.066 * s, 0.106, 0.17, 0.028, 0.029, 0.023, 0xffad34, 5, 3);
    f.rod([0.048 * s, 0.075, 0.18], [0.12 * s, 0.12, 0.305], 0.011, 0, 0x334561, 3);
  }
  return f;
}

function shieldFish() {
  const f = new Facets();
  f.oval(0, 0, 0.16, 0.119, 0.091, 0.22, 0x10465b, 7, 4);
  f.oval(0, 0.015, 0.3, 0.149, 0.083, 0.144, 0xefa852, 7, 3);
  for (const s of [-1, 1]) {
    f.oval(s * 0.078, 0.074, 0.33, 0.031, 0.018, 0.031, 0x071726, 5, 2);
    f.tri(new V(0, 0, 0.29), new V(s * 0.27, -0.05, 0.006), new V(0, 0, 0.12), 0x6fdfce);
    f.rod([0, 0.081, 0.21], [s * 0.12, 0.05, 0.079], 0.023, 0, 0xffeda2, 4);
  }
  return f;
}

function fork() {
  const f = new Facets();
  f.rod([0, 0, 0.055], [0, 0, -0.169], 0.063, 0.027, 0x1e7183);
  for (const s of [-1, 1]) {
    f.tri(new V(0, 0, -0.1), new V(s * 0.059, s * 0.101, -0.315), new V(0, 0, -0.217), 0xff8434);
  }
  return f;
}

function fluke() {
  const f = new Facets();
  f.oval(0, 0, 0, 0.47, 0.16, 0.64, 0x102438, 8, 4);
  f.oval(0, 0.13, 0.13, 0.17, 0.031, 0.11, 0x3bbbad, 5, 2);
  for (const s of [-1, 1]) {
    f.tri(new V(0, 0, 0.37), new V(s * 1.12, 0.03, -0.46), new V(0, 0, -0.23), 0x225775);
    f.tri(new V(0.26 * s, 0.075, 0.18), new V(s * 1.12, 0.03, -0.46), new V(s * 0.87, 0.07, -0.46), 0x65d2b3);
  }
  return f;
}

// Keep only the nearby neighbourhood in memory. Each patch keeps its
// escape offset when its neighbours change, even mid-scuttle.
function patch(i, j) {
  const rand = randomStream(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 4127);
  const x = i * 12 + 2.4 + rand() * 7.2,
    z = j * 12 + 2.4 + rand() * 7.2;
  const forest = [0, 1, 4, 5].includes(region(x, z));
  const crawl = () => ({ dx: 0, dz: 0, phase: rand() * 13, size: 0.74 + rand() * 0.42 });
  const phase = rand() * 6 * Math.PI;
  return { x, z, phase, shoal: phase < 4 * Math.PI, bugs: forest ? [crawl(), crawl()] : [] };
}

// Circuits through deeper parts of four basins. The whole ribbon needs
// room to turn. At ebb the last glint disappears into the channel.
const circuits = [
  [-90, 121, 16, 10],
  [-123, -288, 55, 32],
  [-315, -182, 45, 49],
  [-127, -567, 52, 36],
];

export function understory(scene) {
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    specular: 0x436170,
    shininess: 26,
  });
  function batch(name, shape, capacity) {
    const mesh = new T.InstancedMesh(shape.geometry(), material, capacity);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  const bugs = batch('Forest skitterers', crawler(), 98);
  const fish = batch('Shield fish', shieldFish(), 49 * 7 + circuits.length);
  const tails = batch('Forked tails', fork(), 49 * 7);
  const ribbon = batch('Ribbon gills', fluke(), 14 * circuits.length);
  const batches = [bugs, fish, tails, ribbon];
  const pose = new T.Object3D();
  const chain = Array.from({ length: 15 }, () => new V());
  function add(mesh, x, y, z, size, yaw, pitch = 0, roll = 0, length = size) {
    pose.position.set(x, y, z);
    pose.rotation.set(pitch, yaw, roll, 'YXZ');
    pose.scale.set(size, size, length);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }

  let sites = new Map(),
    cell = NaN,
    lastX = 0,
    lastZ = 0,
    lastTime;
  return (x, z, time, sky, low, reduced) => {
    const sea = sky.sea ?? 0;
    const t = reduced ? 0 : time,
      dt = min(0.1, max(0, t - (lastTime ?? t)));
    const moving = dt > 0 && hypot(x - lastX, z - lastZ) > dt * 0.52;
    lastTime = t;
    lastX = x;
    lastZ = z;
    const a = floor(x / 12),
      b = floor(z / 12);
    if (cell !== a * 1000 + b) {
      cell = a * 1000 + b;
      const nearby = new Map();
      for (let i = a - 3; i <= a + 3; i++)
        for (let j = b - 3; j <= b + 3; j++) {
          const key = i * 1000 + j;
          nearby.set(key, sites.get(key) ?? patch(i, j));
        }
      sites = nearby;
    }
    for (const mesh of batches) mesh.count = 0;
    const range = low ? 21 : 32;
    for (const site of sites.values()) {
      const distance = hypot(site.x - x, site.z - z);
      if (distance > range + 6) continue;
      for (const bug of site.bugs) {
        if (distance > (low ? 20 : 27)) break;
        const phase = bug.phase + t * 0.38 + 0.65 * sin(t * 0.55 + bug.phase);
        const u = site.x + 1.72 * sin(phase),
          v = site.z + cos(phase);
        const r = hypot(u - x, v - z);
        const flee = moving && r < 4;
        const push = flee ? (4 - r) / max(0.1, r) : 0;
        const ease = 1 - Math.exp(-dt * (flee ? 2.9 : 0.52));
        bug.dx += ((u - x) * push - bug.dx) * ease;
        bug.dz += ((v - z) * push - bug.dz) * ease;
        const px = u + bug.dx,
          pz = v + bug.dz;
        if (bug.x == null || reduced) bug.yaw = atan2(1.72 * cos(phase), -sin(phase));
        else if (px !== bug.x || pz !== bug.z) bug.yaw = atan2(px - bug.x, pz - bug.z);
        bug.x = px;
        bug.z = pz;
        const far = fade(((low ? 14 : 21) - hypot(px - x, pz - z)) / 5);
        if (!far || hypot(px, pz) < 72 || blocked(px, pz, false, sea)) continue;
        const y = height(px, pz);
        const size = bug.size * far * fade((y - waterLevel(px, pz, sea)) / 0.16);
        if (!size) continue;
        const slope = height(px + sin(bug.yaw) * 0.25, pz + cos(bug.yaw) * 0.25) - y;
        add(bugs, px, y + 0.014, pz, size, bug.yaw, -Math.atan(4 * slope), 0.092 * sin(t * 26 + phase));
      }

      // A loose school follows the same elliptical eddy. Each tail runs
      // just ahead of its owner's smaller side-to-side sweep.
      if (!site.shoal || height(site.x, site.z) > 2) continue;
      const angle = site.phase + t * 0.43;
      for (let i = 0; i < (low ? 4 : 7); i++) {
        const turn = angle - i * 0.29,
          radius = 3.7 + 1.42 * sin(i * 5.2);
        const px = site.x + radius * sin(turn),
          pz = site.z + 0.73 * radius * cos(turn);
        const depth = waterDepth(px, pz, sea);
        const size = (1 + 0.16 * cos(i)) * fade((depth - 0.32) / 0.24) * fade((range - hypot(px - x, pz - z)) / 7);
        if (!size) continue;
        const y = waterLevel(px, pz, sea) - 0.185 + 0.035 * cos(turn * 3);
        const stroke = sin(t * (8.7 + sin(i)) + i * 1.8 + site.phase);
        const yaw = atan2(cos(turn), -0.73 * sin(turn));
        add(fish, px, y, pz, size, yaw - 0.11 * stroke, 0, -0.12);
        add(tails, px, y, pz, size, yaw + 0.63 * stroke);
      }
    }

    for (const [cx, cz, rx, rz] of circuits) {
      if (hypot(x - cx, z - cz) > max(rx, rz) + range + 18) continue;
      const a = (t * 2.65) / max(rx, rz) + cx;
      const headX = cx + rx * sin(a),
        headZ = cz + rz * cos(a);
      const yaw = atan2(rx * cos(a), -rz * sin(a));
      let width = fade((range + 12 - hypot(x - headX, z - headZ)) / 10);
      if (!width) continue;
      // Turn the whole animal below the surface together. Testing only
      // the head would leave rows of paddles stranded at ebb tide.
      let px = headX,
        pz = headZ;
      for (let i = 0; i < chain.length; i++) {
        const bend = yaw + 0.39 * sin(3.1 * t - i * 0.62);
        chain[i].set(px, waterLevel(px, pz, sea) - 0.31, pz);
        width = min(width, fade((waterDepth(px, pz, sea) - 0.7) / 0.33));
        px -= (i ? 0.72 : 0.34) * sin(bend);
        pz -= (i ? 0.72 : 0.34) * cos(bend);
      }
      if (!width) continue;
      add(fish, headX, chain[0].y, headZ, 2.9 * width, yaw, 0, 0, 2.9);
      for (let i = 1; i < chain.length; i++) {
        const p = chain[i],
          prev = chain[i - 1];
        const bend = atan2(prev.x - p.x, prev.z - p.z);
        add(ribbon, p.x, p.y, p.z, width * (1.2 - i * 0.059), bend, 0, sin(3.1 * t - i * 0.62) * 0.17, 1);
      }
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
