import * as T from 'three';
import { surface, height, blocked, distance } from '../../../server/valley/land.js';
import { clearings, circuit } from '../../../server/valley/territories.js';
import { Facets } from './facets.js';

const { sin, cos, PI, hypot, max, min } = Math;

// Sunken funnels with old root braces, woven trip lines and little shelf
// mushrooms. Low lips leave the guarding animal visible from either bank.
function den(f) {
  f.oval(0, -0.07, 0, 1.28, 0.21, 1.16, 0x543725, 12, 4);
  f.oval(0, 0.12, 0.06, 0.78, 0.11, 0.71, 0x251b1a, 12, 4, -0.06);
  f.oval(0, 0.19, 0.06, 0.59, 0.065, 0.54, 0x110d13, 12, 4, -0.07);
  for (let i = 0; i < 15; i++) {
    const a = (i * PI * 2) / 15;
    const h = 0.34 - 0.21 * cos(a) + 0.06 * sin(17 * a);
    const x = sin(a),
      z = cos(a);
    f.oval(x * 0.87, h * 0.37, z * 0.8, 0.36, h * 0.65, 0.37, [0x815739, 0x73503a, 0x906140][i % 3], 6, 3);
    if (i % 2) continue;
    const root = [x * 0.7, h + 0.07, z * 0.75];
    f.rod(root, [x * 1.42, 0, z * 1.48], 0.117, 0.035, 0x644524);
    f.rod(root, [sin(a + 1.35) * 0.67, 0.28 - cos(a + 1.35) * 0.17, cos(a + 1.35) * 0.72], 0.015, 0.008, 0xcad6bf, 3);
    if (i < 5) continue;
    f.rod([x, 0.18, z], [x, h + 0.17, z], 0.049, 0.028, 0xcee5ae);
    f.oval(x, h + 0.17, z, 0.14, 0.083, 0.14, 0x53c99d, 6, 3);
  }
}

function fragments(f) {
  for (let i = 0; i < 5; i++) {
    const x = sin(5 * i) * 0.44,
      z = i * 0.18 - 0.33;
    f.oval(x, 0.09, z, 0.23, 0.14, 0.18, i % 2 ? 0xe3b173 : 0xf2d897, 6, 3, 0.08);
    f.oval(x, 0.15, z, 0.2, 0.1, 0.15, 0x86633e, 6, 3, 0.09);
  }
}

function molt(f) {
  for (let i = 0; i < 6; i++) {
    const z = i * 0.19 - 0.5;
    const r = 0.29 - 0.012 * (i - 2) ** 2;
    for (const side of [-1, 1]) {
      f.oval(side * r * 0.68, 0.08, z, r * 0.6, r * 0.55, 0.15, 0xc49150, 6, 3, 0.06);
      f.rod([side * r, 0.11, z], [side * r * 1.92, 0.02, z - 0.16], 0.04, 0.012, 0xffcf78);
    }
  }
}

function print(f) {
  f.oval(0, 0.005, 0, 0.14, 0.043, 0.23, 0x6b5134, 6, 3);
  for (const i of [-1, 0, 1]) {
    f.rod([0.06 * i, 0.03, 0.09], [0.15 * i, 0.025, 0.34 - 0.08 * i * i], 0.052, 0, 0x433222, 4);
  }
}

function eyes(f) {
  for (const side of [-1, 1]) {
    f.oval(side * 0.14, 0, 0, 0.084, 0.061, 0.065, 0xff6317, 6, 4);
    f.oval(side * 0.14, 0.012, 0.045, 0.054, 0.05, 0.047, 0xffed84, 6, 4);
  }
}

// Precompute static paths. Skip any step blocked by vegetation or covered
// by the river. The server follows the same ordered circuit in the monsoon.
function tracks([x, z]) {
  const steps = [];
  circuit.forEach(([a, b], i) => {
    const [c, d] = circuit[(i + 1) % circuit.length];
    const yaw = Math.atan2(c - a, d - b);
    const count = Math.ceil(hypot(c - a, d - b) / 0.91);
    for (let j = 0; j < count; j++) {
      const side = 0.33 * (j % 2 ? 1 : -1);
      const u = x + a + ((c - a) * j) / count + side * cos(yaw);
      const v = z + b + ((d - b) * j) / count - side * sin(yaw);
      if (!blocked(u, v)) steps.push({ x: u, z: v, yaw });
    }
  });
  return { x, z, steps };
}

export function makeTerritories(scene) {
  const transform = new T.Object3D();
  const paths = Object.values(clearings).map(tracks);
  const batches = {};
  const soil = new T.MeshLambertMaterial({ vertexColors: true });
  const gleam = new T.MeshBasicMaterial({ vertexColors: true });
  for (const [kind, shape] of Object.entries({ den, shells: fragments, molt, print, eyes })) {
    const f = new Facets();
    shape(f);
    const mesh = new T.InstancedMesh(f.geometry(), kind === 'eyes' ? gleam : soil, kind === 'print' ? 64 : 20);
    mesh.name = 'Territory · ' + kind;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = kind !== 'eyes';
    scene.add(mesh);
    batches[kind] = mesh;
  }
  function place(kind, x, y, z, yaw, size, ground = true) {
    const mesh = batches[kind];
    if (!mesh || mesh.count >= mesh.instanceMatrix.count) return;
    transform.position.set(x, y, z);
    transform.rotation.set(0, yaw, 0, 'YXZ');
    if (ground) {
      const dx = sin(yaw) * 0.5,
        dz = cos(yaw) * 0.5;
      transform.rotation.x = -Math.atan(height(x + dx, z + dz) - height(x - dx, z - dz));
      transform.rotation.z = Math.atan(height(x + dz, z - dx) - height(x - dz, z + dx)) * cos(transform.rotation.x);
    }
    transform.scale.setScalar(size);
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count++, transform.matrix);
  }

  const mouth = new T.Vector3();
  return {
    begin(s, me, hidden) {
      for (const m of Object.values(batches)) m.count = 0;
      if (hidden) return;
      const sea = s.sea || 0;
      for (const n of s.habitats || []) {
        const size = min(1, max(0, (54 - distance(me, n)) / 10));
        if (size > 0) place(n.kind, n.x, surface(n.x, n.z, sea), n.z, n.yaw || 0, size);
      }
      for (const path of paths) {
        if (distance(path, me) > 44) continue;
        for (const n of path.steps) {
          const d = distance(me, n);
          if (d >= 31) continue;
          const y = height(n.x, n.z);
          if (surface(n.x, n.z, sea) > y + 0.015) continue;
          place('print', n.x, y + 0.019, n.z, n.yaw, min(1, (31 - d) * 0.16));
        }
      }
    },
    warn(w, figure, reduced) {
      if (w.behavior !== 'prowl' && !w.aim?.pounce) return;
      const { mesh, radius } = figure;
      const jump = max(0, (w.wind - 0.65) / 0.35);
      if (w.aim?.pounce && !reduced) mesh.position.y += 0.87 * 4 * jump * (1 - jump);
      figure.mouth(mouth);
      const yaw = mesh.rotation.y;
      const size = min(1.45, max(0.85, radius));
      place('eyes', mouth.x, mouth.y + 0.16 * size, mouth.z, yaw, size, false);
    },
    end() {
      for (const m of Object.values(batches)) {
        m.visible = m.count > 0;
        if (m.visible) m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
