// Pick one unannounced stretch of this shift's first route. Measure real
// walking, so a wrong turn still counts and waiting at the lift never does.
export function planGuideMoment(shift, miner, tile, roll = Math.random()) {
  const key = 'acidMine.guideMoment.' + miner;
  const stamp = [shift.shiftId, shift.bug.id, shift.guideTripNumber].join('/');
  try { if (localStorage.getItem(key) === stamp) return null; } catch { /* private browsing */ }
  let last, walked = 0, after;
  return (mine, distance, path, busy) => {
    const { x, y } = mine.pos;
    const start = mine.maze.start;
    const away = Math.hypot(x - start.x * tile, y - start.y * tile);
    if (after == null) {
      // The training alcove is only two tiles deep. Longer routes can
      // surprise you near the lift, deep in a side branch or at the pool.
      const route = Math.max(2, Math.min(32, path)) * tile;
      after = shift.training ? 1.25 + roll : Math.max(1.25, (.16 + .76 * roll) * route);
    }
    const step = last ? Math.hypot(x - last.x, y - last.y) : away;
    last = { x, y };
    walked += step;
    if (!step || busy || away < 1.25 || (walked < after && distance > 2.25)) return false;
    try { localStorage.setItem(key, stamp); } catch { /* still once per mounted shift */ }
    return true;
  };
}
