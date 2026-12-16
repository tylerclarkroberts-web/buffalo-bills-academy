import { Keepsake, ShiftGift } from '../barn/GuideKeepsakes.jsx';
import React, { useEffect, useRef } from 'react';
import { BY_ID } from '../../../server/engine/creatures.js';
import { drawBug, spriteCanvas } from '../barn/sprite.js';
import { reducedMotion } from '../themes/store.js';
import { preferences } from '../valley/preferences.js';
import { shiftMemory } from './returnLine.js';
import { shaftSound } from './shaftSound.js';
import './guideGift.css';

// These are short lines over the mine receipt and at the Bug Center.
// Never start the mine soundtrack or create an audio context to play one.
export function useMineVoice(ctx, voice) {
  useEffect(() => {
    if (!voice || !ctx) return;
    const volume = ctx.createGain();
    const mix = () => { volume.gain.value = document.hidden ? 0 : preferences().effects / 100; };
    mix();
    volume.connect(ctx.destination);
    const track = shaftSound(ctx, volume, volume);
    document.addEventListener('visibilitychange', mix);
    track.speech(voice);
    return () => {
      document.removeEventListener('visibilitychange', mix);
      track.dispose();
      volume.disconnect();
    };
  }, [ctx, voice]);
}

export function GuidePortrait({ bug: { species, style }, bandaged = false }) {
  const sprite = useRef(null);
  useEffect(() => {
    const c = sprite.current, kind = BY_ID[species];
    if (!c || !kind) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    if (bandaged) {
      // The dressing replaces the equipment overlay for this shot only.
      const look = { ...style, gear: { shape: 'bandage' } };
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spriteCanvas(kind, look, undefined, 2), 32, 32, 128, 128);
    } else drawBug(ctx, kind, { w: c.width, h: c.height, still: true, style });
  }, [species, style, bandaged]);
  return <canvas ref={sprite} width="192" height="192" aria-hidden="true" />;
}

// The vial is already on the payslip. No extra tap, claim or timer.
export default function GuideGift({ trip, ctx }) {
  const { name, trips, goal, gift, stoppedTwin } = trip;
  const memory = shiftMemory[trips];
  useMineVoice(ctx, memory?.voice);
  return <div className="m-guide-trip" data-test="guide-trip">
    <div aria-hidden="true" className="guide-delivery" data-still={reducedMotion() || preferences().still}>
      <GuidePortrait bug={trip} bandaged={trips === 3} />
      <Keepsake trips={trips} />
    </div>
    <strong>{name} · {trips}/{goal} full buckets together</strong>
    <ShiftGift trips={trips} />
    {memory && <span className="guide-memory">Foreman · “{memory.text}”</span>}
    {gift && <>
      {stoppedTwin && <span>{name} chased the other faun away from your pay.</span>}
      <span data-test="guide-gift">+{gift.acid} acid from {name} · +${gift.amount} in your pay</span>
    </>}
  </div>;
}
