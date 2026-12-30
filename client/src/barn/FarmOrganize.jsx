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

/** Fit as many whole rows as the available space allows; no scrolling inside the farm list. */
export function useFarmPages(items, resetKey, hasFarm) {
  const ref = useRef(null);
  const learned = useRef({ key: '', row: 0 });
  const [capacity, setCapacity] = useState(1);
  const [position, setPosition] = useState({ key: resetKey, page: 0 });
  if (position.key !== resetKey) setPosition({ key: resetKey, page: 0 });
  const pages = Math.max(1, Math.ceil(items.length / capacity));
  const page = position.key === resetKey ? Math.min(position.page, pages - 1) : 0;
  if (position.key === resetKey && position.page !== page) setPosition({ key: resetKey, page });

  const measure = () => {
    const wrap = ref.current;
    if (!wrap) return;
    const list = wrap.querySelector('.farm-list');
    if (!list) return;
    const cs = getComputedStyle(list);
    const cols = Math.max(1, cs.gridTemplateColumns.split(' ').filter(Boolean).length);
    const gap = parseFloat(cs.rowGap) || 0;
    const width = wrap.clientWidth, height = wrap.clientHeight;
    if (!width || !height) return;
    const key = width + ':' + cols;
    if (learned.current.key !== key) learned.current = { key, row: 0 };
    for (const row of list.children) {
      learned.current.row = Math.max(learned.current.row, Math.ceil(row.getBoundingClientRect().height));
    }
    const row = learned.current.row;
    if (!row) return;
    const count = cols * Math.max(1, Math.floor((height + gap) / (row + gap)));
    setCapacity((old) => old === count ? old : count);
  };

  const measureRef = useRef(measure);
  measureRef.current = measure;
  useLayoutEffect(() => {
    const wrap = ref.current;
    if (!wrap) return undefined;
    const ro = new ResizeObserver(() => measureRef.current());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [hasFarm]);
  useLayoutEffect(() => { measure(); });

  return {
    ref, page, pages, capacity,
    visible: items.slice(page * capacity, (page + 1) * capacity),
    setPage: (next) => setPosition({ key: resetKey, page: Math.max(0, Math.min(pages - 1, next)) }),
  };
}

export function FarmPagination({ org, pager, total }) {
  const { page, pages, setPage } = pager;
  const n = org.items.length;
  return <nav className="farm-pagination" aria-label="GFR Farms pages" data-test="farm-pagination">
    <span className="farm-result-count" aria-live="polite" data-test="farm-count">{n === total ? n + (n === 1 ? ' bug' : ' bugs') : n + ' of ' + total}</span>
    {org.filtered && <button type="button" className="linklike farm-clear" onClick={org.clear} data-test="farm-clear">Clear filters</button>}
    <span className="farm-page-buttons">
      <button type="button" className="farm-control" onClick={() => setPage(page - 1)} disabled={page === 0} aria-label="Previous farm page" data-test="farm-prev">‹</button>
      <span className="num" data-test="farm-page">{page + 1} / {pages}</span>
      <button type="button" className="farm-control" onClick={() => setPage(page + 1)} disabled={page >= pages - 1} aria-label="Next farm page" data-test="farm-next">›</button>
    </span>
  </nav>;
}
