// Missed-turn reporting for the Promptness streak: a human player whose turn clock ran out on a
// human (no-bot) table. Voluntary actions (folds, passes, pre-set auto-check / Check-Fold, sitting out) never report.
import { isBotPlayerId } from './slack.js';

const OTHER_BOT_ID = /^(bichobot|coloniabot|partybot)-/;

/** True when any seat (or table setting) is a computer player: bot / CPU tables never count. */
export function tableHasComputers(t) {
  if (!t) return false;
  if (t.bots) return true;
  if (Number(t.settings?.bots) > 0 || Number(t.settings?.cpu) > 0) return true;
  return (t.seats || []).some((s) => s && (s.bot || isBotPlayerId(s.id) || isBotPlayerId(s.playerId)
    || OTHER_BOT_ID.test(String(s.id || ''))));
}

/** Report one missed turn to owner's onMissedTurn hook. Never throws into the game. */
export function reportMissedTurn(owner, t, seat, game, now) {
  try {
    const fn = owner?.onMissedTurn;
    if (typeof fn !== 'function' || !seat) return;
    const pid = seat.playerId || seat.id;
    if (!pid || seat.bot || isBotPlayerId(pid) || OTHER_BOT_ID.test(String(pid))) return;
    if (tableHasComputers(t)) return;
    fn(pid, { now, game, tableId: t?.code || null });
  } catch { /* promptness bookkeeping must never break play */ }
}
