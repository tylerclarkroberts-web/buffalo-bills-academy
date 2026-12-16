// The pick, search and unfinished cut belong to a connected miner. A socket
// handoff or restart keeps the pack, never the held input or a partial cut.
import { CHIMERA_MINE_MULT } from '../engine/chimera.js';
import { acidCart, firstAcidSeconds, firstAcidValue, SEEP_REACH } from './catalog.js';
import { clearLine, blocked, distance, inCamp, LIMIT, rimDistance } from './land.js';
import { lavaDistance } from './lava.js';

const sessions = new WeakMap();
const HOLD = 0.7, GRACE = 2;
export const acidWork = p => sessions.get(p);
export const dropPick = p => sessions.delete(p);
export const cutting = p => !!acidWork(p)?.cut?.active;
export const atCart = p => distance(p, acidCart) <= 5 && clearLine(p, acidCart);
export const validOrigin = n => !!n && Number.isFinite(n.x) && Number.isFinite(n.z) &&
  Math.abs(n.x) <= LIMIT && Math.abs(n.z) <= LIMIT && rimDistance(n.x, n.z) >= 0 && !inCamp(n);

export function equipPick(p, { rate = 1, chimera } = {}) {
  sessions.set(p, { seconds: firstAcidSeconds(rate * (chimera ? CHIMERA_MINE_MULT : 1)), chimera });
}

function available(n, t, sea) {
  return n.kind === 'acid' && !(n.until > t) && validOrigin(n) && !blocked(n.x, n.z, false, sea);
}
const busy = p => !p.hp || !p.partner.hp || p.hunt || p.target || p.duel || p.drill;
const near = (p, n, t, sea, extra = 0) =>
  !busy(p) && !p.safe && !p.hurt && !p.dodge && !p.swimming && !p.acid &&
  available(n, t, sea) && distance(p, n) <= SEEP_REACH + extra && clearLine(p, n, sea);

export function findAcid(p, h, nodes, t, sea, note) {
  const work = acidWork(p);
  if (!work) return;
  if (work.target) {
    delete work.target;
    return note(p.partner.name + ' comes back to your side.');
  }
  if (p.acid || h.acid) return note('Take the canister to the cart first.');
  if (busy(p)) return note('Your guide needs a breather.');
  let nearest, ready = Infinity;
  for (const n of nodes) {
    if (n.kind !== 'acid') continue;
    if (n.until > t) ready = Math.min(ready, n.until);
    if (available(n, t, sea) && (!nearest || distance(p, n) < distance(p, nearest))) nearest = n;
  }
  if (!nearest) {
    if (!Number.isFinite(ready)) return note('No seep above the waterline. Try after the tide turns.');
    const left = Math.ceil(ready - t);
    return note('All seeps dry. Next one in ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '.');
  }
  work.target = nearest;
  note(p.partner.name + ' has the scent. Follow along.');
}

export function acidMarker(p, h) {
  const n = p.acid || (p.safe && h.acid) ? acidCart : acidWork(p)?.target;
  if (!n) return;
  return { kind: n.kind, id: n.id, x: n.x, z: n.z, distance: Math.round(distance(p, n)),
    label: n === acidCart ? 'Mine cart' : 'First Acid',
    value: p.acid?.value ?? h.acid?.value ?? firstAcidValue(p.partner, n) };
}

// Keep the scout a few paces ahead. Round nearby rocks, prefer dry
// footing and wait facing the miner at the seep. No teleport or auto-walk.
export function leadToAcid(p, sea) {
  const work = acidWork(p), n = work?.target;
  if (!n || p.swimming || busy(p)) return;
  const gap = distance(p, n);
  if (gap < 4) {
    const side = Math.atan2(p.x - n.x, p.z - n.z) + 1.6;
    return { x: n.x + 1.8 * Math.sin(side), z: n.z + 1.8 * Math.cos(side), look: p };
  }
  const heading = Math.atan2(n.x - p.x, n.z - p.z), reach = Math.min(5.5, gap);
  for (const bend of [0, .42, -.42, .88, -.88, 1.35, -1.35, 1.7, -1.7]) {
    const yaw = heading + bend * (work.side || 1);
    const dest = { x: p.x + Math.sin(yaw) * reach, z: p.z + Math.cos(yaw) * reach, look: n };
    if (blocked(dest.x, dest.z, false, sea) || lavaDistance(dest.x, dest.z) < 1 || !clearLine(p, dest, sea)) continue;
    if (bend < 0) work.side = -(work.side || 1);
    return dest;
  }
}

export function swingPick(p, h, n, t, sea) {
  const work = acidWork(p);
  if (!work || h.acid || !n) return;
  const cut = work.cut, same = cut?.node === n && cut.x === n.x && cut.z === n.z && t <= cut.until + GRACE;
  if (!near(p, n, t, sea, same ? .4 : 0) || p.speed > .45) return;
  if (!same) work.cut = { node: n, x: n.x, z: n.z, elapsed: 0, last: t };
  else if (!cut.active || cut.until < t) cut.last = t;
  work.cut.active = true;
  work.cut.until = t + HOLD;
}

export function lowerPick(p, t) {
  const cut = acidWork(p)?.cut;
  if (cut?.active) {
    cut.active = false;
    cut.until = Math.min(t, cut.until);
  }
}

// Only simulation ticks advance work. Requests can sustain a hold, never
// add time or reserve a shared seep against another miner.
export function stepCut(p, h, t, sea, dt, chased, note) {
  const work = acidWork(p);
  if (!work) return;
  if (work.target && (!p.partner.hp || !available(work.target, t, sea))) {
    delete work.target;
    if (p.partner.hp) note('Somebody beat you there. Ask your guide for another seep.');
  }
  const cut = work.cut;
  if (!cut) return;
  const n = cut.node;
  if (chased || h.acid || t > cut.until + GRACE || n.x !== cut.x || n.z !== cut.z || !near(p, n, t, sea, .4)) {
    delete work.cut;
    return;
  }
  if (t > cut.until || p.speed > .45) lowerPick(p, t);
  if (!cut.active) return;
  p.sneaking = false;
  cut.elapsed += Math.min(dt, Math.max(0, t - cut.last));
  cut.last = t;
  if (cut.elapsed + 1e-6 < work.seconds) return;
  delete work.cut;
  delete work.target;
  p.acid = { origin: { x: n.x, z: n.z }, value: firstAcidValue(p.partner, n),
    ...(p.partner.lifetimePartner ? { lifetimePartner: true } : {}) };
  return n;
}

export function miningView(p) {
  const work = acidWork(p), cut = work?.cut;
  if (!cut) return;
  return { id: cut.node.id, x: cut.x, z: cut.z, seconds: work.seconds, progress: cut.elapsed / work.seconds,
    ...(!cut.active ? { paused: true } : {}) };
}
