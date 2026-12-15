import { resident } from '../../../server/valley/den.js';

// Only the valley passes through the rock. Interior sounds follow their
// respective sliders and fade away with the last glimpse of the room.
export function denLevels({ music, ambient, effects }, depth = 0, quiet = false) {
  const inside = quiet ? 0 : depth;
  return {
    music: music * (1 - 0.95 * depth),
    ambient: ambient * (1 - 0.88 * depth),
    effects,
    room: ambient * inside,
    motif: music * inside,
  };
}

export function denSound(tone, noise, play, motifPlay = () => false) {
  let drip = 0,
    timber = 0,
    phrase = 0,
    heard;
  return {
    reset() {
      drip = timber = phrase = 0;
    },
    room(now) {
      if (now >= drip) {
        const side = Math.random() * 1.5 - 0.75;
        const f = 470 + Math.random() * 240;
        noise(now, 2100, 580, 0.078, 0.023, side);
        tone(now, f, f * 1.59, 0.17, 0.017, 'sine', side);
        tone(now + 0.095, f, f * 1.59, 0.34, 0.004, 'sine', -side);
        drip = now + 2.4 + Math.random() * 4.1;
        if (!timber) timber = now + 3.2;
      }
      if (now >= timber) {
        const side = Math.random() < 0.5 ? -0.46 : 0.46;
        if (!play('scrape', now, 0.086, side, 0.68, 1280)) noise(now, 880, 360, 0.26, 0.04, side);
        tone(now + 0.11, 225, 142, 0.13, 0.022, 'triangle', side);
        timber = now + 8 + Math.random() * 9;
      }
    },
    motif(now) {
      if (now < phrase) return;
      if (motifPlay(now)) {
        phrase = now + 34 + Math.random() * 14;
        return;
      }
      // A low C. Its answer drifts a semitone flat.
      tone(now, 65.4, 65.1, 4.6, 0.041, 'triangle', -0.21, 0.98);
      tone(now + 0.61, 131, 123.5, 3.2, 0.022, 'sine', 0.24, 0.82);
      phrase = now + 12 + Math.random() * 7;
    },
    reveal(s, p, now, audible) {
      const when = s.den?.reveal;
      if (when == null || when === heard || s.time < when) return;
      // Do not replay a missed entrance after a stalk or a mixer reset.
      heard = when;
      if (!audible || s.time - when >= 0.5) return;
      const dx = resident.x - p.x,
        dz = resident.z - p.z;
      const yaw = p.yaw || 0;
      const pan = (0.86 * (dx * Math.cos(yaw) + dz * Math.sin(yaw))) / Math.max(1, Math.hypot(dx, dz));
      if (!play('silk', now, 0.24, pan, 0.56, 1850)) noise(now, 1800, 410, 0.39, 0.1, pan);
      noise(now + 0.12, 280, 920, 1.17, 0.09, pan, 0.38);
      tone(now, 123.5, 48, 1.34, 0.062, 'triangle', pan, 0.14);
    },
  };
}
