// The Barn: your stalls of eggs and bugs, one of them your partner. Everything shown here comes from the server (GET /api/barn);
// the page only draws it and asks the server to feed, play or clean. Care scrolls on small screens.
// v33: residents are real bugs drawn as pixel sprites, with a paged "Field notes" sheet; neglect warnings; a gravestone.
import GuideKeepsakes from './GuideKeepsakes.jsx';
import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, refreshSession, useSession } from '../api.js';
import { money } from '../util.js';
import { SignIn } from '../Home.jsx';
import { goToMines } from '../App.jsx';
import { BY_ID, LEVEL_CAP, formOf } from '../../../server/engine/creatures.js';
import { STANCES, LOADOUT_MAX } from '../../../server/engine/bug-combat.js';
import { evolutionName } from '../../../server/engine/bug-nicknames.js';
import { drawEgg, drawFossil } from './draw.js';
import { drawBug, drawGrave, youngForm } from './sprite.js';
import { voice, sfx, setSound } from './sfx.js';
import Bout from './Bout.jsx';
import { mergeFight } from './liveFight.js';
import Ring from './Ring.jsx';
import FightFx from './FightFx.jsx';
import BugCard, { TypeChip, STAGES, VarietyNote } from './BugCard.jsx';
import { BugName, RealName, BugFacts } from './BugChip.jsx';
import EvoBadge from './evoBadge.js';
import { readyLine, newFormsOf, evoNewsLine, dyingLine } from './evoNotes.js';
import FactCard from './FactCard.jsx';
import { varietyFor } from '../../../server/engine/variety.js';
import { TYPES, RARITY, typeOf, rarityOf, isValleySpecies, isRarePlus } from '../../../server/engine/bug-types.js';
import { collectionRarity } from '../../../server/valley/catalog.js';
import { DEX_ORDER, DEX_TIERS } from './dexOrder.js';
import Dizzy from './Dizzy.jsx';
import Circuit from './Circuit.jsx';
import Gym from './Gym.jsx';
import StatSheet from './StatSheet.jsx';
import { statRows } from './bugStats.js';
import Trades from './Trades.jsx';
import Spar from './Spar.jsx';
import { LORE, loreLine } from '../../../server/engine/lore.js';
import { isSteeze, careLabel, steezeCareLine } from '../../../server/engine/steeze.js';
import { navigate } from '../App.jsx';
import { readBarnUrl, barnUrl } from './circuitNav.js';
import { foodEffect, fedMessage, lunchLabel } from '../store/foodCopy.js';
import BarnThought, { careThought } from './BarnThought.jsx';
import { waryCareLine } from './waryCare.js';
import './barn.css';
import { FarmControls, FarmResultsSummary, useFarmOrganize, useFarmScroll } from './FarmOrganize.jsx';
import { farmFacts } from './farmOrganize.js';

const BugCenter = lazy(() => import('../bugcenter/BugCenter.jsx'));

const SOUND_KEY = 'bba.barnSound';
const left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`; };
const NEED = { hunger: 'Fed', mood: 'Mood' };
const ACT = { feed: ['Feed', 'free'], play: ['Play', 'free'] };
const WARN = ['', 'is hungry. It has not been fed in a week.', 'is getting weak from hunger. Feed it soon.', 'is close to starving. Feed it today.'];
const SHEET = [['range', 'Where'], ['size', 'Size'], ['diet', 'Eats'], ['life', 'Life cycle'], ['conservation', 'Status']];
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
/** The bug's field notes, in pages that always fit (no scrolling): the sheet, then the facts two at a time. */
/** Field notes: the sheet rows, the facts and the sources, packed into pages that fit the space actually there
 * (measured, so long entries on a short phone-sideways screen get more pages instead of being clipped). */
function Notes({ bug }) {
  const [pg, setPg] = useState(0);
  const items = [...SHEET.filter(([k]) => bug[k]).map(([k, l]) => ({ t: 's', k, l })), ...bug.facts.map((f, i) => ({ t: 'f', f, i })), { t: 'src' }];
  const box = useRef(null); const meas = useRef(null);
  const [pages, setPages] = useState(null);
  useLayoutEffect(() => {
    const el = box.current; const m = meas.current; if (!el || !m) return undefined;
    const pack = () => {
      const H = el.clientHeight; if (!H) return;
      const hs = [...m.children].map((c) => c.getBoundingClientRect().height); const gap = 5;
      const out = []; let cur = []; let used = 0;
      hs.forEach((h, i) => { const need = (cur.length ? gap : 0) + h; if (cur.length && used + need > H) { out.push(cur); cur = []; used = 0; } used += (cur.length ? gap : 0) + h; cur.push(i); });
      if (cur.length) out.push(cur);
      setPages((old) => (JSON.stringify(old) === JSON.stringify(out) ? old : out));
    };
    pack(); const ro = new ResizeObserver(pack); ro.observe(el); return () => ro.disconnect();
  }, [bug.id]);
  const list = pages || [items.map((_, i) => i)];
  const cur = list[Math.min(pg, list.length - 1)] || [];
  const one = (it, key) => it.t === 's' ? <dl key={key}><dt>{it.l}</dt><dd>{bug[it.k]}</dd></dl>
    : it.t === 'f' ? <ol key={key} start={it.i + 1}><li>{it.f}</li></ol>
    : <p key={key} className="barn-src muted">Sources: {bug.sources.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer">{host(u)}</a>)}</p>;
  return (
    <div className="barn-notes" id="barn-panel-notes" role="tabpanel" aria-labelledby="barn-tab-notes" data-test="barn-notes">
      <p className="barn-ledger-kicker small" data-test="bug-ledger-kicker">Bug Ledger{isValleySpecies(bug.id) ? ' · Relic · ' + RARITY[collectionRarity(bug.id)].name : rarityOf(bug.id) === 4 ? ' · Legendary' : ''}</p>
      <p className="barn-sci small"><i>{bug.sci}</i>{bug.genus ? ' (genus)' : ''} · {bug.order}</p>
      <div className="barn-page" ref={box} data-test="notes-page">
        {cur.map((i) => one(items[i], i))}
      </div>
      <div className="barn-measure-wrap" aria-hidden="true"><div className="barn-page barn-measure" ref={meas}>{items.map((it, i) => one(it, i))}</div></div>
      <div className="barn-pager">
        <button className="btn ghost small" onClick={() => setPg(Math.max(0, pg - 1))} disabled={pg === 0} aria-label="Previous page" data-test="notes-prev">‹</button>
        <span className="small num" data-test="notes-count">{Math.min(pg, list.length - 1) + 1} / {list.length}</span>
        <button className="btn ghost small" onClick={() => setPg(Math.min(list.length - 1, pg + 1))} disabled={pg >= list.length - 1} aria-label="Next page" data-test="notes-next">›</button>
      </div>
    </div>
  );
}

/** v75: the Bug Center door, an option inside the barn. Lit up when your bug needs it. */
function CenterDoor({ urgent }) {
  return <button className={`btn small ${urgent ? '' : 'ghost'} barn-center-door`} onClick={() => navigate('/barn/center')} title="Bug Center" data-test="barn-center" lang="ja">
    <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" shapeRendering="crispEdges"><rect x="1" y="3" width="10" height="8" fill="#fff" /><rect x="0" y="2" width="12" height="2" fill="#e65d70" /><rect x="5" y="5" width="2" height="5" fill="#e65d70" /><rect x="3.5" y="6.5" width="5" height="2" fill="#e65d70" /></svg>
    バグセンター</button>;
}

/** HP on the bug, Game Boy style. */
function HpTag({ pen }) {
  const pct = Math.max(0, Math.min(100, pen.health ?? 100));
  return <span className={`barn-hp${pen.fainted ? ' low' : ''}`} data-test="barn-hp" role="meter" aria-label={`${pen.name} health`} aria-valuemin={0} aria-valuemax={pen.maxHp} aria-valuenow={pen.hp}>
    <b>HP</b><span className="barn-hp-bar"><i style={{ width: `${pct}%` }} /></span><span className="num">{pen.hp}/{pen.maxHp}</span>
  </span>;
}

function SteezePic({ className, label, evo = 0 }) {
  const [ok, setOk] = useState(true);
  const src = Number(evo) >= 1 ? '/api/steeze-evo.png' : '/api/steeze.png';
  useEffect(() => { setOk(true); }, [src]);
  if (!ok) return <div className={`${className} steeze-missing`} aria-label={label}>{Number(evo) >= 1 ? 'CLUBHOUSE STEEZE' : 'STEEZE'}</div>;
  return <img className={`${className} steeze-art`} src={src} alt={label || ''} onError={() => setOk(false)} />;
}

function Stage({ pen, poke, reduced }) {
  const ref = useRef(null);
  const pokeAt = useRef(-1e9); // not 0: performance.now() starts near 0, which read as a fresh poke on load
  useEffect(() => { if (poke) pokeAt.current = performance.now(); }, [poke]);
  useEffect(() => {
    const c = ref.current; if (!c) return undefined;
    let id = 0;
    const draw = (now) => {
      const r = c.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
      const resized = c.width !== W || c.height !== H;
      if (resized) { c.width = W; c.height = H; }
      const pk = Math.max(0, 1 - (now - pokeAt.current) / 600);
      // reduced motion: one still frame, redrawn only if the canvas is resized (or poked)
      if (reduced && !resized && pk <= 0 && c.dataset.drawn === 'rest') { id = requestAnimationFrame(draw); return; }
      c.dataset.drawn = pk > 0 ? 'poke' : 'rest';
      const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
      const eggProg = pen.totalMs
        ? Math.min(1, Math.max(0, 1 - (pen.hatchAt - Date.now()) / Math.max(1, pen.totalMs)))
        : Math.min(1, (Date.now() - pen.eggAt) / Math.max(1, pen.hatchAt - pen.eggAt));
      if (pen.stage === 'egg') (pen.fossil ? drawFossil(x, { kind: pen.fossil, w: W, h: H, t: now, p: eggProg, still: reduced, poke: pk }) : drawEgg(x, { w: W, h: H, t: now, p: eggProg, still: reduced, poke: pk }));
      else if (pen.stage === 'dead') drawGrave(x, { w: W, h: H });
      else if (BY_ID[pen.species]) drawBug(x, BY_ID[pen.species], { w: W, h: H, t: now, still: reduced, poke: pk, style: pen.style, level: pen.level });
      id = requestAnimationFrame(draw);
    };
    if (ref.current) delete ref.current.dataset.drawn;
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [pen.stage, pen.fossil, pen.species, pen.level, reduced, poke, JSON.stringify(pen.style || null)]);
  const label = pen.stage === 'egg' ? (pen.fossil === 'amber' ? 'A lump of Shaft 13 amber under a heat lamp' : pen.fossil ? 'A red-veined Shaft 13 fossil slab under a heat lamp' : 'A speckled egg in a straw nest') : pen.stage === 'dead' ? `A small headstone for ${pen.name}` : `${pen.name}, a ${pen.speciesName}`;
  if (pen.stage === 'creature' && pen.species === 'steeze') {
    return <div className="barn-canvas steeze-art-wrap" data-test="barn-canvas"><SteezePic className="steeze-art" label={label} evo={pen.evo || pen.style?.evo || 0} /></div>;
  }
  return <canvas ref={ref} className="barn-canvas" data-test="barn-canvas" aria-label={label} />;
}

const ago = (ms) => { const m = Math.floor(ms / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };

function BugThumb({ bug }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    if (bug.stage === 'egg') {
      const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = 56 * dpr; c.height = 46 * dpr;
      const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
      (bug.fossil ? drawFossil(x, { kind: bug.fossil, w: c.width, h: c.height, p: 0.25, still: true }) : drawEgg(x, { w: c.width, h: c.height, p: 0.25, still: true }));
      return;
    }
    const kind = BY_ID[bug.species]; if (!kind) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = 56 * dpr; c.height = 46 * dpr;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    drawBug(x, kind, { w: c.width, h: c.height, still: true, style: bug.style, level: bug.level });
  }, [bug.stage, bug.fossil, bug.species, bug.level, JSON.stringify(bug.style || null)]);
  if (bug.species === 'steeze') return <SteezePic className="barn-thumb" label="" evo={bug.evo || bug.style?.evo || 0} />;
  return <canvas ref={ref} className="barn-thumb" aria-hidden="true" />;
}

/** The stall bug a farm bug must swap with: one per species in the stalls. */
const sameActiveOf = (stable, b) => (b && b.stage !== 'egg' ? stable.bugs.find((x) => x.stage === 'creature' && x.species === b.species) || null : null);
const backLine = (incoming, outgoing) => (outgoing?.partner
  ? `${incoming.name} is your new partner. ${outgoing.name} rides out to GFR Farms.`
  : outgoing ? `${incoming.name} is back in the barn. ${outgoing.name} rides out to GFR Farms.`
  : `${incoming.name} is back in the barn, exactly as it left.`);

/**
 * Your stalls: every bug you keep, the partner starred. Picking one shows it below; the last slot builds another.
 * Drag a GFR Farms bug onto a stall to swap it in, or a stall bug onto the farm to send it out (`drag`, `onDrop`).
 */
function Stalls({ stable, sel, onPick, drag, setDrag, onDrop }) {
  const [over, setOver] = useState(null);
  const same = drag?.from === 'farm' ? sameActiveOf(stable, drag.bug) : null;
  // a farm bug lands on its same-species stall bug if there is one, else any stall bug that can travel or an empty stall; a stall bug lands on the farm
  const takes = (target) => !!drag && (drag.from === 'farm'
    ? (target === 'farm' ? false : target === 'empty' ? !same && !!stable.room : same ? target.id === same.id : target.farmable)
    : target === 'farm');
  const dropProps = (target, key) => (takes(target) ? {
    onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; },
    onDragEnter: () => setOver(key),
    onDragLeave: () => setOver((k) => (k === key ? null : k)),
    onDrop: (e) => { e.preventDefault(); setOver(null); onDrop(target === 'empty' ? null : target); },
  } : {});
  const dropClass = (target, key) => (drag ? (takes(target) ? ` drop-ok${over === key ? ' drop-over' : ''}` : ' drop-no') : '');
  return <div className={`barn-stalls${drag ? ' dragging' : ''}`} role="group" aria-label="Your stalls" data-test="barn-stalls">
    {stable.bugs.map((bug) => {
      const pct = Math.max(0, Math.min(100, bug.health ?? 100));
      return <button key={bug.id} className={`barn-stall-pick${bug.id === sel ? ' on' : ''}${bug.fainted ? ' out' : ''}${dropClass(bug, bug.id)}`} aria-pressed={bug.id === sel} onClick={() => onPick(bug.id)} data-test="stall"
        draggable={!!bug.farmable} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', bug.name); setDrag({ from: 'stall', bug }); }} onDragEnd={() => { setDrag(null); setOver(null); }}
        {...dropProps(bug, bug.id)}>
        {bug.stage === 'creature' ? <BugThumb bug={bug} /> : <span className="barn-stall-glyph" aria-hidden="true">{bug.stage === 'egg' ? (bug.fossil === 'amber' ? '🔶' : bug.fossil ? '🪨' : '🥚') : '🪦'}</span>}
        <span className="stall-meta">
          {bug.stage === 'creature'
            ? <><BugName bug={bug}>{bug.partner ? <b aria-label="Partner">★ </b> : (stable.partyPicks || []).includes(bug.id) && <b className="stall-party" aria-label="Comes to the mine" data-test="stall-party">⛏ </b>}{(bug.shiny || bug.style?.shiny) && <b className="bs-shiny-mark" aria-label="Shiny">✦ </b>}</BugName><RealName bug={bug} /><BugFacts bug={bug} hp={false} /></>
            : <span className="small">{bug.stage === 'egg' ? (bug.fossil === 'amber' ? 'Amber' : bug.fossil ? 'Fossil' : 'Egg') : evolutionName(bug.name, bug)}</span>}
          {bug.stage === 'creature' && bug.maxHp > 0 && <span className="stall-hp-wrap"><span className={`stall-hp-bar${bug.fainted || pct <= 25 ? ' low' : pct <= 50 ? ' mid' : ''}`} aria-hidden="true"><i style={{ width: `${bug.fainted ? 0 : pct}%` }} /></span><small className="num stall-hp" data-test="stall-hp">{bug.fainted ? 'Fainted' : `${bug.hp}/${bug.maxHp} HP`}</small></span>}
        </span>
      </button>;
    })}
    {Array.from({ length: Math.max(0, stable.stalls - stable.bugs.length) }, (_, i) => <span key={i} className={`barn-stall-pick empty small muted${dropClass('empty', `empty${i}`)}`} data-test="stall-empty" {...dropProps('empty', `empty${i}`)}>Empty</span>)}
    {stable.nextStall != null && <button className={`barn-stall-pick add${sel === 'build' ? ' on' : ''}${drag ? ' drop-no' : ''}`} aria-pressed={sel === 'build'} onClick={() => onPick('build')} data-test="stall-add"><span className="small">＋ Stall</span></button>}
    <button className={`barn-stall-pick farm${sel === 'farm' ? ' on' : ''}${dropClass('farm', 'farm')}`} aria-pressed={sel === 'farm'} onClick={() => onPick('farm')} data-test="stall-farm" {...dropProps('farm', 'farm')}><span className="barn-stall-glyph" aria-hidden="true">🌾</span><span className="small">GFR Farms · {stable.farm?.length || 0}</span></button>
  </div>;
}

const FARM_LINES = [
  'Out past the tailings pond. Clover to the knees, a heated barn, and a farmhand named Gus who sings to them.',
  'Nothing ages at GFR Farms. Nobody gets hungry, nobody gets sick, nobody levels up. They just wait, fat and happy.',
  'Gus says the old foreman kept every bug he ever caught out here. Gus says a lot of things.',
];
const coldStorageTime = (bug) => `${left(bug.hatchLeftMs)} left under a lamp`;
function RelicLabel({ species }) {
  if (!isValleySpecies(species)) return null;
  const tier = collectionRarity(species);
  return <span className="bs-relic" data-test="barn-relic">Relic · {RARITY[tier].name}</span>;
}

/** GFR Farms: every bug you keep beyond your stalls, frozen in time. Bring one back to a free stall, or swap it for a stall (or same-species) bug. */
function Farm({ stable, busy, act, take, setMsg, err, setErr, onRename, onTrade, setDrag }) {
  const [preview, setPreview] = useState(null);
  const [farmInfo, setFarmInfo] = useState(false);
  const dialog = useRef(null), cancel = useRef(null), heading = useRef(null);
  const farm = stable.farm || [], full = !stable.room, out = stable.bugs.filter((bug) => bug.farmable);
  const org = useFarmOrganize(farm);
  const resultsRef = useFarmScroll(JSON.stringify([org.prefs, org.query]));
  const canSwapPartner = (b) => b && b.partner && !b.fainted && !b.sick && !b.taken && !b.heesheeHeld && !b.inValley;
  const sameActiveFor = (b) => sameActiveOf(stable, b);
  const showing = preview !== null, incoming = farm.find((bug) => bug.id === preview?.id);
  const lockedOut = sameActiveFor(incoming);
  const moving = preview?.moving, swapping = moving && (!!lockedOut || full || preview.swapId != null);
  const outgoing = lockedOut || out.find((bug) => bug.id === preview?.swapId);
  const title = moving ? (swapping ? 'Swap bugs' : 'Bring back') : `${incoming?.name || 'GFR Farms'} card`;
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) { el.showModal(); cancel.current.focus({ preventScroll: true }); }
  }, [showing]);
  const open = (bug, moving = false) => {
    setErr('');
    const locked = sameActiveFor(bug);
    setPreview({ id: bug.id, moving, swapId: moving ? (locked ? locked.id : (full ? out[0]?.id ?? null : null)) : null });
  };
  const back = async () => {
    if (!incoming || (swapping && !outgoing)) return;
    const submittedDialog = dialog.current;
    const returned = await act(async () => {
      take(await api('POST', '/barn/farm/back', { bug: incoming.id, ...(outgoing ? { swap: outgoing.id } : {}) }));
      setMsg(backLine(incoming, outgoing));
    });
    if (returned && submittedDialog?.open && submittedDialog === dialog.current) {
      submittedDialog.close();
      heading.current?.focus({ preventScroll: true });
    }
  };
  const spareSellable = farm.some((bug) => bug.stage !== 'egg' && !isValleySpecies(bug.species) && !bug.evo && bug.species !== 'steeze' && rarityOf(bug.species) >= 1 && rarityOf(bug.species) <= 3);
  const hasSpares = farm.some((bug) => bug.stage !== 'egg');
  const line = FARM_LINES[farm.length % FARM_LINES.length];
  return <div className={farm.length ? "farm-panel farm-organized" : "farm-panel"} data-test="farm">
    <p ref={heading} tabIndex={-1} className="farm-lead"><b className="western">GFR Farms</b> <span className="small muted">{line}</span>{farm.length > 0 && <button type="button" className="linklike farm-info" aria-expanded={farmInfo} aria-controls="farm-rules" onClick={() => setFarmInfo((v) => !v)} data-test="farm-info">Farm rules</button>}</p>
    <p id="farm-rules" className={farm.length ? "small farm-rule" + (farmInfo ? " farm-rule-open" : "") : "small farm-rule"}><span className="farm-rule-line">{line} </span>Bugs here keep forever: no XP, no hunger, no harm, no fights. Active stalls keep one per species.<span className="drag-hint"> Drag a bug onto a stall to swap it in.</span>{spareSellable && <> The Foreman buys spare bugs ($150/$250/$5,000) at the <button type="button" className="linklike" onClick={onTrade} data-test="farm-foreman-link">Trading Post</button>.</>}{hasSpares && <> The specialist behind the curtain at the <button type="button" className="linklike" onClick={() => navigate('/barn/center?tonic=1')} data-test="farm-tonic-link">Bug Center</button> whisks spare bugs into XP tonic (for good).</>}</p>
    {full && farm.length > 0 && !out.length && !farm.some((b) => canSwapPartner(sameActiveFor(b))) && <p className="small muted farm-rule">Stalls full, and none of your stall bugs can travel right now.</p>}
    {farm.length ? <>
    <FarmControls farm={farm} org={org} />
    <div className="farm-results" ref={resultsRef} data-test="farm-results">
    {org.items.length ? <ul className="farm-list">
      {org.items.map((bug) => {
        const same = sameActiveFor(bug);
        const rowSwap = !!same || full;
        const moveLabel = rowSwap ? 'Swap in' : 'Bring back';
        const rowDisabled = busy || (same ? !(same.partner ? canSwapPartner(same) : same.farmable) : (full && !out.length));
        return <li key={bug.id} className="farm-row" data-test="farm-bug" draggable={!rowDisabled}
          onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', bug.name); setDrag({ from: 'farm', bug }); }}
          onDragEnd={() => setDrag(null)}>
          <button type="button" className="farm-inspect" onClick={() => open(bug)} aria-haspopup="dialog" data-test="farm-inspect">
            <BugThumb bug={bug} />
            <span className="farm-name">
              <BugName bug={bug}>{bug.shiny && <span className="bs-shiny-mark" aria-label="Shiny">✦ </span>}</BugName>
              {bug.stage === 'egg' ? <span className="small muted farm-details">Cold storage · {coldStorageTime(bug)}</span> : <><RealName bug={bug} /><BugFacts bug={bug}>{bug.species && BY_ID[bug.species] && <>{!isValleySpecies(bug.species) && <small className="farm-rarity" data-test="farm-bug-rarity">{RARITY[collectionRarity(bug.species)]?.name}</small>}<small className="num" data-test="farm-bug-strength" title="Strength (Attack)">{farmFacts(bug).strength} ATK</small></>}</BugFacts></>}
              {bug.species && <span className="farm-badges">{bug.stage !== 'egg' && <RelicLabel species={bug.species} />}{bug.evo > 0 && <EvoBadge evo={bug.evo} botched={bug.botched ?? bug.style?.botched} small />}</span>}
            </span>
          </button>
          <div className="farm-actions">
            <button type="button" className="btn small" onClick={() => open(bug, true)} aria-label={`${moveLabel} ${bug.name}`} aria-haspopup="dialog" disabled={rowDisabled} data-test="farm-back">{moveLabel}</button>
            {BY_ID[bug.species] && !BY_ID[bug.species].fixedName && <button type="button" className="btn small ghost" onClick={() => onRename(bug)} aria-label={`Rename ${bug.name}`} data-test="farm-rename">Rename</button>}
          </div>
        </li>;
      })}
    </ul> : <p className="small muted farm-empty" data-test="farm-no-match">No bugs match your search or filters.</p>}
    </div>
    <FarmResultsSummary org={org} total={farm.length} />
    </> : <p className="small muted farm-empty">Nobody out here yet. When every stall is taken or a wild species is already in your barn, extra bugs come here.</p>}
    {showing && <dialog ref={dialog} className={`farm-preview${swapping ? ' comparing' : ''}`} aria-label={title}
      onClose={() => setPreview(null)} data-test="farm-preview">
      {moving && <header className="farm-preview-head">
        <h2 className="western">{title}</h2>
        {swapping && lockedOut && <span className="small muted">Already in your barn — swaps with {lockedOut.name}</span>}
        {swapping && !lockedOut && out.length > 0 && <label className="farm-swap small">Swap out
          <select value={outgoing?.id ?? ''} disabled={busy} onChange={(e) => {
            setErr('');
            setPreview({ ...preview, swapId: Number(e.target.value) });
          }} data-test="farm-swap-out">
            {!outgoing && <option value="" disabled>Pick a stall bug</option>}
            {out.map((bug) => <option key={bug.id} value={bug.id}>{bug.name} · Lv {bug.level}</option>)}
          </select>
        </label>}
      </header>}
      <div className="farm-preview-cards" tabIndex={0} role="region" aria-label={swapping ? 'Bug cards' : 'Bug preview'}>
        <div>
          {moving && <h3 className="small">{lockedOut?.partner ? 'Becomes ★ Partner' : swapping ? 'Back to the Barn' : 'Into an empty stall'}</h3>}
          {!incoming && <p className="small muted">This bug is no longer at GFR Farms.</p>}
          {incoming?.stage === 'egg' && <div className="farm-preview-egg"><BugThumb bug={incoming} /><b>{incoming.name}</b><span className="small muted">Cold storage · {coldStorageTime(incoming)}</span></div>}
          {incoming?.species && <BugCard key={incoming.id} species={incoming.species} bug={incoming} />}
        </div>
        {swapping && <div>
          <h3 className="small">Off to GFR Farms</h3>
          {outgoing ? <BugCard key={outgoing.id} species={outgoing.species} bug={outgoing} />
            : <p className="small muted">{out.length ? 'Pick a stall bug to see its card.' : 'None of your stall bugs can travel right now.'}</p>}
        </div>}
      </div>
      <footer className="farm-preview-actions">
        {moving && err && <p className="small barn-warn" role="alert">{err}</p>}
        <button ref={cancel} type="button" className="btn" onClick={() => dialog.current.close()}>{moving && !busy ? 'Cancel' : 'Close'}</button>
        {moving && <button type="button" className="btn primary" onClick={back} disabled={busy || !incoming || (swapping && !outgoing)} data-test="farm-confirm">{swapping ? 'Confirm swap' : 'Confirm return'}</button>}
      </footer>
    </dialog>}
  </div>;
}

/** What the ? button says in each room: the rules the screens themselves no longer spell out. */
const HELP = {
  stalls: ['Feed and Play are free, each on a 20-minute cooldown. Each gives 14 XP up to level 5, then less every level, down to 2 XP from level 10.', 'The Stats tab has every number a bug has. Tap one to see what it does and how to change it.', 'Your partner (★) comes to the mine and lives in your terrarium. Bugs in their stalls get hungry and bored just as fast, and can still use food, feeders, toys, gear and style. Only GFR Farms stops the clock.', 'Injured bugs resting in a stall recover 10% HP an hour (20% while Fed is 70+); starvation pauses rest.', 'Store food packs a lunch (auto-heals % HP once under half health in a fight). Feeders keep needs full and add 9 XP a day. Toys boost Play mood and earn daily XP.', 'Mech parts from the Bug Center fit Stage II & III bugs only, and help down the mine when that bug is your partner.', 'A bug that faints needs the Bug Center: free after an hour\'s rest, or $50 now ($100 for a rare).', 'Release lets a bug go. It wanders into the mines as a stray, where anyone can catch it, you included.', 'Every combat bug learns up to six moves: three by level 4, its signature at 7, its capstone at 10, plus a 100%-even Normal move by level 6. No cooldowns: capstones and heals have a few uses a fight, and a guard, weaken or brace used turn after turn gets less likely to take. Speed sets hit rate and who goes first.', 'Up to six stalls are active. Bugs you gain with every stall taken go to GFR Farms, frozen in time: no XP, no hunger, no harm, no fights. Swap them in from the 🌾 GFR Farms tab.'],
  gym: ['One workout a day. Every workout spends Energy, a mine shift as your guide takes a little, and it comes back 30 a day.', 'Cardio, Sparring and Double Shift build Training: damage it keeps as long as it works out. A week off and it starts to slip.', 'A bug under 30 Energy is tired: slow in the mines and slow to act in a fight.', 'Roids make a bug far stronger and wreck its Mood. The edge fades as the Juice wears off.', 'A juiced bug stops listening: it wastes turns flexing in a fight, balks in the mines, and may go into a roid rage and kill a wild bug it knocks out before you can jar it.', 'Cool Down & Stretch flushes Juice and gives Energy back.'],
  ring: ['Tap a friend to call them out: up to three bugs a side, even money or none. When they take it, round one waits five minutes for you.', 'One bug calls out a single bug of theirs; Anyone leaves one of yours in the ring for an hour. The line sets what the other side puts up.', 'One fight at a time. The winner takes the pot; a knockout goes to the Bug Center.'],
  spar: ['Zero-risk practice under Coach Deb Pugh: no bug faints, no lunches are spent, and no XP or money changes hands.', 'Both bugs pick at once; Priority (+2, +1) goes first, then Speed. Try your signature, test off-type 2× coverage and open Math.', '⚡ Grit (3 pips) unlocks Grit Surge (100% hit, 1.45× power). Favoured % simulates 400 auto bouts; move % shows live damage & crit odds.'],
  circuit: ['Beat the stops in order. A win pays battle XP and a one-time purse; a loss pays nothing.', 'Shaft 7 Legendaries turn up a few times a year, one of each in the whole Academy.', 'Circuit bugs are lightly drilled, with stronger foes, condition and gear at leader, boss and judge stops. Bring a type edge or a level.', 'After eight ribbons come the Fairgrounds: four judges, then the Grand Champion. The champion is a copy of the bug that last won the circuit. Take the rosette and yours defends it.', 'A stop marked ! is an errand: somebody wants something. Bring it and they pay. None of them are needed.', 'Your first ribbon and your first card each put something on the wall of My House.', 'Some stops hold a wild bug (one on your trail is rare). Knock it out and you get five throws of a jar, as in the mine.', 'Every leader hands over a prize with the ribbon. Prizes work in circuit fights only.', 'Each area has a feature presentation after its ribbon: a one-of-a-kind bug with its own trick. Beat it for its card. You never have to.', 'Beaten stops can be fought again for battle XP and $0 purse.', 'After ribbon 2, the next four areas can be won in any order. Each ribbon you hold makes the ones you left tougher.', 'Match the posted team size. In gauntlets, health carries over between rounds and a beaten bug sits out.', 'When a leader gives their tell, their big move is next: line up a guard.'],
  dex: ['Keep a bug, fight it, or spot it in Shaft 7 to add it to the Bugdex.', 'I, II and III on a tile are its stages. Each lights up once you have kept or fought one that far along. Tap a bug for its card.', 'Watching somebody else\'s fight does not count. The bug has to have seen you too.'],
};

/** The Bugdex: one tile for every species, rarest first (dexOrder.js), under a header for each tier that counts how many of
 * them you have met. A bug's three stages are marks on its tile. A form you have met (`b.dex`: kept, fought, or spotted
 * down the mine) opens its card; a bug you have met no form of is a question mark, with its type posted either way. */
const STAGE_MARK = ['I', 'II', 'III'];
const stagesOf = (bug) => (isSteeze(bug.id) ? [0, 1] : STAGES.map((_, evo) => evo)); // STEEZE has Stage I and Stage II (Lv 11+)
const FORMS = DEX_ORDER.flatMap(({ bug, relic }) => stagesOf(bug).map((evo) => ({ bug, relic, evo, key: formOf(bug.id, evo) })));
const dexLook = (bug, evo) => ({ species: bug.id, level: 10, style: evo === 1 ? { evo, variety: varietyFor(bug.id, bug.id) } : evo ? { evo } : null });
const MODERN_HINT = {
  1: 'Shaft 7, any day. Ordinary eggs hatch these too.',
  2: 'More common on rough days in Shaft 7.',
  3: 'Rough days in Shaft 7.',
  4: 'Shaft 7, a few days a year. One of each in the Academy.',
};
const RELIC_HINT = {
  1: 'Bring your catch back to camp in Shaft 13 to record it here.',
  2: 'File a regional survey and study three signs at camp tier II.',
  3: 'Reach camp tier III and study five signs. Each catch takes three seals.',
  4: 'Tune the tier IV receiver at a blue crystal. Every miner can catch both.',
};
const MIXED_HINT = {
  1: 'Ordinary eggs hatch modern bugs. Hunt Relics in Shaft 13.',
  2: 'Rough days in Shaft 7 or tier II camp in Shaft 13.',
  3: 'Rough days in Shaft 7 or tier III camp in Shaft 13.',
  4: 'Only one of each in Shaft 7. Every miner can catch both Legendary Relics.',
};
const DEX_SHOW = [['all', 'All'], ['kept', 'In your barn'], ['missing', 'Missing']];
function Bugdex({ seen, pin = [], kept = [] }) {
  const has = new Set(seen), own = new Set(kept), [show, setShow] = useState('all'), [type, setType] = useState('');
  const [choice, choose] = useState('all');
  // An evolved opponent counts even if the player has never met its base form.
  const unlocked = FORMS.some((f) => f.relic && has.has(f.key));
  const origin = unlocked ? choice : 'modern';
  const inBook = ({ relic }) => origin === 'all' || relic === (origin === 'relic');
  const bugs = DEX_ORDER.filter(inBook), forms = FORMS.filter(inBook);
  const types = new Set(bugs.map(({ bug }) => typeOf(bug.id)));
  const met = forms.filter((f) => has.has(f.key)), metIds = new Set(met.map((f) => f.bug.id));
  const bugsMet = metIds.size, all = bugsMet === bugs.length && met.length === forms.length;
  const pass = ({ bug }) => (show === 'kept' ? own.has(bug.id) : show === 'missing' ? !metIds.has(bug.id) : true) && (!type || typeOf(bug.id) === type);
  const visible = met.filter(pass), pinned = visible.filter((f) => pin.includes(f.key));
  const [open, setOpen] = useState(null), dialog = useRef(null), shut = useRef(null), on = visible.find((f) => f.key === open);
  useEffect(() => { const el = dialog.current; if (el && !el.open) { el.showModal(); shut.current.focus({ preventScroll: true }); } }, [open]); // Close, not the first arrow, so Enter does the safe thing
  const flip = (step) => setOpen(visible[(visible.indexOf(on) + step + visible.length) % visible.length].key);
  const tile = ({ bug, no, rarity, relic }) => {
    const stages = stagesOf(bug), first = stages.find((evo) => has.has(formOf(bug.id, evo))), n = String(no).padStart(2, '0');
    const t = TYPES[typeOf(bug.id)]?.name, mine = own.has(bug.id);
    const label = (relic ? 'Relic · ' : '') + RARITY[rarity].name;
    const kind = <small className="dex-kind">{relic && <strong>Relic · </strong>}<span>{t}</span></small>;
    const pips = stages.length > 1 && <span className="dex-pips" aria-hidden="true">{stages.map((evo) => <i key={evo} className={has.has(formOf(bug.id, evo)) ? 'on' : ''}>{STAGE_MARK[evo]}</i>)}</span>;
    if (first === undefined) return <span role="img" className="dex-tile unmet" aria-label={`Number ${n}: not met yet. ${label} ${t}.`} data-test="dex-unmet"><span className="num">{n}</span><i aria-hidden="true">?</i>{kind}{pips}</span>;
    return <button className={`dex-tile${mine ? ' kept' : ''}`} onClick={() => setOpen(formOf(bug.id, first))} aria-label={`${bug.name}. ${label} ${t}. ${mine ? 'In your barn. ' : ''}${stages.length > 1 ? `${stages.filter((evo) => has.has(formOf(bug.id, evo))).length} of ${stages.length} stages met.` : ''}`} data-test="dex-met">
      <span className="num">{n}</span>{mine && <em className="dex-kept" data-test="dex-kept">In your barn</em>}<BugThumb bug={dexLook(bug, first)} /><b>{bug.name}</b>{kind}{pips}
    </button>;
  };
  const tiers = DEX_TIERS.map((tier) => {
    const group = tier.bugs.filter(inBook);
    const got = group.filter(({ bug }) => metIds.has(bug.id)).length;
    const list = group.filter(pass);
    const hints = list.every((e) => e.relic) ? RELIC_HINT : list.some((e) => e.relic) ? MIXED_HINT : MODERN_HINT;
    return { ...tier, bugs: group, got, list, hint: hints[tier.rarity] };
  }).filter((tier) => tier.list.length);
  return <div className="dex" data-test="bugdex">
    <p className="dex-count" data-test="dex-count"><b className="num western">{bugsMet} of {bugs.length}</b> bugs met <span className="small muted num" data-test="dex-forms">· {met.length} of {forms.length} forms</span>{!met.length ? <span className="small"> They turn up in fights and down the mine.</span> : all ? <span className="small"> Full set. They would like some privacy now.</span> : null}</p>
    <p className="small barn-lore" data-test="dex-lore">{all ? 'Every page full. Listen. Can you hear the kneeling?' : loreLine(`dex:${met.length}`, LORE)}</p>
    <div className="dex-filter" role="group" aria-label="Show">
      {DEX_SHOW.map(([id, name]) => <button key={id} type="button" className={show === id ? 'on' : ''} aria-pressed={show === id} onClick={() => setShow(id)} data-test={`dex-show-${id}`}>{name}</button>)}
      <div className="dex-selects">
        {unlocked && <select value={origin} onChange={(e) => { choose(e.target.value); setType(''); }} aria-label="Origin" data-test="dex-origin">
          <option value="all">All origins</option>
          <option value="modern">Modern</option>
          <option value="relic">Relics</option>
        </select>}
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Type" data-test="dex-type"><option value="">Any type</option>{Object.entries(TYPES).filter(([id]) => types.has(id)).map(([id, t]) => <option key={id} value={id}>{t.name}</option>)}</select>
      </div>
    </div>
    {pinned.length > 0 && <div className="dex-pin" data-test="dex-pin"><span className="small">New form</span>{pinned.map((form) => <button key={form.key} type="button" className="dex-pin-bug" onClick={() => setOpen(form.key)} data-test="dex-pin-open"><BugThumb bug={dexLook(form.bug, form.evo)} /><b className="small">{form.bug.name} <EvoBadge evo={form.evo} small /></b></button>)}</div>}
    {tiers.length ? <ol className="dex-grid">
      {tiers.flatMap((tier) => [
        <li key={`tier-${tier.rarity}`} className={`dex-tier r${tier.rarity}`} data-test="dex-tier"><span aria-hidden="true">{tier.mark}</span> {tier.name} <i className="num">{tier.got} of {tier.bugs.length}</i>
          {tier.got === tier.bugs.length ? <em className="dex-stamp" data-test="dex-stamp">Full set</em> : <span className="dex-bar" aria-hidden="true"><i style={{ width: `${(tier.got / tier.bugs.length) * 100}%` }} /></span>}
          <small className="dex-hint">{tier.hint}</small></li>,
        ...tier.list.map((entry) => <li key={entry.bug.id} className={`dex-fam${entry.relic ? ' extinct' : ''}`} style={{ '--tc': TYPES[typeOf(entry.bug.id)]?.color }} data-test="dex-fam" data-species={entry.bug.id}>{tile(entry)}</li>),
      ])}
    </ol> : <p className="small muted dex-none" data-test="dex-none">{show === 'kept' ? 'Nobody in your barn fits that.' : show === 'missing' ? 'Nothing missing here. Look at you.' : 'No bug answers to that.'}</p>}
    {on && <dialog ref={dialog} className="dex-card" aria-label={`${on.bug.name}${on.evo ? `, ${STAGES[on.evo]}` : ''}: card`} onClose={(e) => { if (!e.currentTarget.open) setOpen(null); }} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      onKeyDown={(e) => { if (visible.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) flip(e.key === 'ArrowLeft' ? -1 : 1); }} data-test="dex-card">
      <BugCard key={open} species={on.bug.id} evo={on.evo} />
      {stagesOf(on.bug).length > 1 && <div className="dex-stages" role="group" aria-label="Stage">
        {stagesOf(on.bug).map((evo) => { const key = formOf(on.bug.id, evo), ok = has.has(key);
          return <button key={evo} type="button" className={`btn small${evo === on.evo ? ' on' : ''}`} aria-pressed={evo === on.evo} aria-disabled={!ok} aria-label={`Stage ${STAGE_MARK[evo]}${ok ? '' : ': not met yet'}`} onClick={() => ok && setOpen(key)} data-test="dex-stage">{ok ? STAGE_MARK[evo] : '?'}</button>; })}
      </div>}
      <div className="barn-row">
        {visible.length > 1 && <button className="btn" onClick={() => flip(-1)} aria-label="Previous bug" data-test="dex-prev">‹</button>}
        <button ref={shut} className="btn" onClick={() => dialog.current.close()} data-test="dex-close">Close</button>
        {visible.length > 1 && <button className="btn" onClick={() => flip(1)} aria-label="Next bug" data-test="dex-next">›</button>}
      </div>
    </dialog>}
  </div>;
}

const PANES = [['card', 'Card'], ['stats', 'Stats'], ['gear', 'Gear'], ['combat', 'Combat'], ['notes', 'Bug Ledger']];
const WHERE = { ring: 'in the ring', circuit: 'on the circuit', mines: 'in the mines' };
const PART_NOTE = {
  lamp: 'Peeks next pool acid in mines',
  plunger: 'Once/shift: dry pool → 50% bucket',
  hoist: 'Retired Shaft 13 fitting · cosmetic',
  drill: '+10% acid value in mines',
};
const USE_COOLDOWN = { food: 15 * 60e3, clean: 30 * 60e3, mood: 30 * 60e3, feeder: 0, heal: 0 };

const feederDaysFor = (days, species) => (isRarePlus(species) ? +(days / 2).toFixed(1) : days);

function itemEffect(x, species) {
  if (!x) return '';
  if (x.slot === 'gear') return `+${+(x.gear * 100).toFixed(1)}% damage`;
  if (x.slot === 'defense') return '−' + (+(x.defense * 100).toFixed(1)) + '% damage taken' + (x.mythril ? ' · True-silver −' + (+(x.passive * 100).toFixed(0)) + '% more' : '');
  if (x.slot === 'toy') return `+${x.xp} XP/d · +${x.mood} Play mood`;
  if (x.slot === 'part') return PART_NOTE[x.part] || 'Mine mech fitting';
  if (x.use === 'food') return `+${x.food} Fed · +${x.heal}% HP lunch${x.days ? ` · +${feederDaysFor(x.days, species)}d feeder` : ''}`;
  if (x.use === 'feeder') return `${feederDaysFor(x.days, species)}d full needs · +9 XP/d`;
  if (x.use === 'heal') return `Restores ${x.hp >= 100 ? 'full' : `${x.hp}%`} HP`;
  if (x.use === 'clean' || x.use === 'mood') return '+40 Mood · +5 XP';
  return 'Cosmetic';
}

const GEAR_SECTIONS = [
  ['gear', '⚔️ Attack gear', 'Adds damage to direct hits in fights.'],
  ['defense', '🛡️ Defense gear', 'Reduces direct hit damage taken.'],
  ['toy', '🧸 Toy', 'Boosts Play mood and earns daily XP.'],
  ['bugskin', '🎨 Shell colour', 'Cosmetic recolour.'],
  ['bughat', '🎩 Hat', 'Cosmetic hat.'],
  ['bugacc', '🕶️ Accessory', 'Cosmetic accessory.'],
];

/** Gear, toys, mech fittings, and outfits for this bug: shows what is equipped, what it does, and lets you swap or move items across bugs. */
function GearPane({ pen, stable, shop, busy, equipItem }) {
  const items = shop?.items || [];
  const own = shop?.own || {};
  const bugEq = shop?.bugEq || {};
  const myEq = bugEq[pen.id] || {};
  const others = (stable?.bugs || []).filter((x) => x.stage === 'creature' && x.id !== pen.id);
  const byId = Object.fromEntries(items.map((x) => [x.id, x]));
  const holdersOf = (item) => others.filter((x) => bugEq[x.id]?.[item.slot] === item.id);
  const hasSpare = (item) => (own[item.id] || 0) - holdersOf(item).length - (myEq[item.slot] === item.id ? 1 : 0) > 0;
  const renderSlot = (slot, heading, hint) => {
    const equipped = myEq[slot] ? byId[myEq[slot]] : null;
    const owned = items.filter((x) => x.slot === slot && (own[x.id] || 0) > 0);
    return (
      <div className="bs-gear-row" key={slot} data-test={`gear-slot-${slot}`}>
        <div className="bs-gear-head">
          <div>
            <b>{heading}</b>
            <small className="muted"> · {equipped ? `${equipped.name} (${itemEffect(equipped)})` : hint}</small>
          </div>
          {equipped && <button className="btn small ghost" disabled={busy} onClick={() => equipItem(null, slot)} data-test={`gear-off-${slot}`}>Take off</button>}
        </div>
        {owned.length > 0 && (
          <div className="bs-gear-opts">
            {owned.map((x) => {
              if (myEq[slot] === x.id) return null;
              const from = holdersOf(x), spare = hasSpare(x), fx = itemEffect(x);
              return (
                <button key={x.id} className="btn small ghost" disabled={busy} onClick={() => equipItem(x.id, slot)} data-test={`gear-equip-${x.id}`}>
                  {x.emoji ? `${x.emoji} ` : ''}{x.name}{fx && fx !== 'Cosmetic' ? ` (${fx})` : ''}{!spare && from.length ? ` · move from ${from[0].name}` : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };
  const partEquipped = pen.evo > 0 && myEq.part ? byId[myEq.part] : null;
  const partsOwned = items.filter((x) => x.slot === 'part' && (own[x.id] || 0) > 0);
  return (
    <div className="bs-pane bs-gear" id="barn-panel-gear" role="tabpanel" aria-labelledby="barn-tab-gear" data-test="barn-gear">
      {!shop ? <p className="small muted">Checking the tack room…</p> : <>
        {GEAR_SECTIONS.slice(0, 3).map(([slot, heading, hint]) => renderSlot(slot, heading, hint))}
        {!isSteeze(pen.species) && (
          <div className="bs-gear-row" data-test="gear-slot-part">
            <div className="bs-gear-head">
              <div>
                <b>🔧 Mech fitting</b>
                <small className="muted"> · {!pen.evo
                  ? 'Evolved bugs only (Bug Center parts counter).'
                  : partEquipped
                  ? `${partEquipped.name} (${itemEffect(partEquipped)})`
                  : 'Empty. Fitted at the Bug Center parts counter.'}</small>
              </div>
              {partEquipped && <button className="btn small ghost" disabled={busy} onClick={() => equipItem(null, 'part')} data-test="gear-off-part">Take off</button>}
            </div>
            {pen.evo > 0 && !pen.partner && <p className="small muted bs-gear-note">Works in the Acid Mines when {pen.name} is your ★ Partner.</p>}
            {pen.evo > 0 && partsOwned.length > 0 && (
              <div className="bs-gear-opts">
                {partsOwned.map((x) => {
                  if (myEq.part === x.id) return null;
                  const from = holdersOf(x), spare = hasSpare(x);
                  return <button key={x.id} className="btn small ghost" disabled={busy} onClick={() => equipItem(x.id, 'part')} data-test={`gear-equip-${x.id}`}>{x.emoji} {x.name} ({itemEffect(x)}){!spare && from.length ? ` · move from ${from[0].name}` : ''}</button>;
                })}
              </div>
            )}
            {pen.evo > 0 && <div className="bs-gear-opts"><button className="btn small ghost" onClick={() => navigate(`/barn/center?parts=1&bug=${pen.id}`)} data-test="gear-center-parts">Bug Center parts counter →</button></div>}
          </div>
        )}
        <div className="bs-gear-divider" />
        {GEAR_SECTIONS.slice(3).map(([slot, heading, hint]) => renderSlot(slot, heading, hint))}
        <div className="bs-gear-foot">
          <button className="btn small ghost" onClick={() => navigate(`/store?dept=bugs&bug=${pen.id}`)} data-test="gear-store-link">Shop bug gear &amp; supplies →</button>
        </div>
      </>}
    </div>
  );
}

const STANCE_SHORT = {
  balanced: 'Normal damage & defence; left alone, picks its hardest hit.',
  aggressive: '+8% attack damage dealt and taken.',
  defensive: '−8% attack damage dealt and taken.',
};

/** Combat: visible stats, stance, and active ring move loadout (up to 6 unlocked moves). */
function CombatPane({ pen, battle, draft, setDraft, save, busy, locked, onGear, onStats }) {
  const [openMove, setOpenMove] = useState(null);
  const rows = statRows(pen, battle.stance); // the same totals the Stats tab breaks down, at the stance being edited
  const allMoves = pen.abilities || [];
  const equipped = battle.moves || allMoves.filter((m) => m.unlocked).map((m) => m.id).slice(0, LOADOUT_MAX);
  const toggleMove = (id) => {
    if (busy || locked) return;
    const has = equipped.includes(id);
    if (has && equipped.length <= 1) return;
    if (!has && equipped.length >= LOADOUT_MAX) return;
    const next = has ? equipped.filter((x) => x !== id) : [...equipped, id];
    setDraft({ ...battle, moves: next });
  };
  return <div className="bs-pane bs-combat" id="barn-panel-combat" role="tabpanel" aria-labelledby="barn-tab-combat">
    <dl className="bs-stats">
      {['hp', 'damage', 'taken', 'speed'].filter((id) => rows[id]).map((id) => <div key={id}><dt>{rows[id].name}</dt><dd className="num">{rows[id].value}</dd></div>)}
    </dl>
    <p className="small muted bs-combat-note">
      {pen.lunch ? `🍱 ${pen.lunch.name} (+${pen.lunch.heal}% HP) · ` : ''}
      <button className="linklike" type="button" onClick={onStats} data-test="combat-stats">What these are made of →</button> · <button className="linklike" type="button" onClick={onGear}>Equip gear →</button>
    </p>
    <fieldset className="bs-stance" disabled={busy || locked}>
      <label>Auto stance<select value={battle.stance} onChange={(e) => setDraft({ ...battle, moves: equipped, stance: e.target.value })} data-test="battle-stance">{Object.values(STANCES).map((stance) => <option key={stance.id} value={stance.id}>{stance.name}</option>)}</select></label>
      <p className="small muted">{STANCE_SHORT[battle.stance] || STANCES[battle.stance].description}</p>
      {draft && <div className="barn-row"><button className="btn small primary" onClick={save} data-test="battle-save">Save setup</button><button className="btn small ghost" onClick={() => setDraft(null)}>Discard</button></div>}
      {locked && <p className="small muted">Cancel your posted bout to change this.</p>}
    </fieldset>
    <p className="small muted bs-combat-note">Ring deck · <b>{equipped.length}/{allMoves.filter((m) => m.unlocked).length}</b></p>
    <ul className="bs-moves">
      {allMoves.map((a) => {
        const isEq = equipped.includes(a.id);
        const canToggle = a.unlocked && (isEq ? equipped.length > 1 : equipped.length < LOADOUT_MAX);
        return (
          <li key={a.id} className={`${!a.unlocked ? 'locked' : isEq ? 'equipped' : ''}`} title={a.description}>
            <div className="bs-move-head">
              <button type="button" className="linklike" aria-expanded={openMove === a.id} onClick={() => setOpenMove((cur) => (cur === a.id ? null : a.id))}><b>{a.name}</b></button> <TypeChip type={a.moveType} small />
              {a.unlocked && <button type="button" className={`btn small ${isEq ? '' : 'ghost'} bs-load-btn`} disabled={busy || locked || !canToggle} onClick={() => toggleMove(a.id)} data-test={`loadout-${a.id}`}>{isEq ? 'Equipped' : '+ Equip'}</button>}
            </div>
            <span className="small num">{!a.unlocked ? `at level ${a.level}` : a.heal ? `heals ${a.heal}` : a.still ? `no attack${a.priority ? ` · +${a.priority}` : ''}` : `${a.power} power · ${Math.round(a.accuracy * 100)}%${a.priority ? ` · +${a.priority}` : ''}`}{a.unlocked && a.uses ? ` · ${a.uses}× a fight` : ''}{a.signature ? ' · signature' : ''}</span>
            {openMove === a.id && <small>{a.description}</small>}
          </li>
        );
      })}
    </ul>
  </div>;
}

/** One living bug: what it is and its record up top; the bug, its card (or combat, or field notes) and its care side by side. */
/** A fight's damage stays on the bug: heal items you carry (General Store), one tap each. None of them wakes a fainted bug. */

/** Store food you carry: a meal on this bug, bigger than the free Feed, and a packed lunch. */
const MEAL_RESULT_MS = 2400;
function FoodRow({ pen, pantry, busy, wait, hint, dismissHint, feedFood, mealResult, clearMeal }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(pantry[0]?.id || '');
  useEffect(() => { if (!pantry.some((x) => x.id === pick)) setPick(pantry[0]?.id || ''); }, [pantry, pick]);
  useEffect(() => { if (mealResult && open) { const tmr = setTimeout(() => setOpen(false), MEAL_RESULT_MS); return () => clearTimeout(tmr); } }, [mealResult, open]);
  if (!pantry.length || pen.sick || pen.taken || pen.heesheeHeld || pen.fainted) return null;
  const x = pantry.find((it) => it.id === pick) || pantry[0];
  const ready = wait <= 0;
  const stop = (e) => e.stopPropagation();
  return (
    <div className="barn-meal" onClick={stop}>
      {hint && !open ? <aside className="barn-food-hint" data-test="barn-food-hint" role="status">
        <p>You have bug food. Tap “Feed a meal” — it’s a bigger meal than the free Feed, and packs a lunch for the next fight.</p>
        <button type="button" className="btn small ghost" onClick={dismissHint} data-test="barn-food-hint-ok">Got it</button>
      </aside> : null}
      <button type="button" className="barn-meal-btn" disabled={busy} onClick={() => { clearMeal?.(); setOpen(true); }} data-test="barn-feed-meal" aria-expanded={open} aria-haspopup="dialog">Feed a meal{pantry.reduce((n, it) => n + it.have, 0) > 0 ? <small>×{pantry.reduce((n, it) => n + it.have, 0)}</small> : null}</button>
      {open && createPortal(<div className="barn-meal-sheet" role="dialog" aria-modal="true" aria-label={`Feed ${pen.name}`} data-test="barn-meal-sheet" onClick={() => !mealResult && setOpen(false)}>
        <div className="panel" onClick={stop}>
          <h2>Feed {pen.name}</h2>
          {mealResult ? <p className="barn-meal-result" data-test="barn-meal-result">{mealResult}</p> : <>
            <label className="barn-meal-pick">Food
              <select value={x.id} onChange={(e) => setPick(e.target.value)} data-test="barn-meal-pick">
                {pantry.map((it) => <option key={it.id} value={it.id}>{it.emoji ? `${it.emoji} ` : ''}{it.name} ×{it.have}</option>)}
              </select>
            </label>
            <p className="small barn-meal-effect" data-test="barn-meal-effect">{foodEffect(x)}</p>
            {!ready ? <p className="small muted" data-test="barn-meal-wait">Ready again in {left(wait)}.</p> : null}
            <div className="barn-row">
              <button type="button" className="btn" disabled={busy || !ready} onClick={() => feedFood(x.id)} data-test="barn-meal-confirm">Feed to {pen.name}</button>
              <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </>}
        </div>
      </div>, document.body)}
    </div>
  );
}

function HealRow({ pen, kit, busy, heal }) {
  if (pen.fainted || !(pen.health < 100) || pen.heesheeHeld) return null;
  const stop = (e) => e.stopPropagation(); // a tap here is not a poke
  if (!kit.length) return <button className="barn-heal" onClick={(e) => { stop(e); navigate('/barn/center'); }} data-test="barn-hurt" title="Hurt. The Bug Center patches it up free, or carry a snack from the General Store.">✚ Bug Center</button>;
  return <div className="barn-heal" role="group" aria-label={`Heal ${pen.name}`} data-test="barn-heal" onClick={stop}>
    {kit.map((x) => <button key={x.id} disabled={busy} onClick={() => heal(x.id)} title={`${x.name}: +${x.hp}% HP`} aria-label={`${x.name}, ${x.have} left, heals ${x.hp}%`} data-test={`barn-heal-${x.id}`}>{x.emoji} +{x.hp >= 100 ? 'Full' : `${x.hp}%`}<small>×{x.have}</small></button>)}
  </div>;
}

function Creature({ pen, b, stable, onRename, shop, now, busy, care, useItem, equipItem, makePartner, setParty, setHoldForm, release, toFarm, poke, setPoke, reduced, tab, setTab, battle, draft, setDraft, save, toRing, toGrudge, toSpar, onGym, replayLast, replayButton, kit = [], heal, hint = false, dismissHint, feedFood, mealResult, clearMeal }) {
  const type = typeOf(pen.species), next = pen.abilities?.find((a) => !a.unlocked);
  const [letGo, setLetGo] = useState(false); // Release asks once, in place
  const [facts, setFacts] = useState(false);
  const [pantryOpen, setPantryOpen] = useState(false);
  const shopById = Object.fromEntries((shop?.items || []).map((x) => [x.id, x]));
  const pantry = (shop?.items || []).filter((x) => x.use && x.use !== 'jar' && (shop?.own?.[x.id] || 0) > 0);
  const mealPantry = pantry.filter((x) => x.use === 'food').map((x) => ({ id: x.id, name: x.name, emoji: x.emoji, food: x.food, heal: x.heal, days: x.days, use: x.use, have: shop.own[x.id] }));
  const pantryCount = pantry.reduce((n, x) => n + (shop?.own?.[x.id] || 0), 0);
  const atkItem = pen.kit?.gear ? shopById[pen.kit.gear] : null;
  const defItem = pen.kit?.defense ? shopById[pen.kit.defense] : null;
  const toyItem = pen.kit?.toy ? shopById[pen.kit.toy] : null;
  const partItem = pen.evo > 0 && pen.kit?.part ? shopById[pen.kit.part] : null;
  const jarCount = Object.entries(shop?.own || {}).filter(([id, n]) => n > 0 && (id === 'jar' || shopById[id]?.use === 'jar' || id.startsWith('jar-'))).reduce((s, [, n]) => s + n, 0);
  const kitSlots = ['gear', 'defense', 'toy', 'bugskin', 'bughat', 'bugacc', ...(pen.evo > 0 && !isSteeze(pen.species) ? ['part'] : [])];
  const equippedCount = kitSlots.filter((s) => !!pen.kit?.[s]).length;
  const useCooldownMs = (x) => {
    const cd = USE_COOLDOWN[x.use] || 0;
    if (!cd || !shop) return 0;
    const usedAt = shop.bugUsed?.[pen.id]?.[x.use] || (pen.partner && !Object.keys(shop.bugUsed || {}).length ? shop.used?.[x.use] : 0) || 0;
    return usedAt ? Math.max(0, (b.serverNow + (usedAt - shop.serverNow)) + cd - now) : 0;
  };
  const keys = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const ids = PANES.map(([id]) => id), at = ids.indexOf(tab);
    const k = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
    setTab(ids[k]); e.currentTarget.querySelectorAll('[role="tab"]')[k].focus();
  };
  return <div className={`bs${tab === 'notes' ? ' bs-ledger' : ''}`} data-test="barn-creature" data-species={pen.species}>
    <div className="bs-top">
      <h2 className="barn-name" data-test="creature-name">{evolutionName(pen.name, pen)}</h2>
      {BY_ID[pen.species] && !BY_ID[pen.species].fixedName && <button type="button" className="btn small ghost" onClick={() => onRename(pen)} data-test="bug-rename">Rename</button>}
      <span className="bs-kind">{pen.speciesName}{youngForm(BY_ID[pen.species], pen.level) ? ' (larva)' : ''} · <b>Lv {pen.level}</b> <TypeChip type={type} small />{pen.gym && <small className={`stall-gym${pen.gym.readyIn > 0 ? ' done' : ''}`} data-test="bs-gym">{pen.gym.readyIn > 0 ? '✓ Gym today' : '○ Gym ready'}</small>}</span>
      <span className="bs-rec num" data-test="bout-record" title="Ring record">{pen.record.w}W {pen.record.l}L{pen.record.d ? ` ${pen.record.d}D` : ''}</span>
      {pen.title && <span className="small barn-title">{pen.title}</span>}
      {pen.style?.evo === 1 && pen.style?.variety && <VarietyNote variety={pen.style.variety} short bare={!pen.botched && pen.species !== 'steeze'} />}
      {pen.gym?.juiced ? <button type="button" className="bs-gym" onClick={() => setTab('stats')} data-test="barn-juiced">💉 JUICED · ROID RAGE {Math.round(pen.gym.rage * 100)}%</button>
        : pen.gym?.tired ? <button type="button" className="bs-gym strain" onClick={() => setTab('stats')} data-test="barn-tired">TIRED</button> : null}
      {pen.evo > 0 && <EvoBadge evo={pen.evo} botched={pen.botched} test="barn-evo" />}
      <RelicLabel species={pen.species} />
      {pen.shiny && <span className="bs-shiny" data-test="barn-shiny">✦ SHINY</span>}
      {stable.bugs.length > 1 && (pen.partner ? <span className="bs-partner small" data-test="barn-partner">★ Partner</span>
        : <button className="btn small ghost" onClick={makePartner} disabled={busy || !!b.live} data-test="make-partner">Make partner</button>)}
      {stable.bugs.length > 1 && !pen.partner && pen.stage === 'creature' && (() => {
        const picks = stable.partyPicks || [], on = picks.includes(pen.id);
        const full = !on && picks.length >= 2;
        const partyHasRare = [b.pen, ...picks.map((id) => stable.bugs.find((x) => x.id === id))].some((x) => x?.stage === 'creature' && isRarePlus(x.species));
        const rareTaken = !on && !full && partyHasRare && isRarePlus(pen.species);
        return (
          <button className="btn small ghost" aria-pressed={on} onClick={() => setParty(on ? picks.filter((id) => id !== pen.id) : [...picks, pen.id])} disabled={busy || full || rareTaken} title={full ? 'Two come along. The partner makes three.' : rareTaken ? 'Only one rare bug in the mine party.' : undefined} data-test="party-toggle">{on ? '⛏ In the mine party' : full ? 'Mine party full' : rareTaken ? '1 rare in party' : 'Bring to the mine'}</button>
        );
      })()}
    </div>
    {pen.sick && <div className="barn-warn barn-dying" role="alert" data-test="barn-sick"><p>{dyingLine(pen.name)}</p><button className="btn small" onClick={() => navigate('/barn/center')} data-test="barn-dying-go">Bug Center</button></div>}
    {pen.taken && <p className="barn-warn small" role="status" data-test="barn-taken">{pen.name} left with someone at the mine lift. There is a ticket in its stall. Take it to the <button className="linklike" onClick={() => navigate('/barn/center')}>Bug Center</button>.</p>}
    {pen.fainted && !pen.sick && !pen.taken && <p className="barn-warn small" role="status" data-test="barn-fainted">Fainted {WHERE[pen.faintedIn] || 'in the mines'}{pen.faintedBy ? `, beaten by ${pen.faintedBy}` : ''}. The <button className="linklike" onClick={() => navigate('/barn/center')}>Bug Center</button> fixes it free in an hour, or now for ${pen.healCost}.</p>}
    {pen.evolveReady && <p className="barn-warn barn-ready small" role="status" data-test="barn-ready">{readyLine(pen.name, pen.evolveReady, pen.level)} <button type="button" className="linklike" data-test="barn-hold-form" disabled={busy} onClick={() => setHoldForm(true)}>{pen.evolveReady.from ? 'Stay close at the lift' : 'Keep off the purple stuff'}</button></p>}
    {pen.holdForm && !pen.sick && !pen.taken && <p className="barn-warn small" role="status" data-test="barn-held-form">{pen.evo ? `${pen.name} stays right by your side at the mine lift.` : `${pen.name} is keeping clear of the purple acid.`} <button type="button" className="linklike" data-test="barn-unhold-form" disabled={busy} onClick={() => setHoldForm(false)}>Let off the leash</button></p>}
    {pen.heesheeHeld && !b.heesheeHold && <p className="barn-warn small" role="status" data-test="barn-heeshee-held">Your bug is nowhere to be found. The Heeshee Mazode took it.</p>}
    {pen.starving > 0 && <p className={`barn-warn w${pen.starving} small`} role="status" data-test="barn-warn">{pen.name} {WARN[pen.starving]}</p>}
    <div className="bs-grid">
      <div className={`barn-stage bs-stage${pen.fainted ? ' fainted' : ''}${pen.sick ? ' sick' : ''}${pen.taken ? ' taken' : ''}${isValleySpecies(pen.species) ? ' extinct' : ''}`} onClick={() => { setPoke((n) => n + 1); if (!pen.fainted) voice(BY_ID[pen.species]?.voice, pen.needs.mood / 100); }}>
        <Stage pen={pen} poke={poke} reduced={reduced} />
        {pen.heesheeHeld ? <span className="barn-mood m-fainted" data-test="barn-heeshee-chip">missing</span> : pen.heesheeAfraid ? <span className="barn-mood m-fainted" data-test="barn-heeshee-afraid-chip">afraid</span> : pen.taken ? <span className="barn-mood m-fainted" data-test="barn-taken-chip">ticket no. 2</span> : pen.fainted ? <><span className="barn-mood m-fainted" data-test="barn-fainted-chip">{pen.sick ? 'dying' : 'fainted'}</span><Dizzy size={64} className="barn-dizzy" label={`${pen.name} fainted`} /></> : <span className={`barn-mood m-${pen.mood}`}>{pen.mood}</span>}
        {pen.maxHp > 0 && <HpTag pen={pen} />}
        <HealRow pen={pen} kit={kit} busy={busy} heal={heal} />
        <FoodRow pen={pen} pantry={mealPantry} busy={busy} wait={useCooldownMs({ use: 'food' })} hint={hint} dismissHint={dismissHint} feedFood={feedFood} mealResult={mealResult} clearMeal={clearMeal} />
      </div>
      <div className="bs-care" data-test="barn-progress">
        <div className="barn-needs">
          {Object.entries(NEED).map(([k, label]) => <div key={k} className={`barn-need${k === 'mood' && pen.gym?.juiced ? ' juiced' : ''}`} data-test={`need-${k}`}><span className="small">{label}</span><div className={`barn-bar ${pen.needs[k] < 30 ? 'low' : ''}`}><i style={{ width: `${pen.needs[k]}%` }} /></div><span className="small num barn-need-val">{pen.needs[k]}</span></div>)}
          {(() => {
            const e = pen.gym?.energy ?? 100;
            return (
              <div className="barn-need" data-test="need-energy">
                <span className="small">Energy</span>
                <div className={`barn-bar ${pen.gym?.tired ? 'low' : ''}`}><i style={{ width: `${Math.max(0, Math.min(100, e))}%` }} /></div>
                <span className="small num barn-need-val">{e}</span>
              </div>
            );
          })()}
        </div>
        <div className={`barn-acts${isSteeze(pen.species) ? ' steeze-acts' : ''}`}>
          {(isSteeze(pen.species) ? ['feed', 'play', 'clean'] : Object.keys(ACT)).map((k) => { const cd = Math.max(0, b.serverNow + (pen.cool[k] || 0) - now); return <button key={k} className="btn" disabled={busy || cd > 0 || pen.sick || pen.taken || pen.heesheeHeld} onClick={() => care(k)} data-test={`act-${k}`}>{careLabel(k, pen.species)}<small>{cd > 0 ? left(cd) : k === 'play' && pen.toyMood > 0 ? `+${pen.careXp} XP · +${pen.toyMood} mood` : `+${pen.careXp} XP`}</small></button>; })}
        </div>
        <div className="bs-xp">
          <span className="small num">{pen.xp.toLocaleString()} XP{pen.xpNext ? ` · ${(pen.xpNext - pen.xp).toLocaleString()} to level ${pen.level + 1}` : pen.cap >= LEVEL_CAP ? ' · top level' : ' · XP carries forward'}</span>
          <div className="barn-bar xp" role="progressbar" aria-label={`Level ${pen.level} progress`} aria-valuemin={0} aria-valuemax={pen.xpNext ? pen.xpNext - pen.xpThis : 1} aria-valuenow={pen.xpNext ? pen.xp - pen.xpThis : 1}><i style={{ width: `${pen.xpNext ? ((pen.xp - pen.xpThis) / (pen.xpNext - pen.xpThis)) * 100 : 100}%` }} /></div>
          {next && <span className="small muted">Learns {next.name} at level {next.level}</span>}
        </div>
        <GuideKeepsakes key={pen.id} bug={pen} />
        {pen.partner && stable.keepsakes?.map(bug => <GuideKeepsakes key={bug.id} bug={bug} memory />)}
        {(pen.stallHeal || pen.feederUntil > b.serverNow || pen.lunch || atkItem || defItem || toyItem || partItem || jarCount > 0 || pen.gym?.power > 0) && <p className="small barn-supplies">
          {pen.stallHeal && <span className="barn-feeder" data-test="barn-stall-heal">{pen.stallHeal.paused ? '🛏️ Rest paused · feed it to recover' : `🛏️ Resting · +${pen.stallHeal.rate}% HP/hr${pen.stallHeal.wellFed ? ' (well-fed)' : ''}`}</span>}
          {pen.feederUntil > b.serverNow && <span className="barn-feeder" data-test="barn-feeder">🥣 Feeder until {new Date(pen.feederUntil).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · keeps needs full + 9 XP/d</span>}
          {pen.lunch && <span className="barn-feeder" data-test="barn-lunch">{lunchLabel(pen.lunch)}</span>}
          {pen.gym?.power > 0 && <button type="button" className="barn-feeder barn-feeder-btn" onClick={onGym} data-test="barn-gym-summary">💪 Gym +{+(pen.gym.power * 100).toFixed(1)}% damage</button>}
          {atkItem && <button type="button" className="barn-feeder barn-feeder-btn" onClick={() => setTab('gear')} data-test="barn-gear-atk">{atkItem.emoji} {atkItem.name} (+{+(atkItem.gear * 100).toFixed(1)}% damage)</button>}
          {defItem && <button type="button" className="barn-feeder barn-feeder-btn" onClick={() => setTab('gear')} data-test="barn-gear-def">{defItem.emoji} {defItem.name} ({itemEffect(defItem)})</button>}
          {toyItem && <button type="button" className="barn-feeder barn-feeder-btn" onClick={() => setTab('gear')} data-test="barn-toy">{toyItem.emoji} {toyItem.name} (+{pen.toyXp} XP/d · +{pen.toyMood} Play)</button>}
          {partItem && <button type="button" className="barn-feeder barn-feeder-btn" onClick={() => setTab('gear')} data-test="barn-part">{partItem.emoji} {partItem.name} ({itemEffect(partItem)})</button>}
          {jarCount > 0 && <span className="barn-feeder" data-test="barn-jars">🫙 {jarCount} {jarCount === 1 ? 'jar' : 'jars'}</span>}
        </p>}
        {pantry.length > 0 && (
          <div className="bs-pantry-wrap" data-test="barn-pantry">
            <button type="button" className="btn small ghost bs-pantry-toggle" aria-expanded={pantryOpen} onClick={() => setPantryOpen(!pantryOpen)} data-test="pantry-toggle">
              🎒 Bag supplies · {pantryCount} {pantryOpen ? '▾' : '▸'}
            </button>
            {pantryOpen && (
              <ul className="bs-pantry-list">
                {pantry.map((x) => {
                  const cd = useCooldownMs(x);
                  const blocked = busy || cd > 0 || pen.sick || pen.taken || pen.heesheeHeld || (x.use === 'heal' && (pen.fainted || !(pen.health < 100)));
                  const btnLabel = cd > 0 ? left(cd) : x.use === 'heal' && pen.fainted ? 'Fainted' : x.use === 'heal' && !(pen.health < 100) ? 'Full HP' : x.use === 'feeder' ? `Stock +${feederDaysFor(x.days, pen.species)}d` : x.use === 'heal' ? 'Heal' : 'Use';
                  return (
                    <li key={x.id} className="bs-pantry-row" data-test={`pantry-${x.id}`}>
                      <span><b>{x.emoji} {x.name}</b> <small className="num muted">×{shop.own[x.id]}</small><small className="muted"> · {itemEffect(x, pen.species)}</small></span>
                      <button type="button" className="btn small" disabled={blocked} onClick={() => useItem(x)} data-test={`pantry-use-${x.id}`}>{btnLabel}</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        {letGo ? <div className="bs-letgo" role="group" aria-label={`Release ${pen.name}`}>
          <p className="small">Let {pen.name} go? It wanders off into the mines, where anyone can jar it. You included.</p>
          <div className="barn-row"><button className="btn small" onClick={release} disabled={busy || !!b.live} data-test="release-confirm">Release {pen.name}</button><button className="btn small ghost" onClick={() => setLetGo(false)}>Keep it</button></div>
        </div> : <div className="barn-row bs-more">
          <button className="btn small" onClick={toGrudge} data-test="to-grudge">Grudge Match</button>
          <button className="btn small ghost" onClick={toRing} data-test="to-ring">Find a bout</button>
          <button className="btn small ghost" onClick={toSpar} data-test="to-spar">Practice spar</button>
          <button className="btn small ghost" onClick={() => setFacts(true)} data-test="bug-facts">Facts</button>
          {pen.lastBout && <button ref={replayButton} className="btn small ghost" disabled={busy} onClick={replayLast} data-test="bout-replay">Replay last fight</button>}
          <button className="btn small ghost" onClick={() => navigate(`/store?dept=bugs&bug=${pen.id}`)} data-test="barn-store-link">Store</button>
          {rarityOf(pen.species) === 4 ? <span className="small muted" data-test="no-release">Legendary: it can't be released.</span>
            : pen.species === 'steeze' ? <span className="small muted" data-test="no-release">STEEZE? Leave? He just unpacked his golf bag. The stall is his now.</span>
            : <button className="btn small ghost" onClick={() => setLetGo(true)} data-test="release">Release</button>}
          {pen.farmable && <button className="btn small ghost" onClick={toFarm} disabled={busy || !!b.live} data-test="to-farm">To GFR Farms</button>}
        </div>}
      </div>
      <div className="bs-info">
        <div className="barn-tabs" role="tablist" aria-label="Bug details" onKeyDown={keys}>
          {PANES.map(([id, name]) => <button key={id} id={`barn-tab-${id}`} role="tab" tabIndex={tab === id ? 0 : -1} aria-selected={tab === id} aria-controls={`barn-panel-${id}`} className={tab === id ? 'on' : ''} onClick={() => setTab(id)} data-test={`tab-${id}`}>{id === 'gear' && equippedCount > 0 ? `${name} · ${equippedCount}` : name}</button>)}
        </div>
        {tab === 'notes' ? <Notes key={pen.species} bug={BY_ID[pen.species]} />
          : tab === 'gear' ? <GearPane pen={pen} stable={stable} shop={shop} busy={busy} equipItem={equipItem} />
          : tab === 'combat' ? <CombatPane pen={pen} battle={battle} draft={draft} setDraft={setDraft} save={save} busy={busy} locked={!!b.openBout} onGear={() => setTab('gear')} onStats={() => setTab('stats')} />
          : tab === 'stats' ? <StatSheet pen={pen} stance={battle?.stance} />
          : <div className="bs-pane bs-cardpane" id="barn-panel-card" role="tabpanel" aria-labelledby="barn-tab-card"><BugCard species={pen.species} bug={pen} /></div>}
      </div>
    </div>
    {facts && <FactCard species={pen.species} bug={pen} name={pen.name} onClose={() => setFacts(false)} reduced={reduced} />}
  </div>;
}

export default function Barn() {
  const { me } = useSession();
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => { const on = () => setPath(window.location.pathname); window.addEventListener('popstate', on); return () => window.removeEventListener('popstate', on); }, []);
  if (path.replace(/\/$/, '') === '/barn/center') return me ? <Suspense fallback={<div className="screen" />}><BugCenter /></Suspense> : <div className="screen barn"><div className="barn-empty panel"><h1 className="western">バグセンター</h1><p>Sign in to visit the Bug Center.</p><SignIn /></div></div>;
  return <BarnHome me={me} />;
}

function BarnHome({ me }) {
  const [b, setB] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [poke, setPoke] = useState(0);
  const [bout, setBout] = useState(null);
  const [replay, setReplay] = useState(false);
  const replayButton = useRef(null);
  const seenBout = useRef(undefined);
  const wallet = useRef(undefined);
  const loading = useRef(false);
  const reloadQueued = useRef(false);
  const mounted = useRef(true);
  const meRef = useRef(me); meRef.current = me;
  const [fx, setFx] = useState(null); // the FIGHT moment between joining a bout and the ring opening
  const [battleDraft, setBattleDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mutation = useRef(0);
  const [tab, setTab] = useState(() => readBarnUrl(window.location.search).tab);
  const [help, setHelp] = useState(false);
  // The Barn's rooms: your stalls, the ring, the circuit, the gym, the Bugdex. /barn?room=circuit (or gym, or dex) opens on that one.
  const [view, setView] = useState(() => readBarnUrl(window.location.search).room);
  const [pin, setPin] = useState(() => readBarnUrl(window.location.search).pin); // /barn?room=dex&pin=species:1 puts a new form first
  const ring = view === 'ring', stalls = view === 'stalls';
  const openRoom = (nextRoom, { pin: nextPin = null } = {}) => {
    setView(nextRoom);
    if (nextPin !== null) setPin(nextPin);
    navigate(barnUrl({ room: nextRoom, ...(nextRoom === 'dex' && (nextPin ?? pin) ? { pin: nextPin ?? pin } : {}) }));
  };
  const setRing = (on) => openRoom(on ? 'ring' : 'stalls');
  const [grudge, setGrudge] = useState(null); // a bug card's "Grudge Match": the ring opens with that bug walking in first
  const ringOpened = useRef(false);
  const [sound, setSnd] = useState(() => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; } });
  const [, tick] = useState(0);
  const skew = useRef(0);
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wasEgg = useRef(null);
  const [hatched, setHatched] = useState(null);
  const [renameBug, setRenameBug] = useState(null);
  useEffect(() => { setSound(sound); try { localStorage.setItem(SOUND_KEY, sound ? '1' : '0'); } catch { /* private */ } }, [sound]);
  useEffect(() => {
    mounted.current = true;
    const onPop = () => {
      if (window.location.pathname.replace(/\/$/, '') !== '/barn') return;
      const u = readBarnUrl(window.location.search);
      setView(u.room);
      setTab(u.tab);
      setPin(u.pin);
      if (u.bug != null) setSel(u.bug);
    };
    window.addEventListener('popstate', onPop);
    return () => { mounted.current = false; window.removeEventListener('popstate', onPop); };
  }, []);
  const take = (r) => {
    skew.current = r.serverNow - Date.now(); setB(r);
    const last = r.lastBout ?? r.pen?.lastBout; // the newest fight of any of your bugs
    const id = last?.id || last?.at || null;
    // A new fight since the last look, or one decided while you were away (the Barn button was counting it).
    if (id && (r.unseenBout || (seenBout.current !== undefined && id !== seenBout.current))) { setReplay(false); setBout(last); }
    if (r.unseenBout) refreshSession();
    seenBout.current = id;
    if (wallet.current !== undefined && wallet.current !== r.bankroll) refreshSession();
    wallet.current = r.bankroll;
  };
  const load = () => {
    if (pending.current) return;
    if (loading.current) { reloadQueued.current = true; return; }
    loading.current = true;
    const before = mutation.current;
    api('GET', '/barn?seen=1').then((r) => {
      if (!mounted.current) return;
      if (!r?.stable) throw new Error('Could not load the barn.');
      if (before === mutation.current) take(r);
      else reloadQueued.current = true;
    }).catch((e) => {
      if (!mounted.current) return;
      if (before === mutation.current) setErr(e.message);
      else reloadQueued.current = true;
    }).finally(() => {
      loading.current = false;
      if (reloadQueued.current && !pending.current && mounted.current && meRef.current) {
        reloadQueued.current = false;
        load();
      }
    });
  };
  useEffect(() => {
    document.title = "The Barn · Buffalo Bill's Academy";
    seenBout.current = undefined; wallet.current = undefined; setB(null); setBout(null); setBattleDraft(null); setErr('');
    if (me) load();
    const id = setInterval(() => me && !document.hidden && load(), 5000), t = setInterval(() => tick((n) => n + 1), 1000);
    const back = () => { if (me && !document.hidden) load(); };
    document.addEventListener('visibilitychange', back);
    return () => { mutation.current += 1; clearInterval(id); clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [me?.id]);
  // The stall on show: the one you picked ('build' is the slot that sells another), otherwise your partner.
  const [sel, setSel] = useState(() => readBarnUrl(window.location.search).bug);
  const stable = b?.stable, pen = sel === 'build' || sel === 'farm' ? null : stable?.bugs.find((bug) => bug.id === sel) || b?.pen;
  const pick = (id) => { setSel(id); setBattleDraft(null); setMsg(''); setErr(''); setMealResult(''); };
  // Keep following an open ring until its own result arrives. The Barn can clear its live pointer first.
  const [walkedOut, setWalkedOut] = useState(null); // the live fight you closed, { id, you, them } (not `left`: that's the clock formatter)
  const fightId = bout?.live ? bout.id : b?.live;
  const liveId = fightId !== walkedOut?.id ? fightId : null, held = useRef(null), watchFight = useRef(null);
  const backIn = b?.live && b.live === walkedOut?.id ? walkedOut : null; // still going without you: the bar brings you back
  useEffect(() => {
    if (!liveId || !me?.id) return undefined;
    const watch = { id: liveId };
    let finished = false, es = null;
    watchFight.current = watch;
    held.current = null;
    const closeStream = () => { es?.close(); es = null; };
    const pull = async () => {
      if (finished || watchFight.current !== watch) return;
      try {
        const { fight } = await api('GET', `/barn/fight?id=${encodeURIComponent(liveId)}&have=${held.current?.rounds.length || 0}&turn=1`);
        if (finished || watchFight.current !== watch || meRef.current?.id !== me.id) return;
        if (fight?.id !== liveId) {
          watchFight.current = null;
          closeStream();
          setBout((current) => current?.id === liveId && current.live ? null : current);
          if (held.current?.live) setErr('That fight is no longer available.');
          held.current = null;
          load();
          return;
        }
        held.current = mergeFight(held.current, fight); setReplay(false); setBout(held.current);
        if (!held.current.live) { finished = true; closeStream(); load(); }
      } catch { /* the next beat tries again */ }
    };
    const listen = () => {
      closeStream();
      if (document.hidden || finished || watchFight.current !== watch) return;
      try { es = new EventSource(`/api/barn/fight/${encodeURIComponent(liveId)}/events`); es.onmessage = () => pull(); } catch { /* no SSE: the poll carries it */ }
    };
    const back = () => { listen(); if (!document.hidden) pull(); };
    pull(); listen();
    const id = setInterval(() => { if (!document.hidden) pull(); }, 3000);
    document.addEventListener('visibilitychange', back);
    return () => {
      if (watchFight.current === watch) watchFight.current = null;
      clearInterval(id);
      closeStream();
      document.removeEventListener('visibilitychange', back);
    };
  }, [liveId, me?.id]);
  const takeFightAction = (fight) => {
    if (!fight || !mounted.current || held.current?.id !== fight.id || meRef.current?.id !== me?.id) return false;
    held.current = mergeFight(held.current, fight);
    setBout(held.current);
    return true;
  };
  /** A jar at the wild bug your bug has just knocked out on the circuit. `landed` resolves when the thrown jar has finished rocking. */
  const circuitJar = async (landed, jar) => {
    try { const r = await api('POST', '/circuit/jar', { fight: bout.id, have: bout.rounds.length, ...(jar ? { jar } : {}) }); Promise.resolve(landed).then(() => takeFightAction(r.fight)); return r; } catch (e) { return e.message; }
  };
  const sendFightAction = async (action, body) => {
    const watch = watchFight.current;
    if (!watch || watch.id !== liveId) return;
    try {
      const { fight } = await api('POST', `/barn/fight/${encodeURIComponent(liveId)}/${action}`, { ...body, have: held.current?.rounds.length || 0 });
      if (watchFight.current === watch && takeFightAction(fight) && !fight.live) load();
    } catch (e) {
      if (watchFight.current === watch && meRef.current?.id === me?.id) setErr(e.message);
    }
  };
  const lineUp = (moves, extra) => sendFightAction('moves', { moves, ...(extra?.act ? { act: true } : {}), ...(extra?.swap !== undefined ? { swap: extra.swap } : {}) });
  const leaveFight = () => {
    if (watchFight.current?.id === bout.id) watchFight.current = null;
    if (held.current?.id === bout.id) held.current = null;
    if (bout.live) {
      api('POST', `/barn/fight/${encodeURIComponent(bout.id)}/leave`).catch(() => {});
      setWalkedOut({ id: bout.id, you: bout.you?.name, them: bout.them?.name });
    }
    setBout(null);
  };
  useEffect(() => { if (b && !ringOpened.current) { ringOpened.current = true; if (view === 'stalls' && (b.challenges.incoming.length || b.playerChallenges?.incoming.length)) setRing(true); } }, [b]);
  const battle = battleDraft || pen?.battle;
  // hatch moment: the egg's countdown ran out on this screen, so ask the server (it decides)
  useEffect(() => { if (pen?.stage === 'egg' && Date.now() + skew.current >= pen.hatchAt) load(); });
  useEffect(() => {
    if (wasEgg.current && wasEgg.current.id === pen?.id && pen.stage === 'creature') {
      if (wasEgg.current.fossil) {
        sfx.fossilHatch();
        setMsg(wasEgg.current.fossil === 'amber'
          ? `The amber splits under the lamp. Meet ${pen.name}. Nobody tell Payroll.`
          : `The shale cracks clean in two. Meet ${pen.name}. Nobody tell Payroll.`);
        setTimeout(() => voice(BY_ID[pen.species]?.voice), 950);
        setHatched({ ...pen, fossil: wasEgg.current.fossil });
      } else {
        sfx.hatch();
        setMsg(`It hatched! Meet ${pen.name}.`);
        setTimeout(() => voice(BY_ID[pen.species]?.voice), 900);
      }
    }
    wasEgg.current = pen?.stage === 'egg' ? { id: pen.id, fossil: pen.fossil || null } : null;
  }, [pen?.stage, pen?.id, pen?.fossil]);
  const act = async (work) => {
    if (pending.current || bout) return false;
    pending.current = true; mutation.current += 1; setBusy(true);
    setErr(''); setMsg(''); setThought(null);
    try { await work(); return true; } catch (e) { sfx.nope(); setErr(e.message); return false; }
    finally { pending.current = false; setBusy(false); load(); loadShop(); }
  };
  // heal & shop supplies carried from the General Store
  const [shop, setShop] = useState(null);
  const [drag, setDrag] = useState(null); // { from: 'farm' | 'stall', bug } while a bug is dragged over the stall row
  const [thought, setThought] = useState(null);
  const lastThought = useRef({});
  useEffect(() => { setThought(null); }, [pen?.id, view]);
  useEffect(() => {
    if (!thought) return;
    const timer = setTimeout(() => setThought(null), 4800 + thought.delay);
    return () => clearTimeout(timer);
  }, [thought]);
  // Only a successful care receipt gets a reaction. Polling the Barn or
  // changing stalls must never make another bug react to this one’s meal.
  function bond(bug, action, delay = 0) {
    if (shop?.noGags || (action !== 'feed' && action !== 'play')) return;
    if (bug.shaftMood === 'cold' && Math.random() < .6) { setThought(null); return; }
    const line = careThought(bug, action, lastThought.current[action]);
    lastThought.current[action] = line;
    setThought({ id:bug.id, name:bug.name, key:mutation.current, action, line, delay });
  }
  const [mealResult, setMealResult] = useState('');
  const [hintDismissed, setHintDismissed] = useState(() => { try { return !!localStorage.getItem('barn.foodHint'); } catch { return false; } });
  const loadShop = () => api('GET', '/shop').then(setShop).catch(() => {});
  const kit = (shop?.items || []).filter((x) => x.use === 'heal' && shop?.own?.[x.id] > 0).map((x) => ({ id: x.id, name: x.name, emoji: x.emoji, hp: x.hp, have: shop.own[x.id] }));
  useEffect(() => { if (me) loadShop(); }, [me?.id]);
  const dismissHint = () => { try { localStorage.setItem('barn.foodHint', '1'); } catch {} setHintDismissed(true); };
  const ownsFood = (shop?.items || []).some((x) => x.use === 'food' && (shop?.own?.[x.id] || 0) > 0);
  const bugFoodUsed = !!(pen && (shop?.bugUsed?.[pen.id]?.food || (!Object.keys(shop?.bugUsed || {}).length && shop?.used?.food)));
  const hint = ownsFood && !bugFoodUsed && !hintDismissed;
  const heal = (id) => act(async () => {
    const r = await api('POST', '/shop/use', { id, bug: pen.id }); setShop(r);
    setMsg(`${r.healed.name} is back up to ${r.healed.hp}/${r.healed.maxHp} HP.`);
  });
  const feedFood = (id) => act(async () => {
    const r = await api('POST', '/shop/use', { id, bug: pen.id }); setShop(r);
    if (r.fed) {
      setMsg(fedMessage(r.fed)); setMealResult(fedMessage(r.fed)); dismissHint();
      const moreMeals = r.items.some(x => x.use === 'food' && r.own[x.id] > 0);
      bond(pen, 'feed', moreMeals ? MEAL_RESULT_MS : 0);
    }
    sfx.feed?.();
    return r;
  });
  const useItem = (x) => act(async () => {
    const r = await api('POST', '/shop/use', { id: x.id, bug: pen.id }); setShop(r);
    if (r.fed) { setMsg(fedMessage(r.fed)); dismissHint(); bond(pen, 'feed'); }
    else setMsg(x.use === 'feeder' ? `Feeder stocked for ${pen.name}. Needs stay full and +9 XP/day.`
      : x.use === 'food' ? `${pen.name} tucks into ${x.name}. Packed a +${x.heal}% HP lunch for its next fight.`
      : x.use === 'heal' ? `${r.healed.name} is back up to ${r.healed.hp}/${r.healed.maxHp} HP.`
      : `${pen.name} appreciates the ${x.name}.`);
  });
  const equipItem = (id, slot) => act(async () => {
    const r = await api('POST', '/shop/equip', { id, slot, bug: pen.id }); setShop(r);
    if (id == null) setMsg(`Taken off ${pen.name}.`);
    else { const it = r.items?.find((x) => x.id === id); setMsg(`${it?.name || 'Equipped'} is on ${pen.name} now.`); }
  });
  const waryUntil = useRef(0);
  const care = (action) => act(async () => {
      const r = await api('POST', '/barn/care', { action, bug: pen.id }); take(r); setPoke((n) => n + 1);
      const cared = r.stable.bugs.find((bug) => bug.id === pen.id) || r.pen;
      if (cared.stage === 'egg') {
        if (cared.fossil === 'amber') { sfx.heatLamp(); setMsg('The clamp lamp hums. The amber softens at the edge; an antenna twitches inside.'); }
        else if (cared.fossil) { sfx.heatLamp(); setMsg('The clamp lamp clicks hot. Red dust puffs out of the shale seam.'); }
        else { sfx.warm(); setMsg('You keep the egg warm. Something inside kicks back.'); }
      }
      else {
        sfx[action]();
        const wary = r.serverNow >= waryUntil.current && waryCareLine(cared, action, shop);
        if (wary) { waryUntil.current = r.serverNow + 60000; setThought(null); }
        else bond(cared, action);
        if (!wary && cared.shaftMood !== 'cold') setTimeout(() => voice(BY_ID[cared.species]?.voice, cared.needs.mood / 100), 700);
        setMsg(wary || steezeCareLine(action, cared.species) || {
          feed: `${cared.name} tucks in.`, play: `${cared.name} explores the twig you offered, end to end.`, clean: `A fine mist. ${cared.name} grooms its antennae.`,
        }[action]);
      }
  });
  const bury = () => act(async () => {
    take(await api('POST', '/barn/bury', { bug: pen.id })); setSel(null); setBattleDraft(null); setMsg('Laid to rest under the old cottonwood.');
  });
  const wager = (method, url, body) => {
    if (battleDraft) return Promise.resolve(false);
    return act(async () => { take(await api(method, url, body)); await refreshSession(); });
  };
  const watch = (id) => act(async () => { const fight = await api('GET', `/barn/fights/${id}`); setReplay(true); setBout(fight); });
  const saveBattle = () => act(async () => {
    take(await api('PATCH', '/barn/battle', { stance: battleDraft.stance, ...(battleDraft.moves ? { moves: battleDraft.moves } : {}), bug: pen.id }));
    setBattleDraft(null); setMsg('Combat setup saved.');
  });
  const release = () => act(async () => { const name = pen.name; take(await api('POST', '/barn/release', { bug: pen.id })); setSel(null); setMsg(`${name} scuttles off toward the mines. Somebody might jar it someday.`); });
  const sendToFarm = (bug) => act(async () => { take(await api('POST', '/barn/farm', { bug: bug.id })); setSel('farm'); setMsg(`${bug.name} rides out to GFR Farms. Gus waves from the gate.`); });
  const toFarm = () => sendToFarm(pen);
  // a drop on the stall row: a farm bug onto a stall bug (or an empty stall), or a stall bug onto the farm
  const dropStall = (target) => {
    const d = drag; setDrag(null);
    if (!d) return;
    if (d.from === 'stall') return sendToFarm(d.bug);
    const outgoing = sameActiveOf(stable, d.bug) || target;
    act(async () => { take(await api('POST', '/barn/farm/back', { bug: d.bug.id, ...(outgoing ? { swap: outgoing.id } : {}) })); setMsg(backLine(d.bug, outgoing)); });
  };
  const setParty = (bugs) => act(async () => { take(await api('POST', '/barn/party', { bugs })); setMsg(bugs.includes(pen.id) ? `${pen.name} comes to the mine from now on.` : `${pen.name} stays home.`); });
  const setHoldForm = (hold) => act(async () => { take(await api('POST', '/barn/hold-form', { bug: pen.id, hold })); setMsg(hold ? `${pen.name} will keep its distance down the mine.` : `${pen.name} is off the leash.`); });
  const makePartner = () => act(async () => { take(await api('POST', '/barn/partner', { bug: pen.id })); setMsg(`${pen.name} is coming with you now.`); });
  const build = () => act(async () => { take(await api('POST', '/barn/stalls')); await refreshSession(); setSel(null); setMsg('One new stall. It smells of sawdust and ambition.'); });
  if (!me) return <div className="screen barn"><div className="barn-empty panel"><h1 className="western">The Barn</h1><p>Sign in to see your barn.</p><SignIn /></div></div>;
  if (!b) return <div className="screen barn"><div className="barn-empty muted">{err ? <><p role="alert">{err}</p><button className="btn" onClick={() => { setErr(''); load(); }}>Try again</button></> : <>Opening the barn doors…<p className="small barn-lore">{loreLine(Math.floor(Date.now() / 60e3))}</p></>}</div></div>;
  const now = Date.now() + skew.current;
  // Every number on the Ring button is a gold or "fights now" row in the Ring. Others' bouts count only while a bug of yours could join one, as on the server.
  const canJoin = (stable?.bugs || []).some((bug) => bug.stage === 'creature' && !bug.fainted && bug.arena && !bug.heesheeHeld);
  const waiting = b.challenges.incoming.length + (b.playerChallenges?.incoming.length || 0) + (canJoin ? b.bouts.filter((x) => x.hostId !== me.id && !b.challenges.incoming.some((c) => c.from === x.hostId) && !(b.playerChallenges?.incoming || []).some((c) => c.from === x.hostId)).length : 0);
  return (
    <div className="screen barn" data-test="barn">
      <div className="barn-wrap panel">
        <header className="barn-head">
          <h1 className="western">The Barn</h1>
          <div className="barn-head-acts">
            {stable?.bugs.some((bug) => bug.stage === 'creature') && <CenterDoor urgent={stable.bugs.some((bug) => bug.fainted) || !!b.evoNews} />}
            <div className="barn-rooms" role="group" aria-label="Barn">
              {[['stalls', 'Stalls'], ['ring', 'Ring', waiting], ['spar', 'Spar'], ['circuit', 'Circuit'], ['gym', 'Gym'], ['trade', 'Trade', b.tradeWaiting], ['dex', 'Bugdex']].map(([id, label, count]) => <button key={id} className={`btn small barn-room${view === id ? ' on' : ' ghost'}${count && view !== id ? ' waiting' : ''}`} aria-pressed={view === id} aria-label={count ? `${label}, ${count} waiting` : undefined} onClick={() => openRoom(id)} data-test={id === 'ring' ? 'ring-toggle' : `room-${id}`}>{label}{count > 0 && <b className="barn-count" data-test={`${id}-count`}>{count}</b>}</button>)}
            </div>
            <button className="btn small ghost barn-help-btn" onClick={() => setHelp(!help)} aria-expanded={help} aria-controls="barn-help" title="How the Barn works" data-test="barn-help">?</button>
            <button className="btn small ghost" onClick={() => { const v = !sound; setSnd(v); setSound(v); if (v && pen?.stage === 'creature') voice(BY_ID[pen.species]?.voice); }} aria-pressed={sound} title="Barn sounds">{sound ? '🔊' : '🔈'}</button>
          </div>
          {b.evoNews && (b.evoNews.generic
            ? <p className="barn-warn barn-news" role="status" data-test="barn-evo-news">{evoNewsLine(b.evoNews)} <button type="button" className="linklike" data-test="barn-evo-news-see" onClick={() => { const form = b.evoNews.form; openRoom('dex', { pin: form }); act(async () => { take(await api('POST', '/barn/evo-news/ack', { bug: b.evoNews.id })); await refreshSession(); }); }}>See it</button></p>
            : <p className="barn-warn barn-news" role="status" data-test="barn-evo-news">Nurse Hikari left word at the Bug Center — important news about {b.evoNews.name}.</p>)}
          {b.foremanNote && (
            <p className="barn-warn barn-news barn-foreman-note" role="status" data-test="foreman-note">
              {b.foremanNote.text}
              {' '}
              <button type="button" className="linklike" data-test="foreman-note-ack" onClick={() => act(async () => { await api('POST', '/barn/foreman-note/ack', { id: b.foremanNote.id }); await refreshSession(); take(await api('GET', '/barn')); })}>Got it</button>
            </p>
          )}
          {b.heesheeHold && <p className="barn-warn small" role="status" data-test="barn-heeshee-afraid">{b.heesheeHold.line}</p>}
          {b.killNotice && (
            <div className="barn-warn w3 kill-notice-banner" role="alert" data-test="kill-notice-banner">
              <span><strong>{b.killNotice.killerName}&apos;s {b.killNotice.killerBugName}</strong> killed your <strong>{b.killNotice.bugName}</strong> after defeating it in PvP.</span>
              <button type="button" className="btn small ghost" data-test="kill-notice-ack" disabled={busy} onClick={() => act(async () => { take(await api('POST', '/barn/kill-notice/ack', { id: b.killNotice.id })); })}>Acknowledge</button>
            </div>
          )}
          {b.pendingKill && !bout && (
            <div className="steeze-kill-prompt" role="alertdialog" aria-label="Kill defeated bug" data-test="steeze-kill-prompt">
              <div className="steeze-kill-copy">
                <strong>Do you want to kill their bug?</strong>
                <span className="small">{b.pendingKill.killerBugName} defeated {b.pendingKill.victimName}&apos;s {b.pendingKill.victimBugName}.</span>
              </div>
              <div className="steeze-kill-acts">
                <button type="button" className="btn small steeze-kill-btn" data-test="steeze-kill-btn" disabled={busy} onClick={() => act(async () => { const r = await api('POST', '/barn/kill-decision', { fightId: b.pendingKill.fightId, decision: 'kill' }); take(await api('GET', '/barn')); setMsg(r.decision === 'killed' ? `${r.victimBugName} has been killed.` : `Decision: ${r.decision}.`); })}>Kill</button>
                <button type="button" className="btn small ghost" data-test="steeze-spare-btn" disabled={busy} onClick={() => act(async () => { const r = await api('POST', '/barn/kill-decision', { fightId: b.pendingKill.fightId, decision: 'spare' }); take(await api('GET', '/barn')); setMsg(r.decision === 'spared' ? `You spared ${r.victimBugName}.` : `Decision: ${r.decision}.`); })}>Spare</button>
              </div>
            </div>
          )}
        </header>
        {backIn && !bout && <div className="barn-back-in" role="status" data-test="back-in"><span className="barn-back-dot" aria-hidden="true" /><span>{backIn.you && backIn.them ? <>Your <b>{backIn.you}</b> is still in the ring with <b>{backIn.them}</b>.</> : 'Your fight is still going.'}</span><button className="btn small" onClick={() => setWalkedOut(null)} data-test="back-in-go">Back in</button></div>}
        {help && <aside id="barn-help" className="barn-help" data-test="barn-help-panel"><ul>{(HELP[view] || HELP.stalls).map((line) => <li key={line}>{line}</li>)}</ul><button className="btn small ghost" onClick={() => setHelp(false)}>Got it</button></aside>}
        {ring && <Ring b={b} meId={me.id} now={now} busy={busy} unsaved={!!battleDraft} reduced={reduced} Thumb={BugThumb}
          post={(bug, amount) => wager('POST', '/barn/bouts', { stake: amount, bug })}
          join={(id, bug, risk) => wager('POST', `/barn/bouts/${id}/join`, { bug, risk })}
          cancel={(id) => act(async () => { take(await api('DELETE', `/barn/bouts/${id}`)); await refreshSession(); setMsg('Bout cancelled. Your stake is back.'); })}
          call={(to, their, amount, bug) => act(async () => { take(await api('POST', '/barn/challenges', { to, their, stake: amount, bug })); setMsg('Challenge sent. It stands for a day.'); })}
          accept={(id, risk) => wager('POST', `/barn/challenges/${id}/accept`, { risk })}
          drop={(id) => act(async () => { take(await api('DELETE', `/barn/challenges/${id}`)); await refreshSession(); })}
          callPlayer={(to, bugs, amount, taunt) => act(async () => { take(await api('POST', '/barn/player-challenges', { to, bugs, stake: amount, ...(Number.isInteger(taunt) ? { taunt } : {}) })); setMsg('Grudge Match sent. It stands for a day.'); })}
          startGrudge={grudge} onGrudgeStarted={() => setGrudge(null)}
          acceptPlayer={(id, bugs) => wager('POST', `/barn/player-challenges/${id}/accept`, { bugs })}
          dropPlayer={(id) => act(async () => { take(await api('DELETE', `/barn/player-challenges/${id}`)); await refreshSession(); })}
          watch={watch} onFight={(you, them, owner) => setFx({ you, them, owners: [me.name, owner] })} />}
        {fx && <FightFx you={fx.you} them={fx.them} owners={fx.owners} reduced={reduced} Thumb={BugThumb} onDone={() => setFx(null)} />}
        {view === 'spar' && <Spar b={b} reduced={reduced} sound={sound} onSound={() => { setSnd(!sound); setSound(!sound); }} defaultBugId={pen?.id} Thumb={BugThumb} />}
        {view === 'circuit' && <Circuit b={b} busy={busy} act={act} boutOpen={!!bout} />}
        {view === 'gym' && <Gym b={b} sel={pen?.id} busy={busy} act={act} take={take} now={now} />}
        {view === 'dex' && <Bugdex seen={b.dex || []} kept={[...(stable?.bugs || []), ...(stable?.farm || [])].filter((bug) => bug.stage === 'creature' || bug.stage === undefined).map((bug) => bug.species)} pin={[...new Set([...(pin ? [pin] : []), ...newFormsOf(stable?.bugs, b.serverNow)])]} />}
        {view === 'trade' && <Trades meId={me.id} Thumb={BugThumb} onChange={load} />}
        {stalls && (stable?.bugs.length > 0 || stable?.farm?.length > 0) && <Stalls stable={stable} sel={sel === 'build' || sel === 'farm' ? sel : pen?.id} onPick={pick} drag={busy ? null : drag} setDrag={setDrag} onDrop={dropStall} />}
        {stalls && sel === 'farm' && stable && <Farm stable={stable} busy={busy} act={act} take={take} setMsg={setMsg} err={err} setErr={setErr} onRename={setRenameBug} onTrade={() => openRoom('trade')} setDrag={setDrag} />}
        {stalls && sel === 'build' && stable?.nextStall != null && (
          <div className="barn-none" data-test="barn-build">
            <div className="barn-stall" aria-hidden="true"><span>STALL {stable.stalls + 1}</span></div>
            <p>Room for one more bug. The carpenter wants {money(stable.nextStall)} and will not discuss it.</p>
            <button className="btn" onClick={build} disabled={busy || stable.nextStall > b.bankroll} data-test="stall-build">{stable.nextStall > b.bankroll ? `Need ${money(stable.nextStall)}` : `Build it · ${money(stable.nextStall)}`}</button>
          </div>
        )}
        {stalls && !pen && sel !== 'build' && sel !== 'farm' && (
          <div className="barn-none" data-test="barn-empty">
            <div className="barn-stall" aria-hidden="true"><span>EMPTY STALL</span></div>
            <p>Nothing lives here yet. Old miners say the tunnels sometimes leave something behind.</p>
            <button className="mines-btn" onClick={goToMines}>Acid Mines</button>
          </div>
        )}
        {stalls && pen?.stage === 'egg' && (
          <div className="barn-body" data-test="barn-egg">
            <div className={`barn-stage${pen.fossil ? ' extinct' : ''}`}><Stage pen={pen} poke={poke} reduced={reduced} /></div>
            <div className="barn-side">
              <h2 className="barn-name">{pen.fossil === 'amber' ? 'A lump of Shaft 13 amber' : pen.fossil ? 'A fossil slab from Shaft 13' : 'An egg from the mines'}</h2>
              <p className="muted small">{pen.fossil === 'amber'
                ? 'Warm pitch from below the bricked levels. Something inside has too many legs and is waiting on the heat lamp.'
                : pen.fossil
                  ? 'Red-veined shale pried out of the deep seam. Nobody has explained why a clamp lamp wakes it up, and nobody is asking.'
                  : 'Warm, speckled and slightly too heavy. Something in there taps back when you knock.'}</p>
              <div className="barn-hatch"><span className="small muted">Hatches in</span><b className="num" data-test="hatch-left">{left(pen.hatchAt - now)}</b></div>
              <div className="barn-bar"><i style={{ width: `${Math.min(100, Math.max(0, pen.totalMs ? (1 - (pen.hatchAt - now) / Math.max(1, pen.totalMs)) * 100 : ((now - pen.eggAt) / Math.max(1, pen.hatchAt - pen.eggAt)) * 100))}%` }} /></div>
              <div className="barn-acts">
                <button className="btn" onClick={() => care('play')} disabled={busy || pen.warmCoolMs > 0 && now < b.serverNow + pen.warmCoolMs} data-test="act-warm">{pen.fossil ? (pen.atFloor ? 'At max heat' : 'Heat lamp') : 'Keep it warm'}</button>
                <button className="btn ghost" onClick={() => { sfx.egg(); setPoke((n) => n + 1); setMsg(pen.fossil ? 'Tap tap. Something older than coal shifts behind the seam.' : 'Knock knock. Knock knock knock. It knows a joke you don\'t.'); }}>{pen.fossil ? 'Tap it' : 'Knock'}</button>
              </div>
              {pen.fossil && <p className="small muted">The heat lamp wakes it faster.</p>}
            </div>
          </div>
        )}
        {stalls && pen?.stage === 'dead' && (
          <div className="barn-body" data-test="barn-dead">
            <div className="barn-stage grave"><Stage pen={pen} poke={0} reduced={reduced} /></div>
            <div className="barn-side barn-rip">
              <h2 className="barn-name" data-test="creature-name">{pen.name}</h2>
              <p className="small barn-kind">{pen.speciesName} · Level {pen.level} · {pen.record.w}W {pen.record.l}L</p>
              {pen.killedBy
                ? <p className="small" data-test="dead-killed-by">Killed in PvP by <strong>{pen.killedBy.playerName}&apos;s {pen.killedBy.bugName}</strong> on {new Date(pen.diedAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}.</p>
                : <p className="small">It went without food for {isRarePlus(pen.species) ? 'ten days' : 'three weeks'} and quietly passed on {new Date(pen.diedAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}.</p>}
              <p className="small muted">Bugs live fast. Lay it to rest when you're ready.</p>
              <div className="barn-acts"><button className="btn" onClick={bury} disabled={busy} data-test="bury">Lay to rest</button></div>
            </div>
          </div>
        )}
        {stalls && pen?.stage === 'creature' && <Creature key={pen.id} pen={pen} b={b} stable={stable} onRename={setRenameBug} setParty={setParty} setHoldForm={setHoldForm} shop={shop} now={now} busy={busy} care={care} useItem={useItem} equipItem={equipItem} makePartner={makePartner} release={release} toFarm={toFarm} poke={poke} setPoke={setPoke} reduced={reduced}
          tab={tab} setTab={setTab} battle={battle} draft={battleDraft} setDraft={setBattleDraft} save={saveBattle} toRing={() => setRing(true)} toGrudge={() => { setGrudge(pen.id); setRing(true); }} toSpar={() => openRoom('spar')} onGym={() => openRoom('gym')}
          replayLast={() => { setReplay(true); setBout(pen.lastBout); }} replayButton={replayButton} kit={kit} heal={heal} hint={hint} dismissHint={dismissHint} feedFood={feedFood} mealResult={mealResult} clearMeal={() => setMealResult('')} />}
        {bout && !fx && <Bout key={bout.id || bout.at} bout={b.pendingKill && b.pendingKill.fightId === bout.id && !bout.killPrompt ? { ...bout, killPrompt: b.pendingKill } : bout} onKillDecided={load} onLine={lineUp} onForfeit={bout.live ? () => sendFightAction('forfeit') : undefined} onLeave={bout.live ? leaveFight : undefined} onJar={bout.kind === 'circuit' && bout.jar ? circuitJar : undefined} closeLabel={bout.kind === 'circuit' ? 'Back to the circuit' : undefined} replay={replay} reduced={reduced} sound={sound} onSound={() => { setSnd(!sound); setSound(!sound); }} onClose={() => { leaveFight(); requestAnimationFrame(() => (replayButton.current || document.getElementById(`barn-tab-${tab}`) || document.querySelector('[data-test="ring-toggle"]'))?.focus()); }} />}
        {renameBug && <FactCard species={renameBug.species} bug={renameBug} renameId={renameBug.id} name={renameBug.name} reduced={reduced} onClose={() => { setRenameBug(null); load(); }} />}
        {hatched && !bout && !renameBug && <FactCard species={hatched.species} bug={hatched} caught renameId={hatched.id} hatchedFossil={hatched.fossil} name={hatched.name} reduced={reduced} onClose={() => { setHatched(null); load(); }} />}
        <div className="barn-msg small" aria-live="polite">
          {err ? <span className="err" role="alert">{err}</span>
            : stalls && thought && thought.id === pen?.id && shop?.noGags === false
              ? <BarnThought key={thought.key} thought={thought} reduced={reduced} message={msg} />
              : msg}
        </div>
      </div>
    </div>
  );
}
