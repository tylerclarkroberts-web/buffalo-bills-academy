// Auto-spin only repeats the machine's normal spin. The server alone decides and settles each result.
export const SPIN_COUNTS = [10, 25, 50, 100, Infinity];
export const AUTO_INTERVAL_MS = 1500;
export const AUTO_PAUSE_MS = 400;
export const AUTO = Symbol('auto spin');

const cents = (n) => Math.round(n * 100) / 100;

// Shared by both machines so a manual spin followed by auto-spin also waits.
let lastRequestAt = -Infinity;
export function markSlotRequest(now = Date.now()) { lastRequestAt = now; }
export function lastSlotRequest() { return lastRequestAt; }

export function defaultAutoSettings(balance = 0, bet = 1) {
  return {
    count: 10,
    bonus: true,
    bigWin: true,
    bigWinX: 10,
    balance: false,
    minBalance: Math.max(0, Math.floor(Number(balance) - bet * 10)),
    loss: false,
    maxLoss: Math.max(1, bet * 10),
  };
}

export function validateAutoSettings(s) {
  if (!SPIN_COUNTS.includes(s.count)) return 'Choose a number of spins.';
  if (s.bigWin && ![10, 25, 50].includes(Number(s.bigWinX))) return 'Choose a big-win amount.';
  if (s.balance && (s.minBalance === '' || !Number.isFinite(Number(s.minBalance)) || Number(s.minBalance) < 0)) return 'Enter a balance limit of $0 or more.';
  if (s.loss && (s.maxLoss === '' || !Number.isFinite(Number(s.maxLoss)) || Number(s.maxLoss) <= 0)) return 'Enter a loss limit above $0.';
  return '';
}

export function isBonus(r) {
  const x = r?.result || {};
  return !!(r?.feature || r?.progressiveWin || r?.secretSymbol || x.cheapRent || x.fiveInOneBed || x.toot || x.stash || x.free || x.freeSpins);
}

function limits(s, st) {
  if (s.balance && st.balance < Number(s.minBalance)) return 'balance';
  if (s.loss && -st.net >= Number(s.maxLoss)) return 'loss';
  return null;
}

export function beforeSpin(s, st, bet) {
  if (st.played >= s.count) return 'count';
  const hit = limits(s, st);
  if (hit) return hit;
  if (st.balance < bet || !st.maxBet || bet > st.maxBet) return 'funds';
  return null;
}

export function afterSpin(s, st, r) {
  if (r.breakUntil) return 'break';
  if (r.reality) return 'reality';
  if (s.bonus && isBonus(r)) return 'bonus';
  const win = Number(r.win || 0) + Number(r.progressiveWin?.amount || 0) + Number(r.secretSymbol?.prize || 0);
  if (s.bigWin && win >= Number(s.bigWinX) * Number(r.bet)) return 'bigWin';
  const hit = limits(s, st);
  if (hit) return hit;
  if (st.played >= s.count) return 'count';
  return null;
}

const idle = () => ({ active: false, inFlight: false, played: 0, count: 0, remaining: 0, net: 0, reason: null });

export class AutoSpin {
  constructor({ spin, onChange = () => {}, available = () => true, now = () => Date.now() }) {
    this.spin = spin;
    this.onChange = onChange;
    this.available = available;
    this.now = now;
    this.state = idle();
    this.run = null;
    this.wake = null;
  }

  get locked() { return !!this.run; }

  emit(patch = {}) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  wait(ms) {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); this.wake = null; resolve(); };
      const timer = setTimeout(done, ms);
      this.wake = done;
    });
  }

  stop(reason = 'stopped') {
    const run = this.run;
    if (!run || run.stopped) return;
    run.stopped = true;
    this.emit({ active: false, reason });
    if (this.wake) this.wake();
  }

  async start(settings, { balance, maxBet, bet }) {
    if (this.run) return false;
    const invalid = validateAutoSettings(settings);
    if (invalid) throw new Error(invalid);
    const s = { ...settings };
    const run = { stopped: false, bet };
    this.run = run;
    const st = { played: 0, balance: Number(balance), maxBet: Number(maxBet), net: 0 };
    this.state = { active: true, inFlight: false, played: 0, count: s.count, remaining: s.count, net: 0, reason: null };
    this.emit();
    let reason = null;
    try {
      while (!run.stopped) {
        reason = beforeSpin(s, st, bet);
        if (reason) break;
        // Wait for the full interval, checking again in case a timer fires early.
        while (!run.stopped) {
          const left = lastSlotRequest() + Math.max(AUTO_INTERVAL_MS, Number(st.minGapMs || 0) + 300) - this.now();
          if (left <= 0) break;
          await this.wait(left);
        }
        if (run.stopped) break;
        if (!this.available()) { reason = 'left'; break; }
        this.emit({ inFlight: true });
        markSlotRequest(this.now());
        let r;
        try {
          r = await this.spin({ [AUTO]: true, bet, cancelled: () => run.stopped });
        } catch (e) {
          reason = 'error';
          this.emit({ error: e?.message || 'Spin failed' });
          break;
        }
        this.emit({ inFlight: false });
        if (!r) { reason = run.stopped ? null : 'error'; break; }
        if (r.error) { reason = 'error'; this.emit({ error: r.error }); break; }

        const win = Number(r.win || 0) + Number(r.progressiveWin?.amount || 0) + Number(r.secretSymbol?.prize || 0);
        if (!Number.isFinite(r.bankroll) || !Number.isFinite(r.bet) || !Number.isFinite(win)) { reason = 'error'; break; }
        st.played += 1;
        st.net = cents(st.net + win - r.bet);
        st.balance = r.bankroll;
        st.maxBet = r.maxBet;
        this.emit({ played: st.played, remaining: s.count === Infinity ? Infinity : Math.max(0, s.count - st.played), net: st.net });

        reason = afterSpin(s, st, r);
        if (reason || run.stopped) break;
        const next = beforeSpin(s, st, bet);
        if (next) { reason = next; break; }
        await this.wait(AUTO_PAUSE_MS);
      }
    } finally {
      this.run = null;
      this.emit({ active: false, inFlight: false, reason: run.stopped ? this.state.reason : reason });
    }
    return true;
  }
}
