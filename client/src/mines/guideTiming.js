// The geiger and stolen pick interrupt the walk. The other three incidents
// follow real bucket progress, including when the miner stays at one pool.
const bucketWindows = { 3: [.32, .50], 4: [.10, .24], 5: [.70, .86] };

const momentKey = (miner) => 'acidMine.guideMoment.' + miner;
const momentStamp = (shift) => [shift.shiftId, shift.bug.id, shift.guideTripNumber].join('/');

export function planGuideMoment(shift, miner, tile, roll = Math.random()) {
  const key = momentKey(miner), stamp = momentStamp(shift);
  try { if (localStorage.getItem(key) === stamp) return null; } catch { /* private browsing */ }
  let last, walked = 0, after;
  const range = bucketWindows[shift.guideTripNumber];
  // Leave time for the half-second mining pulse and the stop request.
  // A Chimera with a Shop-Vac can fill a whole bucket between two pulses.
  const latest = Math.max(0, 1 - 1.3 * shift.extractionRate / shift.capacity);
  const fraction = range && range[0] + (range[1] - range[0]) * roll;
  let swing;
  function atPool(mine, bucket) {
    if (latest > 0) return bucket.collected >= Math.min(fraction, latest) * bucket.capacity;
    // With both upgrades, stop in the first swing before the server's
    // next pulse. An interrupted hold can still have brought up acid.
    if (!mine.mining) swing = null;
    else swing ??= mine.last;
    return bucket.collected > 0 || (mine.mining && mine.last - swing >= fraction * 360);
  }

  function onFoot(mine, distance, path) {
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
    return step > 0 && away >= 1.25 && (walked >= after || distance <= 2.25);
  }

  // Only says when the moment is due. Mines marks it spent once it is really on screen, so a moment that a danger
  // event cancels in the same frame is not used up for the rest of the shift.
  return (mine, distance, path, busy, bucket = shift) => {
    const due = range ? atPool(mine, bucket) : onFoot(mine, distance, path);
    return !busy && due;
  };
}

/** The moment is on screen: this shift never plans it again, even after a reload. */
export function markGuideMoment(shift, miner) {
  try { localStorage.setItem(momentKey(miner), momentStamp(shift)); } catch { /* private browsing */ }
}

// Keep the lamp, sound and red vignette on the same clock. A miner with
// reduced motion sees the same sequence as distinct poses, without jolts.
export const strikes = [1.45, 3.4, 5.65];
export const interceptAt = 9.8;
export const ambushDuration = 13;
export function ambushFrame(elapsed, still) {
  const [a,b,c] = strikes;
  const pose = !still ? elapsed
    : elapsed < a ? .67 : elapsed < b ? a : elapsed < c ? b
    : elapsed < c+1.11 ? c : elapsed < interceptAt ? 8.35
    : elapsed < interceptAt+1.45 ? interceptAt : 12.6;
  const ramp = (start, length) => Math.max(0, Math.min(1, (elapsed - start) / length));
  let red = 0;
  for (const hit of strikes) {
    red += .27 * ramp(hit, still ? .7 : .21);
    if (!still) red += .17 * (ramp(hit, .12) - ramp(hit + .12, .54));
  }
  red *= 1 - ramp(interceptAt, 2.75);
  const caption = elapsed < a + .45 ? ''
    : elapsed < b + .45 ? 'I can’t get it off me.'
    : elapsed < c + .42 ? ''
    : elapsed < interceptAt - 1 ? 'I don’t think I’m going to make it.' : '';
  return { pose, red, caption };
}
