import React from 'react';
import { distance, regions } from '../../../server/valley/land.js';
import {
  crossings,
  dinosaurs,
  isPredator,
  nearbyHide,
  hides,
  trailGrass,
} from '../../../server/valley/dinosaurField.js';
import { riverTrails } from '../../../server/valley/dinosaurTrails.js';
import { diveThreshold } from '../../../server/valley/diving.js';

export function escapePoint(me) {
  let best,
    gap = 38;
  for (const h of [...hides, ...trailGrass, ...(me.grass || [])]) {
    const d = distance(me, h);
    if (d < gap) {
      best = h;
      gap = d;
    }
  }
  if (best) return { ...best, label: best.r ? 'Long grass' : 'Gold ferns' };
}

export function Warning({ animal, me }) {
  if (!animal) return null;
  const sail = animal.species === 'spinosaurus';
  if (animal.mode === 'spit') return 'Acid spit · Cut sideways!';
  if (!isPredator(animal.species))
    return animal.aim
      ? animal.mode === 'sweep'
        ? 'Tail swing · Back off!'
        : 'Charge · Step aside!'
      : 'Too close · Back away!';
  if (animal.mode === 'treeWait') return 'Up a tree · Waiting below (' + Math.max(1, Math.ceil(animal.left || 8)) + 's)';
  if (animal.mode === 'bite') return animal.pack ? 'Pounce · Dodge sideways!' : 'Bite · Dodge out of the circle!';
  if (animal.mode === 'search') {
    if (me.sneaking && !nearbyHide(me)) return 'Exposed · Stay out of sight';
    if (nearbyHide(me)?.r && me.sneaking) return 'Hidden · Move away from where it saw you';
    if (animal.quiet) return 'Hidden · Stay still for ' + Math.ceil(animal.left) + 's';
    if (me.swimming && sail) return 'Searching · Stay submerged and watch your air';
    if (me.swimming) return 'They stopped at the bank. Watch for sharks.';
    return 'Searching · Stay out of sight';
  }
  if (sail && me.swimming)
    return me.depth >= diveThreshold && me.partner.hp && me.air == null
      ? 'It can swim · Dive or get to shore!'
      : 'It can swim · Head for shore!';
  if (nearbyHide(me)) return me.sneaking ? 'Too close · Move!' : 'In cover · Sneak now!';
  if (me.sneaking) return 'Exposed · Find long grass or gold ferns';
  if (animal.pack) return 'They flank you · Run or hide!';
  if (sail) return 'Run for dry ground · It can swim!';
  return 'Run to camp or sneak behind cover!';
}

export function dinosaurAction(animal) {
  const { species, targeting, mode } = animal;
  return targeting
    ? {
        alert: 'Spotted',
        spit: 'Spitting',
        charge: 'Charging',
        sweep: 'Swinging',
        chase: 'Pursuing',
        bite: animal.pack ? 'Pouncing' : 'Biting',
        search: 'Searching',
        treeWait: 'Waiting below',
      }[mode]
    : isPredator(species)
      ? mode === 'leave'
        ? 'Leaving'
        : animal.meat
          ? 'Feeding'
          : mode === 'investigate'
            ? 'Distracted'
            : 'Predator'
      : mode === 'graze'
        ? 'Grazing'
        : 'Herbivore';
}

export function Giant({ animal, me, look, bearing }) {
  const { species, targeting } = animal;
  const action = dinosaurAction(animal);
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
        Most eat plants. A T. rex or Spinosaurus bite ends the trip. Raptors flank you and aim ahead. Dodge pounces and acid sideways. Give herds room. Sneak (Q) in tall grass or gold ferns. Crouching in the open
        won’t fool them. A deep dive can shake a Spinosaurus.
      </p>
      <p>Running with jars of bugs or First Acid attracts predators, especially at night. Walk your haul home.</p>
      <p>
        Goats graze the meadows in little herds. Sneak up to one and tap Take goat for Goat Meat (carry 2); goats bolt from anyone walking or running. Throw it (G) and
        predators come to eat, often even mid-chase, and seep guards will leave their post for it.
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
