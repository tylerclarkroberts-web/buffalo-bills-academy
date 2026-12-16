import React, { useEffect, useMemo, useRef } from 'react';
import { guideInView, GuideStory } from './bugFriendship.js';
import { hasSavedYou } from './returnLine.js';
import './bugFriendship.css';
import PixelHearts from '../PixelHearts.jsx';

export default function BugFriendship({ sceneRef, miner, bug, blocked, still, trip }) {
  const bubble = useRef(null), caption = useRef(null), greeting = useRef(null);
  const story = useMemo(() => new GuideStory(bug.name, hasSavedYou(miner, bug.id), Math.random, trip, bug.remembersShaft),
    [miner, bug.id, bug.name, bug.remembersShaft, trip]);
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
      if (line && note.hidden) {
        caption.current.textContent = line;
        note.dataset.wary = String(story.wary);
      }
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
