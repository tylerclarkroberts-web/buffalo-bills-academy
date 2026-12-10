// Party mode: a local, pass-the-device board game (Mario Party style) stub for Connor to build on.
// Hidden behind the same allowlist as THE GFR Party (/party): the server 404s /party-mode for everyone else.
// Client-only: the game lives in React state. No API calls, no saved player data, no money. The coins on the board
// are in-game points for this one game. Placeholder tokens only: no art.
import React, { useEffect, useState } from 'react';
import { navigate } from '../App.jsx';
import {
  CHARACTERS, SPACE_KINDS, MIN_PLAYERS, MAX_PLAYERS, ROUND_CHOICES, GOLDEN_PRICE,
  createGame, roll, endTurn, finishMinigame, currentPlayer, standings,
} from './rules.js';
import './partymode.css';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function Die({ value }) {
  const on = new Set(value ? PIPS[value] : []);
  return (
    <span className={`pm-die${value ? '' : ' empty'}`} role="img" aria-label={value ? `Rolled ${value}` : 'Not rolled yet'} data-test="pm-die" data-value={value || ''}>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={on.has(i) ? 'on' : ''} />)}
    </span>
  );
}

// ---------------------------------------------------------------- setup: how many seats, who plays whom, how long
function Setup({ onStart }) {
  const [count, setCount] = useState(2);
  const [picks, setPicks] = useState(['guntrad', 'the-foreman', 'ratjar', 'nosferstu']);
  const [rounds, setRounds] = useState(5);
  const pick = (seat, id) => setPicks((p) => p.map((x, i) => (i === seat ? id : x)));
  return (
    <section className="pm-setup" data-test="pm-setup">
      <p className="pm-kicker">Local party board · stub</p>
      <h1 className="pm-title">Party mode</h1>
      <p className="pm-sub">Pass the device around. Roll, walk the board, grab Golden Bugs. Mini games between rounds are coming.</p>

      <div className="pm-row">
        <span className="pm-label" id="pm-count">Players</span>
        <div className="pm-seg" role="group" aria-labelledby="pm-count">
          {[2, 3, 4].map((n) => <button key={n} type="button" className={n === count ? 'on' : ''} aria-pressed={n === count} onClick={() => setCount(n)} data-test={`pm-count-${n}`}>{n}</button>)}
        </div>
      </div>

      <ol className="pm-seats">
        {Array.from({ length: count }, (_, seat) => (
          <li key={seat} className="pm-seat">
            <span className="pm-seat-no" style={{ background: CHARACTERS.find((c) => c.id === picks[seat])?.color }}>P{seat + 1}</span>
            <div className="pm-chars" role="group" aria-label={`Player ${seat + 1} character`}>
              {CHARACTERS.map((c) => (
                <button key={c.id} type="button" className={`pm-char${picks[seat] === c.id ? ' on' : ''}`} aria-pressed={picks[seat] === c.id} onClick={() => pick(seat, c.id)}>
                  <i style={{ background: c.color }} aria-hidden="true" />{c.name}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ol>

      <div className="pm-row">
        <span className="pm-label" id="pm-rounds">Rounds</span>
        <div className="pm-seg" role="group" aria-labelledby="pm-rounds">
          {ROUND_CHOICES.map((n) => <button key={n} type="button" className={n === rounds ? 'on' : ''} aria-pressed={n === rounds} onClick={() => setRounds(n)}>{n}</button>)}
        </div>
      </div>

      <button type="button" className="pm-cta" data-test="pm-start" onClick={() => onStart(createGame({ seats: picks.slice(0, count).map((character) => ({ character })), rounds }))}>Start</button>
      <p className="pm-fine">{MIN_PLAYERS}–{MAX_PLAYERS} players on one screen. Coins here are board points for this game only; nothing touches your account.</p>
    </section>
  );
}

// ---------------------------------------------------------------- the board (SVG, placeholder shapes)
const TOKEN_OFFSETS = [[-11, -11], [11, -11], [-11, 11], [11, 11]];
function Board({ g }) {
  const spaces = g.board;
  return (
    <svg className="pm-board" viewBox="0 0 1000 640" role="img" aria-label="The party board">
      <ellipse cx="500" cy="320" rx="400" ry="230" className="pm-track" />
      <text x="500" y="305" className="pm-board-title">PARTY MODE</text>
      <text x="500" y="345" className="pm-board-sub">placeholder board</text>
      {spaces.map((s) => {
        const golden = s.id === g.goldenAt;
        const k = golden ? SPACE_KINDS.golden : SPACE_KINDS[s.kind];
        return (
          <g key={s.id} data-test="pm-space" data-kind={golden ? 'golden' : s.kind}>
            <circle cx={s.x} cy={s.y} r={golden ? 30 : 24} fill={k.color} stroke="#1a1410" strokeWidth="3" />
            <text x={s.x} y={s.y + 8} className="pm-space-label">{k.short}</text>
          </g>
        );
      })}
      {g.players.map((p) => {
        const s = spaces[p.pos];
        const [dx, dy] = TOKEN_OFFSETS[p.seat % 4];
        const active = g.phase !== 'over' && g.phase !== 'minigame' && p.seat === g.turn;
        return (
          <g key={p.seat} transform={`translate(${s.x + dx} ${s.y + dy})`} data-test="pm-token" data-seat={p.seat} data-pos={p.pos}>
            {active && <circle r="21" className="pm-token-ring" />}
            <circle r="15" fill={p.color} stroke="#1a1410" strokeWidth="3" />
            <text y="5" className="pm-token-label">{p.seat + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Scores({ g }) {
  return (
    <ol className="pm-scores" data-test="pm-scores">
      {g.players.map((p) => {
        const active = (g.phase === 'roll' || g.phase === 'moved') && p.seat === g.turn;
        return (
          <li key={p.seat} className={active ? 'active' : ''} aria-current={active ? 'true' : undefined}>
            <span className="pm-chip" style={{ background: p.color }}>{p.seat + 1}</span>
            <span className="pm-score-name">{p.name}</span>
            <span className="pm-score-num" title="Golden Bugs">★ {p.golden}</span>
            <span className="pm-score-num" title="Coins">◉ {p.coins}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Legend() {
  return (
    <ul className="pm-legend" aria-label="Spaces">
      {['coin', 'bad', 'event', 'item', 'golden'].map((k) => <li key={k}><i style={{ background: SPACE_KINDS[k].color }}>{SPACE_KINDS[k].short}</i>{SPACE_KINDS[k].label}</li>)}
    </ul>
  );
}

function Controls({ g, setG }) {
  const p = currentPlayer(g);
  if (g.phase === 'roll') {
    return (
      <div className="pm-controls">
        <Die value={null} />
        <button type="button" className="pm-cta" data-test="pm-roll" onClick={() => setG(roll(g))}>P{p.seat + 1} {p.name}: roll</button>
      </div>
    );
  }
  if (g.phase === 'moved') {
    const last = g.turn === g.players.length - 1;
    const label = !last ? 'Next player' : g.round >= g.rounds ? 'See the winner' : 'Mini game';
    return (
      <div className="pm-controls">
        <Die value={g.lastRoll?.die} />
        <button type="button" className="pm-cta" data-test="pm-next" onClick={() => setG(endTurn(g))}>{label}</button>
      </div>
    );
  }
  return null;
}

function MinigameSlot({ g, setG }) {
  if (g.phase !== 'minigame') return null;
  return (
    <div className="pm-overlay" role="dialog" aria-modal="true" aria-labelledby="pm-mg-title" data-test="pm-minigame">
      <div className="pm-card">
        <p className="pm-kicker">After round {g.round}</p>
        <h2 id="pm-mg-title">Mini game slot</h2>
        <p>Every round ends with a mini game for everyone. Nothing is wired up yet. Next up: a quick Throwdown and a mine dash.</p>
        <button type="button" className="pm-cta" data-test="pm-mg-skip" onClick={() => setG(finishMinigame(g))}>Skip to round {g.round + 1}</button>
      </div>
    </div>
  );
}

function Results({ g, onAgain }) {
  if (g.phase !== 'over') return null;
  const table = standings(g);
  const winners = table.filter((p) => p.rank === 1);
  return (
    <div className="pm-overlay" role="dialog" aria-modal="true" aria-labelledby="pm-res-title" data-test="pm-results">
      <div className="pm-card">
        <p className="pm-kicker">{g.rounds} rounds done</p>
        <h2 id="pm-res-title">{winners.length > 1 ? 'Tie!' : `${winners[0].name} wins`}</h2>
        <ol className="pm-final">
          {table.map((p) => <li key={p.seat}><b>{p.rank}.</b> <span className="pm-chip" style={{ background: p.color }}>{p.seat + 1}</span> {p.name} <span>★ {p.golden}</span> <span>◉ {p.coins}</span></li>)}
        </ol>
        <button type="button" className="pm-cta" onClick={onAgain}>Play again</button>
      </div>
    </div>
  );
}

export default function PartyModePage() {
  const [g, setG] = useState(null);
  // Same full-screen trick as Throwdown (html.tt-on): hide the site top bar while the stub is open.
  useEffect(() => { const el = document.documentElement; el.classList.add('pm-on'); return () => el.classList.remove('pm-on'); }, []);
  const last = g?.log[g.log.length - 1];
  return (
    <div className="pm-root" data-test="pm-root" data-phase={g?.phase || 'setup'} data-turn={g ? g.turn : ''} data-round={g ? g.round : ''}>
      <button type="button" className="pm-back" onClick={() => (g ? setG(null) : navigate('/'))}>{g ? '‹ Setup' : '‹ Lobby'}</button>
      {!g ? <Setup onStart={setG} /> : (
        <div className="pm-game">
          <header className="pm-hud">
            <span className="pm-round" data-test="pm-round">Round {g.round} / {g.rounds}</span>
            <Scores g={g} />
          </header>
          <Board g={g} />
          <footer className="pm-dock">
            <p className="pm-msg" aria-live="polite" data-test="pm-msg">{last}</p>
            <Controls g={g} setG={setG} />
            <Legend />
            <p className="pm-fine">Golden Bug: ★ costs {GOLDEN_PRICE} coins, and you must stop on it. Coins are in-game only.</p>
          </footer>
          <MinigameSlot g={g} setG={setG} />
          <Results g={g} onAgain={() => setG(null)} />
        </div>
      )}
    </div>
  );
}
