// Lobby Games card for Bichos: same chrome as the other game cards.
import React from 'react';
import { navigate } from '../App.jsx';

export const BICHOS_BLURB = 'Turn-based bug warfare. Bring your barn.';
function Art() {
  return (
    <svg className="sp-art bx-promo-art" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="10" fill="#7fd0ff" />
      <path d="M0 50 Q10 38 22 42 T44 36 T64 44 V64 H0Z" fill="#6b4424" stroke="#201408" strokeWidth="2" />
      <path d="M0 50 Q10 38 22 42 T44 36 T64 44" fill="none" stroke="#6ad43a" strokeWidth="4" />
      <rect y="56" width="64" height="8" fill="#3aa6c9" />
      <ellipse cx="24" cy="34" rx="7" ry="5" fill="#ff4b4b" stroke="#201408" strokeWidth="2" />
      <circle cx="29" cy="32" r="1.6" fill="#fff" />
      <path d="M28 30 L46 18" stroke="#201408" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="15" r="5" fill="#ffd23d" stroke="#201408" strokeWidth="2" />
    </svg>
  );
}
export function BichosCard() {
  return (
    <section className="panel lb-card lb-slots lb-bichos" data-test="bichos-card">
      <div className="panel-head"><span className="western">Bichos</span><span className="ph-sub">Bug artillery</span></div>
      <div className="panel-body"><BichosPromo bare /></div>
    </section>
  );
}
export function BichosPromo({ bare = false }) {
  return (
    <div className={`slots-promo bx-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'bichos-card'}>
      <Art />
      <div className="sp-txt">
        {!bare && <b className="western">Bichos</b>}
        <span className="small sp-desc">{BICHOS_BLURB}</span>
        <button className="btn small sp-go" onClick={() => navigate('/bichos')} data-test="bichos-go">Play Bichos <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
