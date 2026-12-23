// Guntrad's Leprechaun Gold: the one banner row (gold, or the Foreman's debt) and Guntrad's card with the rules and
// the notification setup. All money and rules live on the server (server/leprechaunGold.js); this only shows them.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, refreshSession, signInUrl } from '../api.js';
import { enablePush, isIOS, isStandalone, pushSupported } from '../push.js';
import { inAppBrowser } from '../inAppBrowser.js';
import { useCoarsePointer } from '../ui.jsx';
import { navigate } from '../App.jsx';
import { money } from '../util.js';
import './leprechaun.css';

const GOLD_AMOUNT = 15000;
const FACE = '/api/dealer.png?v=guntrad';
const seen = (k) => { try { return !!localStorage.getItem(k); } catch { return false; } };
const mark = (k) => { try { localStorage.setItem(k, '1'); } catch { /* private mode */ } };
/** The "it's over" banner/card is remembered per ending: the 9:00 result, then the pardon news. */
const overKey = (gold, id) => (gold?.result?.pardonedAt ? `bba.lg.pardon.${id}` : `bba.lg.over.${id}`);
// never over a live hand, the worksheet, or a newcomer picking a face
const busyOn = (path) => /^\/(t|bj|scum)\/.+/.test(path) || /^\/(worksheet|welcome|profile\/face)/.test(path);

export function timeLeft(ms) {
  if (ms <= 0) return 'now';
  const m = Math.ceil(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

/** What the gold state is for this viewer: from /me when signed in, asked once when signed out. */
export function useGold(me) {
  const [anon, setAnon] = useState(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!me) api('GET', '/leprechaun').then(setAnon).catch(() => {}); }, [me?.id]);
  const gold = me ? me.gold : anon;
  useEffect(() => {
    if (gold?.state !== 'live') return undefined;
    const tick = setInterval(() => setNow(Date.now()), 30000);
    // when 9:00 lands, fetch the new balances once
    const end = setTimeout(() => { refreshSession(); setNow(Date.now()); }, Math.max(1000, Math.min(2 ** 31 - 1, gold.endsAt - Date.now() + 2000)));
    return () => { clearInterval(tick); clearTimeout(end); };
  }, [gold?.state, gold?.endsAt]);
  return { gold, left: gold ? gold.endsAt - now : 0 };
}

/** Which banner (if any) takes the shell's one banner row. */
export function goldBanner(me, gold, path) {
  if (me && me.bankroll < 0) return path === '/worksheet' ? null : 'debt';
  if (gold?.state === 'live') return gold.claimed ? 'claimed' : 'offer';
  if (gold?.state === 'over' && gold.result && !seen(overKey(gold, me?.id))) return 'over';
  return null;
}

export function LeprechaunHost({ me, path, kind, gold, left }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!me || !gold || busyOn(path)) return;
    const asked = new URLSearchParams(window.location.search).has('gold');
    const stage = gold.state === 'live' ? (gold.claimed ? 'got' : 'offer') : gold.state === 'over' && gold.result ? 'over' : null;
    if (!stage) return;
    const key = stage === 'over' ? overKey(gold, me.id) : `bba.lg.${stage}.${me.id}`;
    if (asked || !seen(key)) { mark(key); setOpen(true); }
  }, [me?.id, gold?.state, gold?.claimed, gold?.result?.pardonedAt, path]);
  const close = () => {
    setOpen(false);
    if (gold?.state === 'over') mark(overKey(gold, me?.id));
    if (new URLSearchParams(window.location.search).has('gold')) navigate(window.location.pathname);
  };
  return (
    <>
      {kind === 'debt' && (
        <div className="evo-news-banner lg-banner lg-debt" role="status" data-test="debt-banner">
          <p><b>Foreman&rsquo;s debt: &minus;{money(-me.bankroll)}.</b> Buy-ins and bets are locked.</p>
          <button type="button" className="btn small" data-test="debt-go" onClick={() => navigate('/worksheet')}>Do the math</button>
        </div>
      )}
      {(kind === 'offer' || kind === 'claimed' || kind === 'over') && (
        <div className="evo-news-banner lg-banner" role="status" data-test="gold-banner">
          <img src={FACE} alt="" className="lg-chip" />
          <p>{kind === 'offer' ? <><b>Guntrad:</b> $15,000 in Leprechaun Gold.</> : kind === 'claimed' ? <><b>$15,000 Leprechaun Gold.</b> Gone in {timeLeft(left)}.</> : gold.result.pardonedAt ? <><b>The leprechaun got busted.</b> Everyone keeps $15,000.</> : <><b>The gold is gone.</b> You kept {money(gold.result.kept)}.</>}</p>
          <button type="button" className="btn small" data-test="gold-open" onClick={() => setOpen(true)}>{kind === 'offer' ? 'Get it' : 'Rules'}</button>
        </div>
      )}
      {open && gold && <GuntradCard me={me} gold={gold} left={left} onClose={close} />}
    </>
  );
}

const STEPS = {
  iphone: [
    <>Open <b>buffalobillsacademy.com</b> in <b>Safari</b>.</>,
    <>Tap <b>Share</b> <ShareIcon /> (tap <b>&middot;&middot;&middot;</b> first if you don&rsquo;t see it).</>,
    <>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</>,
    <>Open the new <b>icon</b>, sign in, tap the gold button, then <b>Allow</b>.</>,
  ],
  android: [
    <>Open <b>buffalobillsacademy.com</b> in <b>Chrome</b>.</>,
    <>Tap the <b>&#8942;</b> menu, top right.</>,
    <>Tap <b>Add to Home screen</b> or <b>Install app</b>.</>,
    <>Open the new <b>icon</b>, sign in, tap the gold button, then <b>Allow</b>.</>,
  ],
};
function ShareIcon() {
  return <svg className="lg-share" viewBox="0 0 24 24" aria-label="(the square with an arrow)" role="img"><path d="M12 15V3m0 0L8 7m4-4l4 4M7 10H5v11h14V10h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const WHY = {
  push_failed: 'Guntrad\u2019s test push didn\u2019t get through. Tap the button again.',
  device: 'This phone already collected under another name. One pot of gold per phone.',
  over: 'Too late. It\u2019s past nine.',
  sign_in: 'Sign in with your own account first.',
  no_push: 'Notifications aren\u2019t on yet.',
  off: 'The event isn\u2019t running.',
};

function Setup({ me, gold, onBack }) {
  const [os, setOs] = useState(isIOS() ? 'iphone' : /Android/i.test(navigator.userAgent) ? 'android' : 'iphone');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const wrongBrowser = inAppBrowser();
  const iosTab = isIOS() && !isStandalone(); // iPhone only allows push from the Home Screen icon
  const claim = async () => {
    setBusy(true); setErr('');
    try {
      const view = await api('GET', '/leprechaun');
      if (!view.pushKey) throw new Error(WHY.off);
      await enablePush(view.pushKey);
      const r = await api('POST', '/leprechaun/claim');
      if (!r.claimed) throw new Error(WHY[r.reason] || 'That didn\u2019t take. Try again.');
      await refreshSession();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <section className="lg-setup" data-test="gold-setup">
      <div className="lg-os" role="tablist" aria-label="Your phone">
        {[['iphone', 'iPhone'], ['android', 'Android']].map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={os === k} className={os === k ? 'on' : ''} onClick={() => setOs(k)}>{label}</button>)}
      </div>
      <ol className="lg-steps">{STEPS[os].map((s, i) => <li key={i}>{s}</li>)}</ol>
      {wrongBrowser && <p className="lg-err">You&rsquo;re inside another app&rsquo;s browser. Open this site in {os === 'iphone' ? 'Safari' : 'Chrome'} first.</p>}
      {!me ? <a className="lg-go" href={signInUrl()}>Sign in to claim</a>
        : iosTab ? <p className="lg-note" data-test="gold-ios-note">The claim button shows up once you open it from your Home Screen.</p>
          : pushSupported() ? <button type="button" className="lg-go" data-test="gold-claim" disabled={busy} onClick={claim}>{busy ? 'Hang on\u2026' : 'Enable Notifications & Claim $15,000'}</button>
            : <p className="lg-note">This browser can&rsquo;t get notifications. Follow the steps on your phone.</p>}
      {err && <p className="lg-err" role="alert">{err}</p>}
      {onBack && <button type="button" className="lg-link" onClick={onBack}>Back to the deal</button>}
    </section>
  );
}

function GuntradCard({ me, gold, left, onClose }) {
  const coarse = useCoarsePointer();
  const [page, setPage] = useState('deal'); // on a phone the deal and the setup each get their own screen
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  const over = gold.state === 'over';
  const needs = !over && !gold.claimed;
  const two = needs && !coarse;
  const r = gold.result;
  const pardoned = over && !!r?.pardonedAt;
  const quote = pardoned
    ? 'The leprechaun was apprehended by the Heeshee Mazode. Everybody keeps their $15,000. The Foreman\u2019s math is cancelled. Stay at the tables.'
    : over
    ? (r?.rank === 1 ? 'Most Texas Hold\u2019em winnings. Keep it. Don\u2019t make it weird.' : r?.rank === 2 ? 'Second place keeps half. I kept the other half.' : 'Poof. Gold does that. So does a good smoke.')
    : gold.claimed ? 'It\u2019s on your bankroll. Tomorrow at nine it goes up in smoke.' : 'Turn on notifications and it\u2019s yours. No notifications, no gold.';
  const deal = (
    <section className="lg-deal">
      <header>
        <img src={FACE} alt="Guntrad" className="lg-face" />
        <p className="lg-who">Guntrad &middot; Pit Boss</p>
      </header>
      <h2 className="lg-title">{pardoned ? 'The leprechaun got busted' : over ? 'The gold is gone' : <><span>$15,000</span> Leprechaun Gold</>}</h2>
      <p className="lg-quote">&ldquo;{quote}&rdquo;</p>
      {pardoned && r ? <p className="lg-status" data-test="gold-pardoned">Your <b>{money(GOLD_AMOUNT)}</b> stays with you{r.refunded > 0 ? <> &middot; <b>{money(r.refunded)}</b> returned</> : null}.</p> : over && r && <p className="lg-status">You finished <b>#{r.rank}</b> and kept <b>{money(r.kept)}</b>.</p>}
      {gold.claimed && !over && <p className="lg-status" data-test="gold-got">Yours until 9:00 AM MT &middot; <b>{timeLeft(left)}</b> left</p>}
      <dl className="lg-rules">
        <div><dt>Disappears</dt><dd>Wed 9:00 AM MT</dd></div>
        <div><dt>Most Texas Hold&rsquo;em winnings</dt><dd>keeps $15,000</dd></div>
        <div><dt>Second place</dt><dd>keeps $7,500</dd></div>
        <div><dt>Everyone else</dt><dd>loses the $15,000</dd></div>
        {pardoned ? <div><dt>The Foreman&rsquo;s math</dt><dd>cancelled</dd></div> : <div><dt>Go negative</dt><dd>5 min of 9th grade math for the Foreman</dd></div>}
      </dl>
      {needs && coarse && <button type="button" className="lg-go" data-test="gold-next" onClick={() => setPage('setup')}>Get my $15,000</button>}
      {over && !pardoned && me && me.bankroll < 0 && <button type="button" className="lg-go" onClick={() => { onClose(); navigate('/worksheet'); }}>Open the Foreman&rsquo;s worksheet</button>}
      {!needs && !(over && !pardoned && me && me.bankroll < 0) && <button type="button" className="lg-go" onClick={onClose}>{pardoned ? 'Back to the tables' : over ? 'Fine' : 'Deal me in'}</button>}
    </section>
  );
  return createPortal(
    <div className="lg-veil" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`lg-card${two ? ' two' : ''}`} role="dialog" aria-modal="true" aria-label="Leprechaun Gold from Guntrad" tabIndex={-1} ref={ref} data-test="gold-card">
        <button type="button" className="lg-x" aria-label="Close" onClick={onClose}>&times;</button>
        {two ? <>{deal}<Setup me={me} gold={gold} /></> : needs && page === 'setup' ? <Setup me={me} gold={gold} onBack={() => setPage('deal')} /> : deal}
      </div>
    </div>,
    document.body,
  );
}
