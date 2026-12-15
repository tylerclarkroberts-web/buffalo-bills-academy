import React from 'react';
import './tourney.css';

/** The grand prize for a tourney table win: the Champion's Cup. One cup shape, dressed in each room's own metal and trim
 *  (tin in the Dungeon up to gold on velvet in Big Bill's Back Room). Cosmetic only. */
export function Cup({ tier, lit = true, size = 40, title }) {
  return (
    <svg className={'tq-cup tq-c' + tier + (lit ? ' lit' : ' dim')} width={size} height={Math.round(size * 1.12)} viewBox="0 0 48 54" role="img" aria-label={title || 'Champion’s Cup'}>
      <path className="cup-handle" d="M10 10 H3 C3 24 8 29 17 30 M38 10 H45 C45 24 40 29 31 30" fill="none" strokeWidth="3" strokeLinecap="round" />
      <path className="cup-bowl" d="M8 6 H40 C40 24 34 33 24 33 C14 33 8 24 8 6 Z" />
      <path className="cup-shine" d="M13 9 C13 20 16 26 21 29" fill="none" strokeWidth="2.4" strokeLinecap="round" />
      <rect className="cup-stem" x="21" y="32" width="6" height="9" />
      <path className="cup-foot" d="M12 50 C12 44 17 41 24 41 C31 41 36 44 36 50 Z" />
      <path className="cup-star" d="M24 11 l2.2 4.6 5 .6 -3.7 3.4 1 5 -4.5 -2.5 -4.5 2.5 1 -5 -3.7 -3.4 5 -.6 Z" />
    </svg>
  );
}

/** Six cups in level order: a cup is lit once you've won that room, dim until then. */
export function TrophyCase({ data, size = 30, label = true }) {
  if (!data) return null;
  return (
    <div className="tq-case" data-test="trophy-case">
      <ul className="tq-case-row">
        {data.levels.map((l) => (
          <li key={l.id} className={l.wins ? 'won' : ''} title={l.name + (l.wins ? ' · ' + l.wins + (l.wins === 1 ? ' win' : ' wins') : ' · not won yet')}>
            <Cup tier={l.tier} lit={l.wins > 0} size={size} title={l.name + (l.wins ? ', won ' + l.wins : ', not won yet')} />
            {l.wins > 1 ? <i>{l.wins}</i> : null}
          </li>
        ))}
      </ul>
      {label && <p className="tq-case-sub">{data.grandSlam ? <b className="tq-slam">Grand Slam</b> : null}{data.grandSlam ? ' · ' : ''}{data.total} table {data.total === 1 ? 'win' : 'wins'}</p>}
    </div>
  );
}

/** A tiny gold cup and a count, for a leaderboard row. */
export function CupBadge({ n }) {
  if (!n) return null;
  return <span className="tq-cups" data-test="cup-badge" title={n + ' tourney table ' + (n === 1 ? 'win' : 'wins')} aria-label={n + ' tourney table ' + (n === 1 ? 'win' : 'wins')}><Cup tier={6} size={13} title="" />{n}</span>;
}

/** The winner's moment, in the room's own colours. Shown once after the clean sweep has played out. */
export function ChampionCard({ win, onClose }) {
  const closeRef = React.useRef(null);
  React.useEffect(() => { closeRef.current?.focus(); }, []);
  const sub = win.grandSlam ? 'A cup from every room. Grand Slam.' : win.first ? 'Your first cup from this room.' : 'Cup number ' + win.wins + ' from this room.';
  return (
    <div className={'tq-win tq-t' + win.tier} role="dialog" aria-modal="true" aria-label={'You won ' + win.name} data-test="champion-card"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="tq-win-card">
        <p className="tq-win-kicker">Table champion</p>
        <Cup tier={win.tier} size={96} title={win.name + ' cup'} />
        <h2 className="display tq-win-name">{win.name}</h2>
        <p className="tq-win-line">{win.victims === 1 ? 'You cleaned out the table.' : 'You cleaned out ' + win.victims + ' players.'}</p>
        <p className="tq-win-sub">{sub}</p>
        <button ref={closeRef} type="button" className="tq-win-btn" onClick={onClose}>Take a bow</button>
      </div>
    </div>
  );
}

const when = (t) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

/** /tourney's Hall of Champions: one row per room, the reigning champion and the most titles. */
export function Hall({ hall, mine }) {
  return (
    <div className="tq-hall" data-test="tourney-hall">
      {mine && mine.total > 0 && <TrophyCase data={mine} size={26} />}
      <ul className="tq-list">
        {hall.levels.map((l) => (
          <li key={l.id} className={'tq-hrow tq-t' + l.tier} data-level={l.id}>
            <Cup tier={l.tier} lit={!!l.reigning} size={34} title={l.name + ' cup'} />
            <span className="tq-hinfo">
              <b>{l.name}</b>
              {l.reigning
                ? <span className="tq-hline">Holder <em>{l.reigning.name}</em> · {when(l.reigning.at)}</span>
                : <span className="tq-hline muted">No one has taken this table yet</span>}
              {l.most && l.most.wins > 1 ? <span className="tq-hline">Most cups <em>{l.most.name}</em> ×{l.most.wins}</span> : null}
            </span>
            <span className="tq-hn" aria-label={l.wins + ' wins'}>{l.wins || ''}</span>
          </li>
        ))}
      </ul>
      {hall.grandSlams.length > 0 && <p className="tq-case-sub"><b className="tq-slam">Grand Slam</b> · {hall.grandSlams.map((g) => g.name).join(', ')}</p>}
    </div>
  );
}
