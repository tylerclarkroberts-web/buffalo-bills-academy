import React, { useState } from 'react';
import { Bust } from './avatar/Bust.jsx';
import { TrophyCase } from './TourneyPrize.jsx';
import { Trophy } from './HallCups.jsx';
import './hall.css';

const when = (t) => (t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const cups = (n) => n + (n === 1 ? ' cup' : ' cups');

/** A champion's real in-game avatar (photo bust or generated bust, with whatever they wear). */
function ChampAvatar({ p, size }) {
  if (!p) return null;
  return <Bust id={p.playerId} avatar={p.avatar} size={size} still title={p.name} />;
}

function Niche({ l, index }) {
  const [open, setOpen] = useState(false);
  const leaders = l.leaders || (l.most ? [l.most] : []);
  const top = leaders[0] || null;
  const tied = leaders.length > 1;
  const claimed = !!l.reigning || !!top;
  const roll = l.roll || [];
  return (
    <li className={'hc-niche tq-t' + l.tier + (claimed ? ' claimed' : ' unclaimed') + (open ? ' open' : '')} data-level={l.id} data-test="hall-niche">
      <div className="hc-case">
        <span className="hc-no" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <span className="hc-spot" aria-hidden="true" />
        <div className="hc-stage">
          <Trophy level={l.id} lit={claimed} size={118} title={l.name + ' cup' + (claimed ? '' : ', unclaimed')} />
        </div>
        <div className="hc-plate">
          <b className="hc-room">{l.name}</b>
        </div>
      </div>

      <div className="hc-champ" data-test="hall-top">
        {top ? (
          <>
            <div className="hc-avatars">
              {leaders.slice(0, 3).map((p) => (
                <span key={p.playerId} className="hc-frame"><ChampAvatar p={p} size={tied ? 40 : 52} /></span>
              ))}
              {leaders.length > 3 ? <span className="hc-more">+{leaders.length - 3}</span> : null}
            </div>
            <div className="hc-champ-text">
              <span className="hc-kicker">{tied ? 'Tied for most cups' : 'Most cups'}</span>
              <b className="hc-name">{leaders.slice(0, 3).map((p) => p.name).join(' & ')}{leaders.length > 3 ? ' & ' + (leaders.length - 3) + ' more' : ''}</b>
              <span className="hc-count"><b>{top.wins}</b> {top.wins === 1 ? 'win' : 'wins'}</span>
            </div>
          </>
        ) : (
          <>
            <div className="hc-avatars"><span className="hc-frame hc-empty" aria-hidden="true">?</span></div>
            <div className="hc-champ-text">
              <span className="hc-kicker">Most cups</span>
              <b className="hc-name hc-vacant">Unclaimed</b>
              <span className="hc-count">Be the first</span>
            </div>
          </>
        )}
      </div>

      <div className="hc-foot">
        <span className="hc-holder">
          {l.reigning
            ? <>Holder <em>{l.reigning.name}</em> · {when(l.reigning.at)}</>
            : <>No holder yet</>}
        </span>
        {roll.length > 0 && (
          <button type="button" className="hc-roll-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-test="hall-roll-toggle">
            {l.wins} {l.wins === 1 ? 'win' : 'wins'} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
          </button>
        )}
      </div>

      {roll.length > 0 && (
        <div className="hc-roll" role="region" aria-label={l.name + ' past winners'}>
          <p className="hc-roll-title">Roll of honour</p>
          <ol>
            {roll.map((w, i) => (
              <li key={w.playerId + '-' + w.at + '-' + i}>
                <ChampAvatar p={w} size={18} />
                <span className="hc-roll-name">{w.name}</span>
                <span className="hc-roll-date">{when(w.at)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </li>
  );
}

export function HallGallery({ hall, mine }) {
  const levels = hall?.levels || [];
  const total = levels.reduce((a, l) => a + (l.wins || 0), 0);
  return (
    <div className="hc-gallery" data-test="hall-gallery">
      <header className="hc-banner">
        <span className="hc-rule" aria-hidden="true" />
        <div>
          <p className="hc-eyebrow">Tourney · Trophy Room</p>
          <h2 className="display hc-title">Hall of Champions</h2>
        </div>
        <span className="hc-rule" aria-hidden="true" />
        <p className="hc-stats">
          <span><b>{total}</b> {total === 1 ? 'cup' : 'cups'} awarded</span>
          {hall?.grandSlams?.length > 0 && <span className="hc-slam">Grand Slam · {hall.grandSlams.map((g) => g.name).join(', ')}</span>}
        </p>
      </header>
      <ul className="hc-grid">
        {levels.map((l, i) => <Niche key={l.id} l={l} index={i} />)}
      </ul>
      {mine && mine.total > 0 && <div className="hc-mine"><span className="hc-kicker">Your case</span><TrophyCase data={mine} size={22} /></div>}
    </div>
  );
}
