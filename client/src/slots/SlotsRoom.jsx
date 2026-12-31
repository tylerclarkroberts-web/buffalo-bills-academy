// Walkable Las Vegas High-Limit Slots Parlor — stroll the plush crimson-and-gold casino carpet with your
// Buffalo Bill's Academy avatar and step up to 3D Las Vegas cabinets for Tootin' Weenies (untouched!),
// The Hobbit Hole, or preview the velvet-roped Coming Soon machines.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { SignIn } from '../Home.jsx';
import { Bust } from '../avatar/Bust.jsx';
import { useCoarsePointer, useMedia } from '../ui.jsx';
import { money } from '../util.js';
import { CabinetPots, useJackpotPoll } from './Progressive.jsx';
import { DailySpinPill, EngagementModal } from './Engagement.jsx';
import { TonightBanner } from './FunLayer.jsx';
import './slotsRoom.css';

const MACHINES_DESKTOP = [
  {
    id: 'tootin-weenies',
    name: "Tootin' Weenies",
    subtitle: 'Classic · $1–$100',
    img: '/slots-assets/cabinet-tootin.webp',
    x: 16,
    y: 45,
    standY: 64,
    playable: true,
    route: '/slots/tootin-weenies',
    kind: 'tootin',
  },
  {
    id: 'hobbit-hole',
    name: 'The Hobbit Hole',
    subtitle: 'Rent $225/mo · 5 In One Bed',
    img: '/slots-assets/cabinet-hobbit.webp',
    x: 40,
    y: 45,
    standY: 64,
    playable: true,
    route: '/slots/hobbit-hole',
    kind: 'hobbit',
  },
  {
    id: 'kyle-the-lamanite',
    name: 'Kyle the Lamanite',
    subtitle: '243 Ways · NEW',
    img: '/slots-assets/kyle-lamanite/cabinet.webp',
    x: 64,
    y: 45,
    standY: 64,
    playable: true,
    route: '/slots/kyle-the-lamanite',
    kind: 'kyle',
  },
  {
    id: 'coming-2',
    name: 'Coming Soon',
    subtitle: 'High-Limit #4',
    img: '/slots-assets/cabinet-coming-soon.webp',
    x: 87,
    y: 46,
    standY: 64,
    playable: false,
    kind: 'coming',
  },
];

const MACHINES_MOBILE = [
  {
    id: 'tootin-weenies',
    name: "Tootin' Weenies",
    subtitle: 'Classic · $1–$100',
    img: '/slots-assets/cabinet-tootin.webp',
    x: 18,
    y: 42,
    standY: 62,
    playable: true,
    route: '/slots/tootin-weenies',
    kind: 'tootin',
  },
  {
    id: 'hobbit-hole',
    name: 'The Hobbit Hole',
    subtitle: 'Rent $225/mo',
    img: '/slots-assets/cabinet-hobbit.webp',
    x: 50,
    y: 42,
    standY: 62,
    playable: true,
    route: '/slots/hobbit-hole',
    kind: 'hobbit',
  },
  {
    id: 'kyle-the-lamanite',
    name: 'Kyle the Lamanite',
    subtitle: '243 Ways · NEW',
    img: '/slots-assets/kyle-lamanite/cabinet.webp',
    x: 82,
    y: 42,
    standY: 62,
    playable: true,
    route: '/slots/kyle-the-lamanite',
    kind: 'kyle',
  },
];

const FLOOR_BOUNDS = { minX: 7, maxX: 93, minY: 56, maxY: 90 };
const INTERACT_DIST = 17;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export default function SlotsRoom() {
  const { me } = useSession();
  const coarse = useCoarsePointer();
  const narrow = useMedia('(max-width: 720px)');
  const compact = coarse || narrow;
  const machines = useMemo(() => (compact ? MACHINES_MOBILE : MACHINES_DESKTOP), [compact]);

  const startY = compact ? 87 : 80; // phones: start below the cabinet pots
  const [pos, setPos] = useState({ x: 50, y: startY });
  const [facing, setFacing] = useState(1);
  const [walking, setWalking] = useState(false);
  const [ripple, setRipple] = useState(null);
  const [comingToast, setComingToast] = useState(false);
  const [jackpots, setJackpots] = useState(null);
  useJackpotPoll(setJackpots, { paused: !me, every: 10000 });
  const [eng, setEng] = useState(null);
  const [engTab, setEngTab] = useState(null);
  const [tonight, setTonight] = useState(null); // biggest hit tonight (server, read-only)
  useEffect(() => { if (me?.id) api('GET', '/slots/fun').then((r) => setTonight(r.tonight || null)).catch(() => {}); }, [me?.id]);
  useEffect(() => {
    if (!me) return;
    api('GET', '/slots/engagement').then(setEng).catch(() => {});
  }, [me?.id]);

  const posRef = useRef({ x: 50, y: startY });
  const targetRef = useRef(null);
  const keysRef = useRef(new Set());
  const floorRef = useRef(null);

  useEffect(() => {
    document.title = "Slots Parlor · Buffalo Bill's Academy";
  }, []);

  const nearest = useMemo(() => {
    let best = null;
    let bestD = Infinity;
    for (const m of machines) {
      if (!m.playable) continue;
      const d = Math.hypot(pos.x - m.x, pos.y - m.standY);
      if (d < INTERACT_DIST && d < bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }, [pos.x, pos.y, machines]);

  const walkToMachine = useCallback((m) => {
    if (!m) return;
    if (!m.playable) {
      setComingToast(true);
      setTimeout(() => setComingToast(false), 1800);
      return;
    }
    targetRef.current = { x: m.x, y: m.standY, openRoute: m.route };
    setRipple({ x: m.x, y: m.standY, id: Date.now() });
  }, []);

  useEffect(() => {
    const down = (e) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        targetRef.current = null;
      } else if ((k === 'e' || k === 'enter') && nearest?.route) {
        e.preventDefault();
        navigate(nearest.route);
      }
    };
    const up = (e) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [nearest]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const SPEED = 34;

    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const keys = keysRef.current;
      let vx = 0;
      let vy = 0;
      if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
      if (keys.has('d') || keys.has('arrowright')) vx += 1;
      if (keys.has('w') || keys.has('arrowup')) vy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) vy += 1;

      const cur = posRef.current;
      let moving = false;

      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        const nx = clamp(cur.x + (vx / len) * SPEED * dt, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX);
        const ny = clamp(cur.y + (vy / len) * SPEED * dt, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY);
        if (vx !== 0) setFacing(vx > 0 ? 1 : -1);
        posRef.current = { x: nx, y: ny };
        setPos({ x: nx, y: ny });
        moving = true;
      } else if (targetRef.current) {
        const tgt = targetRef.current;
        const dx = tgt.x - cur.x;
        const dy = tgt.y - cur.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 1.2) {
          posRef.current = { x: tgt.x, y: tgt.y };
          setPos({ x: tgt.x, y: tgt.y });
          const route = tgt.openRoute;
          targetRef.current = null;
          moving = false;
          if (route) navigate(route);
        } else {
          const stepDist = Math.min(dist, SPEED * 1.15 * dt);
          const nx = clamp(cur.x + (dx / dist) * stepDist, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX);
          const ny = clamp(cur.y + (dy / dist) * stepDist, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY);
          if (Math.abs(dx) > 0.3) setFacing(dx > 0 ? 1 : -1);
          posRef.current = { x: nx, y: ny };
          setPos({ x: nx, y: ny });
          moving = true;
        }
      }

      setWalking(moving);
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const onFloorClick = (e) => {
    if (e.target.closest('.sr-cab')) return;
    const rect = floorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clamp(((e.clientX - rect.left) / rect.width) * 100, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 100, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY);
    targetRef.current = { x, y };
    setRipple({ x, y, id: Date.now() });
  };

  if (!me) {
    return (
      <div className="screen sr-screen">
        <div className="sr-empty panel">
          <h1 className="western">Slots Parlor</h1>
          <p>Sign in to walk the Las Vegas Slots Parlor floor with your avatar (play money only).</p>
          <SignIn />
        </div>
      </div>
    );
  }

  return (
    <div className="screen sr-screen" data-test="slots-room">
      <div className="sr-shell">
        <header className="sr-hud-top">
          <div className="sr-hud-l">
            <button className="btn ghost small" onClick={() => navigate('/')} data-test="sr-lobby">← Lobby</button>
            <div className="sr-brand">
              <h1 className="western">High-Limit Slots Parlor</h1>
              <span className="sr-sub">Walk up to any machine to play</span>
            </div>
          </div>
          <div className="sr-hud-r">
            {eng?.enabled && (
              <>
                <DailySpinPill daily={eng.daily} onClaim={() => setEngTab('daily')} onOpenInfo={() => setEngTab('daily')} />
                <button className="btn ghost small se-icon-btn" onClick={() => setEngTab('leaderboard')} data-test="sr-board-btn">🏆 Board</button>
                <button className="btn ghost small se-icon-btn" onClick={() => setEngTab('collections')} data-test="sr-col-btn">✦ {eng.collections?.totalCollected ?? 0}/{eng.collections?.totalItems ?? 12}</button>
              </>
            )}
            <TonightBanner tonight={tonight} theme="room" />
            <span className="sr-bank num" data-test="sr-bankroll">{money(me.bankroll)}</span>
          </div>
        </header>

        <div className="sr-stage" ref={floorRef} onClick={onFloorClick} data-test="sr-stage">
          {/* High-Limit Las Vegas Casino Parlor Backdrop */}
          <img
            src="/slots-assets/vegas-parlor-bg.webp"
            alt=""
            className="sr-bg-img"
            aria-hidden="true"
            draggable={false}
          />
          <div className="sr-bg-vignette" aria-hidden="true" />

          {/* Glowing Overhead Vegas Marquee */}
          <div className="sr-marquee" aria-hidden="true">
            <span className="sr-bulbs" />
            <span className="sr-marquee-txt">★ HIGH-LIMIT SLOTS PARLOR ★</span>
            <span className="sr-bulbs" />
          </div>

          {compact && (
            <div className="sr-mobile-teaser" aria-hidden="true">
              <span>MORE LAS VEGAS CABINETS COMING SOON</span>
            </div>
          )}

          {/* 3D Las Vegas Slot Cabinets */}
          {machines.map((m) => {
            const isNear = nearest?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={`sr-cab cab-${m.kind} ${isNear ? 'near' : ''} ${m.playable ? 'playable' : 'locked'}`}
                style={{ left: `${m.x}%`, top: `${m.y}%` }}
                onClick={(e) => { e.stopPropagation(); walkToMachine(m); }}
                data-test={`cab-${m.id}`}
              >
                <span className="sr-pool" aria-hidden="true" />
                <img src={m.img} alt={m.name} className="sr-cab-img" draggable={false} />
                <div className="sr-cab-plate">
                  <b>{m.name}</b>
                  <small>{m.subtitle}</small>
                </div>
                <CabinetPots jp={jackpots?.[m.id]} />
              </button>
            );
          })}

          {ripple && (
            <span
              key={ripple.id}
              className="sr-ripple"
              style={{ left: `${ripple.x}%`, top: `${ripple.y}%` }}
              aria-hidden="true"
            />
          )}

          {/* Walkable Player Avatar */}
          <div
            className={`sr-avatar ${walking ? 'walk' : ''}`}
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              zIndex: Math.round(pos.y),
            }}
            data-test="sr-avatar"
          >
            <span className="sr-av-ring" aria-hidden="true" />
            <div className="sr-av-sprite" style={{ transform: `scaleX(${facing})` }}>
              <div className="sr-av-head">
                <Bust id={me.id} avatar={me.avatar} size={compact ? 48 : 58} still={!walking} />
              </div>
              <div className="sr-av-legs" aria-hidden="true">
                <span className="leg l1" />
                <span className="leg l2" />
              </div>
            </div>
            <span className="sr-av-name">{me.name}</span>
          </div>

          {comingToast && (
            <div className="sr-toast" role="status">New Las Vegas machines under construction behind the velvet rope!</div>
          )}
        </div>

        <footer className="sr-hud-bot">
          {nearest ? (
            <div className="sr-prompt">
              <span>Standing at <b>{nearest.name}</b></span>
              <button className="btn small sr-play-btn" onClick={() => navigate(nearest.route)} data-test="sr-play-near">
                Play {nearest.name} →
              </button>
            </div>
          ) : (
            <div className="sr-hint">
              <span className="small muted">{compact ? 'Tap carpet to walk · Tap any machine to play' : 'WASD / Arrows or click carpet to walk · Click any cabinet to play'}</span>
              <div className="sr-quick">
                <button className="btn ghost small sr-tw-quick" onClick={() => walkToMachine(machines.find((m) => m.id === 'tootin-weenies'))} data-test="sr-quick-tootin">Tootin' Weenies</button>
                <button className="btn small sr-hh-quick" onClick={() => walkToMachine(machines.find((m) => m.id === 'hobbit-hole'))} data-test="sr-quick-hobbit">The Hobbit Hole</button>
                <button className="btn ghost small sr-tw-quick" onClick={() => walkToMachine(machines.find((m) => m.id === 'kyle-the-lamanite'))} data-test="sr-quick-kyle">{compact ? 'Kyle' : 'Kyle the Lamanite'}</button>
              </div>
            </div>
          )}
        </footer>
      </div>
      {engTab && (
        <EngagementModal
          initialTab={engTab}
          onClose={() => setEngTab(null)}
          onClaimMachine={(m) => { setEngTab(null); navigate(m === 'hobbit-hole' ? '/slots/hobbit-hole' : m === 'kyle-the-lamanite' ? '/slots/kyle-the-lamanite' : '/slots/tootin-weenies'); }}
        />
      )}
    </div>
  );
}
