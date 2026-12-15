// Bind-space anatomy and tells for the seven second-book hunts. Each prop
// (even the leaf-litter hatch) shares the actor's one skinned draw call.
import { MathUtils, Quaternion, Vector3 } from 'three';

export const undergrowth = {
  archaea: { y: 0.55, nose: 0.54, neck: 0.69, face: 0.25, scale: 1.27, eight: true },
  megamonodontium: { y: 0.46, nose: 0.42, face: 0.4, scale: 1.39, eight: true },
  douglassarachne: { y: 0.48, nose: 0.46, face: 0.27, scale: 1.2, eight: true },
  sirenobethylus: { y: 0.62, nose: 0.55, face: 0.25, scale: 1.11, flies: true },
  deinocroton: { y: 0.29, nose: 0.53, face: 0.21, scale: 0.9, eight: true },
  meganeuropsis: { y: 0.51, nose: 0.58, face: 0.32, scale: 1.37, flies: true },
  pambdelurion: { y: 0.42, nose: 0.94, face: 0.51, scale: 1.56, swims: true },
};

const { sin, cos, PI } = Math;
const sides = [-1, 1];
const axis = new Vector3(0, 0, 1),
  tangent = new Vector3();
const fixed = new Quaternion();

// Hairs, thorns and their broken-off twigs stay on the correct side of
// each knee during the foot-plant solver's two independent rotations.
export function bristles(f, a, b, s, thorns, shade, tip) {
  const n = thorns ? 5 : 8;
  for (let i = 1; i <= n; i++) {
    const p = a.map((v, j) => v + ((b[j] - v) * i) / (n + 1));
    const r = thorns ? 0.061 : 0.021;
    const k = thorns ? 0.39 - 0.19 * sin(i * 4) : 0.14;
    const end = [p[0] + k * s * 0.53, p[1] + k * 0.61, p[2] + (i % 2 ? k : -k) * 0.46];
    f.rod(p, end, r, 0.003, i % 3 ? shade : tip, thorns ? 5 : 3);
    if (thorns && i % 2) {
      const twig = end.map((v, j) => (p[j] + v) / 2);
      f.rod(twig, [end[0], end[1] - 0.13, end[2] - k * 0.38], 0.031, 0.002, tip, 4);
    }
  }
}

export function buildHunter(id, f, root, leg, { wings, segments, eyes, jaws, feelers, legs }, palette, wild) {
  const { ink, dusk, main, light, accent, color } = palette;
  const { y, nose, face, neck = 0.04, flies, eight } = undergrowth[id];
  const h = y + neck;
  const hunter = id === 'archaea',
    trap = id === 'megamonodontium',
    briar = id === 'douglassarachne';
  const tick = id === 'deinocroton',
    wasp = id === 'sirenobethylus';
  const head = f.joint(0, h, nose, root);
  const dye = [ink, color, light];
  const shell = (name, at, size, tint = dye) => {
    if (f.models) f.part(name, at, size, tint);
    else f.oval(...at, ...size, tint[1], 10, 5);
  };
  const joint = (name, at, parent) => {
    const bone = f.joint(...at, parent);
    bone.name = name;
    return bone;
  };
  const eye = (at, r) => {
    eyes.push(f.joint(...at, head));
    f.oval(...at, r * 1.08, r * 1.12, r * 0.93, light, 7, 4);
    const lens = [at[0], at[1], at[2] + r * 0.31];
    if (f.models && flies) f.part('Eye', lens, [r, r, r], [ink, main, accent]);
    else {
      f.oval(...lens, r, r, r, 0x100e1c);
      f.oval(at[0] - 0.24 * r, at[1] + 0.32 * r, lens[2] + 0.86 * r, r * 0.28, r * 0.21, r * 0.25, 0xffffd8, 5, 3);
    }
  };
  // The independent mouth plates open radially. The same rings disappear
  // below the sand when the head tips up to resemble an exposed fossil.
  if (id === 'pambdelurion') {
    for (let i = 0; i < 10; i++) {
      const t = i / 9,
        z = 0.64 - 2.32 * t,
        w = 0.56 - 0.36 * t ** 2;
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      shell('Carapace', [0, y, z], [w, 0.74 * w, 0.29], [ink, i % 2 ? main : dusk, light]);
      for (const s of sides) {
        const base = [s * w * 0.65, y, z];
        const end = [s * w * 2.18, y - 0.12, z - 0.36];
        if (f.models) f.wing('Fin', base, end, 0.19, 0.094, dye);
        else f.oval(w * s * 1.39, y - 0.05, z - 0.13, w * 0.79, 0.06, 0.2, light, 6, 3);
        f.rod(base, [s * w, 0.01, z - 0.11], 0.104, 0.034, dusk);
      }
    }
    f.bind(head);
    shell('Thorax', [0, h, nose - 0.04], [0.56, 0.53, 0.39]);
    f.oval(0, h, nose + 0.23, 0.46, 0.46, 0.17, 0x26101e, 16);
    const teeth = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      const pivot = [0.41 * cos(a), h + 0.41 * sin(a), nose + 0.23];
      const plate = joint('Mouth plate', pivot, head);
      teeth.push(plate);
      if (f.models)
        f.part(
          'Tooth',
          [0, h, nose + 0.23],
          [1, 1, 1],
          [ink, accent, 0xffe3ba],
          new Quaternion().setFromAxisAngle(axis, a)
        );
      else {
        const tip = [0.37 * cos(a), h + 0.37 * sin(a), nose + 0.52];
        f.rod(pivot, tip, 0.109, 0.071, accent, 6);
        f.rod(tip, [0.107 * cos(a), h + 0.107 * sin(a), nose + 0.5], 0.071, 0.005, 0xffe3ba);
      }
    }
    return {
      head,
      pose({ hide, wind, strike, idle, state }) {
        root.position.y -= hide * (root.position.y + 0.446);
        root.position.z -= hide * nose;
        root.rotation.z *= 1 - hide;
        for (const { bone } of segments) bone.rotation.z *= 1 - hide;
        root.rotation.x *= 1 - hide;
        head.rotation.x = head.rotation.x * (1 - hide) - (hide * PI) / 2 - wind * 0.53;
        head.rotation.y *= 1 - hide;
        const gape = (state.aim?.move === 'sand' ? 0.66 : 1.28) * wind;
        for (let i = 0; i < teeth.length; i++) {
          const tooth = teeth[i],
            a = (i * PI) / 6;
          const open = 0.06 + gape - strike * 0.23 + 0.049 * sin(idle * 4 - a);
          // The opening axis for every plate is tangent to the circle.
          tooth.quaternion.setFromAxisAngle(tangent.set(-sin(a), cos(a), 0), open);
        }
      },
    };
  }

  f.bind(root);
  shell('Thorax', [0, y, 0.05], tick ? [0.44, 0.22, 0.56] : trap ? [0.47, 0.38, 0.61] : [0.34, 0.29, 0.5]);
  let sac, valves, lid, silk;
  if (eight) {
    if (hunter) {
      f.rod([0, y, 0.23], [0, h, nose], 0.19, 0.121, dusk, 9);
      for (const s of sides) f.rod([s * 0.14, y, 0.31], [s * 0.09, h, nose + 0.06], 0.069, 0.042, main);
      if (wild) {
        silk = joint('Dragline', [0, y + 0.29, -0.62], root);
        f.rod([0, y + 0.29, -0.62], [0, y + 0.64, -0.62], 0.013, 0.006, 0xcbdbcd, 4);
      }
    } else if (trap && wild) {
      lid = joint('Hatch', [0, 0.068, -1.21], root);
      if (f.models) f.part('Trapdoor', [0, 0.068, 0], [1.24, 1, 1.24], [0x211d17, 0x544635, 0xa89a59]);
      else {
        f.oval(0, 0.07, 0, 1.24, 0.087, 1.24, 0x554031, 16, 4);
        for (let i = 0; i < 12; i++)
          f.oval(
            0.82 * sin(i * 2.4),
            0.14,
            0.82 * cos(i * 2.4),
            0.13,
            0.04,
            0.23,
            i % 2 ? 0x656135 : 0x946f45,
            5,
            3,
            0.041
          );
      }
    }
    sac = joint('Abdomen', [0, y, -0.12], root);
    if (tick) {
      shell('Thorax', [0, y + 0.053, -0.48], [0.53, 0.31, 0.69], [ink, main, accent]);
      for (const s of sides)
        for (let j = 0; j < 5; j++) {
          const z = -0.8 + j * 0.13;
          f.oval(s * (0.46 - (j - 2.5) ** 2 * 0.019), y + 0.14, z, 0.081, 0.09, 0.082, dusk, 6, 3);
        }
      f.bind(root);
      shell('Carapace', [0, y + 0.16, 0.12], [0.36, 0.14, 0.4], [ink, dusk, light]);
    } else {
      const r = trap ? 0.47 : briar ? 0.34 : 0.39;
      shell('Pelt', [0, y + 0.078, -0.51], [r, r * 0.95, 0.58], [ink, trap ? dusk : main, accent]);
      if (briar)
        for (const s of sides)
          for (let j = 0; j < 6; j++) {
            const z = -0.92 + j * 0.16;
            f.rod(
              [s * 0.12, y + 0.14, z],
              [s * (0.25 + 0.12 * sin(2 * j)), y + 0.81 - j * 0.046, z - 0.27],
              0.1,
              0,
              j % 2 ? main : accent
            );
          }
    }
  } else if (wasp) {
    f.rod([0, y, -0.11], [0, y, -0.76], 0.124, 0.066, ink, 8);
    shell('Banded', [0, y, -0.78], [0.31, 0.29, 0.44], [ink, main, accent]);
    valves = sides.map((s) => {
      const valve = joint('Clamp', [0, y, -0.97], root);
      if (f.models) f.part('Valve', [0, y, -0.97], [1, s, -1.12], [ink, accent, light]);
      else {
        f.oval(0, y + s * 0.28, -1.55, 0.42, 0.124, 0.55, accent, 10, 5);
        for (const x of sides)
          for (let i = 1; i < 6; i++) {
            const z = -1.08 - i * 0.142;
            f.rod([x * 0.29, y + s * 0.28, z], [x * 0.36, y - 0.04 * s, z + 0.08], 0.066, 0, light);
          }
      }
      return valve;
    });
  } else {
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        z = -0.4 - 2.31 * t;
      const r = 0.167 - 0.084 * sin(t * PI * 0.81);
      segments.push({ bone: f.joint(0, y, z, root), i, t });
      shell('Carapace', [0, y, z], [r, r, 0.21], [ink, i % 2 ? main : color, i > 6 ? accent : light]);
    }
    for (const s of sides) f.rod([0, y, -2.73], [s * 0.14, y + 0.02, -3.04], 0.063, 0.01, accent);
  }

  for (const s of sides) {
    const reach = tick ? 0.76 : briar ? 1.44 : hunter ? 1.32 : trap ? 1.1 : 0.71;
    const height = tick ? 0.5 : briar ? 1.16 : hunter ? 1.03 : trap ? 0.81 : 0.64;
    const n = eight ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      leg(
        s,
        i,
        0.31 - t * 0.61,
        reach * (0.82 + 0.22 * sin(PI * t)),
        reach * (0.85 - 1.66 * t),
        height + 0.08 * cos(i * 2)
      );
    }
    if (flies) {
      for (const j of sides) {
        const base = [s * 0.136, y + 0.227, j * 0.14];
        const tip = [s * (wasp ? 1.52 : j > 0 ? 2.9 : 2.56), y + 0.29, 0.49 * j - (wasp ? 0.69 : 0.11)];
        wings.push({ bone: f.joint(...base, root), s, lag: j > 0 ? 0 : wasp ? 0.46 : 1.63 });
        if (f.models) f.wing('Wing', base, tip, wasp ? 0.235 : 0.345, 0.08, dye);
        else
          f.oval((base[0] + tip[0]) / 2, y + 0.25, (base[2] + tip[2]) / 2, Math.abs(tip[0]) * 0.49, 0.041, 0.26, light);
        f.rod(base, tip, 0.031, 0.009, accent);
      }
    }
    f.bind(head);
    if (wasp) {
      const start = [s * 0.15, h + 0.096, nose];
      const elbow = [s * 0.28, h + 0.33, nose + 0.31];
      feelers.push({ bone: f.joint(...start, head), s });
      f.rod(start, elbow, 0.029, 0.015, dusk);
      f.rod(elbow, [s * 0.36, h + 0.26, nose + 0.58], 0.022, 0.032, accent);
    }
    if (tick) {
      f.rod([s * 0.12, h, nose], [s * 0.088, h - 0.08, nose + 0.36], 0.071, 0.007, light);
      continue;
    }
    if (flies) {
      eye([s * face * 0.81, h + 0.071, nose + 0.102], wasp ? 0.119 : 0.209);
    } else {
      for (let i = 0; i < 4; i++) {
        const a = i * 0.34 + 0.247;
        eye([s * face * sin(a), h + 0.11 - i * 0.032, nose + face * cos(a) * 0.91], face * (i ? 0.123 : 0.195));
      }
    }
    const base = [s * face * 0.46, h - face * 0.32, nose + face * 0.55];
    const bone = joint('Mandible', base, head);
    jaws.push({ bone, s });
    const len = hunter ? 1.14 : trap ? 0.57 : 0.246;
    if (f.models) f.part(hunter ? 'Shears' : 'Jaw', base, [s * (hunter ? 1 : len), len, len], [ink, dusk, accent]);
    else {
      const bend = [base[0] + s * len * 0.21, base[1] - 0.09, base[2] + len * 0.75];
      f.rod(base, bend, 0.099, 0.066, dusk, 7);
      f.rod(bend, [s * 0.033, base[1] - 0.13, base[2] + len], 0.064, 0.002, accent);
    }
  }
  f.bind(head);
  shell(eight ? 'Thorax' : 'Predator', [0, h, nose], [face, face * 0.83, face]);
  if (tick) f.rod([0, h, nose], [0, h - 0.08, nose + 0.49], 0.062, 0.018, accent, 8);

  let feather,
    turn = 0;
  if (tick && wild) {
    feather = joint('Quill', [0, h, nose + 0.44], head);
    f.rod([-0.32, h, nose + 0.37], [1.08, h + 0.146, nose + 0.7], 0.026, 0.012, 0xf1e2bf);
    for (let j = 0; j < 16; j++) {
      const x = 0.05 + j * 0.05,
        z = nose + 0.44 + x * 0.23;
      const w = 0.216 * sin((j / 16) * PI);
      for (const s of sides)
        f.rod(
          [x, h + x * 0.11, z],
          [x + 0.24, h + x * 0.14, z + s * w + 0.05],
          0.033,
          0.011,
          j < 10 ? 0xd9c99a : 0x443329,
          3
        );
    }
  }
  return {
    head,
    pose({ hide, state, wind, strike, idle, dt, reduced }) {
      const move = state.aim?.move;
      if (hunter) {
        // The dragline drops on the 24th second of the server's ambush.
        // Meet the scurrying spider at ground level, lift and chew.
        const p = state.ambush ?? 0;
        const spread = MathUtils.smoothstep(p, 23.2, 23.96) * (1 - MathUtils.smoothstep(p, 24.12, 24.45));
        const carry = MathUtils.smoothstep(p, 24.36, 24.84) * (1 - MathUtils.smoothstep(p, 29.4, 30.1));
        const shear = move === 'silk' ? 0 : wind + spread * 0.72;
        root.position.y += hide * 2.27;
        root.rotation.x += hide * 0.88;
        head.rotation.x += 0.32 - wind * 0.35 + 0.35 * strike - carry * 0.66;
        for (const { bone, s } of jaws) {
          bone.rotation.y =
            s * (0.055 + 0.54 * shear - 0.045 * strike + 0.022 * sin(idle * (state.behavior === 'feed' ? 16 : 3)));
        }
        if (silk) {
          silk.quaternion.copy(root.quaternion).invert();
          silk.scale.set(hide, hide * 13, hide);
        }
        for (const { upper, lower, s } of legs) {
          upper.rotation.z += s * hide * 0.6;
          lower.rotation.z -= s * hide * 0.84;
        }
      } else if (trap) {
        if (lid) {
          const ambush = move === 'trapdoor' ? 1 - MathUtils.smoothstep(wind, 0.32, 0.77) : 0;
          const cover = Math.max(ambush, hide);
          root.position.y -= cover * 1.51;
          // Cancel the thorax's rotation and drop. The hinge stays on the
          // soil as the spider goes below it and surges back out.
          lid.quaternion.copy(root.quaternion).invert();
          lid.position.copy(lid.userData.pivot).sub(root.position).applyQuaternion(lid.quaternion);
          const open = Math.max(move === 'trapdoor' ? MathUtils.smoothstep(wind, 0.05, 0.68) : 0, 1 - cover);
          lid.quaternion.multiply(fixed.setFromAxisAngle(tangent.set(1, 0, 0), -open * 1.79));
          lid.scale.setScalar(Math.min(1, 3.8 * cover + (move === 'trapdoor' ? 1 : strike)));
        }
        head.rotation.x += 0.49 - wind * 0.73;
      } else if (briar) {
        root.rotation.z -= (0.18 + 0.08 * sin(idle * 1.3)) * hide;
        root.position.y -= 0.375 * hide;
        head.rotation.x += 0.56 * hide;
        for (const { upper, lower, s, offset } of legs) {
          const curl = hide * (0.84 + 0.21 * sin(offset * 15)) - 0.31 * wind;
          upper.rotation.z += s * curl;
          lower.rotation.z += s * (0.63 * curl + wind * 1.04 - strike * 0.12);
        }
      } else if (tick) {
        const drain = state.behavior === 'drinking' ? 1 : 0;
        const swell = drain * (0.94 + 0.06 * sin(6.5 * idle));
        sac.scale.set(1 + 0.48 * swell, 1 + 0.92 * swell, 1 + 0.38 * swell);
        sac.position.y = 0.27 * swell;
        head.rotation.x += 0.32 * drain - wind * 0.55;
        if (feather) {
          feather.scale.setScalar(drain);
          feather.rotation.z = 0.07 + 0.13 * sin(idle * 6.5);
        }
      } else if (wasp) {
        const feint = move === 'feint';
        const rotate = move === 'clamp' ? MathUtils.smoothstep(wind, 0, 0.36) : strike > 0 && turn > 0.5 ? 1 : 0;
        turn = reduced ? rotate : MathUtils.damp(turn, rotate, 13, dt);
        root.rotation.y += turn * PI;
        const gape =
          0.09 +
          (state.behavior === 'feed' ? 0.21 : 0) +
          0.047 * sin(idle * 3) +
          (feint ? 0 : wind * 0.56) -
          strike * 0.18;
        valves[0].rotation.x = -gape;
        valves[1].rotation.x = gape;
        if (feint) for (const { bone, s } of wings) bone.rotation.z += s * wind * 0.66;
      } else {
        const plunge = move === 'plunge' ? wind : 0;
        for (const { bone, s } of wings) {
          bone.rotation.y += (s * 1.36 - bone.rotation.y) * plunge;
          bone.rotation.z *= 1 - plunge;
        }
        for (const seg of segments) {
          seg.bone.position.y = sin(seg.t * PI) * wind * 0.37;
          seg.bone.rotation.x = wind * cos(seg.t * PI) * 0.46;
        }
      }
    },
  };
}
