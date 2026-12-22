// Every number a bug has, under one name each, with what it does and how to change it. The Barn's Stats tab, the
// Combat tab's totals and the Gym all read their rows from here, so a stat is called the same thing and explained the
// same way wherever it shows. The numbers come from the server's view of the bug (server/barn.js) and the gym's own
// constants (server/engine/gym.js); nothing here decides anything.
import { STANCES } from '../../../server/engine/bug-combat.js';
import { isRarePlus } from '../../../server/engine/bug-types.js';
import { GRIT_MAX } from '../../../server/engine/bout.js';
import { GUIDE_ENERGY, FIT_CAP, ROID_POWER, ROID_BULK, TIRED_BELOW, TIRED_SLOW, SLOWEST, ENERGY_PER_HOUR, FIT_GRACE_DAYS, FIT_FADE_PER_DAY, DECAY_PER_HOUR, PATHS } from '../../../server/engine/gym.js';

const pc = (v, digits = 1) => `${+(v * 100).toFixed(digits)}%`;
const plus = (v) => `${v < 0 ? '−' : '+'}${pc(Math.abs(v))}`;
const days = (ms) => Math.max(1, Math.ceil(ms / 86400e3));
const NO_GYM = { power: 0, bulk: 0, fit: 0, roid: 0, energy: 100, mineSpeed: 1, rage: 0, balk: 0, flex: 0, slow: 0 };

/** The four groups of the sheet, in the order they are read. A row a bug has no use for (no Juice, no rage) is left out. */
export const STAT_GROUPS = [
  ['Care', ['fed', 'mood']],
  ['Body', ['hp', 'level', 'energy']],
  ['Gym', ['training', 'juice', 'rage']],
  ['In a fight', ['damage', 'taken', 'speed', 'attack', 'defense', 'grit', 'priority']],
];

/**
 * One bug's rows by id: `{ name, value, bar (0..100), tone, sub, from, does, change, parts }`. `sub` rows are worked
 * out from the rows above them (`from` says which). `parts` are what a total is made of.
 */
export function statRows(pen, stanceId = pen?.battle?.stance) {
  const g = { ...NO_GYM, ...(pen.gym || {}) }, n = pen.needs || { hunger: 0, mood: 0 }, c = pen.combat;
  const cond = pen.condition ?? Math.min(n.hunger, n.mood); // the lower of Fed and Mood: what a fight reads
  const care = `The lower of Fed and Mood adds up to +10% damage in a fight. Right now ${plus(cond / 1000)}${n.hunger === n.mood ? '' : `, held back by ${n.hunger < n.mood ? 'Fed' : 'Mood'}`}.`;
  const stance = STANCES[stanceId] || STANCES.balanced;
  const juiceDmg = g.roid * ROID_POWER, juiceHp = g.roid * ROID_BULK;
  const gear = Number(pen.gearBonus) || 0, ward = pen.mythril ? 1 - (1 - (Number(pen.defenseBonus) || 0)) * 0.9 : Number(pen.defenseBonus) || 0; // Mythril Coat: True-silver takes a further 10%
  const level = c ? c.damageMultiplier - 1 : 0;
  const damage = (1 + level) * (1 + g.power) * (1 + cond / 1000) * (1 + gear) * stance.damage - 1;
  const taken = (1 - ward) * stance.taken - 1;
  const rows = {
    fed: { name: 'Fed', value: `${n.hunger}`, bar: n.hunger, tone: n.hunger < 30 ? 'low' : '',
      does: `${care} At 70 or more, a bug resting in a stall heals twice as fast. At 0 it stops healing. Under 10 it will not train.`,
      change: isRarePlus(pen.species)
        ? 'Feed, a meal from your bag, or a feeder. Runs down in about three and a half days (twice as fast as a common).'
        : 'Feed, a meal from your bag, or a feeder. Runs down over about a week.' },
    mood: { name: 'Mood', value: `${n.mood}`, bar: n.mood, tone: n.mood < 30 ? 'low' : '',
      does: `${care} With Fed it keeps the daily XP coming.`,
      change: 'Play, more with a toy out. Most workouts cost some. Runs down in about two and a half days.' },
    energy: { name: 'Energy', value: `${g.energy}`, bar: g.energy, tone: g.energy < TIRED_BELOW ? 'low' : '',
      does: g.energy < TIRED_BELOW
        ? `Tired. It walks at ${pc(g.mineSpeed, 0)} pace as a mine guide and has ${pc(g.slow)} less Speed in a fight.`
        : `Every workout spends it, and a mine shift as your guide takes ${GUIDE_ENERGY}. Under ${TIRED_BELOW} it is tired: slower as a mine guide (down to ${pc(SLOWEST, 0)} pace) and up to ${pc(TIRED_SLOW, 0)} less Speed in a fight.`,
      change: `Comes back ${Math.round(ENERGY_PER_HOUR * 24)} a day on its own. ${PATHS.cooldown.name} gives ${PATHS.cooldown.energy} back.` },
    training: { name: 'Training', value: plus(g.fit),
      does: `Every hit it lands does this much more damage. Tops out at +${pc(FIT_CAP, 0)}.`,
      change: `${PATHS.clean.name}, ${PATHS.spar.name} or ${PATHS.overwork.name}. ${!g.fade ? `Goes ${FIT_GRACE_DAYS} days without one and it starts to slip.`
        : g.fade.in > 0 ? `Holds for ${days(g.fade.in)} more ${days(g.fade.in) === 1 ? 'day' : 'days'} without a workout, then slips ${pc(FIT_FADE_PER_DAY, 0)} a day, no lower than +${pc(g.fade.floor)}.`
          : `Slipping ${pc(FIT_FADE_PER_DAY, 0)} a day until it works out again. It stops at +${pc(g.fade.floor)}.`}` },
    juice: { name: 'Juice', value: `${g.roid}`, bar: g.roid, tone: g.roid > 0 ? 'bad' : '',
      does: g.roid > 0
        ? `${plus(juiceDmg)} damage and ${plus(juiceHp)} HP in a fight, shrinking as it fades. It also stops listening: about ${pc(g.flex, 0)} of its turns in a fight go on flexing, and as a mine guide it stops dead about ${pc(g.balk, 0)} of the time it is checked.`
        : `Nothing in it. The vial is worth up to ${plus(100 * ROID_POWER)} damage and ${plus(100 * ROID_BULK)} HP, for a while. A juiced bug wastes turns flexing and balks in the mine.`,
      change: `${PATHS.roids.name} adds ${PATHS.roids.roid} and costs ${-PATHS.roids.needs.mood} Mood. Fades in about ${Math.round(100 / DECAY_PER_HOUR.roid / 24)} days from full. ${PATHS.cooldown.name} takes off ${-PATHS.cooldown.roid}.` },
    damage: { name: 'Damage', value: plus(damage),
      does: 'Added to every hit it lands.',
      change: 'Each part is its own row. They multiply, so the total is a little more than the sum.',
      parts: [[`Level ${pen.level}`, plus(level)], ...(g.fit ? [['Training', plus(g.fit)]] : []), ...(g.roid ? [['Juice', plus(juiceDmg)]] : []),
        ['Fed and Mood', plus(cond / 1000)], ...(gear ? [['Gear', plus(gear)]] : []), ...(stance.damage !== 1 ? [[`${stance.name} stance`, plus(stance.damage - 1)]] : [])] },
    taken: { name: 'Damage taken', value: taken ? plus(taken) : '±0%',
      does: 'Applied to every hit that lands on it. Lower is better.',
      change: 'Defense gear, or a different stance on the Combat tab.',
      parts: [...(ward ? [['Gear', plus(-ward)]] : []), ...(stance.taken !== 1 ? [[`${stance.name} stance`, plus(stance.taken - 1)]] : [])] },
  };
  if (pen.maxHp > 0) rows.hp = { name: 'HP', value: `${pen.hp}/${pen.maxHp}`, bar: pen.health ?? 100, tone: (pen.health ?? 100) <= 25 ? 'low' : '',
    does: `Health in a fight. At 0 it faints.${juiceHp ? ` Juice adds ${pc(juiceHp)} more once a fight starts.` : ''}`,
    change: 'Rest in a stall, a heal item, or the Bug Center.' };
  if (pen.xp != null) {
    const span = pen.xpNext ? pen.xpNext - pen.xpThis : 1;
    rows.level = { name: 'Level', value: `${pen.level}`, bar: pen.xpNext ? ((pen.xp - pen.xpThis) / span) * 100 : 100, tone: 'xp',
      does: 'More HP, more damage, new moves, and evolving.',
      change: `${pen.xpNext ? `${(pen.xpNext - pen.xp).toLocaleString()} XP to level ${pen.level + 1}.` : 'As high as it goes for now.'} Care, toys, the gym and fights all pay XP.` };
  }
  if (g.rage > 0) rows.rage = { name: 'Roid rage', value: pc(g.rage, 0), sub: true, from: 'from Juice', tone: 'bad',
    does: 'The chance it crushes a wild bug it has knocked out before you can get a jar on it.',
    change: 'Lower its Juice. Nothing else touches it.' };
  rows.grit = { name: 'Grit', value: `0 to ${GRIT_MAX}`,
    does: `Fills during a fight. At ${GRIT_MAX} it can Surge: that move hits 45% harder, or mends half again as much, and Grit goes back to 0.`,
    change: 'Taking a big hit, dropping under half HP, and breaking a guard or a brace each add some. Every fight starts at 0.' };
  rows.priority = { name: 'Priority', value: 'by move',
    does: 'Who acts first in a round, before Speed is looked at. A +2 move goes before a +1, and both go before everything else. Tagging in a squad mate goes before all of them.',
    change: 'It belongs to the move, not the bug. Moves that have it show +1 or +2 on the Combat tab.' };
  if (c?.stats) {
    const spd = c.stats.spd, slowed = +(spd * (1 - g.slow)).toFixed(1);
    rows.speed = { name: 'Speed', value: g.slow ? `${spd} → ${slowed}` : `${spd}`,
      does: 'The faster bug acts first when both moves have the same priority. It also helps aim and dodging.',
      change: 'Set by species and stage. A tired bug loses some until its Energy is back.',
      parts: g.slow ? [['Tired', plus(-g.slow)]] : [] };
    rows.attack = { name: 'Attack', value: `${c.stats.atk}`, does: 'How hard its hits land, set against the other bug\'s Defense.', change: 'Set by species and stage.' };
    rows.defense = { name: 'Defense', value: `${c.stats.def}`, does: 'Shrinks the hits it takes. It never causes a miss.', change: 'Set by species and stage.' };
  }
  return rows;
}
