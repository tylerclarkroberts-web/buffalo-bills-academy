// /bunkmanji: the board itself. One screen, no scrolling. The server rolls every die (server/bunkmanji.js).
import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { navigate } from '../App.jsx';
import { BOARD_GOAL, SPACES } from '../../../server/engine/bunkmanji.js';
import { createDrums, playCue } from './sounds.js';
import './bunkmanji.css';

/** Spaces 1..15 wind a little over once around the board toward the middle; 0 is the lid's edge. */
export function spaceAt(n) {
  const a = Math.PI * 0.72 + (n - 1) * ((Math.PI * 2 * 1.1) / 14), r = 440 - (n - 1) * (100 / 14);
  return { x: 500 + Math.cos(a) * r, y: 500 + Math.sin(a) * r };
}
const tokenAt = (pos) => (pos >= BOARD_GOAL ? { x: 500, y: 268 } : pos > 0 ? spaceAt(pos) : { x: 70, y: 930 });
const MARKS = { '-': '▼', '+': '▲', s: '◔' };
const markOf = (s) => (s.steal ? MARKS.s : s.move < 0 ? MARKS['-'] : s.move > 0 ? MARKS['+'] : null);
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const TURNS = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };

function Die({ value = 1, rolling, idle }) {
  const [x, y] = TURNS[value];
  return (
    <span className={`bkg-die${rolling ? ' rolling' : ''}${idle ? ' idle' : ''}`} data-test="bunkmanji-die" data-value={value}>
      <span className="bkg-cube" style={{ transform: `rotateX(${x}deg) rotateY(${y}deg)` }}>
        {[1, 2, 6, 5, 3, 4].map((n) => <i key={n} className={`f${n}`}>{Array.from({ length: 9 }, (_, i) => <u key={i} className={PIPS[n].includes(i) ? 'on' : ''} />)}</i>)}
      </span>
    </span>
  );
}

/** A carved corner eye. All four look where you last touched. */
function CarvedEye({ x, y, look, shut, delay }) {
  const d = Math.hypot(look.x - x, look.y - y) || 1;
  return (
    <g className="bkg-eye" transform={`translate(${x} ${y})`}>
      <path d="M-46 0Q0 -38 46 0Q0 38 -46 0Z" className="sclera" />
      {!shut && <g transform={`translate(${((look.x - x) / d) * 14} ${((look.y - y) / d) * 8})`}><circle r="15" className="iris" /><circle r="7" fill="#020202" /><circle cx="-5" cy="-5" r="3" fill="#fff" /></g>}
      <path d="M-46 0Q0 -38 46 0Q0 38 -46 0Z" className={`lid${shut ? ' shut' : ''}`} style={{ animationDelay: delay }} />
      <path d="M-58 0Q0 -58 58 0Q0 58 -58 0Z" className="rim" />
    </g>
  );
}

export default function Bunkmanji() {
  const [game, setGame] = useState(null);
  const [shown, setShown] = useState(0); // where the token is drawn
  const [rolling, setRolling] = useState(false);
  const [err, setErr] = useState('');
  const [look, setLook] = useState({ x: 500, y: 900 });
  const [finale, setFinale] = useState(false);
  const sound = useRef(null), timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const load = () => api('GET', '/bunkmanji/state').then((g) => { setGame(g); setShown(g.board.pos); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    return () => { timers.current.forEach(clearTimeout); sound.current?.ctx.close().catch(() => {}); };
  }, []);
  const audio = () => {
    if (!sound.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC(), out = ctx.createGain();
      out.gain.value = 0.5; out.connect(ctx.destination);
      sound.current = { ctx, out, drums: createDrums(ctx, out) };
    }
    sound.current.ctx.resume();
    return sound.current;
  };
  const cue = (name) => { const a = audio(); if (a) playCue(a.ctx, a.out, name); };

  const roll = async () => {
    if (rolling) return;
    setRolling(true); setErr('');
    cue('dice');
    try {
      const next = await api('POST', '/bunkmanji/roll');
      later(() => {
        setRolling(false);
        setGame((g) => ({ ...next, board: { ...next.board }, rolled: true }));
        const last = next.board.log.at(-1);
        setShown(last.landed);
        later(() => { setShown(next.board.pos); if (last.to < last.landed) cue('hurt'); else if (last.to > last.landed) cue('hooves'); }, 700);
        audio()?.drums.set(0.3 + 0.7 * (next.board.pos / BOARD_GOAL));
      }, 850);
    } catch (e) { setRolling(false); setErr(e.message); load(); }
  };
  const shout = async () => {
    try {
      const next = await api('POST', '/bunkmanji/finish');
      cue('win'); setGame(next); setFinale(true);
      refreshSession().catch(() => {});
    } catch (e) { setErr(e.message); }
  };

  const board = game?.board, won = !!game?.bunkmanji.completed, centre = board?.status === 'center';
  const last = board?.log.at(-1);
  const token = tokenAt(shown);
  const spaces = game?.spaces || SPACES.map((s) => ({ name: s.name, move: s.move || 0, steal: !!s.steal }));
  const note = !last ? (won ? '' : 'Two dice. An exact roll takes the centre.')
    : `${last.dice.join(' + ')} · ${last.name}${last.bounced ? ' · bounced off the centre' : ''}${last.to < last.landed ? ` · back ${last.landed - last.to}` : last.to > last.landed ? ` · on ${last.to - last.landed}` : ''}`;

  return (
    <main className="bkg" data-test="bunkmanji-page" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setLook({ x: ((e.clientX - r.left) / r.width) * 1000, y: ((e.clientY - r.top) / r.height) * 1000 }); }}>
      <header className="bkg-head">
        <button type="button" className="bkg-back" onClick={() => navigate('/?tab=games')}>← Card room</button>
        <h1>Bunkmanji</h1>
        <span className="bkg-count">{won ? 'SURVIVED' : board ? `${Math.min(board.pos, BOARD_GOAL)} / ${BOARD_GOAL}` : ''}</span>
      </header>
      <div className="bkg-stage">
        <div className="bkg-board">
          <svg viewBox="0 0 1000 1000" role="img" aria-label={board ? `Space ${board.pos} of ${BOARD_GOAL}` : 'The board'}>
            <defs>
              <radialGradient id="bkg-wood" cx="50%" cy="45%" r="70%"><stop offset="0" stopColor="#5a2b17" /><stop offset=".7" stopColor="#33150b" /><stop offset="1" stopColor="#180904" /></radialGradient>
              <radialGradient id="bkg-orb" cx="50%" cy="42%" r="60%"><stop offset="0" stopColor="#2f8a62" /><stop offset=".45" stopColor="#0f3b2a" /><stop offset=".82" stopColor="#071a12" /><stop offset="1" stopColor="#7a521a" /></radialGradient>
            </defs>
            <rect x="6" y="6" width="988" height="988" rx="42" fill="url(#bkg-wood)" stroke="#a8823f" strokeWidth="6" />
            <rect x="24" y="24" width="952" height="952" rx="30" fill="none" stroke="#a8823f" strokeWidth="1.5" opacity=".6" />
            {Array.from({ length: 26 }, (_, i) => <path key={i} d={`M24 ${50 + i * 36}q240 ${i % 2 ? 22 : -18} 470 0t482 ${i % 3 ? 8 : -10}`} fill="none" stroke="#000" strokeWidth="1.5" opacity=".18" />)}
            {[[86, 86, '0s'], [914, 86, '1.3s'], [914, 914, '2.9s']].map(([x, y, d]) => <CarvedEye key={x + '-' + y} x={x} y={y} delay={d} look={look} shut={won} />)}
            <path d={'M70 930 ' + Array.from({ length: 15 }, (_, i) => { const p = spaceAt(i + 1); return `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(' ') + ' L500 268'} fill="none" stroke="#a8823f" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
            {spaces.map((s, i) => {
              const p = spaceAt(i + 1), here = board?.pos === i + 1;
              return (
                <g key={i} className={`bkg-space${here ? ' here' : ''}${board && i + 1 < board.pos ? ' past' : ''}`} transform={`translate(${p.x} ${p.y})`}>
                  <title>{s.name}</title>
                  <circle r="39" /><circle r="31" className="inner" />
                  <text y="11">{markOf(s) || i + 1}</text>
                </g>
              );
            })}
            <circle cx="500" cy="500" r="272" fill="url(#bkg-orb)" stroke="#c79a46" strokeWidth="9" />
            <circle cx="500" cy="500" r="256" fill="none" stroke="#f1d79a" strokeWidth="1.5" opacity=".5" />
            <circle className="bkg-pulse" cx="500" cy="500" r="272" fill="none" stroke="#6ff2b0" strokeWidth="3" />
            <g className="bkg-token" style={{ transform: `translate(${token.x}px, ${token.y}px)` }} data-test="bunkmanji-token" data-pos={shown}>
              <ellipse cy="24" rx="26" ry="8" fill="#000" opacity=".5" />
              <path d="M-24 22Q-22 -4 -9 -10A19 19 0 1 1 9 -10Q22 -4 24 22Z" fill="#eadfca" stroke="#3a1c10" strokeWidth="3" />
              <circle cx="-7" cy="-25" r="4.5" /><circle cx="7" cy="-25" r="4.5" /><path d="M-10 -14Q0 -6 10 -14" fill="none" stroke="#3a1c10" strokeWidth="2.5" />
            </g>
          </svg>
          <div className="bkg-glass" data-test="bunkmanji-clue" aria-live="polite">
            <b>{centre || won ? 'THE CENTRE' : board?.pos ? SPACES[board.pos - 1].name : 'BUNKMANJI'}</b>
            <p key={game?.clue}>{rolling ? 'The drums are thinking…' : won ? 'The eyes are shut. Leave them that way.' : game?.clue || err}</p>
          </div>
        </div>
      </div>
      <footer className="bkg-controls">
        <div className="bkg-dice">
          <Die value={last?.dice[0] || 6} rolling={rolling} />
          <Die value={last?.dice[1] || 6} rolling={rolling} idle={!!board && (board.stolen || (!rolling && last && last.dice.length < 2))} />
        </div>
        {won ? <button type="button" className="bkg-btn" onClick={() => navigate('/?tab=games')}>Close the lid</button>
          : centre ? <button type="button" className="bkg-btn shout" data-test="bunkmanji-shout" onClick={shout}>Shout “Bunkmanji!”</button>
          : <button type="button" className="bkg-btn" data-test="bunkmanji-roll" onClick={roll} disabled={!board || rolling}>{board?.stolen ? 'Roll one die' : 'Roll'}</button>}
        <p className="bkg-note" role="status">{err || (rolling ? ' ' : note)}{board?.stolen && !rolling ? ' · a monkey has your other die' : ''}</p>
      </footer>
      {finale && (
        <div className="bkg-finale" data-test="bunkmanji-finale" role="alertdialog" aria-label="Bunkmanji! The curse is lifted">
          <h2>BUNKMANJI!</h2>
          <p>The drums stop. Every eye in the wood shuts.</p>
          <p><em>The curse is lifted.</em></p>
          <button type="button" className="bkg-btn" onClick={() => setFinale(false)}>Breathe</button>
        </div>
      )}
    </main>
  );
}
