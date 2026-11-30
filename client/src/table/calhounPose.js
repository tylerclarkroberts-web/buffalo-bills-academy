// Calhoun's moods: which of his 8 frames to show, worked out from the table state every viewer already gets.
// Pure functions (no React, no timers, no server calls) so the mapping is unit-tested and every seat sees the same
// cricket. Swaps are instant frame changes, never tweens.
//
//   sit     default
//   savor / light→savor   a fidget every 20-40 s (seeded by table code, so everyone sees it at the same moment)
//   point   it's your turn ("go on, partner")
//   idle    stands up for a big pot (20+ big blinds) or anyone all-in; also while you're talking to him
//   shrug   someone folds, or an all-in loses (bad beat)
//   exhale  someone drags a big pot
//   light → exhale → savor → point|shrug   advice (in the panel), point for a clear pick, shrug for a close call

export const POSE_FRAMES = ['sit', 'idle', 'walk', 'point', 'shrug', 'light', 'exhale', 'savor'];
/** Native pixel size of each cut frame (client/public/calhoun/*.png, one art pixel per image pixel). */
export const FRAME_SIZE = {
  idle: [193, 251], walk: [145, 254], sit: [172, 248], point: [166, 254],
  shrug: [211, 251], light: [146, 254], exhale: [175, 254], savor: [158, 253],
};
export const BIG_POT_BB = 20;
export const EVENT_MS = { shrug: 2200, exhale: 2600 };
export const ADVICE_SEQ = [['light', 900], ['exhale', 1100], ['savor', 1000]];

const bbOf = (view) => view?.settings?.bigBlind || 2;

/** Facts from one view that the moods care about. */
export function poseFacts(view) {
  const h = view?.hand || null;
  const seat = view?.me?.seat;
  const mine = Number.isInteger(seat) ? view.seats?.[seat] : null;
  const live = !!(h && mine?.inHand && !mine.folded && h.street !== 'showdown');
  const seats = (view?.seats || []).filter(Boolean);
  return {
    hand: h?.number ?? null,
    lastHand: view?.lastHand?.number ?? null,
    myTurn: live && h.toAct === seat,
    allIn: !!h && seats.some((s) => s.inHand && !s.folded && s.allIn),
    bigPot: !!h && (h.pot || 0) >= BIG_POT_BB * bbOf(view),
    folded: new Set(h ? seats.filter((s) => s.inHand && s.folded).map((s) => s.seat) : []),
    allInSeats: new Set(h ? seats.filter((s) => s.inHand && !s.folded && s.allIn).map((s) => s.seat) : []),
  };
}

/** The standing mood from the current state alone (no events). */
export function basePose(view) {
  const f = poseFacts(view);
  if (f.myTurn) return 'point';
  if (f.allIn || f.bigPot) return 'idle';
  return 'sit';
}

/**
 * Something just happened between two views: returns the reaction frame ('shrug' | 'exhale') or null.
 * A fold in the same hand → shrug. A hand that just ended → shrug if someone all-in lost (bad beat), exhale if the
 * winner dragged 20+ big blinds.
 */
export function eventPose(prev, next) {
  if (!prev || !next) return null;
  const a = poseFacts(prev), b = poseFacts(next);
  if (b.lastHand != null && b.lastHand !== a.lastHand && a.hand != null && a.hand === b.lastHand) {
    const winners = new Set((next.lastHand.winners || []).map((w) => w.seat));
    if ([...a.allInSeats].some((s) => !winners.has(s))) return 'shrug';
    const won = (next.lastHand.winners || []).reduce((m, w) => Math.max(m, w.amount || 0), 0);
    if (won >= BIG_POT_BB * bbOf(next)) return 'exhale';
    return null;
  }
  if (a.hand != null && a.hand === b.hand && [...b.folded].some((s) => !a.folded.has(s))) return 'shrug';
  return null;
}

/** Small stable string hash (FNV-1a). */
export function hash(str) { let x = 0x811c9dc5; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193); } return x >>> 0; }

/**
 * The idle fidget. Time is cut into 30 s slots; each slot (seeded by table code) has one fidget starting 0-20 s in,
 * so gaps land between 20 and 40 s... roughly; every viewer with a sane clock sees the same thing.
 * Returns the frame for `now` or null.
 */
export const FIDGET_SLOT = 30000;
export function fidgetPose(code, now) {
  const slot = Math.floor(now / FIDGET_SLOT), t = now - slot * FIDGET_SLOT;
  const r = hash(`${code}:${slot}`);
  const start = 5000 + (r % 20000);
  const lightFirst = (r >>> 16) % 3 === 0; // one in three: strikes a fresh one
  if (lightFirst) {
    if (t >= start && t < start + 1000) return 'light';
    if (t >= start + 1000 && t < start + 3400) return 'savor';
    return null;
  }
  return t >= start && t < start + 2800 ? 'savor' : null;
}

/** Highest priority wins: his own smoke break > you talking to him > a reaction > the table's state > a fidget. */
export function pickPose({ smoke = null, tapped = false, event = null, base = 'sit', fidget = null } = {}) {
  if (smoke) return smoke;
  if (tapped) return 'idle';
  if (event) return event;
  if (base !== 'sit') return base;
  return fidget || 'sit';
}

/** Advice reveal: the frame after the smoke sequence. */
export const advicePose = (advice) => (advice?.marginal ? 'shrug' : 'point');

/**
 * Crisp sizing. `wantCss` is the height we'd like in CSS px; returns the art scale `s` (image px per art px, in
 * device pixels) snapped to a whole number (or a half below 1) so pixel edges land on device pixels.
 */
export const CRISP_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6];
export function crispScale(wantCss, nativeH = FRAME_SIZE.sit[1], dpr = 1) {
  const exact = (wantCss * (dpr || 1)) / nativeH;
  if (!(exact > 0)) return 1;
  // prefer whole numbers: take the closest step, but a whole number within 12% beats a half step
  let best = CRISP_STEPS[0];
  for (const s of CRISP_STEPS) if (Math.abs(s - exact) < Math.abs(best - exact)) best = s;
  if (!Number.isInteger(best) && best > 1) {
    const whole = [Math.floor(exact), Math.ceil(exact)].filter((s) => s >= 1).sort((p, q) => Math.abs(p - exact) - Math.abs(q - exact))[0];
    if (whole && Math.abs(whole - exact) / exact <= 0.12) best = whole;
  }
  return best;
}
/** CSS px box for `frame` at art scale `s` on a `dpr` screen. */
export function crispBox(frame, s, dpr = 1) {
  const [w, h] = FRAME_SIZE[frame] || FRAME_SIZE.sit;
  return { width: (w * s) / (dpr || 1), height: (h * s) / (dpr || 1) };
}

/** The offer panel's give button. Smokes bummed in the mine (server/calhoun.js BUMMED) show how many you have. */
export const giveLabel = (cig) => (cig?.from === 'mines' ? `Give him a ${cig.name} · ${cig.count} left` : `Give him your ${cig?.name}`);
