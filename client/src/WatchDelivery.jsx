// Guntrad delivers watch pay: when a daily stipend or weekly hold bonus has landed, Guntrad the Pit Boss
// walks in on the home page, presents the watch and the cash, tips his bow tie, and walks off.
// Display only: the money settled on the server whether or not this is seen. Shown once per delivery (acked server-side).
// Only on home (Up Now on phones), never over a hand, a spin or a mine run. Tap or click anywhere on it to skip.
import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from './api.js';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { GrandCicada } from './avatar/GrandCicada.jsx';
import { CasiRoach } from './avatar/CasiRoach.jsx';
import './watch-delivery.css';

const SHOW_MS = 3800;
const ART = { roly: RolyPolyex, cicada: GrandCicada, roach: CasiRoach };
const fmt = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

export function WatchDelivery({ me, path }) {
  const pending = me?.watchDelivery || null;
  const [showing, setShowing] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const done = useRef(new Set());
  const [wait, setWait] = useState(0);
  const home = path === '/' || path === '';

  // Pick up a delivery that lands while the player is elsewhere, once they come home.
  useEffect(() => {
    if (home && me?.id && !pending) refreshSession().catch(() => {});
  }, [home, me?.id]);

  useEffect(() => {
    if (!home || !pending || showing || done.current.has(pending.id)) return undefined;
    // Another moment (a watch reveal, a visit) goes first; check again shortly.
    if (document.querySelector('[aria-modal="true"]')) { const t2 = setTimeout(() => setWait((n) => n + 1), 1500); return () => clearTimeout(t2); }
    // Let the page settle for a beat before Guntrad arrives.
    const t = setTimeout(() => { setShowing(pending); setLeaving(false); }, 600);
    return () => clearTimeout(t);
  }, [home, pending?.id, showing, wait]);

  const finish = (d) => {
    if (!d) return;
    done.current.add(d.id);
    setShowing(null); setLeaving(false);
    api('POST', '/watch-stipends/ack', { id: d.id }).then(() => refreshSession()).catch(() => {});
  };

  useEffect(() => {
    if (!showing) return undefined;
    if (!home) { setShowing(null); return undefined; } // left home mid-delivery: it waits, unacked
    const a = setTimeout(() => setLeaving(true), SHOW_MS - 600);
    const b = setTimeout(() => finish(showing), SHOW_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [showing?.id, home]);

  if (!showing || !home) return null;
  const items = showing.items || [];
  const weekly = items.some((i) => i.kind === 'weekly');
  const many = items.length > 1;
  const main = items.find((i) => i.kind === 'weekly') || items[0] || {};
  const Watch = ART[main.watch] || RolyPolyex;
  const title = many ? 'Watch pay, delivered' : main.kind === 'weekly' ? main.label : (main.label || 'Watch stipend');
  return (
    <div className={'wd' + (weekly ? ' wd-big' : '') + (leaving ? ' wd-out' : '')} role="status" aria-live="polite" data-test="watch-delivery"
      onClick={() => finish(showing)} onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(showing); }} tabIndex={0}>
      <div className="wd-card">
        <div className="wd-guntrad" aria-hidden="true">
          <img src="/api/dealer.png?v=guntrad" alt="" draggable="false" />
        </div>
        <div className="wd-present">
          <div className="wd-watch" aria-hidden="true"><Watch size={weekly ? 76 : 62} strap={false} /></div>
          <div className="wd-text">
            <span className="wd-kicker">Guntrad delivers</span>
            <span className="wd-title">{title}</span>
            {many ? (
              <ul className="wd-list">
                {items.slice(0, 3).map((i) => <li key={i.id}><span>{i.label}</span><b>{fmt(i.amount)}</b></li>)}
                {items.length > 3 && <li><span>and {items.length - 3} more</span></li>}
              </ul>
            ) : null}
            <span className="wd-amount" data-test="watch-delivery-amount">{many ? fmt(showing.total) : fmt(main.amount)}</span>
          </div>
        </div>
        <span className="wd-spark s1" aria-hidden="true" /><span className="wd-spark s2" aria-hidden="true" /><span className="wd-spark s3" aria-hidden="true" />
        <span className="wd-skip">Tap to skip</span>
      </div>
    </div>
  );
}
