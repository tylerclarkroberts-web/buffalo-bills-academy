// The Trading Post. Market: the Foreman's prices for your spares, and bugs other players have put up at an asking
// price (buy one outright, or make an offer). Offers: what is waiting on you and what you sent. Everything is decided
// by the server (GET /api/barn/trades): which bugs can go, what is held, what expires. Cash you offer leaves your
// bankroll when you send it and comes back if the offer is declined, cancelled or runs out.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { money } from '../util.js';
import { TRADE_LORE, loreLine } from '../../../server/engine/lore.js';
import { RARITY } from '../../../server/engine/bug-types.js';
import { BugName, RealName, BugFacts } from './BugChip.jsx';
import { TypeChip } from './BugCard.jsx';
import './trades.css';

const left = (ms) => { const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3); return h ? `${h}h` : `${Math.max(1, m)}m`; };
const names = (bugs) => bugs.map((b) => b.name).join(', ');
const cardTags = (b, { hp = true } = {}) => [b.farm ? 'GFR Farms' : null, hp && b.hurt && b.maxHp ? `${b.hp}/${b.maxHp} HP` : null, b.botched || null, b.fit > 0 ? `+${b.fit}% gym` : null].filter(Boolean).join(' · ');
const cardTitle = (b) => [b.name, `Lv ${b.level}`, b.farm ? 'GFR Farms' : null, b.maxHp ? `${b.hp}/${b.maxHp} HP` : null, b.evo === 2 ? 'Stage III' : b.evo === 1 ? 'Stage II' : null, b.botched ? `botched (${b.botched})` : null, b.fit > 0 ? `+${b.fit}% gym` : null].filter(Boolean).join(' · ');
const toggler = (list, set, max) => (id) => set(list.includes(id) ? list.filter((x) => x !== id) : list.length < max ? [...list, id] : list);

/** One side of an offer: a row of little bugs, then the cash if any. */
function Side({ bugs, cash, Thumb }) {
  return <span className="tr-side">
    {bugs.map((b) => { const meta = cardTags(b); return <span key={b.id} className="tr-bug" title={cardTitle(b)}><Thumb bug={b} /><small>{b.name}</small>{meta && <small className="muted" data-test="trade-card-meta">{meta}</small>}</span>; })}
    {cash > 0 && <b className="tr-cash num">{money(cash)}</b>}
    {!bugs.length && !cash && <small className="muted">nothing</small>}
  </span>;
}

function Offer({ t, meId, Thumb, busy, act, now }) {
  const incoming = t.to === meId, other = incoming ? t.fromName : t.toName;
  // always the proposer's side first: "Gus offers [bugs + cash] for your [bug]" / "You offer [...] for Hank's [...]"
  const lead = t.status === 'open' ? (incoming ? <><b>{other}</b> offers</> : 'You offer')
    : t.bought ? <><b>{t.word}</b> · {incoming ? `${other} paid your asking price` : `at ${other}'s asking price`}</>
    : <><b>{t.word}</b> · {incoming ? `${other} offered` : `you offered ${other}`}</>;
  const tail = incoming ? 'for your' : `for ${other}'s`;
  return <li className={`tr-offer${incoming && t.status === 'open' ? ' in' : ''}${t.fresh ? ' fresh' : ''}`} data-test={t.status !== 'open' ? 'trade-history' : incoming ? 'trade-incoming' : 'trade-outgoing'}>
    <p className="tr-who small">{lead}{t.status === 'open' && <span className="muted num"> · {left(t.expiresAt - now)} left</span>}{t.reason ? <span className="muted"> · {t.reason}</span> : null}</p>
    <div className="tr-swap"><Side bugs={t.give} cash={t.money} Thumb={Thumb} /><span className="tr-for small">{tail}</span><Side bugs={t.want} cash={0} Thumb={Thumb} />{t.status === 'open' && t.ask > 0 && <small className="muted num" data-test="trade-ask">asking {money(t.ask)}</small>}</div>
    {t.status === 'open' && <div className="barn-row">
      {incoming ? <>
        <button className="btn primary small" disabled={busy} onClick={() => act('POST', `/barn/trades/${t.id}/accept`, t.give.length || t.money ? `Done. ${t.give.length ? `${names(t.give)} ${t.give.length === 1 ? 'is' : 'are'} yours` : ''}${t.give.length && t.money ? ', and ' : ''}${t.money ? `${money(t.money)} is in your bankroll` : ''}.` : 'Done.')} data-test="trade-accept">Accept</button>
        <button className="btn ghost small" disabled={busy} onClick={() => act('POST', `/barn/trades/${t.id}/decline`, 'Declined.')} data-test="trade-decline">Decline</button>
      </> : <button className="btn ghost small" disabled={busy} onClick={() => act('DELETE', `/barn/trades/${t.id}`, t.money ? `Offer cancelled. ${money(t.money)} is back.` : 'Offer cancelled.')} data-test="trade-cancel">Cancel{t.money ? ` · ${money(t.money)} back` : ''}</button>}
    </div>}
  </li>;
}

/** Tap bugs in or out. Bugs that can't go right now are greyed with the reason as their title. */
function Picker({ bugs, picked, toggle, Thumb, label }) {
  return <div className="tr-pick" role="group" aria-label={label}>
    {bugs.map((b) => { const on = picked.includes(b.id), meta = cardTags(b, { hp: false }); return <button key={b.id} type="button" className={`tr-chip${on ? ' on' : ''}`} disabled={!!b.why} title={b.why || cardTitle(b)} aria-pressed={on} onClick={() => toggle(b.id)} data-test="trade-chip">
      <Thumb bug={b} /><BugName bug={b} /><RealName bug={b} /><BugFacts bug={b} />{meta && <small className="muted">{meta}</small>}
    </button>; })}
    {!bugs.length && <p className="small muted">No hatched bugs.</p>}
  </div>;
}

/** Ask anyone for any of their bugs, posted or not. */
function Compose({ d, Thumb, busy, send, done }) {
  const [who, setWho] = useState(d.players[0]?.id || ''), [give, setGive] = useState([]), [want, setWant] = useState([]), [cash, setCash] = useState('');
  const them = d.players.find((p) => p.id === who);
  const maxCash = Math.max(0, d.bankroll || 0);
  const amount = Number(cash) || 0, ok = (give.length || want.length) && (!amount || (want.length && amount <= maxCash));
  if (!d.players.length) return <p className="small muted">Nobody else has a bug to trade yet. <button type="button" className="linklike" onClick={done}>Close</button></p>;
  return <form className="tr-new" onSubmit={(e) => { e.preventDefault(); send({ to: who, give, want, money: amount }).then((sent) => { if (sent) done(); }); }} data-test="trade-new">
    <label className="tr-with">Ask <select value={who} onChange={(e) => { setWho(e.target.value); setWant([]); }} data-test="trade-with">{d.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <p className="tr-h small">You get</p>
    <Picker bugs={them?.bugs || []} picked={want} toggle={toggler(want, setWant, d.maxSide)} Thumb={Thumb} label="Their bugs you want" />
    <p className="tr-h small">You give</p>
    <Picker bugs={d.mine} picked={give} toggle={toggler(give, setGive, d.maxSide)} Thumb={Thumb} label="Your bugs you offer" />
    <div className="tr-send">
      <label className="tr-money">+ cash $<input type="number" inputMode="decimal" min="0" step="0.01" max={maxCash} value={cash} placeholder="0" onChange={(e) => setCash(e.target.value)} data-test="trade-money" /></label>
      <span className="barn-row">
        <button className="btn ghost small" type="button" onClick={done}>Cancel</button>
        <button className="btn primary" type="submit" disabled={busy || !ok} data-test="trade-send">Send offer</button>
      </span>
    </div>
    <p className="small muted tr-note">{amount > 0 && !want.length ? 'Pick one of their bugs to go with the money.' : amount > 0 ? `${money(amount)} is held until they answer. Back if declined or after 48h.` : 'They have 48 hours to answer.'}</p>
  </form>;
}

/** The Foreman buys any spare at a set price by rarity; one bug of today's type a day earns a bonus. */
export function Foreman({ b, Thumb, busy, act }) {
  const [pick, setPick] = useState(null);
  // Standing buyouts switched off on the server: it leaves standingPays out (and sends no standingBugs).
  const standingOpen = !!b?.standingPays;
  const spares = [...(b?.sold ? [] : (b?.bugs || []).map((x) => ({ ...x, bonus: true }))), ...(standingOpen ? (b.standingBugs || []) : [])];
  const bug = spares.find((x) => x.id === pick);
  const prices = standingOpen ? [1, 2, 3].map((r) => `${RARITY[r].name} ${money(b.standingPays[r])}`).join(' · ') : '';
  const extra = (r) => (b?.pays?.[r] || 0) - (b?.standingPays?.[r] || 0);
  // With no standing price under it, today's daily price is the whole pay, so show that instead of a "+" bonus.
  const bonus = !standingOpen ? (b?.pays?.[1] === b?.pays?.[2] ? money(b?.pays?.[1] || 0) : `${money(b?.pays?.[1] || 0)} / ${money(b?.pays?.[2] || 0)}`)
    : extra(1) === extra(2) ? `+${money(extra(1))}` : `${money(b.pays[1])} / ${money(b.pays[2])}`;
  if (!b) return null;
  const sell = async (x) => { if (await act('POST', '/barn/bounty', `Sold. ${money(x.pay)} is in your bankroll.`, { bug: x.id })) setPick(null); };
  return <section className="tr-sec" data-test="bounty">
    <header className="tr-head">
      <h3 className="western">The Foreman buys spares</h3>
      <span className="small muted">{b.sold ? `“${b.sold.name} is settling in fine. Do not call.”` : '“Cash on the barrel. Do not ask what for.”'}</span>
    </header>
    {standingOpen && <p className="small num tr-prices" data-test="bounty-standing">{prices}</p>}
    <p className="small tr-today" data-test="bounty-today">{b.sold
      ? <>Today’s bonus is spent. Tomorrow: <TypeChip type={b.next} small /></>
      : <>Today’s bonus: <TypeChip type={b.type} small /> <b className="num">{bonus}</b> on one Common or Uncommon</>}</p>
    {bug ? <div className="tr-confirm" data-test="bounty-confirm">
      <Thumb bug={bug} />
      <p className="small">Sell <b>{bug.name}</b> for <b className="num">{money(bug.pay)}</b>? It does not come back.</p>
      <span className="barn-row">
        <button className="btn primary small" disabled={busy} onClick={() => sell(bug)} data-test="bounty-sell">Sell · {money(bug.pay)}</button>
        <button className="btn ghost small" disabled={busy} onClick={() => setPick(null)} data-test="bounty-keep">Keep it</button>
      </span>
    </div> : spares.length ? <div className="tr-pick" role="group" aria-label="Your spare bugs">
      {spares.map((x) => <button key={x.id} type="button" className={`tr-chip${x.bonus ? ' bonus' : ''}`} onClick={() => setPick(x.id)} title={`${x.name} · Lv ${x.level}`} data-test="bounty-bug"><Thumb bug={x} /><BugName bug={x} /><RealName bug={x} /><BugFacts bug={x} /><b className="num tr-price">{money(x.pay)}{x.bonus ? ' bonus' : ''}</b></button>)}
    </div> : <p className="small muted">{standingOpen ? 'No spares to sell. He won’t take your partner, relics or anything rebuilt.' : 'Nothing he wants today. He won’t take your partner, relics or anything rebuilt.'}</p>}
  </section>;
}

/** Put one of your bugs up at a price. */
function PostForm({ d, Thumb, busy, act, done }) {
  const up = new Set(d.listings.filter((l) => l.mine).map((l) => l.bug.id));
  const bugs = d.mine.map((b) => (up.has(b.id) ? { ...b, why: 'Already up' } : b));
  const [pick, setPick] = useState(null), [ask, setAsk] = useState('');
  const price = Number(ask) || 0, ok = pick != null && price > 0;
  return <form className="tr-new tr-post" onSubmit={(e) => { e.preventDefault(); act('POST', '/barn/listings', 'Posted. Anyone can buy it now.', { bug: pick, ask: price }).then((sent) => { if (sent) done(); }); }} data-test="post-form">
    <Picker bugs={bugs} picked={pick == null ? [] : [pick]} toggle={(id) => setPick(pick === id ? null : id)} Thumb={Thumb} label="Your bug to post" />
    <div className="tr-send">
      <label className="tr-money">Asking $<input type="number" inputMode="decimal" min="1" step="0.01" value={ask} placeholder="0" onChange={(e) => setAsk(e.target.value)} data-test="post-ask" /></label>
      <span className="barn-row">
        <button className="btn ghost small" type="button" onClick={done}>Cancel</button>
        <button className="btn primary" type="submit" disabled={busy || !ok} data-test="post-send">Post</button>
      </span>
    </div>
    <p className="small muted tr-note">Pick a bug and name a price. Anyone can buy it at that price straight away, or send you an offer.</p>
  </form>;
}

/** An offer on somebody's posted bug: cash, a bug of yours, or both. */
function OfferForm({ l, d, Thumb, busy, act, done }) {
  const [cash, setCash] = useState(''), [give, setGive] = useState([]), [adding, setAdding] = useState(false);
  const maxCash = Math.max(0, d.bankroll || 0);
  const amount = Number(cash) || 0, ok = (amount > 0 || give.length) && (!amount || amount <= maxCash);
  const send = (e) => { e.preventDefault(); act('POST', '/barn/trades', `Offer sent to ${l.ownerName}.`, { listing: l.id, money: amount, give }).then((sent) => { if (sent) done(); }); };
  return <form className="tr-new tr-bid" onSubmit={send} data-test="offer-form">
    <div className="tr-send">
      <label className="tr-money">Offer $<input type="number" inputMode="decimal" min="0" step="0.01" max={maxCash} value={cash} placeholder={String(l.ask)} onChange={(e) => setCash(e.target.value)} autoFocus data-test="offer-money" /></label>
      {!adding && <button type="button" className="linklike small" onClick={() => setAdding(true)} data-test="offer-add-bug">Add a bug of yours</button>}
    </div>
    {adding && <Picker bugs={d.mine} picked={give} toggle={toggler(give, setGive, d.maxSide)} Thumb={Thumb} label="Your bugs to add" />}
    <div className="tr-send">
      <p className="small muted tr-note">{amount > 0 && amount > maxCash ? 'More than your bankroll.' : amount >= l.ask && !give.length ? 'That meets the asking price. Buy gets it now.' : amount > 0 ? `${money(amount)} is held until ${l.ownerName} answers. Back if declined or after 48h.` : `${l.ownerName} has 48 hours to answer.`}</p>
      <span className="barn-row">
        <button className="btn ghost small" type="button" onClick={done}>Cancel</button>
        <button className="btn primary small" type="submit" disabled={busy || !ok} data-test="offer-send">Send offer</button>
      </span>
    </div>
  </form>;
}

function Listing({ l, d, Thumb, busy, act, open, setOpen, toOffers }) {
  const mode = open?.id === l.id ? open.mode : null, short = l.ask > (d.bankroll || 0);
  const buy = async () => { if (await act('POST', `/barn/listings/${l.id}/buy`, (r) => `${r.bought?.name || l.bug.name} is yours. ${money(l.ask)} paid to ${l.ownerName}.`, { ask: l.ask })) setOpen(null); };
  return <li className={`tr-listing${l.mine ? ' mine' : ''}`} data-test="listing">
    <Thumb bug={l.bug} />
    <div className="tr-l-main">
      <BugName bug={l.bug} /><RealName bug={l.bug} /><BugFacts bug={l.bug} />
      <small className="muted">{l.mine ? 'Yours' : `${l.ownerName}’s`}{cardTags(l.bug, { hp: false }) ? ` · ${cardTags(l.bug, { hp: false })}` : ''}</small>
    </div>
    <div className="tr-ask"><b className="num">{money(l.ask)}</b><small className="muted">asking</small></div>
    {!mode && <div className="tr-l-act barn-row">
      {l.why && <small className="muted" data-test="listing-why">{l.why}</small>}
      {l.mine ? <>
        {l.offers > 0 && <button className="btn small" onClick={toOffers} data-test="listing-offers">{l.offers} {l.offers === 1 ? 'offer' : 'offers'}</button>}
        <button className="btn ghost small" disabled={busy} onClick={() => act('DELETE', `/barn/listings/${l.id}`, `${l.bug.name} is off the board.`)} data-test="listing-down">Take down</button>
      </> : l.sent ? <small className="muted" data-test="listing-sent">You offered {[l.sent.money > 0 ? money(l.sent.money) : null, l.sent.bugs ? `${l.sent.bugs} ${l.sent.bugs === 1 ? 'bug' : 'bugs'}` : null].filter(Boolean).join(' + ')}. Waiting.</small>
      : !l.why && <>
        <button className="btn primary small" disabled={busy || short} onClick={() => setOpen({ id: l.id, mode: 'buy' })} data-test="listing-buy">Buy · {money(l.ask)}</button>
        <button className="btn ghost small" disabled={busy} onClick={() => setOpen({ id: l.id, mode: 'offer' })} data-test="listing-offer">Make an offer</button>
        {short && <small className="muted">More than your bankroll</small>}
      </>}
    </div>}
    {mode === 'buy' && <div className="tr-confirm tr-l-act" data-test="listing-confirm">
      <p className="small">Pay <b className="num">{money(l.ask)}</b> to {l.ownerName} for <b>{l.bug.name}</b>? It comes to your barn now.</p>
      <span className="barn-row">
        <button className="btn primary small" disabled={busy} onClick={buy} data-test="listing-pay">Pay {money(l.ask)}</button>
        <button className="btn ghost small" disabled={busy} onClick={() => setOpen(null)}>Not now</button>
      </span>
    </div>}
    {mode === 'offer' && <div className="tr-l-act"><OfferForm l={l} d={d} Thumb={Thumb} busy={busy} act={act} done={() => setOpen(null)} /></div>}
  </li>;
}

/** Bugs players have put up at a price, newest first, and the way to put one of yours up. */
function Board({ d, Thumb, busy, act, toOffers }) {
  const [posting, setPosting] = useState(false), [open, setOpen] = useState(null);
  const full = d.listings.filter((l) => l.mine).length >= d.maxPosted;
  return <section className="tr-sec" data-test="board">
    <header className="tr-head">
      <h3 className="western">Posted by players</h3>
      {!posting && <button className="btn small" disabled={full} title={full ? `${d.maxPosted} up at once` : undefined} onClick={() => { setPosting(true); setOpen(null); }} data-test="post-open">Post a bug</button>}
    </header>
    {posting && <PostForm d={d} Thumb={Thumb} busy={busy} act={act} done={() => setPosting(false)} />}
    {d.listings.length ? <ul className="tr-listings">{d.listings.map((l) => <Listing key={l.id} l={l} d={d} Thumb={Thumb} busy={busy} act={act} open={open} setOpen={setOpen} toOffers={toOffers} />)}</ul>
      : !posting && <p className="small muted">Nothing up yet. Post a bug and name your price.</p>}
  </section>;
}

export default function Trades({ meId, Thumb, onChange }) {
  const [d, setD] = useState(null), [pane, setPane] = useState(null), [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const skew = useRef(0), fresh = useRef(new Set()), lore = useMemo(() => loreLine(Math.random(), TRADE_LORE), []);
  const take = (r) => {
    skew.current = r.serverNow - Date.now();
    for (const t of r.history) if (t.fresh) fresh.current.add(t.id); // news stays marked while the post is open, though the server has filed it as read
    setD(r);
    setPane((p) => p || (r.incoming.length || r.history.some((t) => t.fresh) ? 'offers' : 'market'));
  };
  const load = () => api('GET', '/barn/trades?seen=1').then(take).catch((e) => setErr(e.message));
  // the first look marks answered offers read: the Barn's Trade count follows (onChange reloads the Barn)
  useEffect(() => {
    load().then(() => onChange?.());
    const ask = () => { if (!document.hidden) load(); };
    const id = setInterval(ask, 8000); document.addEventListener('visibilitychange', ask);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', ask); };
  }, []);
  /** `done`: the message to show, or a function of the server's answer that makes it. */
  const act = async (method, url, done, body) => {
    setBusy(true); setErr(''); setMsg('');
    try { const r = await api(method, url, body); take(r); setMsg(typeof done === 'function' ? done(r) : done); await refreshSession(); onChange?.(); return true; } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };
  if (!d) return <div className="tr" data-test="trades"><p className="small muted">{err || 'Opening the trading post…'}</p></div>;
  const now = Date.now() + skew.current;
  const news = d.history.filter((t) => fresh.current.has(t.id)).map((t) => ({ ...t, fresh: true }));
  const waiting = d.incoming.length + news.length;
  const PANES = [['market', 'Market'], ['offers', `Offers${waiting ? ` · ${waiting}` : ''}`], ['history', 'History']];
  const go = (id) => { setPane(id); setMsg(''); setErr(''); setAsking(false); };
  const list = (title, items, test) => items.length > 0 && <>
    <p className="tr-h small">{title}</p>
    <ul className="tr-list" data-test={test}>{items.map((t) => <Offer key={t.id} t={t} meId={meId} Thumb={Thumb} busy={busy} act={act} now={now} />)}</ul>
  </>;
  return <div className="tr" data-test="trades">
    <div className="barn-tabs" role="tablist" aria-label="Trading post">
      {PANES.map(([id, label]) => <button key={id} role="tab" aria-selected={pane === id} className={pane === id ? 'on' : ''} onClick={() => go(id)} data-test={`trade-pane-${id}`}>{label}</button>)}
      <span className="tr-held small num muted">{d.held ? `${money(d.held)} held` : ''}</span>
    </div>
    {(msg || err) && <p className={`small ${err ? 'barn-warn' : 'tr-ok'}`} role={err ? 'alert' : 'status'} data-test="trade-msg">{err || msg}</p>}
    {pane === 'market' && <>
      <Foreman b={d.bounty} Thumb={Thumb} busy={busy} act={act} />
      <Board d={d} Thumb={Thumb} busy={busy} act={act} toOffers={() => go('offers')} />
    </>}
    {pane === 'offers' && <>
      {list('Waiting on you', d.incoming, 'trade-waiting')}
      {list('Since you last looked', news, 'trade-news')}
      {list('You sent', d.outgoing, 'trade-sent')}
      {!d.incoming.length && !d.outgoing.length && !news.length && !asking && <p className="small muted tr-empty">No offers. Bid on a posted bug in the Market, or ask anyone for any bug.</p>}
      {asking
        ? <Compose d={d} Thumb={Thumb} busy={busy} send={(body) => act('POST', '/barn/trades', body.money ? `Offer sent. ${money(body.money)} held.` : 'Offer sent.', body)} done={() => setAsking(false)} />
        : <p><button className="btn small" onClick={() => { setAsking(true); setMsg(''); }} data-test="trade-ask-any">Ask for any bug</button></p>}
    </>}
    {pane === 'history' && (d.history.length
      ? <ul className="tr-list">{d.history.map((t) => <Offer key={t.id} t={t} meId={meId} Thumb={Thumb} busy={busy} act={act} now={now} />)}</ul>
      : <p className="small muted tr-empty">Nothing has changed hands yet.</p>)}
    <p className="tr-lore small" data-test="trade-lore">{lore}</p>
  </div>;
}
