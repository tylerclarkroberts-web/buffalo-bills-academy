// Lobby Games card for Colonia: same chrome as the other game cards.
import React from 'react';
import { navigate } from '../App.jsx';

export const COLONIA_BLURB = 'Take the mounds. One go a day.';
/** A mound with a flag on it (16x16, crisp pixels like the other game thumbs). */
const PIXELS = [
  '................',
  '.........KRRR...',
  '.........KRRRR..',
  '.........KRRR...',
  '.........K......',
  '......KKKK......',
  '.....KBLBBK.....',
  '....KBLBBBBK....',
  '...KBLBBBBBBK...',
  '..KBBBBBBBBBBK..',
  '..KBBBBKKBBBBK..',
  '.KBBBBKHHKBBBBK.',
  'GGGGGGKHHKGGGGGG',
  'gggggggggggggggg',
  'DDDdDDDDDdDDDDDd',
  'DDDDDdDDDDDDdDDD',
];
const PAL = { K: '#1b1008', R: '#e8543a', B: '#b9824f', L: '#d9a66f', H: '#2b1a12', G: '#6ad43a', g: '#3aa02a', D: '#7a4b27', d: '#55331a' };
const RUNS = PIXELS.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map((m) => ({ x: m.index, y, w: m[0].length, c: PAL[m[1]] })));
function Art() {
  return (
    <svg viewBox="0 0 16 16" className="sp-art bx-promo-art" aria-hidden="true" shapeRendering="crispEdges">
      {RUNS.map((r) => <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}
    </svg>
  );
}
export function ColoniaCard() {
  return (
    <section className="panel lb-card lb-slots" data-test="colonia-card">
      <div className="panel-head"><span className="western">Colonia</span><span className="ph-sub">Bug conquest</span></div>
      <div className="panel-body"><ColoniaPromo bare /></div>
    </section>
  );
}
export function ColoniaPromo({ bare = false }) {
  return (
    <div className={`slots-promo bx-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'colonia-card'}>
      <Art />
      <div className="sp-txt">
        {!bare && <b className="western">Colonia</b>}
        <span className="small sp-desc">{COLONIA_BLURB}</span>
        <button className="btn small sp-go" onClick={() => navigate('/colonia')} data-test="colonia-go">Play Colonia <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
