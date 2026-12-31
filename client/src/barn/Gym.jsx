// The Bug Gym: a room of the Barn. Pick a standing bug, read its condition, pick a path. The server decides every
// number (POST /api/barn/gym, server/engine/gym.js); this page only draws them. One screen, no scrolling, on a phone:
// after a session its result takes the place of the machines (Back to gym brings them back), so the two never share the space.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api.js';
import { money } from '../util.js';
import { navigate } from '../App.jsx';
import { BY_ID } from '../../../server/engine/creatures.js';
import { PATHS, PATH_IDS, ROID_POWER, GEAR, nextGymMidnight, workoutXp } from '../../../server/engine/gym.js';

const GEAR_FX = {
  salts: '85% sharp spar',
  prework: '+50% Training gain',
  mask: '+50% XP · +1.5% cardio',
  banana: '½ mood drain',
  brace: 'Double Shift −30 energy',
  glp1: '2× Juice fade · +5% HP',
  sweatband: '+50% Cool Down',
};
import { drawBug } from './sprite.js';
import { GymPix } from './GymPix.jsx';
import { sfx } from './sfx.js';
import { statRows } from './bugStats.js';
import { StatNote } from './StatSheet.jsx';
import { BugName, RealName, BugFacts } from './BugChip.jsx';
import './gym.css';

const pct = (v) => `${Math.round(v * 100)}%`;
const plusPct = (v) => `+${+(v * 100).toFixed(1)}%`;
/** The daily lock's countdown: "17h 42m", then "41m 09s" in the last hour, then "9s". */
const until = (ms) => {
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  const m = Math.ceil(s / 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};
const lockOf = (x, b, now) => Math.max(0, b.serverNow + (x.gym?.readyIn || 0) - now);
const mins = (ms) => { const m = Math.ceil(ms / 60e3); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const sign = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
/** What each machine does, in one line: the numbers are the server's (engine/gym.js), so the page cannot drift from them. */
const EFFECT = {
  clean: () => `${plusPct(PATHS.clean.fit)} training · mood ${sign(PATHS.clean.needs.mood)}`,
  spar: (level, mask) => `${plusPct(PATHS.spar.rough.fit)}–${plusPct(PATHS.spar.sharp.fit).slice(1)} training · ${sparXp(level, mask)}`,
  overwork: () => `${plusPct(PATHS.overwork.fit)} training · mood ${sign(PATHS.overwork.needs.mood)}`,
  roids: () => `juice +${PATHS.roids.roid} · MOOD ${sign(PATHS.roids.needs.mood)}`,
  cooldown: () => `juice ${sign(PATHS.cooldown.roid)} · mood ${sign(PATHS.cooldown.needs.mood)}`,
};
/** The Sparring Pit's XP as this bug would get it now: after the Breathing Mask and the level fade (engine/gym.js workoutXp). */
const sparXp = (level, mask) => { const x = workoutXp('spar', level, mask); return x.rough === x.sharp ? `${x.rough} XP` : `${x.rough}–${x.sharp} XP`; };
const TONE = { clean: 'ok', spar: 'ok', overwork: 'warn', roids: 'bad', cooldown: 'calm' };
/** The coach, when nothing has happened yet. */
const COACH = ['The coach is eating a raw egg. He nods at the machines.', 'Somebody has written NO PAIN on the mirror. Somebody else has added "please".', 'A rope hangs from the rafters. Nobody has ever climbed it.'];
const LINES = {
  clean: (n) => `${n} does laps of the water trough. Nobody claps. It feels good anyway.`,
  sharp: (n) => `${n} boxes a woodlouse for three rounds and wins all of them on points. Crisp.`,
  rough: (n) => `${n} and a woodlouse roll around in the sawdust. Nobody is sure who won. Lessons were learned.`,
  overwork: (n) => `${n} does a second shift on the bench. Then a third. Its antennae are shaking.`,
  roids: (n) => `${n} drinks the vial. Its shell bulges. It looks at you like it has never met you.`,
  cooldown: (n) => `${n} sits in an ice bath and talks about its childhood. The edge comes off.`,
};

export const canTrain = (bug) => bug?.stage === 'creature' && !bug.fainted && !bug.sick && !bug.taken && !bug.heesheeHeld;

function Sprite({ bug }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, kind = BY_ID[bug.species]; if (!c || !kind) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = 120 * dpr; c.height = 96 * dpr;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    drawBug(x, kind, { w: c.width, h: c.height, still: true, style: bug.style, level: bug.level });
  }, [bug.species, bug.level, JSON.stringify(bug.style || null)]);
  if (bug.species === 'steeze') return <img className="gym-sprite" src={(bug.evo || bug.style?.evo || 0) >= 1 ? '/api/steeze-evo.png' : '/api/steeze.png'} alt="" />;
  return <canvas ref={ref} className="gym-sprite" aria-hidden="true" />;
}

function Meter({ label, value, max = 100, tone = '', from, text, test, onNote }) {
  const w = Math.max(0, Math.min(100, (value / max) * 100)), was = from != null ? Math.max(0, Math.min(100, (from / max) * 100)) : null;
  return <div className={`gym-meter ${tone}`} data-test={test}>
    {onNote ? <button type="button" className="gym-meter-label gym-note-btn" onClick={onNote} aria-haspopup="dialog">{label}</button> : <span className="gym-meter-label">{label}</span>}
    <div className="gym-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      {was != null && was > w && <b className="gym-bar-lost" style={{ left: `${w}%`, width: `${was - w}%` }} />}
      <i style={{ width: `${w}%` }} />
    </div>
    <span className="gym-meter-val num">{text ?? Math.round(value)}</span>
  </div>;
}

/** The session that just happened: what it did, with the mood change as big as it deserves. */
function Result({ r, onClose }) {
  const back = useRef(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, [r]);
  const mood = r.delta.mood, power = r.change.power, energy = r.delta.energy || 0, tanked = mood <= -25;
  const line = (LINES[r.outcome || r.path] || LINES.clean)(r.bugName);
  return <div className={`gym-result ${TONE[r.path]}${tanked ? ' tanked' : ''}`} role="status" data-test="gym-result" data-path={r.path}>
    <div className="gym-result-top"><p className="gym-result-line">{line}</p><button className="btn small ghost gym-result-x" onClick={onClose} aria-label="Back to gym" data-test="gym-result-x">✕</button></div>
    <div className="gym-deltas">
      <span className={`gym-delta mood${mood < 0 ? ' down' : ' up'}`} data-test="gym-mood-delta"><small>Mood</small><b>{sign(mood)}</b><em className="num">{r.before.needs.mood} → {r.after.needs.mood}</em></span>
      <span className={`gym-delta power${power > 0 ? ' up' : power < 0 ? ' down' : ''}`} data-test="gym-power-delta"><small>Damage</small><b>{power >= 0 ? '+' : '−'}{Math.abs(+(power * 100).toFixed(1))}%</b><em className="num">{plusPct(r.after.power)} now</em></span>
      <span className={`gym-delta energy${energy < 0 ? ' down' : energy > 0 ? ' up' : ''}`} data-test="gym-energy-delta"><small>Energy</small><b>{sign(energy)}</b><em className="num">{r.before.energy} → {r.after.energy}</em></span>
      {r.after.rage > 0 || r.before.rage > 0 ? <span className={`gym-delta rage${r.after.rage > r.before.rage ? ' down' : ' up'}`} data-test="gym-rage-delta"><small>Roid rage</small><b>{pct(r.after.rage)}</b><em className="num">was {pct(r.before.rage)}</em></span>
        : <span className="gym-delta xp up"><small>XP</small><b>+{r.xp}</b><em className="num">{r.cost ? money(r.cost) : 'free'}</em></span>}
    </div>
    {!!r.helped?.length && <p className="gym-result-gear" data-test="gym-result-gear">{r.helped.map((h) => <span key={h.id}><GymPix name={h.id} size={16} /> {h.name}: {h.what}</span>)}</p>}
    {r.path === 'roids' && <p className="gym-result-warn" data-test="gym-roid-warn">Roid rage {pct(r.after.rage)}: it may kill what it knocks out in the mines before you can jar it. It will also stop listening now and then: flexing through a turn in a fight, stopping dead as a guide.</p>}
    <button ref={back} className="btn primary gym-back" onClick={onClose} data-test="gym-back">Back to gym</button>
  </div>;
}

export default function Gym({ b, sel, busy, act, take, now }) {
  const bugs = (b.stable?.bugs || []).filter(canTrain);
  const [pick, setPick] = useState(() => (bugs.some((bug) => bug.id === sel) ? sel : bugs[0]?.id ?? null));
  const [result, setResult] = useState(null);
  const [note, setNote] = useState(null); // which stat's note is open
  const [coach] = useState(() => COACH[Math.floor(Math.random() * COACH.length)]);
  const bug = bugs.find((x) => x.id === pick) || bugs[0] || null;
  if (!bug) return <div className="gym gym-empty" data-test="gym"><p className="gym-sign" aria-hidden="true">GYM</p><p>Nobody fit to train. A bug has to be hatched, standing and here.</p></div>;
  const g = bug.gym || { power: 0, fit: 0, roid: 0, energy: 100, mineSpeed: 1, rage: 0, cool: {} };
  const rows = statRows(bug);
  const energyOf = (id) => (id === 'overwork' && g.gear?.brace ? GEAR.brace.overworkEnergy : Math.round((PATHS[id].energy || 0) * (id === 'cooldown' && g.gear?.sweatband ? GEAR.sweatband.flush : 1)));
  const fresh = result && result.bug === bug.id ? result : null;
  const train = (path) => act(async () => {
    const r = await api('POST', '/barn/gym', { path, bug: bug.id });
    take(r); setResult(r.gym);
    if (path === 'roids') sfx.nope?.(); else sfx.play?.();
  });
  const cdLeft = (id) => Math.max(0, b.serverNow + (g.cool?.[id] || 0) - now);
  const lock = lockOf(bug, b, now);
  const untilMidnight = Number(g.readyAt) === nextGymMidnight(g.last?.at || b.serverNow);
  // gym gear on this bug: tiny icons with days left (and a creatine scoop waiting, or the shorter lock it set)
  const maskOn = !!(g.gear?.mask && b.serverNow + g.gear.mask > now);
  const gear = [...Object.entries(g.gear || {}).filter(([id, ms]) => GEAR[id] && b.serverNow + ms > now).map(([id, ms]) => [id, GEAR[id].name, `${Math.max(1, Math.ceil((b.serverNow + ms - now) / 86400e3))}d`]),
    ...(g.creatine ? [['creatine', 'Creatine: in its next workout', 'next']] : g.short ? [['creatine', untilMidnight ? 'Creatine: until midnight PT' : 'Creatine: 12 hour lock', untilMidnight ? 'PT' : '12h']] : [])];
  return <div className={`gym${g.juiced ? ' juiced' : ''}${fresh ? ' showing' : ''}${gear.length ? ' geared' : ''}`} data-test="gym">
    {bugs.length > 1 && <div className="gym-pick" role="group" aria-label="Who trains">
      {bugs.map((x) => <button key={x.id} className={`gym-chip${x.id === bug.id ? ' on' : ''}${x.gym?.juiced ? ' juiced' : ''}`} aria-pressed={x.id === bug.id} onClick={() => { setPick(x.id); setResult(null); }} data-test="gym-pick">
        <BugName bug={x}>{x.partner && <b aria-label="Partner">★ </b>}</BugName><RealName bug={x} /><BugFacts bug={x}>{x.gym?.juiced ? <i className="gym-chip-dot" aria-label="juiced" title="Juiced" /> : null}</BugFacts>
      </button>)}
    </div>}
    <section className="gym-bug" data-test="gym-bug">
      <div className="gym-portrait">
        <Sprite bug={bug} />
        {g.juiced && <span className="gym-badge roid" data-test="gym-juiced"><GymPix name="roids" size={16} /> JUICED</span>}
        {!g.juiced && g.tired && <span className="gym-badge strain" data-test="gym-tired">TIRED</span>}
      </div>
      <div className="gym-id">
        <h2 className="gym-name" data-test="gym-name">{bug.name}</h2>
        <p className="gym-kind small">{bug.speciesName} · <b>Lv {bug.level}</b>{bug.maxHp ? <> · <span className="num">{bug.hp}/{bug.maxHp} HP</span></> : null}{bug.evo ? ` · Stage ${bug.evo === 2 ? 'III' : 'II'}` : ''}</p>
        {gear.length > 0 && <div className="gym-gear" aria-label="Gym supplements" data-test="gym-gear">{gear.map(([id, name, left]) => <span key={id} className="gym-gear-chip" data-test="gym-gear-item"><GymPix name={id} size={16} /><b>{GEAR[id]?.name || name}</b> · {left}{GEAR_FX[id] ? ` · ${GEAR_FX[id]}` : ''}</span>)}</div>}
        <p className="gym-power" data-test="gym-power"><b className="num">{plusPct(g.power)}</b><small> damage from the gym{g.bulk ? ` · ${plusPct(g.bulk)} HP` : ''} · </small><button type="button" className="linklike small" onClick={() => navigate(`/store?dept=bugs&cat=gymgear&bug=${bug.id}`)} data-test="gym-store-gear">Supplements →</button></p>
      </div>
      <div className="gym-meters">
        <Meter label="Mood" value={bug.needs.mood} from={fresh?.before.needs.mood} tone={bug.needs.mood < 30 ? 'low' : ''} test="gym-mood" onNote={() => setNote('mood')} />
        <Meter label="Energy" value={g.energy} from={fresh?.before.energy} tone={g.tired ? 'low' : ''} test="gym-energy" onNote={() => setNote('energy')} />
        <div className="gym-stats">
          <button type="button" onClick={() => setNote('training')} aria-haspopup="dialog" data-test="gym-training"><small>Training{g.fade?.in === 0 ? ' · slipping' : ''}</small><b className={`num${g.fade?.in === 0 ? ' warn' : ''}`}>{plusPct(g.fit)}</b></button>
          <button type="button" onClick={() => setNote('juice')} aria-haspopup="dialog" data-test="gym-juice"><small>Juice</small><b className={`num${g.roid > 0 ? ' bad' : ''}`}>{g.roid}</b></button>
          <button type="button" onClick={() => setNote(rows.rage ? 'rage' : 'juice')} aria-haspopup="dialog" data-test="gym-rage" className={g.rage >= 0.3 ? 'rage-hot' : ''}><small>Roid rage</small><b className={`num${g.rage > 0 ? ' bad' : ''}`}>{pct(g.rage)}</b></button>
        </div>
      </div>
    </section>
    {fresh ? <Result r={fresh} onClose={() => setResult(null)} /> : <>
    {lock > 0
      ? <p className="gym-lock" data-test="gym-lock"><span>Next workout in <b className="num">{until(lock)}</b></span><small>midnight PT</small></p>
      : <p className="gym-coach small muted">{coach}</p>}
    <div className={`gym-paths${lock > 0 ? ' locked' : ''}`} role="group" aria-label="Training" aria-disabled={lock > 0 || undefined} data-test="gym-paths">
      {PATH_IDS.map((id) => { const p = PATHS[id], cd = cdLeft(id), poor = p.cost > (b.bankroll ?? 0), e = energyOf(id), spent = e < 0 && g.energy < -e;
        return <button key={id} className={`gym-path ${TONE[id]}`} disabled={busy || lock > 0 || cd > 0 || poor || spent} onClick={() => train(id)} data-test={`gym-${id}`}>
          <b><GymPix name={id} size={16} />{p.name}</b>
          <span className="gym-path-fx">{EFFECT[id](bug.level, maskOn)}</span>
          <small>{lock > 0 ? (p.cost ? money(p.cost) : 'free') : cd > 0 ? `rests ${mins(cd)}` : spent ? `too tired: needs ${-e} energy` : poor ? `need ${money(p.cost)}` : `${e ? `energy ${sign(e)} · ` : ''}${p.cost ? money(p.cost) : 'free'}`}</small>
        </button>; })}
    </div>
    </>}
    {note && rows[note] && createPortal(<div className="barn-meal-sheet" role="dialog" aria-modal="true" aria-label={rows[note].name} data-test="gym-note" onClick={() => setNote(null)}>
      <div className="panel" onClick={(e) => e.stopPropagation()}>
        <h2>{rows[note].name} <span className="num">{rows[note].value}</span></h2>
        <StatNote row={rows[note]} />
        <div className="barn-row"><button type="button" className="btn" autoFocus onClick={() => setNote(null)}>Close</button></div>
      </div>
    </div>, document.body)}
  </div>;
}
