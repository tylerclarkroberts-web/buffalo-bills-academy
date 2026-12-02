// Lobby Games card for Bichos: same chrome as the other game cards.
import React from 'react';
import { navigate } from '../App.jsx';

export const BICHOS_BLURB = 'Turn-based bug warfare. Bring your barn.';
/** Pixel ladybug with a bazooka, on a grass tuft (32x32 grid, same crisp-pixel style as the other game thumbs). */
const PIXELS = [
  '................................',
  '..........................Y.....',
  '.......................Y..O..Y..',
  '........................OOYOO...',
  '........................OYWYO...',
  '......................YOYWWWYOY.',
  '........................OYWYO...',
  '........................OOYOO...',
  '.......................Y..O..Y..',
  '...................SK.....Y.....',
  '..................Ss............',
  '.................Ss.............',
  '................Ss..............',
  '...............Ss...............',
  '..............Ss................',
  '.............Ss.................',
  '.............s..................',
  '........KKKKKKKK.......K........',
  '......KRRRRKRRRRRK...KK.........',
  '.....KRWKRRKRRKRRRKKKKK.........',
  '.....KRRRKRKRKRRRRKKHWKK........',
  '.....KRRKRRKRRKRRRKKHHHK........',
  '......KRRRRKRRRRRK.KKKK.........',
  '........KKKKKKKK................',
  '.......K...K....K...............',
  '..GGGGGGGGGGGGGGGGGGGGGGGGGGGG..',
  '.gggggggggggggggggggggggggggggg.',
  '.DDDdDDDDDDdDDDDDDdDDDDDDdDDDDD.',
  '.DDDDDDdDDDDDDdDDDDDDdDDDDDDdDD.',
  'DDDdDDDDDDdDDDDDDdDDDDDDdDDDDDDd',
  'DDDDDDdDDDDDDdDDDDDDdDDDDDDdDDDD',
  'DDdDDDDDDdDDDDDDdDDDDDDdDDDDDDdD'
];
const PAL = { K: '#1b1008', R: '#e0372b', H: '#2b1a12', G: '#6ad43a', g: '#3aa02a', D: '#7a4b27', d: '#55331a', Y: '#ffd23d', O: '#ff8a1f', W: '#fff6c8', S: '#aeb3bd', s: '#6b707b' };
const RUNS = PIXELS.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map((m) => ({ x: m.index, y, w: m[0].length, c: PAL[m[1]] })));
function Art() {
  return (
    <svg viewBox="0 0 32 32" className="sp-art bx-promo-art" aria-hidden="true" shapeRendering="crispEdges">
      {RUNS.map((r) => <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}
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
