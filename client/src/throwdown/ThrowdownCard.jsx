// Lobby Games card for Thorax Throwdown: same chrome as the other game cards.
import React from 'react';
import { navigate } from '../App.jsx';

export const THROWDOWN_BLURB = 'Knock bugs off the planks. Vs the CPU.';
/** A beetle sent flying past a hit spark (16x16, crisp pixels like the other game thumbs). */
const PIXELS = [
  '................',
  '..........Y.....',
  '.........YWY....',
  '..Y....YYWWWYY..',
  '.YWY....YWWWY...',
  '..Y......YWY....',
  '..........Y.....',
  '..KKKK..........',
  '.KRRRRK..-.-....',
  'KRRLRRRK........',
  'KRRRRRRKK.--.-..',
  '.KRRRRK.KK......',
  '..KKKKK..K......',
  '..K.K.K.........',
  'GGGGgGGGGGgGGGGG',
  'DDdDDDDdDDDDDdDD',
];
const PAL = { K: '#1b1008', R: '#ff3b5c', L: '#ffd0d8', Y: '#ffd23d', W: '#ffffff', '-': '#f4efe6', G: '#f4c542', g: '#e2ad2c', D: '#c4382a', d: '#a52c20' };
const RUNS = PIXELS.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map((m) => ({ x: m.index, y, w: m[0].length, c: PAL[m[1]] })));
function Art() {
  return (
    <svg viewBox="0 0 16 16" className="sp-art bx-promo-art" aria-hidden="true" shapeRendering="crispEdges">
      {RUNS.map((r) => <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}
    </svg>
  );
}
export function ThrowdownCard() {
  return (
    <section className="panel lb-card lb-slots" data-test="throwdown-card">
      <div className="panel-head"><span className="western">Thorax Throwdown</span><span className="ph-sub">Bug brawler</span></div>
      <div className="panel-body"><ThrowdownPromo bare /></div>
    </section>
  );
}
export function ThrowdownPromo({ bare = false }) {
  return (
    <div className={`slots-promo bx-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'throwdown-card'}>
      <Art />
      <div className="sp-txt">
        {!bare && <b className="western">Thorax Throwdown</b>}
        <span className="small sp-desc">{THROWDOWN_BLURB}</span>
        <button className="btn small sp-go" onClick={() => navigate('/throwdown')} data-test="throwdown-go">Play Throwdown <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
