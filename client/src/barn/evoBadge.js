// The evolved-stage badge: "★ EVOLVED · Stage II" as its own pill, never Roman numerals tacked on after a bug's name
// (a name like "Pheropsophus II" already ends in one). Plain React.createElement so the server-side tests can render it.
import React from 'react';

export const STAGE_NAMES = ['Stage I', 'Stage II', 'Stage III'];
export const stageName = (evo = 0) => STAGE_NAMES[Math.max(0, Math.min(2, evo | 0))];
/** The one of this species the miner already keeps (stalls or farm), furthest along first, from the Barn's `stable`. */
export function keptOf(stable, species) {
  return [...(stable?.bugs || []), ...(stable?.farm || []).map((bug) => ({ ...bug, farm: true }))].filter((bug) => bug.species === species && (bug.stage || 'creature') === 'creature')
    .sort((x, y) => (y.evo || 0) - (x.evo || 0) || y.level - x.level)[0] || null;
}
/** A wild bug of a species you keep says so, naming yours: "You have one: Gerald · Lv 9 · Stage II". One you do not is new. */
export const keptLine = (kept) => (kept ? `You have one: ${kept.name} · Lv ${kept.level}${kept.evo > 0 ? ` · ${stageName(kept.evo)}` : ''}${kept.farm ? ' · at the farm' : ''}` : 'New to your barn');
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
