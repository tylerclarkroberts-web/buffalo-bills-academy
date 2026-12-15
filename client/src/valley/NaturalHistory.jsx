import React from 'react';
import { regions, region } from '../../../server/valley/land.js';
import { historySites, historyWeather } from '../../../server/valley/naturalHistory.js';

export default function NaturalHistory({ s, send, onClose }) {
  const { history = [], waypoint } = s.home;
  const tracked = history.includes('tracks');
  return (
    <details
      className="ev-how ev-traces"
      onToggle={({ currentTarget }) => {
        // Scroll the summary to the top of .ev-page below the fixed tab bar.
        if (currentTarget.open) currentTarget.querySelector('summary').scrollIntoView({ block: 'start' });
      }}
    >
      <summary data-act="history">
        Wildlife · {history.length - Number(tracked)}/{historySites.length - 1} sightings
      </summary>
      <p>Observation only. Face the site and hold still within 14 m for two seconds. No jar needed.</p>
      {historySites.map(({ id, x, z, lead, name, note, when, seconds }) => {
        if (id === 'megarachne' && !tracked) return null;
        const found = history.includes(id);
        const marked = waypoint?.x === x && waypoint.z === z;
        return (
          <div key={id} className="ev-entry">
            <div>
              <b>{found ? '✓ ' + name : lead}</b>
              <small>
                {regions[region(x, z)]}
                {id === 'tracks' && !found && ' · Within 6 m'}
                {when && ' · ' + when}
                {seconds && ' · Hold ' + seconds + ' s'}
                {!found && !historyWeather(id, s) && ' · Dormant'}
              </small>
              {found && <small>{note}</small>}
            </div>
            {(!found || marked) && (
              <button
                data-history={id}
                aria-pressed={marked}
                onClick={() => {
                  send({ act: 'waypoint', x, z, clear: !!marked });
                  onClose();
                }}
              >
                {marked ? 'Clear marker' : 'Mark site'}
              </button>
            )}
          </div>
        );
      })}
    </details>
  );
}
