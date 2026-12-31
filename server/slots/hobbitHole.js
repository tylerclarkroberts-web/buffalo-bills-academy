// "The Hobbit Hole" slot machine (play money only; nothing here is ever real money).
// Server-authoritative: draws every symbol with crypto.randomInt, computes the result with ./hobbitHoleMath.js,
// debits bet and credits win atomically via Accounts.change. Matches Tootin' Weenies' exact bet caps, RTP band (~95.5%),
// and responsible-play guardrails.
import crypto from 'node:crypto';
import { GameError } from '../engine/game.js';
import { cents } from '../accounts.js';
import { BETS, SLOTS, PLAY_MONEY_NOTE, maxBetFor, cryptoRng } from './index.js';
import { M, CFG, OCCUPANTS, RENT_LADDER, SCATTER_PAYS, FREE_SPINS_BY_SCAT, spin as runSpin } from './hobbitHoleMath.js';
import { Progressive } from './progressive.js';
import { forcedBand } from './fun.js';

export class HobbitHoleSlots {
  constructor({ store, accounts, now, rng = cryptoRng, force = null, jackpotRng, jackpotForce = null, engagement = null, fun = null, forceX = null }) {
    this.store = store;
    this.accounts = accounts;
    this.now = now;
    this.rng = rng;
    this.force = force; // dev/e2e only: 'cheapRent' | 'fiveInOneBed' | 'fiveFull'
    this.doc = store.loadDoc('slots-hobbit-hole', { players: {} });
    this.doc.players ||= {};
    this.jackpot = new Progressive({ doc: this.doc, now, rng: jackpotRng, force: jackpotForce });
    this.engagement = engagement;
    this.fun = fun; // display-only bookkeeping for the tonight banner and session recap
    this.forceX = forceX; // dev/e2e only: draw until the spin lands in a win band (never set in production)
    this.lastAt = new Map();
  }

  save() {
    this.store.saveDoc('slots-hobbit-hole', this.doc);
  }

  forget(pid) {
    delete this.doc.players[pid];
    this.lastAt.delete(pid);
    this.jackpot.forget(pid);
    this.save();
  }

  rec(pid) {
    const r = (this.doc.players[pid] ||= {
      life: { spins: 0, wagered: 0, won: 0, biggest: 0 },
      session: null,
      recent: [],
      breakUntil: 0,
    });
    r.life ||= { spins: 0, wagered: 0, won: 0, biggest: 0 };
    r.recent ||= [];
    return r;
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
      features: { cheapRent: 0, fiveInOneBed: 0, fiveFull: 0 },
      startBalance: null,
      reality: 0,
    };
  }

  session(r, t, balance) {
    if (!r.session || t - r.session.lastAt > SLOTS.idleMs) {
      r.session = this.freshSession(t);
      r.session.startBalance = balance;
    }
    return r.session;
  }

  summary(s, balance) {
    if (!s) return null;
    return {
      spins: s.spins,
      wagered: cents(s.wagered),
      won: cents(s.won),
      net: cents(s.won - s.wagered),
      biggest: cents(s.biggest),
      biggestX: s.biggestX,
      features: s.features,
      minutes: Math.round((s.lastAt - s.startedAt) / 60e3),
      startedAt: s.startedAt,
      startBalance: s.startBalance,
      balance,
    };
  }

  view(p) {
    this.accounts.ensure(p);
    const r = this.rec(p.id);
    const t = this.now();
    const live = r.session && t - r.session.lastAt <= SLOTS.idleMs ? r.session : null;
    return {
      machine: 'hobbit-hole',
      bets: BETS,
      maxBet: maxBetFor(p.bankroll),
      bankroll: p.bankroll,
      note: PLAY_MONEY_NOTE,
      rtp: '~95.5%',
      session: this.summary(live, p.bankroll),
      life: r.life,
      recent: r.recent.slice(-10),
      breakUntil: r.breakUntil > t ? r.breakUntil : 0,
      minGapMs: SLOTS.minGapMs,
      serverNow: t,
      limits: {
        realityEvery: SLOTS.realityEvery,
        breakAfterSpins: SLOTS.breakAfterSpins,
        breakAfterMin: SLOTS.breakAfterMs / 60e3,
        breakMin: SLOTS.breakMs / 60e3,
      },
      paytable: Object.fromEntries(
        Object.entries(M.pays).map(([k, v]) => [k, v.map((x) => Math.round(x * 100) / 100)]),
      ),
      scatterPays: SCATTER_PAYS,
      freeSpinsByScatter: FREE_SPINS_BY_SCAT,
      rentLadder: RENT_LADDER,
      occupants: OCCUPANTS,
      maxWinX: CFG.maxWin,
      progressive: this.jackpot.view(), tonight: this.fun?.tonightView(p.id) || null,
      engagement: this.engagement?.machineView(p) || null,
    };
  }

  spin(p, betIn, { auto = false } = {}) {
    this.accounts.ensure(p);
    const t = this.now();
    const r = this.rec(p.id);
    const bet = Number(betIn);
    if (!BETS.includes(bet)) {
      throw new GameError(`Pick a bet: ${BETS.map((b) => '$' + b).join(', ')}.`, 400);
    }
    if (r.breakUntil > t) {
      throw Object.assign(
        new GameError(`Break time: the machine is resting until ${new Date(r.breakUntil).toISOString()}. Stretch your legs!`, 429),
        { until: r.breakUntil },
      );
    }
    const last = this.lastAt.get(p.id) || 0;
    if (t - last < (auto ? Math.max(SLOTS.minGapMs, SLOTS.autoMinGapMs) : SLOTS.minGapMs)) {
      throw new GameError('Easy there: one spin at a time.', 429);
    }
    const max = maxBetFor(p.bankroll);
    if (!max) {
      throw new GameError(`You need at least $1 to spin (you have $${p.bankroll.toFixed(2)}). Work a shift in the Acid Mines.`, 402);
    }
    if (bet > max) {
      throw new GameError(`Max bet right now is $${max} (a tenth of your balance, capped at $100).`, 402);
    }
    this.accounts.requireFunds(p, bet, 'that spin');
    this.lastAt.set(p.id, t);

    const res = this.forced() || runSpin(this.rng, M);
    const win = cents(res.x * bet);
    const s = this.session(r, t, p.bankroll);

    // Atomic bankroll movement; rolling statement line per Hobbit Hole session
    this.accounts.change(p, win - bet, 'slots', 'Hobbit Hole Slots', { save: false });
    this.mergeTxn(p, s);
    // the progressive is credited in this same settlement (the pick-em only reveals it), on its own statement line
    const jp = this.jackpot.spin(p, bet);
    const jpWin = jp?.amount || 0;
    if (jp) this.accounts.change(p, jpWin, 'slots', `${jp.tier.toUpperCase()} progressive jackpot · The Hobbit Hole`, { save: false });
    const secret = this.engagement?.rollSecretSymbol('hobbit-hole', { paid: true }) || null;
    const secretWin = secret?.prize || 0;
    if (secret) this.accounts.change(p, secretWin, 'slots', `Secret symbol · ${secret.name}`, { save: false });
    const totalWin = cents(win + jpWin + secretWin);

    s.lastAt = t;
    s.spins++;
    s.wagered = cents(s.wagered + bet);
    s.won = cents(s.won + totalWin);
    if (win > s.biggest) {
      s.biggest = win;
      s.biggestX = Math.round(res.x * 100) / 100;
    }
    if (jpWin > s.biggest) {
      s.biggest = jpWin;
      s.biggestX = Math.round((jpWin / bet) * 100) / 100;
    }
    if (res.cheapRent) s.features.cheapRent++;
    if (res.fiveInOneBed) {
      s.features.fiveInOneBed++;
      if (res.fiveInOneBed.occupants === 5) s.features.fiveFull++;
    }

    r.life.spins++;
    r.life.wagered = cents(r.life.wagered + bet);
    r.life.won = cents(r.life.won + totalWin);
    r.life.biggest = Math.max(r.life.biggest, win, jpWin, secretWin);

    const feature = res.cheapRent ? 'cheapRent' : res.fiveInOneBed ? 'fiveInOneBed' : null;
    r.recent = [...r.recent, { t, bet, win, x: Math.round(res.x * 100) / 100, feature }].slice(-SLOTS.keep);
    const funRec = this.fun?.record(p.id, { machine: 'hobbit-hole', bet, cost: bet, win: totalWin, t }) || null;

    let reality = null;
    let breakUntil = 0;
    if (s.spins % SLOTS.realityEvery === 0) reality = this.summary(s, p.bankroll);
    if (s.spins >= SLOTS.breakAfterSpins || t - s.startedAt >= SLOTS.breakAfterMs) {
      breakUntil = r.breakUntil = t + SLOTS.breakMs;
      reality = this.summary(s, p.bankroll);
      r.lastSummary = reality;
      r.session = null;
    }

    const eng = this.engagement?.recordSpin(p, {
      machine: 'hobbit-hole', bet, win: totalWin, x: res.x,
      grid: res.grid, finalGrid: res.finalGrid, feature, progressiveWin: jp, secretSymbol: secret, freeSpin: false,
    }) || null;

    this.accounts.save();
    this.save();

    return {
      bet,
      win,
      x: res.x,
      result: res,
      bankroll: p.bankroll,
      maxBet: maxBetFor(p.bankroll),
      session: this.summary(r.session, p.bankroll),
      reality,
      breakUntil,
      feature,
      bigWin: res.x >= 10,
      progressive: this.jackpot.view(),
      progressiveWin: jp,
      secretSymbol: secret,
      engagement: eng,
      tonight: funRec?.tonight || this.fun?.tonightView(p.id) || null,
    };
  }

  /** Daily free spin ($0 wager, pays from normal paytable at effectiveBet, does not touch progressive jackpot). */
  freeSpin(p, effectiveBet, { streak = 1 } = {}) {
    this.accounts.ensure(p);
    const t = this.now();
    const r = this.rec(p.id);
    const bet = Math.max(1, Number(effectiveBet) || 1);
    const res = this.forced() || runSpin(this.rng, M);
    const win = cents(res.x * bet);
    const s = this.session(r, t, p.bankroll);
    if (win > 0) this.accounts.change(p, win, 'slots', `Daily free spin (Day ${streak} · ${bet}) · The Hobbit Hole`, { save: false });
    s.lastAt = t;
    s.spins++;
    s.won = cents(s.won + win);
    if (win > s.biggest) {
      s.biggest = win;
      s.biggestX = Math.round(res.x * 100) / 100;
    }
    if (res.cheapRent) s.features.cheapRent++;
    if (res.fiveInOneBed) {
      s.features.fiveInOneBed++;
      if (res.fiveInOneBed.occupants === 5) s.features.fiveFull++;
    }
    r.life.spins++;
    r.life.won = cents(r.life.won + win);
    r.life.biggest = Math.max(r.life.biggest, win);
    const feature = res.cheapRent ? 'cheapRent' : res.fiveInOneBed ? 'fiveInOneBed' : null;
    r.recent = [...r.recent, { t, bet: 0, effectiveBet: bet, freeSpin: true, win, x: Math.round(res.x * 100) / 100, feature }].slice(-SLOTS.keep);
    const funRec = this.fun?.record(p.id, { machine: 'hobbit-hole', bet, cost: 0, win, t, freeSpin: true }) || null;
    const eng = this.engagement?.recordSpin(p, {
      machine: 'hobbit-hole', bet, win, x: res.x,
      grid: res.grid, finalGrid: res.finalGrid, feature, progressiveWin: null, secretSymbol: null, freeSpin: true,
    }) || null;
    this.accounts.save();
    this.save();
    return {
      bet,
      cost: 0,
      freeSpin: true,
      win,
      x: res.x,
      result: res,
      bankroll: p.bankroll,
      maxBet: maxBetFor(p.bankroll),
      session: this.summary(r.session, p.bankroll),
      reality: null,
      breakUntil: 0,
      feature,
      bigWin: res.x >= 10,
      progressive: this.jackpot.view(),
      progressiveWin: null,
      secretSymbol: null,
      engagement: eng,
      tonight: funRec?.tonight || this.fun?.tonightView(p.id) || null,
    };
  }

  mergeTxn(p, s) {
    const txns = p.txns;
    const cur = txns[txns.length - 1];
    const prev = txns[txns.length - 2];
    if (prev && prev.type === 'slots' && prev.session === `hh:${s.id}`) {
      prev.amount = cents(prev.amount + cur.amount);
      prev.balance = cur.balance;
      prev.t = cur.t;
      prev.spins = (prev.spins || 1) + 1;
      prev.note = `Hobbit Hole Slots: ${prev.spins} spins`;
      txns.pop();
    } else {
      cur.session = `hh:${s.id}`;
      cur.spins = 1;
      cur.note = 'Hobbit Hole Slots: 1 spin';
    }
  }

  end(p) {
    this.accounts.ensure(p);
    const r = this.rec(p.id);
    const sum = this.summary(r.session, p.bankroll);
    r.session = null;
    this.save();
    return { summary: sum, bankroll: p.bankroll };
  }

  forced() {
    if (this.forceX) return forcedBand(this.forceX, () => runSpin(this.rng, M), (res) => !!(res.cheapRent || res.fiveInOneBed));
    if (!this.force) return null;
    for (let i = 0; i < 200000; i++) {
      const res = runSpin(this.rng, M);
      if (this.force === 'cheapRent' && res.cheapRent) return res;
      if (this.force === 'fiveInOneBed' && res.fiveInOneBed) return res;
      if (this.force === 'fiveFull' && res.fiveInOneBed?.occupants === 5) return res;
    }
    return null;
  }
}
