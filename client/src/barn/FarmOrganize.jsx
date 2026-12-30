import React, { useLayoutEffect, useRef, useState } from 'react';
import { TYPES, RARITY } from '../../../server/engine/bug-types.js';
import { FARM_DEFAULTS, FARM_SORTS, changeFarmSort, farmFacts, loadFarmPrefs, organizeFarm, saveFarmPrefs } from './farmOrganize.js';
import './farmOrganize.css';

export function useFarmOrganize(farm) {
  const [prefs, setPrefs] = useState(() => loadFarmPrefs());
  const [query, setQuery] = useState('');
  const update = (next) => { setPrefs(next); saveFarmPrefs(next); };
  const items = organizeFarm(farm, prefs, query);
  const filtered = !!query.trim() || prefs.rarity !== 'all' || prefs.type !== 'all' || prefs.shinyOnly;
  const clear = () => { setQuery(''); update({ ...prefs, rarity: 'all', type: 'all', shinyOnly: false }); };
  return { prefs, update, query, setQuery, items, filtered, clear };
}

export function FarmControls({ farm, org }) {
  const { prefs, update, query, setQuery } = org;
  const types = new Set(farm.map((bug) => farmFacts(bug).type).filter(Boolean));
  if (prefs.type !== 'all') types.add(prefs.type);
  const sortedTypes = [...types].sort((a, b) => TYPES[a].name.localeCompare(TYPES[b].name, 'en'));
  const desc = prefs.dir === 'desc';
  const set = (key, value) => update({ ...prefs, [key]: value });
  const direction = desc ? 'Descending' : 'Ascending';
  return <div className="farm-organize" role="search" aria-label="Search and organize GFR Farms" data-test="farm-organize">
    <input className="farm-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && query) setQuery(''); }}
      placeholder="Name or species" aria-label="Search GFR Farms by name or species" autoComplete="off" spellCheck={false} data-test="farm-search" />
    <div className="farm-sort">
      <select aria-label="Sort GFR Farms" value={prefs.sort} onChange={(e) => update(changeFarmSort(prefs, e.target.value))} data-test="farm-sort">
        <option value="default">Default</option>
        {FARM_SORTS.map(([key, label]) => <option key={key} value={key}>Sort: {label}</option>)}
      </select>
      <button type="button" className="farm-control farm-direction" disabled={prefs.sort === FARM_DEFAULTS.sort}
        onClick={() => update({ ...prefs, dir: desc ? 'asc' : 'desc' })}
        aria-label={direction + '. Switch to ' + (desc ? 'ascending' : 'descending')}
        title={direction + (prefs.sort === 'shiny' ? (desc ? ': shiny first' : ': shiny last') : '') + '. Reverse direction.'} data-test="farm-direction">
        <span aria-hidden="true">{desc ? '↓' : '↑'}</span>
      </button>
    </div>
    <div className="farm-filters">
      <select aria-label="Filter by rarity" className={prefs.rarity !== 'all' ? 'active' : ''} value={prefs.rarity} onChange={(e) => set('rarity', e.target.value)} data-test="farm-rarity">
        <option value="all">All rarities</option>
        {Object.entries(RARITY).map(([key, r]) => <option key={key} value={key}>{r.name}</option>)}
      </select>
      <select aria-label="Filter by type" className={prefs.type !== 'all' ? 'active' : ''} value={prefs.type} onChange={(e) => set('type', e.target.value)} data-test="farm-type">
        <option value="all">All types</option>
        {sortedTypes.map((key) => <option key={key} value={key}>{TYPES[key].name}</option>)}
      </select>
      <button type="button" className={'farm-control farm-shiny-filter' + (prefs.shinyOnly ? ' active' : '')} aria-pressed={prefs.shinyOnly}
        onClick={() => set('shinyOnly', !prefs.shinyOnly)} data-test="farm-shiny"><span aria-hidden="true">✦</span> Shiny only</button>
    </div>
  </div>;
}

export function useFarmScroll(resetKey) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [resetKey]);
  return ref;
}

export function FarmResultsSummary({ org, total }) {
  const n = org.items.length;
  return <div className="farm-results-summary" data-test="farm-results-summary">
    <span className="farm-result-count" aria-live="polite" data-test="farm-count">{n === total ? n + (n === 1 ? ' bug' : ' bugs') : n + ' of ' + total}</span>
    {org.filtered && <button type="button" className="linklike farm-clear" onClick={org.clear} data-test="farm-clear">Clear filters</button>}
  </div>;
}
