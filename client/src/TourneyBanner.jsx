import React from 'react';
import { Link } from './Shell.jsx';
import './tourney.css';
import { showTourneyBanner } from './tourneyBannerRule.js';

/** A slim gold strip under the top bar, right-aligned: the header row is already full on phones. */
export default function TourneyBanner({ path }) {
  if (!showTourneyBanner(path)) return null;
  return (
    <div className="tq-banner-row">
      <Link to="/tourney" className="tq-banner" data-test="tourney-banner" aria-label="Tourney: drop-in tables, buy-ins $100 to $10K">
        <span className="tq-banner-name">Tourney</span>
        <span className="tq-banner-dot" aria-hidden="true">·</span>
        <span className="tq-banner-stakes">$100–$10K tables</span>
        <span className="tq-banner-go" aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
