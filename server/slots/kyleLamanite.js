// "Kyle the Lamanite" V2 slot machine (play money only).
// Bespoke feature-heavy 5x3 / 243-ways engine (./kyleLamaniteMath.js) reusing the Slots ledger,
// responsible-play guardrails, FunLayer (tonight best + session recap), and Progressive jackpot pool.
// Every spin and $500 Buy Feature settles atomically via Accounts.change; multi-step features persist
// `pendingReplay` and Buy Feature uses request-id idempotence so reload/retry never double-debits or double-credits.
import crypto from 'node:crypto';
import { Slots, maxBetFor, SLOTS } from './index.js';
import { M, CFG, KYLE_PAYS, BUY_FEATURE_COST, BUY_FEATURE_BET, spin as runKyleSpin, spinBuyFeature } from './kyleLamaniteMath.js';
import { cents, debtError } from '../accounts.js';
import { GameError } from '../engine/game.js';

export const KYLE_FEATURES = ['wildCharge', 'rebukeMystery', 'hoardPick', 'holdSpin', 'freeSpins'];
const MAX_BUY_CACHE = 40;

function primaryFeature(res) {
  if (res.freeSpins) return 'freeSpins';
  if (res.holdSpin) return 'holdSpin';
  if (res.hoardPick) return 'hoardPick';
  if (res.wildCharge) return 'wildCharge';
  if (res.rebukeMystery) return 'rebukeMystery';
  return null;
}

function isMultiStep(res) {
  return Boolean(res.freeSpins || res.holdSpin || res.hoardPick);
}

export class KyleLamaniteSlots extends Slots {
  constructor(opts) {
    super({
      ...opts,
      docKey: 'slots_kyle_lamanite',
      machineId: 'kyle-the-lamanite',
      title: 'Kyle the Lamanite',
      txnLabel: 'Kyle the Lamanite',
      runSpinFn: (rng) => runKyleSpin(rng, M),
      paytable: KYLE_PAYS,
    });
  }

  freshSession(t) {
    return {
      id: crypto.randomBytes(4).toString('hex'),
      startedAt: t,
      lastAt: t,
      spins: 0,
      wagered: 0,
      won: 0,
      biggest: 0,
      biggestX: 0,
      features: { wildCharge: 0, rebukeMystery: 0, hoardPick: 0, holdSpin: 0, freeSpins: 0, buyFeature: 0 },
      startBalance: null,
      reality: 0,
    };
  }

  view(p) {
    const v = super.view(p);
    const r = this.rec(p.id);
    return {
      ...v,
      rtp: '~97.0%',
      jackpots: CFG.jackpots,
      maxWinX: CFG.maxWin,
      buyFeature: {
        cost: BUY_FEATURE_COST,
        betEquiv: BUY_FEATURE_BET,
        rtp: '~96.3%',
        feature: 'freeSpins',
        title: 'The Great Rebuke Free Spins',
      },
      recent: (r.recent || []).slice(-12).reverse(),
      pendingReplay: r.pendingReplay || null,
    };
  }

  spin(p, betIn, opts = {}) {
    const out = super.spin(p, betIn, opts);
    const r = this.rec(p.id);
    const feat = primaryFeature(out.result);
    out.feature = feat;
    if (r.session?.features && feat) {
      for (const f of KYLE_FEATURES) {
        if (out.result[f]) r.session.features[f] = (r.session.features[f] || 0) + 1;
      }
    }
    if (r.recent?.length) r.recent[r.recent.length - 1].feature = feat;

    if (isMultiStep(out.result)) {
      const replay = {
        id: crypto.randomBytes(6).toString('hex'),
        bet: out.bet,
        cost: out.bet,
        isBuy: false,
        win: out.win,
        x: out.x,
        feature: feat,
        result: out.result,
        step: 0,
        at: this.now(),
      };
      r.pendingReplay = replay;
      out.pendingReplay = replay;
    } else {
      r.pendingReplay = null;
      out.pendingReplay = null;
    }
    this.save();
    return out;
  }

  freeSpin(p, effectiveBet, opts = {}) {
    const out = super.freeSpin(p, effectiveBet, opts);
    const r = this.rec(p.id);
    const feat = primaryFeature(out.result);
    out.feature = feat;
    if (r.session?.features && feat) {
      for (const f of KYLE_FEATURES) {
        if (out.result[f]) r.session.features[f] = (r.session.features[f] || 0) + 1;
      }
    }
    if (r.recent?.length) r.recent[r.recent.length - 1].feature = feat;
    if (isMultiStep(out.result)) {
      const replay = {
        id: crypto.randomBytes(6).toString('hex'),
        bet: out.bet,
        cost: 0,
        isBuy: false,
        win: out.win,
        x: out.x,
        feature: feat,
        result: out.result,
        step: 0,
        at: this.now(),
      };
      r.pendingReplay = replay;
      out.pendingReplay = replay;
    } else {
      r.pendingReplay = null;
      out.pendingReplay = null;
    }
    this.save();
    return out;
  }

  /** Vegas-style $500 Buy Feature: guaranteed Great Rebuke Free Spins at $5 bet equivalent (100x).
   *  Atomic settlement through Accounts.change, idempotent via requestId, persisted pendingReplay. */
  buyFeature(p, { requestId } = {}) {
    this.accounts.ensure(p);
    const reqId = typeof requestId === 'string' ? requestId.trim() : '';
    if (!reqId || reqId.length < 4 || reqId.length > 80) {
      throw new GameError('Missing valid requestId for Buy Feature.', 400);
    }

    const r = this.rec(p.id);
    r.buyCache ||= {};
    r.buyOrder ||= [];
    if (r.buyCache[reqId]) {
      // Idempotent retry: return the exact settled outcome without moving a cent.
      return { ...r.buyCache[reqId], duplicate: true, bankroll: p.bankroll };
    }

    const t = this.now();
    if (p.bankroll < 0) throw debtError();
    if (r.breakUntil && r.breakUntil > t) {
      const e = new GameError('You are on a quick slots break.', 429);
      e.until = r.breakUntil;
      throw e;
    }
    if (p.bankroll < BUY_FEATURE_COST) {
      throw new GameError(`Need at least $${BUY_FEATURE_COST} to buy a feature (balance: $${p.bankroll.toFixed(2)}).`, 400);
    }

    const res = spinBuyFeature(this.rng, M);
    const win = cents(res.x * BUY_FEATURE_BET);
    const net = cents(win - BUY_FEATURE_COST);
    const balanceBefore = p.bankroll;
    const label = win > 0
      ? `${this.txnLabel} · Buy Feature ($${BUY_FEATURE_COST}) -> +$${win.toFixed(2)}`
      : `${this.txnLabel} · Buy Feature ($${BUY_FEATURE_COST})`;

    this.accounts.change(p, net, 'slots', label);

    // Update session stats & recent history
    if (!r.session || t - r.session.lastAt > 15 * 60e3) {
      r.session = this.freshSession(t);
      r.session.startBalance = balanceBefore;
    }
    const s = r.session;
    s.lastAt = t;
    s.spins++;
    s.wagered = cents(s.wagered + BUY_FEATURE_COST);
    s.won = cents(s.won + win);
    if (win > s.biggest) s.biggest = win;
    if (res.x > s.biggestX) s.biggestX = res.x;
    s.features.freeSpins = (s.features.freeSpins || 0) + 1;
    s.features.buyFeature = (s.features.buyFeature || 0) + 1;

    r.life.spins++;
    r.life.wagered = cents(r.life.wagered + BUY_FEATURE_COST);
    r.life.won = cents(r.life.won + win);
    r.life.biggest = Math.max(r.life.biggest, win);

    r.recent ||= [];
    r.recent.push({ t, bet: BUY_FEATURE_COST, betEquiv: BUY_FEATURE_BET, win, x: res.x, feature: 'freeSpins', buy: true });
    if (r.recent.length > 40) r.recent.splice(0, r.recent.length - 40);

    const tonight = this.fun
      ? this.fun.record(p.id, { machine: this.machineId, bet: BUY_FEATURE_BET, cost: BUY_FEATURE_COST, win, t })
      : null;

    const replay = {
      id: crypto.randomBytes(6).toString('hex'),
      bet: BUY_FEATURE_BET,
      cost: BUY_FEATURE_COST,
      isBuy: true,
      win,
      x: res.x,
      feature: 'freeSpins',
      result: res,
      step: 0,
      at: t,
    };
    r.pendingReplay = replay;

    const out = {
      bet: BUY_FEATURE_BET,
      cost: BUY_FEATURE_COST,
      isBuy: true,
      win,
      x: res.x,
      feature: 'freeSpins',
      result: res,
      bankroll: p.bankroll,
      balanceAfterDebit: cents(balanceBefore - BUY_FEATURE_COST),
      maxBet: maxBetFor(p.bankroll),
      session: { ...s, net: cents(s.won - s.wagered) },
      recent: r.recent.slice(-12).reverse(),
      progressive: this.jackpot ? this.jackpot.view() : null,
      progressiveWin: null,
      tonight,
      pendingReplay: replay,
    };

    r.buyCache[reqId] = out;
    r.buyOrder.push(reqId);
    while (r.buyOrder.length > MAX_BUY_CACHE) {
      const oldest = r.buyOrder.shift();
      delete r.buyCache[oldest];
    }

    this.save();
    return out;
  }

  /** Idempotent replay progress/acknowledgement after client animation finishes. Never moves money. */
  ackReplay(p, { id = null, step = null, done = true } = {}) {
    this.accounts.ensure(p);
    const r = this.rec(p.id);
    if (!r.pendingReplay) return { pendingReplay: null, bankroll: p.bankroll };
    if (id && r.pendingReplay.id !== id) return { pendingReplay: r.pendingReplay, bankroll: p.bankroll };
    if (done) {
      r.pendingReplay = null;
    } else if (Number.isInteger(step) && step >= 0) {
      r.pendingReplay.step = Math.max(r.pendingReplay.step || 0, step);
    }
    this.save();
    return { pendingReplay: r.pendingReplay, bankroll: p.bankroll };
  }

  forced() {
    if (!this.force || !KYLE_FEATURES.includes(this.force)) return null;
    for (let i = 0; i < 200000; i++) {
      const res = runKyleSpin(this.rng, M);
      if (res[this.force] && res.x > 0) return res;
    }
    return null;
  }
}

void SLOTS;
