import React from 'react';
import { distance, regions } from '../../../server/valley/land.js';
import { crossings, dinosaurs, isPredator, nearbyHide, hides } from '../../../server/valley/dinosaurField.js';
import { riverTrails } from '../../../server/valley/dinosaurTrails.js';
import { diveThreshold } from '../../../server/valley/diving.js';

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
  const sail = animal.species === 'spinosaurus';
  if (animal.mode === 'bite') return animal.pack ? 'Pounce · Dodge sideways!' : 'Bite · Dodge out of the circle!';
  if (animal.mode === 'search') {
    if (animal.quiet) return 'Hidden · Stay still for ' + Math.ceil(animal.left) + 's';
    if (me.swimming && sail) return 'Searching · Stay submerged and watch your air';
    if (me.swimming) return 'They stopped at the bank. Watch for sharks.';
    return 'Searching · Sneak and hold still';
  }
  if (sail && me.swimming)
    return me.depth >= diveThreshold && me.partner.hp && me.air == null
      ? 'It can swim · Dive or get to shore!'
      : 'It can swim · Head for shore!';
  if (nearbyHide(me)) return 'In the ferns · Sneak now!';
  if (me.sneaking) return 'Still visible · Break sight behind a tree or rock';
  if (animal.pack) return 'They flank you · Run or hide!';
  if (sail) return 'Run for dry ground · It can swim!';
  return 'Run to camp or sneak behind cover!';
}

export function Giant({ animal, me, look, bearing }) {
  const { species, targeting, mode } = animal;
  const action = targeting
    ? { alert: 'Spotted', chase: 'Pursuing', bite: animal.pack ? 'Pouncing' : 'Biting', search: 'Searching' }[mode]
    : isPredator(species)
      ? mode === 'leave'
        ? 'Leaving'
        : 'Predator'
      : mode === 'graze'
        ? 'Grazing'
        : 'Herbivore';
  return (
    <button className="ev-target ev-giant" data-act="look" data-danger={!!targeting} onClick={look}>
      <strong>{animal.pack ? 'Velociraptor ×3' : dinosaurs[species].name}</strong>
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
  const marker = ({ x, z }, area, water = false) => {
    const marked = h.waypoint?.x === Math.round(x) && h.waypoint?.z === Math.round(z);
    const label = water ? 'Fishing ground' : 'Trail';
    return (
      <button
        data-crossing={water ? undefined : area}
        data-fishing={water ? area : undefined}
        aria-pressed={marked}
        aria-label={(marked ? 'Clear' : 'Mark') + ' ' + label.toLowerCase() + ' in ' + regions[area]}
        onClick={() => {
          send({ act: 'waypoint', x, z, clear: marked });
          onClose();
        }}
      >
        {marked ? 'Clear marker' : label}
      </button>
    );
  };
  return (
    <details className="ev-how">
      <summary data-act="dinoLog">
        Dinosaur sightings · {h.dinosaurLog?.length || 0}/{Object.keys(dinosaurs).length}
      </summary>
      <p>
        Mark a crossing and listen for heavy footsteps. Watch from within 80 m for a moment to log a sighting. Leave the
        jars in your pack.
      </p>
      <p>
        Most eat plants. A T. rex or Spinosaurus bite ends the trip. Raptors flank you and aim ahead. Dodge sideways or
        lose 40 HP. Break sight, sneak (H) in gold ferns and hold still for three seconds. A deep dive can shake a
        Spinosaurus.
      </p>
      <p>Running with jars of bugs or First Acid attracts predators, especially at night. Walk your haul home.</p>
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
      {crossings.map((point) => (
        <div className="ev-entry" key={point.area}>
          <b>{regions[point.area]}</b>
          <span className="ev-markers">
            {marker(point, point.area)}
            {riverTrails[point.area] && marker(riverTrails[point.area][1], point.area, true)}
          </span>
        </div>
      ))}
    </details>
  );
}
