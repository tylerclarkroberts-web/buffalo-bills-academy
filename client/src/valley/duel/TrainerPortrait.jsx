// Editorial low-poly or photo portrait for both player and rival trainers in Shaft 13 duels.
import React, { useMemo } from 'react';
import { headParts, shoulderPaths, hashSeed } from '../../avatar/genbust.js';
import { avatarSrc } from '../../avatar/Bust.jsx';

export default function TrainerPortrait({
  id,
  name = 'Miner',
  avatar = null,
  face = null,
  colors = null,
  outfit = null,
  side = 'player', // 'player' | 'enemy'
  size = 'lg', // 'sm' | 'lg'
  dim = false,
}) {
  const photoUrl = useMemo(() => {
    if (avatar?.kind === 'photo' && id) return avatarSrc(id, avatar);
    if (face?.photo != null && id) return `/api/avatar/${encodeURIComponent(id)}?v=${face.photo}`;
    return null;
  }, [id, avatar, face?.photo]);

  const seed = useMemo(() => {
    if (face?.gen != null) return face.gen;
    if (avatar?.seed) return hashSeed(avatar.seed);
    return hashSeed(id || name);
  }, [face?.gen, avatar?.seed, id, name]);

  const skin = colors?.skin || '#d8a47f';
  const jacket = colors?.jacket || (side === 'player' ? '#2c5a7a' : '#7a332c');
  const helmet = outfit?.helmet || null;
  const glasses = outfit?.glasses || 'none';

  const bust = useMemo(() => {
    const h = headParts(seed, skin);
    const s = shoulderPaths(jacket);
    return { h, s };
  }, [seed, skin, jacket]);

  return (
    <div
      className={`td-portrait td-portrait-${side} td-portrait-${size}${dim ? ' td-portrait-dim' : ''}`}
      aria-label={name}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          className="td-portrait-img"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      ) : (
        <svg viewBox="0 0 100 108" className="td-portrait-svg" aria-hidden="true">
          <defs>
            <linearGradient id={`td-bg-${side}-${seed}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={side === 'player' ? '#1c2b3a' : '#341e1d'} />
              <stop offset="100%" stopColor="#0d1117" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="100" height="108" fill={`url(#td-bg-${side}-${seed})`} />
          <g transform="translate(0, 6)">
            {bust.s.map((p, i) => <path key={`s${i}`} d={p.d} fill={p.fill} />)}
          </g>
          <g transform="translate(20, 12)">
            {bust.h.ears.map((p, i) => <path key={`e${i}`} d={p.d} fill={p.fill} />)}
            {bust.h.skin.map((p, i) => <path key={`k${i}`} d={p.d} fill={p.fill} stroke={p.fill} strokeWidth="0.3" />)}
            {bust.h.beard.map((p, i) => <path key={`b${i}`} d={p.d} fill={p.fill} />)}
            {bust.h.hair.map((p, i) => <path key={`h${i}`} d={p.d} fill={p.fill} stroke={p.fill} strokeWidth="0.3" />)}
            <ellipse cx={bust.h.cx - 7} cy={bust.h.cy} rx="2" ry="2.2" fill="#18120e" />
            <ellipse cx={bust.h.cx + 7} cy={bust.h.cy} rx="2" ry="2.2" fill="#18120e" />
            {glasses === 'shades' && (
              <g fill="#121418" stroke="#d9a94e" strokeWidth="1.2">
                <rect x={bust.h.cx - 14} y={bust.h.cy - 3.5} width="12" height="7" rx="2" />
                <rect x={bust.h.cx + 2} y={bust.h.cy - 3.5} width="12" height="7" rx="2" />
                <line x1={bust.h.cx - 2} y1={bust.h.cy} x2={bust.h.cx + 2} y2={bust.h.cy} />
              </g>
            )}
            {glasses === 'round' && (
              <g fill="none" stroke="#d9a94e" strokeWidth="1.4">
                <circle cx={bust.h.cx - 7} cy={bust.h.cy} r="5.2" />
                <circle cx={bust.h.cx + 7} cy={bust.h.cy} r="5.2" />
                <line x1={bust.h.cx - 1.8} y1={bust.h.cy} x2={bust.h.cx + 1.8} y2={bust.h.cy} />
              </g>
            )}
            <path d={`M${bust.h.cx - 4.5} ${bust.h.cy + 13} Q${bust.h.cx} ${bust.h.cy + 15.5} ${bust.h.cx + 4.5} ${bust.h.cy + 13}`} stroke="#3a2318" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            {helmet && (
              <g>
                <path d={`M${bust.h.cx - 19} ${bust.h.cy - 10} Q${bust.h.cx} ${bust.h.cy - 34} ${bust.h.cx + 19} ${bust.h.cy - 10} Z`} fill={helmet} stroke="#14161a" strokeWidth="1" />
                <rect x={bust.h.cx - 21} y={bust.h.cy - 12} width="42" height="4" rx="2" fill={helmet} stroke="#14161a" strokeWidth="0.9" />
                <circle cx={bust.h.cx} cy={bust.h.cy - 18} r="3.4" fill="#fff6d1" stroke="#14161a" strokeWidth="1" />
              </g>
            )}
          </g>
        </svg>
      )}
    </div>
  );
}
