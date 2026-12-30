// Bunkmeister FM bus: one flag that says whether the station is playing. Game audio modules put their
// background music / ambient loops through a "music duck" gain made here, so those go quiet while FM plays
// and come back when it pauses. Sound effects never pass through a duck.

let playing = false;
const listeners = new Set();

export function fmPlaying() { return playing; }

/** Called by the FM player whenever playback starts or stops. */
export function setFmPlaying(on) {
  on = !!on;
  if (on === playing) return;
  playing = on;
  for (const fn of [...listeners]) { try { fn(playing); } catch { /* a closed audio context */ } }
}

/** fn(playing) now and on every change. Returns an unsubscribe function. */
export function subscribeFm(fn) {
  listeners.add(fn);
  try { fn(playing); } catch { /* */ }
  return () => listeners.delete(fn);
}

const FADE = 0.12; // seconds: a short fade so the music doesn't click off

/**
 * A GainNode to splice into a music path: source -> duck -> where the source used to go.
 * Pass the node the music currently connects to as `dest` to wire it in one call.
 */
export function musicDuck(ctx, dest) {
  const g = ctx.createGain();
  g.gain.value = playing ? 0 : 1;
  if (dest) g.connect(dest);
  const off = subscribeFm((on) => {
    if (ctx.state === 'closed') { off?.(); return; }
    try {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(on ? 0 : 1, t, FADE);
    } catch { g.gain.value = on ? 0 : 1; }
  });
  return g;
}
