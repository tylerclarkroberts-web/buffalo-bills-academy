import * as T from 'three';
import { Facets } from './facets.js';
import { height, waterDepth, surface, distance } from '../../../server/valley/land.js';

const { sin, cos, PI, min, max } = Math;
const ivory = 0xc5b596,
  dark = 0x482320;
function skeleton() {
  const f = new Facets();
  for (let i = 0; i < 15; i++) {
    const z = i * 0.32 - 2,
      y = 0.45 + 0.37 * sin(i * 0.29),
      x = 0.13 * cos(i * 0.33);
    f.oval(x, y, z, 0.15, 0.11, 0.23, ivory);
    f.rod([x, y, z], [x + 0.12, y + 0.24, z + 0.08], 0.085, 0.018, 0x9c865d);
    if (i < 2 || i > 10 || i === 6) continue;
    for (const side of [-1, 1]) {
      const w = side * (0.51 + 0.27 * sin(i * 0.32));
      const broken = (side === 1 && i > 7) || i === 5;
      f.rod([x, y, z], [w * 0.65, y + 0.18, z + 0.06], 0.063, 0.069, ivory);
      f.rod([w * 0.65, y + 0.18, z + 0.06], [w, y - 0.04, z + 0.16], 0.069, 0.055, ivory);
      f.rod(
        [w, y - 0.04, z + 0.16],
        [w * 0.84, broken ? y - 0.28 : 0.14, z + 0.35],
        0.055,
        0.022,
        broken ? 0x926447 : ivory
      );
    }
  }
  f.oval(0.02, 0.33, -2.14, 0.46, 0.34, 0.5, ivory);
  f.oval(0, 0.165, -2.6, 0.226, 0.14, 0.48, 0x98896c);
  for (const side of [-1, 1]) {
    f.oval(side * 0.35, 0.36, -2.32, 0.135, 0.14, 0.201, 0x372f29);
    f.rod([side * 0.31, 0.15, 1.25], [side * 1.33, 0.09, 1.72], 0.154, 0.09, ivory);
    f.rod([side * 1.33, 0.09, 1.72], [side * 1.57, 0.066, 0.63], 0.099, 0.068, ivory);
  }
  return f;
}
function tissue() {
  const f = new Facets();
  for (let i = 0; i < 13; i++) {
    f.oval(0.22 * sin(i * 4), 0.23 + 0.11 * cos(i), i * 0.23 - 1.2, 0.42, 0.33, 0.46, i % 3 === 0 ? 0x84362d : dark, 9);
    f.rod([0, 0.2, i * 0.18 - 1], [sin(i) * 0.95, 0.026, i * 0.21 - 0.96], 0.14, 0.033, i % 2 ? 0xa88965 : 0x7f1911);
  }
  return f;
}
function hardhat() {
  const f = new Facets();
  f.oval(0, 0.17, 0, 0.27, 0.205, 0.265, 0xd38921, 12, 6);
  f.oval(0, 0.133, 0.034, 0.3, 0.039, 0.345, 0xdd952c, 12, 4);
  f.oval(0, 0.235, 0.247, 0.087, 0.091, 0.06, 0x291b17);
  f.oval(0, 0.235, 0.282, 0.061, 0.064, 0.03, 0xcfc6a2);
  f.rod([-0.32, 0.016, 0.08], [0.24, 0.08, 0.24], 0.066, 0.11, 0x60201c);
  return f;
}
function carrionFly() {
  const f = new Facets();
  f.oval(0, 0, 0, 0.048, 0.043, 0.098, 0x181514, 5, 3);
  for (const j of [-1, 1]) f.oval(j * 0.054, 0.04, -0.012, 0.032, 0.015, 0.073, 0x83896c, 5, 3);
  return f;
}
function signs() {
  const f = new Facets();
  f.oval(0, 0, 0, 0.39, 0.012, 0.43, 0xffffff, 7, 3);
  for (let i = -1; i <= 1; i++) f.rod([0.22 * i, 0, 0.18], [0.6 * i, 0, i ? 0.75 : 1], 0.13, 0.008, 0xffffff);
  return f;
}
function stain() {
  const f = new Facets();
  f.oval(0, 0, 0, 1, 0.02, 1, 0xffffff, 9, 3);
  return f;
}

// Reuse six draw calls for the entire valley's visible remains. The server
// sends only their origins and dates. No client object can become a pickup.
export function aftermath(scene) {
  const parts = [],
    pen = new T.Object3D(),
    color = new T.Color();
  function part(shape, count, ground = false) {
    const mat = ground
      ? new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.69, depthWrite: false })
      : new T.MeshLambertMaterial({ vertexColors: true });
    const mesh = new T.InstancedMesh(shape().geometry(), mat, count);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = !ground;
    parts.push(mesh);
    scene.add(mesh);
    return (x, y, z, yaw, w, h = w, d = w, tint) => {
      if (mesh.count === count) return;
      pen.position.set(x, y, z);
      pen.rotation.set(0, yaw, 0);
      if (ground) {
        const dx = height(x + 0.21, z) - height(x - 0.21, z),
          dz = height(x, z + 0.21) - height(x, z - 0.21);
        pen.rotateOnWorldAxis(xAxis, Math.atan2(-dz, 0.42));
        pen.rotateOnWorldAxis(zAxis, Math.atan2(dx, 0.42));
      }
      pen.scale.set(w, h, d);
      pen.updateMatrix();
      if (tint != null) mesh.setColorAt(mesh.count, color.setHex(tint));
      mesh.setMatrixAt(mesh.count++, pen.matrix);
    };
  }
  const xAxis = new T.Vector3(1, 0, 0),
    zAxis = new T.Vector3(0, 0, 1);
  const ribs = part(skeleton, 16),
    meat = part(tissue, 16),
    hat = part(hardhat, 16),
    flies = part(carrionFly, 96),
    print = part(signs, 72, true),
    paint = part(stain, 320, true);
  const tracks = [],
    last = new Map();
  let stamp = 0;
  function trail(d, t, sea) {
    const prior = last.get(d.id);
    const scale = d.pack ? 0.26 : d.species === 'brontosaurus' ? 0.83 : 0.56;
    if (prior && distance(prior, d) < scale * 4.1) return;
    const side = prior ? -prior.side : 1;
    last.set(d.id, { x: d.x, z: d.z, side });
    if (!prior || distance(prior, d) > 12 || d.swimming || d.fade < 0.65) return;
    const x = d.x + cos(d.yaw) * side * scale,
      z = d.z + sin(d.yaw) * side * scale;
    if (waterDepth(x, z, sea) > 0.03) return;
    tracks.push({
      x,
      z,
      scale,
      y: height(x, z) + 0.032,
      yaw: -d.yaw + PI,
      until: t + 30,
      blood: d.wounded && side < 0,
    });
    if (tracks.length > 72) tracks.shift();
  }
  return {
    update(s, me, time, low, hidden) {
      for (const mesh of parts) mesh.count = 0;
      const t = s.time;
      if (stamp !== t) {
        stamp = t;
        for (const id of last.keys()) if (!s.dinosaurs?.some((d) => d.id === id)) last.delete(id);
        for (const d of s.dinosaurs || []) if (distance(me, d) < 65) trail(d, t, s.sea);
        while (tracks[0]?.until <= t) tracks.shift();
      }
      if (!hidden)
        for (const a of tracks) {
          if (distance(a, me) > (low ? 19 : 42)) continue;
          const k = a.scale * min(1, (a.until - t) * 0.25);
          print(a.x, a.y, a.z, a.yaw, k, 0.4, k, 0x2e2018);
          if (a.blood) {
            paint(a.x, a.y + 0.006, a.z, a.yaw, 0.25 * k, 0.3, 0.38 * k, 0x700e0e);
            const x = a.x + sin(a.yaw) * k * 0.65,
              z = a.z + cos(a.yaw) * k * 0.65;
            paint(x, height(x, z) + 0.031, z, a.yaw, 0.09 * k, 0.3, 0.14 * k, 0x8a1811);
          }
        }
      if (!hidden)
        for (const site of s.remains || []) {
          const { x, z, yaw, kind } = site;
          const range = distance(me, site);
          const age = T.MathUtils.clamp((t - site.at) / (site.until - site.at), 0, 1);
          const k = min(1, (site.until - t) * 0.2, (72 - range) * 0.12);
          if (k <= 0) continue;
          const grazer = kind === 'grazer',
            miner = kind === 'miner';
          const water = waterDepth(x, z, s.sea) > 0.3;
          const floor = surface(x, z, s.sea);
          const pull = s.dinosaurs?.find((d) => d.meal === site.id);
          const tug = pull ? 0.22 * sin(time * 5) : 0;
          if (grazer) ribs(x, floor, z, -yaw, k);
          if (miner)
            hat(
              x - sin(yaw) * 0.85,
              floor + 0.025 + (water ? 0.064 * sin(time * 2) : 0),
              z + cos(yaw) * 0.85,
              -yaw + 0.7,
              k
            );
          const size = k * (grazer ? 1.25 : miner ? 0.38 : 0.3) * max(0.035, 1 - age * 1.3);
          if (size > 0.03) meat(x + sin(yaw) * tug, floor, z - cos(yaw) * tug, -yaw, size, size, size);
          if (range > (low ? 19 : 42)) continue;
          if (!water) {
            const b = age > 0.48 ? 0x391f17 : 0x650c0c;
            for (let i = 0; i < (grazer ? 18 : 12); i++) {
              const back = 0.21 * i + sin(i * 38) * 0.28;
              const off = sin(i * 1.37) * 0.15 + cos(i * 42) * 0.17;
              const px = x + sin(yaw) * back + cos(yaw) * off,
                pz = z - cos(yaw) * back + sin(yaw) * off;
              const w = k * (i < 3 ? 0.54 : 0.06 + 0.077 * sin(i) ** 2);
              paint(px, height(px, pz) + 0.031, pz, -yaw, w, 0.45, w * 1.7, b);
            }
          }
          if (!water && age > 0.025 && age < 0.88)
            for (let i = 0; i < (low ? 4 : 10); i++) {
              const theta = i * 3.95 + time * (1.6 + i * 0.062);
              const r = (0.46 + sin(i * 5 + time) * 0.29) * (grazer ? 1.9 : 0.94);
              const y = floor + (grazer ? 0.6 : 0.23) + 0.2 * cos(time * 2 + i) + 0.1 * sin(theta);
              flies(x + cos(theta) * r, y, z + sin(theta) * r, -theta, k * 0.88);
            }
        }
      for (const mesh of parts) {
        mesh.visible = mesh.count > 0;
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
        if (mesh.count && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of parts) mesh.dispose();
    },
  };
}
