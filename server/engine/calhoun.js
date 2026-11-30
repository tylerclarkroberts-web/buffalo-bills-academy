// Calhoun the Cowboy Cricket: the old-timer in the chair by the rail. Give him a cigarette and he reads YOUR hand.
// Pure and server-side. Every input comes from one player's own table view (engine/game.js viewFor), which only ever
// carries that player's hole cards, the public board, bets, stacks and seats; nobody else's cards and not the deck.
// The numbers are real: equity by Monte Carlo (or exact enumeration when that is small) against the live opponents
// holding random hands, outs by checking every unseen card, pot odds from the call price, and a rough EV per option.
import { computeEquity, madeHandName } from './equity.js';
import { bestHand, CATEGORY } from './evaluator.js';
import { RANKS, SUITS, rankOf, suitOf } from './cards.js';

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
  ['AA KK QQ AKs AKo', 'Premium', 'One of the best five starting hands there is.'],
  ['JJ TT AQs AQo AJs KQs', 'Strong', 'A hand that is ahead of most of what folks call with.'],
  ['99 88 77 ATs KJs QJs JTs AJo KQo KTs', 'Good', 'A solid hand that likes a little room to breathe.'],
  ['66 55 44 33 22 A9s A8s A7s A6s A5s A4s A3s A2s QTs T9s 98s 87s 76s 65s J9s ATo KJo QJo', 'Speculative', 'It wins big when it hits and quietly loses when it misses.'],
];
const TIER_OF = new Map(); TIERS.forEach(([keys], i) => keys.split(' ').forEach((k) => TIER_OF.set(k, i + 1)));
/** 1 premium .. 4 speculative, 5 everything else. */
export function preflopTier(hole) {
  const tier = TIER_OF.get(handKey(hole)) || 5;
  return { tier, name: tier <= 4 ? TIERS[tier - 1][1] : 'Weak', blurb: tier <= 4 ? TIERS[tier - 1][2] : 'Most of the time this hand is a donation.' };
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
  raise: ['Raise it. When you\'ve got the goods, you make \'em pay for the light.', 'Push some chips. A strong hand played timid is a cigar left in the box.', 'Bet it. Strong hands want a big pot, same as I want a fresh pack.'],
};
function pick(list, seed) { return list[Math.abs(seed) % list.length]; }

function seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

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
  const ev = {
    fold: 0,
    check: equity * pot,
    call: equity * (pot + toCall) - toCall,
    raiseTo: (to) => { const put = to - (legal.myBet || 0), inc = Math.max(0, to - legal.currentBet); return equity * (pot + put + inc) - put; },
  };
  const valueLine = Math.max(0.45, Math.min(0.68, 1.4 * share));
  const strong = equity >= valueLine;
  const drawy = !!outs && outs.count >= 8;

  // ---- choose ----
  let best; const notes = [];
  if (h.street === 'preflop') {
    const unopened = legal.currentBet <= bb; // only the blinds so far
    const limpers = view.seats.filter((s) => s && s.inHand && !s.folded && s.seat !== seat && s.bet === bb && s.seat !== h.bbSeat).length;
    const openTo = bb * 3 + bb * limpers;
    const facing = legal.currentBet; const priceBB = toCall / bb;
    if (toCall >= legal.stack && toCall > 0) best = equity >= need ? 'call' : 'fold'; // calling puts you all-in: pure math
    else if (unopened) {
      if (tier.tier <= 3 || (tier.tier === 4 && pos.late) || (tier.tier === 4 && pos.name === 'Small blind' && opponents === 1)) best = legal.canRaise ? 'raise' : legal.canCheck ? 'check' : 'call';
      else if (legal.canCheck) best = 'check';
      else if (tier.tier === 4 && priceBB <= 1 && /^(\w)\1$/.test(key)) best = 'call';
      else best = 'fold';
      if (best === 'raise') best = { type: 'raise', to: clampTo(openTo, legal) };
    } else {
      if (tier.tier === 1 && legal.canRaise) best = { type: 'raise', to: clampTo(facing * 3, legal) };
      else if (tier.tier === 2) best = equity >= need ? 'call' : 'fold';
      else if (tier.tier === 3) best = priceBB <= 4 && equity >= need ? 'call' : 'fold';
      else if (tier.tier === 4) best = priceBB <= 2.5 && toCall <= legal.stack * 0.1 ? 'call' : 'fold';
      else best = legal.canCheck ? 'check' : 'fold';
    }
  } else if (legal.canCheck) {
    if (strong && equity >= 0.5 && legal.canRaise) best = { type: 'raise', to: clampTo(legal.currentBet + pot * 0.66, legal) };
    else best = 'check';
  } else {
    if (strong && equity >= 0.5 && legal.canRaise) best = { type: 'raise', to: clampTo(legal.currentBet * 3, legal) };
    else if (equity >= need) best = 'call';
    else best = 'fold';
  }
  if (typeof best === 'string') best = { type: best };
  if (best.type === 'raise' && best.to >= stackAll * 0.8) best.to = stackAll; // most of your stack: just shove it

  // ---- every legal option, with its odds and the reason ----
  const options = [];
  const close = (a, b) => Math.abs(a - b) < 0.03;
  const label = (type, to) => (type === 'raise' ? `${legal.isBet ? 'Bet' : 'Raise to'} ${to}${to === stackAll ? ' (all-in)' : ''}` : type === 'call' ? `Call ${toCall}${toCall >= legal.stack ? ' (all-in)' : ''}` : type === 'check' ? 'Check' : 'Fold');
  if (!legal.canCheck) {
    options.push({ type: 'fold', ev: 0, why: equity < need ? `You need ${pct(need)}% to call and you have about ${pct(equity)}%. Folding costs nothing more.` : `Folding gives up a ${pct(equity)}% shot at a pot of ${pot}. You only need ${pct(need)}%.` });
    options.push({ type: 'call', amount: toCall, ev: round(ev.call), need: pct(need),
      why: `Pay ${toCall} to win ${pot}. That\'s ${toCall} of a ${pot + toCall} pot, so you need ${pct(need)}%. You have ${pct(equity)}%${close(equity, need) ? ', a coin\'s edge either way' : ''}.` });
  } else {
    options.push({ type: 'check', ev: round(ev.check), why: `Free. You keep your ${pct(equity)}% share of the ${pot} pot and see ${h.street === 'river' ? 'a showdown' : 'the next card'} for nothing.` });
  }
  if (legal.canRaise) {
    const to = best.type === 'raise' ? best.to : clampTo(legal.canCheck ? legal.currentBet + Math.max(bb * 2.5, pot * 0.66) : legal.currentBet * 3, legal);
    const inc = to - legal.currentBet;
    const callRight = equity * (2 * inc) - inc; // what the extra chips earn vs. calling, if exactly one player calls
    options.push({ type: 'raise', amount: to, ev: round(ev.raiseTo(to)),
      why: h.street === 'preflop'
        ? `${tier.name} hand (${key}) ${posPhrase(pos.name)}. ${tier.tier <= 2 ? 'Raising builds a pot you are favored in and thins the field.' : tier.tier <= 3 ? 'A raise takes the lead; fold to big pushback.' : pos.late ? 'From late position a raise can steal the blinds outright.' : 'Raising this from up front invites trouble from behind.'}`
        : equity >= 0.5 ? `If one player calls, the extra ${inc} wins about ${round(callRight)} more than just ${legal.canCheck ? 'checking' : 'calling'}: you\'re ahead more than half the time.`
          : drawy ? `A semi-bluff: they might fold now, and if called you still have ${outs.count} outs.`
            : `Against a caller you win only ${pct(equity)}%, so this only works if they fold.` });
  }
  const pre = h.street === 'preflop';
  const bestEv = options.find((x) => x.type === best.type)?.ev ?? 0;
  for (const o of options) {
    o.label = label(o.type, o.amount);
    o.best = o.type === best.type;
    // Preflop the money is in position and fold equity, which a one-street EV can't see, so no chip EVs there.
    if (pre) { o.ev = null; o.verdict = o.best ? 'best' : (o.type === 'call' && best.type === 'raise' && equity >= need) || (o.type === 'fold' && best.type === 'call' && close(equity, need)) ? 'close' : 'worse'; }
    else o.verdict = o.best ? 'best' : Math.abs(o.ev - bestEv) <= Math.max(bb, pot * 0.05) ? 'close' : 'worse';
  }
  if (me.allIn) { options.length = 0; best = { type: 'none' }; } // nothing left to decide: just the odds
  const bestOpt = options.find((o) => o.best) || (me.allIn ? { type: 'none', label: 'Sit back: you\'re all-in' } : options[0]);
  const marginal = options.some((o) => !o.best && o.verdict === 'close');

  // ---- the lesson, in his voice ----
  const lesson = [];
  if (h.street === 'preflop') {
    lesson.push(`${key} is a ${tier.name.toLowerCase()} hand. ${tier.blurb}`);
    lesson.push(`You're ${posPhrase(pos.name)}${pos.after ? ` with ${pos.after} still to act after you` : ', last to act'}. ${pos.late ? 'Late position is the cozy chair: after the flop you act last and see what everybody does first.' : pos.after >= 3 ? 'Up front you act blind to what\'s coming, so you play tighter.' : 'Fewer folks behind you means fewer surprises.'}`);
    lesson.push(`Against ${opponents} random hand${opponents === 1 ? '' : 's'} you win about ${pct(equity)}% (your fair share is ${pct(share)}%).`);
  } else {
    lesson.push(`You've got ${made.toLowerCase()}${draws.length ? ` with ${draws.map((d) => (/^[aeiou]/.test(d) ? 'an ' : 'a ') + d).join(' and ')}` : ''}. Against ${opponents} random hand${opponents === 1 ? '' : 's'} that wins about ${pct(equity)}% of the time (fair share: ${pct(share)}%).`);
    if (outs?.count) lesson.push(`${outs.kinds.length === 1 ? `${outs.count} out${outs.count === 1 ? '' : 's'} to ${/^[AEIOU]/.test(outs.kinds[0].name) ? 'an' : 'a'} ${outs.kinds[0].name.toLowerCase()}` : `${outs.count} outs: ${describeOuts(outs)}`}. Rule of ${outs.rule.times === 4 ? '4' : '2'}: ${outs.count} × ${outs.rule.times} ≈ ${outs.rule.approx}%. Exact: ${outs.riverPct}% ${board.length === 3 ? 'by the river' : 'on the river'}${board.length === 3 ? `, ${outs.nextPct}% on the turn alone` : ''}.`);
    else if (outs) lesson.push('No real outs to improve, so what you have now is what you\'re playing.');
  }
  if (toCall > 0) lesson.push(`The price: ${toCall} to win ${pot}. ${toCall} ÷ ${pot + toCall} = ${pct(need)}%. Call when you win more often than that.${outs?.count >= 4 && !strong && board.length === 3 && toCall < legal.stack ? ' Careful: the rule of 4 assumes you see both cards, and they can bet again on the turn.' : ''}`);
  else if (h.street !== 'preflop' && !strong) lesson.push(`Nobody's bet. ${maxCall(pot, equity) === Infinity ? '' : `If someone bets later, you can call up to about ${maxCall(pot, equity)} into this pot and still break even.`}`.trim());
  if (h.street !== 'preflop' && toCall > 0 && toCall >= pot - toCall) lesson.push('A bet bigger than the pot usually means a real hand. These odds are against random cards, so they flatter you here.');
  else if (opponents >= 2 && h.street !== 'preflop') lesson.push('Folks who stay in usually hold better than random cards, so shade these numbers down a hair.');
  const voice = {
    open: pick(OPEN, seed),
    lesson,
    close: me.allIn ? 'Nothing to do now but smoke slow and let the cards fall.' : pick(CLOSE[best.type] || CLOSE.check, seed >>> 3),
  };
  return {
    street: h.street, hand: h.number, yourTurn, hole, board,
    made, draws, key, tier: h.street === 'preflop' ? tier : null, position: pos,
    equity: { pct: pct(equity), win: pct(eq.win), tie: pct(eq.tie), opponents, trials: eq.trials, exact: eq.exact, share: pct(share) },
    outs: outs ? { count: outs.count, kinds: outs.kinds, nextPct: outs.nextPct, riverPct: outs.riverPct, rule: outs.rule } : null,
    price: { pot, toCall, needPct: pct(need) },
    maxCall: maxCall(pot, equity) === Infinity ? null : maxCall(pot, equity),
    best: { type: bestOpt.type, amount: bestOpt.amount ?? null, label: bestOpt.label },
    marginal, options, voice,
  };
}
