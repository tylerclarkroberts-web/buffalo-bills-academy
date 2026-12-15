// /colonia: dark-cosmos lobby and /colonia/CODE: Orthographic 3D board + Polytopia floating HUD & radial Tech Tree.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { refreshTurns } from '../turns/useTurns.js';
import {
  TRIBES, SIZES, MAP_TYPES, WIN_MODES, EMBASSY_COST, AMBER_SUGAR,
  unitCost, UNITS, TECHS, GATHER, BUILD, ROAD, PICK, SKILLS, BRANCHES,
  armyCount, atPeace, hasMet, buildCost, buildName, buildPop, canGather, canResearch, gatherPop,
  statsOf, unitOf, canUse, picksFor, canBuild, maxHp, reachable, targets, strike,
  canCapture, canExamine, canInfiltrate, canConvert, convertTargets, canDisband, disbandRefund,
  canHeal, healAmount, isSieged, connectedMounds, unitAt, has, techCost, landlord,
} from '../../../server/colonia/rules.js';
import { COLORS, DEFAULT_YAW, createBoardStage, makeTimeline, playerColor, screenDirToGridDelta } from './board.js';
import { cityName } from './meshes3d.js';
import {
  SKILL_DETAIL, combatModifiers, describeBuildCard, describeGatherCard, describeHudStat,
  describePickChoice, describeRoadCard, describeTechNode, describeTileHover, describeUnitCard,
  moundIncome,
} from './descriptions.js';
import { unitThumbUrl } from './units3d.js';
import { Crest } from './Crest.jsx';
import { play, soundOn, setSound } from './sfx.js';
import './colonia.css';

const TRIBE_IDS = Object.keys(TRIBES);
const REGULAR_IDS = TRIBE_IDS.filter((id) => !TRIBES[id].special);
const SPECIAL_IDS = TRIBE_IDS.filter((id) => TRIBES[id].special);
const LAND_NAME = { field: 'Field', forest: 'Woods', rock: 'Mountain', water: 'Water' };
const TECH_UNIT = Object.fromEntries(Object.entries(UNITS).filter(([, U]) => U.tech && U.tech !== 'never').map(([k, U]) => [U.tech, k]));
const BUILD_ICON = {
  garden: '🍄', tap: '🍯', mine: '💎', port: '⚓', bridge: '🌉', compost: '🌿', works: '⚗️', kiln: '🔥',
  temple: '🛕', foresttemple: '🌲', mtntemple: '⛩', watertemple: '🔱', market: '🏪',
  altar: '🕊', wisdom: '🏛', bazaar: '🎪', tomb: '⚱',
  brood: '🥚', stone: '🪨', canopy: '🏡', vent: '🌋',
  granary: '🌾', midden: '🪵', gallery: '🖼', gall: '🔮', weir: '🧺', gravel: '🪨',
  aphidary: '🌱', lamproom: '🏮', twignursery: '🪹', scalestore: '🦋', sawmill: '🪚',
  buoy: '🛟', hostel: '🛏', larder: '🧀', snare: '🕸',
};
const GATHER_ICON = { crumb: '🍏', aphid: '🐛', fish: '🐟', amber: '🟡' };
const TECH_ICON = {
  forage: '🍏', garden: '🍄', compost: '🌿', strategy: '🛡', diplomacy: '🗡',
  climb: '⛰', quarry: '⛏', smithery: '🔥', meditation: '🧘', philosophy: '🧠',
  fish: '🐟', raft: '🛶', warship: '⚓', ramming: '🪵', aquatism: '🌊',
  ranch: '🐛', spit: '🧪', spiritualism: '🌱', forestry: '🪓', blast: '⚗',
  scout: '🔭', trail: '🪨', trade: '👑', wings: '🦋', frenzy: '⚔',
};
const TECH_SECONDARY_ICON = {
  garden: '🍄', compost: '🔥', strategy: '🕊', diplomacy: '🏛',
  climb: '🏔', quarry: '💎', smithery: '💎', meditation: '👑', philosophy: '✨',
  fish: '🫧', raft: '🟡', warship: '💥', ramming: '🛡', aquatism: '🔱',
  ranch: '🌲', spit: '🌲', spiritualism: '🌲', forestry: '🍯', blast: '💥',
  scout: '🗺', trail: '🌉', trade: '👑', wings: '🛕', frenzy: '💥',
};

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function useDialogFocusTrap(open, dialogRef, restoreRef) {
  useEffect(() => {
    if (!open || !dialogRef.current) return undefined;
    const node = dialogRef.current;
    const prevFocused = document.activeElement;
    const focusables = () => [...node.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    const first = focusables()[0];
    if (first) first.focus();
    const onKeyDown = (e) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) { e.preventDefault(); return; }
      const f = items[0];
      const l = items[items.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === f || !node.contains(document.activeElement)) {
          e.preventDefault();
          l.focus();
        }
      } else if (document.activeElement === l || !node.contains(document.activeElement)) {
        e.preventDefault();
        f.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (prevFocused && typeof prevFocused.focus === 'function' && document.contains(prevFocused)) prevFocused.focus();
      else restoreRef?.current?.focus?.();
    };
  }, [open, dialogRef, restoreRef]);
}

function AphidSvg({ className = 'co-svg-ico' }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <ellipse cx="18" cy="26" rx="12" ry="5.5" fill="#22a84a" transform="rotate(-10 18 26)" />
      <path d="M9 26 Q18 24 27 25" stroke="#15803d" strokeWidth="1.4" fill="none" />
      <path d="M13 22 L11 26 M18 23 L17 27 M23 22 L24 26" stroke="#78350f" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="17" cy="18" rx="7.2" ry="5.5" fill="#ff9f1c" />
      <ellipse cx="16.2" cy="16.5" rx="4.5" ry="2.6" fill="#fbbf24" />
      <circle cx="25" cy="17.5" r="3.2" fill="#451a03" />
      <path d="M27 15.5 L31 12 M27.5 17 L32 16" stroke="#451a03" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="11.5" cy="12" r="3.1" fill="#fff6a1" stroke="#f59e0b" strokeWidth="1" />
    </svg>
  );
}

function WoodsSvg({ className = 'co-svg-ico' }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="9.5" y="24" width="3" height="6" rx="1" fill="#7c4a21" />
      <rect x="23.5" y="24" width="3" height="6" rx="1" fill="#7c4a21" />
      <polygon points="11,9 4,25 18,25" fill="#15803d" />
      <polygon points="25,9 18,25 32,25" fill="#15803d" />
      <rect x="16.5" y="23" width="3" height="8" rx="1" fill="#5c3618" />
      <polygon points="18,6 10,20 26,20" fill="#22c55e" />
      <polygon points="18,12 9,25 27,25" fill="#16a34a" />
    </svg>
  );
}

function TrailSvg({ className = 'co-svg-ico' }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path d="M6 29 C11 22, 24 22, 30 7" stroke="#8c7254" strokeWidth="8" strokeLinecap="round" fill="none" />
      <path d="M6 29 C11 22, 24 22, 30 7" stroke="#e6d5b8" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="11" cy="25.5" r="1.4" fill="#c7b293" />
      <circle cx="18.5" cy="21" r="1.4" fill="#c7b293" />
      <circle cx="25.5" cy="14" r="1.4" fill="#c7b293" />
    </svg>
  );
}

function CrownBadgeSvg() {
  return (
    <svg viewBox="0 0 16 16" className="co-cbadge-svg" aria-hidden="true">
      <path d="M2 12 L2.5 5.5 L5.5 8 L8 3.5 L10.5 8 L13.5 5.5 L14 12 Z" fill="currentColor" stroke="#0f172a" strokeWidth="0.9" strokeLinejoin="round" />
      <rect x="2.5" y="12" width="11" height="1.8" rx="0.7" fill="currentColor" />
    </svg>
  );
}

function NetworkBadgeSvg() {
  return (
    <svg viewBox="0 0 16 16" className="co-cbadge-svg" aria-hidden="true">
      <path d="M8 4 L4 11.5 L12 11.5 Z" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <circle cx="8" cy="4" r="2.1" fill="#ffffff" />
      <circle cx="4" cy="11.5" r="2.1" fill="#ffffff" />
      <circle cx="12" cy="11.5" r="2.1" fill="#ffffff" />
    </svg>
  );
}

function BugFace({ type, tribe, owner = 0, hero = null, color = null, altColor = false }) {
  const src = useMemo(() => unitThumbUrl(type, tribe, owner, hero, color, altColor), [type, tribe, owner, hero, color, altColor]);
  return src
    ? <img src={src} alt="" className="co-thumb" draggable={false} aria-hidden="true" />
    : <span className="co-thumb-fallback" aria-hidden="true">🪲</span>;
}

function ColonyPicker({ tribe, setTribe }) {
  const [tab, setTab] = useState(() => (TRIBES[tribe]?.special ? 'special' : 'regular'));
  const list = tab === 'special' ? SPECIAL_IDS : REGULAR_IDS;
  const selT = TRIBES[tribe] || TRIBES[TRIBE_IDS[0]];
  const startUnit = unitOf(tribe, selT.start || 'grunt');

  return (
    <div className="co-picker">
      <div className="co-seg co-picker-tabs" role="tablist" aria-label="Colony group">
        <button type="button" role="tab" aria-selected={tab === 'regular'} className={tab === 'regular' ? 'on' : ''} onClick={() => setTab('regular')}>
          Regular ({REGULAR_IDS.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'special'} className={tab === 'special' ? 'on' : ''} onClick={() => setTab('special')}>
          Special ({SPECIAL_IDS.length})
        </button>
      </div>

      <div className="co-tribes" role="radiogroup" aria-label="Tribe">
        {list.map((id) => {
          const T = TRIBES[id];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={tribe === id}
              className={tribe === id ? 'on' : ''}
              onClick={() => setTribe(id)}
            >
              <span className="co-tribe-pic" style={{ borderColor: T.color }}>
                <BugFace type={T.start || 'grunt'} tribe={id} owner={null} color={T.color} />
              </span>
              <span className="co-tribe-name">
                <i className="co-swatch" style={{ background: T.color }} />
                <b>{T.name}</b>
              </span>
            </button>
          );
        })}
      </div>

      <div className="co-tribe-detail">
        <div className="co-tribe-detail-head">
          <span className="co-tribe-name">
            <i className="co-swatch" style={{ background: selT.color }} />
            <b>{selT.name}</b>
            {selT.special && <em className="co-special-tag">Special</em>}
          </span>
          <span className="co-tribe-kit-pills">
            <span>🍬{selT.sugar ?? 5}</span>
            <span>{selT.tech ? TECHS[selT.tech].name : 'No tech'}</span>
            <span>{startUnit.name}</span>
          </span>
        </div>
        <p className="co-tribe-blurb">{selT.blurb}</p>
        <small className="co-tribe-kit">{selT.kit}</small>
      </div>
    </div>
  );
}

function Front() {
  const { me } = useSession();
  const [tables, setTables] = useState(null);
  const [hero, setHero] = useState(null);
  const [mode, setMode] = useState('cpu');
  const [tribe, setTribe] = useState(TRIBE_IDS[0]);
  const [cpu, setCpu] = useState(1);
  const [mirror, setMirror] = useState(false);
  const [size, setSize] = useState('small');
  const [mapType, setMapType] = useState('lakes');
  const [win, setWin] = useState('might');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (me) api('GET', '/colonia').then((d) => { setTables(d.tables); setHero(d.hero || null); }).catch((e) => setErr(e.message));
  }, [me?.id]);

  if (!me) {
    return (
      <div className="co-front">
        <h1 className="co-logo">COLONIA</h1>
        <p className="co-note">Sign in on the lobby first.</p>
        <button type="button" className="co-btn" onClick={() => navigate('/')}>Back to the lobby</button>
      </div>
    );
  }

  const activeTables = (tables || []).filter((t) => t.status !== 'over');
  const finishedTables = (tables || []).filter((t) => t.status === 'over').slice(0, 4);
  const hasActiveCpu = activeTables.some((t) => t.mode === 'cpu');

  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      const v = await api('POST', '/colonia/tables', { mode, tribe, size, mapType, win, cpu: mode === 'cpu' ? cpu : 0, mirror: mode === 'cpu' ? mirror : false });
      refreshTurns();
      navigate(`/colonia/${v.code}`);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="co-front" data-test="colonia-front">
      <div className="co-front-top">
        <button type="button" className="co-pill-btn" onClick={() => navigate('/?tab=games')}>← Lobby</button>
      </div>
      <h1 className="co-logo">COLONIA</h1>
      <p className="co-tagline">Tiny isometric bug empires. Stupid serious diplomacy.</p>

      {activeTables.map((t) => (
        <button key={t.code} type="button" className={`co-row ${t.myTurn ? 'up' : ''}`} onClick={() => navigate(`/colonia/${t.code}`)}>
          <b>{t.name}</b>
          <span>{t.label}</span>
        </button>
      ))}

      {finishedTables.length > 0 && (
        <div className="co-finished">
          <small>Finished games</small>
          {finishedTables.map((t) => (
            <button key={t.code} type="button" className="co-row done" onClick={() => navigate(`/colonia/${t.code}`)}>
              <b>{t.name}</b>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      )}

      <section className="co-setup">
        <div className="co-seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'cpu'} className={mode === 'cpu' ? 'on' : ''} onClick={() => setMode('cpu')}>vs CPU</button>
          <button type="button" role="tab" aria-selected={mode === 'friends'} className={mode === 'friends' ? 'on' : ''} onClick={() => setMode('friends')}>With friends</button>
        </div>

        <ColonyPicker tribe={tribe} setTribe={setTribe} />

        {mode === 'cpu' && (
          <>
            <div className="co-opt">
              <span>CPU colonies</span>
              <span className="co-mini">
                {[1, 2, 3].map((n) => <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>)}
              </span>
            </div>
            <div className="co-opt">
              <span>CPU tribes</span>
              <span className="co-mini">
                <button type="button" className={!mirror ? 'on' : ''} onClick={() => setMirror(false)}>Random</button>
                <button type="button" className={mirror ? 'on' : ''} onClick={() => setMirror(true)}>Mirror</button>
              </span>
            </div>
          </>
        )}

        <div className="co-opt">
          <span>Map size</span>
          <span className="co-mini co-mini-wrap">
            {Object.keys(SIZES).map((k) => (
              <button key={k} type="button" className={size === k ? 'on' : ''} onClick={() => setSize(k)} aria-label={`${k} map, ${SIZES[k]} by ${SIZES[k]}`}>
                {k[0].toUpperCase() + k.slice(1)} · {SIZES[k]}
              </button>
            ))}
          </span>
        </div>

        <div className="co-opt co-opt-col">
          <div className="co-opt-head">
            <span>Map type</span>
            <small>{MAP_TYPES[mapType]?.name}</small>
          </div>
          <span className="co-mini co-mini-wrap" role="radiogroup" aria-label="Map type">
            {Object.entries(MAP_TYPES).map(([k, M]) => (
              <button key={k} type="button" role="radio" aria-checked={mapType === k} className={mapType === k ? 'on' : ''} onClick={() => setMapType(k)}>
                {M.short}
              </button>
            ))}
          </span>
          <small className="co-map-desc">{MAP_TYPES[mapType]?.desc}</small>
        </div>

        <div className="co-opt">
          <span>Win by</span>
          <span className="co-mini">
            {Object.entries(WIN_MODES).map(([k, label]) => (
              <button key={k} type="button" className={win === k ? 'on' : ''} onClick={() => setWin(k)}>{label}</button>
            ))}
          </span>
        </div>

        <p className="co-note">{win === 'might' ? 'Take every capital to win.' : 'Highest score after the turn limit (or take every capital).'}</p>
        <p className="co-note">A win pays your bankroll: $200 against the CPU, $600 with friends.</p>
        {hero && <p className="co-note co-hero-note">Level-5 mounds summon <b>{hero.name}</b> · Wins give it +30 XP.</p>}
        {mode === 'cpu' && hasActiveCpu && <p className="co-note">Starting a new solo game replaces your current CPU game.</p>}
        {err && <p className="co-err">{err}</p>}

        <button type="button" className="co-btn primary wide" disabled={busy} onClick={go} data-test="colonia-start">
          {mode === 'cpu' ? 'Start Game' : 'Create Table'}
        </button>
        <p className="co-note">{mode === 'cpu' ? 'CPU rivals take their turns right after yours.' : 'Up to 4 colonies. Invite friends with the table link.'}</p>
      </section>
    </div>
  );
}

function Lobby({ v, act, busy, err }) {
  const [cpu, setCpu] = useState(0);
  const [mirror, setMirror] = useState(false);
  const [copied, setCopied] = useState(false);
  const [joinTribe, setJoinTribe] = useState(() => TRIBE_IDS.find((id) => !v.seats.some((s) => s.tribe === id)) || TRIBE_IDS[0]);
  const url = `${window.location.origin}/colonia/${v.code}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* shown inline */ }
  };
  return (
    <div className="co-front" data-test="colonia-room">
      <div className="co-front-top">
        <button type="button" className="co-pill-btn" onClick={() => navigate('/colonia')}>← Colonia</button>
      </div>
      <h2 className="co-room-name">{v.name}</h2>
      <section className="co-setup">
        <p className="co-note">{WIN_MODES[v.settings?.win || 'score']} · {MAP_TYPES[v.settings?.mapType || 'lakes']?.name} · {v.settings?.size ? `${SIZES[v.settings.size] || 16}×${SIZES[v.settings.size] || 16}` : 'Auto map'}</p>
        {v.seats.map((s, i) => {
          const sCol = s.color || playerColor(null, i, v.seats);
          return (
            <div key={i} className="co-seat">
              <i style={{ background: sCol }} />
              <b>{s.name}</b>
              <span className="co-seat-tribe">
                <i className="co-swatch" style={{ background: sCol }} />
                {TRIBES[s.tribe]?.short}
              </span>
            </div>
          );
        })}
        <button type="button" className="co-link" onClick={copy}>{copied ? 'Copied!' : url.replace(/^https?:\/\//, '')}</button>
        {v.isHost && (
          <>
            <div className="co-opt">
              <span>Add CPU colonies</span>
              <span className="co-mini">
                {[0, 1, 2, 3].filter((n) => n + v.seats.length <= 4).map((n) => (
                  <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>
                ))}
              </span>
            </div>
            {cpu > 0 && (
              <div className="co-opt">
                <span>CPU tribes</span>
                <span className="co-mini">
                  <button type="button" className={!mirror ? 'on' : ''} onClick={() => setMirror(false)}>Random</button>
                  <button type="button" className={mirror ? 'on' : ''} onClick={() => setMirror(true)}>Mirror</button>
                </span>
              </div>
            )}
          </>
        )}
        {!v.isHost && v.me < 0 && <ColonyPicker tribe={joinTribe} setTribe={setJoinTribe} />}
        {err && <p className="co-err">{err}</p>}
        {v.isHost
          ? <button type="button" className="co-btn primary wide" disabled={busy || v.seats.length + cpu < 2} onClick={() => act('start', { cpu, mirror })}>Start</button>
          : v.me < 0
            ? <button type="button" className="co-btn primary wide" disabled={busy} onClick={() => act('join', { tribe: joinTribe })}>Join</button>
            : <p className="co-note">Waiting for the host to start.</p>}
      </section>
    </div>
  );
}

function Colonies({ v, my = false, busy = false, onAct = null }) {
  const [confirmBreak, setConfirmBreak] = useState(null);
  const g = v.game;
  const me = v.me;
  const P = g.players[me];
  const hasStrategy = my && has(g, me, 'strategy');
  const hasDip = my && has(g, me, 'diplomacy');
  const capOf = (p) => g.mounds.find((m) => m && m.owner === p && m.cap >= 0);

  return (
    <div className="co-colonies-wrap">
      <div className="co-colonies">
        {v.seats.map((s, i) => {
          const pl = g.players[i];
          const isMe = i === me;
          const met = isMe || !!pl.met || !!g.over;
          const peace = !isMe && atPeace(g, me, i);
          const inOffer = !isMe && (g.offers || []).some((o) => o.from === i && o.to === me);
          const outOffer = !isMe && (g.offers || []).some((o) => o.from === me && o.to === i);
          const rivalCap = capOf(i);
          const hasEmbassy = !!rivalCap?.embassies?.includes(me);
          const sCol = playerColor(g, i, v.seats);
          return (
            <div key={i} className={`co-col-row ${pl.alive ? '' : 'out'}`}>
              <div className="co-col-main">
                <i style={{ background: sCol }} />
                <b>{s.name}{isMe ? ' (you)' : ''}</b>
                <span className="co-seat-tribe">
                  <i className="co-swatch" style={{ background: sCol }} />
                  {TRIBES[s.tribe]?.short}
                </span>
                {!isMe && pl.alive && met && (
                  <span className={`co-rel-pill ${peace ? 'peace' : 'war'}`}>{peace ? 'Peace' : 'At War'}</span>
                )}
                <span className="co-col-turn">
                  {s.left ? 'walked off' : !pl.alive ? 'wiped out' : !met ? 'unmet' : v.status === 'playing' && g.up === i ? (isMe ? 'your go' : 'their go') : ''}
                </span>
                <b>{pl.score.toLocaleString()}</b>
              </div>
              {onAct && my && !isMe && pl.alive && met && !g.over && (
                <div className="co-col-dip">
                  {inOffer && (
                    <>
                      <button type="button" className="co-btn small primary" disabled={busy} onClick={() => onAct({ k: 'peace_respond', from: i, accept: true })}>Accept Peace</button>
                      <button type="button" className="co-btn small" disabled={busy} onClick={() => onAct({ k: 'peace_respond', from: i, accept: false })}>Decline</button>
                    </>
                  )}
                  {!inOffer && peace && (
                    confirmBreak === i ? (
                      <span className="co-dip-warn">
                        <small>Freezes your bugs & disbands units in their borders!</small>
                        <button type="button" className="co-btn small danger" disabled={busy} onClick={() => { setConfirmBreak(null); onAct({ k: 'peace_break', with: i }); }}>Confirm Break</button>
                        <button type="button" className="co-btn small" onClick={() => setConfirmBreak(null)}>Cancel</button>
                      </span>
                    ) : (
                      <button type="button" className="co-btn small danger" disabled={busy} onClick={() => setConfirmBreak(i)}>Break Peace</button>
                    )
                  )}
                  {!inOffer && !peace && (
                    outOffer
                      ? <span className="co-subnote">Peace offered</span>
                      : hasStrategy && !P?.brokePeace?.[i] && (
                        <button type="button" className="co-btn small" disabled={busy} onClick={() => onAct({ k: 'peace_offer', to: i })}>Offer Peace</button>
                      )
                  )}
                  {hasDip && rivalCap && (
                    hasEmbassy
                      ? <span className="co-subnote">Embassy (+{peace ? 4 : 2} 🍬/t)</span>
                      : (
                        <button type="button" className="co-btn small" disabled={busy || P.sugar < EMBASSY_COST} onClick={() => onAct({ k: 'embassy', target: i })}>
                          Embassy · 🍬{EMBASSY_COST}
                        </button>
                      )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {(has(g, me, 'diplomacy') || g.over) && (g.treaties || []).some(([a, b]) => a !== me && b !== me) && (
        <div className="co-other-treaties">
          <small>World treaties:</small>
          {(g.treaties || []).filter(([a, b]) => a !== me && b !== me).map(([a, b]) => (
            <span key={`${a}-${b}`} className="co-rel-pill peace">
              {v.seats[a]?.name} 🤝 {v.seats[b]?.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function newsLine(e, v) {
  const own = (n) => `${n}'${n.endsWith('s') ? '' : 's'}`;
  const who = e.p >= 0 ? (v.seats[e.p]?.name || 'Someone') : 'Something in the fog';
  const U = (t, p) => (v.seats?.[p]?.tribe ? unitOf(v.seats[p].tribe, t)?.name.toLowerCase() : null) || UNITS[t]?.name.toLowerCase() || 'bug';
  if (e.k === 'attack') {
    const atk = e.fromFog || e.p < 0 ? 'Something in the fog' : `${own(who)} ${U(e.type, e.p)}`;
    const def = e.toFog || e.foe < 0 ? 'something in the fog' : `${e.foe === v.me ? 'your' : own(v.seats[e.foe]?.name || 'someone')} ${U(e.foeType, e.foe)}`;
    return `${atk} hit ${def} for ${e.dmg}${e.killed ? ' (KO)' : e.died ? ' and died' : ''}.`;
  }
  if (e.k === 'capture') return `${who} took ${e.from === v.me ? 'your mound' : 'a mound'}.`;
  if (e.k === 'infiltrate') return `${who} sparked a rebel riot in ${e.foe === v.me ? 'your mound' : 'a mound'}!`;
  if (e.k === 'embassy') return `${who} opened an embassy in ${e.foe === v.me ? 'your capital' : `${own(v.seats[e.foe]?.name || 'a rival')} capital`}.`;
  if (e.k === 'peace_offer') return `${who} offered ${e.foe === v.me ? 'you' : v.seats[e.foe]?.name || 'someone'} a Peace Treaty.`;
  if (e.k === 'peace_respond') return `${who} ${e.accept ? 'accepted' : 'declined'} ${e.from === v.me ? 'your' : `${own(v.seats[e.from]?.name || 'a')}`} Peace Treaty.`;
  if (e.k === 'peace_break') return `${who} broke Peace Treaty with ${e.foe === v.me ? 'you' : v.seats[e.foe]?.name || 'someone'}!`;
  if (e.k === 'left') return v.seats?.[e.p]?.tribe === 'steeze' ? `${who} boarded the flight to SFO.` : `${who} walked off.`;
  if (e.k === 'train') return `${who} ${e.brood ? 'hatched' : 'trained'} a ${U(e.type, e.p)}.`;
  if (e.k === 'clear') return `${who} cleared a tile.`;
  if (e.choice === 'giant') return `${who} raised ${v.seats[e.p]?.hero?.name || 'a behemoth'}.`;
  return null;
}

// Pure straight-spoke 25-tech radial layout in an 800x800 viewBox (5 spokes × [1 T1 + 2 T2 + 2 T3])
const SPOKE_BASE = [0, (72 * Math.PI) / 180, (144 * Math.PI) / 180, (-144 * Math.PI) / 180, (-72 * Math.PI) / 180];
const FORK_RAD = (18 * Math.PI) / 180;
const RAD_T1 = 114;
const RAD_T2 = 216;
const RAD_T3 = 326;

const TECH_SLOT = {
  forage: [0, RAD_T1, 0],
  garden: [0, RAD_T2, -1],
  compost: [0, RAD_T3, -1],
  strategy: [0, RAD_T2, 1],
  diplomacy: [0, RAD_T3, 1],
  climb: [1, RAD_T1, 0],
  quarry: [1, RAD_T2, 1],
  smithery: [1, RAD_T3, 1],
  meditation: [1, RAD_T2, -1],
  philosophy: [1, RAD_T3, -1],
  fish: [2, RAD_T1, 0],
  raft: [2, RAD_T2, -1],
  warship: [2, RAD_T3, -1],
  ramming: [2, RAD_T2, 1],
  aquatism: [2, RAD_T3, 1],
  ranch: [3, RAD_T1, 0],
  spit: [3, RAD_T2, -1],
  spiritualism: [3, RAD_T3, -1],
  forestry: [3, RAD_T2, 1],
  blast: [3, RAD_T3, 1],
  scout: [4, RAD_T1, 0],
  trail: [4, RAD_T2, -1],
  trade: [4, RAD_T3, -1],
  wings: [4, RAD_T2, 1],
  frenzy: [4, RAD_T3, 1],
};

function radialTechLayout() {
  const cx = 400;
  const cy = 400;
  const posOf = {};
  const nodes = [];
  const edges = [];

  for (const [key, T] of Object.entries(TECHS)) {
    const [spoke, rad, side] = TECH_SLOT[key];
    const a = SPOKE_BASE[spoke] + side * FORK_RAD;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    posOf[key] = { x, y };
    nodes.push({ key, T, x, y, bi: T.branch });
  }
  for (const [key, T] of Object.entries(TECHS)) {
    const to = posOf[key];
    const from = T.needs && posOf[T.needs] ? posOf[T.needs] : { x: cx, y: cy };
    edges.push({ fromKey: T.needs || null, toKey: key, x1: from.x, y1: from.y, x2: to.x, y2: to.y, needs: T.needs });
  }
  return { nodes, edges };
}
const RADIAL_LAYOUT = radialTechLayout();

// Standalone projected overlay component: moves DOM nodes via direct refs on pan/zoom without re-rendering Game
const BoardOverlay = memo(function BoardOverlay({ stage, aimHit }) {
  const [snap, setSnap] = useState({ cities: [], units: [], marks: [], aim: null });
  const structSigRef = useRef('');
  const cityRefs = useRef(new Map());
  const unitRefs = useRef(new Map());
  const markRefs = useRef(new Map());
  const aimElRef = useRef(null);

  useEffect(() => {
    if (!stage) return undefined;
    stage.setProjectHandler((next) => {
      const cSig = next.cities.map((c) => `${c.idx}:${c.name}:${c.level}:${c.pop}:${c.owner}:${c.color || ''}:${c.sieged ? 1 : 0}:${c.cap ? 1 : 0}:${c.isMineCap ? 1 : 0}:${c.connected ? 1 : 0}:${c.rioting ? 1 : 0}:${c.hasPick ? 1 : 0}`).join('|');
      const uSig = next.units.map((u) => `${u.id}:${u.color || ''}:${u.hp}:${u.hurt ? 1 : 0}:${u.vet ? 1 : 0}:${u.hot ? 1 : 0}:${u.aimed ? 1 : 0}:${u.ready ? 1 : 0}`).join('|');
      const mSig = next.marks.map((m, i) => `${i}:${m.text}`).join('|');
      const aSig = next.aim ? `${next.aim.tx},${next.aim.ty}` : '';
      const fullSig = `${cSig}#${uSig}#${mSig}#${aSig}`;

      if (fullSig === structSigRef.current) {
        for (const c of next.cities) {
          const el = cityRefs.current.get(c.idx);
          if (el) el.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, 0)`;
        }
        for (const u of next.units) {
          const el = unitRefs.current.get(u.id);
          if (el) {
            el.style.transform = `translate3d(${u.x}px, ${u.y}px, 0) translate(-50%, -100%)`;
            const badge = el.lastElementChild;
            if (badge) {
              badge.style.transform = `translate(${u.bx}px, ${u.by}px) translate(-50%, -50%)`;
              badge.style.setProperty('--bs', `${u.bs}px`);
            }
          }
        }
        next.marks.forEach((mk, idx) => {
          const el = markRefs.current.get(idx);
          if (el) {
            el.style.transform = `translate3d(${mk.x}px, ${mk.y}px, 0) translate(-50%, -50%)`;
            el.style.opacity = String(Math.max(0, 1 - Math.max(0, (mk.p - 0.55) / 0.45)));
          }
        });
        if (next.aim && aimElRef.current) {
          aimElRef.current.style.transform = `translate3d(${next.aim.x}px, ${next.aim.y}px, 0) translate(-50%, -135%)`;
        }
      } else {
        structSigRef.current = fullSig;
        setSnap(next);
      }
    });
    return () => stage.setProjectHandler(null);
  }, [stage]);

  return (
    <div className="co-overlay" aria-hidden="true">
      {snap.cities.map((c) => {
        const need = c.level + 1;
        const segs = Array.from({ length: Math.min(8, need) }, (_, i) => i < c.pop);
        const tCol = c.color || (c.owner != null && c.owner >= 0 ? COLORS[c.owner % COLORS.length] : '#94a3b8');
        return (
          <div
            key={c.idx}
            ref={(el) => { if (el) cityRefs.current.set(c.idx, el); else cityRefs.current.delete(c.idx); }}
            className={`co-city-tag ${c.hasPick ? 'pick' : ''} ${c.isMineCap ? 'my-cap' : ''}`}
            style={{ transform: `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, 0)` }}
          >
            <div className="co-city-name">
              {c.cap && (
                <span className={`co-cbadge cap ${c.isMineCap ? 'mine' : ''}`} style={{ background: tCol }} title={c.isMineCap ? 'Your Capital' : 'Capital'}>
                  <CrownBadgeSvg />
                </span>
              )}
              {!c.cap && c.owner >= 0 && c.connected && (
                <span className="co-cbadge net" style={{ background: tCol }} title="Connected to Capital">
                  <NetworkBadgeSvg />
                </span>
              )}
              <span>{c.name}</span>
              <em>{c.level}</em>
              {c.isMineCap && <span className="co-home-tag">CAP</span>}
              {c.hasPick && <span className="co-pick-pip">🎁</span>}
              {c.rioting && <span className="co-siege" title="Riot">🔥</span>}
              {c.sieged && <span className="co-siege" title="Sieged">⚔</span>}
            </div>
            <div className="co-pop-bar" style={{ borderColor: tCol }}>
              {segs.map((filled, i) => <i key={i} className={filled ? 'on' : ''} style={filled ? { background: tCol } : undefined} />)}
            </div>
          </div>
        );
      })}

      {snap.units.map((u) => (
        <div
          key={u.id}
          ref={(el) => { if (el) unitRefs.current.set(u.id, el); else unitRefs.current.delete(u.id); }}
          className={`co-u-tag ${u.hot ? 'hot' : ''} ${u.aimed ? 'aim' : ''}`}
          style={{ transform: `translate3d(${u.x}px, ${u.y}px, 0) translate(-50%, -100%)` }}
        >
          <span className="co-u-left">
          {u.vet && <span className="co-u-vet">★</span>}
          <span
            className={`co-u-hp ${u.hurt || u.hot || u.aimed ? 'pill' : 'flat'} ${u.hp <= u.maxHp / 2 ? 'low' : ''}`}
            style={u.hurt || u.hot || u.aimed ? { borderColor: u.color || COLORS[u.owner % COLORS.length] } : undefined}
          >
            {u.hp}
          </span>
          </span>
          <span
            className={`co-u-crest ${u.ready ? 'ready' : ''}`}
            data-test={u.ready ? 'colonia-ready-mark' : undefined}
            style={{ transform: `translate(${u.bx}px, ${u.by}px) translate(-50%, -50%)`, '--bs': `${u.bs}px` }}
          >
            <Crest type={u.type} color={u.color || COLORS[u.owner % COLORS.length]} ready={u.ready} />
          </span>
        </div>
      ))}

      {snap.aim && aimHit && (
        <div
          ref={aimElRef}
          className="co-aim-float"
          style={{ transform: `translate3d(${snap.aim.x}px, ${snap.aim.y}px, 0) translate(-50%, -135%)` }}
        >
          {aimHit.dmg >= aimHit.hp ? 'KO!' : `-${aimHit.dmg}`}
        </div>
      )}

      {snap.marks.map((mk, idx) => (
        <div
          key={idx}
          ref={(el) => { if (el) markRefs.current.set(idx, el); else markRefs.current.delete(idx); }}
          className="co-float-mark"
          style={{
            transform: `translate3d(${mk.x}px, ${mk.y}px, 0) translate(-50%, -50%)`,
            color: mk.color || '#fff',
            opacity: Math.max(0, 1 - Math.max(0, (mk.p - 0.55) / 0.45)),
          }}
        >
          {mk.text}
        </div>
      ))}
    </div>
  );
});

function HoverTip({ tip }) {
  if (!tip?.data || typeof window === 'undefined') return null;
  const { rect, data } = tip;
  const maxW = 270;
  const pad = 8;
  const vw = window.innerWidth || 800;
  const vh = window.innerHeight || 600;
  const cx = rect.left + rect.width / 2;
  const left = Math.max(pad, Math.min(vw - maxW - pad, cx - maxW / 2));
  const placeAbove = rect.top > 170;
  const style = placeAbove
    ? { left, bottom: Math.max(pad, vh - rect.top + 8) }
    : { left, top: Math.min(vh - 120, rect.bottom + 8) };

  return (
    <div className="co-tip-pop" role="tooltip" style={style} data-test="colonia-tooltip">
      <div className="co-tip-head">
        <b>{data.title}</b>
        {data.badge && <span className="co-tip-badge">{data.badge}</span>}
      </div>
      {data.statsLine && <div className="co-tip-stats">{data.statsLine}</div>}
      {data.lines?.map((line, i) => <div key={i} className="co-tip-line">{line}</div>)}
      {data.disabledWhy && <div className="co-tip-why">{data.disabledWhy}</div>}
      {data.flavor && <div className="co-tip-flavor">{data.flavor}</div>}
    </div>
  );
}

function BoardHoverCard({ info }) {
  if (!info) return null;
  return (
    <aside className="co-hover-card" aria-live="polite" data-test="colonia-hover-card">
      <div className="co-hover-head">
        <b>{info.title}</b>
        <span>{info.subtitle}</span>
      </div>
      {info.badges?.length > 0 && (
        <div className="co-hover-badges">
          {info.badges.map((b, i) => <span key={i}>{b}</span>)}
        </div>
      )}
      {info.details?.map((d, i) => d && <div key={i} className="co-hover-line">{d}</div>)}
      {info.moveHint && <div className="co-hover-move">{info.moveHint}</div>}
      {info.strikeHint && (
        <div className="co-hover-strike">
          <b>{info.strikeHint.summary}</b>
          {info.strikeHint.mods?.length > 0 && (
            <div className="co-mod-chips">
              {info.strikeHint.mods.map((m, i) => <span key={i}>{m}</span>)}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function Game({ v, setV }) {
  const g = v.game;
  const me = v.me;
  const P = g.players[me];
  const my = v.myTurn;

  const hostRef = useRef(null);
  const stageRef = useRef(null);
  const sheetRef = useRef(null);
  const techRef = useRef(null);
  const anim = useRef(null);
  const played = useRef(0);
  const seenSent = useRef(0);
  const raf = useRef(0);
  const tapHandlerRef = useRef(null);
  const hoverHandlerRef = useRef(null);
  const cancelHandlerRef = useRef(null);
  const aimLocked = useRef(false);

  const [sel, setSel] = useState(null);
  const [stageState, setStageState] = useState(null);
  const [aim, setAim] = useState(null);
  const [kbCur, setKbCur] = useState(null);
  const [hoverTile, setHoverTile] = useState(null);
  const [tip, setTip] = useState(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [err, setErr] = useState('');
  const [glErr, setGlErr] = useState('');
  const [glRetry, setGlRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tech, setTech] = useState(false);
  const [pickTech, setPickTech] = useState(null);
  const [techZoom, setTechZoom] = useState(1);
  const techStageRef = useRef(null);
  const [sheet, setSheet] = useState(null);
  const [quit, setQuit] = useState(false);
  const [peek, setPeek] = useState(false);
  const [replayingRival, setReplayingRival] = useState(false);
  const [newsSeen, setNewsSeen] = useState(0);
  const [sound, setSnd] = useState(soundOn);

  useDialogFocusTrap(!!sheet, sheetRef, hostRef);
  useDialogFocusTrap(tech, techRef, hostRef);

  const clearTip = () => setTip(null);
  const showTip = (e, data) => {
    if (!data) return;
    if (e.type === 'pointerenter' && e.pointerType !== 'mouse') return;
    if (e.type === 'focus') {
      try { if (!e.currentTarget?.matches(':focus-visible')) return; } catch { return; }
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setTip({ rect, data });
  };
  const tipProps = (data) => (data ? {
    onPointerEnter: (e) => showTip(e, data),
    onPointerLeave: clearTip,
    onFocus: (e) => showTip(e, data),
    onBlur: clearTip,
  } : {});

  const unit = sel ? unitAt(g, sel.x, sel.y) : null;
  const mine = unit && unit.owner === me && my ? unit : null;
  const moves = useMemo(() => (mine ? reachable(g, mine) : []), [g, mine]);
  const hits = useMemo(() => (mine ? targets(g, mine).map((d) => ({ ...d, ...strike(g, mine, d) })) : []), [g, mine]);
  const converts = useMemo(() => (mine ? convertTargets(g, mine) : []), [g, mine]);
  const ready = useMemo(() => (my ? g.units.filter((u) => {
    if (u.owner !== me) return false;
    if (reachable(g, u).length > 0 || targets(g, u).length > 0 || convertTargets(g, u).length > 0 || canCapture(g, u) || canExamine(g, u)) return true;
    if (u.type === 'cloak' && !u.acted) {
      return g.mounds.some((m) => m && canInfiltrate(g, u, m.x, m.y));
    }
    return false;
  }) : []), [g, me, my]);
  const readyIds = useMemo(() => new Set(ready.map((u) => u.id)), [ready]);
  const myUnitCount = useMemo(() => P.army ?? armyCount(g, me), [g, me, P.army]);
  const incomingOffers = useMemo(() => (my ? (g.offers || []).filter((o) => o.to === me) : []), [g.offers, me, my]);
  const dueAt = my ? g.mounds.findIndex((m) => m && m.owner === me && m.picks?.length) : -1;
  const due = g.mounds[dueAt];
  const anyAffordableTech = useMemo(
    () => my && Object.entries(TECHS).some(([k, T]) => !P.techs.includes(k) && canResearch(g, me, k) && has(g, me, T.needs) && P.sugar >= techCost(g, me, k)),
    [g, me, my, P.techs, P.sugar],
  );

  useEffect(() => { aimLocked.current = false; setAim(null); }, [sel?.x, sel?.y, mine?.id]);
  useEffect(() => {
    if (sel) stageRef.current?.ensureTileVisible(sel.x, sel.y, 225);
  }, [sel?.x, sel?.y]);
  useEffect(() => {
    if (due) stageRef.current?.ensureTileVisible(due.x, due.y, 260);
  }, [dueAt, due?.x, due?.y, due?.picks?.[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!confirmEnd) return undefined;
    const id = setTimeout(() => setConfirmEnd(false), 4000);
    return () => clearTimeout(id);
  }, [confirmEnd]);
  useEffect(() => {
    const onKey = (e) => {
      if (tech && (e.key === 't' || e.key === 'T')) { clearTip(); setTech(false); return; }
      if (e.key === 'Escape') {
        clearTip();
        if (anim.current?.rival) skipReplay();
        else if (tech) setTech(false);
        else if (sheet) setSheet(null);
        else if (aim) { aimLocked.current = false; setAim(null); }
        else if (sel) { setSel(null); setKbCur(null); stageRef.current?.setCursor(null); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tech, sheet, aim, sel]);

  const zoomTech = (dir) => {
    const el = techStageRef.current, next = Math.max(1, Math.min(3, techZoom + dir * 0.5));
    if (!el || next === techZoom) return;
    const k = next / techZoom, cx = el.scrollLeft + el.clientWidth / 2, cy = el.scrollTop + el.clientHeight / 2;
    setTechZoom(next);
    requestAnimationFrame(() => { el.scrollLeft = cx * k - el.clientWidth / 2; el.scrollTop = cy * k - el.clientHeight / 2; });
  };

  const ackSeen = (n) => {
    if (!(n > seenSent.current)) return;
    seenSent.current = n;
    api('POST', `/colonia/tables/${v.code}/seen`, { n }).catch(() => {});
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    setGlErr('');
    const stage = createBoardStage(host, {
      onTap: (t) => tapHandlerRef.current?.(t.x, t.y),
      onHover: (t) => hoverHandlerRef.current?.(t),
      onCancelSelect: () => cancelHandlerRef.current?.(),
      onError: (msg) => setGlErr(msg),
    });
    stageRef.current = stage;
    setStageState(stage);
    const home = g.mounds.find((m) => m && m.cap === me) || { x: Math.floor(g.size / 2), y: Math.floor(g.size / 2) };
    stage.setState({ game: g, seats: v.seats, hero: v.seats[me]?.hero, sel, aim, moves, hits, me, myTurn: my, readyIds, anim: null, calm: calm() });
    stage.panToTile(home.x, home.y, true);
    return () => {
      stage.dispose();
      stageRef.current = null;
      setStageState(null);
    };
  }, [glRetry]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    stageRef.current?.setState({
      game: g,
      seats: v.seats,
      hero: v.seats[me]?.hero,
      sel,
      aim,
      moves,
      hits,
      me,
      myTurn: my,
      readyIds,
      anim: anim.current && { tl: anim.current.tl, t: performance.now() - anim.current.t0 },
      calm: calm(),
    });
  }, [g, v.seats, sel, aim, moves, hits, me, my, readyIds]);

  const skipReplay = () => {
    if (!anim.current) return;
    const mn = anim.current.maxNewsN;
    anim.current = null;
    setReplayingRival(false);
    stageRef.current?.setAnim(null);
    if (mn) ackSeen(mn);
  };

  useEffect(() => {
    const fresh = [...(v.did || []), ...(v.news || [])].filter((e) => e.n > played.current).sort((a, b) => a.n - b.n);
    const maxNewsN = (v.news || []).reduce((m, e) => Math.max(m, e.n || 0), 0);
    if (!fresh.length) {
      if (maxNewsN) ackSeen(maxNewsN);
      return;
    }
    played.current = fresh[fresh.length - 1].n;
    const tl = makeTimeline(fresh, (e) => e.p !== me);
    if (!tl.slots.length || calm()) {
      for (const s of tl.slots) play(s.e);
      if (maxNewsN) ackSeen(maxNewsN);
      return;
    }
    const isRival = fresh.some((e) => e.p !== me);
    setReplayingRival(isRival);
    anim.current = { tl, t0: performance.now(), rival: isRival, slot: -1, maxNewsN };
    cancelAnimationFrame(raf.current);
    const tick = () => {
      const a = anim.current;
      if (!a) return;
      const t = performance.now() - a.t0;
      if (t >= a.tl.end) {
        const mn = a.maxNewsN;
        anim.current = null;
        setReplayingRival(false);
        stageRef.current?.setAnim(null);
        if (mn) ackSeen(mn);
        return;
      }
      const i = a.tl.slots.findIndex((s) => t < s.at + s.dur);
      if (i !== a.slot && i >= 0) {
        a.slot = i;
        const e = a.tl.slots[i].e;
        if (e.p !== me && e.x !== undefined) {
          stageRef.current?.panToTile(e.x, e.y, false);
        }
      }
      if (i >= 0 && i !== a.played && t >= a.tl.slots[i].at) {
        a.played = i;
        play(a.tl.slots[i].e);
      }
      stageRef.current?.setAnim({ tl: a.tl, t });
      raf.current = requestAnimationFrame(tick);
    };
    tick();
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const act = async (a, then) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    setConfirmEnd(false);
    clearTip();
    try {
      const x = await api('POST', `/colonia/tables/${v.code}/act`, a);
      setV(x);
      then?.(x);
      if (a.k === 'research') play({ k: 'research' });
      if (a.k === 'end') {
        setSel(null);
        aimLocked.current = false;
        setAim(null);
        refreshTurns();
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const fireAttack = (x, y) => act({ k: 'attack', id: mine.id, x, y }, (res) => {
    const chained = res?.did?.some((ev) => ev.chain);
    const nextUnit = chained ? res.game?.units?.find((u) => u.id === mine.id) : null;
    aimLocked.current = false;
    setAim(null);
    setSel(nextUnit ? { x: nextUnit.x, y: nextUnit.y } : null);
  });

  cancelHandlerRef.current = () => {
    aimLocked.current = false;
    setAim(null);
    setSel(null);
    setKbCur(null);
    stageRef.current?.setCursor(null);
  };

  tapHandlerRef.current = (x, y) => {
    clearTip();
    if (anim.current?.rival) {
      skipReplay();
      return;
    }
    setConfirmEnd(false);
    setKbCur({ x, y });
    stageRef.current?.setCursor(null);
    if (mine && moves.some((mv) => mv.x === x && mv.y === y)) {
      act({ k: 'move', id: mine.id, x, y }, () => setSel({ x, y }));
      return;
    }
    if (mine && hits.some((ht) => ht.x === x && ht.y === y)) {
      if (aim && aim.x === x && aim.y === y && aimLocked.current) fireAttack(x, y);
      else {
        aimLocked.current = true;
        setAim({ x, y });
      }
      return;
    }
    if (mine && mine.type === 'cloak' && canInfiltrate(g, mine, x, y)) {
      act({ k: 'infiltrate', id: mine.id, x, y }, () => setSel(null));
      return;
    }
    if (mine && mine.type === 'mystic' && canConvert(g, mine, x, y)) {
      act({ k: 'convert', id: mine.id, x, y }, () => setSel(null));
      return;
    }
    if (sel && sel.x === x && sel.y === y) {
      aimLocked.current = false;
      setAim(null);
      setSel(null);
      return;
    }
    aimLocked.current = false;
    setAim(null);
    setSel(g.tiles[y * g.size + x] ? { x, y } : null);
  };

  hoverHandlerRef.current = (t) => {
    stageRef.current?.setHover(t);
    setHoverTile((cur) => (cur?.x === t?.x && cur?.y === t?.y ? cur : (t || null)));
    if (!mine || !hits.length || anim.current) {
      if (aim && !aimLocked.current) setAim(null);
      return;
    }
    const h = t && hits.find((x) => x.x === t.x && x.y === t.y);
    if (h) {
      setAim((cur) => (cur?.x === h.x && cur?.y === h.y ? cur : { x: h.x, y: h.y }));
    } else if (!aimLocked.current) {
      setAim(null);
    }
  };

  const t = sel ? g.tiles[sel.y * g.size + sel.x] : null;
  const mound = t && t.m !== undefined ? g.mounds[t.m] : null;
  const myLand = sel && my ? landlord(g, me, sel.x, sel.y) : null;
  const G = t?.res ? GATHER[t.res] : null;
  const landOwner = t ? (t.owner ?? (t.own !== undefined ? g.mounds[t.own]?.owner : -1)) : -1;
  const builds = sel && my && !mound
    ? Object.keys(BUILD).filter((k) => (k === 'bridge' ? (landOwner === me || landOwner === -1) : !!myLand) && canUse(g, me, k) && canBuild(g, sel.x, sel.y, k) === true)
    : [];
  const canRoad = my && t && !mound && !t.ruin && !t.road && (t.t === 'field' || t.t === 'forest') && has(g, me, ROAD.tech) && (landOwner === me || landOwner === -1);
  const notSteeze = TRIBES[P.tribe]?.perk !== 'omniscient';
  const canClearWoods = my && myLand && notSteeze && t && !mound && !t.b && !t.ruin && t.t === 'forest' && has(g, me, 'forestry');
  const canBurnWoods = my && myLand && notSteeze && t && !mound && !t.b && !t.ruin && t.t === 'forest' && has(g, me, 'compost') && canGather(g, me);
  const canGrowWoods = my && myLand && notSteeze && t && !mound && !t.b && !t.res && !t.ruin && t.t === 'field' && has(g, me, 'spiritualism');
  const canDestroyBldg = my && myLand && notSteeze && t && !mound && !!t.b && !t.ruin && has(g, me, 'frenzy');
  const tribeOf = (p) => g.players[p]?.tribe;
  const seatCol = (idx) => playerColor(g, idx, v.seats);
  const isAlt = (idx) => !!(g.players[idx]?.altColor || v.seats[idx]?.altColor);
  const isMoundLinked = useMemo(
    () => !!(mound && mound.owner >= 0 && t?.m !== undefined && connectedMounds(g, mound.owner).has(t.m)),
    [g, mound, t?.m],
  );

  const medallionCard = (key, title, sub, cost, ok, why, onClick, iconNode, tipData = null, tag = '') => (
    <span key={key} className="co-tip-anchor" {...tipProps(tipData)}>
      <button type="button" className="co-med-btn" disabled={busy || !ok || P.sugar < cost} onClick={onClick}>
        <span className="co-med-disc">
          {iconNode}
          <em className={`co-med-cost ${ok && P.sugar >= cost ? '' : 'no'}`}>{ok ? `★${cost}` : why}</em>
          {tag && <em className="co-med-up">{tag}</em>}
        </span>
        <b>{title}</b>
        <small>{sub}</small>
      </button>
    </span>
  );

  const nextBug = () => {
    if (!ready.length) return;
    const u = ready[(ready.findIndex((x) => sel && x.x === sel.x && x.y === sel.y) + 1) % ready.length];
    stageRef.current?.panToTile(u.x, u.y, calm());
    setSel({ x: u.x, y: u.y });
  };

  const recenterCamera = (resetRot = false) => {
    const target = sel
      || g.mounds.find((m) => m && m.cap === me)
      || g.mounds.find((m) => m && m.owner === me)
      || g.units.find((u) => u.owner === me)
      || { x: Math.floor(g.size / 2), y: Math.floor(g.size / 2) };
    stageRef.current?.panToTile(target.x, target.y, calm());
    if (resetRot) stageRef.current?.resetYaw();
  };

  const endClick = () => {
    if (my && (due || ready.length > 0) && !confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    act({ k: 'end' });
  };

  const openTech = () => {
    clearTip();
    const first = Object.entries(TECHS).find(([k, T]) => !P.techs.includes(k) && canResearch(g, me, k) && has(g, me, T.needs) && P.sugar >= techCost(g, me, k))?.[0]
      || Object.entries(TECHS).find(([k, T]) => !P.techs.includes(k) && canResearch(g, me, k) && has(g, me, T.needs))?.[0]
      || 'forage';
    setPickTech(first);
    setTech(true);
  };

  const onBoardKey = (e) => {
    if (tech || sheet || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    const delta = screenDirToGridDelta(e.key, stageRef.current?.getYaw() ?? DEFAULT_YAW);
    if (delta) {
      e.preventDefault();
      const base = kbCur || sel || g.mounds.find((m) => m && m.cap === me) || { x: Math.floor(g.size / 2), y: Math.floor(g.size / 2) };
      const nx = Math.max(0, Math.min(g.size - 1, base.x + delta[0]));
      const ny = Math.max(0, Math.min(g.size - 1, base.y + delta[1]));
      const next = { x: nx, y: ny };
      setKbCur(next);
      stageRef.current?.setCursor(next);
      stageRef.current?.ensureTileVisible(nx, ny, sel ? 225 : 90);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target !== hostRef.current) return;
      e.preventDefault();
      const target = kbCur || sel || g.mounds.find((m) => m && m.cap === me);
      if (target) tapHandlerRef.current?.(target.x, target.y);
      return;
    }
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); nextBug(); }
    else if ((e.key === 't' || e.key === 'T') && my) { e.preventDefault(); openTech(); }
    else if ((e.key === 'e' || e.key === 'E') && my) { e.preventDefault(); endClick(); }
    else if (e.key === 'q' || e.key === 'Q' || e.key === '[') { e.preventDefault(); stageRef.current?.rotateStep(1); }
    else if (e.key === 'r' || e.key === 'R' || e.key === ']') { e.preventDefault(); stageRef.current?.rotateStep(-1); }
    else if (e.key === 'c' || e.key === 'C') { e.preventDefault(); recenterCamera(e.shiftKey); }
    else if (e.key === '+' || e.key === '=') stageRef.current?.zoomBy(0.8);
    else if (e.key === '-' || e.key === '_') stageRef.current?.zoomBy(1.25);
  };

  const hoursLeft = v.deadline ? Math.max(1, Math.round((v.deadline - v.now) / 3600e3)) : null;
  const giveUp = async () => {
    try {
      await api('POST', `/colonia/tables/${v.code}/leave`);
      refreshTurns();
      navigate('/colonia');
    } catch (e) {
      setErr(e.message);
      setQuit(false);
      setSheet(null);
    }
  };

  const news = (v.news || []).map((e) => ({ n: e.n, text: newsLine(e, v) })).filter((e) => e.text && e.n > newsSeen);
  const waiting = v.seats[g.up]?.name;
  const aimHit = aim ? hits.find((h) => h.x === aim.x && h.y === aim.y) : null;
  const aimMods = useMemo(() => (mine && aimHit ? combatModifiers(g, mine, aimHit) : []), [g, mine, aimHit]);
  const unitHero = unit?.type === 'giant' ? v.seats[unit.owner]?.hero || null : null;
  const unitLabel = unit ? (unitHero?.name || unitOf(tribeOf(unit.owner), unit.type).name) : '';

  const hoverInfo = useMemo(
    () => (hoverTile ? describeTileHover(g, v.seats, me, hoverTile.x, hoverTile.y, { mineUnit: mine, moves, hits }) : null),
    [g, v.seats, me, hoverTile, mine, moves, hits],
  );
  const dueTile = due ? g.tiles[due.y * g.size + due.x] : null;
  const dueName = due ? cityName(g.nameSeed || 1, due.x, due.y, dueTile?.c || 'ants', due.cap >= 0) : '';
  const dueBlocker = due ? unitAt(g, due.x, due.y) : null;
  const moundName = mound ? cityName(g.nameSeed || 1, mound.x, mound.y, t?.c || 'ants', mound.cap >= 0) : '';

  const selTech = pickTech && TECHS[pickTech] ? TECHS[pickTech] : null;
  const selTechInfo = pickTech ? describeTechNode(g, me, pickTech) : null;
  const selOwn = selTech && P.techs.includes(pickTech);
  const selAllowed = selTech && canResearch(g, me, pickTech);
  const selOpen = selAllowed && has(g, me, selTech.needs);
  const selCost = selTech ? techCost(g, me, pickTech) : 0;

  return (
    <div className="co-game" data-test="colonia-game" onPointerDown={() => clearTip()}>
      <div
        ref={hostRef}
        className="co-board"
        tabIndex={0}
        role="application"
        aria-label="Colonia 3D board. Arrow keys move cursor, Enter selects or acts, Q and R rotate map, N next bug, T tech tree, E end turn."
        onKeyDown={onBoardKey}
      >
        {glErr && (
          <div className="co-over" role="alert">
            <b>3D View Unavailable</b>
            <span>{glErr}</span>
            <div className="co-over-actions">
              <button type="button" className="co-btn primary" onClick={() => { setGlErr(''); setGlRetry((n) => n + 1); }}>Retry 3D</button>
              <button type="button" className="co-btn" onClick={() => navigate('/colonia')}>Back to Colonia</button>
            </div>
          </div>
        )}

        <BoardOverlay stage={stageState} aimHit={aimHit} />

        {/* Borderless top-center Polytopia Score / Sugar / Turn HUD */}
        <header className="co-top-hud">
          <div className="co-hud-col" tabIndex={0} {...tipProps(describeHudStat('score', g, v.seats, me))}>
            <small>Score</small>
            <b>{P.score.toLocaleString()}</b>
          </div>
          <div className="co-hud-col" tabIndex={0} {...tipProps(describeHudStat('sugar', g, v.seats, me))}>
            <small>Sugar (+{P.income})</small>
            <b key={P.sugar} className="co-pop">🍬 {P.sugar}</b>
          </div>
          <div className="co-hud-col" tabIndex={0} {...tipProps(describeHudStat('turn', g, v.seats, me))}>
            <small>Turn</small>
            <b>{g.win === 'might' ? g.turn : `${Math.min(g.turn, g.maxTurns)}/${g.maxTurns}`}</b>
          </div>
          <button
            type="button"
            className="co-hud-meta"
            onClick={() => { clearTip(); setSheet('stats'); setQuit(false); }}
            aria-label="Open colony standings and turn order"
            {...tipProps(describeHudStat('army', g, v.seats, me))}
          >
            <span className={`co-cap-chip ${myUnitCount >= P.unitCap ? 'full' : ''}`}>🐛 {myUnitCount}/{P.unitCap}</span>
            <span className="co-pips">
              {v.seats.map((s, i) => (
                <i
                  key={i}
                  className={`${g.up === i && v.status === 'playing' ? 'up' : ''} ${!g.players[i].alive || s.left ? 'out' : ''}`}
                  style={{ background: seatCol(i) }}
                  title={s.name}
                />
              ))}
            </span>
          </button>
        </header>

        {!tech && !sheet && hoverInfo && <BoardHoverCard info={hoverInfo} />}

        <div className="co-zoom">
          <button type="button" onClick={() => stageRef.current?.zoomBy(0.8)} aria-label="Zoom in" {...tipProps({ title: 'Zoom in', statsLine: 'Shortcut: + or mouse wheel' })}>+</button>
          <button type="button" onClick={() => stageRef.current?.zoomBy(1.25)} aria-label="Zoom out" {...tipProps({ title: 'Zoom out', statsLine: 'Shortcut: − or mouse wheel' })}>−</button>
          <button type="button" onClick={() => stageRef.current?.rotateStep(1)} aria-label="Rotate map left" data-test="colonia-rot-left" {...tipProps({ title: 'Rotate map left (90°)', statsLine: 'Shortcut: Q · Right-drag or twist to free-rotate' })}>↺</button>
          <button type="button" onClick={() => stageRef.current?.rotateStep(-1)} aria-label="Rotate map right" data-test="colonia-rot-right" {...tipProps({ title: 'Rotate map right (90°)', statsLine: 'Shortcut: R · Right-drag or twist to free-rotate' })}>↻</button>
          <button type="button" onClick={(e) => recenterCamera(e.shiftKey)} aria-label="Recenter camera" data-test="colonia-recenter" {...tipProps({ title: 'Recenter camera', statsLine: 'Shortcut: C · Shift-click resets map angle' })}>◎</button>
        </div>

        {(replayingRival || (!my && v.status === 'playing') || news.length > 0) && (
          <div className="co-sub-hud">
            {replayingRival && (
              <button type="button" className="co-skip-pill" onClick={skipReplay} aria-label="Skip the rival replay (Esc)">
                Rival moves <b>Skip ⏭</b>
              </button>
            )}
            {!my && v.status === 'playing' && <div className="co-wait-pill">Waiting on {waiting}…</div>}
            {news.length > 0 && (
              <button type="button" className="co-news" onClick={() => setNewsSeen(news[news.length - 1].n)} aria-label="Dismiss recent turn news">
                {news.slice(-3).map((e) => <span key={e.n}>{e.text}</span>)}
                {news.length > 3 && <small>+{news.length - 3} more</small>}
              </button>
            )}
          </div>
        )}

        {v.status === 'over' && !peek && (
          <div className="co-over" role="status" data-test="colonia-over">
            <b>{v.result.winner === me ? 'Victory!' : `${v.seats[v.result.winner]?.name || 'Nobody'} wins.`}</b>
            <span>
              {v.result.reason === 'score'
                ? `On Glory after ${g.maxTurns} turns.`
                : v.seats[v.result.winner]?.tribe === 'steeze'
                  ? '"Run over my head, we actually won."'
                  : 'Last capital standing.'}
            </span>
            {v.result.xp && (v.result.xp.xp > 0
              ? <span className="co-xp">+{v.result.xp.xp} XP for <b>{v.result.xp.name}</b>{v.result.xp.levelAfter > v.result.xp.levelBefore ? ` (Lv ${v.result.xp.levelBefore} → ${v.result.xp.levelAfter}!)` : ''}</span>
              : v.result.xp.capped && <span className="co-xp">Daily XP cap reached for {v.result.xp.name}.</span>)}
            {v.result.cash && (v.result.cash.cash > 0
              ? <span className="co-xp">+${v.result.cash.cash} to <b>{v.result.cash.name}</b>'s bankroll</span>
              : v.result.cash.capped && <span className="co-xp">Daily cash cap reached for {v.result.cash.name}.</span>)}
            <Colonies v={v} />
            <div className="co-over-actions">
              <button type="button" className="co-btn primary" onClick={() => navigate('/colonia')}>New game</button>
              <button type="button" className="co-btn" onClick={() => setPeek(true)}>Look at map</button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom Action Zone */}
      <footer className="co-bar" data-test="colonia-bar">
        {err && <div className="co-toast co-err">{err}</div>}
        {confirmEnd && (
          <div className="co-toast co-warn">
            {due ? 'Pick your mound reward first, or tap End? again to end.' : `${ready.length} ${ready.length === 1 ? 'bug still has' : 'bugs still have'} moves — tap End? again to pass.`}
          </div>
        )}

        {incomingOffers.length > 0 && (
          <div className="co-toast co-dip-banner" data-test="colonia-peace-offer">
            <span>🕊 <b>{v.seats[incomingOffers[0].from]?.name}</b> offers a Peace Treaty</span>
            <span className="co-drawer-actions">
              <button type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'peace_respond', from: incomingOffers[0].from, accept: true })}>Accept</button>
              <button type="button" className="co-btn small" disabled={busy} onClick={() => act({ k: 'peace_respond', from: incomingOffers[0].from, accept: false })}>Decline</button>
            </span>
          </div>
        )}

        {v.status === 'over' && peek && (
          <div className="co-next-wrap">
            <button type="button" className="co-next-pill" onClick={() => setPeek(false)}>Victory summary</button>
          </div>
        )}

        {due && (
          <div className="co-drawer co-pick-drawer" data-test="colonia-pick">
            <div className="co-drawer-head">
              <b>★ {dueName} reached Level {due.picks[0]}! Choose a reward:</b>
              <button type="button" className="co-btn small ghost" onClick={() => stageRef.current?.panToTile(due.x, due.y, calm())}>◎ Focus</button>
            </div>
            <div className="co-drawer-picks">
              {picksFor(due.picks[0]).map((c) => {
                const pushed = c === 'giant' && !!dueBlocker;
                const info = describePickChoice(c, v.seats[me]?.hero, pushed, tribeOf(me));
                return (
                  <span key={c} className="co-tip-anchor co-pick-wrap" {...tipProps(info)}>
                    <button
                      type="button"
                      className="co-pick-card"
                      disabled={busy}
                      onClick={() => act({ k: 'pick', mound: dueAt, choice: c })}
                    >
                      <span className="co-pick-ico" aria-hidden="true">{info?.icon}</span>
                      <span className="co-pick-txt">
                        <b>{info?.title}</b>
                        <small>{pushed ? `Pushes ${unitOf(tribeOf(dueBlocker.owner), dueBlocker.type).name} aside` : info?.summary}</small>
                      </span>
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {!sel && !due && my && ready.length > 0 && (
          <div className="co-next-wrap">
            <button type="button" className="co-next-pill" onClick={nextBug} data-test="colonia-next">
              Next bug ({ready.length})
            </button>
          </div>
        )}

        {(aimHit || unit || (!due && (mound || t))) && (
          <div className="co-drawer">
            {aimHit && mine && (
              <div className="co-drawer-row">
                <span className="co-who">
                  <span className="co-face-ring" style={{ borderColor: seatCol(aimHit.owner) }}>
                    <BugFace type={aimHit.type} tribe={tribeOf(aimHit.owner)} owner={aimHit.owner} color={seatCol(aimHit.owner)} altColor={isAlt(aimHit.owner)} hero={aimHit.type === 'giant' ? v.seats[aimHit.owner]?.hero : null} />
                  </span>
                  <span>
                    <b>Strike {unitOf(tribeOf(aimHit.owner), aimHit.type).name}</b> ({aimHit.hp} HP)
                    <small>Deal <b>{aimHit.dmg}</b>{aimHit.dmg >= aimHit.hp ? ' (KO!)' : aimHit.back ? ` · Take ${aimHit.back} counter` : ' · No counter'}</small>
                    {aimMods.length > 0 && (
                      <span className="co-mod-chips">
                        {aimMods.map((m, i) => <span key={i}>{m}</span>)}
                      </span>
                    )}
                  </span>
                </span>
                <div className="co-drawer-actions">
                  <button type="button" className="co-btn small danger" disabled={busy} onClick={() => fireAttack(aimHit.x, aimHit.y)}>
                    Strike -{Math.min(aimHit.dmg, aimHit.hp)}
                  </button>
                  <button type="button" className="co-btn small" onClick={() => { aimLocked.current = false; setAim(null); }}>Cancel</button>
                </div>
              </div>
            )}

            {unit && !aimHit && (
              <div className="co-drawer-row">
                <span className="co-who">
                  <span className="co-face-ring" style={{ borderColor: seatCol(unit.owner) }}>
                    <BugFace type={unit.type} tribe={tribeOf(unit.owner)} owner={unit.owner} color={seatCol(unit.owner)} altColor={isAlt(unit.owner)} hero={unitHero} />
                  </span>
                  <span>
                    <b>{unit.vet ? '★ ' : ''}{unitLabel}{unit.raft ? ` on ${statsOf(g, unit).name}` : ''} · {unit.hp}/{maxHp(unit)} HP</b>
                    <small className="co-stats">
                      {(() => {
                        const U = statsOf(g, unit);
                        return `${U.atk ? `Atk ${U.atk}` : 'Peaceful'} · Def ${U.def} · Move ${U.move}${U.atk ? ` · Range ${U.range}` : ''}${U.skills.map((k) => ` · ${SKILLS[k]}`).join('')}`;
                      })()}
                    </small>
                  </span>
                </span>
                <div className="co-drawer-actions">
                  {mine?.chain && <span className="co-chain">Chain kill!</span>}
                  {mine?.rebel && <span className="co-chain">Rebel</span>}
                  {mine && canExamine(g, mine) && (
                    <button type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'examine', id: mine.id })} {...tipProps({ title: tribeOf(me) === 'steeze' ? 'Van Deposit' : 'Examine Ancient Husk', statsLine: 'Claims 10 🍬, free tech, +3 pop, Scout Fly, or Veteran', lines: ['Consumes this bug’s move and attack for the turn.'] })}>
                      {tribeOf(me) === 'steeze' ? 'Van Deposit' : 'Examine Ruin'}
                    </button>
                  )}
                  {mine && t?.res === 'amber' && (TRIBES[P.tribe]?.perk === 'skater' || has(g, me, 'raft')) && (
                    <button type="button" className="co-btn small primary" disabled={busy || mine.acted} onClick={() => act({ k: 'collect', id: mine.id })}>
                      Collect +{AMBER_SUGAR} 🍬
                    </button>
                  )}
                  {mine && mine.type === 'cloak' && !mine.acted && g.mounds.filter((m) => m && canInfiltrate(g, mine, m.x, m.y)).map((m) => (
                    <button key={`inf-${m.x}-${m.y}`} type="button" className="co-btn small danger" disabled={busy} onClick={() => act({ k: 'infiltrate', id: mine.id, x: m.x, y: m.y }, () => setSel(null))}>
                      Infiltrate {cityName(g.nameSeed || 1, m.x, m.y, g.tiles[m.y * g.size + m.x]?.c || 'ants', m.cap >= 0)}
                    </button>
                  ))}
                  {mine && converts.map((v) => (
                    <button key={`conv-${v.id}`} type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'convert', id: mine.id, x: v.x, y: v.y }, () => setSel(null))} {...tipProps({ title: 'Convert Enemy Bug', statsLine: `Claims ${unitOf(tribeOf(v.owner), v.type).name} for your colony`, lines: ['Uses this Mystic’s move and action for the turn.'] })}>
                      Convert {unitOf(tribeOf(v.owner), v.type).name}
                    </button>
                  ))}
                  {mine && canDisband(g, mine) && (
                    <button type="button" className="co-btn small" disabled={busy} onClick={() => act({ k: 'disband', id: mine.id }, () => setSel(null))} {...tipProps({ title: tribeOf(me) === 'steeze' ? 'Flight to SFO' : 'Disband Bug', statsLine: `Refunds +${disbandRefund(g, mine)} 🍬 sugar`, lines: [tribeOf(me) === 'steeze' ? 'We board in forty minutes. Leaves the sugar on the table.' : 'Wings lets an unacted bug scatter back into sugar.'] })}>
                      {tribeOf(me) === 'steeze' ? `Flight to SFO (+🍬${disbandRefund(g, mine)})` : `Disband (+🍬${disbandRefund(g, mine)})`}
                    </button>
                  )}
                  {mine && canHeal(g, mine) && (
                    <button type="button" className="co-btn small" disabled={busy} onClick={() => act({ k: 'heal', id: mine.id })} {...tipProps({ title: tribeOf(me) === 'steeze' ? 'Bug Center (Nurse Hikari)' : 'Rest & Heal', statsLine: `Restores +${healAmount(g, mine)} HP`, lines: [tribeOf(me) === 'steeze' ? '"He’s... all patched up. Thoroughly." (+4 HP inside borders, +2 HP outside.)' : 'Uses this bug’s move and attack for the turn. (+4 HP inside your borders, +2 HP outside.)'] })}>
                      {tribeOf(me) === 'steeze' ? `Bug Center +${healAmount(g, mine)} HP` : `Rest +${healAmount(g, mine)} HP`}
                    </button>
                  )}
                  {mine && canCapture(g, mine) && (
                    <button type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'capture', id: mine.id })} {...tipProps({ title: 'Capture Mound', statsLine: 'Claims this mound and its borders', lines: ['Only available when a bug begins your turn on an enemy or neutral mound.'] })}>
                      Capture
                    </button>
                  )}
                  {mine && ready.length > 1 && <button type="button" className="co-btn small" onClick={nextBug}>Next bug</button>}
                  <button type="button" className="co-btn small ghost" aria-label="Close selection drawer" onClick={() => setSel(null)}>✕</button>
                </div>
              </div>
            )}

            {mound && !aimHit && !due && (
              <div className="co-drawer-col">
                <div className="co-drawer-head">
                  <span>
                    <b>{moundName} ({mound.cap >= 0 ? 'Capital' : 'Mound'} Lv.{mound.level})</b> · {mound.pop}/{mound.level + 1} food
                    {mound.owner >= 0 ? (isSieged(g, mound) ? ' · Sieged (0 🍬)' : ` · +${moundIncome(g, mound)} 🍬/t`) : ''}
                    {mound.wall ? ' · Walled' : ''}{mound.shop ? ' · Workshop' : ''}{mound.parks ? ` · Statue ×${mound.parks}` : ''}{isMoundLinked ? ' · Linked' : ''}
                  </span>
                  {!unit && <button type="button" className="co-btn small ghost" aria-label="Close selection drawer" onClick={() => setSel(null)}>✕</button>}
                </div>
                <small className="co-subnote">
                  Next at Lv.{mound.level + 1}: {picksFor(mound.level + 1).map((k) => describePickChoice(k, v.seats[me]?.hero, false, tribeOf(me))?.title || PICK[k].name).join(' or ')}
                </small>
                {my && mound.owner === me && (unit
                  ? <small className="co-subnote">Move the bug off {moundName} to train another.</small>
                  : (
                    <div className="co-cards">
                      {Object.entries(UNITS).filter(([, U]) => has(g, me, U.tech)).map(([k]) => {
                        const U = unitOf(tribeOf(me), k);
                        return medallionCard(
                          k,
                          U.name,
                          `${U.atk}/${U.def} · ${U.move}m`,
                          unitCost(g, me, k),
                          myUnitCount < P.unitCap,
                          'Full',
                          () => act({ k: 'train', mound: t.m, type: k }),
                          <BugFace type={k} tribe={tribeOf(me)} owner={me} color={seatCol(me)} altColor={isAlt(me)} />,
                          describeUnitCard(g, me, k, myUnitCount),
                        );
                      })}
                    </div>
                  ))}
              </div>
            )}

            {t && !mound && !aimHit && !due && (
              <div className="co-drawer-col">
                <div className="co-drawer-head">
                  <span className="co-tile-head">
                    {t.t === 'forest' && !t.b && (
                      <span className="co-tile-badge" aria-hidden="true">
                        {t.res === 'aphid' ? <AphidSvg /> : <WoodsSvg />}
                      </span>
                    )}
                    <span>
                      <b>
                        {t.b ? buildName(t.b)
                          : t.res === 'amber' ? 'Sunken Amber'
                            : t.t === 'forest' && t.res === 'aphid' ? (tribeOf(me) === 'steeze' ? 'Too Sour (Aphids)' : 'Wild Aphids (Woods)')
                              : t.t === 'forest' ? 'Empty Woods'
                                : G ? (tribeOf(me) === 'steeze' && t.res === 'crumb' ? 'Chicken Fingers' : tribeOf(me) === 'steeze' && t.res === 'fish' ? 'Abalone (Reject)' : G.name)
                                  : t.res === 'quartz' ? 'Quartz Mountain'
                                    : t.ruin ? 'Ancient Husk Ruin'
                                      : (t.t === 'water' ? (t.deep ? 'Deep Ocean' : 'Shallow Water') : LAND_NAME[t.t])}
                      </b>
                      {G ? ` · +${gatherPop(g, me, t.res)} food` : ''}{t.res === 'amber' ? ` · +${AMBER_SUGAR} 🍬` : ''}{t.road && t.b !== 'bridge' ? ' · Trail' : ''}{t.b === 'bridge' ? ' · Dry crossing' : ''}{t.ruin ? ' · Start turn here to Examine' : ''}{(t.b === 'port' || t.b === 'buoy') ? ' · Sea link' : ''}
                    </span>
                  </span>
                  {!unit && <button type="button" className="co-btn small ghost" aria-label="Close selection drawer" onClick={() => setSel(null)}>✕</button>}
                </div>
                {t.t === 'forest' && t.res === 'aphid' && !t.b && (
                  <small className="co-subnote">Golden honeydew aphids in a sunlit forest clearing. Gather (+2 food, Ranching); leaves Empty Woods behind.</small>
                )}
                {!G && !t.b && !t.ruin && (
                  <small className="co-subnote">
                    {t.t === 'rock' ? '+50% Def · +1 Sight · Stops walk' : t.t === 'forest' ? (TRIBES[tribeOf(me)]?.perk === 'woodwise' ? 'Dense pines (no aphids) · Fast walk & +50% Def (Stick Cult)' : 'Dense pines (no aphids) · Stops walk unless on a Trail') : t.t === 'water' ? (TRIBES[tribeOf(me)]?.perk === 'skater' ? 'Open water · Skater Fleet walks across' : 'Board a Raft from your Dock') : t.cleared ? 'Cleared ground (chewed flat)' : 'Open ground'}
                  </small>
                )}
                {my && G && !myLand && <small className="co-subnote">Outside your borders — capture or grow a nearby mound to claim it.</small>}
                <div className="co-cards">
                  {myLand && t.res === 'amber' && !unit && medallionCard(
                    'amber',
                    'Collect Amber',
                    `+${AMBER_SUGAR} 🍬`,
                    0,
                    TRIBES[P.tribe]?.perk === 'skater' || has(g, me, 'raft'),
                    'Rafting',
                    () => act({ k: 'gather', x: sel.x, y: sel.y }),
                    <span className="co-med-emoji">🟡</span>,
                    { title: 'Collect Sunken Amber', badge: 'Free', statsLine: `+${AMBER_SUGAR} 🍬 sugar`, lines: ['Harvests this amber nodule into your stash. Requires Rafting or Skater Fleet.'] },
                  )}
                  {myLand && G && canGather(g, me) && (() => {
                    const gDesc = describeGatherCard(g, me, sel.x, sel.y);
                    const gPop = gatherPop(g, me, t.res);
                    const isSt = tribeOf(me) === 'steeze';
                    const gLabel = isSt ? (t.res === 'crumb' ? 'Chicken Fgr' : t.res === 'aphid' ? 'Send Back' : t.res === 'fish' ? 'No Abalone' : 'Gather') : 'Gather';
                    const gIcon = t.res === 'aphid'
                      ? <AphidSvg />
                      : <span className="co-med-emoji">{isSt && t.res === 'crumb' ? '🍗' : (GATHER_ICON[t.res] || '🍎')}</span>;
                    return medallionCard(
                      'gather',
                      gLabel,
                      `+${gPop} food`,
                      G.cost,
                      has(g, me, G.tech),
                      TECHS[G.tech].name,
                      () => act({ k: 'gather', x: sel.x, y: sel.y }),
                      gIcon,
                      gDesc,
                      gDesc?.growsTo ? `Lv.${gDesc.growsTo}!` : '',
                    );
                  })()}
                  {builds.map((k) => {
                    const B = BUILD[k];
                    const bDesc = describeBuildCard(g, me, sel.x, sel.y, k);
                    const bCost = buildCost(g, me, k);
                    const bPop = buildPop(g, me, k);
                    const sub = (B.near || B.nearCleared) ? `+${bDesc?.popNow ?? 0} food` : B.cap ? `+${B.cap} cap` : B.sugar ? `+${bPop}p +${B.sugar}🍬` : B.score ? `+${B.score} pts` : B.reveal ? `Sight +${B.reveal}` : k === 'bridge' ? 'Dry crossing' : k === 'snare' ? 'Stops foes' : `+${bPop} food`;
                    return medallionCard(
                      k,
                      B.name,
                      sub,
                      bCost,
                      true,
                      '',
                      () => act({ k: 'build', what: k, x: sel.x, y: sel.y }),
                      <span className="co-med-emoji">{BUILD_ICON[k] || '🏗'}</span>,
                      bDesc,
                      bDesc?.growsTo ? `Lv.${bDesc.growsTo}!` : '',
                    );
                  })}
                  {canRoad && medallionCard('road', ROAD.name, 'Link +½ move', ROAD.cost, true, '', () => act({ k: 'road', x: sel.x, y: sel.y }), <TrailSvg />, describeRoadCard(g, me))}
                  {canClearWoods && medallionCard('clear_forest', 'Clear Woods', '+1 🍬 sugar', 0, true, '', () => act({ k: 'clear_forest', x: sel.x, y: sel.y }), <span className="co-med-emoji">🪓</span>, { title: 'Clear Woods', badge: 'Free', statsLine: '+1 🍬 sugar', lines: ['Chops these woods into flat field (+1 🍬, removes aphids).'] })}
                  {canBurnWoods && medallionCard('burn_forest', 'Burn Woods', '+1 food', 3, true, '', () => act({ k: 'burn_forest', x: sel.x, y: sel.y }), <span className="co-med-emoji">🔥</span>, { title: 'Burn Woods', badge: '🍬3', statsLine: '+1 food to mound', lines: ['Turns these woods into fertile ash field (+1 food to this mound).'] })}
                  {canGrowWoods && medallionCard('grow_forest', 'Grow Woods', 'Plant trees', 5, true, '', () => act({ k: 'grow_forest', x: sel.x, y: sel.y }), <WoodsSvg />, { title: 'Grow Woods', badge: '🍬5', statsLine: 'Plants pine forest', lines: ['Grows empty woods on bare field (+50% Acid Spit cover or Forest temple site).'] })}
                  {canDestroyBldg && medallionCard('destroy', 'Destroy', 'Tear down', 0, true, '', () => act({ k: 'destroy', x: sel.x, y: sel.y }), <span className="co-med-emoji">💥</span>, { title: `Destroy ${BUILD[t.b]?.name}`, badge: 'Free', statsLine: 'Removes building & its food', lines: ['Clears this tile so you can build something else.'] })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Iconic 4 Circular Polytopia Bottom Dock Buttons */}
        <nav className="co-dock" aria-label="Game controls">
          <button type="button" className="co-orb-btn" onClick={() => { clearTip(); setSheet('menu'); setQuit(false); }} data-test="colonia-menu" {...tipProps({ title: 'Menu & Field Guide', statsLine: 'Controls, sound, and game rules' })}>
            <span className="co-orb dark">☰</span>
            <span className="co-orb-lbl">Menu</span>
          </button>

          <button type="button" className={`co-orb-btn ${incomingOffers.length ? 'ready' : ''}`} onClick={() => { clearTip(); setSheet('stats'); setQuit(false); }} {...tipProps({ title: 'Colony Standings & Diplomacy', statsLine: incomingOffers.length ? 'Peace treaty offer waiting!' : 'Scores, treaties, embassies, and tribe perks' })}>
            <span className="co-orb blue">🏆{incomingOffers.length > 0 && <em className="co-orb-pip" />}</span>
            <span className="co-orb-lbl">Stats{incomingOffers.length ? ' •' : ''}</span>
          </button>

          {my && (
            <button type="button" className={`co-orb-btn ${anyAffordableTech ? 'ready' : ''}`} onClick={openTech} {...tipProps({ title: 'Tech Tree (T)', statsLine: anyAffordableTech ? 'New tech affordable now!' : 'Research techs to unlock units & buildings' })}>
              <span className="co-orb azure">🧪</span>
              <span className="co-orb-lbl">Tech Tree</span>
            </button>
          )}

          {my && (
            <button type="button" className={`co-orb-btn ${confirmEnd ? 'warn' : !ready.length ? 'ready' : ''}`} disabled={busy} onClick={endClick} data-test="colonia-end" {...tipProps({ title: 'End Turn (E)', statsLine: due ? 'Pick your mound reward first' : ready.length ? `${ready.length} bug${ready.length > 1 ? 's' : ''} still ready` : 'All bugs acted — pass turn' })}>
              <span className={`co-orb ${confirmEnd ? 'amber' : 'dark'}`}>✓</span>
              <span className="co-orb-lbl">{confirmEnd ? 'End?' : 'Next Turn'}</span>
            </button>
          )}
        </nav>
      </footer>

      {/* Colony Stats / Field Guide / System Menu Modal */}
      {sheet && (
        <div className="co-sheet-backdrop" onClick={() => setSheet(null)}>
          <div ref={sheetRef} className="co-sheet" role="dialog" aria-modal="true" aria-label={sheet === 'stats' ? 'Game Stats' : sheet === 'guide' ? 'Field Guide' : 'Menu'} data-test="colonia-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="co-sheet-top">
              <b>{sheet === 'stats' ? 'Colony Standings' : sheet === 'guide' ? 'Field Guide' : v.name}</b>
              <button type="button" className="co-btn small" onClick={() => setSheet(null)}>Close</button>
            </div>
            <div className="co-seg co-seg-3" role="tablist">
              <button type="button" role="tab" aria-selected={sheet === 'stats'} className={sheet === 'stats' ? 'on' : ''} onClick={() => setSheet('stats')}>Standings</button>
              <button type="button" role="tab" aria-selected={sheet === 'guide'} className={sheet === 'guide' ? 'on' : ''} onClick={() => setSheet('guide')}>Field Guide</button>
              <button type="button" role="tab" aria-selected={sheet === 'menu'} className={sheet === 'menu' ? 'on' : ''} onClick={() => setSheet('menu')}>Menu</button>
            </div>
            {sheet === 'stats' && (
              <>
                <Colonies v={v} my={my} busy={busy} onAct={act} />
                <p className="co-perk"><b>{WIN_MODES[g.win || 'score']}:</b> {g.win === 'might' ? 'Capture every rival capital to win.' : `Highest score after ${g.maxTurns} turns wins.`}</p>
                <p className="co-perk"><b>{TRIBES[tribeOf(me)]?.name}:</b> {TRIBES[tribeOf(me)]?.blurb} {TRIBES[tribeOf(me)]?.kit}</p>
              </>
            )}
            {sheet === 'guide' && (
              <div className="co-guide">
                <div className="co-guide-sec">
                  <b>Growing Cities & Rewards</b>
                  <small>Gather food, build inside borders, or link mounds to your Capital with Trails/Docks (+1 food each). Every level-up offers a pair of rewards:</small>
                  <small>Lv.2: Workshop (+1 🍬/t) or Scouts (11×11 sight)</small>
                  <small>Lv.3: Wall (3× Def) or Hoard (+5 🍬 now)</small>
                  <small>Lv.4: Feast (+3 food) or Wider borders (5×5 land)</small>
                  <small>Lv.5+: Statue (+1 🍬/t, +250 pts) or free Behemoth (40 HP)</small>
                </div>
                <div className="co-guide-sec">
                  <b>Terrain & Combat</b>
                  <small>Mountain: +50% Def, +1 Sight, stops walk (needs Climbing).</small>
                  <small>Empty Woods: dark evergreen pine grove; stops walk without a Trail (Stick Cult gets fast walk & +50% Def).</small>
                  <small>Wild Aphids: golden-amber honeydew bugs in a sunlit clearing (+2 food with Ranching; leaves Empty Woods behind).</small>
                  <small>Skills: {Object.values(SKILL_DETAIL).slice(0, 5).join(' ')}</small>
                </div>
                <div className="co-guide-sec">
                  <b>Map Controls</b>
                  <small>Drag to pan · Wheel or pinch to zoom · ↺ / ↻, Q / R, right-drag, or 2-finger twist to rotate · ◎ or C to recenter.</small>
                </div>
              </div>
            )}
            {sheet === 'menu' && (
              <>
                <p className="co-perk">Drag to pan · Wheel or pinch to zoom · ↺/↻, Q/R, right-drag, or twist to rotate · Tap a bug, then a blue bullseye or red ring.</p>
                {v.status === 'playing' && hoursLeft && (
                  <p className="co-perk">{my ? `Your turn expires in about ${hoursLeft} h.` : `${waiting} has about ${hoursLeft} h left.`}</p>
                )}
                {quit ? (
                  <div className="co-sheet-actions">
                    <span className="co-who">Resign? Your mounds turn neutral.</span>
                    <button type="button" className="co-btn small" onClick={() => setQuit(false)}>Keep playing</button>
                    <button type="button" className="co-btn small danger" onClick={giveUp}>Give up</button>
                  </div>
                ) : (
                  <div className="co-sheet-actions">
                    <button type="button" className="co-btn small" onClick={() => navigate('/colonia')}>All games</button>
                    <button type="button" className="co-btn small" aria-pressed={sound} onClick={() => { setSound(!sound); setSnd(!sound); }}>
                      Sound {sound ? 'on' : 'off'}
                    </button>
                    <span className="co-grow" />
                    {v.status === 'playing' && !v.seats[me]?.left && (
                      <button type="button" className="co-btn small" onClick={() => setQuit(true)}>Give up</button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Straight-Spoke Polytopia Tech Tree */}
      {tech && (
        <div
          ref={techRef}
          className="co-tech-screen"
          role="dialog"
          aria-modal="true"
          aria-label="Tech Tree"
          onClick={(e) => { if (e.target === e.currentTarget || e.target.classList.contains('co-radial-stage')) { clearTip(); setTech(false); } }}
        >
          <div className="co-tech-top">
            <button type="button" className="co-pill-btn co-tech-close" onClick={() => { clearTip(); setTech(false); }} aria-label="Close tech tree (Esc)">✕ Close</button>
            <div className="co-tech-hud" aria-label="Colony totals">
              <span><small>Score</small><b>{P.score.toLocaleString()}</b></span>
              <span><small>Sugar (+{P.income})</small><b>🍬 {P.sugar}</b></span>
              <span><small>Turn</small><b>{g.win === 'might' ? g.turn : `${Math.min(g.turn, g.maxTurns)}/${g.maxTurns}`}</b></span>
            </div>
            <div className="co-tech-zoom">
              {[['−', 'Zoom out', -1], ['+', 'Zoom in', 1]].map(([label, name, dir]) => (
                <button
                  key={name}
                  type="button"
                  className="co-pill-btn"
                  aria-label={`${name} on the tech tree`}
                  disabled={dir < 0 ? techZoom <= 1 : techZoom >= 3}
                  onClick={() => zoomTech(dir)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="co-tech-discounts">
              {has(g, me, 'philosophy') && <span className="co-tech-lit">Hive Mind −33%</span>}
              {TRIBES[P.tribe]?.cheap >= 0 && <span className="co-tech-disc">{BRANCHES[TRIBES[P.tribe].cheap]} −30%</span>}
            </div>
          </div>

          <div className="co-radial-stage" ref={techStageRef}>
          <div className="co-radial-wrap" style={{ '--zoom': techZoom }}>
            <svg viewBox="0 0 800 800" className="co-radial-svg" aria-hidden="true">
              {RADIAL_LAYOUT.edges.map((ed) => {
                const ownedTo = P.techs.includes(ed.toKey);
                const openTo = has(g, me, ed.needs) && canResearch(g, me, ed.toKey);
                return (
                  <line
                    key={ed.toKey}
                    x1={ed.x1}
                    y1={ed.y1}
                    x2={ed.x2}
                    y2={ed.y2}
                    className={`co-spoke ${ownedTo ? 'own' : openTo ? 'open' : ''}`}
                  />
                );
              })}
            </svg>

            <div className="co-radial-core" style={{ borderColor: seatCol(me) }}>
              <BugFace type={TRIBES[P.tribe]?.start || 'grunt'} tribe={P.tribe} owner={me} color={seatCol(me)} altColor={isAlt(me)} />
            </div>

            {RADIAL_LAYOUT.nodes.map((n) => {
              const own = P.techs.includes(n.key);
              const allowed = canResearch(g, me, n.key);
              const open = allowed && has(g, me, n.T.needs);
              const cost = techCost(g, me, n.key);
              const selected = pickTech === n.key;
              const canBuy = !own && open && P.sugar >= cost;
              const tDesc = describeTechNode(g, me, n.key);
              const unitType = TECH_UNIT[n.key];
              const subIco = TECH_SECONDARY_ICON[n.key];
              return (
                <button
                  key={n.key}
                  type="button"
                  aria-pressed={selected}
                  className={`co-rad-node ${own ? 'own' : canBuy ? 'buy' : open ? 'open' : 'lock'} ${selected ? 'sel' : ''}`}
                  style={{ left: `${(n.x / 800) * 100}%`, top: `${(n.y / 800) * 100}%` }}
                  onClick={() => {
                    if (selected && canBuy && !busy) act({ k: 'research', tech: n.key });
                    else setPickTech(n.key);
                  }}
                  {...tipProps(tDesc)}
                >
                  <span className="co-rad-vis" aria-hidden="true">
                    {unitType ? (
                      <span className="co-rad-mini"><BugFace type={unitType} tribe={P.tribe} owner={me} color={seatCol(me)} altColor={isAlt(me)} /></span>
                    ) : n.key === 'ranch' ? (
                      <AphidSvg className="co-rad-svg-ico" />
                    ) : n.key === 'trail' ? (
                      <TrailSvg className="co-rad-svg-ico" />
                    ) : (
                      <span className="co-rad-ico">{TECH_ICON[n.key] || '✦'}</span>
                    )}
                    {subIco && <span className="co-rad-sub">{subIco}</span>}
                  </span>
                  <span className="co-rad-name">{n.T.name}</span>
                  <em className="co-rad-badge">{own ? '✓' : !allowed ? '✕' : open ? cost : '🔒'}</em>
                </button>
              );
            })}
          </div>
          </div>

          {selTech && (
            <div className="co-tech-inspector" data-test="colonia-tech-inspector">
              <div className="co-tech-info">
                {TECH_UNIT[pickTech] && (
                  <span className="co-face-ring" style={{ borderColor: seatCol(me) }}>
                    <BugFace type={TECH_UNIT[pickTech]} tribe={P.tribe} owner={me} color={seatCol(me)} altColor={isAlt(me)} />
                  </span>
                )}
                <div>
                  <b>{selTech.name} {selOwn ? '· Researched ✓' : !selAllowed ? '· Unavailable' : selOpen ? (P.sugar >= selCost ? `· Ready (🍬${selCost})` : `· Need 🍬${selCost}`) : `· Needs ${TECHS[selTech.needs].name}`}</b>
                  <small>{selTechInfo?.lines?.join(' · ') || selTech.gives}</small>
                </div>
              </div>
              {!selOwn && (
                <button type="button" className="co-btn primary" disabled={!selOpen || busy || P.sugar < selCost} onClick={() => act({ k: 'research', tech: pickTech })}>
                  {selOpen ? `Research · 🍬${selCost}` : 'Locked'}
                </button>
              )}
            </div>
          )}

          <p className="co-tech-foot">Tech costs rise by +1 per owned mound. Research Hive Mind to cut all tech prices by 33%!</p>
        </div>
      )}

      <HoverTip tip={tip} />
    </div>
  );
}

function Room({ code }) {
  const { me } = useSession();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api('GET', `/colonia/tables/${code}`)
    .then((x) => { setV((old) => (old && old.seq === x.seq ? old : x)); setErr(''); })
    .catch((e) => setErr(e.message));

  useEffect(() => { if (me) load(); }, [code, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const idle = v && (v.status === 'lobby' || (v.status === 'playing' && !v.myTurn));
  useEffect(() => { // a hidden tab waits, and catches up the moment it is shown
    if (!idle) return undefined;
    const ask = () => { if (!document.hidden) load(); };
    const id = setInterval(ask, 4000);
    document.addEventListener('visibilitychange', ask);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', ask); };
  }, [idle]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) {
    return (
      <div className="co-front">
        <h1 className="co-logo">COLONIA</h1>
        <p className="co-note">Sign in on the lobby, then open the invite again.</p>
        <button type="button" className="co-btn" onClick={() => navigate('/')}>Lobby</button>
      </div>
    );
  }
  if (!v) {
    return (
      <div className="co-front">
        <p className={err ? 'co-err' : 'co-note'}>{err || 'Loading…'}</p>
        {err && <button type="button" className="co-btn" onClick={() => navigate('/colonia')}>Colonia home</button>}
      </div>
    );
  }

  const act = async (path, body) => {
    setBusy(true);
    setErr('');
    try {
      setV(await api('POST', `/colonia/tables/${code}/${path}`, body));
      refreshTurns();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (v.game) return <Game v={v} setV={setV} />;
  if (v.status !== 'lobby') {
    return (
      <div className="co-front">
        <p className="co-note">That game already started without you.</p>
        <button type="button" className="co-btn" onClick={() => navigate('/colonia')}>Colonia home</button>
      </div>
    );
  }
  return <Lobby v={v} act={act} busy={busy} err={err} />;
}

export default function ColoniaPage({ code }) {
  return <div className="co-root">{code ? <Room key={code} code={code} /> : <Front />}</div>;
}
