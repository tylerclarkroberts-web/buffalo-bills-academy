import React, { useEffect, useRef, useState } from 'react';
import { money } from './util.js';
import './poker-status.css';

const SEEN_KEY = 'bba_ps_seen_win_v1';

function fmtCompact(n) {
  const v = Number(n) || 0;
  if (v >= 10000) return `$${+(v / 1000).toFixed(1)}k`.replace('.0k', 'k');
  if (v >= 1000) return `$${+(v / 1000).toFixed(1)}k`.replace('.0k', 'k');
  return money(v);
}

function playBurnChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      gain.gain.setValueAtTime(0.001, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.065 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.26);
    });
    setTimeout(() => ctx.close().catch(() => {}), 700);
  } catch { /* audio optional */ }
}

function FlameTip({ pct }) {
  const left = Math.max(4, Math.min(98, pct));
  return (
    <svg className="ps-flame-tip" style={{ left: `${left}%` }} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2C12 2 18 7.5 18 13.5C18 17.5 15.3 21 12 21C8.7 21 6 17.5 6 13.5C6 10.8 7.4 8.5 8.6 7C8.4 9 9.5 10.2 10.5 10.5C9.8 7.5 12 2 12 2Z" fill="#ff7a14" />
      <path d="M12 8C12 8 15.4 11.4 15.4 14.8C15.4 17.2 13.9 19.2 12 19.2C10.1 19.2 8.6 17.2 8.6 14.8C8.6 13 9.7 11.5 10.6 10.6C10.5 11.8 11.2 12.6 11.8 12.8C11.4 11 12 8 12 8Z" fill="#ffe66d" />
    </svg>
  );
}

function EmberSparks({ pct }) {
  const maxLeft = Math.max(12, Math.min(96, pct));
  const sparks = [0.18, 0.34, 0.5, 0.65, 0.78, 0.88, 0.96, 1.0];
  return (
    <div className="ps-embers" aria-hidden="true">
      {sparks.map((f, i) => (
        <span
          key={i}
          className="ps-ember"
          style={{
            left: `${Math.max(4, Math.round(maxLeft * f))}%`,
            animationDelay: `${(i * 0.13).toFixed(2)}s`,
            animationDuration: `${(0.85 + (i % 3) * 0.22).toFixed(2)}s`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Gambling / Poker Status Bar.
 * - variant="profile": full editorial-Vegas card on Player Profile
 * - variant="mobile": razor-sleek 1-line bar on MobileLobby (pointer: coarse only)
 * - variant="table-surge": non-blocking celebratory burning-up HUD toast at the poker table on a big hand win
 */
export function PokerStatusBar({ ps, variant = 'profile', self = true, onOpen, forceBurn = false }) {
  const [burning, setBurning] = useState(!!forceBurn);
  const [burnWin, setBurnWin] = useState(null);
  const [surgeOpen, setSurgeOpen] = useState(false);
  const prevProgress = useRef(ps?.progress ?? 0);
  const prevLevel = useRef(ps?.level ?? 1);

  useEffect(() => {
    if (!ps) return;
    const lw = ps.lastWin;
    const freshBig = lw && lw.big && (Date.now() - (lw.at || 0) < 45_000);
    const liveJump = (ps.level > prevLevel.current) || (ps.progress - prevProgress.current >= (ps.bigWinThreshold || 500));
    prevProgress.current = ps.progress;
    prevLevel.current = ps.level;

    let unseen = false;
    if (lw?.id) {
      try {
        const seen = localStorage.getItem(SEEN_KEY);
        if (seen !== lw.id) unseen = true;
      } catch { unseen = true; }
    }

    if (forceBurn || (freshBig && unseen) || liveJump) {
      setBurning(true);
      if (lw) setBurnWin(lw);
      if (variant === 'table-surge') setSurgeOpen(true);
      if (lw?.id && variant !== 'table-surge') {
        try { localStorage.setItem(SEEN_KEY, lw.id); } catch { /* ignore */ }
      }
      if (!forceBurn && self) playBurnChime();
      const dur = forceBurn ? 60_000 : 4800;
      const t = setTimeout(() => {
        if (!forceBurn) setBurning(false);
        if (variant === 'table-surge') setSurgeOpen(false);
      }, dur);
      return () => clearTimeout(t);
    }
  }, [ps?.lastWin?.id, ps?.progress, ps?.level, forceBurn, variant, self]);

  if (!ps) return null;

  const unclaimed = ps.unclaimedCount || 0;
  const pct = Math.max(0, Math.min(100, ps.pct || 0));
  const fillPct = unclaimed > 0 && pct < 8 ? 100 : pct;

  if (variant === 'table-surge') {
    if (!surgeOpen || !burnWin) return null;
    return (
      <div className="ps-surge" role="status" data-test="poker-status-surge">
        <div className="ps-surge-top">
          <div className="ps-id">
            <span className="ps-lvl-badge">LVL {ps.level}</span>
            <span className="ps-burn-tag">🔥 +{money(burnWin.amount)} POKER WIN!</span>
          </div>
          <button type="button" className="ps-surge-x" aria-label="Dismiss" onClick={() => setSurgeOpen(false)}>✕</button>
        </div>
        <div className="ps-track-wrap">
          <div className="ps-track">
            <div className="ps-fill" style={{ width: `${Math.max(6, fillPct)}%` }} />
          </div>
          <FlameTip pct={Math.max(6, fillPct)} />
          <EmberSparks pct={Math.max(6, fillPct)} />
        </div>
        <div className="ps-foot">
          <span className="ps-nums"><b>{money(ps.progress)}</b> / {money(ps.target)} to Lvl {ps.nextLevel}</span>
          {unclaimed > 0 && onOpen && (
            <button type="button" className="ps-cta claim" onClick={() => { setSurgeOpen(false); onOpen(); }}>
              Claim Level-Up Prize →
            </button>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        className={`ps-ml${unclaimed > 0 ? ' ready' : ''}${burning ? ' burning' : ''}`}
        onClick={onOpen}
        data-test="ml-poker-status-bar"
        aria-label={`Poker Status Level ${ps.level}: ${money(ps.progress)} of ${money(ps.target)}`}
      >
        <span className="ps-ml-lv">LV {ps.level}</span>
        <span className="ps-ml-k">{burning ? '🔥 Poker' : 'Poker'}</span>
        <span className="ps-ml-bar" aria-hidden="true">
          <i className="ps-ml-fill" style={{ width: `${Math.max(unclaimed > 0 ? 100 : pct, pct > 0 ? 4 : 0)}%` }} />
        </span>
        {unclaimed > 0 ? (
          <span className="ps-ml-pill">Claim ({unclaimed})</span>
        ) : (
          <span className="ps-ml-v">{fmtCompact(ps.progress)}/{fmtCompact(ps.target)}</span>
        )}
        <span className="ps-ml-c" aria-hidden="true">›</span>
      </button>
    );
  }

  // Default: Profile editorial-Vegas card
  return (
    <div
      className={`ps-card${unclaimed > 0 ? ' ready' : ''}${burning ? ' burning' : ''}`}
      data-test="profile-poker-status"
    >
      <div className="ps-head">
        <div className="ps-id">
          <span className="ps-lvl-badge">LVL {ps.level}</span>
          <span className="ps-title">{ps.title}</span>
          {burning && (burnWin?.amount || ps.lastWin?.amount) ? (
            <span className="ps-burn-tag">🔥 +{money(burnWin?.amount || ps.lastWin?.amount)}</span>
          ) : (
            <span className="ps-kicker">· Poker Status</span>
          )}
        </div>
        <span className="ps-nums">
          <b>{money(ps.progress)}</b> / {money(ps.target)}
        </span>
      </div>

      <div className="ps-track-wrap">
        <div className="ps-track" role="progressbar" aria-valuenow={ps.progress} aria-valuemin={0} aria-valuemax={ps.target} aria-label="Poker winnings toward next level">
          <div className="ps-fill" style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }} />
        </div>
        {burning && <FlameTip pct={Math.max(6, pct)} />}
        {burning && <EmberSparks pct={Math.max(6, pct)} />}
      </div>

      <div className="ps-foot">
        <span className="ps-next">
          {unclaimed > 0 ? (
            <><b>Level {ps.pendingRewards?.[0]?.level} prize ready!</b> Take {money(ps.pendingRewards?.[0]?.lumpSum)} or drop Plinko</>
          ) : (
            <>Lvl {ps.nextLevel} prize: <b>{money(ps.nextLumpSum)}</b> or Plinko up to <b>{money(ps.plinkoBoard?.[0]?.cash || ps.nextLumpSum * 3)}</b></>
          )}
        </span>
        {self && onOpen && (
          <button
            type="button"
            className={`ps-cta ${unclaimed > 0 ? 'claim' : 'ghost'}`}
            data-test="poker-status-cta"
            onClick={onOpen}
          >
            {unclaimed > 0 ? `Claim Prize (${unclaimed})` : 'Plinko Board & Odds'}
          </button>
        )}
      </div>
    </div>
  );
}
