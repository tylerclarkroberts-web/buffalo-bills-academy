import React, { useEffect, useRef, useState } from 'react';

export default function DuelPicker({ match, party, available, maxSize, busy, error, onSubmit, onClose, onDecline }) {
  const dialog = useRef(null);
  const [size, setSize] = useState(match.size || 1);
  const [picks, setPicks] = useState([]);
  const selected = picks.filter((id) => party.some((bug) => bug.id === id));
  const blocked = !available || party.length < size || (!match.incoming && maxSize < size);

  useEffect(() => {
    dialog.current?.querySelector('input, button')?.focus({ preventScroll: true });
  }, []);

  const close = () => { onClose(); };

  return (
    <div className="m-modal-backdrop" onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <dialog ref={dialog} open className="m-duel" data-test="mine-duel-picker" aria-modal="true" aria-labelledby="mine-duel-title">
      <form onSubmit={(e) => { e.preventDefault(); if (!busy && !blocked && selected.length === size) onSubmit(selected); }}>
        <h2 id="mine-duel-title">{match.incoming ? `${match.name} wants a ${size}v${size}` : `Challenge ${match.name}`}</h2>
        {!match.incoming && available && <fieldset className="m-duel-sizes" disabled={busy}>
          <legend>Team size</legend>
          {[1, 2, 3].map((n) => <label key={n}>
            <input type="radio" name="mine-duel-size" value={n} checked={size === n} disabled={maxSize < n}
              onChange={() => { setSize(n); setPicks(selected.slice(0, n)); }} /> {n}v{n}
          </label>)}
        </fieldset>}
        {available && <fieldset className="m-duel-party" disabled={busy || blocked}>
          <legend>Pick from your mine party · {selected.length}/{size}</legend>
          {party.map((bug) => {
            const slot = selected.indexOf(bug.id);
            return <button key={bug.id} type="button" className={`m-dance${slot >= 0 ? ' on' : ''}`} aria-pressed={slot >= 0}
              data-test="mine-duel-bug" data-bug={bug.id} disabled={slot < 0 && selected.length >= size}
              onClick={() => setPicks(slot < 0 ? [...selected, bug.id] : selected.filter((id) => id !== bug.id))}>
              <span aria-hidden="true">{slot === 0 ? '★' : slot > 0 ? slot + 1 : '＋'}</span>
              <span>{bug.name} · Lv {bug.level}{slot === 0 ? ' · LEAD' : ''}</span>
            </button>;
          })}
        </fieldset>}
        {(error || blocked) && <p role="alert" className="m-duel-error">{error || (!available
          ? 'The challenge is no longer available.'
          : 'Too few bugs are ready for that team size.')}</p>}
        <div className="m-duel-footer">
          <button type="button" className="m-link" onClick={close} disabled={busy}>CLOSE</button>
          {match.incoming && available && <button type="button" className="m-link" onClick={onDecline} disabled={busy}>DECLINE</button>}
          {available && <button className="m-btn" data-test="mine-duel-submit" disabled={busy || blocked || selected.length !== size}>
            {busy ? 'SENDING…' : match.incoming ? 'ACCEPT' : 'SEND CHALLENGE'}
          </button>}
        </div>
      </form>
      </dialog>
    </div>
  );
}
