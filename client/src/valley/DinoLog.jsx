import React from 'react';
import { distance, regions } from '../../../server/valley/land.js';
import { crossings, dinosaurs, predator, nearbyHide, hides } from '../../../server/valley/dinosaurField.js';

export function escapePoint(me) {
  let best,
    gap = 38;
  for (const h of hides) {
    const d = distance(me, h);
    if (d < gap) {
      best = h;
      gap = d;
    }
  }
  if (best) return { ...best, label: 'Gold ferns' };
}

export function Warning({ animal, me }) {
  if (!animal) return null;
  if (animal.mode === 'bite') return 'Bite · Dodge out of the circle!';
  if (animal.mode === 'search') {
    if (animal.quiet) return 'Hidden · Stay still for ' + Math.ceil(animal.left) + 's';
    if (me.swimming) return 'It stopped at the bank. Watch for sharks.';
    return 'Searching · Sneak and hold still';
  }
  if (nearbyHide(me)) return 'In the ferns · Sneak now!';
  if (me.sneaking) return 'Still visible · Break sight behind a tree or rock';
  return 'Run to camp or sneak behind cover!';
}

export function Giant({ animal, me, look, bearing }) {
  const { species, targeting, mode } = animal;
  const action = targeting
    ? { alert: 'Spotted', chase: 'Pursuing', bite: 'Biting', search: 'Searching' }[mode]
    : species === predator
      ? mode === 'leave'
        ? 'Leaving'
        : 'Predator'
      : mode === 'graze'
        ? 'Grazing'
        : 'Herbivore';
  return (
    <button className="ev-target ev-giant" data-act="look" data-danger={!!targeting} onClick={look}>
      <strong>{dinosaurs[species].name}</strong>
      <small>
        {action} · {Math.ceil(distance(me, animal))} m {bearing}
      </small>
      <span>
        <kbd>Y</kbd> Look
      </span>
    </button>
  );
}

export function DinoLog({ h, send, onClose }) {
  return (
    <details className="ev-how">
      <summary data-act="dinoLog">Dinosaur sightings · {h.dinosaurLog?.length || 0}/4</summary>
      <p>
        Mark a crossing and listen for heavy footsteps. Watch from within 80 m for a moment to log a sighting. Leave the
        jars in your pack.
      </p>
      <p>
        Most eat plants. If one wants you, run for camp or break sight behind a rock or tree. Sneak (H) in gold ferns
        and stay still until it gives up. One bite sends you to the Foreman.
      </p>
      {Object.entries(dinosaurs).map(
        ([id, d]) =>
          h.dinosaurLog?.includes(id) && (
            <div key={id} className="ev-entry">
              <div>
                <b>✓ {d.name}</b>
                <small>“{d.note}”</small>
              </div>
            </div>
          )
      )}
      <h3>Known crossings</h3>
      {crossings.map(({ x, z, area }) => {
        const marked = h.waypoint?.x === Math.round(x) && h.waypoint?.z === Math.round(z);
        return (
          <div className="ev-entry" key={area}>
            <b>{regions[area]}</b>
            <button
              data-crossing={area}
              aria-pressed={marked}
              onClick={() => {
                send({ act: 'waypoint', x, z, clear: !!marked });
                onClose();
              }}
            >
              {marked ? 'Clear marker' : 'Mark trail'}
            </button>
          </div>
        );
      })}
    </details>
  );
}
