import React from 'react';
import { useCoarsePointer } from './TouchThreat.jsx';
import './goats.css';

// Goat take-down + Goat Meat throw buttons. Render inside .ev-actions beside the rock controls.
// Touch drag-to-aim is gated strictly on (pointer: coarse), matching the rock button.
export function GoatActions({ s, me, burned, fighting, onTakeGoat, onThrowMeat, yawRef }) {
  const gm = s?.goatMeat;
  const dragRef = React.useRef(null);
  const [aim, setAim] = React.useState(null);
  const coarsePointer = useCoarsePointer();
  if (!gm || burned || s?.safe || me?.swimming || me?.diving || me?.duel || s?.hunt || s?.clearing || fighting) return null;
  if (s?.tree?.state === 'climbing') return null;

  const showTake = !!gm.goat && gm.count < gm.max && !s?.tree?.state;
  const showThrow = gm.count > 0;

  const coarse = () => window.matchMedia?.('(pointer: coarse)').matches;

  const start = (e) => {
    if (!coarse()) return;
    if (gm.count <= 0 || gm.cooldown > 0 || e.pointerType !== 'touch') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false };
  };
  const move = (e) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x0;
    d.dy = e.clientY - d.y0;
    const len = Math.hypot(d.dx, d.dy);
    if (len > 14) {
      d.moved = true;
      setAim(Math.round(Math.max(6, Math.min(28, 8 + len * 0.16))));
    }
  };
  const end = (e) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    setAim(null);
    if (d.moved && me) {
      const len = Math.hypot(d.dx, d.dy);
      const dist = Math.max(6, Math.min(28, 8 + len * 0.16));
      const worldYaw = (yawRef?.current ?? me.yaw ?? 0) + Math.atan2(d.dx, -d.dy);
      onThrowMeat({ x: me.x + Math.sin(worldYaw) * dist, z: me.z - Math.cos(worldYaw) * dist });
    } else onThrowMeat();
  };

  return (
    <>
      {showTake && (
        <button
          type="button"
          className="s13-goat-btn"
          data-act="takeGoat"
          onClick={onTakeGoat}
          title="Take this goat down gently · it leaves Goat Meat"
        >
          <span aria-hidden="true">🐐</span> Take goat
        </button>
      )}
      {showThrow && !coarsePointer && (
        <span className="s13-meat-count" data-meat-count={gm.count} title="Goat Meat · press G to throw it and lure predators away">
          <kbd>G</kbd> Meat {gm.count}/{gm.max}
        </span>
      )}
      {showThrow && coarsePointer && (
        <button
          type="button"
          className="s13-meat-btn"
          data-act="throwMeat"
          disabled={gm.cooldown > 0}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={() => {
            dragRef.current = null;
            setAim(null);
          }}
          onClick={(e) => {
            if (e.detail === 0 || !coarse()) onThrowMeat();
          }}
          title="Throw Goat Meat to lure predators away (G · aim toward cursor on desktop, tap or drag on phone)"
          aria-label={'Throw Goat Meat, ' + gm.count + ' of ' + gm.max + ' remaining'}
        >
          <kbd>G</kbd>
          <span className="s13-meat-label">{aim ? 'Aim ' + aim + 'm' : 'Meat'}</span>
          <span className="s13-meat-chip" aria-hidden="true">
            {gm.count}/{gm.max}
          </span>
        </button>
      )}
    </>
  );
}
