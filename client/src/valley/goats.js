// Faceted goats, Goat Meat parcels and poofs for Shaft 13.
// Goats are built the same way as the valley's dinosaurs and small creatures:
// painted oval and rod facets in one skinned mesh, shaded by the shared
// vertex-coloured Phong material with its soft rim light.
import * as T from 'three';
import { surface } from '../../../server/valley/land.js';
import { Facets } from './facets.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const sides = [-1, 1];
// [back, flank, belly, points (legs, face mask)]
const coats = {
  cream: [0xc9b48c, 0xe3d3b0, 0xf3ead6, 0xa08a66],
  grey: [0x8d8983, 0xb3aea6, 0xd6d2ca, 0x6a6660],
  brown: [0x6e4c31, 0x9a7049, 0xc9a57c, 0x4a3222],
};
const horn = 0xdcc89a,
  hornTip = 0xb9a57c,
  hoof = 0x3a302b,
  ink = 0x191720,
  muzzle = 0x5a4638;

// One template per coat: geometry plus the bone layout, cloned per goat so
// every goat shares nothing that animates but costs one small build.
const templates = new Map();

function buildGoat(coatName) {
  const [back, flank, belly, points] = coats[coatName] || coats.cream;
  const f = new Facets();
  const root = f.joint(0, 0.6, -0.02);

  // Lean barrel, deeper chest and a slightly higher rump, lighter underneath.
  f.bind(root);
  f.oval(0, 0.62, -0.02, 0.175, 0.19, 0.42, flank, 9, 6);
  f.oval(0, 0.63, 0.25, 0.17, 0.2, 0.19, flank, 8, 5);
  f.oval(0, 0.65, -0.3, 0.165, 0.18, 0.18, flank, 8, 5);
  f.oval(0, 0.49, -0.02, 0.13, 0.08, 0.34, belly, 8, 4);
  f.oval(0, 0.79, -0.05, 0.075, 0.035, 0.34, back, 7, 3);

  // Neck rises from the chest to the head.
  const neck = f.joint(0, 0.7, 0.3, root);
  f.bind(neck);
  f.rod([0, 0.68, 0.28], [0, 0.93, 0.46], 0.095, 0.075, flank, 7);
  f.oval(0, 0.74, 0.33, 0.105, 0.11, 0.11, flank, 7, 4);
  // A short mane along the top of the neck.
  f.rod([0, 0.76, 0.27], [0, 0.99, 0.42], 0.035, 0.02, back, 5);

  // Head: skull, long tapering face, dark muzzle and a beard.
  const head = f.joint(0, 0.95, 0.47, neck);
  f.bind(head);
  f.oval(0, 0.97, 0.5, 0.095, 0.1, 0.125, flank, 8, 5);
  f.rod([0, 0.955, 0.54], [0, 0.875, 0.76], 0.08, 0.048, flank, 7);
  f.oval(0, 0.87, 0.765, 0.046, 0.04, 0.032, muzzle, 6, 4);
  f.rod([0, 0.835, 0.71], [0, 0.68, 0.735], 0.03, 0.005, belly, 5);
  for (const s of sides) {
    // Long ears stick out sideways and droop.
    f.rod([s * 0.075, 1.0, 0.47], [s * 0.25, 0.935, 0.43], 0.038, 0.016, flank, 5);
    f.rod([s * 0.1, 0.995, 0.475], [s * 0.225, 0.945, 0.44], 0.02, 0.007, points, 4);
    // Eyes with a tiny highlight, like the dinosaurs' eyes.
    f.oval(s * 0.084, 0.985, 0.565, 0.025, 0.028, 0.025, 0xc9a24a, 6, 4);
    f.oval(s * 0.096, 0.985, 0.572, 0.01, 0.024, 0.016, ink, 5, 3);
    f.oval(s * 0.101, 0.995, 0.58, 0.006, 0.007, 0.006, 0xf6f1df, 4, 3);
    // Horns sweep up and back over the neck.
    f.rod([s * 0.042, 1.05, 0.48], [s * 0.07, 1.19, 0.39], 0.028, 0.02, horn, 6);
    f.rod([s * 0.07, 1.19, 0.39], [s * 0.085, 1.2, 0.26], 0.02, 0.004, hornTip, 6);
  }

  // Tail flicks up over the rump.
  const tail = f.joint(0, 0.77, -0.44, root);
  f.bind(tail);
  f.rod([0, 0.77, -0.44], [0, 0.9, -0.49], 0.034, 0.01, belly, 5);

  // Legs: slim, darker toward the small dark hooves.
  const legs = [];
  for (const sz of [1, -1])
    for (const s of sides) {
      const x = s * 0.1,
        z = sz > 0 ? 0.25 : -0.29;
      const hip = f.joint(x, 0.54, z, root);
      f.bind(hip);
      f.rod([x, 0.54, z], [x, 0.29, z + (sz > 0 ? -0.01 : 0.015)], 0.05, 0.034, sz > 0 ? flank : back, 6);
      f.rod([x, 0.29, z + (sz > 0 ? -0.01 : 0.015)], [x, 0.07, z], 0.032, 0.026, points, 5);
      f.rod([x, 0.075, z], [x, 0.0, z + 0.008], 0.03, 0.034, hoof, 5);
      legs.push({ hip, front: sz > 0, s });
    }

  const mesh = f.rig();
  mesh.name = 'Goat';
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, root, neck, head, tail, legs };
}

function makeGoat(coat) {
  const key = coats[coat] ? coat : 'cream';
  if (!templates.has(key)) templates.set(key, buildGoat(key));
  const t = templates.get(key);
  const mesh = cloneSkinned(t.mesh);
  // clone() copies the bone hierarchy in the same order; map by traversal index.
  const src = [];
  t.mesh.traverse((o) => src.push(o));
  const dst = [];
  mesh.traverse((o) => dst.push(o));
  const map = new Map(src.map((o, i) => [o, dst[i]]));
  mesh.userData = {
    root: map.get(t.root),
    neck: map.get(t.neck),
    head: map.get(t.head),
    tail: map.get(t.tail),
    legs: t.legs.map((l) => ({ ...l, hip: map.get(l.hip) })),
  };
  return mesh;
}

function makeMeat() {
  const f = new Facets();
  f.joint(0, 0, 0);
  // A small haunch: deep red meat, a pale fat rim and a short bone end.
  f.oval(0, 0.1, 0, 0.15, 0.095, 0.22, 0x9e3f38, 8, 5);
  f.oval(0, 0.13, -0.02, 0.155, 0.07, 0.17, 0xb8534a, 8, 4);
  f.oval(0.02, 0.17, -0.04, 0.1, 0.035, 0.12, 0xead9bd, 7, 3);
  f.rod([0, 0.1, 0.18], [0, 0.12, 0.33], 0.035, 0.03, 0xe9dcc0, 6);
  f.oval(0, 0.125, 0.345, 0.05, 0.045, 0.04, 0xf1e6cf, 6, 4);
  const mesh = f.rig();
  mesh.castShadow = mesh.receiveShadow = true;
  const g = new T.Group();
  g.add(mesh);
  return g;
}

export function makeGoats(scene) {
  const goats = new Map();
  const meatMeshes = new Map();
  const poofMeshes = new Map();
  const poofGeo = new T.IcosahedronGeometry(0.5, 1);
  let bleatAt = 0;

  return function drawGoats(s, sea, dt, time, reduced, onBleat) {
    const seen = new Set();
    for (const g of s.goats || []) {
      seen.add(g.id);
      let entry = goats.get(g.id);
      if (!entry) {
        entry = { mesh: makeGoat(g.coat), phase: Math.random() * 6, graze: 0 };
        scene.add(entry.mesh);
        goats.set(g.id, entry);
      }
      const m = entry.mesh;
      const u = m.userData;
      const y = surface(g.x, g.z, sea);
      m.position.set(g.x, y, g.z);
      m.rotation.y = g.yaw;
      const moving = g.speed > 0.2;
      const fleeing = g.mode === 'flee';
      if (!reduced && moving) entry.phase += dt * (fleeing ? 14 : 7);
      const swing = reduced || !moving ? 0 : Math.sin(entry.phase) * (fleeing ? 0.7 : 0.5);
      for (const leg of u.legs) {
        const pair = leg.front === leg.s > 0 ? 1 : -1;
        leg.hip.rotation.x = swing * pair;
      }
      const grazing = g.mode === 'graze';
      const want = grazing ? 1 : 0;
      entry.graze += (want - entry.graze) * Math.min(1, dt * 4);
      const idle = reduced ? 0 : 1;
      const chew = grazing && !reduced ? Math.sin(time * 7 + entry.phase) * 0.05 : 0;
      // Grazing lowers the neck and head to the ground; a bleat lifts the head.
      u.neck.rotation.x = entry.graze * 0.8 + (g.bleat ? -0.25 : 0) + idle * 0.02 * Math.sin(time * 1.7 + entry.phase);
      u.head.rotation.x = entry.graze * 0.25 + chew + (g.bleat ? -0.2 : 0);
      u.head.rotation.y = idle * (1 - entry.graze) * 0.12 * Math.sin(time * 0.9 + entry.phase);
      u.tail.rotation.x = idle * 0.25 * Math.sin(time * (fleeing ? 14 : 5) + entry.phase) - (fleeing ? 0.4 : 0);
      const bob = !reduced && moving ? Math.abs(Math.sin(entry.phase)) * (fleeing ? 0.05 : 0.025) : 0;
      u.root.position.y = u.root.userData.pivot.y + bob;
      if (g.bleat && onBleat && time - bleatAt > 1.6) {
        bleatAt = time;
        onBleat(g);
      }
    }
    for (const [id, entry] of goats) {
      if (!seen.has(id)) {
        scene.remove(entry.mesh);
        goats.delete(id);
      }
    }

    const meatSeen = new Set();
    for (const piece of s.meat || []) {
      meatSeen.add(piece.id);
      let mesh = meatMeshes.get(piece.id);
      if (!mesh) {
        mesh = makeMeat();
        scene.add(mesh);
        meatMeshes.set(piece.id, mesh);
      }
      const k = piece.landed ? 1 : piece.flight;
      const x = piece.fromX + (piece.toX - piece.fromX) * k;
      const z = piece.fromZ + (piece.toZ - piece.fromZ) * k;
      const y0 = surface(piece.fromX, piece.fromZ, sea) + 1.2;
      const y1 = surface(piece.toX, piece.toZ, sea) + 0.02;
      const span = Math.hypot(piece.toX - piece.fromX, piece.toZ - piece.fromZ);
      const peak = Math.min(4.2, 1.2 + span * 0.12);
      mesh.position.set(x, y0 + (y1 - y0) * k + 4 * peak * k * (1 - k), z);
      if (!piece.landed && !reduced) mesh.rotation.y += dt * 7;
      else mesh.rotation.y = 0.4;
    }
    for (const [id, mesh] of meatMeshes) {
      if (!meatSeen.has(id)) {
        scene.remove(mesh);
        meatMeshes.delete(id);
      }
    }

    const poofSeen = new Set();
    for (const q of s.poofs || []) {
      poofSeen.add(q.id);
      let mesh = poofMeshes.get(q.id);
      if (!mesh) {
        mesh = new T.Mesh(
          poofGeo,
          new T.MeshBasicMaterial({ color: q.cause === 'hunted' ? 0xd8c7a6 : 0xfff6e6, transparent: true, opacity: 0.85, depthWrite: false })
        );
        scene.add(mesh);
        poofMeshes.set(q.id, mesh);
      }
      const k = Math.max(0, Math.min(1, q.age / 1.6));
      mesh.position.set(q.x, surface(q.x, q.z, sea) + 0.6 + k * 0.8, q.z);
      mesh.scale.setScalar(0.6 + k * 2.2);
      mesh.material.opacity = 0.85 * (1 - k);
    }
    for (const [id, mesh] of poofMeshes) {
      if (!poofSeen.has(id)) {
        scene.remove(mesh);
        mesh.material.dispose();
        poofMeshes.delete(id);
      }
    }
  };
}
