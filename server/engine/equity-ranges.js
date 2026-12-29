// Public-action opponent range inference for Hold'em equity.
// Pure JS (browser-safe, zero node: imports). Uses ONLY public table information:
// hero's seat, public board, big blind, active/folded status, and public action log.
// Never reads opponent hole cards or deck order.
import { RANKS, SUITS } from './cards.js';
import { CLASSES, CLASS_INDEX } from './hand-classes.js';

// Share of all 1,326 starting combos ranking strictly above each of the 169 classes
// (ordered by all-in equity vs one random hand, matching server/engine/charts/pushfold.json).
export const STRENGTH_PCT = new Float64Array([
  0,0.0317,0.0452,0.0392,0.0573,0.0422,0.0664,0.0543,0.086,0.083,0.1161,0.098,0.1508,0.1131,0.175,0.1448,0.2202,0.1478,0.2081,0.1719,0.2519,0.187,0.276,0.2353,0.3183,
  0.0045,0.0754,0.1041,0.095,0.1252,0.1011,0.1599,0.1418,0.1991,0.184,0.264,0.2323,0.3092,0.2609,0.3333,0.2851,0.368,0.3273,0.3952,0.3454,0.4374,0.3771,0.4676,
  0.009,0.1388,0.19,0.1689,0.2383,0.2172,0.2911,0.273,0.359,0.3303,0.4103,0.356,0.4465,0.3891,0.4811,0.4072,0.5143,0.4555,0.5354,0.4902,0.5837,
  0.0136,0.2293,0.3002,0.2881,0.3801,0.3424,0.4284,0.4042,0.4962,0.4646,0.5566,0.4932,0.5928,0.5264,0.6169,0.5324,0.644,0.5777,0.6772,
  0.0181,0.3484,0.4193,0.3922,0.5053,0.4615,0.5656,0.5294,0.6259,0.5807,0.6863,0.6018,0.7014,0.638,0.7376,0.6621,0.7617,
  0.0226,0.4585,0.5445,0.5234,0.6078,0.5747,0.6682,0.635,0.7285,0.6953,0.7888,0.7195,0.81,0.7466,0.8462,
  0.0271,0.5535,0.6531,0.6048,0.7104,0.6652,0.7738,0.7255,0.8371,0.7858,0.8944,0.8069,0.9035,
  0.0347,0.641,0.7496,0.6983,0.7979,0.7587,0.8582,0.819,0.9155,0.8673,0.9548,
  0.0784,0.7225,0.822,0.7828,0.8793,0.8341,0.9336,0.8914,0.9729,
  0.1342,0.7707,0.8703,0.8311,0.9246,0.8884,0.9638,
  0.2474,0.8552,0.9457,0.9125,0.9819,
  0.3514,0.9427,0.991,
  0.4766
]);

// 52x52 lookup from (cardInt1, cardInt2) -> 169-class index (cardInt = rank*4 + suit)
const PAIR_CLASS = new Int16Array(52 * 52).fill(-1);
for (let a = 0; a < 52; a++) {
  const ra = a >> 2, sa = a & 3;
  for (let b = 0; b < 52; b++) {
    if (a === b) continue;
    const rb = b >> 2, sb = b & 3;
    const hi = ra >= rb ? ra : rb;
    const lo = ra >= rb ? rb : ra;
    const key = ra === rb ? RANKS[hi] + RANKS[lo] : RANKS[hi] + RANKS[lo] + (sa === sb ? 's' : 'o');
    PAIR_CLASS[a * 52 + b] = CLASS_INDEX.get(key);
  }
}

export function cardPairClassIx(c1, c2) {
  return PAIR_CLASS[c1 * 52 + c2];
}

// Straight high-rank lookup for 13-bit rank mask (shared by postflop draw & made-hand detector)
const STRAIGHT_HI = new Int8Array(8192).fill(-1);
for (let m = 0; m < 8192; m++) {
  const w = (m << 1) | ((m >> 12) & 1);
  for (let h = 13; h >= 4; h--) {
    if (((w >> (h - 4)) & 31) === 31) { STRAIGHT_HI[m] = h - 1; break; }
  }
}

/** Build a smooth 169-class preflop weight array centered around top `width` of hands. */
export function preflopWeights({ width = 1, floor = 0.04, capTop = 0, capFactor = 1 } = {}) {
  const w = new Array(169);
  if (width >= 0.995 && capTop <= 0) {
    w.fill(1);
    return w;
  }
  const slope = Math.max(0.025, width * 0.18);
  for (let i = 0; i < 169; i++) {
    const pct = STRENGTH_PCT[i];
    // Slightly boost suited connectors and small pairs for realistic human calling/raising ranges
    const c = CLASSES[i];
    const playability = c.pair ? -0.02 : (c.suited && c.hi - c.lo <= 2 && c.lo >= 3 ? -0.035 : 0);
    const effPct = Math.max(0, pct + playability);
    let val = floor + (1 - floor) / (1 + Math.exp((effPct - width) / slope));
    if (capTop > 0 && pct < capTop) {
      val *= capFactor;
    }
    w[i] = Math.max(0.001, Math.min(1, Number(val.toFixed(4))));
  }
  return w;
}

/**
 * Determine a seat's rough preflop position relative to the button and active seats.
 * Returns 'hu_btn' | 'btn' | 'co' | 'sb' | 'bb' | 'mp' | 'ep'.
 */
function seatPosition(seat, hand, dealtSeats) {
  if (dealtSeats.length <= 2) return seat === hand.buttonSeat ? 'hu_btn' : 'bb';
  if (seat === hand.bbSeat) return 'bb';
  if (seat === hand.sbSeat) return 'sb';
  if (seat === hand.buttonSeat) return 'btn';
  const btnIdx = dealtSeats.indexOf(hand.buttonSeat);
  const myIdx = dealtSeats.indexOf(seat);
  if (btnIdx < 0 || myIdx < 0) return 'mp';
  const n = dealtSeats.length;
  // Steps clockwise before the button: 1 = CO, 2 = HJ/MP, >=3 = EP
  const beforeBtn = (btnIdx - myIdx + n) % n;
  if (beforeBtn === 1) return 'co';
  if (beforeBtn === 2) return 'mp';
  return 'ep';
}

/**
 * Infer public-action-based opponent ranges from a player's table view.
 * Reads ONLY public state (seats without .cards, hand metadata, settings.bigBlind, and public log events).
 * Never inspects opponent hole cards or deck state.
 */
export function inferOpponentRanges(view) {
  if (!view?.hand || !Array.isArray(view.seats)) return { ranges: null, rangeKey: '', ranged: false };
  const mySeat = view.me?.seat;
  const hand = view.hand;
  const handNum = hand.number;
  const bb = Math.max(1, Number(view.settings?.bigBlind) || 1);

  const liveOppSeats = [];
  const dealtSeats = [];
  for (const s of view.seats) {
    if (!s) continue;
    if (s.inHand) dealtSeats.push(s.seat);
    if (s.seat !== mySeat && s.inHand && !s.folded) liveOppSeats.push(s.seat);
  }
  if (!liveOppSeats.length) return { ranges: null, rangeKey: '', ranged: false };

  // Filter log strictly to public deal/act events in THIS hand
  const log = Array.isArray(view.log) ? view.log : [];
  const stats = new Map();
  for (const seat of liveOppSeats) {
    stats.set(seat, {
      seat,
      pos: seatPosition(seat, hand, dealtSeats),
      preRaises: 0,
      preRaiseOrder: 0, // 1 = open, 2 = 3-bet, 3+ = 4-bet+
      preMaxToBB: 0,
      preCalledRaise: false,
      preLimped: false,
      preAllIn: false,
      preAllInBB: 0,
      preVoluntary: false,
      postStreetsBet: 0,
      postStreetsCalled: 0,
      postRaised: false,
      postAllIn: false,
      postMaxBetRatio: 0,
      _betStreets: new Set(),
      _callStreets: new Set(),
    });
  }

  let street = 'preflop';
  let preflopRaiseCount = 0;
  let sawAnyVoluntary = false;

  for (const entry of log) {
    if (!entry || entry.hand !== handNum || !entry.ev) continue;
    const ev = entry.ev;
    if (ev.k === 'deal' && ev.street) {
      street = ev.street;
      continue;
    }
    if (ev.k !== 'act') continue;
    const a = ev.a;
    if (a === 'post' || a === 'fold') continue;

    const amt = Math.max(0, Number(ev.amt) || 0);
    const to = Math.max(0, Number(ev.to) || 0);
    const potAfter = Math.max(1, Number(ev.pot) || bb);
    const potBefore = Math.max(1, potAfter - amt);
    const isRaiseOrBet = a === 'raise' || a === 'bet' || (a === 'allin' && amt > 0 && to > bb);
    const st = stats.get(ev.seat);

    if (street === 'preflop') {
      if (isRaiseOrBet) {
        preflopRaiseCount++;
        if (st) {
          st.preVoluntary = true;
          st.preRaises++;
          st.preRaiseOrder = Math.max(st.preRaiseOrder, preflopRaiseCount);
          st.preMaxToBB = Math.max(st.preMaxToBB, to / bb);
          if (a === 'allin' || ev.allIn) {
            st.preAllIn = true;
            st.preAllInBB = Math.max(st.preAllInBB, to / bb);
          }
          sawAnyVoluntary = true;
        }
      } else if (a === 'call' || (a === 'allin' && amt > 0)) {
        if (st) {
          st.preVoluntary = true;
          if (preflopRaiseCount > 0) st.preCalledRaise = true;
          else st.preLimped = true;
          st.preMaxToBB = Math.max(st.preMaxToBB, to / bb);
          if (a === 'allin' || ev.allIn) {
            st.preAllIn = true;
            st.preAllInBB = Math.max(st.preAllInBB, to / bb);
          }
          sawAnyVoluntary = true;
        }
      }
    } else {
      // Postflop streets: flop, turn, river
      if (!st) continue;
      const betRatio = amt / potBefore;
      if (a === 'raise') {
        st.postRaised = true;
        st._betStreets.add(street);
        st.postMaxBetRatio = Math.max(st.postMaxBetRatio, betRatio);
        if (ev.allIn) st.postAllIn = true;
        sawAnyVoluntary = true;
      } else if (a === 'bet' || (a === 'allin' && amt > 0)) {
        st._betStreets.add(street);
        st.postMaxBetRatio = Math.max(st.postMaxBetRatio, betRatio);
        if (a === 'allin' || ev.allIn) st.postAllIn = true;
        sawAnyVoluntary = true;
      } else if (a === 'call') {
        st._callStreets.add(street);
        st.postMaxBetRatio = Math.max(st.postMaxBetRatio, betRatio);
        if (ev.allIn) st.postAllIn = true;
        sawAnyVoluntary = true;
      }
    }
  }

  if (!sawAnyVoluntary) {
    return { ranges: null, rangeKey: '', ranged: false };
  }

  const ranges = [];
  const keyParts = [];
  let anyRanged = false;

  for (const seat of liveOppSeats) {
    const st = stats.get(seat);
    st.postStreetsBet = st._betStreets.size;
    st.postStreetsCalled = st._callStreets.size;

    // 1. Preflop width & capping
    let preSpec = null;
    if (st.preVoluntary) {
      let width = 1.0;
      let floor = 0.04;
      let capTop = 0;
      let capFactor = 1;

      if (st.preAllIn && st.preAllInBB > 0 && st.preAllInBB <= 15) {
        // Short-stack shove: widens as stack gets shorter
        width = Math.max(0.14, Math.min(0.60, 0.72 - 0.038 * st.preAllInBB));
        floor = 0.03;
      } else if (st.preRaiseOrder >= 3 || (st.preAllIn && st.preAllInBB > 25)) {
        // 4-bet+ or deep preflop all-in
        width = 0.055;
        floor = 0.002;
      } else if (st.preRaiseOrder === 2) {
        // 3-bet
        width = st.pos === 'hu_btn' || st.pos === 'btn' || st.pos === 'sb' ? 0.12 : 0.09;
        floor = 0.004;
      } else if (st.preRaiseOrder === 1) {
        // Open raise
        const baseByPos = { hu_btn: 0.48, btn: 0.36, sb: 0.34, co: 0.27, mp: 0.21, ep: 0.16, bb: 0.24 };
        width = baseByPos[st.pos] ?? 0.24;
        // Larger open raises (> 3.5 BB) tighten slightly
        if (st.preMaxToBB > 3.5) width *= Math.max(0.55, 1 - 0.06 * (st.preMaxToBB - 3.5));
        floor = 0.012;
      } else if (st.preCalledRaise) {
        // Cold-call or BB defend vs raise
        const bigRaiseScale = st.preMaxToBB > 4 ? Math.max(0.45, 1 - 0.07 * (st.preMaxToBB - 4)) : 1;
        width = (st.pos === 'bb' ? 0.40 : 0.28) * bigRaiseScale;
        floor = 0.018;
        capTop = 0.018; // AA/KK/QQ slightly discounted since they usually 3-bet
        capFactor = 0.45;
      } else if (st.preLimped) {
        width = 0.60;
        floor = 0.04;
        capTop = 0.03;
        capFactor = 0.40;
      }

      preSpec = preflopWeights({ width, floor, capTop, capFactor });
      anyRanged = true;
    }

    // 2. Postflop profile
    const hasPost = st.postStreetsBet > 0 || st.postStreetsCalled > 0 || st.postRaised || st.postAllIn;
    const postSpec = hasPost ? {
      streetsBet: st.postStreetsBet,
      streetsCalled: st.postStreetsCalled,
      raised: st.postRaised,
      allIn: st.postAllIn,
      maxBetRatio: Number(st.postMaxBetRatio.toFixed(2)),
    } : null;
    if (postSpec) anyRanged = true;

    if (!preSpec && !postSpec) {
      ranges.push(null);
      keyParts.push(`${seat}:u`);
    } else {
      ranges.push({ preflop: preSpec, postflop: postSpec });
      keyParts.push(
        `${seat}:p${st.preRaiseOrder}.${Math.round(st.preMaxToBB)}.${st.preCalledRaise ? 1 : 0}.${st.preLimped ? 1 : 0}.${st.preAllIn ? 1 : 0}/` +
        `f${st.postStreetsBet}.${st.postStreetsCalled}.${st.postRaised ? 1 : 0}.${st.postAllIn ? 1 : 0}.${Math.round(st.postMaxBetRatio * 10)}`
      );
    }
  }

  return {
    ranges: anyRanged ? ranges : null,
    rangeKey: anyRanged ? keyParts.join(',') : '',
    ranged: anyRanged,
  };
}

/**
 * Postflop continuation weight multiplier for a 2-card opponent hand (c1, c2) on the visible board.
 * Board has 3..5 card ints. Reflects realistic value + draw + bluff frequencies.
 */
function postflopMultiplier(c1, c2, boardInfo, post) {
  const { bRC, bSC, bMask, bTop, bMid, bStraightHi, isRiver } = boardInfo;
  const r1 = c1 >> 2, s1 = c1 & 3;
  const r2 = c2 >> 2, s2 = c2 & 3;
  const hiR = r1 >= r2 ? r1 : r2;
  const loR = r1 >= r2 ? r2 : r1;

  // Classify hand strength relative to the visible board
  // tier: 4 = two pair+, 3 = top pair/overpair, 2 = middle pair, 1 = bottom/underpair, 0 = high card
  let tier = 0;
  let strongTopPair = false;

  // Made flush using at least one hole card
  if ((s1 === s2 && bSC[s1] >= 3) || bSC[s1] >= 4 || bSC[s2] >= 4) {
    tier = 4;
  } else {
    // Made straight using at least one hole card
    const fullMask = bMask | (1 << r1) | (1 << r2);
    if (STRAIGHT_HI[fullMask] > bStraightHi) {
      tier = 4;
    } else if (r1 === r2) {
      // Pocket pair
      if (bRC[r1] >= 1) tier = 4; // set / full house / quads
      else if (r1 > bTop) { tier = 3; strongTopPair = true; } // overpair
      else if (r1 > bMid) tier = 2; // pair below top card
      else tier = 1; // underpair
    } else {
      const h1 = bRC[r1], h2 = bRC[r2];
      if (h1 >= 2 || h2 >= 2 || (h1 >= 1 && h2 >= 1)) {
        tier = 4; // trips, full house, quads, or two pair using both hole cards
      } else if (h1 === 1 || h2 === 1) {
        const pr = h1 === 1 ? r1 : r2;
        const kicker = h1 === 1 ? r2 : r1;
        if (pr === bTop) { tier = 3; strongTopPair = kicker >= 8; } // T+ kicker
        else if (pr === bMid) tier = 2;
        else tier = 1;
      }
    }
  }

  // Draw detection on flop/turn when hand is currently high card or weak pair
  let drawLevel = 0; // 2 = strong draw (FD or OESD), 1 = gutshot / two overs
  if (!isRiver && tier <= 1) {
    const flushDraw = (s1 === s2 && bSC[s1] === 2) || (bSC[s1] === 3 && r1 >= 7) || (bSC[s2] === 3 && r2 >= 7);
    if (flushDraw) {
      drawLevel = 2;
    } else {
      const fullMask = bMask | (1 << r1) | (1 << r2);
      let strOuts = 0;
      for (let x = 0; x < 13; x++) {
        const bit = 1 << x;
        if (fullMask & bit) continue;
        if (STRAIGHT_HI[fullMask | bit] > STRAIGHT_HI[bMask | bit]) strOuts++;
      }
      if (strOuts >= 2) drawLevel = 2;
      else if (strOuts === 1 || (hiR > bTop && loR > bTop)) drawLevel = 1;
    }
  }

  // Pressure level: 1 = light (1 street), 2 = medium (2 streets or raise), 3 = heavy (3 streets or all-in)
  const totalStreets = post.streetsBet + post.streetsCalled;
  const aggressive = post.streetsBet > 0 || post.raised || post.allIn;
  let pressure = Math.min(3, Math.max(1, totalStreets));
  if (post.raised || post.maxBetRatio >= 0.85) pressure = Math.min(3, pressure + 1);
  if (post.allIn) pressure = 3;

  if (tier === 4) return 1.0;
  if (tier === 3) {
    if (strongTopPair) return pressure === 3 ? 0.88 : 0.96;
    return pressure === 1 ? 0.82 : pressure === 2 ? 0.62 : 0.44;
  }
  if (tier === 2) {
    if (drawLevel === 2) return pressure === 1 ? 0.82 : 0.65;
    return pressure === 1 ? 0.65 : pressure === 2 ? 0.36 : 0.18;
  }
  if (tier === 1) {
    if (drawLevel === 2) return pressure === 1 ? 0.78 : 0.58;
    return pressure === 1 ? 0.42 : pressure === 2 ? 0.18 : 0.08;
  }
  // High card (tier 0)
  if (drawLevel === 2) return pressure === 1 ? 0.76 : pressure === 2 ? 0.54 : 0.35;
  if (drawLevel === 1) return pressure === 1 ? 0.34 : pressure === 2 ? 0.16 : 0.08;

  // Pure air: bluffs when betting/raising, very rare when calling multiple streets
  if (aggressive) {
    return pressure === 1 ? 0.22 : pressure === 2 ? 0.14 : 0.10;
  }
  return pressure === 1 ? 0.11 : pressure === 2 ? 0.05 : 0.03;
}

function makeBoardInfo(boardInts) {
  const bRC = new Uint8Array(13);
  const bSC = new Uint8Array(4);
  let bMask = 0;
  for (let i = 0; i < boardInts.length; i++) {
    const c = boardInts[i];
    const r = c >> 2, s = c & 3;
    bRC[r]++;
    bSC[s]++;
    bMask |= 1 << r;
  }
  let bTop = -1, bMid = -1;
  for (let r = 12; r >= 0; r--) {
    if (bRC[r] > 0) {
      if (bTop < 0) bTop = r;
      else if (bMid < 0) { bMid = r; break; }
    }
  }
  return {
    bRC,
    bSC,
    bMask,
    bTop,
    bMid,
    bStraightHi: STRAIGHT_HI[bMask],
    isRiver: boardInts.length === 5,
  };
}

/**
 * Compute per-combo weights (Float64Array of length C(remainInts.length, 2)) for one opponent range spec.
 * rangeSpec can be:
 *  - null / undefined (uniform 1.0)
 *  - Array / Float64Array of length 169 (169-class preflop weights)
 *  - { preflop?: Array|Float64Array(169), postflop?: { streetsBet, streetsCalled, raised, allIn, maxBetRatio } }
 */
export function buildComboWeights(rangeSpec, remainInts, boardInts) {
  const n = remainInts.length;
  const nCombos = (n * (n - 1)) >> 1;
  const weights = new Float64Array(nCombos);
  if (!rangeSpec) {
    weights.fill(1);
    return weights;
  }

  let pre = null;
  let post = null;
  if (Array.isArray(rangeSpec) || ArrayBuffer.isView(rangeSpec)) {
    pre = rangeSpec;
  } else if (typeof rangeSpec === 'object') {
    pre = rangeSpec.preflop || null;
    post = rangeSpec.postflop || null;
  }

  const usePost = !!post && boardInts.length >= 3;
  const boardInfo = usePost ? makeBoardInfo(boardInts) : null;

  let idx = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const c1 = remainInts[i];
    for (let j = i + 1; j < n; j++) {
      const c2 = remainInts[j];
      let w = pre ? (Number(pre[PAIR_CLASS[c1 * 52 + c2]]) || 0) : 1;
      if (w > 0 && usePost) {
        w *= postflopMultiplier(c1, c2, boardInfo, post);
      }
      weights[idx++] = w;
      total += w;
    }
  }

  // Fallback to uniform if all combos were blocked or zero-weight
  if (total <= 1e-12) weights.fill(1);
  return weights;
}
