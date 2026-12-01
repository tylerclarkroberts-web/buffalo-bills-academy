// The poker leaderboard (/leaderboard/poker): who has won the most money and the most hands at Hold'em, and who is wearing
// the Roly Polyex for it. Numbers come from server/pokerBoard.js. Sized to the screen: the list pages, the page never scrolls.
import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { BoardTabs } from './BattleBoard.jsx';
import { Paged, Tabs, useWide } from './ui.jsx';
import { money } from './util.js';
import { useModes } from './modes/Modes.jsx';
import { familyHandle } from './modes/family.js';
import './rolypolyex.css';

const since = (t) => (t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const cls = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');

export function PokerBoard() {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const wide = useWide();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [by, setBy] = useState('money');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    document.title = "Poker leaderboard · Buffalo Bill's Academy";
    let current = true;
    setErr('');
    api('GET', '/poker/board').then((x) => { if (current) setD(x); }).catch((e) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [retry]);
  const rows = d ? d[by] : [];
  const holder = d?.holder ? d.money.find((r) => r.id === d.holder) : null;
  return (
    <div className="screen leaderboard poker-board" data-test="poker-board">
      <BoardTabs value="poker" />
      {err ? <div className="row wrap"><p className="error" role="alert">{err}</p><button className="btn small" onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
        : !d ? <p className="muted" role="status">Loading…</p> : <>
        <section className="pb-hero" data-test="pb-hero" aria-label="Roly Polyex holder">
          <RolyPolyex size={wide ? 132 : 104} strap={false} />
          <div className="pb-hero-t">
            <span className="pb-kicker">Roly Polyex · Hold’em</span>
            {holder ? <>
              <button type="button" className="pb-holder" onClick={() => navigate(holder.id === d.me ? '/profile' : `/players/${holder.id}`)} data-test="pb-holder">
                <Bust id={holder.id} avatar={holder.avatar} size={44} still />
                <b>{handle(holder.name)}</b>
              </button>
              <span className="pb-holder-n"><b className="pos">{money(holder.net, { sign: true })}</b> won · {holder.handsWon} hands{d.since ? ` · since ${since(d.since)}` : ''}</span>
            </> : <span className="pb-holder-n" data-test="pb-vacant">Nobody wears it yet. Finish up on real money at Hold’em to take it.</span>}
          </div>
        </section>
        <div className="board-controls pb-controls">
          <Tabs label="Poker ranking" className="pb-tabs" value={by} onChange={setBy} tabs={[['money', 'Money won'], ['hands', 'Hands won']]} />
          <details className="board-help">
            <summary>What counts?</summary>
            <div>
              <p><b>Money won</b> is your net at bankroll-backed Hold’em tables: chips on the table now, plus cash-outs, minus buy-ins. It is the same Poker figure the Money board uses, and finished tables still count, so past hands are in.</p>
              <p><b>Hands won</b> is your lifetime count from the hand stats. Practice hands against bots never count.</p>
              <p>The Roly Polyex goes to the most money won, with hands won as the tiebreak, and only while that is above zero. Someone has to pass the holder to take it; a tie keeps it.</p>
            </div>
          </details>
        </div>
        <Paged items={rows} rowH={wide ? 60 : 52} gap={2} className="board-list pb-list" resetKey={by}
          empty={<p className="muted">Nobody has played a hand yet.</p>}
          render={(r, i) => <button className={`brow pb-row ${r.id === d.me ? 'me' : ''}`} data-test={`pb-row-${i}`} onClick={() => navigate(r.id === d.me ? '/profile' : `/players/${r.id}`)}>
            <span className="rank">{String(i + 1).padStart(2, '0')}</span>
            <Bust id={r.id} avatar={r.avatar} size={wide ? 44 : 32} still={!wide} />
            <span className="who-cell"><span className="nm">{handle(r.name)}</span>
              <span className="brk">{by === 'money' ? `${r.handsWon} hands won` : `${money(r.net, { sign: true })} net`}</span></span>
            <span className={`worth ${by === 'money' ? cls(r.net) : ''}`}>{by === 'money' ? money(r.net, { sign: true }) : r.handsWon}</span>
          </button>} />
      </>}
    </div>
  );
}
