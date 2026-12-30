// The pick, search and unfinished cut belong to a connected miner. A socket
// handoff or restart keeps the pack, never the held input or a partial cut.
import { randomInt } from 'node:crypto';
import { CHIMERA_MINE_MULT } from '../engine/chimera.js';
import { acidCart, drillArmValue, firstAcidSeconds, firstAcidValue, GEYSER_CHANCE, medic, SEEP_REACH } from './catalog.js';
import { clearLine, blocked, distance, inCamp, LIMIT, rimDistance } from './land.js';
import { lavaDistance } from './lava.js';

const sessions = new WeakMap();
const HOLD = 0.7, GRACE = 2;
export const acidWork = p => sessions.get(p);
// The fastest owned mine gear (× Chimera), for the HUD to show what is speeding up the cut.
export const pickRate = p => sessions.get(p)?.rate ?? 1;
export const dropPick = p => sessions.delete(p);
export const cutting = p => !!acidWork(p)?.cut?.active;
export const atCart = p => distance(p, acidCart) <= 5 && clearLine(p, acidCart);
export const validOrigin = n => !!n && Number.isFinite(n.x) && Number.isFinite(n.z) &&
  Math.abs(n.x) <= LIMIT && Math.abs(n.z) <= LIMIT && rimDistance(n.x, n.z) >= 0 && !inCamp(n);

export function equipPick(p, { rate = 1, chimera } = {}) {
  const total = rate * (chimera ? CHIMERA_MINE_MULT : 1);
  sessions.set(p, {
    seconds: firstAcidSeconds(total),
    rate: total,
    chimera,
    progress: new Map(),
    skipped: new Set(),
  });
}

const seepKey = (n) => `${n.id}:${n.x}:${n.z}:${n.until || 0}`;

function available(n, t, sea) {
  return n.kind === 'acid' && !(n.until > t) && validOrigin(n) && !blocked(n.x, n.z, false, sea);
}
const busy = p => !p.hp || !p.partner.hp || p.hunt || p.target || p.duel || p.drill || !!p.burned;
export function rollGeyser(rng = null) {
  const r = typeof rng === 'function' ? rng() : randomInt(1_000_000) / 1_000_000;
  return r < GEYSER_CHANCE;
}
const near = (p, n, t, sea, extra = 0) =>
  !busy(p) && !p.safe && !p.hurt && !p.dodge && !p.swimming && !p.acid &&
  available(n, t, sea) && distance(p, n) <= SEEP_REACH + extra && clearLine(p, n, sea);

function noSeepNote(nodes, t, note) {
  let ready = Infinity;
  for (const n of nodes) {
    if (n.kind === 'acid' && n.until > t) ready = Math.min(ready, n.until);
  }
  if (!Number.isFinite(ready)) return note('No seep above the waterline. Try after the tide turns.');
  const left = Math.ceil(ready - t);
  return note('All seeps dry. Next one in ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '.');
}

export function findAcid(p, h, nodes, t, sea, note) {
  const work = acidWork(p);
  if (!work) return;
  if (work.target) {
    delete work.target;
    work.skipped.clear();
    return note(p.partner.name + ' comes back to your side.');
  }
  if (p.acid || h.acid) return note('Take the canister to the cart first.');
  if (busy(p)) return note('Your guide needs a breather.');
  let nearest;
  for (const n of nodes) {
    if (available(n, t, sea) && (!nearest || distance(p, n) < distance(p, nearest))) nearest = n;
  }
  if (!nearest) return noSeepNote(nodes, t, note);
  work.skipped.clear();
  work.target = nearest;
  note(p.partner.name + ' has the scent. Follow along.');
}

export function nextAcid(p, h, nodes, t, sea, note) {
  const work = acidWork(p);
  if (!work) return;
  if (p.acid || h.acid) return note('Take the canister to the cart first.');
  if (busy(p)) return note('Your guide needs a breather.');
  const open = nodes.filter((n) => available(n, t, sea)).sort((a, b) => distance(p, a) - distance(p, b));
  if (!open.length) return noSeepNote(nodes, t, note);
  const current = work.target || open.find((n) => distance(p, n) <= 6);
  if (open.length === 1) {
    if (current && open[0] === current) return note('Only one active seep right now.');
    work.target = open[0];
    return note(p.partner.name + ' has the scent. Follow along.');
  }
  if (current) work.skipped.add(seepKey(current));
  let pick = open.find((n) => !work.skipped.has(seepKey(n)));
  if (!pick) {
    work.skipped.clear();
    if (current) work.skipped.add(seepKey(current));
    pick = open.find((n) => n !== current) || open[0];
  }
  work.target = pick;
  note(`${p.partner.name} catches another scent · ${Math.round(distance(p, pick))} m away.`);
}

export function acidMarker(p, h) {
  if (p.burned) {
    return { kind: 'medic', id: 'medic', x: medic.x, z: medic.z, distance: Math.round(distance(p, medic)), label: 'Nurse Hikari' };
  }
  const n = p.acid || (p.safe && h.acid) ? acidCart : acidWork(p)?.target;
  if (!n) return;
  return { kind: n.kind, id: n.id, x: n.x, z: n.z, distance: Math.round(distance(p, n)),
    label: n === acidCart ? 'Mine cart' : 'First Acid',
    ...(n !== acidCart && n.tier ? { tier: n.tier } : {}),
    value: p.acid ? drillArmValue(p.acid.value, p.acid.drill) : h.acid ? drillArmValue(h.acid.value, h.acid.drill) : drillArmValue(firstAcidValue(p.partner, n), p.drillArm && p.partner.hp) };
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
  if (!same) {
    const saved = work.progress.get(seepKey(n)) || 0;
    work.cut = { node: n, x: n.x, z: n.z, key: seepKey(n), elapsed: saved, last: t };
  } else if (!cut.active || cut.until < t) cut.last = t;
  work.cut.active = true;
  work.cut.until = t + HOLD;
  if (work.cut.auto) {
    // Back at the seep with the pick down: you and the bug drill together again.
    delete work.cut.auto;
    delete work.cut.threatened;
  }
}

export function lowerPick(p, t) {
  const cut = acidWork(p)?.cut;
  if (cut?.active) {
    cut.active = false;
    cut.until = Math.min(t, cut.until);
  }
}

// Only simulation ticks advance work. Requests can sustain a hold, never
// add time or reserve a shared seep against another miner. Partial progress
// stays saved per active seep until that seep is harvested or relocated.
// Drill Arm ("It does not stop when you do."): once the miner has started a seep, the bug with the Drill Arm
// stays at it and keeps drilling after the miner lets go, walks off or is chased off. The bug works at
// BUG_DRILL_RATE of the miner's own pace. A seep guard still posted near its seep threatens the lone bug, so
// the bug waits (progress kept) until the guards are lured or drawn away. Nothing runs while the miner is offline:
// the pick session is dropped on disconnect.
export const BUG_DRILL_RATE = 0.75;
export const GUARD_THREAT_M = 24;
const bugCanDrill = (p, h) => !!p.drillArm && !!p.partner?.hp && !!p.hp && !p.acid && !h.acid && !p.burned && !p.safe && !p.duel && !p.drill;

function finishCut(p, work, n, geyserRng, byBug) {
  work.progress.delete(seepKey(n));
  work.skipped.clear();
  delete work.cut;
  delete work.target;
  if (rollGeyser(geyserRng)) {
    return { node: n, geyser: true, byBug };
  }
  p.acid = { origin: { x: n.x, z: n.z }, value: firstAcidValue(p.partner, n),
    ...(p.drillArm && p.partner.hp ? { drill: true } : {}),
    ...(n.dangerMult > 1 ? { dangerMult: n.dangerMult } : {}),
    ...(p.partner.lifetimePartner ? { lifetimePartner: true } : {}) };
  return { node: n, geyser: false, byBug };
}

function stepBugCut(p, h, work, cut, n, t, sea, dt, guardNear, note, geyserRng) {
  if (!bugCanDrill(p, h) || !available(n, t, sea)) {
    // Bug knocked out, canister already in hand, burned, back in camp: the bug stops; progress stays saved.
    work.progress.set(cut.key, cut.elapsed);
    delete work.cut;
    if (!p.partner?.hp) note(p.partner.name + ' was knocked out and stopped drilling.');
    return;
  }
  const threatened = !!guardNear?.(n);
  if (threatened !== !!cut.threatened) {
    cut.threatened = threatened;
    note(threatened
      ? 'A seep guard is prowling near ' + p.partner.name + '. Your bug stops drilling until it is lured away.'
      : 'The guards are gone. ' + p.partner.name + ' goes back to drilling.');
  }
  if (threatened) {
    cut.last = t;
    return;
  }
  cut.elapsed += Math.min(dt, Math.max(0, t - cut.last)) * BUG_DRILL_RATE;
  cut.last = t;
  work.progress.set(cut.key, cut.elapsed);
  if (cut.elapsed + 1e-6 < work.seconds) return;
  return finishCut(p, work, n, geyserRng, true);
}
export function stepCut(p, h, t, sea, dt, chased, note, geyserRng = null, guardNear = null) {
  const work = acidWork(p);
  if (!work) return;
  if (work.target && (!p.partner.hp || !available(work.target, t, sea))) {
    work.progress.delete(seepKey(work.target));
    delete work.target;
    if (p.partner.hp) note('Somebody beat you there. Ask your guide for another seep.');
  }
  const cut = work.cut;
  if (!cut) return;
  const n = cut.node;
  const moved = n.x !== cut.x || n.z !== cut.z || seepKey(n) !== cut.key;
  if (moved) {
    work.progress.delete(cut.key);
    delete work.cut;
    return;
  }
  const minerHere = !chased && !h.acid && t <= cut.until + GRACE && near(p, n, t, sea, .4);
  if (cut.auto) {
    // The miner came back and is holding the pick again: swingPick cleared `auto`. Otherwise the bug carries on.
    if (minerHere && cut.active && t <= cut.until && p.speed <= .45) delete cut.auto;
    else return stepBugCut(p, h, work, cut, n, t, sea, dt, guardNear, note, geyserRng);
  }
  if (!minerHere) {
    if (cut.elapsed > 0 && bugCanDrill(p, h) && !h.acid) {
      cut.auto = true;
      cut.active = true;
      cut.last = t;
      note(p.partner.name + ' stays at the seep and keeps drilling with the Drill Arm.');
      return stepBugCut(p, h, work, cut, n, t, sea, dt, guardNear, note, geyserRng);
    }
    delete work.cut;
    return;
  }
  if (t > cut.until || p.speed > .45) lowerPick(p, t);
  if (!cut.active) return;
  p.sneaking = false;
  cut.elapsed += Math.min(dt, Math.max(0, t - cut.last));
  cut.last = t;
  work.progress.set(cut.key, cut.elapsed);
  if (cut.elapsed + 1e-6 < work.seconds) return;
  return finishCut(p, work, n, geyserRng, false);
}

export function miningView(p, nodes, t, sea, chased = false) {
  const work = acidWork(p);
  if (!work) return;
  const cut = work.cut;
  if (cut) {
    return { id: cut.node.id, x: cut.x, z: cut.z, seconds: work.seconds, progress: Math.min(0.999, cut.elapsed / work.seconds),
      ...(!cut.active ? { paused: true } : {}),
      ...(cut.auto ? { bug: true, ...(cut.threatened ? { paused: true, threatened: true } : {}) } : {}) };
  }
  if (!nodes || chased || busy(p) || p.hurt || p.dodge || p.swimming || p.acid || p.safe || !work.progress.size) return;
  for (const n of nodes) {
    if (!available(n, t, sea) || distance(p, n) > SEEP_REACH + 2.5) continue;
    const saved = work.progress.get(seepKey(n));
    if (saved > 0) {
      return { id: n.id, x: n.x, z: n.z, seconds: work.seconds,
        progress: Math.min(0.999, saved / work.seconds), paused: true };
    }
  }
}
