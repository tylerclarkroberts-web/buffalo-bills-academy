// Bunkmanji on a Shaft 13 trip: drums on the wind, the dig at the outcrop, and the banner for what the server sends.
import React, { useEffect, useRef, useState } from 'react';
import { refreshSession } from '../api.js';
import { CurseFx, DigControl, Unearthed } from '../bunkmanji/CurseFx.jsx';
import { HAZARD_CUES } from '../bunkmanji/sounds.js';
import { bunkmanjiDrumGain, bunkmanjiSpot13 } from '../../../server/engine/bunkmanji.js';
import '../bunkmanji/curse.css';

const spot = bunkmanjiSpot13();

export default function BunkmanjiValley({ s, me, pet, send, audio, yaw, menu, still }) {
  const b = s?.bunkmanji;
  const dx = me ? spot.x - me.x : 0, dz = me ? spot.z - me.z : 0, dist = Math.hypot(dx, dz);
  const gain = b && me && !b.found ? bunkmanjiDrumGain(dist - spot.r) : 0;
  const live = useRef({});
  live.current = { gain, side: dist ? (dx * Math.cos(yaw.current) + dz * Math.sin(yaw.current)) / dist : 0, menu, send };
  const [unearthed, setUnearthed] = useState(false);
  const [digging, setDigging] = useState(false);
  const found = useRef(null);
  const event = b?.event;

  useEffect(() => {
    let beat = 0;
    const id = setInterval(() => {
      const v = live.current;
      audio.bunkmanjiDrums?.(v.gain, v.side);
      if (v.menu && beat++ % 5 === 0) v.send({ act: 'bunkmanjiHold' });
    }, 200);
    return () => { clearInterval(id); audio.bunkmanjiDrums?.(0, 0); };
  }, []);
  useEffect(() => {
    if (!b) return undefined;
    const before = found.current;
    found.current = b.found;
    if (before !== false || !b.found) return undefined;
    audio.bunkmanjiCue?.('burst'); setDigging(false); setUnearthed(true); refreshSession().catch(() => {});
    const t = setTimeout(() => setUnearthed(false), 5000);
    return () => clearTimeout(t);
  }, [b?.found]);
  useEffect(() => { if (event) audio.bunkmanjiCue?.(HAZARD_CUES[event.kind]); }, [event?.id]);
  useEffect(() => {
    if (!event?.result) return;
    if (event.result.rescued) audio.bunkmanjiCue?.('rescue');
    if (event.kind === 'crazy_hunter') audio.bunkmanjiCue?.('blunderbuss');
    audio.bunkmanjiCue?.('hurt');
  }, [event?.result ? event.id : null]);

  if (!b || !me) return null;
  const atRock = !b.found && !s.safe && !menu && !me.duel && me.hp > 0 && Math.hypot(me.x - spot.face.x, me.z - spot.face.z) <= 3.4;
  return (
    <>
      {gain > 0.12 && <div className="bk-drumring" data-test="bunkmanji-drums" style={{ '--gain': gain }} aria-hidden="true" />}
      {atRock && <DigControl busy={digging} onPick={() => audio.bunkmanjiCue?.('dig')} onDone={() => { setDigging(true); send({ act: 'bunkmanjiDig' }); setTimeout(() => setDigging(false), 2500); }} />}
      <CurseFx haunt={event ? { id: event.id, kind: event.kind, result: event.result, bug: pet?.name } : null} still={still} />
      <Unearthed show={unearthed} />
    </>
  );
}
