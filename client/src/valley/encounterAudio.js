// Each entrance has a short interval. Completing the last seal answers it an
// octave up, over the ordinary field jar sound. No timers outside the mixer.
const intervals = {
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
  let count;
  return (s, p, now, tone, noise, bell) => {
    if (s.haul.length > count) {
      const notes = intervals[s.haul.at(-1).species];
      if (notes) {
        bell(now + 0.35, notes[1] + 12, 0.09);
        bell(now + 0.55, notes[0] + 12, 0.085);
      }
    }
    count = s.haul.length;
    for (const w of s.wilds) {
      const notes = intervals[w.species];
      if (!notes) continue;
      const dx = w.x - p.x,
        dz = w.z - p.z;
      const d = Math.hypot(dx, dz);
      const prior = last.get(w.species);
      const near = d <= (prior?.near ? 42 : 24);
      const event = w.aim?.move || (w.encounter?.lunch ? 'lunch' : w.encounter?.call ? 'call' : '');
      last.set(w.species, { near, event, time: s.time });
      if (!near && event !== 'call') continue;
      const pan = (dx * Math.cos(p.yaw || 0) + dz * Math.sin(p.yaw || 0)) / Math.max(1, d);
      const fresh = !prior || s.time - prior.time > 2 || s.time < prior.time;
      if (!fresh && event === prior.event && near === prior.near) continue;
      if (!fresh && prior.event === 'leap' && w.attack > 0) {
        tone(now, 148, 36, 0.54, 0.19, 'sine', pan);
        noise(now, 370, 74, 0.39, 0.24, pan);
      }
      if (near && (fresh || !prior.near) && !event) {
        bell(now, notes[0], 0.083, pan);
        bell(now + 0.26, notes[1], 0.075, pan);
      }
      switch (event) {
        case 'call':
        case 'song':
        case 'trill': {
          const gain = event === 'call' ? 0.056 * Math.max(0, 1 - d / 140) : 0.053;
          for (let i = 0; i < (event === 'trill' ? 5 : 2); i++) {
            const t = now + i * (event === 'trill' ? 0.087 : 0.34);
            tone(t, 1710, 1480 + 165 * (i % 2), 0.18, gain, 'triangle', pan);
            if (!play('chirp', t, gain * 2, pan, i % 2 ? 1.12 : 1)) noise(t, 3560, 2090, 0.15, gain * 1.25, pan);
          }
          break;
        }
        case 'breach':
        case 'snap':
          if (event === 'snap') play('claw', now + 0.21, 0.36, pan);
          noise(now, 240, 1770, 0.54, 0.21, pan, 0.17);
          tone(now + 0.21, 180, 421, 0.12, 0.085, 'sine', pan);
          break;
        case 'flood':
        case 'ebb':
          noise(now, 1210, 258, 0.74, 0.25, event === 'flood' ? 0.62 : -0.62, 0.26);
          break;
        case 'current':
        case 'filter':
          tone(now, 126, event === 'current' ? 63 : 188, 0.78, 0.115, 'triangle', pan, 0.17);
          break;
        case 'leap':
        case 'shock':
          tone(now, 68, event === 'leap' ? 410 : 96, 0.45, 0.16, 'triangle', pan);
          break;
        case 'dive':
        case 'gore':
          tone(now, event === 'dive' ? 1400 : 900, 122, 0.73, 0.06, 'triangle', pan);
          break;
        case 'rewind':
          [74, 69, 62].forEach((key, i) => bell(now + i * 0.28, key, 0.08, (1 - i) * 0.7));
          break;
        case 'punch':
          for (const t of [now, now + 0.14]) noise(t, 2760, 610, 0.087, 0.23, pan);
          break;
        case 'lunch':
          tone(now, 583, 587, 0.64, 0.094, 'triangle', pan);
          tone(now + 0.03, 732, 740, 0.62, 0.051, 'sine', pan);
      }
    }
  };
}
