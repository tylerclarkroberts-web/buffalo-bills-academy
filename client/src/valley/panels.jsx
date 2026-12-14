import React, { useState } from 'react';
import { regions, plots, LIMIT, MAX_WADE, waterDepth } from '../../../server/valley/land.js';
import {
  powers,
  species,
  materials,
  cards,
  furniture,
  upgrades,
  missing,
  available,
} from '../../../server/valley/catalog.js';

// Survey the same bed the server uses once. The bright strips across dark
// channels are genuine fords, including where two river systems overlap.
let survey;
function waterMap() {
  if (survey) return survey;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LIMIT;
  const ctx = canvas.getContext('2d');
  const map = ctx.createImageData(LIMIT, LIMIT);
  for (let z = 0; z < LIMIT; z++)
    for (let x = 0; x < LIMIT; x++) {
      const depth = waterDepth(2 * x - LIMIT, 2 * z - LIMIT);
      if (depth <= 0) continue;
      const i = (z * LIMIT + x) * 4,
        ford = depth <= MAX_WADE;
      map.data[i] = ford ? 119 : 11;
      map.data[i + 1] = ford ? 210 : 52;
      map.data[i + 2] = ford ? 234 : 106;
      map.data[i + 3] = 255;
    }
  ctx.putImageData(map, 0, 0);
  survey = canvas.toDataURL();
  return survey;
}

export function Radar({ s, me, yaw = me.yaw, big = false }) {
  const radius = big ? 480 : 116;
  const x = big ? 0 : me.x,
    z = big ? 0 : me.z,
    unit = radius / 100;
  return (
    <svg
      className={big ? 'ev-chart' : 'ev-radar'}
      viewBox={[x - radius, z - radius, radius * 2, radius * 2].join(' ')}
      aria-label="North up"
    >
      {['#386347', '#716038', '#235869', '#803d30'].map((color, i) => (
        <rect key={color} x={i % 2 ? 0 : -456} y={i < 2 ? 0 : -456} width="456" height="456" fill={color} />
      ))}
      <image x={-LIMIT} y={-LIMIT} width={LIMIT * 2} height={LIMIT * 2} href={waterMap()} />
      <path d="M0 -456 V456 M-456 0 H456" stroke="#cedfb359" strokeDasharray="4 5" strokeWidth={unit} />
      <circle cx="0" cy="0" r="68" fill="#142b23" stroke="#f2cc78" strokeWidth={unit * 2} />
      {s.plots.map((p) => (
        <rect key={p.id} x={p.x - 5} y={p.z - 5} width="10" height="10" fill={p.id === s.me ? '#ffcc4e' : '#dec7ac'} />
      ))}
      {s.nodes
        .filter((n) => ['track', 'card', 'gate', 'relic'].includes(n.kind) || !big)
        .map((n) => (
          <circle
            key={n.id}
            cx={n.x}
            cy={n.z}
            r={unit * (n.kind === 'track' ? 5 : n.kind === 'card' || n.kind === 'gate' ? 4 : 1.7)}
            fill={
              n.kind === 'gate' ? '#73ffe6' : n.kind === 'card' ? '#ffe36f' : n.kind === 'track' ? '#fe986b' : '#d6db9a'
            }
          />
        ))}
      {s.wilds.map((w) => (
        <circle key={w.id} cx={w.x} cy={w.z} r={unit * 4.5} fill={w.shiny ? 'cyan' : '#ff875d'} />
      ))}
      {s.players
        .filter((q) => q !== me)
        .map((q) => (
          <circle key={q.id} cx={q.x} cy={q.z} r={unit * 5} fill="#e2afff" />
        ))}
      {big &&
        regions.map((name, i) => (
          <text
            key={name}
            x={i % 2 ? 225 : -225}
            y={i < 2 ? 235 : -235}
            fill="white"
            fontSize="37"
            textAnchor="middle"
            paintOrder="stroke"
            stroke="#09272f"
            strokeWidth="6"
          >
            {name}
          </text>
        ))}
      <path
        d="M0 -14L9 10L0 6L-9 10Z"
        fill="#fff"
        stroke="#13201c"
        strokeWidth="2"
        transform={'translate(' + me.x + ' ' + me.z + ') rotate(' + (yaw * 180) / Math.PI + ') scale(' + unit + ')'}
      />
      <text x={x} y={z - radius * 0.78} fill="#fff2ca" fontSize={unit * 19} textAnchor="middle" fontWeight="bold">
        N
      </text>
    </svg>
  );
}
function Builder({ s, place, preview, send }) {
  const base = plots[s.slot],
    h = s.home;
  const [sel, select] = useState(1);
  function adjust(e) {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const dz = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (!preview) {
      select((sel + dx + dz + h.layout.length) % h.layout.length);
      return;
    }
    const limit = (v) => Math.max(-13, Math.min(13, v));
    place({ ...preview, x: base.x + limit(preview.x - base.x + dx), z: base.z + limit(preview.z - base.z + dz) });
  }
  function plan(e) {
    if (!preview) return;
    const r = e.currentTarget.getBoundingClientRect();
    place({
      ...preview,
      x: base.x + Math.round(((e.clientX - r.left) / r.width) * 28 - 14),
      z: base.z + Math.round(((e.clientY - r.top) / r.height) * 28 - 14),
    });
  }
  return (
    <div className="ev-split" onKeyDown={adjust}>
      <div>
        <svg
          viewBox="-14 -14 28 28"
          className="ev-plan"
          onClick={plan}
          role="img"
          aria-label="Tap your plot to position a piece"
        >
          <defs>
            <pattern id="grid-ev" width="2" height="2" patternUnits="userSpaceOnUse">
              <path d="M2 0H0V2" stroke="#9cc19555" fill="none" strokeWidth=".1" />
            </pattern>
          </defs>
          <rect x="-14" y="-14" width="28" height="28" fill="url(#grid-ev)" />
          {[...h.layout, ...(preview ? [{ ...preview, x: preview.x - base.x, z: preview.z - base.z }] : [])].map(
            (o, j) => (
              <g
                key={j}
                transform={'translate(' + o.x + ' ' + o.z + ')'}
                onClick={(e) => {
                  if (j < h.layout.length && !preview) {
                    e.stopPropagation();
                    select(j);
                  }
                }}
              >
                <circle
                  r={furniture[o.kind][1]}
                  fill={j === h.layout.length ? '#6cf3d6' : sel === j ? '#f3bb59' : '#8fbd89'}
                />
                <path
                  d="M0 0V-2"
                  stroke="white"
                  strokeWidth=".2"
                  transform={'rotate(' + (o.yaw * 180) / Math.PI + ')'}
                />
                <text
                  textAnchor="middle"
                  y="0.35"
                  fontSize="1.15"
                  fill="#fff2cb"
                  stroke="#132b24"
                  strokeWidth=".27"
                  paintOrder="stroke"
                >
                  {o.kind}
                </text>
              </g>
            )
          )}
        </svg>
        {preview ? (
          <div>
            <button onClick={() => place({ ...preview, yaw: preview.yaw + Math.PI / 2 })}>Rotate</button>
            <button
              className="ev-bright"
              onClick={() => {
                send({ act: 'build', ...preview, x: preview.x - base.x, z: preview.z - base.z });
                place(null);
              }}
            >
              Place {preview.kind}
            </button>
            <button onClick={() => place(null)}>Cancel</button>
          </div>
        ) : (
          sel > 0 &&
          h.layout[sel] && (
            <button onClick={() => send({ act: 'remove', index: sel })}>
              Pack up {h.layout[sel].kind} · refund wood
            </button>
          )
        )}
      </div>
      <div>
        <p>
          {h.stock.wood} wood · {h.layout.length}/32 pieces
        </p>
        <small>Tap the plot or use the arrow keys to select or position a piece.</small>
        {Object.entries(furniture)
          .filter(([k]) => k !== 'tent')
          .map(([kind, [tier, , cost]]) => (
            <button
              key={kind}
              disabled={h.tier < tier || h.stock.wood < cost}
              onClick={() => place({ kind, x: base.x + 6, z: base.z, yaw: 0 })}
            >
              {kind} · {h.tier < tier ? 'Tier ' + tier : cost + ' wood'}
            </button>
          ))}
        <p role="status">{s.notice}</p>
      </div>
    </div>
  );
}
const supplies = (bag) => materials.map((k) => bag[k] + ' ' + k).join(' · ');
export function Details({ s, me, show, panel, onClose, send, place, preview, silent, toggle, inspect, replay }) {
  const h = s.home,
    u = upgrades[h.tier],
    reason = missing(h);
  const [confirm, ask] = useState(false);
  const tabs = {
    menu: 'Field kit',
    map: 'Map',
    journal: 'Journal',
    ...(s.safe ? { camp: 'Camp', build: 'Build' } : {}),
  };
  const tab = tabs[panel] ? panel : 'menu';
  return (
    <div
      className="ev-overlay"
      role="dialog"
      aria-label={tabs[tab]}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <article key={tab}>
        <header>
          {Object.entries(tabs).map(([k, v]) => (
            <button
              key={k}
              aria-pressed={k === tab}
              onClick={() => {
                place(null);
                show(k);
                ask(false);
              }}
            >
              {v}
            </button>
          ))}
          <button autoFocus aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="ev-page">
          {tab === 'build' && <Builder {...{ s, send, place, preview }} />}
          {tab === 'camp' && (
            <>
              <small>
                Tier {h.tier} · {h.book.length}/17 species · {h.areas.length}/4 regions
              </small>
              <h2>{upgrades[h.tier - 1].name}</h2>
              <p>{upgrades[h.tier - 1].bonus}</p>
              <p>{supplies(h.stock)}</p>
              {u && (
                <section>
                  <h3>Next · {u.name}</h3>
                  <p>{u.bonus}</p>
                  <p>{u.cost.map((n, i) => n + ' ' + materials[i]).join(' · ')}</p>
                  <button className="ev-bright" disabled={!!reason} onClick={() => send({ act: 'upgrade' })}>
                    {reason || 'Upgrade camp'}
                  </button>
                </section>
              )}
              <section>
                <h3>Inspector’s tailings box</h3>
                <p>
                  One mystery fossil a week. Amber hatches in five days, stone in six. Full Barn? GFR Farms freezes it
                  until a stall opens.
                </p>
                <button data-act="sift" disabled={s.fossilAt > s.time} onClick={() => send({ act: 'sift' })}>
                  {s.fossilAt > s.time
                    ? 'Refills in ' + Math.ceil((s.fossilAt - s.time) / 3600) + 'h'
                    : 'Sift for a fossil'}
                </button>
                <small>Only live catches count toward the journal.</small>
              </section>
              <h3>Your exhibits</h3>
              {!h.book.length && <p>Bring your first catch across the gold line on the map to secure it.</p>}
              {h.book.map((id) => (
                <button key={id} aria-pressed={h.display === id} onClick={() => send({ act: 'display', species: id })}>
                  {species[id].name}
                </button>
              ))}
              <p role="status">{s.notice}</p>
            </>
          )}
          {tab === 'map' && (
            <div className="ev-split">
              <Radar big s={s} me={me} />
              <div>
                <h2>The Lost Valley</h2>
                <p>
                  Gold ring · Base camp
                  <br />
                  Orange · Wildlife
                  <br />
                  Violet · Miners
                  <br />
                  Yellow · Timecards
                  <br />
                  Cyan · Return tunnels
                  <br />
                  Pale blue · Wade here
                  <br />
                  Deep blue · Impassable
                </p>
                <p>
                  {s.weather.toUpperCase()} · {s.low ? 'Low' : 'High'} tide
                </p>
                {h.tier >= 3 && (
                  <p>
                    Next · {s.next} in {Math.ceil(300 - (s.time % 300))}s
                  </p>
                )}
                {h.cards.includes(3) && <p>A lone chair overlooks the Red Spillway, just east of the tunnel.</p>}
                <small>
                  From camp, walk straight through a tunnel arch and keep going for about 150 m to find a timecard.
                </small>
              </div>
            </div>
          )}
          {tab === 'journal' && (
            <>
              <h2>Field journal · {h.book.length}/17</h2>
              {regions.map((r, i) => (
                <section key={r}>
                  <h3>{r}</h3>
                  {Object.values(species)
                    .filter((a) => a.area === i)
                    .map((a) => {
                      const caught = h.book.includes(a.id),
                        seen = h.seen.includes(a.id);
                      return (
                        <p key={a.id}>
                          <b>
                            {caught ? '✓ ' : ''}
                            {a.rank === 3 && !seen ? 'Unknown anomaly' : a.name}
                          </b>
                          {' · '}
                          {a.condition || 'Resident'}
                          {available(a.id, s) ? ' · active conditions' : ''}
                          {(seen || caught) && (
                            <button
                              data-act="journal-card"
                              onClick={() =>
                                inspect({ species: a.id, boot: a.id === 'hallucinochrysa' && h.foundBoot })
                              }
                            >
                              Bug card
                            </button>
                          )}
                          <small>
                            {seen || a.rank === 0
                              ? a.tell
                              : a.rank === 3
                                ? 'Tune a relic with the tier IV receiver.'
                                : 'Track it in the field to learn its defense.'}
                          </small>
                        </p>
                      );
                    })}
                </section>
              ))}
              {h.inspector && (
                <section>
                  <h3>County inspection · 1994</h3>
                  <p>The left boot fits. It was your name on the timecard.</p>
                  <p>OVERTIME DENIED. You were already here when you got here.</p>
                </section>
              )}
              <h3>Inspector’s timecards · {h.cards.length}/4</h3>
              {h.cards.map((i) => (
                <p key={i}>{cards[i]}</p>
              ))}
            </>
          )}
          {tab === 'menu' && (
            <>
              <small>{s.safe ? 'Rested · All supplies banked' : 'Time keeps moving · Death loses this haul'}</small>
              <h2>{s.safe ? 'Base camp' : 'Unsecured pack'}</h2>
              {!s.safe && (
                <>
                  <p>{supplies(s.items)}</p>
                  {s.haul.map((a) => (
                    <p key={a.id}>
                      {a.shiny ? '✦ ' : ''}
                      {species[a.species].name} · Lv {a.level}
                    </p>
                  ))}
                </>
              )}
              {s.safe && !me.duel && !s.invite && (
                <button onClick={replay} data-test="arrival-replay">Replay arrival</button>
              )}
              <button onClick={toggle}>Sound {silent ? 'off' : 'on'}</button>
              {s.safe ? (
                <button onClick={() => send({ act: 'exit' })}>Return to office</button>
              ) : (
                <button onClick={() => (confirm ? send({ act: 'evacuate' }) : ask(true))}>
                  {confirm ? 'Confirm · lose the entire pack' : 'Emergency evacuation'}
                </button>
              )}
              <h3>
                {me.partner.name} · {me.partner.power}
              </h3>
              <p>
                {powers[me.partner.type]?.[1]} Guard blocks hits for two seconds. Recall brings your partner back to
                you.
              </p>
              <h3>Hunting</h3>
              <p>
                Walk with WASD or the stick. Hold Shift or tap Run to go faster. Wade through pale blue water. Drag or
                use Z and V to look. Scan with X, then face the nearest track with T or its button. Tap a bug or cycle
                with Tab. Within 18 m, press I or tap Bug card. Inspecting adds its notes to your journal. Leave the
                camp ring and engage within 21 m.
              </p>
              <p>
                Dodge the marked ground. Attack while the bug is exposed, then move within 7 m and catch on green. Walk
                back inside the camp ring to bank everything.
              </p>
              <p>
                Rivals can contest one claim. Protect your partner for 45 seconds or knock theirs out. Only wildlife
                hurts miners. A downed partner needs carrying home.
              </p>
              <small>Leaving the page keeps you exposed for 20 seconds. Rejoin from the office.</small>
            </>
          )}
        </div>
      </article>
    </div>
  );
}
