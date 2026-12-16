import { ShiftGift } from '../barn/GuideKeepsakes.jsx';
import React, { useEffect, useRef } from 'react';
import { BY_ID } from '../../../server/engine/creatures.js';
import { drawBug } from '../barn/sprite.js';
import { reducedMotion } from '../themes/store.js';
import { preferences } from '../valley/preferences.js';
import './guideGift.css';

export function GuidePortrait({ bug: { species, style } }) {
  const sprite = useRef(null);
  useEffect(() => {
    const c = sprite.current, kind = BY_ID[species];
    if (!c || !kind) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    drawBug(ctx, kind, { w: c.width, h: c.height, still: true, style });
  }, [species, style]);
  return <canvas ref={sprite} width="192" height="192" aria-hidden="true" />;
}

// The vial is already on the payslip. No extra tap, claim or timer.
export default function GuideGift({ trip }) {
  const { name, trips, goal, gift, stoppedTwin } = trip;
  const moment = stoppedTwin ? 'The other faun went for your pay. ' + name + ' chased him back down the stairs.'
    : trips === 2 ? 'There’s another vial tucked in the pick handle.'
    : trips === goal ? 'After the pit, two more taps on your boot. ' + name + ' saved you one last vial.' : '';
  return <div className="m-guide-trip" data-test="guide-trip">
    {gift && <div aria-hidden="true" className="guide-delivery" data-still={reducedMotion() || preferences().still}>
      <GuidePortrait bug={trip} />
      <svg viewBox="0 0 12 18" shapeRendering="crispEdges">
        <path fill="#ce9852" d="M4 0h4v3H4z" />
        <path fill="#d5ffc6" d="M3 2h6v2H8v3h2v2h1v7h-1v1H2v-1H1V9h1V7h2V4H3z" />
        <path fill="#17482c" d="M5 4h2v4h2v1h1v6H9v1H3v-1H2V9h1V8h2z" />
        <path fill="#9cf228" d="M2 11h4v-1h4v5H9v1H3v-1H2z" />
        <path fill="#fffcd5" d="M3 10h1v3H3zm1-2h1v1H4zm3 5h1v1H7z" />
      </svg>
    </div>}
    <strong>{name} · {trips}/{goal} paid trips together</strong>
    <ShiftGift trips={trips} />
    {gift && <>
      {moment && <span>{moment}</span>}
      <span data-test="guide-gift">+{gift.acid} acid from {name} · +${gift.amount} in your pay</span>
    </>}
  </div>;
}
