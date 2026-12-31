// Slots fun layer (display only): tiered win celebrations, the "Biggest hit tonight" banner and the session recap.
// Nothing here changes a spin result; it only presents what the server already settled.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import './funLayer.css';

export const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const money2 = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtX = (x) => { const v = Number(x); const n = v < 1 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10; return String(n) + '×'; };

/**
 * Which celebration a settled spin earns, keyed to the win as a multiple of the bet.
 * Under 5x (and any win smaller than the bet) gets nothing new: the machine's existing display stays as it is.
 */
export function celebrationTier(x, win, bet) {
  x = Number(x) || 0; win = Number(win) || 0; bet = Number(bet) || 0;
  if (!(win > 0) || !(bet > 0) || win < bet || x < 5) return null;
  if (x >= 25) return 'huge';
  if (x >= 10) return 'big';
  return 'nice';
}
export const TIER_MS = { nice: 1200, big: 2000, huge: 3500 };
export function tierTitle(tier, x) {
  if (tier === 'huge') return Number(x) >= 50 ? 'MEGA WIN' : 'HUGE WIN';
  if (tier === 'big') return 'BIG WIN';
  return 'NICE HIT';
}

/**
 * Show the tier celebration and resolve when it finishes or the player skips it (tap/click or the Skip button).
 * turbo shortens it (never removes it). Resolves with how it ended.
 */
export function runCelebration({ tier, setCelebration, skipRef, turbo = false, reduced = false, sound }) {
  const base = TIER_MS[tier];
  const ms = turbo ? Math.round(base * 0.55) : reduced ? Math.round(base * 0.8) : base;
  skipRef.current = false; // a skip pressed during the reels should not swallow the celebration
  try { sound?.(tier); } catch { /* audio is optional */ }
  setCelebration({ tier, startedAt: Date.now(), ms });
  return new Promise((resolve) => {
    const t0 = Date.now();
    const step = () => {
      if (skipRef.current || Date.now() - t0 >= ms) { clearInterval(iv); setCelebration(null); resolve(skipRef.current ? 'skipped' : 'done'); }
    };
    const iv = setInterval(step, 30);
  });
}

export function WinCelebration({ celebration, amount, x, theme, onSkip }) {
  const [shown, setShown] = useState(0);
  const tier = celebration?.tier;
  const countUp = tier === 'big' || tier === 'huge';
  useEffect(() => {
    if (!celebration) return undefined;
    if (!countUp) { setShown(amount); return undefined; }
    const dur = Math.max(300, celebration.ms * 0.62);
    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - k) ** 3;
      setShown(Math.round(amount * eased * 100) / 100);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [celebration, amount, countUp]);
  if (!celebration) return null;
  return (
    <div
      className={`wc wc-${tier} wc-${theme}`}
      role="status"
      aria-live="polite"
      data-test="win-celebration"
      data-tier={tier}
      onPointerDown={(e) => { e.stopPropagation(); onSkip?.(); }}
    >
      <div className="wc-card">
        {tier === 'huge' && <span className="wc-rays" aria-hidden="true" />}
        <span className="wc-rule" aria-hidden="true" />
        <b className="wc-title">{tierTitle(tier, x)}</b>
        <span className="wc-amt num">{countUp ? money2(shown) : money(amount)}</span>
        <span className="wc-x num">{fmtX(x)} your bet</span>
        <span className="wc-rule" aria-hidden="true" />
        <span className="wc-skip">Tap to skip</span>
      </div>
    </div>
  );
}

/** "Biggest hit tonight": the player's own best win multiple and amount today. Glows briefly when it is beaten. */
export function TonightBanner({ tonight, theme }) {
  const best = tonight?.best || null;
  const key = best ? `${best.t}-${best.x}-${best.amount}` : '';
  const prev = useRef(key);
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    if (key && prev.current !== key && prev.current !== undefined && tonight?.beaten) {
      setGlow(true);
      const t = setTimeout(() => setGlow(false), 1800);
      prev.current = key;
      return () => clearTimeout(t);
    }
    prev.current = key;
    return undefined;
  }, [key]);
  if (!best) return null;
  return (
    <div className={`tb tb-${theme} ${glow ? 'tb-glow' : ''}`} data-test="tonight-banner" data-x={best.x} title={`Your biggest hit tonight · ${best.game}`}>
      <span className="tb-label">Biggest hit tonight</span>
      <b className="tb-val num">{fmtX(best.x)} · {money(best.amount)}</b>
    </div>
  );
}

// ---- session recap ----
const machineOf = (path) => {
  const m = /^\/slots\/([^/?#]+)/.exec(path || '');
  if (!m) return null;
  const s = m[1].toLowerCase();
  return s === 'hobbit-hole' ? 'hobbit-hole' : s === 'kyle-the-lamanite' ? 'kyle-the-lamanite' : (s === 'tootin-weenies' || s === 'squatches') ? 'tootin-weenies' : null;
};

function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

let watching = false;
let lastPath = typeof window !== 'undefined' ? window.location.pathname : '';
let recapEl = null;

function closeRecap() {
  if (recapEl) { recapEl.remove(); recapEl = null; }
  window.removeEventListener('keydown', onRecapKey);
}
function onRecapKey(e) { if (e.key === 'Escape') closeRecap(); }

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Build the recap card with plain DOM so it survives leaving the slots routes entirely. One tap closes it. */
export function showRecap(r) {
  closeRecap();
  const net = Number(r.net) || 0;
  const signed = `${net > 0 ? '+' : net < 0 ? '−' : ''}${money2(Math.abs(net))}`;
  const el = document.createElement('div');
  el.className = 'rc-layer';
  el.setAttribute('data-test', 'slots-recap');
  el.innerHTML = `<div class="rc-card" role="dialog" aria-label="Slots session recap">
    <div class="rc-head"><span class="rc-kicker">Session recap</span><button type="button" class="rc-x" aria-label="Close recap" data-test="slots-recap-close">×</button></div>
    <dl class="rc-grid">
      <div><dt>Spins</dt><dd class="num" data-test="recap-spins">${esc(r.spins)}</dd></div>
      <div><dt>Time played</dt><dd class="num" data-test="recap-time">${esc(fmtDuration(r.durationMs))}</dd></div>
      <div><dt>Wagered</dt><dd class="num" data-test="recap-wagered">${money2(r.wagered)}</dd></div>
      <div><dt>Won</dt><dd class="num" data-test="recap-won">${money2(r.won)}</dd></div>
      <div class="rc-net"><dt>Net</dt><dd class="num ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}" data-test="recap-net">${signed}</dd></div>
      <div class="rc-best"><dt>Best hit</dt><dd class="num" data-test="recap-best">${r.best ? `${fmtX(r.best.x)} · ${money(r.best.amount)} <span class="rc-game">${esc(r.best.game)}</span>` : '—'}</dd></div>
    </dl>
    <p class="rc-foot">Play money only · tap to close</p>
  </div>`;
  el.querySelector('.rc-card').addEventListener('pointerdown', (e) => { e.stopPropagation(); closeRecap(); });
  el.addEventListener('pointerdown', () => closeRecap());
  document.body.appendChild(el);
  recapEl = el;
  window.addEventListener('keydown', onRecapKey);
}

function onNav() {
  const next = window.location.pathname;
  const from = machineOf(lastPath);
  lastPath = next;
  if (!from || machineOf(next) === from) return;
  closeRecap();
  api('POST', '/slots/recap', {}).then((res) => { if (res?.recap) showRecap(res.recap); }).catch(() => {});
}

/** Start watching navigation once (called by each slot machine page when it mounts). */
export function watchSlotsLeave() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  lastPath = window.location.pathname;
  window.addEventListener('popstate', onNav);
}
