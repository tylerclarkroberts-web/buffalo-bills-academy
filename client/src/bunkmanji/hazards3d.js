// The five hauntings as low-poly things that are almost right. Shared by Shaft 7 and the valley.
// Local frame: the miner stands at the origin and the thing comes in from +z, facing him (-z).
import * as THREE from 'three';
import { HAZARD_MS, STRIKE_MS } from '../../../server/engine/bunkmanji.js';

const STRIKE = STRIKE_MS / 1000, END = HAZARD_MS / 1000;
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Stop-motion time: nothing here moves quite continuously. */
const jerk = (t, fps = 9) => Math.floor(t * fps) / fps;

const skin = (color, glow = 0.22) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); parent.add(m); return m;
}
const box = (parent, w, h, d, mat, x, y, z) => mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const ball = (parent, r, mat, x, y, z, seg = 10) => mesh(parent, new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)), mat, x, y, z);
/** A thin limb hung from a shoulder: rotate the returned pivot. */
function limb(parent, length, radius, mat, x, y, z) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  mesh(pivot, new THREE.CylinderGeometry(radius, radius * 0.6, length, 6), mat, 0, -length / 2, 0);
  return pivot;
}

/** A face that is nearly a person's: waxy, lidless, wet-eyed, and grinning with too many small square teeth. */
export function uncannyFace({ base = '#e8d3c4', eyes = 1, grin = true, moustache = false, iris = '#3a2a1c' } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const shade = g.createRadialGradient(64, 56, 8, 64, 64, 70);
  shade.addColorStop(0, base); shade.addColorStop(0.72, base); shade.addColorStop(1, '#6b5149');
  g.fillStyle = shade; g.beginPath(); g.ellipse(64, 64, 54, 62, 0, 0, Math.PI * 2); g.fill();
  for (const [x, lift] of [[42, 0], [87, 2]]) { // not quite level
    g.fillStyle = 'rgba(90,40,40,.35)'; g.beginPath(); g.ellipse(x, 50 - lift, 19 * eyes, 15 * eyes, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f7f4ee'; g.beginPath(); g.ellipse(x, 50 - lift, 16 * eyes, 12 * eyes, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = iris; g.beginPath(); g.arc(x, 50 - lift, 5.5 * eyes, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(x, 50 - lift, 2.6 * eyes, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 2.5, 47 - lift, 1.8, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(80,45,40,.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(64, 56); g.lineTo(60, 74); g.lineTo(68, 76); g.stroke();
  if (grin) {
    g.fillStyle = '#2a0c0e'; g.beginPath(); g.moveTo(22, 82); g.quadraticCurveTo(64, 96, 106, 80); g.quadraticCurveTo(64, 126, 22, 82); g.fill();
    g.fillStyle = '#efe8d8';
    for (let i = 0; i < 13; i++) { const x = 28 + i * 5.6, top = 84 + Math.sin((i / 12) * Math.PI) * 6; g.fillRect(x, top, 4.6, 8); g.fillRect(x + 1, top + 13 + Math.sin((i / 12) * Math.PI) * 4, 4.4, 6); }
  } else { g.strokeStyle = '#4a1f1c'; g.lineWidth = 4; g.beginPath(); g.moveTo(36, 90); g.quadraticCurveTo(64, 100, 92, 90); g.stroke(); }
  if (moustache) { g.fillStyle = '#2a1a10'; g.beginPath(); g.moveTo(64, 78); g.bezierCurveTo(40, 68, 22, 92, 6, 68); g.bezierCurveTo(20, 104, 52, 92, 64, 84); g.bezierCurveTo(76, 92, 108, 104, 122, 68); g.bezierCurveTo(106, 92, 88, 68, 64, 78); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** The face on a shallow dome looking down -z. */
function face(parent, r, options, x, y, z) {
  const m = mesh(parent, new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ map: uncannyFace(options), transparent: true, side: THREE.DoubleSide }), x, y, z);
  m.rotation.y = Math.PI;
  return m;
}

function monkey() {
  const g = new THREE.Group(), fur = skin('#3b2a22', 0.12), flesh = skin('#d9bfae', 0.3);
  box(g, 0.2, 0.34, 0.14, fur, 0, 0.17, 0);
  const head = new THREE.Group(); head.position.set(0, 0.52, -0.02); g.add(head);
  ball(head, 0.15, fur, 0, 0, 0.03).scale.y = 1.15;
  face(head, 0.14, { base: '#eadbd0' }, 0, 0, -0.135);
  for (const s of [-1, 1]) ball(head, 0.05, flesh, s * 0.16, 0.01, 0); // ears set like a person's
  const arms = [-1, 1].map((s) => {
    const a = limb(g, 0.55, 0.028, fur, s * 0.13, 0.32, 0);
    for (let f = -2; f <= 2; f++) box(a, 0.01, 0.12, 0.01, flesh, f * 0.016, -0.6, 0); // long fingers
    return a;
  });
  return { g, head, arms };
}

function copCar() {
  const g = new THREE.Group(), white = skin('#d9d6cc', 0.25), black = skin('#15161b', 0.1);
  box(g, 1.25, 0.34, 1.7, black, 0, 0.42, 0);
  box(g, 1.27, 0.2, 0.7, white, 0, 0.5, 0.05); // the white doors
  box(g, 1.1, 0.05, 0.75, white, 0, 1.06, 0.22);
  for (const [x, z] of [[-0.52, -0.12], [0.52, -0.12], [-0.52, 0.58], [0.52, 0.58]]) box(g, 0.05, 0.48, 0.05, black, x, 0.82, z);
  for (const x of [-0.62, 0.62]) for (const z of [-0.55, 0.55]) mesh(g, new THREE.CylinderGeometry(0.23, 0.23, 0.14, 10), black, x, 0.23, z).rotation.z = Math.PI / 2;
  for (const x of [-0.42, 0.42]) ball(g, 0.085, flat('#fff6d0'), x, 0.46, -0.86);
  const lamps = [['#ff2030', -0.2], ['#2a55ff', 0.2]].map(([c, x]) => box(g, 0.34, 0.11, 0.18, flat(c), x, 1.14, 0.2));
  const beams = [['#ff2030', -0.3], ['#2a55ff', 0.3]].map(([c, x]) => { const l = new THREE.PointLight(c, 0, 5, 1.6); l.position.set(x, 1.4, 0); g.add(l); return l; });
  const driver = monkey(); driver.g.position.set(-0.24, 0.55, -0.02); g.add(driver.g);
  driver.arms.forEach((a) => (a.rotation.x = 1.25));
  mesh(g, new THREE.TorusGeometry(0.15, 0.022, 6, 14), black, -0.24, 0.72, -0.34);
  const roof = monkey(); roof.g.position.set(0.18, 1.08, 0.3); roof.g.scale.setScalar(0.95); g.add(roof.g);
  const hang = monkey(); hang.g.position.set(0.7, 0.72, 0.12); hang.g.rotation.z = -0.9; g.add(hang.g);
  const all = [driver, roof, hang];
  return {
    g,
    animate(t) {
      const on = Math.floor(t * 7) % 2;
      lamps[0].visible = !!on; lamps[1].visible = !on; beams[0].intensity = on ? 6 : 0; beams[1].intensity = on ? 0 : 6;
      all.forEach((m, i) => { // heads snap to a new wrong angle and hold it
        const n = Math.floor(t * 2.3 + i * 0.7);
        m.head.rotation.z = Math.sin(n * 12.9 + i) * 0.9; m.head.rotation.y = Math.sin(n * 7.3 + i) * 0.25;
      });
      roof.arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (2.3 + Math.sin(jerk(t, 7) * 9) * 0.5)));
      hang.arms[0].rotation.x = 1.6 + Math.sin(jerk(t) * 11) * 0.7;
    },
  };
}

function beast(kind, i) {
  const g = new THREE.Group(), hide = skin(['#4a3f3a', '#35281f', '#54545c'][kind], 0.14), pale = skin('#cbb8aa', 0.25);
  ball(g, 0.34, hide, 0, 0.72, 0.1, 8).scale.set(0.9, 0.95, 1.4);
  ball(g, 0.28, hide, 0, 0.98, -0.12, 8); // the hump
  const head = new THREE.Group(); head.position.set(0, 0.74, -0.52); g.add(head);
  box(head, 0.32, 0.34, 0.3, hide, 0, 0, 0);
  for (const s of [-1, 1]) { // big wet eyes, both facing front
    ball(head, 0.066, flat('#e9e2d6'), s * 0.09, 0.05, -0.15);
    ball(head, 0.048, flat('#050303'), s * 0.09, 0.05, -0.2);
    ball(head, 0.012, flat('#ffffff'), s * 0.09 - 0.02, 0.075, -0.248, 6);
  }
  for (let k = -3; k <= 3; k++) box(head, 0.028, 0.045, 0.02, pale, k * 0.034, -0.12, -0.155); // teeth no animal has
  if (kind === 2) limb(head, 0.55, 0.06, hide, 0, -0.04, -0.17).rotation.x = -0.15;
  else if (kind === 0) mesh(head, new THREE.ConeGeometry(0.06, 0.28, 6), pale, 0, 0.2, -0.12).rotation.x = -0.6;
  else for (const s of [-1, 1]) mesh(head, new THREE.ConeGeometry(0.045, 0.26, 6), pale, s * 0.2, 0.18, 0).rotation.z = -s * 0.8;
  const legs = [[-0.2, -0.25], [0.2, -0.25], [-0.2, 0.42], [0.2, 0.42]].map(([x, z]) => {
    const hip = limb(g, 0.36, 0.08, hide, x, 0.66, z), knee = limb(hip, 0.36, 0.055, hide, 0, -0.34, 0);
    return { hip, knee };
  });
  return {
    g,
    animate(t) {
      legs.forEach((l, k) => { const p = jerk(t, 14) * 13 + k * 2.1 + i * 1.3; l.hip.rotation.x = Math.sin(p) * 0.65; l.knee.rotation.x = -Math.max(0, Math.sin(p + 1.2)) * 0.9; }); // knees bend the wrong way
      g.position.y = Math.abs(Math.sin(jerk(t, 11) * 9 + i)) * 0.07;
      head.rotation.z = Math.sin(Math.floor(t * 3 + i) * 5.1) * 0.35;
    },
  };
}

function stampede() {
  const g = new THREE.Group();
  const herd = [[-0.42, 0, 0], [0.46, 0.55, 1], [-0.3, 1.5, 2], [0.4, 2.1, 0], [0, 3.1, 1]].map(([x, z, k], i) => {
    const b = beast(k, i); b.g.position.set(x, 0, z); g.add(b.g); return b;
  });
  const dust = Array.from({ length: 26 }, (_, i) => ball(g, 0.09 + (i % 4) * 0.035, flat('#8a7a66', { transparent: true, opacity: 0.28, depthWrite: false }), Math.sin(i * 7.7) * 0.8, 0.12, (i % 13) * 0.3, 6));
  const lamp = new THREE.PointLight('#ffb060', 3, 6, 1.6); lamp.position.set(0, 1.8, 0.4); g.add(lamp);
  return { g, animate(t) { herd.forEach((b) => b.animate(t)); dust.forEach((d, i) => (d.position.y = 0.1 + ((t * 0.8 + i * 0.13) % 0.7))); lamp.intensity = 1 + 4 * Math.abs(Math.sin(jerk(t, 13) * 31)); } };
}

/** Van Bunk: a shop mannequin in a pith helmet, walking the way he has seen walking done. */
function hunter() {
  const g = new THREE.Group(), khaki = skin('#8d7b4d', 0.18), dark = skin('#2b2118', 0.12), wax = skin('#e6d2c2', 0.35), steel = skin('#4a4a52', 0.2);
  const legs = [-0.1, 0.1].map((x) => { const p = limb(g, 0.82, 0.06, khaki, x, 0.82, 0); box(p, 0.11, 0.08, 0.2, dark, 0, -0.84, -0.04); return p; });
  box(g, 0.34, 0.56, 0.18, khaki, 0, 1.1, 0);
  box(g, 0.05, 0.54, 0.01, dark, 0, 1.1, -0.095);
  mesh(g, new THREE.CylinderGeometry(0.035, 0.045, 0.16, 6), wax, 0, 1.45, 0); // a long neck
  const head = new THREE.Group(); head.position.set(0, 1.66, 0); g.add(head);
  ball(head, 0.14, wax, 0, 0, 0.02).scale.set(0.92, 1.25, 0.9);
  face(head, 0.15, { base: '#eedccd', moustache: true, iris: '#7b93a0', eyes: 1.08 }, 0, -0.01, -0.13).scale.y = 1.18;
  mesh(head, new THREE.SphereGeometry(0.18, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), skin('#d8c690', 0.25), 0, 0.12, 0);
  mesh(head, new THREE.CylinderGeometry(0.25, 0.25, 0.025, 14), skin('#c7b47c', 0.2), 0, 0.12, 0);
  const gun = new THREE.Group(); gun.position.set(0.12, 1.12, -0.22); g.add(gun);
  mesh(gun, new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8), steel, 0, 0, -0.14).rotation.x = Math.PI / 2;
  mesh(gun, new THREE.CylinderGeometry(0.11, 0.035, 0.16, 10, 1, true), steel, 0, 0, -0.5).rotation.x = -Math.PI / 2;
  box(gun, 0.08, 0.12, 0.26, dark, 0, -0.03, 0.22);
  const arms = [-1, 1].map((s) => { const a = limb(g, 0.62, 0.04, khaki, s * 0.22, 1.34, 0); a.rotation.x = 1.15; a.rotation.z = -s * 0.2; ball(a, 0.05, wax, 0, -0.66, 0); return a; });
  const flash = new THREE.PointLight('#fff2c0', 0, 8, 1.4); flash.position.set(0.12, 1.15, -0.9); g.add(flash);
  const bang = ball(g, 0.32, flat('#fff6da', { transparent: true, opacity: 0 }), 0.12, 1.12, -0.85);
  return {
    g,
    animate(t) {
      const walking = t < STRIKE - 0.6, step = walking ? jerk(t, 5) * 7 : 0;
      legs.forEach((l, i) => (l.rotation.x = walking ? Math.sin(step + i * Math.PI) * 0.45 : 0));
      arms[0].rotation.x = 1.15 + (walking ? Math.sin(step) * 0.05 : 0);
      head.rotation.z = t > 1.4 && t < STRIKE ? 0.55 : Math.floor(t * 1.5) % 2 ? 0.08 : -0.02; // head on one side to get a better look at you
      const f = clamp(1 - Math.abs(t - STRIKE) / 0.16);
      flash.intensity = 30 * f; bang.material.opacity = f; bang.scale.setScalar(0.4 + f);
    },
  };
}

function lion() {
  const g = new THREE.Group(), gold = skin('#b98a3e', 0.2), mane = skin('#7a4b1c', 0.16), paw = skin('#d9bfa8', 0.25);
  ball(g, 0.24, gold, 0, 0.7, 0.35, 8).scale.set(0.8, 0.85, 2.3); // too long
  const head = new THREE.Group(); head.position.set(0, 0.95, -0.34); g.add(head);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, c = mesh(head, new THREE.ConeGeometry(0.075, 0.3, 5), mane, Math.cos(a) * 0.23, Math.sin(a) * 0.25, 0.04);
    c.rotation.z = a - Math.PI / 2;
  }
  ball(head, 0.21, gold, 0, 0, 0.06);
  face(head, 0.2, { base: '#c8a071', iris: '#a9761f', eyes: 1.12 }, 0, -0.01, -0.17); // a person's eyes, and they stay on yours
  const legs = [[-0.15, -0.14], [0.15, -0.14], [-0.15, 0.82], [0.15, 0.82]].map(([x, z]) => {
    const p = limb(g, 0.72, 0.045, gold, x, 0.72, z);
    for (let f = -1.5; f <= 1.5; f++) box(p, 0.022, 0.02, 0.12, paw, f * 0.03, -0.72, -0.05);
    return p;
  });
  const tail = limb(g, 0.8, 0.025, gold, 0, 0.78, 0.88);
  return {
    g,
    animate(t) {
      const pounce = clamp((t - (STRIKE - 0.55)) / 0.55), prowl = t < STRIKE - 0.55;
      legs.forEach((l, i) => (l.rotation.x = prowl ? Math.sin(jerk(t, 8) * 4 + i * 1.6) * 0.35 : i < 2 ? 1.2 * pounce : -0.8 * pounce));
      g.position.y = t < STRIKE ? Math.sin(pounce * Math.PI) * 0.35 : 0;
      head.rotation.z = Math.sin(Math.floor(t * 1.2) * 4.4) * 0.3;
      tail.rotation.x = -2 + Math.sin(t * 2) * 0.3;
    },
  };
}

function flood() {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(9, 9, 36, 36); geo.rotateX(-Math.PI / 2);
  const water = mesh(g, geo, new THREE.MeshPhongMaterial({ color: '#06140f', emissive: '#0b2a1e', specular: '#cfe8c8', shininess: 140, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  const base = geo.attributes.position.array.slice();
  const eyes = [[-0.55, 1.3], [0.62, 1.7], [-0.1, 2.5]].map(([x, z]) => {
    const pair = new THREE.Group(); pair.position.set(x, 0, z); g.add(pair);
    for (const s of [-1, 1]) { ball(pair, 0.045, flat('#e8f0dc'), s * 0.07, 0, 0); ball(pair, 0.02, flat('#000'), s * 0.07, 0.005, -0.038, 6); }
    return pair;
  });
  return {
    g,
    animate(t) {
      const level = 0.95 * ease(clamp(t / STRIKE)) * (1 - ease(clamp((t - STRIKE - 1.2) / 2)));
      water.position.y = level;
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(base[i * 3] * 3 + t * 2.1) * 0.035 + Math.sin(base[i * 3 + 2] * 4.3 - t * 2.7) * 0.03);
      p.needsUpdate = true; geo.computeVertexNormals();
      eyes.forEach((e, i) => { e.position.y = level + 0.035; e.visible = level > 0.2 && Math.sin(t * 2.2 + i * 2.6) > -0.75; }); // they blink all at once, almost
    },
  };
}

/** A plain beetle, for where the miner's own bug has no picture to hand. */
export function rescueBeetle() {
  const g = new THREE.Group(), shell = skin('#2f9e62', 0.45);
  ball(g, 0.16, shell, 0, 0, 0).scale.set(0.9, 0.65, 1.2);
  ball(g, 0.08, shell, 0, 0.01, 0.2);
  for (const s of [-1, 1]) for (const z of [-0.08, 0.02, 0.12]) box(g, 0.14, 0.015, 0.015, skin('#10241a'), s * 0.19, -0.05, z);
  return g;
}

const MODELS = { monkeys_cop_car: copCar, stampede, crazy_hunter: hunter, mine_flood: flood, lion };

export function disposeObject(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
  });
}

/**
 * One haunting. `update(age, { bug, lift })` with age in seconds: it closes in for STRIKE seconds, hits, then is
 * knocked aside by the bug or carries on straight through. `far` is how much open ground there is to come in over.
 */
export function createHazard(kind, { far = 7 } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(), model = MODELS[kind]();
  body.add(model.g); group.add(body);
  let bug = null, borrowed = false;
  const stop = { monkeys_cop_car: 1.75, stampede: 1.6, crazy_hunter: 1.7, mine_flood: 0, lion: 1.1 }[kind];
  return {
    group,
    update(age, { rescued = null, companion = null } = {}) {
      model.animate(age);
      if (kind !== 'mine_flood') {
        const start = Math.max(stop + 0.6, far);
        let z = start + (stop - start) * (kind === 'lion' && age < STRIKE ? Math.pow(clamp(age / STRIKE), 2.2) : clamp(age / STRIKE)), x = 0, spin = 0, y = 0;
        if (kind === 'monkeys_cop_car') { x = Math.sin(jerk(age, 12) * 4.2) * 0.3; spin = Math.cos(age * 4.2) * 0.22; }
        const after = clamp((age - STRIKE) / (END - STRIKE));
        if (age > STRIKE) {
          if (rescued) { const k = ease(clamp(after * 2.2)); x += k * 1.1; z += k * 1.4; spin += k * (kind === 'stampede' ? 0.4 : 1.6); y = kind === 'crazy_hunter' ? Math.abs(Math.sin(age * 9)) * 0.18 : -k * 0.15; }
          else { z = stop - clamp(after * 2) * (kind === 'stampede' || kind === 'monkeys_cop_car' ? 7 : 0.45); }
        }
        body.position.set(x, y, z); body.rotation.y = spin;
        body.scale.setScalar(age > END - 0.7 ? Math.max(0.001, (END - age) / 0.7) : Math.min(1, 0.25 + age * 2));
      }
      if (rescued && age >= STRIKE - 0.25) {
        if (!bug) { borrowed = !!companion; bug = companion || rescueBeetle(); group.add(bug); }
        const k = clamp((age - STRIKE + 0.25) / 0.4), away = clamp((age - STRIKE - 1.6) / 1);
        bug.visible = age < END - 0.6;
        bug.position.set(-0.9 + 0.95 * k - away * 0.6, 0.9 + Math.sin(k * Math.PI) * 0.35 + Math.sin(age * 22) * 0.04, 0.45 + (kind === 'mine_flood' ? 0.7 : stop - 0.75) * k);
      }
    },
    dispose() {
      if (bug && borrowed) { group.remove(bug); disposeObject(bug); bug = null; }
      group.parent?.remove(group);
      disposeObject(group);
    },
  };
}

/** What hides the thing: a patch of packed dirt, cracked, with one carved corner of a wooden box showing. */
export function buriedPatch({ opened = false } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  if (opened) { g.fillStyle = '#050302'; g.beginPath(); g.ellipse(64, 70, 42, 50, 0.1, 0, Math.PI * 2); g.fill(); }
  else {
    for (let i = 0; i < 900; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 58; g.fillStyle = ['#5a3d24', '#6d4b2c', '#3f2a19', '#7a5a37'][i % 4]; g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 1.05, 5, 4); }
    g.strokeStyle = '#120a05'; g.lineWidth = 2.5;
    for (const path of [[64, 20, 58, 44, 70, 62, 60, 88, 66, 112], [70, 62, 94, 54, 108, 60], [58, 44, 36, 36, 22, 42], [60, 88, 38, 96, 28, 110]]) { g.beginPath(); g.moveTo(path[0], path[1]); for (let i = 2; i < path.length; i += 2) g.lineTo(path[i], path[i + 1]); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group();
  mesh(group, new THREE.PlaneGeometry(1.35, 1.35), new THREE.MeshLambertMaterial({ map: t, transparent: true, emissive: '#2a1a0c', polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0, 0.012);
  if (!opened) {
    const corner = new THREE.Group(); corner.position.set(0.16, -0.2, 0.05); corner.rotation.z = 0.5; group.add(corner);
    box(corner, 0.3, 0.3, 0.09, skin('#5c3317', 0.35), 0, 0, 0);
    for (const [w, h, x, y] of [[0.3, 0.035, 0, 0.13], [0.035, 0.3, 0.13, 0]]) box(corner, w, h, 0.11, skin('#c79a46', 0.5), x, y, 0);
    ball(corner, 0.045, flat('#e9e0cc'), -0.02, -0.01, 0.055); ball(corner, 0.02, flat('#000'), -0.02, -0.01, 0.095, 6); // the carving looks back
  }
  return group;
}
