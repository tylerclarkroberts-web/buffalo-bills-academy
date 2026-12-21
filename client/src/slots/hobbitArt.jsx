// High-craft Las Vegas 3D-illustrated slot symbols for "The Hobbit Hole" (horrible tiny college basement apartment — ZERO LOTR!).
// Uses studio-rendered WebP assets under /slots-assets/ with crisp metallic CSS badges for WILD & BONUS.
import React from 'react';

export const HOBBIT_SYM_META = {
  bunk_bed:        { name: 'Makeshift Bunk Bed', tier: 'WILD', badge: 'WILD', desc: 'Substitutes for all symbols. 2+ triggers 5 PEOPLE IN ONE BED!' },
  door_tie:        { name: 'Tie on the Door', tier: 'BONUS', badge: 'BONUS', desc: '3+ triggers CHEAP RENT Free Spins (2× → 12× Rent Multiplier)!' },
  great_parking:   { name: 'Great Parking', tier: 'HIGH', badge: null, desc: 'VIP front-row spot. Top regular payout.' },
  creepy_roommate: { name: 'Creepy Roommate', tier: 'MID', badge: null, desc: 'Never left his room. Nobody ever saw him.' },
  french_toast:    { name: 'French Toast', tier: 'MID', badge: null, desc: '2 AM basement griddle classic with syrup.' },
  upstairs_couple: { name: 'Loud Upstairs Couple', tier: 'LOW', badge: null, desc: 'Bouncing bedframe & shaking basement ceiling.' },
  weird_toilet:    { name: 'Weird Pipe Toilet', tier: 'LOW', badge: null, desc: "Doesn't flush. Awkward copper pipe right in your knees." },
  washer_dryer:    { name: 'Shared Washer & Dryer', tier: 'LOW', badge: null, desc: 'Rattling quarter-fed stack with a stuck red sock.' },
  protein_shake:   { name: 'Expired Protein Shake', tier: 'LOW', badge: null, desc: 'Chunky radioactive-green sludge. Expired years ago.' },
};

export function HobbitSym({ s, className = '' }) {
  const meta = HOBBIT_SYM_META[s];
  return (
    <div className={`hh-sym-wrap hh-sym-${s} ${className}`} aria-label={meta?.name || s}>
      <img
        src={`/slots-assets/${s}.webp`}
        alt={meta?.name || s}
        className="hh-sym-img"
        draggable={false}
        decoding="async"
      />
      {meta?.badge && (
        <span className={`hh-sym-badge badge-${s}`}>{meta.badge}</span>
      )}
    </div>
  );
}
