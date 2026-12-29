// Server-authoritative intermittent rare spawns for Shaft 13's Legendary Titans.
// Only one legendary roams the valley at a time, for a limited active window,
// followed by personal + global quiet cooldowns so appearances stay rare events.
import { species } from './catalog.js';
import { regions } from './land.js';

export const LEGENDARY_CONFIG = {
  dynastes: {
    minLevel: 25,
    maxLevel: 27,
    weight: 48,
    activeDuration: 420,
    cooldownMin: 1800,
    cooldownMax: 3000,
    hpMult: 2.35,
    dmgMult: 1.55,
    chaseSpeed: 6.4,
    aggroRange: 26,
    openSeconds: 1.35,
    chainCooldown: 0.32,
    restCooldown: 1.65,
    rarest: false,
    label: 'Legendary Titan',
    emergeCue: 'Heavy tremors shake Fern Hollow — Hercules Titan has surfaced!',
    retreatCue: 'The tremors subside. Hercules Titan burrowed back beneath Fern Hollow.',
  },
  goliathscorpio: {
    minLevel: 26,
    maxLevel: 29,
    weight: 36,
    activeDuration: 390,
    cooldownMin: 2400,
    cooldownMax: 3900,
    hpMult: 2.6,
    dmgMult: 1.75,
    chaseSpeed: 6.8,
    aggroRange: 28,
    openSeconds: 1.25,
    chainCooldown: 0.28,
    restCooldown: 1.5,
    rarest: false,
    label: 'Legendary Titan',
    emergeCue: 'Volcanic cracks hiss along Cinder Ridge — Dread Emperor is hunting!',
    retreatCue: 'Cinder Ridge goes quiet. Dread Emperor slipped back into the basalt.',
  },
  acidpulex: {
    minLevel: 28,
    maxLevel: 32,
    weight: 16,
    activeDuration: 330,
    cooldownMin: 3600,
    cooldownMax: 5400,
    hpMult: 3.1,
    dmgMult: 2.05,
    chaseSpeed: 7.6,
    aggroRange: 32,
    openSeconds: 1.15,
    chainCooldown: 0.24,
    restCooldown: 1.35,
    rarest: true,
    label: 'Apex Legendary · Acid Mutation',
    emergeCue: 'CORROSIVE SCREECH IN RED GORGE — the Acidblood Flea crawled up from the acid mines!',
    retreatCue: 'The acid hiss fades. Acidblood Flea vanished back into the mine fissures.',
  },
};

export const LEGENDARY_IDS = Object.keys(LEGENDARY_CONFIG);
export const EMERGE_CHANCE = 0.38;
export const CHECK_INTERVAL = [360, 660];
export const QUIET_COOLDOWN = [720, 1320];

const between = ([lo, hi], rng) => lo + rng() * (hi - lo);

export function legendaryLevel(id, roll) {
  const cfg = LEGENDARY_CONFIG[id];
  if (!cfg) return 25;
  const span = cfg.maxLevel - cfg.minLevel + 1;
  return Math.min(cfg.maxLevel, cfg.minLevel + Math.floor(Math.max(0, Math.min(0.999999, roll)) * span));
}

export function ensureLegendaryState(doc, t, rng = Math.random) {
  if (!doc.legendary || typeof doc.legendary !== 'object') {
    doc.legendary = {
      activeId: null,
      expiresAt: 0,
      nextCheckAt: t + 180 + rng() * 240,
      cooldowns: {},
    };
  }
  doc.legendary.cooldowns ??= {};
  return doc.legendary;
}

export function pickWeightedLegendary(cooldowns, t, rng = Math.random) {
  const eligible = LEGENDARY_IDS.filter((id) => !((cooldowns?.[id] || 0) > t));
  if (!eligible.length) return null;
  const total = eligible.reduce((sum, id) => sum + LEGENDARY_CONFIG[id].weight, 0);
  let r = rng() * total;
  for (const id of eligible) {
    r -= LEGENDARY_CONFIG[id].weight;
    if (r <= 0) return id;
  }
  return eligible[eligible.length - 1];
}

export function retireLegendary(doc, w, t, rng = Math.random) {
  const state = ensureLegendaryState(doc, t, rng);
  const cfg = LEGENDARY_CONFIG[w.species];
  if (state.activeId === w.id) {
    state.activeId = null;
    state.expiresAt = 0;
    state.nextCheckAt = t + between(QUIET_COOLDOWN, rng);
  }
  if (cfg) {
    state.cooldowns[w.species] = t + cfg.cooldownMin + rng() * (cfg.cooldownMax - cfg.cooldownMin);
  }
  w.hidden = true;
  w.respawn = 0;
  w.cycle++;
}

export function stepLegendaries(doc, wilds, players, t, spawnWild, notifyAll, rng = Math.random) {
  const state = ensureLegendaryState(doc, t, rng);
  if (state.activeId) {
    const w = wilds.find((a) => a.id === state.activeId);
    if (!w || w.hidden) {
      state.activeId = null;
      state.expiresAt = 0;
      return false;
    }
    // Never despawn a legendary while a miner is actively fighting or claiming it.
    if (t >= state.expiresAt && !w.owner && !w.aggro) {
      const cfg = LEGENDARY_CONFIG[w.species];
      retireLegendary(doc, w, t, rng);
      if (cfg) notifyAll?.(cfg.retreatCue);
      return true;
    }
    return false;
  }

  if (t < state.nextCheckAt) return false;
  // Don't waste rare legendary windows when nobody is in Shaft 13.
  if (!players.length) {
    state.nextCheckAt = t + 60;
    return false;
  }

  if (rng() >= EMERGE_CHANCE) {
    state.nextCheckAt = t + between(CHECK_INTERVAL, rng);
    return true;
  }

  const chosen = pickWeightedLegendary(state.cooldowns, t, rng);
  if (!chosen) {
    state.nextCheckAt = t + between(CHECK_INTERVAL, rng);
    return true;
  }

  const w = wilds.find((a) => a.species === chosen);
  if (!w) {
    state.nextCheckAt = t + between(CHECK_INTERVAL, rng);
    return false;
  }

  const cfg = LEGENDARY_CONFIG[chosen];
  w.respawn = 0;
  spawnWild(w);
  w.hidden = false;
  state.activeId = w.id;
  state.expiresAt = t + cfg.activeDuration;
  notifyAll?.(cfg.emergeCue);
  return true;
}

export function activeLegendaryView(doc, wilds, t) {
  const state = doc.legendary;
  if (!state?.activeId) return null;
  const w = wilds.find((a) => a.id === state.activeId);
  if (!w || w.hidden || !w.home) return null;
  const s = species[w.species];
  const cfg = LEGENDARY_CONFIG[w.species];
  if (!s || !cfg) return null;
  return {
    id: w.id,
    species: w.species,
    name: s.name,
    area: s.area,
    regionName: regions[s.area],
    level: w.level,
    remaining: Math.max(0, Math.ceil(state.expiresAt - t)),
    x: Math.round(w.x),
    z: Math.round(w.z),
    rarest: cfg.rarest,
    label: cfg.label,
  };
}
