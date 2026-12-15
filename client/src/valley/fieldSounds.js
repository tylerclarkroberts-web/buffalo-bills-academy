import { fieldCuts } from './soundBank.js';
import { height } from '../../../server/valley/land.js';

const marineBugs = new Set([
  'isotelus',
  'hallucigenia',
  'callichimaera',
  'opabinia',
  'jaekelopterus',
  'anomalocaris',
  'marrella',
  'wiwaxia',
  'tokummia',
  'aegirocassis',
  'pambdelurion',
]);
const wingedBugs = new Set([
  'hallucinochrysa',
  'kalligramma',
  'mazothairos',
  'archaboilus',
  'jeholopsyche',
  'cascoplecia',
  'meganeuropsis',
  'sirenobethylus',
]);

export function behindRidge(from, to) {
  const d = Math.hypot(from.x - to.x, from.z - to.z);
  if (d < 8) return false;
  const a = height(from.x, from.z) + 1.7;
  const b = height(to.x, to.z) + (to.pack ? 1.1 : 2.65);
  const steps = Math.min(12, Math.ceil(d / 3));
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    if (height(from.x + (to.x - from.x) * u, from.z + (to.z - from.z) * u) > a + (b - a) * u) return true;
  }
  return false;
}

function side(p, a) {
  const range = Math.max(0.2, Math.hypot(a.x - p.x, a.z - p.z));
  return (0.88 * ((a.x - p.x) * Math.cos(p.yaw || 0) + (a.z - p.z) * Math.sin(p.yaw || 0))) / range;
}

// Only wildlife falls silent when a hunter is near. Rain continues and
// distant thunder still follows the lightning on the shared game clock.
export function forestSound(bank) {
  let bed;
  return {
    reset() {
      bed = null;
    },
    update(ac, channel, s, busy, quiet) {
      if (!bank.ready) return false;
      const wet = s.weather === 'drizzle' || s.weather === 'rain' || s.weather === 'storm';
      const name = wet ? 'rain' : s.night ? 'swamp' : 'canopy';
      const now = ac.currentTime;
      if (bed?.name !== name) {
        bed?.level.gain.setTargetAtTime(0, now, 0.65);
        const level = ac.createGain();
        level.connect(channel);
        bed = { name, level, next: now };
      }
      const volume = wet ? (s.weather === 'storm' ? 0.32 : s.weather === 'drizzle' ? 0.075 : 0.2) : s.night ? 0.135 : 0.12;
      const target = quiet && !wet ? 0 : volume * (busy ? 0.46 : 1);
      if (bed.volume !== target) {
        if (bed.volume == null) bed.level.gain.value = target;
        else bed.level.gain.setTargetAtTime(target, now, target ? 0.7 : 0.23);
        bed.volume = target;
      }
      if (now >= bed.next && target) {
        bank.play(ac, bed.level, (level) => level.connect(bed.level), name, now, 1);
        bed.next = now + fieldCuts[name][1] - 2;
      }
      return true;
    },
  };
}

export function fieldSounds(tone, noise, play) {
  let heart = 0,
    breath = 0,
    brush = 0,
    insects = 0,
    slip,
    inhale = 0,
    swallow = 0;
  return {
    reset() {
      heart = breath = brush = insects = inhale = swallow = 0;
      slip = null;
    },
    pounce(s, p, now, last) {
      const bug = s.wilds.find((w) => w.watching);
      if (!bug || last.wilds.some((w) => w.watching)) return;
      const pan = side(p, bug);
      const spider = bug.species === 'chimerarachne' || bug.species === 'mongolarachne';
      for (const offset of [0, 0.18]) {
        const snapped = spider
          ? play(offset ? 'hook' : 'silk', now + offset, 0.4, pan)
          : play('mandibleSnap', now + offset, 0.34, pan, offset ? 0.92 : 1.06);
        if (!snapped) {
          noise(now + offset, 740, 165, 0.23, 0.068, pan);
        }
        tone(now + offset, 211, 77, 0.19, 0.041, 'triangle', pan);
      }
    },
    ambient(s, p, now, last, quiet) {
      if (s.safe || !last) return;
      if (p.dive > 0.4) {
        if (now >= breath) {
          noise(now, 110, 68, 1.9, 0.177, 0, 0.56);
          noise(now + 0.28, 242, 87, 0.96, 0.095, 0.35, 0.28);
          breath = now + 1.6;
        }
        return;
      }
      for (const d of s.dinosaurs || []) {
        const r = Math.hypot(d.x - p.x, d.z - p.z);
        if (r > 42 || d.fade < 0.45) continue;
        const pan = side(p, d);
        const muffle = behindRidge(p, d);
        const level = (1 - r / 45) * (muffle ? 0.29 : 1);
        if (d.meal && now >= swallow) {
          if (!play('dinoCrunch', now, 0.26 * level, pan, d.pack ? 1.22 : 0.94, muffle ? 520 : 2800)) {
            play('scrape', now, 0.18 * level, pan, 0.5, 960);
          }
          noise(now + 0.16, 312, 95, 0.47, 0.23 * level, pan, 0.036);
          swallow = now + 1.9;
        }
        if ((d.stalking || d.mode === 'listen' || d.mode === 'search') && now >= breath) {
          const sniff =
            d.species === 'tyrannosaurus'
              ? play(inhale++ % 2 ? 'snort' : 'sniff', now, 0.36 * level, pan, 1, muffle ? 350 : 2800)
              : d.species === 'velociraptor'
                ? play('raptorHiss', now, 0.3 * level, pan, 0.95 + Math.random() * 0.1, muffle ? 420 : 3200)
                : d.species === 'spinosaurus'
                  ? play('spinoGrowl', now, 0.34 * level, pan, 0.96, muffle ? 360 : 2400)
                  : false;
          if (!sniff) noise(now, 185, 310, 1.51, 0.13 * level, pan, 0.53);
          play('throat', now + 0.56, (sniff ? 0.115 : 0.23) * level, pan, d.pack ? 1.51 : 0.76, muffle ? 280 : 735);
          breath = now + 4.5;
        }
        if (now < brush || d.swimming || d.mode === 'bite') continue;
        const old = last.animals?.find((a) => a.id === d.id);
        const stride = old && Math.hypot(old.x - d.x, old.z - d.z);
        if (!old || stride < 0.12 || stride > 3) continue;
        // The swish and sharp break follow a moving foot, never a timer
        // inventing a threat offscreen.
        noise(now, muffle ? 435 : 1900, 460, 0.56, 0.081 * level, pan, 0.1);
        if (stride > 0.38) {
          play('scrape', now + 0.08, 0.13 * level, pan, 1.47, muffle ? 375 : 2240);
          tone(now + 0.09, 157, 49, 0.16, 0.056 * level, 'triangle', pan);
        }
        brush = now + (d.pack ? 0.64 : 1.33);
      }
      if (!quiet && now > insects) {
        const bug = s.wilds.find((w) => !w.owner && w.behavior !== 'sleep' && Math.hypot(p.x - w.x, p.z - w.z) < 7);
        if (bug) {
          const pan = side(p, bug);
          const clip = marineBugs.has(bug.species)
            ? 'carapaceWet'
            : wingedBugs.has(bug.species)
              ? 'bugBuzz'
              : 'chitinClick';
          if (!play(clip, now, 0.16, pan, 0.94 + Math.random() * 0.12)) {
            for (let j = 0; j < 4; j++) noise(now + 0.067 * j, 2810 + j * 100, 860, 0.085, 0.025, pan);
          }
          insects = now + 2.7;
        }
      }
    },
    effects(s, p, now, last) {
      if (last && !!p.lamp !== !!last.lamp) play('scrape', now, 0.14, 0, p.lamp ? 1.9 : 1.47, 2400);
      if (!s.safe && p.hp > 0 && p.hp < 52 && now >= heart) {
        const gain = (60 - p.hp) / 580;
        tone(now, 111, 46, 0.23, gain, 'sine', -0.09, 0.018);
        tone(now + 0.156, 94, 38, 0.18, gain * 0.7, 'sine', 0.09, 0.018);
        heart = now + 0.48 + p.hp * 0.006;
      }
      if (s.slip && s.slip.at !== slip && s.time - s.slip.at < 0.7) {
        slip = s.slip.at;
        if (s.slip.kind === 'payroll') play('payroll', now, 0.76, side(p, p.partner));
        else play('steel', now, 0.17, -0.12, 0.76);
      }
    },
  };
}
