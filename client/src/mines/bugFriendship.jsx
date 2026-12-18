import React, { useEffect, useMemo, useRef } from 'react';
import { guideInView, GuideStory, quietGuide } from './bugFriendship.js';
import { hasSavedYou } from './returnLine.js';
import './bugFriendship.css';
import PixelHearts from '../PixelHearts.jsx';

export default function BugFriendship({ sceneRef, miner, bug, blocked, still, trip }) {
  const thought = useRef(null), caption = useRef(null), greeting = useRef(null);
  const story = useMemo(() => new GuideStory(bug.name, hasSavedYou(miner, bug.id), Math.random, trip, bug.shaftMood),
    [miner, bug.id, bug.name, bug.shaftMood, trip]);
  useEffect(() => {
    const note = thought.current, hearts = greeting.current;
    let frame, timer;
    const hide = () => {
      story.sample(performance.now(), null);
      note.hidden = hearts.hidden = true;
    };
    if (blocked) { hide(); return; }

    // Only the little reunion hearts follow the guide. Once a thought is
    // on screen, the player can look around while reading it.
    function tick() {
      if (document.hidden) return; // a hidden tab shows nothing: no timer until it comes back
      const now = performance.now();
      const scene = sceneRef.current;
      if (story.line && now < story.until && quietGuide(scene)) {
        timer = setTimeout(tick, 100);
        return;
      }
      const sight = guideInView(scene);
      const line = story.sample(now, sight?.moment, sight?.distance);
      if (line) {
        caption.current.textContent = line;
        note.dataset.wary = String(story.mood === 'cold');
      }
      note.hidden = !line;
      hearts.hidden = !story.heart;
      if (!story.heart) {
        timer = setTimeout(tick, 200);
        return;
      }
      hearts.dataset.emote = story.heart;
      hearts.style.setProperty('--guide-x', Math.round(sight.x * window.innerWidth) + 'px');
      hearts.style.setProperty('--guide-y', Math.round(sight.y * window.innerHeight) + 'px');
      frame = requestAnimationFrame(tick);
    }
    const onVisibility = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      if (document.hidden) { hide(); return; }
      tick();
    };
    tick();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [story, blocked, sceneRef]);

  return (
    <>
      <div ref={thought} hidden className="m-friend" data-test="bug-friendship" role="status">
        <span ref={caption} />
        <PixelHearts />
      </div>
      <div ref={greeting} hidden className="m-friend-hearts" data-test="bug-hearts" data-still={still} aria-hidden="true">
        <PixelHearts />
      </div>
    </>
  );
}
