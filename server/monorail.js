// Lyle C. Vance — Inter-Shaft Monorail Syndicate.
// Traveling salesman offering a "3x Municipal Monorail Bond":
//   - Phase I (Water-Testing): lets skeptical high-rollers test small stakes and ACTUALLY pays 3x
//     through the audited ledger, strictly capped per player so it cannot be farmed.
//   - Phase II (Founding Syndicate): once a player commits a significant share of their liquid
//     bankroll (>= 40%, floor $2,000), Lyle takes the cash and bolts on the 4:15 to North Haverbrook.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { cents, fmt } from './accounts.js';

export const MONORAIL_CFG = Object.freeze({
  MIN_ELIGIBLE_BANKROLL: 5000,
  VIP_BANKROLL: 50000,
  MULTIPLIER: 3,
  TEST_MIN: 100,
  TEST_MAX_SINGLE: 2500,
  TEST_MAX_RATIO: 0.08,
  TEST_MAX_TOTAL: 3000,
  TEST_MAX_COUNT: 2,
  FOUNDING_MIN_RATIO: 0.40,
  FOUNDING_MIN_FLOOR: 2000,
});

function certNo(playerId, at) {
  const hash = crypto.createHash('sha256').update(`${playerId}:${at}:monorail`).digest('hex').slice(0, 6).toUpperCase();
  return `MR-1904-${hash}`;
}

export class Monorail {
  constructor({ store, accounts, now = () => Date.now() }) {
    this.store = store;
    this.accounts = accounts;
    this.now = now;
    this.doc = store.loadDoc('monorail', { by: {} });
    this.doc.by ||= {};
  }

  save() {
    this.store.saveDoc('monorail', this.doc);
  }

  #limits(bankroll, row) {
    const testsUsed = row?.tests || 0;
    const testPrincipalUsed = cents(row?.testPrincipal || 0);
    const fled = !!row?.fled;
    const remainingTotal = Math.max(0, cents(MONORAIL_CFG.TEST_MAX_TOTAL - testPrincipalUsed));
    const ratioCap = Math.floor(Math.max(0, bankroll) * MONORAIL_CFG.TEST_MAX_RATIO);
    const rawTestMax = cents(Math.min(ratioCap, MONORAIL_CFG.TEST_MAX_SINGLE, remainingTotal));
    const testOpen = !fled && testsUsed < MONORAIL_CFG.TEST_MAX_COUNT && rawTestMax >= MONORAIL_CFG.TEST_MIN;
    const testMax = testOpen ? rawTestMax : 0;
    const foundingMin = bankroll > 0
      ? cents(Math.max(MONORAIL_CFG.FOUNDING_MIN_FLOOR, Math.min(bankroll, cents(bankroll * MONORAIL_CFG.FOUNDING_MIN_RATIO))))
      : MONORAIL_CFG.FOUNDING_MIN_FLOOR;
    return { testsUsed, testPrincipalUsed, fled, testOpen, testMax, foundingMin };
  }

  status(p) {
    if (!p) return { eligible: false, phase: 'ineligible' };
    this.accounts.ensure(p);
    const row = this.doc.by[p.id] || null;
    const bankroll = cents(p.bankroll);
    const hasHistory = !!(row && (row.fled || row.tests > 0));
    const eligible = bankroll >= MONORAIL_CFG.MIN_ELIGIBLE_BANKROLL || hasHistory;
    if (!eligible) {
      return {
        eligible: false,
        vip: false,
        phase: 'ineligible',
        bankroll,
        minEligibleBankroll: MONORAIL_CFG.MIN_ELIGIBLE_BANKROLL,
      };
    }
    const { testsUsed, testPrincipalUsed, fled, testOpen, testMax, foundingMin } = this.#limits(bankroll, row);
    const phase = fled ? 'fled' : testOpen ? 'pitch' : 'series_b';
    return {
      eligible: true,
      vip: bankroll >= MONORAIL_CFG.VIP_BANKROLL,
      phase,
      bankroll,
      multiplier: MONORAIL_CFG.MULTIPLIER,
      testOpen,
      testMin: MONORAIL_CFG.TEST_MIN,
      testMax,
      testsUsed,
      testsMax: MONORAIL_CFG.TEST_MAX_COUNT,
      testPrincipalUsed,
      testPrincipalMax: MONORAIL_CFG.TEST_MAX_TOTAL,
      foundingMin,
      foundingRatio: MONORAIL_CFG.FOUNDING_MIN_RATIO,
      fled,
      fledAt: row?.fledAt || null,
      stolen: row?.stolen || 0,
      certificateNo: row?.certificateNo || null,
      history: Array.isArray(row?.history) ? row.history : [],
    };
  }

  summary(p) {
    const st = this.status(p);
    if (!st.eligible) return null;
    return {
      eligible: true,
      vip: st.vip,
      phase: st.phase,
      fled: st.fled,
      stolen: st.stolen,
      certificateNo: st.certificateNo,
      testOpen: st.testOpen,
      foundingMin: st.foundingMin,
    };
  }

  invest(p, rawAmount) {
    if (!p) throw new GameError('Please sign in first.', 401);
    this.accounts.ensure(p);
    const existing = this.doc.by[p.id] || null;
    if (existing?.fled) {
      throw new GameError('Lyle C. Vance is already on the 4:15 express to North Haverbrook with your money. Your bond is VOID.', 409);
    }

    const parsed = Number(rawAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new GameError('Enter a valid dollar amount to invest.', 400);
    }
    const amount = cents(parsed);
    if (amount < MONORAIL_CFG.TEST_MIN) {
      throw new GameError(`Minimum bond subscription is $${fmt(MONORAIL_CFG.TEST_MIN)}.`, 400);
    }

    const bankroll = cents(p.bankroll);
    const hasHistory = !!(existing && existing.tests > 0);
    if (!hasHistory && bankroll < MONORAIL_CFG.MIN_ELIGIBLE_BANKROLL) {
      throw new GameError(`The Inter-Shaft Monorail Syndicate is a private offering for vaults of $${fmt(MONORAIL_CFG.MIN_ELIGIBLE_BANKROLL)} or more.`, 403);
    }

    // Checks Foreman's debt (402) and sufficient liquid funds (402).
    this.accounts.requireFunds(p, amount, 'this Monorail bond');

    const { testOpen, testMax, foundingMin } = this.#limits(bankroll, existing);
    const at = this.now();
    const row = existing || { tests: 0, testPrincipal: 0, fled: false, fledAt: null, stolen: 0, certificateNo: null, history: [] };

    // Phase II — Rugpull: significant share of liquid net worth (>= 40%, floor $2,000).
    if (amount >= foundingMin) {
      const cert = certNo(p.id, at);
      this.accounts.change(
        p,
        -amount,
        'monorail-rugpull',
        `Inter-Shaft Monorail — Founding Syndicate bond ${cert} (Lyle Vance fled to North Haverbrook)`,
      );
      row.fled = true;
      row.fledAt = at;
      row.stolen = amount;
      row.certificateNo = cert;
      row.history = [...(row.history || []), { at, kind: 'rugpull', staked: amount, payout: 0, net: -amount }];
      this.doc.by[p.id] = row;
      this.save();
      return {
        outcome: 'rugpull',
        staked: amount,
        payout: 0,
        net: -amount,
        certificateNo: cert,
        bankroll: p.bankroll,
        status: this.status(p),
      };
    }

    // Phase I — Water-Testing: small stake genuinely pays 3x (strictly capped).
    if (testOpen && amount <= testMax) {
      const payout = cents(amount * MONORAIL_CFG.MULTIPLIER);
      const net = cents(payout - amount);
      this.accounts.change(
        p,
        -amount,
        'monorail-invest',
        `Inter-Shaft Monorail — Phase I test bond ($${fmt(amount)})`,
        { save: false },
      );
      this.accounts.change(
        p,
        payout,
        'monorail-payout',
        `Inter-Shaft Monorail — 3x Phase I bond maturity ($${fmt(payout)})`,
        { save: true },
      );
      row.tests = (row.tests || 0) + 1;
      row.testPrincipal = cents((row.testPrincipal || 0) + amount);
      row.history = [...(row.history || []), { at, kind: 'test', staked: amount, payout, net }];
      this.doc.by[p.id] = row;
      this.save();
      return {
        outcome: 'payout',
        staked: amount,
        payout,
        net,
        bankroll: p.bankroll,
        status: this.status(p),
      };
    }

    // Rejected: either Phase I is exhausted or the stake sits in the dead zone between test and Series B.
    if (!testOpen) {
      throw new GameError(
        `Phase I water-testing is closed. Founding Syndicate Series B requires at least $${fmt(foundingMin)} (40% of your vault) to lock in the 3x return.`,
        400,
      );
    }
    throw new GameError(
      `$${fmt(amount)} falls between tiers. Test the waters with $${fmt(MONORAIL_CFG.TEST_MIN)}–$${fmt(testMax)}, or step up to a Founding Syndicate tranche of at least $${fmt(foundingMin)} (40% of your vault).`,
      400,
    );
  }
}
