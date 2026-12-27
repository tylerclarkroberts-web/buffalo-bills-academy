import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, refreshSession, signOut, useSession } from '../api.js';
import HumanCheck from './HumanCheck.jsx';
import SecurityEscort from './SecurityEscort.jsx';
import SecurityEscapeRoom from './SecurityEscapeRoom.jsx';
import './security.css';

const POLL_MS = 20_000;

/** Wraps the whole app: a detained player gets the Back Room instead of any page; a pending check sits on top. */
export default function SecurityGate({ children, home }) {
  const { me } = useSession();
  const id = me?.id || null;
  const [state, setState] = useState({ id: null, status: null });
  const leaving = useRef(false); // the door is swinging: keep the room up even though the server has let them go
  const status = state.id === id ? state.status : null;
  const apply = useCallback((s) => { if (!leaving.current && s && 'detention' in s) setState({ id, status: s }); }, [id]);
  const load = useCallback(() => { if (id) api('GET', '/detention/status').then(apply, () => {}); }, [id, apply]);

  useEffect(() => {
    if (!id) return undefined;
    leaving.current = false;
    load();
    if (navigator.webdriver) api('POST', '/detention/beacon', { webdriver: true }).then(apply, () => {});
    const tick = () => { if (!document.hidden) load(); };
    const timer = setInterval(tick, POLL_MS);
    window.addEventListener('bba:detention', load); // api.js: a 423 or 428 came back
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); window.removeEventListener('bba:detention', load); document.removeEventListener('visibilitychange', tick); };
  }, [id, load]);

  const d = id ? status?.detention : null;
  if (id && !status && me.detention) return <div className="sec-hold" />; // never flash the casino on the way in
  if (d) {
    const exit = async () => { leaving.current = false; apply(await api('POST', '/detention/preview/exit')); refreshSession(); };
    return (
      <>
        {d.escortSeen
          ? <SecurityEscapeRoom key={d.id} detention={d} onStatus={apply} onSignOut={signOut} onLeaving={(v) => { leaving.current = v; }}
              onFree={async () => { leaving.current = false; setState({ id, status: { detention: null, check: null } }); await refreshSession(); home(); }} />
          : <SecurityEscort key={d.id} onDone={() => api('POST', '/detention/escort-seen', { incidentId: d.id }).then(apply, load)} />}
        {d.preview && <button type="button" className="sec-btn sec-adminexit" data-test="security-preview-exit" onClick={exit}>Admin exit · self-test</button>}
      </>
    );
  }
  return (
    <>
      {children}
      {id && status?.check && <HumanCheck key={status.check.id} check={status.check} onStatus={apply} />}
    </>
  );
}
