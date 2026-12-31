// Server-authoritative goats & goat-meat bait for Shaft 13.
// Small herds graze the open meadows, flee miners and predators, and can be taken
// down (a soft poof) for Goat Meat, which lures predators — including seep guards — away.
// Pure constants are also imported by the client.
import { blocked, clearLine, deepWater, distance, habitat, inCamp, nearestGround, region } from './land.js';
import { lavaDistance } from './lava.js';

export const MAX_MEAT = 2;
export const MEAT_SPOIL_SECONDS = 720; // 12 min of valley time; generous, just keeps a hoard from lasting forever
export const GOAT_TAKE_RANGE = 3.2;
export const GOAT_TAKE_COOLDOWN = 1.4;
export const MEAT_THROW_COOLDOWN = 2.4;
export const MEAT_MIN_DIST = 5;
export const MEAT_MAX_DIST = 28;
export const MEAT_DEFAULT_DIST = 16;
export const MEAT_SMELL_RADIUS = 46;
export const MEAT_PURSUIT_CHANCE = 0.8;
export const MEAT_FEED_SECONDS = 20;
export const MEAT_TRAVEL_TIMEOUT = 26;
export const MEAT_LIFETIME = 46; // seconds a landed piece stays appetising
export const MEAT_GUARD_MAX_PULL = 72;
export const MEAT_GUARD_COOLDOWN = 60; // after a guard finishes (or gives up on) meat, it ignores meat for a while // seep guards may leave their leash for meat (rocks: 34 m)
export const GOAT_RESPAWN_SECONDS = 150;
export const GOAT_FLEE_PLAYER = 9;
// Sneaking miners barely spook goats, so a careful sneak can close to take range (3.2 m).
export const GOAT_FLEE_SNEAK = 1.6;
export const GOAT_SNEAK_MEMORY = 1.5;
export const GOAT_FLEE_PREDATOR = 24;
export const HERDS_PER_REGION = 2;

const STEP_SIM_RADIUS = 260;

function hash(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function openGround(x, z) {
  if (inCamp({ x, z }) || Math.hypot(x, z) < 84) return false;
  if (blocked(x, z, false, 0) || deepWater(x, z, 0)) return false;
  if (lavaDistance(x, z) < 6) return false;
  return true;
}

// Deterministic herd homes: open, fairly flat ground in every region, spaced apart.
export const goatHerds = [];
{
  const candidates = [];
  for (let x = -540; x <= 540; x += 14) {
    for (let z = -540; z <= 540; z += 14) {
      if (!openGround(x, z)) continue;
      let flat = true;
      for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) {
        if (!openGround(x + dx, z + dz)) flat = false;
      }
      if (!flat) continue;
      const h = habitat(x, z);
      const score = h.meadow * 2 - h.jungle + hash(Math.round(x * 7 + z * 13)) * 0.6;
      candidates.push({ x, z, region: region(x, z), score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  for (let r = 0; r < 8; r++) {
    const chosen = [];
    for (const c of candidates) {
      if (c.region !== r) continue;
      if (goatHerds.some((g) => distance(g, c) < 95) || chosen.some((g) => distance(g, c) < 95)) continue;
      chosen.push(c);
      if (chosen.length >= HERDS_PER_REGION) break;
    }
    chosen.forEach((c, i) => {
      const seed = Math.round(c.x * 31 + c.z * 17) | 0;
      const size = 2 + Math.floor(hash(seed) * 3); // 2–4
      goatHerds.push({
        id: 'herd-' + r + '-' + i,
        x: c.x,
        z: c.z,
        region: r,
        size,
        seed,
      });
    });
  }
}

function spawnGoat(herd, slot, t) {
  const a = hash(herd.seed + slot * 101) * Math.PI * 2;
  const r = 1.5 + hash(herd.seed + slot * 37) * 3.5;
  const spot = nearestGround(herd.x + Math.sin(a) * r, herd.z + Math.cos(a) * r, 0);
  return {
    id: herd.id + '-g' + slot + '-' + Math.floor(t),
    herd: herd.id,
    slot,
    x: spot.x,
    z: spot.z,
    yaw: a,
    speed: 0,
    mode: 'graze',
    until: t + 2 + hash(herd.seed + slot) * 4,
    tx: spot.x,
    tz: spot.z,
    nextBleat: t + 6 + hash(herd.seed + slot * 7) * 14,
    bleatUntil: 0,
    coat: hash(herd.seed + slot * 53) < 0.22 ? 'brown' : hash(herd.seed + slot * 53) < 0.5 ? 'grey' : 'cream',
  };
}

export class Goats {
  constructor() {
    this.herds = goatHerds.map((h) => ({ ...h, goats: [], respawn: [] }));
    this.meat = [];
    this.poofs = [];
    this.serial = 0;
    this.started = false;
  }

  start(t) {
    if (this.started) return;
    this.started = true;
    for (const herd of this.herds) {
      for (let s = 0; s < herd.size; s++) herd.goats.push(spawnGoat(herd, s, t));
    }
  }

  all() {
    return this.herds.flatMap((h) => h.goats);
  }

  nearestGoat(p, range = GOAT_TAKE_RANGE) {
    let best = null;
    let bestD = range;
    for (const herd of this.herds) {
      if (distance(herd, p) > 60) continue;
      for (const g of herd.goats) {
        const d = distance(g, p);
        if (d <= bestD) {
          bestD = d;
          best = g;
        }
      }
    }
    return best;
  }

  poof(g, t, cause) {
    this.poofs.push({ id: 'poof-' + ++this.serial, x: Number(g.x.toFixed(2)), z: Number(g.z.toFixed(2)), at: t, cause });
  }

  removeGoat(g, t, cause) {
    const herd = this.herds.find((h) => h.id === g.herd);
    if (!herd) return;
    herd.goats = herd.goats.filter((q) => q !== g);
    herd.respawn.push({ slot: g.slot, at: t + GOAT_RESPAWN_SECONDS });
    this.poof(g, t, cause);
  }

  step(players, predators, t, dt, sea) {
    this.start(t);
    this.poofs = this.poofs.filter((q) => t - q.at < 2.2);
    for (const m of this.meat) {
      if (!m.landed && t >= m.landAt) m.landed = true;
    }
    this.meat = this.meat.filter((m) => t < m.expireAt && !m.eaten);

    for (const herd of this.herds) {
      // Respawn taken goats once the timer passes and nobody is standing on the spot.
      if (herd.respawn.length) {
        const still = [];
        for (const r of herd.respawn) {
          if (t >= r.at && !players.some((p) => distance(p, herd) < 30) && herd.goats.length < herd.size) {
            herd.goats.push(spawnGoat(herd, r.slot, t));
          } else still.push(r);
        }
        herd.respawn = still;
      }
      const active = players.some((p) => distance(p, herd) < STEP_SIM_RADIUS);
      if (!active) continue;
      for (const g of herd.goats) this.stepGoat(g, herd, players, predators, t, dt, sea);
    }
  }

  stepGoat(g, herd, players, predators, t, dt, sea) {
    let threat = null;
    let threatD = Infinity;
    for (const q of predators) {
      const d = distance(g, q);
      if (d < GOAT_FLEE_PREDATOR && d < threatD) {
        threat = q;
        threatD = d;
      }
    }
    if (!threat) {
      for (const p of players) {
        if (p.safe || p.hp <= 0) continue;
        // Sneak input arrives in short bursts and lapses when a miner pauses, so count a miner who
        // sneaked within the last moment as still sneaking.
        const sneaky = p.sneaking || (Number.isFinite(p.lastSneakedAt) && t - p.lastSneakedAt < GOAT_SNEAK_MEMORY);
        const range = sneaky ? GOAT_FLEE_SNEAK : GOAT_FLEE_PLAYER;
        const d = distance(g, p);
        if (d < range && d < threatD) {
          threat = p;
          threatD = d;
        }
      }
    }
    g.speed = 0;
    if (threat) {
      g.mode = 'flee';
      const away = Math.atan2(g.x - threat.x, g.z - threat.z);
      const run = threatD < GOAT_FLEE_PREDATOR && predators.includes(threat) ? 6.4 : 5.2;
      this.walk(g, g.x + Math.sin(away) * 6, g.z + Math.cos(away) * 6, run, dt, sea);
      g.until = t + 1.2;
      if (t > g.nextBleat - 4) g.bleatUntil = t + 0.9;
      return;
    }
    if (g.mode === 'flee') {
      g.mode = 'graze';
      g.until = t + 2;
    }
    if (t >= g.nextBleat) {
      g.bleatUntil = t + 1.0;
      g.nextBleat = t + 11 + Math.random() * 16;
    }
    if (g.mode === 'graze') {
      if (t >= g.until) {
        // Wander a little, staying near the herd home.
        const a = Math.random() * Math.PI * 2;
        const r = 2 + Math.random() * 6;
        const tx = herd.x + Math.sin(a) * r;
        const tz = herd.z + Math.cos(a) * r;
        if (openGround(tx, tz)) {
          g.tx = tx;
          g.tz = tz;
          g.mode = 'wander';
        } else g.until = t + 2;
      }
      return;
    }
    if (g.mode === 'wander') {
      const d = Math.hypot(g.tx - g.x, g.tz - g.z);
      if (d < 0.4) {
        g.mode = 'graze';
        g.until = t + 3 + Math.random() * 5;
        return;
      }
      this.walk(g, g.tx, g.tz, 1.25, dt, sea);
    }
  }

  walk(g, tx, tz, speed, dt, sea) {
    const dx = tx - g.x;
    const dz = tz - g.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) return;
    const step = Math.min(d, speed * dt);
    const nx = g.x + (dx / d) * step;
    const nz = g.z + (dz / d) * step;
    g.yaw = Math.atan2(dx, dz);
    if (blocked(nx, nz, false, sea) || lavaDistance(nx, nz) < 3) {
      // Blocked: veer sideways rather than stopping dead, especially while fleeing.
      for (const turn of [0.8, -0.8, 1.6, -1.6]) {
        const a = g.yaw + turn;
        const sx = g.x + Math.sin(a) * step;
        const sz = g.z + Math.cos(a) * step;
        if (!blocked(sx, sz, false, sea) && lavaDistance(sx, sz) >= 3) {
          g.x = sx;
          g.z = sz;
          g.yaw = a;
          g.speed = speed;
          return;
        }
      }
      if (g.mode !== 'flee') {
        g.mode = 'graze';
        g.until = 0;
      }
      return;
    }
    g.x = nx;
    g.z = nz;
    g.speed = speed;
  }

  view(p, t) {
    const goats = [];
    for (const herd of this.herds) {
      if (distance(herd, p) > 170) continue;
      for (const g of herd.goats) {
        if (distance(g, p) > 150) continue;
        goats.push({
          id: g.id,
          x: Number(g.x.toFixed(2)),
          z: Number(g.z.toFixed(2)),
          yaw: Number(g.yaw.toFixed(2)),
          speed: Number(g.speed.toFixed(2)),
          mode: g.mode,
          coat: g.coat,
          bleat: g.bleatUntil > t || undefined,
        });
      }
    }
    return {
      goats,
      meat: this.meat
        .filter((m) => distance({ x: m.toX, z: m.toZ }, p) < 110)
        .map((m) => ({
          id: m.id,
          fromX: m.fromX,
          fromZ: m.fromZ,
          toX: m.toX,
          toZ: m.toZ,
          flight: Math.max(0, Math.min(1, (t - m.start) / Math.max(0.1, m.landAt - m.start))),
          landed: m.landed,
          feeding: m.feeding || undefined,
        })),
      poofs: this.poofs
        .filter((q) => distance(q, p) < 120)
        .map((q) => ({ id: q.id, x: q.x, z: q.z, age: Number((t - q.at).toFixed(2)), cause: q.cause })),
    };
  }
}

export function ensureMeat(h, t) {
  if (!h) return 0;
  if (!Number.isFinite(h.goatMeat)) h.goatMeat = 0;
  h.goatMeat = Math.max(0, Math.min(MAX_MEAT, Math.floor(h.goatMeat)));
  if (h.goatMeat > 0) {
    if (!Number.isFinite(h.goatMeatAt)) h.goatMeatAt = t;
    else if (t - h.goatMeatAt > MEAT_SPOIL_SECONDS) {
      h.goatMeat = 0;
      delete h.goatMeatAt;
      return -1; // spoiled just now
    }
  } else delete h.goatMeatAt;
  return h.goatMeat;
}

function busyMiner(p) {
  return p.swimming || p.diving || p.duel || p.hunt || p.trainerBattle || p.nuisanceEncounter || p.tree;
}

export function takeGoat(p, h, goats, t, note) {
  if (!p || !h || p.hp <= 0) return false;
  if (p.burned) {
    note?.('Too burned to catch goats — crawl back to Nurse Hikari at camp.');
    return false;
  }
  if (p.safe || inCamp(p)) return false;
  if (busyMiner(p)) return false;
  if ((p.goatTakeCooldownUntil || 0) > t) return false;
  const count = ensureMeat(h, t);
  if (count >= MAX_MEAT) {
    note?.('Satchel full (' + MAX_MEAT + '/' + MAX_MEAT + ' Goat Meat).');
    return false;
  }
  const g = goats.nearestGoat(p, GOAT_TAKE_RANGE);
  if (!g) {
    note?.('Move closer to a goat.');
    return false;
  }
  goats.removeGoat(g, t, 'taken');
  h.goatMeat = Math.max(0, count) + 1;
  h.goatMeatAt = t;
  p.goatTakeCooldownUntil = t + GOAT_TAKE_COOLDOWN;
  note?.('Poof! The goat scampered off in a puff and left Goat Meat (' + h.goatMeat + '/' + MAX_MEAT + ').');
  goats.drops ??= [];
  return true;
}

export function throwMeat(p, h, m, t, sea, thrown, note, serialRef) {
  if (!p || !h || p.hp <= 0) return null;
  if (p.burned) {
    note?.('Too burned to throw — crawl back to Nurse Hikari at camp.');
    return null;
  }
  if (p.safe || inCamp(p)) {
    note?.('Save the Goat Meat for the wild.');
    return null;
  }
  if (busyMiner(p) && !p.tree) return null;
  if ((p.meatThrowCooldownUntil || 0) > t) return null;
  const count = ensureMeat(h, t);
  if (count <= 0) {
    note?.(count < 0 ? 'Your Goat Meat spoiled. Find another goat.' : 'No Goat Meat · Take a goat from a meadow herd.');
    return null;
  }
  let dx, dz;
  if (Number.isFinite(m?.x) && Number.isFinite(m?.z)) {
    dx = m.x - p.x;
    dz = m.z - p.z;
    const raw = Math.hypot(dx, dz);
    if (raw < 0.01) {
      dx = Math.sin(p.yaw) * MEAT_DEFAULT_DIST;
      dz = -Math.cos(p.yaw) * MEAT_DEFAULT_DIST;
    } else {
      const c = Math.max(MEAT_MIN_DIST, Math.min(MEAT_MAX_DIST, raw));
      dx = (dx / raw) * c;
      dz = (dz / raw) * c;
    }
  } else {
    const dist = Number.isFinite(m?.dist) ? Math.max(MEAT_MIN_DIST, Math.min(MEAT_MAX_DIST, m.dist)) : MEAT_DEFAULT_DIST;
    dx = Math.sin(p.yaw) * dist;
    dz = -Math.cos(p.yaw) * dist;
  }
  const dest = nearestGround(p.x + dx, p.z + dz, sea);
  const travel = Math.hypot(dest.x - p.x, dest.z - p.z);
  const flight = Math.max(0.35, Math.min(0.9, 0.25 + travel * 0.025));
  h.goatMeat = count - 1;
  if (h.goatMeat <= 0) delete h.goatMeatAt;
  p.meatThrowCooldownUntil = t + MEAT_THROW_COOLDOWN;
  const piece = {
    id: 'meat-' + ++serialRef.value,
    owner: p.id,
    fromX: Number(p.x.toFixed(2)),
    fromZ: Number(p.z.toFixed(2)),
    toX: Number(dest.x.toFixed(2)),
    toZ: Number(dest.z.toFixed(2)),
    start: t,
    landAt: t + flight,
    expireAt: t + flight + MEAT_LIFETIME,
    landed: false,
  };
  thrown.push(piece);
  return piece;
}

export function meatView(p, h, goats, t) {
  const count = Math.max(0, ensureMeat(h, t));
  const near =
    !p.safe && !p.burned && !p.tree && !p.swimming && !p.diving && count < MAX_MEAT ? goats.nearestGoat(p, GOAT_TAKE_RANGE) : null;
  return {
    count,
    max: MAX_MEAT,
    cooldown: Math.max(0, Number(((p.meatThrowCooldownUntil || 0) - t).toFixed(2))),
    spoilIn: count > 0 && Number.isFinite(h.goatMeatAt) ? Math.max(0, Math.ceil(MEAT_SPOIL_SECONDS - (t - h.goatMeatAt))) : 0,
    goat: near ? { id: near.id, x: Number(near.x.toFixed(2)), z: Number(near.z.toFixed(2)) } : null,
  };
}

// Find goats: the partner bug leads the miner to the nearest live goat, the same way Find acid
// leads to a seep. The lead lives only for this connection (never saved) and ends when the miner
// reaches the goat, asks for something else, or the goat is gone.
const goatLeads = new WeakMap();
export const GOAT_LEAD_ARRIVE = 10; // metres: just before a walking miner (9 m) spooks the goat
export const goatLead = (p) => goatLeads.get(p);
export const dropGoatLead = (p) => goatLeads.delete(p);

const goatBusy = (p) => !p.hp || !p.partner?.hp || p.hunt || p.target || p.duel || p.drill || !!p.burned;

function leadableGoats(p, goats) {
  return goats.all().sort((a, b) => distance(p, a) - distance(p, b));
}

export function findGoats(p, goats, note, { next = false } = {}) {
  const lead = goatLeads.get(p);
  if (!next && lead) {
    goatLeads.delete(p);
    return note(p.partner.name + ' comes back to your side.');
  }
  if (goatBusy(p)) return note('Your guide needs a breather.');
  const open = leadableGoats(p, goats);
  if (!open.length) return note('No goats out grazing right now.');
  let pick;
  if (next && lead) {
    const i = open.findIndex((g) => g.id === lead.id);
    if (open.length === 1 && i === 0) return note('Only one goat out right now.');
    pick = open[(i + 1) % open.length];
    if (pick.id === lead.id) pick = open.find((g) => g.id !== lead.id);
  } else {
    pick = open[0];
  }
  goatLeads.set(p, { id: pick.id, side: lead?.side || 1 });
  note(next
    ? `${p.partner.name} catches another scent · ${Math.round(distance(p, pick))} m away.`
    : p.partner.name + ' has the scent. Follow along.');
}

// Called every simulation tick. Ends the lead cleanly.
export function stepGoatLead(p, goats, note) {
  const lead = goatLeads.get(p);
  if (!lead) return;
  const g = goats.all().find((q) => q.id === lead.id);
  if (!g) {
    goatLeads.delete(p);
    if (p.partner?.hp) note('That goat is gone. Ask ' + p.partner.name + ' for another.');
    return;
  }
  if (!p.partner?.hp || p.burned) {
    goatLeads.delete(p);
    return;
  }
  if (distance(p, g) <= GOAT_LEAD_ARRIVE) {
    goatLeads.delete(p);
    note('There. A goat. Sneak in close and take it gently.');
  }
}

export function goatMarker(p, goats) {
  const lead = goatLeads.get(p);
  if (!lead) return;
  const g = goats.all().find((q) => q.id === lead.id);
  if (!g) return;
  return { kind: 'goat', id: g.id, x: g.x, z: g.z, distance: Math.round(distance(p, g)), label: 'Goat' };
}

// Same scouting walk as leadToAcid: a few paces ahead, around rocks, waiting beside the goat.
export function leadToGoat(p, goats, sea) {
  const lead = goatLeads.get(p);
  if (!lead || p.swimming || goatBusy(p)) return;
  const n = goats.all().find((q) => q.id === lead.id);
  if (!n) return;
  const gap = distance(p, n);
  if (gap < 4) {
    const side = Math.atan2(p.x - n.x, p.z - n.z) + 1.6;
    return { x: n.x + 1.8 * Math.sin(side), z: n.z + 1.8 * Math.cos(side), look: p };
  }
  const heading = Math.atan2(n.x - p.x, n.z - p.z), reach = Math.min(5.5, gap);
  for (const bend of [0, .42, -.42, .88, -.88, 1.35, -1.35, 1.7, -1.7]) {
    const yaw = heading + bend * (lead.side || 1);
    const dest = { x: p.x + Math.sin(yaw) * reach, z: p.z + Math.cos(yaw) * reach, look: n };
    if (blocked(dest.x, dest.z, false, sea) || lavaDistance(dest.x, dest.z) < 1 || !clearLine(p, dest, sea)) continue;
    if (bend < 0) lead.side = -(lead.side || 1);
    return dest;
  }
}

export { clearLine };
