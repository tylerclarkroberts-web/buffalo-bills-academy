import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import { navigate } from './App.jsx';
import './promptness-progress.css';

const FALLBACK = [
  { day: 1, label: 'Day 1', reward: '$10' },
  { day: 2, label: 'Day 2', reward: '$20' },
  { day: 3, label: 'Day 3', reward: '$40' },
  { day: 4, label: 'Day 4', reward: '$69' },
  { day: 5, label: 'Day 5+', reward: 'Wheel Spin' },
];

/** Sleek 5-day milestone track toward Day 5+ Promptness Wheel spins, with today's plain-language status. */
export function PromptnessProgress({ pr, onOpen, compact = false, className = '', todayText, notice = null, hideSpinsPill = false }) {
  if (!pr) return null;
  const pg = pr.progress || null;
  const steps = pg?.milestones || FALLBACK.map((m) => ({ ...m, done: (pr.streak || 0) >= m.day, next: (pr.streak || 0) + 1 === m.day }));
  const pct = pg ? pg.pct : Math.round((Math.min(pr.streak || 0, 5) / 5) * 100);
  const label = pg?.label || ((pr.streak || 0) >= 5 ? 'Wheel Spins Unlocked · ' + pr.streak + 'd streak' : (pr.streak || 0) + ' of 5 days to Wheel Spins');
  const today = todayText ?? pg?.today?.text ?? '';
  const tone = pg?.today?.tone || 'short';
  const spins = pr.unclaimedSpins || 0;
  const Tag = onOpen ? 'button' : 'div';
  return (
    <Tag
      type={onOpen ? 'button' : undefined}
      className={'pp-bar tone-' + tone + (compact ? ' compact' : '') + (pg?.unlocked ? ' unlocked' : '') + (notice ? ' has-notice' : '') + (className ? ' ' + className : '')}
      data-test="promptness-progress"
      onClick={onOpen || undefined}
      aria-label={'Promptness progress: ' + label + (notice ? '. ' + notice.title : '') + (today ? '. ' + today : '')}
    >
      <div className="pp-top">
        <span className="pp-kicker">Promptness</span>
        <b className="pp-label">{label}</b>
        {notice && (
          <span className={'pp-notice-pill kind-' + notice.kind} data-test="promptness-notice" title={notice.title}>
            {notice.kind === 'wheel' ? '🎡 Spin unlocked!' : `💰 +$${notice.amount} Day ${notice.streak} bonus`}
          </span>
        )}
        {!hideSpinsPill && spins > 0 && <span className="pp-spins">{spins} spin{spins === 1 ? '' : 's'} ready</span>}
      </div>
      <div className="pp-track" role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={pg?.days ?? Math.min(pr.streak || 0, 5)}>
        <div className="pp-fill" style={{ width: pct + '%' }} />
        {steps.map((m, i) => (
          <div key={m.day} className={'pp-node' + (m.done ? ' done' : '') + (m.next ? ' next' : '') + (m.day === 5 ? ' wheel' : '')} style={{ left: ((i + 0.5) / steps.length) * 100 + '%' }}>
            <i />
          </div>
        ))}
      </div>
      <div className="pp-steps" aria-hidden="true">
        {steps.map((m) => (
          <div key={m.day} className={'pp-step' + (m.done ? ' done' : '') + (m.next ? ' next' : '') + (m.day === 5 ? ' wheel' : '')}>
            <span className="pp-day">{m.label}</span>
            <b className="pp-reward num">{m.day === 5 ? 'Wheel' : m.reward}</b>
          </div>
        ))}
      </div>
      {today && <p className="pp-today">{today}</p>}
    </Tag>
  );
}

/** Single consolidated lobby Promptness bar: folds settlement notices and missed-turn status into the progress strip. */
export function LobbyPromptness({ me, onOpenWheel, onStatusChange }) {
  const [st, setSt] = useState(me?.promptness || null);
  useEffect(() => { setSt(me?.promptness || null); }, [me?.promptness]);
  useEffect(() => {
    if (!me?.id) return undefined;
    let alive = true;
    const load = () => api('GET', '/promptness').then((s) => { if (alive) setSt(s); }).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [me?.id]);
  if (!me || !st) return null;
  const n = st.notice;
  const spins = st.unclaimedSpins || 0;
  const dismiss = async () => {
    try { const s = await api('POST', '/promptness/notice/dismiss', { id: n.id }); setSt(s); onStatusChange?.(s); } catch { setSt({ ...st, notice: null }); }
  };
  return (
    <div className={'lb-prompt-row' + (n ? ' has-notice' : '')}>
      <PromptnessProgress pr={st} notice={n} hideSpinsPill={spins > 0} onOpen={onOpenWheel} />
      {spins > 0 && (
        <button type="button" className="pw-cta-btn" data-test="lobby-spin-wheel" onClick={onOpenWheel}>
          Spin Promptness Wheel ({spins})
        </button>
      )}
      {n && (
        <button type="button" className="btn afk-x pp-notice-x" data-test="promptness-notice-dismiss" onClick={dismiss} aria-label="Dismiss promptness bonus notice">✕</button>
      )}
    </div>
  );
}

/** Lobby banners: missed-a-turn-today notice and the dismissible settlement celebration. */
export function PromptnessBanners({ me, onOpenWheel, onStatusChange }) {
  const [st, setSt] = useState(me?.promptness || null);
  const [warnHidden, setWarnHidden] = useState('');
  useEffect(() => { setSt(me?.promptness || null); }, [me?.promptness]);
  useEffect(() => {
    if (!me) return undefined;
    let alive = true;
    const load = () => api('GET', '/promptness').then((s) => { if (alive) setSt(s); }).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [me?.id]);
  if (!me || !st) return null;
  const w = st.warning;
  const n = st.notice;
  const dismiss = async () => {
    try { const s = await api('POST', '/promptness/notice/dismiss', { id: n.id }); setSt(s); onStatusChange?.(s); } catch { setSt({ ...st, notice: null }); }
  };
  return (
    <>
      {w && warnHidden !== w.key && (
        <div className="host-banner pp-warn" role="alert" data-test="promptness-warning">
          <div className="hb-text pp-warn-text">
            <b>{w.headline}</b>
            <span>{w.detail}</span>
          </div>
          {w.table && <button type="button" className="btn hb-share" data-test="promptness-warning-go" onClick={() => navigate(w.table.path)}>Go to {w.table.name}</button>}
          <button type="button" className="btn afk-x" onClick={() => setWarnHidden(w.key)} aria-label="Dismiss">✕</button>
        </div>
      )}
      {n && (
        <div className={'host-banner pp-notice kind-' + n.kind} role="status" data-test="promptness-notice">
          <button type="button" className="hb-text pp-warn-text" onClick={onOpenWheel}>
            <b>{n.title}</b>
            <span>{n.body}</span>
          </button>
          {n.kind === 'wheel' && st.unclaimedSpins > 0 && <button type="button" className="btn hb-share" onClick={onOpenWheel}>Spin now</button>}
          <button type="button" className="btn afk-x" onClick={dismiss} aria-label="Dismiss">✕</button>
        </div>
      )}
    </>
  );
}
