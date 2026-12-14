import React from 'react';
import { diveSites, airLimit } from '../../../server/valley/diving.js';
import { regions } from '../../../server/valley/land.js';

export function DiveLog({ h, send, onClose }) {
  return (
    <details className="ev-how">
      <summary>
        Dive log · {h.diveLog?.length || 0}/{diveSites.length} fossils · {airLimit(h)} s air
      </summary>
      <p>
        Mark a pool. Swim to its centre, dive (N) and record the glow within 3 m (E). You surface automatically when air
        runs low. Each find adds a second to future dives.
      </p>
      {diveSites.map(({ id, x, z, habitat, name, area, note }) => {
        const found = h.diveLog?.includes(id);
        const marked = h.waypoint?.x === x && h.waypoint.z === z;
        return (
          <div className="ev-entry" key={id}>
            <div>
              <b>{found ? '✓ ' + name : habitat}</b>
              <small>
                {regions[area]}
                {found && ' · ' + habitat}
              </small>
              {found && <small>“{note}”</small>}
            </div>
            <button
              data-pool={id}
              aria-pressed={marked}
              onClick={() => {
                send({ act: 'waypoint', x, z, clear: marked });
                onClose();
              }}
            >
              {marked ? 'Clear marker' : 'Mark pool'}
            </button>
          </div>
        );
      })}
    </details>
  );
}
