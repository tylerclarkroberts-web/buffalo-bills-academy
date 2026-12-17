// The leaderboard's one table: a player column that stays put, a sortable heading per stat, a row per player.
// Money, Bugs and every game board bring their own columns; nothing here knows what a stat means.
import React from 'react';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { CupBadge } from './TourneyPrize.jsx';
import { Tabs } from './ui.jsx';
import { money, chips } from './util.js';

/** Money, Bugs, Games. */
export function BoardTabs({ value }) {
  return <Tabs label="Leaderboard" value={value} onChange={(k) => navigate(k === 'money' ? '/leaderboard' : `/leaderboard/${k}`)} tabs={[['money', 'Money'], ['bugs', 'Bugs'], ['games', 'Games']]} />;
}

export const signed = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');

/** Column shorthands. Money reads +$3 / −$3 and is coloured; a count of nothing is a dash, not a zero. */
export const cash = (key, label, get) => ({ key, label, get, show: (r) => (get(r) ? money(get(r), { sign: true }) : '—'), tone: (r) => signed(get(r)) });
export const wallet = (key, label, get) => ({ key, label, get, show: (r) => money(get(r)) });
export const plain = (key, label, get) => ({ key, label, get, show: (r) => (get(r) ? chips(get(r)) : '—') });
export const words = (key, label, get, show) => ({ key, label, get, show });

export function BoardTable({ rows, cols, sort, onSort, me, wide, handle = (n) => n, onOpen, empty = 'Nobody has played yet.', test = 'board-table' }) {
  if (!rows.length) return <p className="muted" data-test={`${test}-empty`}>{empty}</p>;
  return (
    <table className="board-table" data-test={test}>
      <thead>
        <tr>
          <th scope="col" className="lt-who">Player</th>
          {cols.map((c) => (
            <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'} className={sort.key === c.key ? 'on' : ''}>
              <button type="button" onClick={() => onSort(c.key)} data-test={`sort-${c.key}`}>{c.label}<span className="lt-arrow" aria-hidden="true">{sort.key === c.key ? (sort.dir === 'desc' ? '▾' : '▴') : ''}</span></button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id} className={r.id === me ? 'me' : ''} onClick={() => onOpen(r)}>
            <th scope="row" className="lt-who">
              <button type="button" className="lt-player" onClick={(e) => { e.stopPropagation(); onOpen(r); }} data-test={`${test}-row-${i}`}>
                <span className="rank">{String(i + 1).padStart(2, '0')}</span>
                <Bust id={r.id} avatar={r.avatar} size={wide ? 36 : 28} still />
                <span className="nm">{handle(r.name)}<CupBadge n={r.cups} /></span>
              </button>
            </th>
            {cols.map((c) => <td key={c.key} className={`${sort.key === c.key ? 'on' : ''} ${c.tone?.(r) || ''}`}>{c.show(r)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
