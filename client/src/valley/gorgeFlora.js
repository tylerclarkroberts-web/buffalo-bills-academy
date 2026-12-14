import * as T from 'three';
import { height, region, rocks, randomStream } from '../../../server/valley/land.js';
import { Facets } from './facets.js';

const { PI, sin, cos, abs, max, min } = Math;
const V = T.Vector3;
const turn = 2.39996;
const radial = (a, r, y) => new V(r * cos(a), y, r * sin(a));

// Araucaria-like tiers. Both distances use the same broken whorls, from
// the lowest drooping bough to the sunlit shoots curling up at the top.
export function gorgeConifer(f, far = false) {
  f.rod([0, -1.3, 0], [0, 11.9, 0], 0.61, 0.18, 0x553332, far ? 4 : 7);
  if (!far) {
    for (let i = 0; i < 7; i++) {
      const a = i * turn;
      const knee = radial(a, 0.79, 0.61);
      const root = radial(a + 0.21, 1.46, -0.39);
      f.rod([0, 1.82, 0], knee.toArray(), 0.29, 0.24, 0x764831, 4);
      f.rod(knee.toArray(), root.toArray(), 0.24, 0.052, 0x603b2f, 4);
      f.rod(root.toArray(), radial(a + 0.57, 1.74, -0.65).toArray(), 0.055, 0, 0x915139, 3);
    }
  }
  for (let i = 0; i < 37; i++) {
    const t = i / 36;
    const a = i * turn;
    const h = 4.7 + 7.1 * t;
    const span = (3.9 - 2.47 * t * t) * (0.92 + 0.22 * sin(i * 4.7));
    const tip = radial(a, span, h + t * 1.6 - 0.37);
    const bend = radial(a, span * 0.54, h - 0.76 + 1.2 * t);
    const base = new V(0, h, 0);
    const color = [0x195a4c, 0x286750, 0x417940, 0x689439][Math.floor(t * 3.99)];
    const shade = 0.87 + 0.26 * cos(i * 5);
    const underside = bend.clone().add(new V(0, -0.29, 0));
    for (const side of [-1, 1]) {
      const edge = bend.clone().add(radial(a + side * PI / 2, span * 0.45, -0.38));
      f.tri(base, bend, edge, color, shade);
      f.tri(bend, edge, tip, color, 1.19);
      if (far) continue;
      f.tri(base, edge, underside, 0x154444, shade);
      f.tri(underside, edge, tip, 0x275c46, shade);
      const needle = edge.clone().lerp(tip, 0.5);
      f.tri(bend, needle, needle.clone().add(radial(a + side * 0.72, span * 0.37, 0.31)), color, 1.42);
      f.tri(bend, edge, edge.clone().add(radial(a + side * 0.81, span * 0.33, 0.24)), color, 1.16);
      const fork = bend.clone().lerp(edge, 0.68);
      f.tri(base, fork, edge.clone().add(radial(a + side * 1.5, 0.47, 0.13)), color, 0.88);
    }
  }
}

// Paired, swept-back leaflets. The deep notch between them survives even
// against the sky, and the higher crown has a lighter underside.
function crown(f, base, radius, count, rows) {
  for (let i = 0; i < count; i++) {
    const a = i * turn;
    const age = i / count;
    const length = radius * (0.59 + 0.52 * age + 0.1 * cos(i * 5.13));
    const spine = (u, offset = 0) => base.clone()
      .add(radial(a, length * u, radius * u * (1.36 - (0.32 + 1.71 * age) * u)))
      .add(radial(a + PI / 2, offset, -abs(offset) * 0.45));
    const blade = i < 1 ? 0xf3b437 : i < 5 ? 0x84b834 : age > 0.78 ? 0x17634d : 0x33964c;
    for (let j = 0; j < rows; j++) {
      const u = j / rows;
      const mid = spine(u);
      const next = spine(u + 1.06 / rows);
      const width = radius * (0.067 + 0.185 * sin(0.45 + u * 2.72)) * (1 - u * 0.46);
      const tint = 0.62 + u * 0.78;
      for (const side of [-1, 1]) {
        const tip = spine(u + 1.57 / rows, width * side);
        f.tri(mid, next, tip, blade, tint * (side > 0 ? 1 : 0.8));
        if (rows > 5) {
          const edge = spine(u + 0.67 / rows, width * 0.89 * side);
          f.tri(mid, tip, edge, blade, tint * 1.1);
        }
      }
    }
  }
}

function treeFern(f) {
  const knee = [0.32, 2.26, 0.11];
  const top = new V(1.16, 5.04, 0.33);
  f.rod([0, -0.8, 0], knee, 0.38, 0.24, 0x563836, 6);
  f.rod(knee, top.toArray(), 0.26, 0.37, 0x825337, 6);
  for (let j = 0; j < 14; j++) {
    const start = top.clone().lerp(new V(...knee), j * 0.066);
    const end = start.clone().add(radial(j * turn, 0.55, 0.31));
    f.rod(start.toArray(), end.toArray(), 0.19, 0.095, j % 2 ? 0xb97238 : 0x754032, 3);
  }
  crown(f, top, 3.36, 13, 8);
  for (let i = 0; i < 6; i++) {
    const a = turn * i;
    const tip = top.clone().add(radial(a, 0.68, -0.67 - 0.43 * sin(a * 2)));
    f.rod(top.toArray(), tip.toArray(), 0.082, 0.035, 0x65854a, 3);
    f.oval(tip.x, tip.y, tip.z, 0.097, 0.24, 0.097, i % 2 ? 0xe46a1e : 0xf3ac28, 4, 3);
  }
  // Young fiddleheads curl over the mature canopy.
  for (let i = 0; i < 2; i++) {
    const a = i * turn;
    const p = top.clone().add(radial(a, 0.5, 3.04 - i * 0.68));
    f.rod(top.toArray(), p.toArray(), 0.095, 0.067, 0x9bb631, 4);
    let previous = p;
    for (let j = 1; j < 9; j++) {
      const arc = j * 0.79, r = 0.38 - j * 0.037;
      const next = p.clone().add(radial(a, 0.38 - r * cos(arc), r * sin(arc)));
      f.rod(previous.toArray(), next.toArray(), 0.073, 0.069, i ? 0xaad338 : 0xf8cb52, 3);
      previous = next;
    }
  }
}

function sedge(f) {
  for (let i = 0; i < 13; i++) {
    const a = i * turn;
    const h = 0.54 + 0.24 * cos(i * 1.92);
    const width = 0.053 + i * 0.005;
    const mid = radial(a, 0.29, h);
    const base = radial(a, 0.04, -0.13);
    const tip = radial(a, 0.57 + i * 0.057, h * 1.37 - i * 0.051);
    for (const side of [-1, 1]) {
      const edge = mid.clone().add(radial(a + side * PI / 2, width, -0.065));
      f.tri(base, mid, edge, 0x356535);
      f.tri(mid, edge, tip, i % 4 ? 0x99b739 : 0xefab35, side > 0 ? 1.2 : 0.78);
    }
  }
}

function reed(f) {
  for (let i = 0; i < 3; i++) {
    const a = i * turn;
    const r = 0.58 - i * 0.13;
    const h = 1.66 - i * 0.34;
    const base = radial(a, r * 0.46, -0.21);
    const tip = radial(a, r, h);
    f.rod(base.toArray(), tip.toArray(), 0.073, 0.046, 0x759331, 4);
    f.rod(tip.toArray(), radial(a, r + 0.04, h + 0.29).toArray(), 0.13, 0.033, i ? 0xd47a31 : 0xffb731, 5);
    for (let j = 1; j < 5; j++) {
      const origin = base.clone().lerp(tip, j * 0.206);
      const end = origin.clone().add(new V(0, 0.14, 0));
      for (let k = 0; k < 6; k++) {
        const edge = origin.clone().add(radial(k * PI / 3 + j, 0.42 - j * 0.043, j * 0.068 - 0.05));
        f.tri(origin, end, edge, j < 3 ? 0x22845c : 0xb7c938);
      }
    }
  }
}

// A broken shelf of ironstone and a pale vein. Sink the base into the
// slope. Roots hang from cracks in the shelf, never across a footpath.
function shelf(f) {
  let previous;
  for (const [y, radius, tint] of [
    [-0.97, 1.08, 0], [0.15, 1.21, 0x643933], [0.34, 1.01, 0xad5439],
    [0.52, 1.09, 0x873c31], [0.61, 1.08, 0xe4a062], [0.89, 0.92, 0xb95836],
    [1.03, 0.58, 0xd78349], [1.16, 0, 0xa45735],
  ]) {
    const ring = [];
    for (let i = 0; i < 9; i++) {
      const a = 2 * PI * i / 9;
      ring.push(radial(a, radius * (0.91 + 0.13 * sin(a * 3 + y)), y + 0.32 * sin(a) * radius));
    }
    if (previous) {
      for (let i = 0; i < 9; i++) {
        const k = (i + 1) % 9;
        f.tri(previous[i], previous[k], ring[i], tint);
        if (radius) f.tri(previous[k], ring[k], ring[i], tint);
      }
    }
    previous = ring;
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.49;
    const b = radial(a, 0.89, 0.91 + 0.24 * sin(a));
    const c = radial(a + 0.22, 1.05, 0.63 + 0.31 * sin(a));
    const d = radial(a + 0.11, 1.12, 0.21 + 0.23 * sin(a));
    const tint = i % 2 ? 0x563132 : 0x773e27;
    f.rod([0, 1, 0], b.toArray(), 0.08, 0.065, tint, 3);
    f.rod(b.toArray(), c.toArray(), 0.07, 0.06, tint, 3);
    f.rod(c.toArray(), d.toArray(), 0.063, 0.047, tint, 3);
    f.rod(d.toArray(), radial(a + 0.38, 1.19, -0.38).toArray(), 0.05, 0, tint, 3);
  }
}

function sites() {
  const rng = randomStream(93013);
  const ferns = [], shelves = [], cycads = [], reeds = [], tufts = [];
  // Root everything woody in the existing server-side rock footprints.
  // Choose the downhill shoulder, leaving the opposite face exposed.
  for (const o of rocks) {
    const { x, z, size } = o;
    if (region(x, z) !== 3 || x < 31 || z > -39 || abs(x + z) < 7) continue;
    const y = height(x, z);
    if (y < 0.08 || y > 9.2) continue;
    const angle = Math.atan2(height(x - 1, z) - height(x + 1, z), height(x, z - 1) - height(x, z + 1));
    shelves.push([x, y, z, size, angle, rng() < 0.5 ? 0xffebe2 : 0xffffff]);
    if (y > 5.9 || (y > 2 && rng() < 0.55)) continue;
    const dx = sin(angle) * size * 0.78, dz = cos(angle) * size * 0.78;
    ferns.push([
      x + dx, height(x + dx, z + dz) - 0.07, z + dz, 0.85 + rng() * 0.77,
      angle - PI / 2, rng() < 0.45 ? 0xffdc81 : 0xb8ffda,
    ]);
  }

  // Rosettes catch spray at the foot of each cliff. Keep the gravel
  // crossings open by putting the larger foliage on the high side.
  for (const [x, , z, size] of shelves) {
    for (let j = 0; j < 5; j++) {
      const a = z + j * turn;
      const r = size * 1.3 + 0.54 + rng() * 1.6;
      const px = x + r * sin(a), pz = z + r * cos(a), y = height(px, pz);
      if (y > 0.22 && y < 6.3) {
        cycads.push([px, y - 0.12, pz, 0.58 + rng() * 1.19, a, rng() < 0.5 ? 0xeaff90 : 0x94e5e0]);
      }
    }
  }

  // Short plants can bend aside. Generate little colonies on the damp
  // shelves from the actual bank heights, including sheltered tributaries.
  for (let x = 32; x < 448; x += 4) {
    for (let z = -448; z < -45; z += 4) {
      const cx = x + rng() * 4, cz = z + rng() * 4;
      if (abs(cx + cz) < 5 || cx * cx + cz * cz < 106 ** 2) continue;
      const h = height(cx, cz);
      if (h < -0.07 || h > 3.86 || sin(cx * 0.14) + cos(cz * 0.2) < -1.16) continue;
      if (h > 0.53 && rng() < 0.4) {
        cycads.push([cx, h - 0.11, cz, 0.79 + rng() * 0.86, cx, rng() < 0.29 ? 0xffcb70 : 0xd9fcb7]);
      } else if (h < 0.59 && rng() < 0.57) {
        reeds.push([cx, h, cz, 0.55 + rng() * 0.54, cz, rng() < 0.35 ? 0xffd487 : 0xcdffce]);
      }
      if (h > 1.21 && rng() < 0.68) continue;
      for (let j = 0; j < 3; j++) {
        const a = cx + j * turn;
        const px = cx + cos(a) * (1.06 + rng()), pz = cz + sin(a) * (1.06 + rng());
        const y = height(px, pz);
        if (y > -0.12) tufts.push([px, y - 0.08, pz, 0.56 + rng() * 0.71, a, j ? 0xefffb9 : 0xa4f6b3]);
      }
    }
  }
  return { ferns, shelves, cycads, reeds, tufts };
}

// Keep the same wind, player brushing, reduced motion and range fades as
// the rest of the forest. Refill only on the landscape's existing cadence.
export function gorgeFlora(scene, makeMaterial) {
  const { ferns, shelves, cycads, reeds, tufts } = sites();
  const batches = [];
  const pose = new T.Object3D(), tint = new T.Color();
  function batch(name, type, plants, build) {
    const f = new Facets();
    build(f);
    const { material, range } = makeMaterial(type);
    const mesh = new T.InstancedMesh(f.geometry(), material, plants.length);
    mesh.name = 'Gorge ' + name;
    mesh.castShadow = type === 'conifer' || type === 'rock';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    batches.push({ plants, range, mesh });
  }
  batch('tree ferns', 'conifer', ferns, treeFern);
  batch('strata', 'rock', shelves, shelf);
  batch('cycads', 'cycad', cycads, (f) => crown(f, new V(), 1.14, 8, 5));
  batch('horsetails', 'horsetail', reeds, reed);
  batch('sedge', 'grass', tufts, sedge);
  return (x, z, scale) => {
    for (const { plants, range, mesh } of batches) {
      const radius = (range * scale + 7) ** 2;
      mesh.count = 0;
      for (const [px, py, pz, size, angle, color] of plants) {
        if ((px - x) ** 2 + (pz - z) ** 2 > radius) continue;
        pose.position.set(px, py, pz);
        pose.scale.setScalar(size);
        pose.rotation.y = angle;
        pose.updateMatrix();
        mesh.setMatrixAt(mesh.count, pose.matrix);
        mesh.setColorAt(mesh.count++, tint.setHex(color));
      }
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    }
  };
}
