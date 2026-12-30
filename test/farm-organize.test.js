import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FARM_DEFAULTS, FARM_PREFS_KEY, FARM_SORTS, changeFarmSort, farmFacts, loadFarmPrefs, organizeFarm, saveFarmPrefs } from '../client/src/barn/farmOrganize.js';
import { BY_ID } from '../server/engine/creatures.js';
import { RARITY, TYPES, typeOf } from '../server/engine/bug-types.js';
import { collectionRarity } from '../server/valley/catalog.js';
import { effectiveStats } from '../server/engine/bug-combat.js';

const bugs = [
  { id: 1, name: 'Peanut', species: 'pyrops', level: 5, hp: 80, maxHp: 140 },
  { id: 2, name: 'Dot', species: 'pheropsophus', level: 9, hp: 190, maxHp: 190, shiny: true },
  { id: 3, name: 'Buck', species: 'eupholus', level: 2, hp: 40, maxHp: 138 },
  { id: 4, name: 'Bee', species: 'megachile', level: 5, hp: 120, maxHp: 180 },
  { id: 5, name: 'Relic', species: 'jaekelopterus', level: 7, hp: 200, maxHp: 210, style: { shiny: true } },
  { id: 6, name: 'Ember', species: 'pheropsophus', level: 3, hp: 60, maxHp: 130, shiny: true },
  { id: 7, name: 'Evolved', species: 'bocydium', level: 10, evo: 2, hp: 0, maxHp: 200 },
  { id: 8, name: 'Mine Egg', stage: 'egg' },
];
const ids = (list) => list.map((b) => b.id);
const view = (prefs = {}, query = '') => ids(organizeFarm(bugs, { ...FARM_DEFAULTS, ...prefs }, query));

test('farm search matches nicknames, species, scientific names and eggs, ignoring case and accents', () => {
  assert.deepEqual(view({}, '  PEANUT '), [1]);
  assert.deepEqual(view({}, 'lanternfly'), [1]);
  assert.deepEqual(view({}, 'Pyrops candelaria'), [1]);
  assert.deepEqual(view({}, 'schonherr'), [3]);
  assert.deepEqual(view({}, 'bombardier ember'), [6]);
  assert.deepEqual(view({}, 'egg'), [8]);
  assert.deepEqual(view({}, 'no such bug'), []);
  assert.deepEqual(view({}, '   '), ids(bugs));
});

test('farm sorts by every requested field in both directions, with stable ties and eggs last', () => {
  const values = {
    level: (b) => b.level,
    rarity: (b) => collectionRarity(b.species),
    type: (b) => TYPES[typeOf(b.species)].name,
    shiny: (b) => Number(!!(b.shiny || b.style?.shiny)),
    hp: (b) => b.hp,
    strength: (b) => effectiveStats(b.species, b.evo || 0).atk,
  };
  assert.deepEqual(FARM_SORTS.map(([key]) => key), Object.keys(values));
  for (const [sort, value] of Object.entries(values)) {
    for (const dir of ['asc', 'desc']) {
      const expected = bugs.filter((b) => b.stage !== 'egg').map((b, i) => ({ b, i })).sort((a, c) => {
        const x = value(a.b), y = value(c.b);
        const cmp = typeof x === 'string' ? x.localeCompare(y, 'en') : x - y;
        return (dir === 'desc' ? -cmp : cmp) || a.i - c.i;
      }).map(({ b }) => b.id);
      assert.deepEqual(view({ sort, dir }), [...expected, 8], sort + ' ' + dir);
    }
  }
  assert.equal(farmFacts(bugs[6]).strength, effectiveStats('bocydium', 2).atk);
  assert.notEqual(farmFacts(bugs[6]).strength, effectiveStats('bocydium', 0).atk);
});

test('farm filters combine rarity, type, shiny and search', () => {
  const species = BY_ID.pheropsophus.id;
  const rarity = String(collectionRarity(species)), type = typeOf(species);
  assert.ok(RARITY[rarity]);
  assert.deepEqual(view({ shinyOnly: true }), [2, 5, 6]);
  assert.deepEqual(view({ rarity: '4' }), [4]);
  assert.deepEqual(view({ type: 'abyss' }), [5]);
  assert.equal(farmFacts(bugs[4]).rarity, collectionRarity('jaekelopterus'));
  assert.deepEqual(view({ rarity, type, shinyOnly: true }), [2, 6]);
  assert.deepEqual(view({ rarity, type, shinyOnly: true, sort: 'level', dir: 'asc' }, 'ember'), [6]);
  assert.deepEqual(view({ rarity: '4', shinyOnly: true }), []);
});

test('sorting and filtering never reorder or mutate saved farm data', () => {
  const copy = structuredClone(bugs);
  const frozen = Object.freeze(copy.map((b) => Object.freeze(b)));
  assert.deepEqual(ids(organizeFarm(frozen, FARM_DEFAULTS)), ids(bugs));
  organizeFarm(frozen, { ...FARM_DEFAULTS, sort: 'strength', dir: 'desc' });
  organizeFarm(frozen, { ...FARM_DEFAULTS, shinyOnly: true }, 'dot');
  assert.deepEqual([...frozen], bugs);
});

test('new sorts start with the highest values or A to Z types', () => {
  assert.deepEqual(changeFarmSort(FARM_DEFAULTS, 'level'), { ...FARM_DEFAULTS, sort: 'level', dir: 'desc' });
  assert.deepEqual(changeFarmSort(FARM_DEFAULTS, 'type'), { ...FARM_DEFAULTS, sort: 'type', dir: 'asc' });
  assert.deepEqual(changeFarmSort({ ...FARM_DEFAULTS, sort: 'hp', dir: 'desc' }, 'default'), FARM_DEFAULTS);
});

test('farm preferences persist locally and tolerate missing, corrupt or blocked storage', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.deepEqual(loadFarmPrefs(storage), FARM_DEFAULTS);
  const prefs = { sort: 'strength', dir: 'asc', rarity: '3', type: 'fire', shinyOnly: true };
  saveFarmPrefs(prefs, storage);
  assert.deepEqual(loadFarmPrefs(storage), prefs);
  storage.setItem(FARM_PREFS_KEY, '{broken');
  assert.deepEqual(loadFarmPrefs(storage), FARM_DEFAULTS);
  storage.setItem(FARM_PREFS_KEY, JSON.stringify({ sort: 'money', dir: 'sideways', rarity: 99, type: '__proto__', shinyOnly: 'yes' }));
  assert.deepEqual(loadFarmPrefs(storage), FARM_DEFAULTS);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(loadFarmPrefs(blocked), FARM_DEFAULTS);
  assert.doesNotThrow(() => saveFarmPrefs(prefs, blocked));
});

const source = (name) => fs.readFileSync(new URL('../client/src/barn/' + name, import.meta.url), 'utf8');
const barnSource = source('Barn.jsx');
test('farm renders every matching bug in one scrolling list below the fixed toolbar', () => {
  const start = barnSource.indexOf('function Farm({');
  const panelStart = barnSource.indexOf('<div className={farm.length ? "farm-panel farm-organized"', start);
  const panelEnd = barnSource.indexOf('{showing && <dialog', panelStart);
  assert.ok(start >= 0 && panelStart > start && panelEnd > panelStart);
  const panel = barnSource.slice(panelStart, panelEnd);
  const organize = source('FarmOrganize.jsx');
  const css = source('farmOrganize.css');

  const many = Array.from({ length: 62 }, (_, i) => ({ ...bugs[i % bugs.length], id: 100 + i }));
  assert.deepEqual(ids(organizeFarm(many, FARM_DEFAULTS)), ids(many));
  assert.match(panel, /<ul className="farm-list">\s*\{org\.items\.map\(\(bug\) => \{/);
  for (const text of [barnSource.slice(start, panelEnd), organize, css]) {
    assert.doesNotMatch(text, /FarmPagination|useFarmPages|farm-pagination|farm-prev|farm-next|Previous farm page|Next farm page|ResizeObserver/);
  }
  const controls = panel.indexOf('<FarmControls ');
  const results = panel.indexOf('<div className="farm-results"');
  assert.ok(controls >= 0 && results > controls);
  assert.match(panel, /<FarmResultsSummary org=\{org\} total=\{farm\.length\} \/>/);
  assert.match(organize, /data-test="farm-count"/);
  assert.match(organize, /onClick=\{org\.clear\} data-test="farm-clear"/);

  const scroll = css.match(/\.farm-panel\.farm-organized > \.farm-results \{([^}]+)\}/)?.[1] ?? '';
  assert.match(scroll, /overflow-y:\s*auto/);
  assert.match(scroll, /overflow-x:\s*hidden/);
  assert.match(scroll, /-webkit-overflow-scrolling:\s*touch/);
  assert.match(scroll, /min-height:\s*0/);
  assert.match(scroll, /scrollbar-color:/);
  assert.match(css, /\.farm-panel\.farm-organized > \* \{ flex-shrink: 0; \}/);
  assert.match(css, /\.farm-panel\.farm-organized \.farm-list \{[^}]*grid-auto-rows: max-content;[^}]*overflow: visible;/);
  const media = [...css.matchAll(/@media\s*([^{}]+)\{/g)].map((m) => m[1].trim());
  assert.deepEqual(media, ['(pointer: coarse)']);
});

test('farm scroll resets to the top only when search, sorting or filters change', () => {
  const organize = source('FarmOrganize.jsx');
  assert.match(barnSource, /const resultsRef = useFarmScroll\(JSON\.stringify\(\[org\.prefs, org\.query\]\)\);/);
  const hook = organize.match(/export function useFarmScroll\(resetKey\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(hook);
  const refs = [];
  let index = 0, previous;
  const useRef = (current) => {
    const i = index++;
    return refs[i] ??= { current };
  };
  const useLayoutEffect = (effect, deps) => {
    if (!previous || deps.some((d, i) => !Object.is(d, previous[i]))) {
      previous = deps;
      effect();
    }
  };
  const run = new Function('useRef', 'useLayoutEffect', 'resetKey', hook);
  const render = (prefs, query) => {
    index = 0;
    return run(useRef, useLayoutEffect, JSON.stringify([prefs, query]));
  };
  const ref = render(FARM_DEFAULTS, '');
  ref.current = { scrollTop: 0 };
  let prefs = { ...FARM_DEFAULTS }, query = '';
  for (const change of [
    () => { query = 'dot'; },
    () => { prefs = changeFarmSort(prefs, 'level'); },
    () => { prefs = { ...prefs, dir: 'asc' }; },
    () => { prefs = { ...prefs, rarity: '3' }; },
    () => { prefs = { ...prefs, type: 'fire' }; },
    () => { prefs = { ...prefs, shinyOnly: true }; },
    () => { query = ''; prefs = { ...FARM_DEFAULTS }; },
  ]) {
    ref.current.scrollTop = 240;
    render(prefs, query);
    assert.equal(ref.current.scrollTop, 240);
    change();
    render(prefs, query);
    assert.equal(ref.current.scrollTop, 0);
  }
  ref.current = null;
  assert.doesNotThrow(() => render(prefs, 'empty farm'));
});
