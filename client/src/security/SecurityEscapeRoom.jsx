import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import CanvasArt from './CanvasArt.jsx';
import { buzz, chime, click, clunk, hum } from './sfx.js';

const HOLD_MS = 1500;
const MARKS = {
  circle: <circle cx="10" cy="10" r="8" />, triangle: <path d="M10 2L19 18H1Z" />, square: <path d="M3 3H17V17H3Z" />,
  star: <path d="M10 1l2.6 6.2H19l-5.2 4.4 2 7L10 14.6 4.2 18.6l2-7L1 7.2h6.4Z" />, moon: <path d="M13 2a8.5 8.5 0 1 0 5 13A7 7 0 0 1 13 2Z" />,
};
const LOCKS = [['cabinet', 'Cabinet'], ['breakers', 'Power'], ['keypad', 'Door']];

function Lock({ label, onSubmit, busy }) {
  const [code, setCode] = useState('');
  const press = (k) => {
    click();
    if (k === '⌫') return setCode((c) => c.slice(0, -1));
    const next = (code + k).slice(0, 4);
    setCode(next);
    if (next.length === 4) { onSubmit(next); setTimeout(() => setCode(''), 350); }
  };
  return (
    <div className="sec-pad" role="group" aria-label={label}
      onKeyDown={(e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); }}>
      <output className="sec-readout" aria-label="Entered">{code.padEnd(4, '·')}</output>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => (k
        ? <button type="button" key={k} className="sec-key" disabled={busy} onClick={() => press(k)}>{k}</button> : <span key={i} />))}
    </div>
  );
}

function Breakers({ names, onThrow, busy }) {
  const [order, setOrder] = useState([]);
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);
  const start = () => {
    if (busy || order.length !== names.length || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => { timer.current = null; setHolding(false); clunk(); onThrow(order); setOrder([]); }, HOLD_MS);
  };
  const stop = () => { clearTimeout(timer.current); timer.current = null; setHolding(false); };
  useEffect(() => stop, []);
  const held = (e) => e.key === ' ' || e.key === 'Enter';
  return (
    <div className="sec-breakers">
      <div className="sec-switches">
        {names.map((n) => (
          <button type="button" key={n} className="sec-switch" aria-pressed={order.includes(n)} aria-label={`${n} breaker`}
            onClick={() => { click(); setOrder((o) => (o.includes(n) ? o : [...o, n])); }}>
            <i /><svg viewBox="0 0 20 20" aria-hidden="true">{MARKS[n]}</svg>
          </button>
        ))}
      </div>
      <button type="button" className={`sec-lever${holding ? ' sec-holding' : ''}`} disabled={busy || order.length !== names.length}
        onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (held(e)) { e.preventDefault(); if (!e.repeat) start(); } }} onKeyUp={(e) => { if (held(e)) stop(); }}>
        <span>Hold the main lever</span>
      </button>
      <button type="button" className="sec-link" disabled={!order.length} onClick={() => setOrder([])}>Reset switches</button>
    </div>
  );
}

export default function SecurityEscapeRoom({ detention: d, onStatus, onLeaving, onFree, onSignOut }) {
  const [open, setOpen] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const has = (s) => d.done.includes(s);
  useEffect(() => {
    let stop = hum();
    const wake = () => { stop ||= hum(); };
    window.addEventListener('pointerdown', wake);
    return () => { window.removeEventListener('pointerdown', wake); stop?.(); };
  }, []);
  useEffect(() => { setNote(''); }, [open]);

  const attempt = async (stage, answer) => {
    setBusy(true); setNote('');
    try {
      const r = await api('POST', '/detention/stage', { incidentId: d.id, stage, answer });
      if (!r.correct) {
        buzz();
        setNote(r.detention?.lockedMs ? 'Jammed. They have re-keyed that lock: look again in half a minute.' : 'Nothing. The camera tilts.');
        onStatus(r);
        return;
      }
      clunk();
      if (stage !== 'keypad') {
        onStatus(r);
        setNote(stage === 'cabinet' ? 'The drawer slides open.' : 'The tubes die. Something on the wall starts to glow.');
        if (stage === 'breakers') setOpen(null);
        return;
      }
      onLeaving(true);
      await walkOut();
    } catch (e) { onLeaving(false); buzz(); setNote(e.message); } finally { setBusy(false); }
  };
  const walkOut = async () => {
    await api('POST', '/detention/escape', { incidentId: d.id });
    setOpen(null); setLeaving(true); chime();
    setTimeout(onFree, 4200);
  };
  /** The keypad took but the walk out did not (lost signal): the door is already unlocked, so just push it. */
  const push = async () => {
    setBusy(true); onLeaving(true);
    try { await walkOut(); } catch (e) { onLeaving(false); setNote(e.message); } finally { setBusy(false); }
  };

  const jam = d.lockedMs > 0;
  const sheets = {
    monitor: ['Security monitor', <><CanvasArt src={d.images.monitor} label="Grainy security camera still of a man holding a card with numbers" /><p className="sec-sub">CAM 4. That is a man in a booth. He has not moved since 1987.</p></>],
    cabinet: ['Filing cabinet', has('cabinet')
      ? <><p className="sec-sub">Night memo — “Door code. Read the wall in this order.”</p><CanvasArt src={d.images.memo} label="A memo showing four symbols in a row" />
        <p className="sec-sub">Maintenance — “Breakers, left to right. Then hold the main.”</p><CanvasArt src={d.images.diagram} label="A torn diagram showing five symbols joined by arrows" /></>
      : <><p className="sec-sub">A four-wheel lock. The label says: BOOTH PASS.</p><Lock label="Cabinet lock" busy={busy || jam} onSubmit={(v) => attempt('cabinet', v)} /></>],
    breakers: ['Breaker box', has('breakers')
      ? <p className="sec-sub">Lever down. The blacklight is on. Do not look at the ceiling.</p>
      : has('cabinet') ? <Breakers names={d.breakers} busy={busy || jam} onThrow={(v) => attempt('breakers', v)} />
        : <p className="sec-sub">Five switches and no diagram. Guessing sets off something in the ceiling.</p>],
    door: ['Steel exit door', <>{has('breakers') && <CanvasArt src={d.images.stickers} label="Glowing stickers on the wall, each a symbol beside a number" />}
      {has('keypad') ? <button type="button" className="sec-btn sec-btn-main" disabled={busy} onClick={push}>Push the door</button> : has('breakers') ? <Lock label="Door keypad" busy={busy || jam} onSubmit={(v) => attempt('keypad', v)} />
        : <p className="sec-sub">The keypad is dead. The whole room is running on one tired tube.</p>}</>],
    file: ['Incident file', <dl className="sec-file">
      <dt>Charge</dt><dd data-test="security-evidence">{d.summary}</dd>
      <dt>Taken in</dt><dd>{new Date(d.detainedAt).toLocaleString()}</dd>
      <dt>Your money</dt><dd>Untouched. Every chip is where you left it.</dd>
    </dl>],
  };

  const Spot = ({ id, label, state, children }) => (
    <button type="button" className={`sec-spot sec-spot-${id}`} onClick={() => { click(); setOpen(id); }} data-test={`security-${id}`}>
      <span className="sec-object">{children}</span><b>{label}</b><small>{state}</small>
    </button>
  );

  return (
    <div className={`sec-room${has('breakers') ? ' sec-uv' : ''}`} data-test="security-room">
      <header className="sec-head">
        <div><p className="sec-kicker">Buffalo Bill’s Academy · Security</p><h1>Back Room B-4</h1></div>
        <ol className="sec-locks" aria-label="Locks opened">{LOCKS.map(([k, l]) => <li key={k} className={has(k) ? 'on' : ''}>{l}</li>)}</ol>
      </header>
      <main className="sec-wall">
        <div className="sec-camera" aria-hidden="true"><i /></div>
        <p className="sec-plaque">“A HAND IS PLAYED BY A HAND.”<small>— the Founder, probably</small></p>
        <Spot id="monitor" label="Monitor" state="live"><span className="sec-crt"><CanvasArt src={d.images.monitor} label="" /></span></Spot>
        <Spot id="cabinet" label="Cabinet" state={has('cabinet') ? 'open' : 'locked'}><span className="sec-cabinet"><i /><i /><i /></span></Spot>
        <Spot id="breakers" label="Breakers" state={has('breakers') ? 'thrown' : 'off'}><span className="sec-fusebox"><i /><i /><i /><i /><i /></span></Spot>
        <Spot id="door" label="Exit" state={has('breakers') ? 'powered' : 'dead'}><span className="sec-door"><i /></span></Spot>
      </main>
      <footer className="sec-foot">
        <button type="button" className="sec-link" onClick={() => setOpen('file')}>Your file</button>
        <button type="button" className="sec-link" onClick={onSignOut}>Sign out</button>
      </footer>
      {open && (
        <div className="sec-scrim" role="dialog" aria-modal="true" aria-label={sheets[open][0]} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(null); }}
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <section className="sec-card">
            <p className="sec-kicker">{sheets[open][0]}<button type="button" className="sec-x" aria-label="Back to the room" autoFocus onClick={() => setOpen(null)}>✕</button></p>
            {sheets[open][1]}
            {note && <p className="sec-note" role="status">{note}</p>}
          </section>
        </div>
      )}
      {leaving && (
        <div className="sec-free" role="status" data-test="security-free">
          <div className="sec-daylight" /><div className="sec-swing" />
          <p>YOU’RE FREE TO GO.<br />KEEP YOUR HANDS WHERE WE CAN SEE THEM.</p>
        </div>
      )}
    </div>
  );
}
