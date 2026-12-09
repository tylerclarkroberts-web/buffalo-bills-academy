// Pure tooltip, hover readout, and combat breakdown helpers for Colonia.
// Safe to import in Node unit tests (no DOM or browser globals).

import {
  BRANCHES, BUILD, GATHER, PICK, ROAD, TECHS, TRIBES, UNITS,
  armyCount, boosterPer, buildCost, buildName, buildPop, canGather, canResearch, connectedMounds, countsForBooster,
  dist, gatherPop, has, income, isSieged, landlord, marketSugar, maxHp, moundsOf, picksFor, score,
  statsOf, techCost, templeLevel, templeScore, unitAt, unitCap, unitCost, unitOf,
} from '../../../server/colonia/rules.js';
import { cityName } from './meshes3d.js';

export const SKILL_DETAIL = {
  dash: 'Dash: may attack right after moving.',
  escape: 'Escape: may move again after attacking.',
  dig: 'Dig in: +50% defense when standing still.',
  far: 'Scout eyes: sees 1 tile further than normal bugs.',
  brace: 'Brace: 2× damage against fast bugs (Move 3+).',
  chase: 'Chase: 1.5× damage against ranged bugs.',
  shell: 'Thick shell: 1.5× defense against ranged shots.',
  breach: 'Breach: ignores mound and wall defense cover.',
  mend: 'Mend: heals friendly bugs beside it +3 HP at end of turn.',
  convert: 'Convert: turns an adjacent enemy bug over to your colony.',
  persist: 'Frenzy: killing a foe lets it immediately strike again.',
  splash: 'Blast: splashes 40% damage to other foes beside the target.',
  creep: 'Stealth: stays invisible in fog, ignores enemy zones, and crosses water.',
  infiltrate: 'Infiltrate: sneaks into a rival mound, steals sugar, sparks a riot & raises rebels.',
  surprise: 'Surprise: enemies cannot counter-attack.',
};

export const UNIT_FLAVOR = {
  grunt: 'Cheap, cheerful, and deeply replaceable.',
  shield: 'Stubborn enough to argue with artillery.',
  stinger: 'Bad news for anything proud of its legs.',
  borer: 'Does not believe in front doors or city walls.',
  nurse: 'Carries tiny bandages and zero patience.',
  mystic: 'Hums a weird chord until your bug changes jerseys.',
  spitter: 'Spits from two tiles away without making eye contact.',
  hopper: 'Hits and runs before the complaint form loads.',
  bomber: 'Heavy lobbed blast. Needs to plant its feet first.',
  reaper: 'Chains kills as long as targets keep lining up.',
  scout: 'All eyes, fast legs, allergic to fistfights.',
  cloak: 'Quiet wings, sharp steel, terrible houseguest.',
  giant: 'An absolute unit raised from your level-5 mound.',
};

export const STEEZE_UNIT_FLAVOR = {
  grunt: 'Dressed like a catalogue. "Run over my head."',
  shield: 'Fresh white polo. Has never ordered off the regular menu.',
  stinger: 'Bad news for anything proud of its legs.',
  borer: 'Takes six strokes in a bunker and still demands a mulligan.',
  nurse: '"He’s... all patched up. Thoroughly." Easy, Nurse. Your cap’s on crooked.',
  mystic: 'Discusses politics at the turn until your unit switches teams.',
  spitter: 'Rejects three appetizers at Burma Love in a single volley.',
  hopper: 'Still carries his bag while STEEZE inspects his own calves.',
  bomber: 'Six hundred dollars of driver. "I PAID for lessons."',
  reaper: '"WHO. Who puts SHOES in plunge."',
  scout: 'Drives onto the green looking for the lost rental van deposit.',
  cloak: 'Already boarded the flight to SFO forty minutes ago.',
  giant: '"I am the worst one here, and I’m a ten."',
};

const TERRAIN_INFO = {
  field: {
    name: 'Field',
    rules: 'Open ground. Costs 1 move step.',
  },
  forest: {
    name: 'Woods',
    rules: 'Ends a bug’s walk unless linked by a Trail (+50% Def with Acid Spit).',
  },
  rock: {
    name: 'Mountain',
    rules: '+50% defense cover & +1 sight range. Ends a bug’s walk. Needs Climbing to step onto.',
  },
  water: {
    name: 'Ocean',
    rules: 'Step onto your own Dock to board a Raft (Move 2), then land on any shore.',
  },
};

export const PICK_ICON = {
  shop: '🛠',
  scout: '🔭',
  wall: '🏰',
  hoard: '🍬',
  grow: '🍖',
  borders: '🗺',
  park: '🗿',
  giant: '🪲',
};

const adjacentCount = (g, x, y, boosterKey) => {
  let n = 0;
  for (let yy = y - 1; yy <= y + 1; yy++) {
    for (let xx = x - 1; xx <= x + 1; xx++) {
      if (xx >= 0 && yy >= 0 && xx < g.size && yy < g.size && countsForBooster(boosterKey, g.tiles[yy * g.size + xx]?.b)) n++;
    }
  }
  return n;
};

const adjacentCleared = (g, x, y) => {
  let n = 0;
  for (let yy = y - 1; yy <= y + 1; yy++) {
    for (let xx = x - 1; xx <= x + 1; xx++) {
      if (xx >= 0 && yy >= 0 && xx < g.size && yy < g.size && g.tiles[yy * g.size + xx]?.cleared) n++;
    }
  }
  return n;
};

export function tileOwner(g, t) {
  if (!t) return -1;
  if (t.owner !== undefined) return t.owner;
  if (t.own !== undefined) return g.mounds[t.own]?.owner ?? -1;
  return -1;
}

export function moundIncome(g, m) {
  if (!m || m.owner < 0 || isSieged(g, m)) return 0;
  let total = m.level + (m.cap >= 0 ? 1 : 0) + (m.shop || 0) + (m.parks || 0);
  const mi = g.mounds.indexOf(m);
  if (mi >= 0) {
    for (let i = 0; i < g.tiles.length; i++) {
      const t = g.tiles[i];
      if (!t || t.own !== mi) continue;
      if (BUILD[t.b]?.sugar) total += BUILD[t.b].sugar;
      if (BUILD[t.b]?.market) total += marketSugar(g, i % g.size, Math.floor(i / g.size));
    }
  }
  return total;
}

export function describeUnitCard(g, me, type, myUnitCount = 0) {
  const P = g.players[me];
  const U = unitOf(P.tribe, type);
  const cost = unitCost(g, me, type);
  const cap = unitCap(g, me);
  const statsLine = `${U.atk ? `Atk ${U.atk}` : 'No Atk'} · Def ${U.def} · Move ${U.move}${U.atk ? ` · Range ${U.range}` : ''} · ${U.hp} HP`;
  const lines = U.skills
    .map((k) => (k === 'mend' && P.tribe === 'steeze'
      ? 'Mend: Nurse Hikari heals friendly bugs beside her +5 HP at end of turn (an involved procedure).'
      : SKILL_DETAIL[k]))
    .filter(Boolean);
  let disabledWhy = '';
  if (myUnitCount >= cap) {
    disabledWhy = TRIBES[P.tribe]?.perk === 'parasite'
      ? `Army full (${myUnitCount}/${cap}) — grow or capture a mound, or build a Hostel.`
      : `Army full (${myUnitCount}/${cap}) — grow or capture a mound.`;
  } else if (P.sugar < cost) {
    disabledWhy = `Need 🍬${cost} sugar (you have 🍬${P.sugar}).`;
  }
  return {
    title: U.name,
    badge: `🍬${cost}`,
    statsLine,
    lines,
    disabledWhy,
    flavor: (P.tribe === 'steeze' && STEEZE_UNIT_FLAVOR[type]) || UNIT_FLAVOR[type] || '',
  };
}

export function describeGatherCard(g, me, x, y) {
  const P = g.players[me];
  const t = g.tiles[y * g.size + x];
  const G = t?.res ? GATHER[t.res] : null;
  if (!G) return null;
  const pop = gatherPop(g, me, t.res);
  const m = landlord(g, me, x, y);
  const needTech = !has(g, me, G.tech);
  const blocked = !canGather(g, me);
  const growsTo = !blocked && m && (m.pop + pop >= m.level + 1) ? m.level + 1 : null;
  let disabledWhy = '';
  if (blocked) disabledWhy = 'Louse Delegation cannot gather food.';
  else if (needTech) disabledWhy = `Research ${TECHS[G.tech].name} first.`;
  else if (P.sugar < G.cost) disabledWhy = `Need 🍬${G.cost} sugar (you have 🍬${P.sugar}).`;
  const isSteeze = P.tribe === 'steeze';
  const targetMound = m ? cityName(g.nameSeed || 1, m.x, m.y, g.tiles[m.y * g.size + m.x]?.c || 'ants', m.cap >= 0) : 'this mound';
  const steezeCopy = isSteeze
    ? (t.res === 'crumb'
      ? { title: 'Order Chicken Fingers', note: `The only dish on the menu STEEZE will touch (+${pop} food to ${targetMound}).` }
      : t.res === 'aphid'
        ? { title: 'Send Back Menu', note: `Too sour. Squanto finishes the plate (+${pop} food to ${targetMound}), leaving Empty Woods.` }
        : t.res === 'fish'
          ? { title: 'Reject Abalone', note: `Skidded a $40 Abalone off the Sardine Factory bill (+${pop} food to ${targetMound}).` }
          : { title: `Gather ${G.name}`, note: `Fine. This one. Run over my head, it’s good (+${pop} food to ${targetMound}).` })
    : null;
  const lines = [
    steezeCopy
      ? steezeCopy.note
      : G.name === 'Aphids'
        ? `Milks the golden honeydew aphids (+${pop} food), leaving Empty Woods you can still tap for sap or pave with a Trail.`
        : `Adds +${pop} food to ${targetMound} once.`,
    ...(growsTo ? [`Levels up mound to Lv.${growsTo} and unlocks a reward choice!`] : []),
  ];
  return {
    title: steezeCopy ? steezeCopy.title : `Gather ${G.name}`,
    badge: `🍬${G.cost}`,
    statsLine: `+${pop} food${growsTo ? ` · ⬆ Lv.${growsTo}!` : ''}`,
    lines,
    disabledWhy,
    growsTo,
  };
}

export function describeBuildCard(g, me, x, y, what) {
  const P = g.players[me];
  const B = BUILD[what];
  if (!B) return null;
  const m = landlord(g, me, x, y);
  const cost = buildCost(g, me, what);
  let popNow = buildPop(g, me, what);
  if (B.near) popNow = boosterPer(g, me, what) * adjacentCount(g, x, y, what);
  else if (B.nearCleared) popNow = B.per * adjacentCleared(g, x, y);
  else if (m) {
    for (let yy = y - 1; yy <= y + 1; yy++) {
      for (let xx = x - 1; xx <= x + 1; xx++) {
        const nt = xx >= 0 && yy >= 0 && xx < g.size && yy < g.size ? g.tiles[yy * g.size + xx] : null;
        if (nt?.b && BUILD[nt.b]?.near && countsForBooster(nt.b, what)) popNow += boosterPer(g, me, nt.b);
      }
    }
  }
  const growsTo = m && popNow > 0 && (m.pop + popNow >= m.level + 1) ? m.level + 1 : null;
  const lines = [];
  if (B.near) {
    const per = boosterPer(g, me, what);
    lines.push(`Feeds +${per} food per adjacent ${BUILD[B.near].name.toLowerCase()} (and updates as more go up).`);
    lines.push(`Grants +${popNow} food right now. Limit 1 per mound.`);
  } else if (B.nearCleared) {
    lines.push(`Feeds +${B.per} food per cleared tile beside it (and updates as more are eaten).`);
    lines.push(`Grants +${popNow} food right now. Limit 1 per mound.`);
  } else if (B.market) {
    const ms = marketSugar(g, x, y);
    lines.push('Pays +2 🍬 sugar per turn for each Compost heap, Sap works, or Kiln beside it (max +8/turn).');
    lines.push(`Pays +${ms} 🍬 sugar every turn from this spot. Limit 1 per mound.`);
  } else {
    if (popNow > 0) lines.push(`Feeds +${popNow} food toward this mound's next level.`);
    if (B.cap) lines.push(`Raises your colony's army cap by +${B.cap} bugs.${B.one ? ' Limit 1 per mound.' : ''}`);
    if (B.sugar) lines.push(`Pays +${B.sugar} 🍬 sugar every turn unless the mound is sieged.${B.one ? ' Limit 1 per mound.' : ''}`);
    if (B.score) lines.push(`Worth +${B.score} Glory score.`);
    if (B.temple) lines.push('Grows 1 level every 3 turns, raising its Glory score (100 → 150 → 200 → 250 pts).');
    if (B.monument) lines.push('Task monument reward — free to place once per colony!');
    if (B.reveal) lines.push(`Reveals the land ${B.reveal} tiles around it when built.`);
    if (what === 'port') lines.push('Bugs stepping here launch onto Rafts (Move 2). Links mounds across up to 5 water tiles.');
    if (what === 'bridge') lines.push('Crosses shallow water as dry Trail between two opposite land tiles — no Dock or Raft needed.');
    if (what === 'buoy') lines.push('Links mounds across up to 5 water tiles.');
    if (what === 'snare') lines.push('Stops any enemy bug that walks onto this woods tile.');
    if (what === 'midden') lines.push('Counts as a garden for Compost heaps and Sap works beside it.');
    if (what === 'gravel') lines.push('Counts as a quartz pit for Kilns beside it.');
  }
  if (growsTo) lines.push(`Levels up mound to Lv.${growsTo} and unlocks a reward choice!`);
  const disabledWhy = P.sugar < cost ? `Need 🍬${cost} sugar (you have 🍬${P.sugar}).` : '';
  const marketIncome = B.market ? marketSugar(g, x, y) : 0;
  return {
    title: B.name,
    badge: cost === 0 ? 'Free' : `🍬${cost}`,
    statsLine: [
      popNow > 0 ? `+${popNow} food` : null,
      B.cap ? `+${B.cap} bug cap` : null,
      B.sugar ? `+${B.sugar} 🍬/turn` : null,
      marketIncome ? `+${marketIncome} 🍬/turn` : null,
      B.temple ? '+100→250 pts' : null,
      B.score ? `+${B.score} pts` : null,
      B.reveal ? `Sight +${B.reveal}` : null,
      what === 'snare' ? 'Stops foes' : null,
      what === 'buoy' ? 'Sea link' : null,
      what === 'bridge' ? 'Dry crossing · ½ step' : null,
      growsTo ? `⬆ Lv.${growsTo}!` : null,
    ].filter(Boolean).join(' · ') || 'Colony building',
    lines,
    disabledWhy,
    popNow,
    growsTo,
  };
}

export function describeRoadCard(g, me) {
  const P = g.players[me];
  const disabledWhy = P.sugar < ROAD.cost ? `Need 🍬${ROAD.cost} sugar (you have 🍬${P.sugar}).` : '';
  return {
    title: ROAD.name,
    badge: `🍬${ROAD.cost}`,
    statsLine: '½ step movement · Connects mounds',
    lines: [
      'Bugs step between connected trails and mounds at half move cost (and pass through Woods without stopping).',
      'Automatically connects straight or diagonally right up to adjacent mounds, trails, and docks.',
      'Connecting a mound to your Capital grants +1 food to both once.',
    ],
    disabledWhy,
  };
}

const STEEZE_PICK_OVERRIDE = {
  shop: { title: 'Pro Shop', gives: '+1 sugar a turn', lines: ['Pays +1 🍬 sugar per turn in pro-shop tips.', 'Counts toward total income as long as the mound is not sieged.'] },
  scout: { title: 'Tee Box View', gives: 'Shows the land all around', lines: ['Reads the back nine across an 11×11 radius around this mound immediately.'] },
  wall: { title: 'Unpacked Golf Bag', gives: 'A bug inside is far harder to hurt', lines: ['STEEZE unpacked his golf bag here. The stall is his now (3× defense cover).'] },
  hoard: { title: 'Hoard Wealth', gives: '+5 sugar now', lines: ['Zero-damage boutique flourish: pockets +5 🍬 sugar straight into your stash.'] },
  grow: { title: 'Chicken Fingers', gives: '+3 food', lines: ['Will eat only chicken fingers at the restaurant (+3 food immediately).'] },
  borders: { title: 'Claim Stall 4', gives: 'Bumps the stall wider', lines: ['Walks straight into Stall 4 and expands borders from 3×3 to 5×5.'] },
  park: { title: 'Calf Monument', gives: '+1 sugar a turn, +250 score', lines: ['His calves have been described, at length, by STEEZE (+1 🍬/t & +250 score).'] },
  giant: { title: 'Catalogue STEEZE', gives: 'Level-10 catalogue unit, free', lines: ['Steps off the back nine dressed like a catalogue (40 HP · Atk 5 · Def 4).'] },
};

export function describePickChoice(choice, hero = null, occupied = false, tribe = null) {
  const P = PICK[choice];
  if (!P) return null;
  if (tribe === 'steeze' && STEEZE_PICK_OVERRIDE[choice]) {
    const ov = STEEZE_PICK_OVERRIDE[choice];
    return {
      icon: PICK_ICON[choice] || '★',
      title: ov.title,
      summary: ov.gives,
      lines: choice === 'giant' && occupied
        ? [...ov.lines, 'Pushes whoever was standing there onto an adjacent open tile.']
        : ov.lines,
      disabledWhy: '',
    };
  }
  const details = {
    shop: ['Permanent +1 🍬 sugar income every turn from this mound.', 'Counts toward total income as long as the mound is not sieged.'],
    scout: ['Clears fog in an 11×11 radius around this mound immediately.', 'Great for spotting neutral mounds, ruins, and rival borders.'],
    wall: ['Builds stone ramparts around this mound.', 'Garrisoned bugs get 3× defense cover (except against Borers).'],
    hoard: ['Deposits +5 🍬 sugar straight into your stash right now.'],
    grow: ['Adds +3 food to this mound immediately.', 'Can chain straight into the next level-up if food fills the bar!'],
    borders: ['Expands this mound’s claimed borders from 3×3 to 5×5 and reveals nearby fog.', 'Claims extra resources and building spots permanently.'],
    park: ['Builds a golden monument: +1 🍬 sugar every turn and +250 Glory score.'],
    giant: [
      `Summons a free ${hero?.name || 'Behemoth'} (40 HP · Atk 5 · Def 4) on this mound.`,
      occupied ? 'Pushes the bug standing here onto an adjacent open tile.' : 'Bypasses unit cap and training cost.',
    ],
  };
  return {
    icon: PICK_ICON[choice] || '★',
    title: P.name,
    summary: P.gives,
    lines: details[choice] || [P.gives],
    disabledWhy: '',
  };
}

export function describeTechNode(g, me, techKey) {
  const T = TECHS[techKey];
  if (!T) return null;
  const P = g.players[me];
  const own = P.techs.includes(techKey);
  const allowed = canResearch(g, me, techKey);
  const open = allowed && has(g, me, T.needs);
  const cost = techCost(g, me, techKey);
  const cheap = TRIBES[P.tribe]?.cheap === T.branch;

  const lines = [];
  for (const [uk, Uraw] of Object.entries(UNITS)) {
    if (Uraw.tech === techKey) {
      const U = unitOf(P.tribe, uk);
      lines.push(`Unit: ${U.name} (🍬${unitCost(g, me, uk)} · ${U.atk ? `Atk ${U.atk}` : 'No Atk'}/Def ${U.def} · Move ${U.move}${U.range > 1 ? ` · Range ${U.range}` : ''}).`);
    }
  }
  for (const [, B] of Object.entries(BUILD)) {
    if (B.tech === techKey && (!B.tribe || B.tribe === P.tribe)) {
      const bKey = Object.keys(BUILD).find((k) => BUILD[k] === B);
      const bCost = buildCost(g, me, bKey);
      const bPop = buildPop(g, me, bKey);
      const bPer = boosterPer(g, me, bKey);
      const bonus = B.temple ? '+1 food & +100→250 pts' : B.market ? '+2..8 🍬/turn' : B.near ? `+${bPer} food per nearby ${BUILD[B.near].name.toLowerCase()}` : `+${bPop} food`;
      lines.push(`Building: ${B.name} (🍬${bCost} · ${bonus} on ${B.on === 'forest' ? 'woods' : B.on}).`);
    }
  }
  if (techKey === 'forage') lines.push('Gather Crumbs (+1 food) on owned fields.');
  if (techKey === 'ranch') lines.push('Gather Wild Aphids (+2 food) in owned woods.');
  if (techKey === 'climb') lines.push('Lets bugs climb onto Mountains (+50% Def, +1 Sight).');
  if (techKey === 'quarry') lines.push('Allows building Quartz pits (+2 food) on quartz mountains.');
  if (techKey === 'forestry') lines.push('Clear Woods ability: chop owned woods for +1 🍬 sugar.');
  if (techKey === 'compost') lines.push('Burn Woods ability: spend 🍬3 on owned woods to gain +1 food.');
  if (techKey === 'spiritualism') lines.push('Grow Woods ability: spend 🍬5 to plant forest on an empty field.');
  if (techKey === 'spit') lines.push('Grants 1.5× defense cover to your bugs standing in Woods.');
  if (techKey === 'fish') lines.push('Gather Fish (+1 food) on owned shallow or deep water.');
  if (techKey === 'raft') lines.push('Allows docks, ocean travel, and collecting Sunken Amber (+8 🍬).');
  if (techKey === 'ramming') lines.push('Upgrades Rafts into Rammers (Atk 3 · Def 2 · Move 3).');
  if (techKey === 'warship') lines.push('Upgrades Rafts to War Rafts (Atk 3 · Def 2 · Range 2 · Splash).');
  if (techKey === 'aquatism') lines.push('Grants 1.5× defense cover to your bugs standing on Water.');
  if (techKey === 'trail') {
    lines.push(`Unlocks ${ROAD.name}s (🍬${ROAD.cost}) & Bridges (🍬5) for ½-step travel & Capital links.`);
    lines.push(`Network task: ${Math.min(5, connectedMounds(g, me).size)}/5 connected mounds${P.tasks?.network ? ' (Ready: Grand Bazaar!)' : ''}.`);
  }
  if (techKey === 'trade') {
    lines.push('Markets pay +2 🍬/turn per adjacent Compost heap, Sap works, or Kiln (max 8/t).');
    lines.push(`Wealth task: ${Math.min(100, P.sugar)}/100 🍬 held${P.tasks?.wealth ? ' (Ready: Queen’s Tomb!)' : ''}.`);
  }
  if (techKey === 'wings') lines.push('Disband ability: dismiss a ready bug before acting for +50% 🍬 refund.');
  if (techKey === 'frenzy') lines.push('Destroy ability: tear down a building inside your borders.');
  if (techKey === 'meditation') {
    lines.push(`Pacifist task: ${Math.min(5, P.peaceTurns || 0)}/5 peaceful turns${P.tasks?.pacifist ? ' (Ready: Altar of Peace!)' : ''}.`);
  }
  if (techKey === 'philosophy') {
    const avail = Object.keys(TECHS).filter((tk) => canResearch(g, me, tk));
    const learned = avail.filter((tk) => P.techs.includes(tk)).length;
    lines.push('Shared instinct: permanently cuts all remaining tech costs by 33%.');
    lines.push(`Genius task: ${learned}/${avail.length} techs learned${P.tasks?.genius ? ' (Ready: Tower of Wisdom!)' : ''}.`);
  }
  if (techKey === 'strategy') lines.push('Lets you send Peace Treaties to discovered colonies.');
  if (techKey === 'diplomacy') lines.push('Reveals discovered capitals (Capital Vision), unlocks Embassies (🍬5, +2/+4 🍬/t), Cloaks & treaties.');
  if (!lines.length) lines.push(T.gives);
  const discounts = [];
  if (has(g, me, 'philosophy')) discounts.push('Hive Mind −33%');
  if (cheap) discounts.push(`${TRIBES[P.tribe].short} −30%`);
  if (discounts.length) lines.push(`Discounts applied: ${discounts.join(' · ')}.`);

  let disabledWhy = '';
  if (!own && !allowed) {
    disabledWhy = TRIBES[P.tribe]?.perk === 'skater' ? 'Skater Fleet cannot climb rocks or use docks.' : 'Louse Delegation does not build food.';
  } else if (!own && !open) disabledWhy = `Requires ${TECHS[T.needs].name} first.`;
  else if (!own && P.sugar < cost) disabledWhy = `Need 🍬${cost} sugar (you have 🍬${P.sugar}).`;

  return {
    title: T.name,
    badge: own ? 'Researched' : !allowed ? 'Blocked' : `🍬${cost}`,
    statsLine: `${BRANCHES[T.branch]} Tier ${T.tier}${cheap ? ' · −30% tribe discount' : ''}`,
    lines,
    disabledWhy,
  };
}

export function combatModifiers(g, a, d) {
  if (!g || !a || !d) return [];
  const A = statsOf(g, a);
  const D = statsOf(g, d);
  const t = g.tiles[d.y * g.size + d.x];
  if (!t) return [];
  const mods = [];
  const home = t.own !== undefined && g.mounds[t.own]?.owner === d.owner;
  const inMound = t.m !== undefined && home;
  const far = dist(a.x, a.y, d.x, d.y) > 1;
  const breach = A.skills.includes('breach');

  if (A.skills.includes('brace') && D.move >= 3) mods.push('Brace 2× vs fast');
  if (A.skills.includes('chase') && D.range > 1) mods.push('Chase 1.5× vs ranged');
  if (A.skills.includes('splash')) mods.push('Splash 40%');
  if (far && D.skills.includes('shell')) mods.push('Shell 1.5× vs shots');

  if (inMound && breach) {
    mods.push('Breach ignores cover');
  } else if (inMound && g.mounds[t.m]?.wall) {
    mods.push('Wall 3× Def');
  } else if (inMound) {
    mods.push('Mound 1.5× Def');
  } else if (t.t === 'rock') {
    mods.push('Mountain 1.5× Def');
  } else if (t.t === 'forest' && (d.woodGuard || has(g, d.owner, 'spit'))) {
    mods.push('Woods 1.5× Def');
  } else if (t.t === 'water' && t.b !== 'bridge' && (d.waterGuard || has(g, d.owner, 'aquatism'))) {
    mods.push('Water 1.5× Def');
  } else if (D.skills.includes('dig') && !d.moved) {
    mods.push('Dug in 1.5× Def');
  }

  return mods;
}

export function describeTileHover(g, seats, me, x, y, { mineUnit = null, moves = [], hits = [] } = {}) {
  if (!g || x < 0 || y < 0 || x >= g.size || y >= g.size) return null;
  const t = g.tiles[y * g.size + x];
  if (!t) return null;

  const ownerIdx = tileOwner(g, t);
  const ownerSeat = ownerIdx >= 0 ? seats[ownerIdx] : null;
  const mound = t.m !== undefined ? g.mounds[t.m] : null;
  const unit = unitAt(g, x, y);
  const G = t.res ? GATHER[t.res] : null;
  const B = t.b ? BUILD[t.b] : null;
  const badges = [];
  const details = [];

  let title = t.t === 'water' ? (t.deep ? 'Deep Ocean' : 'Shallow Water') : (TERRAIN_INFO[t.t]?.name || 'Ground');
  if (mound) {
    const mName = cityName(g.nameSeed || 1, mound.x, mound.y, t.c || 'ants', mound.cap >= 0);
    title = `${mName} (${mound.cap >= 0 ? (mound.owner === me ? 'Your Capital' : 'Capital') : 'Mound'} Lv.${mound.level})`;
    badges.push(`Food ${mound.pop}/${mound.level + 1}`);
    if (mound.owner >= 0) badges.push(mound.rioting ? 'Rioting (0 🍬)' : isSieged(g, mound) ? 'Sieged (0 🍬)' : `+${moundIncome(g, mound)} 🍬/t`);
    if (mound.owner === me && mound.cap !== me && mound.connected) badges.push('Connected');
    if (mound.wall) badges.push('Walled');
    if (mound.embassies?.length) badges.push(`Embassy ×${mound.embassies.length}`);
    if (mound.picks?.length && mound.owner === me) badges.push('Reward ready!');
  } else if (B) {
    title = B.name;
    const bPop = buildPop(g, me, t.b);
    if (bPop) badges.push(`+${bPop} food`);
    if (B.cap) badges.push(`+${B.cap} cap`);
    if (B.sugar) badges.push(`+${B.sugar} 🍬/t`);
    if (B.market) badges.push(`+${marketSugar(g, x, y)} 🍬/t`);
    if (B.temple) badges.push(`Lv.${templeLevel(g, t)} · +${templeScore(g, t)} pts`);
    if (B.score) badges.push(`+${B.score} pts`);
  } else if (t.b) {
    title = buildName(t.b);
    badges.push('Closed');
  } else if (t.res === 'amber') {
    title = 'Sunken Amber';
    badges.push('Haul for +8 🍬 sugar');
  } else if (t.t === 'forest' && t.res === 'aphid') {
    title = g.players[me]?.tribe === 'steeze' ? 'Too Sour (Aphids)' : 'Wild Aphids (Woods)';
    badges.push(canGather(g, me) ? `${g.players[me]?.tribe === 'steeze' ? 'Send Back' : 'Gather'} 🍬${G.cost} → +${gatherPop(g, me, t.res)} food` : 'Cannot gather');
  } else if (G) {
    const isSt = g.players[me]?.tribe === 'steeze';
    const gLabel = isSt && t.res === 'crumb' ? 'Chicken Fingers' : isSt && t.res === 'fish' ? 'Abalone (Reject)' : G.name;
    title = `${gLabel} on ${title}`;
    badges.push(canGather(g, me) ? `${isSt && t.res === 'crumb' ? 'Order' : 'Gather'} 🍬${G.cost} → +${gatherPop(g, me, t.res)} food` : 'Cannot gather');
  } else if (t.t === 'forest') {
    title = 'Empty Woods';
  } else if (t.res === 'quartz') {
    title = 'Quartz Mountain';
    badges.push('Needs Mining for pit');
  } else if (t.ruin) {
    title = 'Ancient Husk Ruin';
    badges.push('Start turn here to Examine');
  } else if (t.cleared) {
    title = 'Cleared Ground';
    badges.push('Chewed flat');
  }

  if (t.road && t.b !== 'bridge') badges.push('Trail');
  const subtitle = mound
    ? (mound.owner < 0 ? 'Neutral mound — stand here a turn to claim it' : `${ownerIdx === me ? 'Your' : `${ownerSeat?.name || 'Rival'}’s`} territory`)
    : ownerIdx >= 0
      ? `${ownerIdx === me ? 'Your' : `${ownerSeat?.name || 'Rival'}’s`} land`
      : 'Unclaimed land';

  if (unit) {
    const uTribe = g.players[unit.owner]?.tribe || 'ants';
    const uHero = unit.type === 'giant' ? seats[unit.owner]?.hero : null;
    const U = statsOf(g, unit);
    const uName = unit.raft ? `${unitOf(uTribe, unit.type).name} (${U.name})` : (uHero?.name || unitOf(uTribe, unit.type).name);
    const who = unit.owner === me ? 'Your' : (seats[unit.owner]?.name || 'Rival');
    details.push(`${who} ${unit.vet ? '★ ' : ''}${uName} · ${unit.hp}/${maxHp(unit)} HP · ${U.atk ? `Atk ${U.atk}` : 'No Atk'}/Def ${U.def} · Move ${U.move}`);
  }

  if (t.ruin) details.push('Start a turn on this Ancient Husk and tap Examine for a relic (+10 🍬, free tech, +3 pop, Scout Fly, Veteran, or Sunken Hive).');
  else if (t.res === 'amber') details.push('Ancient amber nodule on water. Move a unit here (or Gather inside your borders once Rafting is researched) for +8 🍬 sugar.');
  else if (t.b === 'bridge') details.push('Spans shallow water as a dry Trail (½ move cost, links mounds without Docks).');
  else if (B?.temple) details.push(`Temple: grows 1 level every 3 turns up to Lv.4 (+250 pts). Currently +${templeScore(g, t)} pts.`);
  else if (B?.market) details.push(`Market: pays +2 🍬 sugar per adjacent Compost heap, Sap works, or Kiln (max 8/t).`);
  else if (B?.monument) details.push('Grand colony monument unlocked by completing its Task.');
  else if (B?.near) details.push(`Boosts nearby ${BUILD[B.near].name.toLowerCase()}s (+${boosterPer(g, me, t.b)} food each).`);
  else if (B?.nearCleared) details.push(`Feeds +${B.per} food per cleared tile beside it.`);
  else if (t.b === 'port') details.push('Friendly bugs step here to board a Raft and link mounds across water.');
  else if (t.b === 'buoy') details.push('Links mounds across up to 5 water tiles.');
  else if (t.b === 'snare') details.push('Stops any rival bug that walks onto this woods tile.');
  else if (t.b && !B) details.push('Shut in the colony rebalance. Still standing. Keeps the food it already gave.');
  else if (t.t === 'forest' && t.res === 'aphid' && !t.b) {
    details.push('Golden honeydew aphids in a forest clearing. Gather once (+2 food, needs Ranching); leaves Woods behind. Ends a bug’s walk without a Trail.');
  } else if (t.t === 'forest' && !t.res && !t.b) {
    details.push('Dense evergreen pines (no aphids). Ends a bug’s walk unless paved with a Trail. Can build a Sap tap or Clear Woods (Forestry).');
  } else if (!mound) details.push(TERRAIN_INFO[t.t]?.rules || '');

  let moveHint = null;
  const mv = mineUnit ? moves.find((m) => m.x === x && m.y === y) : null;
  if (mv) {
    const skater = TRIBES[g.players[me]?.tribe]?.perk === 'skater';
    const notes = [`Click to move (${mv.path.length} step${mv.path.length === 1 ? '' : 's'})`];
    if (t.ruin) notes.push('Stand to Examine next turn');
    if (t.res === 'amber') notes.push('Sunken Amber (+8 🍬)');
    if (!skater && t.t === 'water' && t.b !== 'bridge' && !mineUnit.raft) notes.push('Boards Raft');
    if (!skater && (t.t !== 'water' || t.b === 'bridge') && mineUnit.raft) notes.push('Lands ashore');
    if (mound && mound.owner !== me) notes.push('Can capture next turn');
    moveHint = notes.join(' · ');
  }

  let strikeHint = null;
  const hit = mineUnit ? hits.find((h) => h.x === x && h.y === y) : null;
  if (hit) {
    const mods = combatModifiers(g, mineUnit, hit);
    strikeHint = {
      summary: `Click to strike: -${hit.dmg} dmg${hit.dmg >= hit.hp ? ' (KO!)' : hit.back ? ` · Counter -${hit.back}` : ' · No counter'}`,
      mods,
    };
  }

  return { title, subtitle, badges, details, moveHint, strikeHint };
}

export function describeHudStat(kind, g, seats, me) {
  const P = g.players[me];
  if (!P) return null;
  const myMounds = moundsOf(g, me);

  if (kind === 'score') {
    const moundPts = myMounds.reduce((n, m) => n + m.level * 100, 0);
    const parkPts = myMounds.reduce((n, m) => n + (m.parks || 0) * 250, 0)
      + g.tiles.reduce((n, t) => n + (t && BUILD[t.b]?.score && g.mounds[t.own]?.owner === me ? BUILD[t.b].score : 0), 0);
    const techPts = P.techs.length * 50;
    const unitPts = g.units.reduce((n, u) => n + (u.owner === me ? unitCost(g, me, u.type) * 10 : 0), 0);
    return {
      title: `Score: ${score(g, me).toLocaleString()}`,
      statsLine: g.win === 'might' ? 'Win mode: Might (hold every capital)' : `Win mode: Glory (highest at turn ${g.maxTurns})`,
      lines: [
        `Mounds: ${moundPts} (Lv × 100) · Statues & Galleries: ${parkPts}`,
        `Techs: ${techPts} (50 each) · Bugs: ${unitPts} (cost × 10)`,
      ],
    };
  }
  if (kind === 'sugar') {
    const sieged = myMounds.filter((m) => isSieged(g, m)).length;
    return {
      title: `Sugar: 🍬${P.sugar} (+${income(g, me)}/turn)`,
      statsLine: 'Spent to gather, build, train bugs, and research techs.',
      lines: [
        'Income = mound levels (+1 for your Capital) + Workshops + Statues + income buildings.',
        ...(sieged ? [`${sieged} mound${sieged > 1 ? 's' : ''} currently sieged (0 income until cleared).`] : []),
      ],
    };
  }
  if (kind === 'turn') {
    return {
      title: g.win === 'might' ? `Turn ${g.turn}` : `Turn ${Math.min(g.turn, g.maxTurns)} of ${g.maxTurns}`,
      statsLine: g.win === 'might' ? 'No turn limit — capture every capital.' : 'Highest score at turn limit wins (or take all capitals).',
      lines: ['Multiplayer games allow 24 hours per turn before auto-passing.'],
    };
  }
  if (kind === 'army') {
    const count = armyCount(g, me);
    const cap = unitCap(g, me);
    return {
      title: `Army Cap: ${count}/${cap} bugs`,
      statsLine: 'Click to open Colony Standings.',
      lines: [
        'Each mound feeds (Level + 1) bugs (+2 per Hostel).',
        ...seats.map((s, i) => `${s.name}: ${g.players[i]?.score?.toLocaleString() || 0} pts${g.up === i ? ' (active)' : ''}`),
      ],
    };
  }
  return null;
}
