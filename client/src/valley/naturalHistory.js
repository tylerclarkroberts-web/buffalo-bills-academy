import * as T from 'three';
import { distance, height, waterLevel } from '../../../server/valley/land.js';
import { historySites, historyWeather } from '../../../server/valley/naturalHistory.js';
import { Facets } from './facets.js';

const { sin, cos, PI, max, min, atan2 } = Math;
const sides = [-1, 1];
const ease = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const brine = 0x507271, ash = 0x322e35, bronze = 0xb17840, bone = 0xe7cd97;
const amber = new T.Color().setRGB(1.52, 0.46, 0.057);
const brass = 0x735532;
const glint = new T.Color().setRGB(1.6, 3.7, 3.5);
const floorAt = (site, x, z) => height(site.x + x, site.z + z) - height(site.x, site.z);

// The long shell hovers just below the waterline. Arms recoil in a wave
// as the animal turns its eyes towards a swimmer.
function cameroceras(f, root, site) {
  const arms = [];
  for (let i = 0; i < 18; i++) {
    const r = 0.77 - i * 0.039;
    const z = -0.35 * i;
    f.rod([0, 0, z], [0, 0, z - 0.38], r, r - 0.047, i % 3 ? brine : 0x988562, 12);
    f.rod([0, 0, z], [0, 0, z - 0.06], r + 0.02, r + 0.01, 0xbab789, 12);
  }
  f.oval(0, 0, 0.23, 0.7, 0.67, 1.12, 0x905240, 12, 7);
  for (const s of sides) {
    f.oval(0.52 * s, 0.2, 0.71, 0.23, 0.23, 0.22, amber);
    f.oval(0.63 * s, 0.22, 0.82, 0.15, 0.06, 0.14, ash);
  }
  for (let i = 0; i < 10; i++) {
    const x = 0.49 * sin(i * PI / 5), y = 0.49 * cos(i * PI / 5);
    const arm = f.joint(x, y, 0.86, root);
    f.rod([x, y, 0.86], [x * 1.8, y * 1.8, 1.9], 0.18, 0.1, 0x9d5e4c);
    const tip = f.joint(x * 1.8, y * 1.8, 1.9, arm);
    f.rod([x * 1.8, y * 1.8, 1.9], [x, y, 2.7 + sin(i) * 0.47], 0.115, 0, 0xc78761);
    arms.push({ arm, tip, x, y });
  }
  return (s, me, t, age) => {
    const yaw = atan2(me.x - site.x, me.z - site.z);
    root.rotation.y = PI / 2 + atan2(sin(yaw - PI / 2), cos(yaw - PI / 2)) * ease(0, 2, age);
    root.position.y = waterLevel(site.x, site.z, s.sea) - height(site.x, site.z) - 0.82 + 0.18 * sin(t * 1.4)
      - min(me.dive || 0, 3) * ease(0, 2, age);
    arms.forEach(({ arm, tip, x, y }, i) => {
      const pulse = 0.31 * sin(t * 3.8 + i) + ease(0.6, 1.6, age) * 0.55;
      arm.rotation.set(-y * pulse, x * pulse, 0);
      tip.rotation.x = 0.41 * cos(t * 2.1 + i);
    });
  };
}

function platyceramus(f, root, site) {
  const lids = [];
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.56, z = 0.74 * sin(i * 1.8), y = floorAt(site, x, z);
    f.bind(root);
    f.oval(x, y, z, 0.8, 0.31, 1, brine, 12);
    f.oval(x, y + 0.18, z, 0.7, 0.17, 0.84, 0xb05d40);
    lids.push(f.joint(x, y + 0.2, z - 0.82, root));
    f.oval(x, y + 0.32, z, 0.79, 0.26, 1.02, i % 2 ? 0x927560 : 0x927d61, 12);
    for (let j = -4; j <= 4; j++) {
      const a = j * 0.34;
      f.rod([x, y + 0.52, z - 0.47], [x + 0.72 * sin(a), y + 0.43, z + 0.86 * cos(a)], 0.07, 0.055, bone);
    }
  }
  return (s, me, t, age) => {
    const clock = age < 0 ? t % 14 : age % 14;
    lids.forEach((joint, i) => {
      const beat = clock - 0.56 - 0.19 * i;
      joint.rotation.x = -0.62 * (1 - ease(0, 0.09, beat) + ease(3, 7, beat));
    });
  };
}

function campanile(f, root, site) {
  // Intermittent streaks left by the foot on the wet sand.
  for (let i = 0; i < 120; i++) {
    const a = i * 0.036, x = 2.2 * sin(a), z = 1.65 * cos(a);
    const smear = 0.053 * sin(i) + 0.086;
    f.oval(x - 0.13 * cos(2 * i), floorAt(site, x, z) + 0.017, z, smear, 0.022, smear, i % 3 ? 0x799185 : 0xbfd8ba, 5, 2);
  }
  const foot = f.joint(0, 0, 0, root);
  f.oval(0, 0.17, 0.09, 0.55, 0.28, 1.43, 0x6f7761);
  f.oval(0, 0.53, -0.1, 0.69, 0.63, 0.84, 0xac7246, 12);
  for (let i = 0; i < 11; i++) {
    const y = 0.62 + i * 0.15, z = -0.25 - i * 0.15, r = 0.72 - i * 0.061;
    f.rod([0, y, z], [0, y + 0.17, z - 0.17], r, r - 0.09, i % 2 ? bronze : bone, 14);
    for (let j = 0; j < 9; j++) {
      const a = j * 2 * PI / 9 + 0.48 * i;
      f.oval(sin(a) * r, y + 0.7 * r * cos(a), z + 0.7 * r * cos(a), r * 0.11, r * 0.11, r * 0.11, bone, 5, 3);
    }
  }
  const head = f.joint(0, 0.2, 0.56, foot);
  f.oval(0, 0.38, 0.97, 0.38, 0.32, 0.49, 0x838f6f);
  for (const s of sides) {
    f.rod([s * 0.16, 0.53, 1.1], [s * 0.39, 0.94, 1.42], 0.076, 0.049, brine);
    f.oval(s * 0.39, 0.94, 1.42, 0.072, 0.072, 0.08, ash);
  }
  return (s, me, t, age) => {
    const a = t * 0.11;
    const x = 2.2 * sin(a), z = 1.65 * cos(a);
    foot.position.set(x, floorAt(site, x, z), z);
    foot.rotation.y = atan2(2.2 * cos(a), -1.65 * sin(a));
    head.rotation.y = sin(t * 1.2) * 0.28;
    head.scale.setScalar(1 - 0.75 * (ease(0, 0.7, age) - ease(1.6, 4.5, age)));
  };
}

function burmaculex(f, root) {
  const insects = [];
  for (let i = 0; i < 45; i++) {
    const body = f.joint(0, 0, 0, root);
    f.rod([0, -0.06, -0.11], [0, 0, 0.04], 0.024, 0.032, 0x2f2731);
    f.rod([0, 0, 0.04], [0, -0.075, 0.13], 0.013, 0, ash);
    for (const s of sides) {
      f.oval(s * 0.067, 0.03, -0.016, 0.066, 0.012, 0.06, 0xbdc9b3, 4, 2);
      f.rod([0, 0, 0], [s * 0.09, -0.1, 0.03], 0.007, 0, ash, 3);
    }
    insects.push(body);
  }
  return (s, me, t, age, reduced, low) => {
    const settle = 1 - 0.93 * (ease(0.5, 2.1, age) - ease(4, 6, age));
    insects.forEach((body, i) => {
      const a = i * 2.4 + t * (0.82 + sin(i) * 0.66), r = 1.6 + sin(i * 3.4 + t);
      body.position.set(sin(a) * r, (1.6 + sin(i + t)) * settle + 0.61 + 0.09 * cos(i + t * 7), cos(a) * r);
      body.rotation.set(cos(t * 13 + i), a + PI / 2, sin(a));
      body.scale.setScalar(low && i > 23 ? 0 : 1);
    });
  };
}

// The flower thief and the resin jumper both wind up their long back legs,
// but one leans in to take a petal while the other leaps clear of the bark.
function insect(f, root, site) {
  const wasp = site.id === 'aptenoperissus';
  if (wasp) {
    f.rod([0, -0.22, 0], [0.36, 2.89, -0.18], 0.69, 0.37, 0x533928, 10);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, x = 0.65 * cos(a), z = 0.65 * sin(a);
      f.rod([x, 0, z], [0.35 + x * 0.43, 2.96 + sin(i) * 0.31, z * 0.49 - 0.18], 0.12, 0.066, i % 2 ? ash : 0x654225);
      f.rod([x, 0.69, z], [x * 1.77, -0.22, z * 1.77], 0.14, 0.047, 0x51352a);
    }
    f.oval(0, 1.42, 0.34, 0.63, 0.98, 0.42, 0xb05b28, 9);
    for (let j = 0; j < 9; j++) {
      const x = 0.47 * sin(j);
      f.rod([x, 1.6 + cos(j), 0.53], [x, 0.75 + cos(j) * 0.58, 0.6], 0.09, 0.01, 0xf5a332);
    }
  } else {
    f.rod([0, -0.42, 0], [0, 1.6, 0], 0.09, 0.063, 0x748634);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      f.rod([0, i * 0.17, 0], [0.76 * sin(a), 0.67 + i * 0.11, 0.69 * cos(a)], 0.14, 0.013, 0x64893d);
    }
    for (let i = 0; i < 9; i++) {
      const a = i * PI * 2 / 9;
      f.oval(0.26 * sin(a), 1.61, 0.26 * cos(a), 0.21, 0.1, 0.2, i % 2 ? 0xe26035 : 0xf7be6a);
    }
    f.oval(0, 1.71, 0, 0.14, 0.11, 0.14, amber);
  }
  const body = f.joint(0, 0, 0, root);
  f.oval(0, 0.04, 0, 0.15, 0.18, 0.25, wasp ? ash : bronze);
  f.oval(0, -0.05, -0.39, wasp ? 0.18 : 0.26, 0.18, 0.33, wasp ? 0x852e17 : 0x544433);
  f.oval(0, 0.13, 0.27, 0.19, 0.17, 0.15, 0x382523);
  for (const s of sides) {
    f.oval(s * 0.14, 0.16, 0.33, 0.074, 0.094, 0.085, 0x262026);
    f.oval(s * 0.16, 0.19, 0.39, 0.02, 0.024, 0.018, bone);
    if (s === 1) for (let i = 1; i <= 4; i++) {
      const r = sin(i * PI / 5);
      f.oval(0, 0.088 * r, -i * 0.13, r * (wasp ? 0.14 : 0.234), 0.06, 0.096, i % 2 ? brass : 0x513325);
    }
    f.rod([s * 0.06, 0.19, 0.35], [s * 0.27, 0.42, 0.87], 0.022, 0, bronze);
  }
  const legs = [];
  for (let i = -1; i <= 1; i++) {
    legs.push(f.joint(0, 0, i * 0.2, body));
    for (const s of sides) {
      const end = [s * 0.37, 0.19, i * 0.38];
      f.rod([0, 0, i * 0.2], end, wasp && i === -1 ? 0.125 : 0.042, 0.034, bronze);
      f.rod(end, [s * 0.43, -0.21, i * (wasp ? 0.48 : 0.71)], 0.04, 0.018, ash);
    }
  }
  return (s, me, t, age, reduced) => {
    const a = age < 0 ? t % 12 : age % 12;
    const move = ease(0.18, 1.34, a) - ease(4, 7, a);
    const leap = reduced ? 0 : sin(PI * move);
    body.position.set(0, wasp ? 1.5 - 1.22 * move + leap : 0.42 + 1.42 * move, wasp ? 0.81 + 1.8 * move : 0.25 + 0.41 * move);
    body.rotation.set((wasp ? -1 : 1) * (1 - move) * 1.36, wasp ? 0 : PI, 0);
    legs.forEach((pair, i) => pair.rotation.x = sin(i * 2 + t * 11) * (0.14 + leap * 0.5));
  };
}

// A hollow stump frames the face. The points of reflected light are eyes
// on individual spiderlings. They gather only under a steady headlamp.
function nursery(f, root, site) {
  for (let i = 0; i < 21; i++) {
    const a = i * PI * 2 / 21, x = 1.48 * sin(a), z = 1.36 * cos(a);
    const h = 4.6 + 0.69 * sin(i * 13) + sin(i * 2.5);
    const bark = i % 2 ? 0x513325 : 0x463426;
    if (z < 0.82) {
      f.rod([x, -0.42, z], [x * 0.94, h, z * 0.84], 0.33, 0.29, bark);
      f.rod([x * 1.1, 0, z * 1.1], [x * 1.12, h + 0.15, z * 1.1], 0.149, 0.046, 0x332222);
      f.rod([x, h - 1.12, z], [x * 1.44, h * 1.03, z * 1.58], 0.236, 0.076, bark);
      for (let j = 0; j < 11; j++) {
        const u = x + 0.19 * sin(j * 2.44);
        f.rod([u, h, z], [u - 0.29, h + 0.48 * sin(i + j), z - 0.25 * cos(j)], 0.12, 0.036, brass);
      }
    }
    f.rod([x, 0.55, z], [x * 1.82, -0.27, z * 1.89], 0.31, 0.05, bark);
    f.oval(x, 0.34, z, 0.45, 0.38, 0.39, 0x637443);
    if (i < 6) {
      for (const side of sides) {
        f.oval(side * 1.31, 1.26 + 0.36 * i, 1, 0.34, 0.1, 0.32, 0x907345);
        f.rod([side * 1.27, 1.31 + 0.35 * i, 0.86], [side * 0.92, 0.49, 1.55], 0.008, 0.01, bone);
      }
    }
  }

  const mother = f.joint(0, 0, 0, root);
  f.oval(0, 0.54, -0.45, 0.89, 1.14, 0.76, 0x2c2028, 14, 9);
  f.oval(0, 0, 0.21, 0.83, 0.65, 0.69, ash, 14, 9);
  const legs = [], eyes = [];
  for (const s of sides) {
    f.bind(mother);
    f.oval(s * 0.23, -0.41, 0.68, 0.18, 0.33, 0.21, 0x6f4234);
    f.rod([s * 0.22, -0.61, 0.71], [s * 0.057, -0.81, 0.89], 0.09, 0, bone);
    f.oval(s * 0.31, 0.04, 0.78, 0.25, 0.25, 0.18, 0x150f17);
    for (let j = 0; j < 3; j++) {
      f.oval(s * (0.27 + j * 0.14), 0.38 - j * 0.114, 0.77 - j * 0.061, 0.086, 0.092, 0.09, 0x141018);
      f.oval(s * (0.24 + j * 0.14), 0.42 - j * 0.114, 0.84 - j * 0.061, 0.017, 0.023, 0.021, amber);
    }
    for (let j = 0; j < 36; j++) {
      const a = 2.4 * j, y = 0.55 * sin(a), z = 0.69 * cos(a);
      f.rod([s * 0.54, y * 0.74, z * 0.7 + 0.24], [s * (0.82 + 0.11 * sin(j)), y * 0.91, z * 0.82 + 0.26], 0.033, 0, j % 3 ? brass : 0x572e27, 3);
    }
    eyes.push(f.joint(s * 0.31, 0.04, 0.91, mother));
    f.oval(s * 0.31, 0.04, 0.91, 0.201, 0.182, 0.1, 0x843819, 10);
    f.oval(s * 0.31, 0.04, 1, 0.16, 0.149, 0.049, 0x161018);
    f.oval(s * 0.26, 0.11, 1.049, 0.022, 0.036, 0.013, glint);
    for (let j = 0; j < 4; j++) {
      const y = 0.37 - j * 0.22;
      legs.push(f.joint(s * 0.48, y, 0, mother));
      const knee = [s * (1.98 - j * 0.28), 1.97 - j * 0.68, 0.52 + j * 0.25];
      f.rod([s * 0.48, y, 0], knee, 0.15, 0.118, 0x432933);
      f.rod(knee, [s * (1.59 - j * 0.22), 0.41 - j * 0.58, 1.52], 0.14, 0.053, ash);
      f.oval(...knee, 0.18, 0.16, 0.15, 0x82503b);
      for (let k = 0; k < 11; k++) {
        const a = k / 11;
        const x = knee[0] * (1 - a) + s * (1.59 - j * 0.22) * a;
        const y = knee[1] * (1 - a) + (0.41 - j * 0.58) * a;
        const z = knee[2] * (1 - a) + 1.52 * a;
        f.rod([x, y, z], [x + s * (0.2 + 0.1 * sin(k)), y + 0.15, z + 0.1], 0.026, 0, brass, 3);
      }
    }
  }

  const brood = [];
  for (let j = 0; j < 29; j++) {
    const node = f.joint(0, 0, 0, root);
    f.oval(0, 0, 0, 0.099, 0.082, 0.082, ash, 6, 4);
    for (const s of sides) {
      f.oval(s * 0.043, 0.019, 0.071, 0.027, 0.027, 0.018, glint, 5, 3);
      for (let k = -1; k <= 1; k++)
        f.rod([0, 0, 0], [s * 0.164, k * 0.1, 0.025], 0.025, 0, 0x56362e, 3);
    }
    brood.push(node);
  }
  return (s, me, t, age, reduced) => {
    const rise = ease(0.75, 2.22, age);
    mother.position.set(0, 3.27 - rise * 1.15, -1.23 + rise * 1.38);
    eyes.forEach((eye) => eye.scale.y = max(0.001, ease(1.92, 2.28, age)));
    legs.forEach((leg, i) => leg.rotation.x = (1 - rise) * -0.48 + 0.16 * sin(i + t * 1.9));
    const scatter = !reduced && me.running && distance(me, site) < 5;
    brood.forEach((node, j) => {
      const a = 2.4 * j, approach = ease(2.7 + 0.035 * j, 5.7, age);
      const x = 1.49 * sin(a) + 0.18 * sin(j + t);
      const y = 0.66 + 2.65 * (j / brood.length);
      const gap = Math.abs(y - 2.12) < 0.65 && Math.abs(x) < 0.88 ? 0.78 * Math.sign(x) : 0;
      node.position.set(
        (x + gap) * (1 - 0.56 * approach) * (scatter ? 1.65 : 1),
        y + (1.1 + 0.25 * cos(a) - y) * approach,
        1.41 + 0.18 * cos(a) - 0.56 * approach - (scatter ? 1.6 : 0)
      );
      node.scale.y = !reduced && sin(t * 3.2 + a) > 0.974 ? 0.07 : 1;
    });
  };
}

function tracks(f, root, site) {
  for (let j = 0; j <= 26; j++) {
    const z = -j * 0.76, x = (j % 2 ? 0.67 : -0.67) + 0.36 * sin(j * 0.46);
    const y = floorAt(site, x, z);
    f.oval(x, y + 0.024, z, 0.23, 0.061, 0.24, 0x433825);
    for (let i = -1; i <= 1; i++) {
      const toe = x + i * 0.19, tip = z - 0.29 + 0.081 * Math.abs(i);
      f.oval(toe, floorAt(site, toe, tip) + 0.03, tip, 0.08, 0.049, 0.13, 0x59442c, 6, 3);
    }
  }
  return () => {};
}

function megarachne(f, root) {
  const legs = [], claws = [];
  f.oval(0, 0, 0.38, 1.59, 0.54, 1.34, 0x643825, 16, 8);
  for (const s of sides) {
    for (let j = 0; j < 11; j++) {
      const a = 0.12 + j * 0.16;
      const x = 1.48 * sin(a) * s, z = 1.26 * cos(a) + 0.38;
      f.rod([x * 0.33, 0.52, 0.38 + (z - 0.38) * 0.37], [x, 0.16, z], 0.039, 0.024, 0x8d5039);
      f.rod([x, 0.12, z], [1.12 * x, 0.1, z + 0.12], 0.069, 0, brass);
    }
  }
  for (let j = 0; j < 10; j++) {
    const r = 1.29 - j * 0.116, z = -j * 0.37 - 0.58;
    f.oval(0, 0, z, r, r * 0.38, 0.53, j % 2 ? 0x582f23 : 0x77493b, 12);
    f.rod([0, 0.21 * r, z], [0, 0.55 * r, z - 0.34], 0.12, 0, bronze);
  }
  f.rod([0, 0, -4.13], [0, 0.12, -5.26], 0.24, 0, 0x503527);
  for (const s of sides) {
    f.bind(root);
    f.oval(0.91 * s, 0.32, 0.97, 0.27, 0.22, 0.25, ash);
    f.oval(0.91 * s, 0.39, 1.11, 0.13, 0.14, 0.12, 0x3a2220);
    f.oval(0.94 * s, 0.47, 1.17, 0.053, 0.047, 0.04, amber);
    for (let j = 0; j < 4; j++) {
      const z = 0.61 - j * 0.58;
      legs.push(f.joint(s * 0.88, 0, z, root));
      const knee = [s * (2.68 - 0.19 * j), 0.41, z * 1.42];
      f.rod([s * 0.88, 0, z], knee, 0.16, 0.115, bronze);
      f.rod(knee, [s * (3.04 - j * 0.23), -0.72, z * 1.58], 0.15, 0, 0x51261e);
    }
    const arm = f.joint(s * 0.75, 0, 0.72, root);
    f.rod([s * 0.75, 0, 0.72], [s * 1.8, 0.16, 1.84], 0.16, 0.25, bronze);
    f.rod([s * 1.8, 0.16, 1.84], [s * 1.18, 0.44, 2.66], 0.25, 0.11, 0x763721);
    for (let i = 0; i < 7; i++)
      f.rod([s * (1.8 - 0.091 * i), 0.17 + i * 0.04, 1.84 + 0.12 * i], [s * (1.56 - 0.091 * i), 0.31 + i * 0.04, 2 + 0.12 * i], 0.076, 0, bone);
    claws.push({ arm, s });
  }
  return (s, me, t, age) => {
    const lift = ease(1.04, 2.92, age);
    root.position.y = 0.11 + lift * 0.74;
    root.position.z = lift * 1.27;
    root.rotation.x = -0.14 * lift;
    root.rotation.y = 0.84 - 0.42 * lift;
    legs.forEach((leg, i) => leg.rotation.y = lift * 0.24 * sin(t * 4 + i));
    for (const { arm, s } of claws) {
      arm.rotation.set(-0.3 * ease(1.21, 2.02, age), s * (ease(1.68, 2.9, age) * 0.52 - 0.65), s * 0.15);
    }
  };
}

const figures = { cameroceras, platyceramus, burmaculex, campanile, manipulator: insect, aptenoperissus: insect, nursery, tracks, megarachne };

// Push in to the face as the eyes open. The second shot follows the forelegs
// up through the silt. Movement, combat or a conflicting film ends either shot.
function reveal(site, age, camera, center) {
  const amount = ease(0.34, 1.98, age) - ease(4.78, 5.98, age);
  if (!amount) return;
  const hollow = site.id === 'nursery';
  const advance = ease(0.5, 4.6, age);
  const y = height(site.x, site.z) + (hollow ? 2.08 : 1.72);
  const z = site.z + (hollow ? 1 : 1.56);
  const r = max(1, min(1.6, 0.93 / camera.aspect)) * ((hollow ? 4.1 : 7.2) - advance);
  const orbit = hollow ? 0.21 - 0.31 * advance : -0.8 + 0.56 * advance;
  center.lerp(new T.Vector3(site.x, y, z), amount);
  camera.position.lerp(new T.Vector3(site.x + sin(orbit) * r, y + r * (hollow ? 0.09 : 0.59), z + cos(orbit) * r), amount);
}

// One persistent skinned mesh per site. The scene owns and releases the rigs.
// Nothing is registered in the raycaster, identity map or partner targeting.
export function makeNaturalHistory(scene) {
  const sites = historySites.map((site) => ({ site }));
  return (s, me, time, reduced, low, camera, center, cutscene) => {
    for (const actor of sites) {
      const { site } = actor;
      const d = distance(site, me);
      const visible = d < (low ? 41 : 64) && (historyWeather(site.id, s) || site.id === 'nursery');
      if (!visible) {
        if (actor.mesh) actor.mesh.visible = false;
        continue;
      }
      if (!actor.mesh) {
        const f = new Facets();
        actor.pose = figures[site.id](f, f.joint(0, 0, 0), site);
        actor.mesh = f.rig();
        actor.mesh.name = site.name;
        actor.mesh.position.set(site.x, height(site.x, site.z), site.z);
        scene.add(actor.mesh);
      }
      actor.mesh.visible = true;
      const age = s.history?.id === site.id ? time - s.history.at : -1;
      const t = reduced ? 0 : time;
      actor.pose(s, me, t, reduced && age >= 0 ? 5 : age, reduced, low);
      if (site.seconds && age > 0 && age < site.seconds && !cutscene && !reduced && !s.hunt &&
          !me.duel && !me.swimming && !me.hurt && !me.dodge && !me.running && !(me.speed > 0.3)) {
        reveal(site, age, camera, center);
      }
    }
  };
}
