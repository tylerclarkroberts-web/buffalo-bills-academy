import { diveBowls, distance, region } from './land.js';

export const diveThreshold = 2.2;
export const diveSites = [
  ['coil', 'Coiled shell', 'Kelp forest', 'A ridge for every year. I stopped counting at the age of my truck.'],
  ['fan', 'Stone fan', 'Sea fans', 'The current changed direction. Somebody wrote the date on every branch.'],
  ['jaw', 'Sawtooth jaw', 'Red reef', 'Two rows of teeth and a third one in the mail.'],
  ['lily', 'Fossil lily', 'Crinoid bed', 'A flower with feet. The gardener handed in his keys.'],
  ['crown', 'Crown of spines', 'Salt chimneys', 'The rock has five eyes. They all blinked at different times.'],
  [
    'plate',
    'Armoured plate',
    'Sunken grove',
    'Fish left a perfect imprint. Still waiting on the other side of the form.',
  ],
].map(([id, name, habitat, note], i) => {
  const [x, z, radius] = diveBowls[i];
  return { id, x, z, radius, area: region(x, z), name, habitat, note };
});

export function validDiveLog(ids) {
  return (
    ids == null ||
    (Array.isArray(ids) &&
      ids.length <= diveSites.length &&
      new Set(ids).size === ids.length &&
      ids.every((id) => diveSites.some((site) => site.id === id)))
  );
}
export const airLimit = (h) => 18 + (h.diveLog?.length || 0);
export const diveSite = (p) => diveSites.find((site) => distance(site, p) < site.radius + 4);
export const atFossil = (p, site) =>
  site && p.swimming && p.diving && p.dive >= p.depth - 1.85 && distance(p, site) <= 3;

// Dive records are notebook entries. They never touch the pack, jars or Barn.
export function diveAction(p, h, m, note) {
  if (m.act !== 'dive' && m.act !== 'recordDive') return false;
  if (!p.swimming || p.safe || p.hunt || p.duel || p.target || !p.partner.hp) {
    note('Swim out with a healthy partner.');
  } else if (m.act === 'recordDive') {
    const site = diveSite(p);
    if (!atFossil(p, site) || m.id !== site.id) note('Dive within 3 m of the glowing fossil.');
    else if (h.diveLog?.includes(site.id)) note('Already in the dive log.');
    else {
      (h.diveLog ??= []).push(site.id);
      if (h.waypoint?.x === site.x && h.waypoint.z === site.z) h.waypoint = null;
      note(site.name + ' recorded · +1 s of air on future dives');
    }
  } else if (p.diving) {
    p.diving = false;
    note('Surfacing');
  } else if (!(p.depth >= diveThreshold)) note('Find deeper water.');
  else if (p.dive || p.air != null) note('Catch your breath first.');
  else {
    p.diving = true;
    p.air = airLimit(h);
    note('Follow the glow down. Watch for sharks.');
  }
  return true;
}

// Same fixed step as locomotion. Air cannot recharge while rising or by
// repeatedly tapping Dive. Shoaling water always pushes a swimmer up.
export function diveStep(p, h, dt) {
  if (!p.diving && !p.dive && p.air == null) return;
  const limit = airLimit(h);
  if (p.diving) {
    p.air = Math.max(0, Math.min(limit, p.air ?? limit) - dt);
    if (p.air <= 0.001 || !p.swimming || p.depth < 1.9 || !p.partner.hp) p.diving = false;
  }
  const room = Math.max(0, p.depth - 1.27);
  const next = Math.min(room, Math.max(0, (p.dive || 0) + (p.diving ? 3.6 : -4.8) * dt));
  if (next > 0) {
    p.dive = next;
    return;
  }
  delete p.diving;
  delete p.dive;
  p.air = (p.air || 0) + dt * 4;
  if (p.air >= limit || p.safe) delete p.air;
}
