import React, { useEffect, useRef, useState } from 'react';
import { guideInView, GuideStory } from './bugFriendship.js';
import { hasSavedYou } from './returnLine.js';
import './bugFriendship.css';

export default function BugFriendship({ sceneRef, miner, bug, blocked, still }) {
  const bubble = useRef(null), caption = useRef(null);
  const [story] = useState(() => new GuideStory(bug.name, hasSavedYou(miner, bug.id)));
  useEffect(() => {
    const el = bubble.current;
    let frame, timer;
    const hide = () => {
      story.sample(performance.now(), null);
      el.hidden = true;
    };
    if (blocked) { hide(); return; }

    // Sample a quiet tunnel occasionally. Track the guide every frame only
    // while a caption is actually visible, without re-rendering the HUD.
    function tick() {
      const sight = !document.hidden && guideInView(sceneRef.current);
      const line = story.sample(performance.now(), sight?.moment);
      if (!line) {
        el.hidden = true;
        if (story.seen.size < 2) timer = setTimeout(tick, 200);
        return;
      }
      if (el.hidden) caption.current.textContent = line;
      el.style.setProperty('--guide-x', Math.round(sight.x * window.innerWidth) + 'px');
      el.style.setProperty('--guide-y', Math.round(sight.y * window.innerHeight) + 'px');
      el.hidden = false;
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
    <div ref={bubble} hidden className="m-friend" data-test="bug-friendship" data-still={still}>
      <span ref={caption} />
      <svg aria-hidden="true" viewBox="0 0 11 10" shapeRendering="crispEdges">
        <path fill="#331d30" d="M1 0h4v1h1V0h4v1h1v5h-1v1H9v1H8v1H7v1H4V9H3V8H2V7H1V6H0V1h1z" />
        <path fill="#ff7582" d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1z" />
        <path fill="#ffefd4" d="M2 2h2v1H3v1H2z" />
      </svg>
    </div>
  );
}
