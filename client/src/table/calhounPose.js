// Calhoun's moods: which frame to show, worked out from the table state every viewer already gets.
// Pure functions (no React, no timers, no server calls) so the mapping is unit-tested and every seat sees the same
// cricket. Swaps are instant frame changes, never tweens.
//
// At the table he is ALWAYS sitting. Only seated frames are used there:
//   sit         default; also on your turn (he puts down whatever he was doing and watches you)
//   sit-smoke / sit-sword / sit-carve / sit-glove / sit-book / sit-revolver / sit-satchel   idle variety: one every
//               ~20-40 s, held 6-15 s, rotating, seeded by the table code so everyone sees the same one at the same
//               moment (glove: tuning his mechanical hand; book: The Psychoanalytic Method; revolver: loading it;
//               satchel: stitching a leather bag)
//   sit-sword   big pot (20+ big blinds) or anyone all-in: hand on the katana
//   sit-carve   someone folds, or an all-in loses (bad beat): back to his whittling
//   sit-smoke   someone drags a big pot, or somebody just handed him a cigarette
//   sit-hat-tip somebody takes the Roly Polyex (poker leaderboard): he tips his hat and says it, then lights up
//               ("I'll smoke to that"). Tobacco opt-outs get the tip and "I'll tip my hat to that", never the smoke.
// Players who opted out of tobacco moments never see sit-smoke (sit-carve instead; it just drops out of the rotation).
// Standing frames (idle, light, exhale, savor, point, shrug) only appear in his panel while you're talking to him:
// advice is light -> exhale -> savor -> point (his pick) or shrug (close call).

export const SEATED = ['sit', 'sit-smoke', 'sit-sword', 'sit-carve', 'sit-glove', 'sit-book', 'sit-revolver', 'sit-satchel', 'sit-hat-tip'];
export const STANDING = ['idle', 'walk', 'point', 'shrug', 'light', 'exhale', 'savor'];
export const POSE_FRAMES = [...SEATED, ...STANDING];
/** Native pixel size of each cut frame (client/public/calhoun/*.png, one art pixel per image pixel). The seated
 * frames share one canvas (same chair, same spot) so swapping between them never jumps. */
export const FRAME_SIZE = {
  sit: [182, 262], 'sit-smoke': [182, 262], 'sit-sword': [182, 262], 'sit-carve': [182, 262],
  'sit-glove': [182, 262], 'sit-book': [182, 262], 'sit-revolver': [182, 262], 'sit-satchel': [182, 262], 'sit-hat-tip': [182, 262],
  idle: [193, 250], walk: [146, 253], point: [165, 253], shrug: [211, 250],
  light: [146, 253], exhale: [174, 253], savor: [158, 252],
};
/** Height in art pixels of the cricket-in-his-chair (hat to boots), what on-screen sizes are measured against. */
export const REF_H = 248;
export const BIG_POT_BB = 20;
export const EVENT_MS = { 'sit-smoke': 9000, 'sit-carve': 6000 };
export const GIFT_MS = 10000; // how long he sits smoking after somebody hands him a cigarette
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

/** The standing mood from the current state alone (no events). Always a seated frame. */
export function basePose(view) {
  const f = poseFacts(view);
  if (f.myTurn) return 'sit';
  if (f.allIn || f.bigPot) return 'sit-sword';
  return 'sit';
}
/** Your turn: no fidgeting, he's watching you. */
export const watching = (view) => poseFacts(view).myTurn;

/**
 * Something just happened between two views: returns the reaction frame or null.
 * A fold in the same hand -> sit-carve. A hand that just ended -> sit-carve if someone all-in lost (bad beat),
 * sit-smoke if the winner dragged 20+ big blinds.
 */
export function eventPose(prev, next) {
  if (!prev || !next) return null;
  const a = poseFacts(prev), b = poseFacts(next);
  if (b.lastHand != null && b.lastHand !== a.lastHand && a.hand != null && a.hand === b.lastHand) {
    const winners = new Set((next.lastHand.winners || []).map((w) => w.seat));
    if ([...a.allInSeats].some((s) => !winners.has(s))) return 'sit-carve';
    const won = (next.lastHand.winners || []).reduce((m, w) => Math.max(m, w.amount || 0), 0);
    if (won >= BIG_POT_BB * bbOf(next)) return 'sit-smoke';
    return null;
  }
  if (a.hand != null && a.hand === b.hand && [...b.folded].some((s) => !a.folded.has(s))) return 'sit-carve';
  return null;
}

/** Small stable string hash (FNV-1a). */
export function hash(str) { let x = 0x811c9dc5; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193); } return x >>> 0; }

/**
 * The idle fidget. Time is cut into 42 s slots; each slot (seeded by table code) has one fidget starting 10-16 s in
 * and held 6-15 s, so the quiet gaps between them run about 20-40 s. The seated variations rotate in turn
 * (never the same one twice running). Every viewer with a sane clock sees the same thing.
 * `noSmoke` (tobacco moments off for this viewer) rotates everything but the smoke. Returns the frame or null.
 */
export const FIDGET_SLOT = 42000;
export const FIDGETS = ['sit-smoke', 'sit-sword', 'sit-carve', 'sit-glove', 'sit-book', 'sit-revolver', 'sit-satchel'];
const SMOKE_FREE = FIDGETS.filter((k) => k !== 'sit-smoke');
export function fidgetWindow(code, slot) {
  const r = hash(`${code}:${slot}`);
  const start = 10000 + (r % 6001);
  const hold = 6000 + ((r >>> 13) % 9001);
  return { start, hold };
}
export function fidgetPose(code, now, { noSmoke = false } = {}) {
  const slot = Math.floor(now / FIDGET_SLOT), t = now - slot * FIDGET_SLOT;
  const { start, hold } = fidgetWindow(code, slot);
  if (t < start || t >= start + hold) return null;
  const set = noSmoke ? SMOKE_FREE : FIDGETS;
  return set[(slot + hash(String(code))) % set.length];
}

/** Highest priority wins: a cigarette just handed over > a reaction > your turn > the table's state > a fidget. */
export function pickPose({ gift = null, event = null, base = 'sit', watch = false, fidget = null, noSmoke = false } = {}) {
  const seat = (k) => (noSmoke && k === 'sit-smoke' ? 'sit-carve' : k);
  if (gift) return seat(gift);
  if (event) return seat(event);
  if (watch) return 'sit';
  if (base !== 'sit') return seat(base);
  return seat(fidget || 'sit');
}

/**
 * A watch changing hands: `elapsed` ms since the change. The Roly Polyex (and a combined change that includes it)
 * gets a hat tip, then "I'll smoke to that" and a cigarette, unless they opted out of tobacco.
 * The Grand Cicada and the Casi-roach do not involve him: no hat tip, no line, no smoke.
 */
export const WATCH_TIP_MS = 3400;
export const WATCH_SMOKE_MS = 5200;
export const WATCH_SAY_MS = WATCH_TIP_MS + 2400;
export const WATCH_LINE = "I'll smoke to that.";
export const WATCH_LINE_NO_SMOKE = "I'll tip my hat to that.";
export const watchKindOf = (kind) => (kind === 'cicada' || kind === 'roach' ? kind : 'roly');
export const watchQuiet = (kind) => { const k = watchKindOf(kind); return k === 'cicada' || k === 'roach'; };
export const watchSmokes = (noSmoke, kind) => !watchQuiet(kind) && !noSmoke;
export const watchLine = (noSmoke, kind = 'roly') => (watchQuiet(kind) ? null : (noSmoke ? WATCH_LINE_NO_SMOKE : WATCH_LINE));
export function watchPose(elapsed, noSmoke = false, kind = 'roly') {
  if (watchQuiet(kind) || !(elapsed >= 0)) return null;
  if (elapsed < WATCH_TIP_MS) return 'sit-hat-tip';
  if (watchSmokes(noSmoke, kind) && elapsed < WATCH_TIP_MS + WATCH_SMOKE_MS) return 'sit-smoke';
  return null;
}
export const watchSays = (elapsed, kind = 'roly') => !watchQuiet(kind) && elapsed >= 0 && elapsed < WATCH_SAY_MS;
export const WATCH_TOTAL_MS = WATCH_TIP_MS + WATCH_SMOKE_MS;
export const watchTotalMs = (kind) => (watchQuiet(kind) ? 0 : WATCH_TOTAL_MS);

/** Advice reveal: the frame after the smoke sequence (in the panel only). */
export const advicePose = (advice) => (advice?.marginal ? 'shrug' : 'point');

/**
 * Crisp sizing. `wantCss` is the height we'd like the cricket in CSS px; returns the art scale `s` (image px per
 * art px, in device pixels) snapped to a whole number (or a half) so pixel edges land on device pixels.
 */
export const CRISP_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6];
export function crispScale(wantCss, nativeH = REF_H, dpr = 1) {
  const exact = (wantCss * (dpr || 1)) / nativeH;
  if (!(exact > 0)) return 1;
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
