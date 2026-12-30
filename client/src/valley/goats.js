// Lightweight low-poly goats, Goat Meat parcels, poofs for Shaft 13.
import * as T from 'three';
import { surface } from '../../../server/valley/land.js';

const coats = {
  cream: 0xf1e6cf,
  grey: 0xb9b3a8,
  brown: 0x9a7350,
};
const dark = 0x3b2f26;

function makeGoat(coat) {
  const g = new T.Group();
  const fur = new T.MeshLambertMaterial({ color: coats[coat] || coats.cream });
  const horn = new T.MeshLambertMaterial({ color: 0x6b5a45 });
  const body = new T.Mesh(new T.BoxGeometry(0.52, 0.46, 0.95), fur);
  body.position.y = 0.62;
  body.castShadow = true;
  g.add(body);
  const neck = new T.Mesh(new T.BoxGeometry(0.26, 0.36, 0.26), fur);
  neck.position.set(0, 0.86, 0.46);
  neck.rotation.x = -0.35;
  g.add(neck);
  const head = new T.Group();
  head.position.set(0, 1.02, 0.6);
  const skull = new T.Mesh(new T.BoxGeometry(0.26, 0.24, 0.4), fur);
  head.add(skull);
  const muzzle = new T.Mesh(new T.BoxGeometry(0.18, 0.15, 0.14), new T.MeshLambertMaterial({ color: 0xd9c3a5 }));
  muzzle.position.set(0, -0.05, 0.25);
  head.add(muzzle);
  for (const side of [-1, 1]) {
    const h = new T.Mesh(new T.ConeGeometry(0.045, 0.3, 5), horn);
    h.position.set(side * 0.09, 0.22, -0.06);
    h.rotation.x = -0.55;
    head.add(h);
    const ear = new T.Mesh(new T.BoxGeometry(0.16, 0.05, 0.08), fur);
    ear.position.set(side * 0.19, 0.05, -0.04);
    ear.rotation.z = side * 0.35;
    head.add(ear);
    const eye = new T.Mesh(new T.BoxGeometry(0.04, 0.04, 0.02), new T.MeshBasicMaterial({ color: dark }));
    eye.position.set(side * 0.135, 0.03, 0.1);
    head.add(eye);
  }
  const beard = new T.Mesh(new T.ConeGeometry(0.05, 0.16, 4), horn);
  beard.position.set(0, -0.18, 0.2);
  beard.rotation.x = Math.PI;
  head.add(beard);
  g.add(head);
  const legs = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const leg = new T.Mesh(new T.BoxGeometry(0.1, 0.42, 0.1), fur);
    leg.position.set(sx * 0.17, 0.21, sz * 0.32);
    g.add(leg);
    legs.push(leg);
  }
  const tail = new T.Mesh(new T.BoxGeometry(0.08, 0.16, 0.06), fur);
  tail.position.set(0, 0.82, -0.5);
  tail.rotation.x = -0.6;
  g.add(tail);
  g.scale.setScalar(1.35);
  g.userData = { head, legs, body };
  return g;
}

export function makeGoats(scene) {
  const goats = new Map();
  const meatMeshes = new Map();
  const poofMeshes = new Map();
  const meatGeo = new T.BoxGeometry(0.42, 0.2, 0.3);
  const meatMat = new T.MeshLambertMaterial({ color: 0xb5544a });
  const wrapMat = new T.MeshLambertMaterial({ color: 0xe9dcc0 });
  const poofGeo = new T.IcosahedronGeometry(0.5, 1);
  let bleatAt = 0;

  return function drawGoats(s, sea, dt, time, reduced, onBleat) {
    const seen = new Set();
    for (const g of s.goats || []) {
      seen.add(g.id);
      let entry = goats.get(g.id);
      if (!entry) {
        entry = { mesh: makeGoat(g.coat), phase: Math.random() * 6 };
        scene.add(entry.mesh);
        goats.set(g.id, entry);
      }
      const m = entry.mesh;
      const y = surface(g.x, g.z, sea);
      m.position.set(g.x, y, g.z);
      m.rotation.y = g.yaw;
      const moving = g.speed > 0.2;
      if (!reduced && moving) entry.phase += dt * (g.mode === 'flee' ? 14 : 7);
      const swing = reduced || !moving ? 0 : Math.sin(entry.phase) * 0.55;
      const legs = m.userData.legs;
      legs[0].rotation.x = swing;
      legs[3].rotation.x = swing;
      legs[1].rotation.x = -swing;
      legs[2].rotation.x = -swing;
      const head = m.userData.head;
      const grazing = g.mode === 'graze';
      const want = grazing ? 0.95 : g.bleat ? -0.35 : 0.05;
      head.rotation.x += (want - head.rotation.x) * Math.min(1, dt * 5);
      m.userData.body.position.y = 0.62 + (!reduced && moving ? Math.abs(Math.sin(entry.phase)) * 0.04 : 0);
      if (g.bleat && onBleat && time - bleatAt > 1.6) {
        bleatAt = time;
        onBleat(g);
      }
    }
    for (const [id, entry] of goats) {
      if (!seen.has(id)) {
        scene.remove(entry.mesh);
        entry.mesh.traverse((o) => {
          o.geometry?.dispose?.();
        });
        goats.delete(id);
      }
    }

    const meatSeen = new Set();
    for (const piece of s.meat || []) {
      meatSeen.add(piece.id);
      let mesh = meatMeshes.get(piece.id);
      if (!mesh) {
        mesh = new T.Group();
        const base = new T.Mesh(meatGeo, meatMat);
        const wrap = new T.Mesh(new T.BoxGeometry(0.46, 0.08, 0.1), wrapMat);
        wrap.position.y = 0.08;
        mesh.add(base, wrap);
        mesh.castShadow = true;
        scene.add(mesh);
        meatMeshes.set(piece.id, mesh);
      }
      const u = piece.landed ? 1 : piece.flight;
      const x = piece.fromX + (piece.toX - piece.fromX) * u;
      const z = piece.fromZ + (piece.toZ - piece.fromZ) * u;
      const y0 = surface(piece.fromX, piece.fromZ, sea) + 1.2;
      const y1 = surface(piece.toX, piece.toZ, sea) + 0.12;
      const span = Math.hypot(piece.toX - piece.fromX, piece.toZ - piece.fromZ);
      const peak = Math.min(4.2, 1.2 + span * 0.12);
      mesh.position.set(x, y0 + (y1 - y0) * u + 4 * peak * u * (1 - u), z);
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
