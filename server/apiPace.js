// Server-side pacing for every write to the API, per signed-in player (per address before sign-in): a token bucket far
// above what a person's taps and the game's own heartbeats send (about 6 a second down the mine), so only a script hits it.
// Reads are not counted. Each game keeps its own tighter rules; this is the backstop under all of them.
export const API_PACE = { perSec: 12, burst: 60 };

export function pacer({ perSec = API_PACE.perSec, burst = API_PACE.burst, now = () => Date.now(), onLimit = null } = {}) {
  const buckets = new Map(); // key -> { tokens, at }
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const key = req.player?.id || `ip:${req.ip}`, t = now();
    let b = buckets.get(key);
    if (!b) {
      if (buckets.size >= 5000) for (const [k, v] of buckets) if (t - v.at > (burst / perSec) * 1000) buckets.delete(k); // full again: safe to forget
      buckets.set(key, (b = { tokens: burst, at: t }));
    }
    b.tokens = Math.min(burst, b.tokens + Math.max(0, t - b.at) / 1000 * perSec); b.at = t;
    if (b.tokens < 1) { onLimit?.(req); res.set('Retry-After', '1'); return res.status(429).json({ error: 'Slow down a second.' }); }
    b.tokens -= 1;
    next();
  };
}
