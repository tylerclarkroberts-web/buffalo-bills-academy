// What the bar at the bottom of the Hold'em felt says about buying back in: 'buy', 'tourney', 'off' or null.
// Only once every chip is gone. me.canRebuy is also true for a voluntary top-up (any stack under the buy-in, still
// offered in the You tab), and a big "Buy back in" on the felt then reads as "you have to" while you can still play.
// seat.busted comes from the server: no chips left and not all-in in a hand that's still running.
export function rebuyBar(view) {
  const s = view.me.seat === null || view.me.seat === undefined ? null : view.seats[view.me.seat];
  if (!s?.busted || view.status === 'closed') return null;
  if (view.tourney) return 'tourney';
  if (view.me.canRebuy) return 'buy';
  return view.settings.maxRebuys === 0 ? 'off' : null;
}
