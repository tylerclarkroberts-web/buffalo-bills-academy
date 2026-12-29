// Private guilt overlay shown ONLY to a player who folded a hand that would have won (or split) at a real showdown.
// Fits cleanly on both 390px-wide phones and desktop without scrolling. Minimal editorial aesthetic.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card } from '../Card.jsx';
import { chips } from '../util.js';
import { reducedMotion } from '../themes/store.js';
import { showKey } from './bighand/watched.js';
import { FOLD_REGRET_OVERLAY_MS, FOLD_REGRET_SPLIT_MS } from './foldRegretTiming.js';
import './foldRegret.css';

export function FoldRegretOverlay({ regret, onWatch, onDismiss, onRevealed, progress: saved = null }) {
  const reduced = useMemo(reducedMotion, []);
  const own = useRef({ overlay: 0, scene: 0 });
  const state = saved || own.current;
  const isWin = regret?.outcome === 'win';
  const hasCutscene = isWin && !!regret?.cutscene;
  const duration = isWin ? FOLD_REGRET_OVERLAY_MS : FOLD_REGRET_SPLIT_MS;
  const [elapsed, setElapsed] = useState(() => state.overlay || 0);
  const boxRef = useRef(null);
  const doneRef = useRef(false);
  const watchRef = useRef(onWatch); watchRef.current = onWatch;
  const dismissRef = useRef(onDismiss); dismissRef.current = onDismiss;
  const revealedRef = useRef(onRevealed); revealedRef.current = onRevealed;
  const ready = elapsed >= duration;

  // Counts only while the page is on screen. A pause for the player's turn keeps the time already spent.
  useEffect(() => {
    let raf = 0, last = null, stop = false;
    const tick = (now) => {
      if (stop) return;
      const dt = last === null || document.hidden ? 0 : Math.min(200, Math.max(0, now - last));
      last = document.hidden ? null : now;
      state.overlay = Math.min(duration, (state.overlay || 0) + dt);
      const e = state.overlay;
      setElapsed((prev) => (e >= duration || Math.floor(e / 50) !== Math.floor(prev / 50) ? e : prev));
      if (e >= duration) {
        if (hasCutscene) {
          if (!doneRef.current) { doneRef.current = true; watchRef.current?.(); }
        } else revealedRef.current?.();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stop = true; cancelAnimationFrame(raf); };
  }, [duration, hasCutscene, state]);

  const locked = hasCutscene || !ready;
  const lockedRef = useRef(locked); lockedRef.current = locked;

  useEffect(() => {
    const root = document.getElementById('root'), was = root?.inert;
    if (root) root.inert = true;
    boxRef.current?.focus();
    const onKey = (e) => {
      const lock = lockedRef.current;
      if (!lock && e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!doneRef.current) { doneRef.current = true; dismissRef.current?.(); }
        return;
      }
      const act = showKey(e, false);
      if (act === 'pass') return;
      if (!lock && ['Tab', 'Enter', ' '].includes(e.key)) return;
      e.preventDefault(); e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (root) root.inert = !!was;
    };
  }, []);

  if (!regret) return null;

  const flipped = reduced || elapsed >= 220;
  const bestSet = new Set(regret.bestCards || []);
  const potStr = '$' + chips(regret.pot);
  const splitStr = '$' + chips(regret.splitEstimate || Math.floor(regret.pot / Math.max(2, regret.splitWays || 2)));

  const handleDismiss = () => {
    if (doneRef.current || hasCutscene || state.overlay < duration) return;
    doneRef.current = true;
    dismissRef.current?.();
  };

  return createPortal(
    <div
      ref={boxRef}
      tabIndex={-1}
      className={'fr-backdrop ' + (isWin ? 'fr-win' : 'fr-split')}
      role="dialog"
      aria-modal="true"
      aria-label={isWin ? 'You folded the winner. Final pot was ' + potStr + '.' : 'You folded a split pot. Final pot was ' + potStr + '.'}
      data-test="fold-regret-overlay"
      data-outcome={regret.outcome}
      data-cutscene={hasCutscene ? '1' : '0'}
      data-ready={ready ? '1' : '0'}
      onClick={(e) => { if (!isWin && e.target === e.currentTarget) handleDismiss(); }}
    >
      <div className="fr-sheet">
        <div className="fr-top">
          <span className="fr-kicker">HAND #{regret.handNumber} · PRIVATE TO YOU</span>
          <span className="fr-badge">{isWin ? 'FOLDED WINNER' : 'FOLDED SPLIT'}</span>
        </div>

        <header className="fr-head">
          <h2 className="fr-title" data-test="fr-title">
            {isWin ? 'YOU FOLDED THE WINNER' : 'YOU FOLDED A SPLIT'}
          </h2>
          <p className="fr-pot" data-test="fr-pot">
            {isWin ? (
              <>That would have been <strong>{potStr}</strong></>
            ) : (
              <>Would have split <strong>~{splitStr}</strong></>
            )}
          </p>
          <p className="fr-pot-note" data-test="fr-pot-note">
            {isWin
              ? `Actual final pot was ${potStr} · only you can see this`
              : `Actual final pot was ${potStr} (${regret.splitWays}-way split) · only you can see this`}
          </p>
        </header>

        <section className="fr-cards" aria-label="Your folded hand and the final board">
          <div className="fr-row-group">
            <span className="fr-label">Your folded cards</span>
            <div className="fr-hole" data-test="fr-hole">
              {(regret.foldedCards || []).map((c, idx) => {
                const used = bestSet.has(c);
                return (
                  <div key={c} className={`fr-flip ${flipped ? 'is-up' : ''} ${used ? 'is-best' : 'is-dim'}`} style={{ transitionDelay: `${idx * 110}ms` }}>
                    <div className="fr-flip-inner">
                      <div className="fr-flip-back"><Card back size="md" /></div>
                      <div className="fr-flip-front"><Card card={c} size="md" highlight={used} /></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="fr-row-group">
            <span className="fr-label">Final board · winning 5 highlighted</span>
            <div className="fr-board" data-test="fr-board">
              {(regret.board || []).map((c) => {
                const used = bestSet.has(c);
                return (
                  <div key={c} className={`fr-bc ${used ? 'is-best' : 'is-dim'}`}>
                    <Card card={c} size="sm" highlight={used} />
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <div className="fr-verdict" data-test="fr-verdict">
          <strong className="fr-hand-name">{regret.handName}</strong>
          {regret.why && <span className="fr-why">{regret.why}</span>}
        </div>

        <footer className="fr-actions">
          {ready && !hasCutscene ? (
            <button type="button" className="fr-btn fr-btn-primary" data-test="fr-dismiss" onClick={handleDismiss}>
              {isWin ? 'Live with it' : 'Dismiss'}
            </button>
          ) : (
            <div className="fr-timer" aria-hidden="true" data-test="fr-timer">
              <span style={{ width: Math.min(100, (elapsed / duration) * 100) + '%' }} />
            </div>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
