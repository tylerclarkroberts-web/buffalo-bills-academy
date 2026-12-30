import { weatherName, weatherWait } from './weatherCues.js';
import { RARITY } from '../../../server/engine/bug-types.js';
import { keepsakes } from '../../../server/valley/den.js';
import { haunts } from '../../../server/valley/haunts.js';
import { JAR_IDS, JAR_TIERS } from '../../../server/engine/jars.js';
import { lavaFlows } from '../../../server/valley/lava.js';
import { DinoLog } from './DinoLog.jsx';
import { isPredator, hides } from '../../../server/valley/dinosaurField.js';
import { DiveLog } from './DiveLog.jsx';
import NaturalHistory from './NaturalHistory.jsx';
import { TraceLog } from './TraceLog.jsx';
import { sizeName } from '../../../server/valley/expedition.js';
import { inspector } from '../../../server/valley/mystery.js';
import { surveySite } from '../../../server/valley/fieldwork.js';
import { Casebook } from './Casebook.jsx';
import { Visitor, ReturnSlip, Cookfire, Outpost, Companion, KitSettings } from './Outpost.jsx';
import { Controls, FirstCatchTips, Sketch } from './FieldGuide.jsx';
import { Training, Dressing } from './Training.jsx';
import React, { useState } from 'react';
import {
  distance,
  regions,
  region,
  plots,
  habitat,
  rimDistance,
  LIMIT,
  MAX_WADE,
  height,
  tidalScale,
} from '../../../server/valley/land.js';
import {
  acidCart,
  firstAcidValue,
  collectionRarity,
  medic,
  powers,
  species,
  originalBook,
  undergrowth,
  deepStrata,
  legendaryTitans,
  isTunedAnomaly,
  materials,
  cards,
  furniture,
  upgrades,
  missing,
  available,
  conditions,
  drillArmValue,
} from '../../../server/valley/catalog.js';

import {
  firstSurveys,
  learning,
  starterRegion,
  reportSteps,
  research,
  sealsNeeded,
  nextWindow,
  noteTypes,
  noteBonusMs,
  openingSeconds,
  recipes,
  lureSeconds,
} from '../../../server/valley/research.js';
import { tip, baitFor, lureRadius } from '../../../server/valley/instinct.js';
import { flightProfile } from '../../../server/valley/flight.js';

// Shade the survey once from the same slopes and blended habitats as the
// streamed ground. Keep the changing water on a separate transparent layer.
const marsh = [84, 127, 70], amber = [175, 120, 49], delta = [54, 106, 110], gorge = [176, 81, 49];
const hollow = [22, 89, 68], glass = [101, 94, 152], salt = [177, 175, 148], cinder = [99, 55, 66];
const grass = [185, 200, 98], canopy = [23, 88, 51];
const mix = (a, b, t) => a + (b - a) * t;
function paintLand(data, i, x, z, y, edge) {
  const { east, north, outer, meadow, jungle } = habitat(x, z);
  // Light from the northwest picks out the ridges, crater and river banks.
  const slope = height(x + 2, z) + height(x, z + 2) - 2*y;
  const shade = 1 + .36 * Math.tanh(slope * .73) + .04 * Math.sin(.24*x + Math.sin(.19*z)) * Math.cos(.23*z);
  for (let k = 0; k < 3; k++) {
    const inner = mix(mix(marsh[k], amber[k], east), mix(delta[k], gorge[k], east), north);
    const outerLand = mix(mix(hollow[k], glass[k], east), mix(salt[k], cinder[k], east), north);
    const base = mix(mix(inner, outerLand, outer), canopy[k], jungle);
    data[i + k] = edge < 3 ? [228, 196, 128][k] : mix(base, grass[k], meadow) * shade;
  }
  data[i + 3] = 255;
}

// Precompute the tide heights at which each coastal cell floods and
// becomes too deep. Round up to the next 3 cm so the chart errs on the
// safe side at the water's edge without repainting on every snapshot.
let survey;
function chart(sea = 0) {
  if (!survey) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = LIMIT;
    const ctx = canvas.getContext('2d');
    const map = ctx.createImageData(LIMIT, LIMIT);
    const cells = [];
    for (let j = 0; j < LIMIT; j++)
      for (let i = 0; i < LIMIT; i++) {
        const x = 2 * i - LIMIT,
          z = 2 * j - LIMIT;
        const edge = rimDistance(x, z);
        if (edge < 0) continue;
        const y = height(x, z);
        paintLand(map.data, 4 * (j * LIMIT + i), x, z, y, edge);
        if (y < 1.05) {
          const scale = tidalScale(x, z);
          cells.push(4 * (j * LIMIT + i), y / scale, (y + MAX_WADE) / scale);
        }
      }
    ctx.putImageData(map, 0, 0);
    survey = { ctx, map, land: canvas.toDataURL(), cells: Float32Array.from(cells) };
    map.data.fill(0);
  }
  const level = Math.ceil(sea * 32) / 32;
  if (level === survey.level) return survey;
  const { ctx, map, cells } = survey;
  for (let j = 0; j < cells.length; j += 3) {
    const i = cells[j],
      ford = level <= cells[j + 2];
    map.data[i] = ford ? 119 : 11;
    map.data[i + 1] = ford ? 210 : 52;
    map.data[i + 2] = ford ? 234 : 106;
    map.data[i + 3] = level > cells[j + 1] ? 255 : 0;
  }
  ctx.putImageData(map, 0, 0);
  survey.level = level;
  survey.water = ctx.canvas.toDataURL();
  return survey;
}

function FieldWeather({ s, me, forecast }) {
  const area = region(me.x, me.z);
  const hint = {
    rain: s.event === 'Migration' ? 'Rain masks footsteps. Herds are on the move.' : 'Rain masks your footsteps.',
    storm: 'Rough water slows crossings. Most fliers take shelter.',
    ash: 'Ash grounds fliers and holds scanned tracks for 8s longer.',
    mist: 'Use Scan to follow tracks in the fog.',
    rift: 'The lift bell is ringing. There’s no lift out here.',
  }[s.weather];
  const next = weatherName(s.next, area);
  return (
    <div className="ev-forecast">
      <strong>{s.safe ? 'Base camp' : s.shelter || regions[area]} · {weatherName(s.weather, area)}</strong>
      <small>
        West coast · {s.low ? 'Low' : 'High'} tide · {s.sea > 0 ? '+' : ''}
        {(s.sea || 0).toFixed(1)} m
      </small>
      {s.floodWarning && (
        <strong className="ev-warning">West coast flood in {Math.ceil(300 - s.time % 300)}s · Seek high ground</strong>
      )}
      {s.event === 'Eclipse flood' && (
        <small>{s.low ? 'The sea has pulled back. Search the Salt Flats.' : 'Western channels are flooding. Stay on the ridges.'}</small>
      )}
      {s.warning ? (
        <strong className="ev-warning">{next} in {s.changeIn}s</strong>
      ) : forecast && <small>Next · {next} in {weatherWait(s.changeIn)}</small>}
      {hint && <p>{hint}</p>}
      {forecast && (
        <details className="ev-haunts ev-regional" onToggle={({ currentTarget }) => {
          if (currentTarget.open) currentTarget.scrollIntoView({ block: 'nearest' });
        }}>
          <summary>Weather by region</summary>
          {regions.map((name, i) => {
            const local = conditions(s.time, i);
            return (
              <small key={name}>
                <span>{name}</span>
                <span className={local.warning ? 'ev-warning' : undefined}>
                  {weatherName(local.weather, i)}
                  {local.warning && ' → ' + weatherName(local.next, i) + ' in ' + local.changeIn + 's'}
                </span>
              </small>
            );
          })}
        </details>
      )}
    </div>
  );
}

const route = [0, 1, 2].map(surveySite);

function Notebook({ h }) {
  return (
    <div className="ev-notebook">
      <h2>Inspector’s notebook</h2>
      <Sketch page="notebook" />
      <small>3 August 1994 · Shaft 13</small>
      <p>The Inspector died by the rails after the seal shut. His recorder was still clipped to his coat.</p>
      <p>“Dale, one jar in my coat. The millipede got the other one.”</p>
      {!h.countyCatch && <p>Get its guard down. Shut the lid on green. Bring it to camp.</p>}
      <p>I marked the timecards on your map. File each survey at camp.</p>
      <ol>
        <li>Boot Marsh · {h.countyCatch ? 'That millipede counts as your local bug.' : 'Tag one live bug.'} {h.cards.includes(0) && 'Guard a blow. That counts as a behavior.'}</li>
        <li>Amberwood · Watch them eat. {h.cards.includes(1) && 'Sneak close and stand still. Try a sleeper for the second entry.'}</li>
        <li>Dead Sea · Take a sample. {h.cards.includes(2) && 'Stay on the bank. The fin circles once.'}</li>
      </ol>
      {h.reports.length >= 3 && <p>Start with the violet crystal in Boot Marsh. Those things record everything. Even the bit where I fell in.</p>}
      {h.cards.includes(3) && <p>My report’s under the stone seat above Red Gorge. Get one of each of the original 33 back to camp first.</p>}
    </div>
  );
}

function NotebookLink({ show, h }) {
  return (
    <button className="ev-read" data-act="notebook" onClick={() => show('notebook')}>
      {h.notebook && <Sketch page="notebook" />}
      <span>
        {h.notebook ? 'Inspector’s notebook' : 'Inspector’s log'}
        <small>{h.notebook && 'Field notes · '}Radio{h.cards.length > 0 && ' · Timecards'}</small>
      </span>
      <b aria-hidden="true">›</b>
    </button>
  );
}

const labels = [
  [-244, 298], [254, 302], [-224, -332], [230, -207],
  [-373, 552], [369, 553], [-375, -551], [370, -519],
];

export function Radar({ s, me, yaw = me.yaw, big = false, mark }) {
  const radius = big ? LIMIT + 24 : 116;
  const { land, water } = chart(s.sea);
  const x = big ? 0 : me.x,
    z = big ? 0 : me.z,
    unit = radius / 100,
    marker = big ? unit * .5 : unit;
  return (
    <svg
      className={big ? 'ev-chart' : 'ev-radar'}
      viewBox={[x - radius, z - radius, radius * 2, radius * 2].join(' ')}
      aria-label="North up"
      onClick={
        mark
          ? (e) => {
              const svg = e.currentTarget,
                matrix = svg.getScreenCTM();
              if (!matrix) return;
              const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
              mark(point.x, point.y);
            }
          : undefined
      }
    >
      <image x={-LIMIT} y={-LIMIT} width={LIMIT * 2} height={LIMIT * 2} href={land} />
      <image data-tide="" x={-LIMIT} y={-LIMIT} width={LIMIT * 2} height={LIMIT * 2} href={water} />
      <g fill="none" stroke="#ff7129" strokeLinecap="round" strokeLinejoin="round" strokeWidth={big ? 11 : 7}>
        {lavaFlows.map((path, i) => (
          <polyline key={i} points={path.map(([x, z]) => x + ',' + z).join(' ')} />
        ))}
      </g>
      <circle cx="0" cy="0" r="68" fill="none" stroke="#ffdf79" strokeWidth={unit * (big ? 1.35 : 2)} />
      {big && s.home.notebook && (
        <g fill="#ffdf94" stroke="#ffdf94">
          {route.map(({ x, z }, i) => (
            <g key={i}>
              <path d={'M0 0 L' + x + ' ' + z} strokeWidth="8" strokeDasharray="13 12" />
              <circle cx={x} cy={z} r="36" fill={s.home.reports.includes(i) ? '#236249' : '#412c22'} strokeWidth="6" />
              <text x={x} y={z + 18} textAnchor="middle" fontSize="54" fontWeight="bold">{i + 1}</text>
            </g>
          ))}
        </g>
      )}
      {big && !s.home.notebook && <path d={'M' + inspector.x + ' ' + inspector.z + ' l-24 -42 h48 z'} fill="#ffdf94" />}
      {s.plots.map((p) => (
        <rect key={p.id} x={p.x - 5} y={p.z - 5} width="10" height="10" fill={p.id === s.me ? '#ffcc4e' : '#dec7ac'} />
      ))}
      {s.nodes
        .filter((n) => n.kind !== 'keepsake' && (!big || ['track', 'card', 'relic', 'case', 'acid', 'trace'].includes(n.kind)))
        .map((n) =>
          n.kind === 'acid' ? (
            <path
              key={n.id}
              d="M0 -8 Q-11 6 0 6 Q11 6 0 -8Z"
              transform={'translate(' + n.x + ' ' + n.z + ') scale(' + marker + ')'}
              fill="#caff42"
              stroke="#123e27"
              strokeWidth="1.5"
            />
          ) : (
            <circle
              key={n.id}
              cx={n.x}
              cy={n.z}
              r={
                unit * (n.kind === 'track' ? 5 : n.kind === 'card' || n.kind === 'case' || n.kind === 'trace' ? 4 : 1.7)
              }
              fill={
                n.kind === 'case'
                  ? '#ee6eff'
                  : n.kind === 'trace'
                    ? '#acfff3'
                    : n.kind === 'card'
                      ? '#ffe36f'
                      : n.kind === 'track'
                        ? '#fe986b'
                        : '#d6db9a'
              }
            />
          )
        )}
      {s.dinosaurs?.some((d) => d.targeting) &&
        hides
          .filter((h) => distance(me, h) < 110)
          .map((h) => (
            <circle key={h.x} cx={h.x} cy={h.z} r={unit * 6} fill="#8fe779" stroke="#ffd55d" strokeWidth={unit * 2} />
          ))}
      {s.dinosaurs?.map((d) => (
        <path
          key={d.id}
          d="M0 -9L7 7L0 4L-7 7Z"
          fill={isPredator(d.species) ? '#ff4141' : '#c0fb8f'}
          stroke="#202d28"
          strokeWidth="1.7"
          transform={'translate(' + d.x + ' ' + d.z + ') rotate(' + (d.yaw * 180) / Math.PI + ') scale(' + marker + ')'}
        />
      ))}
      {s.wilds.map((w) => (
        <circle key={w.id} cx={w.x} cy={w.z} r={marker * 4.5} fill={w.shiny ? 'cyan' : '#ff875d'} />
      ))}
      {s.players
        .filter((q) => q !== me)
        .map((q) => (
          <circle key={q.id} cx={q.x} cy={q.z} r={marker * 5} fill="#e2afff" />
        ))}
      {big && haunts.map((site) => (
        <circle key={site.id} cx={site.x} cy={site.z} r={unit * 2.3} fill="#fce1ac" stroke="#321910" strokeWidth={unit} />
      ))}
      {big &&
        regions.map((name, i) => (
          <text
            key={name}
            x={labels[i][0]}
            y={labels[i][1]}
            dominantBaseline="middle"
            fill="white"
            fontSize={unit * 7.2}
            fontWeight="bold"
            textAnchor="middle"
            paintOrder="stroke"
            stroke="#09272f"
            strokeWidth={unit * 1.3}
          >
            {s.home.areas.includes(i) ? '✓ ' + name : name}
          </text>
        ))}
      {s.guide && (
        <path
          d="M0 -10L8 0L0 10L-8 0Z"
          transform={'translate(' + s.guide.x + ' ' + s.guide.z + ') scale(' + marker + ')'}
          fill="#ffe388"
          stroke="#26160b"
          strokeWidth="2"
        />
      )}
      <path
        d="M0 -14L9 10L0 6L-9 10Z"
        fill="#fff"
        stroke="#13201c"
        strokeWidth="2"
        transform={'translate(' + me.x + ' ' + me.z + ') rotate(' + (yaw * 180) / Math.PI + ') scale(' + marker + ')'}
      />
      <text
        x={x}
        y={z - radius * 0.78}
        fill="#fff2ca"
        fontSize={unit * (big ? 13 : 19)}
        textAnchor="middle"
        fontWeight="bold"
      >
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
              disabled={h.tier < tier || h.stock.wood < cost || (kind === 'pen' && !h.book.length && h.tier < 3)}
              onClick={() => place({ kind, x: base.x + 6, z: base.z, yaw: 0 })}
            >
              {kind} ·{' '}
              {kind === 'pen' && !h.book.length && h.tier < 3
                ? 'First catch'
                : h.tier < tier
                  ? 'Tier ' + tier
                  : cost + ' wood'}
            </button>
          ))}
        <p role="status">{s.notice}</p>
      </div>
    </div>
  );
}
const supplies = (bag) => materials.map((k) => bag[k] + ' ' + k).join(' · ');

const totalSpecies = Object.keys(species).length;
const jarAdvice = {
  'jar-mayo': 'Narrow green window',
  jar: 'Standard green window',
  'jar-shopvac': 'Wider green window · less recovery between seals',
  'jar-velvet': 'Skips timing for one attempt · still needs every seal',
};

function Jar({ s, send }) {
  const choices = JAR_IDS.filter((id) => s.jarStock[id] > 0);
  return (
    <div className="ev-research">
      {choices.length ? (
        <div className="ev-index">
          <label>
            Next jar
            <select value={s.nextJar || ''} onChange={(e) => send({ act: 'chooseJar', kind: e.target.value })}>
              {choices.length === 1 && choices[0] === 'jar-velvet' && <option value="">Save the bag</option>}
              {choices.map((id) => (
                <option key={id} value={id}>
                  {JAR_TIERS[id].short} ×{s.jarStock[id]}
                </option>
              ))}
            </select>
          </label>
          <small>{jarAdvice[s.nextJar] || 'Select the bag or buy jars at the General Store.'}</small>
        </div>
      ) : (
        <small>No spare jars. {s.home.countyCatch
          ? 'Buy one at the General Store. You can still tag and study.'
          : 'The inspector’s jar covers the millipede by the rails.'}</small>
      )}
      {s.home.clearance?.jar && <small>One Tupperware jar is on the county. {s.nextJar === 'jar'
        ? 'It goes before your own.'
        : 'Select Tupperware to use it.'}</small>}
      {!!s.nextJar && <small>Ordinary catches cost one jar per attempt, even on a miss.</small>}
    </div>
  );
}

function Checklist({ steps }) {
  return (
    <ul className="ev-checklist">
      {steps.map(([done, label]) => (
        <li key={label} className={done ? 'done' : ''}>
          <span aria-label={done ? 'Complete' : 'Needed'}>{done ? '✓' : '○'}</span> {label}
        </li>
      ))}
    </ul>
  );
}

function surveyHint(guide, area, guided, steps) {
  if (steps.every(([done]) => done)) return 'Walk into the camp ring to file this survey.';
  if (!guided) return 'Choose Guide survey to point the gold arrow at the next task here.';
  if (guide?.kind === 'sign')
    return guide.label + ' · Follow the gold arrow. Within 5 m, use Study (E) to log this sign.';
  switch (guide?.label) {
    case 'Inspector':
      return 'Follow the rails north. Take the notebook (E) beside the county lamp.';
    case 'Arthropleura':
      return 'Engage the millipede (E). Use the county jar on green (C).';
    case 'Bank specimen':
      return 'Walk into the camp ring to keep the millipede.';
    case 'Tag a local':
      return 'Break its defense, get within 7 m and tag on green (G). Tagging is free.';
    case 'Timecard':
      return 'Read the Inspector’s timecard at the gold marker (E).';
    case 'Sample':
      return 'Gather a local supply (E). Carry it into camp to save the sample.';
    case 'Watch quietly':
      return 'Watch quietly · Sneak (Q), face a feeding or sleeping local within 18 m and hold still for 2s.';
    case 'Study behavior':
      return 'Guard your partner on impact or dodge through a strike. You can also watch a meal or nap.';
    case 'Search area':
      return 'Use Scan (X) at the gold marker to find a local bug.';
    case 'File at camp':
      return 'Bring the sample inside the camp ring to file this survey.';
    case 'Mine cart':
      return 'Walk the acid to the cart first. The survey can wait.';
    case 'My marker':
      return 'Clear your map marker to see the survey route.';
    default:
      return 'No fresh lead in ' + regions[area] + '. Try another region or check back later.';
  }
}

function Journal({ s, send, inspect, onClose, cue, show }) {
  const h = s.home;
  const first = learning(h);
  const readyBug = s.guide?.label === 'Ready to catch' ? species[s.guide.species] : null;
  const [area, choose] = useState(h.route ?? species[h.pin]?.area ?? (first ? starterRegion(h) : readyBug?.area ?? 0));
  const [supplement, setSupplement] = useState('');
  const [browse, setBrowse] = useState(false);
  // The millipede doesn't need a store jar, a local tag or three reports.
  // Keep all three checklists out of the way until the first trip is done.
  const county = !h.countyCatch && first && !h.reports.length && !h.tagged.length &&
    !h.pin && h.route == null && !h.followCase && !h.waypoint && (s.clearing || h.notebook);
  if (county && !browse) {
    const returning = !!s.haul.length;
    return (
      <>
        <h2>Field journal</h2>
        {h.notebook && <NotebookLink show={show} h={h} />}
        <div className="ev-first-crossing">
          <b>{returning ? 'Return to camp' : h.notebook ? 'First catch · Arthropleura' : 'Find the inspector'}</b>
          <p>{returning
            ? 'Follow the gold arrow across the camp ring to keep your catch.'
            : !h.notebook
              ? 'Walk to the lamp at the end of the rails. Take the notebook beside the inspector.'
              : s.hunt
                ? 'Your partner is fighting. Stay within 7 m and catch on green.'
                : 'Engage the millipede by the rails. The inspector’s jar is free, even if you miss.'}</p>
        </div>
        <button className="ev-bright" onClick={onClose}>Resume</button>
        <button data-act="browse" onClick={() => setBrowse(true)}>Browse surveys & bugs</button>
      </>
    );
  }
  const list = Object.values(species).filter((a) => supplement === 'undergrowth' ? undergrowth.includes(a.id) : supplement === 'deepStrata' ? deepStrata.includes(a.id) : supplement === 'legendaryTitans' ? legendaryTitans.includes(a.id) : a.area === area);
  const original = originalBook.filter((id) => h.book.includes(id)).length;
  const newFinds = undergrowth.filter((id) => h.book.includes(id)).length;
  const deepFinds = deepStrata.filter((id) => h.book.includes(id)).length;
  const legendFinds = legendaryTitans.filter((id) => h.book.includes(id)).length;
  const steps = reportSteps(h, s, area);
  const filed = h.reports.includes(area);
  const follow = h.route === area;
  const automatic = first && !h.pin && h.route == null && !h.followCase && !h.waypoint && area === starterRegion(h);
  return (
    <>
      <div className="ev-journal-title">
        <h2>Field journal</h2>
        <small>
          {original}/{originalBook.length} original · {newFinds}/{undergrowth.length} new · {deepFinds}/{deepStrata.length} deep · {legendFinds}/{legendaryTitans.length} legendary
        </small>
      </div>
      <NotebookLink show={show} h={h} />
      {first ? (
        <div className="ev-first-crossing">
          <b>
            First crossing · {h.reports.length}/{firstSurveys} {firstSurveys === 1 ? 'survey' : 'surveys'}
          </b>
          <p>“One millipede on the county. File {firstSurveys === 1 ? 'one survey' : 'three surveys'} at camp before you keep anything else.”</p>
        </div>
      ) : (
        (!h.book.length || h.clearance?.guiding) && (
          <p>
            {s.haul.length
              ? 'Walk into the camp ring to keep your first catch.'
              : s.guide?.firstHunt && !readyBug
                ? species[s.guide.species].name + ' · ' + s.guide.label + ' at the gold marker.'
              : readyBug
                ? readyBug.name +
                  (s.nextJar ? ' · Follow the gold arrow and catch on green (C).' : ' · Studied. You need a jar to catch it.')
                : 'Surveys cleared. Use Track on a local bug and finish its checklist.'}
          </p>
        )
      )}
      <div className="ev-index">
        <label>
          Region
          <select aria-label="Region" value={supplement || area} onChange={(e) => {
            const v = e.target.value;
            const extra = v === 'undergrowth' || v === 'deepStrata' || v === 'legendaryTitans' ? v : '';
            setSupplement(extra);
            if (!extra) choose(Number(v));
          }}>
            {regions.map((r, i) => (
              <option key={r} value={i}>
                {r} {h.reports.includes(i) ? '✓' : ''}
              </option>
            ))}
            <option value="undergrowth">Undergrowth · all seven</option>
            <option value="deepStrata">Deep Strata · all seven</option>
            <option value="legendaryTitans">Legendary Titans · all three</option>
          </select>
        </label>
        {supplement ? null : filed ? (
          <strong>✓ Survey filed</strong>
        ) : (
          <button
            data-act="survey"
            aria-pressed={follow}
            onClick={() => {
              send({ act: 'survey', area });
              onClose();
            }}
          >
            {follow ? 'Stop guiding' : automatic ? 'Guide me' : 'Guide survey'}
          </button>
        )}
      </div>
      {supplement === 'undergrowth' && (
        <p className="ev-next-step">
          {newFinds === undergrowth.length
            ? 'Blackthorn canvas unlocked · Find it in Camp.'
            : 'Bring all seven home for Blackthorn canvas. The Inspector’s report needs the original 33.'}
        </p>
      )}
      {supplement === 'deepStrata' && (
        <p className="ev-next-step">
          {deepFinds === deepStrata.length
            ? 'Obsidian canvas unlocked · Find it in Camp.'
            : 'Bring all seven prehistoric catches home for Obsidian canvas. The Inspector’s report needs the original 33.'}
        </p>
      )}
      {supplement === 'legendaryTitans' && (
        <p className="ev-next-step">
          {legendFinds === legendaryTitans.length
            ? 'Acid-Etched canvas unlocked · Find it in Camp.'
            : 'Three Level 25+ Legendary Titans emerge only sporadically across Shaft 13. Bring all three home for Acid-Etched canvas.'}
        </p>
      )}
      {!supplement && !filed && (
        <>
          <Checklist steps={steps} />
          <div className="ev-next-step">{surveyHint(s.guide, area, follow || automatic, steps)}</div>
        </>
      )}
      <details className="ev-how">
        <summary>How do I study and catch bugs?</summary>
        <p>
          Boot Marsh needs one behavior. Other first-crossing surveys need two different kinds from any local bugs.
          Feeding, sleeping and attacking each count once.
        </p>
        <p>
          Watch quietly · Face a bug eating or asleep within 18 m. Sneak (Q) and stand still for 2s. For an attack,
          guard your partner on impact or dodge through a strike. Each new note widens that species’ green window.
        </p>
        <p>
          After the timecard and sample, follow any listed signs. Use Study (E) within 5 m of each one.
          Those clues also count toward catching that bug.
        </p>
        <p>
          Use Track to follow one species. Break its defense and get within 7 m. Tag (G) releases it for free.
          Catch (C) uses your selected jar. The inspector’s millipede gets a free jar on every try.
        </p>
        <p>
          A rescue costs you every sample, supply, catch and canister still in your pack. Tags, notes, signs, timecards
          and everything delivered to camp stay yours.
        </p>
      </details>
      <Jar s={s} send={send} />
      <section>
        <h3>
          {supplement === 'undergrowth' ? 'Undergrowth' : supplement === 'deepStrata' ? 'Deep Strata' : supplement === 'legendaryTitans' ? 'Legendary Titans' : 'Local bugs'} · {list.filter((a) => h.book.includes(a.id)).length}/{list.length} home
        </h3>
        {list.map((a) => {
          const id = a.id,
            caught = h.book.includes(id),
            seen = h.seen.includes(id);
          const hidden = isTunedAnomaly(id) && !h.tuned;
          const forecast = !available(id, s) && h.tier >= 3 ? nextWindow(id, s, s.time) : null;
          const notes = h.notes?.[id] || [];
          const sighting = h.sightings?.[id];
          const checks = research(h, id);
          const todo = checks.find((step) => !step.done);
          const tracking = h.pin === id;
          const ready = !first && !todo;
          const tagged = h.tagged.includes(id);
          return (
            <div key={id} className="ev-entry ev-species" data-species={id}>
              <div>
                <b>
                  {caught ? '✓ ' : ''}
                  {hidden ? 'Unknown Relic' : a.name}
                </b>
                {!hidden && ' · Relic · ' + RARITY[collectionRarity(id)].name}
                {supplement ? ' · ' + regions[a.area] : undergrowth.includes(id) ? ' · Undergrowth' : deepStrata.includes(id) ? ' · Deep Strata' : legendaryTitans.includes(id) && ' · Legendary'}
                {!hidden && flightProfile(id) && ' · Flies'}
                {hidden ? (
                  <small>Tune a blue crystal with the tier IV receiver.</small>
                ) : (
                  <>
                    <small>
                      {a.condition || 'Resident'}
                      {forecast ? ' · next in ' + forecast + ' min' : !available(id, s) ? ' · dormant' : ''}
                      {' · '}
                      {sealsNeeded(id)} {a.rank ? 'seals' : 'seal'}
                    </small>
                    {tracking && !s.guide && <small>No fresh tracks. Check conditions or return later.</small>}
                    <details>
                      <summary className={ready ? 'done' : ''}>
                        {ready
                          ? 'Research complete'
                          : todo
                            ? 'Next · ' + todo.label
                            : 'Studied · finish first crossing'}
                      </summary>
                      {sighting && (
                        <small>
                          Longest sighting · {sighting.cm} cm · {regions[sighting.area]}
                          <br />
                          {[sizeName(sighting), sighting.mark, 'Field ID ' + sighting.code].filter(Boolean).join(' · ')}
                        </small>
                      )}
                      {!caught && <Checklist steps={checks.map(({ done, label }) => [done, label])} />}
                      {caught && <small>Already home. No repeat research needed.</small>}
                      <small>{seen || !a.rank ? a.tell : 'Track the gold diamond. Study each sign within 5 m.'}</small>
                      <small className="ev-notes">
                        {notes.includes('feed') || h.lead === id || h.trails[id] > 0
                          ? tip(id)
                          : 'Sneak (Q) to watch a meal or nap. Guard or dodge a strike to study it.'}
                        {notes.length > 0 && (
                          <span>
                            {notes.map((k) => noteTypes[k]).join(' · ')} · +{notes.length * noteBonusMs} ms on green
                            {notes.includes('strike') &&
                              ' · ' +
                                openingSeconds(a).toFixed(2) +
                                's opening' +
                                (a.rank === 2 ? ' after the second hit' : ' after a hit')}
                          </span>
                        )}
                      </small>
                    </details>
                  </>
                )}
              </div>
              {!hidden && (
                <div>
                  {(seen || caught || tagged) && (
                    <button
                      data-act="journal-card"
                      onClick={() =>
                        inspect({
                          species: id,
                          specimen: h.records?.[id],
                          shiny: h.records?.[id]?.shiny,
                        })
                      }
                    >
                      Bug card
                    </button>
                  )}
                  <button
                    data-pin={id}
                    aria-pressed={tracking}
                    onClick={() => {
                      send({ act: 'pin', species: tracking ? '' : id });
                      onClose();
                    }}
                  >
                    {tracking ? 'Stop' : 'Track'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </section>
      {!!h.keepsakes?.length && (
        <details className="ev-how">
          <summary>The other shift · {h.keepsakes.length}/{keepsakes.length}</summary>
          {keepsakes.filter((k) => h.keepsakes.includes(k.id)).map((k) => (
            <p key={k.id}><b>{k.name}</b> — {k.text}</p>
          ))}
          {h.keepsakes.length === keepsakes.length && <p>For once, you followed him home.</p>}
        </details>
      )}
      <NaturalHistory {...{ s, send, onClose }} />
      <TraceLog {...{ s, send, onClose, cue }} />
      <DinoLog h={h} send={send} onClose={onClose} />
      <DiveLog h={h} send={send} onClose={onClose} />
    </>
  );
}

function Bait({ s, send, onClose }) {
  const h = s.home;
  const focus = h.pin || h.lead;
  const current = s.lure;
  return (
    <>
      <h2>{current ? 'Bait out · ' + Math.ceil(current.until - s.time) + 's' : 'Set bait here'}</h2>
      <small>Loose supplies · {supplies(s.items)}</small>
      <p>
        One dish draws nearby bugs for {lureSeconds} seconds within {lureRadius} m. Anyone can follow the scent.
      </p>
      {focus && (h.notes?.[focus]?.includes('feed') || h.lead === focus || h.trails[focus] > 0) && (
        <p>
          {species[focus].name} · {tip(focus)}
        </p>
      )}
      {Object.entries(recipes).map(([kind, parts]) => {
        const missing = parts.filter((k) => !s.items[k]);
        const names = Object.keys(species).filter(
          (id) => baitFor(id) === kind && (h.notes?.[id]?.includes('feed') || h.lead === id || h.trails[id] > 0)
        );
        return (
          <div className="ev-entry ev-bait" key={kind}>
            <div>
              <b>{kind[0].toUpperCase() + kind.slice(1)}</b> · 1 {parts.join(' + 1 ')}
              <small>
                {names.length
                  ? names.map((id) => species[id].name).join(' · ')
                  : {
                      pollen: 'Try near flowering plants.',
                      sap: 'Try near bark and spider silk.',
                      brine: 'Try on the shore.',
                    }[kind]}
              </small>
            </div>
            <button
              data-bait={kind}
              disabled={!!current || !!missing.length}
              onClick={() => {
                send({ act: 'bait', kind });
                onClose();
              }}
            >
              {current
                ? current.bait === kind
                  ? 'Placed'
                  : 'Wait'
                : missing.length
                  ? 'Need ' + missing.join(' + ')
                  : 'Place ' + kind}
            </button>
          </div>
        );
      })}
      <p>Sneak back, face a feeding bug within 18 m and stay still for two seconds.</p>
    </>
  );
}

function Medic({ s, me, send }) {
  const bug = me.partner;
  const healthy = !me.burned && me.hp === 100 && bug.hp === bug.maxHp;
  return (
    <div className="ev-medic">
      <img src="/bugcenter/hikari.webp" alt="" />
      <small>Medic tent · <span lang="ja">蛍野ヒカリ</span></small>
      <h2>Nurse Hikari</h2>
      <p aria-live="polite">
        {me.burned ? (s.healing ? 'Hold still — rinsing the acid burns now ♡' : 'Oh no! Acid geyser burns! Crawl right up to the tent and I’ll patch you up for free ♡')
          : healthy ? '元気いっぱいですね！ You’re both in perfect health ♡'
          : !bug.hp ? 'あら…… Those swirly eyes again. Up you get, little one ♪'
          : 'おかえりなさい！ Welcome back ♡ Which one of you bit the other?'}
      </p>
      <p>You · {me.hp}/100 HP<br />{bug.name} · {bug.hp}/{bug.maxHp} HP</p>
      {!healthy && (
        <>
          <button className="ev-bright" data-act="treat" disabled={(!me.burned && !s.canPayMedic) || !!me.duel || !!s.drill || !!s.healing}
            onClick={() => send({ act: 'medic' })}>
            {me.burned ? (s.healing ? 'Treating acid burns…' : 'Treat acid burns · Free') : 'Restore full HP · $' + medic.fee + ' total'}
          </button>
          {me.duel || s.drill ? <p>Finish your duel or practice first.</p> :
            !s.canPayMedic && <p>Short on cash? Return to the office and start a fresh trip for free.</p>}
        </>
      )}
    </div>
  );
}

// Leaving the kit or reaching camp disarms the confirmation.
function Evacuate({ send }) {
  const [confirm, ask] = useState(false);
  if (!confirm) return (
    <button data-act="evacuate" onClick={() => ask(true)}>Emergency evacuation</button>
  );
  return (
    <div>
      <p className="ev-warning" role="alert">
        Leave the entire pack behind? Your partner, journal and camp deposits are safe.
      </p>
      <button autoFocus data-act="stay" onClick={() => ask(false)}>Stay here</button>
      <button data-act="leave-pack" onClick={() => send({ act: 'evacuate' })}>Lose pack and evacuate</button>
      <p>At the office, choose Surface to rejoin a table from the lobby.</p>
    </div>
  );
}

const kitIcons = {
  partner: 'M5 21V9a7 7 0 0 1 14 0v12z M9 6V2h6v4 M5 11h14 M9 15h6v4H9z M2 12v7h3 M22 12v7h-3',
  controls: 'M2 5h20v14H2z M6 9h1m3 0h1m3 0h1m3 0h.1 M6 12h1m3 0h1m3 0h1m3 0h.1 M8 15h8',
  settings: 'M3 6h7m4 0h7 M3 12h2m4 0h12 M3 18h11m4 0h3 M10 4h4v4h-4z M5 10h4v4H5z M14 16h4v4h-4z',
};
function KitLink({ section, title, detail, show }) {
  return (
    <button data-act={section} onClick={() => show(section)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d={kitIcons[section]} />
      </svg>
      {title}
      {detail && <small>{detail}</small>}
      <b aria-hidden="true">›</b>
    </button>
  );
}

export function Details({
  s,
  me,
  show,
  panel,
  onClose,
  send,
  place,
  preview,
  silent,
  toggle,
  inspect,
  replay,
  cue,
  face,
  options,
  adjust,
}) {
  const h = s.home,
    u = upgrades[h.tier],
    reason = missing(h);
  const tabs = {
    menu: 'Kit',
    map: 'Map',
    journal: 'Log',
    ...(s.safe ? { camp: 'Camp', build: 'Build' } : me.partner.hp && !s.hunt && !s.target && !me.swimming && !s.clearing ? { bait: 'Bait' } : {}),
  };
  const visitor = s.safe && panel.startsWith('visit:') && s.plots.find((a) => panel === 'visit:' + a.id);
  const notebook = panel === 'notebook';
  const tab = notebook ? 'journal' : visitor || (s.safe && panel === 'medic') || panel === 'stove' ? 'camp' : tabs[panel] ? panel : 'menu';
  const mark = (x, z) =>
    send({ act: 'waypoint', x: Math.max(-LIMIT, Math.min(LIMIT, x)), z: Math.max(-LIMIT, Math.min(LIMIT, z)) });
  return (
    <div
      className="ev-overlay"
      role="dialog"
      aria-label={notebook ? (h.notebook ? 'Inspector’s notebook' : 'Inspector’s log') : tabs[tab]}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <article key={panel} data-section={panel}>
        <header>
          {Object.entries(tabs).map(([k, v]) => (
            <button
              key={k}
              aria-pressed={k === tab}
              onClick={() => {
                place(null);
                show(k);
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
          {tab === 'bait' && <Bait {...{ s, send, onClose }} />}
          {tab === 'build' && <Builder {...{ s, send, place, preview }} />}
          {visitor && <Visitor site={visitor} inspect={inspect} />}
          {s.safe && panel === 'medic' && <Medic {...{ s, me, send }} />}
          {tab === 'camp' && !visitor && panel !== 'medic' && (
            <>
              <small>
                Site {s.slot + 1} · Tier {h.tier} · {h.book.length}/{totalSpecies} species · {h.areas.length}/
                {regions.length} regions
              </small>
              <h2>{upgrades[h.tier - 1].name}</h2>
              <button data-act="medic" className={me.hp < 100 || me.partner.hp < me.partner.maxHp ? 'ev-bright' : ''}
                onClick={() => show('medic')}>Medic tent</button>
              {!me.duel && !s.drill && <button data-act="locker" aria-haspopup="dialog"
                onClick={() => show('locker')}>Miner locker</button>}
              <button className="ev-bright" onClick={() => face(plots[s.slot])}>
                Face my tent
              </button>
              {panel === 'stove' && <Cookfire {...{ s, send }} />}
              <ReturnSlip trip={h.lastTrip} />
              <details className="ev-fold">
                <summary>Training & care</summary>
                <Training {...{ s, me, send, onClose }} />
                <Dressing {...{ s, me, send, onClose }} />
              </details>
              <details className="ev-fold">
                <summary>Supplies & upgrades</summary>
                <p>{upgrades[h.tier - 1].bonus}</p>
                <p>{supplies(h.stock)}</p>
                <Jar s={s} send={send} />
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
              </details>
              <details className="ev-fold" open={!!s.acid || !!h.acid || !!h.lastShipment}>
                <summary>First Acid · {!(h.acid || s.acid) && 'from '}${(h.acid ? drillArmValue(h.acid.value, h.acid.drill) : s.acid ? drillArmValue(s.acid.value, s.acid.drill) : drillArmValue(firstAcidValue(me.partner), s.drillArm && !!me.partner?.hp)).toLocaleString('en-US')} per canister</summary>
                {h.acid ? (
                  <p>
                    {h.acid.loaded
                      ? 'Cart loaded. Send it through the portal.'
                      : 'Canister secured. Load the cart by the lift.'}
                  </p>
                ) : s.acid ? (
                  <p>Still in your pack. Reach the cart by the lift to secure it.</p>
                ) : (
                  <>
                    <p>A natural passage links this valley to Shaft 13, 63 million years apart. The clock keeps it open both ways. Heeshee built it to haul First Acid.</p>
                    <p>Choose Find acid to send your bug ahead. Hold Mine at a green seep. Farther runs pay more. Reach the cart alive, then load it and send it home.</p>
                  </>
                )}
                {h.lastShipment && <small>Last shipment · +${h.lastShipment.value.toLocaleString('en-US')} paid</small>}
                <button onClick={() => face(acidCart)}>Face cart</button>
              </details>
              <details className="ev-fold">
                <summary>Inspector’s tailings box</summary>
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
              </details>
              {panel !== 'stove' && <details className="ev-fold">
                <summary>Cookfire</summary>
                <Cookfire {...{ s, send }} />
              </details>}
              <details className="ev-fold">
                <summary>Exhibits & tents</summary>
                {!!h.book.length && (
                  <p>
                    Pick your lead specimen. Build up to three pens to show more. Tap a displayed bug or walk up and press
                    E to see its card.
                  </p>
                )}
                {!h.book.length && <p>Bring your first catch across the gold line on the map to secure it.</p>}
                {h.book.map((id) => (
                  <button key={id} aria-pressed={h.display === id} onClick={() => send({ act: 'display', species: id })}>
                    {species[id].name}
                    {h.records?.[id] ? ' · ' + h.records[id].cm + ' cm' : ''}
                  </button>
                ))}
                <Outpost {...{ s, send, face, inspect }} />
              </details>
              <p role="status">{s.notice}</p>
            </>
          )}
          {tab === 'map' && (
            <div className="ev-split">
              <div>
                <Radar big s={s} me={me} mark={mark} />
                <small>Tap to mark · ✓ Visited</small>
                <div>
                  <button onClick={() => mark(me.x, me.z)}>Mark here</button>
                  {h.waypoint && <button onClick={() => send({ act: 'waypoint', clear: true })}>Clear marker</button>}
                </div>
              </div>
              <div>
                <h2>The Lost Valley</h2>
                <p>Start in the meadow and nearby jungle. Farther out, expect stronger bugs and more predators.</p>
                <details className="ev-haunts">
                  <summary>Landmarks · Set a course</summary>
                  {haunts.map((site) => (
                    <div key={site.id}>
                      <button onClick={() => mark(site.x, site.z)} data-site={site.id}
                        aria-pressed={h.waypoint?.x === site.x && h.waypoint?.z === site.z}>{site.name}</button>
                      <small>{site.hint}</small>
                    </div>
                  ))}
                </details>
                <FieldWeather s={s} me={me} forecast={s.safe || h.tier >= 3} />
                {s.guide && <p>◆ {s.guide.label} · tap the arrow to face it</p>}
                <p>Gold ring · Base camp<br />Pale blue · Wade<br />Deep blue · Swim, watch for sharks</p>
                <details className="ev-haunts">
                  <summary>Map symbols</summary>
                  <p>
                    Orange dots · Wildlife<br />Violet · Miners<br />Pink · Field recordings<br />
                    Green drop · First Acid<br />Yellow · Timecards in amber<br />
                    Mint · Natural traces<br />Orange lines · Lava
                  </p>
                </details>
                {h.cards.includes(3) && <p>A stone seat overlooks Red Gorge about 230 m northeast of camp.</p>}
                <p>{h.notebook ? 'County route · 1 Boot Marsh · 2 Amberwood · 3 Dead Sea' : '▲ County lamp · Just past the north rails'}</p>
                <small>Pick a region in the journal to follow its survey markers.</small>
              </div>
            </div>
          )}
          {notebook && (
            <>
              {h.notebook && (
                <>
                  <Notebook h={h} />
                  <details className="ev-fold"><summary>First catch tips</summary><FirstCatchTips /></details>
                </>
              )}
              <Casebook {...{ s, send, onClose }} />
              {h.inspector && (
                <section>
                  <h3>Final report · Shaft 13</h3>
                  <p>Under the seat, the Inspector’s signed finding. All 33 shell patterns match the specimens in your book.</p>
                  <p>“I find that Foreman Heeshee Mazode knowingly ordered an occupied nursery bulldozed for the First Acid machinery. Jafar and Osama Kash carried out the order.”</p>
                  <p>Under <s>NO OCCUPANTS</s> he wrote <b>THOUSANDS</b>. The pencil tore through all three copies. The switchman’s objection is stapled to the back.</p>
                  <p>Filed with the county · 33 witnesses<br />Inspector 013 · IN 3 AUG 1994 · OUT —</p>
                </section>
              )}
              {!!h.cards.length && (
                <details className="ev-fold">
                  <summary>Timecards · {h.cards.length}/{cards.length}</summary>
                  {h.cards.map(i => <p key={i}>{cards[i]}</p>)}
                </details>
              )}
              <button onClick={() => show('journal')}>Back to Log</button>
              <button onClick={() => show('map')}>Survey map</button>
            </>
          )}
          {tab === 'journal' && !notebook && <Journal {...{ s, send, inspect, onClose, cue, show }} />}
          {tab === 'menu' && (
            panel === 'settings' ? <KitSettings {...{ options, adjust, toggle, silent }} /> :
            panel === 'controls' ? <Controls notebook={h.notebook} /> :
            panel === 'partner' ? (
              <>
                <h2>{me.partner.name}</h2>
                <b>{me.partner.power}</b> · {powers[me.partner.type]?.[1]}
                <Companion {...{ s, me, send, onClose }} />
                {!s.safe && <Dressing {...{ s, me, send, onClose }} />}
                <Jar s={s} send={send} />
                {(!s.safe || s.acid) && (
                  <>
                    <h3>Unsecured pack</h3>
                    <p>{supplies(s.items) || 'No loose supplies'}</p>
                    {s.acid && <p>First Acid · ${drillArmValue(s.acid.value, s.acid.drill).toLocaleString('en-US')} at the cart</p>}
                    {!!s.samples?.length && <p>Samples · {s.samples.map(a => regions[a]).join(', ')}</p>}
                    {s.haul.map(a => <p key={a.id}>{a.shiny ? '✦ ' : ''}{species[a.species].name} · Lv {a.level}</p>)}
                  </>
                )}
              </>
            ) : (
              <div className="ev-kit">
                <small>SHAFT 13 · {s.safe ? 'SITE ' + (s.slot + 1) : 'IN THE FIELD'}</small>
                <h2>{s.safe ? 'Base camp' : 'Field kit'}</h2>
                {!s.safe && <p className="ev-warning">{s.acid ? 'Take First Acid to the cart by the lift.' : 'Time is running. Bring your pack back to camp to keep it.'}</p>}
                {h.notebook && <NotebookLink show={show} h={h} />}
                <div className="ev-kit-links">
                  <KitLink section="partner" show={show} title="Partner & pack" detail={me.partner.name} />
                  <KitLink section="controls" show={show} title="Controls & tips" />
                  <KitLink section="settings" show={show} title="Sound & display" />
                </div>
                <div className="ev-kit-exit">
                  {s.safe && s.acid ? (
                    <button onClick={() => face(acidCart)}>Face cart to secure First Acid (${drillArmValue(s.acid.value, s.acid.drill).toLocaleString('en-US')})</button>
                  ) : s.safe ? (
                    <>
                      {s.home.acid && (
                        <button className="ev-bright" onClick={() => face(acidCart)}>
                          Face cart · Load &amp; send (${drillArmValue(s.home.acid.value, s.home.acid.drill).toLocaleString('en-US')})
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (
                            s.home.acid &&
                            !window.confirm(
                              'You still have $' +
                                drillArmValue(s.home.acid.value, s.home.acid.drill).toLocaleString('en-US') +
                                ' of First Acid waiting at the Mine Cart. Return to the office without shipping it? (It stays safe at the cart until you send it.)'
                            )
                          )
                            return;
                          send({ act: 'exit' });
                        }}
                      >
                        Return to office
                      </button>
                      {!me.duel && !s.invite && (
                        <button onClick={replay} data-test="arrival-replay">Replay arrival</button>
                      )}
                    </>
                  ) : <Evacuate send={send} />}
                </div>
                {!s.safe && <small>Closing the page leaves you exposed for 20 seconds.</small>}
              </div>
            )
          )}
        </div>
      </article>
    </div>
  );
}
