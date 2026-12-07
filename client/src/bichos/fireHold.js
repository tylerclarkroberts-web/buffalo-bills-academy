// FUEGO's hold, as plain state on the game object (no DOM, no React) so it can be tested with the real sim.
// Press arms it (and starts the charge for power weapons); letting go fires; sliding off and letting go cancels.
// A held charge always ends in a shot: at full power, or a few frames before the buzzer. The browser taking the
// touch away (a long-press context menu, pointercancel, a lost capture) never cancels a charge; only the player can.
import { CHARGE_F } from '../../../server/bichos/sim.js';

export const BUZZER_F = 6;   // a held charge fires when the clock gets this low (frames)
export const RETRY_F = 3;    // a shot the sim refused (bug mid-hop) is re-sent this often...
export const RETRY_MAX = 60; // ...for at most this many tries (3 s), then the meter clears

/** The finger (or Space) went down on FUEGO. Returns true when a charge starts. */
export function holdPress(g, chargeable, by = 'touch') {
  g.armed = true; g.cancelAim = false; g.holdF = 0; g.holdBy = by; g.retry = null;
  g.charging = !!chargeable;
  return g.charging;
}

/** Let go. 'fire', 'cancel' (slid off first) or null (nothing was armed, e.g. a second up for the same press). */
export function holdRelease(g) {
  if (!g.armed) return null;
  const cancel = g.charging && g.cancelAim;
  g.armed = false; g.charging = false; g.cancelAim = false;
  return cancel ? 'cancel' : 'fire';
}

/** The player cancelled on purpose (Esc, right-click, opened a menu). True if anything was held. */
export function holdAbort(g) {
  const was = !!(g.armed || g.charging);
  g.armed = false; g.charging = false; g.cancelAim = false; g.retry = null;
  return was;
}

/** Did a context menu come from a held touch? Then it is the phone's long-press, not a right-click, and is ignored. */
export const longPressMenu = (g) => !!(g && (g.armed || g.charging) && (g.holdBy === 'touch' || g.holdBy === 'pen'));

/** One live sim frame. Returns 'fire', 'cancel' or null. */
export function holdTick(g, s) {
  if (!g.charging) return null;
  if (s.phase !== 'aim') { g.charging = false; g.armed = false; g.cancelAim = false; return null; }
  g.holdF = (g.holdF || 0) + 1;
  // one frame past CHARGE_F so the sim's own meter (which starts a frame after the press) reads 100%
  if (g.holdF > CHARGE_F) { const cancel = g.cancelAim; g.charging = false; g.armed = false; g.cancelAim = false; return cancel ? 'cancel' : 'fire'; }
  if (s.timer <= BUZZER_F && !g.cancelAim) { g.charging = false; g.armed = false; return 'fire'; }
  return null;
}

/** 0-100, from the client's own count (used when the sim's meter isn't running). */
export const holdPower = (g) => Math.max(0, Math.min(100, ((g.holdF || 0) / CHARGE_F) * 100));

/** A fingerprint of "did a shot go out": a power shot always adds an object or ends the aim phase. */
export const shotMark = (s) => `${s.phase}|${s.nextId}|${s.shotsLeft}|${s.used ? 1 : 0}`;

/**
 * After a frame that carried a power shot: if the sim refused it (the bug was mid-hop or sliding), keep it and re-send
 * it every few frames until it goes, so a released charge is never silently dropped. Returns the retry or null.
 */
export function afterShot(g, s, mark, shot) {
  if (shot) {
    const tries = g.retry?.sent ? g.retry.tries : 0;
    const { f, ...e } = shot; // eslint-disable-line no-unused-vars
    g.retry = s.phase === 'aim' && shotMark(s) === mark && tries < RETRY_MAX ? { e, at: s.frame + RETRY_F, tries: tries + 1, sent: false } : null;
  } else if (g.retry && s.phase !== 'aim') g.retry = null;
  return g.retry;
}
/** The shot to re-send this frame, if one is due (a copy, without its frame stamp). */
export function retryDue(g, s) {
  const r = g.retry;
  if (!r || g.charging || s.phase !== 'aim' || s.frame < r.at) return null;
  r.sent = true; r.at = Infinity;
  return { ...r.e };
}
