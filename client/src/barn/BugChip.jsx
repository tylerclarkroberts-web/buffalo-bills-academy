// The parts every bug chip in the Barn is made of: the bug's own name first, what it really is under it, then the facts
// (level, type, gym, health). A chip keeps its own button and thumbnail; these keep a bug reading the same wherever
// you pick it. The words themselves come from bugChip.js.
import React from 'react';
import { typeOf } from '../../../server/engine/bug-types.js';
import { TypeChip } from './BugCard.jsx';
import { shownNameOf, realNameOf, gymTextOf, hpTextOf } from './bugChip.js';
import './bugchip.css';

/** The bug's own name, the loudest thing on the chip. `children`: the marks that go with it (partner star, shiny). */
export function BugName({ bug, children = null }) {
  return <b className="bug-name">{children}{shownNameOf(bug)}</b>;
}

/** What the species is really called, unless the name above already says it. */
export function RealName({ bug }) {
  const real = realNameOf(bug);
  return real ? <span className="bug-real">{real}</span> : null;
}

/** Trained today or free to train; nothing for a bug the server sent no gym for (somebody else's, a wild one). */
export function GymMark({ bug }) {
  const text = gymTextOf(bug);
  if (!text) return null;
  const done = (bug.gym.readyIn || 0) > 0;
  return <small className={`bug-gym${done ? ' done' : ''}`} data-test="bug-gym" title={done ? 'Trained today' : 'Free to train'}>{text}</small>;
}

/**
 * Level, type, gym and health on one wrapping line. `hp`: false when the chip draws its own health (the stall pill's
 * bar), or a number to show that much instead of the bug's own. `children`: one more fact that belongs to this chip only.
 */
export function BugFacts({ bug, hp = true, children = null }) {
  const type = typeOf(bug.species);
  const health = hp === false ? '' : hpTextOf(bug, hp === true ? undefined : hp);
  return <span className="bug-facts" data-test="bug-facts">
    <small className="num">Lv {bug.level}</small>
    {type && <TypeChip type={type} small />}
    <GymMark bug={bug} />
    {health && <small className="num bug-hp" data-test="bug-hp">{health}</small>}
    {children}
  </span>;
}
