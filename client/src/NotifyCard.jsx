// Turn alerts for the player: the settings card (email, push, which games) and Calhoun's invite, the little bottom
// sheet where the Cowboy Cricket pitches "Notify me" (and, on an iPhone, how to put the site on the home screen first).
// The server owns every rule (server/turnAlerts.js, server/installBonus.js); this file only shows and sets.
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, refreshSession } from './api.js';
import { useModes } from './modes/Modes.jsx';
import { enablePush, disablePush, isIOS, isStandalone, pushSupported, thisDeviceSubscribed } from './push.js';
import './table/calhoun.css';
import './notify.css';

const SNOOZE_KEY = 'bba.calhounInvite';
const snoozed = () => { try { const v = JSON.parse(localStorage.getItem(SNOOZE_KEY)); return v === 'never' || (typeof v === 'number' && v > Date.now()); } catch { return false; } };
const snooze = (days) => { try { localStorage.setItem(SNOOZE_KEY, JSON.stringify(days ? Date.now() + days * 864e5 : 'never')); } catch { /* private mode */ } };

export function useNotify() {
  const [st, setSt] = useState(null); const [err, setErr] = useState('');
  const reload = useCallback(() => api('GET', '/me/notify').then(setSt).catch((e) => setErr(e.message)), []);
  useEffect(() => { reload(); }, [reload]);
  return { st, setSt, err, reload };
}

/** Calhoun's pitch. `st` is the /me/notify status. onClose(kind) with 'later' | 'never' | 'done'. */
export function CalhounInvite({ st, onClose, onStatus }) {
  const ios = isIOS(), installed = isStandalone(), can = pushSupported();
  const bonus = st?.bonus?.state === 'available';
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [phase, setPhase] = useState('ask'); // ask | wait | banked | on
  const needsInstall = ios && !can; // iPhone Safari tab: push only exists once it is on the home screen
  const go = async () => {
    setBusy(true); setErr('');
    try {
      let s = await enablePush(st.push.key); onStatus?.(s);
      if (installed && bonus) {
        setPhase('wait');
        for (let i = 0; i < 6 && s.bonus?.state === 'available'; i++) { await new Promise((r) => setTimeout(r, 2000)); s = await api('GET', '/me/notify'); onStatus?.(s); }
        if (s.bonus?.state === 'claimed') { await refreshSession(); setPhase('banked'); } else setPhase('on');
      } else setPhase('on');
    } catch (e) { setErr(e.message); setPhase('ask'); } finally { setBusy(false); }
  };
  const say = phase === 'banked' ? 'There it is: $1,000 and 10 smokes, banked. A few of those smokes are mine, partner.'
    : phase === 'wait' ? 'Hold still. The first ping is riding in now.'
      : phase === 'on' ? 'You\u2019re on the list. I\u2019ll tip you off when it\u2019s your turn.'
        : bonus ? 'Psst, partner. Insider tip: put this place on your home screen, tap Notify me, and your first ping banks you $1,000 and 10 smokes. Spare a few for me.'
          : 'Psst, partner. Tap Notify me and I\u2019ll tip you off the second it\u2019s your turn.';
  return createPortal(
    <div className="ch-scrim" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) { snooze(14); onClose('later'); } }}>
      <section className="ch-panel ntf-invite" role="dialog" aria-modal="true" aria-label="Calhoun's tip" data-test="calhoun-invite">
        <button className="ch-x" aria-label="Close" onClick={() => { snooze(14); onClose('later'); }}>×</button>
        <div className="ch-offer">
          <img className="ch-big ntf-sprite" src="/calhoun/point.png" alt="Calhoun the Cowboy Cricket, pointing" />
          <div className="ch-offer-r">
            <h3 className="script">Calhoun</h3>
            <span className="kicker">The Cowboy Cricket</span>
            <p className="ch-say"><i>“{say}”</i></p>
          </div>
        </div>
        {phase === 'ask' && needsInstall && (
          <ol className="ntf-steps" data-test="ios-steps">
            <li><b>1</b><span>Tap <u>Share</u> <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> in Safari</span></li>
            <li><b>2</b><span>Pick <u>Add to Home Screen</u></span></li>
            <li><b>3</b><span>Open it from there, tap <u>Notify me</u></span></li>
          </ol>
        )}
        {phase === 'ask' && bonus && !installed && !needsInstall && <p className="ch-fine">The bonus pays from the installed app: browser menu, then Add to Home screen.</p>}
        {err && <p className="ch-err" role="alert">{err}</p>}
        <div className="ntf-btns">
          {phase === 'ask' && !needsInstall && <button className="btn primary" disabled={busy || !st?.push?.key} onClick={go} data-test="notify-me">{busy ? 'One sec…' : 'Notify me'}</button>}
          {phase === 'ask' ? <button className="btn ghost" onClick={() => { snooze(14); onClose('later'); }}>{needsInstall ? 'Got it' : 'Not now'}</button>
            : <button className="btn primary" disabled={phase === 'wait'} onClick={() => onClose('done')}>{phase === 'banked' ? 'Much obliged' : 'Done'}</button>}
        </div>
        {phase === 'ask' && <button className="ntf-never" onClick={() => { snooze(0); onClose('never'); }}>Don&rsquo;t ask again</button>}
      </section>
    </div>, document.body);
}

/** Shows the invite once in a while, on the lobby, for a signed-in player who hasn't turned push on here. */
export function InviteGate({ me, path }) {
  const { safe } = useModes(); // Calhoun sits out Family and Work modes
  const [st, setSt] = useState(null); const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!me || safe || (me.gold?.state === 'live' && !me.gold.claimed) || path !== '/' || snoozed() || !(isIOS() || pushSupported())) return undefined;
    let dead = false; let timer = 0;
    (async () => {
      const [s, here] = await Promise.all([api('GET', '/me/notify').catch(() => null), pushSupported() ? thisDeviceSubscribed() : false]);
      if (dead || !s?.push?.available) return;
      const wantsBonus = s.bonus?.state === 'available' && isStandalone() && !s.push.standalone;
      if (here && !wantsBonus) return;
      setSt(s); timer = setTimeout(() => setOpen(true), 2500);
    })();
    return () => { dead = true; clearTimeout(timer); };
  }, [me?.id, safe, path]);
  return open && st ? <CalhounInvite st={st} onStatus={setSt} onClose={() => setOpen(false)} /> : null;
}

/** Profile → Alerts: email, push and which games, on one phone screen. */
export function TurnAlertsCard() {
  const { st, setSt, err: loadErr } = useNotify();
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [addr, setAddr] = useState(''); const [editing, setEditing] = useState(false); const [invite, setInvite] = useState(false);
  const [here, setHere] = useState(false);
  useEffect(() => { document.querySelector('.profile .tabs button.on')?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }, []);
  useEffect(() => { if (pushSupported()) thisDeviceSubscribed().then(setHere); }, [st?.push?.devices]);
  if (!st) return <div className="account ntf-card"><p className="muted small">{loadErr || 'Loading…'}</p></div>;
  const run = async (fn, ok = '') => { setBusy(true); setErr(''); setMsg(''); try { const r = await fn(); if (r?.email) setSt(r); setMsg(ok); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const set = (body, ok) => run(() => api('POST', '/me/notify/prefs', body), ok);
  const { email, push } = st;
  const showForm = email.available && (editing || (!email.address && !email.pending));
  return (
    <div className="account ntf-card" data-test="turn-alerts">
      <div className="ntf-head"><h2 className="display ntf-title">Turn alerts</h2><p className="small muted">Get pinged when it&rsquo;s your move. Never while you&rsquo;re already here.</p></div>

      <div className="ntf-sec">
        <label className="ntf-row"><span className="ntf-name">Email</span>
          <input type="checkbox" className="ntf-sw" role="switch" checked={email.on} disabled={busy || !email.available} onChange={(e) => set({ email: e.target.checked })} aria-label="Email alerts" /></label>
        {!email.available ? <p className="small muted">Email alerts aren&rsquo;t switched on yet.</p>
          : showForm ? (
            <form className="ntf-form" onSubmit={(e) => { e.preventDefault(); run(() => api('POST', '/me/notify/email', { email: addr || email.candidate || '' }).then((r) => { setEditing(false); return r; }), 'Check your inbox and tap the button to confirm.'); }}>
              <input type="email" inputMode="email" autoComplete="email" placeholder={email.candidate || 'you@example.com'} value={addr} onChange={(e) => setAddr(e.target.value)} aria-label="Email address" />
              <button className="btn small primary" disabled={busy || !(addr || email.candidate)}>Confirm</button>
            </form>
          ) : email.pending && !email.address ? <p className="small">Waiting for you to tap the link we sent to <b className="ell">{email.pending}</b>. <button className="ntf-link" onClick={() => setEditing(true)}>Change</button></p>
            : (
              <p className="small ntf-addr"><b className="ell">{email.address}</b>
                <button className="ntf-link" disabled={busy} onClick={() => run(() => api('POST', '/me/notify/test', { channel: 'email' }).then(() => null), 'Test sent.')}>Test</button>
                <button className="ntf-link" onClick={() => { setAddr(''); setEditing(true); }}>Change</button></p>
            )}
      </div>

      <div className="ntf-sec">
        <label className="ntf-row"><span className="ntf-name">Push <span className="muted small">{push.devices ? `${push.devices} device${push.devices === 1 ? '' : 's'}` : ''}</span></span>
          {here || push.devices ? <input type="checkbox" className="ntf-sw" role="switch" checked={push.on && push.devices > 0} disabled={busy || !push.available} onChange={(e) => { if (!e.target.checked && here) run(() => disablePush().then(() => api('GET', '/me/notify')).then((r) => { setSt(r); return null; })); else set({ push: e.target.checked }); }} aria-label="Push alerts" /> : null}</label>
        {!push.available ? <p className="small muted">Push alerts aren&rsquo;t switched on yet.</p>
          : !here ? <div className="ntf-notify"><button className="btn small primary" disabled={busy} onClick={() => setInvite(true)} data-test="open-invite">Notify me</button>
            <span className="small muted">{isIOS() && !pushSupported() ? 'Add to Home Screen first.' : 'On this device.'}</span></div>
            : <p className="small"><button className="ntf-link" disabled={busy} onClick={() => run(() => api('POST', '/me/notify/test', { channel: 'push' }).then(() => null), 'Sent. Look for the notification.')}>Send a test</button></p>}
      </div>

      <div className="ntf-sec">
        <span className="ntf-name">Which games</span>
        <div className="ntf-games" role="group" aria-label="Games to alert for">
          {Object.entries(st.games).map(([k, g]) => <button key={k} className={`ntf-chip ${g.on ? 'on' : ''}`} aria-pressed={g.on} disabled={busy} onClick={() => set({ games: { [k]: !g.on } })}>{g.label}</button>)}
        </div>
      </div>
      <p className="ch-fine ntf-fine">Every email has a one-click unsubscribe.{st.bonus?.state === 'available' && push.available ? ' Install bonus waiting: $1,000 and 10 smokes.' : ''}</p>
      {msg && <p className="small ok" role="status">{msg}</p>}{err && <p className="error small" role="alert">{err}</p>}
      {invite && <CalhounInvite st={st} onStatus={setSt} onClose={() => setInvite(false)} />}
    </div>
  );
}
