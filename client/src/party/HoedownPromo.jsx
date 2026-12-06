// The Home page's Games-tab card for the Hoedown: a crisp little vector badge (a board space, a hat, a die) and a link.
import React from 'react';
import { navigate } from '../App.jsx';

function Badge() {
  return (
    <svg className="sp-art hd-promo-art" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <defs>
        <radialGradient id="hdpSky" cx="50%" cy="20%" r="90%"><stop offset="0" stopColor="#ffd9a0" /><stop offset=".6" stopColor="#e9925e" /><stop offset="1" stopColor="#7a3f6f" /></radialGradient>
        <radialGradient id="hdpSpace" cx="38%" cy="30%" r="80%"><stop offset="0" stopColor="#5fa3dd" /><stop offset=".55" stopColor="#3b82c4" /><stop offset="1" stopColor="#245e95" /></radialGradient>
        <linearGradient id="hdpDie" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fffaf0" /><stop offset="1" stopColor="#e6d8bd" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#hdpSky)" />
      <path d="M0,44 L10,34 L18,38 L28,28 L40,36 L52,30 L64,38 V64 H0Z" fill="#b8553a" opacity=".85" />
      <path d="M0,50 Q32,42 64,50 V64 H0Z" fill="#e8c993" />
      <ellipse cx="22" cy="53" rx="12" ry="4" fill="#1d130c" opacity=".25" />
      <circle cx="21" cy="49" r="10" fill="#245e95" /><circle cx="21" cy="46" r="10" fill="url(#hdpSpace)" />
      <path d="M16,46 H26 M21,41 V51" stroke="#fff8ea" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14.5,43 A7,7 0 0 1 24,39.5 A8,6 0 0 0 14.5,43Z" fill="#fff" opacity=".45" />
      <g transform="translate(44,44) rotate(-12)">
        <rect x="-9" y="-9" width="18" height="18" rx="4" fill="url(#hdpDie)" stroke="#1d130c" strokeWidth="1.2" />
        <circle cx="-4" cy="-4" r="1.7" fill="#1d130c" /><circle cx="0" cy="0" r="1.7" fill="#1d130c" /><circle cx="4" cy="4" r="1.7" fill="#1d130c" />
      </g>
      <g transform="translate(32,19)">
        <ellipse cx="0" cy="4" rx="17" ry="4" fill="#6b4426" stroke="#1d130c" strokeWidth="1" />
        <path d="M-9,4 Q-10,-8 -4,-9 Q0,-6 4,-9 Q10,-8 9,4Z" fill="#8a5a36" stroke="#1d130c" strokeWidth="1" />
        <path d="M-9,1 Q0,4 9,1" stroke="#e0453a" strokeWidth="2" fill="none" />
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
