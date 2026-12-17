// GFR Party mini game banner: a different kind of turn notification. While a mini game is waiting on you, a small
// card floats at the top of the screen with the GFR Party logo, "Mini game is ready" and how many of the table are
// ready to go (in the live lobby right now, or finished their run in a play-anytime round). Tap it to open the party.
// The same mini game no longer shows as a Whose turn row (server/whoseTurn.js). Normal board turns are unchanged.
import React, { Suspense, lazy, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTurns } from './useTurns.js';
import { navigate } from '../App.jsx';
import { useModes } from '../modes/Modes.jsx';
import { displayTableName } from '../modes/family.js';
import { samePath, readyLabel } from './queue.js';
import './partyMiniBanner.css';

const Logo = lazy(() => import('../party/retro/menu.jsx').then((m) => ({ default: m.Logo })));
const HIDE_KEY = 'bba.gfrMiniBannerHidden';
const readHidden = () => { try { return JSON.parse(sessionStorage.getItem(HIDE_KEY)) || []; } catch { return []; } };
const writeHidden = (v) => { try { sessionStorage.setItem(HIDE_KEY, JSON.stringify(v)); } catch { /* private mode */ } };


export function PartyMiniBanner({ path }) {
  const { partyMinigames } = useTurns();
  const { safe: family } = useModes();
  const [hidden, setHidden] = useState(readHidden);
  const list = (partyMinigames || []).filter((m) => !samePath(m.path, path) && !hidden.includes(m.key));
  const m = list[0];
  // Sit just under the whole header (the Tourney strip included), so no header control is covered.
  useLayoutEffect(() => {
    if (!m) return undefined;
    const place = () => { const bar = document.querySelector('.topbar'); const y = bar ? bar.getBoundingClientRect().bottom : 52; document.documentElement.style.setProperty('--gfr-mini-top', `${Math.round(y + 8)}px`); };
    place();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    const bar = document.querySelector('.topbar'); if (ro && bar) ro.observe(bar);
    window.addEventListener('resize', place);
    return () => { ro?.disconnect(); window.removeEventListener('resize', place); };
  }, [m?.key, path]);
  if (!m || typeof document === 'undefined') return null;
  const table = displayTableName(m, m.name, family);
  const count = readyLabel(m);
  const more = list.length - 1;
  const hide = (e) => { e.stopPropagation(); const next = [...hidden, m.key]; setHidden(next); writeHidden(next); };
  return createPortal(
    <div className="gfr-mini" role="status" data-test="gfr-mini-banner">
      <button type="button" className="gfr-mini-go" onClick={() => navigate(m.path)} data-test="gfr-mini-go"
        aria-label={`GFR Party mini game is ready at ${table}: ${m.mg}. ${count}. Open the party.`}>
        <span className="gfr-mini-logo" aria-hidden="true"><Suspense fallback={null}><Logo small /></Suspense></span>
        <span className="gfr-mini-txt">
          <b className="gfr-mini-title">Mini game is ready</b>
          <span className="gfr-mini-sub"><span className="ell">{m.mg}</span><span className="gfr-mini-dot gfr-mini-wide" aria-hidden="true">·</span><span className="ell gfr-mini-table gfr-mini-wide">{table}</span>{more > 0 && <span className="gfr-mini-more">+{more}</span>}</span>
        </span>
        <span className="gfr-mini-count" data-test="gfr-mini-count">
          <b>{m.ready}<i>/{m.of}</i></b>
          <span>{m.mode === 'live' ? 'ready' : 'played'}</span>
        </span>
        <span className="gfr-mini-arr" aria-hidden="true">→</span>
      </button>
      <button type="button" className="gfr-mini-x" onClick={hide} aria-label="Hide this mini game notice" data-test="gfr-mini-hide">×</button>
    </div>,
    document.body,
  );
}
