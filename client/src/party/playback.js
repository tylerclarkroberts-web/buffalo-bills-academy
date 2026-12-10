// What a table shows when it is opened: the picture to start from and the events to replay. Pure, so Node tests can
// cover it (test/party-playback.test.js).
//
// A short backlog plays back from the last snapshot before it. A long one, or a game you have never watched that is
// already under way, jumps straight to where the board stands and offers a replay, instead of making you sit through
// every CPU turn and bulletin card you already missed.

/** More unseen events than this and the board just shows where things stand. */
export const BACKLOG_LIMIT = 12;

/** The seen marker only ever moves forward. */
export const nextSeen = (prev, n) => Math.max(Number(prev) || 0, Number(n) || 0);

/**
 * The picture to start from and the events after it, for the first unseen event `first` (an index into `feed`).
 * Null when nothing in the feed carries a snapshot to start from.
 */
export function replayFrom(feed, first) {
  if (first === 0 && feed[0]?.k === 'start') return { base: feed[0].snap, queue: feed.slice(0) };
  for (let i = first - 1; i >= 0; i--) if (feed[i].snap) return { base: feed[i].snap, queue: feed.slice(i + 1) };
  const j = feed.findIndex((e, i) => i >= first && e.snap);
  return j < 0 ? null : { base: feed[j].snap, queue: feed.slice(j + 1) };
}

/**
 * @param feed  the game's feed, oldest first (each event has n, k and maybe snap)
 * @param seen  the highest event number this browser has already watched (0 = never)
 * @param opts  { round, limit }
 * @returns {{ mode: 'truth'|'replay', base: object|null, queue: object[], missed: number, replay: {base, queue}|null }}
 */
export function startPlan(feed, seen, { round = 1, limit = BACKLOG_LIMIT } = {}) {
  const list = feed || [];
  const first = list.findIndex((e) => e.n > seen);
  if (first < 0) return { mode: 'truth', base: null, queue: [], missed: 0, replay: null };
  const missed = list.length - first;
  const replay = replayFrom(list, first);
  const far = missed > limit || (seen <= 0 && round > 1);
  if (far || !replay) return { mode: 'truth', base: null, queue: [], missed, replay };
  return { mode: 'replay', base: replay.base, queue: replay.queue, missed, replay };
}
