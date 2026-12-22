// Stage II details from the Barn portraits. All points are in the rig's bind
// space. A head crest turns with the skull, while shell paint stays on the body.
export function modernCrest(
  f,
  id,
  { root, head, ink, dusk, main, light, accent, metal, brass, glow, y, w, h, d, hy, hw, hh, hd }
) {
  const sides = [-1, 1];
  const top = hy + hh,
    front = 0.12 + hd;
  const rod = (a, b, r, tip, color) => f.rod(a, b, r, tip, color, 6);
  const bead = ([x, v, z], r, color) => f.oval(x, v, z, r, r, r, color, 7, 4);
  const feelers = (span, rise, color = dusk, tip = light, size = 0.025) => {
    for (const s of sides) {
      const bend = [s * span * 0.67, top + rise * 0.8, 0.09];
      const end = [s * span, top + rise, 0.16];
      rod([s * hw * 0.36, hy + hh * 0.56, 0.14], bend, 0.029, 0.021, color);
      rod(bend, end, 0.022, 0.014, color);
      bead(end, size, tip);
    }
  };

  f.bind(head);
  switch (id) {
    case 'lamprima':
      // Twin emerald antlers split above the brow.
      for (const s of sides) {
        const socket = [s * hw * 0.57, hy + hh * 0.61, 0.11];
        const fork = [s * (hw * 0.57 + 0.11), top + 0.13, 0.13];
        const point = [s * (hw * 0.57 + 0.2), top + 0.414, 0.18];
        bead(socket, 0.092, dusk);
        rod(socket, fork, 0.066, 0.085, accent);
        rod(fork, point, 0.087, 0, accent);
        rod(fork, [fork[0] - s * 0.121, top + 0.252, 0.14], 0.044, 0, accent);
        rod([fork[0], fork[1], 0.207], point, 0.012, 0, light);
      }
      break;
    case 'pyrops': {
      // A warm segmented lantern tapering out of a metal collar.
      const base = [0, top + 0.024, 0.12],
        mid = [0.07, top + 0.22, 0.15],
        end = [0.125, top + 0.35, 0.21];
      rod([0, hy + hh * 0.23, 0.12], base, 0.17, 0.117, metal);
      rod(base, mid, 0.105, 0.064, accent);
      rod(mid, end, 0.064, 0.036, brass);
      bead(mid, 0.067, accent);
      bead(end, 0.045, 0xffed80);
      for (const s of sides) bead([0.047, top + 0.15, 0.14 + s * 0.073], 0.018, glow);
      break;
    }
    case 'ceroplophana':
    case 'phanaeus':
    case 'empusa': {
      const lean = id === 'phanaeus' ? -0.14 : id === 'empusa' ? 0.05 : 0.26;
      const bend = [lean * 0.33, top + 0.17, 0.14];
      rod([0, hy + hh * 0.44, 0.12], bend, hw * 0.56, 0.071, main);
      rod([lean * 0.21, top + 0.129, 0.13], [lean, top + 0.37, 0.19], 0.09, 0, id === 'empusa' ? light : main);
      break;
    }
    case 'bocydium': {
      const fork = [0, top + 0.23, 0.06];
      rod([0, hy, 0.12], fork, 0.04, 0.027, dusk);
      for (const s of sides)
        for (const i of [1, 2]) {
          const end = [s * 0.117 * i, top + 0.52 - i * 0.074, i === 1 ? 0.01 : 0.17];
          rod(fork, end, 0.024, 0.017, dusk);
          bead(end, 0.085, accent);
        }
      break;
    }
    case 'phrictus':
    case 'umbonia':
    case 'graphocephala': {
      const rise = id === 'umbonia' ? 0.56 : 0.36;
      const crown = [id === 'phrictus' ? 0.1 : 0, top + rise, 0.015];
      rod([0, hy + hh * 0.36, 0.08], crown, hw * 0.93, 0, main);
      if (id === 'umbonia') {
        for (const s of sides) rod([0, hy + hh * 0.42, 0.08 + s * hw * 0.89], crown, 0.036, 0, accent);
      } else if (id === 'phrictus') {
        for (const s of sides) rod([0, top + 0.08, 0.09], [s * hw, top + 0.14 + s * 0.05, 0.1], 0.052, 0, accent);
      }
      break;
    }
    case 'solenopsis':
      for (const s of sides)
        rod([s * 0.055, top - 0.071, 0.12], [s * 0.12, top + 0.19 + s * 0.05, 0.11], 0.096, 0, accent);
      break;
    case 'pseudocreobotra':
      rod([0, hy + hh * 0.45, 0.12], [0, top + 0.12, 0.14], 0.057, 0, accent);
      break;
    case 'eupholus':
    case 'platymeris':
      feelers(hw + 0.16, 0.13, id === 'eupholus' ? main : ink);
      rod([0, hy - hh * 0.32, front - 0.08], [0, hy - hh * 1.34, front + 0.097], 0.075, 0.035, main);
      break;
    case 'macrodontia':
      feelers(hw + 0.37, 0.21);
      for (const s of sides)
        rod(
          [s * hw * 0.59, hy - hh * 0.55, front - 0.09],
          [s * hw, hy - hh - 0.33, front + 0.13],
          0.061,
          0.012,
          accent
        );
      break;
    case 'manticora':
    case 'myrmeleon':
    case 'odontomachus':
      for (const s of sides) {
        if (id === 'myrmeleon') {
          const bend = [s * (hw + 0.07), top + 0.15, 0.13];
          rod([s * hw * 0.5, hy + hh * 0.44, 0.18], bend, 0.062, 0.043, dusk);
          rod(bend, [s * hw * 0.76, top + 0.42, 0.25], 0.049, 0.009, dusk);
        } else {
          const flat = id === 'odontomachus';
          const start = [s * hw * 0.57, hy - hh * 0.38, front - 0.06];
          const bend = [s * (hw + 0.23), start[1] - (flat ? 0 : 0.06), front + 0.087];
          rod(start, bend, 0.038, flat ? 0.027 : 0.083, accent);
          rod(
            bend,
            [bend[0] + s * 0.105, bend[1] + (flat ? 0 : 0.2), front + 0.15],
            flat ? 0.029 : 0.085,
            flat ? 0.091 : 0,
            accent
          );
        }
      }
      break;
    case 'polyphylla':
    case 'bertholdia':
      for (const s of sides) {
        const stem = [s * hw * 0.45, hy + hh * 0.53, 0.12];
        if (id === 'bertholdia') rod(stem, [s * (hw + 0.068), top + 0.29, 0.07], 0.04, 0.077, accent);
        else
          for (let i = 0; i < 4; i++) {
            const tip = [s * (hw + 0.24 - i * 0.018), top + 0.038 + i * 0.101, 0.16 - i * 0.043];
            rod(stem, tip, 0.015, 0.052, i === 1 ? main : accent);
          }
      }
      break;
    case 'dasymutilla':
      for (const i of [-1, 0, 1]) bead([i * hw * 0.73, top - Math.abs(i) * 0.03, 0.13], 0.082, main);
      break;
    case 'gromphadorhina':
      feelers(hw + 0.17, 0.11);
      for (const s of sides) bead([s * hw * 0.46, top - 0.056, 0.19], 0.077, light);
      break;
    case 'phrixothrix':
      f.oval(0, top - 0.015, 0.16, 0.067, 0.046, 0.062, 0xe54032);
      break;
    case 'acanthaspis':
      rod([0, hy + hh * 0.06, 0.04], [0, top + 0.175, 0.036], hw * 1.38, 0, main);
      break;
    case 'colobopsis':
      rod([0, hy + hh * 0.27, 0.11], [0, top + 0.03, 0.11], hw * 0.95, hw * 1.16, main);
      f.oval(0, top + 0.037, 0.11, hw * 1.07, 0.025, hw * 1.07, light);
      break;
    case 'dryococelus':
      f.oval(0, top - 0.04, 0.12, hw * 0.92, 0.054, hd * 0.89, accent);
      break;
    case 'menacanthus':
      bead([0, hy - hh * 0.67, front - 0.024], 0.044, accent);
      break;
    case 'chrysochroa':
    case 'mantispa':
    case 'nemoptera':
    case 'halobates':
    case 'photuris':
      feelers(hw + 0.094, 0.24, main);
      break;
    case 'ampulex':
    case 'peruphasma':
    case 'pyrrhocoris':
    case 'sagra':
      feelers(hw + 0.16, 0.21, id === 'peruphasma' ? ink : main);
      break;
  }

  f.bind(root);
  const span = (u) => Math.sqrt(Math.max(0, 1 - u * u));
  const belt = (v, color, radius = 0.057) => {
    const scale = span(v) * 1.09;
    f.oval(0, y + h * v, 0, w * scale, radius, d * scale, color, 12, 6);
  };
  const seam = (u, color, width = 0.014) => {
    // Raised paint follows a meridian. Tuck each lip beneath the curved
    // shell so the plate reads from the flank as well as from the front.
    let prev;
    for (let i = -7; i <= 7; i++) {
      const a = i * 0.198;
      const row = [-1, -0.95, 0, 0.95, 1].map((k) => {
        const x = u + k * (width / w) * (1 - 0.69 * (i / 7) ** 2);
        const r = span(x);
        const relief = Math.abs(k) === 1 ? -0.044 : k ? 0.006 : 0.014;
        return { x: x * w, y: y + h * r * Math.sin(a), z: d * r * Math.cos(a) + relief };
      });
      if (prev)
        for (let j = 0; j < 4; j++) {
          f.tri(prev[j], prev[j + 1], row[j], color);
          f.tri(row[j], prev[j + 1], row[j + 1], color);
        }
      prev = row;
    }
    if (u) f.oval(u * w, y, -d * 0.44, width * 1.55, h * 0.86, d * 0.65, color, 8, 8);
  };
  const stud = (u, v, radius, color, center) => {
    const z = d * span(Math.hypot(u, v));
    for (const s of sides) {
      const x = u * w,
        cy = y + v * h;
      f.oval(x, cy, s * z, radius, radius, radius * 0.63, color, 8, 4);
      if (center) f.oval(x, cy, s * (z + radius * 0.51), radius * 0.62, radius * 0.62, radius * 0.32, center, 7, 4);
    }
  };
  switch (id) {
    case 'lamprima':
      seam(0, light, w * 0.205);
      for (const s of sides) seam(s * 0.24, dusk, 0.009);
      break;
    case 'ceroplophana':
      f.oval(0, y, d * 0.72, w * 0.67, h * 0.63, d * 0.36, light, 12, 8);
      stud(0, 0.07, w * 0.225, dusk, accent);
      break;
    case 'pyrops':
      belt(-0.4, accent);
      belt(0.52, metal, 0.029);
      stud(0, 0.07, w * 0.29, dusk, brass);
      break;
    case 'brevisana':
      stud(0, 0.07, w * 0.29, accent, main);
      break;
    case 'graphocephala':
    case 'deroplatys':
      // Chevron stripes follow both faces of the arched shell.
      for (const s of sides)
        for (const k of sides)
          for (const row of [-0.29, 0.19, 0.61]) {
            const point = (u) => [s * w * u, y + h * (row - u * 0.4), k * d * span(Math.hypot(u, row - u * 0.4))];
            const r = id === 'deroplatys' ? 0.019 : 0.041;
            const color = id === 'deroplatys' ? dusk : accent;
            rod(point(0), point(0.41), r, r, color);
            rod(point(0.41), point(0.75), r, r * 0.61, color);
          }
      break;
    case 'phanaeus':
      f.oval(0, y + h * 0.78, 0, w * 1.32, h * 0.28, d * 1.31, accent, 14, 4);
      break;
    case 'pachyrhynchus':
    case 'polyphylla':
    case 'pheropsophus':
    case 'heteropteryx':
      for (const s of sides) {
        stud(s * 0.47, 0.34, w * 0.176, accent);
        if (id !== 'pheropsophus') stud(s * 0.35, -0.4, w * 0.15, accent);
        if (id === 'pheropsophus') {
          const tip = [s * (w + 0.07), hy + hh + 0.21, -d * 0.71];
          rod([s * w * 0.55, y + h * 0.33, -d * 0.3], tip, 0.102, 0.071, ink);
          bead(tip, 0.077, accent);
        }
        if (id === 'heteropteryx')
          for (const a of [0.41, 1.05, 1.47]) {
            rod([s * w * a * 0.52, y + h * 0.43, -d * 0.39], [s * w * a, top + 0.32 - a * 0.32, -d], 0.105, 0, main);
          }
      }
      if (id !== 'heteropteryx') stud(0, id === 'pheropsophus' ? -0.37 : -0.12, w * 0.157, accent);
      break;
    case 'sphaerocoris':
      for (const s of sides) stud(s * 0.48, 0.16, w * 0.27, accent, main);
      stud(0, -0.47, w * 0.17, accent, main);
      break;
    case 'platymeris':
    case 'myrmeleon':
    case 'pyrrhocoris':
      for (const s of sides) stud(s * 0.47, -0.27, w * 0.17, accent);
      if (id === 'pyrrhocoris') f.box(0, y + 0.19 * h, 0, w * 0.53, w * 0.53, d * 2.02, accent, Math.PI / 4);
      break;
    case 'brachinus': {
      seam(0, ink);
      const tip = [w + 0.057, top + 0.025, -0.19];
      rod([0, y + h * 0.15, -d * 0.44], tip, 0.105, 0.058, accent);
      bead(tip, 0.091, metal);
      break;
    }
    case 'acanthaspis':
      // The ragged shroud extends from the hood down the back.
      rod([0, hy + 0.014, -0.069], [0, y - h * 0.52, -d * 0.4], hw * 1.07, w * 1.11, main);
      for (const i of [-2, -1, 0, 1, 2]) {
        rod(
          [i * w * 0.42, y - h * 0.48, -d * 0.61],
          [i * w * 0.59, y - h * (0.99 - (i % 2 ? 0.18 : 0)), -d],
          w * 0.29,
          0,
          dusk
        );
      }
      break;
    case 'gryllotalpa':
      f.oval(0, y + h * 0.56, 0, w * 1.03, h * 0.54, d * 1.01, light, 10, 6);
      break;
    case 'gyrinus':
      // A polished rim tracing the ripple at its waterline.
      f.oval(0, y - h * 0.58, 0, 1.32 * w, 0.023, 1.32 * d, accent, 16, 4);
      belt(0.09, dusk);
      break;
    case 'phrixothrix':
      for (const t of [-0.55, 0, 0.55]) stud(0, t, 0.05, accent);
      break;
    case 'helicopsyche': {
      const cy = top + 0.095,
        r = w * 1.15;
      rod([0, y, 0], [0, cy, -0.11], 0.16, 0.26, dusk);
      f.oval(0, cy, -0.16, r, r, 0.24, main, 12, 8);
      // The spiral is raised on both sides of the case.
      for (const s of sides) {
        let p;
        for (let i = 0; i <= 21; i++) {
          const a = i * 0.56,
            k = i / 23;
          const q = [Math.cos(a) * r * k, cy + Math.sin(a) * r * k, -0.16 + s * 0.24 * span(k)];
          if (p) f.rod(p, q, 0.023, 0.023, dusk, 4);
          p = q;
        }
      }
      break;
    }
    case 'arachnocampa':
      // The silk hangs from a paired stalk on the back of the thorax.
      for (const s of sides) {
        const end = [s * (w + 0.33), top + 0.25, -0.16];
        rod([0, y + h * 0.33, 0], end, 0.044, 0.013, dusk);
        for (let i = 0; i < 3; i++) {
          const x = end[0] * (1 - i * 0.19),
            cy = end[1] - i * 0.025;
          const count = i === 1 ? 4 : 3;
          if (i) rod(end, [x, cy, -0.16], 0.012, 0.01, light);
          rod([x, cy, -0.16], [x, cy - count * 0.137, -0.16], 0.008, 0.007, light);
          for (let j = 1; j <= count; j++) f.oval(x, cy - j * 0.137, -0.16, 0.032, 0.039, 0.032, accent, 5, 3);
        }
      }
      break;
    case 'melanophila':
      for (const i of [-2, -1, 0, 1, 2]) {
        const tip = [i * (w * 0.53), top + 0.26 - Math.abs(i) * 0.043, -0.21];
        rod([i * w * 0.25, y + h * 0.17, -0.14], tip, 0.128, 0, accent);
      }
      stud(0, -0.12, 0.086, accent);
      break;
    case 'phloeodes':
      for (const v of [-0.36, 0.36]) {
        f.box(0, y + h * v, 0, w * 1.94, h * 0.72, d * 1.88, main);
        for (const s of sides) for (const k of sides) bead([s * w * 0.63, y + h * v, k * d * 0.94], 0.061, light);
      }
      break;
    case 'chrysochroa':
      for (const s of sides) seam(s * 0.5, accent, 0.028);
      break;
    case 'dytiscus':
      f.oval(0, y, 0, w * 1.06, h * 1.05, d * 0.55, accent, 12, 8);
      seam(0, ink);
      break;
    case 'micronecta':
    case 'notonecta':
    case 'lethocerus':
      seam(0, light, w * 0.085);
      break;
    case 'eupholus':
    case 'trachelophorus':
    case 'gromphadorhina':
    case 'menacanthus':
      for (const v of [-0.33, 0.33]) belt(v, dusk);
      break;
    case 'megachile':
      for (const v of [-0.55, -0.1, 0.35]) belt(v, light, 0.054);
      break;
    case 'onymacris':
      stud(0, 0.36, w * 0.21, accent, light);
      break;
    case 'photuris':
    case 'sagra':
    case 'colobopsis':
      stud(0, -0.21, w * (id === 'sagra' ? 0.39 : 0.72), accent, light);
      break;
    case 'ampulex':
    case 'dryococelus':
    case 'meganeura':
      belt(0, id === 'ampulex' ? light : accent, 0.023);
      break;
    case 'cypraea': {
      // Royal Porcelain: a glossy egg-shaped golden cowrie dome carried on the back, wrapped by
      // two dark velvety mantle lobes, with the pale dorsal seam and the narrow toothed slit underneath.
      const cy = y + h * 0.42, cz = -d * 0.62;
      const rx = w * 1.08, ry = h * 0.78, rz = d * 0.92;
      // muscular foot spreading out beneath
      f.oval(0, y - h * 0.92, d * 0.1, w * 1.25, h * 0.16, d * 1.35, light, 14, 5);
      // porcelain dome: dark base coat, golden body, lighter polished crown
      f.oval(0, cy, cz, rx * 1.04, ry * 1.04, rz * 1.04, dusk, 18, 10);
      f.oval(0, cy, cz, rx, ry, rz, main, 18, 10);
      f.oval(0, cy + ry * 0.28, cz + rz * 0.05, rx * 0.72, ry * 0.62, rz * 0.86, light, 16, 8);
      // mirror highlight streak
      f.oval(-rx * 0.3, cy + ry * 0.62, cz + rz * 0.38, rx * 0.26, ry * 0.08, rz * 0.2, accent, 8, 4);
      // pale dorsal seam running front to back over the crown
      for (let i = 0; i <= 10; i++) {
        const t = -1 + (2 * i) / 10;
        const zz = cz + t * rz * 0.86;
        const yy = cy + ry * Math.sqrt(Math.max(0, 1 - (t * 0.86) ** 2)) * 0.98;
        f.oval(0, yy, zz, rx * 0.045, ry * 0.05, rz * 0.1, accent, 5, 3);
      }
      // mantle lobes folded up over both flanks
      for (const s of sides) {
        f.oval(s * rx * 0.9, cy - ry * 0.08, cz, rx * 0.2, ry * 0.78, rz * 0.82, ink, 10, 6);
        for (const t of [-0.45, 0, 0.45]) f.oval(s * rx * 1.06, cy + ry * 0.12, cz + t * rz * 0.7, rx * 0.05, ry * 0.07, rz * 0.06, light, 5, 3);
      }
      // toothed slit on the underside of the shell
      f.oval(0, cy - ry * 0.9, cz, rx * 0.12, ry * 0.12, rz * 0.8, ink, 8, 4);
      for (let i = -3; i <= 3; i++) for (const s of sides)
        f.oval(s * rx * 0.14, cy - ry * 0.86, cz + i * rz * 0.2, rx * 0.04, ry * 0.04, rz * 0.04, accent, 4, 3);
      break;
    }
    case 'papustyla': {
      // Emerald Spire: a tall jewel-green conical tree-snail shell on the back, whorl sutures in lighter green,
      // a golden spiral band and a golden-white lip beside the aperture.
      const bx = 0, by = y + h * 0.1, bz = -d * 0.7;
      const R = w * 0.98;
      // foot
      f.oval(0, y - h * 0.92, d * 0.1, w * 1.2, h * 0.15, d * 1.4, light, 14, 5);
      // body whorl
      f.oval(bx, by, bz, R * 1.04, R * 0.86, d * 0.86, dusk, 16, 9);
      f.oval(bx, by, bz, R, R * 0.82, d * 0.82, main, 16, 9);
      // stacked, shrinking whorls rising into the spire
      const tiers = 5;
      for (let i = 0; i < tiers; i++) {
        const k = i / tiers;
        const r = R * (0.86 - 0.68 * k);
        const yy = by + R * (0.55 + 1.55 * k);
        f.oval(bx, yy, bz - d * 0.04 * i, r, R * 0.34, r * 0.86, i % 2 ? main : light, 14, 6);
        // suture ring just under each whorl
        f.oval(bx, yy - R * 0.2, bz - d * 0.04 * i, r * 1.08, R * 0.045, r * 0.94, dusk, 14, 3);
      }
      f.oval(bx, by + R * 2.2, bz - d * 0.2, R * 0.12, R * 0.14, R * 0.11, accent, 8, 4);
      // golden spiral band around the body whorl
      f.oval(bx, by - R * 0.18, bz, R * 1.03, R * 0.07, d * 0.85, accent, 16, 3);
      // glossy streak on the front-left of the spire
      f.rod([bx - R * 0.3, by + R * 1.8, bz + R * 0.45], [bx - R * 0.55, by + R * 0.5, bz + R * 0.62], R * 0.05, R * 0.035, light, 5);
      // aperture and golden lip on the right
      f.oval(bx + R * 0.62, by - R * 0.05, bz + d * 0.5, R * 0.3, R * 0.46, d * 0.3, accent, 10, 6);
      f.oval(bx + R * 0.6, by - R * 0.05, bz + d * 0.62, R * 0.18, R * 0.32, d * 0.2, ink, 8, 5);
      break;
    }
  }
}
