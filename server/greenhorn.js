// Anti-Sybil gate for unverified username/password accounts.
// Accounts created through /auth/register carry `player.login` without `player.google`.
// They can still play mines, Guntrad blackjack, $0 bug trades/bouts, and $100 Hold'em tables
// right away, but moving bankroll out to other players requires either Google sign-in OR
// graduating greenhorn status (24 hours old + 3 completed Acid Mines shifts), matching server/pvp.js.
import { GameError } from './engine/game.js';

export const GREENHORN_AGE_MS = 24 * 3600e3;
export const GREENHORN_MIN_SHIFTS = 3;
export const GREENHORN_MAX_POKER_BUYIN = 100;

/**
 * True only for password-only accounts (no linked Google account) that have not yet met
 * both age (24h) and completed Acid Mines shift (3) requirements.
 * Synthetic unit-test players without `login` and dev/Google accounts return false.
 */
export function isPasswordGreenhorn(player, nowMs = Date.now()) {
  if (!player?.login?.hash || player?.google) return false;
  if (!player.createdAt || nowMs - player.createdAt < GREENHORN_AGE_MS) return true;
  return (player.mining?.shifts || 0) < GREENHORN_MIN_SHIFTS;
}

/** Throws 403 when a fresh password-only account attempts a peer-to-peer cash transfer or high-stakes table. */
export function requireGraduatedForTransfer(player, nowMs = Date.now(), what = 'moving money between players') {
  if (!isPasswordGreenhorn(player, nowMs)) return;
  throw new GameError(
    `Fresh password accounts need ${GREENHORN_MIN_SHIFTS} mine shifts and 24 hours in the Academy (or Google sign-in) before ${what}.`,
    403,
  );
}
