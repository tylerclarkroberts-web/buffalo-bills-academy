import React, { useEffect, useRef, useState } from 'react';
import { caseFiles, caseMissing } from '../../../server/valley/mystery.js';
import { distance } from '../../../server/valley/land.js';
import { caseShotMs } from './mystery.js';
import './Casebook.css';

export function Casebook({ s, send, onClose }) {
  const h = s.home;
  const count = h.dossier ?? 0;
  const next = caseFiles[count];
  const missing = caseMissing(h);
  return (
    <section className="ev-casebook" aria-label="Inspector’s log">
      <h3>
        Inspector’s log · {count}/{caseFiles.length}
      </h3>
      {next ? (
        <>
          <p>{missing || next.lead}</p>
          {!missing && (
            <button
              aria-pressed={!!h.followCase}
              data-act="casefile"
              onClick={() => {
                send({ act: 'casefile', follow: !h.followCase });
                onClose();
              }}
            >
              {h.followCase ? 'Stop tracking' : 'Track signal'}
            </button>
          )}
        </>
      ) : (
        <p>
          {h.inspector
            ? 'Case closed. The signed report made it home. The Inspector didn’t.'
            : 'The Inspector died by the rails. Finish his case. Bank all 33 original species at camp, then sit on the stone seat above Red Gorge.'}
        </p>
      )}
      {count > 0 && (
        <details>
          <summary>Recovered transmissions</summary>
          {caseFiles.slice(0, count).map((file) => (
            <div key={file.id}>
              <strong>{file.name}</strong>
              {file.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

// A snapshot is also our save receipt. Never replay old scenes on reconnect,
// or wait for a fight to end and unexpectedly take away the camera later.
export function useCaseFilm(s, cam, audio, danger) {
  const seen = useRef();
  const [film, setFilm] = useState(null);
  useEffect(() => {
    const previous = seen.current;
    const count = s?.home.dossier ?? 0;
    seen.current = s && !danger ? count : undefined;
    const me = s?.players.find((player) => player.id === s.me);
    if (
      !me ||
      danger ||
      s.safe ||
      s.hunt ||
      s.target ||
      s.invite ||
      me.duel ||
      !me.partner.hp ||
      me.speed > 0.6 ||
      cam.drag ||
      cam.joy.some(Boolean) ||
      document.hidden
    ) {
      cam.discovery?.skip();
      return;
    }
    if (previous !== count - 1) return;
    const file = caseFiles[previous];
    if (!file || distance(me, file) > 6) return;
    audio.cue('radio');
    const skip = () => {
      cam.discovery = null;
      setFilm(null);
    };
    const current = { index: previous, file, start: performance.now(), skip };
    cam.discovery = current;
    setFilm(current);
  }, [s, cam, audio, danger]);

  useEffect(() => {
    if (!film) return;
    const cancel = (event) => {
      // Hiding the Inspect button blurs that button, not the game.
      if (event.type === 'blur' && event.target !== window) return;
      const caption = event.target.closest?.('.ev-case-caption');
      if (event.code === 'Escape' || (caption && event.code === 'Space')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        film.skip();
      } else if (!event.repeat && !caption) film.skip();
    };
    const timeout = setTimeout(film.skip, 2 * caseShotMs);
    const events = ['keydown', 'pointerdown', 'wheel', 'blur'];
    for (const type of events) window.addEventListener(type, cancel, true);
    return () => {
      clearTimeout(timeout);
      for (const type of events) window.removeEventListener(type, cancel, true);
      if (cam.discovery === film) cam.discovery = null;
    };
  }, [film, cam]);
  return film;
}

export function CaseCaption({ film }) {
  const [line, setLine] = useState(0);
  useEffect(() => {
    if (!film) return;
    setLine(0);
    const cut = setTimeout(() => setLine(1), caseShotMs);
    return () => clearTimeout(cut);
  }, [film]);
  if (!film) return null;
  return (
    <div className="ev-case-caption">
      <div role="status">
        <strong>Tape · {film.file.name}</strong>
        <div>{film.file.lines[line]}</div>
      </div>
      <button data-act="skip-case" onClick={film.skip}>
        Skip <kbd>Esc</kbd>
      </button>
    </div>
  );
}
