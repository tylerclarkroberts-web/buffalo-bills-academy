// Visual art for "Kyle the Lamanite" slots:
// - 4 themed low-pay SVG icons in the Arnold Friberg palette (warm leather, hammered bronze, sea blue, smoke)
// - 8 private Kyle portrait tiles (/slots-assets/kyle-lamanite/kyle_*.webp)
// - Un-distorted Friberg hero painting (/slots-assets/kyle-lamanite/hero.webp) for the Bonus/Scatter symbol
import React from 'react';

export const KYLE_ASSETS = {
  hero: '/slots-assets/kyle-lamanite/hero.webp',
  cabinet: '/slots-assets/kyle-lamanite/cabinet.webp',
};

const PHOTO_SYMS = new Set([
  'kyle_prom', 'kyle_bolo', 'kyle_boat',
  'kyle_whitecap', 'kyle_buzz', 'kyle_shades',
  'kyle_wild', 'kyle_coin',
]);

export const KYLE_NAMES = {
  bow: 'Steel Bow',
  sling: 'Leather Sling',
  bracer: 'Bronze Bracer',
  cimeter: 'Lamanite Cimeter',
  kyle_prom: 'Prom Kyle',
  kyle_bolo: 'Bolo Kyle',
  kyle_boat: 'Captain Kyle',
  kyle_whitecap: "Schemin' Kyle",
  kyle_buzz: "Murmurin' Kyle",
  kyle_shades: 'Red-Shades Kyle',
  kyle_wild: 'Wild-Eyed Kyle',
  kyle_coin: 'Upside-Down Kyle',
  kyle_rebuke: 'The Rebuke',
};

function LowSvg({ s }) {
  switch (s) {
    case 'bow':
      return (
        <svg viewBox="0 0 100 100" className="kl-svg" aria-hidden="true">
          <defs>
            <linearGradient id="kl-bronze" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f2d084" />
              <stop offset="55%" stopColor="#c48a3a" />
              <stop offset="100%" stopColor="#6c431a" />
            </linearGradient>
            <linearGradient id="kl-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3c8ca6" />
              <stop offset="100%" stopColor="#1b4354" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="84" height="84" rx="18" fill="#1e1510" stroke="url(#kl-bronze)" strokeWidth="3.5" />
          <circle cx="50" cy="50" r="32" fill="url(#kl-sea)" opacity="0.22" />
          {/* Bowstring */}
          <line x1="28" y1="22" x2="72" y2="78" stroke="#d9cbb8" strokeWidth="2" strokeDasharray="2 1" />
          {/* Steel bow arc */}
          <path d="M27 21 C54 14, 82 40, 73 79" fill="none" stroke="url(#kl-bronze)" strokeWidth="7" strokeLinecap="round" />
          <path d="M51 34 L58 43" stroke="#5b3416" strokeWidth="8" strokeLinecap="round" />
          {/* Arrow */}
          <line x1="24" y1="76" x2="74" y2="26" stroke="#e4c694" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="78,22 64,25 75,36" fill="url(#kl-bronze)" />
          <path d="M22 78 L28 66 M22 78 L34 72" stroke="#4aa0ba" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'sling':
      return (
        <svg viewBox="0 0 100 100" className="kl-svg" aria-hidden="true">
          <defs>
            <linearGradient id="kl-leather" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#b97a46" />
              <stop offset="100%" stopColor="#5c3318" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="84" height="84" rx="18" fill="#1e1510" stroke="#b98648" strokeWidth="3.5" />
          {/* Leather cords */}
          <path d="M24 26 Q42 46 38 66" fill="none" stroke="#c89258" strokeWidth="4" strokeLinecap="round" />
          <path d="M76 26 Q58 46 62 66" fill="none" stroke="#c89258" strokeWidth="4" strokeLinecap="round" />
          <circle cx="24" cy="24" r="5" fill="none" stroke="#e4be7a" strokeWidth="3" />
          {/* Leather pouch */}
          <ellipse cx="50" cy="67" rx="22" ry="13" fill="url(#kl-leather)" stroke="#e4be7a" strokeWidth="2.5" />
          {/* Smooth river stone */}
          <ellipse cx="50" cy="64" rx="12" ry="8" fill="#8d99a0" stroke="#d9e0e3" strokeWidth="1.5" />
          <ellipse cx="46" cy="62" rx="4" ry="2" fill="#e5edf0" opacity="0.6" />
        </svg>
      );
    case 'bracer':
      return (
        <svg viewBox="0 0 100 100" className="kl-svg" aria-hidden="true">
          <defs>
            <linearGradient id="kl-cuff" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6a3c1c" />
              <stop offset="45%" stopColor="#b8763e" />
              <stop offset="100%" stopColor="#522c14" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="84" height="84" rx="18" fill="#1e1510" stroke="#c6914b" strokeWidth="3.5" />
          {/* Leather wrist bracer */}
          <path d="M30 22 L70 22 L65 78 L35 78 Z" fill="url(#kl-cuff)" stroke="#e7be73" strokeWidth="3" strokeLinejoin="round" />
          {/* Horizontal bronze straps */}
          <rect x="29" y="34" width="42" height="7" rx="3" fill="#d49f4c" stroke="#4a2810" strokeWidth="1.5" />
          <rect x="31" y="57" width="38" height="7" rx="3" fill="#d49f4c" stroke="#4a2810" strokeWidth="1.5" />
          {/* Studs */}
          <circle cx="50" cy="37.5" r="2.5" fill="#fff0c2" />
          <circle cx="50" cy="60.5" r="2.5" fill="#fff0c2" />
          <circle cx="38" cy="48" r="2" fill="#e7be73" />
          <circle cx="62" cy="48" r="2" fill="#e7be73" />
        </svg>
      );
    case 'cimeter':
    default:
      return (
        <svg viewBox="0 0 100 100" className="kl-svg" aria-hidden="true">
          <defs>
            <linearGradient id="kl-blade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#eef5f7" />
              <stop offset="55%" stopColor="#8ca5b0" />
              <stop offset="100%" stopColor="#3c525e" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="84" height="84" rx="18" fill="#1e1510" stroke="#d4a04a" strokeWidth="3.5" />
          {/* Curved cimeter blade */}
          <path d="M26 70 C36 42, 54 22, 80 18 C72 36, 56 54, 38 72 Z" fill="url(#kl-blade)" stroke="#f0d28c" strokeWidth="2" />
          {/* Crossguard */}
          <path d="M22 62 L44 78" stroke="#e4b760" strokeWidth="6" strokeLinecap="round" />
          {/* Leather hilt & bronze pommel */}
          <line x1="30" y1="72" x2="20" y2="82" stroke="#754321" strokeWidth="7" strokeLinecap="round" />
          <circle cx="19" cy="83" r="4.5" fill="#e4b760" />
        </svg>
      );
  }
}

function fmtCoinVal(v) {
  if (v === null || v === undefined) return '';
  return typeof v === 'number' ? `${v}×` : String(v);
}

export function KyleSym({ s, v = null, compact = false }) {
  if (s === 'kyle_rebuke') {
    return (
      <div className={`kl-sym kl-sym-bonus ${compact ? 'compact' : ''}`}>
        <img
          src={KYLE_ASSETS.hero}
          alt="The Rebuke Bonus"
          className="kl-bonus-img"
          draggable={false}
        />
        <span className="kl-badge kl-badge-bonus">BONUS</span>
      </div>
    );
  }

  if (PHOTO_SYMS.has(s)) {
    const isWild = s === 'kyle_wild';
    const isCoin = s === 'kyle_coin';
    return (
      <div className={`kl-sym kl-sym-photo ${isWild ? 'is-wild' : ''} ${isCoin ? 'is-coin' : ''} ${compact ? 'compact' : ''}`}>
        <img
          src={`/slots-assets/kyle-lamanite/${s}.webp`}
          alt={KYLE_NAMES[s] || s}
          className="kl-photo-img"
          draggable={false}
        />
        {isWild && <span className="kl-badge kl-badge-wild">WILD</span>}
        {isCoin && v !== null && v !== undefined && (
          <span className={`kl-badge kl-badge-coin ${typeof v === 'string' ? 'is-jp' : ''}`}>
            {fmtCoinVal(v)}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`kl-sym kl-sym-low ${compact ? 'compact' : ''}`}>
      <LowSvg s={s} />
    </div>
  );
}

export function RebukeWave() {
  return (
    <div className="kl-rebuke-wave" aria-hidden="true">
      <div className="kl-rebuke-ring" />
      <div className="kl-rebuke-glow" />
    </div>
  );
}
