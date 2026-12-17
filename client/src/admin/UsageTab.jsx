// The back office's Usage tab: who shows up, how often, for how long, where the time goes, and who drifted off.
// Everything comes from /api/admin/usage-metrics (server/admin/usage.js). Each number says where it comes from:
// "since …" numbers were rebuilt from data the game already kept; "from deploy" ones only count from this version on.
import React, { useMemo, useState } from 'react';
import { useLoad, Seg, Kpi, Panel, Grid, ago, day, when, dur } from './AdminPage.jsx';
import { Bars, HBars, Lines, Stacked, Heatmap, Spark, SRC_COLORS } from './charts.jsx';

const AREA = { poker: 'Poker', blackjack: 'Blackjack', mines: 'Acid Mines', golf: 'Foff golf', slots: 'Slots', store: 'Store', barn: 'Barn', faun: 'Faun', risk: 'Risk bets', invest: 'Invest', room: 'Bunkhouse', lobby: 'Lobby / profile',
  scum: 'SCUM', elhalo: 'El Halo', colonia: 'Colonia', throwdown: 'Throwdown', party: 'Party', bichos: 'Bichos', profile: 'Profile', tourney: 'Tourney', other: 'Other' };
const AREA_COLORS = { ...SRC_COLORS, faun: SRC_COLORS.fawn, lobby: '#8a7a84', room: '#c79bd6', profile: '#8a7a84', tourney: '#ffd27a', elhalo: '#ff8fd0', colonia: '#9fd3ff', throwdown: '#ff9a6a', party: '#ffe08a', bichos: '#7fe0a0' };
const RANGES = [['7', '7d'], ['30', '30d'], ['90', '90d'], ['all', 'All']];
const SUBS = [['overview', 'Overview'], ['time', 'Time'], ['pages', 'Where'], ['games', 'Games'], ['retention', 'Retention'], ['people', 'People'], ['patterns', 'Patterns'], ['visits', 'Visits']];
const n1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('en-US'));
const pc = (v) => (v == null ? '—' : n1(v) + '%');
const dd = (d) => (d ? d.slice(5).replace('-', '/') : '—');
const vs = (cur, prev, f = n1) => (prev == null ? null : 'prev ' + f(prev) + (prev ? ' · ' + (cur >= prev ? '+' : '−') + Math.abs(Math.round((100 * (cur - prev)) / prev)) + '%' : ''));
const sinceLabel = (t) => (t ? 'since ' + day(t) : 'from deploy');

/** Where a number comes from: rebuilt from old data, recorded from this deploy, or only a recent window. */
function Src({ k, t }) {
  const label = k === 'deploy' ? (t ? 'tracked since ' + day(t) : 'from deploy') : k === 'partial' ? 'recent logs only' : t ? 'since ' + (typeof t === 'number' ? day(t) : dd(t)) : 'backfilled';
  return <small className={'bo-src bo-src-' + k} title={k === 'deploy' ? 'Counts only from the version that added it' : k === 'partial' ? 'Only the newest records survive' : 'Rebuilt from data the game already kept'}>{label}</small>;
}

export default function UsageTab({ pick, legacy }) {
  const [range, setRange] = useState('30');
  const [ex, setEx] = useState(false);
  const [sub, setSub] = useState('overview');
  const [who, setWho] = useState(null);
  const { data: u, error, loading } = useLoad('/admin/usage-metrics?range=' + range + (ex ? '&ex=1' : ''));
  return (
    <div className="bo-tab bo-usage">
      <div className="bo-toolbar wrap">
        <Seg value={sub} onChange={(s) => { setSub(s); setWho(null); }} opts={SUBS} />
        <span className="grow" />
        <label className="bo-check small"><input type="checkbox" checked={ex} onChange={(e) => setEx(e.target.checked)} /> Hide admins</label>
        <Seg value={range} onChange={setRange} opts={RANGES} />
      </div>
      {error && <p className="neg">{error.message}</p>}
      {!u && loading && <p className="muted small bo-empty">Counting heads…</p>}
      {u && <>
        {sub === 'overview' && <Overview u={u} />}
        {sub === 'time' && <Time u={u} />}
        {sub === 'pages' && <Where u={u} />}
        {sub === 'games' && <Games u={u} />}
        {sub === 'retention' && <Retention u={u} onPick={(id) => { setSub('people'); setWho(id); }} />}
        {sub === 'people' && (who ? <PersonDrill id={who} range={range} onBack={() => setWho(null)} pick={pick} /> : <People u={u} onPick={setWho} />)}
        {sub === 'patterns' && <Patterns u={u} />}
        {sub === 'visits' && <Visits v={legacy} pick={pick} />}
        <p className="muted small bo-note">{dd(u.from)} – {dd(u.to)} · Denver days{u.excluded ? ' · ' + u.excluded + ' admin hidden' : ''} · activity {sinceLabel(u.coverage.activitySince && Date.parse(u.coverage.activitySince + 'T12:00:00Z'))} · visits {sinceLabel(u.coverage.visitsSince)} · page views & foreground time {u.coverage.trackedSince ? 'since ' + day(u.coverage.trackedSince) : 'start with this deploy'}</p>
      </>}
    </div>
  );
}

function every(n) { return n > 60 ? 14 : n > 20 ? 5 : 1; }

function Overview({ u }) {
  const k = u.kpis, labels = u.daily.map((d) => dd(d.day)), ev = every(labels.length);
  return <>
    <div className="bo-kpis">
      <Kpi label="Total players" value={k.totalUsers} sub={k.signedIn + ' signed in · ' + k.guests + ' guests'} />
      <Kpi label="Active today" value={k.dauToday} sub={'WAU ' + k.wau + ' · MAU ' + k.mau} />
      <Kpi label="Stickiness" value={pc(k.stickiness)} sub={'DAU ÷ MAU · avg ' + pc(k.avgStickiness)} />
      <Kpi label="Avg daily active" value={n1(k.avgDau)} sub={vs(k.avgDau, k.prevAvgDau) || 'this range'} />
      <Kpi label="Active in range" value={k.uniqueActive} sub={'of ' + k.totalUsers + ' players'} />
      <Kpi label="New players" value={k.newUsers} sub={vs(k.newUsers, k.prevNewUsers) || 'this range'} />
    </div>
    <div className="bo-cols">
      <Panel title="Active players" right={<span className="bo-legend-inline"><i style={{ background: 'var(--amber)' }} />DAU <i style={{ background: 'var(--teal)' }} />WAU <i style={{ background: 'var(--coral)' }} />MAU <Src k="backfill" t={u.coverage.activitySince} /></span>} className="bo-wide">
        <Lines labels={labels} every={ev} height={150} series={[{ key: 'mau', label: 'MAU', color: 'var(--coral)', values: u.daily.map((d) => d.mau) }, { key: 'wau', label: 'WAU', color: 'var(--teal)', values: u.daily.map((d) => d.wau) }, { key: 'dau', label: 'DAU', color: 'var(--amber)', values: u.daily.map((d) => d.dau) }]} />
      </Panel>
      <Panel title="New vs returning" right={<span className="bo-legend-inline"><i style={{ background: 'var(--amber)' }} />new <i style={{ background: 'var(--teal)' }} />returning</span>}>
        <Stacked rows={u.daily.map((d) => ({ label: dd(d.day), title: d.day, parts: { returning: d.returning, new: d.new } }))} keys={['returning', 'new']} colors={{ returning: 'var(--teal)', new: 'var(--amber)' }} every={ev} height={120} />
      </Panel>
      <Panel title="Sign-ups and total players" right={<small className="muted">{u.daily.length ? u.daily[u.daily.length - 1].totalUsers + ' total' : ''}</small>}>
        <Bars data={u.daily.map((d) => ({ label: dd(d.day), value: d.signups, title: d.day + ': ' + d.signups + ' sign-ups · ' + d.totalUsers + ' players total' }))} height={110} every={ev} color="var(--amber)" />
      </Panel>
      <Panel title="Stickiness (DAU ÷ MAU)">
        <Bars data={u.daily.map((d) => ({ label: dd(d.day), value: d.stickiness, title: d.day + ': ' + d.stickiness + '% (' + d.dau + ' / ' + d.mau + ')' }))} height={110} every={ev} color="var(--coral)" fmt={(v) => Math.round(v) + '%'} />
      </Panel>
      <Panel title="Recorded actions per day" right={<Src k="backfill" t={u.coverage.activitySince} />}>
        <Bars data={u.daily.map((d) => ({ label: dd(d.day), value: d.actions, title: d.day + ': ' + d.actions + ' money moves, hands, shifts and fights' }))} height={110} every={ev} />
      </Panel>
    </div>
  </>;
}

function Time({ u }) {
  const k = u.kpis, t = u.timeDaily, ev = every(t.length);
  const keys = [...new Set(t.flatMap((d) => Object.keys(d.areas)))];
  return <>
    <div className="bo-kpis">
      <Kpi label="Per player per day" value={dur(k.medianPerUserDayMs)} sub={'median · avg ' + dur(k.avgPerUserDayMs)} />
      <Kpi label="Visits per player-day" value={n1(k.sessionsPerUserDay)} sub={k.visits + ' visits'} />
      <Kpi label="Visit length" value={dur(k.medianVisitMs)} sub={'median · avg ' + dur(k.avgVisitMs)} />
      <Kpi label="Site time" value={dur(k.totalMs)} sub={'avg ' + dur(k.avgDailyMs) + '/day' + (k.prevTotalMs != null ? ' · prev ' + dur(k.prevTotalMs) : '')} />
      <Kpi label="On phones" value={pc(k.mobileShare)} sub="share of time" />
    </div>
    <p className="muted small bo-note">Visit time is open time the server saw ({sinceLabel(u.coverage.visitsSince)}): requests 15 min apart are one visit, each counts at most 2 min, so a tab left open and polling still counts. Medians are the honest number. Foreground time below counts only a visible tab someone touched in the last 90 s.</p>
    <div className="bo-kpis">
      <Kpi label="Foreground / player-day" value={k.trackedPerUserDayMs ? dur(k.trackedMedianPerUserDayMs) : '—'} sub={k.trackedPerUserDayMs ? 'median · avg ' + dur(k.trackedPerUserDayMs) : 'starts with this deploy'} />
      <Kpi label="Sessions" value={k.trackedSessions || '—'} sub={k.trackedSessions ? 'median ' + dur(k.trackedMedianSessionMs) + ' · avg ' + dur(k.trackedAvgSessionMs) : 'from deploy'} />
      <Kpi label="Page views" value={k.pageViews || '—'} sub="from deploy" />
      <Kpi label="Foreground total" value={k.trackedMs ? dur(k.trackedMs) : '—'} sub="from deploy" />
    </div>
    <div className="bo-cols">
      <Panel title="Site time per day, by area" right={<Src k="backfill" t={u.coverage.visitsSince} />} className="bo-wide">
        <Stacked rows={t.map((d) => ({ label: dd(d.day), title: d.day, parts: d.areas }))} keys={keys} colors={AREA_COLORS} names={AREA} every={ev} height={140} fmt={dur} />
      </Panel>
      <Panel title="Time per active player" right={<Src k="backfill" t={u.coverage.visitsSince} />}>
        <Bars data={t.map((d) => ({ label: dd(d.day), value: d.perUser, title: d.day + ': ' + dur(d.perUser) + ' avg over ' + d.users + ' players' }))} height={110} every={ev} fmt={dur} color="var(--amber)" />
      </Panel>
      <Panel title="Visits per day">
        <Bars data={t.map((d) => ({ label: dd(d.day), value: d.visits, title: d.day + ': ' + d.visits + ' visits, avg ' + dur(d.avgVisit) }))} height={110} every={ev} />
      </Panel>
      <Panel title="Foreground time per day" right={<Src k="deploy" t={u.coverage.trackedSince} />}>
        {k.trackedMs ? <Bars data={t.map((d) => ({ label: dd(d.day), value: d.trackedMs, title: d.day + ': ' + dur(d.trackedMs) + ' · ' + d.trackedUsers + ' players · ' + d.views + ' views' }))} height={110} every={ev} fmt={dur} color="var(--coral)" /> : <p className="muted small bo-empty">Fills in once people play on this version.</p>}
      </Panel>
    </div>
  </>;
}

function Where({ u }) {
  const total = u.areas.reduce((a, x) => a + x.ms, 0);
  const tops = (key) => u.routes.filter((r) => r[key]).sort((a, b) => b[key] - a[key]).slice(0, 8);
  return <div className="bo-cols">
    <Panel title="Where the time goes" right={<span>{dur(total)} <Src k="backfill" t={u.coverage.visitsSince} /></span>}>
      {u.areas.length ? <HBars rows={u.areas.map((a) => ({ key: a.area, label: AREA[a.area] || a.area, value: Math.round(a.ms / 60000), color: AREA_COLORS[a.area] || 'var(--teal)', sub: a.share + '%' }))} fmt={(v) => dur(v * 60000)} /> : <p className="muted small bo-empty">No visits in this range.</p>}
    </Panel>
    <Panel title="Entry pages" right={<Src k="deploy" t={u.coverage.trackedSince} />}>
      {tops('entries').length ? <HBars rows={tops('entries').map((r) => ({ key: r.route, label: r.route, value: r.entries, color: 'var(--teal)' }))} fmt={(v) => v} /> : <p className="muted small bo-empty">From deploy.</p>}
    </Panel>
    <Panel title="Exit pages" right={<Src k="deploy" t={u.coverage.trackedSince} />}>
      {tops('exits').length ? <HBars rows={tops('exits').map((r) => ({ key: r.route, label: r.route, value: r.exits, color: 'var(--coral)' }))} fmt={(v) => v} /> : <p className="muted small bo-empty">From deploy.</p>}
    </Panel>
    <Panel title="Pages" className="bo-wide" right={<Src k="deploy" t={u.coverage.trackedSince} />}>
      <Grid compact rowKey={(r) => r.route} rows={u.routes} initial={{ k: 'ms', dir: -1 }} empty="Page views start counting with this deploy."
        cols={[{ k: 'route', label: 'Page', fmt: (v, r) => <span className="bo-name"><b className="num">{v}</b><small className="muted">{AREA[r.area] || r.area}</small></span> }, { k: 'ms', label: 'Time', r: 1, fmt: dur }, { k: 'views', label: 'Views', r: 1 }, { k: 'users', label: 'Players', r: 1 }, { k: 'entries', label: 'Entry', r: 1 }, { k: 'exits', label: 'Exit', r: 1 }]} />
    </Panel>
  </div>;
}

function Games({ u }) {
  const g = u.engagement;
  return <>
    <div className="bo-cards">{g.map((s) => (
      <div key={s.key} className="bo-panel bo-spark-card">
        <header><h3>{s.label}</h3>{s.note ? <Src k="partial" /> : null}</header>
        <div className="bo-spark-nums"><b className="num">{s.total.toLocaleString('en-US')}</b><small className="muted">{s.users ? s.users + ' players · ' : ''}{n1(s.total / Math.max(1, s.byDay.length))}/day</small></div>
        <Spark values={s.byDay} color="var(--teal)" />
      </div>))}
    </div>
    {!g.length && <p className="muted small bo-empty">Nothing played in this range.</p>}
    <p className="muted small bo-note">Read straight from the games' own records (money ledger, blackjack and mine events, bug fights, poker table logs). Poker counts only reach as far back as each table's last 300 log lines.</p>
  </>;
}

function Retention({ u, onPick }) {
  const o = u.retention.overall;
  const cell = (r) => (r.of ? <span className="bo-ret" style={{ background: 'rgba(46, 230, 214, ' + (0.06 + 0.6 * (r.pct || 0) / 100).toFixed(2) + ')' }} title={r.n + ' of ' + r.of}>{Math.round(r.pct)}%</span> : <span className="muted">·</span>);
  return <>
    <div className="bo-kpis">
      <Kpi label="Day 1" value={pc(o.d1.pct)} sub={o.d1.n + ' of ' + o.d1.of + ' came back next day'} />
      <Kpi label="Day 7" value={pc(o.d7.pct)} sub={o.d7.n + ' of ' + o.d7.of} />
      <Kpi label="Day 30" value={pc(o.d30.pct)} sub={o.d30.n + ' of ' + o.d30.of} />
      <Kpi label="First week" value={pc(o.w1.pct)} sub="back any day 1–7" />
      <Kpi label="Gone quiet" value={u.quiet.length} sub="14+ days since last seen" />
    </div>
    <div className="bo-cols bo-cols-wide">
      <Panel title="Cohorts by first week" right={<Src k="backfill" t={u.coverage.activitySince} />}>
        <Grid compact rowKey={(r) => r.week} rows={u.retention.cohorts} cols={[{ k: 'week', label: 'Week of', fmt: (v, r) => <span title={r.names.join(', ')}>{dd(v)}</span> }, { k: 'size', label: 'Players', r: 1 },
          { k: 'd1', label: 'D1', r: 1, val: (r) => r.d1.pct ?? -1, fmt: cell }, { k: 'w1', label: 'Wk 1', r: 1, val: (r) => r.w1.pct ?? -1, fmt: cell }, { k: 'd7', label: 'D7', r: 1, val: (r) => r.d7.pct ?? -1, fmt: cell }, { k: 'd30', label: 'D30', r: 1, val: (r) => r.d30.pct ?? -1, fmt: cell }]} />
      </Panel>
      <Panel title="Gone quiet" right={<small className="muted">everyone's last-seen is under People</small>}>
        <Grid compact rows={u.quiet} onRow={(r) => onPick(r.id)} initial={{ k: 'daysSince', dir: 1 }} empty="Nobody has wandered off."
          cols={[{ k: 'name', label: 'Player', fmt: (v) => <b>{v}</b> }, { k: 'daysSince', label: 'Away', r: 1, fmt: (v) => v + 'd' }, { k: 'lastDay', label: 'Last day', r: 1, fmt: dd }, { k: 'activeDaysAll', label: 'Days played', r: 1 }, { k: 'topArea', label: 'Liked', fmt: (v) => AREA[v] || v || '—' }]} />
      </Panel>
    </div>
  </>;
}

function People({ u, onPick }) {
  return <div className="bo-fill bo-tab-inner">
    <Grid compact rows={u.people} onRow={(r) => onPick(r.id)} initial={{ k: 'lastSeen', dir: -1 }}
      cols={[{ k: 'name', label: 'Player', fmt: (v, r) => <span className="bo-name"><b>{v}</b><small className="muted">{r.kind}</small></span> },
        { k: 'lastSeen', label: 'Last seen', r: 1, val: (r) => r.lastSeen || 0, fmt: (v, r) => (v ? ago(v, u.now) : dd(r.lastDay)) },
        { k: 'activeDays', label: 'Days', r: 1 }, { k: 'activeDaysAll', label: 'All days', r: 1 }, { k: 'streak', label: 'Streak', r: 1 },
        { k: 'visits', label: 'Visits', r: 1 }, { k: 'perDay', label: 'Time/day', r: 1, fmt: dur }, { k: 'ms', label: 'Time', r: 1, fmt: dur },
        { k: 'trackedPerDay', label: 'Fg/day', r: 1, fmt: (v) => (v ? dur(v) : <span className="muted">·</span>) }, { k: 'views', label: 'Views', r: 1, fmt: (v) => v || <span className="muted">·</span> },
        { k: 'mobileShare', label: 'Phone', r: 1, val: (r) => r.mobileShare ?? -1, fmt: (v) => (v == null ? <span className="muted">·</span> : Math.round(v) + '%') },
        { k: 'topArea', label: 'Favorite', fmt: (v) => AREA[v] || v || '—' }]} />
  </div>;
}

function PersonDrill({ id, range, onBack, pick }) {
  const { data: d, error } = useLoad('/admin/usage-metrics/players/' + encodeURIComponent(id) + '?range=' + range);
  if (error) return <p className="neg">{error.message}</p>;
  if (!d) return <p className="muted small bo-empty">Looking them up…</p>;
  const p = d.person, ev = every(d.daily.length);
  return <>
    <div className="bo-toolbar"><button className="bo-btn" onClick={onBack}>← Everyone</button><h3 className="bo-who">{p.name}</h3><span className="grow" /><button className="bo-btn" onClick={() => pick(id)}>Full profile</button></div>
    <div className="bo-kpis">
      <Kpi label="Last seen" value={p.lastSeen ? ago(p.lastSeen) : dd(p.lastDay)} sub={p.lastSeen ? when(p.lastSeen) : ''} />
      <Kpi label="Days played" value={p.activeDays} sub={p.activeDaysAll + ' all time · since ' + dd(p.firstDay)} />
      <Kpi label="Streak" value={p.streak + 'd'} sub={'best ' + p.bestStreak + 'd'} />
      <Kpi label="Time per day" value={dur(p.perDay)} sub={p.visits + ' visits · ' + dur(p.ms) + ' total'} />
      <Kpi label="Foreground/day" value={p.trackedPerDay ? dur(p.trackedPerDay) : '—'} sub={p.views ? p.views + ' page views' : 'from deploy'} />
      <Kpi label="On a phone" value={pc(p.mobileShare)} sub={AREA[p.topArea] ? 'favorite: ' + AREA[p.topArea] : ''} />
    </div>
    <div className="bo-cols">
      <Panel title="Days" className="bo-wide" right={<small className="muted">bars: open time · dots: active</small>}>
        <Bars data={d.daily.map((x) => ({ label: dd(x.day), value: Math.round(x.ms / 60000), color: x.active ? 'var(--amber)' : 'rgba(251,244,234,.15)', title: x.day + ': ' + (x.active ? 'active · ' : 'away · ') + dur(x.ms) + ' · ' + x.visits + ' visits · ' + x.actions + ' actions' + (x.trackedMs ? ' · fg ' + dur(x.trackedMs) : '') }))} height={100} every={ev} fmt={(v) => dur(v * 60000)} />
        <div className="bo-dots">{d.daily.map((x) => <i key={x.day} className={x.active ? 'on' : ''} title={x.day} />)}</div>
      </Panel>
      <Panel title="Where they spend it">
        {Object.keys(p.areas).length ? <HBars rows={Object.entries(p.areas).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: AREA[k] || k, value: Math.round(v / 60000), color: AREA_COLORS[k] || 'var(--teal)' }))} fmt={(v) => dur(v * 60000)} /> : <p className="muted small bo-empty">No visits in range.</p>}
      </Panel>
      <Panel title="When">
        <Heatmap grid={d.heat} rows={d.dows} fmt={dur} />
      </Panel>
      <Panel title="What they did">
        {d.engagement.length ? <ul className="bo-subs bo-subs-2">{d.engagement.slice(0, 14).map((s) => <li key={s.key}><span>{s.label}</span><b className="num">{s.total.toLocaleString('en-US')}</b></li>)}</ul> : <p className="muted small bo-empty">Nothing recorded in range.</p>}
      </Panel>
      <Panel title="Pages" right={<Src k="deploy" />}>
        {d.routes.length ? <HBars rows={d.routes.map((r) => ({ key: r.route, label: r.route, value: Math.round(r.ms / 60000), color: AREA_COLORS[r.area] || 'var(--teal)', sub: r.views + ' views' }))} fmt={(v) => dur(v * 60000)} /> : <p className="muted small bo-empty">From deploy.</p>}
      </Panel>
      <Panel title="Recent visits" className="bo-wide">
        {d.visits.length ? <ul className="bo-feed">{d.visits.map((v, i) => <li key={i}><span className="muted num">{when(v.s)}</span><span className="ell">{dur(v.e - v.s)} open · {dur(v.ms)} counted <small className="muted">{Object.entries(v.areas).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, ms]) => (AREA[k] || k) + ' ' + dur(ms)).join(', ')}</small></span><small className="muted r">{v.dev}</small></li>)}</ul> : <p className="muted small bo-empty">No visits in range.</p>}
      </Panel>
    </div>
  </>;
}

function Patterns({ u }) {
  const [mode, setMode] = useState('acts');
  const grid = mode === 'time' ? u.heat.time : mode === 'acts' ? u.heat.acts : u.heat.tracked;
  const mobileDays = u.timeDaily.map((d) => ({ label: dd(d.day), value: d.ms ? Math.round((100 * d.mobileMs) / d.ms) : 0, title: d.day + ': ' + (d.ms ? Math.round((100 * d.mobileMs) / d.ms) : 0) + '% of time on phones' }));
  const busiest = useMemo(() => { const flat = []; grid.forEach((row, d) => row.forEach((v, h) => flat.push({ d, h, v }))); return flat.sort((a, b) => b.v - a.v).slice(0, 5).filter((x) => x.v); }, [grid]);
  const hl = (h) => (h === 0 ? '12a' : h < 12 ? h + 'a' : h === 12 ? '12p' : (h - 12) + 'p');
  const fmt = mode === 'acts' ? (v) => v + ' actions' : dur;
  return <div className="bo-cols">
    <Panel title="When people play" className="bo-wide" right={<span className="bo-toolbar"><Seg value={mode} onChange={setMode} opts={[['acts', 'Actions'], ['time', 'Open time'], ['tracked', 'Foreground']]} />{mode === 'tracked' ? <Src k="deploy" t={u.coverage.trackedSince} /> : <Src k="backfill" t={mode === 'time' ? u.coverage.visitsSince : u.coverage.activitySince} />}</span>}>
      <Heatmap grid={grid} rows={u.heat.dows} fmt={fmt} color={mode === 'acts' ? '242, 198, 90' : mode === 'tracked' ? '255, 111, 125' : '46, 230, 214'} />
      <p className="muted small bo-note">Busiest: {busiest.map((x) => u.heat.dows[x.d] + ' ' + hl(x.h)).join(' · ') || '—'} (Denver time)</p>
    </Panel>
    <Panel title="Devices" right={<small className="muted">{pc(u.kpis.mobileShare)} of time on phones</small>}>
      {u.devices.length ? <HBars rows={u.devices.map((d) => ({ key: d.device, label: d.device, value: Math.round(d.ms / 60000), color: d.mobile ? 'var(--coral)' : 'var(--teal)', sub: d.users + ' players · ' + d.visits + ' visits' }))} fmt={(v) => dur(v * 60000)} /> : <p className="muted small bo-empty">No visits in range.</p>}
    </Panel>
    <Panel title="Phone share by day">
      <Bars data={mobileDays} height={110} every={every(mobileDays.length)} color="var(--coral)" fmt={(v) => v + '%'} />
    </Panel>
  </div>;
}

/** The live feed that was the old Usage tab's "Visits" view: last 40 visits with where from and what device. */
function Visits({ v, pick }) {
  if (!v) return <p className="muted small bo-empty">No visits yet.</p>;
  return <>
    <div className="bo-kpis">
      <Kpi label="Sign-ins tracked" value={v.logins} sub={Object.entries(v.loginHow || {}).map(([k, n]) => k + ' ' + n).join(' · ') || '—'} />
      <Kpi label="Live sessions" value={v.sessionsActive} sub="signed-in cookies" />
      <Kpi label="Visits tracked" value={v.visits} sub="15 min gap = new visit · all time" />
    </div>
    {v.recentVisits.length ? <ul className="bo-feed bo-visits">{v.recentVisits.map((x, i) => (
      <li key={i} onClick={() => pick(x.p)}><span className="muted num">{when(x.s)}</span>
        <span className="ell"><b>{x.name}</b> · {dur(x.e - x.s)} · {x.location} <small className="muted num">{x.ip} · {x.dev}</small><small className="muted"> {Object.entries(x.areas || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, ms]) => (AREA[k] || k) + ' ' + dur(ms)).join(', ')}</small></span>
        <span className="num muted">{x.n} req</span></li>))}</ul> : <p className="muted small bo-empty">No tracked visits yet.</p>}
  </>;
}
