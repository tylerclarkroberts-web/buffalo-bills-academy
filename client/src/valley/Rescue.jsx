import React, { useEffect, useRef } from 'react';
import { reducedMotion } from '../themes/store.js';
import { preferences } from './preferences.js';
import './rescue.css';

const captions = {
  bunkmanji: 'THE BOARD GAME TOOK YOU',
  allosaurus: 'Run down by Allosaurus',
  dilophosaurus: 'Dissolved by Dilophosaurus',
  herd: 'Flattened by the herd',
  rex: 'Caught in the jaws of a T. rex',
  raptor: 'Overrun by Velociraptors',
  spino: 'Taken by Spinosaurus',
  shark: 'Dragged under by a shark',
  lava: 'Caught in the lava',
  venom: 'Overcome by venom',
  bug: 'Taken down by a wild bug',
  fall: 'Down in the valley',
};

// A pending receipt can outlive its WebGL scene (disconnect, reload, GPU
// loss). The lamp stands in for the rescue when the scene is gone.
export function Rescue({ cause, onDone, live = false, still = reducedMotion() || preferences().still, children }) {
  const done = useRef();
  done.current = onDone;
  const seconds = still ? 1.15 : !live ? 1.75 : { rex: 3.8, allosaurus: 3.8, spino: 3.3, raptor: 2.9 }[cause] || 2.35;
  const finished = useRef(false);
  function finish() {
    if (finished.current) return;
    finished.current = true;
    done.current();
  }
  useEffect(() => {
    const escape = (e) => {
      if (e.code !== 'Escape' || e.repeat) return;
      e.preventDefault();
      finish();
    };
    const timer = setTimeout(finish, seconds * 1000);
    window.addEventListener('keydown', escape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', escape);
    };
  }, [seconds]);
  return (
    <div
      className="ev-rescue"
      data-test="valley-death"
      data-cause={cause || 'fall'}
      data-live={live && !still}
      data-still={still}
      style={{ '--end': seconds + 's' }}
    >
      {(!live || still) && (
        <svg viewBox="0 0 100 70" width="98" aria-hidden="true">
          <path fill="#b97229" d="M12 54V40a36 36 0 0 1 72 0v14H12" />
          <path fill="#efad40" d="M20 45Q20 8 47 8V45M2 50H97V59H2" />
          <path fill="#383739" d="M12 31H84V42H12" />
          <circle cx="70" cy="35" r="16" fill="#1b2425" stroke="#827963" strokeWidth="4" />
          <circle className="ev-lamp" cx="70" cy="35" r="10" fill="#ffedaf" />
        </svg>
      )}
      <strong role="status">{captions[cause] || captions.fall}</strong>
      <div className="ev-rescue-tools">
        {children}
        <button data-test="death-skip" onClick={finish}>
          <kbd>Esc</kbd> Skip
        </button>
      </div>
    </div>
  );
}
