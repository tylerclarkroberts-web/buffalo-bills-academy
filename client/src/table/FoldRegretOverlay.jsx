// Private guilt overlay shown ONLY to a player who folded a hand that would have won (or split) at a real showdown.
// Fits cleanly on both 390px-wide phones and desktop without scrolling. Minimal editorial aesthetic.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card } from '../Card.jsx';
import { chips } from '../util.js';
import { reducedMotion } from '../themes/store.js';
import './foldRegret.css';

const AUTO_CUTSCENE_MS = 4200;

export function FoldRegretOverlay({ regret, onWatch, onDismiss }) {
  const reduced = useMemo(reducedMotion, []);
  const [flipped, setFlipped] = useState(reduced);
  const [progress, setProgress] = useState(0);
  const boxRef = useRef(null);
  const doneRef = useRef(false);
  const watchRef = useRef(onWatch); watchRef.current = onWatch;
  const dismissRef = useRef(onDismiss); dismissRef.current = onDismiss;

  const isWin = regret?.outcome === 'win';
  const hasCutscene = isWin && !!regret?.cutscene;

  // Flip the folded cards face-up right after mount so the reveal hits cleanly.
  useEffect(() => {
    if (reduced) { setFlipped(true); return undefined; }
    const id = setTimeout(() => setFlipped(true), 220);
    return () => clearTimeout(id);
  }, [reduced]);

  // If this hand qualifies for the bookshelf cutscene, auto-advance after a readable beat (skippable anytime).
  useEffect(() => {
    if (!hasCutscene || reduced) return undefined;
    let raf = 0, last = null, elapsed = 0;
    const tick = (now) => {
      const dt = last === null || document.hidden ? 0 : Math.min(200, Math.max(0, now - last));
      last = document.hidden ? null : now;
      elapsed += dt;
      setProgress(Math.min(1, elapsed / AUTO_CUTSCENE_MS));
      if (elapsed >= AUTO_CUTSCENE_MS) {
        if (!doneRef.current) { doneRef.current = true; watchRef.current?.(); }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hasCutscene, reduced]);

  // Focus & Escape to dismiss.
  useEffect(() => {
    boxRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!doneRef.current) { doneRef.current = true; dismissRef.current?.(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!regret) return null;

  const bestSet = new Set(regret.bestCards || []);
  const potStr = '$' + chips(regret.pot);
  const splitStr = '$' + chips(regret.splitEstimate || Math.floor(regret.pot / Math.max(2, regret.splitWays || 2)));

  const handleDismiss = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    dismissRef.current?.();
  };

  const handleWatch = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    watchRef.current?.();
  };

  return createPortal(
    <div
      ref={boxRef}
      tabIndex={-1}
      className={`fr-backdrop ${isWin ? 'fr-win' : 'fr-split'}`}
      role="dialog"
      aria-modal="true"
      aria-label={isWin ? `You folded the winner. Final pot was ${potStr}.` : `You folded a split pot. Final pot was ${potStr}.`}
      data-test="fold-regret-overlay"
      data-outcome={regret.outcome}
      data-cutscene={hasCutscene ? '1' : '0'}
      onClick={(e) => { if (e.target === e.currentTarget) handleDismiss(); }}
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
          {hasCutscene ? (
            <>
              <div className="fr-btn-row">
                <button type="button" className="fr-btn fr-btn-primary" data-test="fr-watch" onClick={handleWatch}>
                  Watch what you did
                </button>
                <button type="button" className="fr-btn fr-btn-ghost" data-test="fr-dismiss" onClick={handleDismiss}>
                  Skip
                </button>
              </div>
              {!reduced && (
                <div className="fr-timer" aria-hidden="true">
                  <span style={{ width: `${progress * 100}%` }} />
                </div>
              )}
            </>
          ) : (
            <button type="button" className="fr-btn fr-btn-primary" data-test="fr-dismiss" onClick={handleDismiss}>
              {isWin ? 'Live with it' : 'Dismiss'}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
