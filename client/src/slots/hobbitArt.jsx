// High-craft custom SVG icons for "The Hobbit Hole" (horrible tiny college basement apartment — ZERO LOTR!).
// Every single one of the 9 icons has bold silhouettes, rich shading, funny college-basement details, and instant readability.
import React from 'react';

export const HOBBIT_SYM_META = {
  bunk_bed:        { name: 'Makeshift Bunk Bed', tier: 'WILD', desc: 'Substitutes for all symbols. 2+ triggers 5 PEOPLE IN ONE BED!' },
  door_tie:        { name: 'Tie on the Door', tier: 'BONUS', desc: '3+ triggers CHEAP RENT Free Spins (2× → 12× Rent Multiplier)!' },
  great_parking:   { name: 'Great Parking', tier: 'HIGH', desc: 'Front-row Permit #1 spot. Top regular payout.' },
  creepy_roommate: { name: 'Creepy Roommate', tier: 'MID', desc: 'Never left his room. Nobody ever saw him.' },
  french_toast:    { name: 'French Toast', tier: 'MID', desc: '2 AM basement griddle classic with syrup.' },
  upstairs_couple: { name: 'Loud Upstairs Couple', tier: 'LOW', desc: 'Stomping ceiling plaster & shaking light bulb.' },
  weird_toilet:    { name: 'Weird Pipe Toilet', tier: 'LOW', desc: "Doesn't flush. Awkward copper pipe right in your knees." },
  washer_dryer:    { name: 'Shared Washer & Dryer', tier: 'LOW', desc: 'Rattling quarter-fed stack with a stuck sock.' },
  protein_shake:   { name: 'Expired Protein Shake', tier: 'LOW', desc: 'Chunky radioactive-green sludge. EXP 2019.' },
};

export function HobbitSym({ s, className = '' }) {
  return (
    <svg viewBox="0 0 100 100" className={`hh-svg hh-sym-${s} ${className}`} aria-label={HOBBIT_SYM_META[s]?.name || s}>
      {s === 'bunk_bed' && <BunkBed />}
      {s === 'door_tie' && <DoorTie />}
      {s === 'weird_toilet' && <WeirdToilet />}
      {s === 'french_toast' && <FrenchToast />}
      {s === 'creepy_roommate' && <CreepyRoommate />}
      {s === 'washer_dryer' && <WasherDryer />}
      {s === 'great_parking' && <GreatParking />}
      {s === 'protein_shake' && <ProteinShake />}
      {s === 'upstairs_couple' && <UpstairsCouple />}
    </svg>
  );
}

/** 1. Makeshift Bunk Bed (WILD) — janky 2x4 lumber, silver duct-tape joints, plaid blankets, WILD brass badge */
function BunkBed() {
  return (
    <g>
      <defs>
        <radialGradient id="hh-bb-bg" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#ffcf54" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#3a1c08" stopOpacity="0.92" />
        </radialGradient>
        <linearGradient id="hh-wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d99a52" />
          <stop offset="100%" stopColor="#8c5420" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="url(#hh-bb-bg)" stroke="#f6b93b" strokeWidth="3.5" />
      {/* Crooked 2x4 posts */}
      <rect x="13" y="14" width="7" height="72" rx="1.5" fill="url(#hh-wood)" stroke="#4a280a" strokeWidth="2" transform="rotate(-1.5 16 50)" />
      <rect x="80" y="14" width="7" height="72" rx="1.5" fill="url(#hh-wood)" stroke="#4a280a" strokeWidth="2" transform="rotate(1.8 83 50)" />
      {/* Top bunk frame + mattress + blanket */}
      <rect x="16" y="25" width="68" height="10" rx="3" fill="#e8e2d5" stroke="#4a280a" strokeWidth="1.8" />
      <path d="M36 25 H81 Q84 25 84 30 V35 H34 Z" fill="#c0392b" stroke="#5b1810" strokeWidth="1.5" />
      <ellipse cx="26" cy="25" rx="8" ry="4" fill="#fffdf8" stroke="#8a7e6e" strokeWidth="1.4" />
      <rect x="14" y="34" width="72" height="6" rx="1" fill="url(#hh-wood)" stroke="#4a280a" strokeWidth="1.8" />
      {/* Bottom bunk frame + mattress + blue blanket */}
      <rect x="16" y="55" width="68" height="11" rx="3" fill="#e8e2d5" stroke="#4a280a" strokeWidth="1.8" />
      <path d="M34 55 H81 Q84 55 84 61 V66 H32 Z" fill="#2980b9" stroke="#133d59" strokeWidth="1.5" />
      <ellipse cx="25" cy="55" rx="8" ry="4" fill="#fffdf8" stroke="#8a7e6e" strokeWidth="1.4" />
      <rect x="14" y="65" width="72" height="6" rx="1" fill="url(#hh-wood)" stroke="#4a280a" strokeWidth="1.8" />
      {/* Janky crooked wooden ladder */}
      <g stroke="#e0a960" strokeWidth="2.5" strokeLinecap="round">
        <line x1="63" y1="34" x2="67" y2="75" />
        <line x1="73" y1="34" x2="77" y2="75" />
        <line x1="64" y1="44" x2="74" y2="43" />
        <line x1="65" y1="54" x2="75" y2="54" />
        <line x1="66" y1="64" x2="76" y2="63" />
      </g>
      {/* Silver duct-tape wraps on the corners! */}
      <rect x="10" y="31" width="13" height="8" rx="1.5" fill="#b8c2cc" stroke="#4d565e" strokeWidth="1.4" transform="rotate(-10 16 35)" />
      <rect x="77" y="31" width="13" height="8" rx="1.5" fill="#b8c2cc" stroke="#4d565e" strokeWidth="1.4" transform="rotate(11 83 35)" />
      <rect x="10" y="62" width="13" height="8" rx="1.5" fill="#b8c2cc" stroke="#4d565e" strokeWidth="1.4" transform="rotate(8 16 66)" />
      {/* WILD brass banner */}
      <rect x="18" y="75" width="64" height="17" rx="5" fill="#f6b93b" stroke="#4a2500" strokeWidth="2" />
      <text x="50" y="87.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="13" fill="#231000" letterSpacing="1.5">WILD</text>
    </g>
  );
}

/** 2. Tie on the Door (SCATTER / BONUS) — red striped necktie hanging off a scratched basement doorknob */
function DoorTie() {
  return (
    <g>
      <defs>
        <linearGradient id="hh-door" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#855129" />
          <stop offset="100%" stopColor="#42220d" />
        </linearGradient>
        <linearGradient id="hh-tie" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff4d4d" />
          <stop offset="100%" stopColor="#a91313" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="url(#hh-door)" stroke="#ff6b6b" strokeWidth="3.5" />
      {/* Wood grain & door panel */}
      <rect x="12" y="10" width="76" height="80" rx="6" fill="none" stroke="#2c1507" strokeWidth="2" opacity="0.6" />
      <line x1="22" y1="14" x2="22" y2="86" stroke="#a66b3a" strokeWidth="1" opacity="0.3" />
      <line x1="78" y1="14" x2="78" y2="86" stroke="#a66b3a" strokeWidth="1" opacity="0.3" />
      {/* Brass backplate & doorknob */}
      <circle cx="50" cy="30" r="16" fill="#d4a04a" stroke="#4a3109" strokeWidth="2.2" />
      <circle cx="50" cy="30" r="10.5" fill="#f7d58b" stroke="#6b4810" strokeWidth="2" />
      <circle cx="46" cy="26" r="3" fill="#fff8dc" opacity="0.8" />
      {/* Red striped necktie draped over knob */}
      <path d="M44 33 L56 33 L62 67 L50 80 L38 67 Z" fill="url(#hh-tie)" stroke="#4c0606" strokeWidth="2.2" />
      <path d="M43 32 Q50 39 57 32 L54 41 L46 41 Z" fill="#d62828" stroke="#4c0606" strokeWidth="1.8" />
      {/* Gold diagonal stripes on tie */}
      <g stroke="#ffd166" strokeWidth="3" strokeLinecap="round" opacity="0.9">
        <line x1="43" y1="48" x2="56" y2="43" />
        <line x1="41" y1="58" x2="58" y2="52" />
        <line x1="41" y1="68" x2="59" y2="62" />
      </g>
      {/* BONUS ribbon */}
      <rect x="16" y="75" width="68" height="17" rx="5" fill="#ff4757" stroke="#3b050b" strokeWidth="2" />
      <text x="50" y="87.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="12" fill="#fff8dc" letterSpacing="1.2">BONUS</text>
    </g>
  );
}

/** 3. Toilet That Doesn't Flush + Weird Pipe — sketchy porcelain toilet with copper pipe cutting right across the seat/knee space! */
function WeirdToilet() {
  return (
    <g>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#1d2c28" stroke="#4a7a6c" strokeWidth="2.5" />
      {/* Cinderblock wall hint */}
      <line x1="8" y1="30" x2="92" y2="30" stroke="#2c443e" strokeWidth="1.5" />
      <line x1="8" y1="58" x2="92" y2="58" stroke="#2c443e" strokeWidth="1.5" />
      {/* Toilet tank */}
      <rect x="26" y="14" width="38" height="26" rx="4" fill="#e5e8e1" stroke="#3a4540" strokeWidth="2.2" />
      <rect x="23" y="12" width="44" height="5" rx="2" fill="#f5f7f2" stroke="#3a4540" strokeWidth="2" />
      {/* Broken crooked chrome handle */}
      <line x1="25" y1="22" x2="15" y2="27" stroke="#b0bec5" strokeWidth="3.5" strokeLinecap="round" />
      {/* Bowl & base */}
      <path d="M24 44 H68 Q68 68 54 71 L58 86 H34 L38 71 Q24 68 24 44 Z" fill="#ecefe8" stroke="#3a4540" strokeWidth="2.2" />
      <ellipse cx="46" cy="44" rx="22" ry="7" fill="#d4dcd5" stroke="#3a4540" strokeWidth="2" />
      {/* Non-flushing swirling green water */}
      <ellipse cx="46" cy="44" rx="15" ry="4.5" fill="#7cb342" />
      <path d="M37 44 Q46 40 55 44" fill="none" stroke="#c5e1a5" strokeWidth="1.6" />
      {/* Weird awkward copper drain pipe cutting right across the front knee space! */}
      <path d="M8 28 H36 Q46 28 46 38 V52 Q46 61 56 61 H92" fill="none" stroke="#5c280e" strokeWidth="12" strokeLinecap="round" />
      <path d="M8 28 H36 Q46 28 46 38 V52 Q46 61 56 61 H92" fill="none" stroke="#d47a42" strokeWidth="8.5" strokeLinecap="round" />
      <path d="M8 26.5 H36 Q45 26.5 45 36 V50 Q45 59.5 55 59.5 H92" fill="none" stroke="#f5b07e" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
      {/* Pipe joint collars */}
      <rect x="30" y="21" width="6" height="14" rx="2" fill="#9c4d21" stroke="#4a2008" strokeWidth="1.5" />
      <rect x="64" y="54" width="6" height="14" rx="2" fill="#9c4d21" stroke="#4a2008" strokeWidth="1.5" />
    </g>
  );
}

/** 4. French Toast — golden buttery stack with dripping maple syrup & powdered sugar */
function FrenchToast() {
  return (
    <g>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#3a2311" stroke="#d9913b" strokeWidth="2.5" />
      {/* Plate */}
      <ellipse cx="50" cy="76" rx="38" ry="11" fill="#e8e2d8" stroke="#6e5a47" strokeWidth="2.2" />
      <ellipse cx="50" cy="75" rx="28" ry="6.5" fill="#f7f3ec" />
      {/* Bottom slice */}
      <path d="M18 58 L50 42 L82 58 L50 74 Z" fill="#c97b28" stroke="#5e3208" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M22 57 L50 44 L78 57 L50 70 Z" fill="#e8a547" />
      {/* Top slice */}
      <path d="M20 44 L50 26 L80 44 L50 61 Z" fill="#c97b28" stroke="#5e3208" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 43 L50 29 L76 43 L50 57 Z" fill="#f2b857" />
      {/* Dripping maple syrup */}
      <path d="M36 37 Q50 31 64 38 Q67 45 61 52 Q59 58 55 52 Q51 64 46 54 Q40 60 39 50 Q33 44 36 37 Z" fill="#8f3607" opacity="0.88" />
      {/* Melting butter pat */}
      <polygon points="41,37 50,32 59,37 50,42" fill="#ffe875" stroke="#c99c18" strokeWidth="1.6" />
      {/* Powdered sugar speckles */}
      <g fill="#fffaf0" opacity="0.9">
        <circle cx="33" cy="43" r="1.6" /><circle cx="44" cy="46" r="1.3" /><circle cx="62" cy="43" r="1.7" />
        <circle cx="54" cy="36" r="1.2" /><circle cx="67" cy="48" r="1.3" /><circle cx="38" cy="39" r="1.2" />
      </g>
    </g>
  );
}

/** 5. Creepy Weird Roommate — cracked-open dark bedroom door with two eerie glowing eyes peeking out */
function CreepyRoommate() {
  return (
    <g>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#171324" stroke="#7d5fff" strokeWidth="2.5" />
      {/* Door frame */}
      <rect x="18" y="10" width="64" height="80" rx="3" fill="#07050c" stroke="#4d3d6b" strokeWidth="2.5" />
      {/* Slightly ajar wood door on left */}
      <polygon points="18,10 53,15 53,85 18,90" fill="#4a3328" stroke="#1e130e" strokeWidth="2.2" />
      <rect x="24" y="21" width="21" height="24" rx="2" fill="#3a261d" stroke="#241610" strokeWidth="1.5" />
      <rect x="24" y="53" width="21" height="25" rx="2" fill="#3a261d" stroke="#241610" strokeWidth="1.5" />
      {/* Doorknob on ajar door */}
      <circle cx="47" cy="51" r="3.4" fill="#c9a45c" stroke="#3a280a" strokeWidth="1.2" />
      {/* Creepy pale fingers gripping edge of door */}
      <g fill="#cfc5d8" stroke="#2f243b" strokeWidth="1.2">
        <rect x="49" y="39" width="7" height="3.5" rx="1.6" />
        <rect x="49" y="43.5" width="7.5" height="3.5" rx="1.6" />
        <rect x="49" y="48" width="6.5" height="3.5" rx="1.6" />
      </g>
      {/* Two eerie glowing eyes in the pitch-black crack! */}
      <g>
        <ellipse cx="62" cy="40" rx="4.5" ry="3.2" fill="#eaff7b" />
        <circle cx="61.5" cy="40" r="1.7" fill="#100b1a" />
        <ellipse cx="73" cy="40" rx="4.5" ry="3.2" fill="#eaff7b" />
        <circle cx="72.5" cy="40" r="1.7" fill="#100b1a" />
      </g>
      {/* Subtle eerie glow */}
      <ellipse cx="67.5" cy="40" rx="13" ry="8" fill="#d4ff3b" opacity="0.16" />
    </g>
  );
}

/** 6. Shared Washer & Dryer — rattling stacked basement washer/dryer with a red sock stuck in the door */
function WasherDryer() {
  return (
    <g>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#1c2733" stroke="#5782a6" strokeWidth="2.5" />
      {/* Vibration lines */}
      <g stroke="#8bc4f0" strokeWidth="2" strokeLinecap="round" opacity="0.8">
        <path d="M13 30 Q10 40 13 50" fill="none" />
        <path d="M87 30 Q90 40 87 50" fill="none" />
        <path d="M15 62 Q12 70 15 78" fill="none" />
        <path d="M85 62 Q88 70 85 78" fill="none" />
      </g>
      {/* Stacked unit body */}
      <rect x="22" y="10" width="56" height="80" rx="5" fill="#d6dce2" stroke="#364654" strokeWidth="2.2" />
      {/* Top dryer panel & door */}
      <rect x="22" y="10" width="56" height="10" rx="3" fill="#b4c0cc" stroke="#364654" strokeWidth="1.8" />
      <circle cx="31" cy="15" r="2.5" fill="#465866" />
      <circle cx="40" cy="15" r="2.5" fill="#465866" />
      <rect x="57" y="12.5" width="14" height="5" rx="1.5" fill="#3a4c5c" />
      <rect x="30" y="23" width="40" height="22" rx="4" fill="#eef2f5" stroke="#4c5e6e" strokeWidth="2" />
      <rect x="35" y="27" width="30" height="14" rx="2.5" fill="#2c3e50" />
      {/* Divider */}
      <line x1="22" y1="49" x2="78" y2="49" stroke="#364654" strokeWidth="2.2" />
      {/* Bottom washer porthole */}
      <circle cx="50" cy="69" r="15" fill="#9fb0bf" stroke="#364654" strokeWidth="2.2" />
      <circle cx="50" cy="69" r="10.5" fill="#3498db" />
      <path d="M40 70 Q50 64 60 70 Q56 79 44 79 Z" fill="#85c1e9" opacity="0.7" />
      {/* Red sock stuck hanging out of the door! */}
      <path d="M58 72 L70 76 L73 84 L66 86 L62 79 L56 76 Z" fill="#e74c3c" stroke="#63160f" strokeWidth="1.6" />
    </g>
  );
}

/** 7. Great Parking (HIGH) — prized golden front-row Permit #1 spot with radiant sunbeams */
function GreatParking() {
  return (
    <g>
      <defs>
        <radialGradient id="hh-pk-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#ffeaa7" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#1b2b1e" stopOpacity="0.95" />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="url(#hh-pk-glow)" stroke="#f9ca24" strokeWidth="3" />
      {/* Golden sunbeam rays */}
      <g stroke="#ffe066" strokeWidth="2.5" opacity="0.45">
        <line x1="50" y1="10" x2="50" y2="24" />
        <line x1="20" y1="22" x2="32" y2="32" />
        <line x1="80" y1="22" x2="68" y2="32" />
      </g>
      {/* Asphalt curb & golden painted parking stall */}
      <polygon points="14,88 26,56 74,56 86,88" fill="#2d3436" stroke="#f9ca24" strokeWidth="3" />
      <text x="50" y="79" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="15" fill="#f9ca24" letterSpacing="1">#1 SPOT</text>
      {/* Shiny street sign */}
      <rect x="47" y="40" width="6" height="22" fill="#95a5a6" stroke="#2d3436" strokeWidth="1.4" />
      <rect x="20" y="14" width="60" height="30" rx="5" fill="#27ae60" stroke="#fffdf5" strokeWidth="2.5" />
      <text x="50" y="27.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="11.5" fill="#ffffff" letterSpacing="0.6">GREAT</text>
      <text x="50" y="39.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="11.5" fill="#ffeaa7" letterSpacing="0.6">PARKING</text>
    </g>
  );
}

/** 8. Expired Protein Shake — crusty shaker bottle with radioactive-green chunky sludge & "EXP 2019" */
function ProteinShake() {
  return (
    <g>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#182418" stroke="#6ab04c" strokeWidth="2.5" />
      {/* Stink wisps */}
      <g fill="none" stroke="#badc58" strokeWidth="2.2" strokeLinecap="round" opacity="0.85">
        <path d="M35 19 Q31 13 36 9" />
        <path d="M50 16 Q54 11 49 7" />
        <path d="M65 19 Q69 13 64 9" />
      </g>
      {/* Shaker bottle body */}
      <polygon points="30,30 70,30 65,86 35,86" fill="#d8e6d5" fillOpacity="0.28" stroke="#9ab097" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Glowing chunky green sludge inside */}
      <polygon points="32,48 68,48 64,84 36,84" fill="#78e08f" opacity="0.85" />
      <path d="M32 48 Q41 42 50 48 Q59 53 68 48 L67 57 L33 57 Z" fill="#b8e994" />
      <circle cx="43" cy="67" r="3.5" fill="#38ada9" />
      <circle cx="56" cy="74" r="4" fill="#4a7c30" />
      <circle cx="52" cy="59" r="2.8" fill="#e5ff80" />
      {/* Flip-top black lid */}
      <rect x="27" y="22" width="46" height="9" rx="3" fill="#2f3640" stroke="#111" strokeWidth="1.8" />
      <rect x="37" y="16" width="16" height="7" rx="2" fill="#e84118" stroke="#111" strokeWidth="1.5" />
      {/* "EXP 19" warning label */}
      <rect x="33" y="56" width="34" height="16" rx="3" fill="#fef9e7" stroke="#2f3640" strokeWidth="1.5" />
      <text x="50" y="67.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="10.5" fill="#c0392b">EXP '19</text>
    </g>
  );
}

/** 9. Loud Upstairs Neighbor Couple — cracking ceiling plaster, swaying bare bulb, sound waves & stomping boots! */
function UpstairsCouple() {
  return (
    <g>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#291a24" stroke="#e056fd" strokeWidth="2.5" />
      {/* Upstairs floorboard slab */}
      <rect x="8" y="34" width="84" height="11" rx="2" fill="#8e6c52" stroke="#362214" strokeWidth="2" />
      {/* Stomping boots & hearts/thumps above the ceiling */}
      <path d="M22 14 H34 V28 H40 V34 H22 Z" fill="#2c3e50" stroke="#ecf0f1" strokeWidth="1.5" />
      <path d="M58 14 H70 V28 H76 V34 H58 Z" fill="#c0392b" stroke="#ecf0f1" strokeWidth="1.5" />
      {/* Cracking plaster ceiling + dust flakes */}
      <path d="M36 45 L42 54 L38 61" fill="none" stroke="#1a0f17" strokeWidth="2.2" />
      <path d="M64 45 L59 53 L64 59" fill="none" stroke="#1a0f17" strokeWidth="2.2" />
      {/* Swaying bare basement light bulb */}
      <line x1="50" y1="45" x2="55" y2="63" stroke="#d1ccc0" strokeWidth="2" />
      <circle cx="56" cy="68" r="6.5" fill="#ffeaa7" stroke="#e1b12c" strokeWidth="2" />
      {/* Thumping sound wave arcs radiating downward */}
      <g fill="none" stroke="#ff6b81" strokeWidth="2.6" strokeLinecap="round">
        <path d="M24 54 Q50 66 76 54" />
        <path d="M18 68 Q50 84 82 68" opacity="0.8" />
        <path d="M28 81 Q50 91 72 81" opacity="0.6" />
      </g>
    </g>
  );
}
