// Bugs on the leaderboard: everyone's fights by kind and every bug number on file in one sortable table, with the
// strongest bug trainer on top, and one player's fights in detail. Fight totals come from server/battles.js (older
// records frozen at the first boot plus every fight logged since); the barn numbers from server/gameBoards.js.
import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { Paged, useWide } from './ui.jsx';
import { money } from './util.js';
import { useModes } from './modes/Modes.jsx';
import { familyHandle } from './modes/family.js';
import { compareBattles } from './battleRank.js';
import { BoardTabs, BoardTable, cash, plain, words } from './BoardTable.jsx';
import { boardOrder, nextSort } from './boardOrder.js';

export const BATTLE_KINDS = [['bout', 'Bouts', 'Barn bout'], ['wild', 'Wild', 'Wild bug'], ['raid', 'Raids', 'Mine battle'], ['circuit', 'Circuit', 'Circuit']];
const KIND = Object.fromEntries(BATTLE_KINDS.map(([k, , one]) => [k, one]));
const pctOf = (r) => (r.pct == null ? '—' : `${Math.round(r.pct * 100)}%`);
const wl = (r) => `${r.w}–${r.l}${r.d ? `–${r.d}` : ''}`;
const day = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayOnly = (t) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

/** A win-loss record, sorted by wins and then by how many fights it took. */
const record = (key, label, get) => ({ key, label, get: (r) => get(r).n, show: (r) => (get(r).n ? wl(get(r)) : '—'), compare: (a, b) => get(b).w - get(a).w || get(b).n - get(a).n });
const stat = (key, label) => plain(key, label, (r) => r.stats[key]);
const BUG_COLS = [
  { key: 'pct', label: 'Win %', get: (r) => r.total.pct, show: (r) => pctOf(r.total), compare: (a, b) => compareBattles(a, b) },
  record('fights', 'Fights', (r) => r.total),
  ...BATTLE_KINDS.map(([k, label]) => record(k, label, (r) => r.by[k])),
  words('level', 'Best bug', (r) => r.stats.level, (r) => (r.stats.bug ? `${r.stats.bug.name} · Lv ${r.stats.level}` : '—')),
  stat('bugs', 'Bugs'), stat('eggs', 'Eggs'), stat('graves', 'Graves'), stat('dex', 'Bugdex'), stat('gym', 'Gym'), stat('trades', 'Trades'),
  stat('stops', 'Stops'), stat('ribbons', 'Ribbons'), stat('cards', 'Cards'),
  words('champion', 'Rosette', (r) => (r.stats.champion ? 1 : 0), (r) => (r.stats.champion ? 'Holds it' : '—')),
  cash('net', 'Bug money', (r) => r.stats.net), cash('bouts', 'Bout money', (r) => r.stats.bouts), cash('bounties', 'Bounties', (r) => r.stats.bounties),
  cash('tradeNet', 'Trade money', (r) => r.stats.tradeNet), cash('circuitNet', 'Circuit money', (r) => r.stats.circuitNet), cash('pvpNet', 'Mine battle money', (r) => r.stats.pvpNet),
];

function Coverage({ coverage }) {
  return (
    <details className="board-help">
      <summary>What counts?</summary>
      <div>
        <p>Every finished bug fight: Barn bouts, wild bugs and other miners down the mine, and the Bug Circuit. Win % leaves out draws. A circuit draw goes to the home corner, so it is a loss.</p>
        <p>Fight-by-fight logging began {coverage?.liveSince ? dayOnly(coverage.liveSince) : 'with this update'}. Older totals come from each bug's own record: Barn bouts and mine fights for bugs still kept (a traded bug took its record with it; graves keep none), and every mine battle against another miner. Circuit fights were never counted before, so they start then.</p>
        <p>The table adds every other bug number on file: the barn, the Bugdex, the Circuit, trades and bug money. Tap a row for that player's fights.</p>
        <p>The strongest bug trainer owns the living hatched bug with the highest level, the same level that sets a bug's combat strength. Ties go to more training, then more wins. Eggs and dead bugs do not count.</p>
        <p>Older fights with details: the last 20 Barn bouts and mine battles against miners{coverage?.oldestDetail ? ` since ${dayOnly(coverage.oldestDetail)}` : ''}. Older wild-bug fights have totals only.</p>
      </div>
    </details>
  );
}

export function BugsBoard() {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const wide = useWide();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [sort, setSort] = useState({ key: 'pct', dir: 'desc' });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    document.title = "Bugs · Buffalo Bill's Academy";
    let current = true;
    setErr('');
    api('GET', '/battles').then((data) => { if (current) setD(data); }).catch((e) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [retry]);
  const col = BUG_COLS.find((c) => c.key === sort.key) || BUG_COLS[0];
  const rows = d ? boardOrder(d.rows, col, sort.dir) : [];
  return (
    <div className="screen leaderboard bugs" data-test="bugs-board">
      <div className="page-head board-head"><h1 className="display h2">Leader<span className="script neon-pink">board</span></h1><Coverage coverage={d?.coverage} /></div>
      <BoardTabs value="bugs" />
      {err ? <div className="row wrap"><p className="error" role="alert">{err}</p><button className="btn small" onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
        : !d ? <p className="muted" role="status">Loading…</p> : (
        <div className="board-scroll">
          {d.bugTrainers?.length ? <BugTrainers trainers={d.bugTrainers} me={d.me} handle={handle} wide={wide} /> : null}
          <BoardTable rows={rows} cols={BUG_COLS} sort={sort} onSort={(key) => setSort((s) => nextSort(s, key))} me={d.me} wide={wide} handle={handle}
            onOpen={(r) => navigate(`/leaderboard/bugs/${r.id}`)} empty="Nobody has a bug to their name yet." test="bugs-table" />
        </div>
      )}
    </div>
  );
}

/** The strongest bug trainer: the living hatched bug with the highest level. */
function BugTrainers({ trainers, me, handle, wide }) {
  return (
    <section className="bug-trainers" data-test="bug-trainers">
      <h2 className="bug-trainers-kicker">Strongest bug trainer</h2>
      <ol>
        {trainers.map((t, i) => {
          const rec = t.bug?.record;
          const recLine = rec ? `${rec.w}–${rec.l}${rec.d ? `–${rec.d}` : ''}` : '';
          return <li key={t.id}>
            <button type="button" className={`brow bug-trainer ${i === 0 ? 'champ' : ''} ${t.id === me ? 'me' : ''}`} data-test={`bug-trainer-${i}`} onClick={() => navigate(t.id === me ? '/profile' : `/players/${t.id}`)}>
              <span className="rank">{String(i + 1).padStart(2, '0')}</span>
              <Bust id={t.id} avatar={t.avatar} size={wide ? 44 : 32} still={!wide} />
              <span className="who-cell">
                <span className="nm">{handle(t.name)}</span>
                <span className="brk">{t.bug.name}{t.bug.speciesName && t.bug.speciesName !== t.bug.name ? ` · ${t.bug.speciesName}` : ''}</span>
              </span>
              <span className="bug-stat"><span className="bug-lvl">Lv {t.bug.level}</span>{recLine ? <span className="bug-rec">{recLine}</span> : null}</span>
            </button>
          </li>;
        })}
      </ol>
    </section>
  );
}

function Rewards({ b }) {
  const bits = [];
  if (b.cash) bits.push(<b key="c" className={b.cash > 0 ? 'pos' : 'neg'}>{money(b.cash, { sign: true })}</b>);
  if (b.xp) bits.push(<b key="x" className="xp">+{b.xp} XP</b>);
  if (b.pot && !b.cash) bits.push(<span key="p">pot {money(b.pot)}</span>);
  return bits.length ? <span className="bt-rew">{bits}</span> : null;
}

export function BattleDetail({ id }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const wide = useWide();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState('all');
  useEffect(() => {
    let current = true;
    setD(null); setErr('');
    api('GET', `/battles/${encodeURIComponent(id)}`).then((data) => { if (current) { setD(data); document.title = `${data.name}'s bug fights · Buffalo Bill's Academy`; } })
      .catch((e) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [id]);
  const history = d ? (kind === 'all' ? d.history : d.history.filter((b) => b.type === kind)) : [];
  const foe = (b) => (b.them.id ? `${handle(b.them.name)}'s ${b.them.bug?.name || 'bug'}` : b.them.bug?.name && !b.them.name.includes(b.them.bug.name) ? `${b.them.name} · ${b.them.bug.name}` : b.them.name);
  const lv = (bug) => (bug?.level ? ` Lv ${bug.level}` : '');
  return (
    <div className="screen leaderboard battles battle-detail" data-test="battle-detail">
      <div className="bd-head">
        <button className="linkish bd-back" onClick={() => navigate('/leaderboard/bugs')}>‹ Bugs</button>
        {d && <button className="linkish bd-profile" onClick={() => navigate(d.self ? '/profile' : `/players/${d.id}`)}>Profile ›</button>}
      </div>
      {err ? <p className="error" role="alert">{err}</p> : !d ? <p className="muted" role="status">Loading…</p> : (
        <>
          <div className="bd-who">
            <Bust id={d.id} avatar={d.avatar} size={wide ? 56 : 44} still={!wide} />
            <div className="bd-name"><h1 className="display h2">{handle(d.name)}</h1><span className="brk mono">{wl(d.total)} · {d.total.n} fight{d.total.n === 1 ? '' : 's'}</span></div>
            <span className="worth bd-pct" data-test="battle-detail-pct">{pctOf(d.total)}</span>
          </div>
          <div className="bd-kinds" role="tablist" aria-label="Kind of fight">
            {BATTLE_KINDS.map(([k, label]) => {
              const r = d.by[k];
              return <button key={k} role="tab" aria-selected={kind === k} className={`bd-kind ${kind === k ? 'on' : ''}`} data-test={`battle-detail-kind-${k}`} onClick={() => setKind(kind === k ? 'all' : k)}>
                <span className="label">{label}</span><span className="value">{pctOf(r)}</span><span className="sub">{wl(r)}</span>
              </button>;
            })}
          </div>
          <Paged items={history} rowH={wide ? 52 : 56} gap={0} className="bd-list" resetKey={kind}
            header={<div className="bd-list-head"><span>{kind === 'all' ? 'Fights' : KIND[kind]}</span><span className="muted">{history.length ? `${history.length} with details` : ''}</span></div>}
            empty={<p className="muted small" data-test="battle-detail-empty">{d.total.n ? 'No fight-by-fight details for these yet. New fights show up here.' : 'No bug fights yet.'}</p>}
            render={(b) => (
              <div className={`bt-row ${b.result}`} data-test="battle-history-row">
                <span className={`bt-res ${b.result}`} aria-label={b.result}>{b.result === 'won' ? 'W' : b.result === 'lost' ? 'L' : 'D'}</span>
                <span className="bt-main">
                  <span className="bt-line"><b>{b.bug?.name || 'No bug'}</b>{lv(b.bug)} <span className="muted">vs</span> {foe(b)}{lv(b.them.bug)}</span>
                  <span className="bt-meta">{KIND[b.type]}{b.note ? ` · ${b.note}` : ''} · {day(b.at)}{b.reason ? ` · ${b.reason === 'roid rage' ? 'roid rage' : 'walked off'}` : ''}</span>
                </span>
                <Rewards b={b} />
              </div>
            )} />
        </>
      )}
    </div>
  );
}
