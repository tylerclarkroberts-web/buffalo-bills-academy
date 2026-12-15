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
        setHint('No answer. Try the three sites in journal order.');
    }
  }
  return (
    <details className="ev-how ev-traces">
      <summary data-act="traces">
        The first expedition · {h.traces?.length || 0}/{traces.length} traces
      </summary>
      {!h.reply ? (
        <>
          <p>“Somebody buried a reply in the rock. Three whistles. Marsh, wood, sea. In that order.” — Dale, 1994</p>
          {!canReply(h) ? (
            <small>
              Recover the Inspector’s emergency radio signal and read the first three traces. Return to camp to answer.
            </small>
          ) : !s.safe ? (
            <strong>The signal is clear. Answer it at camp.</strong>
          ) : s.players.find((p) => p.id === s.me)?.duel ? (
            <small>Finish the duel to answer.</small>
          ) : (
            <>
              <p>Answer the radio with three notes.</p>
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
          <h3>The original manifest · 1891</h3>
          <p>
            “Inspector here. I was the man in the water. The first time you fished me out, you asked me to find a
            missing miner.”
          </p>
          <p>“I’ve got the report in front of me now. It’s my own name. Thank you for keeping the lift running.”</p>
          {fieldReward(h) ? (
            <>
              <p>“And Dale? I’ve done the maths. You’ve listed me as my own next of kin six hundred and thirteen times.”</p>
              <strong>Ghost canvas unlocked · Find it in Camp.</strong>
            </>
          ) : (
            <small>Read all eight traces for the rest of the recording and a new tent color.</small>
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
