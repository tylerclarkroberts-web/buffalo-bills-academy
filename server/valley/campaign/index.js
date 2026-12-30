// Core Shaft 13 Campaign Engine & Backwards-Compatible Save State.

import { distance, inCamp, nearestGround, LIMIT } from '../land.js';
import { materials } from '../catalog.js';
import {
  SNEAK_GEAR,
  SNEAK_GEAR_BY_ID,
  MATERIAL_TRADE_COST,
  MATERIAL_TRADE_SCRIP,
  STARTING_SCRIP,
  stealthStats,
} from './stealthGear.js';
import { GRAPPLE_GUN_ID, GRAPPLE_GUN_COST } from '../grapple.js';
import { SCATTERED_RUNES, RUNES_BY_ID, RUNE_SCRIP_REWARD, FULL_COSMIC_LEASE_TEXT } from './runes.js';
import {
  FACTIONS,
  FACTIONS_BY_ID,
  CAMPAIGN_NPCS,
  NPCS_BY_ID,
  STEALTH_OBJECTIVES,
  OBJECTIVES_BY_ID,
  QUESTS,
  QUESTS_BY_ID,
  DIALOGUES,
} from './content.js';
import { NUISANCE_GRACE_SECONDS } from './nuisanceDinos.js';

export {
  SNEAK_GEAR,
  SNEAK_GEAR_BY_ID,
  stealthStats,
  SCATTERED_RUNES,
  RUNES_BY_ID,
  FULL_COSMIC_LEASE_TEXT,
  FACTIONS,
  CAMPAIGN_NPCS,
  STEALTH_OBJECTIVES,
  QUESTS,
  DIALOGUES,
};

export function defaultCampaign() {
  const factions = {};
  for (const f of FACTIONS) factions[f.id] = 0;
  return {
    act: 0,
    scrip: STARTING_SCRIP,
    activeQuests: ['mq-prologue', 'sq-thirteen-runes'],
    completedQuests: [],
    completedObjectives: [],
    flags: {},
    factions,
    runes: [],
    discoveredCamps: ['camp-zero'],
    allies: [],
    ownedGear: [],
    equippedGear: [],
    grappleGun: false,
    trackedId: null,
    landlordUnlocked: false,
    masterTimePunch: false,
  };
}

export function ensureCampaign(h) {
  if (!h.campaign || typeof h.campaign !== 'object') {
    h.campaign = defaultCampaign();
    return h.campaign;
  }
  const c = h.campaign;
  if (!Number.isInteger(c.act) || c.act < 0) c.act = 0;
  if (!Number.isFinite(c.scrip) || c.scrip < 0) c.scrip = STARTING_SCRIP;
  if (!Array.isArray(c.activeQuests)) c.activeQuests = ['mq-prologue', 'sq-thirteen-runes'];
  if (!Array.isArray(c.completedQuests)) c.completedQuests = [];
  if (!Array.isArray(c.completedObjectives)) c.completedObjectives = [];
  if (!c.flags || typeof c.flags !== 'object' || Array.isArray(c.flags)) c.flags = {};
  if (!c.factions || typeof c.factions !== 'object' || Array.isArray(c.factions)) c.factions = {};
  for (const f of FACTIONS) {
    if (!Number.isFinite(c.factions[f.id])) c.factions[f.id] = 0;
  }
  if (!Array.isArray(c.runes)) c.runes = [];
  if (!Array.isArray(c.discoveredCamps)) c.discoveredCamps = ['camp-zero'];
  if (!Array.isArray(c.allies)) c.allies = [];
  if (!Array.isArray(c.ownedGear)) c.ownedGear = [];
  if (!Array.isArray(c.equippedGear)) c.equippedGear = [];
  if (typeof c.grappleGun !== 'boolean') c.grappleGun = false;
  if (typeof c.landlordUnlocked !== 'boolean') c.landlordUnlocked = c.runes.length >= SCATTERED_RUNES.length;
  if (typeof c.masterTimePunch !== 'boolean') c.masterTimePunch = c.landlordUnlocked;
  // The Prologue only completes through Foreman Heeshee at Camp Zero, who
  // could not be targeted in camp. Anyone who finished a later main quest
  // clearly got past it, so close it out (with its reward) once.
  if (
    c.activeQuests.includes('mq-prologue') &&
    !c.completedQuests.includes('mq-prologue') &&
    c.completedQuests.some((id) => id.startsWith('mq-1-'))
  ) {
    c.completedQuests.push('mq-prologue');
    c.activeQuests = c.activeQuests.filter((id) => id !== 'mq-prologue');
    c.scrip += QUESTS_BY_ID['mq-prologue'].rewardScrip || 0;
    if (c.act < 1) c.act = 1;
  }
  return c;
}

export function validCampaign(h) {
  if (h.campaign === undefined || h.campaign === null) return true; // Backwards-compatible with legacy valley.json saves
  const c = h.campaign;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  if (!Number.isInteger(c.act) || c.act < 0 || c.act > 6) return false;
  if (!Number.isFinite(c.scrip) || c.scrip < 0 || c.scrip > 1_000_000) return false;
  if (!Array.isArray(c.activeQuests) || !c.activeQuests.every((id) => typeof id === 'string' && Object.hasOwn(QUESTS_BY_ID, id))) return false;
  if (!Array.isArray(c.completedQuests) || !c.completedQuests.every((id) => typeof id === 'string' && Object.hasOwn(QUESTS_BY_ID, id))) return false;
  if (!Array.isArray(c.completedObjectives) || !c.completedObjectives.every((id) => typeof id === 'string' && Object.hasOwn(OBJECTIVES_BY_ID, id))) return false;
  if (!c.flags || typeof c.flags !== 'object' || Array.isArray(c.flags)) return false;
  if (!c.factions || typeof c.factions !== 'object' || Array.isArray(c.factions)) return false;
  if (!Object.entries(c.factions).every(([k, v]) => Object.hasOwn(FACTIONS_BY_ID, k) && Number.isFinite(v))) return false;
  if (!Array.isArray(c.runes) || new Set(c.runes).size !== c.runes.length || !c.runes.every((id) => Object.hasOwn(RUNES_BY_ID, id))) return false;
  if (!Array.isArray(c.discoveredCamps) || !c.discoveredCamps.every((id) => Object.hasOwn(FACTIONS_BY_ID, id))) return false;
  if (!Array.isArray(c.allies) || !c.allies.every((a) => typeof a === 'string')) return false;
  if (!Array.isArray(c.ownedGear) || !c.ownedGear.every((id) => Object.hasOwn(SNEAK_GEAR_BY_ID, id))) return false;
  if (!Array.isArray(c.equippedGear) || !c.equippedGear.every((id) => Object.hasOwn(SNEAK_GEAR_BY_ID, id))) return false;
  if (c.grappleGun !== undefined && typeof c.grappleGun !== 'boolean') return false; // Legacy saves omit it
  return true;
}

function addUnique(list, value) {
  if (!list.includes(value)) list.push(value);
}

function advanceTrackedQuest(c, completedId, preferredNext) {
  if (c.trackedId !== completedId) return;
  if (preferredNext && c.activeQuests.includes(preferredNext)) {
    c.trackedId = preferredNext;
    return;
  }
  const nextMain = c.activeQuests.find((id) => id.startsWith('mq-'));
  c.trackedId = nextMain || null;
}

function applyEffects(c, effects, note, onceKey = null) {
  if (!effects) return;
  const alreadyClaimed = !!(onceKey && c.flags[onceKey]);
  if (onceKey) c.flags[onceKey] = true;
  if (effects.flag) c.flags[effects.flag] = true;
  if (effects.flag2) c.flags[effects.flag2] = true;
  if (!alreadyClaimed) {
    if (effects.scrip) {
      c.scrip += effects.scrip;
      note?.('+' + effects.scrip + ' Valley Scrip');
    }
    if (effects.faction) {
      const [fid, delta] = effects.faction;
      if (Object.hasOwn(FACTIONS_BY_ID, fid)) c.factions[fid] = (c.factions[fid] || 0) + delta;
    }
    if (effects.faction2) {
      const [fid, delta] = effects.faction2;
      if (Object.hasOwn(FACTIONS_BY_ID, fid)) c.factions[fid] = (c.factions[fid] || 0) + delta;
    }
  }
  if (effects.discoverCamp && Object.hasOwn(FACTIONS_BY_ID, effects.discoverCamp)) {
    addUnique(c.discoveredCamps, effects.discoverCamp);
  }
  if (effects.ally) addUnique(c.allies, effects.ally);
  if (Number.isInteger(effects.setAct) && effects.setAct > c.act) c.act = effects.setAct;
  let completedId = null;
  if (effects.completeQuest && Object.hasOwn(QUESTS_BY_ID, effects.completeQuest)) {
    const qid = effects.completeQuest;
    if (!c.completedQuests.includes(qid)) {
      c.completedQuests.push(qid);
      c.activeQuests = c.activeQuests.filter((id) => id !== qid);
      const q = QUESTS_BY_ID[qid];
      if (q.rewardScrip) c.scrip += q.rewardScrip;
      completedId = qid;
      note?.('Quest complete: ' + q.title + (q.rewardScrip ? ' · +' + q.rewardScrip + ' Scrip' : ''));
    }
  }
  if (effects.startQuest && Object.hasOwn(QUESTS_BY_ID, effects.startQuest)) {
    const qid = effects.startQuest;
    if (!c.completedQuests.includes(qid)) {
      addUnique(c.activeQuests, qid);
      // Keep trackedId opt-in so default valley guide stays intact
    }
  }
  if (completedId) advanceTrackedQuest(c, completedId, effects.startQuest);
}

export function campaignGuide(h) {
  const c = h?.campaign && typeof h.campaign === 'object' ? h.campaign : defaultCampaign();
  // Until the miner picks (or clears) a track, the compass follows the current
  // main quest instead of the County Inspector intro, so new miners are pointed
  // at Foreman Heeshee and then along Act I. Read-only: nothing is saved.
  let trackedId = c.trackedId;
  if (!trackedId && !c.flags?.compassCleared) {
    trackedId =
      (c.activeQuests || []).find((id) => id.startsWith('mq-') && !(c.completedQuests || []).includes(id)) ||
      ((c.activeQuests || []).includes('sq-thirteen-runes') ? 'sq-thirteen-runes' : null);
  }
  if (!trackedId) return null;
  if (Object.hasOwn(QUESTS_BY_ID, trackedId)) {
    const q = QUESTS_BY_ID[trackedId];
    if (c.completedQuests.includes(q.id)) return null;
    if (q.id === 'sq-thirteen-runes') {
      const nextRune = SCATTERED_RUNES.find((r) => !c.runes.includes(r.id));
      if (!nextRune) return null;
      return { id: nextRune.id, x: nextRune.x, z: nextRune.z, label: 'Rune ' + nextRune.numeral + ' · ' + nextRune.regionName };
    }
    return { id: q.id, x: q.target.x, z: q.target.z, label: q.target.label };
  }
  if (Object.hasOwn(RUNES_BY_ID, trackedId)) {
    const r = RUNES_BY_ID[trackedId];
    if (c.runes.includes(r.id)) return null;
    return { id: r.id, x: r.x, z: r.z, label: 'Rune ' + r.numeral + ' · ' + r.name };
  }
  return null;
}

export function campaignAction(h, p, m, t, nuisanceDinos, note) {
  const c = ensureCampaign(h);

  // 1. Resolve Nuisance Dinosaur Encounter
  if (m.act === 'campaignNuisanceResolve') {
    const enc = p.nuisanceEncounter;
    if (!enc) return false;
    const choice = m.choice;
    if (!['distract', 'flee', 'shoo'].includes(choice)) return false;

    if (choice === 'distract') {
      // Deterministic roll seeded by time + player position so tests & gameplay are fair and predictable
      const roll = typeof m._testRoll === 'number' ? m._testRoll : ((Math.sin(t * 17.3 + p.x * 0.7) + 1) / 2);
      if (roll <= enc.distractChance) {
        c.scrip += 10;
        note?.('Slipped past the ' + enc.name + ' cleanly! +10 Valley Scrip');
      } else {
        const loss = Math.max(4, Math.round(enc.fleeCostHp * 0.6));
        p.hp = Math.max(10, p.hp - loss);
        note?.('Distraction fizzled! ' + enc.name + ' nipped you (-' + loss + ' HP) as you broke free.');
      }
    } else if (choice === 'flee') {
      p.hp = Math.max(10, p.hp - enc.fleeCostHp);
      // Nudge player 14m away from the dinosaur, clamped to safe walkable ground
      const dx = p.x - enc.dinoX;
      const dz = p.z - enc.dinoZ;
      const len = Math.hypot(dx, dz) || 1;
      const rawX = Math.max(-LIMIT + 12, Math.min(LIMIT - 12, p.x + (dx / len) * 14));
      const rawZ = Math.max(-LIMIT + 12, Math.min(LIMIT - 12, p.z + (dz / len) * 14));
      const safeSpot = nearestGround(rawX, rawZ);
      p.x = safeSpot.x;
      p.z = safeSpot.z;
      note?.('Quick-fled from ' + enc.name + ' (-' + enc.fleeCostHp + ' HP).');
    } else if (choice === 'shoo') {
      const cost = enc.shooCostPartnerHp;
      if (p.partner && p.partner.hp > cost) {
        p.partner.hp -= cost;
        nuisanceDinos?.shoo(enc.dinoId, t);
        note?.(p.partner.name + ' scared off the ' + enc.name + ' for 20s (-' + cost + ' partner HP).');
      } else {
        p.hp = Math.max(10, p.hp - enc.fleeCostHp);
        note?.('Partner too tired to shoo—you scrambled clear (-' + enc.fleeCostHp + ' HP).');
      }
    }

    p.nuisanceEncounter = null;
    p.nuisanceGraceUntil = t + NUISANCE_GRACE_SECONDS;
    return true;
  }

  // 2. Branching Dialogue Choice
  if (m.act === 'campaignTalkClose') {
    p.inDialogueUntil = 0;
    return true;
  }
  if (m.act === 'campaignTalk') {
    const npc = NPCS_BY_ID[m.npcId];
    const dlg = DIALOGUES[m.npcId];
    if (!npc || !dlg) return false;
    // Allow proximity check (within 10m, or anywhere in Camp Zero for Camp Zero NPCs)
    const inReach = (npc.region === -1 && (p.safe || inCamp(p))) || distance(p, npc) <= 10;
    if (!inReach) {
      note?.('Move closer to speak with ' + npc.name + '.');
      return false;
    }
    p.inDialogueUntil = t + 25;
    addUnique(c.discoveredCamps, npc.faction);
    if (!m.choiceId) return true; // Just opening dialogue
    const resolvedNodeId = m.nodeId || dlg.start;
    const node = dlg.nodes[resolvedNodeId];
    if (!node) return false;
    const choice = node.choices.find((ch) => ch.id === m.choiceId);
    if (!choice) return false;
    const onceKey = 'dlg:' + m.npcId + ':' + resolvedNodeId + ':' + choice.id;
    applyEffects(c, choice.effects, note, onceKey);
    if (!choice.next) p.inDialogueUntil = 0;
    return true;
  }

  // 3. Buy Sneak Gear (Valley Scrip ONLY — never poker bankroll!)
  if (m.act === 'campaignBuyGear' && m.gearId === GRAPPLE_GUN_ID) {
    // Grapple Gun: one-time purchase, owned permanently. A repeat tap finds it already owned and charges nothing.
    if (c.grappleGun) {
      note?.('Already own the Grapple Gun.');
      return false;
    }
    if (c.scrip < GRAPPLE_GUN_COST) {
      note?.('Need ' + GRAPPLE_GUN_COST.toLocaleString('en-US') + ' Valley Scrip (you have ' + c.scrip + ').');
      return false;
    }
    c.scrip -= GRAPPLE_GUN_COST;
    c.grappleGun = true;
    note?.('Bought the Grapple Gun! Press O (or tap Grapple) facing a sturdy tree up to 25 m away.');
    return true;
  }
  if (m.act === 'campaignBuyGear') {
    const item = SNEAK_GEAR_BY_ID[m.gearId];
    if (!item) return false;
    if (c.ownedGear.includes(item.id)) {
      note?.('Already own ' + item.name + '.');
      return false;
    }
    if (c.scrip < item.cost) {
      note?.('Need ' + item.cost + ' Valley Scrip (you have ' + c.scrip + ').');
      return false;
    }
    c.scrip -= item.cost;
    c.ownedGear.push(item.id);
    // Auto-equip, replacing any existing item in the same slot
    c.equippedGear = c.equippedGear.filter((id) => SNEAK_GEAR_BY_ID[id]?.slot !== item.slot);
    c.equippedGear.push(item.id);
    note?.('Bought & equipped ' + item.name + '! Stealth Rating: ' + stealthStats(c).rating);
    return true;
  }

  // 4. Equip / Unequip Sneak Gear
  if (m.act === 'campaignToggleGear') {
    const item = SNEAK_GEAR_BY_ID[m.gearId];
    if (!item || !c.ownedGear.includes(item.id)) return false;
    if (c.equippedGear.includes(item.id)) {
      c.equippedGear = c.equippedGear.filter((id) => id !== item.id);
      note?.('Unequipped ' + item.name + '.');
    } else {
      c.equippedGear = c.equippedGear.filter((id) => SNEAK_GEAR_BY_ID[id]?.slot !== item.slot);
      c.equippedGear.push(item.id);
      note?.('Equipped ' + item.name + '.');
    }
    return true;
  }

  // 5. Optional Valley Material -> Valley Scrip trade (never touches poker bankroll)
  if (m.act === 'campaignTradeMaterial') {
    const mat = m.material;
    if (!materials.includes(mat)) return false;
    if (!h.stock || (h.stock[mat] || 0) < MATERIAL_TRADE_COST) {
      note?.('Need ' + MATERIAL_TRADE_COST + ' ' + mat + ' in camp stock to trade for Scrip.');
      return false;
    }
    h.stock[mat] -= MATERIAL_TRADE_COST;
    c.scrip += MATERIAL_TRADE_SCRIP;
    note?.('Traded ' + MATERIAL_TRADE_COST + ' ' + mat + ' for +' + MATERIAL_TRADE_SCRIP + ' Valley Scrip.');
    return true;
  }

  // 6. Collect Scattered Rune (1..13)
  if (m.act === 'campaignCollectRune' || (m.act === 'use' && typeof m.id === 'string' && m.id.startsWith('rune-'))) {
    const runeId = m.runeId || m.id;
    const rune = RUNES_BY_ID[runeId];
    if (!rune) return false;
    if (c.runes.includes(rune.id)) return false;
    const inReach = (rune.region === -1 && (p.safe || inCamp(p))) || distance(p, rune) <= 7;
    if (!inReach) {
      note?.('Move closer to ' + rune.name + '.');
      return false;
    }
    c.runes.push(rune.id);
    c.scrip += RUNE_SCRIP_REWARD;

    if (c.runes.length >= SCATTERED_RUNES.length && !c.landlordUnlocked) {
      c.landlordUnlocked = true;
      c.masterTimePunch = true;
      if (!c.completedQuests.includes('sq-thirteen-runes')) {
        c.completedQuests.push('sq-thirteen-runes');
        c.activeQuests = c.activeQuests.filter((id) => id !== 'sq-thirteen-runes');
        c.scrip += QUESTS_BY_ID['sq-thirteen-runes'].rewardScrip;
        advanceTrackedQuest(c, 'sq-thirteen-runes', null);
      }
      if (c.trackedId === rune.id) c.trackedId = null;
      note?.(
        'ALL 13 RUNES COLLECTED! Unlocked "Legal Landlord of Shaft 13" & The Master Time-Punch (+8 Stealth, free Medic forever)!'
      );
    } else {
      if (c.trackedId === rune.id) {
        const nextRune = SCATTERED_RUNES.find((r) => !c.runes.includes(r.id));
        c.trackedId = nextRune ? nextRune.id : null;
      }
      note?.(
        'Rune ' + rune.numeral + '/13 (' + rune.name + ') · "' + rune.fragment + '" · +' + RUNE_SCRIP_REWARD + ' Scrip'
      );
    }
    return true;
  }

  // 7. Complete Stealth Task Objective
  if (m.act === 'campaignInteractObjective' || (m.act === 'use' && typeof m.id === 'string' && m.id.startsWith('obj-'))) {
    const objId = m.objectiveId || m.id;
    const obj = OBJECTIVES_BY_ID[objId];
    if (!obj) return false;
    if (c.completedObjectives.includes(obj.id)) return false;
    if (distance(p, obj) > 7) {
      note?.('Move closer to ' + obj.name + '.');
      return false;
    }
    c.completedObjectives.push(obj.id);
    const recentlySneaking = p.sneaking || (t - (p.lastSneakedAt || -999) <= 2.5);
    const undetectedBonus = recentlySneaking && !p.nuisanceEncounter ? obj.stealthBonus : 0;
    const totalScrip = obj.scripReward + undetectedBonus;
    c.scrip += totalScrip;
    if (obj.faction) c.factions[obj.faction] = (c.factions[obj.faction] || 0) + (obj.factionDelta || 10);
    if (obj.flag) c.flags[obj.flag] = true;
    if (obj.questId && Object.hasOwn(QUESTS_BY_ID, obj.questId) && obj.questId.startsWith('sq-')) {
      if (!c.completedQuests.includes(obj.questId)) {
        c.completedQuests.push(obj.questId);
        c.activeQuests = c.activeQuests.filter((id) => id !== obj.questId);
        advanceTrackedQuest(c, obj.questId, null);
      }
    }
    note?.(
      obj.note +
        ' +' +
        totalScrip +
        ' Scrip' +
        (undetectedBonus
          ? ' (includes +' + undetectedBonus + ' Stealth Bonus!)'
          : obj.stealthBonus
            ? ' (sneak up next time for +' + obj.stealthBonus + ' Stealth Bonus)'
            : '')
    );
    return true;
  }

  // 8. Track a quest or rune on the HUD compass
  if (m.act === 'campaignTrack') {
    const id = m.id || null;
    if (id && !Object.hasOwn(QUESTS_BY_ID, id) && !Object.hasOwn(RUNES_BY_ID, id)) return false;
    c.trackedId = id;
    // Clearing the compass is remembered so the default campaign guide stays off.
    if (id) delete c.flags.compassCleared;
    else c.flags.compassCleared = true;
    note?.(id ? 'Campaign compass updated.' : 'Campaign tracking cleared.');
    return true;
  }

  return false;
}

export function campaignView(h, p, t, nuisanceDinos) {
  const c = h?.campaign && typeof h.campaign === 'object' ? ensureCampaign(h) : defaultCampaign();
  const stealth = stealthStats(c);
  const nearbyNpcs = CAMPAIGN_NPCS.filter((n) => (n.region === -1 && (p.safe || inCamp(p))) || distance(p, n) <= 130);
  const nearbyRunes = SCATTERED_RUNES.filter(
    (r) => !c.runes.includes(r.id) && ((r.region === -1 && (p.safe || inCamp(p))) || distance(p, r) <= 140)
  );
  const nearbyObjectives = STEALTH_OBJECTIVES.filter(
    (o) => !c.completedObjectives.includes(o.id) && distance(p, o) <= 140
  );
  return {
    act: c.act,
    scrip: c.scrip,
    activeQuests: c.activeQuests,
    completedQuests: c.completedQuests,
    completedObjectives: c.completedObjectives,
    flags: c.flags,
    factions: c.factions,
    runes: c.runes,
    runeCount: c.runes.length,
    runeTotal: SCATTERED_RUNES.length,
    discoveredCamps: c.discoveredCamps,
    allies: c.allies,
    ownedGear: c.ownedGear,
    equippedGear: c.equippedGear,
    grappleGun: c.grappleGun === true,
    trackedId: c.trackedId,
    landlordUnlocked: c.landlordUnlocked,
    masterTimePunch: c.masterTimePunch,
    stealth,
    nuisanceDinos: nuisanceDinos ? nuisanceDinos.viewFor(p, h, t) : [],
    nuisanceEncounter: p.nuisanceEncounter || null,
    nuisanceGrace: Math.max(0, Math.ceil((p.nuisanceGraceUntil || 0) - t)),
    npcs: nearbyNpcs,
    worldRunes: nearbyRunes,
    objectives: nearbyObjectives,
  };
}
