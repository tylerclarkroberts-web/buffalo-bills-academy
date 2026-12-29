import React, { useState } from 'react';
import {
  FACTIONS,
  QUESTS,
  SCATTERED_RUNES,
  FULL_COSMIC_LEASE_TEXT,
  SNEAK_GEAR,
} from '../../../../server/valley/campaign/index.js';
import { MATERIAL_TRADE_COST, MATERIAL_TRADE_SCRIP } from '../../../../server/valley/campaign/stealthGear.js';
import { materials } from '../../../../server/valley/catalog.js';
import './campaign.css';

const isCoarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

export default function CampaignJournal({ campaign, stock, send, onClose, initialTab = 'quests' }) {
  const [tab, setTab] = useState(initialTab);
  const [questFilter, setQuestFilter] = useState(() => (isCoarse() ? 'active' : 'all'));
  if (!campaign) return null;

  const {
    act,
    scrip,
    activeQuests = [],
    completedQuests = [],
    factions = {},
    discoveredCamps = ['camp-zero'],
    runes = [],
    ownedGear = [],
    equippedGear = [],
    trackedId: savedTrackedId,
    flags = {},
    landlordUnlocked,
    masterTimePunch,
    stealth = { rating: 0, detectionMult: 1, alertRateMult: 1, sneakSpeedMult: 1 },
  } = campaign;

  // Mirror the server's default compass: with nothing tracked or cleared, it follows the current main quest.
  const trackedId =
    savedTrackedId ||
    (flags.compassCleared
      ? null
      : activeQuests.find((id) => id.startsWith('mq-') && !completedQuests.includes(id)) ||
        (activeQuests.includes('sq-thirteen-runes') ? 'sq-thirteen-runes' : null));
  const detectPct = Math.round((stealth.detectionMult || 1) * 100);

  return (
    <div className="s13-modal-backdrop" role="dialog" aria-modal="true" aria-label="Shaft 13 Campaign Journal" data-test="campaign-journal">
      <div className="s13-card">
        <div className="s13-header">
          <div>
            <h2>Shaft 13 · The Permanent Problem</h2>
            <div className="s13-meta">
              <span>{act === 0 ? 'Prologue' : 'Act ' + act}</span>
              <span>·</span>
              <span>Runes {runes.length}/{SCATTERED_RUNES.length}</span>
              <span>·</span>
              <span>Stealth {stealth.rating} ({detectPct}% detect)</span>
              {landlordUnlocked && <span className="s13-badge">Legal Landlord</span>}
            </div>
          </div>
          <div className="s13-meta">
            <span className="s13-scrip" data-test="valley-scrip">{scrip} Valley Scrip</span>
            <button type="button" className="s13-close" onClick={onClose}>
              <span className="s13-kbd-hint">Esc · </span>Close
            </button>
          </div>
        </div>

        <div className="s13-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'quests'} onClick={() => setTab('quests')}>
            Quests
          </button>
          <button type="button" role="tab" aria-selected={tab === 'factions'} onClick={() => setTab('factions')}>
            8 Camps
          </button>
          <button type="button" role="tab" aria-selected={tab === 'runes'} onClick={() => setTab('runes')}>
            Runes ({runes.length}/13)
          </button>
          <button type="button" role="tab" aria-selected={tab === 'gear'} onClick={() => setTab('gear')}>
            Stealth Gear
          </button>
        </div>

        <div className="s13-body">
          {tab === 'quests' && (() => {
            const visibleQuests = QUESTS.filter((q) => {
              if (questFilter === 'active') return activeQuests.includes(q.id);
              if (questFilter === 'done') return completedQuests.includes(q.id);
              return true;
            });
            return (
              <>
                <div className="s13-filter-row">
                  <button type="button" className={'s13-pill' + (questFilter === 'all' ? ' is-on' : '')} onClick={() => setQuestFilter('all')}>
                    All ({QUESTS.length})
                  </button>
                  <button type="button" className={'s13-pill' + (questFilter === 'active' ? ' is-on' : '')} onClick={() => setQuestFilter('active')}>
                    Active ({activeQuests.length})
                  </button>
                  <button type="button" className={'s13-pill' + (questFilter === 'done' ? ' is-on' : '')} onClick={() => setQuestFilter('done')}>
                    Done ({completedQuests.length})
                  </button>
                </div>
                <div className="s13-grid-2">
                  {visibleQuests.map((q) => {
                    const done = completedQuests.includes(q.id);
                    const active = activeQuests.includes(q.id);
                    const tracking = trackedId === q.id;
                    return (
                      <div key={q.id} className={'s13-item' + (done ? ' s13-done' : !active ? ' s13-locked' : '')}>
                        <div className="s13-item-top">
                          <strong>{q.title}</strong>
                          <span className={'s13-badge' + (q.stealth ? ' s13-stealth' : '')}>
                            {done ? 'Done' : active ? (q.stealth ? 'Stealth' : 'Active') : 'Locked'}
                          </span>
                        </div>
                        <small>{q.summary}</small>
                        <div className="s13-item-top">
                          <small>Reward: +{q.rewardScrip} Scrip</small>
                          {done ? (
                            <small className="s13-done-tag">✓ Complete</small>
                          ) : active ? (
                            <button
                              type="button"
                              className={'s13-btn' + (tracking ? '' : ' s13-btn-ghost')}
                              onClick={() => send({ act: 'campaignTrack', id: tracking ? null : q.id })}
                            >
                              {tracking ? 'Tracking' : 'Track'}
                            </button>
                          ) : (
                            <small className="s13-muted-tag">Unlocks later</small>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {visibleQuests.length === 0 && (
                    <div className="s13-item">
                      <small>No quests in this view yet.</small>
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          {tab === 'factions' && (
            <div className="s13-grid-2">
              {FACTIONS.map((f) => {
                const aff = factions[f.id] || 0;
                const status = aff >= 15 ? 'Allied' : aff >= 5 ? 'Cordial' : aff <= -5 ? 'Wary' : 'Neutral';
                const visited = discoveredCamps.includes(f.id);
                return (
                  <div key={f.id} className={'s13-item' + (visited ? ' s13-done' : '')}>
                    <div className="s13-item-top">
                      <strong>{f.name}</strong>
                      <span className="s13-badge">{f.era}</span>
                    </div>
                    <small>{f.leader} · {f.regionName}</small>
                    <small>{f.blurb}</small>
                    <div className="s13-item-top">
                      <small>Affinity: <strong>{aff >= 0 ? '+' + aff : aff}</strong> ({status})</small>
                      <small className={visited ? 's13-done-tag' : 's13-muted-tag'}>{visited ? '✓ Visited' : 'Undiscovered'}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'runes' && (
            <>
              {landlordUnlocked && (
                <div className="s13-lease-box" data-test="grand-payoff">
                  <strong>GRAND PAYOFF UNLOCKED · LEGAL LANDLORD OF SHAFT 13</strong>
                  <div>Relic: <em>The Master Time-Punch</em> (+8 Stealth Rating, −7% dino detection, −6% alert buildup, still capped by the 52% / 58% stealth floor, lifetime free Medic at Nurse Hikari’s tent).</div>
                  <div style={{ marginTop: 6 }}>{FULL_COSMIC_LEASE_TEXT}</div>
                </div>
              )}
              <div className="s13-grid-3">
                {SCATTERED_RUNES.map((r) => {
                  const found = runes.includes(r.id);
                  const tracking = trackedId === r.id;
                  return (
                    <div key={r.id} className={'s13-item' + (found ? ' s13-done' : '')}>
                      <div className="s13-item-top">
                        <strong>{r.numeral}. {r.name}</strong>
                        <span className="s13-badge">{found ? 'Found' : r.regionName}</span>
                      </div>
                      <small>{found ? '"' + r.fragment + '"' : r.hint}</small>
                      {!found && (
                        <div className="s13-item-top">
                          <small>{r.guardedBy}</small>
                          <button
                            type="button"
                            className={'s13-btn' + (tracking ? '' : ' s13-btn-ghost')}
                            onClick={() => send({ act: 'campaignTrack', id: tracking ? null : r.id })}
                          >
                            {tracking ? 'Tracked' : 'Track'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'gear' && (
            <>
              <div className="s13-stealth-bar">
                <div>
                  <strong>Stealth Rating: {stealth.rating}</strong> · Detection Radius: <strong>{detectPct}%</strong> · Alert Buildup: <strong>{Math.round((stealth.alertRateMult || 1) * 100)}%</strong> · Sneak Speed: <strong>{Math.round((stealth.sneakSpeedMult || 1) * 100)}%</strong>
                  {masterTimePunch && ' · Master Time-Punch Active'}
                </div>
                <span className="s13-badge s13-stealth s13-kbd-hint">Shift / C to Sneak</span>
              </div>

              <small>Gear helps, but sneaking stays hard. Bonuses stack with diminishing returns. Detection never drops below 52%, and alert buildup never drops below 58% — even with the best kit and The Master Time-Punch.</small>
              <div className="s13-grid-2">
                {SNEAK_GEAR.map((g) => {
                  const owned = ownedGear.includes(g.id);
                  const equipped = equippedGear.includes(g.id);
                  return (
                    <div key={g.id} className={'s13-item' + (equipped ? ' s13-done' : '')} data-gear={g.id}>
                      <div className="s13-item-top">
                        <strong>{g.name}</strong>
                        <span className="s13-badge">Tier {g.tier} · {g.slot}</span>
                      </div>
                      <small>{g.summary}</small>
                      <div className="s13-item-top">
                        <small>−{Math.round(g.detectionCut * 100)}% detect · −{Math.round(g.alertCut * 100)}% alert · {g.origin}</small>
                        {owned ? (
                          <button
                            type="button"
                            className={'s13-btn' + (equipped ? '' : ' s13-btn-ghost')}
                            onClick={() => send({ act: 'campaignToggleGear', gearId: g.id })}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="s13-btn"
                            disabled={scrip < g.cost}
                            onClick={() => send({ act: 'campaignBuyGear', gearId: g.id })}
                          >
                            Buy · {g.cost.toLocaleString('en-US')} Scrip
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {stock && (
                <div className="s13-item">
                  <div className="s13-item-top">
                    <strong>Valley Quartermaster Exchange (Camp Stock → Valley Scrip)</strong>
                    <small>Zero poker bankroll used · {MATERIAL_TRADE_COST} material = +{MATERIAL_TRADE_SCRIP} Scrip</small>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    {materials.map((mat) => (
                      <button
                        key={mat}
                        type="button"
                        className="s13-btn s13-btn-ghost"
                        disabled={(stock[mat] || 0) < MATERIAL_TRADE_COST}
                        onClick={() => send({ act: 'campaignTradeMaterial', material: mat })}
                      >
                        Trade {MATERIAL_TRADE_COST} {mat} ({stock[mat] || 0}) → +{MATERIAL_TRADE_SCRIP} Scrip
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
