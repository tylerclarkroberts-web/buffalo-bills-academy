// Stage II Relics keep the emblems and profiles of their Barn drawings. All
// shell plates are bound to the trunk; everything on the face follows its nod.
export function relicCrest(
  f,
  id,
  { root, head, ink, dusk, main, light, accent, metal, brass, y, w, h, d, hy, hw, hh, hd }
) {
  const sides = [-1, 1];
  const brow = hy + hh * 0.63,
    crown = hy + hh,
    front = 0.12 + hd;
  const pearl = (x, y, z, r, color) => f.oval(x, y, z, r, r, r, color, 6, 4);
  const spike = (a, b, width, color) => f.rod(a, b, width, 0, color, 6);
  // Follow the shell's changing circumference, including the side facing the miner.
  const taper = (t) => Math.sqrt(1 - t * t);
  const belt = (t, color, width = 0.08) => {
    const k = taper(t) * 1.09;
    f.oval(0, y + h * t, 0, w * k, width, d * k, color, 10, 4);
  };
  const rings = (count, color, width) => {
    for (let i = 0; i < count; i++) belt(0.67 - (i * 1.34) / (count - 1), color, width);
  };
  const feelers = (length, color, tip = 0, bend = 0.14) => {
    f.bind(head);
    for (const s of sides) {
      const elbow = [s * (hw + 0.02), crown + 0.14, 0.1];
      const end = [s * (hw + length), elbow[1] + bend, 0.16];
      f.rod([s * hw * 0.48, brow, 0.11], elbow, 0.043, 0.033, color);
      f.rod(elbow, end, 0.034, tip ? 0.03 : 0.015, color);
      if (tip) pearl(...end, tip, accent);
    }
  };
  const tusks = (color, tip, length, gap) => {
    f.bind(head);
    for (const s of sides) {
      const bend = [s * (hw + 0.15), crown + length * 0.65, 0.2];
      f.rod([s * hw * 0.72, hy, 0.14], bend, 0.105, 0.085, color, 6);
      spike(bend, [s * gap, crown + length, 0.25], 0.1, tip);
    }
  };
  const flanges = (count, reach, color, slope) => {
    for (let i = 0; i < count; i++) {
      const t = 0.64 - (1.28 * i) / (count - 1);
      const a = y + h * t,
        b = w * taper(t);
      for (const s of sides) {
        spike(
          [s * b * 0.74, a, -d * 0.34],
          [s * (b + reach * (1 - (0.38 * i) / count)), a + slope, -d],
          0.37 / count,
          color
        );
      }
    }
  };
  const ribs = (count, color, slope) => {
    for (let i = 0; i < count; i++) {
      const t = 0.51 - (1.02 * i) / (count - 1),
        k = taper(t);
      for (const s of sides)
        for (const z of sides) {
          f.rod(
            [s * 0.04, y + h * t, z * d * k],
            [s * w * k * 0.79, y + h * t + slope, z * d * k * 0.69],
            0.04,
            0.025,
            color
          );
        }
    }
  };
  const collar = (r, color) => f.oval(0, hy - hh * 0.64, 0.11, r, hh * 0.46, hd * 0.95, color, 10, 4);
  const badge = (side, r, color) => f.rod([0, y, side * d * 0.45], [0, y, side * (d + 0.04)], r, r, color, 12);
  f.bind(root);
  switch (id) {
    case 'arthropleura': {
      // Staggered coal-black plates curl around a hot furnace grille.
      for (let i = -2; i <= 2; i++) {
        const a = y + h * i * 0.34,
          b = w * taper(i * 0.34);
        f.oval(0.08 * Math.sin(i * 2), a, 0, b * 1.22, h * 0.33, d * 1.13, i % 2 ? dusk : main, 9, 4);
        for (const s of sides) pearl(0.08 * Math.sin(i * 2) + s * b * 0.89, a + 0.02, d * 0.72, 0.04, metal);
      }
      f.oval(0.07, y + h * 0.46, 0, w * 1.17, 0.039, d * 1.14, accent, 12, 4);
      f.oval(-0.06, y - h * 0.19, 0, w * 1.22, 0.067, d * 1.1, light, 12, 4);
      f.bind(head);
      for (const s of sides) {
        const tip = [s * hw * 1.14, hy + hh * 1.48, 0.093];
        f.rod([s * hw * 0.49, hy + hh * 0.58, 0.12], tip, 0.037, 0.021, ink);
        f.oval(...tip, 0.03, 0.035, 0.03, metal, 6, 3);
      }
      collar(hw * 0.96, dusk);
      for (let i = -2; i <= 2; i++) f.box(i * 0.065, hy - hh * 0.51, front - 0.02, 0.05, 0.11, 0.06, accent);
      break;
    }
    case 'isotelus':
      rings(4, main, h * 0.25);
      for (const s of sides) f.oval(0, y, s * d, w * 0.25, h * 0.88, 0.1, light);
      f.bind(head);
      f.oval(0, hy, -0.025, w * 1.64, hh * 1.25, hd * 1.22, main, 12, 5);
      for (const s of sides) spike([s * w * 1.24, hy, -0.04], [s * w * 1.7, hy - 0.45, -0.19], 0.13, dusk);
      spike([0, brow, 0.14], [0, crown + 0.16, 0.17], 0.12, accent);
      break;
    case 'hallucigenia':
      rings(3, light, h * 0.38);
      for (const s of sides)
        for (let i = 0; i < 5; i++) {
          const t = i * 0.28;
          spike(
            [s * w * 0.45, y + 0.13 - 0.2 * t, -0.12],
            [s * (w + 0.48 - 0.36 * t * t), y + 1.25 * t - 0.37, -0.32],
            0.071,
            accent
          );
        }
      break;
    case 'titanomyrma':
      f.oval(0, y - h * 0.33, 0, w * 1.14, h * 0.68, d * 1.14, accent);
      for (const t of [-0.56, -0.11]) f.oval(0, y + t * h, 0, w * 1.18, 0.067, d * 1.18, dusk, 10, 4);
      feelers(0.26, main);
      break;
    case 'pseudopulex':
      for (const z of sides) f.oval(0, y, z * d * 0.79, w * 0.58, h * 0.59, d * 0.42, accent);
      rings(3, dusk, 0.07);
      f.bind(head);
      spike([0, brow, 0.12], [0, crown + 0.41, 0.15], 0.09, accent);
      break;
    case 'chimerarachne':
      rings(4, light, 0.075);
      f.bind(head);
      for (const s of sides)
        spike([s * 0.052, hy - hh * 0.54, front - 0.08], [s * 0.093, hy - hh * 1.32, front + 0.04], 0.047, dusk);
      break;
    case 'jaekelopterus':
      belt(0, dusk);
      belt(-0.43, light);
      tusks(main, accent, 0.35, 0.16);
      for (const s of sides)
        spike([s * (hw + 0.14), crown + 0.2, 0.2], [s * (hw + 0.29), crown + 0.38, 0.16], 0.093, accent);
      break;
    case 'pulmonoscorpius':
      rings(3, dusk, 0.075);
      for (const s of sides) {
        const p = [s * (w + 0.15), y + h + 0.06, -0.04];
        f.rod([s * w * 0.52, y + h * 0.32, -0.1], p, 0.1, 0.13, main, 6);
        for (const v of sides) spike(p, [p[0] + 0.11 * v, p[1] + 0.24, 0.11], 0.088, accent);
      }
      break;
    case 'anomalocaris':
      flanges(4, 0.43, light, 0.11);
      rings(3, main, 0.13);
      feelers(0.16, dusk, 0.08, -0.07);
      break;
    case 'hallucinochrysa':
      flanges(3, 0.28, light, 0.29);
      belt(-0.4, light);
      f.bind(head);
      for (let i = -2; i <= 2; i++) {
        spike(
          [i * hw * 0.35, brow, 0.03],
          [i * (hw * 0.52 + 0.08), crown + 0.34 - 0.07 * Math.abs(i), -0.05],
          0.137,
          i % 2 ? main : light
        );
      }
      break;
    case 'darwinylus':
      for (const s of sides) {
        const x = s * (w + 0.07),
          a = y + h * 0.56;
        pearl(x, a, -0.04, 0.2, main);
        for (const z of sides)
          for (const t of [-1, 0, 1]) pearl(x + 0.082 * t, a - 0.052 * Math.abs(t), z * 0.16 - 0.04, 0.047, accent);
        for (const t of [-0.4, 0, 0.4]) pearl(s * w * 0.39, y + t * h, d * 0.85, 0.072, light);
      }
      feelers(0.14, dusk, 0.061, 0.04);
      break;
    case 'ceratomyrmex':
      belt(-0.49, accent);
      tusks(accent, light, 0.29, 0.025);
      f.bind(head);
      f.rod([0, hy, front - 0.058], [0, crown + 0.27, front], 0.08, 0.11, dusk, 6);
      break;
    case 'kalligramma':
      rings(4, light, 0.055);
      feelers(0.12, dusk);
      break;
    case 'opabinia':
      flanges(4, 0.38, light, -0.13);
      rings(3, main, 0.11);
      f.bind(head);
      // Three stalked eyes supplement the usual lens pair.
      for (const s of [-1, 0, 1]) {
        const p = [s * (hw + 0.21), crown + (s ? -0.085 : 0.135), 0.15];
        f.rod([s * hw * 0.55, hy, 0.1], p, 0.07, 0.05, dusk);
        pearl(...p, 0.122, s ? light : accent);
        pearl(p[0], p[1], 0.255, 0.052, ink);
      }
      f.rod([0, hy - hh * 0.4, front - 0.07], [0.115, hy - 0.26, front + 0.19], 0.063, 0.04, light);
      break;
    case 'callichimaera':
      flanges(3, 0.33, light, -0.11);
      rings(3, dusk, 0.06);
      f.bind(head);
      for (const s of sides) {
        f.oval(s * hw * 0.6, hy + 0.04, 0.12, hw * 0.71, hh * 1.32, hd * 0.81, light);
        spike([s * hw * 0.9, hy - 0.14, 0.03], [s * (hw + 0.34), hy + 0.18, -0.19], 0.12, accent);
      }
      break;
    case 'secondhand': {
      const r = Math.min(w, h) * 0.88;
      for (const s of sides) {
        badge(s, r, accent);
        const z = s * (d + 0.063);
        f.rod([0, y, z - s * 0.03], [0, y, z], r * 0.86, r * 0.86, dusk, 12);
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * i) / 6;
          f.box(0.69 * r * Math.sin(a), y + 0.69 * r * Math.cos(a), z, 0.019, 0.051, 0.026, accent, -a);
        }
        for (const a of [-0.8, 1.21])
          f.rod([0, y, z], [r * 0.63 * Math.sin(a), y + r * 0.63 * Math.cos(a), z + s * 0.018], 0.028, 0.017, light);
        pearl(0, y, z, 0.037, brass);
      }
      feelers(0.13, dusk, 0, 0.04);
      break;
    }
    case 'uniontick':
      belt(-0.51, dusk);
      for (const s of sides) {
        badge(s, 0.235, accent);
        const z = s * (d + 0.045);
        f.box(-s * 0.069, y, z, 0.032, 0.18, 0.03, dusk);
        for (const t of [-1, 0, 1]) f.box(s * 0.057, y + t * 0.08, z, 0.11, 0.025, 0.03, dusk);
        f.box(s * 0.106, y, z, 0.025, 0.17, 0.03, dusk);
      }
      f.bind(head);
      f.oval(0, crown, 0.1, hw, hh * 0.94, hd * 1.16, light);
      f.oval(0, brow + 0.044, 0.12, hw * 1.13, 0.068, hd * 1.28, accent);
      f.oval(0, brow, 0.16, hw * 1.36, 0.05, hd * 1.56, light, 12, 4);
      break;
    case 'euphoberia':
      rings(5, light, 0.072);
      flanges(5, 0.32, accent, 0.15);
      tusks(light, light, 0.2, hw + 0.24);
      break;
    case 'mazothairos':
      rings(4, dusk, 0.052);
      f.oval(0, y + h * 0.58, 0, w * 1.13, h * 0.51, d * 1.12, accent);
      f.bind(head);
      f.oval(0, crown, 0.07, 0.092, 0.21, 0.131, dusk);
      break;
    case 'eophyllium':
      flanges(3, 0.3, main, 0.21);
      ribs(3, light, 0.125);
      for (const s of sides) f.oval(0, y, s * d * 0.69, 0.051, h, d * 0.41, dusk);
      tusks(accent, accent, 0.31, hw + 0.24);
      break;
    case 'archaboilus':
      ribs(5, accent, -0.085);
      feelers(0.34, dusk, 0, -0.045);
      break;
    case 'cascoplecia':
      rings(4, main, h * 0.21);
      f.bind(head);
      f.rod([0, hy, 0.08], [0, crown + 0.28, 0.09], 0.087, 0.058, dusk);
      for (const s of [-1, 0, 1]) {
        const p = [s * 0.185, crown + (s ? 0.18 : 0.29), 0.09];
        f.rod([0, crown + 0.11, 0.09], p, 0.055, 0.031, dusk);
        pearl(...p, 0.107, accent);
      }
      break;
    case 'aethiocarenus':
      rings(3, main, h * 0.29);
      f.bind(head);
      f.oval(0, hy + 0.05, 0.07, hw * 1.7, hh * 0.72, hd * 0.86, light);
      for (const s of sides) pearl(s * hw * 1.54, hy + 0.05, 0.085, 0.173, dusk);
      collar(hw * 0.4, accent);
      break;
    case 'mesophyletis':
      for (const s of sides) {
        f.oval(s * w * 0.43, y, d * 0.62, w * 0.44, h * 0.92, d * 0.44, light);
        for (const t of [-0.42, 0, 0.42]) pearl(s * w * 0.48, y + t * h, d * taper(t), 0.071, accent);
      }
      f.bind(head);
      f.rod([0, hy, front - 0.1], [0, crown + 0.27, 0.13], 0.1, 0.096, main);
      for (let i = 0; i < 3; i++)
        f.oval(0, brow + 0.129 * i, front - hd * (0.395 * i + 0.45), 0.12, 0.055, 0.103, light, 7, 3);
      feelers(0.19, dusk, 0.103, -0.13);
      break;
    case 'jeholopsyche':
      belt(-0.46, light, 0.105);
      f.bind(head);
      f.rod([0, hy, front - 0.06], [0, crown + 0.38, front + 0.055], 0.049, 0.026, accent);
      break;
    case 'marrella':
      rings(5, main);
      flanges(5, 0.19, accent, -0.17);
      f.bind(head);
      for (const s of sides)
        for (const i of [0, 1]) {
          const elbow = [s * (hw + 0.26 + i * 0.12), hy + 0.04, -0.05 - 0.11 * i];
          f.rod([s * hw * 0.51, hy + 0.04, 0.05], elbow, 0.115, 0.084, main);
          spike(elbow, [elbow[0] + s * 0.07, y - 0.28 + 0.24 * i, -0.32], 0.091, i ? light : main);
        }
      break;
    case 'wiwaxia':
      flanges(3, 0.42, accent, 0.47);
      for (const z of sides)
        for (const t of [-0.6, 0, 0.6])
          for (let i = -2; i <= 2; i++) {
            const a = i * 0.62,
              k = taper(t);
            f.oval(
              w * k * Math.sin(a),
              y + h * t,
              z * d * k * Math.cos(a),
              w * 0.32,
              h * 0.38,
              0.108,
              i % 2 ? main : light,
              6,
              3
            );
          }
      break;
    case 'aegirocassis':
      rings(5, main);
      flanges(5, 0.42, light, -0.13);
      f.bind(head);
      f.oval(0, hy - hh * 0.34, front, hw * 0.3, hh * 0.57, 0.11, main);
      for (const s of sides)
        for (let i = 0; i < 4; i++) {
          const x = s * (0.055 + i * hw * 0.22);
          f.rod([x, hy + hh * 0.28, 0.08], [x + 0.13 * s, crown + 0.132, 0.005], 0.048, 0.034, accent);
        }
      break;
    case 'tokummia':
      for (const s of sides) {
        f.oval(s * w * 0.69, y, 0, w * 0.62, h, d * 1.12, light);
        for (const z of sides) for (const t of [-1, 1]) pearl(s * w * 0.71, y + t * 0.13, z * d, 0.072, accent);
      }
      tusks(accent, accent, 0.19, hw + 0.16);
      break;
    case 'mongolarachne':
      for (const z of sides)
        for (const s of sides) {
          f.rod([0, y, z * d], [s * w * 0.51, y + h * 0.44, z * d * 0.73], 0.032, 0.081, light);
          spike([0, y, z * d], [s * w * 0.5, y - h * 0.62, z * d * 0.75], 0.072, light);
          pearl(s * w * 0.74, y + h * 0.46, z * d * 0.47, 0.083, accent);
        }
      tusks(accent, light, 0.19, 0.018);
      break;
    case 'gigatitan':
      ribs(4, light, -0.081);
      belt(0, light);
      for (const s of sides) {
        f.oval(s * w * 0.96, y + 0.19, 0, 0.17, 0.23, 0.16, accent);
        for (const t of [-1, 1]) spike([s * w, y + 0.28, 0], [s * (w + t * 0.11), hy + 0.17, 0], 0.108, accent);
      }
      break;
    case 'mazoscolopendra':
      rings(7, main);
      flanges(7, 0.28, dusk, 0.06);
      ribs(6, accent, 0.025);
      feelers(0.26, light, 0, 0.02);
      break;
    case 'rhyniella':
      belt(-0.26, light);
      feelers(0.19, dusk, 0.127, -0.104);
      break;
    case 'archaea':
      // Pale neck rings connect the raised face to the abdomen.
      f.rod([0, y + h * 0.42, 0], [0, hy, 0.12], 0.125, 0.092, main);
      for (let i = 1; i <= 3; i++) f.oval(0, y + (hy - y) * (0.51 + 0.105 * i), 0.085, 0.169, 0.047, 0.154, light);
      for (const s of sides) f.oval(s * w * 0.42, y, d * 0.81, w * 0.28, h * 0.55, 0.091, accent);
      tusks(light, accent, 0.14, 0.12);
      break;
    case 'megamonodontium':
      ribs(3, light, 0.12);
      f.bind(head);
      f.oval(0, crown, 0.075, hw * 1.41, hh, hd * 1.32, main, 12, 5);
      f.oval(0, brow, 0.07, hw * 1.53, 0.086, hd * 1.53, light, 12, 4);
      for (let i = 0; i < 14; i++) {
        const a = (i * Math.PI) / 7;
        pearl(hw * 1.45 * Math.sin(a), brow, 0.07 + hd * 1.45 * Math.cos(a), 0.04, brass);
      }
      for (const s of sides)
        spike([s * 0.122, hy - 0.08, front - 0.07], [s * 0.058, hy - 0.31, front + 0.11], 0.07, accent);
      break;
    case 'douglassarachne':
      rings(3, dusk, h * 0.26);
      flanges(4, 0.31, accent, 0.28);
      flanges(4, 0.16, light, -0.23);
      tusks(dusk, accent, 0.27, hw + 0.08);
      break;
    case 'sirenobethylus':
      belt(0.21, light, 0.18);
      for (const s of sides) {
        const p = [s * w * 0.84, y - h * 0.78, 0.075];
        f.rod([s * w * 0.55, y - h * 0.22, 0], p, 0.146, 0.085, accent);
        for (let i = 0; i < 3; i++)
          spike([p[0], p[1] + i * 0.069, p[2]], [0.045 * s, p[1] + i * 0.057, 0.14], 0.054, light);
      }
      feelers(0.055, dusk, 0, 0.044);
      break;
    case 'deinocroton':
      f.oval(0, y, 0, w * 1.13, h * 1.08, d * 0.95, dusk);
      f.oval(-w * 0.41, y, d * 0.91, w * 0.21, h * 0.36, 0.069, light);
      for (const z of sides) pearl(0, y - h * 0.43, z * d * 0.93, 0.112, accent);
      f.bind(head);
      for (const i of [-1, 0, 1])
        f.oval(i * hw * 0.53, brow, 0.06, 0.091, i ? 0.164 : 0.257, 0.081, i ? light : accent);
      break;
    case 'meganeuropsis':
      for (const t of [-0.74, -0.44, -0.14]) belt(t, main, 0.097);
      for (const s of sides) f.oval(s * w * 0.4, y + h * 0.4, d * 0.76, 0.051, h * 0.49, 0.079, light);
      f.bind(head);
      for (const s of sides) f.oval(s * hw * 0.68, hy, 0.1, hw * 0.52, hh * 0.93, hd * 0.79, accent);
      break;
    case 'pambdelurion': {
      rings(5, dusk);
      flanges(5, 0.31, main, -0.07);
      f.bind(head);
      const r = Math.min(hw, hh);
      f.rod([0, hy, front - 0.16], [0, hy, front], r * 0.99, r * 0.95, accent, 12);
      f.rod([0, hy, front], [0, hy, front + 0.018], r * 0.76, r * 0.76, dusk, 12);
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * i) / 6;
        const row = (k) => [k * r * Math.sin(a), hy + k * r * Math.cos(a), front + 0.033];
        spike(row(0.92), row(0.51), 0.055, light);
      }
      pearl(0, hy, front + 0.044, r * 0.245, accent);
      break;
    }
  }
  f.bind(root);
}
