// The "Start a table" page (/new): the lobby's old Start a table card, moved here unchanged (v174).
// Same form, same Friends / Play bots switch, same POST /api/tables. `?vis=public` opens it on Public.
import React, { useEffect, useRef, useState } from 'react';
import { useWide } from './ui.jsx';
import { api, useSession, currentSession } from './api.js';
import { navigate, rememberTable } from './App.jsx';
import { TABLE_NAMES, VENUE } from './theme.jsx';
import { useModes } from './modes/Modes.jsx';
import { familyMask } from './modes/family.js';
import { SignIn } from './Home.jsx';

const TURN_OPTIONS = [
  [30, '30 sec (quick)'], [60, '1 minute'], [300, '5 minutes'], [3600, '1 hour'],
  [12 * 3600, '12 hours'], [24 * 3600, '24 hours (best)'], [48 * 3600, '48 hours'],
];
const BLINDS = [[1, 2], [2, 5], [5, 10], [10, 20], [25, 50]];
const BUYINS = [100, 200, 500, 1000];

function Seg({ value, options, onChange, label }) {
  return (
    <div className="field"><span>{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => <button type="button" key={v} role="radio" aria-checked={String(value) === String(v)} className={String(value) === String(v) ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
      </div>
    </div>
  );
}

const REBUYS = [[-1, 'Unlimited'], [0, 'None'], [1, '1 each'], [3, '3 each']];

export function VsSwitch({ vs, setVs }) {
  return (
    <span className="seg mini nt-vs" role="radiogroup" aria-label="Play against">
      {[['friends', 'Friends'], ['bots', '🤖 Play bots']].map(([v, l]) => <button type="button" key={v} role="radio" aria-checked={vs === v} className={vs === v ? 'on' : ''} onClick={() => setVs(v)}>{l}</button>)}
    </span>
  );
}

export function NewTable({ setErr, vs, setVs, inHeader, visibility, setVisibility, form, setForm, suggest, busy, setBusy, pending }) {
  const { safe: family } = useModes();
  const hint = (n) => (family ? familyMask(n) : n);
  const set = (k) => (v) => setForm({ ...form, [k]: v?.target ? v.target.value : v });
  const bots = vs === 'bots';
  async function create(e) {
    e.preventDefault();
    if (pending.current) return;
    const owner = currentSession().me?.id;
    pending.current = true; setErr(''); setBusy(true);
    try {
      const [smallBlind, bigBlind] = BLINDS[form.blinds];
      const r = await api('POST', '/tables', {
        name: !bots && visibility === 'public' ? (form.name.trim() ? form.name : '') : form.name || (bots ? 'Bot practice' : suggest[0]),
        visibility: bots ? 'private' : visibility,
        settings: { maxPlayers: bots ? +form.bots + (form.friends ? 3 : 1) : +form.maxPlayers, buyIn: +form.buyIn, smallBlind, bigBlind, turnSeconds: +form.turnSeconds, maxRebuys: bots ? -1 : +form.maxRebuys, skipPreflop: !!form.skipPreflop, autoCheck: !!form.autoCheck },
        ...(bots ? { bots: { count: +form.bots, friends: !!form.friends } } : {}),
      });
      if (currentSession().me?.id !== owner) return;
      rememberTable(r.code);
      navigate(`/t/${r.code}`);
    } catch (e2) { setErr(e2.message); } finally { pending.current = false; setBusy(false); }
  }
  const nameField = (
    <div className="field nt-namefield">
      <div className="nt-label">
        <label htmlFor="nt-name">Table name</label>
        {!inHeader && <VsSwitch vs={vs} setVs={setVs} />}
      </div>
      <input id="nt-name" value={form.name} onChange={set('name')} placeholder={bots ? 'Bot practice' : visibility === 'public' ? 'Leave blank for a random name' : hint(suggest[0])} maxLength={40} />
    </div>
  );
  const speedField = ( // v42: two speed-ups, both off unless the host ticks them
    <fieldset className="field nt-speed" data-test="nt-speed"><legend>Speed-ups</legend>
      <label className="nt-check"><input type="checkbox" data-test="nt-skip" checked={form.skipPreflop} onChange={(e) => setForm({ ...form, skipPreflop: e.target.checked })} /> Skip first betting round <small>(blinds go in, deal starts at the flop)</small></label>
      <label className="nt-check"><input type="checkbox" data-test="nt-autocheck" checked={form.autoCheck} onChange={(e) => setForm({ ...form, autoCheck: e.target.checked })} /> Auto-check <small>("Check if free" starts ticked each hand)</small></label>
    </fieldset>
  );
  const turnField = (
    <label className="field"><span>Per turn</span>
      <select value={form.turnSeconds} onChange={set('turnSeconds')}>{TURN_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
  return (
    <form onSubmit={create} className={`newtable${bots ? ' vs-bots' : ''}`}>
      <div className="nt-body">
        {nameField}
        {bots ? <>
          <Seg label="Bots · always strong" value={form.bots} onChange={set('bots')} options={[1, 2, 3, 4, 5].map((n) => [n, String(n)])} />
          <Seg label="Practice stack (not your bankroll)" value={form.buyIn} onChange={set('buyIn')} options={BUYINS.map((v) => [v, `$${v.toLocaleString()}`])} />
        </> : <>
          <div className="pills">{suggest.map((n) => <button type="button" key={n} className={`pill ${form.name === n ? 'on' : ''}`} onClick={() => setForm({ ...form, name: n })}>{hint(n)}</button>)}</div>
          <div className="nt-visibility">
            <Seg label="Visibility" value={visibility} onChange={setVisibility} options={[['private', 'Private · invite link'], ['public', 'Public']]} />
            <p className="small muted">{visibility === 'public' ? 'Listed in Public tables. Other players can join.' : 'Unlisted. Anyone with the invite link can join.'}</p>
          </div>
          <Seg label="Buy-in" value={form.buyIn} onChange={set('buyIn')} options={BUYINS.map((v) => [v, `$${v.toLocaleString()}`])} />
        </>}
        <Seg label="Blinds" value={form.blinds} onChange={set('blinds')} options={BLINDS.map(([s, b], i) => [i, `${s}/${b}`])} />
        {bots ? <>
          <div className="form-grid">
            {turnField}
            <label className="field nt-friends"><span>Friends</span>
              <span className="nt-check"><input type="checkbox" checked={form.friends} onChange={(e) => setForm({ ...form, friends: e.target.checked })} /> Let friends join too</span>
            </label>
          </div>
        </> : <>
          <div className="form-grid">
            <label className="field"><span>Seats</span>
              <select value={form.maxPlayers} onChange={set('maxPlayers')}>{[2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n} players</option>)}</select>
            </label>
            {turnField}
          </div>
          <Seg label="Rebuys" value={form.maxRebuys} onChange={set('maxRebuys')} options={REBUYS} />
        </>}
        {speedField}
      </div>
      <div className="nt-foot">
        <button className="btn primary nt-create" disabled={busy}>{busy ? 'Shuffling…' : bots ? 'Deal the bots in' : 'Open the table'} <span className="arrow">→</span></button>
      </div>
    </form>
  );
}

export default function StartTablePage() {
  const { me, loading } = useSession();
  const wide = useWide();
  const [err, setErr] = useState('');
  const [visibility, setVisibility] = useState(() => (new URLSearchParams(window.location.search).get('vis') === 'public' ? 'public' : 'private'));
  const [vs, setVs] = useState('friends');
  const [form, setForm] = useState({ name: '', maxPlayers: 6, buyIn: 200, blinds: 0, turnSeconds: 86400, maxRebuys: -1, bots: 3, friends: false, skipPreflop: false, autoCheck: false });
  const [suggest] = useState(() => [...TABLE_NAMES].sort(() => Math.random() - 0.5).slice(0, 3));
  const [creating, setCreating] = useState(false);
  const createPending = useRef(false);
  useEffect(() => { document.title = `Start a table · ${VENUE.name}`; }, []);
  const setOpponent = (value) => {
    if (value === vs) return;
    setVs(value);
    setForm((f) => ({ ...f, turnSeconds: value === 'bots' && +f.turnSeconds === 86400 ? 300 : value === 'friends' && +f.turnSeconds === 300 ? 86400 : f.turnSeconds }));
  };
  const errBox = err && <div className="error" onClick={() => setErr('')} role="alert">{err}</div>;
  if (loading) return <div className="screen" />;
  const head = (sub) => <div className="panel-head"><span className="western">Start a table</span>{sub && <span className="ph-sub">{sub}</span>}</div>;
  if (!me) {
    return (
      <div className={`screen lobby5 ${wide ? 'wide' : 'narrow'} start-page`} data-test="start-page">
        <section className="panel lb-card create-card">{head()}<div className="panel-body"><SignIn compact next="/new" /></div></section>
      </div>
    );
  }
  const newTable = <NewTable setErr={setErr} vs={vs} setVs={setOpponent} inHeader={wide} visibility={visibility} setVisibility={setVisibility} form={form} setForm={setForm} suggest={suggest} busy={creating} setBusy={setCreating} pending={createPending} />;
  if (!wide) {
    return (
      <div className="screen lobby5 narrow tab-new start-page" data-test="start-page">
        {errBox}
        <section className="panel lobby-panel create-card">{head()}<div className="panel-body">{newTable}</div></section>
      </div>
    );
  }
  return (
    <div className="screen lobby5 wide start-page" data-test="start-page">
      {errBox}
      <div className="lb-grid st-grid">
        <section className="panel lb-card create-card">{head(<VsSwitch vs={vs} setVs={setOpponent} />)}<div className="panel-body">{newTable}</div></section>
      </div>
    </div>
  );
}
