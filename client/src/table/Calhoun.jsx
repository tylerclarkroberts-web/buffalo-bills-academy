// Calhoun the Cowboy Cricket: Tyler's pixel-art old-timer (client/public/calhoun/*.png), always in his chair by the
// rail, watching. Tap him with a live hand, hand over a cigarette, and he lights up and reads YOUR hand: the move he'd
// make, the odds behind it, and what every other option is worth. All of the math is server-side
// (server/engine/calhoun.js); this file only draws him and the panel.
// When anybody gives him one, everybody at the table sees him light up (players who opted out of tobacco moments,
// and tables where the host turned the Smoke Shop off, see him tuck it away instead). Hidden in Family and Work modes.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api.js';
import { reducedMotion } from '../themes/store.js';
import { POSE_FRAMES, FRAME_SIZE, REF_H, ADVICE_SEQ, EVENT_MS, GIFT_MS, basePose, watching, eventPose, fidgetPose, pickPose, advicePose, giveLabel, crispScale, crispBox, watchPose, watchSays, watchLine, watchTotalMs, WATCH_TOTAL_MS } from './calhounPose.js';
import './calhoun.css';

const ART = (k) => `/calhoun/${k}.png`;
export const CALHOUN_FRAMES = POSE_FRAMES;
const SMOKE_SEQ = ADVICE_SEQ;
export const SMOKE_MS = SMOKE_SEQ.reduce((a, [, ms]) => a + ms, 0);

/** Somebody handed him a cigarette (the SSE 'bba-calhoun' push): he sits back and smokes it for a while. */
function useGiftPose(at) {
  const [pose, setPose] = useState(null);
  useEffect(() => {
    if (!at) return undefined;
    setPose('sit-smoke'); const id = setTimeout(() => setPose(null), GIFT_MS);
    return () => clearTimeout(id);
  }, [at]);
  return pose;
}

/** A seated reaction (sit-carve | sit-smoke) held for a beat whenever the table changes in a way he'd notice. */
function useEventPose(view) {
  const prev = useRef(null);
  const [ev, setEv] = useState(null);
  const timer = useRef(0);
  useEffect(() => {
    const k = eventPose(prev.current, view);
    prev.current = view;
    if (k) { clearTimeout(timer.current); setEv(k); timer.current = setTimeout(() => setEv(null), EVENT_MS[k] || 6000); }
  }, [view]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return ev;
}

/**
 * A watch changing hands (see calhounPose.js watchPose): returns his frame and line for a while after `key` changes,
 * { pose: null, say: null } the rest of the time. `key` is any truthy stamp, a new one restarts it.
 * `kind` is 'roly' (default, may smoke). Cicada-only and Casi-roach-only changes do not start a sequence.
 */
export function useWatchSequence(key, noSmoke, kind = 'roly') {
  const [t, setT] = useState(null);
  useEffect(() => {
    if (!key) { setT(null); return undefined; }
    const t0 = Date.now(); setT(0);
    const total = watchTotalMs(kind);
    const id = setInterval(() => { const e = Date.now() - t0; if (e >= total) { clearInterval(id); setT(null); } else setT(e); }, 200);
    return () => clearInterval(id);
  }, [key, kind]);
  return t == null ? { pose: null, say: null } : { pose: watchPose(t, noSmoke, kind), say: watchSays(t, kind) ? watchLine(noSmoke, kind) : null };
}
/** At the table: when the watch changes hands while you are watching, he does it for every seat. A change that
 * was already there when you opened the table does not replay. */
function useTableWatchKey(view) {
  const seen = useRef(null);
  const [key, setKey] = useState(0);
  const at = view?.watch?.at || 0;
  const kind = view?.watch?.watch;
  useEffect(() => {
    if (seen.current === null) { seen.current = at; return; }
    if (at && at !== seen.current) {
      seen.current = at;
      // Cicada-only or Casi-roach-only: he stays put. A change that includes the Roly Polyex still gets the hat tip.
      const quiet = kind === 'cicada' || kind === 'roach';
      if (!quiet) setKey(at);
    }
  }, [at, kind]);
  return key;
}

/** The seeded idle fidget (same moment at every seat); checked twice a second, re-renders only on a change. */
function useFidget(code, on, noSmoke) {
  const [f, setF] = useState(null);
  useEffect(() => {
    if (!on) { setF(null); return undefined; }
    const tick = () => setF(fidgetPose(code || '', Date.now(), { noSmoke }));
    tick(); const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [code, on, noSmoke]);
  return f;
}

const dprNow = () => (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
/** Inline size for a frame so each art pixel is a whole number of device pixels (or as close as the box allows). */
export function crispStyle(frame, wantCss, dpr = dprNow()) {
  const s = crispScale(wantCss, REF_H, dpr);
  return crispBox(frame, s, dpr);
}
const shortScreen = () => typeof window !== 'undefined' && window.innerHeight <= 760;
function Sprite({ frame, want, className, alt = '' }) {
  return <img className={className} src={ART(frame)} alt={alt} draggable="false" style={crispStyle(frame, want)} />;
}

/** Preload every frame once so the smoking sequence never flashes an empty box. */
let preloaded = false;
function preload() { if (preloaded || typeof Image === 'undefined') return; preloaded = true; for (const k of CALHOUN_FRAMES) { const i = new Image(); i.src = ART(k); } }

/** Him, in his chair, on the felt-box. `onOpen` opens the panel (only when you're seated). `boxH` is the felt-box
 * height in CSS px; his frames are sized from it in whole art pixels. Mood frames come from ./calhounPose.js. */
export function CalhounChair({ code, view, onOpen, crowd, boxH = 0, boxW = 0, tall = true }) {
  const [lit, setLit] = useState(0);
  useEffect(() => { preload(); const on = (e) => setLit(e.detail?.at || Date.now()); window.addEventListener('bba-calhoun', on); return () => window.removeEventListener('bba-calhoun', on); }, []);
  const noSmoke = !!(view.noSmoke || view.smokeOff);
  const gift = useGiftPose(lit);
  const event = useEventPose(view);
  const wm = useWatchSequence(useTableWatchKey(view), noSmoke);
  const base = basePose(view);
  const watch = watching(view);
  const fidget = useFidget(code, !gift && !event && !watch && !wm.pose && base === 'sit', noSmoke);
  const pose = wm.pose || pickPose({ gift, event, base, watch, fidget, noSmoke }); // always a seated frame at the table
  const seat = view.me?.seat;
  const mine = Number.isInteger(seat) ? view.seats[seat] : null;
  const live = !!(view.hand && mine?.inHand && !mine.folded && view.hand.street !== 'showdown');
  const myTurn = live && view.hand.toAct === seat;
  // size: the old % box (21% tall / 27% wide / 17% crowded of the felt-box height), snapped to whole art pixels
  const want = (boxH || 0) * (crowd ? 0.17 : tall ? 0.21 : 0.27);
  const dpr = dprNow();
  const s = want > 0 ? crispScale(want, REF_H, dpr) : 0;
  const seatBox = s ? crispBox('sit', s, dpr) : null; // every seated frame shares this canvas
  // the seated canvas has headroom for the smoke; lift it so the hat sits where it always did
  const lift = s ? ((FRAME_SIZE.sit[1] - REF_H) * s) / dpr : 0;
  const left = seatBox ? (boxW || 0) * (tall ? 0.015 : 0.03) : undefined;
  return (
    <button type="button" className={`ch-chair ${crowd ? 'crowd' : ''} ${myTurn ? 'nudge' : ''} ${seatBox ? 'crisp' : ''}`} data-test="calhoun" data-pose={pose}
      style={seatBox ? { width: seatBox.width, height: seatBox.height, left, marginTop: -lift } : undefined}
      onClick={onOpen} disabled={!onOpen} aria-label="Calhoun the Cowboy Cricket. Give him a cigarette for advice on your hand." title="Calhoun the Cowboy Cricket">
      <img className="ch-sprite" src={ART(pose)} alt="" draggable="false" style={seatBox || undefined} />
      <span className="ch-plate"><b>Calhoun</b>{live ? <i>ask</i> : null}</span>
      {wm.say && <span className="ch-bubble" role="status" data-test="calhoun-say">{wm.say}</span>}
    </button>
  );
}

const VERDICT = { best: 'His pick', close: 'Close', worse: 'Worse' };
const signedChips = (n) => (n == null ? '' : `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}`);

/** The panel: give him a cigarette, watch him smoke, read the advice. */
export function CalhounPanel({ code, view, onClose, onBought, onAsked }) {
  const info = view.calhoun || { cigs: [], paid: false, cheapest: { id: 'tob-rollie', name: 'Hand-Rolled Cigarette', price: 150 } };
  const [stage, setStage] = useState('offer'); // offer | smoking | advice
  const [advice, setAdvice] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // which option's reasoning is expanded
  const noSmoke = !!(view.noSmoke || view.smokeOff);
  const [pose, setPose] = useState('sit');
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const seat = view.me?.seat;
  const mine = Number.isInteger(seat) ? view.seats[seat] : null;
  const live = !!(view.hand && mine?.inHand && !mine.folded && view.hand.street !== 'showdown');

  const ask = async (buyFirst) => {
    if (busy) return; setBusy(true); setErr('');
    try {
      if (buyFirst) { await api('POST', '/shop/buy', { id: info.cheapest.id }); onBought?.(); }
      const wantSmoke = !info.paid;
      let animEnd = 0;
      if (wantSmoke) {
        setStage('smoking');
        let t = 0; const seq = reducedMotion() ? [['savor', 700]] : noSmoke ? [['point', 900]] : SMOKE_SEQ;
        for (const [k, ms] of seq) { timers.current.push(setTimeout(() => setPose(k), t)); t += ms; }
        animEnd = Date.now() + t;
      }
      const r = await api('POST', `/tables/${code}/calhoun`, {});
      onAsked?.();
      const show = () => { setAdvice(r.advice); setPose(advicePose(r.advice)); setStage('advice'); setOpen(null); };
      timers.current.push(setTimeout(show, Math.max(0, animEnd - Date.now())));
    } catch (e) {
      timers.current.forEach(clearTimeout); timers.current = [];
      setStage('offer'); setPose('sit');
      setErr(e.code === 'needCig' ? 'He needs a cigarette first.' : e.message);
    } finally { setBusy(false); }
  };

  const cig = info.cigs[0];
  const body = (() => {
    if (stage === 'smoking') {
      return (
        <div className="ch-smoke" data-test="calhoun-smoking">
          <Sprite className="ch-big" frame={pose} want={shortScreen() ? 150 : 230} alt="Calhoun lighting up" />
          <p className="ch-say"><i>{noSmoke ? '*tucks it behind his antenna for later*' : pose === 'light' ? '*strikes a match on his boot*' : pose === 'exhale' ? '*a long, slow exhale*' : '*savors it, eyes closed*'}</i></p>
        </div>
      );
    }
    if (stage === 'advice' && advice) {
      const a = advice;
      return (
        <div className="ch-advice" data-test="calhoun-advice">
          <div className="ch-top">
            <Sprite className="ch-mini" frame={pose} want={shortScreen() ? 58 : 74} />
            <p className="ch-say"><i>{a.voice.open}</i></p>
          </div>
          <div className="ch-pick">
            <span className="kicker">{a.yourTurn ? 'Calhoun says' : 'When it gets to you'}</span>
            <b data-test="calhoun-best">{a.best.label}</b>
            <span className="ch-hand">{a.street === 'preflop' ? (a.chart ? `${a.key} · top ${a.chart.hand}% of hands` : `${a.key} · ${a.tier.name}`) : [a.made, ...(a.draws || [])].join(' + ')}</span>
          </div>
          <div className="ch-stats num">
            <span><b>{a.equity.pct}%</b>win</span>
            {a.price.toCall > 0 ? <span><b>{a.price.lineNeedPct ?? a.price.needPct}%</b>need</span> : <span><b>{a.equity.share}%</b>fair share</span>}
            {a.outs ? <span><b>{a.outs.count}</b>outs</span> : a.stack?.pushFold ? <span><b>{a.stack.bb}</b>big blinds</span> : <span><b>{a.equity.field ?? a.equity.opponents}</b>likely in</span>}
            <span><b>{a.price.pot}</b>pot</span>
          </div>
          <ul className="ch-opts">
            {a.options.map((o) => (
              <li key={o.type} className={`ch-opt v-${o.verdict} ${open === o.type ? 'open' : ''}`}>
                <button type="button" onClick={() => setOpen(open === o.type ? null : o.type)} aria-expanded={open === o.type}>
                  <span className="ch-opt-l">{o.label}</span>
                  <span className={`ch-tag v-${o.verdict}`}>{VERDICT[o.verdict]}</span>
                  {o.ev != null && <span className="ch-ev num" title="Rough chips this option is worth, ignoring later betting">{signedChips(o.ev)}</span>}
                </button>
                <p className="ch-why">{o.why}</p>
              </li>
            ))}
          </ul>
          <div className="ch-lesson">{a.voice.lesson.map((l, i) => <p key={i}>{l}</p>)}</div>
          <p className="ch-say close"><i>“{a.voice.close}”</i></p>
          <p className="ch-fine">{a.chart ? `Chart: ${a.chart.cite}. ` : ''}{a.equity.random != null ? `Simulated deals: the other ${a.equity.opponents === 1 ? 'player folds or calls' : `${a.equity.opponents} fold or call`} with sensible hands, not random cards.` : `${a.equity.trials.toLocaleString('en-US')} simulated deals against ${a.equity.opponents} random hand${a.equity.opponents === 1 ? '' : 's'}.`}{a.options.some((o) => o.ev != null) ? ' ± chips: rough value now, ignoring later bets.' : ''}{a.yourTurn ? '' : ' Not your turn yet: this may change.'}</p>
        </div>
      );
    }
    return (
      <div className="ch-offer" data-test="calhoun-offer">
        <Sprite className="ch-big" frame={live ? 'idle' : 'sit'} want={shortScreen() ? 150 : 190} alt="Calhoun the Cowboy Cricket" />
        <div className="ch-offer-r">
          <h3 className="script">Calhoun</h3>
          <span className="kicker">The Cowboy Cricket</span>
          {!live ? <p className="ch-say"><i>“Get yourself dealt in, partner. I don't read empty hands, and I don't smoke alone.”</i></p>
            : info.paid ? <p className="ch-say"><i>“Still got some of that last one burnin'. Ask away.”</i></p>
              : <p className="ch-say"><i>“A cigarette for a read. I'll show you the move, the odds, and why.”</i></p>}
          {live && (info.paid
            ? <button className="btn primary wide" disabled={busy} onClick={() => ask(false)} data-test="calhoun-ask">Ask again · free this street</button>
            : cig ? <button className="btn primary wide" disabled={busy} onClick={() => ask(false)} data-test="calhoun-give">🚬 {giveLabel(cig)}</button>
              : <button className="btn primary wide" disabled={busy} onClick={() => ask(true)} data-test="calhoun-buy">🚬 Buy him a {info.cheapest.name} · ${info.cheapest.price}</button>)}
          {live && !info.paid && <p className="ch-fine">{cig ? `${cig.from === 'mines' ? 'Bummed off the old-timers in the mine. ' : ''}One cigarette covers this street; re-asks are free till the next card.` : 'From the Smoke Shop, play money. One covers this street.'}</p>}
          {err && <p className="ch-err" role="alert">{err}</p>}
        </div>
      </div>
    );
  })();
  return createPortal(
    <div className="ch-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className={`ch-panel st-${stage}`} role="dialog" aria-label="Calhoun the Cowboy Cricket" data-test="calhoun-panel">
        <button className="ch-x" onClick={onClose} aria-label="Close">×</button>
        {body}
        {stage === 'advice' && <div className="ch-foot"><button className="btn small ghost" onClick={() => { setStage('offer'); setPose('sit'); }}>Back</button><button className="btn small" onClick={onClose}>Got it</button></div>}
      </section>
    </div>, document.body);
}
