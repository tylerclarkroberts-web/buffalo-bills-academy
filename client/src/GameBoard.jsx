// The leaderboard's Games section: a sub-tab per game, whatever the game has to show above its table (the poker watches,
// El Halo's furthest wave, Foff's course records), then one row per player who has played, with every stat on file.
// Numbers come from GET /api/games/<game> (server/gameBoards.js). The table scrolls sideways; the page never does.
import React, { useEffect, useState } from 'react';
import { api, useSession } from './api.js';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { GrandCicada } from './avatar/GrandCicada.jsx';
import { CasiRoach } from './avatar/CasiRoach.jsx';
import { BoardTabs, BoardTable, cash, plain, words, signed } from './BoardTable.jsx';
import { boardOrder, nextSort } from './boardOrder.js';
import { useWide } from './ui.jsx';
import { money, pct } from './util.js';
import { useModes } from './modes/Modes.jsx';
import { familyHandle } from './modes/family.js';

const S = (r) => r.stats;
const winPct = { key: 'winRate', label: 'Win %', get: (r) => S(r).winRate, show: (r) => (S(r).winRate == null ? '—' : pct(S(r).winRate)) };
const num = (key, label) => plain(key, label, (r) => S(r)[key]);
const usd = (key, label) => cash(key, label, (r) => S(r)[key]);
const yesNo = (key, label, get) => words(key, label, get, (r) => (get(r) ? 'Yes' : '—'));
const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
const hours = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };

/** One entry per game: its tab, the column it opens sorted by, its columns, and what the numbers mean. */
export const GAMES = [
  { id: 'poker', label: 'Poker', sort: 'net', cols: [usd('net', 'Net'), num('tables', 'Tables'), num('practice', 'Practice'), num('handsPlayed', 'Hands'), num('handsWon', 'Won'),
    winPct, usd('biggestPot', 'Biggest pot'), num('chipsWon', 'Chips won'), usd('guntrad', 'Guntrad'), num('cups', 'Cups')],
    help: ["Net is bankroll-backed Hold'em: chips on the table now, plus cash-outs, minus buy-ins, plus Guntrad's fights. Finished tables still count. Practice tables are counted, never paid.",
      'The Roly Polyex goes to the most money won, hands won breaking a tie, while that is above zero. The Grand Cicada goes to second under the same rule, and the Casi-roach to last among anyone with a bankroll-backed ledger.'] },
  { id: 'blackjack', label: 'Blackjack', sort: 'net', cols: [usd('net', 'Net'), usd('tips', 'Tips'), num('tables', 'Tables'), num('rounds', 'Rounds'), usd('wagered', 'Wagered'),
    usd('won', 'Won'), usd('lost', 'Lost'), num('bj', 'Blackjacks'), usd('biggest', 'Biggest win')],
    help: ['Net is what you cashed out with, minus what you sat down with, plus tips to and from the house. Older tables reused seats without a ledger, so players from before then show only the cash-outs that survived.',
      'Rounds, bets and blackjacks come from tables still on file and the totals folded from the ones pruned. Biggest win is only on tables still on file.'] },
  { id: 'slots', label: 'Slots', sort: 'net', cols: [usd('net', 'Net'), num('spins', 'Spins'), usd('wagered', 'Wagered'), usd('won', 'Won'), usd('biggest', 'Biggest win')],
    help: ['Net is payouts minus bets, lifetime. The machine keeps no secrets and has no practice mode.'] },
  { id: 'scum', label: 'SCUM', sort: 'net', cols: [usd('net', 'Net'), num('tables', 'Tables'), num('rounds', 'Rounds'), num('king', 'King'), num('scum', 'Scum'), num('skips', 'Skips'), num('skipped', 'Skipped')],
    help: ["Net is what the rounds paid: the king's bonus, the scum's tribute and every hand between. Tables and rounds come from the tables still on file."] },
  { id: 'elhalo', label: 'El Halo', sort: 'wave', cols: [num('wave', 'Furthest wave'), num('normal', 'Normal'), num('heroic', 'Heroic'), num('today', 'Today'), usd('cash', 'Cash')],
    help: ['Furthest wave is as deep as you have been, on either difficulty. Normal and Heroic are your best on each. Today is the waves cleared today, Denver time. Cash is what the canyon has paid.'] },
  { id: 'bichos', label: 'Bichos', sort: 'wins', cols: [num('matches', 'Matches'), num('wins', 'Wins'), winPct,
    words('tutorial', 'Tutorial', (r) => (S(r).tutorial ? 1 : 0), (r) => (S(r).tutorial === 'done' ? 'Done' : S(r).tutorial === 'skipped' ? 'Skipped' : '—')), yesNo('firstWin', 'First win', (r) => S(r).firstWin), usd('cash', 'Cash')],
    help: ['Matches and wins count finished games; the tutorial is not a match. Cash is the tutorial and first-win bonuses.'] },
  { id: 'colonia', label: 'Colonia', sort: 'wins', cols: [num('games', 'Games'), num('wins', 'Wins'), winPct, usd('cash', 'Cash')],
    help: ['Games and wins count finished colonies. Cash is the win prizes.'] },
  { id: 'throwdown', label: 'Throwdown', sort: 'wins', cols: [num('matches', 'Matches'), num('wins', 'Wins'), num('losses', 'Losses'), winPct, num('kos', 'KOs'), num('falls', 'Falls'),
    words('best', 'Fastest win', (r) => S(r).best, (r) => (S(r).best == null ? '—' : clock(S(r).best)))],
    help: ['Every match against the computer, as your browser reported it. KOs are the knock-outs you scored, falls the times you went down, and fastest win is minutes and seconds.'] },
  { id: 'party', label: 'GFR Party', sort: 'wins', cols: [usd('net', 'Net'), num('games', 'Games'), num('wins', 'Wins'), winPct, num('podiums', 'Podiums'), num('mgWins', 'Mini-games'), num('buckles', 'Buckles'),
    num('peak', 'Peak nuggets'), num('events', 'Events'), num('reds', 'Reds'), num('blues', 'Blues'), num('moved', 'Moves'), num('bought', 'Buckles bought')],
    help: ['Games, wins and podiums count finished parties: a first place, and a top-three finish. The rest is added up across every party still on file. Net is buy-ins, side bets and winnings.'] },
  { id: 'foff', label: 'Foff', sort: 'best', dir: 'asc', cols: [words('best', 'Best nine', (r) => S(r).best, (r) => (S(r).best == null ? '—' : `${S(r).best}${S(r).course ? ` · ${S(r).course}` : ''}`)),
    num('nines', 'Nines'), num('aces', 'Aces'), num('quests', 'Quests'), yesNo('medal', 'Medal', (r) => S(r).medal), usd('cash', 'Cash')],
    help: ["Foff's party runs on the honour system, so these are the scores people posted. Best nine is your lowest strokes on any of the eight nines. Aces are holes in one, quests the side quests done, and the medal is the Presidential Medal of Freedom."] },
  { id: 'risk', label: 'Risk bets', sort: 'net', cols: [usd('net', 'Net'), num('bets', 'Bets'), num('won', 'Won'), num('lost', 'Lost'), num('open', 'Open'), num('void', 'Void'), usd('staked', 'Staked'), usd('returned', 'Returned')],
    help: ['Bets on Risk markets: won, lost, still open, or void (the match was called off, or the bet was never admitted). Staked and returned are dollars. Net is stakes, winnings and refunds.'] },
  { id: 'mines', label: 'Acid Mines', sort: 'earned', cols: [usd('earned', 'Earned'), num('shifts', 'Shifts'), usd('best', 'Best shift'), usd('avg', 'Avg shift'), num('jackpots', 'Jackpots'),
    words('ms', 'Time', (r) => S(r).ms, (r) => (S(r).ms ? hours(S(r).ms) : '—')), num('timed', 'Timed'), num('training', 'Training'), usd('pvp', 'Mine battles'),
    num('smokes', 'Smokes'), num('knockdowns', 'Knock-downs'), num('talks', 'Chats'), words('wpm', 'Typing', (r) => S(r).wpm, (r) => (S(r).wpm ? `${Math.round(S(r).wpm)} wpm` : '—')), num('passes', 'Typing passes'),
    num('book', 'Book'), num('tagged', 'Tagged'), num('samples', 'Samples'), num('reports', 'Reports'), num('cards', 'Cards'), num('areas', 'Areas')],
    help: ['Shifts, earnings and time are lifetime. Timed shifts are the ones with the clock, training is trips down the training shaft, and mine battles is what the bug fights down the shaft paid you.',
      "Smokes, knock-downs and chats are the old-timers'. Typing is your best words per minute and passes in the Foreman's recent log. Book, tagged, samples, reports, cards and areas are your Valley journal."] },
];

const since = (t) => (t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');

function Watch({ art, kicker, who, since: heldSince, me, handle, vacant, test, className = '', stipend = null }) {
  return (
    <section className={`pb-hero ${className}`} data-test={test} aria-label={`${kicker} holder`}>
      {art}
      <div className="pb-hero-t">
        <span className="pb-kicker">{kicker}</span>
        {who ? <>
          <button type="button" className="pb-holder" onClick={() => navigate(who.id === me ? '/profile' : `/players/${who.id}`)} data-test={`${test}-holder`}>
            <Bust id={who.id} avatar={who.avatar} size={36} still />
            <b>{handle(who.name)}</b>
          </button>
          <span className="pb-holder-n"><b className={signed(who.net)}>{money(who.net, { sign: true })}</b> won · {who.handsWon} hands{heldSince ? ` · since ${since(heldSince)}` : ''}</span>
        </> : <span className="pb-holder-n" data-test={`${test}-vacant`}>{vacant}</span>}
      </div>
      {stipend && <span className="pb-stipend" data-test="stipend-note">{stipend.split(" · ").map((t, i) => <span key={i} className="pb-stipend-bit">{i ? "· " : ""}{t}</span>)}</span>}
    </section>
  );
}

/** The three watches, as they have always been shown: who is up, who is second, who is last. */
function PokerWatches({ status, me, handle, wide }) {
  const pay = status.stipends || {};
  return (
    <div className="pb-heroes">
      <Watch art={<RolyPolyex size={wide ? 88 : 58} strap={false} />} kicker="Roly Polyex · Hold'em" who={status.holder} since={status.since} me={me} handle={handle} test="pb-hero" stipend={pay.roly?.note}
        vacant="Nobody wears it yet. Finish up on real money at Hold'em to take it." />
      <Watch art={<GrandCicada size={wide ? 76 : 52} strap={false} />} kicker="Grand Cicada · second" who={status.second} since={status.secondSince} me={me} handle={handle} test="pb-hero-cicada" className="pb-hero-cicada" stipend={pay.cicada?.note}
        vacant="Second place, same rule. Finish up on real money, just behind the leader, to wear it." />
      <Watch art={<CasiRoach size={wide ? 70 : 48} strap={false} />} kicker="Casi-roach · last" who={status.last} since={status.lastSince} me={me} handle={handle} test="pb-hero-roach" className="pb-hero-roach" stipend={pay.roach?.note}
        vacant="Last place on the money board, among anyone with a bankroll-backed hand. Never first or second." />
    </div>
  );
}

/** El Halo: the three deepest runs, hardest difficulty first on a tie. */
function HaloPodium({ leaders, me, handle, wide }) {
  if (!leaders.length) return null;
  return (
    <section className="bug-trainers" data-test="elhalo-podium">
      <h2 className="bug-trainers-kicker">El Halo · furthest wave</h2>
      <ol>
        {leaders.map((r, i) => (
          <li key={r.id}>
            <button type="button" className={`brow bug-trainer ${i === 0 ? 'champ' : ''} ${r.id === me ? 'me' : ''}`} data-test={`elhalo-leader-${i}`} onClick={() => navigate(r.id === me ? '/profile' : `/players/${r.id}`)}>
              <span className="rank">{String(i + 1).padStart(2, '0')}</span>
              <Bust id={r.id} avatar={r.avatar} size={wide ? 44 : 32} still={!wide} />
              <span className="who-cell"><span className="nm">{handle(r.name)}</span><span className="brk">{r.difficultyLabel || (r.difficulty === 'heroico' ? 'Heroic' : 'Normal')}</span></span>
              <span className="bug-stat"><span className="bug-lvl">Wave {r.wave}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Foff's eight nines and the card to beat on each. */
function FoffRecords({ courses, me, handle }) {
  return (
    <section className="foff-records" data-test="foff-records" aria-label="Course records">
      {courses.map((c) => (
        <div key={c.matchId} className="foff-record">
          <span className="fr-course">{c.course} <span className="muted">{c.nine}</span></span>
          {c.record
            ? <button type="button" className="linkish fr-card" onClick={() => navigate(c.record.id === me ? '/profile' : `/players/${c.record.id}`)}>{handle(c.record.name)} <b>{c.record.strokes}</b></button>
            : <span className="fr-card muted">No card yet</span>}
        </div>
      ))}
    </section>
  );
}

export function GameBoard({ game }) {
  const { safe: family } = useModes();
  const { me: session, loading } = useSession();
  const handle = (n) => (family ? familyHandle(n) : n);
  const wide = useWide();
  // THE GFR Party is for signed-in players, like its own pages: nobody else gets a tab, a board or a hint of it.
  const games = session?.party ? GAMES : GAMES.filter((g) => g.id !== 'party');
  const spec = games.find((g) => g.id === game) || games[0];
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [sort, setSort] = useState({ key: spec.sort, dir: spec.dir || 'desc' });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (loading) return; // the session decides which games there are
    document.title = `${spec.label} leaderboard · Buffalo Bill's Academy`;
    let current = true;
    setD(null); setErr(''); setSort({ key: spec.sort, dir: spec.dir || 'desc' });
    api('GET', `/games/${spec.id}`).then((data) => { if (current) setD(data); }).catch((e) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [spec, retry, loading]);
  // Old links (/leaderboard/poker) and made-up game names land on the board's own address.
  useEffect(() => { if (!loading && window.location.pathname !== `/leaderboard/games/${spec.id}`) navigate(`/leaderboard/games/${spec.id}`, { replace: true }); }, [spec.id, loading]);
  const col = spec.cols.find((c) => c.key === sort.key) || spec.cols[0];
  const rows = d ? boardOrder(d.rows, col, sort.dir) : [];
  const open = (r) => navigate(r.id === d.me ? '/profile' : `/players/${r.id}`);
  return (
    <div className="screen leaderboard games" data-test="game-board">
      <div className="page-head board-head">
        <h1 className="display h2">Leader<span className="script neon-pink">board</span></h1>
        <details className="board-help">
          <summary>What counts?</summary>
          <div>{spec.help.map((p, i) => <p key={i}>{p}</p>)}</div>
        </details>
      </div>
      <BoardTabs value="games" />
      <div className="game-tabs" role="tablist" aria-label="Game">
        {games.map((g) => <button key={g.id} role="tab" aria-selected={g.id === spec.id} className={g.id === spec.id ? 'on' : ''} data-test={`game-tab-${g.id}`} onClick={() => navigate(`/leaderboard/games/${g.id}`)}>{g.label}</button>)}
        {spec.id === 'poker' && <button type="button" className="rh-link rh-board-link" onClick={() => navigate('/leaderboard/rare-hands')} data-test="rare-hands-link">Rare hands <span aria-hidden="true">→</span></button>}
      </div>
      {err ? <div className="row wrap"><p className="error" role="alert">{err}</p><button className="btn small" onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
        : !d ? <p className="muted" role="status">Loading…</p> : (
        <div className="board-scroll">
          {spec.id === 'poker' && <PokerWatches status={d.status} me={d.me} handle={handle} wide={wide} />}
          {spec.id === 'elhalo' && <HaloPodium leaders={d.status.leaders} me={d.me} handle={handle} wide={wide} />}
          {spec.id === 'foff' && <FoffRecords courses={d.status.courses} me={d.me} handle={handle} />}
          <BoardTable rows={rows} cols={spec.cols} sort={sort} onSort={(key) => setSort((s) => nextSort(s, key))} me={d.me} wide={wide} handle={handle} onOpen={open}
            empty={`Nobody has played ${spec.label} yet.`} />
        </div>
      )}
    </div>
  );
}
