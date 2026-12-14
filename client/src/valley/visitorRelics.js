// Everything in the visitor's house faces +Z before placement. No part of
// this little collection belongs in the specimen list.
import * as T from 'three';
import { keepsakes } from '../../../server/valley/den.js';
import { Facets } from './facets.js';

const { sin, cos, PI } = Math;
const sides = [-1, 1];
const pitch = 0x170f14, walnut = 0x492722, umber = 0x724238, bark = 0x995e45;
const rust = 0x673d23, brass = 0xb77d36, gold = 0xe4b364, bone = 0xf2dbab, crimson = 0x991f36;

function candle(f, fires, x, y, z, h, r = 0.065) {
  f.oval(x, y + 0.014, z, r * 1.64, 0.027, r * 1.47, 0xc5a473, 7, 3);
  f.rod([x, y, z], [x, y + h, z], r * 1.08, r, 0xe5bf8f, 8);
  f.rod([x, y + h, z], [x, y + h + 0.025, z], r * 1.01, r * 0.91, 0xffcd75, 8);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.63 + x;
    const u = x + r * sin(a), v = z + r * cos(a);
    f.rod([u, y + h, v], [u, y + h * (0.72 + 0.24 * sin(i * 5 + h)), v], 0.022, 0.008, 0xffdda0);
  }
  f.rod([x, y + h + 0.024, z], [x, y + h + 0.073, z], 0.012, 0.006, pitch);
  fires.push(new T.Vector3(x, y + h + 0.05, z));
}

// A standing casket with the outer lid propped against the rock.
function casket(f, fires) {
  const outline = [[-0.3, 0], [0.3, 0], [0.536, 2.07], [0.307, 2.68], [-0.307, 2.68], [-0.536, 2.07]];
  const board = (x, z, k) => outline.map(([u, v]) => new T.Vector3(x + u * k, 1.34 + (v - 1.34) * k, z));
  const strip = (a, b, color) => {
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      f.tri(a[i], a[j], b[j], color, i % 2 ? 0.85 : 1);
      f.tri(a[i], b[j], b[i], color, i % 2 ? 0.85 : 1);
    }
  };
  const lid = -0.56, bed = 0.54;
  for (const x of [lid, bed]) {
    const front = x === lid ? 0.013 : 0.21;
    const back = board(x, -0.36, 1);
    const rim = board(x, front, 1);
    strip(back, rim, 0x2f1a1a);
    strip(rim, board(x, front + 0.027, 0.96), 0x835645);
    strip(board(x, front + 0.027, 0.96), board(x, front, 0.88), 0x341d19);
    strip(board(x, front, 0.88), board(x, -0.26, 0.83), x === lid ? pitch : 0x511123);
    const edge = board(x, front + 0.033, 0.935);
    for (let i = 0; i < 6; i++) {
      const a = edge[i], b = edge[(i + 1) % 6];
      f.rod(a.toArray(), b.toArray(), 0.012, 0.012, brass, 4);
      const n = Math.ceil(a.distanceTo(b) / 0.215);
      for (let k = 0; k < n; k++) {
        const p = a.clone().lerp(b, k / n);
        f.oval(p.x, p.y, p.z, 0.025, 0.025, 0.019, gold, 5, 3);
      }
    }
    const panel = board(x, x === lid ? 0 : -0.245, 0.91);
    for (let i = 1; i < 5; i++) {
      f.tri(panel[0], panel[i], panel[i + 1], x === lid ? 0x24171b : 0x440d1c);
      f.tri(back[0], back[i + 1], back[i], walnut);
    }
  }

  // Cracks run along the grain. Thirteen fresh cuts below a brass eclipse.
  for (let i = -3; i <= 3; i++) {
    const x = lid + i * 0.108;
    f.rod([x, Math.abs(i) === 3 ? 0.74 : 0.15, 0], [x, 2.52 - 0.055 * Math.abs(i), 0], 0.011, 0.005, pitch, 3);
    f.rod([x + 0.022, 0.91, 0], [x + 0.025, 1.64 + sin(i) * 0.52, 0], 0.006, 0.002, 0x64403a, 3);
  }
  for (const s of sides) {
    const x = lid + s * 0.16, y = s > 0 ? 1.955 : 0.595;
    f.rod([x, y + 0.205, 0.008], [x - 0.056, y, 0.008], 0.004, 0.014, pitch, 3);
    f.rod([x - 0.056, y, 0.008], [x - 0.03, y - 0.114, 0.008], 0.014, 0.003, pitch, 3);
    f.rod([x - 0.049, y, 0.01], [x + 0.037, y - 0.044, 0.01], 0.006, 0, 0x81513d, 3);
  }
  for (const [y, w] of [[0.4, 0.31], [2.09, 0.48]]) {
    f.box(lid, y, 0.022, w * 2, 0.093, 0.052, rust);
    for (const s of sides) f.oval(lid + s * (w - 0.049), y, 0.051, 0.042, 0.042, 0.023, brass, 6, 3);
  }
  f.rod([lid, 1.55, 0], [lid, 1.55, 0.057], 0.259, 0.235, gold, 18);
  f.rod([lid + 0.033, 1.61, 0.057], [lid + 0.033, 1.61, 0.079], 0.219, 0.218, pitch, 18);
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6;
    f.rod([lid + 0.24 * sin(a), 1.55 + 0.24 * cos(a), 0.02],
      [lid + 0.334 * sin(a), 1.55 + 0.334 * cos(a), 0.02], 0.021, 0, brass, 4);
  }
  f.rod([lid, 1.45, 0.086], [lid, 1.65, 0.086], 0.056, 0, crimson, 8);
  f.oval(lid, 1.45, 0.086, 0.057, 0.054, 0.057, crimson, 8, 4);
  for (let i = 0; i < 11; i++) {
    const x = lid + (i - 5) * 0.041 + 0.064 * (Math.floor(i / 4) - 1);
    f.rod([x, 0.77 + 0.016 * sin(i), 0.009], [x + 0.025, 0.93, 0.012], 0.011, 0.005, bone, 3);
  }
  for (const x of [lid - 0.194, lid + 0.033]) f.box(x, 0.85, 0.018, 0.228, 0.012, 0.008, bone, 0.46);

  // Faded wine-coloured quilt. Each row follows the taper of the casket.
  for (let j = 0; j < 10; j++) {
    const y = 0.245 + 0.225 * j;
    const w = 0.217 + y * 0.108;
    for (const i of [-1, 0, 1]) {
      f.oval(bed + i * w * 0.64, y, -0.217, w * 0.376, 0.137, 0.089, [0x8d1e36, 0x791a37, 0x9b2841][(j + i + 1) % 3], 7, 4);
    }
    for (const s of sides) f.oval(bed + s * w * 0.32, y + 0.11, -0.162, 0.019, 0.019, 0.023, brass, 5, 3);
  }
  f.oval(bed, 2.237, -0.116, 0.349, 0.24, 0.113, 0xbc9c7a, 10, 5);
  for (const s of sides) {
    f.oval(bed + s * 0.18, 2.214, -0.058, 0.039, 0.047, 0.057, 0x874738);
    f.rod([bed + s * 0.18, 2.22, -0.01], [bed + s * 0.155, 2.05, -0.06], 0.012, 0.005, 0x732639);
  }
  for (const x of [-0.8, 0.74]) {
    candle(f, fires, x, 0, 0.38, 0.46, 0.086);
    candle(f, fires, x + 0.18, 0, 0.435, 0.26);
    candle(f, fires, x - 0.18, 0, 0.41, 0.17);
  }
}

// Five hooks. One of the strings has been cut.
function puppets(f, fires, hinges) {
  const root = f.joint(0, 0, 0);
  for (const s of sides) {
    f.rod([s * 1.5, -0.04, 0], [s * 1.58, 2.76, -0.042], 0.125, 0.072, walnut, 7);
    f.box(s * 1.49, 0.058, 0.06, 0.26, 0.117, 0.79, umber);
    for (let i = 0; i < 4; i++) f.box(s * 1.57, 2.44 + i * 0.047, 0, 0.243, 0.032, 0.21, brass, s * i * 0.025);
  }
  f.box(0, 2.49, -0.095, 3.45, 0.27, 0.196, umber);
  f.box(0, 2.61, -0.084, 3.51, 0.042, 0.209, bark);
  f.box(0, 0.4, -0.06, 3.1, 0.168, 0.18, walnut);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.606;
    f.bind(root);
    f.rod([x, 2.49, 0], [x, 2.49, 0.155], 0.041, 0.063, brass, 6);
    const hook = f.joint(x, 2.49, 0.134, root);
    hinges.push(hook);
    const y = 1.75 + sin(i * 4.25) * 0.26;
    f.rod([x, 2.488, 0.129], [x, y + 0.131, 0.13], 0.01, 0.014, 0xe4b37f, 4);
    if (i === 1) {
      f.rod([x, y + 0.14, 0.13], [x + 0.054, y + 0.099, 0.14], 0.012, 0, 0xe4b37f);
      continue;
    }
    // Hand-hewn miners, each fitted with the same black eyes and hands.
    f.oval(x, y, 0.13, 0.14, 0.171, 0.118, 0xcd9861, 7, 4);
    f.oval(x, y + 0.101, 0.13, 0.17, 0.128, 0.15, 0xf7aa32, 8, 4);
    f.oval(x, y + 0.061, 0.163, 0.203, 0.025, 0.174, 0xffc354, 8, 3);
    f.rod([x, y + 0.12, 0.249], [x, y + 0.12, 0.295], 0.065, 0.057, pitch, 8);
    f.oval(x, y + 0.12, 0.3, 0.041, 0.042, 0.018, bone, 6, 4);
    f.box(x, y - 0.086, 0.244, 0.064, 0.016, 0.022, pitch);
    f.rod([x, y - 0.146, 0.13], [x, y - 0.475, 0.13], 0.098, 0.159, walnut, 6);
    f.box(x, y - 0.181, 0.135, 0.261, 0.061, 0.216, crimson);
    for (const s of sides) {
      f.oval(x + 0.05 * s, y - 0.019, 0.235, 0.033, 0.041, 0.022, pitch, 6, 4);
      f.rod([x + s * 0.122, y - 0.18, 0.13], [x + s * 0.19, y - 0.508, 0.167], 0.053, 0.035, bark);
      f.rod([x + s * 0.077, y - 0.451, 0.13], [x + s * 0.094, y - 0.697, 0.111], 0.063, 0.055, umber);
      f.box(x + s * 0.094, y - 0.704, 0.16, 0.144, 0.111, 0.21, pitch);
      for (let k = -1; k <= 2; k++) {
        f.rod([x + s * (0.181 + k * 0.018), y - 0.5, 0.169],
          [x + s * (0.17 + k * 0.029), y - 0.635 - (k === 0 ? 0.044 : 0), 0.228], 0.013, 0.004, bone, 4);
      }
    }
  }
  f.bind(root);
  for (let i = -2; i <= 2; i++) candle(f, fires, i * 0.18, 0, 0.276 + sin(i) * 0.055, 0.522 - Math.abs(i) * 0.166);
}


function supper(f, fires) {
  // Two place settings, only one chair with a back.
  for (const s of sides) {
    for (const z of [-0.38, 0.38]) {
      f.rod([s * 0.55, 0, z], [s * 0.49, 0.8, z], 0.05, 0.073, umber, 6);
      f.rod([s * 0.515, 0.56, z], [s * 0.51, 0.61, z], 0.086, 0.086, brass, 6);
    }
    f.box(0, 0.73, s * 0.404, 1.111, 0.15, 0.06, walnut);
    const x = s * 0.83;
    for (const u of sides) for (const v of sides) {
      f.rod([x + 0.189 * u, 0, 0.194 * v], [x + 0.144 * u, 0.49, 0.155 * v], 0.033, 0.046, umber, 5);
    }
    f.box(x, 0.47, 0, 0.463, 0.087, 0.477, walnut);
    f.oval(x, 0.526, 0, 0.232, 0.06, 0.233, 0x72162c);
  }
  for (const s of sides) {
    f.rod([1.02, 0.465, 0.193 * s], [1.075, 1.339, 0.193 * s], 0.043, 0.036, walnut);
    f.rod([1.075, 1.339, 0.193 * s], [1.084, 1.468, 0.193 * s], 0.058, 0, brass);
  }
  f.box(1.046, 1.021, 0, 0.057, 0.535, 0.383, umber, -0.06);
  f.oval(1.006, 1.02, 0, 0.044, 0.248, 0.158, 0x751633);
  for (let i = -2; i <= 2; i++) f.box(0, 0.81, i * 0.218, 1.3, 0.08, 0.214, i % 2 ? umber : bark);
  f.box(0, 0.853, 0, 0.436, 0.014, 1.104, 0x7f1535);
  for (const s of sides) {
    f.box(0, 0.686, s * 0.548, 0.438, 0.346, 0.016, 0x781533);
    f.box(0, 0.55, s * 0.551, 0.438, 0.021, 0.019, brass);
    for (let i = -3; i <= 3; i++) f.rod([i * 0.061, 0.518, s * 0.548], [i * 0.062, 0.456, s * 0.551], 0.013, 0.022, brass);

    const x = 0.417 * s;
    f.rod([x, 0.85, 0.037], [x, 0.884, 0.037], 0.132, 0.194, bone, 16);
    f.rod([x, 0.884, 0.037], [x, 0.894, 0.037], 0.194, 0.194, gold, 16);
    f.rod([x, 0.894, 0.037], [x, 0.897, 0.037], 0.178, 0.178, bone, 16);
    f.rod([x, 0.85, -0.3], [x, 0.875, -0.3], 0.084, 0.045, brass, 9);
    f.rod([x, 0.865, -0.3], [x, 1.005, -0.3], 0.018, 0.021, gold, 6);
    f.rod([x, 0.992, -0.3], [x, 1.127, -0.3], 0.039, 0.091, brass, 9);
    f.rod([x, 1.121, -0.3], [x, 1.14, -0.3], 0.095, 0.095, gold, 9);
    f.rod([x, 1.14, -0.3], [x, 1.143, -0.3], 0.083, 0.083, s > 0 ? 0xa0071a : pitch, 9);
  }
  for (let i = 0; i < 7; i++) {
    const r = 0.086 / (i + 1);
    f.oval(0.408 + sin(i * 1.8) * 0.115, 0.898, 0.046 + i * 0.042, r, 0.005, r, 0x83101c, 7, 3);
  }
  // The good china is out. A bowl of carved teeth sits between the plates.
  f.rod([0, 0.86, 0.243], [0, 0.976, 0.243], 0.09, 0.18, rust, 12);
  f.rod([0, 0.976, 0.243], [0, 0.996, 0.243], 0.184, 0.182, gold, 12);
  f.rod([0, 0.996, 0.243], [0, 0.999, 0.243], 0.166, 0.166, pitch, 12);
  for (let i = 0; i < 14; i++) {
    const r = 0.037 * Math.sqrt(i), x = r * sin(i * 2.4), z = 0.243 + r * cos(i * 2.4);
    f.oval(x, 1.014, z, 0.037, 0.046, 0.032, 0xfff2cf, 5, 3);
    f.rod([x, 1.033, z], [x + 0.042 * cos(i), 1.132 - i * 0.004, z + 0.038 * sin(i)], 0.027, 0, 0xfff2cf);
  }
  f.rod([0, 0.86, -0.24], [0, 0.929, -0.24], 0.143, 0.047, brass, 8);
  f.rod([0, 0.92, -0.24], [0, 1.197, -0.24], 0.028, 0.046, gold, 8);
  for (const i of [-1, 0, 1]) {
    const x = i * 0.188, y = i ? 1.092 : 1.211;
    if (i) f.rod([0, 0.967, -0.24], [x, y, -0.24], 0.025, 0.018, brass);
    f.rod([x, y - 0.026, -0.24], [x, y, -0.24], 0.043, 0.092, brass, 8);
    candle(f, fires, x, y, -0.24, 0.205 + 0.025 * i, 0.048);
  }
}

export function makeVisitorRelics(parent) {
  const hinges = [], wicks = [];
  const wood = new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 14, specular: 0x241612 });
  function place(build, id) {
    const { name, x, z, yaw } = keepsakes.find((k) => k.id === id);
    const f = new Facets(), fires = [];
    build(f, fires, hinges);
    const mesh = f.bones.length ? f.rig() : new T.Mesh(f.geometry(), wood);
    mesh.name = name;
    mesh.position.set(x, 0, z);
    mesh.rotation.y = yaw;
    parent.add(mesh);
    mesh.updateMatrix();
    for (const p of fires) wicks.push(p.applyMatrix4(mesh.matrix));
  }
  place(casket, 'coffin');
  place(puppets, 'roll');
  place(supper, 'supper');

  const flame = new Facets();
  flame.oval(0, 0.042, 0, 0.042, 0.056, 0.042, 0xffec99, 7, 4);
  flame.rod([0, 0.055, 0], [0.018, 0.174, 0], 0.042, 0, 0xff9d36, 7);
  const flames = new T.InstancedMesh(flame.geometry(),
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), wicks.length);
  flames.name = 'Candle flames';
  flames.instanceMatrix.setUsage(T.DynamicDrawUsage);
  parent.add(flames);

  const pose = new T.Object3D();
  let still = false;
  function animate(time, reduced) {
    if (still && reduced) return;
    still = reduced;
    const t = reduced ? 0 : time;
    for (let i = 0; i < hinges.length; i++) hinges[i].rotation.z = 0.036 * sin(1.5 * t + i * 2.1);
    for (let i = 0; i < wicks.length; i++) {
      pose.position.copy(wicks[i]);
      pose.rotation.z = 0.15 * sin(t * 6.1 + i * 3.7);
      pose.scale.y = 1 + 0.12 * sin(t * 8.5 + i * 2.3) + 0.08 * sin(t * 11.7 + i);
      pose.updateMatrix();
      flames.setMatrixAt(i, pose.matrix);
    }
    flames.instanceMatrix.needsUpdate = true;
  }
  animate(0, true);
  return animate;
}
