import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { reducedMotion } from '../themes/store.js';
import { preferences } from '../valley/preferences.js';
import ForemanPortrait from './ForemanPortrait.jsx';
import { foremanStoryAudio } from './foremanAudio.js';
import './foremanStory.css';

export default function ForemanStory({ pages, note, sound, toggleSound, ctx, accept = 'Go on', decline = 'Go back', onAccept, onDecline, together }) {
  const [index, setIndex] = useState(0);
  const [armed, setArmed] = useState(false);
  const [still] = useState(() => reducedMotion() || preferences().still);
  const dialog = useRef(), audio = useRef(), line = useRef();
  const question = index === pages.length - 1;
  const farewell = decline == null; // A reply after leaving the pyramid, with no further decision.
  const { text, reply, partner, voice, mood = 'quiet' } = pages[index];
  const dismiss = farewell ? onDecline ?? onAccept : onDecline;

  useLayoutEffect(() => {
    dialog.current.showModal();
    const element = dialog.current;
    return () => element.close();
  }, []);
  useEffect(() => {
    if (!sound) return;
    try { audio.current = foremanStoryAudio(ctx, preferences()); } catch { /* Silent captions are enough. */ }
    return () => { audio.current?.dispose(); audio.current = null; };
  }, [sound, ctx]);
  // The ride ends once, even if the miner toggles sound during the reply.
  useEffect(() => {
    if (together != null && !document.hidden) audio.current?.arrive(together);
  }, []);
  useEffect(() => { audio.current?.speak(mood, voice); }, [index, mood, voice, sound, ctx]);
  useLayoutEffect(() => {
    line.current.scrollTop = 0;
    dialog.current.focus({ preventScroll: true });
    if (!question) return;
    // Advancing the last line or skipping into it must never answer it.
    const delay = setTimeout(() => setArmed(true), 650);
    return () => clearTimeout(delay);
  }, [index]);

  function key(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const advance = event.key === 'Enter' || event.key === ' ';
    if (event.repeat && (advance || event.key === 'ArrowRight')) { event.preventDefault(); return; }
    if (!question && (event.key === 'ArrowRight' || (advance && event.target === dialog.current))) {
      event.preventDefault();
      setIndex(index + 1);
    }
  }

  return createPortal(<dialog ref={dialog} className="foreman-story" data-test="foreman-story" data-mood={mood}
    aria-labelledby="fs-speaker" aria-describedby="fs-line" onKeyDown={key}
    onCancel={e => { e.preventDefault(); dismiss?.(); }}>
    <div className="fs-scene" data-still={still} data-farewell={farewell}>
      <ForemanPortrait mood={mood} saucer={farewell || mood === 'grieving'} />
    </div>
    <div className="fs-bar">
      <button type="button" aria-pressed={sound} onClick={toggleSound}>♪ Sound {sound ? 'on' : 'off'}</button>
      {!question && <button type="button" data-test="story-skip" onClick={() => setIndex(pages.length - 1)}>{farewell ? 'Skip to end' : 'Skip to choice'}</button>}
    </div>
    <section className="fs-script">
      <div className="fs-label"><span id="fs-speaker">The Foreman</span>
        {pages.length > 1 && <span>{index + 1} / {pages.length}</span>}
      </div>
      <p id="fs-line" ref={line} aria-live="polite" aria-atomic="true">{text}
        {question && note && <span className="fs-bond">{note}</span>}
        {partner && <span className="fs-bond" data-test="lifetime-partner">{partner} · Lifetime Partner<br />+20% damage. Set as your Barn partner for +20% acid pay and a 1 in 5 chance to stop a theft.</span>}
      </p>
      <div className="fs-actions">
        {question ? <>
          {!farewell && <button type="button" data-test="story-decline" onClick={onDecline}>{decline}</button>}
          <button type="button" data-test="story-accept" disabled={!armed} onClick={onAccept}>{accept}</button>
        </> : <button type="button" data-test="story-next" onClick={() => setIndex(index + 1)}>{reply || 'Continue'} <span aria-hidden="true">›</span></button>}
      </div>
    </section>
  </dialog>, document.body);
}
