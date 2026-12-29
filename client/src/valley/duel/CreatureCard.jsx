// Large gilded trading card for a summoned partner/rival creature + animated LP meter.
import React, { useEffect, useRef, useState } from 'react';
import { BY_ID } from '../../../../server/engine/creatures.js';
import { MOVE_TYPES } from '../../../../server/engine/bug-types.js';
import { drawBug } from '../../barn/sprite.js';
import { playLpTick } from './duelSfx.js';

export const TYPE_LABEL = {
  stone: 'Stone', amber: 'Amber', abyss: 'Abyss', flier: 'Flier',
  brawler: 'Brawler', shell: 'Shell', ambush: 'Ambush', toxic: 'Toxic',
  dazzle: 'Dazzle', sonic: 'Sonic', water: 'Water', fire: 'Fire', normal: 'Normal',
};

export function typeColor(type) {
  return MOVE_TYPES[type]?.color || '#c79c4c';
}

export function LpMeter({ hp, maxHp, tone = 'player', grit = 0, gritMax = 3 }) {
  const [shown, setShown] = useState(hp);
  const prevRef = useRef(hp);

  useEffect(() => {
    const start = prevRef.current;
    const end = Math.max(0, hp);
    prevRef.current = end;
    if (start === end) {
      setShown(end);
      return;
    }
    const diff = Math.abs(end - start);
    const dur = Math.min(620, Math.max(180, diff * 10));
    const t0 = performance.now();
    let raf = 0;
    let lastTick = 0;

    const frame = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - p) ** 2;
      const val = Math.round(start + (end - start) * eased);
      setShown(val);
      if (end < start && now - lastTick > 75 && p < 0.96) {
        lastTick = now;
        playLpTick();
      }
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [hp]);

  const pct = maxHp > 0 ? Math.max(0, Math.min(100, Math.round((shown / maxHp) * 100))) : 0;
  const low = pct <= 25;
  const mid = pct > 25 && pct <= 55;

  return (
    <div className={`td-lp td-lp-${tone}`}>
      <div className="td-lp-top">
        <span className="td-lp-label">LP</span>
        <span className={`td-lp-num${low ? ' td-lp-low' : ''}`} data-test={`td-lp-${tone}`}>
          {shown}<span className="td-lp-max">/{maxHp}</span>
        </span>
        <div className="td-grit-row" title={`Grit ${grit}/${gritMax}`}>
          <span className="td-grit-txt">GRIT</span>
          {Array.from({ length: gritMax }).map((_, i) => (
            <span key={i} className={`td-grit-pip${i < grit ? ' on' : ''}`} />
          ))}
        </div>
      </div>
      <div className="td-lp-track">
        <div
          className={`td-lp-fill td-lp-fill-${tone}${low ? ' is-low' : mid ? ' is-mid' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function CreatureCard({
  fighter,
  side = 'player', // 'player' | 'enemy'
  anim = '',       // '', 'summon', 'lunge', 'hit', 'crit', 'guard', 'heal', 'ko'
  popup = null,    // { text, tone }
  squad = null,
}) {
  const canvasRef = useRef(null);
  const accent = typeColor(fighter?.type);
  const stars = Math.min(3, Math.max(1, (fighter?.evo || 0) + 1));

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !fighter?.species) return;
    c.width = 320;
    c.height = 188;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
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
      drawBug(ctx, bugObj, {
        w: c.width,
        h: c.height,
        still: true,
        fill: 1,
        style: fighter.style || null,
        level: fighter.level || 10,
      });
    } catch {
      // Fallback monogram if species art unavailable
      ctx.fillStyle = accent;
      ctx.font = 'bold 48px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((fighter.name || '?')[0].toUpperCase(), c.width / 2, c.height / 2);
    }
  }, [fighter?.species, fighter?.evo, fighter?.shiny, fighter?.level, fighter?.donorSpecies, JSON.stringify(fighter?.style || null), accent]);

  if (!fighter) return null;

  const animClass = anim ? ` td-anim-${anim}${anim === 'lunge' ? `-${side}` : ''}` : '';
  const st = fighter.status || {};

  return (
    <div
      className={`td-monster-card td-side-${side}${animClass}${fighter.hp <= 0 ? ' td-is-ko' : ''}`}
      style={{ '--tc': accent }}
      data-test={`td-card-${side}`}
    >
      <div className="td-card-head">
        <div className="td-card-title-wrap">
          <span className="td-card-name">{fighter.name}</span>
          <span className="td-card-stars" aria-label={`Stage ${stars}`}>{'★'.repeat(stars)}</span>
        </div>
        <div className="td-card-meta">
          <span className="td-type-pill">{TYPE_LABEL[fighter.type] || fighter.type}</span>
          <span className="td-lv-pill">Lv {fighter.level}</span>
        </div>
      </div>

      <div className="td-card-art">
        <canvas ref={canvasRef} className="td-art-canvas" aria-hidden="true" />
        {fighter.shiny && <span className="td-shiny-tag">SHINY</span>}
        <div className="td-status-strip">
          {st.guard && <span className="td-status-tag td-st-guard">WARD</span>}
          {st.parry && <span className="td-status-tag td-st-parry">COUNTER</span>}
          {st.venom && <span className="td-status-tag td-st-venom">VENOM</span>}
          {st.weaken && <span className="td-status-tag td-st-weak">RATTLED</span>}
        </div>
        {popup && (
          <div key={popup.key} className={`td-popup td-popup-${popup.tone || 'dmg'}`}>
            {popup.text}
          </div>
        )}
      </div>

      <div className="td-card-foot">
        <div className="td-stat-pair">
          <span className="td-stat"><b>ATK</b> {fighter.atk ?? '—'}</span>
          <span className="td-stat-sep">/</span>
          <span className="td-stat"><b>DEF</b> {fighter.def ?? '—'}</span>
        </div>
        {squad && squad.length > 1 && (
          <div className="td-squad-orbs" aria-label="Rival squad">
            {squad.map((m) => (
              <span
                key={m.slot}
                className={`td-orb${m.fainted ? ' ko' : m.active ? ' now' : ''}`}
                title={`${m.name} (Lv ${m.level})`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
