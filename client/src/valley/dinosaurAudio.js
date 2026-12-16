import { behindRidge } from './fieldSounds.js';
import { nearbyHide, isPredator, sightLine } from '../../../server/valley/dinosaurField.js';
import { dinosaurStride } from './motion.js';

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

// Reach is in metres. Species scale from nimble leaf/dirt scuffs to seismic thuds.
const steps = {
  dilophosaurus: {
    bank: 'dinoStepLight',
    reach: 17,
    weight: 0.18,
    rate: 1.15,
    baseCutoff: 810,
    topCutoff: 3600,
    send: 0.07,
  },
  pachycephalosaurus: {
    bank: 'dinoStepLight',
    reach: 19,
    weight: 0.21,
    rate: 1.04,
    baseCutoff: 680,
    topCutoff: 3200,
    send: 0.08,
  },
  ankylosaurus: {
    bank: 'dinoStepMed',
    reach: 22,
    weight: 0.25,
    rate: 0.91,
    baseCutoff: 510,
    topCutoff: 2640,
    send: 0.11,
  },
  stegosaurus: {
    bank: 'dinoStepMed',
    reach: 23,
    weight: 0.27,
    rate: 0.95,
    baseCutoff: 490,
    topCutoff: 2510,
    send: 0.11,
  },
  allosaurus: {
    bank: 'dinoStepMed',
    reach: 26,
    weight: 0.34,
    rate: 1.01,
    baseCutoff: 440,
    topCutoff: 2360,
    send: 0.13,
  },
  velociraptor: {
    bank: 'dinoStepLight',
    reach: 15,
    weight: 0.16,
    rate: 1.08,
    baseCutoff: 950,
    topCutoff: 4200,
    send: 0.06,
  },
  parasaurolophus: {
    bank: 'dinoStepMed',
    reach: 21,
    weight: 0.23,
    rate: 1.12,
    baseCutoff: 520,
    topCutoff: 2800,
    send: 0.1,
  },
  triceratops: { bank: 'dinoStepMed', reach: 24, weight: 0.29, rate: 1, baseCutoff: 460, topCutoff: 2500, send: 0.12 },
  tyrannosaurus: {
    bank: 'dinoStepMed',
    reach: 28,
    weight: 0.37,
    rate: 0.9,
    baseCutoff: 410,
    topCutoff: 2300,
    send: 0.15,
  },
  spinosaurus: {
    bank: 'dinoStepMed',
    reach: 30,
    weight: 0.41,
    rate: 0.85,
    baseCutoff: 390,
    topCutoff: 2200,
    send: 0.16,
  },
  brachiosaurus: {
    bank: 'dinoStepHeavy',
    reach: 34,
    weight: 0.5,
    rate: 0.95,
    baseCutoff: 340,
    topCutoff: 1900,
    send: 0.2,
  },
  brontosaurus: {
    bank: 'dinoStepHeavy',
    reach: 39,
    weight: 0.6,
    rate: 0.85,
    baseCutoff: 300,
    topCutoff: 1700,
    send: 0.24,
  },
};

const calls = {
  stegosaurus: ['frill', 0.79],
  ankylosaurus: ['throat', 0.72],
  allosaurus: ['roar', 1.21],
  pachycephalosaurus: ['answer', 0.71],
  dilophosaurus: ['raptorHiss', 1.39],
  tyrannosaurus: ['throat', 0.91],
  spinosaurus: ['sail', 0.8],
  velociraptor: ['answer', 0.94],
  brontosaurus: ['bellow', 0.68],
  brachiosaurus: ['canopyCall', 0.97],
  triceratops: ['frill', 1.05],
  parasaurolophus: ['crest', 1],
};

export function dinosaurSound(tone, noise, play = () => false) {
  const feet = new Map(),
    drops = new Map();
  let rustle = 0;
  let foot = 0,
    stroke = 0;
  let nextCall = 0,
    nextRoar = 0,
    nextClaw = 0,
    nextStroke = 0,
    predator,
    biting,
    snapped;

  function footfall(d, t, pan, gain, near = 1) {
    if (d.species === 'spinosaurus' && d.swimming) {
      // One wake per whole stroke, even when swimming at a sprint.
      if (t < nextStroke) return;
      nextStroke = t + 0.7;
      if (play(stroke++ % 2 ? 'tail' : 'wake', t, 0.24 * gain, pan, 0.88 + Math.random() * 0.24)) return;
      noise(t, 218, 950, 0.56, 0.24 * gain, pan, 0.11);
      noise(t + 0.11, 1530, 279, 0.67, 0.15 * gain, pan);
      return;
    }
    const profile = steps[d.species];
    const clip = profile.bank + (foot++ % 3);
    const rate = profile.rate * (0.94 + Math.random() * 0.12);
    const cutoff = Math.round(profile.baseCutoff + profile.topCutoff * near);
    const impact = gain * profile.weight * (0.88 + Math.random() * 0.24);
    const decay = (0.36 + Math.random() * 0.08) / Math.max(0.7, profile.rate);
    const send = profile.send * (1.25 - 0.5 * near);
    if (play(clip, t, impact, pan, rate, cutoff, { offset: 0.45, decay }, send)) return;
    if (d.species === 'velociraptor') {
      noise(t, 2100, 540, 0.14, impact * 0.65, pan, 0.012);
    } else {
      tone(t + 0.01, profile.rate * 86, profile.rate * 38, decay * 1.25, impact * 0.45, 'sine', pan, 0.02);
      noise(t, 440 * profile.rate, 85 * profile.rate, decay, impact * 0.6, pan, 0.015);
    }
  }

  function screech(t, pan, gain, pitch) {
    noise(t, 1890, 610, 0.49, 0.18 * gain, pan, 0.041);
    tone(t, pitch, pitch * 1.63, 0.23, 0.051 * gain, 'sawtooth', pan, 0.038);
    tone(t + 0.086, pitch * 1.36, pitch * 0.51, 0.47, 0.086 * gain, 'triangle', pan, 0.035);
  }

  function call(d, t, pan, gain) {
    const [name, rate] = calls[d.species];
    if (play(name, t, gain * 0.39, pan, rate * (0.95 + Math.random() * 0.1), 600 + gain * 4200)) return;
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
      case 'stegosaurus':
      case 'ankylosaurus':
      case 'allosaurus':
      case 'pachycephalosaurus':
      case 'dilophosaurus': {
        const hz = { stegosaurus: 96, ankylosaurus: 73, allosaurus: 152, pachycephalosaurus: 251, dilophosaurus: 539 }[
          d.species
        ];
        horn(0, hz, hz * 0.52, 0.73, 0.1);
        noise(t, hz * 5, hz, 0.82, 0.2 * gain, pan);
        if (hz > 200) horn(0.29, hz * 1.5, hz, 0.21, 0.065);
        break;
      }
      case 'brontosaurus':
        noise(t, 135, 57, 2.63, 0.35 * gain, pan, 0.65);
        horn(0, 45, 63, 2.74, 0.089);
        horn(0.87, 55, 36, 2.69, 0.069);
        horn(1.58, 106, 73, 2.13, 0.045);
        break;
      case 'velociraptor':
        screech(t, pan, gain * 0.57, 372 * pitch);
        screech(t + 0.42, pan, gain * 0.49, 318 * pitch);
        break;
      case 'spinosaurus':
        noise(t, 583, 97, 1.37, 0.23 * gain, pan, 0.18);
        for (const delay of [0, 0.17, 0.31, 0.44]) horn(delay, 86, 58, 0.32, 0.062);
        horn(0.63, 128, 59, 1.32, 0.061);
        break;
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

  function alarm(d, p, animals, now, gain, pan) {
    const rate = 0.95 + Math.random() * 0.1;
    if (d.species === 'velociraptor') {
      if (play('shriek', now, gain * 0.61, pan, rate)) {
        const wing = animals.find((a) => a.targeting && a.pack === d.pack && a.id !== d.id);
        if (wing) play('answer', now + 0.38, gain * 0.47, place(wing, p).pan, rate * 0.83);
        return;
      }
      screech(now, pan, gain, 472);
      const other = animals.find((a) => a.targeting && a.species === d.species && a.id !== d.id);
      if (other) screech(now + 0.32, place(other, p).pan, 0.73 * gain, 355);
    } else if (d.species === 'spinosaurus') {
      if (play('sail', now, gain * 0.69, pan, rate)) return;
      noise(now, 1620, 130, 1.67, 0.39 * gain, pan, 0.19);
      for (const f of [61, 68, 126, 194]) tone(now + 0.13, f, f * 1.29, 1.54, 0.053 * gain, 'sawtooth', pan, 0.29);
      for (const delay of [0.53, 0.7, 0.83, 0.95]) tone(now + delay, 109, 55, 0.37, 0.075 * gain, 'triangle', pan);
    } else {
      if (play('roar', now, gain * 0.78, pan, rate)) return;
      noise(now, 670, 143, 1.88, 0.47 * gain, pan, 0.18);
      noise(now + 0.17, 1850, 224, 1.26, 0.18 * gain, pan, 0.13);
      for (const pitch of [1, 1.12, 2.08, 3.2]) {
        tone(now, 72 * pitch, 156 * pitch, 0.91, (0.064 * gain) / pitch, 'sawtooth', pan, 0.19);
        tone(now + 0.33, 99 * pitch, 43 * pitch, 1.58, (0.079 * gain) / pitch, 'triangle', pan, 0.18);
      }
    }
  }

  return {
    reset() {
      feet.clear();
      drops.clear();
      rustle = 0;
      foot = stroke = 0;
      nextCall = nextRoar = nextClaw = nextStroke = 0;
      predator = biting = snapped = undefined;
    },
    ambient(s, p, now, busy) {
      const animals = s.dinosaurs || [];
      const spit = s.spit || [];
      for (const key of drops.keys()) if (!spit.some((d) => d.id === key)) drops.delete(key);
      for (const drop of spit) {
        if (drops.get(drop.id) === drop.pool) continue;
        drops.set(drop.id, drop.pool);
        const { pan, range } = place(drop, p);
        const gain = 0.38 / (1 + (range / 23) ** 2);
        if (drop.pool) {
          play('waterPlunge', now, gain, pan, 1.8);
          play('lavaSizzle', now, gain, pan, 1.22);
        } else if (!play('acidFlight', now, gain, pan, 0.92)) noise(now, 3300, 330, 0.28, gain, pan, 0.02);
      }
      if (!busy && p.speed > 1 && now > rustle && nearbyHide(p)?.r) {
        rustle = now + 0.34;
        const volume = p.sneaking ? 0.034 : 0.097;
        if (!play(foot % 2 ? 'foliageRustle0' : 'foliageRustle1', now, volume, 0, 1.13))
          noise(now, 3800, 1200, 0.26, volume, 0, 0.07);
      }
      let claw,
        contacts = 0;
      for (const id of feet.keys()) if (!animals.some((d) => d.id === id)) feet.delete(id);
      for (const d of animals) {
        const prior = feet.get(d.id);
        const gap = s.time - prior?.time;
        if (gap <= 0) continue;
        const travel = prior ? Math.hypot(d.x - prior.x, d.z - prior.z) : 0;
        const live = prior && gap < 0.5 && travel < 18 * gap + 0.25;
        // Keep fractional progress when a hunter lengthens its stride.
        const run = isPredator(d.species) ? Math.max(0, Math.min(1, ((d.speed || 0) - 4) / 6)) : 0;
        const phase = live ? prior.phase + (2 * travel) / dinosaurStride(d.species, run) : 0;
        feet.set(d.id, { x: d.x, z: d.z, time: s.time, phase: phase % 1 });
        if (p.dive || d.fade < 0.5 || d.submerged > 0.6) continue;
        const { pan, range } = place(d, p);
        const { reach } = steps[d.species];
        const contact = phase >= 1 && d.mode !== 'bite';
        const calling = !busy && !d.stalking && now >= nextCall && range <= 169 && d.mode !== 'leave';
        if (!contact && !calling) continue;
        const nearby = range < reach && sightLine(d, p, s.sea);
        const near = nearby ? 1 - range / reach : 0;
        const presence = nearby ? near ** 1.4 * (d.fade ?? 1) : 0;
        if (contact && nearby && contacts++ < 3) {
          const gain = presence * (d.targeting && d.mode === 'chase' ? 0.61 : busy && !d.targeting ? 0.4 : 1);
          if (d.species !== 'velociraptor') footfall(d, now, pan, gain, near);
          else if (now >= nextClaw && (!claw || gain > claw.gain)) claw = { d, pan, gain, near };
        }
        // Distant calls still help track animals out in the field.
        if (!calling || (s.safe && !nearby)) continue;
        const volume = s.safe ? presence : (behindRidge(p, d) ? 0.43 : 1) / (1 + (range / 81) ** 2);
        call(d, now, pan, volume);
        if (d.species === 'parasaurolophus' && d.herd) {
          const other = animals.find((m) => m.id !== d.id && m.herd === d.herd);
          if (other) play('crest', now + 0.82, 0.21 * volume, place(other, p).pan, 0.86);
        }
        if (range > 58) {
          const [name, rate] = calls[d.species];
          play(name, now + 0.29 + range / 680, 0.072 * volume, -pan * 0.48, rate * 0.97, 680);
        }
        nextCall = now + (d.mode === 'search' ? 6 : 14) + Math.random() * 6;
      }
      // A pack shares one beat. Pan to the loudest foot that actually landed.
      if (claw) {
        nextClaw = now + 0.12;
        footfall(claw.d, now, claw.pan, claw.gain, claw.near);
      }
    },
    // Warnings use the effects channel so the ambient slider doesn't
    // silence a predator that has actually picked this miner.
    danger(d, p, now, animals = []) {
      // The pack gives one alarm, but each pounce belongs to an individual.
      const pack = d?.species === 'velociraptor';
      const hunter = pack ? 'pack' : d?.id;
      const attack = d?.aim || d?.mode === 'bite' ? d.id : undefined;
      const snap = attack && d.mode !== 'spit' && d.wind >= 0.84;
      if (d) {
        const { range, pan } = place(d, p);
        const gain = 1 / (1 + (range / 78) ** 2);
        if (hunter !== predator && now >= nextRoar && !attack) {
          nextRoar = now + 5;
          if (!isPredator(d.species) || d.species === 'dilophosaurus' || d.species === 'allosaurus')
            call(d, now, pan, gain);
          else alarm(d, p, animals, now, gain, pan);
        }
        if (attack && attack !== biting) {
          if (d.mode === 'spit') {
            play('raptorHiss', now, gain * 0.51, pan, 1.38);
            noise(now, 440, 3800, 0.94, gain * 0.25, pan, 0.15);
          } else if (d.mode === 'sweep') noise(now, 190, 1400, 0.85, 0.41 * gain, pan, 0.25);
          else if (pack) {
            if (!play('shriek', now, gain * 0.48, pan, 1.46)) screech(now, pan, 1.22 * gain, 620);
          } else if (!play('throat', now, gain * 0.37, pan, 1.94)) {
            noise(now, 335, 1330, 0.52, 0.26 * gain, pan, 0.12);
            tone(now, 172, 56, 0.56, 0.12 * gain, 'triangle', pan);
          }
        }
        if (snap && attack !== snapped) {
          if (d.mode === 'sweep') play('dinoStepHeavy1', now, gain * 0.42, pan, 0.84);
          if (!play('step2', now, 0.25 * gain, pan, 1.74)) {
            noise(now, 2100, 380, 0.18, 0.39 * gain, pan);
            noise(now + 0.023, 295, 72, 0.43, 0.38 * gain, pan);
          }
        }
      }
      snapped = snap ? attack : undefined;
      predator = hunter;
      biting = attack;
    },
  };
}
