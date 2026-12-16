import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PixelHearts from '../PixelHearts.jsx';
import './barnThought.css';

// Let the player read a gesture. The bug never speaks a line of dialogue.
const thoughts = {
  feed: [
    'saved you the biggest crumb.',
    'likes it when you stay for dinner.',
    'wants you to have the good half.',
    'recognizes your footsteps at supper.',
    'is full but hopes you’ll stay.',
    'puts a tiny foot on your thumb.',
    'is happy you remembered the crunchy bits.',
    'would share the very last bite with you.',
  ],
  play: [
    'thinks you’re the best part of the day.',
    'would pick you first every time.',
    'hopes you have time for one more round.',
    'brings the twig right back to your hand.',
    'likes being on your team.',
    'let you win that one.',
    'could play with you until dark.',
    'is glad you came back.',
  ],
};

const fond = {
  feed: ['pulls your hand closer so you can share.', 'saved you a seat in the food dish.', 'hugs your thumb with six sticky feet.'],
  play: ['drops the twig and jumps into your hand.', 'does a little dance when you reach for the twig.', 'won’t let go of your finger just yet.'],
};

export function careThought(bug, action, previous) {
  if (bug.species === 'steeze') return action === 'play'
    ? 'has decided you’re all right.' : 'likes the voices you do.';
  const pool = bug.shaftMood === 'warm' && Math.random() < .65 ? fond : thoughts;
  const choices = pool[action].filter(line => line !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

export default function BarnThought({ thought, reduced, message }) {
  const [waiting, setWaiting] = useState(thought.delay > 0);
  const anchor = useRef(null);
  const [placement, setPlacement] = useState(null);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), thought.delay);
    return () => clearTimeout(timer);
  }, [waiting, thought.delay]);

  // A landscape phone can scroll the entire bug off screen. In that
  // case the thought replaces the ordinary status line, away from buttons.
  useLayoutEffect(() => {
    if (waiting) return;
    const pane = anchor.current.closest('.barn-wrap')?.querySelector('.bs');
    const stage = pane?.querySelector('.bs-stage');
    if (!stage) return;
    function place() {
      const box = stage.getBoundingClientRect(), clip = pane.getBoundingClientRect();
      const top = Math.max(0, clip.top, box.top);
      const height = Math.min(window.innerHeight, clip.bottom, box.bottom) - top;
      const compact = height < 154;
      const y = Math.ceil(Math.max(compact ? 4 : 36, top - box.top + 5));
      setPlacement(old => height < 84 ? null :
        old?.y === y && old.compact === compact ? old : { stage, compact, y });
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [waiting]);
  if (waiting) return message;
  const reaction = <span className="barn-thought" data-test="barn-thought" data-action={thought.action}
    data-still={reduced} data-compact={placement?.compact} style={placement && { top:placement.y }}
    role={placement ? 'status' : undefined}>
    <span className="barn-thought-text">{thought.name} {thought.line}</span>
    <span data-test="barn-hearts" aria-hidden="true"><PixelHearts /></span>
  </span>;
  return <><span ref={anchor} hidden />{placement
    ? <>{message}{createPortal(reaction, placement.stage)}</> : reaction}</>;
}
