// Keep the die on the Home page independent of the lazy-loaded game.
import React from 'react';
import { navigate } from '../App.jsx';
import './p5/promo.css';

function Badge() {
  return (
    <svg className="sp-art hd-promo-art" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="8" fill="#36b5fa" />
      <path fill="#d75439" d="M0 55L4 21L19 19L23 47L45 54L48 11L64 9V58H0Z" />
      <path fill="#ff9941" d="M4 21L8 20L13 52H0ZM48 11L52 11L56 54H45Z" />
      <path fill="#ffcd5e" d="M0 47L64 42V57L57 64H7L0 57Z" />
      <g stroke="#1c2042" strokeWidth="2.5" strokeLinejoin="round">
        <path fill="#fff677" d="M14 20L27 7L56 15L43 29Z" />
        <path fill="#f99021" d="M56 15L50 44L37 57L43 29Z" />
        <path fill="#ffcd1c" d="M14 20L43 29L37 57L8 48Z" />
        <path fill="#182044" d="M33 32L22 29L19 37L26 39L24 45L16 43L15 46L27 50L30 37L23 35L24 33L32 36Z" />
      </g>
    </svg>
  );
}

export function HoedownPromo({ bare = false }) {
  return (
    <div className={`slots-promo hd-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'hoedown-card'}>
      <Badge />
      <div className="sp-txt">
        {!bare && <b className="western">THE GFR Party</b>}
        <span className="small sp-desc">The Good Fun Rendezvous Party. Roll for buckles, bet play money and take on 15 mini games with up to four players.</span>
        <button className="btn small sp-go" onClick={() => navigate('/party')} data-test="hoedown-go">Play GFR Party <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
