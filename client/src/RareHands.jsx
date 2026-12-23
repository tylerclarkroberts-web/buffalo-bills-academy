// /leaderboard/rare-hands: the Rare Hand leaderboard. Full houses and better that won a showdown at Hold'em.
// Two views that each fit one screen: Players (ranked by rare hands) and Hall of Hands (every rare hand, newest first,
// with the cards, the pot, and who it beat with what). Both are paged, never scrolled.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { BoardTabs } from './BoardTable.jsx';
import { Card } from './Card.jsx';
import { useCoarsePointer } from './ui.jsx';
import { useModes } from './modes/Modes.jsx';
import { familyHandle } from './modes/family.js';
import { money } from './util.js';
import './rare-hands.css';

const TIERS = [
  ['royal', 'Royal Flush', 'A♠ K♠ Q♠ J♠ 10♠'],
  ['straightFlush', 'Straight Flush', 'Five in a row, one suit'],
  ['quads', 'Four of a Kind', 'All four of a rank'],
  ['fullHouse', 'Full House', 'Three of a kind + a pair'],
];
const LABEL = Object.fromEntries(TIERS.map(([k, l]) => [k, l]));
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };

const day = (t) => (t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

/** How many rows fit in a list box, measured from the box and one rendered row. */
function useFit(ref, rowSel, fallback, deps) {
  const [n, setN] = useState(fallback);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    const measure = () => {
      const row = box.querySelector(rowSel);
      if (!row) return;
      const h = row.getBoundingClientRect().height;
      if (!h) return;
      const head = box.querySelector('thead');
      const avail = box.clientHeight - (head ? head.getBoundingClientRect().height : 0);
      setN(Math.max(1, Math.floor((avail + 1) / h)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}

function Pager({ page, pages, onPage, label }) {
  if (pages <= 1) return <span className="rh-pager-count">{label}</span>;
  return (
    <div className="rh-pager">
      <span className="rh-pager-count">{label}</span>
      <button type="button" className="rh-pg" onClick={() => onPage(page - 1)} disabled={page === 0} aria-label="Previous page" data-test="rh-prev">‹</button>
      <span className="rh-pg-num num">{page + 1} / {pages}</span>
      <button type="button" className="rh-pg" onClick={() => onPage(page + 1)} disabled={page >= pages - 1} aria-label="Next page" data-test="rh-next">›</button>
    </div>
  );
}

function TierBadge({ tier }) {
  return <span className={`rh-tier rh-${tier}`}>{LABEL[tier]}</span>;
}

function Cards({ cards, size = 'sm', best = null }) {
  if (!cards?.length) return null;
  return <span className="rh-cards">{cards.map((c, i) => <Card key={i} card={c} size={size} highlight={!!best && best.includes(c)} />)}</span>;
}

/** The five cards that made the hand, when known; otherwise the hole cards. */
function HandCards({ h, size }) {
  if (h.best?.length) return <Cards cards={h.best} size={size} />;
  return <Cards cards={h.cards} size={size} />;
}

function beatText(h) {
  const parts = [];
  if (h.tied?.length) parts.push(`split with ${h.tied.map((b) => b.name).join(', ')}`);
  if (h.beat?.length) parts.push(`beat ${h.beat.map((b) => `${b.name} (${b.hand}${b.wonSidePot ? ', won a side pot' : ''})`).join(', ')}`);
  if (!h.beat?.length && !h.tied?.length) parts.push('the others mucked');
  else if (!h.beat?.length && h.tied?.length) parts.push('no other hand was shown');
  return parts;
}

function Players({ d, handle, me, onOpen }) {
  const box = useRef(null);
  const per = useFit(box, 'tbody tr', 8, [d]);
  const [page, setPage] = useState(0);
  const rows = d.leaderboard;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const p = Math.min(page, pages - 1);
  const shown = rows.slice(p * per, p * per + per);
  return (
    <>
      <div className="rh-list" ref={box}>
        {!rows.length ? <p className="muted rh-empty" data-test="rh-empty">No rare hands on record yet. Win a showdown with a full house or better and it lands here.</p> : (
          <table className="rh-table" data-test="rh-players">
            <thead>
              <tr>
                <th className="rh-rank" scope="col">#</th>
                <th className="rh-who" scope="col">Player</th>
                <th scope="col" className="rh-n rh-total">Rare hands</th>
                {TIERS.map(([k, l]) => <th key={k} scope="col" className={`rh-n rh-tiercol rh-${k}`} title={l}><span className="rh-long">{l}</span><span className="rh-short">{k === 'royal' ? 'Royal' : k === 'straightFlush' ? 'Str. flush' : k === 'quads' ? 'Quads' : 'Full hse'}</span></th>)}
                <th scope="col" className="rh-n">Biggest pot</th>
                <th scope="col" className="rh-n">Total pots</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.id} className={`${r.id === me ? 'me' : ''} ${p === 0 && i < 3 ? `top${i + 1}` : ''}`} data-test="rh-player-row" onClick={() => onOpen(r.id)} title={`See ${handle(r.name)}'s rare hands`}>
                  <td className="rh-rank num">{String(p * per + i + 1).padStart(2, '0')}</td>
                  <td className="rh-who"><span className="rh-who-in"><Bust id={r.id} avatar={r.avatar} size={30} still /><span className="nm">{handle(r.name)}</span></span><span className="rh-sub">{TIERS.filter(([k]) => r.tiers[k]).map(([k, l]) => `${r.tiers[k]} ${k === "quads" ? "four of a kind" : l.toLowerCase()}`).join(" · ")} · best pot {money(r.biggest)} · total {money(r.totalWon)}</span></td>
                  <td className="rh-n rh-total num">{r.count}</td>
                  {TIERS.map(([k]) => <td key={k} className={`rh-n num ${r.tiers[k] ? '' : 'zero'}`}>{r.tiers[k] || '—'}</td>)}
                  <td className="rh-n num">{money(r.biggest)}</td>
                  <td className="rh-n num">{money(r.totalWon)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={p} pages={pages} onPage={setPage} label={`${rows.length} player${rows.length === 1 ? '' : 's'}`} />
    </>
  );
}

function Hall({ d, handle, filter, setFilter, touch }) {
  const box = useRef(null);
  const per = useFit(box, '.rh-hand', 4, [d, filter]);
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [filter, per]);
  const all = filter ? d.hands.filter((h) => h.player.id === filter) : d.hands;
  const pages = Math.max(1, Math.ceil(all.length / per));
  const p = Math.min(page, pages - 1);
  const shown = all.slice(p * per, p * per + per);
  const who = filter ? d.leaderboard.find((r) => r.id === filter) : null;
  return (
    <>
      {who && <div className="rh-filter"><span>Only {handle(who.name)}’s rare hands</span><button type="button" className="linkish" onClick={() => setFilter(null)}>Show everyone</button></div>}
      <div className="rh-list rh-hall" ref={box} data-test="rh-hall">
        {!all.length && <p className="muted rh-empty">No rare hands on record yet.</p>}
        {shown.map((h) => (
          <article key={h.id} className={`rh-hand rh-${h.tier}`} data-test="rh-hand">
            <div className="rh-hand-cards"><HandCards h={h} size="sm" /></div>
            <div className="rh-hand-main">
              <div className="rh-hand-top">
                <TierBadge tier={h.tier} />
                <span className="rh-hand-name">{h.handName.includes(', ') ? h.handName.split(', ').slice(1).join(', ') : ''}</span>
              </div>
              <div className="rh-hand-who"><Bust id={h.player.id} avatar={h.player.avatar} size={24} still /><strong>{handle(h.player.name)}</strong>
                {h.cards?.length ? <span className="rh-hole num">{h.cards.map((c) => `${c[0] === 'T' ? '10' : c[0]}${SUIT[c[1]]}`).join(' ')}</span> : null}</div>
              <div className="rh-beat">{beatText(h).map((t, i) => <span key={i}>{t}</span>)}</div>
            </div>
            <div className="rh-hand-pot">
              <span className="rh-pot num">{money(h.pot)}</span>
              <span className="rh-pot-sub">{h.split ? `pot · split, won ${money(h.won)}` : 'pot won'}</span>
              <span className="rh-where">{h.table.trim()}{h.at ? ` · ${day(h.at)}` : ''}</span>
            </div>
            <div className="rh-where rh-where-touch">{h.table.trim()}{h.at ? ` · ${day(h.at)}` : ''}</div>
          </article>
        ))}
      </div>
      <Pager page={p} pages={pages} onPage={setPage} label={`${all.length} rare hand${all.length === 1 ? '' : 's'}`} />
    </>
  );
}

export function RareHandsBoard() {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState(() => (new URLSearchParams(window.location.search).get('view') === 'hands' ? 'hands' : 'players'));
  const [filter, setFilter] = useState(null);
  const touch = useCoarsePointer();
  useEffect(() => { document.title = "Rare hands · Buffalo Bill's Academy"; }, []);
  useEffect(() => {
    let alive = true;
    api('GET', '/poker/rare-hands').then((x) => { if (alive) { setD(x); setErr(''); } }).catch((e) => { if (alive) setErr(e.message || 'Could not load rare hands.'); });
    return () => { alive = false; };
  }, [retry]);
  const openPlayer = (id) => { setFilter(id); setView('hands'); };
  return (
    <div className="screen leaderboard rare-hands" data-test="rare-hands">
      <div className="page-head board-head">
        <h1 className="display h2">Rare <span className="script neon-pink">hands</span></h1>
        <details className="board-help">
          <summary>What counts?</summary>
          <div>
            <p>Every full house, four of a kind, straight flush or royal flush that won or split a pot at showdown, at any Hold'em table with real money or friends. Practice tables against bots don't count.</p>
            <p>The pot is what the showdown played for, without uncalled bets that came back. Beaten players are the opponents who showed down and lost; hands folded before showdown stay mucked.</p>
          </div>
        </details>
      </div>
      <BoardTabs value="games" />
      {err ? <div className="row wrap"><p className="error" role="alert">{err}</p><button className="btn small" onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
        : !d ? <p className="muted" role="status">Loading…</p> : (
        <>
          <div className="rh-tiers" aria-label="Rare hands by kind">
            {TIERS.map(([k, l]) => (
              <div key={k} className={`rh-tiercard rh-${k} ${d.totals.tiers[k] ? '' : 'none'}`} data-test={`rh-tier-${k}`}>
                <span className="rh-tiercard-n num">{d.totals.tiers[k]}</span>
                <span className="rh-tiercard-l">{l}</span>
              </div>
            ))}
          </div>
          <div className="rh-switch" role="tablist" aria-label="Rare hands view">
            <button type="button" role="tab" aria-selected={view === 'players'} className={view === 'players' ? 'on' : ''} onClick={() => setView('players')} data-test="rh-view-players">Players</button>
            <button type="button" role="tab" aria-selected={view === 'hands'} className={view === 'hands' ? 'on' : ''} onClick={() => { setView('hands'); }} data-test="rh-view-hands">Hall of Hands</button>
            <button type="button" className="linkish rh-back" onClick={() => navigate('/leaderboard/games/poker')}>Poker leaderboard →</button>
          </div>
          {view === 'players'
            ? <Players d={d} handle={handle} me={d.me} onOpen={openPlayer} />
            : <Hall d={d} handle={handle} filter={filter} setFilter={setFilter} touch={touch} />}
        </>
      )}
    </div>
  );
}

