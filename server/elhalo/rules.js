// EL HALO rules, shared by the server match (server/elhalo/match.js) and the client (client/src/mines/elhalo).
// No three.js and no DOM, so node:test drives them. Times are seconds.
// This is a parody and it borrows: the bones (waves, a shield, a supply truck, a radar, armour vests, a difficulty
// ladder, a horde that shoots back) come straight out of classic sci-fi shooters. The canyon and the cast are ours.
export * from './chiles.js';
export * from './badges.js';
export * from './pvp.js';

// The flood reaches the player's head at the same height as the first-person camera.
export const CROUCH_FLAG = 2048;
// Six high bits in the existing player flags. Zero means no reload.
export const RELOAD_SHIFT = 12, RELOAD_STEPS = 63;
export const reloadStep = progress => Math.min(RELOAD_STEPS,Math.max(1,Math.round(progress*RELOAD_STEPS)));
export const remoteReload = flags => ((flags >>> RELOAD_SHIFT) & RELOAD_STEPS)/RELOAD_STEPS;
export const EYE = 1.62, CROUCH_EYE = 1.05;

export const SHIELD = { max: 100, delay: 2.8, rate: 55 };   // waits `delay` after the last hit, then refills at `rate`/s
export const HEALTH = { max: 100, burst: 50, drain: 30 };   // health never refills by itself: drops, revives and new rounds do
// The horde takes health only so fast: up to `burst` at once, then `drain` a second. Swarmed with no shield, the last
// of your health still lasts a couple of seconds: time to run, pop a piñata or reach a doorway. (Other players' guns
// are not held back: a sniper is still a sniper.)
// Grenades. Piñatas (frags) bounce and go off on a timer; pegajosas stick to whatever they touch first.
export const GRENADES = { start: 2, max: 3, fuse: 1.7, radius: 5.5, damage: 120, speed: 15, lift: 4.5 };
export const STICKY = { start: 0, max: 2, fuse: 2.4, stuckFuse: 1.1, radius: 4.6, damage: 170, speed: 14, lift: 4, grab: 0.75 };
export const MELEE = { damage: 70, range: 2.6, cooldown: 0.625, back: 3 };   // from behind: three times the damage
export const BARREL = {
  cost: 250, speed: 9.5, radius: 1.15, damage: 190,
  splashRadius: 3.8, splashDamage: 110, push: 5.2, heavyPush: 3.4, stun: 1.4, range: 2.2,
};
export const SALSA = {
  start: 1, max: 3, pack: 2, cost: 300,
  radius: 1.75, duration: 18, slow: 0.38, tickSecs: 0.5, tickDamage: 8, donaMult: 1.5, placeRange: 2.1, maxActive: 8,
};
// How hard the match bites. The host picks one in the lobby. It scales the horde, how fast it comes out of the
// ground and how many of them may press an attack at the same time.
export const DIFFICULTIES = {
  normal: { id: 'normal', name: 'NORMAL', en: 'NORMAL', hp: 1, spd: 1, dmg: 1, gap: 1, shooters: 3, pay: 1 },
  heroico: { id: 'heroico', name: 'HEROICO', en: 'HEROIC', hp: 1.55, spd: 1.07, dmg: 1.7, gap: 0.72, shooters: 5, pay: 2 },
};
export const DIFF_IDS = Object.keys(DIFFICULTIES);
export const DEFAULT_DIFF = 'normal';
export const diffOf = (id) => DIFFICULTIES[id] || DIFFICULTIES[DEFAULT_DIFF];
// An armour vest: +50 shield, once, and only worth walking into the horde for.
export const ARMOR = { amount: 50 };

// The armory. Every gun is an original low-poly design that plays like a familiar archetype.
//   kind: hitscan (default) | pellets (server spreads the pellets) | needle (homing crystals, server projectiles)
//         needle_rifle (hitscan crystal rifle with mini supercombine) | bolt (visible straight/arcing projectile)
//         grenade_shot (arcing bouncing explosive) | fuel_rod (bouncing acid/plasma glob) | flame (short cone + burn DoT)
//         rocket (server projectile, splash) | beam (charge, then a piercing line) | stream (continuous ramping beam)
//         melee (lunge + strike, no ammo, a charge that runs down per swing)
//   head: headshot multiplier. Precision guns hit hardest; explosives and melee weapons get nothing extra.
//   tier: supply truck bracket (0 = starter, 1..4 = early..power, -1 = mounted).
//   heat: weapon uses mag as remaining heat headroom (100 = cold, 0 = overheated vent).
export const WEAPONS = {
  pistol: { id: 'pistol', name: 'PISTOLA', en: 'HANDGUN', mag: 10, reserve: 60, rate: 4, damage: 24, spread: 0.006, reload: 1.2, auto: false, range: 80, head: 2, tier: 0 },
  rifle: { id: 'rifle', name: 'RIFLE DE ASALTO', en: 'ASSAULT RIFLE', mag: 32, reserve: 192, rate: 10, damage: 10, spread: 0.022, reload: 1.3, auto: true, range: 60, head: 1.5, tier: 0 },
  // Tier 1: early sidearms, paired SMGs, hand cannon
  chispas: { id: 'chispas', name: 'PISTOLA DE CHISPAS', en: 'SPARK PISTOL', mag: 24, reserve: 72, rate: 5, damage: 17, spread: 0.01, reload: 1.4, auto: false, range: 50, head: 1.5, stun: 0.8,
    charge: 0.75, chargeCost: 5, chargeDamage: 120, chargeRadius: 4.2, chargeStun: 2.5, chargeSpeed: 46, chargeShieldStrip: true, tier: 1 },
  revolver: { id: 'revolver', name: 'REVÓLVER', en: 'REVOLVER', mag: 6, reserve: 36, rate: 2.3, damage: 44, spread: 0.004, reload: 1.45, auto: false, range: 68, head: 2.5, meleeBonus: 95, tier: 1 },
  cuates: { id: 'cuates', name: 'LAS CUATES', en: 'TWIN SMGS', mag: 60, reserve: 240, rate: 16, damage: 7, spread: 0.042, reload: 1.6, auto: true, range: 30, head: 1.4, paired: true, tier: 1 },
  chata: { id: 'chata', name: 'LA CHATA', en: 'MAULER', mag: 5, reserve: 30, rate: 2.1, pellets: 7, damage: 22, spread: 0.072, reload: 1.35, auto: false, range: 14, head: 1.5, kind: 'pellets', meleeBonus: 98, tier: 1 },
  // Tier 2: mainline mid-range weapons
  agujas: { id: 'agujas', name: 'AGUJAS', en: 'NEEDLES', mag: 21, reserve: 84, rate: 9, damage: 7, spread: 0.03, reload: 1.45, auto: true, range: 45, head: 1.5, kind: 'needle', combine: 7, combineDamage: 150, combineRadius: 3.2, speed: 30, tier: 2 },
  clavadora: { id: 'clavadora', name: 'CLAVADORA', en: 'SPIKE RIFLE', mag: 36, reserve: 180, rate: 9, damage: 14, spread: 0.025, reload: 1.5, auto: true, range: 55, head: 1.5, kind: 'bolt', speed: 46, grav: 4.5, boltColor: 0xff9a3c, meleeBonus: 95, tier: 2 },
  plasma: { id: 'plasma', name: 'RIFLE DE PLASMA', en: 'PLASMA RIFLE', mag: 100, reserve: 0, rate: 9.2, damage: 13, spread: 0.022, reload: 1.8, auto: true, range: 55, head: 1.4, kind: 'bolt', speed: 68, grav: 0, boltColor: 0x45d9ff, shieldMult: 1.6, stun: 0.25, heat: true, heatPerShot: 5.5, coolRate: 28, tier: 2 },
  carabina: { id: 'carabina', name: 'CARABINA', en: 'CARBINE', mag: 18, reserve: 108, rate: 4.8, damage: 22, spread: 0.002, reload: 1.4, auto: false, range: 105, zoom: 2, scope: 'optic', head: 2, tier: 2 },
  rafaga: { id: 'rafaga', name: 'RIFLE DE RÁFAGA', en: 'BURST RIFLE', mag: 36, reserve: 216, rate: 2.6, burst: 3, burstGap: 0.065, damage: 15, spread: 0.0015, reload: 1.45, auto: false, range: 115, zoom: 2, scope: 'optic', head: 2, tier: 2 },
  // Tier 3: tactical, area denial, and specialists
  escopeta: { id: 'escopeta', name: 'ESCOPETA', en: 'SHOTGUN', mag: 8, reserve: 48, rate: 1.35, pellets: 10, damage: 21, spread: 0.065, reload: 1.7, auto: false, range: 18, head: 1.5, kind: 'pellets', tier: 3 },
  escopetita: { id: 'escopetita', name: 'RECORTADA INCENDIARIA', en: 'INCENDIARY SAWED-OFF', mag: 2, reserve: 24, rate: 5.5, pellets: 12, damage: 34, incendiary: true, spread: 0.11, reload: 1.65, auto: false, range: 11, head: 1.5, kind: 'pellets', tier: 3 },
  aguijon: { id: 'aguijon', name: 'RIFLE AGUJÓN', en: 'NEEDLE RIFLE', mag: 15, reserve: 90, rate: 3.6, damage: 26, spread: 0.0018, reload: 1.5, auto: false, range: 140, zoom: 2.2, scope: 'optic', head: 2.2, kind: 'needle_rifle', combine: 4, combineDamage: 110, combineRadius: 2.6, tier: 3 },
  trabuco: { id: 'trabuco', name: 'TRABUCO', en: 'GRENADE LAUNCHER', mag: 6, reserve: 24, rate: 2.0, damage: 130, spread: 0.012, reload: 1.85, auto: false, head: 1, kind: 'grenade_shot', radius: 3.8, speed: 36, grav: 12, bounces: 1, fuse: 1.4, meleeBonus: 99, tier: 3 },
  lanzallamas: { id: 'lanzallamas', name: 'LANZALLAMAS', en: 'FLAMETHROWER', mag: 40, reserve: 120, rate: 10, damage: 15, spread: 0.14, reload: 2.1, auto: true, range: 11, head: 1, kind: 'flame', burnDmg: 9, burnSecs: 3, patchSecs: 5, patchRadius: 1.15, maxPatches: 24, tier: 3 },
  haz: { id: 'haz', name: 'HAZ DE LUZ', en: 'FOCUS BEAM', mag: 100, reserve: 0, rate: 10, damage: 10, rampMax: 26, rampSecs: 1.2, spread: 0, reload: 1.9, auto: true, range: 75, head: 1.35, kind: 'stream', shieldMult: 1.35, heat: true, heatPerShot: 6.2, coolRate: 30, tier: 3 },
  // Tier 4: power weapons
  francotirador: { id: 'francotirador', name: 'FRANCOTIRADOR', en: 'SNIPER', mag: 4, reserve: 24, rate: 1.1, damage: 110, spread: 0, reload: 1.7, auto: false, range: 220, head: 3, pierce: 2, zoom: 3.2, tier: 4 },
  machete: { id: 'machete', name: 'MACHETE DE ENERGÍA', en: 'ENERGY MACHETE', mag: 12, reserve: 0, rate: 1.7, damage: 215, reach: 2.9, lunge: 6.5, meleeBonus: 99, auto: false, head: 1, kind: 'melee', tier: 4 },
  acido: { id: 'acido', name: 'CAÑÓN DE ÁCIDO', en: 'ACID CANNON', mag: 5, reserve: 20, rate: 1.8, damage: 175, spread: 0.01, reload: 2.0, auto: false, head: 1, kind: 'fuel_rod', radius: 4.8, speed: 38, grav: 6, bounces: 1, fuse: 2.6, poolRadius: 2.15, poolSecs: 4, corrosionSecs: 2, corrosionDamage: 5, tier: 4 },
  arpon: { id: 'arpon', name: 'ARPÓN', en: 'SKEWER', mag: 1, reserve: 12, rate: 0.85, damage: 230, spread: 0, reload: 2.0, auto: false, range: 170, zoom: 1.6, scope: 'optic', head: 2.5, pierce: 4, tier: 4 },
  laser: { id: 'laser', name: 'CAÑÓN LÁSER', en: 'LASER CANNON', mag: 10, reserve: 0, zoom: 2.5, scope: 'optic', rate: 0.75, damage: 320, spread: 0, reload: 2.0, auto: false, range: 160, head: 1.5, kind: 'beam', charge: 1.35, pierce: 6, tier: 4 },
  cohetes: { id: 'cohetes', name: 'LANZACOHETES', en: 'ROCKET LAUNCHER', mag: 2, reserve: 10, rate: 1, damage: 340, radius: 6.8, speed: 24, reload: 2.0, auto: false, head: 1, kind: 'rocket', tier: 4 },
  martillo: { id: 'martillo', name: 'MARTILLO DE GRAVEDAD', en: 'GRAVITY HAMMER', mag: 10, reserve: 0, rate: 0.95, damage: 245, radius: 4.6, reach: 2.6, lunge: 5, auto: false, head: 1, kind: 'melee', slam: true, tier: 4 },
  // the jeep's mounted gun: endless belt, it just gets hot
  torreta: { id: 'torreta', name: 'AMETRALLADORA', en: 'MACHINE GUN', mag: 60, reserve: 0, rate: 11, damage: 13, spread: 0.018, reload: 2.2, auto: true, range: 90, head: 1.5, mounted: true, tier: -1 },
  rayo: { id: 'rayo', name: 'PISTOLA DE RAYOS', en: 'RAY GUN', mag: 12, reserve: 48, rate: 3, damage: 55, spread: 0, reload: 1.8, auto: false, range: 65, head: 1.5, radius: 2.8, splashDamage: 80, tier: 4 },
};
export const WEAPON_IDS = Object.keys(WEAPONS);
export const HAND_WEAPONS = WEAPON_IDS.filter((id) => !WEAPONS[id].mounted);
export const START_WEAPONS = ['rifle', 'pistol'];
// Supply truck tiers (1..4) and staples that are always dropped off alongside the featured wave weapon.
export const TRUCK_TIERS = HAND_WEAPONS.filter((id) => WEAPONS[id].tier > 0).sort((a, b) => WEAPONS[a].tier - WEAPONS[b].tier);
export const TRUCK_BRACKETS = [1, 2, 3, 4].map((tier) => HAND_WEAPONS.filter((id) => WEAPONS[id].tier === tier));
export const TRUCK_ALWAYS = ['francotirador'];
export function truckBracket(waveCleared) {
  const w = Math.max(1, Math.floor(Number(waveCleared) || 1));
  if (w <= 2) return 0;
  if (w <= 4) return 1;
  if (w <= 7) return 2;
  return 3;
}
export function truckWeapon(waveCleared, rnd = Math.random, used = null) {
  const w = Math.max(1, Math.floor(Number(waveCleared) || 1));
  if (w === 1) return 'chispas';
  const pool = TRUCK_BRACKETS[truckBracket(w)];
  const fresh = used && used.size ? pool.filter((id) => !used.has(id)) : pool;
  const pick = fresh.length ? fresh : pool;
  return pick[Math.floor(rnd() * pick.length) % pick.length];
}
export const SHOVE = {
  gun: 0.04, escopeta: 1, escopetita: 1.35, chata: 0.85, clavadora: 0.25, revolver: 0.18,
  arpon: 2.2, francotirador: 0.5, laser: 0.6, melee: 1.2, frag: 1.6, sticky: 1.6,
  rocket: 2.8, grenade_shot: 2.2, fuel_rod: 2.4, plasma_orb: 1.6, combine: 1.2, slam: 3,
};
// The piñata off the ground and the walls: `up` of its drop comes back as a bounce and `keep` of its pace survives one
// (a drop slower than `min` m/s just rolls, losing pace at `roll` per second); off a wall it keeps `wall` of the speed
// into it and `slide` of the speed along it.
export const BOUNCE = { up: 0.4, keep: 0.55, min: 1.6, roll: 4.5, wall: 0.45, slide: 0.85 };
export const headMult = (id) => WEAPONS[id]?.head ?? 1;
// damage at a distance: full out to 40% of the range, then down to a quarter at the range (pellets drop to nothing past 1.5x)
export function falloff(id, dist) {
  const w = WEAPONS[id]; if (!w.range) return 1;
  if (dist <= w.range * 0.4) return 1;
  if (dist >= w.range) return w.kind === 'pellets' ? Math.max(0, 0.25 * (1 - (dist - w.range) / (w.range * 0.5))) : 0.5;
  return 1 - 0.75 * (dist - w.range * 0.4) / (w.range * 0.6);
}

// The horde. Cartoon party-crashers at first; from wave 5 the canyon gets uglier, and from wave 10 it gets dark.
//   role: melee (it comes at you), ranged (it keeps its distance and shoots), special (its own kind of trouble)
//   proj: what it throws or fires. damage per shot, every = seconds between volleys, speed m/s, keep = the
//         distance it likes to fight from, range = how far it will throw, burst = shots per volley,
//         burstGap = seconds between them, aim = the tell before the first shot, spread = how badly it aims,
//         kind = which thing it is throwing (the client draws it)
//   luchador   fast, grabby, tackles from a few metres out
//   mariachi   keeps their distance and lobs musical notes
//   granjero   a farmer with a pitchfork: slow, tanky
//   volador    one luchador in five: a winged mask and a long cape. Crouches, shouts, then sails high across the
//              canyon in a diving-eagle arc and lands on you with a shockwave (an original move)
//   gordo      (wave 3+) La Doña, the heavyweight: a huge woman in a flowered huipil, ten times a luchador's toughness, slow.
//              Belly-flops on you from a few metres out (and shouts ¡TORTA! when she lands), or wraps you in a bear hug up close.
//              Both wind up first, so you can get out of the way
//   padre      blesses nearby foes (heals them, hurries them along), weak in a scrap
//   chupacabra (wave 5+) gaunt, spiny and horribly fast, twitchy, pounces, takes the fort stairs
//   llorona    (wave 10+) floats, weeps, drifts through walls, wails, appears behind you
//   cucuy      (wave 10+) a hulking thing from under the bed: slow, huge hits
//   nahual     (wave 10+) a shapeshifter: a cloaked man that drops onto all fours as a wolf and runs you down
//   lechuza    (wave 10+) an owl-witch that circles high over the canyon and dives at your head
// head: where the head hitbox sits (height above the feet, radius, how far forward of the middle).
export const ENEMIES = {
  luchador: { role: 'melee', hp: 90, speed: 4.7, radius: 0.45, height: 1.9, hit: 12, every: 0.85, reach: 1.55, tackle: { range: 7, speed: 2.1, time: 0.6, damage: 22, cool: 4 }, points: 100, head: { y: 1.8, r: 0.3, f: 0 } },
  mariachi: { role: 'ranged', hp: 80, speed: 3.1, radius: 0.42, height: 1.85, hit: 7, every: 1.0, reach: 1.5, note: { damage: 10, every: 1.9, speed: 16, keep: 11, range: 30, kind: 0, burst: 3, burstGap: 0.16, aim: 0.45, spread: 0.035 }, points: 120, head: { y: 1.8, r: 0.3, f: 0 } },
  granjero: { role: 'melee', hp: 210, speed: 2.5, radius: 0.5, height: 1.95, hit: 20, every: 1.3, reach: 2.1, proj: { damage: 18, every: 3.1, speed: 17, keep: 7, range: 24, kind: 1, burst: 1, aim: 0.7, spread: 0.05, grav: 9 }, points: 130, head: { y: 1.82, r: 0.3, f: 0 } },
  padre: { role: 'ranged', hp: 150, speed: 2.7, radius: 0.46, height: 1.95, hit: 8, every: 1.1, reach: 1.5, bless: { every: 3.5, radius: 8, heal: 0.3, haste: 1.25, time: 3 }, keep: 6, proj: { damage: 11, every: 3.6, speed: 14, keep: 10, range: 24, kind: 2, burst: 2, burstGap: 0.3, aim: 0.8, spread: 0.04, grav: 6 }, points: 160, head: { y: 1.82, r: 0.3, f: 0 } },
  chupacabra: { role: 'melee', hp: 75, speed: 6.1, radius: 0.42, height: 1.15, hit: 13, every: 0.5, reach: 1.5, tackle: { range: 7.5, speed: 1.85, time: 0.42, damage: 20, cool: 3.2 }, proj: { damage: 8, every: 2.6, speed: 26, keep: 8, range: 22, kind: 3, burst: 2, burstGap: 0.2, aim: 0.35, spread: 0.06, grav: 4 }, points: 150, jitter: true, head: { y: 0.95, r: 0.25, f: 0.55 } },
  llorona: { role: 'special', hp: 660, speed: 2.6, radius: 0.45, height: 2.1, hit: 18, every: 1.2, reach: 1.8, float: 0.55, etereo: true, wail: { every: 7, radius: 10, damage: 8 }, blink: { every: 10, dist: 6, min: 11 }, points: 500, cap: 2, head: { y: 1.85, r: 0.28, f: 0 } },
  cucuy: { role: 'special', hp: 560, speed: 3.4, radius: 0.62, height: 2.65, hit: 34, every: 1.4, reach: 2.3, points: 350, cap: 3, head: { y: 2.38, r: 0.36, f: 0.05 } },
  nahual: { role: 'melee', hp: 230, speed: 5.5, radius: 0.5, height: 1.4, hit: 16, every: 0.7, reach: 1.7, tackle: { range: 8, speed: 1.8, time: 0.48, damage: 22, cool: 3.4 }, shift: { man: 0.55, wolf: 1.12, every: 4.5 }, points: 200, cap: 6, head: { y: 1.1, r: 0.27, f: 0.6 } },
  // leap: min/range to start it, windup (the tell), air time, apex height, landing radius, damage at the middle, cooldown,
  // knockback (m), recover (stands there after landing), dy (most height difference it will jump)
  volador: { role: 'melee', hp: 115, speed: 4.4, radius: 0.45, height: 1.9, hit: 12, every: 0.85, reach: 1.55, leap: { min: 6, range: 17, windup: 0.8, air: 1.15, apex: 5.5, radius: 2.5, damage: 42, cool: 7, push: 2.2, recover: 0.7, dy: 3.5 }, points: 180, head: { y: 1.8, r: 0.3, f: 0 } },
  // ten luchadors' worth of health; heavy (barely shoved by hits) and only fits through doors
  gordo: { role: 'melee', hp: 900, speed: 2.1, radius: 0.78, height: 2.15, hit: 24, every: 1.3, reach: 1.9, grab: { windup: 0.85, damage: 80, reach: 2.2, cool: 2.4 },
    leap: { min: 2.6, range: 6.5, windup: 1.1, air: 0.6, apex: 1.5, radius: 2.8, damage: 115, cool: 4.5, push: 2.8, recover: 1.0, dy: 1.0 }, heavy: true, doors: true, points: 800, cap: 3, head: { y: 2.0, r: 0.33, f: 0.05 } },
  lechuza: { role: 'special', hp: 120, speed: 4.5, radius: 0.5, height: 1.0, hit: 12, every: 2.1, reach: 1.7, fly: { cruise: 7, swoop: 6.6, near: 9, windup: 0.45 }, points: 220, cap: 4, head: { y: 0.8, r: 0.26, f: 0.2 } },
};
export const ENEMY_TYPES = Object.keys(ENEMIES);
export const FOLKLORE = ['llorona', 'cucuy', 'nahual', 'lechuza'];
// What the big ones leave behind when they go down. A wave 10 kill should be worth walking into.
export const WEAPON_DROPS = { gordo: 'martillo', llorona: 'laser', cucuy: 'cohetes', lechuza: 'agujas', nahual: 'chispas' };
// where an enemy's head is, given its pose (yaw: facing (-sin, -cos) like everything else; lift for floaters/flyers)
export function headOf(type, x, y, z, yaw = 0) {
  const h = ENEMIES[type].head;
  return { x: x - Math.sin(yaw) * h.f, y: y + h.y, z: z - Math.cos(yaw) * h.f, r: h.r };
}

// La Bufadora: a shared, server-timed geyser. Everyone sees the same rumble, then the same blast.
// period is seconds between blows (from the moment the match leaves the lobby); warn is the gurgle lead-in.
export const BUFADORA_RULES = { period: 60, warn: 4, blast: 4.8, fade: .65, launchVy: 39, enemyVy: 24 };

// One-shot tactical equipment drops (carried singly, consumed on use).
export const EQUIP = {
  burbuja: { id: 'burbuja', name: 'CARPA ESCUDO', en: 'BUBBLE SHIELD', radius: 3.4, duration: 14 },
  regenerador: { id: 'regenerador', name: 'REGENERADOR', en: 'REGENERATOR', radius: 3.6, duration: 12, heal: 28, shield: 55 },
  drenaje: { id: 'drenaje', name: 'CHISPA EMP', en: 'POWER DRAIN', radius: 4.5, duration: 7, dps: 26, blast: 110, speed: 13 },
};
export const EQUIP_IDS = Object.keys(EQUIP);

export const MATCH = {
  tickHz: 10, maxAlive: 30, maxPlayers: 12, breakSecs: 4, firstBreakSecs: 5, overSecs: 40,
  downedSecs: 0, reviveSecs: 3, reviveRange: 1.9, buyRange: 1.8, elote: { heal: 30, grenades: 2, cool: 60 },
  offlineDropSecs: 20, emptyResetSecs: 20, pickupLife: 25,
  lobbyCountdown: 5, truck: { grab: 3.4, reach: 5 }, chupaWave: 5, nightWave: 10, jeepWave: 15, gordoWave: 3, voladorEvery: 5,
  jeep: { enter: 3.2, maxSpeed: 19, runOver: 260, hp: 1200 },
  spots: { ammoEvery: 18, nadeEvery: 26, maxAmmo: 4, maxNades: 3 },
  points: { hit: 5, revive: 60, pvpKill: 100, head: 5, highlight: 150 },
};

export const STREAK = {
  paradoAt: 2, paradoDelay: 2.4,
  plataAt: 4, plataShield: 40,
  meromeroAt: 6, extraNade: 1, reloadK: 0.85,
};
export function streakTier(streak = 0) {
  if (streak >= STREAK.meromeroAt) return { id: 'meromero', name: 'EL MEROMERO', delay: STREAK.paradoDelay, shieldBonus: STREAK.plataShield, extraNade: STREAK.extraNade, reloadK: STREAK.reloadK };
  if (streak >= STREAK.plataAt) return { id: 'plata', name: 'ESCUDO DE PLATA', delay: STREAK.paradoDelay, shieldBonus: STREAK.plataShield, extraNade: 0, reloadK: 1 };
  if (streak >= STREAK.paradoAt) return { id: 'parado', name: 'BIEN PARADO', delay: STREAK.paradoDelay, shieldBonus: 0, extraNade: 0, reloadK: 1 };
  return null;
}

// ---- your look: picked in the lobby, saved to your profile, worn in the match. Each slot is an option index.
export const LOOK = {
  poncho: ['ROSA', 'TURQUESA', 'MARIGOLD', 'NEGRO', 'ARCOÍRIS', 'ZIGZAG'],
  sombrero: ['CHARRO', 'RANCHERO', 'SOMBRERÓN', 'NINGUNO', 'LUCHADOR', 'CORONA DOÑA', 'CUERNOS TORO'],
  hatColor: ['PAJA', 'NEGRO', 'BLANCO', 'ROJO', 'VERDE', 'AZUL'],
  bigote: ['MANUBRIO', 'HERRADURA', 'LÁPIZ', 'NINGUNO', 'CALAVERA'],
  cuello: ['NINGUNO', 'PALIACATE', 'SARAPE'],
  cuelloColor: ['ROJO', 'AZUL', 'NEGRO', 'MORADO', 'VERDE', 'NARANJA'],
  botas: ['CAFÉ', 'NEGRAS', 'PITÓN', 'ORO'],
};
// The English behind each look option, index for index, so the lobby can explain the clothes.
export const LOOK_EN = {
  poncho: ['ROSE', 'TURQUOISE', 'MARIGOLD', 'BLACK', 'RAINBOW', 'ZIGZAG'],
  sombrero: ['CHARRO', 'RANCHERO', 'BIG SOMBRERO', 'NONE', 'WRESTLER MASK', 'DOÑA CROWN', 'BULL HORNS'],
  hatColor: ['STRAW', 'BLACK', 'WHITE', 'RED', 'GREEN', 'BLUE'],
  bigote: ['HANDLEBAR', 'HORSESHOE', 'PENCIL', 'NONE', 'SKULL'],
  cuello: ['NONE', 'NECKERCHIEF', 'SARAPE'],
  cuelloColor: ['RED', 'BLUE', 'BLACK', 'PURPLE', 'GREEN', 'ORANGE'],
  botas: ['BROWN', 'BLACK', 'PYTHON', 'GOLD'],
};
export const LOOK_KEYS = Object.keys(LOOK);
export const DEFAULT_LOOK = [0, 0, 0, 0, 1, 0, 0];
export const LOOK_UNLOCKS = {
  sombrero: { 4: 5, 5: 10, 6: 15 },
  bigote: { 4: 10 },
  botas: { 3: 15 },
};
export const MILESTONE_NAMES = {
  5: 'MÁSCARA DE LUCHADOR',
  10: 'CORONA DOÑA · CALAVERA',
  15: 'CUERNOS TORO · BOTAS DE ORO',
};
export const lookNeedWave = (key, idx) => LOOK_UNLOCKS[key]?.[idx] || 0;
export const lookUnlocked = (key, idx, bestWave = 0) => bestWave >= lookNeedWave(key, idx);
// anything that came off the wire, made into a valid look (unknowns or locked items fall back to the default)
export function cleanLook(a, bestWave = Infinity) {
  const src = typeof a === 'string' ? [...a].map(Number) : Array.isArray(a) ? a : [];
  return LOOK_KEYS.map((k, i) => {
    const v = Math.floor(Number(src[i]));
    return Number.isFinite(v) && v >= 0 && v < LOOK[k].length && lookUnlocked(k, v, bestWave) ? v : DEFAULT_LOOK[i];
  });
}
export const lookStr = (a) => cleanLook(a).join('');

export function createPlayer(slots = START_WEAPONS) {
  const weapons = {}; for (const id of slots) weapons[id] = loadout(id);
  return { health: HEALTH.max, shield: SHIELD.max, lastHit: -Infinity, nades: { frag: GRENADES.start, sticky: STICKY.start }, dead: false, meleeAt: -Infinity,
    weapons, current: slots[0], other: slots[1] };
}
export function loadout(id) { const w = WEAPONS[id]; return { id, mag: w.mag, reserve: w.reserve, nextShot: 0, reloadUntil: 0 }; }
// swap the gun in hand for a new one (or top up the one you already carry). Returns 'new' | 'refill'.
export function giveWeapon(p, id) {
  if (p.weapons[id]) { const s = p.weapons[id], w = WEAPONS[id]; s.mag = w.mag; s.reserve = Math.max(s.reserve, w.reserve); return 'refill'; }
  delete p.weapons[p.current]; p.weapons[id] = loadout(id); p.current = id; return 'new';
}

// Shield takes the hit first; whatever is left over goes to health. Every hit restarts the recharge delay.
// With `capped`, health loss is held to HEALTH.burst plus HEALTH.drain a second (the rest of the hit is lost).
export function applyDamage(p, amount, now, capped = false) {
  if (p.dead || amount <= 0) return { shieldBroke: false, dead: p.dead, toShield: 0, toHealth: 0 };
  const hadShield = p.shield > 0;
  const toShield = Math.min(p.shield, amount);
  p.shield -= toShield;
  const recent = Math.max(0, (p.hurt || 0) - (now - (p.hurtAt ?? now)) * HEALTH.drain);
  const toHealth = Math.min(p.health, amount - toShield, capped ? Math.max(0, HEALTH.burst - recent) : Infinity);
  p.health -= toHealth;
  p.hurt = recent + toHealth; p.hurtAt = now;
  p.lastHit = now;
  if (p.health <= 0) { p.health = 0; p.dead = true; }
  return { shieldBroke: hadShield && p.shield <= 0, dead: p.dead, toShield, toHealth };
}

// Returns 'charging' while it refills, 'full' on the tick it tops off, otherwise null.
export function tickShield(p, now, dt, max = SHIELD.max, delay = SHIELD.delay) {
  if (p.dead || p.shield >= max || now - p.lastHit < delay) return null;
  p.shield = Math.min(max, p.shield + SHIELD.rate * dt);
  return p.shield >= max ? 'full' : 'charging';
}

export const heal = (p, n, max = HEALTH.max) => { if (!p.dead) p.health = Math.min(max, p.health + n); };
export function reloading(p, now) { return (p.weapons[p.current]?.reloadUntil || 0) > now; }

// One trigger pull. Returns true if a round left the barrel. An empty magazine starts a reload by itself.
// Heat weapons spend `heatPerShot` from `mag` (100 = cold, 0 = overheated vent). Melee weapons spend one charge per swing.
export function tryFire(p, now, reloadK = 1, cost = null) {
  const s = p.weapons[p.current], w = WEAPONS[s.id];
  if (p.dead || s.reloadUntil > now || now < s.nextShot) return false;
  if (w.heat) {
    const spend = cost ?? (w.heatPerShot || 5);
    if (s.mag <= 0) { startReload(p, now, reloadK); return false; }
    s.mag = Math.max(0, s.mag - spend);
    s.nextShot = now + 1 / w.rate;
    s.lastFire = now;
    if (s.mag <= 0) startReload(p, now, reloadK);
    return true;
  }
  const spend = cost ?? 1;
  if (s.mag <= 0) { startReload(p, now, reloadK); return false; }
  if (s.mag < spend) return false;
  s.mag -= spend; s.nextShot = now + 1 / w.rate;
  if (s.mag === 0) startReload(p, now, reloadK);
  return true;
}
export function startReload(p, now, reloadK = 1) {
  const s = p.weapons[p.current], w = WEAPONS[s.id];
  if (s.reloadUntil > now || s.mag >= w.mag) return false;
  if (w.mounted || w.heat) { s.reloadUntil = now + w.reload * reloadK; return true; } // the belt or coil cools down instead
  if (s.reserve <= 0) return false;
  s.reloadUntil = now + w.reload * reloadK;
  return true;
}
export function tickReload(p, now) {
  for (const s of Object.values(p.weapons)) {
    if (s.reloadUntil && s.reloadUntil <= now) {
      const w = WEAPONS[s.id];
      if (w.mounted || w.heat) { s.mag = w.mag; s.reloadUntil = 0; continue; }
      const take = Math.min(w.mag - s.mag, s.reserve);
      s.mag += take; s.reserve -= take; s.reloadUntil = 0;
    }
  }
}
export function tickHeat(p, now, dt) {
  for (const s of Object.values(p.weapons)) {
    const w = WEAPONS[s.id];
    if (!w?.heat || s.reloadUntil > now || s.mag >= w.mag) continue;
    if (now - (s.lastFire || -Infinity) < 0.22) continue;
    s.mag = Math.min(w.mag, s.mag + (w.coolRate || 28) * dt);
  }
}
export function swapWeapon(p) {
  const s = p.weapons[p.current]; if (s) s.reloadUntil = 0; // swapping cancels a reload, like you'd expect
  [p.current, p.other] = [p.other, p.current];
}
export function addAmmo(p, id, n) { const s = p.weapons[id]; if (!s || !WEAPONS[id].reserve) return; s.reserve = Math.min(WEAPONS[id].reserve * 2, s.reserve + n); }
// top up one gun (or melee charges) to a full magazine and at least a full reserve; cancels a reload in progress
export function refillWeapon(p, id) {
  const w = WEAPONS[id], s = p.weapons[id];
  if (!w || !s) return false;
  s.mag = w.mag;
  if (w.reserve) s.reserve = Math.max(s.reserve, w.reserve);
  s.reloadUntil = 0;
  return true;
}
// one ammo box: about a third of a full reserve for each gun you carry (melee charges don't come in boxes)
export const ammoPack = (id) => Math.ceil((WEAPONS[id]?.reserve || 0) / 3);
export function addGrenade(p, n = 1, kind = 'frag', extraCap = 0) {
  const cap = (kind === 'sticky' ? STICKY.max : GRENADES.max) + extraCap;
  const before = p.nades[kind] || 0; p.nades[kind] = Math.min(cap, before + n); return p.nades[kind] - before;
}
export function throwGrenade(p, kind = 'frag') { if (p.dead || !(p.nades[kind] > 0)) return false; p.nades[kind] -= 1; return true; }
export function tryMelee(p, now, cooldown = MELEE.cooldown) { if (p.dead || now - p.meleeAt < cooldown) return false; p.meleeAt = now; return true; }

// Splash falls off linearly to nothing at the edge of the blast.
export const splash = (dist, radius = GRENADES.radius, damage = GRENADES.damage) => (dist >= radius ? 0 : Math.round(damage * (1 - dist / radius)));

// ---- waves. Round n with `players` people in the match. Deterministic given rnd.
export function waveSize(n, players = 1) {
  const base = 6 + 2.4 * n + 0.15 * n * n;
  return Math.min(100, Math.round(base * (1 + 0.1 * (Math.max(1, players) - 1)))); // each extra player: 10% more
}
export function waveScale(n, diff = DEFAULT_DIFF) {
  const d = diffOf(diff);
  return {
    hp: d.hp,
    speed: d.spd,
    damage: d.dmg,
    gap: Math.max(0.32, (1.5 - 0.08 * n) * d.gap),
  };
}
export function waveMix(n) { // shares of each type for round n
  const mariachi = n < 2 ? 0 : Math.min(0.3, 0.12 + 0.025 * n);
  const padre = n < 4 ? 0 : Math.min(0.12, 0.06 + 0.01 * n);
  const granjero = n < 2 ? 0.25 : Math.min(0.25, 0.2 + 0.01 * n);
  const chupacabra = n < MATCH.chupaWave ? 0 : Math.min(0.22, 0.1 + 0.015 * (n - MATCH.chupaWave));
  const night = n >= MATCH.nightWave, dn = Math.max(0, n - MATCH.nightWave);
  const cucuy = night ? Math.min(0.1, 0.05 + 0.01 * dn) : 0;
  const nahual = night ? Math.min(0.15, 0.08 + 0.014 * dn) : 0;
  const lechuza = night ? Math.min(0.12, 0.07 + 0.01 * dn) : 0;
  const llorona = 0; // placed by hand below: one a wave at night, two from the jeep wave on
  const mix = { mariachi, granjero, padre, chupacabra, llorona, cucuy, nahual, lechuza, volador: 0, gordo: 0 }; // voladores and gordos are placed by hand
  const rest = Object.values(mix).reduce((a, b) => a + b, 0);
  if (rest > 0.85) for (const k of Object.keys(mix)) mix[k] *= 0.85 / rest; // luchadors never vanish entirely
  mix.luchador = 1 - Object.values(mix).reduce((a, b) => a + b, 0);
  return mix;
}
// the heavyweights: one from wave 3, two from wave 7, three from wave 11 on
export const gordos = (n) => (n < MATCH.gordoWave ? 0 : Math.min(3, 1 + Math.floor((n - MATCH.gordoWave) / 4)));
export function waveRoster(n, players = 1, rnd = Math.random) {
  const size = waveSize(n, players), mix = waveMix(n), out = [];
  for (const t of ENEMY_TYPES) for (let i = 0; i < Math.round(size * mix[t]); i++) out.push(t);
  while (out.length < size) out.push('luchador');
  out.length = size;
  const must = [];
  if (n >= 4) must.push('padre');
  if (n >= MATCH.chupaWave) must.push('chupacabra', 'chupacabra');
  if (n >= MATCH.nightWave) must.push('llorona', 'cucuy', 'nahual', 'lechuza');
  if (n >= MATCH.jeepWave) must.push('llorona');
  for (let i = 0; i < gordos(n); i++) must.push('gordo');
  for (const t of must) { const have = out.filter((x) => x === t).length, need = must.filter((x) => x === t).length; if (have < need) { let i = out.lastIndexOf('luchador'); if (i < 0) i = out.findLastIndex((x) => !must.includes(x)); if (i >= 0) out[i] = t; } }
  // one luchador in every five is a volador
  let lu = 0; for (let i = 0; i < out.length; i++) if (out[i] === 'luchador' && ++lu % MATCH.voladorEvery === 0) out[i] = 'volador';
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
export const waveBonus = (n, diff = DEFAULT_DIFF) => Math.round(50 * n * diffOf(diff).pay);
// Once per day per wave cleared: modest partner bug XP (1 -> 2 -> ... -> 20), higher cash ($20 -> $50 -> $90 -> ... -> $1,500), scaled by difficulty.
export const waveBugXp = (n, diff = DEFAULT_DIFF) => {
  const w = Math.min(20, Math.max(1, Math.floor(Number(n) || 1)));
  const pay = diffOf(diff).pay;
  return Math.max(1, pay > 1 ? Math.ceil(w * pay) : Math.round(w * pay));
};
export const waveCash = (n, diff = DEFAULT_DIFF) => {
  const w = Math.max(1, Math.floor(Number(n) || 1));
  return Math.round(Math.min(1500, 15 * w + 5 * w * w) * diffOf(diff).pay);
};
export const killPoints = (type, how) => Math.round(ENEMIES[type].points * (how === 'melee' ? 1.6 : how === 'barrel' ? 1.35 : how === 'grenade' || how === 'salsa' ? 1.25 : how === 'head' ? 1.3 : 1));

// Ray (origin o, unit direction d) against a sphere: distance to the hit or Infinity.
export function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  if (t >= 0) return t;
  const t2 = -b + Math.sqrt(disc);
  return t2 >= 0 ? 0 : Infinity;
}
export { rayBox, pushOut } from './map.js';

// Directional hit indicators: relative angle, stereo pan, multi-hit merging, decay, and screen-edge intensities.
export function hitRelative(px, pz, yaw, hx, hz) {
  if (hx === null || hx === undefined || hz === null || hz === undefined) {
    return { front: 0, side: 0, angle: 0, pan: 0, omni: true };
  }
  const dx = hx - px, dz = hz - pz, d = Math.hypot(dx, dz);
  if (d < 0.08) return { front: 0, side: 0, angle: 0, pan: 0, omni: true };
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const ux = dx / d, uz = dz / d;
  const front = ux * fx + uz * fz, side = ux * rx + uz * rz;
  return { front, side, angle: Math.atan2(side, front), pan: Math.max(-0.85, Math.min(0.85, side)), omni: false };
}

export function pushDamageHit(hits, { px = 0, pz = 0, x = null, z = null, amount = 12, onShield = false, shieldBroke = false } = {}, maxHits = 4) {
  const flesh = !onShield || !!shieldBroke;
  const caliber = Math.max(0.45, Math.min(1, 0.35 + (Number(amount) || 12) / 45));
  const weight = Math.min(1, caliber + (flesh ? 0.2 : 0));
  const dur = shieldBroke ? 1.15 : flesh ? 0.95 : 0.75;
  const dx = x !== null && x !== undefined ? x - px : 0;
  const dz = z !== null && z !== undefined ? z - pz : 0;
  const dist = Math.hypot(dx, dz);
  const omni = x === null || x === undefined || z === null || z === undefined || dist < 0.08;

  if (!omni) {
    const ux = dx / dist, uz = dz / dist;
    for (const h of hits) {
      if (h.omni) continue;
      const hx = h.x - px, hz = h.z - pz, hd = Math.hypot(hx, hz);
      if (hd >= 0.08 && (hx / hd) * ux + (hz / hd) * uz > 0.88) {
        h.x = x; h.z = z;
        h.weight = Math.min(1, Math.max(h.weight, weight) + 0.18);
        h.dur = Math.max(h.dur, dur);
        h.life = h.dur;
        h.flesh = h.flesh || flesh;
        return h;
      }
    }
  } else {
    for (const h of hits) {
      if (!h.omni) continue;
      h.weight = Math.min(1, Math.max(h.weight, weight) + 0.18);
      h.dur = Math.max(h.dur, dur);
      h.life = h.dur;
      h.flesh = h.flesh || flesh;
      return h;
    }
  }

  const entry = { x, z, omni, weight, dur, life: dur, flesh };
  if (hits.length >= maxHits) {
    let minIdx = 0;
    for (let i = 1; i < hits.length; i++) {
      if (hits[i].life * hits[i].weight < hits[minIdx].life * hits[minIdx].weight) minIdx = i;
    }
    hits[minIdx] = entry;
  } else {
    hits.push(entry);
  }
  return entry;
}

export function tickDamageHits(hits, dt) {
  for (let i = hits.length - 1; i >= 0; i--) {
    hits[i].life -= dt;
    if (hits[i].life <= 0) hits.splice(i, 1);
  }
}

export function damageHudState(px, pz, yaw, hits) {
  let top = 0, right = 0, bottom = 0, left = 0, flesh = false;
  const arcs = [];
  for (const h of hits) {
    if (h.life <= 0) continue;
    if (h.flesh) flesh = true;
    const fade = Math.pow(Math.max(0, Math.min(1, h.life / h.dur)), 0.75);
    const w = h.weight * fade;
    const rel = h.omni ? { omni: true } : hitRelative(px, pz, yaw, h.x, h.z);
    if (rel.omni) {
      top += 0.65 * w; right += 0.65 * w; bottom += 0.65 * w; left += 0.65 * w;
    } else {
      left += Math.max(0, -rel.side) * w;
      right += Math.max(0, rel.side) * w;
      bottom += Math.max(0, -rel.front) * 1.12 * w;
      top += Math.max(0, rel.front) * 0.72 * w;
      arcs.push({ angle: rel.angle, op: Math.min(1, w * 1.05), flesh: !!h.flesh });
    }
  }
  arcs.sort((a, b) => b.op - a.op);
  return {
    top: Math.min(1, top),
    right: Math.min(1, right),
    bottom: Math.min(1, bottom),
    left: Math.min(1, left),
    flesh,
    arcs: arcs.slice(0, 4),
  };
}
