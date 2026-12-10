// One bug's stats in one place (the Barn's Stats tab): four groups, one row a stat. A row opens its note (what the stat
// does, how to change it, and what a total is made of) on a tap or a click, so nothing depends on hover.
import React, { useState } from 'react';
import { STAT_GROUPS, statRows } from './bugStats.js';

/** What a stat does and how to change it. Shared by the sheet and the Gym. */
export function StatNote({ row, id }) {
  return <div className="stat-note" id={id} data-test="stat-note">
    {row.from && <p className="stat-from">{row.name} is {row.from.startsWith('from') ? `worked out ${row.from}` : row.from}.</p>}
    <p><b>Does</b> {row.does}</p>
    <p><b>Change it</b> {row.change}</p>
    {row.parts?.length > 0 && <p className="stat-parts num">{row.parts.map(([k, v]) => <span key={k}>{k} <b>{v}</b></span>)}</p>}
  </div>;
}

export function StatRow({ id, row, open, onToggle }) {
  return <>
    <button type="button" className={`stat-row${row.sub ? ' sub' : ''}${open ? ' on' : ''}`} aria-expanded={open} aria-controls={`stat-note-${id}`} onClick={onToggle} data-test={`stat-${id}`}>
      <span className="stat-name">{row.name}</span>
      {row.bar != null ? <span className={`barn-bar ${row.tone || ''}`} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, row.bar))}%` }} /></span> : <span />}
      <span className={`stat-val num ${row.bar == null ? row.tone || '' : ''}`}>{row.value}</span>
    </button>
    {open && <StatNote row={row} id={`stat-note-${id}`} />}
  </>;
}

export default function StatSheet({ pen, stance }) {
  const [open, setOpen] = useState(null);
  const rows = statRows(pen, stance);
  return <div className="bs-pane stat-sheet" id="barn-panel-stats" role="tabpanel" aria-labelledby="barn-tab-stats" data-test="stat-sheet">
    {STAT_GROUPS.map(([title, ids]) => <section key={title} className="stat-group" aria-label={title}>
      <h3>{title}</h3>
      {ids.filter((id) => rows[id]).map((id) => <StatRow key={id} id={id} row={rows[id]} open={open === id} onToggle={() => setOpen(open === id ? null : id)} />)}
    </section>)}
  </div>;
}
