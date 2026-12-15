import * as T from 'three';
import { waterLevel, height, distance } from '../../../server/valley/land.js';
import { biteRadius, approachSeconds, diveSeconds } from '../../../server/valley/swim.js';
import { Facets } from './facets.js';

const { sin, cos, PI, min, max } = Math;
const blue = 0x234359,
  slate = 0x457687,
  ivory = 0xffedbb,
  ink = 0x102437;

// A short, blunt snout, two dorsals and a crescent tail. Keep one skinned
// draw per Cladoselache even as its jaws open and the tail sculls.
function shark() {
  const f = new Facets();
  const root = f.joint(0, 0, 0);
  const stem = f.joint(0, 0, -0.57, root);
  const tail = f.joint(0, 0, -1.37, stem);
  const jaw = f.joint(0, -0.09, 0.87, root);
  f.bind(root);

  // Each trunk cross section belongs to a single bone, including vertices
  // shared between strips. This keeps the skin closed through every beat.
  let last;
  for (const [z, width, depth, y] of [
    [-1.73, 0.02, 0.05, 0],
    [-1.5, 0.084, 0.14, 0],
    [-1.25, 0.11, 0.17, 0],
    [-0.91, 0.205, 0.24, 0],
    [-0.57, 0.28, 0.34, 0],
    [0, 0.41, 0.44, 0.015],
    [0.48, 0.42, 0.433, 0.02],
    [0.86, 0.365, 0.324, 0.063],
    [1.08, 0.35, 0.23, 0.088],
    [1.32, 0.28, 0.14, 0.067],
    [1.49, 0.17, 0.095, 0.046],
    [1.57, 0.012, 0.036, 0.035],
  ]) {
    const ring = Array.from({ length: 20 }, (_, i) => {
      const a = (i * PI) / 10;
      return new T.Vector3(width * cos(a), y + depth * sin(a), z);
    });
    if (last)
      for (let j = 0; j < 20; j++) {
        const k = (j + 1) % 20;
        const paint = j === 0 || j === 9 ? 0x75afb3 : j < 10 ? blue : j === 10 || j === 19 ? slate : 0xd3d5b1;
        f.tri(last[j], last[k], ring[k], paint, 1.12);
        f.tri(last[j], ring[k], ring[j], paint);
      }
    last = ring;
  }
  for (let i = 0; i < f.indices.length / 4; i++) {
    const z = f.points[i * 3 + 2];
    if (z < -0.55) f.indices[i * 4] = (z < -1.36 ? tail : stem).userData.index;
  }
  function fin(points, spine) {
    const rim = points.map((p) => new T.Vector3(...p));
    for (const s of [-1, 1]) {
      const ridge = new T.Vector3(spine[0] * s, spine[1], spine[2]);
      for (let i = 0; i < rim.length; i++) f.tri(rim[i], rim[(i + 1) % rim.length], ridge, i === 1 ? slate : blue);
    }
  }
  fin(
    [
      [0, 0.33, 0.48],
      [0, 1.04, -0.04],
      [0, 0.59, -0.07],
      [0, 0.32, -0.3],
    ],
    [0.087, 0.53, 0.08]
  );
  f.bind(stem);
  fin(
    [
      [0, 0.21, -0.71],
      [0, 0.54, -0.99],
      [0, 0.24, -1.02],
      [0, 0.11, -1.21],
    ],
    [0.057, 0.27, -0.93]
  );
  f.bind(tail);
  for (const s of [-1, 1]) {
    fin(
      [
        [0, 0, -1.28],
        [0, s * 0.78, -2.03],
        [0, s * 0.33, -1.79],
        [0, 0, -1.68],
      ],
      [0.07, s * 0.29, -1.61]
    );
  }
  for (const s of [-1, 1]) {
    f.bind(root);
    const tip = new T.Vector3(s * 1.14, -0.29, -0.31);
    const edge = new T.Vector3(s * 0.59, -0.12, 0.23);
    f.tri(new T.Vector3(s * 0.26, -0.16, 0.64), tip, edge, slate);
    f.tri(new T.Vector3(s * 0.26, -0.21, -0.07), edge, tip, blue);
    f.tri(new T.Vector3(s * 0.26, -0.21, -0.07), edge, new T.Vector3(s * 0.26, -0.16, 0.64), blue);
    // Dark gill slits below the pale lateral line.
    for (let i = 0; i < 5; i++) {
      const z = 0.48 + i * 0.063,
        x = s * (0.414 - 0.009 * i);
      f.rod([x, 0.092, z], [x, -0.09, z - 0.066], 0.012, 0.016, ink);
    }
    f.oval(s * 0.288, 0.117, 1.23, 0.083, 0.085, 0.079, 0xffb333);
    f.oval(s * 0.338, 0.117, 1.26, 0.042, 0.061, 0.062, ink);
    f.oval(s * 0.368, 0.144, 1.29, 0.019, 0.019, 0.018, ivory, 5, 3);
    f.rod([0.145 * s, 0.073, 1.468], [0.119 * s, 0.072, 1.515], 0.017, 0.012, ink);
    for (let i = 0; i < 5; i++) {
      const x = s * (0.284 - 0.027 * i),
        z = 1.08 + 0.1 * i;
      f.rod([x, -0.004, z], [x, -0.127, z + 0.028], 0.038, 0, ivory);
    }
  }
  f.bind(jaw);
  f.oval(0, -0.175, 1.12, 0.313, 0.11, 0.374, 0xd3d5b1, 12, 6);
  f.oval(0, -0.101, 1.18, 0.25, 0.065, 0.289, 0x782c32, 12, 5);
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const x = s * (0.26 - 0.022 * i),
        z = 1.08 + 0.088 * i;
      f.rod([x, -0.123, z], [x, -0.018, z + 0.015], 0.031, 0, ivory);
    }
  const mesh = f.rig();
  mesh.name = 'Cladoselache';
  mesh.rotation.order = 'YXZ';
  return { mesh, stem, tail, jaw };
}

export function sharkSchool(scene) {
  const pool = [];
  return {
    draw(players, me, t, sea, reduced, marks, fx) {
      let n = 0;
      for (const p of players) {
        const pass = p.shark;
        if (!pass || distance(me, pass) > 52) continue;
        const { x, z, dx, dz, at } = pass;
        const dt = t - at;
        if (dt > diveSeconds) continue;
        if (!pool[n]) {
          const animal = shark();
          scene.add(animal.mesh);
          pool.push(animal);
        }
        const a = pool[n++],
          { mesh, stem, tail, jaw } = a;
        mesh.visible = true;
        const progress = max(0, 1 + dt / approachSeconds);
        const crest = max(0, 1 - Math.abs(dt) * 2);
        const dive = max(0, 1 - progress * 4, dt / diveSeconds);
        const beat = reduced ? 0 : sin(11 * dt);
        const along = dt < 0 ? -1.47 - 6.85 * (1 - progress ** 1.56) : -1.47 + dt * 4.1;
        const px = x + dx * along,
          pz = z + dz * along;
        const level = waterLevel(px, pz, sea);
        const y = level - 0.39 - (p.dive || 0) + 0.41 * crest - 1.27 * dive * dive;
        mesh.position.set(px, p.dive ? max(height(px, pz) + 0.46, y) : y, pz);
        mesh.rotation.set((reduced ? 0 : 0.37) * max(-1, min(1, dt * 4)) * crest, Math.atan2(dx, dz) + 0.061 * beat, 0);
        stem.rotation.y = beat * 0.32;
        tail.rotation.y = reduced ? 0 : 0.55 * sin(11 * dt - 1.1);
        jaw.rotation.x = dt < 0.04 ? 0.93 * crest : 0.07;
        if (dt < 0 && p.id === me.id) {
          marks.ring(x, z, biteRadius, 0.13, 0xff4b21, 1, !!me.dive);
          marks.ring(x, z, progress * biteRadius, 0.082, 0xffedb1, 1, !!me.dive);
        }
        if (!reduced && !p.dive && dive < 0.35) marks.ring(px, pz, 0.53, 0.06, 0xcbf9ff, 0.76);
        if (!reduced && !p.dive && dt >= 0 && dt < 0.25 && a.splashed !== at) {
          a.splashed = at;
          fx.burst(new T.Vector3(x, waterLevel(x, z, sea), z), 21, 0xb0eff7, 3.2, true);
        }
      }
      while (n < pool.length) pool[n++].mesh.visible = false;
    },
  };
}
