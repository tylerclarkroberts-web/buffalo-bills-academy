import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import CanvasArt from './CanvasArt.jsx';

/** The verification card. The clock starts only once it is really on a visible screen. */
export default function HumanCheck({ check, onStatus }) {
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(Math.ceil(check.msLeft / 1000));
  useEffect(() => {
    const seen = () => { if (!document.hidden) api('POST', '/detention/check/seen', { id: check.id }).then(onStatus, () => {}); };
    seen();
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [check.id]);
  useEffect(() => {
    const until = Date.now() + check.msLeft;
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(s);
      if (!s) { clearInterval(id); setTimeout(() => api('GET', '/detention/status').then(onStatus, () => {}), 1200); }
    }, 500);
    return () => clearInterval(id);
  }, [check.id, check.msLeft]);
  const send = async (path, body) => {
    setBusy(true); setNote('');
    try {
      const r = await api('POST', path, { id: check.id, ...body });
      setValue('');
      onStatus(r);
    } catch (e) { setNote(e.message); api('GET', '/detention/status').then(onStatus, () => {}); }
    setBusy(false);
  };
  return (
    <div className="sec-scrim" role="dialog" aria-modal="true" aria-labelledby="sec-check-title" data-test="human-check">
      <form className="sec-card" onSubmit={(e) => { e.preventDefault(); if (value.length === 4) send('/detention/check/answer', { answer: value }); }}>
        <p className="sec-kicker">Security · quick check <span className="sec-clock">{left}s</span></p>
        <h2 id="sec-check-title">Type the four numbers.</h2>
        <CanvasArt src={check.image} label="Four hand-drawn numbers" />
        <input className="sec-input" value={value} inputMode="numeric" autoComplete="off" autoFocus aria-label="The four numbers"
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        <button className="sec-btn sec-btn-main" disabled={busy || value.length !== 4}>I am a person</button>
        <button type="button" className="sec-link" disabled={busy || !check.refreshes} onClick={() => send('/detention/check/refresh')}>Different picture</button>
        {note && <p className="sec-note" role="alert">{note}</p>}
      </form>
    </div>
  );
}
