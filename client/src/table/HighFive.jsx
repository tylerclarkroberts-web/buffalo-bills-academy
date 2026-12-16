import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { followPartnerWins, partnerResult } from './tableBug.js';
import './highFive.css';

export function usePartnerHighFive(view, busy) {
  const result = partnerResult(view);
  const [check] = useState(followPartnerWins);
  const [five, setFive] = useState(null);
  const [pref, setPref] = useState(null);
  // Poker includes the personal gag setting. Blackjack only has the seats.
  const lookup = result?.blackjack ? result.owner : null;
  useEffect(() => {
    if (!lookup) return;
    let gone = false;
    api('GET', '/shop').then(shop => {
      if (!gone) setPref({ owner: lookup, on: shop.noGags === false });
    }).catch(() => { if (!gone) setPref({ owner: lookup, on: false }); });
    return () => { gone = true; };
  }, [lookup]);
  const allowed = !lookup ? true : pref?.owner === lookup ? pref.on : null;
  useEffect(() => {
    const next = check(result, busy, allowed);
    if (next || busy || !result?.celebrate || !allowed) setFive(next);
  }, [result?.owner, result?.number, result?.celebrate, busy, allowed, check]);
  useEffect(() => {
    if (!five) return;
    const clear = setTimeout(() => setFive(null), 1700);
    return () => clearTimeout(clear);
  }, [five]);
  const current = result?.celebrate && five === result.owner + '/' + result.number;
  return current && !busy && allowed ? five : null;
}

// The glove reaches from the bust's left shoulder. The real bug sprite
// jumps beside it. Both forearms meet at (80,55) in this overlay.
export function HighFive({ bug, reduced }) {
  const name = bug.name || bug.speciesName || 'Your bug';
  return <svg className={'tb-five' + (reduced ? ' still' : '')} data-test="bug-high-five"
    viewBox="0 0 140 130" role="img" aria-label={name + ' high-fives you!'}>
    <g className="tb-palm" stroke="#321d18" strokeWidth="3" strokeLinejoin="round">
      <path fill="#36787a" d="M125 124L103 121L86 80L103 75Z"/>
      <path fill="#ffa843" d="M88 88L79 72L78 46L82 46L86 54L85 37L91 37L94 51L96 33L102 33L102 52L106 41L112 43L109 65L116 57L122 61L109 82Z"/>
      <path fill="#ffe8a5" stroke="none" d="M85 59L96 54L105 60L101 73L90 74Z"/>
      <path fill="#c16426" d="M83 82L110 76L113 87L86 94Z"/>
      <path stroke="#ffdb67" d="M88 87L106 83"/>
    </g>
    <g className="tb-claw" strokeLinejoin="round" strokeLinecap="round">
      <path d="M42 78L60 75L71 57L71 46M71 57L79 52M71 57L79 62" fill="none" stroke="#18161a" strokeWidth="10"/>
      <path d="M42 77L60 74L71 56L71 46M71 56L79 51M71 56L79 62" fill="none" stroke="#f6bc4d" strokeWidth="4"/>
    </g>
    <g className="tb-contact" fill="#fff9bd">
      <path d="M79 20L85 46L102 39L91 54L101 67L85 61L80 78L74 62L55 72L68 55L52 37L74 47Z"/>
      <path fill="#ffca45" d="M38 36L54 41L44 28ZM122 20L105 33L114 16ZM43 12L62 30L53 8Z"/>
    </g>
    <path className="tb-heart" fill="#fa5363" stroke="#59202e" strokeWidth="3" d="M67 10H79V16H85V10H97V16H103V28H97V34H91V40H85V46H79V40H73V34H67V28H61V16H67Z"/>
  </svg>;
}
