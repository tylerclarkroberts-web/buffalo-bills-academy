// Catch-up replay pacing for Bichos. Presentation only: every sim frame still runs, in order, with the same
// inputs, so the board at the end matches a live 1x replay and the server. What changes is how many of those
// frames get a painted tick. Idle aim-timer and quiet waits are skipped; movement, aiming, the shot, flight,
// impact and damage play at a readable speed. Long settle physics is sped up once the action is over.
import { digest } from '../../../server/bichos/sim.js';

export const REPLAY_PAUSE = 8;          // short beat between goes (was 30 at the start, 40 between)
export const REPLAY_LEAD = 8;           // painted frames of stillness before the next input, so it doesn't pop
export const REPLAY_IDLE_BURST = 4000;  // max idle frames to run in one painted tick (a whole 45s clock if needed)
export const REPLAY_SETTLE = 3;         // still-moving settle (knockback, falling)
export const REPLAY_QUIET_SETTLE = 10;  // draining the "everything is still" countdown
export const REPLAY_BANNER_MS = 520;    // name banner during a replay; live goes keep the longer one
export const REPLAY_FUSE_LEAD = 24;     // show the last fraction of a sitting fuse before it pops

export function nextInputFrame(events, frame) {
  let n = Infinity;
  if (!events) return n;
  for (const e of events) if (e && e.f >= frame && e.f < n) n = e.f;
  return n;
}

function soonestFuse(s) {
  let n = Infinity;
  for (const o of s.objs) {
    if (o.dead) continue;
    if (o.fuse > 0) n = Math.min(n, o.fuse);
  }
  return n;
}

/** Knockback, a flying shot, a walk, a charge: the watcher should see this at a readable pace. */
export function replayBusy(s) {
  if (!s) return false;
  if (s.chg >= 0) return true;
  if (s.mv || s.rl) return true;
  for (const o of s.objs) {
    if (o.dead) continue;
    if (o.t === 'swarm' || o.t === 'roach') return true;
    // a long sitting fuse is dead time (skipped until shortly before it pops)
    if (o.fuse > 0 && o.fuse <= REPLAY_FUSE_LEAD) return true;
    if (!o.rest && o.t !== 'mine' && o.t !== 'drum' && o.t !== 'crate') return true;
    if (!o.rest && (Math.abs(o.vx) + Math.abs(o.vy) > 0.08)) return true;
  }
  for (const b of s.bugs) {
    if (b.st === 'air' || b.st === 'rope') return true;
  }
  return false;
}

function settleWild(s) {
  for (const b of s.bugs) if (b.st === 'air' || b.st === 'rope') return true;
  for (const o of s.objs) {
    if (o.dead) continue;
    if (o.t === 'swarm' || o.t === 'roach') return true;
    if (!o.rest && o.t !== 'mine' && o.t !== 'drum' && o.t !== 'crate') return true;
    if (!o.rest && (Math.abs(o.vx) + Math.abs(o.vy) > 0.08)) return true;
  }
  return false;
}

/**
 * How many sim frames to run before the next painted frame. Always at least 1 while the go is still playing.
 * `speed` is the watcher's ×1 / ×4 toggle and multiplies the visible action, not the skipped idle gap.
 */
export function replaySteps(s, events, speed = 1) {
  if (!s || s.phase === 'done' || s.phase === 'over') return 1;
  const spd = Math.max(1, speed || 1);
  if (replayBusy(s)) {
    if (s.phase === 'settle') return (settleWild(s) ? REPLAY_SETTLE : REPLAY_QUIET_SETTLE) * spd;
    return spd;
  }
  const next = nextInputFrame(events, s.frame);
  const fuse = soonestFuse(s);
  let until = Number.isFinite(next) ? next : Infinity;
  if (Number.isFinite(fuse)) until = Math.min(until, s.frame + fuse);
  const gap = until - REPLAY_LEAD - s.frame;
  if (gap > 0) return Math.min(REPLAY_IDLE_BURST, Math.max(1, gap));
  return spd;
}

/** Run one go the way the client replay does. Does not change results; used to time a playback and to test identity. */
export function runReplayPlayback(world, events, { speed = 1, pause = REPLAY_PAUSE } = {}) {
  const s = world.s;
  let displayFrames = 0, wait = pause, skippedIdle = 0;
  const cap = 200000;
  while (s.phase !== 'done' && s.phase !== 'over' && displayFrames < cap) {
    displayFrames++;
    if (wait > 0) { wait--; continue; }
    const n = replaySteps(s, events, speed);
    const before = s.frame;
    for (let i = 0; i < n; i++) {
      if (s.phase === 'done' || s.phase === 'over') break;
      world.step((events || []).filter((e) => e.f === s.frame));
      if (i > 0 && replayBusy(s)) break;
    }
    if (s.frame - before > 1 && !replayBusy(s)) skippedIdle += s.frame - before;
  }
  return { displayFrames, simFrames: s.frame, skippedIdle, digest: digest(s), phase: s.phase };
}

/** The old 1-sim-frame-per-tick replay (plus the original 30-frame opening pause), for a before/after comparison. */
export function runReplayPlaybackLegacy(world, events, { speed = 1, pause = 30 } = {}) {
  const s = world.s;
  let displayFrames = 0, wait = pause;
  const cap = 200000;
  while (s.phase !== 'done' && s.phase !== 'over' && displayFrames < cap) {
    displayFrames++;
    if (wait > 0) { wait--; continue; }
    for (let k = 0; k < Math.max(1, speed); k++) {
      if (s.phase === 'done' || s.phase === 'over') break;
      world.step((events || []).filter((e) => e.f === s.frame));
    }
  }
  return { displayFrames, simFrames: s.frame, digest: digest(s), phase: s.phase };
}

export const displaySeconds = (frames, fps = 60) => Math.round((frames / fps) * 100) / 100;
