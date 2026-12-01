// The evolved-stage badge: "★ EVOLVED · Stage II" as its own pill, never Roman numerals tacked on after a bug's name
// (a name like "Pheropsophus II" already ends in one). Plain React.createElement so the server-side tests can render it.
import React from 'react';

export const STAGE_NAMES = ['Stage I', 'Stage II', 'Stage III'];
export const stageName = (evo = 0) => STAGE_NAMES[Math.max(0, Math.min(2, evo | 0))];
/** The badge's words for an evolved bug, or '' for one that has not evolved. A botched rebuild says so. */
export function evoBadgeText(evo = 0, botched = null) {
  if (!(evo > 0)) return '';
  return `★ EVOLVED · ${stageName(evo)}${botched ? ', more or less' : ''}`;
}

export default function EvoBadge({ evo = 0, botched = null, small = false, test = 'evo-badge' }) {
  const text = evoBadgeText(evo, botched);
  if (!text) return null;
  return React.createElement('span', { className: `evo-badge${small ? ' small' : ''}${botched ? ' botched' : ''}`, 'data-test': test, title: botched ? `Evolved, more or less: ${botched}` : 'Evolved' }, text);
}
