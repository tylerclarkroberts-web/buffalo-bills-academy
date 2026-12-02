// Server only. Kept apart from cards.js so the browser, which imports the card helpers, never loads node:crypto.
import { randomInt } from 'node:crypto';

/** rng(n) must return an integer in [0, n). Defaults to crypto.randomInt (cryptographically secure). */
export function shuffle(deck, rng = (n) => randomInt(n)) {
  const a = deck.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
