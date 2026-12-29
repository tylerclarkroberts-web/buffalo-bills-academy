// Each entrance has a short interval. Completing the last seal answers it an
// octave up, over the ordinary field jar sound. No timers outside the mixer.
const intervals = {
  archaea: [39, 27],
  megamonodontium: [34, 31],
  douglassarachne: [48, 41],
  sirenobethylus: [51, 44],
  deinocroton: [42, 43],
  meganeuropsis: [55, 39],
  pambdelurion: [32, 25],
  sanctacaris: [53, 46],
  pterygotus: [35, 34],
  clatrotitan: [69, 62],
  coxoplectoptera: [77, 72],
  hurdia: [41, 36],
  hibbertopterus: [30, 26],
  brontoscorpio: [44, 37],
  dynastes: [28, 35],
  goliathscorpio: [33, 40],
  acidpulex: [46, 58],
  jaekelopterus: [38, 37],
  anomalocaris: [45, 38],
  archaboilus: [81, 86],
  cascoplecia: [74, 69],
  aegirocassis: [33, 40],
  gigatitan: [38, 45],
  secondhand: [65, 64],
  uniontick: [62, 57],
};

export function encounterSound(play = () => false) {
  const last = new Map();
  let count, lastHistory;
  return (s, p, now, tone, noise, bell) => {
    if (s.haul.length > count) {
      const notes = intervals[s.haul.at(-1).species];
      if (notes) {
        bell(now + 0.35, notes[1] + 12, 0.09);
        bell(now + 0.55, notes[0] + 12, 0.085);
      }
    }
    count = s.haul.length;
    // Trigger on the reveal itself. Moving away before it happens cancels
    // the sound along with the shot. No delayed events survive a cancelled shot.
    const moment = s.history;
    if (!moment) lastHistory = null;
    else if (moment.at !== lastHistory) {
      const age = s.time - moment.at;
      const when = { nursery: 2, megarachne: 1.6, platyceramus: 0.5, cameroceras: 0.35,
        burmaculex: 0, aptenoperissus: 0.5, manipulator: 0.2, campanile: 0.4 }[moment.id];
      if (age >= when) {
        lastHistory = moment.at;
        if (age < when + 0.5) {
          switch (moment.id) {
            case 'nursery': {
              let played = false;
              for (let i = 0; i < 6; i++) {
                played = play('silk', now + i * 0.075, 0.16, i % 2 ? -0.5 : 0.5, 1.2 - i * 0.09) || played;
              }
              if (!played) tone(now, 87, 31, 1.48, 0.1, 'sine', 0);
              break;
            }
            case 'megarachne':
            case 'cameroceras':
              if (!play('wake', now, 0.34, -0.17, 0.74)) noise(now, 320, 77, 1.55, 0.23, 0.16);
              break;
            case 'platyceramus':
              for (let i = 0; i < 7; i++) play('claw', now + i * 0.14, 0.16, i * 0.2 - 0.6, 0.75 + i * 0.04);
              break;
            case 'burmaculex':
              if (!play('bugBuzz', now, 0.22, 0, 1.28)) {
                for (const side of [-1, 1]) tone(now, 481, 636 + side * 13, 1.55, 0.015, 'triangle', side * 0.7);
              }
              break;
            case 'campanile':
              noise(now, 720, 158, 1.6, 0.07, -0.2);
              break;
            default:
              play('flutter', now, 0.21, 0.16, 0.8);
          }
        }
      }
    }
    for (const w of s.wilds) {
      const notes = intervals[w.species];
      if (!notes) continue;
      const dx = w.x - p.x,
        dz = w.z - p.z;
      const d = Math.hypot(dx, dz);
      const prior = last.get(w.id || w.species);
      const near = d <= (prior?.near ? 42 : 24);
      const event = w.aim?.move || (w.encounter?.lunch ? 'lunch' : w.encounter?.call ? 'call' : '');
      last.set(w.id || w.species, { near, event, time: s.time });
      if (!near && event !== 'call') continue;
      const pan = (dx * Math.cos(p.yaw || 0) + dz * Math.sin(p.yaw || 0)) / Math.max(1, d);
      const fresh = !prior || s.time - prior.time > 2 || s.time < prior.time;
      if (!fresh && event === prior.event && near === prior.near) continue;
      if (!fresh && (prior.event === 'leap' || prior.event === 'acid_lunge') && w.attack > 0) {
        tone(now, 148, 36, 0.54, 0.19, 'sine', pan);
        noise(now, 370, 74, 0.39, 0.24, pan);
      }
      if (near && (fresh || !prior.near) && !event) {
        bell(now, notes[0], 0.083, pan);
        bell(now + 0.26, notes[1], 0.075, pan);
      }
      switch (event) {
        case 'silk':
        case 'shears':
        case 'thorns':
          for (let i = 0; i < 4; i++) {
            if (!play(event === 'shears' ? 'hook' : 'silk', now + i * 0.13, 0.2, pan, 0.78 + i * 0.11)) {
              noise(now + i * 0.13, 3200, 730, 0.085, 0.09, pan);
            }
          }
          break;
        case 'trapdoor':
        case 'sand':
        case 'maw':
        case 'silt':
        case 'sweep':
        case 'plow':
        case 'titan_charge':
        case 'quake_slam':
        case 'horn_toss':
          if (!play(event === 'trapdoor' ? 'claw' : 'wake', now, 0.28, pan, 0.7)) {
            noise(now, 88, 760, 0.87, 0.21, pan);
            tone(now + 0.07, 130, 40, 0.64, 0.15, 'sine', pan);
          }
          break;
        case 'clamp':
        case 'latch':
        case 'basket':
        case 'pincer':
        case 'sting':
        case 'tailwhip':
        case 'venom_lance':
        case 'pincer_vice':
        case 'crimson_whip':
          if (!play('claw', now, 0.33, pan, 0.76)) noise(now, 1970, 112, 0.28, 0.24, pan);
          break;
        case 'hook':
        case 'plunge':
        case 'feint':
        case 'wake':
        case 'glide':
        case 'ambush':
        case 'acid_lunge':
        case 'bile_spray':
        case 'blood_frenzy':
          if (!play('flutter', now, 0.24, pan, 0.67)) {
            tone(now, event === 'plunge' ? 620 : 183, 59, 0.87, 0.062, 'triangle', pan);
            noise(now, 2450, 330, 0.8, 0.17, pan);
          }
          break;
        case 'call':
        case 'song':
        case 'trill':
        case 'gong': {
          const gain = event === 'call' ? 0.056 * Math.max(0, 1 - d / 140) : 0.053;
          for (let i = 0; i < (event === 'trill' ? 5 : 2); i++) {
            const t = now + i * (event === 'trill' ? 0.087 : 0.34);
            if (!play('chirp', t, gain * 2, pan, i % 2 ? 1.12 : 1)) {
              tone(t, 1710, 1480 + 165 * (i % 2), 0.18, gain, 'triangle', pan);
              noise(t, 3560, 2090, 0.15, gain * 1.25, pan);
            }
          }
          break;
        }
        case 'breach':
        case 'snap':
          if (event === 'snap' && play('claw', now + 0.21, 0.36, pan)) break;
          noise(now, 240, 1770, 0.54, 0.21, pan, 0.17);
          tone(now + 0.21, 180, 421, 0.12, 0.085, 'sine', pan);
          break;
        case 'flood':
        case 'ebb':
          if (!play('tidalSweep', now, 0.34, event === 'flood' ? 0.62 : -0.62, event === 'ebb' ? 0.88 : 1.04)) {
            noise(now, 1210, 258, 0.74, 0.25, event === 'flood' ? 0.62 : -0.62, 0.26);
          }
          break;
        case 'current':
        case 'filter':
          if (!play('tidalSweep', now, 0.28, pan, event === 'filter' ? 0.74 : 1.15)) {
            tone(now, 126, event === 'current' ? 63 : 188, 0.78, 0.115, 'triangle', pan, 0.17);
          }
          break;
        case 'leap':
        case 'shock':
          if (!play('titanSlam', now, 0.38, pan, event === 'leap' ? 1.18 : 0.84)) {
            tone(now, 68, event === 'leap' ? 410 : 96, 0.45, 0.16, 'triangle', pan);
          }
          break;
        case 'dive':
        case 'gore':
          if (!play('bugBuzz', now, 0.34, pan, event === 'dive' ? 1.24 : 0.86)) {
            tone(now, event === 'dive' ? 1400 : 900, 122, 0.73, 0.06, 'triangle', pan);
          }
          break;
        case 'rewind':
          play('bugBuzz', now, 0.27, pan, 1.34);
          [74, 69, 62].forEach((key, i) => bell(now + i * 0.28, key, 0.08, (1 - i) * 0.7));
          break;
        case 'punch':
          if (!play('punchClock', now, 0.32, pan, 1.12)) {
            for (const t of [now, now + 0.14]) noise(t, 2760, 610, 0.087, 0.23, pan);
          }
          break;
        case 'lunch':
          if (!play('lunchWhistle', now, 0.4, pan)) {
            // Two-blast 1994 steam-mine whistle: short lead-in toot, then sustained chord and canyon tail.
            noise(now, 2400, 1180, 0.24, 0.075, pan, 0.03);
            tone(now, 560, 588, 0.2, 0.088, 'triangle', pan, 0.015);
            tone(now + 0.01, 705, 738, 0.19, 0.048, 'sine', pan, 0.015);
            noise(now + 0.28, 2400, 920, 0.72, 0.085, pan, 0.06);
            tone(now + 0.28, 580, 592, 0.66, 0.105, 'triangle', pan, 0.035);
            tone(now + 0.29, 725, 740, 0.65, 0.062, 'sine', pan, 0.035);
            tone(now + 0.31, 1168, 1180, 0.56, 0.024, 'sine', -pan * 0.4, 0.04);
            tone(now + 0.54, 586, 540, 0.48, 0.022, 'sine', -pan * 0.65, 0.08);
          }
      }
    }
  };
}
