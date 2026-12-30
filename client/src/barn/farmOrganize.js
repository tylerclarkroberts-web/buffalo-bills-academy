// GFR Farms: a read-only view of the bugs the server already sent. Nothing here changes the barn.
import { BY_ID } from '../../../server/engine/creatures.js';
import { TYPES, RARITY, typeOf } from '../../../server/engine/bug-types.js';
import { effectiveStats } from '../../../server/engine/bug-combat.js';
import { collectionRarity } from '../../../server/valley/catalog.js';
import { shownNameOf } from './bugChip.js';

export const FARM_PREFS_KEY = 'bba.gfrFarm.organize.v1';
export const FARM_SORTS = [
  ['level', 'Level'], ['rarity', 'Rarity'], ['type', 'Type'],
  ['shiny', 'Shiny'], ['hp', 'HP'], ['strength', 'Strength'],
];
export const FARM_DEFAULTS = Object.freeze({ sort: 'default', dir: 'asc', rarity: 'all', type: 'all', shinyOnly: false });

const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isEgg = (bug) => bug?.stage === 'egg';

export function farmFacts(bug) {
  if (!bug || isEgg(bug)) return { level: null, rarity: null, type: null, shiny: null, hp: null, strength: null };
  const known = !!BY_ID[bug.species];
  const stage = bug.evo ?? bug.style?.evo ?? 0;
  const rarity = known ? collectionRarity(bug.species) : null;
  const type = known ? typeOf(bug.species) : null;
  return {
    level: finite(bug.level),
    rarity: RARITY[rarity] ? rarity : null,
    type: TYPES[type] ? type : null,
    shiny: bug.shiny || bug.style?.shiny ? 1 : 0,
    hp: bug.fainted ? 0 : finite(bug.hp),
    strength: known ? effectiveStats(bug.species, stage).atk : null,
  };
}

const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function cleanFarmPrefs(value) {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    sort: FARM_SORTS.some(([key]) => key === v.sort) ? v.sort : 'default',
    dir: v.dir === 'desc' ? 'desc' : 'asc',
    rarity: Object.keys(RARITY).includes(String(v.rarity)) ? String(v.rarity) : 'all',
    type: typeof v.type === 'string' && Object.hasOwn(TYPES, v.type) ? v.type : 'all',
    shinyOnly: v.shinyOnly === true,
  };
}

export function loadFarmPrefs(storage) {
  try {
    const s = storage === undefined ? globalThis.localStorage : storage;
    const raw = s?.getItem(FARM_PREFS_KEY);
    return raw ? cleanFarmPrefs(JSON.parse(raw)) : { ...FARM_DEFAULTS };
  } catch { return { ...FARM_DEFAULTS }; }
}

export function saveFarmPrefs(prefs, storage) {
  try {
    const s = storage === undefined ? globalThis.localStorage : storage;
    s?.setItem(FARM_PREFS_KEY, JSON.stringify(cleanFarmPrefs(prefs)));
  } catch { /* Private browsing or full storage: the current view still works. */ }
}

export function changeFarmSort(prefs, sort) {
  if (!FARM_SORTS.some(([key]) => key === sort)) return { ...prefs, sort: 'default', dir: 'asc' };
  if (prefs.sort === sort) return prefs;
  return { ...prefs, sort, dir: sort === 'type' ? 'asc' : 'desc' };
}

export function organizeFarm(farm = [], prefs = FARM_DEFAULTS, query = '') {
  const p = cleanFarmPrefs(prefs);
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const rows = [];
  farm.forEach((bug, index) => {
    const f = farmFacts(bug);
    if (p.rarity !== 'all' && String(f.rarity) !== p.rarity) return;
    if (p.type !== 'all' && f.type !== p.type) return;
    if (p.shinyOnly && f.shiny !== 1) return;
    if (words.length) {
      const species = isEgg(bug) ? null : BY_ID[bug.species];
      const names = normalize([bug.name, isEgg(bug) ? '' : shownNameOf(bug), bug.speciesName, species?.name, species?.sci, isEgg(bug) ? '' : bug.species].filter(Boolean).join(' '));
      if (!words.every((word) => names.includes(word))) return;
    }
    rows.push({ bug, f, index });
  });
  if (p.sort !== 'default') {
    const sign = p.dir === 'desc' ? -1 : 1;
    rows.sort((a, b) => {
      let x = a.f[p.sort], y = b.f[p.sort];
      // Eggs and unknown values stay at the end in either direction.
      if (x == null || y == null) return x == null && y == null ? a.index - b.index : x == null ? 1 : -1;
      if (p.sort === 'type') { x = TYPES[x].name; y = TYPES[y].name; }
      const cmp = typeof x === 'string' ? x.localeCompare(y, 'en') : x - y;
      return cmp ? sign * cmp : a.index - b.index;
    });
  }
  return rows.map((row) => row.bug);
}
