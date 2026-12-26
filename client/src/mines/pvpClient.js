// v71: the shared mine's heartbeat. Twice a second the page tells the server where you are standing and
// hears back who else is in the tunnels, whether someone is right in front of you with their back turned,
// and how your bug battle is going. One request at a time; a slow answer just skips a beat. The page eases the
// other miners between beats (miners.js), so the slower beat still looks smooth.
//
// It keeps quiet while the tab is hidden (nobody is looking, and the server clocks out a shift it has not heard
// from in a while) and beats again the moment the tab is shown. A bug battle is the exception: it needs the
// faster beat to play, and goes quiet for the server in 15 s.
import { behind, sees, touching } from '../../../server/engine/pvp-geometry.js';

export const PVP_TICK_MS = 500;
export const PVP_BATTLE_TICK_MS = 250; // while a bug battle is on screen

export function minerHint({ others = [], shield, ambush, challenge, challengeTarget, lunge }, pose, grid) {
  if (!others.length) return '';
  const count = `⛏ ${others.length} OTHER MINER${others.length > 1 ? 'S' : ''} DOWN HERE`;
  if (ambush || challenge || challengeTarget) return count;
  if (lunge) return `THE PICK HAS SEEN ${String(lunge.name).toUpperCase()} · SWING TO LUNGE`; // the Chimera Pickaxe (server/engine/chimera.js)
  const distance = (o) => Math.hypot(o.x - pose.x, o.y - pose.y);
  const miner = others.filter(o => sees(grid, pose, o)).sort((a, b) => distance(a) - distance(b))[0];
  if (!miner) return count;
  if (shield === 'greenhorn') return 'YOU HAVE NEW-MINER PROTECTION';
  if (shield === 'elevator') return 'YOU HAVE ELEVATOR PROTECTION';
  const name = miner.name.toUpperCase();
  if (miner.shield === 'greenhorn') return `${name} HAS NEW-MINER PROTECTION`;
  if (miner.shield === 'elevator') return `${name} HAS ELEVATOR PROTECTION`;
  if (miner.shield === 'battle') return `${name} IS IN A BATTLE`;
  if (miner.cooling) return `2-HOUR TRUCE WITH ${name}`;
  if (!behind(miner, pose)) return 'MEET FACE TO FACE TO CHALLENGE';
  return touching(pose, miner) ? 'STAY BEHIND THEM AND OUT OF SIGHT' : 'GET CLOSE BEHIND THEM TO ASSASSINATE';
}

const pageHidden = () => typeof document !== 'undefined' && document.hidden === true;
const onPageVisible = (fn) => {
  if (typeof document === 'undefined') return () => {};
  document.addEventListener('visibilitychange', fn);
  return () => document.removeEventListener('visibilitychange', fn);
};

export function createPvpClient({ send, pose, onView, onError, path = '/mines/pvp/tick', intervalMs = PVP_TICK_MS, fastMs = PVP_BATTLE_TICK_MS, fast = () => false, hidden = pageHidden, watchVisible = onPageVisible,
  paused = () => false, setTimer = setInterval, clearTimer = clearInterval, now = Date.now }) {
  let busy = false, inflight = null, fresh = true, stopped = false, failures = 0, lastAt = -Infinity;
  const beat = async () => {
    if (busy || stopped || paused()) return;
    const p = pose(); if (!p) return;
    busy = true; lastAt = now();
    inflight = (async () => {
      try {
        const view = await send(path, { ...p, ...(fresh ? { fresh: true } : {}) }); // the picnic beats the same way with its own path and pose
        fresh = false; failures = 0;
        if (!stopped) onView(view);
      } catch (e) {
        failures++;
        if (!stopped) onError?.(e, failures);
      } finally { busy = false; inflight = null; }
    })();
    return inflight;
  };
  const sync = async () => {
    if (inflight) await inflight.catch(() => {});
    await beat();
  };
  // The timer runs at the fast pace and the slow one skips: a battle can speed up without a new timer.
  const due = () => {
    if (stopped) return;
    const quick = fast();
    if (hidden() && !quick) return;
    if (quick || now() - lastAt >= intervalMs - fastMs / 2) beat();
  };
  const id = setTimer(due, Math.min(intervalMs, fastMs));
  const unwatch = watchVisible(() => { if (!hidden()) beat(); }); // back on the page: no waiting for the next beat
  return {
    beat, sync, due,
    /** The page restarted you at the elevator (a reload): say so on the next beat. */
    restart() { fresh = true; },
    dispose() { stopped = true; clearTimer(id); unwatch?.(); },
  };
}

/** Battle calls go straight through; the next heartbeat shows the result. */
export const pvpMove = (send, battleId, moves, have, extra) => send('/mines/pvp/move', { battleId, moves, have, ...(extra?.act ? { act: true } : {}), ...(extra?.swap !== undefined ? { swap: extra.swap } : {}) });
export const pvpAmbush = (send, target) => send('/mines/pvp/ambush', { target });
export const pvpChallenge = (send, action, id, bugs) => action === 'send'
  ? send('/mines/pvp/challenge', { target: id, bugs })
  : send(`/mines/pvp/challenge/${action}`, { challengeId: id, ...(bugs ? { bugs } : {}) });

/** The Chimera Pickaxe's lunge at a miner it has locked on to (the server checks reach, aim, rock and the cooldown). */
export const pvpLunge = (send, target) => send('/mines/pvp/lunge', { target });
export const pvpForfeit = (send) => send('/mines/pvp/forfeit', {});
/** Fight the wild bug you walked up to with one of your bugs (`bug`, its Barn id); `at` is the server's time when you met it. */
export const pvpWild = (send, wildId, bug, at) => send('/mines/pvp/wild', { wildId, bug, at });
/** A wild bug has come into view: it goes in your Bugdex. */
export const pvpSaw = (send, wildId) => send('/mines/pvp/saw', { wildId });
export const pvpJar = (send, battleId, have, jar) => send('/mines/pvp/jar', { battleId, have, ...(jar ? { jar } : {}) });
