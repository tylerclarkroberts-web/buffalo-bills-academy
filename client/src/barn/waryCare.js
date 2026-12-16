import { isSteeze } from '../../../server/engine/steeze.js';

const care = {
  feed: [
    name => `${name} waits for you to let go of the bowl before coming closer.`,
    name => `${name} wonders if this is a last meal. It saves a little for tomorrow.`,
  ],
  play: [
    name => `${name} follows your hand instead of the twig.`,
    name => `${name} takes the twig. Three feet stay hooked around the rail.`,
  ],
};

// Called on a successful care action, never on a refresh or a change of stall.
export function waryCareLine(pen, action, shop, random = Math.random) {
  if (pen.shaftMood !== 'cold' || !pen.remembersShaft || pen.fainted || shop?.noGags !== false || random() >= .35) return '';
  if (isSteeze(pen.species)) return `${pen.name} quietly moves his golf bag between you and him.`;
  const lines = care[action];
  return lines ? lines[Math.floor(random() * lines.length)](pen.name) : '';
}
