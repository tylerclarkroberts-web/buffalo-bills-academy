// Bind-space anatomy and tells for the seven Deep Strata prehistoric hunts.
const { sin, cos, PI } = Math;
const sides = [-1, 1];

export const deepStrataRigs = {
  sanctacaris: { y: 0.41, nose: 0.68, face: 0.34, scale: 1.24, swims: true },
  pterygotus: { y: 0.44, nose: 0.92, face: 0.44, scale: 1.62, swims: true },
  clatrotitan: { y: 0.56, nose: 0.62, face: 0.32, scale: 1.38, flies: true },
  coxoplectoptera: { y: 0.52, nose: 0.54, face: 0.28, scale: 1.16, flies: true },
  hurdia: { y: 0.46, nose: 0.86, face: 0.42, scale: 1.46, swims: true },
  hibbertopterus: { y: 0.38, nose: 0.78, face: 0.52, scale: 1.54, swims: true },
  brontoscorpio: { y: 0.44, nose: 0.62, face: 0.38, scale: 1.42, eight: true },
  dynastes: { y: 0.56, nose: 0.88, face: 0.46, scale: 2.35 },
  goliathscorpio: { y: 0.52, nose: 0.78, face: 0.44, scale: 2.48, eight: true },
  acidpulex: { y: 0.64, nose: 0.74, face: 0.4, scale: 2.75 },
};

export function buildPrehistoric(id, f, root, leg, { wings, segments, eyes, jaws, feelers }, palette) {
  const { ink, dusk, main, light, accent, color } = palette;
  const { y, nose, face, flies, eight } = deepStrataRigs[id];
  const h = y + 0.04;
  const head = f.joint(0, h, nose, root);
  const dye = [ink, color, light];
  const shell = (name, at, size, tint = dye) => {
    if (f.models) f.part(name, at, size, tint);
    else f.oval(...at, ...size, tint[1], 8, 4);
  };
  const joint = (name, at, parent) => {
    const bone = f.joint(...at, parent);
    bone.name = name;
    return bone;
  };
  const eye = (at, r) => {
    eyes.push(f.joint(...at, head));
    f.oval(...at, r * 1.06, r * 1.08, r * 0.92, light, 6, 4);
    const lens = [at[0], at[1], at[2] + r * 0.28];
    f.oval(...lens, r, r, r, 0x100e1c, 6, 4);
    f.oval(at[0] - 0.22 * r, at[1] + 0.3 * r, lens[2] + 0.8 * r, r * 0.26, r * 0.2, r * 0.24, 0xffffd8, 4, 3);
  };

  if (id === 'pterygotus') {
    // Broad segmented sea scorpion with swimming paddles, flat rudder telson, and long toothed shears.
    for (let i = 0; i < 8; i++) {
      const t = i / 7, z = 0.62 - 2.4 * t, w = 0.56 - 0.38 * t * t;
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      shell('Carapace', [0, y, z], [w, 0.42 * w + 0.08, 0.26], [ink, i % 2 ? main : dusk, light]);
    }
    const tail = f.joint(0, y, -1.96, root);
    segments.push({ bone: tail, i: 8, t: 1 });
    f.oval(0, y, -2.06, 0.46, 0.06, 0.38, accent, 7, 3);
    for (const s of sides) {
      // Swimming paddles
      const pBase = [s * 0.44, y - 0.04, 0.24];
      const pEnd = [s * 1.56, y - 0.14, -0.22];
      if (f.models) f.wing('Fin', pBase, pEnd, 0.26, 0.12, dye);
      else f.oval(s * 0.98, y - 0.09, 0.02, 0.56, 0.06, 0.24, light, 6, 3);
      for (let i = 0; i < 3; i++) leg(s, 0.52 - i * 0.22, 0.36, 0.66, 0.62, i * 0.7);
      // Forward toothed chelicerae
      const jBase = [s * 0.28, h - 0.04, nose + 0.28];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      const mid = [s * 0.46, h - 0.06, nose + 0.94];
      const tip = [s * 0.18, h - 0.08, nose + 1.48];
      f.rod(jBase, mid, 0.085, 0.065, dusk, 6);
      f.rod(mid, tip, 0.068, 0.015, accent, 6);
      f.rod(mid, [s * 0.36, h - 0.09, nose + 1.38], 0.048, 0.01, light, 5);
      eye([s * 0.36, h + 0.12, nose + 0.12], 0.12);
    }
    f.bind(head);
    shell('Carapace', [0, h, nose], [0.56, 0.26, 0.46]);
  } else if (id === 'brontoscorpio') {
    // Giant Silurian scorpion: heavy pincers, 8 legs, and high arched glowing venom stinger.
    f.bind(root);
    shell('Carapace', [0, y + 0.04, 0.02], [0.52, 0.3, 0.68], [ink, dusk, light]);
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const z = -0.58 - i * 0.28 + (i > 2 ? (i - 2) * 0.14 : 0);
      const ty = y + 0.12 + i * 0.28;
      const bone = f.joint(0, ty, z, root);
      segments.push({ bone, i, t });
      f.oval(0, ty, z, 0.22 - i * 0.024, 0.18 - i * 0.02, 0.19, i === 4 ? accent : dusk, 6, 4);
    }
    // Stinger tip
    f.rod([0, y + 1.24, -1.42], [0, y + 1.44, -1.04], 0.11, 0.014, accent, 6);
    for (const s of sides) {
      for (let i = 0; i < 4; i++) leg(s, 0.32 - i * 0.25, 0.36, 0.72, 0.64, i * 0.6);
      const jBase = [s * 0.34, h - 0.02, nose + 0.18];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      const elbow = [s * 0.86, h + 0.04, nose + 0.66];
      const claw = [s * 0.54, h + 0.02, nose + 1.26];
      f.rod(jBase, elbow, 0.11, 0.13, main, 6);
      f.oval(elbow[0], elbow[1], elbow[2] + 0.22, 0.18, 0.15, 0.32, main, 7, 4);
      f.rod(elbow, claw, 0.09, 0.018, accent, 6);
      f.rod(elbow, [s * 0.72, h - 0.02, nose + 1.2], 0.065, 0.014, light, 5);
      eye([s * 0.22, h + 0.14, nose + 0.14], 0.09);
    }
    f.bind(head);
    shell('Thorax', [0, h, nose], [0.46, 0.28, 0.38]);
  } else if (id === 'hibbertopterus') {
    // Wide, dome-carapaced Carboniferous sweep-feeder with spiny comb blades.
    for (let i = 0; i < 6; i++) {
      const t = i / 5, z = 0.34 - 1.85 * t, w = 0.74 - 0.44 * t * t;
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      shell('Carapace', [0, y + 0.05, z], [w, 0.38 * w + 0.1, 0.34], [ink, i % 2 ? main : dusk, light]);
    }
    f.bind(root);
    f.rod([0, y, -1.52], [0, y - 0.04, -2.08], 0.12, 0.02, dusk, 5);
    for (const s of sides) {
      for (let i = 0; i < 3; i++) leg(s, 0.34 - i * 0.36, 0.52, 0.88, 0.62, i * 0.7);
      // Sweep-feeding spiny blades
      const jBase = [s * 0.44, h - 0.08, nose + 0.24];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      const sweepEnd = [s * 0.68, h - 0.14, nose + 0.96];
      f.rod(jBase, sweepEnd, 0.09, 0.04, accent, 6);
      for (let k = 0; k < 4; k++) {
        const u = 0.25 + k * 0.22;
        const p = jBase.map((v, idx) => v + (sweepEnd[idx] - v) * u);
        f.rod(p, [p[0] - s * 0.22, p[1] - 0.06, p[2] + 0.18], 0.032, 0.008, light, 4);
      }
      eye([s * 0.42, h + 0.18, nose + 0.06], 0.1);
    }
    f.bind(head);
    shell('Carapace', [0, h + 0.06, nose], [0.76, 0.38, 0.56]);
  } else if (id === 'hurdia') {
    // Cambrian radiodont with giant hollow projecting prow carapace and lateral swimming flaps.
    for (let i = 0; i < 7; i++) {
      const t = i / 6, z = 0.42 - 1.9 * t, w = 0.46 - 0.26 * t * t;
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      shell('Carapace', [0, y, z], [w, 0.68 * w, 0.26], [ink, i % 2 ? main : dusk, light]);
      for (const s of sides) {
        const base = [s * w * 0.72, y - 0.03, z];
        const end = [s * w * 2.1, y - 0.1, z - 0.28];
        if (f.models) f.wing('Fin', base, end, 0.18, 0.08, dye);
        else f.oval(s * w * 1.4, y - 0.06, z - 0.12, w * 0.75, 0.05, 0.18, light, 5, 3);
      }
    }
    for (const s of sides) {
      const jBase = [s * 0.2, h - 0.14, nose + 0.12];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      f.rod(jBase, [s * 0.14, h - 0.26, nose + 0.56], 0.065, 0.02, accent, 5);
      eye([s * 0.44, h + 0.04, nose - 0.08], 0.12);
    }
    f.bind(head);
    // Iconic hollow forward-projecting head shield (prow)
    shell('Carapace', [0, h + 0.08, nose + 0.52], [0.58, 0.28, 0.86], [ink, main, light]);
    f.oval(0, h - 0.12, nose + 0.06, 0.24, 0.12, 0.24, accent, 7, 4);
  } else if (id === 'sanctacaris') {
    // Cambrian "Santa Claws": 5 pairs of raptorial head claws and a wide tail fan.
    for (let i = 0; i < 6; i++) {
      const t = i / 5, z = 0.46 - 1.65 * t, w = 0.44 - 0.16 * t;
      const bone = f.joint(0, y, z, root);
      segments.push({ bone, i, t });
      shell('Carapace', [0, y, z], [w, 0.52 * w, 0.24], [ink, i % 2 ? main : dusk, light]);
      for (const s of sides) {
        f.rod([s * w * 0.7, y - 0.04, z], [s * w * 1.45, 0.02, z - 0.1], 0.06, 0.02, dusk, 4);
      }
    }
    const fan = f.joint(0, y, -1.32, root);
    segments.push({ bone: fan, i: 6, t: 1 });
    f.oval(0, y, -1.42, 0.54, 0.05, 0.34, accent, 7, 3);
    for (const s of sides) {
      // Five pairs of grasping head claws fanned forward
      const jBase = [s * 0.24, h - 0.04, nose + 0.14];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      for (let k = 0; k < 5; k++) {
        const spread = 0.16 + k * 0.14;
        const reach = 0.48 + (k % 2) * 0.14;
        f.rod(
          [s * (0.18 + k * 0.05), h - 0.04, nose + 0.12 - k * 0.04],
          [s * (0.28 + spread), h - 0.12, nose + 0.18 + reach],
          0.042,
          0.008,
          k % 2 ? accent : light,
          4
        );
      }
      eye([s * 0.32, h + 0.1, nose + 0.08], 0.11);
    }
    f.bind(head);
    shell('Carapace', [0, h, nose], [0.46, 0.24, 0.38]);
  } else if (id === 'clatrotitan') {
    // Triassic giant singing insect with broad fluted resonating sound-mirror wings.
    f.bind(root);
    shell('Thorax', [0, y + 0.04, 0.14], [0.36, 0.34, 0.54], [ink, main, light]);
    shell('Abdomen', [0, y - 0.02, -0.78], [0.32, 0.3, 0.88], [ink, dusk, light]);
    for (const s of sides) {
      for (let i = 0; i < 3; i++) leg(s, 0.28 - i * 0.26, 0.3, 0.62, 0.68, i * 0.7);
      const wb = f.joint(s * 0.28, y + 0.2, 0.22, root);
      wings.push({ bone: wb, s, back: false, span: 1.55 });
      if (f.models) f.wing('Wing', [s * 0.28, y + 0.2, 0.22], [s * 1.92, y + 0.44, -0.58], 0.52, 0.18, [ink, light, accent]);
      else f.oval(s * 1.08, y + 0.3, -0.22, 0.86, 0.04, 0.46, light, 7, 3);
      // Resonating drum mirror spot on each wing
      f.oval(s * 1.02, y + 0.34, -0.18, 0.32, 0.05, 0.24, accent, 6, 3);
      const jBase = [s * 0.18, h - 0.1, nose + 0.16];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      f.rod(jBase, [s * 0.32, h - 0.2, nose + 0.56], 0.058, 0.015, accent, 5);
      const fb = f.joint(s * 0.14, h + 0.12, nose + 0.16, head);
      feelers.push({ bone: fb, s });
      f.rod([s * 0.14, h + 0.12, nose + 0.16], [s * 0.48, h + 0.36, nose + 0.86], 0.024, 0.006, light, 4);
      eye([s * 0.24, h + 0.08, nose + 0.12], 0.11);
    }
    f.bind(head);
    shell('Predator', [0, h, nose], [face, face * 0.86, face]);
  } else if (id === 'coxoplectoptera') {
    // coxoplectoptera: delicate mayfly wings, long tail filaments & mantis raptorial forelegs.
    f.bind(root);
    shell('Thorax', [0, y + 0.04, 0.1], [0.26, 0.26, 0.44], [ink, main, light]);
    shell('Abdomen', [0, y, -0.68], [0.18, 0.18, 0.72], [ink, dusk, light]);
    for (const s of [-1, 0, 1]) {
      f.rod([s * 0.05, y, -1.26], [s * 0.24, y + 0.12, -2.06], 0.018, 0.004, light, 4);
    }
    for (const s of sides) {
      for (let i = 0; i < 2; i++) leg(s, 0.04 - i * 0.24, 0.24, 0.54, 0.58, i * 0.7);
      // Forewing + smaller hindwing
      const w1 = f.joint(s * 0.2, y + 0.18, 0.18, root);
      wings.push({ bone: w1, s, back: false, span: 1.4 });
      if (f.models) f.wing('Wing', [s * 0.2, y + 0.18, 0.18], [s * 1.66, y + 0.54, -0.34], 0.4, 0.14, [ink, light, accent]);
      else f.oval(s * 0.92, y + 0.34, -0.1, 0.74, 0.03, 0.32, light, 6, 3);
      const w2 = f.joint(s * 0.18, y + 0.14, -0.08, root);
      wings.push({ bone: w2, s, back: true, span: 0.9 });
      if (f.models) f.wing('Wing', [s * 0.18, y + 0.14, -0.08], [s * 1.12, y + 0.3, -0.66], 0.24, 0.1, [ink, main, light]);
      else f.oval(s * 0.64, y + 0.22, -0.36, 0.46, 0.03, 0.2, main, 5, 3);
      // Mantis raptorial forelegs
      const jBase = [s * 0.18, h - 0.08, nose + 0.1];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      const knee = [s * 0.38, h - 0.24, nose + 0.48];
      f.rod(jBase, knee, 0.052, 0.036, main, 5);
      f.rod(knee, [s * 0.2, h - 0.04, nose + 0.84], 0.042, 0.01, accent, 5);
      eye([s * 0.22, h + 0.08, nose + 0.1], 0.12);
    }
    f.bind(head);
    shell('Predator', [0, h, nose], [face, face * 0.88, face]);
  } else if (id === 'dynastes') {
    // Colossal Hercules Titan beetle: massive domed bronze-obsidian elytra, twin towering scissor horns.
    f.bind(root);
    shell('Carapace', [0, y + 0.16, -0.34], [0.78, 0.58, 1.05], [ink, main, light]);
    f.oval(0, y + 0.74, -0.34, 0.06, 0.05, 0.96, accent, 5, 3);
    // Armored pronotum dome
    shell('Carapace', [0, y + 0.24, 0.52], [0.64, 0.48, 0.56], [ink, dusk, main]);
    // Towering upper pronotal horn curving forward over the head
    const upperHorn = joint('Horn', [0, y + 0.56, 0.72], head);
    jaws.push({ bone: upperHorn, s: 1 });
    f.rod([0, y + 0.56, 0.72], [0, y + 0.86, 1.54], 0.18, 0.1, dusk, 7);
    f.rod([0, y + 0.86, 1.54], [0, y + 0.66, 2.24], 0.1, 0.022, accent, 7);
    // Serrated tooth beneath upper horn
    f.rod([0, y + 0.76, 1.58], [0, y + 0.56, 1.66], 0.055, 0.012, light, 5);
    // Lower opposing cephalic horn
    const lowerHorn = joint('Mandible', [0, h - 0.06, nose + 0.26], head);
    jaws.push({ bone: lowerHorn, s: -1 });
    f.rod([0, h - 0.06, nose + 0.26], [0, h + 0.1, nose + 0.98], 0.13, 0.075, ink, 6);
    f.rod([0, h + 0.1, nose + 0.98], [0, h + 0.34, nose + 1.38], 0.075, 0.018, accent, 6);
    for (const s of sides) {
      for (let i = 0; i < 3; i++) leg(s, 0.42 - i * 0.44, 0.58, 0.98, 0.84, i * 0.8);
      eye([s * 0.34, h + 0.08, nose + 0.14], 0.13);
    }
    f.bind(head);
    shell('Carapace', [0, h, nose], [0.46, 0.34, 0.42], [ink, dusk, light]);
  } else if (id === 'goliathscorpio') {
    // Colossal volcanic Dread Emperor scorpion: basalt plates, glowing magma seams, jagged claws & towering tail.
    f.bind(root);
    shell('Carapace', [0, y + 0.08, 0.04], [0.68, 0.36, 0.88], [ink, dusk, main]);
    for (let i = 0; i < 3; i++) f.oval(0, y + 0.42, 0.32 - i * 0.32, 0.46 - i * 0.06, 0.06, 0.12, accent, 6, 3);
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const z = -0.68 - i * 0.3 + (i > 2 ? (i - 2) * 0.22 : 0);
      const ty = y + 0.18 + i * 0.34;
      const bone = f.joint(0, ty, z, root);
      segments.push({ bone, i, t });
      f.oval(0, ty, z, 0.26 - i * 0.024, 0.22 - i * 0.02, 0.22, i === 5 ? accent : i % 2 ? dusk : main, 7, 4);
    }
    // Glowing venomous telson stinger
    f.rod([0, y + 1.88, -1.52], [0, y + 2.12, -0.98], 0.14, 0.016, accent, 7);
    for (const s of sides) {
      for (let i = 0; i < 4; i++) leg(s, 0.42 - i * 0.3, 0.48, 0.9, 0.78, i * 0.6);
      const jBase = [s * 0.42, h, nose + 0.2];
      const jBone = joint('Mandible', jBase, head);
      jaws.push({ bone: jBone, s });
      const elbow = [s * 1.12, h + 0.08, nose + 0.82];
      const claw = [s * 0.72, h + 0.04, nose + 1.56];
      f.rod(jBase, elbow, 0.15, 0.17, dusk, 7);
      f.oval(...elbow, 0.2, 0.16, 0.2, main, 6, 4);
      f.rod(elbow, claw, 0.18, 0.055, main, 7);
      f.rod(elbow, [s * 0.46, h + 0.02, nose + 1.44], 0.13, 0.024, accent, 6);
      eye([s * 0.26, h + 0.14, nose + 0.18], 0.12);
    }
    f.bind(head);
    shell('Carapace', [0, h, nose], [0.54, 0.3, 0.46], [ink, dusk, accent]);
  } else if (id === 'acidpulex') {
    // Enormous bloodthirsty Acidblood Flea: bloated neon-green acid abdomen, bristling spine, coiled catapult legs & needle proboscis.
    f.bind(root);
    // Humped bloated acid-filled abdomen with glowing corrosive sacs
    shell('Carapace', [0, y + 0.44, -0.42], [0.62, 0.88, 1.18], [ink, main, light]);
    f.oval(0, y + 0.56, -0.48, 0.52, 0.64, 0.86, light, 8, 5);
    // Pulsing dorsal acid blisters & jagged chitin bristles
    for (let i = 0; i < 4; i++) {
      const z = 0.22 - i * 0.44;
      const by = y + 1.18 - i * 0.08;
      f.oval(0, by, z, 0.18, 0.18, 0.18, light, 6, 4);
      f.rod([0, by + 0.08, z], [0, by + 0.42, z - 0.16], 0.055, 0.008, ink, 5);
    }
    // Hunched thorax
    shell('Carapace', [0, y + 0.34, 0.54], [0.46, 0.54, 0.52], [ink, dusk, main]);
    // Needle-fanged bloodthirsty proboscis
    const snout = joint('Mandible', [0, h - 0.12, nose + 0.28], head);
    jaws.push({ bone: snout, s: 1 });
    f.rod([0, h - 0.12, nose + 0.28], [0, h - 0.52, nose + 1.18], 0.11, 0.015, accent, 7);
    for (const s of sides) {
      // Fore and mid grasping legs
      for (let i = 0; i < 2; i++) leg(s, 0.58 - i * 0.34, 0.42, 0.84, 0.72, i * 0.9);
      // Monstrous coiled catapult hind legs
      const hip = [s * 0.54, y + 0.28, -0.34];
      const knee = [s * 0.98, y + 1.18, -0.96];
      const ankle = [s * 0.86, y + 0.06, -0.26];
      const foot = [s * 0.94, 0.02, -0.78];
      f.rod(hip, knee, 0.22, 0.14, dusk, 7);
      f.rod(knee, ankle, 0.14, 0.085, main, 6);
      f.rod(ankle, foot, 0.075, 0.025, light, 5);
      // Blood-red predatory eyes & serrated side fangs
      f.oval(s * 0.28, h + 0.12, nose + 0.2, 0.16, 0.16, 0.16, accent, 7, 5);
      f.rod([s * 0.18, h - 0.16, nose + 0.32], [s * 0.26, h - 0.44, nose + 0.82], 0.055, 0.01, accent, 5);
    }
    f.bind(head);
    shell('Predator', [0, h + 0.04, nose + 0.06], [0.38, 0.42, 0.42], [ink, dusk, accent]);
  }

  return {
    head,
    pose({ wind, strike, idle }) {
      for (const { bone, s } of jaws) {
        if (id === 'dynastes' || id === 'acidpulex') {
          bone.rotation.x = s * (0.08 + 0.42 * wind - 0.28 * strike + 0.04 * sin(idle * 4));
        } else {
          bone.rotation.y = s * (0.06 + 0.48 * wind - 0.18 * strike + 0.03 * sin(idle * 3));
        }
      }
      if ((id === 'brontoscorpio' || id === 'goliathscorpio') && segments.length) {
        for (const { bone, t } of segments) {
          bone.rotation.x = -(0.14 + 0.5 * wind - 0.42 * strike) * t;
        }
      }
    },
  };
}
