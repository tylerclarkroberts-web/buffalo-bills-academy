// Shared UI components for the Slots Engagement bundle:
// Daily Free Spin pill, Weekly Leaderboard + Collections + Streak modal, Secret Symbol art, and discovery toast.
import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import './engagement.css';

const GLYPHS = {
  boulder: '🦬',
  bramble: '🌿',
  W: '★',
  S: '📜',
  G: '🌰',
  great_parking: '🅿️',
  creepy_roommate: '👀',
  french_toast: '🍞',
  bunk_bed: '🛏️',
  door_tie: '👔',
  golden_rat: '🐀',
  lease_waiver: '✦',
};

export function SecretBadge({ id, size = 40 }) {
  if (id === 'lease_waiver') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id="seGoldL" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff3b0" />
            <stop offset="55%" stopColor="#f0bd48" />
            <stop offset="100%" stopColor="#a86d12" />
          </linearGradient>
        </defs>
        <rect x="8" y="6" width="32" height="36" rx="4" fill="url(#seGoldL)" stroke="#4a2e04" strokeWidth="2" />
        <line x1="14" y1="16" x2="34" y2="16" stroke="#4a2e04" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="14" y1="23" x2="30" y2="23" stroke="#4a2e04" strokeWidth="2.2" strokeLinecap="round" />
        <text x="24" y="36" textAnchor="middle" fontSize="11" fontWeight="900" fill="#4a2e04">$0</text>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="seGoldR" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff4b8" />
          <stop offset="50%" stopColor="#f3c14b" />
          <stop offset="100%" stopColor="#9d640e" />
        </linearGradient>
      </defs>
      <circle cx="15" cy="16" r="6" fill="url(#seGoldR)" stroke="#4a2e04" strokeWidth="2" />
      <circle cx="33" cy="16" r="6" fill="url(#seGoldR)" stroke="#4a2e04" strokeWidth="2" />
      <ellipse cx="24" cy="27" rx="12" ry="11" fill="url(#seGoldR)" stroke="#4a2e04" strokeWidth="2" />
      <polygon points="18,12 21,6 24,11 27,6 30,12" fill="#ffe680" stroke="#4a2e04" strokeWidth="1.5" />
      <circle cx="20" cy="25" r="1.8" fill="#3a2204" />
      <circle cx="28" cy="25" r="1.8" fill="#3a2204" />
      <ellipse cx="24" cy="30" rx="2.5" ry="1.8" fill="#5e3206" />
    </svg>
  );
}

export function SecretOverlay({ secret }) {
  if (!secret) return null;
  return (
    <div className="se-secret-cell" data-test="slots-secret-cell">
      <SecretBadge id={secret.id} size={38} />
      <span className="se-secret-tag">+$25</span>
    </div>
  );
}

export function DailySpinPill({ daily, disabled, onClaim, onOpenInfo }) {
  if (!daily) return null;
  if (daily.available) {
    return (
      <button
        type="button"
        className="se-daily-btn"
        disabled={disabled}
        onClick={onClaim}
        data-test="slots-daily-btn"
        title={`Daily free spin (Day ${daily.nextStreak} · $${daily.effectiveBet} paytable, $0 cost)`}
      >
        <span className="se-daily-star">✦</span>
        <span className="se-daily-full">Free Spin · ${daily.effectiveBet}</span><span className="se-daily-short">Free ${daily.effectiveBet}</span>
      </button>
    );
  }
  if (!daily.eligible) {
    return (
      <button
        type="button"
        className="se-daily-btn claimed"
        onClick={onOpenInfo}
        data-test="slots-daily-btn"
        title={daily.reason || 'Daily free spin unavailable'}
      >
        <span>Daily Spin</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className="se-daily-btn claimed"
      onClick={onOpenInfo}
      data-test="slots-daily-btn"
      title={`Claimed today · Streak: Day ${daily.streak}`}
    >
      <span>🔥 Day {daily.streak}</span>
    </button>
  );
}

export function FindToast({ toast }) {
  if (!toast) return null;
  return (
    <div className="se-toast" role="status" data-test="slots-find-toast">
      {toast}
    </div>
  );
}

function fmtCountdown(targetMs, nowMs) {
  const diff = Math.max(0, (targetMs || 0) - nowMs);
  const d = Math.floor(diff / 86400e3);
  const h = Math.floor((diff % 86400e3) / 3600e3);
  const m = Math.floor((diff % 3600e3) / 60e3);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function EngagementModal({ initialTab = 'leaderboard', onClose, onClaimMachine = null, onTitleChange = null }) {
  const [tab, setTab] = useState(initialTab);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);

  const load = async () => {
    try {
      const res = await api('GET', '/slots/engagement');
      setData(res);
      setErr('');
    } catch (e) {
      setErr(e.message || 'Could not load slots engagement data.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const equip = async (titleId) => {
    if (savingTitle) return;
    setSavingTitle(true);
    try {
      const next = data?.collections?.equippedTitle?.id === titleId ? null : titleId;
      const res = await api('POST', '/slots/title', { titleId: next });
      await load();
      onTitleChange?.(res.equippedTitle);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSavingTitle(false);
    }
  };

  const nowMs = data?.serverNow || Date.now();
  const lb = data?.leaderboard;
  const col = data?.collections;
  const daily = data?.daily;

  return (
    <div className="se-overlay" onClick={onClose} data-test="slots-engagement-modal">
      <div className="se-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Slots Board and Collections">
        <div className="se-modal-head">
          <div className="se-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'leaderboard'} className={`se-tab ${tab === 'leaderboard' ? 'active' : ''}`} onClick={() => setTab('leaderboard')} data-test="se-tab-leaderboard">Weekly Board</button>
            <button type="button" role="tab" aria-selected={tab === 'collections'} className={`se-tab ${tab === 'collections' ? 'active' : ''}`} onClick={() => setTab('collections')} data-test="se-tab-collections">Collections{col ? ` (${col.totalCollected}/${col.totalItems})` : ''}</button>
            <button type="button" role="tab" aria-selected={tab === 'daily'} className={`se-tab ${tab === 'daily' ? 'active' : ''}`} onClick={() => setTab('daily')} data-test="se-tab-daily">Daily Streak</button>
          </div>
          <button type="button" className="se-close" onClick={onClose} aria-label="Close" data-test="se-close">×</button>
        </div>

        <div className="se-modal-body">
          {err && <div className="small muted" style={{ color: '#f39b8b', marginBottom: 8 }}>{err}</div>}
          {!data ? (
            <div className="se-lb-empty">Loading…</div>
          ) : tab === 'leaderboard' ? (
            <div data-test="se-leaderboard-panel">
              <div className="se-lb-meta">
                <span>Ranked by <strong>biggest single-spin multiplier</strong></span>
                <span>Resets Mon 12 AM MT ({fmtCountdown(lb.resetsAt, nowMs)})</span>
              </div>
              {lb.top.length === 0 ? (
                <div className="se-lb-empty">No hits on the board yet this week. Spin to claim #1!</div>
              ) : (
                <div className="se-lb-list">
                  {lb.top.map((row) => (
                    <div
                      key={row.playerId}
                      className={`se-lb-row r${row.rank} ${lb.me?.playerId === row.playerId ? 'me' : ''}`}
                      data-test="se-lb-row"
                    >
                      <span className="se-lb-rank">#{row.rank}</span>
                      <span className="se-lb-who">
                        <span className="se-lb-name">{row.name}</span>
                        {row.title && <span className="se-title-chip">{row.title.badge} {row.title.title}</span>}
                      </span>
                      <span className="se-lb-mach">{row.machineShort}</span>
                      <span className="se-lb-mult">{row.bestX}×</span>
                    </div>
                  ))}
                  {lb.me && lb.me.rank > 8 && (
                    <div className="se-lb-row me" data-test="se-lb-me">
                      <span className="se-lb-rank">#{lb.me.rank}</span>
                      <span className="se-lb-who"><span className="se-lb-name">{lb.me.name} (You)</span></span>
                      <span className="se-lb-mach">{lb.me.machineShort}</span>
                      <span className="se-lb-mult">{lb.me.bestX}×</span>
                    </div>
                  )}
                </div>
              )}
              {lb.lastWeek?.top?.[0] && (
                <div className="se-lb-last">
                  <span>Last week’s champ: <strong>{lb.lastWeek.top[0].name}</strong></span>
                  <span>{lb.lastWeek.top[0].bestX}× ({lb.lastWeek.top[0].machineShort})</span>
                </div>
              )}
            </div>
          ) : tab === 'collections' ? (
            <div className="se-col-sets" data-test="se-collections-panel">
              {col.sets.map((set) => {
                const isEquipped = col.equippedTitle?.id === set.reward.id;
                return (
                  <div key={set.id} className={`se-col-set ${set.completed ? 'done' : ''}`} data-test={`se-set-${set.id}`}>
                    <div className="se-col-head">
                      <span className="se-col-name">{set.name}</span>
                      <span className="se-col-prog">{set.collected}/{set.total}</span>
                    </div>
                    <div className="se-col-slots">
                      {set.items.map((item) => (
                        <div key={item.id} className={`se-col-slot ${item.found ? 'found' : ''}`} data-test={`se-item-${item.id}`}>
                          <span className="se-col-glyph">
                            {item.found ? (item.secret ? <SecretBadge id={item.id} size={24} /> : (GLYPHS[item.id] || '★')) : '?'}
                          </span>
                          <span>{item.found ? item.name : (item.secret ? 'Secret' : item.name)}</span>
                          {item.found && <span className="se-col-count">×{item.count}</span>}
                        </div>
                      ))}
                    </div>
                    <div className="se-col-reward">
                      <span>Reward: <strong>{set.reward.badge} {set.reward.title}</strong> (cosmetic)</span>
                      {set.completed ? (
                        <button
                          type="button"
                          className={`se-equip-btn ${isEquipped ? 'equipped' : ''}`}
                          disabled={savingTitle}
                          onClick={() => equip(set.reward.id)}
                          data-test={`se-equip-${set.reward.id}`}
                        >
                          {isEquipped ? 'Equipped' : 'Equip'}
                        </button>
                      ) : (
                        <span>Locked</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div data-test="se-daily-panel">
              <div className="se-streak-hero">
                <div>
                  <div className="se-streak-num">🔥 Day {daily.streak || 0} Streak</div>
                  <div className="se-streak-sub">
                    {!daily.eligible
                      ? daily.reason
                      : daily.available
                        ? `Today’s free spin is ready ($${daily.effectiveBet} paytable, $0 cost).`
                        : `Claimed today! Come back tomorrow for a $${daily.tomorrowBet} free spin.`}
                  </div>
                </div>
              </div>
              <div className="se-tiers">
                {daily.tiers.map((tier, idx) => {
                  const nextMin = daily.tiers[idx + 1]?.minDay ?? Infinity;
                  const active = daily.nextStreak >= tier.minDay && daily.nextStreak < nextMin;
                  return (
                    <div key={tier.minDay} className={`se-tier ${active ? 'active' : ''}`}>
                      <div className="se-tier-day">{tier.label}</div>
                      <div className="se-tier-bet">${tier.bet}</div>
                    </div>
                  );
                })}
              </div>
              <p className="se-streak-note">
                One free spin per America/Denver calendar day across all slot machines. Pays from the normal paytable at your streak’s bet level; costs $0. Missing a day resets the streak to Day 1.
              </p>
              {onClaimMachine && daily.available && (
                <div className="se-streak-actions">
                  <button type="button" className="se-daily-btn" onClick={() => onClaimMachine('tootin-weenies')} data-test="se-go-squatches">Play on Squatches →</button>
                  <button type="button" className="se-daily-btn" onClick={() => onClaimMachine('hobbit-hole')} data-test="se-go-hobbit">Play on Hobbit Hole →</button>
                  <button type="button" className="se-daily-btn" onClick={() => onClaimMachine('kyle-the-lamanite')} data-test="se-go-kyle">Play on Kyle →</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
