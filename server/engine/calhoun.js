// Calhoun the Cowboy Cricket: the old-timer in the chair by the rail. Give him a cigarette and he reads YOUR hand.
// Pure and server-side. Every input comes from one player's own table view (engine/game.js viewFor), which only ever
// carries that player's hole cards, the public board, bets, stacks and seats; nobody else's cards and not the deck.
// The numbers are real: equity by Monte Carlo (or exact enumeration when that is small) against the live opponents
// holding random hands, outs by checking every unseen card, pot odds from the call price, and a rough EV per option.
// Preflop he follows solved charts wherever one covers the spot (./calhoun-preflop.js, ./preflop-charts.js): Nash
// push/fold up to 15 big blinds, solver opening / 3-bet / calling ranges deeper. Postflop is Monte Carlo plus rules.
import { computeEquity, madeHandName } from './equity.js';
import { bestHand, CATEGORY } from './evaluator.js';
import { RANKS, SUITS, rankOf, suitOf } from './cards.js';
import { simulateLine, callWidth, raiserWidth } from './calhoun-ranges.js';
import { preflopPlan, chartRangeFor } from './calhoun-preflop.js';
import { PUSH_FOLD_MAX_BB, SOURCES, classIx, topPct } from './preflop-charts.js';

export const ADVICE_TRIALS = 10000; // ~±1% at 95%; about 20 ms even nine-handed
const CARD = /^[2-9TJQKA][shdc]$/;
const FULL = []; for (const s of SUITS) for (const r of RANKS) FULL.push(r + s);
const RANK_WORD = { 2: 'Deuce', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const pct = (x) => Math.round(x * 100);
const round = (x) => Math.round(x);

/** "AKs", "QJo", "77": the shorthand players use for a starting hand. */
export function handKey(hole) {
  const [a, b] = [...hole].sort((x, y) => rankOf(y) - rankOf(x));
  if (rankOf(a) === rankOf(b)) return a[0] + b[0];
  return a[0] + b[0] + (suitOf(a) === suitOf(b) ? 's' : 'o');
}

const TIERS = [
  [0.03, 'Premium', 'One of the best five starting hands there is.'],
  [0.08, 'Strong', 'A hand that is ahead of most of what folks call with.'],
  [0.2, 'Good', 'A solid hand that likes a little room to breathe.'],
  [0.5, 'Speculative', 'It wins big when it hits and quietly loses when it misses.'],
];
/**
 * 1 premium .. 4 speculative, 5 everything else, by where the hand ranks among all starting hands (all-in equity
 * against one random hand, from the same offline solve as the push/fold charts): top 3%, 8%, 20%, 50%.
 */
export function preflopTier(hole) {
  const top = topPct(classIx(hole[0], hole[1])) / 100;
  const i = TIERS.findIndex(([cut]) => top <= cut + 1e-9);
  const tier = i < 0 ? 5 : i + 1;
  return { tier, name: tier <= 4 ? TIERS[tier - 1][1] : 'Weak', blurb: tier <= 4 ? TIERS[tier - 1][2] : 'Most of the time this hand is a donation.', top: Math.round(top * 100) };
}

function partialCat(cards) { // category of fewer than five cards (pairs, trips, quads only)
  const counts = new Map(); for (const c of cards) counts.set(rankOf(c), (counts.get(rankOf(c)) || 0) + 1);
  const n = [...counts.values()].sort((a, b) => b - a);
  if (n[0] === 4) return CATEGORY.QUADS; if (n[0] === 3) return n[1] >= 2 ? CATEGORY.FULL_HOUSE : CATEGORY.TRIPS;
  if (n[0] === 2) return n[1] === 2 ? CATEGORY.TWO_PAIR : CATEGORY.PAIR; return CATEGORY.HIGH_CARD;
}
const catOf = (cards) => (cards.length >= 5 ? bestHand(cards).category : partialCat(cards));
const OUT_NAME = { [CATEGORY.PAIR]: 'Top pair', [CATEGORY.TWO_PAIR]: 'Two pair', [CATEGORY.TRIPS]: 'Three of a kind', [CATEGORY.STRAIGHT]: 'Straight', [CATEGORY.FLUSH]: 'Flush', [CATEGORY.FULL_HOUSE]: 'Full house', [CATEGORY.QUADS]: 'Four of a kind', [CATEGORY.STRAIGHT_FLUSH]: 'Straight flush' };

/**
 * Outs: unseen cards (not in your hand, not on the board) that lift YOUR hand to a better category on the next card,
 * where your hole cards do the lifting. A card that only pairs the board (everyone shares it) is not an out, and
 * pairing a hole card only counts when it makes top pair or better. Flop and turn only.
 */
export function countOuts(hole, board) {
  if (board.length < 3 || board.length > 4) return null;
  const seen = new Set([...hole, ...board]);
  const now = catOf([...hole, ...board]);
  const holeRanks = new Set(hole.map(rankOf));
  const topBoard = Math.max(...board.map(rankOf));
  const kinds = new Map(); const cards = [];
  for (const c of FULL) {
    if (seen.has(c)) continue;
    const after = catOf([...hole, ...board, c]);
    if (after <= now) continue;
    const boardAfter = catOf([...board, c]);
    if (after <= boardAfter) continue; // the board would play: no help to you in particular
    const r = rankOf(c);
    if (after === CATEGORY.PAIR && !(holeRanks.has(r) && r > topBoard)) continue;
    if ((after === CATEGORY.TWO_PAIR || after === CATEGORY.TRIPS) && !holeRanks.has(r)) continue;
    cards.push(c); kinds.set(after, (kinds.get(after) || 0) + 1);
  }
  const unseen = 52 - seen.size, n = cards.length;
  const next = n / unseen;
  const byRiver = board.length === 3 ? 1 - ((unseen - n) * (unseen - n - 1)) / (unseen * (unseen - 1)) : next;
  return {
    count: n, cards, unseen,
    kinds: [...kinds.entries()].sort((a, b) => b[0] - a[0]).map(([cat, k]) => ({ name: OUT_NAME[cat], n: k })),
    nextPct: pct(next), riverPct: pct(byRiver),
    rule: board.length === 3 ? { times: 4, approx: Math.min(100, n * 4) } : { times: 2, approx: Math.min(100, n * 2) },
  };
}

/** Pot odds: the share of the final pot your call is. That is the equity you need to break even. */
export function potOdds(pot, toCall) {
  if (!(toCall > 0)) return 0;
  return toCall / (pot + toCall);
}
/** The biggest bet into `pot` you could call with `equity` and still break even (Infinity at 50% or more). */
export function maxCall(pot, equity) {
  if (equity >= 0.5) return Infinity;
  return Math.max(0, Math.floor((equity * pot) / (1 - 2 * equity)));
}

/** Seat order for the hand: the seats dealt in, clockwise from the one after the button. */
function positionOf(view, mySeat) {
  const h = view.hand; const dealt = view.seats.filter((s) => s && s.inHand).map((s) => s.seat);
  const n = view.seats.length; const order = [];
  for (let k = 1; k <= n; k++) { const i = (h.buttonSeat + k) % n; if (dealt.includes(i)) order.push(i); }
  const at = order.indexOf(mySeat), N = order.length;
  let name;
  if (mySeat === h.buttonSeat) name = N === 2 ? 'Button (small blind)' : 'Button';
  else if (mySeat === h.sbSeat) name = 'Small blind';
  else if (mySeat === h.bbSeat) name = 'Big blind';
  else if (at === N - 2) name = 'Cutoff';
  else name = at <= 2 + Math.floor((N - 4) / 3) ? 'Early' : 'Middle';
  const late = mySeat === h.buttonSeat || at === N - 2;
  // still to act after you this street, among players not folded and not all-in
  const live = order.filter((i) => { const s = view.seats[i]; return s && !s.folded && !s.allIn; });
  let after;
  if (h.street === 'preflop') { const pre = [...order.slice(2), ...order.slice(0, 2)]; const L = N === 2 ? [order[1], order[0]] : pre; after = L.slice(L.indexOf(mySeat) + 1).filter((i) => live.includes(i)).length; }
  else after = order.slice(at + 1).filter((i) => live.includes(i)).length;
  return { name, late, after, players: N };
}

const posPhrase = (name) => (/^Button/.test(name) ? 'on the button' : /blind|Cutoff/.test(name) ? `in the ${name.toLowerCase()}` : `in ${name.toLowerCase()} position`);
const clampTo = (x, legal) => Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, Math.round(x)));

function describeOuts(o) {
  if (!o || !o.count) return null;
  const parts = o.kinds.map((k) => `${k.n} for ${k.name.toLowerCase()}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}

/** Draw names from the outs: a flush draw (8+ flush outs), open-ended (6+ straight outs) or gutshot straight draw. */
export function drawsOf(outs) {
  if (!outs) return [];
  const n = (name) => outs.kinds.find((k) => k.name === name)?.n || 0;
  const out = [];
  if (n('Flush') >= 8 || n('Straight flush') && n('Flush') >= 6) out.push('flush draw');
  if (n('Straight') >= 6) out.push('open-ended straight draw'); else if (n('Straight') >= 3) out.push('gutshot straight draw');
  return out;
}

// ---------- the voice ----------
const OPEN = [
  '*strikes the match on his boot* Alright, let me take a drag on this and look at what you got.',
  '*long, slow pull* Mm. That\'s the good stuff. Now. Your cards.',
  '*lights up, squints through the smoke* Lean in, partner. Here\'s the lay of it.',
  '*savors it, eyes closed* Tobacco tells the truth slow. So do cards. Let\'s read \'em.',
  '*cups the flame against the wind* Thank you kindly. Sit a spell and learn something.',
];
const CLOSE = {
  fold: ['Fold it and smoke the next one slower. Patience is a cheap cigarette that lasts all night.', 'Let it go. Good players fold more than they smoke, and I smoke a lot.', 'Toss it. No shame in it. Shame is lighting the wrong end.'],
  check: ['Check it. Free cards are like free smokes: you never turn one down.', 'Tap the table and see what comes. No sense paying for air.', 'Check. Let the next card breathe, like a good first drag.'],
  call: ['Call. The price is right, and a fair price is the whole game.', 'Put the chips in and keep your face as calm as a slow exhale.', 'Call it. Math says so, and math don\'t blow smoke.'],
  shove: ['All of it in the middle. Short stacks don\'t wait for aces; they wait for a good enough hand, and this is it.', 'Shove. With a stack this short, sittin\' still is the slow way to lose it all.', 'Push it all in. A short stack that waits gets blinded out like a match in the rain.'],
  raise: ['Raise it. When you\'ve got the goods, you make \'em pay for the light.', 'Push some chips. A strong hand played timid is a cigar left in the box.', 'Bet it. Strong hands want a big pot, same as I want a fresh pack.'],
};
function pick(list, seed) { return list[Math.abs(seed) % list.length]; }

function seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

const SEAT_WORD = { UTG: 'under the gun', 'UTG+1': 'UTG+1', 'UTG+2': 'UTG+2', LJ: 'lojack', HJ: 'hijack', CO: 'cutoff', BTN: 'button', SB: 'small blind', BB: 'big blind' };
const where = (inR, hand, range) => (inR ? (hand <= range * 0.6 ? 'well inside it' : 'inside it') : hand >= range * 1.5 ? 'nowhere close' : 'just outside it');
/** One plain line: which chart, what it plays from here, and where your hand sits in it. */
function chartSays(plan, key, pos) {
  if (!plan) return null;
  const P = plan; const sits = `${key} sits in the top ${P.hand}% of hands, ${where(P.inRange, P.hand, P.rangePct)}.`;
  const mix = (k) => Math.round((P.share?.[k] || 0) * 100);
  const word = { raise: P.kind === 'vs-open' ? '3-bet' : P.kind === 'vs-3bet' ? '4-bet' : 'raise', shove: 'shove', call: 'call', fold: 'fold', check: 'check' }[P.action];
  const mixed = Math.max(P.freq.fold, P.freq.call, P.freq.raise) < 0.75 ? ' (a mixed spot: it varies)' : '';
  switch (P.kind) {
    case 'push': return `The math-solved chart says shove the top ${P.rangePct}% from here with ${P.k} player${P.k === 1 ? '' : 's'} behind you. ${sits}`;
    case 'call-shove': return `Against a shove from the ${SEAT_WORD[P.opener]}, the math-solved chart calls with the top ${P.rangePct}%. ${sits}`;
    case 'open': return `The ${P.src === 'fullRing' ? 'full-ring ' : ''}solver chart opens about ${P.rangePct}% of hands ${posPhrase(pos.name)}. ${sits}`;
    case 'iso': return `With limpers in, the solver chart raises about ${P.rangePct}% from the big blind. ${sits}`;
    case 'vs-open': return `Against a ${SEAT_WORD[P.opener]} open, the solver chart 3-bets ${mix('raise') + mix('allin')}% and calls ${mix('call')}%. With ${key} (top ${P.hand}%) it says ${word}${mixed}.`;
    case 'vs-3bet': return `Facing a 3-bet from the ${SEAT_WORD[P.opener]}, the solver chart 4-bets ${mix('raise') + mix('allin')}% and calls ${mix('call')}% of its opens. With ${key} it says ${word}${mixed}.`;
    default: return `Facing that much heat from the ${SEAT_WORD[P.opener]}, the solver chart only goes on with ${mix('call') + mix('allin') + mix('raise')}% of its hands. With ${key} it says ${word}${mixed}.`;
  }
}

/**
 * Advice for the viewing player from their own table view, or null when they have no live hand.
 * `opts.trials` and `opts.seed` are for tests. The returned object holds no card except the player's own and the board.
 */
export function holdemAdvice(view, opts = {}) {
  const h = view?.hand; if (!h || h.street === 'showdown') return null;
  const seat = view.me?.seat; if (!Number.isInteger(seat)) return null;
  const me = view.seats?.[seat]; if (!me || !me.inHand || me.folded) return null;
  const hole = (me.cards || []).filter((c) => CARD.test(c)).slice(0, 2); if (hole.length !== 2) return null;
  const board = (h.board || []).filter((c) => CARD.test(c)).slice(0, 5);
  const opponents = view.seats.filter((s) => s && s.seat !== seat && s.inHand && !s.folded).length;
  const bb = view.settings?.bigBlind || 2;
  const yourTurn = !!view.legal;
  const legal = view.legal || (() => { // not your turn yet: what you would face if nobody else acts
    const toCall = Math.max(0, Math.min(h.currentBet - (me.bet || 0), me.stack));
    const maxTo = (me.bet || 0) + me.stack; const fullMin = h.currentBet + (h.minRaise || bb); const canRaise = maxTo > h.currentBet && !me.allIn;
    return { canCheck: toCall === 0, toCall, canRaise, isBet: h.currentBet === 0, minRaiseTo: canRaise ? Math.min(fullMin, maxTo) : null, maxRaiseTo: canRaise ? maxTo : null, stack: me.stack, currentBet: h.currentBet, myBet: me.bet || 0 };
  })();
  const seed = opts.seed ?? seedOf(`${view.code}:${h.number}:${h.street}:${board.join('')}:${hole.join('')}`);
  const eq = computeEquity({ hole, board, opponents, trials: opts.trials ?? ADVICE_TRIALS, seed });
  const equity = eq.equity;
  const pot = h.pot; const toCall = legal.toCall || 0;
  const need = potOdds(pot, toCall);
  const share = 1 / (opponents + 1);
  const made = madeHandName(hole, board);
  const outs = h.street === 'flop' || h.street === 'turn' ? countOuts(hole, board) : null;
  const draws = drawsOf(outs);
  const pos = positionOf(view, seat);
  const tier = preflopTier(hole);
  const key = handKey(hole);
  const stackAll = (legal.myBet || 0) + legal.stack; // the most you can have in front of you this street
  const pre = h.street === 'preflop';
  const sb = view.settings?.smallBlind || Math.max(1, Math.floor(bb / 2));
  const others = view.seats.filter((x) => x && x.seat !== seat && x.inHand && !x.folded);
  const totalOf = (x) => (x.bet || 0) + (x.stack || 0);
  // effective stack: what you could actually win or lose, in big blinds (the biggest other stack caps it)
  const effBB = Math.min(stackAll, Math.max(0, ...others.map(totalOf))) / bb;
  const shortStack = pre && effBB <= PUSH_FOLD_MAX_BB; // push-or-fold territory
  // under ~3 big blinds folding isn't free: the blinds come around and eat what's left (about two hands' worth of
  // the blinds you'll pay before the next real chance), so folding is scored as that loss, not as zero
  const blindOut = (() => { const sbv = view.settings?.smallBlind || Math.max(1, Math.floor(bb / 2)); return effBB <= 3 ? ((sbv + bb) / Math.max(2, view.seats.filter((x) => x && x.inHand).length)) * 2 : 0; })();
  const trials = Math.max(800, Math.round((opts.trials ?? ADVICE_TRIALS) * 0.6));
  // the solved chart for this spot, if one covers it (null postflop and in spots the charts don't reach)
  const plan = pre ? preflopPlan({ view, seat, me, legal, bb, effBB, stackAll, after: pos.after, hole }) : null;

  // ---- what the other players do: who's in already, who folds, who calls (./calhoun-ranges.js) ----
  /** Width of hands a player who is already in at this price holds: a raiser is narrow, the big blind is anything. */
  const heldWidth = (x) => {
    if (!pre) return (x.bet || 0) > 0 ? 0.4 : 1; // postflop: somebody who bet usually has a piece of it
    if ((x.bet || 0) > bb) return raiserWidth(legal.currentBet / bb);
    if (x.seat === h.bbSeat || x.seat === h.sbSeat) return 1;
    return (x.bet || 0) >= bb ? 0.45 : 1; // a limper
  };
  /** Opponents for a line where you end up with `to` in front of you this street. */
  const oppsFor = (to, heroAdd, heroLine) => {
    const deciding = others.filter((x) => !x.allIn && Math.min(to, totalOf(x)) - (x.bet || 0) > 0).length;
    // where a chart covers it, a player holds the chart's range (same charts Calhoun follows himself)
    const chartW = (x, dec) => chartRangeFor({ view, plan, seat, x, deciding: dec, heroLine, bb, stackAll, after: pos.after });
    return others.map((x) => {
      if (x.allIn) return { forced: true, width: heldWidth(x), w: chartW(x, false), add: 0 };
      const cost = Math.min(to, totalOf(x)) - (x.bet || 0);
      if (cost <= 0) return { forced: true, width: heldWidth(x), w: chartW(x, false), add: 0 };
      const w = chartW(x, true);
      if (w) return { forced: false, width: 1, w, add: cost };
      let width;
      if (!pre) width = 0.4; // stays in with a pair or better
      else if (to <= bb && !(x.bet > 0)) width = 0.3; // nobody raised: folks behind limp in with about a third of hands
      else width = callWidth(cost, pot + heroAdd) ** (1 + 0.1 * Math.max(0, deciding - 1)); // more players to act: each one tighter
      // somebody else already raised: the folks behind only come along with good hands, whatever the price
      if (pre && legal.currentBet > bb && cost > bb) width = Math.min(width, 0.12);
      return { forced: false, width, add: cost };
    });
  };
  const line = (to, heroAdd, k, heroLine = 'call') => simulateLine({ hole, board, pot, heroAdd, opps: oppsFor(to, heroAdd, heroLine), trials, seed: (seed + k * 7919) >>> 0 });
  const raiseLine = (to) => (to === stackAll && plan?.kind === 'push' ? 'shove' : 'raise');
  const toCallBet = (legal.myBet || 0) + toCall;
  const sims = {};
  if (legal.canCheck) sims.check = line(legal.currentBet, 0, 1);
  else sims.call = line(toCallBet, toCall, 2);
  const shoveTo = legal.canRaise ? legal.maxRaiseTo : null;
  if (shoveTo) sims.shove = line(shoveTo, shoveTo - (legal.myBet || 0), 3, raiseLine(shoveTo));
  const eqCall = (sims.call || sims.check).eqCalled; // your share against the players likely to stay in
  const grows = !!sims.call && sims.call.callers >= 1.5 && sims.call.potCalled > pot + toCall + bb * 0.5; // folks behind add chips
  const callNeed = grows ? sims.call.needCalled : need;
  const fieldCall = (sims.call || sims.check).callers;

  const ev = {
    fold: 0,
    check: sims.check ? sims.check.ev : equity * pot,
    call: sims.call ? sims.call.ev : 0,
  };
  const valueLine = Math.max(0.45, Math.min(0.68, 1.4 * share));
  const strong = equity >= valueLine || eqCall >= 0.6;
  const drawy = !!outs && outs.count >= 8;

  // ---- choose ----
  let best; let raiseSim = null;
  const evOfRaise = (to) => { if (to === shoveTo && sims.shove) return sims.shove; return line(to, to - (legal.myBet || 0), 4, raiseLine(to)); };
  if (plan && !me.allIn) {
    // the solved chart decides
    const a = plan.action;
    if ((a === 'shove' || a === 'raise') && legal.canRaise) best = { type: 'raise', to: a === 'shove' ? shoveTo : clampTo(plan.to, legal) };
    else if (a === 'shove' || a === 'raise' || a === 'call') best = legal.canCheck ? 'check' : 'call';
    else best = legal.canCheck ? 'check' : 'fold';
  } else if (shortStack && !me.allIn) {
    // push or fold: shove, call or fold, whichever is worth the most. Shoving beats limping/calling when it's close:
    // it can win the pot right now, and you never face a decision after the flop with almost nothing behind.
    const cands = [{ type: legal.canCheck ? 'check' : 'fold', ev: legal.canCheck ? ev.check : 0 }];
    if (!legal.canCheck) cands.push({ type: 'call', ev: ev.call });
    if (sims.shove) cands.push({ type: 'raise', to: shoveTo, ev: sims.shove.ev + (effBB <= 12 ? bb * 0.25 : 0) });
    // under ~3 big blinds, folding isn't free: the blinds come around and eat what's left, so lean in
    if (!legal.canCheck) cands[0].ev -= blindOut;
    cands.sort((x, y) => y.ev - x.ev);
    best = cands[0].type === 'raise' ? { type: 'raise', to: shoveTo } : { type: cands[0].type };
  } else if (pre) {
    const unopened = legal.currentBet <= bb; // only the blinds so far
    const limpers = view.seats.filter((x) => x && x.inHand && !x.folded && x.seat !== seat && x.bet === bb && x.seat !== h.bbSeat).length;
    const openTo = bb * 3 + bb * limpers;
    const facing = legal.currentBet; const priceBB = toCall / bb;
    if (toCall >= legal.stack && toCall > 0) best = ev.call > 0 ? 'call' : 'fold'; // calling puts you all-in: against the hands that shove
    else if (unopened) {
      if (tier.tier <= 3 || (tier.tier === 4 && pos.late) || (tier.tier === 4 && pos.name === 'Small blind' && opponents === 1)) best = legal.canRaise ? 'raise' : legal.canCheck ? 'check' : 'call';
      else if (legal.canCheck) best = 'check';
      else if (tier.tier === 4 && priceBB <= 1 && /^(\w)\1$/.test(key)) best = 'call';
      else best = 'fold';
      if (best === 'raise') best = { type: 'raise', to: clampTo(openTo, legal) };
    } else {
      if (tier.tier === 1 && legal.canRaise) best = { type: 'raise', to: clampTo(facing * 3, legal) };
      else if (tier.tier === 2) best = eqCall >= callNeed ? 'call' : 'fold';
      else if (tier.tier === 3) best = priceBB <= 4 && eqCall >= callNeed ? 'call' : 'fold';
      else if (tier.tier === 4) best = priceBB <= 2.5 && toCall <= legal.stack * 0.1 ? 'call' : 'fold';
      else best = legal.canCheck ? 'check' : 'fold';
    }
  } else if (legal.canCheck) {
    if (strong && equity >= 0.5 && legal.canRaise) best = { type: 'raise', to: clampTo(legal.currentBet + pot * 0.66, legal) };
    else best = 'check';
  } else {
    if (strong && eqCall >= 0.5 && legal.canRaise) best = { type: 'raise', to: clampTo(legal.currentBet * 3, legal) };
    else if (ev.call > 0) best = 'call';
    else best = 'fold';
  }
  if (typeof best === 'string') best = { type: best };
  if (best.type === 'raise' && best.to >= stackAll * 0.8) best.to = stackAll; // most of your stack: just shove it

  // ---- every legal option, with its odds and the reason ----
  const options = [];
  const close = (a, b) => Math.abs(a - b) < 0.03;
  const allInTag = (to) => (to === stackAll ? ' (all-in)' : '');
  const label = (type, to) => (type === 'raise' ? `${legal.isBet ? 'Bet' : 'Raise to'} ${to}${allInTag(to)}` : type === 'call' ? `Call ${toCall}${toCall >= legal.stack ? ' (all-in)' : ''}` : type === 'check' ? 'Check' : 'Fold');
  const players = (n) => { const r = Math.round(n * 10) / 10; return `${r} player${r === 1 ? '' : 's'}`; };
  const blindsCost = sb + bb;
  if (!legal.canCheck) {
    options.push({ type: 'fold', ev: blindOut ? -round(blindOut) : 0,
      why: shortStack && effBB <= 4 ? `Saves ${toCall} now, but the blinds cost ${blindsCost} every orbit and you've only got ${stackAll}. You'd come back even shorter.`
        : eqCall < callNeed ? `Calling needs ${pct(callNeed)}% and you'd win about ${pct(eqCall)}% against who stays in. Folding costs nothing more.`
          : `Folding gives up a ${pct(eqCall)}% shot at this pot. You only need ${pct(callNeed)}%.` });
    options.push({ type: 'call', amount: toCall, ev: round(ev.call), need: pct(need),
      why: grows
        ? `Pay ${toCall} into a pot that grows to about ${round(sims.call.potCalled)} with the ${players(fieldCall)} likely to come along: you need ${pct(sims.call.needCalled)}% and win ${pct(eqCall)}%.`
        : `Pay ${toCall} to win ${pot}: you need ${pct(need)}%. Against the ${players(fieldCall)} likely to see it with you, you win ${pct(eqCall)}%${close(eqCall, need) ? ', a coin\'s edge either way' : ''}.` });
  } else {
    options.push({ type: 'check', ev: round(ev.check), why: `Free. You keep your ${pct(eqCall)}% share of the ${pot} pot and see ${h.street === 'river' ? 'a showdown' : 'the next card'} for nothing.` });
  }
  if (legal.canRaise) {
    const to = best.type === 'raise' ? best.to : shortStack ? shoveTo : clampTo(legal.canCheck ? legal.currentBet + Math.max(bb * 2.5, pot * 0.66) : legal.currentBet * 3, legal);
    raiseSim = evOfRaise(to);
    const r = raiseSim;
    const fe = `${pct(r.foldAll)}% of the time everybody folds and the ${pot} is yours`;
    const called = r.callers ? `called (about ${players(r.callers)}), you win ${pct(r.eqCalled)}% against the hands that call` : 'nobody calls';
    const always = r.foldAll < 0.02 && r.callers; // nobody folds: say what the called pot pays instead
    options.push({ type: 'raise', amount: to, ev: round(r.ev), fold: pct(r.foldAll), eqCalled: pct(r.eqCalled),
      why: always ? `Somebody always calls. Against the hands that do (about ${players(r.callers)}) you win ${pct(r.eqCalled)}% of a pot of ${round(r.potCalled)}; you need ${pct(r.needCalled)}%.`
        : pre && shortStack ? `${fe}. When ${called}.`
        : pre ? `${fe}. When ${called}. ${tier.tier <= 2 ? 'Strong enough to build the pot.' : pos.late ? 'From late position that steal is worth a lot.' : tier.tier <= 3 ? 'Fold to big pushback.' : 'From up front, folks behind wake up with better.'}`
          : `${fe}. When ${called}${drawy && r.eqCalled < 0.5 ? `, and you still have ${outs.count} outs` : ''}.` });
  }
  const bestEv = options.find((x) => x.type === best.type)?.ev ?? 0;
  for (const o of options) {
    o.label = label(o.type, o.amount);
    o.best = o.type === best.type;
    // Deep preflop the money is in position and later streets, which a one-street EV can't see, so no chip EVs
    // there. Short-stacked it's all in now, so the chip values are the real thing.
    if (pre && !shortStack && plan) { // the chart's own mix: an action it takes a quarter of the time or more is close
      o.ev = null;
      const f = o.type === 'raise' ? plan.freq.raise : o.type === 'call' ? plan.freq.call : o.type === 'check' && plan.kind === 'iso' ? plan.freq.call : plan.freq.fold;
      o.verdict = o.best ? 'best' : f >= 0.25 ? 'close' : 'worse';
    } else if (pre && !shortStack) { o.ev = null; o.verdict = o.best ? 'best' : (o.type === 'call' && best.type === 'raise' && eqCall >= callNeed) || (o.type === 'fold' && best.type === 'call' && close(eqCall, callNeed)) ? 'close' : 'worse'; }
    else if (plan) { // push/fold chart: never call a pick "worse" than one the simulation rates about as high
      const tol = Math.max(bb * 0.25, pot * 0.05);
      o.verdict = o.best ? 'best' : o.ev >= bestEv - tol ? 'close' : 'worse';
    } else {
      const v = o.ev, b = bestEv; // fold already carries the blind-out cost
      o.verdict = o.best ? 'best' : Math.abs(v - b) <= (shortStack ? Math.max(bb * 0.25, pot * 0.05) : Math.max(bb * 0.5, pot * 0.05)) ? 'close' : 'worse';
    }
  }
  if (me.allIn) { options.length = 0; best = { type: 'none' }; } // nothing left to decide: just the odds
  const bestOpt = options.find((o) => o.best) || (me.allIn ? { type: 'none', label: 'Sit back: you\'re all-in' } : options[0]);
  const marginal = options.some((o) => !o.best && o.verdict === 'close');
  const shove = best.type === 'raise' && best.to === stackAll;
  // the headline win %: against the players likely to be in for the move he picks
  const headline = best.type === 'raise' && raiseSim ? raiseSim.eqCalled : eqCall;
  const headField = best.type === 'raise' && raiseSim ? raiseSim.callers : fieldCall;

  // ---- the lesson, in his voice ----
  const lesson = [];
  const bbWord = (x) => `${Math.round(x * 10) / 10} big blind${Math.round(x * 10) / 10 === 1 ? '' : 's'}`;
  const said = chartSays(plan, key, pos);
  if (shortStack && !me.allIn) {
    lesson.push(said ? `You've got ${bbWord(effBB)}: push-or-fold. ${said}` : `${key} is a ${tier.name.toLowerCase()} hand, and you've got ${bbWord(effBB)}. Under about 15 that's push-or-fold: you shove or you let it go, no small raises.`);
    if (effBB <= 3) lesson.push(`With ${bbWord(effBB)} you can't wait for aces. The blinds come around every ${pos.players} hands and cost ${blindsCost}, so almost any decent hand goes in now.`);
    if (raiseSim) lesson.push(raiseSim.foldAll < 0.02
      ? `Shove and somebody calls, and that's fine: the pot grows to about ${round(raiseSim.potCalled)}, so you only need ${pct(raiseSim.needCalled)}% and you win ${pct(raiseSim.eqCalled)}% against the hands that call.`
      : `Shove and about ${pct(raiseSim.foldAll)}% of the time they all fold. When someone calls (about ${players(raiseSim.callers)}), you win ${pct(raiseSim.eqCalled)}% against the hands that call.`);
    if (toCall > 0 && best.type === 'raise' && !plan) lesson.push(`Just calling is ${round(ev.call) >= round(raiseSim?.ev ?? -Infinity) ? 'about as good' : 'worse'}: same chips at risk${toCall < legal.stack ? ', a little left behind to lose later' : ''}, and nobody ever folds to a call.`);
  } else if (pre) {
    lesson.push(said || `${key} is a ${tier.name.toLowerCase()} hand. ${tier.blurb}`);
    lesson.push(`You're ${posPhrase(pos.name)}${pos.after ? ` with ${pos.after} still to act after you` : ', last to act'}. ${pos.late ? 'Late position is the cozy chair: after the flop you act last and see what everybody does first.' : pos.after >= 3 ? 'Up front you act blind to what\'s coming, so you play tighter.' : 'Fewer folks behind you means fewer surprises.'}`);
    lesson.push(`Not everybody stays in. Against the ${players(headField)} likely to play this pot with you, you win about ${pct(headline)}%. (Against all ${opponents} as random hands it'd be ${pct(equity)}%.)`);
  } else {
    lesson.push(`You've got ${made.toLowerCase()}${draws.length ? ` with ${draws.map((d) => (/^[aeiou]/.test(d) ? 'an ' : 'a ') + d).join(' and ')}` : ''}. Against the ${players(headField)} likely to stay in, that wins about ${pct(headline)}% (against ${opponents} random hand${opponents === 1 ? '' : 's'}: ${pct(equity)}%).`);
    if (outs?.count) lesson.push(`${outs.kinds.length === 1 ? `${outs.count} out${outs.count === 1 ? '' : 's'} to ${/^[AEIOU]/.test(outs.kinds[0].name) ? 'an' : 'a'} ${outs.kinds[0].name.toLowerCase()}` : `${outs.count} outs: ${describeOuts(outs)}`}. Rule of ${outs.rule.times === 4 ? '4' : '2'}: ${outs.count} × ${outs.rule.times} ≈ ${outs.rule.approx}%. Exact: ${outs.riverPct}% ${board.length === 3 ? 'by the river' : 'on the river'}${board.length === 3 ? `, ${outs.nextPct}% on the turn alone` : ''}.`);
    else if (outs) lesson.push('No real outs to improve, so what you have now is what you\'re playing.');
  }
  if (toCall > 0 && !shortStack) lesson.push(`The price: ${toCall} to win ${pot}. ${toCall} ÷ ${pot + toCall} = ${pct(need)}%. Call when you win more often than that.${outs?.count >= 4 && !strong && board.length === 3 && toCall < legal.stack ? ' Careful: the rule of 4 assumes you see both cards, and they can bet again on the turn.' : ''}`);
  else if (!pre && toCall === 0 && !strong) lesson.push(`Nobody's bet. ${maxCall(pot, equity) === Infinity ? '' : `If someone bets later, you can call up to about ${maxCall(pot, equity)} into this pot and still break even.`}`.trim());
  if (!pre && toCall > 0 && toCall >= pot - toCall) lesson.push('A bet bigger than the pot usually means a real hand. Shade these numbers down: a bettor this big is rarely bluffing.');
  const voice = {
    open: pick(OPEN, seed),
    lesson: lesson.filter(Boolean),
    close: me.allIn ? 'Nothing to do now but smoke slow and let the cards fall.' : pick(CLOSE[shove ? 'shove' : best.type] || CLOSE.check, seed >>> 3),
  };
  return {
    street: h.street, hand: h.number, yourTurn, hole, board,
    made, draws, key, tier: pre ? tier : null, position: pos,
    chart: plan ? { src: plan.src, kind: plan.kind, seat: plan.seat, rangePct: plan.rangePct, hand: plan.hand, inRange: plan.inRange, cite: SOURCES[plan.src] } : null,
    stack: { bb: Math.round(effBB * 10) / 10, pushFold: shortStack },
    equity: { pct: pct(headline), random: pct(equity), field: Math.round(headField * 10) / 10, win: pct(eq.win), tie: pct(eq.tie), opponents, trials: eq.trials, exact: eq.exact, share: pct(share) },
    outs: outs ? { count: outs.count, kinds: outs.kinds, nextPct: outs.nextPct, riverPct: outs.riverPct, rule: outs.rule } : null,
    // needPct: plain pot odds; lineNeedPct: what the picked move needs to break even once you count who comes along
    price: { pot, toCall, needPct: pct(need), lineNeedPct: pct(best.type === 'raise' && raiseSim?.callers ? raiseSim.needCalled : best.type === 'call' ? callNeed : need) },
    maxCall: maxCall(pot, equity) === Infinity ? null : maxCall(pot, equity),
    best: { type: bestOpt.type, amount: bestOpt.amount ?? null, label: bestOpt.label },
    marginal, options, voice,
  };
}
