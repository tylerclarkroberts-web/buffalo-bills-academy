// "Kyle the Lamanite" slot machine (play money only).
// Bespoke feature-heavy 5x3 / 243-ways engine (./kyleLamaniteMath.js) reusing the Slots ledger,
// responsible-play guardrails, and Progressive jackpot infrastructure (./index.js).
// Every spin settles atomically on the server; multi-step features persist `pendingReplay`
// so a browser reload resumes cleanly without ever re-debiting or double-crediting.
import crypto from 'node:crypto';
import { Slots, maxBetFor, SLOTS } from './index.js';
import { M, CFG, KYLE_PAYS, spin as runKyleSpin } from './kyleLamaniteMath.js';
import { cents } from '../accounts.js';

export const KYLE_FEATURES = ['wildCharge', 'rebukeMystery', 'hoardPick', 'holdSpin', 'freeSpins'];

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
      features: { wildCharge: 0, rebukeMystery: 0, hoardPick: 0, holdSpin: 0, freeSpins: 0 },
      startBalance: null,
      reality: 0,
    };
  }

  view(p) {
    const v = super.view(p);
    const r = this.rec(p.id);
    return {
      ...v,
      rtp: '~96.6%',
      jackpots: CFG.jackpots,
      maxWinX: CFG.maxWin,
      pendingReplay: r.pendingReplay || null,
    };
  }

  spin(p, betIn, opts = {}) {
    const out = super.spin(p, betIn, opts);
    const r = this.rec(p.id);
    const feat = primaryFeature(out.result);
    out.feature = feat;
    // Track bespoke feature counters in session & recent history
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

void cents; void maxBetFor; void SLOTS;
