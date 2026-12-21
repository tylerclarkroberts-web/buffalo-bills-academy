// Walkable Avatar Slots Parlor — enter with your Buffalo Bill's Academy avatar, walk the casino floor,
// and step up to Tootin' Weenies (untouched!), The Hobbit Hole, or preview Coming Soon cabinets.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { SignIn } from '../Home.jsx';
import { Bust } from '../avatar/Bust.jsx';
import { KingRat } from './art.jsx';
import { HobbitSym } from './hobbitArt.jsx';
import { useCoarsePointer, useMedia } from '../ui.jsx';
import { money } from '../util.js';
import './slotsRoom.css';

const MACHINES_DESKTOP = [
  {
    id: 'coming-1',
    name: 'Coming Soon',
    subtitle: 'Cabinet #3',
    x: 13,
    y: 42,
    standY: 57,
    playable: false,
    kind: 'coming',
  },
  {
    id: 'tootin-weenies',
    name: "Tootin' Weenies",
    subtitle: "Three Lil' Squatches · $1–$100",
    x: 37,
    y: 42,
    standY: 57,
    playable: true,
    route: '/slots/tootin-weenies',
    kind: 'tootin',
  },
  {
    id: 'hobbit-hole',
    name: 'The Hobbit Hole',
    subtitle: 'Rent $225/mo · 5 In One Bed',
    x: 63,
    y: 42,
    standY: 57,
    playable: true,
    route: '/slots/hobbit-hole',
    kind: 'hobbit',
  },
  {
    id: 'coming-2',
    name: 'Coming Soon',
    subtitle: 'Cabinet #4',
    x: 87,
    y: 42,
    standY: 57,
    playable: false,
    kind: 'coming',
  },
];

const MACHINES_MOBILE = [
  {
    id: 'tootin-weenies',
    name: "Tootin' Weenies",
    subtitle: "Three Lil' Squatches",
    x: 28,
    y: 39,
    standY: 56,
    playable: true,
    route: '/slots/tootin-weenies',
    kind: 'tootin',
  },
  {
    id: 'hobbit-hole',
    name: 'The Hobbit Hole',
    subtitle: 'Rent $225/mo · 5 In One Bed',
    x: 72,
    y: 39,
    standY: 56,
    playable: true,
    route: '/slots/hobbit-hole',
    kind: 'hobbit',
  },
];

const FLOOR_BOUNDS = { minX: 7, maxX: 93, minY: 52, maxY: 88 };
const INTERACT_DIST = 16;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export default function SlotsRoom() {
  const { me } = useSession();
  const coarse = useCoarsePointer();
  const narrow = useMedia('(max-width: 720px)');
  const compact = coarse || narrow;
  const machines = useMemo(() => (compact ? MACHINES_MOBILE : MACHINES_DESKTOP), [compact]);

  const [pos, setPos] = useState({ x: 50, y: 78 });
  const [facing, setFacing] = useState(1); // 1 right, -1 left
  const [walking, setWalking] = useState(false);
  const [ripple, setRipple] = useState(null); // { x, y, id }
  const [comingToast, setComingToast] = useState(false);

  const posRef = useRef({ x: 50, y: 78 });
  const targetRef = useRef(null); // { x, y, openRoute? }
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
      const dx = pos.x - m.x;
      const dy = pos.y - m.standY;
      const d = Math.hypot(dx, dy);
      if (d < INTERACT_DIST && d < bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }, [pos.x, pos.y, machines]);

  const walkToMachine = useCallback((m) => {
    if (!m.playable) {
      setComingToast(true);
      setTimeout(() => setComingToast(false), 1800);
      return;
    }
    targetRef.current = { x: m.x, y: m.standY, openRoute: m.route };
    setRipple({ x: m.x, y: m.standY, id: Date.now() });
  }, []);

  // Keyboard controls (WASD / Arrow keys + E / Enter to play nearby cabinet)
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

  // 60fps smooth walk loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const SPEED = 34; // % of stage width per second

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
          <p>Sign in to walk the Slots Parlor floor with your avatar (play money only).</p>
          <SignIn />
        </div>
      </div>
    );
  }

  return (
    <div className="screen sr-screen" data-test="slots-room">
      <div className="sr-shell">
        {/* Top HUD */}
        <header className="sr-hud-top">
          <div className="sr-hud-l">
            <button className="btn ghost small" onClick={() => navigate('/')} data-test="sr-lobby">← Lobby</button>
            <div className="sr-brand">
              <h1 className="western">Slots Parlor</h1>
              <span className="sr-sub">Walk up to any machine to play</span>
            </div>
          </div>
          <div className="sr-hud-r">
            <span className="sr-bank num" data-test="sr-bankroll">{money(me.bankroll)}</span>
          </div>
        </header>

        {/* Interactive Walkable Floor Stage */}
        <div className="sr-stage" ref={floorRef} onClick={onFloorClick} data-test="sr-stage">
          {/* Back Mahogany Wall + Brass Sconces + Chasing Marquee */}
          <div className="sr-wall" aria-hidden="true">
            <div className="sr-sconce s1" />
            <div className="sr-sconce s2" />
            <div className="sr-sconce s3" />
            <div className="sr-marquee">
              <span className="sr-bulbs" />
              <span className="sr-marquee-txt">★ BUFFALO BILL'S SLOTS PARLOR ★</span>
              <span className="sr-bulbs" />
            </div>
            {compact && (
              <div className="sr-mobile-teaser" aria-hidden="true">
                <span>VELVET ROPE · MORE MACHINES COMING SOON</span>
              </div>
            )}
          </div>

          {/* Patterned Crimson & Gold Casino Carpet */}
          <div className="sr-carpet" aria-hidden="true" />

          {/* Slot Cabinets */}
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
                {m.kind === 'tootin' && (
                  <div className="cab-body cab-tootin-body">
                    <div className="cab-top-sign tootin-sign">
                      <svg viewBox="0 0 100 100" className="cab-rat" aria-hidden="true"><KingRat /></svg>
                      <span>TOOTIN' WEENIES</span>
                    </div>
                    <div className="cab-glass tootin-glass">
                      <div className="mini-reels">
                        <span>🌭</span><span>👑</span><span>🥜</span>
                      </div>
                      <div className="cab-badge">CLASSIC · $1–$100</div>
                    </div>
                    <div className="cab-deck" />
                  </div>
                )}

                {m.kind === 'hobbit' && (
                  <div className="cab-body cab-hobbit-body">
                    <div className="cab-pipe-arch" aria-hidden="true" />
                    <div className="cab-top-sign hobbit-sign">
                      <span>THE HOBBIT HOLE</span>
                      <small className="cab-neon">RENT $225/MO</small>
                    </div>
                    <div className="cab-glass hobbit-glass">
                      <div className="mini-reels hh-mini">
                        <span className="hh-m-ico"><HobbitSym s="bunk_bed" /></span>
                        <span className="hh-m-ico"><HobbitSym s="door_tie" /></span>
                        <span className="hh-m-ico"><HobbitSym s="weird_toilet" /></span>
                      </div>
                      <div className="cab-badge hh-badge">NEW · 5 IN ONE BED</div>
                    </div>
                    <div className="cab-deck hh-deck" />
                  </div>
                )}

                {m.kind === 'coming' && (
                  <div className="cab-body cab-coming-body">
                    <div className="cab-tarp">
                      <span className="cab-plaque">COMING SOON</span>
                      <small>{m.subtitle}</small>
                    </div>
                    <div className="cab-rope" aria-hidden="true">
                      <i className="post" /><i className="cord" /><i className="post" />
                    </div>
                  </div>
                )}

                <span className="cab-label">{m.name}</span>
              </button>
            );
          })}

          {/* Walk destination ripple */}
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
                <Bust id={me.id} avatar={me.avatar} size={compact ? 46 : 54} still={!walking} />
              </div>
              <div className="sr-av-legs" aria-hidden="true">
                <span className="leg l1" />
                <span className="leg l2" />
              </div>
            </div>
            <span className="sr-av-name">{me.name}</span>
          </div>

          {comingToast && (
            <div className="sr-toast" role="status">New slot machines under construction behind the velvet rope!</div>
          )}
        </div>

        {/* Bottom Contextual Action Bar */}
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
              <span className="small muted">{compact ? 'Tap floor to walk · Tap a cabinet to play' : 'WASD / Arrows or click floor to walk · Click any cabinet to play'}</span>
              <div className="sr-quick">
                <button className="btn ghost small" onClick={() => walkToMachine(machines.find((m) => m.id === 'tootin-weenies'))} data-test="sr-quick-tootin">Tootin' Weenies</button>
                <button className="btn small sr-hh-quick" onClick={() => walkToMachine(machines.find((m) => m.id === 'hobbit-hole'))} data-test="sr-quick-hobbit">The Hobbit Hole</button>
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
