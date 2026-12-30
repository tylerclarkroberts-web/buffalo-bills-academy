// Crisp GBA-era pixel-art sprites and classic handheld status boxes for Shaft 13 trainer battles.
import React, { useEffect, useRef, useState } from 'react';
import { BY_ID } from '../../../../server/engine/creatures.js';
import { MOVE_TYPES } from '../../../../server/engine/bug-types.js';
import { drawBug } from '../../barn/sprite.js';

export const TYPE_LABEL = {
  stone: 'STONE', amber: 'AMBER', abyss: 'ABYSS', flier: 'FLIER',
  brawler: 'BRAWL', shell: 'SHELL', ambush: 'AMBUSH', toxic: 'TOXIC',
  dazzle: 'DAZZLE', sonic: 'SONIC', water: 'WATER', fire: 'FIRE', normal: 'NORMAL',
};

export function typeColor(type) {
  return MOVE_TYPES[type]?.color || '#6a7a88';
}

function darken(hex, amt = 0.25) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#1d232b';
  const n = parseInt(m[1], 16);
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amt)));
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amt)));
  const b = Math.max(0, Math.round((n & 255) * (1 - amt)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Draws an original 32x40 pixel-art trainer sprite (front-facing rival or back-view player miner)
 * using the trainer's actual colors and outfit, rendered crisply with image-rendering: pixelated.
 */
export function TrainerPixelSprite({ colors, outfit, back = false, anim = '' }) {
  const ref = useRef(null);
  const skin = colors?.skin || '#d8a47f';
  const jacket = colors?.jacket || (back ? '#2c5a7a' : '#80372e');
  const helmet = outfit?.helmet || '#e6a82e';
  const hair = outfit?.hair || '#2e221b';
  const glasses = outfit?.glasses || 'none';

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = 32;
    c.height = 40;
    const x = c.getContext('2d');
    if (!x) return;
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, 32, 40);

    const px = (col, rx, ry, rw = 1, rh = 1) => {
      x.fillStyle = col;
      x.fillRect(rx, ry, rw, rh);
    };

    const outline = '#1b2026';
    const jacketDark = darken(jacket, 0.28);
    const helmetDark = darken(helmet, 0.25);
    const skinDark = darken(skin, 0.18);

    if (back) {
      // Back-view over-the-shoulder player miner sprite (lower-left foreground)
      // Broad shoulders & expedition coat
      px(outline, 3, 21, 26, 19);
      px(jacket, 4, 22, 24, 18);
      px(jacketDark, 4, 28, 24, 12);
      // Backpack / satchel strap
      px('#4b3a29', 9, 22, 14, 15);
      px('#6b533b', 10, 23, 12, 12);
      px('#d9b15f', 14, 26, 4, 3);
      // Neck & back of head
      px(outline, 10, 16, 12, 6);
      px(skinDark, 11, 17, 10, 5);
      px(hair, 9, 13, 14, 6);
      // Miner helmet from behind
      px(outline, 7, 4, 18, 11);
      px(helmet, 8, 5, 16, 9);
      px(helmetDark, 8, 11, 16, 3);
      px('#fff4c4', 11, 6, 6, 2); // highlight
      // Raised throwing arm silhouette on right
      px(outline, 25, 23, 5, 13);
      px(jacket, 26, 24, 3, 11);
    } else {
      // Front-facing rival trainer sprite (upper-right platform)
      // Boots & trousers
      px(outline, 10, 32, 5, 7);
      px(outline, 17, 32, 5, 7);
      px('#2b313a', 11, 32, 3, 4);
      px('#2b313a', 18, 32, 3, 4);
      px('#4a3425', 11, 36, 3, 2);
      px('#4a3425', 18, 36, 3, 2);
      // Torso / expedition jacket
      px(outline, 8, 19, 16, 14);
      px(jacket, 9, 20, 14, 12);
      px(jacketDark, 9, 27, 14, 5);
      // Belt & buckle
      px('#241c17', 9, 28, 14, 2);
      px('#e8c366', 15, 28, 2, 2);
      // Collar / shirt V
      px('#f0eadb', 14, 20, 4, 4);
      // Arms (one hand holding jar/capsule)
      px(outline, 5, 20, 4, 10);
      px(jacket, 6, 21, 2, 6);
      px(skin, 6, 27, 2, 2);
      px(outline, 23, 20, 4, 10);
      px(jacket, 24, 21, 2, 6);
      px(skin, 24, 27, 2, 2);
      px('#e85d4a', 24, 28, 3, 3); // bug jar/capsule in hand
      // Head & face
      px(outline, 10, 10, 12, 10);
      px(skin, 11, 11, 10, 8);
      px(skinDark, 11, 17, 10, 2);
      px(hair, 10, 11, 2, 5);
      px(hair, 20, 11, 2, 5);
      // Eyes or glasses
      if (glasses === 'shades') {
        px('#14171c', 12, 13, 3, 2);
        px('#14171c', 17, 13, 3, 2);
        px('#d9a94e', 15, 13, 2, 1);
      } else {
        px('#181412', 13, 14, 2, 2);
        px('#181412', 17, 14, 2, 2);
      }
      // Miner helmet + headlamp
      px(outline, 8, 3, 16, 9);
      px(helmet, 9, 4, 14, 7);
      px(helmetDark, 9, 9, 14, 2);
      px('#fff8d6', 14, 5, 4, 3); // glowing headlamp
    }
  }, [skin, jacket, helmet, hair, glasses, back]);

  return (
    <canvas
      ref={ref}
      className={`gb-trainer-sprite${back ? ' is-back' : ' is-front'}${anim ? ` gb-anim-${anim}` : ''}`}
      aria-hidden="true"
    />
  );
}

/**
 * Renders the existing drawBug art to a crisp low-res pixel canvas (96x64)
 * scaled up with image-rendering: pixelated for authentic GBA monster-battle feel.
 */
export function BugPixelSprite({ fighter, side = 'enemy', anim = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const c = ref.current;
    if (!c || !fighter?.species) return;
    c.width = 96;
    c.height = 64;
    const x = c.getContext('2d');
    if (!x) return;
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, c.width, c.height);

    const base = BY_ID[fighter.species] || { id: fighter.species, name: fighter.name, type: fighter.type };
    const bugObj = {
      ...base,
      id: fighter.species,
      species: fighter.species,
      evo: fighter.evo || 0,
      shiny: !!fighter.shiny,
      donorSpecies: fighter.donorSpecies || null,
    };

    try {
      drawBug(x, bugObj, {
        w: c.width,
        h: c.height,
        still: true,
        fill: 1,
        style: fighter.style || null,
        level: fighter.level || 10,
      });
    } catch {
      x.fillStyle = typeColor(fighter.type);
      x.fillRect(28, 16, 40, 32);
    }
  }, [fighter?.species, fighter?.evo, fighter?.shiny, fighter?.level, fighter?.donorSpecies, JSON.stringify(fighter?.style || null)]);

  if (!fighter) return null;

  return (
    <div className={`gb-bug-wrap gb-bug-${side}${anim ? ` gb-anim-${anim}${anim === 'lunge' ? `-${side}` : ''}` : ''}`} data-test={`gb-sprite-${side}`}>
      <canvas ref={ref} className="gb-bug-canvas" aria-label={fighter.name} />
    </div>
  );
}

/**
 * Classic GBA beveled cream-and-slate status box with smooth green->yellow->red HP bar.
 */
export function GbaStatusBox({
  fighter,
  side = 'enemy',
  squad = null,
  xpPct = 42,
}) {
  const [shownHp, setShownHp] = useState(fighter?.hp ?? 0);
  const prevRef = useRef(fighter?.hp ?? 0);

  useEffect(() => {
    const start = prevRef.current;
    const end = Math.max(0, fighter?.hp ?? 0);
    prevRef.current = end;
    if (start === end) {
      setShownHp(end);
      return;
    }
    const dur = Math.min(540, Math.max(180, Math.abs(end - start) * 8));
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      setShownHp(Math.round(start + (end - start) * p));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [fighter?.hp]);

  if (!fighter) return null;
  const maxHp = Math.max(1, fighter.maxHp || 1);
  const pct = Math.max(0, Math.min(100, Math.round((shownHp / maxHp) * 100)));
  const hpTone = pct <= 22 ? 'red' : pct <= 52 ? 'yellow' : 'green';
  const st = fighter.status || {};

  return (
    <div className={`gb-hud-box gb-hud-${side}`} data-test={`gb-hud-${side}`}>
      <div className="gb-hud-top">
        <span className="gb-hud-name">{fighter.name}</span>
        <div className="gb-hud-badges">
          {st.venom && <span className="gb-st gb-st-psn">PSN</span>}
          {st.guard && <span className="gb-st gb-st-grd">GRD</span>}
          {st.weaken && <span className="gb-st gb-st-wkn">WKN</span>}
          <span className="gb-hud-lv">Lv{fighter.level}</span>
        </div>
      </div>

      <div className="gb-hp-row">
        <span className="gb-hp-tag">HP</span>
        <div className="gb-hp-track">
          <div
            className={`gb-hp-fill gb-hp-${hpTone}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {side === 'player' ? (
        <>
          <div className="gb-player-meta">
            <div className="gb-grit-mini" title={`Grit ${fighter.grit || 0}/${fighter.gritMax || 3}`}>
              <span>GRIT</span>
              {Array.from({ length: fighter.gritMax || 3 }).map((_, i) => (
                <i key={i} className={i < (fighter.grit || 0) ? 'on' : ''} />
              ))}
            </div>
            <span className="gb-hp-nums" data-test="gb-player-hp">{shownHp} / {maxHp}</span>
          </div>
          <div className="gb-exp-row" aria-label="Partner experience">
            <span className="gb-exp-tag">EXP</span>
            <div className="gb-exp-track">
              <div className="gb-exp-fill" style={{ width: `${Math.max(4, Math.min(100, xpPct))}%` }} />
            </div>
          </div>
        </>
      ) : (
        squad && squad.length > 1 && (
          <div className="gb-squad-row" aria-label="Rival squad">
            {squad.map((m) => (
              <span
                key={m.slot}
                className={`gb-sq-orb${m.fainted ? ' ko' : m.active ? ' now' : ''}`}
                title={`${m.name} (Lv ${m.level})`}
              />
            ))}
          </div>
        )
      )}
    </div>
  );
}
