import { clearLine, distance } from './land.js';

export const inspector = { id: 'inspector', kind: 'inspector', name: 'County Inspector', x: -2, z: -76 };
export const burrow = { x: -4.5, z: -78 };

// Only this miner steps out of the shared habitat. A regular hunt, duel or
// swim keeps its normal risks even when it crosses the end of the rails.
function inClearing(h, p) {
  if (h.countyCatch || p.duel || p.swimming || !p.hp) return false;
  const target = p.hunt || p.target;
  if (target) return target === p.guardian?.id && distance(p, inspector) <= 26;
  return distance(p, inspector) <= 14;
}

const pages = ['notebook', 'dodge', 'catch'];

// Live clients opt into blocking prompts. Legacy clients can never get
// stuck waiting for a button they cannot display.
export class CountyLessons {
  readers = new WeakMap();

  enable(p) {
    if (!this.readers.has(p)) this.readers.set(p, {});
  }
  clearing(h, p) {
    // An updated client enters the clearing on approach. Older clients
    // enter on pickup, so existing journals can still hunt along the rails.
    return (this.readers.has(p) || !!h.notebook) && inClearing(h, p);
  }
  page(p) {
    return this.readers.get(p)?.page;
  }
  check(p, h, t) {
    const reader = this.readers.get(p), w = p.guardian;
    if (!reader || reader.page || !w || p.safe || !this.clearing(h, p) || !p.partner.hp) return;
    const page = w.ready ? 'catch' : w.aim ? 'dodge' : !p.hunt && !p.target ? 'notebook' : null;
    if (!page || pages.indexOf(page) < (h.countyLessons || 0)) return;
    p.input = null;
    p.speed = 0;
    reader.page = page;
    reader.at = t;
  }
  hold(p, t) {
    const reader = this.readers.get(p);
    if (!reader?.page) return false;
    // stepMiner and moveWild own the countdowns. Only absolute deadlines
    // need shifting while those two private actors sit out the simulation.
    const dt = t - reader.at, w = p.guardian;
    const delay = (obj, key) => {
      if (obj?.[key] > reader.at) obj[key] += dt;
    };
    for (const k of Object.keys(p.timers)) delay(p.timers, k);
    for (const k of ['exposed', 'cooldown', 'at']) delay(w, k);
    if (w?.aim) w.from += dt;
    delay(p.partner.swing, 'at');
    delay(p, 'poison');
    reader.at = t;
    return true;
  }
  dismiss(p, h, m, t) {
    if (!this.page(p) || this.page(p) !== m.page) return false;
    this.hold(p, t);
    h.countyLessons = m.skip === true ? pages.length : pages.indexOf(m.page) + 1;
    this.readers.set(p, {});
    return true;
  }
  disconnect(p) {
    this.readers.delete(p);
  }
}

export function countyGuide(h, p) {
  if (p.haul.some((c) => c.county)) return { x: 0, z: 0, label: 'Bank specimen' };
  if (h.countyCatch || h.pin || h.route != null || p.haul.length) return;
  if (p.guardian) return { id: p.guardian.id, x: p.guardian.x, z: p.guardian.z, label: 'Arthropleura' };
  // Never interrupt a survey already in progress.
  if (!h.notebook && (h.book.length || (!h.tagged.length && !h.reports.length)))
    return { ...inspector, label: 'Inspector' };
}

// The crystals hold recordings. Each one reconstructs a county exhibit
// for the camera. The notebook keeps both lines if a hunt cuts one short.
export const caseFiles = [
  {
    id: 'case-cart',
    name: 'Emergency radio',
    x: -81.68,
    z: 73.96,
    lead: 'A violet crystal in Boot Marsh holds the Inspector’s first call to county dispatch.',
    lines: [
      '“Dale, Inspector here. August third, ’94. You can cancel the electrician.”',
      '“I followed a cart through that hole. I’m looking at a dinosaur.”',
    ],
  },
  {
    id: 'case-clock',
    name: 'Intake clock',
    x: 89.34,
    z: 265.73,
    lead: 'The clock bell cuts across his call. Pick up the recording in Amberwood.',
    lines: [
      '“This clock just holds the passage open. Two stops, Dale. Here and Shaft Thirteen.”',
      '“They shipped First Acid by the tank. I’d like to see the building permit.”',
    ],
  },
  {
    id: 'case-station',
    name: 'County field office',
    x: 475.34,
    z: 48.31,
    lead: 'The Glasswood crystal caught a page of the July demolition order.',
    lines: [
      '“Foreman Heeshee Mazode signed here. Jafar and Osama Kash ran the dozers.”',
      '“They cleared the nursery for that machine. Under ‘occupants’ he wrote ‘none’.”',
    ],
  },
  {
    id: 'case-wreck',
    name: 'Broken intake',
    x: 599.86,
    z: -116.62,
    lead: 'A crystal on Cinder Ridge recorded the last seconds before the seal shut.',
    lines: [
      '“The switchman asked for one afternoon to move the eggs. Dale, file his objection.”',
      '“Wait. The seal’s closing. I’m still on the Valley side. Dale?”',
    ],
  },
  {
    id: 'case-line',
    name: 'Buried return line',
    x: 134.7,
    z: -312.37,
    lead: 'The last field tape is in a crystal above Red Gorge.',
    lines: [
      '“Taking the cable back to the rails. If I can’t get through, look by the lamp.”',
      '“I counted thirty-three kinds of egg in the wreckage. Get me a witness for each.”',
    ],
  },
];

export function validCase(h) {
  return (
    (h.notebook === undefined || h.notebook === true) &&
    (h.countyLessons === undefined || (h.notebook && Number.isInteger(h.countyLessons) &&
      h.countyLessons >= 1 && h.countyLessons <= pages.length)) &&
    (h.countyCatch === undefined || (h.notebook && ['first', 'extra'].includes(h.countyCatch))) &&
    (h.dossier === undefined || (Number.isInteger(h.dossier) && h.dossier >= 0 && h.dossier <= caseFiles.length)) &&
    (h.followCase === undefined || typeof h.followCase === 'boolean')
  );
}

export function caseMissing(h) {
  if (h.dossier !== caseFiles.length - 1) return null;
  if (!h.notebook && !h.foundBoot) return 'Find the Inspector’s notebook just north of camp.';
  if (!h.cards.includes(7)) return 'Find the Inspector’s Cinder Ridge timecard. He marked the last tape on it.';
  return null;
}

export function caseSites(h) {
  const site = caseFiles[h.dossier ?? 0];
  if (!site || caseMissing(h)) return [];
  const { id, x, z } = site;
  return [{ id, kind: 'case', name: 'Field recording', x, z }];
}

export function caseGuide(h) {
  const site = h.followCase && caseSites(h)[0];
  if (site) return { id: site.id, x: site.x, z: site.z, label: site.name };
}

export function caseAction(h, p, m, sky, note) {
  if (m.act === 'casefile') {
    if (typeof m.follow !== 'boolean') return false;
    if (m.follow) {
      if (!caseSites(h).length) return false;
      h.route = h.pin = null;
    }
    h.followCase = m.follow;
    note(m.follow ? 'Tuned to the county frequency.' : 'County radio off.');
    return true;
  }
  if (m.act !== 'use' || !m.id?.startsWith('case-')) return false;
  const site = caseSites(h)[0];
  if (!site || site.id !== m.id || p.safe || p.hunt || p.duel || p.target || !p.partner.hp) return false;
  if (distance(p, site) > 5 || !clearLine(p, site, sky.sea)) return false;
  h.dossier = (h.dossier ?? 0) + 1;
  if (!caseSites(h).length) h.followCase = false;
  note('Saved in Log → ' + (h.notebook ? 'Inspector’s notebook' : 'Inspector’s log'));
  return true;
}
