// Lobby "Whose turn" panel (v174): a running total of who is holding up which games. One row per player who is up
// (You first, then most games held up, then longest wait), a crown on whoever is holding up the most, waits that
// shift from calm to hot, and a dozing Zzz that grows the longer they sit on it. Tap a player for their tables.
// Send your partner bug to their Slack (POST /api/whose-turn/nudge): it scurries across to their card. The server
// owns the rules (one nudge per turn, an hour apart, no bot tables, Slack-linked players only).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate, rememberTable } from '../App.jsx';
import { Paged } from '../ui.jsx';
import { Bust } from '../avatar/Bust.jsx';
import { useModes } from '../modes/Modes.jsx';
import { displayTableName, familyHandle } from '../modes/family.js';
import './turns.css';

import { heldShort, heatOf, heatColor, nudgeLabel, headline, WHY } from './whoseTurnUi.js';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useWhoseTurn() {
  const { me } = useSession();
  const [s, set] = useState({ people: [], bug: null, loaded: false, error: '' });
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

function useBugArt(bug) {
  const [src, setSrc] = useState(null);
  const key = bug ? `${bug.speciesId}|${bug.level}|${JSON.stringify(bug.style || null)}` : '';
  useEffect(() => {
    let live = true;
    if (!bug?.speciesId || bug.state !== 'ok') { setSrc(null); return undefined; }
    import('./bugSprite.js').then((m) => { if (live) setSrc(m.bugDataUrl(bug, 48)); }).catch(() => {});
    return () => { live = false; };
  }, [key, bug?.state]);
  return src;
}
const BugIcon = ({ src, size = 18 }) => (src
  ? <img className="wt-bug" src={src} alt="" width={size} height={size} draggable="false" />
  : <span className="wt-bug emoji" aria-hidden="true" style={{ fontSize: size * 0.8 }}>🐛</span>);

export function WhoseTurn() {
  const { safe: family } = useModes();
  const [s, set, load] = useWhoseTurn();
  const [open, setOpen] = useState(null);            // the player whose tables are showing
  const [busy, setBusy] = useState('');              // player id: bug in flight
  const [flash, setFlash] = useState('');            // player id: "Sent!"
  const [msg, setMsg] = useState(null);
  const [now, setNow] = useState(Date.now);
  const art = useBugArt(s.bug);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id); }, []);
  const skew = s.serverNow && s.at ? s.serverNow - s.at : 0;
  const waited = (since) => (since ? now + skew - since : 0);
  const who = (n) => (family ? familyHandle(n) : n);
  const people = s.people || [];
  const person = open && people.find((p) => p.id === open);
  useEffect(() => { if (open && s.loaded && !person) setOpen(null); }, [open, s.loaded, person]);
  const go = (t) => { if (t.game === 'holdem') rememberTable(t.code); navigate(t.path); };

  /** The bug scurries from the button across to their face, then the request's answer lands. */
  function scurry(rowEl, btnEl) {
    if (!rowEl || !btnEl || reducedMotion()) return Promise.resolve();
    const face = rowEl.querySelector('.wt-av'); if (!face) return Promise.resolve();
    const r0 = rowEl.getBoundingClientRect(), b = btnEl.getBoundingClientRect(), f = face.getBoundingClientRect();
    const el = document.createElement('span'); el.className = 'wt-fly'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = art ? `<img src="${art}" alt="" width="26" height="26">` : '<span>🐛</span>';
    const x0 = b.left - r0.left + 8, y0 = b.top - r0.top + b.height / 2 - 13;
    const dx = f.left + f.width / 2 - 13 - (b.left + 8), dy = f.top + f.height / 2 - 13 - (b.top + b.height / 2 - 13);
    Object.assign(el.style, { left: `${x0}px`, top: `${y0}px` });
    rowEl.appendChild(el);
    const hop = (p, up) => `translate(${dx * p}px, ${dy * p - up}px)`;
    const a = el.animate([
      { transform: 'translate(0,0) scale(.6)', opacity: 0 },
      { transform: hop(0.08, 4) + ' scale(1)', opacity: 1, offset: 0.1 },
      { transform: hop(0.3, 0), offset: 0.3 }, { transform: hop(0.45, 6), offset: 0.45 },
      { transform: hop(0.62, 0), offset: 0.62 }, { transform: hop(0.78, 6), offset: 0.78 },
      { transform: hop(0.96, 0) + ' scale(1.1)', opacity: 1, offset: 0.93 },
      { transform: hop(1, 2) + ' scale(.4)', opacity: 0 },
    ], { duration: 900, easing: 'linear' });
    return a.finished.catch(() => {}).then(() => {
      el.remove();
      face.classList.remove('bonk'); void face.offsetWidth; face.classList.add('bonk');
    });
  }
  async function nudge(p, e, rowEl) {
    if (busy) return;
    setBusy(p.id); setMsg(null);
    const btn = e?.currentTarget;
    const req = api('POST', '/whose-turn/nudge', { to: p.id }).then((r) => ({ r }), (err) => ({ err }));
    const [{ r, err }] = await Promise.all([req, scurry(rowEl, btn)]);
    setBusy('');
    if (err) { setMsg({ id: p.id, text: err.message }); load(); return; }
    set({ ...r, loaded: true, error: '', at: Date.now() });
    setFlash(p.id); setTimeout(() => setFlash((x) => (x === p.id ? '' : x)), 1600);
  }

  if (!s.loaded) return <div className="wt" data-test="whose-turn"><p className="small muted" role="status">Checking the tables…</p></div>;
  const hl = headline(people, s.top, who);
  const total = people.reduce((n, p) => n + p.count, 0);

  const nudgeButton = (p, rowEl, wide = false) => {
    const label = flash === p.id ? 'Sent!' : busy === p.id ? 'Off it goes…' : nudgeLabel(p.nudge, s.bug);
    const ok = p.nudge?.ok && busy !== p.id;
    return (
      <button type="button" className={`btn small wt-act wt-nudge ${p.nudge?.ok ? '' : 'off'} ${flash === p.id ? 'sent' : ''} ${wide ? 'wide' : ''}`} data-test="wt-nudge"
        disabled={!ok && flash !== p.id} aria-live="polite" aria-label={label}
        title={msg?.id === p.id ? msg.text : p.nudge?.ok ? `Send ${s.bug?.state === 'ok' ? s.bug.name : 'a nudge'} to ${who(p.name)} on Slack` : WHY[p.nudge?.why]}
        onClick={(e) => { if (ok) nudge(p, e, rowEl()); }}>
        {p.nudge?.ok && flash !== p.id && busy !== p.id && s.bug?.state === 'ok' ? <BugIcon src={art} /> : null}
        {label.startsWith('Send ') && s.bug?.state === 'ok' && flash !== p.id && busy !== p.id
          ? <span className="ell">Send<span className="wt-nm"> {s.bug.name}</span></span>
          : <span className="ell">{label}</span>}
      </button>
    );
  };

  if (person) {
    const heat = heatOf(waited(person.since));
    return (
      <div className="wt wt-detail" data-test="whose-turn" style={{ '--heat': heatColor(heat) }}>
        <div className="wt-d-head" data-test="wt-detail">
          <button type="button" className="wt-back" onClick={() => setOpen(null)} aria-label="Back to everyone">‹</button>
          <span className="wt-av sm"><Bust id={person.id} avatar={person.avatar} size={30} still /></span>
          <span className="wt-p-txt"><b className="ell">{person.you ? 'You' : who(person.name)}</b>
            {doorLine(person, who) ? <span className="wt-sub door ell">{doorLine(person, who).text}</span>
              : <span className="wt-sub mono">holding up {person.count === 1 ? '1 game' : `${person.count} games`}</span>}</span>
          <span className="wt-count"><b>{person.count}</b></span>
        </div>
        <Paged items={person.tables.map((t) => ({ ...t, key: `${t.game}:${t.code}` }))} rowH={46} gap={6} className="wt-list"
          render={(t) => {
            const ms = waited(t.since);
            return (
              <button type="button" className="wt-t" style={{ '--heat': heatColor(heatOf(ms)) }} onClick={() => go(t)} data-test="wt-table">
                <span className="wt-t-name ell">{t.game === 'scum' ? <i className="wt-tag">SCUM</i> : t.game === 'bichos' ? <i className="wt-tag">BICHOS</i> : t.game === 'colonia' ? <i className="wt-tag">COLONIA</i> : t.game === 'party' ? <i className="wt-tag">GFR PARTY</i> : null}{displayTableName(t, t.name, family)}</span>
                <span className="wt-wait mono">{heldShort(ms)}</span>
                <span className="wt-t-go" aria-hidden="true">→</span>
              </button>
            );
          }} />
        {person.you
          ? <button type="button" className="btn primary wt-act wide" onClick={() => go(person.tables[0])}>Play the oldest <span className="arrow">→</span></button>
          : nudgeButton(person, () => document.querySelector('.wt-d-head'), true)}
        {msg?.id === person.id && <p className="wt-note" role="alert">{msg.text}</p>}
      </div>
    );
  }

  return (
    <div className="wt" data-test="whose-turn" style={{ '--wt-rows': people.length }}>
      <p className="wt-headline" data-test="wt-headline">
        {hl.n ? <span className="wt-hl-n">{hl.n}</span> : null}
        <span className="wt-hl-txt"><b>{hl.lead}</b>{hl.rest}</span>
        {total > 0 && <span className="wt-hl-total mono">{total} waiting</span>}
      </p>
      {s.error && !people.length && <p className="small muted" role="alert">Couldn’t check the tables.</p>}
      <Paged items={people.map((p) => ({ ...p, key: p.id }))} rowH={62} gap={6} className="wt-list"
        empty={<div className="wt-empty"><span className="wt-tumble" aria-hidden="true">🌵</span><span className="small muted">Not a soul holding up a game.</span></div>}
        render={(p) => <PersonRow p={p} top={s.top === p.id} who={who} waited={waited(p.since)} flash={flash === p.id}
          onOpen={() => setOpen(p.id)} onPlay={() => go(p.tables[0])} nudgeButton={nudgeButton} note={msg?.id === p.id ? msg.text : ''} />} />
    </div>
  );
}

/** The doorstep: your bug waiting on them, or someone's bug waiting on you. */
function doorLine(p, who) {
  const d = p.doorstep || {};
  if (p.you && d.others?.length) {
    const o = d.others[0], more = d.others.length - 1;
    return { text: `🐛 ${o.bug || `${who(o.name)}'s nudge`} ${o.bug ? 'is at your door' : 'is waiting'}${more ? ` +${more}` : ''}`, title: d.others.map((x) => `${who(x.name)} sent ${x.bug || 'a nudge'}`).join(', ') };
  }
  if (!p.you && d.mine) return { text: `🐛 ${d.mine} is on their doorstep`, title: `${d.mine} is waiting in their Slack` };
  return null;
}

function PersonRow({ p, top, who, waited, flash, onOpen, onPlay, nudgeButton, note }) {
  const ref = useRef(null);
  const heat = heatOf(waited);
  const first = p.tables[0];
  const d = p.doorstep || {};
  const sub = doorLine(p, who);
  return (
    <div ref={ref} className={`wt-p ${p.you ? 'you' : ''} ${top ? 'top' : ''} ${flash ? 'flash' : ''}`} data-test={p.you ? 'wt-you' : 'wt-person'} data-id={p.id}
      style={{ '--heat': heatColor(heat), '--h': heat.toFixed(2) }}>
      <button type="button" className="wt-p-main" onClick={onOpen} aria-label={`${p.you ? 'You' : who(p.name)}: holding up ${p.count} ${p.count === 1 ? 'game' : 'games'}. Show tables.`}>
        <span className="wt-av">
          <Bust id={p.id} avatar={p.avatar} size={36} still />
          {top && <span className="wt-crown" title="Holding up the most" aria-hidden="true">👑</span>}
          {p.you ? <span className="wt-clock" aria-hidden="true"><i /></span>
            : <span className="wt-zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
        </span>
        <span className="wt-p-txt">
          <b className="ell">{p.you ? 'You' : who(p.name)}</b>
          {sub ? <span className="wt-sub door ell" title={sub.title}>{sub.text}</span>
            : <span className="wt-sub mono"><span className="ell">{displayTableName(first, first.name, false)}</span>{p.count > 1 ? <span className="wt-more">+{p.count - 1}</span> : null}</span>}
        </span>
        <span className="wt-count" title={`${p.count} ${p.count === 1 ? 'game' : 'games'}, longest ${heldShort(waited)}`}>
          <b>{p.count}</b><i className="mono">{heldShort(waited)}</i>
        </span>
      </button>
      {p.you
        ? <button type="button" className="btn small primary wt-act" onClick={onPlay}>Play <span className="arrow">→</span></button>
        : nudgeButton(p, () => ref.current)}
      {note && <span className="wt-note" role="alert">{note}</span>}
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
