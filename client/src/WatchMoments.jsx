// The Roly Polyex moments everyone gets once (server/pokerBoard.js keeps them until you have seen them):
//   gain: full-screen reveal for the new holder, with Calhoun tipping his hat
//   loss: a notice for the player it was taken from
//   news: a one-line announcement for everyone else
import React, { useEffect, useState } from 'react';
import { api, refreshSession } from './api.js';
import { navigate } from './App.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { useWatchSequence, crispStyle } from './table/Calhoun.jsx';
import { watchLine } from './table/calhounPose.js';
import { money } from './util.js';
import './rolypolyex.css';

/** "momentId:newsId" for a /me watch block; the same formula as PokerBoard#signal on the server. */
export const watchSignal = (w) => `${w?.moment?.id || 0}:${w?.news?.id || 0}`;

const SPARKS = Array.from({ length: 16 }, (_, i) => ({ x: (i * 53) % 100, y: (i * 37) % 70 + 4, d: (i % 5) * 0.45, s: 3 + (i % 3) * 2 }));

function Reveal({ m, onDone }) {
  const noSmoke = !!m.noSmoke;
  // Calhoun rises into view about 1.6 s in (see .rpx-cal); his hat tip starts when you can see him.
  const [seen, setSeen] = useState(false);
  useEffect(() => { const id = setTimeout(() => setSeen(true), 1700); return () => clearTimeout(id); }, [m.id]);
  const { pose, say } = useWatchSequence(seen ? m.id : 0, noSmoke);
  const frame = pose || (say ? 'sit-hat-tip' : 'sit');
  const calhoun = crispStyle('sit', 190);
  return (
    <div className="rpx-reveal" role="dialog" aria-modal="true" aria-label="You took the Roly Polyex" data-test="rpx-reveal">
      <div className="rpx-rays" aria-hidden="true" />
      <div className="rpx-sparks" aria-hidden="true">{SPARKS.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />)}</div>
      <p className="rpx-kicker">New holder · Hold’em</p>
      <h2 className="rpx-title display">The Roly<br />Polyex</h2>
      <div className="rpx-hero"><RolyPolyex size={196} /></div>
      <p className="rpx-sub" data-test="rpx-sub">You lead the poker board: <b>{money(m.toNet, { sign: true })}</b> won, {m.toHands} hands. {m.from ? <>Taken from <b>{m.from}</b>.</> : 'Nobody wore it before you.'}</p>
      <div className="rpx-cal">
        <img className="rpx-cal-img" src={`/calhoun/${frame}.png`} alt="" draggable="false" style={calhoun} data-test="rpx-calhoun" data-pose={frame} />
        <div className="rpx-cal-r">
          <span className={`rpx-bubble ${say ? 'on' : ''}`} data-test="rpx-say" aria-live="polite">{say || watchLine(noSmoke)}</span>
          <button type="button" className="btn primary big rpx-go" onClick={onDone} data-test="rpx-wear">Put it on</button>
        </div>
      </div>
    </div>
  );
}

function Loss({ m, onDone }) {
  return (
    <div className="rpx-scrim" role="dialog" aria-modal="true" aria-label="You lost the Roly Polyex" data-test="rpx-loss">
      <div className="rpx-card">
        <div className="rpx-slip"><RolyPolyex size={104} strap={false} glint={false} /></div>
        <p className="rpx-kicker">Roly Polyex</p>
        <h2 className="display">{m.vacant ? 'The watch is unclaimed' : <>{m.to} took it</>}</h2>
        <p className="rpx-card-t" data-test="rpx-loss-text">{m.vacant
          ? <>You fell to {money(m.fromNet ?? 0, { sign: true })} at Hold’em, and nobody else is up on real money. It sits in the case until someone is.</>
          : <>{m.to} is up <b>{money(m.toNet, { sign: true })}</b> at Hold’em{m.fromNet != null ? <> against your {money(m.fromNet, { sign: true })}</> : null}. Win more than they have to get it back.</>}</p>
        <div className="rpx-card-b">
          <button type="button" className="btn small" onClick={() => { onDone(); navigate('/leaderboard/poker'); }} data-test="rpx-loss-board">Poker leaderboard</button>
          <button type="button" className="btn small primary" onClick={onDone} data-test="rpx-loss-ok">Fine</button>
        </div>
      </div>
    </div>
  );
}

function News({ n, onDone }) {
  useEffect(() => { const id = setTimeout(onDone, 9000); return () => clearTimeout(id); }, [n.id]);
  return (
    <div className="rpx-news" role="status" data-test="rpx-news">
      <RolyPolyex size={26} strap={false} glint={false} mini />
      <span>{n.vacant ? <>Nobody wears the Roly Polyex now.</> : <><b>{n.to}</b> took the Roly Polyex{n.from ? <> from <b>{n.from}</b></> : null}.</>}</span>
      <button type="button" className="linkish" onClick={() => { onDone(); navigate('/leaderboard/poker'); }} data-test="rpx-news-see">See</button>
      <button type="button" className="rpx-x" aria-label="Dismiss" onClick={onDone}>×</button>
    </div>
  );
}

export function WatchMoments({ me, work = false }) {
  const [gone, setGone] = useState(0); // the last event id this tab has already dismissed
  const w = me?.watch;
  useEffect(() => {
    const on = () => refreshSession();
    window.addEventListener('bba-watch', on);
    return () => window.removeEventListener('bba-watch', on);
  }, []);
  if (!w || work) return null;
  const done = (id) => () => { setGone(id); api('POST', '/poker/watch/ack', { id }).then(() => refreshSession()).catch(() => {}); };
  const m = w.moment && w.moment.id !== gone ? w.moment : null;
  if (m) return m.kind === 'gain' ? <Reveal m={m} onDone={done(m.id)} /> : <Loss m={m} onDone={done(m.id)} />;
  if (w.news && w.news.id !== gone) return <News n={w.news} onDone={done(w.news.id)} />;
  return null;
}
