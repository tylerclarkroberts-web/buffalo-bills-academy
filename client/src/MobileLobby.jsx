import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, signOut, useSession } from './api.js';
import { createPortal } from 'react-dom';
import { navigate, rememberTable, goToMines } from './App.jsx';
import { Mark, VENUE } from './theme.jsx';
import { Bust } from './avatar/Bust.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { GrandCicada } from './avatar/GrandCicada.jsx';
import { CasiRoach } from './avatar/CasiRoach.jsx';
import { ModeToggles, useModes } from './modes/Modes.jsx';
import { displayTableName, familyHandle, FAMILY_GAME } from './modes/family.js';
import { money } from './util.js';
import { PromptnessBanners } from './PromptnessProgress.jsx';
import { PokerStatusBar } from './PokerStatusBar.jsx';
import { PokerPlinkoModal } from './PokerPlinkoModal.jsx';
import { InviteGate } from './NotifyCard.jsx';
import './mobile-lobby.css';
const HoofSocialModule = React.lazy(() => import('./HoofSocial.jsx').then((m) => ({ default: m.HoofSocialModule })));
import { BunkmeisterHeaderPill } from './audio/BunkmeisterPlayer.jsx';

function fmtWait(ms) {
  if (!Number.isFinite(ms) || ms < 60_000) return 'now';
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function fmtSigned(n) {
  const v = Number(n) || 0;
  if (v > 0) return `+${money(v)}`;
  if (v < 0) return `-${money(Math.abs(v))}`;
  return money(0);
}

function WatchBadge({ which, size = 20 }) {
  if (which === 'roly') {
    return (
      <span className="ml-watch" title="Wearing the Roly Polyex" data-test="ml-watch-roly">
        <RolyPolyex size={size} strap={false} glint={false} mini />
      </span>
    );
  }
  if (which === 'cicada') {
    return (
      <span className="ml-watch" title="Wearing the Grand Cicada" data-test="ml-watch-cicada">
        <GrandCicada size={size} strap={false} glint={false} mini />
      </span>
    );
  }
  if (which === 'roach') {
    return (
      <span className="ml-watch roach" title="Wearing the Casi-roach" data-test="ml-watch-roach">
        <CasiRoach size={size} strap={false} glint={false} mini />
      </span>
    );
  }
  return null;
}

const DockIcons = {
  up: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  pub: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  games: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="7" width="18" height="10" rx="5" />
      <path d="M8 10v4M6 12h4M15.5 11h.01M17.5 13h.01" />
    </svg>
  ),
  pro: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.5 5.5l4 4L9 19l-4.5.5.5-4.5z" />
      <path d="M12 8l4 4" />
    </svg>
  ),
};

function MobileAccountMenu({ me, onGo }) {
  const { safe: family } = useModes();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', off);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  const go = (to) => { setOpen(false); onGo(to); };
  const myName = family ? familyHandle(me.name) : me.name;

  return (
    <div className="ml-acct-wrap" ref={box}>
      <button
        type="button"
        className={`ml-bank${open ? ' on' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        data-test="ml-account-pill"
      >
        <b>{money(me.bankroll)}</b>
        <span className="ml-bank-av">
          <Bust id={me.id} avatar={me.avatar} size={28} still />
        </span>
      </button>
      {open && (
        <div className="ml-acct-menu" role="menu">
          <div className="ml-acct-head">
            <b className="ell">{myName}</b>
            <span>Net worth <em>{money(me.worth?.total ?? me.bankroll)}</em></span>
          </div>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/profile')}>Profile<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/briefcase')}>Briefcase<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/profile/face')}>Change avatar<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/room')}>My House<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/leaderboard/poker')}>Leaderboard<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/tourney')}>Tourney<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/invest')}>Invest<span>›</span></button>
          <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/new')}>Start a table<span>+</span></button>
          {me.admin && <button type="button" role="menuitem" className="ml-acct-item" onClick={() => go('/admin')}>Back office<span>›</span></button>}
          <div className="ml-acct-modes">
            <span>Modes</span>
            <ModeToggles />
          </div>
          <button type="button" role="menuitem" className="ml-acct-item out" onClick={async () => { setOpen(false); await signOut(); navigate('/'); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}

export function MobileLeaderboard({ me, compact = false, controls = null }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const [board, setBoard] = useState('poker'); // 'poker' | 'money'
  const [pokerData, setPokerData] = useState(null);
  const [moneyData, setMoneyData] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      api('GET', '/games/poker').then((d) => { if (alive) setPokerData(d); }).catch(() => {});
      api('GET', '/leaderboard').then((d) => { if (alive) setMoneyData(d); }).catch(() => {});
    };
    load();
    const onFocus = () => { if (!document.hidden) load(); };
    window.addEventListener('focus', onFocus);
    return () => { alive = false; window.removeEventListener('focus', onFocus); };
  }, [me?.id]);

  const rows = useMemo(() => {
    if (board === 'poker') {
      const list = pokerData?.rows || [];
      if (!list.length) return [];
      const st = pokerData?.status || {};
      const first = list[0];
      const second = list.length > 1 ? list[1] : null;
      const last = list.length > 2 ? list[list.length - 1] : null;
      const watchFor = (r, pos) => {
        if (r.avatar?.watch) return r.avatar.watch;
        if (st.holder?.id === r.id) return 'roly';
        if (st.second?.id === r.id) return 'cicada';
        if (st.last?.id === r.id) return 'roach';
        if (pos === 'first' && (r.stats?.net ?? 0) > 0) return 'roly';
        if (pos === 'second' && (r.stats?.net ?? 0) > 0) return 'cicada';
        if (pos === 'last') return 'roach';
        return null;
      };
      const out = [];
      if (first) out.push({ row: first, rank: 1, pos: 'first', watch: watchFor(first, 'first'), value: fmtSigned(first.stats?.net ?? 0), tone: (first.stats?.net ?? 0) > 0 ? 'pos' : (first.stats?.net ?? 0) < 0 ? 'neg' : '' });
      if (second) out.push({ row: second, rank: 2, pos: 'second', watch: watchFor(second, 'second'), value: fmtSigned(second.stats?.net ?? 0), tone: (second.stats?.net ?? 0) > 0 ? 'pos' : (second.stats?.net ?? 0) < 0 ? 'neg' : '' });
      if (last) out.push({ row: last, rank: list.length, pos: 'last', gap: list.length > 3, watch: watchFor(last, 'last'), value: fmtSigned(last.stats?.net ?? 0), tone: (last.stats?.net ?? 0) > 0 ? 'pos' : (last.stats?.net ?? 0) < 0 ? 'neg' : '' });
      return out;
    }
    const list = moneyData?.rows || [];
    if (!list.length) return [];
    const first = list[0];
    const second = list.length > 1 ? list[1] : null;
    const last = list.length > 2 ? list[list.length - 1] : null;
    const out = [];
    if (first) out.push({ row: first, rank: 1, pos: 'first', watch: first.avatar?.watch || null, value: money(first.total), tone: '' });
    if (second) out.push({ row: second, rank: 2, pos: 'second', watch: second.avatar?.watch || null, value: money(second.total), tone: '' });
    if (last) out.push({ row: last, rank: list.length, pos: 'last', gap: list.length > 3, watch: last.avatar?.watch || null, value: money(last.total), tone: '' });
    return out;
  }, [board, pokerData, moneyData]);

  const loading = board === 'poker' ? !pokerData : !moneyData;

  return (
    <section className={compact ? "ml-lb-sec ml-lb-compact" : "ml-lb-sec"} data-test="ml-leaderboard">
      {compact ? (controls ? createPortal(
        <div className="ml-lb-ctrls">
          <div className="ml-lb-seg" role="tablist" aria-label="Leaderboard mode">
            <button type="button" role="tab" aria-selected={board === 'poker'} className={board === 'poker' ? 'on' : ''} onClick={() => setBoard('poker')} data-test="ml-lb-tab-poker">Poker</button>
            <button type="button" role="tab" aria-selected={board === 'money'} className={board === 'money' ? 'on' : ''} onClick={() => setBoard('money')} data-test="ml-lb-tab-money">Net</button>
          </div>
          <button
            type="button"
            className="ml-lb-full"
            onClick={() => navigate(board === 'poker' ? '/leaderboard/poker' : '/leaderboard')}
            data-test="ml-lb-full"
          >
            Full →
          </button>
        </div>
      , controls) : null) : (
      <div className="ml-lb-hd">
        <h2>Leaderboard</h2>
        <div className="ml-lb-ctrls">
          <div className="ml-lb-seg" role="tablist" aria-label="Leaderboard mode">
            <button type="button" role="tab" aria-selected={board === 'poker'} className={board === 'poker' ? 'on' : ''} onClick={() => setBoard('poker')} data-test="ml-lb-tab-poker">Poker</button>
            <button type="button" role="tab" aria-selected={board === 'money'} className={board === 'money' ? 'on' : ''} onClick={() => setBoard('money')} data-test="ml-lb-tab-money">Net</button>
          </div>
          <button
            type="button"
            className="ml-lb-full"
            onClick={() => navigate(board === 'poker' ? '/leaderboard/poker' : '/leaderboard')}
            data-test="ml-lb-full"
          >
            Full →
          </button>
        </div>
      </div>

      )}
      {loading ? (
        <div className="ml-lb"><div className="ml-lb-loading">Loading standings…</div></div>
      ) : (
        <div className="ml-lb">
          {rows.map(({ row, rank, pos, gap, watch, value, tone }) => {
            const isMe = row.id === me.id;
            const rankStr = String(rank).padStart(2, '0');
            return (
              <React.Fragment key={`${board}-${row.id}-${pos}`}>
                {gap && <div className="ml-lb-gap" aria-hidden="true">···</div>}
                <button
                  type="button"
                  className={`ml-lr${isMe ? ' me' : ''}${pos === 'last' ? ' last' : ''}`}
                  onClick={() => navigate(isMe ? '/profile' : `/players/${row.id}`)}
                  data-test={`ml-lb-row-${pos}`}
                >
                  <span className={`ml-rk ${pos === 'first' ? 'g1' : pos === 'second' ? 'g2' : 'glast'}`}>
                    {pos === 'last' ? `#${rank}` : rankStr}
                  </span>
                  <span className="ml-bu">
                    <Bust id={row.id} avatar={row.avatar} size={28} still />
                  </span>
                  <span className="ml-pn-wrap">
                    <WatchBadge which={watch} size={20} />
                    <span className="ml-pn">{handle(row.name)}</span>
                    {isMe && <span className="ml-you">You</span>}
                  </span>
                  <span className={`ml-nw${tone ? ` ${tone}` : ''}`}>{value}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function MobileLobby({
  me,
  games,
  game,
  setGame,
  publicTables,
  tabProp,
  onOpenWheel,
  startPublic,
  errBox,
  hostBanner,
  afkBanner,
  renderTableList,
  renderPublicList,
  renderTurns,
  renderGamesPromos,
}) {
  const { config } = useSession();
  const { safe: family } = useModes();
  const who = (n) => (family ? familyHandle(n) : n);
  const partyOk = !!me?.party;

  // Map ?tab= URL parameter into mobile dock views: upnow | public | games | prospect | tables
  const initialView = tabProp === 'public' ? 'public'
    : tabProp === 'games' ? 'games'
    : tabProp === 'tables' || tabProp === 'turns' ? 'tables'
    : 'upnow';
  const [view, setView] = useState(initialView);
  const [plinkoOpen, setPlinkoOpen] = useState(false);
  const [pokerSt, setPokerSt] = useState(null);
  const livePokerStatus = pokerSt || me?.pokerStatus || null;
  const [tablesSub, setTablesSub] = useState(tabProp === 'turns' ? 'turns' : 'tables');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (tabProp === 'public') setView('public');
    else if (tabProp === 'games') setView('games');
    else if (tabProp === 'tables') { setView('tables'); setTablesSub('tables'); }
    else if (tabProp === 'turns') { setView('tables'); setTablesSub('turns'); }
    else if (!tabProp) setView('upnow');
  }, [tabProp]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const switchView = (next) => {
    setView(next);
    if (next === 'upnow') navigate('/', { replace: true });
    else if (next === 'public') navigate('/?tab=public', { replace: true });
    else if (next === 'games') navigate('/?tab=games', { replace: true });
    else if (next === 'tables') navigate('/?tab=tables', { replace: true });
    else if (next === 'prospect') navigate('/', { replace: true });
  };

  // Combine waiting turns across Poker, Blackjack, and Scum, sorted oldest wait first
  const { upNow, otherOpenCount, allLoaded } = useMemo(() => {
    const loaded = Object.values(games).every((g) => g.loaded);
    const items = [];
    let otherOpen = 0;

    const add = (kind, list, pathPrefix) => {
      for (const t of list || []) {
        const isClosed = t.status === 'closed' || t.status === 'over';
        if (isClosed) continue;
        const waiting = !!(t.myTurn || t.canDeal);
        if (waiting) {
          const waitSince = t.waitingSince ?? (t.deadline && (t.turnSeconds || t.turnSec)
            ? t.deadline - (t.turnSeconds || t.turnSec) * 1000
            : (t.createdAt || now));
          items.push({ kind, t, path: `${pathPrefix}${t.code}`, waitSince });
        } else {
          otherOpen += 1;
        }
      }
    };

    add('poker', games.poker?.tables, '/t/');
    add('blackjack', games.blackjack?.tables, '/bj/');
    add('scum', games.scum?.tables, '/scum/');

    items.sort((a, b) => (a.waitSince - b.waitSince) || ((a.t.deadline ?? Infinity) - (b.t.deadline ?? Infinity)));
    return { upNow: items, otherOpenCount: otherOpen, allLoaded: loaded };
  }, [games, now]);

  const topThree = upNow.slice(0, 3);
  const extraUp = Math.max(0, upNow.length - topThree.length);

  // Promptness 1-line summary
  const pr = me?.promptness;
  const prPct = pr?.progress ? pr.progress.pct : Math.round((Math.min(pr?.streak || 0, 5) / 5) * 100);
  const prSpins = pr?.unclaimedSpins || 0;
  const prLabel = prSpins > 0
    ? `Wheel Ready · Spin (${prSpins})`
    : (pr?.streak || 0) >= 5
      ? `Wheel Unlocked · ${pr.streak}d`
      : `${pr?.streak || 0}/5 to Wheel Spins`;

  const openTable = (item) => {
    if (item.kind === 'poker') rememberTable(item.t.code);
    navigate(item.path);
  };

  const rowMeta = ({ kind, t }) => {
    if (kind === 'poker') {
      const stakes = t.smallBlind != null && t.bigBlind != null ? `$${t.smallBlind}/$${t.bigBlind}` : '';
      const second = t.pot > 0 ? `Pot ${money(t.pot)}` : t.handNumber ? `Hand ${t.handNumber}` : `${t.players}/${t.maxPlayers} seated`;
      return { tag: 'POKER', tagCls: 'pk', text: [stakes, second].filter(Boolean).join(' · ') };
    }
    if (kind === 'blackjack') {
      const min = t.minBet != null ? `${money(t.minBet)} table` : '';
      const vs = t.canDeal ? "You're dealing" : `vs ${who(t.house || 'House')}`;
      return { tag: 'BLACKJACK', tagCls: 'bj', text: [min, vs].filter(Boolean).join(' · ') };
    }
    return {
      tag: family ? FAMILY_GAME.scum.toUpperCase() : 'SCUM',
      tagCls: 'sc',
      text: [t.round ? `Round ${t.round}` : '', t.turnLabel || 'Your turn'].filter(Boolean).join(' · '),
    };
  };

  const gamesSub = `Blackjack · Slots · ${family ? FAMILY_GAME.scum : 'Scum'} · El Halo · +${(partyOk ? 5 : 4) + (me?.bunkmanji?.found ? 1 : 0)}`;

  return (
    <div className="ml-shell" data-test="mobile-lobby">
      {/* Single-line Neon Header */}
      <header className="ml-top">
        <button type="button" className="ml-wm" onClick={() => switchView('upnow')} aria-label={VENUE.name}>
          <Mark size={19} />
          <b>{VENUE.short}</b>
          <span>Academy</span>
        </button>
        <div className="ml-top-right">
          <BunkmeisterHeaderPill />
          <MobileAccountMenu me={me} onGo={(to) => navigate(to)} />
        </div>
      </header>

      {/* Razor-thin 1-line Promptness Progress Bar */}
      {pr && (
        <button
          type="button"
          className={`ml-pp${prSpins > 0 ? ' ready' : ''}`}
          onClick={onOpenWheel}
          data-test="ml-promptness-bar"
          aria-label={`Promptness: ${prLabel}`}
        >
          <span className="ml-pp-k">Promptness</span>
          <span className="ml-pp-bar" aria-hidden="true"><i style={{ width: `${Math.max(prPct, prSpins > 0 ? 100 : 0)}%` }} /></span>
          <span className="ml-pp-v">{prLabel}</span>
          <span className="ml-pp-c" aria-hidden="true">›</span>
        </button>
      )}

      {/* Sleek Las Vegas Poker Status Bar */}
      {livePokerStatus && (
        <PokerStatusBar ps={livePokerStatus} variant="mobile" self onOpen={() => setPlinkoOpen(true)} />
      )}
      {plinkoOpen && (
        <PokerPlinkoModal
          initialStatus={livePokerStatus}
          onClose={() => setPlinkoOpen(false)}
          onStatusChange={(st) => setPokerSt(st)}
        />
      )}

      {/* Compact active banners (missed-turn notice, midnight notice, host/afk/invite) — 0px when none active */}
      <div className="ml-banners">
        {errBox}
        <InviteGate me={me} path="/" />
        {afkBanner}
        {hostBanner}
        <PromptnessBanners me={me} onOpenWheel={onOpenWheel} />
      </div>

      {/* Main Content Area */}
      <div className="ml-body">
        {view === 'upnow' && (
          <>
            <div className="ml-hd">
              <h2>Up Now{upNow.length > 0 && <sup>{upNow.length}</sup>}</h2>
              <span className="ml-hd-sub">Oldest wait first</span>
            </div>

            {!allLoaded && !topThree.length ? (
              <div className="ml-empty"><p>Checking your tables…</p></div>
            ) : topThree.length === 0 ? (
              <div className="ml-empty" data-test="ml-upnow-empty">
                <p>You&apos;re all caught up — no tables waiting on you.</p>
                <div className="ml-empty-acts">
                  <button type="button" className="ml-empty-btn" onClick={() => switchView('tables')}>Your tables ({otherOpenCount})</button>
                  <button type="button" className="ml-empty-btn" onClick={() => switchView('public')}>Public tables</button>
                </div>
              </div>
            ) : (
              <div className="ml-list" data-test="ml-upnow-list">
                {topThree.map((item, idx) => {
                  const waitMs = Math.max(0, now - item.waitSince);
                  const urgency = waitMs >= 10 * 60_000 ? 'hot' : waitMs >= 3 * 60_000 ? 'warm' : 'cool';
                  const meta = rowMeta(item);
                  const solidBtn = urgency === 'hot' || idx === 0;
                  return (
                    <button
                      type="button"
                      key={`${item.kind}-${item.t.code}`}
                      className={`ml-row ${urgency}`}
                      onClick={() => openTable(item)}
                      data-test="ml-upnow-row"
                    >
                      <span className={`ml-u ${urgency}`} aria-hidden="true" />
                      <span className="ml-mid">
                        <span className="ml-nm">{displayTableName(item.t, item.t.name, family)}</span>
                        <span className="ml-meta">
                          <span className={`ml-tag ${meta.tagCls}`}>{meta.tag}</span>
                          <span className="ml-meta-txt">{meta.text}</span>
                        </span>
                      </span>
                      <span className="ml-rt">
                        <span className="ml-wait">{fmtWait(waitMs)}</span>
                        <span className={`ml-go${solidBtn ? '' : ' ghost'}`}>Play →</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="ml-more">
              <b>
                {extraUp > 0 ? `${extraUp} more up · ` : ''}
                {otherOpenCount} other {otherOpenCount === 1 ? 'table' : 'tables'}
              </b>
              <button type="button" className="ml-link" onClick={() => switchView('tables')} data-test="ml-see-all">
                See all →
              </button>
            </div>

            {/* Tactile Games button → Full-screen Games view */}
            <button
              type="button"
              className="ml-games-btn"
              onClick={() => switchView('games')}
              data-test="ml-games-btn"
            >
              <span className="ml-games-ic" aria-hidden="true">{DockIcons.games}</span>
              <span className="ml-games-txt">
                <b>Games</b>
                <span>{gamesSub}</span>
              </span>
              <span className="ml-games-arrow">All →</span>
            </button>

            {/* Below Up Now: one small module with Hoof Social and Leaderboard tabs */}
            {config?.hoofSocial === false
              ? <MobileLeaderboard me={me} />
              : <React.Suspense fallback={<MobileLeaderboard me={me} />}><HoofSocialModule leaderboard={<MobileLeaderboard me={me} compact />} /></React.Suspense>}
          </>
        )}

        {view === 'games' && (
          <div className="ml-games-full" data-test="ml-games-screen">
            <div className="ml-subhead">
              <h2>Games</h2>
              <button type="button" className="ml-back" onClick={() => switchView('upnow')}>← Up Now</button>
            </div>
            {renderGamesPromos()}
          </div>
        )}

        {view === 'public' && (
          <div className="ml-tables-wrap" data-test="ml-public-screen">
            <div className="ml-subhead">
              <h2>Public Tables</h2>
              <button type="button" className="ml-back" onClick={startPublic}>+ Start</button>
            </div>
            <div className="panel lobby-panel">
              <div className="panel-body tables-tab">
                {renderPublicList()}
              </div>
            </div>
          </div>
        )}

        {view === 'tables' && (
          <div className="ml-tables-wrap" data-test="ml-tables-screen">
            <div className="ml-subhead">
              <h2>{tablesSub === 'turns' ? 'Whose Turn' : 'Your Tables'}</h2>
              <button type="button" className="ml-back" onClick={() => switchView('upnow')}>← Up Now</button>
            </div>
            <div className="ml-subtabs" role="tablist">
              <button type="button" role="tab" aria-selected={tablesSub === 'tables'} className={tablesSub === 'tables' ? 'on' : ''} onClick={() => setTablesSub('tables')}>Your tables</button>
              <button type="button" role="tab" aria-selected={tablesSub === 'turns'} className={tablesSub === 'turns' ? 'on' : ''} onClick={() => setTablesSub('turns')}>Whose turn</button>
            </div>
            <div className="panel lobby-panel">
              <div className={`panel-body ${tablesSub === 'turns' ? 'turns-tab' : 'tables-tab'}`}>
                {tablesSub === 'turns' ? renderTurns() : renderTableList()}
              </div>
            </div>
          </div>
        )}

        {view === 'prospect' && (
          <div data-test="ml-prospect-screen">
            <div className="ml-subhead">
              <h2>Prospect</h2>
              <button type="button" className="ml-back" onClick={() => switchView('upnow')}>← Up Now</button>
            </div>
            <div className="ml-prospect-grid">
              <button type="button" className="ml-pcard" onClick={goToMines} data-test="ml-prospect-mines">
                <span className="ml-pcard-ic teal" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M4 20 L14 10 M9 5 C13 3 18 4 21 8 C17 7 14 7 11 9 Z" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>Acid Mines</b>
                  <span>Work a shift, haul ore &amp; hunt wild bugs</span>
                </span>
                <span className="ml-pcard-rt">→</span>
              </button>

              <button type="button" className="ml-pcard" onClick={() => navigate('/barn')} data-test="ml-prospect-barn">
                <span className="ml-pcard-ic pink" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M3 21 V10 L12 4 L21 10 V21 Z M8 21 V14 H16 V21" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>Bug Barn</b>
                  <span>Hatch, train &amp; battle your bugs</span>
                </span>
                <span className="ml-pcard-rt">
                  {me.barnChallenges > 0 && <span className="ml-pcard-badge">{me.barnChallenges}</span>}
                  →
                </span>
              </button>

              <button type="button" className="ml-pcard" onClick={() => navigate('/store')} data-test="ml-prospect-store">
                <span className="ml-pcard-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M3 10 L5 4 H19 L21 10 M3 10 H21 M5 13 V21 H19 V13 M10 21 V16 H14 V21" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>General Store</b>
                  <span>Gear, tobacco &amp; smoke shop</span>
                </span>
                <span className="ml-pcard-rt">→</span>
              </button>

              <button type="button" className="ml-pcard" onClick={() => navigate('/conquest')} data-test="ml-prospect-risk">
                <span className="ml-pcard-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M4 20 V13 H9 V20 M10 20 V8 H15 V20 M16 20 V11 H21 V20" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>Risk Bets</b>
                  <span>ConquestK wagers &amp; standings</span>
                </span>
                <span className="ml-pcard-rt">→</span>
              </button>

              <button type="button" className="ml-pcard" onClick={() => navigate('/tourney')} data-test="ml-prospect-tourney">
                <span className="ml-pcard-ic teal" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>Tourney</b>
                  <span>Six house tables, $100 to $10K</span>
                </span>
                <span className="ml-pcard-rt">→</span>
              </button>

              <button type="button" className="ml-pcard" onClick={() => navigate('/room')} data-test="ml-prospect-house">
                <span className="ml-pcard-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>My House</b>
                  <span>Your room, trophies &amp; keepsakes</span>
                </span>
                <span className="ml-pcard-rt">→</span>
              </button>

              <button type="button" className="ml-pcard" onClick={() => navigate('/invest')} data-test="ml-prospect-invest">
                <span className="ml-pcard-ic teal" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M3 18 L9 12 L13 15 L21 6 M16 6 H21 V11" /></svg>
                </span>
                <span className="ml-pcard-txt">
                  <b>Invest</b>
                  <span>Coins &amp; portfolio</span>
                </span>
                <span className="ml-pcard-rt">→</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4-Item Floating Bottom Dock */}
      <nav className="ml-dock" aria-label="Lobby navigation" data-test="ml-dock">
        <button type="button" className={view === 'upnow' || view === 'tables' ? 'on' : ''} onClick={() => switchView('upnow')} data-test="ml-dock-upnow">
          {DockIcons.up}
          {upNow.length > 0 && <span className="ml-dock-n">{upNow.length}</span>}
          <span>Up Now</span>
        </button>
        <button type="button" className={view === 'public' ? 'on' : ''} onClick={() => switchView('public')} data-test="ml-dock-public">
          {DockIcons.pub}
          <span>Public</span>
        </button>
        <button type="button" className={view === 'games' ? 'on' : ''} onClick={() => switchView('games')} data-test="ml-dock-games">
          {DockIcons.games}
          <span>Games</span>
        </button>
        <button type="button" className={view === 'prospect' ? 'on' : ''} onClick={() => switchView('prospect')} data-test="ml-dock-prospect">
          {DockIcons.pro}
          {me.barnChallenges > 0 && <span className="ml-dock-n">{me.barnChallenges}</span>}
          <span>Prospect</span>
        </button>
      </nav>
    </div>
  );
}
