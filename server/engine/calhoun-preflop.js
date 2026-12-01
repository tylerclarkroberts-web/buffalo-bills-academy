// Calhoun's preflop plan from the solved charts (./preflop-charts.js): which chart covers this spot, what it says
// for your hand, and the ranges the other players hold there (so the simulations in ./calhoun-ranges.js deal them
// the same hands the chart says they play). Pure; reads only the viewer's own table view and the public log.
import {
  PUSH_FOLD_MAX_BB, chartSeat, rfi, lpNode, responderSeat, nodeChoice, nodeRange, pushRange, callRange, classIx, topPct, rangeShare,
} from './preflop-charts.js';

const pct1 = (x) => Math.round(x * 100);

/** Dealt seats left of the button, the preflop acting order, and each seat's chart seat. */
export function tableOrder(view) {
  const h = view.hand; const n = view.seats.length;
  const dealt = new Set(view.seats.filter((s) => s && s.inHand).map((s) => s.seat));
  const order = []; for (let k = 1; k <= n; k++) { const i = (h.buttonSeat + k) % n; if (dealt.has(i)) order.push(i); }
  const N = order.length;
  const pre = N === 2 ? [order[1], order[0]] : [...order.slice(2), ...order.slice(0, 2)];
  const seatOf = (i) => chartSeat({ d: N - 1 - order.indexOf(i), blind: i === h.bbSeat ? 'BB' : i === h.sbSeat ? 'SB' : null, n: N });
  return { order, pre, N, seatOf };
}

/** Every raise this hand, in order, from the public log (falls back to the bets in front of people). */
export function raisesOf(view, bb) {
  const h = view.hand;
  const acts = (view.log || []).filter((e) => e.hand === h.number && e.ev?.k === 'act');
  if (acts.length || !view.seats.some((x) => x && (x.bet || 0) > bb)) {
    const out = []; let cur = bb;
    for (const e of acts) if ((e.ev.to || 0) > cur) { out.push({ seat: e.ev.seat, to: e.ev.to, allIn: !!e.ev.allIn }); cur = e.ev.to; }
    return out;
  }
  return view.seats.filter((x) => x && (x.bet || 0) > bb).sort((a, b) => a.bet - b.bet).map((x) => ({ seat: x.seat, to: x.bet, allIn: !!x.allIn }));
}

/**
 * The plan, or null when no chart covers the spot (then the Monte Carlo rules decide). Fields:
 *   kind    'push' | 'call-shove' | 'open' | 'iso' | 'vs-open' | 'vs-3bet' | 'vs-4bet' | 'vs-5bet'
 *   src     'nash' | 'chart' | 'fullRing'
 *   action  'shove' | 'raise' | 'call' | 'check' | 'fold';  to: chips for a raise
 *   w       the hands the chart plays here (class weights), rangePct its share, inRange, hand = your "top N%"
 *   freq    { fold, call, raise } how often the chart takes each with YOUR hand (mixed spots are close calls)
 *   roles   who did what (opener / three-bettor seat numbers) for the opponents' ranges
 */
export function preflopPlan({ view, seat, me, legal, bb, effBB, stackAll, after, hole }) {
  const h = view.hand; if (!h || h.street !== 'preflop' || me.allIn) return null;
  const { pre, seatOf } = tableOrder(view);
  const cls = classIx(hole[0], hole[1]); const hero = seatOf(seat);
  const R = raisesOf(view, bb);
  const live = view.seats.filter((x) => x && x.inHand && !x.folded);
  const limpers = live.filter((x) => x.seat !== seat && x.seat !== h.bbSeat && (x.bet || 0) === bb).length;
  const totalOf = (x) => (x.bet || 0) + (x.stack || 0);
  const base = { cls, hand: topPct(cls), seat: hero.seat };
  const done = (p) => ({ ...base, ...p, rangePct: Math.max(1, pct1(rangeShare(p.w))), inRange: p.w[cls] >= 0.5 });
  const shoveIfBig = (to) => (to >= stackAll * 0.4 ? { action: 'shove', to: stackAll } : { action: 'raise', to });
  const fromNode = (node, scaleTo) => { // node choice -> action
    const ch = nodeChoice(node, cls);
    const freq = { fold: node.strat[ch.acts.indexOf('fold')]?.[cls] || 0, call: 0, raise: 0 };
    ch.acts.forEach((k, a) => { if (k === 'call') freq.call += node.strat[a][cls]; if (k === 'raise' || k === 'allin') freq.raise += node.strat[a][cls]; });
    let act;
    if (ch.action === 'allin') act = { action: 'shove', to: stackAll };
    else if (ch.action === 'raise') act = shoveIfBig(Math.round(scaleTo(ch.size)));
    else if (ch.action === 'call') act = { action: 'call' };
    else act = { action: legal.canCheck ? 'check' : 'fold' };
    return { ...act, freq, share: ch.share };
  };

  // ---- nobody has raised ----
  if (!R.length) {
    if (effBB <= PUSH_FOLD_MAX_BB) {
      if (limpers || after < 1) return null;
      const w = pushRange(after, effBB); const inR = w[cls] >= 0.5;
      return done({ kind: 'push', src: 'nash', w, k: after, S: Math.round(effBB * 10) / 10, action: inR ? 'shove' : legal.canCheck ? 'check' : 'fold', to: inR ? stackAll : null, freq: { fold: inR ? 0 : 1, raise: inR ? 1 : 0, call: 0 } });
    }
    if (hero.lp === 'BB') {
      if (!limpers) return null;
      const node = lpNode('BB', [['BTN', 'r']]); const w = nodeRange(node, ['raise', 'allin']); const inR = w[cls] >= 0.5;
      return done({ kind: 'iso', src: 'chart', w, action: inR ? 'raise' : 'check', to: inR ? Math.round(bb * (3 + limpers)) : null, freq: { raise: w[cls], fold: 0, call: 1 - w[cls] } });
    }
    const r = rfi(hero); const inR = r.w[cls] >= 0.5;
    const to = Math.round(bb * (r.size + limpers));
    return done({ kind: 'open', src: r.src, w: r.w, action: inR ? 'raise' : legal.canCheck ? 'check' : 'fold', to: inR ? to : null, freq: { raise: r.w[cls], fold: 1 - r.w[cls], call: 0 }, ...(inR ? shoveIfBig(to) : {}) });
  }

  // ---- facing one raise ----
  if (R.length === 1 && R[0].seat !== seat) {
    const op = view.seats[R[0].seat]; const oSeat = seatOf(R[0].seat);
    const callers = live.filter((x) => x.seat !== seat && x.seat !== R[0].seat && (x.bet || 0) === R[0].to).length;
    const S = Math.min(totalOf(op), stackAll) / bb;
    if (R[0].allIn && S <= PUSH_FOLD_MAX_BB) {
      if (callers) return null;
      const behind = pre.slice(pre.indexOf(R[0].seat) + 1); const kp = behind.length, j = behind.indexOf(seat);
      if (j < 0) return null;
      const w = callRange(kp, j, S); const inR = w[cls] >= 0.5;
      return done({ kind: 'call-shove', src: 'nash', w, k: kp, S: Math.round(S * 10) / 10, opener: oSeat.seat, shover: pushRange(kp, S), action: inR ? 'call' : 'fold', freq: { call: inR ? 1 : 0, fold: inR ? 0 : 1, raise: 0 }, roles: { opener: R[0].seat } });
    }
    if (effBB <= PUSH_FOLD_MAX_BB || R[0].allIn) return null;
    const resp = responderSeat(hero.lp, oSeat.lp); const node = lpNode(resp, [[oSeat.lp, 'r']]); if (!node) return null;
    const rootOpen = lpNode(oSeat.lp, [])?.sizes[1] || 2.5;
    if (R[0].to > bb * (rootOpen * 2 + 1)) return null; // a much bigger open than the chart's: no chart for that
    const a = fromNode(node, (size) => (size / rootOpen) * R[0].to + callers * R[0].to);
    return done({ kind: 'vs-open', src: 'chart', w: nodeRange(node, ['call', 'raise', 'allin']), opener: oSeat.seat, ...a, roles: { opener: R[0].seat, node: resp } });
  }

  // ---- you opened and got 3-bet ----
  if (R.length === 2 && R[0].seat === seat && R[1].seat !== seat && effBB > PUSH_FOLD_MAX_BB && !R[1].allIn) {
    const tb = responderSeat(seatOf(R[1].seat).lp, hero.lp);
    const node = lpNode(hero.lp, [[hero.lp, 'r'], [tb, 'r']]); if (!node) return null;
    const threeBB = node.to_call_bb + (lpNode(hero.lp, [])?.sizes[1] || 2.5);
    const a = fromNode(node, (size) => (size / threeBB) * R[1].to);
    return done({ kind: 'vs-3bet', src: 'chart', w: nodeRange(node, ['call', 'raise', 'allin']), opener: seatOf(R[1].seat).seat, ...a, roles: { opener: seat, three: R[1].seat } });
  }
  // ---- you 3-bet and got 4-bet ----
  if (R.length === 3 && R[1].seat === seat && R[0].seat === R[2].seat && effBB > PUSH_FOLD_MAX_BB) {
    const o = seatOf(R[0].seat).lp; const me3 = responderSeat(hero.lp, o);
    const node = lpNode(me3, [[o, 'r'], [me3, 'r'], [o, R[2].allIn ? 'a' : 'r']]); if (!node) return null;
    const a = fromNode(node, () => stackAll); // facing a 4-bet the tree only folds, calls or shoves
    return done({ kind: 'vs-4bet', src: 'chart', w: nodeRange(node, ['call', 'raise', 'allin']), opener: seatOf(R[0].seat).seat, ...a, roles: { opener: R[0].seat, three: seat } });
  }
  // ---- you 4-bet and they shoved ----
  if (R.length === 4 && R[0].seat === seat && R[2].seat === seat && R[1].seat === R[3].seat && R[3].allIn && effBB > PUSH_FOLD_MAX_BB) {
    const tb = responderSeat(seatOf(R[1].seat).lp, hero.lp);
    const node = lpNode(hero.lp, [[hero.lp, 'r'], [tb, 'r'], [hero.lp, 'r'], [tb, 'a']]); if (!node) return null;
    const a = fromNode(node, () => stackAll);
    return done({ kind: 'vs-5bet', src: 'chart', w: nodeRange(node, ['call', 'allin']), opener: seatOf(R[1].seat).seat, ...a, roles: { opener: seat, three: R[1].seat } });
  }
  return null;
}

/**
 * The range a chart gives another player in this spot, or null (then the price-based width decides):
 *   facing your short shove: their Nash calling range; facing your open or 3-bet: the solver's continuing range;
 *   already in: a short shover's Nash shoving range, an opener's opening range.
 */
export function chartRangeFor({ view, plan, seat, x, deciding, heroLine, bb, stackAll, after }) {
  const h = view.hand; if (!h || h.street !== 'preflop') return null;
  const { pre, seatOf } = tableOrder(view);
  const totalOf = (y) => (y.bet || 0) + (y.stack || 0);
  const heroAt = pre.indexOf(seat), xAt = pre.indexOf(x.seat);
  if (!deciding) {
    if (plan?.kind === 'call-shove' && x.seat === plan.roles.opener) return plan.shover;
    const R = raisesOf(view, bb); const opened = R.length && R[0].seat === x.seat && !R.slice(1).some((r) => r.seat === x.seat);
    if (opened && R.length === 1 && !R[0].allIn) { const r = rfi(seatOf(x.seat)); return r ? r.w : null; }
    return null;
  }
  if (!plan) return null;
  if (plan.kind === 'push' && heroLine === 'shove') {
    if (xAt < heroAt) return new Float64Array(169); // still to act before you: the chart assumes they folded to you
    const behind = pre.slice(heroAt + 1); const j = behind.indexOf(x.seat); if (j < 0) return null;
    return callRange(after, j, Math.min(stackAll, totalOf(x)) / bb);
  }
  if ((plan.kind === 'open' || plan.kind === 'iso') && heroLine === 'raise') {
    if (xAt < heroAt && plan.kind === 'open') return new Float64Array(169);
    const me = seatOf(seat).lp; const resp = responderSeat(seatOf(x.seat).lp, me); const node = lpNode(resp, [[me, 'r']]);
    return node ? nodeRange(node, ['call', 'raise', 'allin']) : null;
  }
  if (plan.kind === 'vs-open' && heroLine === 'raise' && x.seat === plan.roles.opener) {
    const node = lpNode(seatOf(x.seat).lp, [[seatOf(x.seat).lp, 'r'], [plan.roles.node, 'r']]);
    return node ? nodeRange(node, ['call', 'raise', 'allin']) : null;
  }
  return null;
}
