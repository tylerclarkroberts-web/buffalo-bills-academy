// Progressive jackpots (Mini / Major / Grand), one independent set per slot machine. Play money only.
// Pots are stored as whole mills (1/1000 of a dollar) so every contribution is an integer: nothing drifts and nothing
// leaks. A jackpot pays the pot's whole cents; the sub-cent remainder stays in the reset pot.
import crypto from 'node:crypto';

export const TIERS = ['mini', 'major', 'grand'];
export const PROGRESSIVE = {
  seed: { mini: 50, major: 250, grand: 100000 }, // dollars
  feedMills: { mini: 9, major: 6, grand: 5 }, // mills per $1 bet: 0.9% + 0.6% + 0.5% = 2.0% of every spin
  odds: 12500, // bonus chance = bet / odds, so it scales exactly with the bet ($1: 1 in 12,500; $100: 1 in 125)
  weights: { mini: 639, major: 160, grand: 1 }, // which pot the bonus pays, out of 800 ($1 Grand odds: 1 in 10,000,000)
  keep: 10,
};

const seedMills = (tier) => PROGRESSIVE.seed[tier] * 1000;
const dollars = (mills) => Math.floor(mills / 10) / 100;

/** Fill in (or repair) doc.progressive. Saves from before jackpots existed simply start at the seeds. */
export function loadProgressive(doc) {
  const s = (doc.progressive ||= {});
  s.pots ||= {};
  for (const t of TIERS) if (!Number.isSafeInteger(s.pots[t]) || s.pots[t] < seedMills(t)) s.pots[t] = seedMills(t);
  s.lastWin ||= null;
  if (!Array.isArray(s.recentWins)) s.recentWins = [];
  return s;
}

export class Progressive {
  /** `doc` is the machine's persisted document; the machine saves it. `force` is dev/e2e only. */
  constructor({ doc, now, rng = (n) => crypto.randomInt(n), force = null }) {
    this.state = loadProgressive(doc);
    this.now = now; this.rng = rng; this.force = force; // force: 'mini' | 'major' | 'grand' | 'off' (never set in production)
  }
  view() {
    const { pots, lastWin, recentWins } = this.state;
    return {
      mini: dollars(pots.mini), major: dollars(pots.major), grand: dollars(pots.grand), lastWin, recentWins,
      rules: { seed: PROGRESSIVE.seed, odds: PROGRESSIVE.odds, weights: PROGRESSIVE.weights },
    };
  }
  /** Feed the pots from one paid spin and roll for the bonus. Returns the win to credit, or null. */
  spin(player, bet) {
    const { pots } = this.state;
    for (const t of TIERS) pots[t] += PROGRESSIVE.feedMills[t] * bet;
    if (this.force === 'off') return null;
    let tier = this.force;
    if (!tier) {
      if (this.rng(PROGRESSIVE.odds) >= bet) return null;
      let roll = this.rng(TIERS.reduce((a, t) => a + PROGRESSIVE.weights[t], 0));
      tier = TIERS.find((t) => (roll -= PROGRESSIVE.weights[t]) < 0);
    }
    const amount = dollars(pots[tier]);
    pots[tier] = seedMills(tier) + (pots[tier] % 10);
    const win = { id: crypto.randomBytes(6).toString('hex'), tier, amount, bet, playerId: player.id, playerName: player.name, at: this.now() };
    this.state.lastWin = win;
    this.state.recentWins = [win, ...this.state.recentWins].slice(0, PROGRESSIVE.keep);
    return win;
  }
  /** A deleted player keeps no name on the winners list. */
  forget(pid) {
    const s = this.state;
    s.recentWins = s.recentWins.filter((w) => w.playerId !== pid);
    if (s.lastWin?.playerId === pid) s.lastWin = s.recentWins[0] || null;
  }
}
