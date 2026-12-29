import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { guntradSays } from './guntrad.js';

// One Guntrad quip per big blind offer (stable across re-renders).
const QUIPS = new Map();
const offerQuip = (k) => { if (!QUIPS.has(k)) QUIPS.set(k, guntradSays('offer')); return QUIPS.get(k); };
import { api, useSession, refreshSession } from './api.js';
import { PokerStatusBar } from './PokerStatusBar.jsx';
import { PokerPlinkoModal } from './PokerPlinkoModal.jsx';
import { navigate, goToMines, rememberTable } from './App.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { GrandCicada } from './avatar/GrandCicada.jsx';
import { CasiRoach } from './avatar/CasiRoach.jsx';
import { Card, cardText, EmptyCard } from './Card.jsx';
import { chips, formatDuration, formatLeft, signed, money } from './util.js';
import { ChipStack, VENUE } from './theme.jsx';
import { publicTitle, holdemShareText, holdemNotifyTitle } from '../../server/pageMeta.js';
import { useModes } from './modes/Modes.jsx';
import WorkTable from './modes/WorkTable.jsx';
import { displayTableName, familyHandle, familyMask, familyNotifyTitle, familyShareText, familyTableLabel } from './modes/family.js';
import { SignIn } from './Home.jsx';
import { Link } from './Shell.jsx';
import GeneratedTableTitle from './GeneratedTableTitle.jsx';
import { Bust } from './avatar/Bust.jsx';
import { SeatBuddy } from './table/TableBug.jsx';
import { usePartnerHighFive } from './table/HighFive.jsx';
import { GagLayer, GagButton } from './table/Gags.jsx';
import { usePlayerCard } from './table/PlayerCard.jsx';
import { SmokeLayer, SmokeButton } from './table/Smoke.jsx';
import { ShowButton } from './table/Spectacle.jsx';
import { CalhounChair, CalhounPanel } from './table/Calhoun.jsx';
import { Dealer, DealerPlate } from './table/Dealer.jsx';
import { AllInBit } from './table/AllInBit.jsx';
import { TableSweep } from './table/TableSweep.jsx';
import { useHandEquity } from './table/useEquity.js';
import { EquityBar } from './table/EquityBar.jsx';
import { Showdown } from './table/Showdown.jsx';
import { ShowdownPayoff } from './table/ShowdownPayoff.jsx';
import { PAYOFF_FADE_MS, showdownBeforeBig } from './table/showdownBeforeBig.js';
import { BigHandShow } from './table/bighand/BigHandShow.jsx';
import { FoldRegretOverlay } from './table/FoldRegretOverlay.jsx';
import { beginRegret, enterRegretCutscene, markRegretWatched, nextRegret, regretMustYield, regretWatched } from './table/bighand/watched.js';
import { watched as bigWatched } from './table/bighand/watched.js';
import { useReplay, ReplayLayer } from './table/Replay.jsx';
import { cinematicPlays, liveHandDealt, logCursor, mergeLog } from './table/replay.js';
import { bitEnabled, bitQueue, claimBit, claimSweep } from './table/fx.js';
import * as music from './table/music.js';
import { chipSpot, rectAt } from './table/chipspot.js';
import { betPresets, betToSlider, clampBet, sliderToBet, stepBet, SLIDER_MAX } from './table/betsize.js';
import { Paged, Tabs, tableScale, useShortLand, useSize, useWide } from './ui.jsx';
import { showBroke, showBrokeOnce, clearBrokeSeen } from './Broke.jsx';
import { useTurnAdvance, refreshTurns } from './turns/useTurns.js';
import { NextTablePill } from './turns/TurnsPill.jsx';
import { FightScreen, useFightWatchPill } from './fight/FightScreen.jsx';
import { FightOffer } from './fight/FightOffer.jsx';
import { SayBox, SayBubble } from './table/Say.jsx';
import { useActiveTheme, TEA_NOW, reducedMotion } from './themes/store.js';
import { emotesFor, teaDue, THEMES } from './themes/theme-core.js';
import { Emotes, GeishaTea, FeltConsoles } from './themes/decor.jsx';
import { ChampionCard } from './TourneyPrize.jsx';
import { rebuyBar } from './rebuyBar.js';
import './tourney.css';
import './poker-preactions.css';

// The cinematic showdown starts once per hand in a browser session; the server remembers it for the player.
const sdKey = (code, number) => `bba.sd.${code}.${number}`;
const sdStarted = (code, number) => { try { return !!sessionStorage.getItem(sdKey(code, number)); } catch { return false; } };

// pane = one of several tables in the multi-table view (/multi): a compact layout, no side panels, and the page-level
// bits (music, tab title, "last table") are left to the multi view. Only the focused pane takes taps; tapping an
// unfocused pane just focuses it, so a stray tap can never fold the wrong hand.
export default function TablePage({ code, pane = false, focused = true, onFocus, onStatus, offerTurn = true, otherTurns = null }) {
  const [view, setView] = useState(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [tab, setTab] = useState('table');
  const [side, setSide] = useState('players');
  const [sayOpen, setSayOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [fightMode, setFightMode] = useState(null); // null | 'play' | 'watch' | 'practice'
  const [calhounOpen, setCalhounOpen] = useState(false); // Calhoun the Cowboy Cricket's panel (table/Calhoun.jsx)
  const [resultSeen, setResultSeen] = useState(() => new Set());
  const { me } = useSession();
  const { safe: family, work } = useModes();
  const [bigPlay, setBigPlay] = useState(null); // the unskippable big-pot show now on screen (table/bighand)
  const [sdBefore, setSdBefore] = useState(null); // { sd, track, phase }: the reveal that leads into a big-pot show
  const fadeTimer = useRef(null);
  const tableName = displayTableName(code, view?.name, family);
  const wide = useWide();
  const land = useShortLand();
  const skew = useRef(0);
  const versionRef = useRef(-1);
  const wasMyTurn = useRef(false);
  // Standalone social effects remain available when this viewer switches replay off.
  const [pushed, setPushed] = useState([]); // v36: gag events pushed live (also in the view for a few seconds)
  const addGag = useCallback((e) => setPushed((l) => [...l.slice(-8), { ...e, shownAt: Date.now() }]), []);
  const [smokes, setSmokes] = useState([]); // v37: tobacco moments pushed live (the view has the last 24h too)
  const addSmoke = useCallback((e) => setSmokes((l) => (l.some((x) => x.id === e.id) ? l : [...l.slice(-20), e])), []);

  // The log this page holds. Refetches ask only for newer lines (a busy table's full log is ~half a megabyte).
  const heldLog = useRef(null); // { code, log }
  const since = useCallback(() => {
    const n = heldLog.current?.code === String(code).toUpperCase() ? logCursor(heldLog.current.log) : null;
    return n === null ? '' : `?since=${n}`;
  }, [code]);
  const takeView = useCallback((raw) => {
    const v = mergeLog(heldLog.current?.code === raw.code ? heldLog.current.log : null, raw);
    heldLog.current = { code: v.code, log: v.log };
    skew.current = v.serverNow - Date.now(); versionRef.current = v.version; setView(v);
  }, []);
  const load = useCallback(async () => {
    try {
      takeView(await api('GET', `/tables/${code}${since()}`)); setErr('');
    } catch (e) { setErr(e.message); }
  }, [code, since, takeView]);

  useEffect(() => { if (!pane) rememberTable(code); }, [code, pane]);
  useEffect(() => () => clearTimeout(fadeTimer.current), []);
  useEffect(() => (pane ? undefined : music.attach()), [pane]); // saloon piano: starts on your first tap, only on table screens
  const innerRef = useRef(null);
  useEffect(() => { innerRef.current?.toggleAttribute('inert', pane && !focused); });
  // live updates: Server-Sent Events, with polling as a fallback
  useEffect(() => {
    load();
    let es;
    // The open stream is also how the table knows you are here: a page in the background keeps listening as away.
    const listen = () => {
      es?.close();
      try {
        es = new EventSource(`/api/tables/${code}/events${document.hidden ? '?away' : ''}`);
        es.onmessage = (ev) => { try { const d = JSON.parse(ev.data); if (d.gag) addGag(d.gag); if (d.smoke) addSmoke(d.smoke); if (d.calhoun) window.dispatchEvent(new CustomEvent('bba-calhoun', { detail: d.calhoun })); if (d.version !== versionRef.current || 'gagsOff' in d || 'smokeOff' in d || d.gag || d.smoke || d.show || d.here) load(); } catch { /* ignore */ } };
      } catch { /* no SSE */ }
    };
    listen();
    const poll = setInterval(load, 20000);
    const vis = () => { listen(); if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { es?.close(); clearInterval(poll); document.removeEventListener('visibilitychange', vis); };
  }, [code, load, me?.id]);
  useEffect(() => { if (me?.id) load(); }, [me?.id, load]);

  const now = useNow(500) + skew.current;
  const myId = view?.me?.playerId;
  // v49: the cinematic showdown plays once per finished hand for each seated player (the server tracks 'seen', so
  // it also plays the next time they open the table after an async hand), and Replay is always there.
  const [sdPlay, setSdPlay] = useState(null);
  const [regretPlay, setRegretPlay] = useState(null); // { regret, phase: 'overlay' | 'cutscene', progress }
  const [regretTick, setRegretTick] = useState(0);
  const sdNo = view?.showdown?.number ?? null;
  const tableVisible = pane ? focused : wide || land || tab === 'table';
  const sdDue = view?.showdown && !view.showdownSeen && view.me?.seat !== null && view.me?.seat !== undefined && !sdStarted(code, sdNo) ? view.showdown : null;
  const sdHand = (sdPlay || sdDue)?.kind === 'showdown' ? (sdPlay || sdDue).number : null; // the timeline stops here for the cinematic
  const rp = useReplay(code, view, { shown: tableVisible && !fightMode, busy: !!sdPlay || !!sdBefore || !!bigPlay || sayOpen, showdown: sdHand });
  // A big pot plays once per device for everyone at the table. Work Mode (the boss screen) holds it for later.
  const bigDue = view?.bigHand && !work && !bigWatched(code, view.bigHand) ? view.bigHand : null;
  // The bowling show takes the screen as soon as this hand is won, ahead of the showdown cinematic for the same hand.
  const bigTakesScreen = !!bigDue && rp.visible && !fightMode && (!pane || focused);
  const sdForBig = !!bigDue && ((sdDue && sdDue.number === bigDue.number) || (sdPlay && sdPlay.number === bigDue.number));
  useLayoutEffect(() => {
    if (!sdDue || !tableVisible || !rp.visible || rp.pending || fightMode || sdPlay) return;
    if (bigTakesScreen && sdDue.number === bigDue.number) return; // the show covers this hand; don't open the cards first
    if (sdBefore) return; // the big-hand sequence has the screen
    try { sessionStorage.setItem(sdKey(code, sdDue.number), '1'); } catch { /* private mode */ }
    if (cinematicPlays(sdDue, view.log, rp.enabled)) setSdPlay(sdDue);
    api('POST', `/tables/${code}/showdown-seen${since()}`, { number: sdDue.number }).catch(() => {});
  }, [sdNo, !!sdDue, code, tableVisible, rp.visible, rp.pending, rp.enabled, fightMode, sdPlay, bigTakesScreen, bigDue?.number, sdBefore]);
  // The show takes the screen as soon as the hand is won (or the table opens on a hand just won): no waiting for the
  // table replay or the showdown cinematic, and no pause afterwards. Layout effect: it is up before the table can paint.
  const bigReady = bigTakesScreen && !bigPlay && (!sdPlay || sdPlay.number === bigDue.number);
  useLayoutEffect(() => {
    if (!bigReady) return;
    const before = showdownBeforeBig(bigDue, view.showdown);
    if (before) {
      // A showdown hand shows its hands first. It is marked seen only when the whole sequence ends, so a reload
      // anywhere in the middle plays the reveal again.
      setSdBefore({ sd: before, track: !!sdForBig || (view.me?.seat != null && !view.showdownSeen), phase: 'reveal' });
      if (sdPlay) setSdPlay(null);
    } else {
      if (sdForBig) {
        const n = bigDue.number;
        try { sessionStorage.setItem(sdKey(code, n), '1'); } catch { /* private mode */ }
        api('POST', `/tables/${code}/showdown-seen${since()}`, { number: n }).catch(() => {});
        if (sdPlay) setSdPlay(null);
      }
    }
    rp.skip(); // whatever the replay had not shown yet is covered by the show; the table comes back live afterwards
    setBigPlay(bigDue);
  }, [bigReady, bigDue?.number]);
  const bigBusy = !!bigPlay || !!bigDue;
  // Private fold-regret reveal: after the showdown and any big-win show, only for the player who folded the best hand.
  const regretDue = view && !work ? nextRegret(code, view) : null;
  const [regretHidden, setRegretHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const sync = () => setRegretHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const watch = useFightWatchPill(view, myId);
  // The Roly Polyex changed hands at this table: have the shell fetch the full-screen moment now, not on its next poll.
  const watchAt = useRef(null);
  useEffect(() => {
    const at = view?.watch?.at; if (at == null) return;
    if (watchAt.current !== null && at && at !== watchAt.current) window.dispatchEvent(new Event('bba-watch'));
    watchAt.current = at;
  }, [view?.watch?.at]);
  const mySeat = view?.me?.seat;
  const myTurn = !!view?.hand && view.hand.toAct !== null && view.hand.toAct === mySeat;
  const [sweepBusy, setSweepBusy] = useState(false);
  const arrivedWithSweep = useRef(undefined);
  if (arrivedWithSweep.current === undefined && view) {
    arrivedWithSweep.current = (view.sweep && !view.sweep.seen) ? view.sweep.id : null;
  }
  const sweepLate = !!(view?.sweep && arrivedWithSweep.current === view.sweep.id);
  const turnBlocked = rp.pending || !!sdPlay || !!sdBefore || !!(sdDue && cinematicPlays(sdDue, view?.log, rp.enabled)) || !!fightMode || sweepBusy || bigBusy;
  const highFive = usePartnerHighFive(view, turnBlocked || !tableVisible || !rp.visible || !!me?.watch?.moment);
  const turnAdvance = useTurnAdvance({ currentPath: `/t/${String(code).toUpperCase()}`, hasAction: myTurn, blocked: turnBlocked, enabled: !pane });
  const regretYield = regretMustYield(code, view, { fightMode, turns: otherTurns ? [...turnAdvance.turns, ...otherTurns] : turnAdvance.turns, now: Date.now() + skew.current });
  useEffect(() => {
    if (!regretDue || regretPlay || regretYield || regretHidden) return;
    if (!tableVisible || !rp.visible || rp.pending || fightMode || (pane && !focused)) return;
    if (sdPlay || sdDue || sdBefore || bigPlay || bigDue) return;
    const started = beginRegret(code, regretDue);
    if (!started) { setRegretTick((n) => n + 1); return; }
    setRegretPlay({ regret: regretDue, phase: started.phase, progress: { overlay: 0, scene: 0 } });
  }, [regretDue?.handNumber, regretDue?.endedAt, !!regretPlay, regretTick, code, regretYield, regretHidden, tableVisible, rp.visible, rp.pending, fightMode, pane, focused, !!sdPlay, !!sdDue, !!sdBefore, !!bigPlay, !!bigDue]);
  // While a private regret is pending, check other tables' clocks more often so a short turn elsewhere is not missed.
  const regretPending = !!regretPlay || !!regretDue;
  const refreshRegretTurns = turnAdvance.refresh;
  useEffect(() => {
    if (!regretPending || regretHidden) return undefined;
    refreshRegretTurns();
    const id = setInterval(() => { if (!document.hidden) refreshRegretTurns(); }, 2000);
    return () => clearInterval(id);
  }, [regretPending, regretHidden, refreshRegretTurns]);
  // A finished small reveal waiting for its Continue button gives way for good when the player must act.
  useEffect(() => {
    if (regretPlay && regretYield && regretWatched(code, regretPlay.regret)) setRegretPlay(null);
  }, [regretPlay, regretYield, code]);
  useEffect(() => { if (myTurn) setTab('table'); }, [myTurn]);
  // The big blind's fight offer: a centered prompt (FightOffer). Decline is remembered per hand.
  const offer = view?.fightOffer || null;
  const offerKey = offer ? `${code}.${offer.hand}` : '';
  const [passed, setPassed] = useState(() => new Set());
  const offerOpen = !!offer && !passed.has(offerKey) && !fightMode;
  const offerUp = offerOpen && offerTurn && !rp.pending && !sdPlay && !sdBefore && !bigBusy && tableVisible && rp.visible; // catch-up before prompts
  useEffect(() => { if (pane && view) onStatus?.(code, { myTurn, deadline: myTurn ? view.hand?.deadline ?? null : null, name: view.name, seated: view.me?.seat !== null && view.me?.seat !== undefined, offer: offerOpen ? offerKey : null }); }, [pane, myTurn, view?.hand?.deadline, view?.name, view?.me?.seat, code, offerOpen, offerKey]);
  // Busted out here with nothing left anywhere: the house has a suggestion.
  const bustBroke = !!view?.me?.broke;
  const [cardGone, setCardGone] = useState(() => { try { return localStorage.getItem('tq-card-seen') || ''; } catch { return ''; } });
  const closeCard = (id) => { setCardGone(id); try { localStorage.setItem('tq-card-seen', id); } catch { /* private mode */ } };
  const sweepWaiting = !!(view?.sweep && !view.sweep.seen && (view.sweep.role === 'victim' || view.sweep.role === 'winner'));
  useEffect(() => {
    if (!view) return;
    if (sweepBusy || sweepWaiting || bigBusy) return; // finish the sit-down replay before the leave/broke prompt
    if (bustBroke) showBrokeOnce(`t.${code}`, 'bust', { need: view.settings.buyIn });
    else clearBrokeSeen(`t.${code}`);
  }, [bustBroke, code, !!view, sweepBusy, sweepWaiting, bigBusy]);

  // tab title + notification when it becomes your turn (code only — never the custom table name)
  useEffect(() => {
    if (!view || pane) return undefined;
    let flip = false;
    const label = family ? familyTableLabel(code) : `Hold'em table ${code}`;
    const base = publicTitle(label);
    if (!myTurn) { document.title = base; wasMyTurn.current = false; return undefined; }
    if (!wasMyTurn.current) {
      wasMyTurn.current = true;
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification(family ? familyNotifyTitle(code) : holdemNotifyTitle(code), { body: 'Tap to make your move.', tag: `poker-${code}` }); } catch { /* ignore */ }
      }
    }
    document.title = publicTitle(label, { myTurn: true });
    const id = setInterval(() => { flip = !flip; document.title = publicTitle(label, { myTurn: true, blink: flip }); }, 1200);
    return () => clearInterval(id);
  }, [myTurn, view?.hand?.number, code, family]);

  async function post(path, body) {
    if (rp.pending) rp.skip();
    try {
      takeView(await api('POST', `/tables/${code}/${path}${since()}`, body)); setErr('');
      if (['join', 'rebuy', 'leave'].includes(path)) refreshSession();
      refreshTurns();
      return true;
    } catch (e) {
      if (e.status === 402 && ['join', 'rebuy'].includes(path)) { setErr(''); showBroke('join', { need: view?.settings?.buyIn }); }
      else setErr(e.status === 402 ? { broke: e.message } : e.message);
      load(); return false;
    }
  }
  async function join(seat) {
    if (!me) { setErr('Sign in first, then pick a seat.'); return; }
    await post('join', seat !== undefined ? { seat } : {});
  }
  const inviteUrl = `${window.location.origin}/t/${code}`;
  async function copyInvite() {
    const text = family ? familyShareText(code, inviteUrl) : holdemShareText(code, inviteUrl);
    try {
      if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ title: `${VENUE.name} card room`, text, url: inviteUrl });
      else { await navigator.clipboard.writeText(inviteUrl); setToast('Invite link copied!'); setTimeout(() => setToast(''), 2500); }
    } catch { /* cancelled */ }
  }

  const errBox = err && (
    <div className="error float" onClick={() => setErr('')} role="alert">
      {err.broke ? <>{err.broke} <a href="/mines" onClick={(e) => { e.preventDefault(); e.stopPropagation(); goToMines(); }}>Go to the mines →</a></> : err}
    </div>
  );
  if (!view && pane) return <div className="tp tp-pane-mode"><p className="muted pane-loading">{err || 'Loading table…'}</p></div>;
  if (!view) {
    return <div className="screen center-screen">{err ? <div className="error" role="alert">{err}</div> : <p className="muted">Loading table…</p>}<Link to="/?tab=tables" className="btn small">← All tables</Link></div>;
  }
  const seated = mySeat !== null && mySeat !== undefined;
  const hand = view.hand;
  const tq = view.tourney ? ` tq tq-t${view.tourney.tier}` : ''; // tourney level: its own room, plainer to richer
  const players = view.seats.filter(Boolean);

  // Phones (upright or on their side) have no room for a row of icon buttons next to the table name: they clipped
  // the title. There the same controls live in one labelled Menu; wide screens keep them inline.
  const compact = !wide || land;
  const open = seated && view.status !== 'closed';
  const closeMenu = () => setMenuOpen(false);
  const rules = (view.settings.skipPreflop || view.settings.autoCheck) && <span className="rule-badges" data-test="rule-badges"><span>Defaults:</span>{view.settings.skipPreflop && <span className="rule-badge" title="Future hands start at the flop; changing this default leaves the current hand unchanged" data-test="badge-skip">Flop start</span>}{view.settings.autoCheck && <span className="rule-badge" title="Future hands default to checking when free; players can override their own setting" data-test="badge-autocheck">Auto-check</span>}</span>;
  const kind = view.bots ? '🤖 Bot table · practice chips' : view.econ === false ? 'Practice chips' : '';
  const access = view.bots ? '' : view.tourney ? view.tourney.blurb : view.visibility === 'public' ? 'Public · listed in the lobby' : 'Private · anyone with the invite link can join';
  const stakes = <>Blinds {chips(view.settings.smallBlind)}/{chips(view.settings.bigBlind)} · Buy-in {money(view.settings.buyIn)} · {formatDuration(view.settings.turnSeconds)} a turn</>;
  const controls = <>
    {open && (
      <button className={`btn small say-btn ${view.seats[mySeat]?.say ? 'live' : ''}`} onClick={() => { closeMenu(); setSayOpen(compact ? true : !sayOpen); }} aria-expanded={compact ? undefined : sayOpen} aria-label="Say something (speech bubble)" title="Say something">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
        <span className="hide-s">Say{compact ? ' something' : ''}</span>
      </button>
    )}
    {open && <GagButton code={code} view={view} myId={myId} onEvent={addGag} onUsed={() => { closeMenu(); load(); }} />}
    {open && <SmokeButton code={code} view={view} onDone={(e) => { closeMenu(); addSmoke(e); load(); }} />}
    {open && <ShowButton code={code} view={view} onDone={() => { closeMenu(); load(); }} />}
    {view.showdown && <button type="button" className="btn small sd-replay" onClick={() => { rp.skip(); closeMenu(); setSdPlay({ ...view.showdown, _k: Date.now() }); }} data-test="sd-replay" title="Replay last showdown" aria-label="Replay last showdown"><span aria-hidden="true">↺</span><span className="hide-s"> Replay last showdown</span></button>}
    <MusicButton />
    {(!view.bots || view.bots.friends) && <button className="btn small invite-btn" onClick={() => { closeMenu(); copyInvite(); }}><span className="menu-ico" aria-hidden="true">＋</span>Invite<span className="menu-label"> players</span></button>}
  </>;
  const head = (
    <div className={`tp-head ${compact ? 'compact' : ''}`}>
      <div className="tp-title">
        <p className="kicker">{view.tourney ? <Link to="/tourney">← Tourney</Link> : <Link to="/?tab=tables">← Tables</Link>} / <span className="mono">{code}</span>{!compact && <>{kind && <span className="tp-botlabel"> · {kind}</span>}{rules}</>}</p>
        {view.generatedName ? <GeneratedTableTitle>{tableName}</GeneratedTableTitle> : <h1 className="display">{tableName}</h1>}
        {!compact && access && <p className="small muted">{access}</p>}
      </div>
      {!compact && <p className="meta hide-s">{stakes}</p>}
      {compact ? (
        <TableMenu open={menuOpen} setOpen={setMenuOpen}>
          {controls}
          <div className="tp-menu-info small muted" data-test="table-menu-info">
            <p>{stakes}</p>
            {(kind || access) && <p>{kind || access}</p>}
            {rules && <p>{rules}</p>}
          </div>
        </TableMenu>
      ) : controls}
    </div>
  );
  const myFoldedCards = sdPlay?.kind === 'showdown' && myId && !sdPlay.reveals?.some((r) => r.playerId === myId)
    ? view.me?.pastCards?.[sdPlay.number] || null
    : null;
  const stage = (
    <>
      {view.tourney && view.headsUp?.active && <HeadsUpBlinds hu={view.headsUp} />}
    <div className="tp-stage">
      {sdPlay && <Showdown key={`${sdPlay.number}:${sdPlay._k || 0}`} sd={sdPlay} avatars={view.avatars} myFoldedCards={myFoldedCards} onDone={() => { rp.afterShowdown(); setSdPlay(null); }} />}
      {work
        ? <WorkTable view={rp.view} now={now} onSit={!rp.pending && !seated && me && view.status !== 'closed' && !view.me.tourneyBustedOut ? join : null} onSay={!rp.pending && seated && view.status !== 'closed' ? () => setSayOpen(true) : null} />
        : <TableFelt code={code} highFive={highFive} view={rp.view} now={now} rp={rp} hold={!!sdPlay || !!sdBefore || !!bigPlay || rp.pending || !tableVisible || !rp.visible || !!fightMode} onSweep={setSweepBusy} sweepLate={sweepLate} onSit={!rp.pending && !seated && me && view.status !== 'closed' && !view.me.tourneyBustedOut ? join : null} onSay={!rp.pending && seated && view.status !== 'closed' ? () => setSayOpen(true) : null} onCalhoun={pane ? undefined : seated && view.status !== 'closed' ? () => setCalhounOpen(true) : null} />}
      {calhounOpen && seated && !family && <CalhounPanel code={code} view={view} onBought={load} onAsked={load} onClose={() => { setCalhounOpen(false); load(); }} />}
      <FightPills view={view} myId={myId} watch={watch} now={now} seen={resultSeen} onSeen={(id) => setResultSeen(new Set([...resultSeen, id]))} onWatch={() => setFightMode('watch')} onForfeit={() => post('fight/forfeit', { id: view.fight.id })} />
      {sayOpen && seated && <SayBox current={view.seats[mySeat]?.say?.text || ''} onClose={() => setSayOpen(false)} onSave={(text) => post('say', { text })} onPractice={() => { setSayOpen(false); setFightMode('practice'); }} />}
      {errBox}
      {view.tourney?.win && cardGone !== view.tourney.win.id && !sweepWaiting && !sweepBusy && !sdPlay && !sdBefore && !bigBusy && !rp.pending && !pane && <ChampionCard win={view.tourney.win} onClose={() => closeCard(view.tourney.win.id)} />}
      {!rp.enabled && !pane && <SmokeLayer events={[...(view.smokes || []), ...smokes.filter((e) => !(view.smokes || []).some((x) => x.id === e.id))]} skew={skew.current} off={!!(view.smokeOff || view.noSmoke)} />}
      {!rp.enabled && <GagLayer events={[...(view.gags || []).map((e) => ({ ...e, shownAt: Date.now() - Math.max(0, view.serverNow - e.at) })), ...pushed]} />}
      {toast && <div className="toast">{toast}</div>}
      {offerUp && <FightOffer key={offerKey} refund={offer.refund} stake={offer.stake} quip={offerQuip(offerKey)} armMs={pane ? 700 : 450}
        clock={offerClock(view, mySeat, now)}
        onFight={() => setFightMode('play')}
        onDecline={() => { setPassed(new Set([...passed, offerKey])); post('fight/decline'); }} />}
    </div>
    </>
  );
  const liveDealt = liveHandDealt(view, rp.view);
  const bar = <Bottom blocked={offerUp || !!sdPlay || !!sdBefore} replaying={rp.pending} liveDealt={liveDealt} view={view} me={me} seated={seated} myTurn={myTurn} now={now} code={code} inviteUrl={inviteUrl} copyInvite={copyInvite} join={join} post={post} players={players} />;
  const bottom = pane ? bar : <>{!turnBlocked && <NextTablePill advance={turnAdvance} />}{bar}</>;
  const panels = {
    players: <Standings view={view} />,
    log: <HandLog view={view} />,
    info: <Info view={view} post={post} seated={seated} code={code} />,
  };
  const sideTabs = [['players', 'Players', players.length], ['log', 'Log'], ['info', seated ? 'You' : 'Info']];

  const fightLayer = fightMode && (fightMode !== 'watch' || view.fight) ? (
    <FightScreen key={`${fightMode}.${fightMode === 'watch' ? view.fight?.id : ''}`} mode={fightMode} code={code} view={view} offer={view.fightOffer} myId={myId} onView={takeView}
      onClose={() => { if (fightMode === 'watch' && view.fight) watch.hide(view.fight.id); setFightMode(null); load(); }} />
  ) : null;
  // The whole sequence played to the end: mark the showdown seen and go back to the table.
  const bigDone = () => {
    clearTimeout(fadeTimer.current);
    if (sdBefore) {
      const n = sdBefore.sd.number;
      try { sessionStorage.setItem(sdKey(code, n), '1'); } catch { /* private mode */ }
      if (sdBefore.track) api('POST', `/tables/${code}/showdown-seen${since()}`, { number: n }).catch(() => {});
      setSdBefore(null);
    }
    setBigPlay(null);
  };
  const revealDone = () => setSdBefore((q) => (q && q.phase === 'reveal' ? { ...q, phase: 'fade' } : q));
  // The cutscene stays hidden until its first frame, then fades in over the held result.
  const cutsceneReady = () => {
    clearTimeout(fadeTimer.current);
    if (reducedMotion()) { setSdBefore((q) => (q && q.phase === 'fade' ? { ...q, phase: 'cutscene' } : q)); return; }
    setSdBefore((q) => (q && q.phase === 'fade' ? { ...q, phase: 'exit' } : q));
    // fallback if the browser never reports the end of the fade
    fadeTimer.current = setTimeout(() => setSdBefore((q) => (q && q.phase === 'exit' ? { ...q, phase: 'cutscene' } : q)), PAYOFF_FADE_MS + 1000);
  };
  const revealGone = () => {
    clearTimeout(fadeTimer.current);
    setSdBefore((q) => (q && q.phase === 'exit' ? { ...q, phase: 'cutscene' } : q));
  };
  const revealOpen = !!bigPlay && !!sdBefore && sdBefore.phase !== 'cutscene';
  const bigShow = bigPlay && <>
    {revealOpen && <ShowdownPayoff key={`before:${sdBefore.sd.number}`} sd={sdBefore.sd} myId={myId} leaving={sdBefore.phase === 'exit'} myFoldedCards={myId && !sdBefore.sd.reveals?.some((r) => r.playerId === myId) ? view.me?.pastCards?.[sdBefore.sd.number] || null : null} onDone={revealDone} onGone={revealGone} />}
    {(!sdBefore || sdBefore.phase !== 'reveal') && <BigHandShow key={`${bigPlay.number}:${bigPlay.endedAt}`} code={code} big={bigPlay} avatars={view.avatars} family={family} onDone={bigDone} onReady={sdBefore ? cutsceneReady : null} />}
  </>;
  const closeRegret = () => {
    if (regretPlay?.regret) markRegretWatched(code, regretPlay.regret);
    setRegretPlay(null);
  };
  // Unmount while the player is on the clock, restoring the table underneath. Progress is kept and the show resumes.
  const regretPaused = !!regretPlay && (!!regretYield || !!sdPlay || !!sdBefore || !!bigPlay || (pane && !focused) || work);
  const regretShow = regretPlay && !regretPaused && (regretPlay.phase === 'overlay' ? (
    <FoldRegretOverlay
      key={`regret-ov:${regretPlay.regret.handNumber}:${regretPlay.regret.endedAt}`}
      regret={regretPlay.regret}
      progress={regretPlay.progress}
      onRevealed={() => markRegretWatched(code, regretPlay.regret)}
      onWatch={() => {
        enterRegretCutscene(code, regretPlay.regret);
        setRegretPlay((q) => (q && q.regret.cutscene ? { ...q, phase: 'cutscene' } : null));
      }}
      onDismiss={closeRegret}
    />
  ) : (
    <BigHandShow
      key={`regret-3d:${regretPlay.regret.handNumber}:${regretPlay.regret.endedAt}`}
      code={code}
      big={{
        number: regretPlay.regret.handNumber,
        endedAt: regretPlay.regret.endedAt,
        bb: view?.settings?.bigBlind || 20,
        pot: regretPlay.regret.pot,
        tier: 'top30',
        winners: [{ playerId: myId, name: view?.seats?.find((s) => s?.playerId === myId)?.name || me?.name || 'You' }],
        losers: [],
      }}
      avatars={view.avatars}
      family={family}
      regret={{ handName: regretPlay.regret.handName, why: regretPlay.regret.why, progress: regretPlay.progress }}
      onDone={closeRegret}
    />
  ));
  if (pane) {
    const left = hand?.deadline ? hand.deadline - now : 0;
    return (
      <>
      <div className={`tp tp-pane-mode${tq} ${focused ? 'focused' : 'unfocused'} ${myTurn ? 'my-turn' : ''}`} data-code={code}>
        <div className="pane-inner" ref={innerRef}>
          <div className="pane-head">
            <b className="pane-name">{tableName}</b><span className="mono pane-code">{code}</span>
            {myTurn ? <span className={`pane-turn ${left < 60000 ? 'urgent' : ''}`}>Your turn · {formatLeft(left)}</span>
              : hand ? <span className="pane-wait">Hand #{hand.number}</span> : <span className="pane-wait">{view.status === 'lobby' ? 'Lobby' : view.status === 'closed' ? 'Closed' : 'Between hands'}</span>}
            {offerOpen && !offerTurn && <span className="pane-offer" title="Guntrad's fight offer is waiting: it opens after the current one">⚔ Fight offer · next</span>}
            {seated && view.status !== 'closed' && <button className="btn small ghost" onClick={() => setSayOpen(!sayOpen)} aria-label="Say something (speech bubble)">Say</button>}
            <Link to={`/t/${code}`} className="btn small ghost" title="Open this table on its own">Open</Link>
          </div>
          {stage}
          {bottom}
        </div>
        {!focused && <button className="pane-cover" onClick={onFocus} aria-label={`Play at ${tableName}${myTurn ? ' (your turn)' : ''}`}><span>{myTurn ? 'Your turn · tap to play' : 'Tap to play here'}</span></button>}
        {fightLayer}
      </div>
      {bigShow}{regretShow}
      </>
    );
  }
  if (land) {
    // Phone on its side: the felt takes the left, and the controls stack on the right where a thumb can reach.
    return (
      <>
      <div className={`screen tp tp-land${tq}`}>
        <div className="tp-land-felt">{stage}</div>
        <div className="tp-land-side">
          {head}
          <Tabs label="Table views" className="tp-tabs" value={tab} onChange={setTab} tabs={[['table', 'Play'], ...sideTabs]} />
          {tab === 'table' ? <div className="tp-land-bottom">{bottom}</div> : <div className="tp-pane">{panels[tab]}</div>}
        </div>
        {fightLayer}
      </div>
      {bigShow}{regretShow}
      </>
    );
  }
  if (wide) {
    return (
      <>
      <div className={`screen tp tp-wide${tq}`}>
        <div className="tp-main">{head}{stage}{bottom}</div>
        <aside className="tp-side panel">
          <Tabs label="Table details" value={side} onChange={setSide} tabs={sideTabs} />
          <div className="panel-body">{panels[side]}</div>
        </aside>
        {fightLayer}
      </div>
      {bigShow}{regretShow}
      </>
    );
  }
  return (
    <>
    <div className={`screen tp tp-narrow${tq}`}>
      {head}
      <Tabs label="Table views" className="tp-tabs" value={tab} onChange={setTab} tabs={[['table', 'Table'], ...sideTabs]} />
      {tab === 'table' ? <>{stage}{bottom}</> : <div className="tp-pane">{panels[tab]}</div>}
      {fightLayer}
    </div>
    {bigShow}{regretShow}
    </>
  );
}

function Bottom({ blocked, replaying, liveDealt = true, view, me, seated, myTurn, now, code, inviteUrl, copyInvite, join, post, players }) {
  const hand = view.hand;
  const toActSeat = hand?.toAct ?? null;
  const toActName = toActSeat !== null ? view.seats[toActSeat]?.name : null;
  const left = hand?.deadline ? hand.deadline - now : 0;
  const out = [];
  if (view.status === 'closed') out.push(<div key="c" className="bar banner">This table is closed. Final results are under Players.</div>);
  if (!seated && view.status !== 'closed') {
    out.push(
      <div key="j" className="bar joinbar">
        {view.bots && !view.bots.friends && !view.me.isHost ? <p>🤖 A bot practice table: the host is playing the bots. You can watch.</p>
          : players.length >= view.settings.maxPlayers ? <p>This table is full.</p> : view.bots && me ? (
          <><p>🤖 Bot practice table: a <b>{money(view.settings.buyIn)}</b> practice stack, never your bankroll.</p><button className="btn primary" onClick={() => join()}>Deal me in <span className="arrow">→</span></button></>
        ) : !me ? (
          <><p>Sign in to take a seat. Buy-in {money(view.settings.buyIn)}.</p><SignIn compact next={`/t/${code}`} /></>
        ) : view.me.tourneyBustedOut ? (
          <p data-test="tourney-busted-out">You busted out of this tourney. No rebuys, so you can't buy back in.</p>
        ) : (
          <><p>{view.me.afkMoved && <><b>You were moved out after {view.me.afkMoved.turns} missed turns.</b> Your chips went back to your bankroll. Rejoin any time: </>}Buy-in <b>{money(view.settings.buyIn)}</b> of your <b>{money(me.bankroll)}</b>. Tap a seat, or:{hand ? ' (you join next hand)' : ''}</p><button className="btn primary" onClick={() => join()}>Deal me in <span className="arrow">→</span></button></>
        )}
      </div>,
    );
  }
  if (view.status === 'lobby') {
    // Ready = could be dealt in (seated, not away, chips left): the same rule the server uses to start.
    const ready = players.filter((s) => !s.sittingOut && !s.leaving && s.stack > 0).length;
    const can = ready >= 2;
    out.push(view.me.isHost ? (
      <div key="l" className={`bar lobbybar host ${can ? 'go' : 'wait'}`}>
        <div className="lb-call">
          <b>{can ? 'Your table is waiting. Deal them in.' : 'Your table needs one more player.'}</b>
          <span>{can
            ? <>{ready} seated · room code <b className="mono">{code}</b></>
            : <>{ready} seated, need 2+ · share the link or room code <b className="mono">{code}</b></>}</span>
        </div>
        {can ? <>
          <button className="btn small" onClick={copyInvite} title={inviteUrl}>Invite more</button>
          <button className="btn primary lb-start" onClick={() => post('start')}>Start the game <span className="arrow">▶</span></button>
        </> : <button className="btn primary lb-start" onClick={copyInvite} title={inviteUrl}>Share the invite link</button>}
      </div>
    ) : (
      <div key="l" className="bar lobbybar">
        <div className="lb-code"><span className="kicker">Room code</span><b className="mono room-code" aria-label={`Room code ${code.split('').join(' ')}`}>{code}</b></div>
        <span className="muted small hide-s">{players.length} of {view.settings.maxPlayers} seats taken</span>
        <button className="btn small" onClick={copyInvite} title={inviteUrl}>Copy invite link</button>
        <span className="muted small">Waiting for the host to start the game.</span>
      </div>
    ));
  }
  const show = view.me.canShow;
  const offerShow = show && !myTurn;
  if (offerShow) {
    // Won without a showdown: optionally show the table. Takes the turnbar's place, so the layout never grows.
    const left2 = [0, 1].filter((i) => !show.shown.includes(i));
    out.push(
      <div key="s" className="bar showbar" role="group" aria-label="Show your cards">
        <span className="sb-text">You took hand #{show.number} without a showdown. <span className="hide-xs">Show the table?</span></span>
        <div className="sb-btns">
          {left2.length === 2 && <button className="btn small primary" onClick={() => post('show', { which: 'both', handNumber: show.number })}>Show both</button>}
          {left2.map((i) => <button key={i} className="btn small" onClick={() => post('show', { which: i, handNumber: show.number })} aria-label={`Show ${cardText(show.cards[i])} only`}>Show {cardText(show.cards[i])}</button>)}
          <button className="btn small ghost" onClick={() => post('show', { which: 'none', handNumber: show.number })}>{show.shown.length ? 'Done' : 'Keep hidden'}</button>
        </div>
      </div>,
    );
  }
  // v43: per-hand "Check if free" box, right by the buttons (and while you wait); private, resets every hand
  const myP = seated ? view.seats[view.me.seat] : null; // between hands it sets your next hand
  const canPre = !!(myP && !view.seats[view.me.seat]?.bot && (!hand || !myP.inHand || (!myP.folded && !myP.allIn)));
  if (view.status === 'playing' && !offerShow) {
    out.push(
      <div key="t" className={`turnbar pcr-status ${myTurn ? 'mine' : ''}`} aria-live="polite">
        {myTurn ? <><b>{!liveDealt ? 'Your turn · watching replay' : replaying ? 'Your turn · actions return to live' : 'Your turn'}</b><span className={`clock ${left < 60000 ? 'urgent' : ''}`}>{formatLeft(left)} left</span></>
          : hand && toActName && view.seats[toActSeat]?.bot ? <span>🤖 <b>{toActName}</b> is thinking…</span>
          : hand && toActName ? <><span>Waiting for <b>{toActName}</b></span><span className="clock">{formatLeft(left)}</span></>
          : view.nextHandAt ? <span>Next hand starting…</span>
          : view.bots ? <span>The bots are waiting for you: sit back in or rebuy.</span>
          : <span>Waiting for at least 2 players with chips.</span>}
      </div>,
    );
    if (canPre) out.push(
      <label key="ac" className={`pcr-opt pre-check ${view.me.autoCheck ? 'on' : ''}`} data-test="my-autocheck" title="Ticked: whenever checking is free this hand, you check automatically. Resets every hand.">
        <input type="checkbox" checked={!!view.me.autoCheck} onChange={(e) => post('autocheck', { on: e.target.checked })} />
        <PokerPreactionCheck />
        <span className="pcr-opt-label">Check if free</span>
      </label>,
    );
  }
  if (myTurn && view.legal && liveDealt) out.push(<ActionBar key="a" view={view} onAct={(a) => post('action', { ...a, handNumber: hand.number })} />);
  const canCheckFold = !!(view.status === 'playing' && !offerShow && hand && !myTurn && liveDealt
    && myP && myP.inHand && !myP.folded && !myP.allIn && !myP.sittingOut && !myP.leaving && !myP.bot);
  if (canCheckFold) {
    const armed = !!view.me.checkFold;
    out.push(
      <button
        key="cf"
        type="button"
        className={`pcr-opt preactionbar ${armed ? 'armed' : ''}`}
        aria-pressed={armed}
        data-test="my-checkfold"
        onClick={() => post('checkfold', { on: !armed, handNumber: hand.number, street: hand.street })}
      >
        <PokerPreactionCheck />
        <span className="pcr-opt-label">Check / Fold</span>
        <span className="pcr-opt-note pa-note">Auto-check if free, auto-fold to a bet</span>
      </button>,
    );
  }
  // Buy back in lives here, not only in the You tab: after a bust the felt is what people are looking at.
  const bar = rebuyBar(view);
  if (bar === 'buy') {
    out.push(<div key="rb" className="bar rebuybar" data-test="table-rebuy-bar"><button className="btn primary" onClick={() => post('rebuy')} data-test="table-rebuy">Buy back in {money(view.settings.buyIn)}</button></div>);
  } else if (seated && bar === 'tourney') {
    out.push(<div key="rb" className="bar rebuybar" data-test="table-tourney-no-rebuy"><p className="small">No rebuys in a tourney. One buy-in is all you get.</p></div>);
  } else if (seated && bar === 'off') {
    out.push(<div key="rb" className="bar rebuybar" data-test="table-rebuys-off"><p className="small">Rebuys are off at this table — leave and sit down again.</p></div>);
  }
  // while the fight prompt is up, the bottom stays readable (the clock keeps ticking) but can't be tapped
  return <div className="tp-bottom" inert={blocked ? '' : undefined} aria-hidden={blocked || undefined}>{out}</div>;
}

function PokerPreactionCheck() {
  return <span className="pcr-box" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><path d="M4.8 10.2 8.2 13.5 15.2 6.5" pathLength="1" /></svg></span>;
}

/** The clock line inside the fight prompt, so the poker clock is never out of sight. */
function offerClock(view, mySeat, now) {
  const h = view.hand; if (!h) return null;
  const left = h.deadline ? h.deadline - now : 0;
  if (h.toAct === mySeat) return `Your turn · ${formatLeft(left)} left`;
  const who = h.toAct !== null ? view.seats[h.toAct]?.name : null;
  return who ? `Hand #${h.number} · ${who} to act · ${formatLeft(left)}` : `Hand #${h.number}`;
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(id); }, [intervalMs]);
  return now;
}

const GAP = 30; // degrees left open at the top, where the dealer stands
/** Seat angle in degrees (screen coords: 90 = bottom, 270 = top). "Me" sits at or next to the bottom. */
function seatDeg(pos, N) {
  if (N === 2) return pos === 0 ? 90 : 270 - GAP - 10; // v50: a little higher so the pill clears the board
  const gap = N > 6 ? GAP - 6 : GAP; // v50: crowded tables use more of the rail so neighbours don't touch
  const span = 360 - 2 * gap;
  const k = (pos + Math.floor(N / 2)) % N;
  return 270 + gap + (span * (k + 0.5)) / N;
}

/** Tourney heads-up: the blinds climb every few hands while two players are left (server/engine/headsupBlinds.js). */
function HeadsUpBlinds({ hu }) {
  const left = hu.handsLeft;
  const next = left <= 1
    ? `Up next hand: ${money(hu.next.smallBlind)}/${money(hu.next.bigBlind)}`
    : `Up in ${left} hands: ${money(hu.next.smallBlind)}/${money(hu.next.bigBlind)}`;
  return (
    <p className="hu-blinds" data-test="hu-blinds" role="status">
      <span className="hu-blinds-k">Heads-up</span>
      <span className="hu-blinds-sep" aria-hidden="true">·</span>
      <span>Lvl {hu.level}</span>
      <span className="hu-blinds-sep" aria-hidden="true">·</span>
      <b className="hu-blinds-amt">{money(hu.smallBlind)}/{money(hu.bigBlind)}</b>
      <span className="hu-blinds-sep" aria-hidden="true">·</span>
      <span className="hu-blinds-next">{next}</span>
    </p>
  );
}

export function TableFelt({ code, highFive, view, now, onSit, onSay, onCalhoun, hold, rp, bugPose, onSweep, sweepLate }) {
  const { me } = useSession();
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const bubble = (t) => (family ? familyMask(t) : t);
  // v42: a quick "✓ auto-check" / "auto-fold" pop over a seat for pre-actions the table made in the last few seconds
  const autoPops = {};
  for (const e of view.log || []) { const m = / (checks \(auto-check\)|folds \(auto-fold\))$/.exec(e.text); if (m && e.t > (view.serverNow || 0) - 3000) autoPops[e.text.slice(0, m.index)] = { t: e.t, text: m[1].startsWith('folds') ? 'auto-fold' : '✓ auto-check' }; }
  const N = view.settings.maxPlayers;
  const hand = view.hand;
  const mySeat = view.me.seat ?? 0;
  const equity = useHandEquity(view, { paused: !!hold || !!rp?.pending || !!rp?.on });
  const shown = (!hand && view.lastHand?.shown) || {};
  const winners = new Set((!hand && view.lastHand?.winners?.filter((w) => w.playerId === view.seats[w.seat]?.playerId).map((w) => w.seat)) || []);
  const button = hand ? hand.buttonSeat : view.buttonSeat;
  const who = usePlayerCard();
  const box = useRef(null);
  const { w, h } = useSize(box);
  const tall = w && h ? w / h < 1.25 : false;
  // v50: crowded tables (7+ seats) get smaller busts and tighter pills so neighbouring seats never touch
  const crowd = N > 6;
  const k = tableScale(w, h); // v51: big screens grow the 1080p caps with the felt
  const roomy = !tall && w >= 900 * k && h >= 540 * k; // space on the felt for each player's stack of chips
  // Phones: the face is how you tell who is who, so an upright felt spends its width on busts (the other players'
  // face-down cards tuck in behind them, see .felt-box.tall in styles.css) instead of on empty rail.
  const bust = Math.round(Math.max(24, Math.min(62 * k, w / (tall ? (crowd ? 9.4 : 6.4) : (crowd ? 18 : 15)), h / (crowd ? (tall ? 9.2 : 9.5) : (tall ? 8.7 : 7.2)))));
  const cw = Math.round(Math.max(24, Math.min(54 * k, w / (tall ? 12.5 : 15), h / 6.4))); // v50: a bit smaller on phones so side seats clear the board
  const geo = tall ? (N > 6 ? { cx: 50, cy: 58, rx: 42, ry: 38, frx: 38, fry: 31 } : { cx: 50, cy: 55, rx: 41, ry: 34, frx: 40, fry: 32 }) : { cx: 50, cy: 57, rx: 43, ry: 31, frx: 39, fry: 29 };
  // the all-in-loser bit: once per losing all-in, for everyone at the table, unless switched off in Profile
  const [bit, setBit] = useState(null);
  const [plinkoOpen, setPlinkoOpen] = useState(false);
  const nowRef = useRef(now); nowRef.current = now;
  const lhKey = view.lastHand ? `${view.lastHand.number}:${view.lastHand.endedAt}` : '';
  useEffect(() => {
    if (!lhKey || !me?.id || view.bots || !view.economy) return;
    const won = (view.lastHand?.winners || []).some((w) => w.playerId === me.id && w.amount > 0);
    if (won) refreshSession();
  }, [lhKey, me?.id, view.bots, view.economy]);
  useEffect(() => {
    if (bit || hold || !lhKey || !bitEnabled()) return;
    // several busted on one hand: one combined send-off (starring the first), so it stays ~5 seconds
    const fresh = bitQueue(view, nowRef.current).filter((x) => claimBit(code, x.number, x.seat));
    if (fresh.length) setBit({ ...fresh[0], others: fresh.slice(1).map((x) => x.name) });
  }, [lhKey, bit, code, hold]);
  const [sweep, setSweep] = useState(null);
  useEffect(() => { onSweep?.(!!sweep); }, [!!sweep, onSweep]);
  useEffect(() => {
    if (sweep || bit || hold || !view?.sweep || view.sweep.seen) return;
    const s = view.sweep;
    let mode = null;
    if (s.role === 'winner' || s.role === 'watcher') mode = 'tour';
    else if (s.role === 'victim') mode = sweepLate ? 'closeup' : 'tour';
    if (!mode) return;
    if (!claimSweep(code, s.id)) {
      if (s.role === 'winner' || s.role === 'victim') api('POST', `/tables/${code}/sweep-seen`, { id: s.id }).then(() => refreshTurns()).catch(() => {});
      return;
    }
    setSweep({ mode, id: s.id, focusId: view.me?.playerId });
  }, [view?.sweep, bit, hold, sweep, code]);
  const finishSweep = () => {
    const s = sweep;
    setSweep(null);
    if (s && (view.sweep?.role === 'winner' || view.sweep?.role === 'victim' || s.mode === 'closeup')) {
      api('POST', `/tables/${code}/sweep-seen`, { id: s.id }).then(() => refreshTurns()).catch(() => {});
    }
  };
  const xy = (seat) => {
    const ang = (seatDeg((seat - mySeat + N) % N, N) * Math.PI) / 180;
    return { x: geo.cx + geo.rx * Math.cos(ang), y: geo.cy + geo.ry * Math.sin(ang) };
  };
  // Phones and small windows: each bet chip takes the free spot nearest its seat, clear of every seat, the board,
  // the pot and the other chips (table/chipspot.js). The rectangles are measured from the page before it paints, so
  // real name lengths and chip sizes count. A roomy felt puts bets on the straight line from seat to pot instead
  // (see betX below), and the same search then gives each player's whole stack the nearest spot in the band between
  // the rim and the inner gold line, below a seat at the side and left of one at the bottom. Keys: s<seat> stack, b<seat> bet.
  const [betSpots, setBetSpots] = useState({});
  const betKey = w > 0 && (roomy || hand)
    ? `${w}x${h}:${bust}:${cw}:${mySeat}:${button}:${hand?.board.length}:${hand?.pot}:${hand?.toAct}:${view.seats.map((s, i) => (s ? `${s.bet || 0}/${s.name}/${s.stack}/${s.folded ? 1 : 0}${s.allIn ? 1 : 0}${s.hasCards ? 1 : 0}${s.cards ? 1 : 0}${shown[i]?.cards ? 1 : 0}${s.sittingOut ? 1 : 0}${s.waiting ? 1 : 0}${s.say?.text ? 1 : 0}` : '-')).join(',')}:${hold ? 1 : 0}`
    : '';
  useLayoutEffect(() => {
    const root = box.current;
    if (!betKey || !root) { setBetSpots((prev) => (Object.keys(prev).length ? {} : prev)); return; }
    const o = root.getBoundingClientRect();
    const rel = (el, pad) => { const r = el.getBoundingClientRect(); return { x0: r.left - o.left - pad, x1: r.right - o.left + pad, y0: r.top - o.top - pad, y1: r.bottom - o.top + pad }; };
    const blocks = [];
    root.querySelectorAll(`.seat-top, .seat-plate, .seat-tags, .seat.empty, .dealer-btn, .board, .pot, .dl-plate${roomy ? ', .bet' : ''}`).forEach((el) => { const r = rel(el, 3); if (r.x1 - r.x0 > 8 || el.classList.contains('dealer-btn')) blocks.push(r); });
    const seatBlocks = blocks.length;
    const oval = (f) => ({ cx: (geo.cx * w) / 100, cy: (geo.cy * h) / 100, rx: (geo.frx * f * w) / 100, ry: (geo.fry * f * h) / 100 });
    const LINE = 0.86; // the inner gold line: .felt::before is inset 7% a side
    const next = {};
    const place = (sel, key, opts) => root.querySelectorAll(sel).forEach((el) => {
      const i = Number(el.dataset.seat), r = el.getBoundingClientRect(), q = xy(i);
      const chip = { hw: r.width / 2 + 1, hh: r.height / 2 + 1 };
      const { sides = [null], ...o } = opts(i, q), from = { x: (q.x * w) / 100, y: (q.y * h) / 100 };
      // a stack tries its preferred sides in turn, and must end up next to its own seat: otherwise it stays hidden
      // rather than sit by someone else. A bet just takes what it gets.
      let at = null;
      for (const side of sides) {
        at = chipSpot({ from, chip, blocks, ...o, side });
        if (key !== 's' || (at.clear && Math.hypot(at.x - from.x, at.y - from.y) <= bust * 3)) break;
        at = null;
      }
      if (!at) return;
      blocks.push(rectAt(at.x, at.y, chip.hw, chip.hh));
      next[key + i] = { x: +((at.x / w) * 100).toFixed(2), y: +((at.y / h) * 100).toFixed(2) };
    });
    if (roomy) {
      place('.stack-chips[data-seat]', 's', (i, q) => {
        const a = (seatDeg((i - mySeat + N) % N, N) * Math.PI) / 180, x = (q.x * w) / 100, y = (q.y * h) / 100;
        // seats down the sides keep their chips below them (under the bust if the felt reaches that far, else level
        // with it); a seat in the middle of the bottom keeps them on its left. Last resort: wherever is nearest.
        const sides = Math.abs(Math.cos(a)) < 0.35 ? [{ x, y, dx: -1, dy: 0 }] : [{ x, y: y + bust * 0.8, dx: 0, dy: 1 }, { x, y, dx: 0, dy: 1 }];
        return { felt: oval(0.985), outside: oval(LINE + 0.01), core: 0.7, sides: [...sides, null] };
      });
      // all or nothing: one player's chips on show and another's not reads as the other being broke
      if (Object.keys(next).length < root.querySelectorAll('.stack-chips[data-seat]').length) { for (const key of Object.keys(next)) delete next[key]; blocks.length = seatBlocks; }
    }
    else place('.bet[data-seat]', 'b', () => ({ felt: oval(1) }));
    setBetSpots((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [betKey]);
  // themes (multi-table view only): anime emotes on the busts, and the geisha's tea every 5 hands
  const theme = useActiveTheme();
  const emotes = theme === 'anime' ? emotesFor(view) : {};
  const [tea, setTea] = useState(null);
  const handNo = hand?.number ?? null;
  useEffect(() => {
    if (theme !== 'anime' || tea || hold) return;
    const force = TEA_NOW;
    const n = force ? `now.${handNo}` : teaDue(handNo) ? handNo : null;
    if (n === null) return;
    const key = `bba.tea.${code}.${n}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* private mode */ }
    setTea(n);
  }, [theme, handNo, code, hold]);
  const lastLine = !hand && view.lastHand ? view.lastHand.winners.map((x) => `${x.name} won ${chips(x.amount)}${x.hand ? ` with ${x.hand}` : ''}`).join(' · ') : '';
  return (
    <div className={`felt-box ${tall ? 'tall' : ''} ${crowd ? 'crowd' : ''} ${roomy ? 'roomy' : ''}`} ref={box} style={{ '--bust': `${bust}px`, '--cw': `${cw}px`, '--tscale': k.toFixed(3), '--band': `${((0.14 * geo.fry * h) / 100 / k).toFixed(1)}px`, '--band-w': `${((0.14 * geo.frx * w) / 100 / k).toFixed(1)}px` }}>
      {me?.pokerStatus && !view.bots && (
        <PokerStatusBar ps={me.pokerStatus} variant="table-surge" self onOpen={() => setPlinkoOpen(true)} />
      )}
      {plinkoOpen && me?.pokerStatus && (
        <PokerPlinkoModal initialStatus={me.pokerStatus} onClose={() => setPlinkoOpen(false)} />
      )}
      {w > 0 && <>
        {theme === 'arcade' && <FeltConsoles size={Math.max(30, Math.round(bust * 0.95))} />}
        <div className="dealer-spot" style={{ height: `${tall ? (crowd ? 28 : 25) : 34}%` }}><Dealer /></div>
        {onCalhoun !== undefined && !family && <CalhounChair code={code} view={view} crowd={crowd} onOpen={onCalhoun} boxH={h} boxW={w} tall={tall} />}
        <div className="felt" style={{ left: `${geo.cx - geo.frx}%`, right: `${100 - geo.cx - geo.frx}%`, top: `${geo.cy - geo.fry}%`, bottom: `${100 - geo.cy - geo.fry}%` }}>
          <div className="felt-logo script" aria-hidden="true">{view.tourney ? view.tourney.name : theme === 'anime' ? 'バッファロー・ビル' : theme === 'arcade' ? 'Free Play' : "Buffalo Bill's"}</div>
        </div>
        <DealerPlate style={{ top: `${geo.cy - geo.fry}%` }} />
        {/* the board sits up toward the dealer (never under his plate), which leaves the middle of the felt to the pot */}
        <div className="center-area" style={{ top: tall ? `${geo.cy - 9}%` : `max(calc(${geo.cy - geo.fry}% + 34px * var(--tscale)), calc(${geo.cy - 5}% - var(--cw) * 1.4 - 14px))` }}>
          <div className="board">
            {[0, 1, 2, 3, 4].map((i) => {
              const board = hand ? hand.board : view.lastHand?.board || [];
              const fresh = rp.on && rp.step.k === 'deal' && i >= board.length - rp.step.cards.length && i < board.length;
              return board[i] ? <span key={`${hand?.number || view.lastHand?.number}:${i}:${board[i]}`} className={fresh ? 'replay-fresh' : undefined} style={fresh ? { '--deal-index': i - board.length + rp.step.cards.length } : undefined}><Card card={board[i]} /></span> : <EmptyCard key={i} />;
            })}
          </div>
          <div className="pot">{hand ? <><ChipStack amount={hand.pot} /><span>Pot <b>{chips(hand.pot)}</b></span></> : view.status === 'lobby' ? <span>Waiting to start</span> : view.lastHand ? <span className="last-line">Hand #{view.lastHand.number}: {lastLine}</span> : ''}</div>
        </div>
        {Array.from({ length: N }, (_, seat) => {
          const pos = (seat - mySeat + N) % N;
          const ang = (seatDeg(pos, N) * Math.PI) / 180;
          const x = geo.cx + geo.rx * Math.cos(ang);
          const y = geo.cy + geo.ry * Math.sin(ang);
          const s = view.seats[seat];
          const style = { left: `${x}%`, top: `${y}%` };
          if (!s) {
            return (
              <div key={seat} className="seat empty" style={style} {...(onSit ? { role: 'button', tabIndex: 0, onClick: () => onSit(seat), onKeyDown: (e) => e.key === 'Enter' && onSit(seat), 'aria-label': `Sit in seat ${seat + 1}` } : {})}>
                <span className="empty-chair" />{onSit ? 'Sit here' : 'Open'}
              </div>
            );
          }
          const isMe = seat === view.me.seat;
          const toAct = hand?.toAct === seat;
          const reveal = shown[seat]?.cards;
          const pastOwn = !hand && isMe && view.lastHand && !s.cards && !reveal ? view.me?.pastCards?.[view.lastHand.number] || null : null;
          const cards = s.cards || reveal || pastOwn || null;
          const folded = !!(s.folded || (pastOwn && !winners.has(seat)));
          const spot = roomy ? null : betSpots[`b${seat}`], home = betSpots[`s${seat}`];
          // roomy felt: the bet sits on the line from the seat to the pot, just inside the gold line, never closer than the seat's own cards allow
          const ray = Math.hypot(geo.rx * w * Math.cos(ang), geo.ry * h * Math.sin(ang)) / 100;
          const out = roomy && ray ? 1 - Math.max(0.3, (Math.abs(Math.cos(ang)) * (bust + 40 * k) + Math.abs(Math.sin(ang)) * (bust / 2 + 38 * k)) / ray) : 0;
          const betX = spot ? spot.x : geo.cx + geo.rx * (out || 0.52) * Math.cos(ang), betY = spot ? spot.y : geo.cy + geo.ry * (out || 0.42) * Math.sin(ang);
          const state = winners.has(seat) ? 'win' : folded ? 'folded' : toAct ? 'toact' : '';
          return (
            <React.Fragment key={seat}>
              <div data-pid={s.playerId} className={`seat ${bit && !hold && bit.seat === seat && bit.playerId === s.playerId ? 'in-bit' : ''} ${isMe ? 'me' : ''} ${toAct ? 'toact' : ''} ${folded ? 'folded' : ''} ${winners.has(seat) ? 'winner' : ''} ${s.say?.text ? 'has-say' : ''}`} style={style}>
                {s.say?.text && <SayBubble text={bubble(s.say.text)} name={handle(s.name)} below={y < 34} align={x < 24 ? 'l' : x > 76 ? 'r' : 'c'} />}
                <div className="seat-top" {...(isMe && onSay ? { role: 'button', tabIndex: 0, onClick: onSay, onKeyDown: (e) => e.key === 'Enter' && onSay(), 'aria-label': 'Your seat: say something', title: 'Say something' } : isMe || s.bot ? {} : who.seat(s.playerId, s.name))}>
                  <SeatBuddy bug={s.bug} highFive={isMe && highFive} playerId={s.playerId} size={Math.round(bust * 0.52)} myAction={!!(isMe && toAct)} busy={!!hold} pose={bugPose}>
                    <Bust id={s.playerId} avatar={view.avatars?.[s.playerId]} size={bust} state={state} title={handle(s.name)} />
                  </SeatBuddy>
                  <Emotes kinds={emotes[seat]} />
                  <div className="seat-cards">
                    {cards ? cards.map((c) => <Card key={c} card={c} size="sm" />)
                      : s.hasCards ? <><Card faceDown size="sm" /><Card faceDown size="sm" /></> : null}
                    {isMe && equity && <EquityBar equity={equity} />}
                  </div>
                  {button === seat && <div className="dealer-btn" title="Dealer button">D</div>}
                </div>
                <div className="seat-plate">
                  <div className="seat-name">{view.here?.includes(s.playerId) && <HereDot />}{view.avatars?.[s.playerId]?.watch && (() => { const w = view.avatars[s.playerId].watch; const cicada = w === 'cicada', roach = w === 'roach'; const Watch = cicada ? GrandCicada : roach ? CasiRoach : RolyPolyex; return <span className={cicada ? 'seat-watch seat-watch-cicada' : roach ? 'seat-watch seat-watch-roach' : 'seat-watch'} title={cicada ? 'Wearing the Grand Cicada' : roach ? 'Wearing the Casi-roach' : 'Wearing the Roly Polyex'} data-test={cicada ? 'seat-cicada' : roach ? 'seat-roach' : 'seat-watch'}><Watch size={14} strap={false} glint={false} mini /></span>; })()}{handle(s.name)}{isMe && !crowd ? ' · you' : ''}</div>
                  <div className="seat-stack">{s.bot && <span className="bot-tag" title="A bot (always plays strong)">BOT</span>}{chips(s.stack)}</div>
                </div>
                {autoPops[s.name] && <span key={autoPops[s.name].t} className="auto-pop" data-test="auto-pop">{autoPops[s.name].text}</span>}
                <div className="seat-tags">
                  {s.allIn && <span className="tag hot">All-in</span>}
                  {s.folded && <span className="tag fold">Folded</span>}
                  {s.sittingOut && <span className="tag">Away</span>}
                  {s.waiting && <span className="tag">Next hand</span>}
                  {s.leaving && <span className="tag">Leaving</span>}
                  {s.busted && <span className="tag">Out of chips</span>}
                  {toAct && hand?.deadline && <span className="tag gold">{formatLeft(hand.deadline - now)}</span>}
                  {reveal && shown[seat]?.hand && <span className="tag">{shown[seat].hand}</span>}
                </div>
              </div>
              {/* the whole stack, behind the gold line as near its seat as it can get (placed above; hidden until then). Only when the felt has the room; otherwise the plate number does the job */}
              {roomy && s.stack > 0 && <div className="stack-chips" data-seat={seat} style={{ left: `${home ? home.x : x}%`, top: `${home ? home.y : y}%`, visibility: home ? 'visible' : 'hidden' }}><ChipStack amount={s.stack} heap={Math.abs(Math.sin(ang)) < 0.8 ? 'side' : 'end'} /></div>}
              {hand && s.bet > 0 && (
                <div className="bet" data-seat={seat} style={{ left: `${betX}%`, top: `${betY}%` }}>
                  <ChipStack amount={s.bet} />
                  {hand.sbSeat === seat && hand.street === 'preflop' && s.bet <= view.settings.smallBlind ? 'SB ' : ''}
                  {hand.bbSeat === seat && hand.street === 'preflop' && s.bet === view.settings.bigBlind ? 'BB ' : ''}
                  {chips(s.bet)}
                </div>
              )}
            </React.Fragment>
          );
        })}
        <ReplayLayer rp={rp} xy={xy} geo={geo} />
        {who.card}
        {tea !== null && theme === 'anime' && !hold && (
          <GeishaTea key={String(tea)} stops={view.seats.map((s, i) => (s ? xy(i) : null)).filter(Boolean)} center={{ x: geo.cx, y: geo.cy }} onDone={() => setTea(null)} />
        )}
        {bit && !hold && (() => {
          const seated = view.seats[bit.seat]?.playerId === bit.playerId;
          const loser = { ...bit, ...(seated ? xy(bit.seat) : { x: geo.cx, y: 100 }) };
          const punchers = view.seats.map((s, i) => (s && s.playerId !== bit.playerId ? { playerId: s.playerId, name: handle(s.name), ...xy(i) } : null)).filter(Boolean);
          const reduced = reducedMotion();
          return <AllInBit key={`${bit.number}:${bit.seat}`} loser={loser} punchers={punchers} stage={{ x: geo.cx, y: geo.cy + geo.fry * 0.72 }} w={w} h={h} size={bust} avatars={view.avatars} reduced={reduced} onDone={() => setBit(null)} />;
        })()}
        {sweep && !bit && (() => {
          const posOf = (p) => {
            const seated = p.seat >= 0 && view.seats[p.seat]?.playerId === p.playerId;
            return seated ? xy(p.seat) : { x: geo.cx, y: 88 };
          };
          const reduced = reducedMotion();
          const winner = { ...view.sweep.winner, ...posOf(view.sweep.winner) };
          const victims = (view.sweep.victims || []).map((v) => ({ ...v, ...posOf(v) }));
          return <TableSweep key={sweep.id} mode={sweep.mode} winner={winner} victims={victims} focusId={sweep.focusId} avatars={view.avatars} w={w} h={h} size={bust} reduced={reduced} onDone={finishSweep} />;
        })()}
      </>}
    </div>
  );
}

/** A − / + button: one tap moves one step; holding it keeps going. */
function StepButton({ label, text, onStep, disabled }) {
  const hold = useRef({});
  const fn = useRef(onStep); fn.current = onStep;
  const stop = () => { clearTimeout(hold.current.t); clearInterval(hold.current.i); };
  useEffect(() => stop, []);
  const start = (e) => {
    if (e.button || disabled) return;
    stop(); fn.current();
    hold.current.t = setTimeout(() => { hold.current.i = setInterval(() => fn.current(), 90); }, 380);
  };
  return (
    <button type="button" className="btn small step" disabled={disabled} aria-label={label} title={label}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) onStep(); /* keyboard and assistive tech: no pointer events */ }}>{text}</button>
  );
}

function ActionBar({ view, onAct }) {
  const L = view.legal;
  const hand = view.hand;
  const [amount, setAmount] = useState(L.minRaiseTo || 0);
  const [raising, setRaising] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setAmount(L.minRaiseTo || 0); setRaising(false); }, [hand.number, hand.street, L.minRaiseTo]);
  const go = async (a) => { setBusy(true); await onAct(a); setBusy(false); };
  const min = L.minRaiseTo, max = L.maxRaiseTo;
  const clamp = (v) => clampBet(v, min, max);
  const smallBlind = Math.max(1, view.settings.smallBlind);
  const fine = Math.max(5, smallBlind), coarse = Math.max(10, fine, view.settings.bigBlind);
  const presets = L.canRaise ? betPresets({ min, max, pot: hand.pot, toCall: L.toCall, currentBet: L.currentBet, step: smallBlind }) : [];
  const verb = L.isBet ? 'Bet' : 'Raise to';
  const allInOnly = L.canRaise && min === max;
  const value = clamp(amount);
  const nudge = (dir, step) => setAmount((a) => stepBet(a, dir, step, min, max));
  const raiseBtn = (
    <button className="btn raise-btn" disabled={busy} onClick={() => go(value >= max || allInOnly ? { type: 'allin' } : { type: 'raise', amount: value })}>
      {value >= max || allInOnly ? `All-in ${chips(max)}` : `${verb} ${chips(value)}`}
    </button>
  );
  return (
    <div className={`actionbar ${raising ? 'raising' : ''}`}>
      <div className="mycards">{view.seats[view.me.seat].cards?.map((c) => <Card key={c} card={c} size="lg" />)}</div>
      {!raising ? (
        <div className="actions">
          <button className="btn fold" disabled={busy} onClick={() => (L.canCheck && !window.confirm('You can check for free. Fold anyway?') ? null : go({ type: 'fold' }))}>Fold</button>
          {L.canCheck
            ? <button className="btn check" disabled={busy} onClick={() => go({ type: 'check' })}>Check</button>
            : <button className="btn call" disabled={busy} onClick={() => go({ type: 'call' })}>Call {chips(L.toCall)}{L.toCall >= L.stack ? ' (all-in)' : ''}</button>}
          {L.canRaise && (allInOnly ? raiseBtn : <button className="btn raise-btn" disabled={busy} onClick={() => setRaising(true)}>{L.isBet ? 'Bet…' : 'Raise…'}</button>)}
        </div>
      ) : (
        <div className="raise" role="group" aria-label={L.isBet ? 'Choose your bet' : 'Choose your raise'}>
          <div className="raise-row presets">
            {presets.map(([label, v]) => <button key={label} type="button" className={`btn small ${value === v ? 'on' : ''}`} aria-pressed={value === v} onClick={() => setAmount(v)}>{label}</button>)}
          </div>
          <div className="raise-row stepper">
            <StepButton text={`−${chips(coarse)}`} label={`${chips(coarse)} less`} disabled={value <= min} onStep={() => nudge(-1, coarse)} />
            {coarse > fine && <StepButton text={`−${chips(fine)}`} label={`${chips(fine)} less`} disabled={value <= min} onStep={() => nudge(-1, fine)} />}
            <input type="number" inputMode="numeric" pattern="[0-9]*" className="amount" min={min} max={max} step={1} value={amount} enterKeyHint="done"
              onChange={(e) => setAmount(e.target.value === '' ? '' : +e.target.value)} onBlur={() => setAmount(value)} onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label={`${verb.replace(' to', '')} amount, ${chips(min)} to ${chips(max)}`} />
            {coarse > fine && <StepButton text={`+${chips(fine)}`} label={`${chips(fine)} more`} disabled={value >= max} onStep={() => nudge(1, fine)} />}
            <StepButton text={`+${chips(coarse)}`} label={`${chips(coarse)} more`} disabled={value >= max} onStep={() => nudge(1, coarse)} />
          </div>
          <div className="raise-row confirm">
            <button type="button" className="btn small back" onClick={() => setRaising(false)} aria-label="Back to fold, call and raise">←</button>
            <input type="range" min={0} max={SLIDER_MAX} step={1} value={betToSlider(value, min, max)} onChange={(e) => setAmount(sliderToBet(+e.target.value, min, max, smallBlind))}
              aria-label="Amount slider" aria-valuetext={chips(value)} />
            {raiseBtn}
          </div>
        </div>
      )}
    </div>
  );
}

/** Phone header: one labelled menu instead of a row of icon buttons. Its rows are the same controls the wide header shows. */
function TableMenu({ open, setOpen, children }) {
  const box = useRef(null), trigger = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', key); };
  }, [open, setOpen]);
  return (
    <div className="tp-menu-wrap" ref={box}>
      <button type="button" ref={trigger} className={`btn small tp-menu-btn ${open ? 'on' : ''}`} aria-expanded={open} aria-controls="table-menu" onClick={() => setOpen(!open)} data-test="table-menu-btn">
        Menu <span aria-hidden="true">▾</span>
      </button>
      {open && <div id="table-menu" className="tp-menu" role="group" aria-label="Table menu" data-test="table-menu">{children}</div>}
    </div>
  );
}

function Info({ view, post, seated, code }) {
  const s = seated ? view.seats[view.me.seat] : null;
  const [saving, setSaving] = useState(false);
  async function changeSetting(key, on) {
    setSaving(true);
    try { await post('settings', { [key]: on }); }
    finally { setSaving(false); }
  }
  return (
    <div className="info-pane">
      {s && view.status !== 'closed' && (
        <div className="block">
          <h3>You</h3>
          <p>Stack <b className="num">{chips(s.stack)}</b> · Net <b className={`num ${s.net >= 0 ? 'pos' : 'neg'}`}>{signed(s.net)}</b></p>
          <div className="row wrap">
            {view.me.canRebuy && !view.tourney && <button className="btn small primary" onClick={() => post('rebuy')}>Rebuy {money(view.settings.buyIn)}</button>}
            {s.sittingOut
              ? <button className="btn small" onClick={() => post('sitout', { sitOut: false })}>I'm back</button>
              : <button className="btn small" onClick={() => post('sitout', { sitOut: true })}>Sit out</button>}
            {!s.leaving && <button className="btn small" onClick={() => window.confirm('Leave the table? Your chips go back to your bankroll (after this hand if you are in it).') && post('leave')}>Leave table</button>}
          </div>
          {s.sittingOut && <p className="muted small">You're sitting out: you won't be dealt in. If it's your turn in a hand, you check or fold right away. Each hand dealt without you counts as a missed turn: after 3 in a row your seat opens up and your chips go back to your bankroll (rejoin any time).</p>}
        </div>
      )}
      <div className="block">
        <h3>Table</h3>
        <p className="small">Room <b className="mono">{code}</b> · Blinds {chips(view.settings.smallBlind)}/{chips(view.settings.bigBlind)} · Buy-in {money(view.settings.buyIn)} · {formatDuration(view.settings.turnSeconds)} a turn</p>
        <p className="small muted info-rules">{view.tourney ? 'No rebuys in a tourney: one buy-in each, and busting out means you are done at this table.' : <>Rebuys {view.settings.maxRebuys < 0 ? 'unlimited' : view.settings.maxRebuys === 0 ? 'off' : `${view.settings.maxRebuys} each`}. </>}If your time runs out you check when you can, otherwise fold. Miss 3 turns in a row and your seat opens up (rejoin any time).</p>
        {view.me.isHost && view.status !== 'closed' && <fieldset className="host-settings" disabled={saving}>
          <legend>Host settings</legend>
          <label className="nt-check"><input type="checkbox" checked={!!view.settings.autoCheck} onChange={(e) => changeSetting('autoCheck', e.target.checked)} /> Automatically check when free</label>
          <label className="nt-check"><input type="checkbox" checked={!!view.settings.skipPreflop} onChange={(e) => changeSetting('skipPreflop', e.target.checked)} /> Skip first betting round</label>
          <p className="small muted">Applies next hand; players can override their own Check if free.</p>
          <p className="small muted" role="status">{saving ? 'Saving…' : 'Changes save automatically.'}</p>
        </fieldset>}
        <div className="row wrap">
          <button className="btn small" onClick={() => navigate('/leaderboard/poker')} data-test="menu-poker-board">Poker leaderboard</button>
          {'Notification' in window && Notification.permission === 'default' && <button className="btn small" onClick={() => Notification.requestPermission()}>Notify me on my turn</button>}
          {view.me.isHost && view.status !== 'closed' && !view.bots && view.visibility !== 'public' && <button className="btn small" onClick={() => window.confirm('Make this table public? It will be listed in Public tables for any signed-in player to join, and it cannot be made private again.') && post('visibility', { visibility: 'public' })} data-test="host-make-public">Make table public (host)</button>}
          {view.me.isHost && view.status !== 'closed' && <button className="btn small" onClick={() => post('gags', { off: !view.gagsOff })} data-test="host-gags">{view.gagsOff ? 'Allow gags & spectacles (host)' : 'Turn gags & spectacles off (host)'}</button>}
          {view.me.isHost && view.status !== 'closed' && <button className="btn small" onClick={() => post('tobacco', { off: !view.smokeOff })} data-test="host-smoke">{view.smokeOff ? 'Allow Smoke Shop (host)' : 'Turn Smoke Shop off (host)'}</button>}
          {view.me.isHost && view.status !== 'closed' && <button className="btn small" onClick={() => window.confirm('Close this table for everyone? Any hand in progress is cancelled and bets are returned.') && post('close')}>Close table (host)</button>}
        </div>
      </div>
      {view.lastHand && <LastHand view={view} />}
    </div>
  );
}

// This player has the table open and in front right now.
function HereDot() {
  return <i className="here-dot" data-test="here-dot" title="At the table now"><span className="sr-only">At the table now. </span></i>;
}

function Standings({ view }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  return (
    <Paged items={view.standings} rowH={44} className="standings"
      header={<div className="st-row st-head"><span>Name</span><span>Chips</span><span>In</span><span>Net</span></div>}
      render={(p) => (
        <div className={`st-row ${p.seated ? '' : 'muted'}`}>
          <span className="st-name"><Bust id={p.playerId} avatar={view.avatars?.[p.playerId]} size={26} still />{p.seated && view.here?.includes(p.playerId) && <HereDot />}<span className="st-who" title={handle(p.name)}>{handle(p.name)}</span>{p.playerId === view.hostId ? <i className="muted"> · host</i> : ''}{!p.seated ? <i className="muted"> (left)</i> : ''}</span>
          <span className="num">{chips(p.seated ? p.stack : p.cashOut)}</span>
          <span className="num">{chips(p.buyIn)}</span>
          <span className={`num ${p.net >= 0 ? 'pos' : 'neg'}`}>{signed(p.net)}</span>
        </div>
      )} />
  );
}

function HandLog({ view }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const items = view.log.filter((e) => !(e.ev?.k === 'win' && e.ev.showdown)).reverse(); // v43: the silent pot-push event is for the replay only
  return (
    <Paged items={items} rowH={40} className="log" resetKey={view.log.length}
      empty={<p className="muted small">Nothing has happened yet.</p>}
      render={(l) => (
        <div className={`log-row ${l.text.startsWith('---') ? 'sep' : ''}`}>
          <span className="time">{new Date(l.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
          <span className="log-text">{l.text}</span>
        </div>
      )} />
  );
}

function LastHand({ view }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const lh = view.lastHand;
  return (
    <div className="lasthand">
      <h3>Hand {lh.number} result</h3>
      <ul>
        {lh.winners.map((w) => <li key={w.seat}><b>{handle(w.name)}</b> won {chips(w.amount)}{w.hand ? ` with ${w.hand}` : ''}</li>)}
      </ul>
      {Object.keys(lh.shown || {}).length > 0 && (
        <div className="shown">
          {Object.entries(lh.shown).map(([seat, s]) => (
            <div key={seat} className="shown-row">
              <span className="shown-name">{handle(s.name || view.seats[seat]?.name) || `Seat ${+seat + 1}`}</span>
              {s.cards.map((c) => <Card key={c} card={c} size="sm" />)}
              <span className="muted small">{s.hand}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


function useMusic() {
  const [st, setSt] = useState(music.state);
  useEffect(() => music.subscribe(setSt), []);
  return st;
}

/** Speaker in the table header: opens a small panel with music on/off, volume and the tune that's playing. */
export function MusicButton() {
  const st = useMusic();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, [open]);
  const label = st.on ? `Music on${st.title ? `: ${st.title}` : ''}` : 'Music off';
  return (
    <div className="music" ref={ref}>
      <button className={`btn small music-btn ${st.on ? 'live' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" aria-label={`${label}. Music settings`} title={label} data-on={st.on}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
          {st.on ? <><path d="M16 9.5a3.5 3.5 0 0 1 0 5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /><path d="M18.5 7a7 7 0 0 1 0 10" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /></>
            : <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
        </svg>
        <span className="menu-label">Music · {st.on ? 'on' : 'off'}</span>
      </button>
      {open && (
        <div className="music-pop" role="dialog" aria-label={st.set === 'jp' ? '8-bit Japan' : 'Saloon piano'}>
          <div className="row mp-top">
            <b className="small">{st.set === 'jp' ? '8-bit Japan' : 'Saloon piano'}</b>
            <button className={`btn small ${st.on ? 'on' : ''}`} onClick={() => music.setOn(!st.on)} aria-pressed={st.on}>{st.on ? 'On' : 'Off'}</button>
          </div>
          <input type="range" min="0" max="100" step="5" value={Math.round(st.vol * 100)} aria-label="Music volume"
            onChange={(e) => { music.setVolume(e.target.value / 100); if (!st.on && +e.target.value > 0) music.setOn(true); }} />
          <div className="row mp-now">
            <span className="small muted ell">{st.on ? (st.themeMuted ? 'Muted in this theme' : st.playing && st.title ? `♪ ${st.title} (${st.year})` : 'Starting…') : 'Off on this device'}</span>
            {st.on && st.playing && <button className="btn small ghost" onClick={() => music.next()}>Next ›</button>}
          </div>
          {st.theme !== 'saloon' && (
            <label className="row mp-mute small"><input type="checkbox" checked={st.themeMuted} onChange={(e) => music.setThemeMute(st.theme, e.target.checked)} /> Mute in the {THEMES[st.theme]?.name || st.theme} theme</label>
          )}
        </div>
      )}
    </div>
  );
}

/** Over the felt: "X is fighting Guntrad: Watch", your own unfinished fight, and the latest fight's result. */
function FightPills({ view, myId, watch, now, seen, onSeen, onWatch, onForfeit }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const f = view.fight;
  if (!f) return null;
  if (watch.live) {
    return (
      <div className="fight-pill" role="status">
        <span>⚔ <b>{handle(f.name)}</b> is fighting Guntrad!</span>
        <button className="btn small primary" onClick={onWatch}>Watch</button>
        <button className="x" onClick={() => watch.hide(f.id)} aria-label="Dismiss">✕</button>
      </div>
    );
  }
  if (f.status === 'running' && f.playerId === myId) {
    return (
      <div className="fight-pill" role="status">
        <span>Your fight with Guntrad is still on the clock.</span>
        <button className="btn small" onClick={onForfeit}>Forfeit</button>
      </div>
    );
  }
  if ((f.status === 'won' || f.status === 'lost') && f.endedAt && now - f.endedAt < 45000 && !seen.has(f.id)) {
    const who = f.playerId === myId ? 'You' : handle(f.name);
    return (
      <div className="fight-pill done" role="status">
        <span>{f.status === 'won' ? `🏆 ${who} beat Guntrad! Big blind covered.` : `${who === 'You' ? 'You' : who} lost to Guntrad: ${money(f.stake || 0)} ${f.into === 'house' ? 'to the house' : 'dead money in the pot'}.`}</span>
        <button className="x" onClick={() => onSeen(f.id)} aria-label="Dismiss">✕</button>
      </div>
    );
  }
  return null;
}
