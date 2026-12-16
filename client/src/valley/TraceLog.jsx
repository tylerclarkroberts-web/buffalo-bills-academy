import React, { useState } from 'react';
import { traces, canReply, fieldReward } from '../../../server/valley/traces.js';
import { regions } from '../../../server/valley/land.js';

export function TraceLog({ s, send, cue, onClose }) {
  const h = s.home;
  const [tones, setTones] = useState('');
  const [hint, setHint] = useState('');
  function sound(pitch) {
    const next = (tones.length === 3 ? '' : tones) + pitch;
    setTones(next);
    cue?.(pitch === 'L' ? 'whistleLow' : 'whistleHigh');
    setHint('');
    if (next.length === 3) {
      send({ act: 'reply', tones: next });
      if (
        next !==
        traces
          .slice(0, 3)
          .map((n) => n.pitch[0])
          .join('')
      )
        setHint('Recorder locked. Try the first three sites in journal order.');
    }
  }
  return (
    <details className="ev-how ev-traces">
      <summary data-act="traces">
        The Inspector’s field notes · {h.traces?.length || 0}/{traces.length} traces
      </summary>
      {!h.reply ? (
        <>
          <p>“His recorder takes three whistles. Marsh, wood, sea. In that order.” — Dale, county dispatch</p>
          {!canReply(h) ? (
            <small>
              Recover the emergency radio recording in Boot Marsh. Read the first three traces, then whistle at camp.
            </small>
          ) : !s.safe ? (
            <strong>Take the three notes back to camp.</strong>
          ) : s.players.find((p) => p.id === s.me)?.duel ? (
            <small>Finish the duel to answer.</small>
          ) : (
            <>
              <p>Whistle the three notes to unlock his tape.</p>
              <div className="ev-tones">
                <button data-tone="L" onClick={() => sound('L')}>
                  Low
                </button>
                <button data-tone="H" onClick={() => sound('H')}>
                  High
                </button>
                <button
                  disabled={!tones}
                  onClick={() => {
                    setTones('');
                    setHint('');
                  }}
                >
                  Reset
                </button>
              </div>
              <p role="status">
                {hint ||
                  Array.from({ length: 3 }, (_, i) =>
                    tones[i] === 'L' ? 'Low' : tones[i] === 'H' ? 'High' : '…'
                  ).join(' · ')}
              </p>
            </>
          )}
        </>
      ) : (
        <div data-test="first-manifest">
          <h3>Private tape · August 1994</h3>
          <p>“Dale, it’s the third night. I keep whistling down the cable. I know the only thing listening is this recorder.”</p>
          <p>“The gate’s sealed. I’ve got enough water for tonight. Promise me you’ll file that report even if I can’t sign out.”</p>
          {fieldReward(h) ? (
            <>
              <p>“I put one shell in my other pocket. The little foot inside it had made a dent. That’s how I knew it had been trying to get out.”</p>
              <strong>Ghost canvas unlocked · Find it in Camp.</strong>
            </>
          ) : (
            <small>Read all eight traces for the end of the tape and a new tent color.</small>
          )}
        </div>
      )}
      {traces.map(({ id, name, area, line, pitch, x, z }) => {
        const found = h.traces?.includes(area);
        const marked = h.waypoint?.x === x && h.waypoint.z === z;
        return (
          <div key={id} className="ev-entry">
            <div>
              <b>
                {found ? '✓ ' : ''}
                {name}
              </b>
              <small>
                {regions[area]}
                {found && pitch ? ' · ' + pitch + ' whistle' : ''}
              </small>
              {found && <small>{line}</small>}
            </div>
            {!found && (
              <button
                data-trace={area}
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
