// The Games-list entry, only for players who have dug the box up (me.bunkmanji.found).
import React from 'react';
import { navigate } from '../App.jsx';
import './card.css';

export const BUNKMANJI_BLURB = 'A game that was buried for a reason.';
function Art() {
  return (
    <svg viewBox="0 0 48 48" className="sp-art bk-art" aria-hidden="true">
      <rect x="4" y="9" width="40" height="32" rx="3" fill="#3a1c10" stroke="#c79a46" strokeWidth="1.5" />
      <path d="M4 18h40M9 9v32M39 9v32" stroke="#c79a46" strokeWidth=".8" opacity=".6" />
      <path d="M13 29q11-12 22 0q-11 12-22 0z" fill="#eee6d4" />
      <circle cx="24" cy="29" r="5" fill="#2f7d58" /><circle cx="24" cy="29" r="2.4" fill="#030303" /><circle cx="22.4" cy="27.4" r="1" fill="#fff" />
    </svg>
  );
}
const Badge = ({ done }) => <span className={`bk-badge${done ? ' survived' : ''}`} data-test="bunkmanji-badge">{done ? 'SURVIVED' : 'CURSED'}</span>;

export function BunkmanjiCard({ bunkmanji }) {
  return (
    <section className="panel lb-card lb-slots" data-test="bunkmanji-card">
      <div className="panel-head"><span className="western">Bunkmanji</span><span className="ph-sub">Haunted board</span></div>
      <div className="panel-body"><BunkmanjiPromo bunkmanji={bunkmanji} bare /></div>
    </section>
  );
}
export function BunkmanjiPromo({ bunkmanji, bare = false }) {
  return (
    <div className={`slots-promo bx-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'bunkmanji-card'}>
      <Art />
      <div className="sp-txt">
        {!bare && <b className="western">Bunkmanji</b>}
        <span className="small sp-desc">{BUNKMANJI_BLURB}</span>
        <Badge done={bunkmanji.completed} />
        <button className="btn small sp-go" onClick={() => navigate('/bunkmanji')} data-test="bunkmanji-go">{bunkmanji.completed ? 'Open the box' : 'Play Bunkmanji'} <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
