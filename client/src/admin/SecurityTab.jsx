import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

const when = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Who is in Back Room B-4, how they got there, and the key. */
export default function SecurityTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [reason, setReason] = useState('');
  const run = async (p) => { setError(''); try { setData(await p); return true; } catch (e) { setError(e.message); return false; } };
  useEffect(() => { run(api('GET', '/admin/detention')); }, []);
  if (!data) return <p className="bo-note">{error || 'Checking the cameras…'}</p>;
  const preview = async () => {
    try { await api('POST', '/admin/detention/preview'); window.dispatchEvent(new Event('bba:detention')); } catch (e) { setError(e.message); }
  };
  return (
    <div className="bo-tab" data-test="bo-security">
      {error && <p className="bo-note" role="alert">{error}</p>}
      <div className="bo-cols">
        <section className="bo-panel">
          <header><h3>Detained now</h3><span className="num muted">{data.detained.length}</span></header>
          {!data.detained.length && <p className="bo-note">The Back Room is empty.</p>}
          <ul className="bo-plist">
            {data.detained.map((d) => (
              <li key={d.playerId} style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '6px 0' }}>
                <span><b>{d.name}</b>{d.preview ? ' (self-test)' : ''} · {d.done}/{d.stages} locks · {when(d.detainedAt)}<br /><span className="muted">{d.summary}</span></span>
                <button className="ghost bo-sm" onClick={() => run(api('POST', '/admin/detention/release', { playerId: d.playerId }))}>Release now</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="bo-panel">
          <header><h3>Manual detain</h3></header>
          <form style={{ display: 'grid', gap: 8 }} onSubmit={async (e) => {
            e.preventDefault();
            if (await run(api('POST', '/admin/detention/detain', { playerId, reason }))) { setPlayerId(''); setReason(''); }
          }}>
            <select value={playerId} onChange={(e) => setPlayerId(e.target.value)} aria-label="Player">
              <option value="">Pick a player…</option>
              {data.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (they will see it)" maxLength={200} aria-label="Reason" />
            <button className="ghost bo-sm" disabled={!playerId || !reason.trim()}>Send security</button>
          </form>
          <header style={{ marginTop: 14 }}><h3>Self-test</h3></header>
          <p className="bo-note">The full haul-away and escape room, on you, with an Admin exit button.</p>
          <button className="ghost bo-sm" data-test="bo-security-preview" onClick={preview}>Preview escape room</button>
        </section>
        <section className="bo-panel bo-wide">
          <header><h3>Recent history</h3></header>
          {!data.history.length && <p className="bo-note">No incidents yet.</p>}
          <ul className="bo-feed">
            {data.history.map((h, i) => (
              <li key={i}><span className="num muted">{when(h.at)}</span><span><b>{h.name}</b> {h.type}{h.preview ? ' (self-test)' : ''} · {h.summary}</span><span /></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
