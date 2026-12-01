// Setup helpers for the SCUM create page and lobby Deal button. Kept here so tests can import them without the React page.
/** Host + 2 bots fills a 3-player table, so Open & deal can fire immediately. Fewer bots: open a lobby and invite friends. */
export const canDealNow = (bots) => Number(bots) >= 2;
/** Humans already seated plus bots reserved for the deal. Scum needs 3. */
export const canStartDeal = (seated, bots = 0) => Number(seated) + Number(bots || 0) >= 3;

/** A move this seat made by hand. The clock's, their bug's and a pass forced on an unplayable hand are not theirs. */
const ownMove = ({ ev } = {}, me) => !!ev && !ev.bug && !ev.forced && !ev.auto
  && (['play', 'pass'].includes(ev.k) ? ev.seat === me : ['tribute', 'give'].includes(ev.k) && ev.from === me);
/**
 * Where catch-up starts: this browser's cursor, or the viewer's own last move when that is later. They were at the
 * table to make it (maybe on another device), so nothing up to it needs replaying.
 */
export const catchUpFrom = (log, seen, me) => (me >= 0 ? (log || []).reduce((n, e) => (ownMove(e, me) ? Math.max(n, e.seq) : n), seen) : seen);

/** Seat on the felt, in percent. You are k=0 at the bottom. The ring stays under the
 *  status line and above the pile; the north turn chip is anchored to the avatar, not the fan. */
export function seatXY(k, n, tall) {
  const ang = ((90 + (360 * k) / n) * Math.PI) / 180;
  const rx = tall ? 40 : 43, ry = tall ? 32 : 33;
  return { x: 50 + rx * Math.cos(ang), y: (tall ? 51 : 53) + ry * Math.sin(ang) };
}
