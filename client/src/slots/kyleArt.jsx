// Visual art for "Kyle the Lamanite" V2 slots:
// 100% real-photo symbols — zero cartoon or drawn icons anywhere.
// Built exclusively from Tyler's 11 Kyle photos + the un-distorted Arnold Friberg hero painting.
import React from 'react';

export const KYLE_ASSETS = {
  hero: '/slots-assets/kyle-lamanite/hero.webp',
  cabinet: '/slots-assets/kyle-lamanite/cabinet.webp',
  coin: '/slots-assets/kyle-lamanite/kyle_coin.webp',
};

export const KYLE_TIERS = {
  kyle_shades: 'top',
  kyle_jerry: 'top',
  kyle_summit: 'top',
  kyle_buzz: 'mid',
  kyle_whitecap: 'mid',
  kyle_podium: 'mid',
  kyle_boat: 'low',
  kyle_bolo: 'low',
  kyle_prom: 'low',
  kyle_grin: 'low',
  kyle_wild: 'wild',
  kyle_coin: 'coin',
  kyle_rebuke: 'bonus',
};

export const KYLE_NAMES = {
  kyle_shades: 'Red-Shades Kyle',
  kyle_jerry: 'Jerry Kyle',
  kyle_summit: 'Summit Kyle',
  kyle_buzz: "Murmurin' Kyle",
  kyle_whitecap: "Schemin' Kyle",
  kyle_podium: 'Podium Kyle',
  kyle_boat: 'Captain Kyle',
  kyle_bolo: 'Bolo Kyle',
  kyle_prom: 'Prom Kyle',
  kyle_grin: 'Mountain Grin Kyle',
  kyle_wild: 'Wild-Eyed Kyle',
  kyle_coin: 'Upside-Down Kyle',
  kyle_rebuke: 'The Rebuke',
};

export function kylePhotoSrc(s) {
  if (s === 'kyle_rebuke') return KYLE_ASSETS.hero;
  return `/slots-assets/kyle-lamanite/${s}.webp`;
}

export function KyleSym({ s, v = null, compact = false, sticky = false }) {
  const tier = KYLE_TIERS[s] || 'low';
  const isCoin = s === 'kyle_coin';
  const isWild = s === 'kyle_wild';
  const isBonus = s === 'kyle_rebuke';
  const isJp = typeof v === 'string';
  const coinLabel = v === null || v === undefined ? null : isJp ? v : `${v}×`;

  return (
    <div
      className={`kl-sym tier-${tier} ${isCoin ? 'is-coin' : ''} ${isWild ? 'is-wild' : ''} ${isBonus ? 'is-bonus' : ''} ${sticky ? 'is-sticky' : ''} ${compact ? 'is-compact' : ''}`}
      data-tier={tier}
    >
      <img
        src={kylePhotoSrc(s)}
        alt={KYLE_NAMES[s] || s}
        className={`kl-photo ${isBonus ? 'kl-photo-hero' : ''}`}
        draggable={false}
      />
      {isWild && <span className="kl-badge kl-badge-wild">{sticky ? 'STICKY' : 'WILD'}</span>}
      {isBonus && <span className="kl-badge kl-badge-bonus">BONUS</span>}
      {isCoin && coinLabel && (
        <span className={`kl-badge kl-badge-coin ${isJp ? 'is-jp' : ''}`}>{coinLabel}</span>
      )}
    </div>
  );
}

/** Light-ring pulse for Rebuke / Wild Charge / Sticky Wild lock (pure CSS, zero cartoon icons). */
export function RebukeWave() {
  return (
    <div className="kl-rebuke-wave" aria-hidden="true">
      <div className="kl-rebuke-glow" />
      <div className="kl-rebuke-ring" />
    </div>
  );
}

const SHOWER_SEEDS = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  left: 4 + ((i * 37) % 92),
  delay: (i % 7) * 0.09,
  dur: 1.05 + (i % 5) * 0.16,
  size: 28 + (i % 4) * 7,
  spin: (i % 2 === 0 ? 1 : -1) * (180 + (i % 4) * 90),
}));

/** Real-photo coin shower made exclusively from Tyler's Upside-Down Kyle photo coins. */
export function KyleCoinShower({ active }) {
  if (!active) return null;
  return (
    <div className="kl-coin-shower" aria-hidden="true" data-test="kyle-coin-shower">
      {SHOWER_SEEDS.map((c) => (
        <img
          key={c.id}
          src={KYLE_ASSETS.coin}
          alt=""
          className="kl-shower-coin"
          style={{
            left: `${c.left}%`,
            width: `${c.size}px`,
            height: `${c.size}px`,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.dur}s`,
            '--rot': `${c.spin}deg`,
          }}
          draggable={false}
        />
      ))}
    </div>
  );
}
