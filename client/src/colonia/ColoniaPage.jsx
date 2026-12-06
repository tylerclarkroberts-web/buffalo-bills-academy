// /colonia: dark-cosmos lobby and /colonia/CODE: Orthographic 3D board + Polytopia floating HUD & radial Tech Tree.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { refreshTurns } from '../turns/useTurns.js';
import {
  TRIBES, SIZES, WIN_MODES, unitCost, UNITS, TECHS, GATHER, BUILD, ROAD, PICK, SKILLS, BRANCHES,
  statsOf, unitOf, canUse, picksFor, canBuild, maxHp, reachable, targets, strike, canCapture, canHeal,
  healAmount, isSieged, connectedMounds, unitAt, has, techCost, landlord,
} from '../../../server/colonia/rules.js';
import { COLORS, createBoardStage, makeTimeline } from './board.js';
import { unitThumbUrl } from './units3d.js';
import { play, soundOn, setSound } from './sfx.js';
import './colonia.css';

const TRIBE_IDS = Object.keys(TRIBES);
const LAND_NAME = { field: 'Field', forest: 'Woods', rock: 'Mountain', water: 'Ocean' };
const TECH_UNIT = Object.fromEntries(Object.entries(UNITS).filter(([, U]) => U.tech && U.tech !== 'never').map(([k, U]) => [U.tech, k]));
const BUILD_ICON = {
  garden: '🍄', tap: '🍯', mine: '💎', port: '⚓', compost: '🌿', works: '⚗️', kiln: '🔥',
  brood: '🥚', stone: '🪨', canopy: '🏡', vent: '🌋',
};
const GATHER_ICON = { crumb: '🍏', aphid: '🐛', fish: '🐟' };
const TECH_ICON = {
  forage: '🍏', ranch: '🐛', garden: '🍄', compost: '🌿',
  climb: '⛰', quarry: '💎', blast: '💣',
  shell: '🛡', spit: '🧪', wings: '🦋', frenzy: '⚔',
  fish: '🐟', raft: '⛵', warship: '⚓',
  scout: '🔭', trail: '🪨', ambush: '🦂',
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

function BugFace({ type, tribe, owner = 0, hero = null }) {
  const src = useMemo(() => unitThumbUrl(type, tribe, owner, hero), [type, tribe, owner, hero]);
  return src
    ? <img src={src} alt="" className="co-thumb" draggable={false} aria-hidden="true" />
    : <span className="co-thumb-fallback" aria-hidden="true">🪲</span>;
}

function Front() {
  const { me } = useSession();
  const [tables, setTables] = useState(null);
  const [hero, setHero] = useState(null);
  const [mode, setMode] = useState('cpu');
  const [tribe, setTribe] = useState(TRIBE_IDS[0]);
  const [cpu, setCpu] = useState(1);
  const [size, setSize] = useState('small');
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
      const v = await api('POST', '/colonia/tables', { mode, tribe, size, win, cpu: mode === 'cpu' ? cpu : 0 });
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

        <div className="co-tribes" role="radiogroup" aria-label="Tribe">
          {TRIBE_IDS.map((id, i) => (
            <button key={id} type="button" role="radio" aria-checked={tribe === id} className={tribe === id ? 'on' : ''} onClick={() => setTribe(id)}>
              <span className="co-tribe-pic"><BugFace type="grunt" tribe={id} owner={i} /></span>
              <b>{TRIBES[id].name}</b>
              <small>{TRIBES[id].blurb}</small>
            </button>
          ))}
        </div>

        <p className="co-note">{TRIBES[tribe].kit}</p>

        {mode === 'cpu' && (
          <div className="co-opt">
            <span>CPU colonies</span>
            <span className="co-mini">
              {[1, 2, 3].map((n) => <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>)}
            </span>
          </div>
        )}

        <div className="co-opt">
          <span>Map</span>
          <span className="co-mini">
            {Object.keys(SIZES).map((k) => (
              <button key={k} type="button" className={size === k ? 'on' : ''} onClick={() => setSize(k)} aria-label={`${k} map, ${SIZES[k]} by ${SIZES[k]}`}>{SIZES[k]}</button>
            ))}
          </span>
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
        {hero && <p className="co-note co-hero-note">Level-5 mounds summon <b>{hero.name}</b> · Wins give +30 XP.</p>}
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
  const [copied, setCopied] = useState(false);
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
        <p className="co-note">{WIN_MODES[v.settings?.win || 'score']} · {v.settings?.size ? `${SIZES[v.settings.size]}×${SIZES[v.settings.size]}` : 'Auto map'}</p>
        {v.seats.map((s, i) => (
          <div key={i} className="co-seat">
            <i style={{ background: COLORS[i] }} />
            <b>{s.name}</b>
            <span>{TRIBES[s.tribe]?.short}</span>
          </div>
        ))}
        <button type="button" className="co-link" onClick={copy}>{copied ? 'Copied!' : url.replace(/^https?:\/\//, '')}</button>
        {v.isHost && (
          <div className="co-opt">
            <span>Add CPU colonies</span>
            <span className="co-mini">
              {[0, 1, 2, 3].filter((n) => n + v.seats.length <= 4).map((n) => (
                <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>
              ))}
            </span>
          </div>
        )}
        {err && <p className="co-err">{err}</p>}
        {v.isHost
          ? <button type="button" className="co-btn primary wide" disabled={busy || v.seats.length + cpu < 2} onClick={() => act('start', { cpu })}>Start</button>
          : v.me < 0
            ? <button type="button" className="co-btn primary wide" disabled={busy} onClick={() => act('join')}>Join</button>
            : <p className="co-note">Waiting for the host to start.</p>}
      </section>
    </div>
  );
}

function Colonies({ v }) {
  const g = v.game;
  return (
    <div className="co-colonies">
      {v.seats.map((s, i) => (
        <div key={i} className={g.players[i].alive ? '' : 'out'}>
          <i style={{ background: COLORS[i] }} />
          <b>{s.name}{i === v.me ? ' (you)' : ''}</b>
          <span>{TRIBES[s.tribe]?.short}</span>
          <span>{s.left ? 'walked off' : !g.players[i].alive ? 'wiped out' : v.status === 'playing' && g.up === i ? (i === v.me ? 'your go' : 'their go') : ''}</span>
          <b>{g.players[i].score.toLocaleString()}</b>
        </div>
      ))}
    </div>
  );
}

function newsLine(e, v) {
  const own = (n) => `${n}'${n.endsWith('s') ? '' : 's'}`;
  const who = e.p >= 0 ? (v.seats[e.p]?.name || 'Someone') : 'Something in the fog';
  const U = (t) => UNITS[t]?.name.toLowerCase() || 'bug';
  if (e.k === 'attack') {
    const atk = e.fromFog || e.p < 0 ? 'Something in the fog' : `${own(who)} ${U(e.type)}`;
    const def = e.toFog || e.foe < 0 ? 'something in the fog' : `${e.foe === v.me ? 'your' : own(v.seats[e.foe]?.name || 'someone')} ${U(e.foeType)}`;
    return `${atk} hit ${def} for ${e.dmg}${e.killed ? ' (KO)' : e.died ? ' and died' : ''}.`;
  }
  if (e.k === 'capture') return `${who} took ${e.from === v.me ? 'your mound' : 'a mound'}.`;
  if (e.k === 'left') return `${who} walked off.`;
  if (e.k === 'train') return `${who} trained a ${U(e.type)}.`;
  if (e.choice === 'giant') return `${who} raised ${v.seats[e.p]?.hero?.name || 'a behemoth'}.`;
  return null;
}

// Alternating spoke zig-zag layout in a 560x680 viewBox: guarantees zero orb/caption collisions even at 375x667
const SPOKE_SPECS = [
  { base: -Math.PI / 2, nodes: [[102, 0, 'bot'], [180, -18, 'top'], [242, 16, 'top'], [296, -12, 'top']], lbl: [312, 12] },
  { base: -0.18, nodes: [[104, 0, 'bot'], [184, -18, 'top'], [258, 12, 'bot']], lbl: [228, -34] },
  { base: 0.96, nodes: [[102, 0, 'top'], [180, 16, 'bot'], [242, -16, 'bot'], [292, 12, 'bot']], lbl: [248, -34] },
  { base: Math.PI - 0.96, nodes: [[102, 0, 'top'], [180, -16, 'bot'], [254, 14, 'bot']], lbl: [256, 34] },
  { base: Math.PI + 0.18, nodes: [[104, 0, 'bot'], [184, 18, 'top'], [258, -12, 'bot']], lbl: [228, 34] },
];

function radialTechLayout() {
  const cx = 280;
  const cy = 340;
  const nodes = [];
  const edges = [];
  for (let bi = 0; bi < BRANCHES.length; bi++) {
    const spec = SPOKE_SPECS[bi];
    const items = Object.entries(TECHS).filter(([, T]) => T.branch === bi).sort((a, b) => a[1].tier - b[1].tier);
    let prev = { x: cx, y: cy, key: null };
    items.forEach(([key, T], idx) => {
      const [rad, deg, capSide] = spec.nodes[idx];
      const a = spec.base + (deg * Math.PI) / 180;
      const x = cx + Math.cos(a) * rad * 0.9;
      const y = cy + Math.sin(a) * rad * 1.05;
      nodes.push({ key, T, x, y, bi, capSide });
      edges.push({ fromKey: prev.key, toKey: key, x1: prev.x, y1: prev.y, x2: x, y2: y, needs: T.needs });
      prev = { x, y, key };
    });
    const [lRad, lDeg] = spec.lbl;
    const la = spec.base + (lDeg * Math.PI) / 180;
    const lx = cx + Math.cos(la) * lRad * 0.9;
    const ly = cy + Math.sin(la) * lRad * 1.05;
    nodes.push({ labelOnly: true, bi, name: BRANCHES[bi], x: lx, y: ly });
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
      const cSig = next.cities.map((c) => `${c.idx}:${c.name}:${c.level}:${c.pop}:${c.owner}:${c.sieged ? 1 : 0}:${c.cap ? 1 : 0}`).join('|');
      const uSig = next.units.map((u) => `${u.id}:${u.hp}:${u.hurt ? 1 : 0}:${u.vet ? 1 : 0}:${u.hot ? 1 : 0}:${u.aimed ? 1 : 0}`).join('|');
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
          if (el) el.style.transform = `translate3d(${u.x}px, ${u.y}px, 0) translate(-50%, -100%)`;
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
        const tCol = c.owner != null && c.owner >= 0 ? COLORS[c.owner % COLORS.length] : '#94a3b8';
        return (
          <div
            key={c.idx}
            ref={(el) => { if (el) cityRefs.current.set(c.idx, el); else cityRefs.current.delete(c.idx); }}
            className="co-city-tag"
            style={{ transform: `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, 0)` }}
          >
            <div className="co-city-name">
              {c.cap && <span className="co-star">★</span>}
              <span>{c.name}</span>
              <em>{c.level}</em>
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
          {u.vet && <span className="co-u-vet">★</span>}
          <span
            className={`co-u-hp ${u.hurt || u.hot || u.aimed ? 'pill' : 'flat'} ${u.hp <= u.maxHp / 2 ? 'low' : ''}`}
            style={u.hurt || u.hot || u.aimed ? { borderColor: COLORS[u.owner % COLORS.length] } : undefined}
          >
            {u.hp}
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

  const [sel, setSel] = useState(null);
  const [stageState, setStageState] = useState(null);
  const [aim, setAim] = useState(null);
  const [kbCur, setKbCur] = useState(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [err, setErr] = useState('');
  const [glErr, setGlErr] = useState('');
  const [glRetry, setGlRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tech, setTech] = useState(false);
  const [pickTech, setPickTech] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [quit, setQuit] = useState(false);
  const [peek, setPeek] = useState(false);
  const [replayingRival, setReplayingRival] = useState(false);
  const [newsSeen, setNewsSeen] = useState(0);
  const [sound, setSnd] = useState(soundOn);

  useDialogFocusTrap(!!sheet, sheetRef, hostRef);
  useDialogFocusTrap(tech, techRef, hostRef);

  const unit = sel ? unitAt(g, sel.x, sel.y) : null;
  const mine = unit && unit.owner === me && my ? unit : null;
  const moves = useMemo(() => (mine ? reachable(g, mine) : []), [g, mine]);
  const hits = useMemo(() => (mine ? targets(g, mine).map((d) => ({ ...d, ...strike(g, mine, d) })) : []), [g, mine]);
  const ready = useMemo(() => (my ? g.units.filter((u) => u.owner === me && (reachable(g, u).length > 0 || targets(g, u).length > 0 || canCapture(g, u))) : []), [g, me, my]);
  const readyIds = useMemo(() => new Set(ready.map((u) => u.id)), [ready]);
  const myUnitCount = useMemo(() => g.units.filter((u) => u.owner === me).length, [g.units, me]);
  const dueAt = my ? g.mounds.findIndex((m) => m && m.owner === me && m.picks?.length) : -1;
  const due = g.mounds[dueAt];
  const anyAffordableTech = useMemo(
    () => my && Object.entries(TECHS).some(([k, T]) => !P.techs.includes(k) && has(g, me, T.needs) && P.sugar >= techCost(g, me, k)),
    [g, me, my, P.techs, P.sugar],
  );

  useEffect(() => { setAim(null); }, [sel?.x, sel?.y, mine?.id]);
  useEffect(() => {
    if (sel) stageRef.current?.ensureTileVisible(sel.x, sel.y, 225);
  }, [sel?.x, sel?.y]);
  useEffect(() => {
    if (!confirmEnd) return undefined;
    const id = setTimeout(() => setConfirmEnd(false), 4000);
    return () => clearTimeout(id);
  }, [confirmEnd]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (tech) setTech(false);
        else if (sheet) setSheet(null);
        else if (aim) setAim(null);
        else if (sel) { setSel(null); setKbCur(null); stageRef.current?.setCursor(null); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tech, sheet, aim, sel]);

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
    const tl = makeTimeline(fresh);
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
        play(e);
        if (e.p !== me && e.x !== undefined) {
          stageRef.current?.panToTile(e.x, e.y, false);
        }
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
    try {
      const x = await api('POST', `/colonia/tables/${v.code}/act`, a);
      setV(x);
      then?.(x);
      if (a.k === 'research') play({ k: 'research' });
      if (a.k === 'end') {
        setSel(null);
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
    setAim(null);
    setSel(nextUnit ? { x: nextUnit.x, y: nextUnit.y } : null);
  });

  tapHandlerRef.current = (x, y) => {
    if (anim.current?.rival) {
      skipReplay();
      return;
    }
    setConfirmEnd(false);
    setKbCur({ x, y });
    stageRef.current?.setCursor(null);
    if (mine && moves.some((t) => t.x === x && t.y === y)) {
      act({ k: 'move', id: mine.id, x, y }, () => setSel({ x, y }));
      return;
    }
    if (mine && hits.some((t) => t.x === x && t.y === y)) {
      if (aim && aim.x === x && aim.y === y) fireAttack(x, y);
      else setAim({ x, y });
      return;
    }
    setAim(null);
    setSel(g.tiles[y * g.size + x] ? { x, y } : null);
  };

  hoverHandlerRef.current = (t) => {
    if (!mine || !hits.length || anim.current) {
      if (aim) setAim(null);
      return;
    }
    const h = t && hits.find((x) => x.x === t.x && x.y === t.y);
    setAim((cur) => (h ? (cur?.x === h.x && cur?.y === h.y ? cur : { x: h.x, y: h.y }) : cur));
  };

  const t = sel ? g.tiles[sel.y * g.size + sel.x] : null;
  const mound = t && t.m !== undefined ? g.mounds[t.m] : null;
  const myLand = sel && my ? landlord(g, me, sel.x, sel.y) : null;
  const G = t?.res ? GATHER[t.res] : null;
  const builds = myLand && !mound ? Object.keys(BUILD).filter((k) => canUse(g, me, k) && canBuild(g, sel.x, sel.y, k) === true) : [];
  const landOwner = t ? (t.owner ?? (t.own !== undefined ? g.mounds[t.own]?.owner : -1)) : -1;
  const canRoad = my && t && !mound && !t.road && (t.t === 'field' || t.t === 'forest') && has(g, me, ROAD.tech) && (landOwner === me || landOwner === -1);
  const tribeOf = (p) => g.players[p]?.tribe;
  const isMoundLinked = useMemo(
    () => !!(mound && mound.owner >= 0 && t?.m !== undefined && connectedMounds(g, mound.owner).has(t.m)),
    [g, mound, t?.m],
  );

  const medallionCard = (key, title, sub, cost, ok, why, onClick, iconNode) => (
    <button key={key} type="button" className="co-med-btn" disabled={busy || !ok || P.sugar < cost} onClick={onClick}>
      <span className="co-med-disc">
        {iconNode}
        <em className={`co-med-cost ${ok && P.sugar >= cost ? '' : 'no'}`}>{ok ? `★${cost}` : why}</em>
      </span>
      <b>{title}</b>
      <small>{sub}</small>
    </button>
  );

  const nextBug = () => {
    if (!ready.length) return;
    const u = ready[(ready.findIndex((x) => sel && x.x === sel.x && x.y === sel.y) + 1) % ready.length];
    stageRef.current?.panToTile(u.x, u.y, calm());
    setSel({ x: u.x, y: u.y });
  };

  const recenterCamera = () => {
    const target = sel
      || g.mounds.find((m) => m && m.cap === me)
      || g.mounds.find((m) => m && m.owner === me)
      || g.units.find((u) => u.owner === me)
      || { x: Math.floor(g.size / 2), y: Math.floor(g.size / 2) };
    stageRef.current?.panToTile(target.x, target.y, calm());
  };

  const endClick = () => {
    if (my && (due || ready.length > 0) && !confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    act({ k: 'end' });
  };

  const openTech = () => {
    const first = Object.entries(TECHS).find(([k, T]) => !P.techs.includes(k) && has(g, me, T.needs) && P.sugar >= techCost(g, me, k))?.[0]
      || Object.entries(TECHS).find(([k, T]) => !P.techs.includes(k) && has(g, me, T.needs))?.[0]
      || 'forage';
    setPickTech(first);
    setTech(true);
  };

  const onBoardKey = (e) => {
    if (tech || sheet || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    const dirs = {
      ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
      ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
      ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
      ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
    };
    const delta = dirs[e.key];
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
  const unitHero = unit?.type === 'giant' ? v.seats[unit.owner]?.hero || null : null;
  const unitLabel = unit ? (unitHero?.name || unitOf(tribeOf(unit.owner), unit.type).name) : '';

  const selTech = pickTech && TECHS[pickTech] ? TECHS[pickTech] : null;
  const selOwn = selTech && P.techs.includes(pickTech);
  const selOpen = selTech && has(g, me, selTech.needs);
  const selCost = selTech ? techCost(g, me, pickTech) : 0;

  return (
    <div className="co-game" data-test="colonia-game">
      <div
        ref={hostRef}
        className="co-board"
        tabIndex={0}
        role="application"
        aria-label="Colonia 3D board. Arrow keys move cursor, Enter selects or acts, N next bug, T tech tree, E end turn."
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
          <div className="co-hud-col">
            <small>Score</small>
            <b>{P.score.toLocaleString()}</b>
          </div>
          <div className="co-hud-col">
            <small>Sugar (+{P.income})</small>
            <b key={P.sugar} className="co-pop">🍬 {P.sugar}</b>
          </div>
          <div className="co-hud-col">
            <small>Turn</small>
            <b>{g.win === 'might' ? g.turn : `${Math.min(g.turn, g.maxTurns)}/${g.maxTurns}`}</b>
          </div>
          <button
            type="button"
            className="co-hud-meta"
            onClick={() => { setSheet('stats'); setQuit(false); }}
            aria-label="Open colony standings and turn order"
          >
            <span className={`co-cap-chip ${myUnitCount >= P.unitCap ? 'full' : ''}`}>🐛 {myUnitCount}/{P.unitCap}</span>
            <span className="co-pips">
              {v.seats.map((s, i) => (
                <i
                  key={i}
                  className={`${g.up === i && v.status === 'playing' ? 'up' : ''} ${!g.players[i].alive || s.left ? 'out' : ''}`}
                  style={{ background: COLORS[i] }}
                  title={s.name}
                />
              ))}
            </span>
          </button>
        </header>

        <div className="co-zoom">
          <button type="button" onClick={() => stageRef.current?.zoomBy(0.8)} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => stageRef.current?.zoomBy(1.25)} aria-label="Zoom out">−</button>
          <button type="button" onClick={recenterCamera} aria-label="Recenter camera" title="Recenter camera">◎</button>
        </div>

        {(replayingRival || (!my && v.status === 'playing') || news.length > 0) && (
          <div className="co-sub-hud">
            {replayingRival && (
              <button type="button" className="co-skip-pill" onClick={skipReplay}>
                Replaying rival moves · Tap to skip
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
            <span>{v.result.reason === 'score' ? `On Glory after ${g.maxTurns} turns.` : 'Last capital standing.'}</span>
            {v.result.xp && (v.result.xp.xp > 0
              ? <span className="co-xp">+{v.result.xp.xp} XP for <b>{v.result.xp.name}</b>{v.result.xp.levelAfter > v.result.xp.levelBefore ? ` (Lv ${v.result.xp.levelBefore} → ${v.result.xp.levelAfter}!)` : ''}</span>
              : v.result.xp.capped && <span className="co-xp">Daily XP cap reached for {v.result.xp.name}.</span>)}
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

        {v.status === 'over' && peek && (
          <div className="co-next-wrap">
            <button type="button" className="co-next-pill" onClick={() => setPeek(false)}>Victory summary</button>
          </div>
        )}

        {due && (
          <div className="co-drawer" data-test="colonia-pick">
            <div className="co-drawer-head">
              <b>{due.cap >= 0 ? 'Capital' : 'Mound'} reached Level {due.picks[0]}! Choose a reward:</b>
            </div>
            <div className="co-drawer-picks">
              {picksFor(due.picks[0]).map((c) => (
                <button key={c} type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'pick', mound: dueAt, choice: c })}>
                  <b>{PICK[c].name}</b> <small>{PICK[c].gives}</small>
                </button>
              ))}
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

        {(aimHit || unit || mound || t) && !due && (
          <div className="co-drawer">
            {aimHit && mine && (
              <div className="co-drawer-row">
                <span className="co-who">
                  <span className="co-face-ring" style={{ borderColor: COLORS[aimHit.owner % COLORS.length] }}>
                    <BugFace type={aimHit.type} tribe={tribeOf(aimHit.owner)} owner={aimHit.owner} hero={aimHit.type === 'giant' ? v.seats[aimHit.owner]?.hero : null} />
                  </span>
                  <span>
                    <b>Strike {unitOf(tribeOf(aimHit.owner), aimHit.type).name}</b> ({aimHit.hp} HP)
                    <small>Deal <b>{aimHit.dmg}</b>{aimHit.dmg >= aimHit.hp ? ' (KO!)' : aimHit.back ? ` · Take ${aimHit.back} counter` : ' · No counter'}</small>
                  </span>
                </span>
                <div className="co-drawer-actions">
                  <button type="button" className="co-btn small danger" disabled={busy} onClick={() => fireAttack(aimHit.x, aimHit.y)}>
                    Strike -{Math.min(aimHit.dmg, aimHit.hp)}
                  </button>
                  <button type="button" className="co-btn small" onClick={() => setAim(null)}>Cancel</button>
                </div>
              </div>
            )}

            {unit && !aimHit && (
              <div className="co-drawer-row">
                <span className="co-who">
                  <span className="co-face-ring" style={{ borderColor: COLORS[unit.owner % COLORS.length] }}>
                    <BugFace type={unit.type} tribe={tribeOf(unit.owner)} owner={unit.owner} hero={unitHero} />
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
                  {mine && canHeal(g, mine) && <button type="button" className="co-btn small" disabled={busy} onClick={() => act({ k: 'heal', id: mine.id })}>Rest +{healAmount(g, mine)} HP</button>}
                  {mine && canCapture(g, mine) && <button type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'capture', id: mine.id })}>Capture</button>}
                  {mine && ready.length > 1 && <button type="button" className="co-btn small" onClick={nextBug}>Next bug</button>}
                  <button type="button" className="co-btn small ghost" aria-label="Close selection drawer" onClick={() => setSel(null)}>✕</button>
                </div>
              </div>
            )}

            {mound && !aimHit && (
              <div className="co-drawer-col">
                <div className="co-drawer-head">
                  <span>
                    <b>{mound.cap >= 0 ? 'Capital' : 'Mound'} Lv.{mound.level}</b> · {mound.pop}/{mound.level + 1} pop
                    {mound.wall ? ' · Walled' : ''}{isMoundLinked ? ' · Linked' : ''}{isSieged(g, mound) ? ' · Sieged (0 income)' : ''}
                  </span>
                  {!unit && <button type="button" className="co-btn small ghost" aria-label="Close selection drawer" onClick={() => setSel(null)}>✕</button>}
                </div>
                {my && mound.owner === me && (unit
                  ? <small className="co-subnote">Move the bug off this mound to train another.</small>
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
                          <BugFace type={k} tribe={tribeOf(me)} owner={me} />,
                        );
                      })}
                    </div>
                  ))}
              </div>
            )}

            {t && !mound && !aimHit && (
              <div className="co-drawer-col">
                <div className="co-drawer-head">
                  <span>
                    <b>{t.b ? BUILD[t.b].name : G ? G.name : t.res === 'quartz' ? 'Quartz Mountain' : t.ruin ? 'Ancient Ruin' : LAND_NAME[t.t]}</b>
                    {G ? ` · +${G.pop} pop` : ''}{t.road ? ' · Trail' : ''}{t.ruin ? ' · Walk a bug here' : ''}{t.b === 'port' ? ' · Step on to sail' : ''}
                  </span>
                  {!unit && <button type="button" className="co-btn small ghost" aria-label="Close selection drawer" onClick={() => setSel(null)}>✕</button>}
                </div>
                {my && G && !myLand && <small className="co-subnote">Outside your borders.</small>}
                <div className="co-cards">
                  {myLand && G && medallionCard(
                    'gather',
                    'Gather',
                    `+${G.pop} pop`,
                    G.cost,
                    has(g, me, G.tech),
                    TECHS[G.tech].name,
                    () => act({ k: 'gather', x: sel.x, y: sel.y }),
                    <span className="co-med-emoji">{GATHER_ICON[t.res] || '🍎'}</span>,
                  )}
                  {builds.map((k) => {
                    const B = BUILD[k];
                    const sub = B.near ? `+${B.per}/${BUILD[B.near].name.split(' ')[0].toLowerCase()}` : B.cap ? `+${B.cap} cap` : B.sugar ? `+${B.pop || 0}p +${B.sugar}🍬` : `+${B.pop} pop`;
                    return medallionCard(k, B.name, sub, B.cost, true, '', () => act({ k: 'build', what: k, x: sel.x, y: sel.y }), <span className="co-med-emoji">{BUILD_ICON[k] || '🏗'}</span>);
                  })}
                  {canRoad && medallionCard('road', ROAD.name, 'Link +½ move', ROAD.cost, true, '', () => act({ k: 'road', x: sel.x, y: sel.y }), <span className="co-med-emoji">🪨</span>)}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Iconic 4 Circular Polytopia Bottom Dock Buttons */}
        <nav className="co-dock" aria-label="Game controls">
          <button type="button" className="co-orb-btn" onClick={() => { setSheet('menu'); setQuit(false); }} data-test="colonia-menu">
            <span className="co-orb dark">☰</span>
            <span className="co-orb-lbl">Menu</span>
          </button>

          <button type="button" className="co-orb-btn" onClick={() => { setSheet('stats'); setQuit(false); }}>
            <span className="co-orb blue">🏆</span>
            <span className="co-orb-lbl">Game Stats</span>
          </button>

          {my && (
            <button type="button" className={`co-orb-btn ${anyAffordableTech ? 'ready' : ''}`} onClick={openTech}>
              <span className="co-orb azure">🧪</span>
              <span className="co-orb-lbl">Tech Tree</span>
            </button>
          )}

          {my && (
            <button type="button" className={`co-orb-btn ${confirmEnd ? 'warn' : !ready.length ? 'ready' : ''}`} disabled={busy} onClick={endClick} data-test="colonia-end">
              <span className={`co-orb ${confirmEnd ? 'amber' : 'dark'}`}>✓</span>
              <span className="co-orb-lbl">{confirmEnd ? 'End?' : 'Next Turn'}</span>
            </button>
          )}
        </nav>
      </footer>

      {/* Colony Stats / System Menu Modal */}
      {sheet && (
        <div className="co-sheet-backdrop" onClick={() => setSheet(null)}>
          <div ref={sheetRef} className="co-sheet" role="dialog" aria-modal="true" aria-label={sheet === 'stats' ? 'Game Stats' : 'Menu'} data-test="colonia-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="co-sheet-top">
              <b>{sheet === 'stats' ? 'Colony Standings' : v.name}</b>
              <button type="button" className="co-btn small" onClick={() => setSheet(null)}>Close</button>
            </div>
            {sheet === 'stats' ? (
              <>
                <Colonies v={v} />
                <p className="co-perk"><b>{WIN_MODES[g.win || 'score']}:</b> {g.win === 'might' ? 'Capture every rival capital to win.' : `Highest score after ${g.maxTurns} turns wins.`}</p>
                <p className="co-perk"><b>{TRIBES[tribeOf(me)]?.name}:</b> {TRIBES[tribeOf(me)]?.blurb} {TRIBES[tribeOf(me)]?.kit}</p>
                <div className="co-sheet-actions">
                  <button type="button" className="co-btn small" onClick={() => setSheet('menu')}>Menu</button>
                </div>
              </>
            ) : (
              <>
                <p className="co-perk">Drag to pan · Pinch or wheel to zoom · Tap a bug, then a blue dot or red ring.</p>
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

      {/* Full-Screen Starry 5-Spoke Radial Polytopia Tech Tree */}
      {tech && (
        <div ref={techRef} className="co-tech-screen" role="dialog" aria-modal="true" aria-label="Tech Tree">
          <div className="co-tech-top">
            <button type="button" className="co-pill-btn" onClick={() => setTech(false)}>✕ Back</button>
            <b>Tech Tree</b>
            <span className="co-tech-sugar">🍬 {P.sugar}</span>
          </div>

          <div className="co-radial-wrap">
            <svg viewBox="0 0 560 680" className="co-radial-svg" aria-hidden="true">
              {RADIAL_LAYOUT.edges.map((ed) => {
                const ownedTo = P.techs.includes(ed.toKey);
                const openTo = has(g, me, ed.needs);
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

            <div className="co-radial-core" style={{ borderColor: COLORS[me % COLORS.length] }}>
              <BugFace type="grunt" tribe={P.tribe} owner={me} />
            </div>

            {RADIAL_LAYOUT.nodes.map((n) => {
              if (n.labelOnly) {
                const cheap = TRIBES[P.tribe]?.cheap === n.bi;
                return (
                  <div
                    key={`lbl-${n.bi}`}
                    className={`co-branch-tag ${cheap ? 'cheap' : ''}`}
                    style={{ left: `${(n.x / 560) * 100}%`, top: `${(n.y / 680) * 100}%` }}
                  >
                    {n.name}{cheap ? ' −30%' : ''}
                  </div>
                );
              }
              const own = P.techs.includes(n.key);
              const open = has(g, me, n.T.needs);
              const cost = techCost(g, me, n.key);
              const selected = pickTech === n.key;
              const canBuy = !own && open && P.sugar >= cost;
              return (
                <button
                  key={n.key}
                  type="button"
                  className={`co-rad-node ${own ? 'own' : canBuy ? 'buy' : open ? 'open' : 'lock'} ${selected ? 'sel' : ''}`}
                  style={{ left: `${(n.x / 560) * 100}%`, top: `${(n.y / 680) * 100}%` }}
                  onClick={() => setPickTech(n.key)}
                  title={`${n.T.name} (${own ? 'Researched' : `🍬${cost}`})`}
                >
                  <span className="co-rad-ico" aria-hidden="true">{TECH_ICON[n.key] || '✦'}</span>
                  <em className="co-rad-badge">{own ? '✓' : open ? cost : '🔒'}</em>
                  <span className={`co-rad-cap ${n.capSide || 'bot'}`}>{n.T.name}</span>
                </button>
              );
            })}
          </div>

          {selTech && (
            <div className="co-tech-inspector">
              <div className="co-tech-info">
                {TECH_UNIT[pickTech] && (
                  <span className="co-face-ring" style={{ borderColor: COLORS[me % COLORS.length] }}>
                    <BugFace type={TECH_UNIT[pickTech]} tribe={P.tribe} owner={me} />
                  </span>
                )}
                <div>
                  <b>{selTech.name}</b>
                  <small>{selTech.gives}{!selOwn && !selOpen ? ` · Requires ${TECHS[selTech.needs].name}` : ''}</small>
                </div>
              </div>
              {!selOwn && (
                <button type="button" className="co-btn primary" disabled={!selOpen || busy || P.sugar < selCost} onClick={() => act({ k: 'research', tech: pickTech })}>
                  {selOpen ? `Research · 🍬${selCost}` : 'Locked'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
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
  useEffect(() => {
    if (!idle) return undefined;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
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
