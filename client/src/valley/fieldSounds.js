import { fieldCuts } from './soundBank.js';
import { height, region } from '../../../server/valley/land.js';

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

// Real CC0 biome beds layer cleanly over the forest bed and replace raw noise
// wind, river and surf beds whenever /valley/sfx/ has finished loading.
export function biomeAmbience(sfx) {
  const beds = new Map();
  const names = ['ambJungle', 'ambMarsh', 'ambRiver', 'ambCoast', 'ambWind'];
  function ensure(ac, channel, name) {
    let entry = beds.get(name);
    if (entry) return entry;
    const level = ac.createGain();
    level.gain.value = 0;
    let panner = null;
    if (name === 'ambRiver' && ac.createStereoPanner) {
      panner = ac.createStereoPanner();
      level.connect(panner).connect(channel);
    } else level.connect(channel);
    entry = { level, panner, next: 0, volume: 0 };
    beds.set(name, entry);
    return entry;
  }
  return {
    reset() {
      beds.clear();
    },
    update(ac, channel, s, p, waterDepth, busy, quiet) {
      if (!ac || !channel || !sfx?.has) return { hasRiver: false, hasWind: false, hasCoast: false };
      const now = ac.currentTime;
      const area = region(p.x, p.z);
      const storm = s.weather === 'storm';
      const gale = s.gale ?? (storm ? 1 : s.weather === 'rain' ? 0.64 : s.weather === 'drizzle' ? 0.25 : 0);
      let wet = p.depth > 0 ? 4 : 0;
      let wetSide = 0;
      if (waterDepth) {
        const yaw = p.yaw || 0;
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4;
          const dx = 14 * Math.sin(angle);
          const dz = 14 * Math.cos(angle);
          if (waterDepth(p.x + dx, p.z + dz, s.sea) > 0) {
            wet++;
            wetSide += (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / 14;
          }
        }
      }
      const jungleArea = area === 1 || area === 4 || area === 5;
      const coastArea = area === 2 || area === 6;
      const ash = s.weather === 'ash';
      const active = !p.dive;
      const targets = {
        ambJungle:
          !active || quiet || ash
            ? 0
            : (jungleArea ? (s.night ? 0.065 : 0.165) : s.safe ? (s.night ? 0.028 : 0.058) : 0) * (busy ? 0.5 : 1),
        ambMarsh: !active || quiet || ash || s.safe || area !== 0 ? 0 : (s.night ? 0.11 : 0.16) * (busy ? 0.5 : 1),
        ambRiver:
          !active || s.safe || coastArea || (!wet && !(p.depth > 0))
            ? 0
            : Math.min(0.18, (p.depth > 0 ? 0.14 : 0) + wet * 0.026) * (busy ? 0.65 : 1),
        ambCoast:
          !active || s.safe || (!coastArea && !(s.surge && wet))
            ? 0
            : ((coastArea ? 0.13 : 0) + (s.surge ? 0.12 * s.surge * Math.min(1, wet / 5) : 0)) * (busy ? 0.65 : 1),
        ambWind: !active
          ? 0
          : Math.min(
              0.28,
              (area === 7 ? 0.16 : area === 3 ? 0.095 : 0) +
                (ash || s.weather === 'rift' ? 0.1 : 0) +
                0.21 * gale * (s.safe ? 0.6 : 1)
            ),
      };
      const riverPan = wet ? Math.max(-0.75, Math.min(0.75, wetSide / Math.max(1, wet))) : 0;
      const status = { hasRiver: false, hasWind: false, hasCoast: false };
      for (const name of names) {
        if (!sfx.has(name)) continue;
        const entry = ensure(ac, channel, name);
        const target = targets[name];
        if (entry.volume !== target) {
          if (entry.level.gain.setTargetAtTime) entry.level.gain.setTargetAtTime(target, now, target ? 0.75 : 0.28);
          else entry.level.gain.value = target;
          entry.volume = target;
        }
        if (entry.panner) {
          if (entry.panner.pan.setTargetAtTime) entry.panner.pan.setTargetAtTime(riverPan, now, 0.25);
          else entry.panner.pan.value = riverPan;
        }
        if (target > 0.004 && now >= entry.next) {
          const played = sfx.play(ac, entry.level, (lvl) => lvl.connect(entry.level), name, now, 1);
          if (played) {
            const dur = sfx.duration?.(name) || 14;
            entry.next = now + Math.max(4, dur - 2);
          }
        }
        if (name === 'ambRiver' && target > 0) status.hasRiver = true;
        if (name === 'ambWind' && target > 0) status.hasWind = true;
        if (name === 'ambCoast' && target > 0) status.hasCoast = true;
      }
      return status;
    },
  };
}

export function fieldSounds(tone, noise, play) {
  let heart = 0,
    breath = 0,
    insects = 0,
    slip,
    inhale = 0,
    swallow = 0;
  return {
    reset() {
      heart = breath = insects = inhale = swallow = 0;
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
          tone(now + offset, 211, 77, 0.19, 0.041, 'triangle', pan);
        }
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
        const eating = d.meal && now >= swallow;
        const breathing = (d.stalking || d.mode === 'listen' || d.mode === 'search') && now >= breath;
        if (!eating && !breathing) continue;
        const r = Math.hypot(d.x - p.x, d.z - p.z);
        if (r > 42 || d.fade < 0.45) continue;
        const pan = side(p, d);
        const muffle = behindRidge(p, d);
        const level = (1 - r / 45) * (muffle ? 0.29 : 1);
        if (eating) {
          if (
            !play('dinoCrunch', now, 0.26 * level, pan, d.pack ? 1.22 : 0.94, muffle ? 520 : 2800) &&
            !play('scrape', now, 0.18 * level, pan, 0.5, 960)
          ) {
            noise(now + 0.16, 312, 95, 0.47, 0.23 * level, pan, 0.036);
          }
          swallow = now + 1.9;
        }
        if (breathing) {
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
