// Lobby "Whose turn" panel (v174): who is up at each Hold'em / SCUM table you sit at, and how long they've had it.
// When it's someone else, send your partner bug to their Slack DMs (POST /api/whose-turn/nudge). The server owns the
// rules (one nudge per turn, an hour apart, no bot tables, Slack-linked players only); the button just shows why not.
import React, { useCallback, useEffect, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate, rememberTable } from '../App.jsx';
import { Paged } from '../ui.jsx';
import { Bust } from '../avatar/Bust.jsx';
import { useModes } from '../modes/Modes.jsx';
import { displayTableName, familyHandle } from '../modes/family.js';
import './turns.css';

/** "3h", "40m", "2d": how long the player has had the turn. */
export function heldShort(ms) {
  if (!(ms > 0)) return '';
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

/** What the nudge button says. A short reason when it can't go. */
export function nudgeLabel(nudge, bug) {
  if (!nudge) return '';
  if (nudge.ok) return bug?.state === 'ok' ? `Send ${bug.name}` : 'Nudge';
  return { sent: 'Nudged ✓', cooldown: 'Nudged ✓', 'no-slack': 'No Slack', bots: 'Bot table', off: 'Slack off' }[nudge.why] || 'Nudge';
}
const WHY = { sent: 'You already nudged them this turn.', cooldown: 'One nudge an hour per player, per table.', 'no-slack': "They haven't linked Slack.", bots: 'Tables with bots never send Slack messages.', off: 'Slack alerts are switched off.' };

function useWhoseTurn() {
  const { me } = useSession();
  const [s, set] = useState({ turns: [], bug: null, loaded: false, error: '' });
  const load = useCallback(async () => {
    try { const r = await api('GET', '/whose-turn'); set({ ...r, loaded: true, error: '', at: Date.now() }); }
    catch (e) { set((x) => ({ ...x, loaded: true, error: e.message })); }
  }, []);
  useEffect(() => {
    if (!me?.id) return undefined;
    load();
    const tick = () => { if (!document.hidden) load(); };
    const id = setInterval(tick, 15000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(id); window.removeEventListener('focus', tick); };
  }, [me?.id, load]);
  return [s, set, load];
}

export function WhoseTurn() {
  const { safe: family } = useModes();
  const [s, set, load] = useWhoseTurn();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id); }, []);
  const skew = s.serverNow && s.at ? s.serverNow - s.at : 0;
  const who = (n) => (family ? familyHandle(n) : n);
  const open = (t) => { if (t.game === 'holdem') rememberTable(t.code); navigate(t.path); };
  async function nudge(t) {
    setBusy(t.code); setMsg(null);
    try {
      const r = await api('POST', '/whose-turn/nudge', { game: t.game, code: t.code, to: t.actor.id });
      set({ ...r, loaded: true, error: '', at: Date.now() });
      setMsg({ code: t.code, ok: true, text: s.bug?.state === 'ok' ? `${s.bug.name} is on the way.` : 'Nudge sent.' });
    } catch (e) { setMsg({ code: t.code, ok: false, text: e.message }); load(); }
    finally { setBusy(''); }
  }
  if (!s.loaded) return <div className="wt" data-test="whose-turn"><p className="small muted" role="status">Checking the tables…</p></div>;
  return (
    <div className="wt" data-test="whose-turn">
      {s.error && !s.turns.length && <p className="small muted" role="alert">Couldn’t check the tables.</p>}
      <Paged items={s.turns.map((t) => ({ ...t, key: `${t.game}:${t.code}` }))} rowH={52} gap={6} className="wt-list"
        empty={<p className="small muted wt-empty">Nobody’s up at your tables.</p>}
        render={(t) => {
          const held = heldShort(now + skew - (t.since || 0));
          const name = displayTableName(t, t.name, family);
          const note = msg?.code === t.code ? msg : null;
          return (
            <div className={`wt-row ${t.actor.you ? 'you' : ''}`} data-test={t.actor.you ? 'wt-you' : 'wt-row'} data-code={t.code}>
              <button type="button" className="wt-go" onClick={() => open(t)} title={`Open ${name}`}>
                <span className="wt-face"><Bust id={t.actor.id} avatar={t.actor.avatar} size={30} still /></span>
                <span className="wt-txt">
                  <b className="ell">{t.actor.you ? 'You' : who(t.actor.name)}{t.others ? <span className="muted"> +{t.others}</span> : null}</b>
                  <span className="wt-meta mono ell">{t.game === 'scum' ? 'SCUM · ' : ''}{name}{t.since ? ` · ${held}` : ''}</span>
                </span>
              </button>
              {t.actor.you
                ? <button type="button" className="btn small primary wt-act" onClick={() => open(t)}>Play <span className="arrow">→</span></button>
                : <button type="button" className={`btn small wt-act wt-nudge ${t.nudge?.ok ? '' : 'off'}`} data-test="wt-nudge" disabled={!t.nudge?.ok || busy === t.code}
                  title={note?.text || (t.nudge?.ok ? `Send ${s.bug?.state === 'ok' ? s.bug.name : 'a nudge'} to ${who(t.actor.name)} on Slack` : WHY[t.nudge?.why])}
                  onClick={() => nudge(t)}>{busy === t.code ? 'Sending…' : nudgeLabel(t.nudge, s.bug)}</button>}
              {note && !note.ok && <span className="wt-note" role="alert">{note.text}</span>}
            </div>
          );
        }} />
    </div>
  );
}

/** The gold button that replaced the lobby's Start a table card: same look as "Open the table". */
export function StartTableButton() {
  return (
    <div className="nt-foot wt-foot">
      <button type="button" className="btn primary nt-create" data-test="start-table" onClick={() => navigate('/new')}>Start a table <span className="arrow">→</span></button>
    </div>
  );
}
