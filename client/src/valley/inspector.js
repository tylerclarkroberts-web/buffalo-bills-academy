import { inspector } from '../../../server/valley/mystery.js';
import { insideStrike } from '../../../server/valley/encounters.js';
import { pursuer } from '../../../server/valley/dinosaurField.js';
import { distance } from '../../../server/valley/land.js';

const uncurl = 1.55;

// The scare plays once on approach, even if the miner stops walking.
// Keep the timing local to this visit and leave the notebook usable throughout.
export function approach(previous, s, p, busy) {
  if (previous?.done) return previous;
  if (!previous && s.home.notebook) return { done: true };
  const gap = distance(p, inspector);
  if (!previous && gap > 14) return;
  const danger = busy || p.duel || s.invite || s.hunt || s.target || pursuer(s.dinosaurs) ||
    s.wilds.some((w) => w.aim && (insideStrike(w.aim, p) || insideStrike(w.aim, p.partner)));
  if (danger || gap > 20) return previous ? { done: true } : undefined;
  const start = previous?.start ?? s.time;
  const radio = previous?.radio ?? (s.time - start >= uncurl ? s.time : null);
  if (radio != null && s.time - radio >= 3.2) return { done: true };
  return { start, radio };
}

export function sentryCurl(visit, time, still) {
  if (still || visit?.done) return 0;
  if (!visit) return 1;
  const t = Math.max(0, Math.min(1, (time - visit.start) / uncurl));
  return 1 - t * t * (3 - 2 * t);
}
