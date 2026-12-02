// Watch moments everyone gets once (server/pokerBoard.js keeps them until you have seen them):
//   gain: reveal for a new holder (full-screen gold for the Roly Polyex; a smaller card for the Grand Cicada or Casi-roach)
//   swap-up: someone took 1st — the Roly Polyex reveal only (Calhoun still smokes; no cicada/roach-loss dialog)
//   swap-down: 1st dropped to 2nd — one card that trades the Roly Polyex for the Grand Cicada
//   loss: a notice for the player a watch was taken from (a relief, for the Casi-roach)
//   news: a one-line announcement for everyone else
// Calhoun appears only for the Roly Polyex (including a swap-up to first). He stays out of Cicada- and Casi-roach-only moments.
import React, { useEffect, useState } from 'react';
import { api, refreshSession } from './api.js';
import { navigate } from './App.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { GrandCicada } from './avatar/GrandCicada.jsx';
import { CasiRoach } from './avatar/CasiRoach.jsx';
import { useWatchSequence, crispStyle } from './table/Calhoun.jsx';
import { watchLine } from './table/calhounPose.js';
import { money } from './util.js';
import './rolypolyex.css';
import './grand-cicada.css';
import './casi-roach.css';

/** "momentId:newsId" for a /me watch block; the same formula as PokerBoard#signal on the server. */
export const watchSignal = (w) => `${w?.moment?.id || 0}:${w?.news?.id || 0}`;

const SPARKS = Array.from({ length: 16 }, (_, i) => ({ x: (i * 53) % 100, y: (i * 37) % 70 + 4, d: (i % 5) * 0.45, s: 3 + (i % 3) * 2 }));

function Reveal({ m, onDone }) {
  const noSmoke = !!m.noSmoke;
  // Calhoun rises into view about 1.6 s in (see .rpx-cal); his hat tip starts when you can see him.
  const [seen, setSeen] = useState(false);
  useEffect(() => { const id = setTimeout(() => setSeen(true), 1700); return () => clearTimeout(id); }, [m.id]);
  const { pose, say } = useWatchSequence(seen ? m.id : 0, noSmoke, 'roly');
  const frame = pose || (say ? 'sit-hat-tip' : 'sit');
  const calhoun = crispStyle('sit', 190);
  const traded = m.kind === 'swap-up';
  return (
    <div className="rpx-reveal" role="dialog" aria-modal="true" aria-label="You took the Roly Polyex" data-test="rpx-reveal">
      <div className="rpx-rays" aria-hidden="true" />
      <div className="rpx-sparks" aria-hidden="true">{SPARKS.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />)}</div>
      <p className="rpx-kicker">New holder · Hold’em</p>
      <h2 className="rpx-title display">The Roly<br />Polyex</h2>
      <div className="rpx-hero"><RolyPolyex size={196} /></div>
      <p className="rpx-sub" data-test="rpx-sub">You lead the poker board: <b>{money(m.toNet, { sign: true })}</b> won, {m.toHands} hands. {traded ? 'You traded up for it. ' : null}{m.from ? <>Taken from <b>{m.from}</b>.</> : 'Nobody wore it before you.'}</p>
      <div className="rpx-cal">
        <img className="rpx-cal-img" src={`/calhoun/${frame}.png`} alt="" draggable="false" style={calhoun} data-test="rpx-calhoun" data-pose={frame} />
        <div className="rpx-cal-r">
          <span className={`rpx-bubble ${say ? 'on' : ''}`} data-test="rpx-say" aria-live="polite">{say || watchLine(noSmoke, 'roly')}</span>
          <button type="button" className="btn primary big rpx-go" onClick={onDone} data-test="rpx-wear">Put it on</button>
        </div>
      </div>
    </div>
  );
}

function CicadaReveal({ m, onDone }) {
  return (
    <div className="gc-scrim" role="dialog" aria-modal="true" aria-label="You are the Number One Loser" data-test="gc-reveal">
      <div className="gc-card">
        <p className="rpx-kicker">Grand Cicada · Hold’em</p>
        <h2 className="display gc-title">The Number<br />One Loser</h2>
        <div className="gc-hero"><GrandCicada size={150} /></div>
        <p className="rpx-card-t" data-test="gc-sub">Silver means you’re almost in first place, with nobody losing ahead of you.</p>
        <button type="button" className="btn primary gc-go" onClick={onDone} data-test="gc-wear">Put it on</button>
      </div>
    </div>
  );
}

function Loss({ m, onDone, cicada = false }) {
  const name = cicada ? 'Grand Cicada' : 'Roly Polyex';
  const Watch = cicada ? GrandCicada : RolyPolyex;
  return (
    <div className={`rpx-scrim${cicada ? ' gc-scrim' : ''}`} role="dialog" aria-modal="true" aria-label={`You lost the ${name}`} data-test={cicada ? 'gc-loss' : 'rpx-loss'}>
      <div className={`rpx-card${cicada ? ' gc-card' : ''}`}>
        <div className="rpx-slip"><Watch size={104} strap={false} glint={false} /></div>
        <p className="rpx-kicker">{name}</p>
        <h2 className="display">{m.vacant ? 'The watch is unclaimed' : <>{m.to} took it</>}</h2>
        <p className="rpx-card-t" data-test={cicada ? 'gc-loss-text' : 'rpx-loss-text'}>{m.vacant
          ? <>You fell to {money(m.fromNet ?? 0, { sign: true })} at Hold’em, and nobody else is up on real money. It sits in the case until someone is.</>
          : <>{m.to} is up <b>{money(m.toNet, { sign: true })}</b> at Hold’em{m.fromNet != null ? <> against your {money(m.fromNet, { sign: true })}</> : null}. Win more than they have to get it back.</>}</p>
        <div className="rpx-card-b">
          <button type="button" className="btn small" onClick={() => { onDone(); navigate('/leaderboard/poker'); }} data-test={cicada ? 'gc-loss-board' : 'rpx-loss-board'}>Poker leaderboard</button>
          <button type="button" className="btn small primary" onClick={onDone} data-test={cicada ? 'gc-loss-ok' : 'rpx-loss-ok'}>Fine</button>
        </div>
      </div>
    </div>
  );
}

function SwapDown({ m, onDone }) {
  return (
    <div className="gc-scrim" role="dialog" aria-modal="true" aria-label="You are the Number One Loser" data-test="gc-swap-down">
      <div className="gc-card gc-swap">
        <p className="rpx-kicker">You dropped to second</p>
        <h2 className="display gc-title">The Number<br />One Loser</h2>
        <div className="gc-swap-row" aria-hidden="true">
          <div className="rpx-slip"><RolyPolyex size={88} strap={false} glint={false} /></div>
          <span className="gc-swap-arrow">→</span>
          <GrandCicada size={110} strap={false} />
        </div>
        <p className="rpx-card-t" data-test="gc-swap-text">The Roly Polyex goes to <b>{m.to}</b>. Silver means you’re almost in first place, with nobody losing ahead of you.</p>
        <button type="button" className="btn primary gc-go" onClick={onDone} data-test="gc-swap-ok">Wear it</button>
      </div>
    </div>
  );
}

function RoachReveal({ m, onDone }) {
  return (
    <div className="cr-scrim" role="dialog" aria-modal="true" aria-label="You took the Casi-roach" data-test="cr-reveal">
      <div className="cr-card">
        <p className="rpx-kicker">Last place · Hold’em</p>
        <h2 className="display cr-title">The Casi-roach</h2>
        <div className="cr-hero"><CasiRoach size={150} /></div>
        <p className="rpx-card-t" data-test="cr-sub">Last on the money board. It’s sticky, it’s cracked, and it’s yours.</p>
        <button type="button" className="btn primary cr-go" onClick={onDone} data-test="cr-wear">Ugh</button>
      </div>
    </div>
  );
}

function RoachLoss({ m, onDone }) {
  return (
    <div className="cr-scrim rpx-scrim" role="dialog" aria-modal="true" aria-label="You are free of the Casi-roach" data-test="cr-loss">
      <div className="cr-card rpx-card">
        <div className="rpx-slip"><CasiRoach size={104} strap={false} glint={false} /></div>
        <p className="rpx-kicker">Casi-roach</p>
        <h2 className="display">It crawled off</h2>
        <p className="rpx-card-t" data-test="cr-loss-text">{m.vacant
          ? <>Nobody is last enough to wear it now. It went back under the fridge.</>
          : <><b>{m.to}</b> is last at Hold’em. You’re free of the Casi-roach.</>}</p>
        <div className="rpx-card-b">
          <button type="button" className="btn small" onClick={() => { onDone(); navigate('/leaderboard/poker'); }} data-test="cr-loss-board">Poker leaderboard</button>
          <button type="button" className="btn small primary" onClick={onDone} data-test="cr-loss-ok">Finally</button>
        </div>
      </div>
    </div>
  );
}

function News({ n, onDone }) {
  useEffect(() => { const id = setTimeout(onDone, 9000); return () => clearTimeout(id); }, [n.id]);
  const only = n.watch === 'cicada' || n.watch === 'roach';
  const Watch = n.watch === 'roach' ? CasiRoach : only && n.watch === 'cicada' ? GrandCicada : RolyPolyex;
  return (
    <div className={`rpx-news${n.watch === 'cicada' ? ' gc-news' : ''}${n.watch === 'roach' ? ' cr-news' : ''}`} role="status" data-test={n.watch === 'roach' ? 'cr-news' : n.watch === 'cicada' ? 'gc-news' : 'rpx-news'}>
      <Watch size={26} strap={false} glint={false} mini />
      <span>{newsText(n)}</span>
      <button type="button" className="linkish" onClick={() => { onDone(); navigate('/leaderboard/poker'); }} data-test="rpx-news-see">See</button>
      <button type="button" className="rpx-x" aria-label="Dismiss" onClick={onDone}>×</button>
    </div>
  );
}

function newsText(n) {
  const moved = n.watch === 'both' ? ['roly', 'cicada'] : String(n.watch || 'roly').split('+');
  const has = (k) => moved.includes(k);
  const bits = [];
  if (has('roly')) bits.push(n.vacant ? <>Nobody wears the Roly Polyex now.</> : <><b>{n.to}</b> took the Roly Polyex{n.from ? <> from <b>{n.from}</b></> : null}.</>);
  if (has('cicada')) {
    bits.push(n.secondVacant && !n.secondTo
      ? <>Nobody wears the Grand Cicada now.</>
      : <><b>{n.secondTo || n.to}</b> is now the Number One Loser.</>);
  }
  if (has('roach')) {
    bits.push(n.lastVacant && !n.lastTo
      ? <>Nobody wears the Casi-roach now.</>
      : <>The Casi-roach crawled onto <b>{n.lastTo}</b>.</>);
  }
  return bits.reduce((acc, el, i) => (i ? [...acc, ' ', el] : [el]), []);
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
  if (m) {
    if (m.kind === 'swap-down') return <SwapDown m={m} onDone={done(m.id)} />;
    if (m.kind === 'swap-up' || (m.kind === 'gain' && m.watch !== 'cicada' && m.watch !== 'roach')) return <Reveal m={m} onDone={done(m.id)} />;
    if (m.kind === 'gain' && m.watch === 'cicada') return <CicadaReveal m={m} onDone={done(m.id)} />;
    if (m.kind === 'gain' && m.watch === 'roach') return <RoachReveal m={m} onDone={done(m.id)} />;
    if (m.kind === 'loss' && m.watch === 'roach') return <RoachLoss m={m} onDone={done(m.id)} />;
    return <Loss m={m} onDone={done(m.id)} cicada={m.watch === 'cicada'} />;
  }
  if (w.news && w.news.id !== gone) return <News n={w.news} onDone={done(w.news.id)} />;
  return null;
}
