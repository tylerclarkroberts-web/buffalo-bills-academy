// Distance and the camera's right vector set the mix for each new sound.
// Never schedule an entire pursuit. A miner who shakes the animal hears
// the last footfall decay, then the quieter calls of the search.
function place(d, p) {
  const dx = d.x - p.x,
    dz = d.z - p.z;
  const range = Math.hypot(dx, dz);
  const yaw = p.yaw || 0;
  const pan = (0.88 * (dx * Math.cos(yaw) + dz * Math.sin(yaw))) / Math.max(1, range);
  return { range, pan };
}

const stride = { triceratops: 1.35, brachiosaurus: 2.25, parasaurolophus: 1.55, tyrannosaurus: 2.1 };

export function dinosaurSound(tone, noise) {
  const feet = new Map();
  let nextCall = 0,
    nextRoar = 0,
    predator,
    biting,
    snapped;

  function stomp(t, pan, gain) {
    noise(t, 680, 160, 0.24, gain * 0.15, pan);
    tone(t + 0.018, 99, 38, 0.52, gain * 0.069, 'triangle', pan, 0.018);
    noise(t + 0.045, 170, 62, 0.77, gain * 0.27, pan, 0.055);
  }

  function call(d, t, pan, gain) {
    // Breathy attack and slightly detuned overtones. Even small speakers
    // get some of the upper register of the big animals' low calls.
    const pitch = 0.958 + Math.random() * 0.084;
    const horn = (offset, from, to, span, level) => {
      for (const [harmonic, strength] of [
        [1, 1],
        [2.015, 0.47],
        [3.03, 0.28],
      ]) {
        const f = harmonic * pitch;
        tone(t + offset, from * f, to * f, span, gain * level * strength, 'triangle', pan, span * 0.18);
      }
    };
    switch (d.species) {
      case 'brachiosaurus':
        noise(t, 219, 81, 2.45, 0.28 * gain, pan, 0.55);
        horn(0, 58, 102, 2.39, 0.079);
        horn(0.73, 71, 46, 2.55, 0.064);
        break;
      case 'parasaurolophus':
        noise(t, 840, 264, 0.96, 0.15 * gain, pan, 0.1);
        horn(0.06, 151, 226, 0.74, 0.057);
        horn(0.41, 184, 104, 1.77, 0.069);
        break;
      case 'triceratops':
        for (const delay of [0, 0.49]) {
          noise(t + delay, 394, 91, 0.91, 0.27 * gain, pan, 0.11);
          horn(delay, 97, 55, 0.75, 0.047);
        }
        break;
      case 'tyrannosaurus':
        // Rough, beating throat tones while the animal is still looking.
        noise(t, 421, 93, 1.62, 0.25 * gain, pan, 0.16);
        for (const f of [67, 78, 147]) tone(t, f, f * 0.55, 1.72, 0.049 * gain, 'triangle', pan, 0.22);
    }
  }

  return {
    reset() {
      feet.clear();
      nextCall = nextRoar = 0;
      predator = biting = snapped = undefined;
    },
    ambient(s, p, now, busy) {
      const animals = s.dinosaurs || [];
      for (const id of feet.keys()) if (!animals.some((d) => d.id === id)) feet.delete(id);
      for (const d of animals) {
        const { pan, range } = place(d, p);
        const prior = feet.get(d.id);
        const gap = s.time - prior?.time;
        const travel = prior ? Math.hypot(d.x - prior.x, d.z - prior.z) : 0;
        const step = d.mode === 'chase' ? 4.6 : stride[d.species];
        const live = gap > 0 && gap < 0.5 && travel < 18 * gap + 0.25;
        const walked = live ? prior.walked + travel : 0;
        if (gap === 0) continue;
        feet.set(d.id, { x: d.x, z: d.z, time: s.time, walked: walked % step });
        if (p.dive) continue;
        if (range < 51 && walked >= step && travel > 0) {
          const weight = d.species === 'parasaurolophus' ? 0.64 : 1;
          stomp(now, pan, weight * (1 - range / 51) * (busy && !d.targeting ? 0.4 : 1));
        }
        if (busy || now < nextCall || range > 169 || d.mode === 'leave') continue;
        call(d, now, pan, 1 / (1 + (range / 81) ** 2));
        nextCall = now + (d.mode === 'search' ? 6 : 14) + Math.random() * 6;
      }
    },
    // Warnings use the effects channel so the ambient slider doesn't
    // silence a predator that has actually picked this miner.
    danger(d, p, now) {
      const snap = d?.mode === 'bite' && d.wind >= 0.84;
      if (d) {
        const { range, pan } = place(d, p);
        const gain = 1 / (1 + (range / 78) ** 2);
        if (d.id !== predator && now >= nextRoar) {
          nextRoar = now + 5;
          noise(now, 670, 143, 1.88, 0.47 * gain, pan, 0.18);
          noise(now + 0.17, 1850, 224, 1.26, 0.18 * gain, pan, 0.13);
          for (const pitch of [1, 1.12, 2.08, 3.2]) {
            tone(now, 72 * pitch, 156 * pitch, 0.91, (0.064 * gain) / pitch, 'sawtooth', pan, 0.19);
            tone(now + 0.33, 99 * pitch, 43 * pitch, 1.58, (0.079 * gain) / pitch, 'triangle', pan, 0.18);
          }
        }
        if (d.mode === 'bite' && !biting) {
          noise(now, 335, 1330, 0.52, 0.26 * gain, pan, 0.12);
          tone(now, 172, 56, 0.56, 0.12 * gain, 'triangle', pan);
        }
        if (snap && !snapped) {
          noise(now, 2100, 380, 0.18, 0.39 * gain, pan);
          noise(now + 0.023, 295, 72, 0.43, 0.38 * gain, pan);
        }
      }
      snapped = snap;
      predator = d?.id;
      biting = d?.mode === 'bite';
    },
  };
}
