// The Briefcase: everything you are holding, by group. Fits the stage; long lists page instead of scrolling.
import React, { useEffect, useState } from 'react';
import { api, useSession } from '../api.js';
import { SignIn } from '../Home.jsx';
import { navigate } from '../App.jsx';
import { Tabs, Paged } from '../ui.jsx';
import { useModes } from '../modes/Modes.jsx';
import { PixIcon, LowPoly } from '../store/PixIcon.jsx';
import { GymPixFit } from '../barn/GymPix.jsx';
import { foodEffect, fedMessage } from '../store/foodCopy.js';
import './briefcase.css';

function Thumb({ x, size = 48 }) {
  if (x.gpix) return <GymPixFit name={x.gpix} size={size} className="bc-pix" />;
  if (x.art) return <LowPoly art={x.art} size={size} fallback={x.emoji} className="bc-pix" />;
  if (x.pix) return <PixIcon pix={x.pix} size={size} fallback={x.emoji} className="bc-pix" />;
  return <span className="bc-emoji" aria-hidden="true">{x.emoji || '•'}</span>;
}

function ItemRow({ x, onFeed, onHeal }) {
  const act = x.use === 'food' ? 'Feed to a bug' : x.use === 'heal' ? 'Heal a bug' : null;
  return (
    <article className="bc-item" data-test="briefcase-item" data-id={x.id}>
      <div className="bc-thumb"><Thumb x={x} /></div>
      <div className="bc-copy">
        <header className="bc-name">
          <h2>{x.name}</h2>
          <b className="bc-count num" aria-label={`${x.count} held`}>×{x.count}</b>
        </header>
        {x.desc ? <p className="bc-desc">{x.desc}</p> : null}
        {act ? <p className="bc-used"><button type="button" className="bc-act" data-test={x.use === 'food' ? 'briefcase-feed' : 'briefcase-heal'} onClick={() => (x.use === 'food' ? onFeed(x) : onHeal(x))}>{act}</button></p>
          : <p className="bc-used">{[x.wornBy, x.daysLeft ? `${x.daysLeft}d left` : null, x.used].filter(Boolean).join(' · ')}</p>}
      </div>
    </article>
  );
}

export default function Briefcase() {
  const { me } = useSession();
  const { safe } = useModes();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState(null);
  const [pick, setPick] = useState(null); // { item, kind: 'food'|'heal' }
  const [bugId, setBugId] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('GET', '/briefcase').then((r) => { setV(r); setErr(''); if (r.creatures?.length && !bugId) setBugId(r.creatures[0].id); }).catch((e) => setErr(e.message));
  useEffect(() => { document.title = "Briefcase · Buffalo Bill's Academy"; if (me) load(); }, [me?.id]);
  const items = (v?.items || []).filter((x) => !safe || !x.adult);
  const groups = (v?.groups || []).map((g) => ({
    ...g,
    kinds: items.filter((x) => x.group === g.id).length,
    count: items.filter((x) => x.group === g.id).reduce((s, x) => s + x.count, 0),
  })).filter((g) => g.kinds > 0);
  const shownTab = groups.some((g) => g.id === tab) ? tab : groups[0]?.id;
  const shown = shownTab ? items.filter((x) => x.group === shownTab) : items;
  const total = items.reduce((s, x) => s + x.count, 0);

  if (!me) {
    return (
      <div className="screen briefcase">
        <div className="page-head">
          <h1 className="display h2">Briefcase</h1>
          <p className="kicker">What you are holding, and how many.</p>
        </div>
        <p>Sign in to open it.</p>
        <SignIn compact next="/briefcase" />
      </div>
    );
  }

  return (
    <div className="screen briefcase" data-test="briefcase">
      <div className="page-head">
        <h1 className="display h2">Briefcase</h1>
        <p className="kicker">{v ? (total ? `${total} ${total === 1 ? 'item' : 'items'}` : 'Empty') : 'Opening the clasps…'}</p>
      </div>
      {err && <div className="error" onClick={() => setErr('')} role="alert">{err}</div>}
      {msg && <p className="bc-msg" role="status" data-test="briefcase-food-msg">{msg}</p>}
      {v && (
        <p className="bc-links">
          {v.bugs > 0
            ? <button type="button" className="bc-link" onClick={() => navigate('/barn')}>{v.bugs} {v.bugs === 1 ? 'bug' : 'bugs'} in the Barn</button>
            : <button type="button" className="bc-link" onClick={() => navigate('/barn')}>Your bugs live in the Barn</button>}
          {shownTab === 'bugs' && v.bugs > 0 && <><span aria-hidden="true">·</span><button type="button" className="bc-link" onClick={() => navigate('/barn?tab=gear')}>Barn Gear</button></>}
          {shownTab === 'bugs' && items.some((x) => x.cat === 'parts') && <><span aria-hidden="true">·</span><button type="button" className="bc-link" onClick={() => navigate('/barn/center?parts=1')}>Bug Center Parts</button></>}
          <span aria-hidden="true">·</span>
          <button type="button" className="bc-link" onClick={() => navigate('/store')}>General Store</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="bc-link" onClick={() => navigate('/room')}>My House</button>
        </p>
      )}
      {!v && !err ? <p className="muted">Unlocking the clasps…</p> : null}
      {v && !items.length ? (
        <div className="bc-empty panel" data-test="briefcase-empty">
          <p>The briefcase is empty.</p>
          <p className="muted">Buy supplies at the General Store, pick up jars for the mines, or bum a smoke off a miner.</p>
          <p><button type="button" className="btn" onClick={() => navigate('/store')}>General Store</button></p>
        </div>
      ) : null}
      {v && items.length > 0 && (
        <>
          <Tabs
            label="Briefcase"
            value={shownTab}
            onChange={setTab}
            tabs={groups.map((g) => [g.id, g.label, g.count])}
          />
          <div className="bc-list">
            <Paged
              items={shown}
              rowH={96}
              gap={8}
              resetKey={shownTab}
              empty={<p className="muted">Nothing in this pocket.</p>}
              render={(x) => <ItemRow key={x.id} x={x} onFeed={(item) => { setErr(''); setMsg(''); setPick({ item, kind: 'food' }); setBugId((id) => id || v.creatures?.[0]?.id); }} onHeal={(item) => { setErr(''); setMsg(''); setPick({ item, kind: 'heal' }); setBugId((id) => id || v.creatures?.[0]?.id); }} />}
            />
          </div>
        </>
      )}
      {pick && <div className="bc-sheet" role="dialog" aria-modal="true" data-test="briefcase-bug-pick" onClick={() => !busy && setPick(null)}>
        <div className="panel" onClick={(e) => e.stopPropagation()}>
          <h2>{pick.kind === 'food' ? 'Feed to a bug' : 'Heal a bug'}</h2>
          <p className="small bc-sheet-item">{pick.item.emoji ? `${pick.item.emoji} ` : ''}{pick.item.name} ×{pick.item.count}</p>
          <p className="small bc-sheet-effect" data-test="briefcase-food-effect">{foodEffect(pick.item)}</p>
          {!(v.creatures || []).length ? <p className="small muted">You need a hatched bug in the Barn.</p> : (
            <label className="bc-sheet-pick">Bug
              <select value={bugId || v.creatures[0].id} onChange={(e) => setBugId(Number(e.target.value))} data-test="briefcase-bug">
                {v.creatures.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
          )}
          <div className="bc-sheet-acts">
            <button type="button" className="btn" disabled={busy || !(v.creatures || []).length} data-test="briefcase-feed-confirm" onClick={async () => {
              const id = bugId || v.creatures?.[0]?.id;
              setBusy(true); setErr(''); setMsg('');
              try {
                const r = await api('POST', '/shop/use', { id: pick.item.id, bug: id });
                const name = (v.creatures || []).find((b) => b.id === id)?.name || 'Your bug';
                setMsg(r.fed ? fedMessage(r.fed) : r.healed ? `${r.healed.name} is back up to ${r.healed.hp}/${r.healed.maxHp} HP.` : `${name} is taken care of.`);
                setPick(null);
                await load();
              } catch (e) { setErr(e.message); }
              finally { setBusy(false); }
            }}>{pick.kind === 'food' ? 'Feed' : 'Heal'}{(v.creatures || []).find((b) => b.id === (bugId || v.creatures?.[0]?.id)) ? ` ${(v.creatures || []).find((b) => b.id === (bugId || v.creatures?.[0]?.id)).name}` : ''}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setPick(null)}>Cancel</button>
          </div>
        </div>
      </div>}
    </div>
  );
}
