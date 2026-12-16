import * as T from 'three';
import { Facets } from './facets.js';

const iron = 0x364157, steel = 0x7892a2, brass = 0xffaa26, ink = 0x272032;
const lime = new T.Color(0xc5ff21).multiplyScalar(2.15);
const { sin, cos, PI } = Math, sides = [-1, 1];

// Crusty sulphur lips around two little overflow pools. The mineral glaze and
// the liquid in the freight jar use the same bright pigment, even at dusk.
export function acidSeep(f) {
  f.oval(0, 0.03, 0, 1.17, 0.53, 0.97, 0x543a45, 9, 4);
  for (let i = 0; i < 11; i++) {
    const a = i * 2 * PI / 11;
    const x = sin(a), z = cos(a);
    const h = 0.39 + 0.17 * sin(i * 4.31) + 0.49 * Math.max(0, -z);
    f.oval(x * 0.86, 0.07, z * 0.79, 0.41, h, 0.36, i % 3 ? 0x664d4c : 0x774635, 6, 4);
    f.oval(x * 0.8, h * 0.86, z * 0.7, 0.34, 0.16, 0.29, i % 2 ? 0xe69715 : 0xffc02a, 5, 3);
    // Angular, dark basalt with green fractures cutting all the way to
    // the liquid. Give the pick a solid lip to strike from either bank.
    const base = [x * 1.09, 0.06, z], lip = [x * 0.9, h * 0.6 + 0.49, z * 0.83];
    f.rod(base, lip, 0.269, 0.177, i % 2 ? 0x3b3447 : 0x544350, 5);
    const crack = [x * 1.22, lip[1] * 0.63, z * 1.16];
    f.rod([x * 1.32, 0.23, z * 1.25], crack, 0.017, 0.043, lime, 4);
    f.rod(crack, [lip[0] + x * 0.108, lip[1] + 0.021, lip[2] + z * 0.138], 0.044, 0.029, lime, 4);
  }
  f.oval(0, 0.54, 0, 0.87, 0.18, 0.71, 0x83bf05, 9, 4);
  f.oval(0.04, 0.61, 0.14, 0.73, 0.12, 0.61, lime, 9, 4);
  f.oval(0.21, 0.14, 0.91, 0.68, 0.13, 0.49, 0xe8ab26);
  f.oval(0.21, 0.19, 0.94, 0.59, 0.09, 0.42, lime);
  for (const x of [-0.09, 0.18, 0.37]) f.rod([x, 0.64, 0.48], [x + 0.04, 0.2, 0.96], 0.13, 0.08, lime);
  for (const [x, y, z, r] of [[-0.29, 0.69, 0.14, 0.2], [0.21, 0.7, 0.28, 0.13], [0.38, 0.25, 0.89, 0.09]]) {
    f.oval(x, y, z, r, r, r, 0xb4ef11, 7, 4);
    f.oval(x - r * 0.47, y + r * 0.72, z + r * 0.39, r * 0.24, r * 0.19, r * 0.22, 0xfffbb1, 5, 3);
  }
}

export function acidFizz(f) {
  for (let i = 0; i < 7; i++) {
    const r = 0.109 - i * 0.011;
    f.oval(0.31 * sin(i * 2.4), 0.98 + i * 0.22, 0.31 * cos(i * 2.4), r, r, r, i % 2 ? 0xffdf48 : lime, 6, 4);
  }
}

function hopper() {
  const f = new Facets();
  f.box(0, 0.66, 0, 2.11, 0.19, 2.3, ink);
  f.box(0, 0.81, 0, 1.97, 0.12, 2.04, iron);
  for (const s of sides) {
    // Flared steel sides and a brass hazard stripe across each end.
    f.box(s * 1.07, 1.17, 0, 0.14, 0.91, 2.25, 0x526177, -s * 0.31);
    f.box(s * 1.22, 1.62, 0, 0.23, 0.14, 2.48, brass);
    f.box(0, 1.16, s * 1.07, 2.06, 0.83, 0.14, 0xa53824);
    f.box(0, 1.62, s * 1.14, 2.47, 0.14, 0.2, brass);
    f.box(0, 1.16, s * 1.15, 1.69, 0.34, 0.04, ink);
    for (let i = -2; i <= 2; i++) f.box(i * 0.33, 1.16, s * 1.18, 0.16, 0.4, 0.04, brass, -0.62);
    f.box(0, 0.54, s * 1.19, 0.63, 0.21, 0.18, steel);
    for (const k of sides) {
      f.box(s * 1.07, 1.16, k * 1.11, 0.27, 0.91, 0.22, iron, -s * 0.31);
      f.rod([s * 0.99, 0.94, k * 1.2], [s * 0.99, 0.94, k * 1.26], 0.07, 0.05, steel);
      f.rod([s * 1.14, 1.43, k * 1.2], [s * 1.14, 1.43, k * 1.26], 0.07, 0.05, steel);
    }
  }
  return f.geometry();
}

function axle() {
  const f = new Facets();
  f.rod([-1.15, 0, 0], [1.15, 0, 0], 0.13, 0.13, iron, 8);
  for (const s of sides) {
    f.rod([s * 1.04, 0, 0], [s * 1.22, 0, 0], 0.37, 0.37, ink, 12);
    f.rod([s * 1.22, 0, 0], [s * 1.25, 0, 0], 0.29, 0.27, steel, 12);
    f.rod([s * 1.25, 0, 0], [s * 1.32, 0, 0], 0.13, 0.09, brass, 6);
    for (const k of sides) f.box(s * 1.26, k * 0.18, 0, 0.04, 0.14, 0.074, iron);
  }
  return f.geometry();
}

function carboy() {
  const f = new Facets();
  f.oval(0, 1.64, 0, 0.92, 0.82, 0.92, lime, 12, 8);
  f.rod([0, 2.23, 0], [0, 2.56, 0], 0.47, 0.38, 0x94c12a, 12);
  f.rod([0, 2.49, 0], [0, 2.71, 0], 0.52, 0.52, iron, 12);
  f.rod([0, 2.7, 0], [0, 2.77, 0], 0.47, 0.42, brass, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * PI / 4;
    const belt = (r, h) => [r * sin(a), h, r * cos(a)];
    f.rod(belt(0.87, 1.41), belt(0.75, 2.17), 0.06, 0.055, iron);
    f.rod(belt(0.75, 2.17), belt(0.41, 2.51), 0.056, 0.056, iron);
  }
  return f.geometry();
}

export function freightCart(hub) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.defines = { VALLEY_CART: 1 };
  const cart = new T.Mesh(hopper(), material);
  cart.name = 'Time lift cart';
  cart.castShadow = cart.receiveShadow = true;
  cart.visible = false;
  hub.add(cart);
  const cargo = new T.Mesh(carboy(), material);
  cargo.name = 'First Acid';
  cargo.castShadow = true;
  const wheels = axle();
  const axles = sides.map(s => {
    const pair = new T.Mesh(wheels, material);
    pair.position.set(0, 0.46, s * 0.76);
    return pair;
  });
  cart.add(cargo, ...axles);
  let previous, sent = -Infinity;
  return (node, s, t) => {
    const at = s.home?.lastShipment?.at ?? null;
    // Animate a newly acknowledged shipment once. Old receipts on a join,
    // a skipped arrival or a reduced-motion frame must never send the cart.
    if (!node || !t) sent = -Infinity;
    else if (previous !== undefined && at != null && at !== previous && at <= s.time && s.time - at < 2) sent = t;
    previous = at;
    cart.visible = !!node;
    if (!node) return;
    const elapsed = t - sent;
    if (elapsed >= 1.26 && elapsed < 1.59) {
      cart.visible = false;
      return;
    }
    const leaving = elapsed < 1.26;
    const travel = leaving ? 4.63 * (elapsed / 1.26) ** 2 : 0;
    cart.position.set(node.x, Math.min(0.22, Math.max(0, travel - 1.94) * 0.2), node.z + travel);
    cart.scale.setScalar(leaving ? Math.min(1, (1.26 - elapsed) * 5) : 1);
    for (const pair of axles) pair.rotation.x = travel / 0.37;
    cargo.visible = leaving || !!s.home?.acid?.loaded;
  };
}
