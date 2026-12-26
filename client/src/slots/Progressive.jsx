// Mini / Major / Grand progressives on the client: the live pot bar, the cabinet-card pots and the pick-em bonus.
// The server decides and pays every jackpot during the spin; nothing here moves money.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { buildPicks, PICK_TILES } from './pickem.js';
import './progressive.css';

const ORDER = ['grand', 'major', 'mini'];
const LABEL = { mini: 'Mini', major: 'Major', grand: 'Grand' };
export const pot = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const THEMES = {
  squatch: { title: 'Bigfoot Bonus', names: { mini: 'Pinecone', major: 'Squatch coin', grand: 'Golden pinecone' } },
  hobbit: { title: 'Couch Cushion Bonus', names: { mini: 'Hobbit coin', major: 'Basement key', grand: 'Golden key ring' } },
};

/** Keep the meters fresh while nobody is spinning (other players feed the same pots). Paused in hidden tabs. */
export function useJackpotPoll(apply, { paused = false, every = 12000 } = {}) {
  const ref = useRef({ apply, paused }); ref.current = { apply, paused };
  useEffect(() => {
    let on = true;
    const run = async () => {
      if (document.visibilityState !== 'visible' || ref.current.paused) return;
      try { const r = await api('GET', '/slots/jackpots'); if (on && !ref.current.paused) ref.current.apply(r); } catch { /* next tick */ }
    };
    run();
    const i = setInterval(run, every);
    return () => { on = false; clearInterval(i); };
  }, [every]);
}

/** A money readout that rolls to its new value. */
function Ticker({ value }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current; if (a === value) return undefined;
    if (value < a || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = value; setShown(value); return undefined; }
    let raf; const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 700);
      from.current = k === 1 ? value : Math.round((a + (value - a) * k) * 100) / 100; setShown(from.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{pot(shown)}</>;
}

export function PotBar({ theme, jp, hot }) {
  if (!jp) return null;
  const last = jp.lastWin;
  return (
    <div className={`pg-bar pg-${theme}`} data-test="pg-bar" aria-label="Progressive jackpots">
      <div className="pg-pots">
        {ORDER.map((t) => (
          <div key={t} className={`pg-pot t-${t} ${hot === t ? 'hot' : ''}`} data-test={`pg-pot-${t}`}>
            <span className="pg-k">{LABEL[t]}</span>
            <b className="pg-v num"><Ticker value={jp[t]} /></b>
          </div>
        ))}
      </div>
      <p className="pg-last" data-test="pg-last">{last ? <>Last hit: <b>{last.playerName}</b> · {LABEL[last.tier]} <span className="num">{pot(last.amount)}</span></> : 'Progressive · every spin feeds the pots'}</p>
    </div>
  );
}

/** The three pots on a cabinet card in the Slots Parlor. */
export function CabinetPots({ jp }) {
  if (!jp) return null;
  return (
    <span className="pg-cab" data-test="pg-cab">
      {ORDER.map((t) => <span key={t} className={`pg-cab-pot t-${t}`}><i>{LABEL[t]}</i><b className="num"><Ticker value={jp[t]} /></b></span>)}
    </span>
  );
}

function Emblem({ theme, tier }) {
  const metal = { mini: ['#f0c9a0', '#b9713a', '#5a2f12'], major: ['#f4f7fb', '#a9b6c6', '#3c4756'], grand: ['#fff3b0', '#e8ac2c', '#6b4200'] }[tier];
  const [hi, mid, dark] = metal;
  const coin = <><circle cx="32" cy="32" r="26" fill={mid} stroke={dark} strokeWidth="3" /><circle cx="32" cy="32" r="20" fill="none" stroke={hi} strokeWidth="2" strokeDasharray="3 3" /></>;
  const cone = (
    <g stroke={dark} strokeWidth="2" strokeLinejoin="round">
      <path d="M32 6v8" fill="none" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 12c13 3 20 18 16 31-3 9-9 15-16 15s-13-6-16-15C12 30 19 15 32 12Z" fill={mid} />
      {[[32, 23], [24, 32], [40, 32], [18, 42], [32, 41], [46, 42], [25, 50], [39, 50]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x - 7} ${y - 3}q7 11 14 0`} fill={hi} />)}
    </g>
  );
  const key = (
    <g fill={mid} stroke={dark} strokeWidth="2.5" strokeLinejoin="round">
      <path d="M29 29 52 52v6h-8v-6h-6v-6h-6L24 38Z" />
      <circle cx="21" cy="21" r="15" /><circle cx="21" cy="21" r="5" fill={dark} />
    </g>
  );
  let art;
  if (theme === 'hobbit') {
    if (tier === 'mini') art = <>{coin}<text x="32" y="40" textAnchor="middle" fontSize="22" fontWeight="900" fontFamily="Anton, Impact, sans-serif" fill={dark}>HH</text></>;
    else if (tier === 'major') art = key;
    else art = <><g transform="rotate(-18 32 32) translate(-6 3) scale(.92)">{key}</g><g transform="rotate(30 32 32) translate(8 0) scale(.82)">{key}</g><circle cx="17" cy="18" r="13" fill="none" stroke={hi} strokeWidth="4" /></>;
  } else if (tier === 'major') {
    art = <>{coin}<g fill={dark}><ellipse cx="32" cy="39" rx="9" ry="11" />{[[21, 26, 3], [27, 21, 3.4], [34, 19, 3.8], [42, 22, 4.4]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g></>;
  } else {
    art = <>{cone}{tier === 'grand' && <path d="M47 6l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#fff" stroke={dark} strokeWidth="1.5" />}</>;
  }
  return <svg className="pg-emb" viewBox="0 0 64 64" aria-hidden="true">{art}</svg>;
}

/**
 * Tap tiles until three emblems match. \`win\` is what the server already paid: { tier, amount, bankroll, pots }.
 * onDone runs when the player collects.
 */
export function PickEm({ theme, win, sfx, onDone }) {
  const game = useMemo(() => buildPicks(win.tier), [win.id]);
  const [order, setOrder] = useState([]); // tile indexes in the order they were opened
  const [auto, setAuto] = useState(false);
  const done = order.length >= game.picks.length;
  const collect = useRef(null);
  const open = (i) => setOrder((o) => (o.length >= game.picks.length || o.includes(i) ? o : [...o, i]));

  useEffect(() => () => { refreshSession(); }, []); // leaving mid-bonus still shows the paid balance
  useEffect(() => { if (order.length && !done) sfx.flip(order.length); }, [order.length]);
  useEffect(() => { if (!done) return undefined; sfx.jackpot(); const t = setTimeout(() => collect.current?.focus({ preventScroll: true }), 60); return () => clearTimeout(t); }, [done]);
  useEffect(() => {
    if (!auto || done) return undefined;
    const t = setTimeout(() => {
      const left = [...Array(PICK_TILES).keys()].filter((i) => !order.includes(i));
      open(left[Math.floor(Math.random() * left.length)]);
    }, 110);
    return () => clearTimeout(t);
  }, [auto, order.length, done]);

  const found = (t) => order.filter((_, k) => game.picks[k] === t).length;
  const closed = [...Array(PICK_TILES).keys()].filter((i) => !order.includes(i));
  const names = THEMES[theme].names;

  return (
    <div className={`pg-over pg-${theme}`} role="dialog" aria-modal="true" aria-label={THEMES[theme].title} data-test="pg-pickem">
      <div className={`pg-card ${done ? `won t-${win.tier}` : ''}`}>
        <header>
          <h2>{THEMES[theme].title}</h2>
          <p>{done ? `Three ${names[win.tier].toLowerCase()}s!` : 'Match 3 to win that pot'}</p>
        </header>
        <div className="pg-race">
          {ORDER.map((t) => (
            <div key={t} className={`pg-pot t-${t} ${done && t === win.tier ? 'hot' : ''}`}>
              <span className="pg-k">{LABEL[t]}</span>
              <b className="pg-v num">{pot(win.pots[t])}</b>
              <span className="pg-dots" aria-label={`${found(t)} of 3`}>{[0, 1, 2].map((d) => <i key={d} className={d < found(t) ? 'on' : ''} />)}</span>
            </div>
          ))}
        </div>
        <div className="pg-grid">
          {[...Array(PICK_TILES).keys()].map((i) => {
            const k = order.indexOf(i);
            const tier = k >= 0 ? game.picks[k] : done ? game.rest[closed.indexOf(i)] : null;
            const cls = !tier ? '' : `open t-${tier} ${done ? (k >= 0 && tier === win.tier ? 'match' : 'dim') : ''}`;
            return (
              <button key={i} type="button" className={`pg-tile ${cls}`} onClick={() => open(i)} disabled={!!tier || done} data-test="pg-tile"
                aria-label={tier ? `${LABEL[tier]} ${names[tier]}` : `Tile ${i + 1}`}>
                {tier ? <><Emblem theme={theme} tier={tier} /><span>{LABEL[tier]}</span></> : <span className="pg-q">?</span>}
              </button>
            );
          })}
        </div>
        <footer>
          {done ? (
            <div className="pg-win" role="status" data-test="pg-win">
              <span className="pg-win-k">{LABEL[win.tier]} jackpot</span>
              <b className="num">{pot(win.amount)}</b>
              <span className="pg-win-bank">Bankroll <span className="num">{pot(win.bankroll)}</span></span>
              <button ref={collect} type="button" className="pg-btn" onClick={onDone} data-test="pg-collect">Collect</button>
            </div>
          ) : (
            <button type="button" className="pg-skip" onClick={() => setAuto(true)} disabled={auto} data-test="pg-reveal-all">Reveal all</button>
          )}
        </footer>
      </div>
    </div>
  );
}
