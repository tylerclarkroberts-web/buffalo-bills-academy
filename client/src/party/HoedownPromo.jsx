// The Home page's Games-tab card for the Hoedown: a crisp little vector badge (a board space, a hat, a die) and a link.
import React from 'react';
import { navigate } from '../App.jsx';
import './p5/promo.css';

function Badge() {
  // THE GFR Party badge in the Persona-style look: red slab, halftone, a gold coin space, a die and the ransom "GFR".
  return (
    <svg className="sp-art hd-promo-art" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <defs>
        <pattern id="hdpDots" width="5" height="4.3" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.1" r=".9" fill="#0b0b0d" /><circle cx="3.7" cy="3.2" r=".9" fill="#0b0b0d" /></pattern>
      </defs>
      <rect width="64" height="64" fill="#0b0b0d" />
      <polygon points="0,10 64,0 64,46 0,58" fill="#e5161d" />
      <polygon points="30,0 64,0 64,40" fill="url(#hdpDots)" opacity=".5" />
      <g transform="translate(5,9) rotate(-8)">
        <rect x="0" y="0" width="13" height="15" fill="#fff" stroke="#0b0b0d" strokeWidth="1.4" /><text x="6.5" y="12.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="13" fill="#0b0b0d">G</text>
        <rect x="14" y="2" width="13" height="15" fill="#0b0b0d" stroke="#fff" strokeWidth="1.4" /><text x="20.5" y="14.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="13" fill="#fff">F</text>
        <rect x="28" y="-1" width="13" height="15" fill="#fff" stroke="#0b0b0d" strokeWidth="1.4" /><text x="34.5" y="11.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="13" fill="#e5161d">R</text>
      </g>
      <circle cx="21" cy="47" r="10" fill="#000" transform="translate(2,2)" />
      <circle cx="21" cy="47" r="10" fill="#ffd21f" stroke="#0b0b0d" strokeWidth="2" />
      <path d="M16,47 H26 M21,42 V52" stroke="#0b0b0d" strokeWidth="2.8" />
      <g transform="translate(46,45) rotate(-14)">
        <rect x="-9" y="-9" width="18" height="18" fill="#fff" stroke="#0b0b0d" strokeWidth="2" />
        <circle cx="-4" cy="-4" r="1.8" fill="#e5161d" /><circle cx="0" cy="0" r="1.8" fill="#0b0b0d" /><circle cx="4" cy="4" r="1.8" fill="#0b0b0d" />
      </g>
    </svg>
  );
}

export function HoedownPromo() {
  return (
    <div className="slots-promo hd-promo" data-test="hoedown-card">
      <Badge />
      <div className="sp-txt">
        <b className="western">THE GFR Party</b>
        <span className="small sp-desc">The Good Fun Rendezvous Party: a board game for four. Roll, buy buckles, play 15 mini games, bet play money on who wins.</span>
        <button className="btn small sp-go" onClick={() => navigate('/party')} data-test="hoedown-go">Play GFR Party <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
