import React, { useSyncExternalStore } from 'react';
import { distance } from '../../../server/valley/land.js';
import { dinosaurs } from '../../../server/valley/dinosaurField.js';
import { Warning, dinosaurAction } from './DinoLog.jsx';
import './touchThreat.css';

const QUERY = '(pointer: coarse)';
function subscribe(notify) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}
export function useCoarsePointer() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

export default function TouchThreat({ animal, me, look, bearing, legendary, still }) {
  const action = dinosaurAction(animal);
  const warning = animal.targeting ? Warning({ animal, me }) : null;
  const attack = ['bite', 'spit', 'charge', 'sweep', 'chase'].includes(animal.mode) && animal.targeting;
  const exposed = warning?.startsWith('Exposed') || warning?.startsWith('Too close');
  const level = attack
    ? 'danger'
    : animal.targeting && (animal.mode !== 'search' || exposed)
      ? 'alert'
      : 'calm';

  let detail = action === 'Distracted' || action === 'Waiting below' || action === 'Feeding' ? action : (action ? action.toLowerCase() : '');
  const concise = {
    'Run to camp or sneak behind cover!': 'run or take cover!',
    'Exposed · Find long grass or gold ferns': 'exposed · find cover',
    'Hidden · Move away from where it saw you': 'hidden · move away',
    'Bite · Dodge out of the circle!': 'Bite · Dodge!',
  };
  if (warning === 'Searching · Stay out of sight') detail = 'searching';
  else if (warning) {
    const text = concise[warning] || warning;
    if (animal.mode === 'treeWait') detail = 'Waiting below (' + Math.max(1, Math.ceil(animal.left || 8)) + 's)';
    else if (['bite', 'spit', 'charge', 'sweep'].includes(animal.mode)) detail = text;
    else if (animal.mode === 'search') detail = 'searching · ' + text.charAt(0).toLowerCase() + text.slice(1);
    else detail = (action ? action.toLowerCase() + ' · ' : '') + text.charAt(0).toLowerCase() + text.slice(1);
  } else if (action === 'Predator') {
    detail = 'predator · stay quiet';
  }

  const name = animal.pack ? 'Velociraptor ×3' : dinosaurs[animal.species].name;
  const legendaryText = legendary
    ? (legendary.rarest ? 'Apex legendary · ' : 'Legendary · ') +
      legendary.name + ' · Lv ' + legendary.level + ' · ' + legendary.regionName
    : '';

  // Put the distance before longer warnings so the most immediate information stays together.
  const [state, ...rest] = detail.split(' · ');
  const summary =
    name +
    ' · ' +
    state +
    ' · ' +
    Math.ceil(distance(me, animal)) +
    ' m ' +
    bearing +
    (rest.length ? ' · ' + rest.join(' · ') : '');

  return (
    <button
      type="button"
      className="ev-threat-line"
      data-act="look"
      data-level={level}
      title={legendaryText ? legendaryText + ' — ' + summary : summary}
      aria-label={(legendaryText ? legendaryText + '. ' : '') + summary + '. Look'}
      onClick={look}
    >
      <span
        key={animal.id + ':' + animal.mode + ':' + level}
        className={'ev-threat-content' + (level !== 'calm' && !still ? ' ev-threat-pulse' : '')}
      >
        {legendary && (
          <span className={'ev-threat-legendary' + (legendary.rarest ? ' ev-threat-rarest' : '')}>
            <span className="ev-threat-star" aria-hidden="true">{legendary.rarest ? '✦ Apex' : '✦'}</span>{' '}
            {legendary.name} Lv {legendary.level} · {legendary.regionName}
          </span>
        )}
        <span className="ev-threat-animal">
          <strong>{name}</strong>
          {' · '}
          {state}
          {' · '}
          {Math.ceil(distance(me, animal))} m {bearing}
          {rest.length ? ' · ' + rest.join(' · ') : ''}
        </span>
        <span className="ev-threat-look">Look</span>
      </span>
    </button>
  );
}
