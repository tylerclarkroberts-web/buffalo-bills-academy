import React, { useEffect, useState } from 'react';
import { api, useSession, refreshSession } from './api.js';
import { navigate, rememberTable } from './App.jsx';
import { SignIn } from './Home.jsx';
import { money } from './util.js';
import { Hall } from './TourneyPrize.jsx';
import './tourney.css';

/** Tourney: six house tables, one per stakes level. Sit at any you can cover; leave from the table whenever. */
export default function Tourney() {
  const { me } = useSession();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [view, setView] = useState('tables'); // 'tables' or the Hall of Champions
  const load = () => api('GET', '/tourney').then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => {
    document.title = "Tourney · Buffalo Bill's Academy";
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 15000);
    return () => clearInterval(id);
  }, [me?.id]);

  async function pick(l) {
    if (l.me) { rememberTable(l.code); return navigate(`/t/${l.code}`); }
    if (!me) return setSignIn(true);
    setBusy(l.id); setErr('');
    try {
      const r = await api('POST', `/tourney/${l.id}/sit`);
      rememberTable(r.code);
      refreshSession();
      navigate(`/t/${r.code}`);
    } catch (e) { setErr(e.message); load(); } finally { setBusy(null); }
  }

  return (
    <div className="screen tq-lobby" data-test="tourney">
      <div className="tq-head">
        <h1 className="display h2">Tourney</h1>
        {data?.bankroll != null && <span className="tq-bank" title="Your bankroll">{money(data.bankroll)}</span>}
      </div>
      <div className="tq-seg" role="group" aria-label="Tourney view">
        <button type="button" aria-pressed={view === 'tables'} onClick={() => setView('tables')} data-test="tourney-tab-tables">Tables</button>
        <button type="button" aria-pressed={view === 'hall'} onClick={() => setView('hall')} data-test="tourney-tab-hall">Hall of Champions</button>
      </div>
      <p className="tq-sub">{view === 'hall' ? 'Clean out a table to take its cup. One cup from every room is a Grand Slam.' : 'Six house tables. Sit at any you can cover, cash out whenever.'}</p>
      {err && <p className="error" role="alert">{err}</p>}
      {signIn && !me && <SignIn compact next="/tourney" />}
      {!data && !err && <p className="small muted" role="status">Lighting the lamps…</p>}
      {data && view === 'hall' && <Hall hall={data.hall} mine={data.mine} />}
      {data && view === 'tables' && (
        <ul className="tq-list">
          {data.levels.map((l) => {
            const short = !l.me && l.canAfford === false;
            const out = !l.me && !!l.bustedOut; // busted out here: no buying back in
            const label = l.me ? (l.me.leaving ? 'Leaving' : 'Your seat') : busy === l.id ? 'Sitting…' : out ? 'Busted out' : short ? 'Can’t cover' : 'Sit';
            return (
              <li key={l.id}>
                <button type="button" className={`tq-row tq-t${l.tier}${l.me ? ' mine' : ''}`} data-test="tourney-level" data-level={l.id}
                  disabled={short || out || !!busy} onClick={() => pick(l)}
                  aria-label={`${l.name}: ${money(l.buyIn)} buy-in, blinds ${l.smallBlind}/${l.bigBlind}, ${l.seated} of ${l.maxPlayers} seated`}>
                  <span className="tq-swatch" aria-hidden="true"><i /></span>
                  <span className="tq-info">
                    <b>{l.name}</b>
                    <span className="tq-blurb">{l.blurb}</span>
                    <span className="tq-meta"><span>{money(l.buyIn)} · {l.smallBlind.toLocaleString()}/{l.bigBlind.toLocaleString()}</span><span>{l.seated}/{l.maxPlayers}{l.me ? '' : ' seated'}</span>{l.me ? <span className="tq-in">{money(l.me.stack)} in</span> : null}</span>
                  </span>
                  <span className="tq-go">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
