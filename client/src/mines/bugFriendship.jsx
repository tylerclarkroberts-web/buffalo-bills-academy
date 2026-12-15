import React, { useEffect, useRef, useState } from 'react';
import { guideInView, GuideStory } from './bugFriendship.js';
import { hasSavedYou } from './returnLine.js';
import './bugFriendship.css';

function PixelHearts() {
  return (
    <svg aria-hidden="true" viewBox="0 0 33 12" shapeRendering="crispEdges">
      <g className="m-spark-left">
        <path fill="#331d30" d="M0 1h9v5H7v2H5v1H4V8H2V6H0z" />
        <path fill="#ffa178" d="M1 2h2v1h3V2h2v3H6v2H5v1H4V7H3V5H1z" />
        <path fill="#fff1cf" d="M2 3h1v1H2z" />
      </g>
      <g className="m-spark-right">
        <path fill="#331d30" d="M25 0h8v5h-2v2h-4V5h-2z" />
        <path fill="#ff95ad" d="M26 1h2v1h2V1h2v3h-2v2h-2V4h-2z" />
      </g>
      <g transform="translate(11 2)">
        <path fill="#331d30" d="M1 0h4v1h1V0h4v1h1v5h-1v1H9v1H8v1H7v1H4V9H3V8H2V7H1V6H0V1h1z" />
        <path fill="#ff7582" d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1z" />
        <path fill="#ffefd4" d="M2 2h2v1H3v1H2z" />
      </g>
    </svg>
  );
}

export default function BugFriendship({ sceneRef, miner, bug, blocked, still, trip }) {
  const bubble = useRef(null), caption = useRef(null), greeting = useRef(null);
  const [story] = useState(() => new GuideStory(bug.name, hasSavedYou(miner, bug.id), Math.random, trip));
  useEffect(() => {
    const note = bubble.current, hearts = greeting.current;
    let frame, timer;
    const hide = () => {
      story.sample(performance.now(), null);
      note.hidden = hearts.hidden = true;
    };
    if (blocked) { hide(); return; }

    // Sample a quiet tunnel occasionally. Track the guide every frame only
    // during a reaction, without re-rendering the HUD.
    function tick() {
      const sight = !document.hidden && guideInView(sceneRef.current);
      const line = story.sample(performance.now(), sight?.moment, sight?.distance);
      if (line && note.hidden) caption.current.textContent = line;
      note.hidden = !line;
      hearts.hidden = !story.heart;
      if (!line && !story.heart) {
        timer = setTimeout(tick, 200);
        return;
      }
      const el = line ? note : hearts;
      if (!line) hearts.dataset.emote = story.heart;
      el.style.setProperty('--guide-x', Math.round(sight.x * window.innerWidth) + 'px');
      el.style.setProperty('--guide-y', Math.round(sight.y * window.innerHeight) + 'px');
      frame = requestAnimationFrame(tick);
    }
    tick();
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [story, blocked, sceneRef]);

  return (
    <>
      <div ref={bubble} hidden className="m-friend" data-test="bug-friendship" data-still={still}>
        <span ref={caption} />
        <PixelHearts />
      </div>
      <div ref={greeting} hidden className="m-friend-hearts" data-test="bug-hearts" data-still={still} aria-hidden="true">
        <PixelHearts />
      </div>
    </>
  );
}
