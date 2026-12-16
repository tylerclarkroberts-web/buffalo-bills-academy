import { clearLine, distance } from './land.js';

// The first three field notes hold the combination for the Inspector’s
// recorder. The pitch order is also the order shown in the journal.
export const traces = [
  [-102, 52, 'Giant footprints', '“Blew my whistle down the big toe. Note one. Dale, quit laughing.”', 'Low'],
  [140, 88, 'Split carapace', '“For the second note, blow across the shell. Mind the tenant.”', 'High'],
  [-212, -182, 'Trilobite bed', '“Third note’s mine. I’ve got the whistle back from the bird.”', 'Low'],
  [184, -304, 'Rib valley', '“My lunch fits between two ribs. So do I. Moving on.”'],
  [-506, 134, 'Petrified grove', '“Scratched the egg patterns into the trunks. Rain took the ink off my list.”'],
  [504, 442, 'Hatching ground', '“Watched one split its shell. Took it an hour. I held the leaf still.”'],
  [-494, -425, 'Salt cast', '“Made a cast of a tiny foot. Five toes. Dale, it’s about the size of a comma.”'],
  [538, -340, 'Amber seam', '“A whole clutch in the amber. Every last one curled up the same way.”'],
].map(([x, z, name, line, pitch], area) => ({ kind: 'trace', id: 'trace-' + area, x, z, area, name, line, pitch }));

export const canReply = (h) =>
  (h.dossier || 0) >= 1 && traces.slice(0, 3).every(({ area }) => h.traces?.includes(area));
export const fieldReward = (h) => h.reply && h.traces?.length === traces.length;
export function validTraces(h) {
  return (
    (h.traces === undefined ||
      (Array.isArray(h.traces) &&
        new Set(h.traces).size === h.traces.length &&
        h.traces.every((a) => Number.isInteger(a) && a >= 0 && a < traces.length))) &&
    (h.reply === undefined || (h.reply === true && canReply(h)))
  );
}

export function traceAction(h, p, m, sky, note) {
  if (m.act === 'reply') {
    if (!p.safe || p.duel || h.reply || !canReply(h) || typeof m.tones !== 'string') return false;
    const signal = traces
      .slice(0, 3)
      .map((n) => n.pitch[0])
      .join('');
    if (m.tones !== signal) {
      note('The recorder clicks shut. Try again.');
      return false;
    }
    h.reply = true;
    note('Recorder unlocked · Read the Inspector’s private tape in your journal.');
    return true;
  }
  if (m.act !== 'use' || typeof m.id !== 'string' || !m.id.startsWith('trace-')) return false;
  const site = traces.find((n) => n.id === m.id);
  if (!site || p.safe || p.hunt || p.target || p.duel || p.swimming || !p.partner.hp || h.traces?.includes(site.area))
    return false;
  if (distance(p, site) > 5 || !clearLine(p, site, sky.sea)) return false;
  (h.traces ??= []).push(site.area);
  if (h.waypoint && distance(h.waypoint, site) < 1) h.waypoint = null;
  note((site.pitch ? site.pitch + ' whistle · ' : '') + site.name + ' · Recorded in the journal');
  return true;
}

export function traceSites(h, p) {
  return traces
    .filter((n) => !h.traces?.includes(n.area) && distance(n, p) < 100)
    .map(({ id, kind, x, z, area, name }) => ({ id, kind, x, z, area, name }));
}

// One broad flight front crosses the valley in a wave. All observers see
// the same formation, including on reconnect. The clock is in world seconds.
export function overflight(time) {
  const slot = Math.floor(time / 240);
  const t = time - slot * 240;
  const start = 46 + ((slot * 17) % 83);
  const age = t - start;
  if (age < 0 || age >= 92) return;
  const flip = slot % 2 ? -1 : 1;
  return { slot, age, flip, along: (age - 46) * 21, turn: slot % 3 === 0, flock: slot % 4 === 1 };
}

export function nearestPass(time, p) {
  const event = overflight(time);
  if (!event) return;
  const { turn, along, flip, slot, age } = event;
  const cross = turn ? p.z : p.x;
  const lane = Math.round(cross / 160);
  const near = (turn ? p.x : p.z) * flip;
  const gap = along - near;
  if (Math.abs(gap) > 185) return;
  return {
    slot,
    age,
    turn,
    flip,
    gap,
    lane,
    x: turn ? along * flip : lane * 160,
    z: turn ? lane * 160 : along * flip,
    flock: event.flock,
  };
}
