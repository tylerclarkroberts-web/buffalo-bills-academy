import React from 'react';
import './campaign.css';

export default function NuisanceEncounter({ encounter, partner, send }) {
  if (!encounter) return null;
  const pct = Math.round((encounter.distractChance || 0.5) * 100);
  const canShoo = partner && partner.hp > encounter.shooCostPartnerHp;

  return (
    <div className="s13-modal-backdrop s13-encounter-backdrop" role="alertdialog" aria-modal="true" aria-label="Spotted by Nuisance Dinosaur" data-test="nuisance-encounter">
      <div className="s13-card s13-card-sm">
        <div className="s13-header">
          <div>
            <h2>! Spotted by {encounter.name}</h2>
            <div className="s13-meta">
              <span className="s13-badge s13-alert">Nuisance Patrol</span>
              <span>Guarding: {encounter.guarding}</span>
            </div>
          </div>
        </div>
        <div className="s13-body">
          <p className="s13-dialogue-text">
            A patrolling <strong>{encounter.name}</strong> caught your scent! Choose how to break loose (you’ll get 10 seconds of stealth grace afterward):
          </p>
          <div className="s13-choices">
            <button
              type="button"
              className="s13-choice"
              data-resolve="distract"
              onClick={() => send({ act: 'campaignNuisanceResolve', choice: 'distract' })}
            >
              <strong>Distract &amp; Slip Away</strong> — {pct}% clean escape chance (boosted by Sneak Gear &amp; Dino-Musk; +10 Scrip if clean)
            </button>
            <button
              type="button"
              className="s13-choice"
              data-resolve="flee"
              onClick={() => send({ act: 'campaignNuisanceResolve', choice: 'flee' })}
            >
              <strong>Quick-Flee Back</strong> — Guaranteed escape (-{encounter.fleeCostHp} HP stamina, pulls 14 m back)
            </button>
            <button
              type="button"
              className="s13-choice"
              data-resolve="shoo"
              disabled={!canShoo}
              onClick={() => send({ act: 'campaignNuisanceResolve', choice: 'shoo' })}
            >
              <strong>Shoo with {partner?.name || 'Partner'}</strong> — Clears this patrol for 20s (-{encounter.shooCostPartnerHp} partner HP{!canShoo ? ` · needs >${encounter.shooCostPartnerHp} partner HP` : ''})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
