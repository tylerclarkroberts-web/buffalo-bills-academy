// Slots "fun layer" bookkeeping (display only). Records what each settled spin already paid, copied from the
// machine's own settlement, so the "Biggest hit tonight" banner and the session recap can never disagree with the
// ledger. Nothing here moves money: it only reads the amounts the machines pass in after they settle a spin.
import { cents } from '../accounts.js';
import { denverDay } from './engagement.js';

export const VISIT_IDLE_MS = 15 * 60e3; // same idle gap the machines use to start a new session
export const RECAP_MIN_SPINS = 10;
export const GAME_NAMES = { 'tootin-weenies': "Tootin' Weenies", 'hobbit-hole': 'The Hobbit Hole', 'kyle-lamanite': 'Kyle the Lamanite', 'kyle-the-lamanite': 'Kyle the Lamanite' };
const KEEP_SPINS = 1000;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export class SlotsFun {
  constructor({ store, now = () => Date.now() }) {
    this.store = store;
    this.now = now;
    this.doc = store.loadDoc('slots-fun', { players: {} });
    this.doc.players ||= {};
  }
  save() { this.store.saveDoc('slots-fun', this.doc); }
  forget(pid) { delete this.doc.players[pid]; this.save(); }
  rec(pid) {
    const r = (this.doc.players[pid] ||= { tonight: null, visit: null });
    return r;
  }

  /**
   * Called by each machine right after it settles a spin (paid or daily free).
   * bet: the bet the win is measured against; cost: what the player actually paid (0 for a daily free spin);
   * win: everything this spin credited (machine win + progressive + secret symbol).
   */
  record(pid, { machine, bet, cost, win, t = this.now(), freeSpin = false }) {
    const r = this.rec(pid);
    const day = denverDay(t);
    bet = Number(bet) || 0; cost = Number(cost) || 0; win = cents(Number(win) || 0);
    const x = bet > 0 ? round2(win / bet) : 0;

    // tonight: the player's own biggest hit (by multiple, then amount) on the current Denver day
    if (!r.tonight || r.tonight.day !== day) r.tonight = { day, best: null };
    let beaten = false;
    if (win > 0 && x > 0) {
      const b = r.tonight.best;
      if (!b || x > b.x || (x === b.x && win > b.amount)) {
        r.tonight.best = { x, amount: win, bet, machine, game: GAME_NAMES[machine] || machine, t };
        beaten = true;
      }
    }

    // visit: every spin since the player last saw a recap (or a 15-minute idle gap)
    let v = r.visit;
    if (!v || t - v.lastAt > VISIT_IDLE_MS) v = r.visit = { startedAt: t, lastAt: t, spins: [] };
    v.lastAt = t;
    v.spins.push({ t, machine, bet, cost, win, x, freeSpin: !!freeSpin });
    // Keep storage bounded without dropping anything from the recap: fold older spins into running totals.
    if (v.spins.length > KEEP_SPINS) {
      const old = this.sum(v.spins.splice(0, v.spins.length - KEEP_SPINS));
      v.earlier = this.merge(v.earlier, old);
    }
    this.save();
    return { tonight: this.tonightView(pid, beaten), beaten };
  }

  tonightView(pid, beaten = false) {
    const r = this.rec(pid);
    const day = denverDay(this.now());
    const best = r.tonight && r.tonight.day === day ? r.tonight.best : null;
    return { day, best: best ? { ...best } : null, beaten };
  }

  better(a, b) {
    if (!b) return a;
    if (!a || b.x > a.x || (b.x === a.x && b.amount > a.amount)) return b;
    return a;
  }

  sum(spins) {
    let wagered = 0, won = 0, best = null;
    const games = {};
    for (const s of spins) {
      wagered += s.cost; won += s.win;
      games[s.machine] = (games[s.machine] || 0) + 1;
      if (s.win > 0) best = this.better(best, { x: s.x, amount: s.win, bet: s.bet, machine: s.machine, game: GAME_NAMES[s.machine] || s.machine });
    }
    return { spins: spins.length, wagered, won, best, games };
  }

  merge(a, b) {
    if (!a) return { ...b, wagered: cents(b.wagered), won: cents(b.won) };
    const games = { ...a.games };
    for (const [k, n] of Object.entries(b.games)) games[k] = (games[k] || 0) + n;
    return { spins: a.spins + b.spins, wagered: cents(a.wagered + b.wagered), won: cents(a.won + b.won), best: this.better(a.best, b.best), games };
  }

  visitSummary(pid) {
    const v = this.rec(pid).visit;
    if (!v || (!v.spins.length && !v.earlier)) return null;
    const { spins, wagered, won, best, games } = this.merge(v.earlier, this.sum(v.spins));
    return {
      spins,
      wagered: cents(wagered),
      won: cents(won),
      net: cents(won - wagered),
      best,
      startedAt: v.startedAt,
      endedAt: v.lastAt,
      durationMs: Math.max(0, v.lastAt - v.startedAt),
      games,
    };
  }

  /** Read-only peek (does not close the visit). */
  peek(pid) {
    const s = this.visitSummary(pid);
    return { recap: s && s.spins >= RECAP_MIN_SPINS ? s : null, visit: s, tonight: this.tonightView(pid) };
  }

  /** The player left a machine: hand back the recap once, if the visit had 10+ spins, then start fresh. */
  takeRecap(pid) {
    const s = this.visitSummary(pid);
    const r = this.rec(pid);
    if (s && s.spins >= RECAP_MIN_SPINS) { r.visit = null; this.save(); return { recap: s, tonight: this.tonightView(pid) }; }
    return { recap: null, tonight: this.tonightView(pid) };
  }
}

/** Dev-only QA hook: keep drawing with the real RNG until a spin lands in the requested win band (never in production). */
export function forcedBand(spec, draw, isFeature) {
  if (!spec) return null;
  const m = /^(small|nice|big|huge|mega|none|zero|[\d.]+(?:-[\d.]+)?)$/.exec(String(spec));
  if (!m) return null;
  const bands = { none: [0, 0], zero: [0, 0], small: [0.01, 4.99], nice: [5, 9.99], big: [10, 24.99], huge: [25, 49.99], mega: [50, Infinity] };
  let [lo, hi] = bands[spec] || String(spec).split('-').map(Number);
  if (hi === undefined) hi = lo;
  // 25x+ wins on The Hobbit Hole only ever come from its features, so the top bands may land on a feature spin.
  const allowFeature = lo >= 25;
  for (let i = 0; i < 400000; i++) {
    const res = draw();
    if (!allowFeature && isFeature(res)) continue;
    if (res.x >= lo && res.x <= hi) return res;
  }
  return null;
}
