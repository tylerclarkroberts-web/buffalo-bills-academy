// /hoof-social: the Hold'em highlights feed. Big wins and big losses from the last few hours, with likes, dislikes,
// emoji reactions and comments. User text is only ever rendered as React text, so it is escaped and never linkified.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { Card } from './Card.jsx';
import { useCoarsePointer } from './ui.jsx';
import { useModes } from './modes/Modes.jsx';
import { familyHandle } from './modes/family.js';
import { money } from './util.js';
import './hoof-social.css';

const ago = (at, now) => {
  const m = Math.max(0, Math.round((now - at) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60 ? `${m % 60}m ` : ''}ago`;
};

function Cards({ cards, size = 'sm' }) {
  if (!cards?.length) return null;
  return <span className="pf-cards">{cards.map((c, i) => <Card key={i} card={c} size={size} />)}</span>;
}

function Side({ p, kind, handle }) {
  if (!p) return <div className={`pf-side pf-${kind} none`} />;
  return (
    <div className={`pf-side pf-${kind}`} data-test={`feed-${kind}`}>
      <Bust id={p.id} avatar={p.avatar} size={34} still />
      <div className="pf-side-txt">
        <span className="pf-side-name">{handle(p.name)}</span>
        <span className={`pf-side-net num ${kind}`}>{p.net > 0 ? '+' : '−'}{money(Math.abs(p.net))}</span>
      </div>
      {p.cards ? <Cards cards={p.cards} /> : <span className="pf-mucked">{kind === 'win' ? '' : 'mucked'}</span>}
    </div>
  );
}

function headline(it, handle) {
  const w = it.win ? handle(it.win.name) : null;
  const l = it.loss ? handle(it.loss.name) : null;
  if (w && l) return <><b>{w}</b> took <b className="num">{money(it.win.net)}</b> off <b>{l}</b></>;
  if (w) return <><b>{w}</b> won <b className="num">{money(it.win.net)}</b></>;
  return <><b>{l}</b> lost <b className="num">{money(Math.abs(it.loss.net))}</b></>;
}

function Comments({ it, me, onChange, touch }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, hand] = it.id.split(':');
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setErr('');
    try { await api('POST', `/hoof-social/${code}/${hand}/comments`, { text }); setText(''); await onChange(); }
    catch (x) { setErr(x.message || 'Could not post that.'); }
    finally { setBusy(false); }
  };
  const del = async (cid) => {
    try { await api('DELETE', `/hoof-social/${code}/${hand}/comments/${cid}`); await onChange(); }
    catch (x) { setErr(x.message || 'Could not delete that.'); }
  };
  return (
    <div className="pf-comments" data-test="feed-comments">
      {it.comments.length === 0 && <p className="pf-none">No comments yet.</p>}
      {it.comments.map((c) => (
        <div className="pf-comment" key={c.id} data-test="feed-comment">
          <Bust id={c.player.id} avatar={c.player.avatar} size={24} still />
          <div className="pf-comment-body">
            <span className="pf-comment-name">{c.player.name}</span>
            <span className="pf-comment-text">{c.text}</span>
          </div>
          {c.canDelete && <button type="button" className="pf-del" onClick={() => del(c.id)} aria-label="Delete comment" data-test="feed-comment-delete">Delete</button>}
        </div>
      ))}
      {me && (
        <form className="pf-form" onSubmit={send}>
          <input className="pf-input" value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" data-test="feed-comment-input" />
          <button type="submit" className="btn small" disabled={!text.trim() || busy} data-test="feed-comment-send">Post</button>
        </form>
      )}
      {err && <p className="error small" role="alert" data-test="feed-comment-error">{err}</p>}
    </div>
  );
}

function Item({ it, now, me, handle, open, setOpen, reload, touch }) {
  const [code, hand] = it.id.split(':');
  const r = it.reactions;
  const act = async (path, body) => { try { await api('POST', `/hoof-social/${code}/${hand}/${path}`, body); await reload(); } catch { /* the next refresh shows the truth */ } };
  return (
    <article className="pf-item" data-test="feed-item" data-id={it.id}>
      <header className="pf-top">
        <span className="pf-pot num">{money(it.pot)} pot</span>
        <span className="pf-tags">{it.tags.map((t) => <span key={t} className={`pf-tag pf-tag-${t.replace(/[^a-z]/g, '')}`}>{t}</span>)}</span>
        <span className="pf-when">{it.kind === 'tourney' ? 'Tourney' : it.kind === 'private' ? 'Private' : it.table} · {ago(it.at, now)}</span>
      </header>
      <p className="pf-headline">{headline(it, handle)}</p>
      <div className="pf-sides">
        <Side p={it.win ? { ...it.win, name: it.win.name } : null} kind="win" handle={handle} />
        <div className="pf-board" aria-label="Board"><Cards cards={it.board} size="sm" />{!it.board?.length && <span className="pf-mucked">no board</span>}</div>
        <Side p={it.loss} kind="loss" handle={handle} />
      </div>
      {it.shown.length > 0 && (
        <div className="pf-others">{it.shown.map((p) => <span key={p.id} className="pf-other"><span>{handle(p.name)}</span><Cards cards={p.cards} /></span>)}</div>
      )}
      <footer className="pf-actions">
        <button type="button" className={`pf-react ${r.mine === 'like' ? 'on' : ''}`} aria-pressed={r.mine === 'like'} onClick={() => act('react', { kind: 'like' })} data-test="feed-like" disabled={!me}>👍 <span className="num">{r.likes}</span></button>
        <button type="button" className={`pf-react ${r.mine === 'dislike' ? 'on' : ''}`} aria-pressed={r.mine === 'dislike'} onClick={() => act('react', { kind: 'dislike' })} data-test="feed-dislike" disabled={!me}>👎 <span className="num">{r.dislikes}</span></button>
        <span className="pf-emojis">
          {r.emoji.map((x) => (
            <button key={x.e} type="button" className={`pf-emoji ${x.mine ? 'on' : ''} ${x.count ? '' : 'zero'}`} aria-pressed={x.mine} aria-label={`React ${x.e}`} onClick={() => act('emoji', { emoji: x.e })} data-test={`feed-emoji-${x.e}`} disabled={!me}>
              <span aria-hidden="true">{x.e}</span>{x.count > 0 && <span className="num">{x.count}</span>}
            </button>
          ))}
        </span>
        <button type="button" className={`pf-react pf-cbtn ${open ? 'on' : ''}`} onClick={() => setOpen(open ? null : it.id)} data-test="feed-comments-toggle" aria-expanded={open}>
          💬 <span className="num">{it.comments.length}</span>
        </button>
      </footer>
      {open && <Comments it={{ ...it, comments: it.comments.map((c) => ({ ...c, player: { ...c.player, name: handle(c.player.name) } })) }} me={me} onChange={reload} touch={touch} />}
    </article>
  );
}

export function HoofSocialPage() {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const touch = useCoarsePointer();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null);
  const alive = useRef(true);
  const load = useCallback(async () => {
    try { const x = await api('GET', '/hoof-social'); if (alive.current) { setD(x); setErr(''); } }
    catch (e) { if (alive.current) setErr(e.status === 404 ? 'Hoof Social is off right now.' : e.status === 401 ? 'Sign in to see Hoof Social.' : (e.message || 'Could not load Hoof Social.')); }
  }, []);
  useEffect(() => {
    alive.current = true;
    document.title = "Hoof Social · Buffalo Bill's Academy";
    load();
    let es = null;
    try { es = new EventSource('/api/hoof-social/events'); es.onmessage = () => load(); } catch { /* polling below carries it */ }
    const poll = setInterval(load, 20000);
    return () => { alive.current = false; es?.close(); clearInterval(poll); };
  }, [load]);
  return (
    <div className={`screen hoof-social ${touch ? 'touch' : ''}`} data-test="hoof-social">
      <div className="page-head pf-head">
        <h1 className="display h2">Hoof <span className="script neon-pink">Social</span></h1>
        <span className="pf-sub">Big Hold'em wins and losses · last {d?.windowHours || 6} hours</span>
        <button type="button" className="linkish pf-back" onClick={() => navigate('/')}>Poker lobby →</button>
      </div>
      {err ? <p className="error" role="alert" data-test="feed-error">{err}</p>
        : !d ? <p className="muted" role="status">Loading…</p>
          : d.items.length === 0 ? <p className="muted pf-empty" data-test="feed-empty">No pots over {money(d.minPot)} in the last {d.windowHours} hours.</p>
            : <div className="pf-list" data-test="feed-list">{d.items.map((it) => <Item key={it.id} it={it} now={d.now} me={d.me} handle={handle} open={open === it.id} setOpen={setOpen} reload={load} touch={touch} />)}</div>}
    </div>
  );
}

/**
 * Compact Hoof Social module for the home page, directly below the leaderboard (Tyler, Dec 31, 2026:
 * "Add it to the main page right below the leader board."). Shows the top few hoofs with reaction and comment
 * counts; "See all" opens the full page. Renders nothing when the gate is off or the feed cannot load.
 */
export function HoofSocialModule() {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const [d, setD] = useState(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => api('GET', '/hoof-social').then((x) => { if (alive) setD(x); }).catch(() => { if (alive) setOff(true); });
    load();
    let es = null;
    try { es = new EventSource('/api/hoof-social/events'); es.onmessage = () => load(); } catch { /* the poll carries it */ }
    const poll = setInterval(load, 30000);
    return () => { alive = false; es?.close(); clearInterval(poll); };
  }, []);
  if (off) return null;
  const items = d ? d.items : [];
  const line = (it) => {
    const w = it.win ? handle(it.win.name) : null;
    const l = it.loss ? handle(it.loss.name) : null;
    if (w && l) return <><b>{w}</b> took <span className="num">{money(it.win.net)}</span> off <b>{l}</b></>;
    if (w) return <><b>{w}</b> won <span className="num">{money(it.win.net)}</span></>;
    return <><b>{l}</b> lost <span className="num">{money(Math.abs(it.loss.net))}</span></>;
  };
  const emojiTotal = (it) => it.reactions.emoji.reduce((a, x) => a + x.count, 0);
  return (
    <section className="hs-mod" data-test="hoof-social-module" aria-label="Hoof Social">
      <div className="hs-mod-hd">
        <h2 className="hs-mod-title">Hoof <span className="script neon-pink">Social</span></h2>
        <span className="hs-mod-sub">Big Hold'em wins &amp; losses</span>
        <button type="button" className="hs-mod-all" onClick={() => navigate('/hoof-social')} data-test="hoof-social-see-all">See all →</button>
      </div>
      {!d ? null : items.length === 0 ? (
        <p className="hs-mod-empty">No pots over {money(d.minPot)} in the last {d.windowHours} hours.</p>
      ) : (
        <div className="hs-mod-list" data-test="hoof-social-module-scroll" tabIndex={0} role="region" aria-label="Hoof Social feed">
          {items.map((it) => (
            <button type="button" key={it.id} className="hs-mod-row" onClick={() => navigate('/hoof-social')} data-test="hoof-social-module-row">
              <span className="hs-mod-faces">
                {it.win && <Bust id={it.win.id} avatar={it.win.avatar} size={24} still />}
                {it.loss && <Bust id={it.loss.id} avatar={it.loss.avatar} size={24} still />}
              </span>
              <span className="hs-mod-line">{line(it)}</span>
              <span className="hs-mod-counts num" aria-label={`${it.reactions.likes} likes, ${it.reactions.dislikes} dislikes, ${emojiTotal(it)} emoji, ${it.comments.length} comments`}>
                <span>👍 {it.reactions.likes}</span>{it.reactions.dislikes > 0 && <span>👎 {it.reactions.dislikes}</span>}{emojiTotal(it) > 0 && <span>🔥 {emojiTotal(it)}</span>}<span>💬 {it.comments.length}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
