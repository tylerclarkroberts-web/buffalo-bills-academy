// The Briefcase: everything you are holding, by group. Fits the stage; long lists page instead of scrolling.
import React, { useEffect, useState } from 'react';
import { api, useSession } from '../api.js';
import { SignIn } from '../Home.jsx';
import { navigate } from '../App.jsx';
import { Tabs, Paged } from '../ui.jsx';
import { useModes } from '../modes/Modes.jsx';
import { PixIcon, LowPoly } from '../store/PixIcon.jsx';
import { GymPixFit } from '../barn/GymPix.jsx';
import './briefcase.css';

function Thumb({ x, size = 48 }) {
  if (x.gpix) return <GymPixFit name={x.gpix} size={size} className="bc-pix" />;
  if (x.art) return <LowPoly art={x.art} size={size} fallback={x.emoji} className="bc-pix" />;
  if (x.pix) return <PixIcon pix={x.pix} size={size} fallback={x.emoji} className="bc-pix" />;
  return <span className="bc-emoji" aria-hidden="true">{x.emoji || '•'}</span>;
}

function ItemRow({ x }) {
  return (
    <article className="bc-item" data-test="briefcase-item" data-id={x.id}>
      <div className="bc-thumb"><Thumb x={x} /></div>
      <div className="bc-copy">
        <header className="bc-name">
          <h2>{x.name}</h2>
          <b className="bc-count num" aria-label={`${x.count} held`}>×{x.count}</b>
        </header>
        {x.desc ? <p className="bc-desc">{x.desc}</p> : null}
        <p className="bc-used">{[x.wornBy, x.daysLeft ? `${x.daysLeft}d left` : null, x.used].filter(Boolean).join(' · ')}</p>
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
  const load = () => api('GET', '/briefcase').then((r) => { setV(r); setErr(''); }).catch((e) => setErr(e.message));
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
              render={(x) => <ItemRow key={x.id} x={x} />}
            />
          </div>
        </>
      )}
    </div>
  );
}
