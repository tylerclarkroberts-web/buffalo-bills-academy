// Guntrad's Leprechaun Gold event (Dec 22-23, 2026) is over and pardoned, so the event banner and popup are retired.
// The Foreman's negative-bankroll debt banner stays active until a player clears their balance on /worksheet.
import React from 'react';
import { navigate } from '../App.jsx';
import { money } from '../util.js';
import './leprechaun.css';

/** Retired event hook kept so Shell stays compatible without fetching /leprechaun or running timers. */
export function useGold() {
  return { gold: null, left: 0 };
}

/** Which banner (if any) takes the shell's one banner row: only the Foreman's debt banner remains active. */
export function goldBanner(me, _gold, path) {
  if (me && me.bankroll < 0) return path === '/worksheet' ? null : 'debt';
  return null;
}

export function LeprechaunHost({ me, kind }) {
  if (kind !== 'debt' || !me) return null;
  return (
    <div className="evo-news-banner lg-banner lg-debt" role="status" data-test="debt-banner">
      <p><b>Foreman&rsquo;s debt: &minus;{money(-me.bankroll)}.</b> Buy-ins and bets are locked.</p>
      <button type="button" className="btn small" data-test="debt-go" onClick={() => navigate('/worksheet')}>Do the math</button>
    </div>
  );
}
