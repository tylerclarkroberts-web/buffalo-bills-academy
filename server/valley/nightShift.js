import { LIMIT, blocked, clearLine, distance, height, inCamp, waterDepth } from './land.js';
import { crossings, isPredator } from './dinosaurField.js';
import { species } from './catalog.js';
import { lavaDistance } from './lava.js';

// Enough for a whole night. No consumable and no per-frame client authority.
export const lampSeconds = 20 * 60;
export function switchLamp(p, t, note) {
  if (p.timers.lamp > t) return;
  p.timers.lamp = t + 0.3;
  if (p.battery <= 0 && !p.safe) return note('Lamp flat · Recharge at camp');
  p.lamp = !p.lamp;
  if (p.lamp && !p.lampTip) {
    p.lampTip = true;
    note('Predators can see the beam at night · Camp recharges it');
  }
}
export function drainLamp(p, dt) {
  if (p.safe) p.battery = lampSeconds;
  else if (p.lamp) {
    p.battery = Math.max(0, (p.battery ?? lampSeconds) - dt);
    if (!p.battery) {
      p.lamp = false;
      return 'Lamp flat · Recharge at camp';
    }
  }
}

const siteLimit = 16;
const seconds = { miner: 360, grazer: 480, prey: 85 };
const safeGround = (p, sea) => !inCamp(p) && !blocked(p.x, p.z, false, sea) && lavaDistance(p.x, p.z) > 2;

// A broken cosmetic record must not strand the whole camp. Keep only
// live sites and rebuild their public shape before sharing any snapshots.
export function restoreSites(doc, t) {
  const saved = Array.isArray(doc.sites) ? doc.sites.slice(-siteLimit) : [];
  doc.sites = [];
  doc.siteNo = 0;
  for (const site of saved) {
    if (typeof site?.id !== 'string') continue;
    const { id, x, z, yaw, kind, at, until, water } = site;
    const serial = Number(id.slice(id.lastIndexOf('-') + 1));
    if (
      typeof kind !== 'string' ||
      !Object.hasOwn(seconds, kind) ||
      ![x, z, yaw, at].every(Number.isFinite) ||
      Math.max(Math.abs(x), Math.abs(z)) > LIMIT ||
      inCamp(site) ||
      typeof water !== 'boolean' ||
      at > t ||
      until !== at + seconds[kind] ||
      until <= t ||
      !Number.isSafeInteger(serial) ||
      serial <= doc.siteNo ||
      id !== kind + '-' + at + '-' + serial
    )
      continue;
    doc.sites.push({ id, x, z, yaw, kind, at, until, water });
    doc.siteNo = serial;
  }
}

// Shared, short-lived evidence. No player identity, contents, payout, loot
// interaction or link to a run survives in this list.
export function leaveSite(doc, point, kind, t, sea) {
  const { x, z, yaw = 0 } = point;
  if (inCamp(point) || !Number.isFinite(x + z)) return;
  const sites = (doc.sites ??= []);
  const site = {
    id: kind + '-' + t + '-' + (doc.siteNo = (doc.siteNo || 0) + 1),
    x,
    z,
    yaw,
    kind,
    at: t,
    until: t + seconds[kind],
    water: waterDepth(x, z, sea) > 0.35,
  };
  sites.push(site);
  if (sites.length > siteLimit) sites.shift();
  return site;
}

// Only unclaimed, ordinary animals without an interested miner are edible.
// Pinned animals and imminent encounters stay available to their observers.
export function preyFor(a, wilds, players, home, sea) {
  const reach = a.species === 'velociraptor' ? 2 : 5;
  return wilds.find((w) => {
    if (
      !w.home ||
      !w.hp ||
      w.boot ||
      w.hidden ||
      w.shiny ||
      w.specimen?.giant ||
      w.owner ||
      w.aggro ||
      w.aim ||
      w.contest ||
      w.ready ||
      w.altitude > 0.15 ||
      species[w.species]?.rank !== 0 ||
      distance(a, w) > reach ||
      inCamp(w)
    )
      return false;
    if ((w.x - a.x) * Math.sin(a.yaw) - (w.z - a.z) * Math.cos(a.yaw) <= 0) return false;
    return (
      !players.some(
        (p) =>
          p.target === w.id ||
          p.hunt === w.id ||
          distance(p, w) < 22 ||
          (distance(p, w) < 110 && home(p)?.pin === w.species)
      ) && clearLine(a, w, sea)
    );
  });
}

// A fresh carcass along a migration route can change the course of a hunt.
// Sample once per ten-minute period, independent of the number of miners.
export function carrion(t, sea) {
  const epoch = Math.floor(t / 600);
  const route = crossings[(epoch * 5 + 1) % crossings.length];
  if (!route) return;
  const angle = epoch * 2.4;
  for (let j = 0; j < 8; j++) {
    const yaw = angle + j * 0.78,
      x = route.x + Math.sin(yaw) * 10,
      z = route.z - Math.cos(yaw) * 10;
    if (safeGround({ x, z }, sea)) return { x, z, yaw };
  }
}

// Private field sightings have no rewards or map pins. An empty opportunity is
// skipped entirely rather than summoning a predator or faking a danger cue.
export function timeSlip(kind, p, t, sea, animals, sites) {
  const event = { kind, at: t, until: t + 9, yaw: p.yaw };
  const ahead = (d) => ({ x: p.x + Math.sin(p.yaw) * d, z: p.z - Math.cos(p.yaw) * d });
  if (kind === 'report')
    return { ...event, line: 'County report · The millipede has refused to give a statement.' };
  if (kind === 'payroll')
    return { ...event, line: 'The county radio crackles under your partner’s feet.' };
  if (kind === 'hat') {
    const beast = animals.find((d) => !isPredator(d.species) && distance(p, d) < 45);
    return beast && { ...event, beast: beast.id, line: 'County hard hat. The chin strap’s doing its best.' };
  }
  if (kind === 'timecard') {
    const bones = sites.find((s) => s.kind === 'grazer' && distance(p, s) < 12);
    return bones && { ...event, x: bones.x, z: bones.z, line: 'A county survey card wedged between the ribs. There are bite marks on both ends.' };
  }
  if (kind === 'ford') {
    if (!animals.some((d) => d.species === 'spinosaurus' && d.swimming)) return;
    for (let i = 0; i < 12; i++) {
      const a = p.yaw + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.17;
      for (let r = 7; r < 24; r++) {
        const x = p.x + Math.sin(a) * r,
          z = p.z - Math.cos(a) * r,
          depth = waterDepth(x, z, sea);
        if (depth > 0.6 && depth < 1.12 && !blocked(x, z, true, sea))
          return {
            ...event,
            x,
            z,
            y: height(x, z),
            yaw: a + Math.PI,
            line: 'He only does that with people he knows.',
          };
      }
    }
    return;
  }
  if (kind !== 'glowbugs') return;
  for (let i = 8; i <= 21; i++) if (!safeGround(ahead(i), sea)) return;
  return { ...event, ...ahead(8), line: 'Glowbugs are following the buried cable.' };
}

export class TimeSlips {
  visits = new WeakMap();
  step(p, t, sky, animals, sites, random = Math.random) {
    if (p.safe || p.hunt || p.duel || p.target || !p.partner.hp || p.dive || animals.some((d) => d.targeting)) {
      const last = this.visits.get(p);
      if (last) last.event = undefined;
      return;
    }
    let v = this.visits.get(p);
    if (!v) {
      v = { next: t + 55 + random() * 130 };
      this.visits.set(p, v);
    }
    if (t < v.next) return;
    v.event = undefined;
    v.next = t + 60;
    if (random() > (sky.weather === 'rift' ? 0.14 : 0.035)) return;
    const options = ['report', 'payroll', 'glowbugs'];
    if (animals.some((a) => !isPredator(a.species))) options.push('hat', 'hat');
    if (animals.some((a) => a.species === 'spinosaurus')) options.push('ford', 'ford');
    if (sites.some((s) => s.kind === 'grazer' && distance(p, s) < 12)) options.push('timecard', 'timecard');
    const event = timeSlip(options[Math.floor(random() * options.length)], p, t, sky.sea, animals, sites);
    if (event) {
      v.event = event;
      v.next = t + 900 + random() * 600;
    }
  }
  view(p, t) {
    const event = this.visits.get(p)?.event;
    if (event?.until > t) return event;
  }
}
