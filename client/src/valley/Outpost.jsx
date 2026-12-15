import React from 'react';
import { distance } from '../../../server/valley/land.js';
import { medic, species } from '../../../server/valley/catalog.js';
import { canUseDye, dyes } from '../../../server/valley/expedition.js';

const shared = [
  medic,
  { x: -12, z: 11, place: 'stove' },
  { x: 12, z: 11, place: 'desk' },
  { x: 12, z: 9.13, place: 'station' },
];
const services = { medic: 'Medic tent · Nurse Hikari', stove: 'Cookfire', desk: 'Research desk', station: 'Weather station', tent: 'Tent', pen: 'Exhibit' };
export function nearbyService(s, me) {
  if (!s.safe || me.duel) return;
  const options = [...shared];
  for (const site of s.plots)
    for (const o of site.layout) {
      if (Object.hasOwn(services, o.kind)) options.push({ ...o, place: o.kind, site });
    }
  const a = options.filter((a) => distance(a, me) < 4.5).sort((a, b) => distance(a, me) - distance(b, me))[0];
  if (!a) return;
  return {
    ...a,
    place: a.place === 'tent' && a.site.id === s.me ? 'locker' : a.place,
    kind: 'service',
    id: 'service:' + a.place + ':' + a.x + ':' + a.z,
    name: (a.site ? a.site.name + ' · ' : '') + services[a.place],
  };
}

export function KitSettings({ options, adjust, toggle, silent }) {
  return (
    <section className="ev-settings">
      <h3>Sound &amp; display</h3>
      <button onClick={toggle}>Sound {silent ? 'off' : 'on'}</button>
      {['music', 'ambient', 'effects', 'zoom'].map((name) => {
        const camera = name === 'zoom';
        return (
          <label key={name}>
            {camera ? 'Camera' : name}
            <input
              type="range"
              min={camera ? 5 : 0}
              max={camera ? 15 : 100}
              step={camera ? 1 : 5}
              value={options[name]}
              onChange={(e) => adjust(name, +e.target.value)}
            />
            <output>
              {options[name]}
              {camera ? ' m' : '%'}
            </output>
          </label>
        );
      })}
      <label>
        Graphics
        <select value={options.quality} onChange={(e) => adjust('quality', e.target.value)}>
          <option value="auto">Automatic</option>
          <option value="low">Low power</option>
          <option value="medium">Medium</option>
          <option value="high">High · Sun shadows</option>
          <option value="ultra">Ultra · Far view</option>
          <option value="cinematic">Cinematic · Full lighting</option>
        </select>
      </label>
      {Object.entries({ timing: 'Large seal cue', alerts: 'Text attack warnings', still: 'Reduce motion' }).map(
        ([name, label]) => (
          <label key={name}>
            <input type="checkbox" checked={options[name]} onChange={(e) => adjust(name, e.target.checked)} />
            {label}
          </label>
        )
      )}
    </section>
  );
}

export function ReturnSlip({ trip }) {
  if (!trip) return null;
  return (
    <section>
      <h3>Last deposit</h3>
      {trip.names.length > 0 && <strong>{trip.names.join(' · ')}</strong>}
      <p>{trip.supplies}</p>
      <small>
        {trip.receipt}
        {trip.filed ? ' · Surveys filed ' + trip.filed : ''}
      </small>
    </section>
  );
}
export function Cookfire({ s, send }) {
  const h = s.home;
  return (
    <section>
      <h3>Resin toast</h3>
      <p>Scans last 6 seconds longer for 10 minutes. The recipe was in the first aid kit.</p>
      <button
        data-act="cook"
        disabled={!!s.meal || !h.stock.wood || !h.stock.resin}
        onClick={() => send({ act: 'cook' })}
      >
        {s.meal ? 'Fed · ' + Math.ceil(s.meal - s.time) + 's' : 'Cook · 1 wood + 1 resin'}
      </button>
      <small> Until you leave the valley.</small>
    </section>
  );
}
export function Visitor({ site, inspect }) {
  return (
    <section>
      <h2>
        {site.name} · Site {site.slot + 1}
      </h2>
      <p>
        Tier {site.tier} · {site.count} species
      </p>
      {site.trophy && (
        <p>
          Trophy shelf · {species[site.trophy.species].name}
          {site.trophy.cm ? ' · ' + site.trophy.cm + ' cm' : ''}
        </p>
      )}
      {site.exhibits.map((a) => (
        <button key={a.species} onClick={() => inspect(a)}>
          {species[a.species].name}
        </button>
      ))}
      {!site.count && <p>The Foreman has inspected this tent and found insufficient bugs.</p>}
    </section>
  );
}
export function Outpost({ s, send, face, inspect }) {
  const h = s.home;
  return (
    <>
      <section>
        <h3>Canvas · Site {s.slot + 1}</h3>
        {dyes.map(
          ([name, n], i) =>
            (i < 4 || canUseDye(h, i)) && (
              <button
                key={name}
                aria-pressed={(h.canvas || 0) === i}
                disabled={h.book.length < n}
                onClick={() => send({ act: 'canvas', color: i })}
              >
                {name}
                {h.book.length < n ? ' · ' + n + ' species' : ''}
              </button>
            )
        )}
      </section>
      <h3>Camp directory</h3>
      <p>Face a site, then walk over. The lift stays put.</p>
      {s.plots.map((site) => (
        <div key={site.id}>
          <button data-act="face-site" onClick={() => face(site)}>
            ↗ {site.slot + 1} · {site.id === s.me ? 'My tent' : site.name}
          </button>
          <small>
            {site.count} species
            {site.trophy
              ? ' · Trophy · ' +
                species[site.trophy.species].name +
                (site.trophy.cm ? ' ' + site.trophy.cm + ' cm' : '')
              : ''}
          </small>
          {site.exhibits.map((a) => (
            <button
              key={a.species}
              onClick={() => inspect({ ...a, specimen: site.id === s.me ? h.records?.[a.species] : a.specimen })}
            >
              {species[a.species].name}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

export function Companion({ s, me, send, onClose }) {
  const pet = me.partner;
  if (!pet.hp || s.hunt || me.duel || s.target) return null;
  const command = (act) => {
    send({ act });
    onClose();
  };
  return (
    <>
      <p>
        {pet.trait} · {pet.ability} ·{' '}
        {
          {
            Scent: 'Identifies tracks on a scan.',
            Glow: 'Lights tracks for nine extra seconds.',
            Echo: 'Scans 60 m farther.',
          }[pet.ability]
        }
      </p>
      {s.safe && (
        <div>
          <button data-act="wave" onClick={() => command('wave')}>
            Wave
          </button>
          <button data-act="sit" onClick={() => command('sit')}>
            {me.gesture === 'sit' ? 'Stand up' : 'Sit down'}
          </button>
        </div>
      )}
      <button onClick={() => command('recall')}>Call over</button>
      <button disabled={s.timers.care > s.time} onClick={() => command('pet')}>
        Pet
      </button>
      {s.safe && (
        <button disabled={s.timers.care > s.time} onClick={() => command('feed')}>
          Feed biscuit
        </button>
      )}
    </>
  );
}
