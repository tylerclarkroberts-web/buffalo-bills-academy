import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FACTIONS,
  QUESTS,
  SCATTERED_RUNES,
  FULL_COSMIC_LEASE_TEXT,
  SNEAK_GEAR,
} from '../../../../server/valley/campaign/index.js';
import { MATERIAL_TRADE_COST, MATERIAL_TRADE_SCRIP } from '../../../../server/valley/campaign/stealthGear.js';
import { GRAPPLE_GUN } from '../../../../server/valley/grapple.js';
import { materials } from '../../../../server/valley/catalog.js';
import './campaign.css';

const isCoarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

function journalOverflows(body) {
  if (!body) return false;
  if (body.scrollHeight > body.clientHeight + 1) return true;
  const bounds = body.getBoundingClientRect();
  return [...body.children].some((child) => {
    const r = child.getBoundingClientRect();
    return r.bottom > bounds.bottom + 1 ||
      [...child.children].some((inner) => inner.getBoundingClientRect().bottom > r.bottom + 1);
  });
}

// Original layout stays when everything fits. Otherwise measure all entries once
// and divide them into stable pages that fit the available height.
function JournalPages({ bodyRef, gridClass, items, lead = null, extra = null, firstPage = null }) {
  const all = extra ? [...items, extra] : items;
  const [pages, setPages] = useState(null);
  const [page, setPage] = useState(0);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;

    if (pages) {
      const current = Math.min(page, pages.length - 1);
      const p = pages[current];
      if (p && !p.first && p.end - p.start > 1 && journalOverflows(body)) {
        const next = pages.map((entry) => ({ ...entry }));
        next[current].end--;
        const following = next[current + 1];
        if (following && !following.first && following.start === p.end) {
          following.start--;
        } else {
          next.splice(current + 1, 0, { start: p.end - 1, end: p.end });
        }
        setPages(next);
      }
      return;
    }

    const children = [...body.children];
    const previous = children.map((c) => c.style.flexShrink);
    children.forEach((c) => { c.style.flexShrink = '0'; });

    const card = body.parentElement;
    const cardStyle = getComputedStyle(card);
    const bodyStyle = getComputedStyle(body);
    const gap = parseFloat(bodyStyle.rowGap) || 0;
    const maxCard = parseFloat(cardStyle.maxHeight) || window.innerHeight * 0.88;
    let available = maxCard - (parseFloat(cardStyle.borderTopWidth) || 0) - (parseFloat(cardStyle.borderBottomWidth) || 0);
    for (const c of card.children) {
      if (c !== body) available -= c.getBoundingClientRect().height;
    }
    available -= (parseFloat(bodyStyle.paddingTop) || 0) + (parseFloat(bodyStyle.paddingBottom) || 0);

    const grid = children.find((c) => c.classList.contains(gridClass));
    const gridIndex = children.indexOf(grid);
    const leading = children.slice(0, gridIndex).filter((c) => !c.classList.contains('s13-lease-box'));
    const leadHeight = leading.reduce((sum, c) => sum + c.getBoundingClientRect().height + gap, 0);
    const heights = [...grid.children].map((c) => c.getBoundingClientRect().height);
    if (extra) heights.push(children[gridIndex + 1].getBoundingClientRect().height);

    const minWidth = gridClass === 's13-grid-3' ? 205 : 260;
    const gridGap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const cols = Math.max(1, Math.floor((grid.clientWidth + gridGap) / (minWidth + gridGap)));
    const coarse = isCoarse();
    const pagerHeight = coarse ? 30 : 31;
    const limit = available - leadHeight - pagerHeight - gap - 2;

    children.forEach((c, i) => { c.style.flexShrink = previous[i]; });

    const gridHeight = (start, end) => {
      let height = 0;
      let rows = 0;
      let col = 0;
      let rowHeight = 0;
      const flush = () => {
        if (!col) return;
        height += rowHeight + (rows ? gridGap : 0);
        rows++;
        col = 0;
        rowHeight = 0;
      };
      for (let i = start; i < end; i++) {
        if (extra && i === items.length) {
          flush();
          rowHeight = heights[i];
          col = 1;
          flush();
        } else {
          rowHeight = Math.max(rowHeight, heights[i]);
          col++;
          if (col === cols) flush();
        }
      }
      flush();
      return height;
    };

    const firstHeight = firstPage ? children.find((c) => c.classList.contains('s13-lease-box')).getBoundingClientRect().height + gap : 0;
    const extraHeight = extra ? gap + heights[items.length] : 0;
    const fullHeight = leadHeight + firstHeight + gridHeight(0, items.length) + extraHeight;
    if (!journalOverflows(body) && fullHeight <= available + 1) return;


    const result = firstPage ? [{ first: true }] : [];
    let start = 0;
    while (start < all.length) {
      let end = start + 1;
      while (end < all.length && gridHeight(start, end + 1) <= limit) end++;
      result.push({ start, end });
      start = end;
    }
    setPages(result);
  }, [bodyRef, pages, page, gridClass, extra, firstPage, items.length, all.length]);

  useEffect(() => {
    const reset = () => {
      setPages(null);
      setPage(0);
    };
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);

  const paged = !!pages;
  useLayoutEffect(() => {
    const body = bodyRef.current;
    body?.classList.toggle('s13-paged', paged);
    return () => body?.classList.remove('s13-paged');
  }, [bodyRef, paged]);

  if (!pages) {
    return (
      <>
        {lead}
        {firstPage}
        <div className={gridClass}>{items}</div>
        {extra}
      </>
    );
  }

  const current = Math.min(page, pages.length - 1);
  const p = pages[current];
  return (
    <>
      {lead}
      {p.first ? firstPage : (
        <div className={gridClass}>
          {all.slice(p.start, p.end).map((item, i) =>
            extra && p.start + i === items.length
              ? <div className="s13-page-wide" key="journal-extra">{item}</div>
              : item
          )}
        </div>
      )}
      <div className="s13-pager" data-test="journal-pager">
        <button type="button" className="s13-btn s13-btn-ghost" data-test="journal-prev" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>‹</button>
        <span aria-live="polite">{current + 1}/{pages.length}</span>
        <button type="button" className="s13-btn s13-btn-ghost" data-test="journal-next" aria-label="Next page" disabled={current === pages.length - 1} onClick={() => setPage(current + 1)}>›</button>
      </div>
    </>
  );
}

export default function CampaignJournal({ campaign, stock, send, onClose, initialTab = 'quests' }) {
  const [tab, setTab] = useState(initialTab);
  const [questFilter, setQuestFilter] = useState(() => (isCoarse() ? 'active' : 'all'));
  const bodyRef = useRef(null);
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
    grappleGun = false,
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
      <div className={'s13-card' + (tab !== 'quests' ? ' s13-pageable-card' : '')}>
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

        <div className="s13-body" ref={bodyRef}>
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
            <JournalPages key="factions" bodyRef={bodyRef} gridClass="s13-grid-2" items={FACTIONS.map((f) => {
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
            />
          )}

          {tab === 'runes' && (
            <JournalPages
              key={'runes-' + !!landlordUnlocked}
              bodyRef={bodyRef}
              gridClass="s13-grid-3"
              firstPage={landlordUnlocked ?
                <div className="s13-lease-box" data-test="grand-payoff">
                  <strong>GRAND PAYOFF UNLOCKED · LEGAL LANDLORD OF SHAFT 13</strong>
                  <div>Relic: <em>The Master Time-Punch</em> (+8 Stealth Rating, −7% dino detection, −6% alert buildup, still capped by the 52% / 58% stealth floor, lifetime free Medic at Nurse Hikari’s tent).</div>
                  <div style={{ marginTop: 6 }}>{FULL_COSMIC_LEASE_TEXT}</div>
                </div>
               : null}
              items={SCATTERED_RUNES.map((r) => {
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
            />
          )}

          {tab === 'gear' && (
            <JournalPages
              key="gear"
              bodyRef={bodyRef}
              gridClass="s13-grid-2"
              lead={<>
                <div className="s13-stealth-bar">
                <div>
                  <strong>Stealth Rating: {stealth.rating}</strong> · Detection Radius: <strong>{detectPct}%</strong> · Alert Buildup: <strong>{Math.round((stealth.alertRateMult || 1) * 100)}%</strong> · Sneak Speed: <strong>{Math.round((stealth.sneakSpeedMult || 1) * 100)}%</strong>
                  {masterTimePunch && ' · Master Time-Punch Active'}
                </div>
                <span className="s13-badge s13-stealth s13-kbd-hint">Shift / C to Sneak</span>
              </div>

              <small>Gear helps, but sneaking stays hard. Bonuses stack with diminishing returns. Detection never drops below 52%, and alert buildup never drops below 58% — even with the best kit and The Master Time-Punch.</small>
              </>}
              items={SNEAK_GEAR.map((g) => {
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
                }).flatMap((item, index) => index === 0 ? [
                  item,
                  <div key="grapple-gun" className={'s13-item' + (grappleGun ? ' s13-done' : '')} data-gear={GRAPPLE_GUN.id}>
                    <div className="s13-item-top">
                      <strong>{GRAPPLE_GUN.name}</strong>
                      <span className="s13-badge">Tool · traversal</span>
                    </div>
                    <small>{GRAPPLE_GUN.summary}</small>
                    <div className="s13-item-top">
                      <small>{GRAPPLE_GUN.origin}</small>
                      {grappleGun ? (
                        <span className="s13-badge">Owned</span>
                      ) : (
                        <button
                          type="button"
                          className="s13-btn"
                          disabled={scrip < GRAPPLE_GUN.cost}
                          onClick={() => send({ act: 'campaignBuyGear', gearId: GRAPPLE_GUN.id })}
                        >
                          Buy · {GRAPPLE_GUN.cost.toLocaleString('en-US')} Scrip
                        </button>
                      )}
                    </div>
                  </div>
                ] : [item])}
              extra={stock ?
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
               : null}
            />
          )}
        </div>
      </div>
    </div>
  );
}
