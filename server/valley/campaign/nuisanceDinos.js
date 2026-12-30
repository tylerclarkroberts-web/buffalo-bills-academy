// Roaming Nuisance Dinosaurs & Stealth Awareness System for Shaft 13 Campaign.
// Patrols across all 8 regions near camp approaches, quest objectives, and hidden Runes.

import { distance, inCamp } from '../land.js';
import { nearbyHide } from '../dinosaurField.js';
import { stealthStats } from './stealthGear.js';
import { isPerched, ROCK_NUISANCE_MAX_PULL, clampPullPoint } from '../treeRocks.js';
import { CAMPAIGN_NPCS } from './content.js';

const NPC_SANCTUARY_RADIUS = 8;
function nearFriendlyCampNpc(p) {
  return CAMPAIGN_NPCS.some((npc) => distance(p, npc) <= NPC_SANCTUARY_RADIUS);
}

const { sin, cos, atan2, min, max, PI } = Math;

export const NUISANCE_SPECIES = {
  compsognathus: {
    id: 'compsognathus',
    name: 'Compsognathus Pack',
    short: 'Compy Pack',
    speed: 4.8,
    sightRange: 24,
    sightHalfAngle: 0.86,
    hearingRange: 13,
    alertRate: 58,
    decayRate: 30,
    color: '#9ad468',
    scale: 0.72,
    fleeCostHp: 8,
    shooCostPartnerHp: 6,
    baseDistractChance: 0.58,
  },
  velociraptor: {
    id: 'velociraptor',
    name: 'Velociraptor Prowler',
    short: 'Raptor Prowler',
    speed: 5.4,
    sightRange: 30,
    sightHalfAngle: 0.84,
    hearingRange: 16,
    alertRate: 70,
    decayRate: 26,
    color: '#e69b42',
    scale: 1.0,
    fleeCostHp: 12,
    shooCostPartnerHp: 10,
    baseDistractChance: 0.48,
  },
  dilophosaurus: {
    id: 'dilophosaurus',
    name: 'Dilophosaurus Lurker',
    short: 'Dilo Lurker',
    speed: 4.4,
    sightRange: 32,
    sightHalfAngle: 0.92,
    hearingRange: 17,
    alertRate: 64,
    decayRate: 24,
    color: '#6ec7b8',
    scale: 1.15,
    fleeCostHp: 14,
    shooCostPartnerHp: 12,
    baseDistractChance: 0.44,
  },
  carnotaurus: {
    id: 'carnotaurus',
    name: 'Carnotaurus Stalker',
    short: 'Carno Stalker',
    speed: 5.8,
    sightRange: 37,
    sightHalfAngle: 0.80,
    hearingRange: 19,
    alertRate: 76,
    decayRate: 22,
    color: '#d95b4c',
    scale: 1.45,
    fleeCostHp: 16,
    shooCostPartnerHp: 15,
    baseDistractChance: 0.36,
  },
};

export const NUISANCE_GRACE_SECONDS = 10;
export const NUISANCE_SHOO_SECONDS = 20;

export const PATROL_DEFS = [
  {
    id: 'nd-marsh-compies',
    species: 'compsognathus',
    region: 0,
    guarding: 'Camp Chrono-9 approach & Rune II',
    waypoints: [
      { x: -120, z: 120 },
      { x: -152, z: 136 },
      { x: -146, z: 162 },
      { x: -116, z: 148 },
    ],
  },
  {
    id: 'nd-marsh-raptor',
    species: 'velociraptor',
    region: 0,
    guarding: 'Chrono-9 Harmonic Relay',
    waypoints: [
      { x: -162, z: 174 },
      { x: -188, z: 186 },
      { x: -178, z: 204 },
      { x: -158, z: 192 },
    ],
  },
  {
    id: 'nd-amber-compies',
    species: 'compsognathus',
    region: 1,
    guarding: 'Amberwood Nursery & Rune VI',
    waypoints: [
      { x: 118, z: 112 },
      { x: 144, z: 118 },
      { x: 148, z: 144 },
      { x: 122, z: 138 },
    ],
  },
  {
    id: 'nd-sea-raptor',
    species: 'velociraptor',
    region: 2,
    guarding: 'Surveyor Barge Zog-7 & Rune III',
    waypoints: [
      { x: -162, z: -136 },
      { x: -194, z: -152 },
      { x: -206, z: -178 },
      { x: -176, z: -170 },
    ],
  },
  {
    id: 'nd-gorge-dilo',
    species: 'dilophosaurus',
    region: 3,
    guarding: 'Room 37 Dead-Drop & Rune IX',
    waypoints: [
      { x: 166, z: -140 },
      { x: 198, z: -162 },
      { x: 218, z: -186 },
      { x: 186, z: -182 },
    ],
  },
  {
    id: 'nd-hollow-dilo',
    species: 'dilophosaurus',
    region: 4,
    guarding: 'New Gondwana Vault & Rune VII',
    waypoints: [
      { x: -344, z: 336 },
      { x: -374, z: 346 },
      { x: -366, z: 368 },
      { x: -342, z: 358 },
    ],
  },
  {
    id: 'nd-glass-dilo',
    species: 'dilophosaurus',
    region: 5,
    guarding: 'Glasswood Abbey Reagent & Rune IV',
    waypoints: [
      { x: 356, z: 282 },
      { x: 388, z: 312 },
      { x: 404, z: 338 },
      { x: 372, z: 322 },
    ],
  },
  {
    id: 'nd-glass-raptor',
    species: 'velociraptor',
    region: 5,
    guarding: 'Blackwater Bank & Rune XI',
    waypoints: [
      { x: 454, z: 218 },
      { x: 482, z: 228 },
      { x: 478, z: 248 },
      { x: 452, z: 238 },
    ],
  },
  {
    id: 'nd-salt-raptor',
    species: 'velociraptor',
    region: 6,
    guarding: 'Tabernacle Border & Rune V',
    waypoints: [
      { x: -336, z: -326 },
      { x: -366, z: -344 },
      { x: -362, z: -364 },
      { x: -334, z: -350 },
    ],
  },
  {
    id: 'nd-salt-carno',
    species: 'carnotaurus',
    region: 6,
    guarding: 'Bone Orchard Ribs & Rune X',
    waypoints: [
      { x: -430, z: -412 },
      { x: -460, z: -424 },
      { x: -454, z: -444 },
      { x: -428, z: -434 },
    ],
  },
  {
    id: 'nd-cinder-carno',
    species: 'carnotaurus',
    region: 7,
    guarding: 'Chrome Harvesters Drop-Pod & Rune VIII',
    waypoints: [
      { x: 362, z: -374 },
      { x: 394, z: -392 },
      { x: 388, z: -414 },
      { x: 358, z: -398 },
    ],
  },
  {
    id: 'nd-cinder-apex',
    species: 'carnotaurus',
    region: 7,
    guarding: 'Molting Grounds & VisitorDen Runes XII–XIII',
    waypoints: [
      { x: 444, z: -414 },
      { x: 478, z: -458 },
      { x: 506, z: -504 },
      { x: 468, z: -482 },
    ],
  },
];

// Pure stealth detection calculation so both server tick and automated tests can verify exact math.
export function computeDetectionRadii(spec, player, stealth, terrainCover = false) {
  // Walking upright is conspicuous. Crouching still helps, but gear never erases the cone.
  const sneakFactor = player.sneaking ? 0.55 : player.running ? 1.45 : 1.18;
  const stillFactor = (player.speed || 0) < 0.35 ? (player.sneaking ? 0.8 : 0.92) : 1.0;
  const coverFactor = terrainCover ? 0.68 : 1.0;

  const sightRange = spec.sightRange * stealth.detectionMult * sneakFactor * stillFactor * coverFactor;
  const hearFactor = player.sneaking ? 0.46 : player.running ? 1.55 : 1.22;
  const hearingRange = spec.hearingRange * stealth.detectionMult * hearFactor * stillFactor;
  return {
    sightRange: Number(sightRange.toFixed(2)),
    hearingRange: Number(hearingRange.toFixed(2)),
  };
}

export function evaluateDetection(dino, player, stealth, dt, terrainCover = false) {
  const spec = NUISANCE_SPECIES[dino.species];
  const d = distance(dino, player);
  const { sightRange, hearingRange } = computeDetectionRadii(spec, player, stealth, terrainCover);

  // Bearing from dino to player (Three.js valley convention: +x = sin(yaw), -z = cos(yaw))
  const bearing = atan2(player.x - dino.x, dino.z - player.z);
  const angleDiff = Math.abs(atan2(sin(bearing - dino.yaw), cos(bearing - dino.yaw)));
  const inSightCone = d <= sightRange && angleDiff <= spec.sightHalfAngle;
  const inHearing = d <= hearingRange;

  const detected = inSightCone || inHearing;
  const prevAlert = dino.alert || 0;
  let alert = prevAlert;
  if (detected) {
    const closeness = inSightCone
      ? max(0.35, 1.25 - d / max(1, sightRange))
      : max(0.45, 1.2 - d / max(1, hearingRange));
    const postureMult = player.sneaking ? 0.68 : player.running ? 1.6 : 1.28;
    alert = min(100, prevAlert + spec.alertRate * stealth.alertRateMult * closeness * postureMult * dt);
  } else {
    alert = max(0, prevAlert - spec.decayRate * dt);
  }

  const state = alert >= 100 ? 'spotted' : alert >= 25 ? 'suspicious' : 'patrol';
  return { detected, inSightCone, inHearing, alert, state, sightRange, hearingRange, distance: d };
}

export class NuisanceDinosaurManager {
  constructor() {
    this.dinos = PATROL_DEFS.map((def) => {
      const start = def.waypoints[0];
      const next = def.waypoints[1];
      return {
        ...def,
        x: start.x,
        z: start.z,
        yaw: atan2(next.x - start.x, start.z - next.z),
        wpIndex: 1,
        shooUntil: 0,
        // Per-player awareness state: { [playerId]: { alert: 0..100, state: 'patrol'|'suspicious'|'spotted' } }
        awareness: Object.create(null),
      };
    });
  }

  step(dt, t, players, profileOf, huntedByPredator = () => false) {
    // 1. Advance patrol positions (or walk toward a thrown-rock lure)
    for (const d of this.dinos) {
      const spec = NUISANCE_SPECIES[d.species];
      if (d.lured && t >= d.lured.until) d.lured = null;
      const target = d.lured || d.waypoints[d.wpIndex];
      const dist = distance(d, target);
      const speed = d.shooUntil > t ? spec.speed * 0.45 : d.lured ? spec.speed * 1.15 : spec.speed;
      if (d.lured) {
        if (dist > 1.3) {
          const bearing = atan2(target.x - d.x, d.z - target.z);
          const turn = atan2(sin(bearing - d.yaw), cos(bearing - d.yaw));
          d.yaw += max(-dt * 4.2, min(dt * 4.2, turn));
          const step = min(dist, speed * dt);
          d.x += sin(bearing) * step;
          d.z -= cos(bearing) * step;
        } else {
          // Pause and sniff around the landed rock.
          d.yaw += sin(t * 2.1) * dt * 0.9;
        }
      } else if (dist <= 0.8) {
        d.wpIndex = (d.wpIndex + 1) % d.waypoints.length;
      } else {
        const bearing = atan2(target.x - d.x, d.z - target.z);
        const turn = atan2(sin(bearing - d.yaw), cos(bearing - d.yaw));
        d.yaw += max(-dt * 3.8, min(dt * 3.8, turn));
        const step = min(dist, speed * dt);
        d.x += sin(bearing) * step;
        d.z -= cos(bearing) * step;
      }
    }

    // 2. Evaluate stealth detection for each active outdoor player
    for (const p of players) {
      if (!p || p.hp <= 0) continue;
      const exempt =
        p.safe ||
        inCamp(p) ||
        p.duel ||
        p.hunt ||
        p.target ||
        p.trainerBattle ||
        p.nuisanceEncounter ||
        huntedByPredator(p) ||
        p.swimming ||
        p.burned ||
        isPerched(p) ||
        nearFriendlyCampNpc(p) ||
        (p.inDialogueUntil || 0) > t ||
        (p.nuisanceGraceUntil || 0) > t;

      const h = profileOf(p);
      const stealth = stealthStats(h?.campaign);
      const terrainCover = Boolean(p.sneaking && nearbyHide(p));

      for (const d of this.dinos) {
        const prev = d.awareness[p.id] || { alert: 0, state: 'patrol' };
        if (exempt || d.shooUntil > t || distance(d, p) > 65) {
          if (prev.alert > 0) {
            const nextAlert = max(0, prev.alert - 35 * dt);
            d.awareness[p.id] = {
              alert: nextAlert,
              state: nextAlert >= 25 ? 'suspicious' : 'patrol',
            };
          }
          continue;
        }

        const res = evaluateDetection({ ...d, alert: prev.alert }, p, stealth, dt, terrainCover);
        d.awareness[p.id] = { alert: res.alert, state: res.state };

        if (res.state === 'spotted' && !p.nuisanceEncounter) {
          const spec = NUISANCE_SPECIES[d.species];
          const distractChance = Math.min(0.95, Number((spec.baseDistractChance + stealth.distractionBonus).toFixed(2)));
          p.nuisanceEncounter = {
            dinoId: d.id,
            species: d.species,
            name: spec.name,
            guarding: d.guarding,
            startedAt: t,
            distractChance,
            fleeCostHp: spec.fleeCostHp,
            shooCostPartnerHp: spec.shooCostPartnerHp,
            dinoX: d.x,
            dinoZ: d.z,
          };
          p.speed = 0;
          p.input = null;
          d.awareness[p.id] = { alert: 0, state: 'patrol' };
          break;
        }
      }
    }
  }

  hearRock(rock, radius, t) {
    const distracted = [];
    const targetPt = { x: rock.toX, z: rock.toZ };
    for (const d of this.dinos) {
      if (d.shooUntil > t) continue;
      if (distance(d, targetPt) > radius) continue;
      const dest = clampPullPoint(d.waypoints[0], targetPt, ROCK_NUISANCE_MAX_PULL);
      d.lured = { x: dest.x, z: dest.z, until: t + 8.5 };
      for (const pid of Object.keys(d.awareness)) {
        const prev = d.awareness[pid];
        if (!prev) continue;
        const nextAlert = max(0, prev.alert * 0.4);
        d.awareness[pid] = {
          alert: nextAlert,
          state: nextAlert >= 25 ? 'suspicious' : 'patrol',
        };
      }
      distracted.push(NUISANCE_SPECIES[d.species]?.name || d.species);
    }
    return distracted;
  }

  shoo(dinoId, t) {
    const d = this.dinos.find((a) => a.id === dinoId);
    if (d) {
      d.shooUntil = t + NUISANCE_SHOO_SECONDS;
      d.awareness = Object.create(null);
    }
  }

  viewFor(p, h, t) {
    const stealth = stealthStats(h?.campaign);
    const terrainCover = Boolean(p.sneaking && nearbyHide(p));
    const list = [];
    for (const d of this.dinos) {
      const dist = distance(d, p);
      if (dist > 140) continue;
      const spec = NUISANCE_SPECIES[d.species];
      const aw = d.awareness[p.id] || { alert: 0, state: 'patrol' };
      const radii = computeDetectionRadii(spec, p, stealth, terrainCover);
      list.push({
        id: d.id,
        species: d.species,
        name: spec.name,
        short: spec.short,
        x: Number(d.x.toFixed(2)),
        z: Number(d.z.toFixed(2)),
        yaw: Number(d.yaw.toFixed(3)),
        sightRange: radii.sightRange,
        sightHalfAngle: spec.sightHalfAngle,
        hearingRange: radii.hearingRange,
        alert: Math.round(aw.alert),
        state: d.shooUntil > t ? 'shooed' : aw.state,
        color: spec.color,
        scale: spec.scale,
      });
    }
    return list;
  }
}
