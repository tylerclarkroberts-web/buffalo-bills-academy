// Hoof Social (/hoof-social and /hoof-social/<code>/<hand>): big Hold'em wins and losses from the last 24 hours,
// as a timeline of tweet-like posts with replies, likes, dislikes and emoji reactions. The home page embeds the same
// timeline in its own scroll box under the leaderboard.
// Tyler, Dec 31, 2026: "I want it to look and act more like twitter, it should have its own embedded box where you can
// scroll through the activity."
// User text is only ever rendered as React text, so it is escaped and never linkified.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './api.js';
import { navigate } from './App.jsx';
import { Bust } from './avatar/Bust.jsx';
import { bestHand } from '../../server/engine/evaluator.js';
import { useCoarsePointer } from './ui.jsx';
import { useModes } from './modes/Modes.jsx';
import { familyHandle } from './modes/family.js';
import { money } from './util.js';
import './hoof-social.css';

const shortAgo = (at, now) => {
  const m = Math.max(0, Math.round((now - at) / 60000));
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
};
const handleOf = (name) => '@' + String(name || 'player').toLowerCase().replace(/[^a-z0-9_]+/g, '');
const kindLabel = (it) => (it.kind === 'tourney' ? 'Tourney' : it.kind === 'private' ? 'Private table' : 'Cash');
const threadPath = (id) => { const [code, hand] = id.split(':'); return `/hoof-social/${code}/${hand}`; };

/** Loads the feed, keeps it live over SSE, and falls back to polling. */
function useFeed(pollMs = 20000) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const alive = useRef(true);
  const load = useCallback(async () => {
    try { const x = await api('GET', '/hoof-social'); if (alive.current) { setD(x); setErr(null); } }
    catch (e) { if (alive.current) setErr(e); }
  }, []);
  useEffect(() => {
    alive.current = true;
    load();
    let es = null;
    try { es = new EventSource('/api/hoof-social/events'); es.onmessage = () => load(); } catch { /* polling carries it */ }
    const poll = setInterval(load, pollMs);
    return () => { alive.current = false; es?.close(); clearInterval(poll); };
  }, [load, pollMs]);
  return { d, err, load };
}

function Avatar({ p, size = 40 }) {
  if (!p) return <span className="hs-av" style={{ width: size, height: size }} />;
  return <span className="hs-av" style={{ width: size, height: size }}><Bust id={p.id} avatar={p.avatar} size={Math.round(size * 0.92)} still /></span>;
}

/**
 * What the winning hand was, in words. The server already names each hand shown at showdown (the same
 * describeScore text the table uses, e.g. "Full House, Kings full of Fives"); if an older record has the
 * winner's cards but no name, it is worked out here with the same evaluator. A fold win has no made hand
 * to name, so it says so instead of inventing one.
 */
export function winningHandText(it) {
  if (it.endedBy === 'fold') return 'Took it on a fold';
  const w = it.win;
  if (w?.hand) return w.hand;
  if (w?.cards?.length === 2 && it.board?.length >= 5) {
    try { return bestHand([...w.cards, ...it.board]).name; } catch { /* fall through */ }
  }
  return it.endedBy === 'showdown' ? 'Won at showdown' : null;
}

/** Post body. The author is the big winner, so the body reads as their post. */
function Body({ it, handle, compact = false }) {
  const l = it.loss ? handle(it.loss.name) : null;
  const icon = compact ? null : <> <span aria-hidden="true">💰</span></>;
  if (it.win && l && it.covered) return <>took <b className="num">{money(it.win.net)}</b> off {l}{icon}</>;
  if (it.win && l) return <>won <b className="num">{money(it.win.net)}</b> · {l} lost <b className="num">{money(Math.abs(it.loss.net))}</b>{icon}</>;
  if (it.win) return <>won <b className="num">{money(it.win.net)}</b>{icon}</>;
  return <>lost <b className="num">{money(Math.abs(it.loss.net))}</b></>;
}

function Media({ it }) {
  const text = winningHandText(it);
  const fold = it.endedBy === 'fold';
  return (
    <div className="hs-media" data-test="feed-media">
      {text && <span className={'hs-handname' + (fold ? ' hs-handname-fold' : '')} data-test="feed-hand">{text}</span>}
      <div className="hs-meta">
        <span className="hs-pot num">{money(it.pot)} pot</span>
        {it.tags.map((t) => <span key={t} className={'hs-tag hs-tag-' + t.replace(/[^a-z]/g, '')}>{t}</span>)}
      </div>
    </div>
  );
}

const REACTOR_SHOWN = 8;
const HOLD_MS = 450;

/**
 * Twitter-style "who reacted": on a fine pointer, hovering (or focusing) a reaction shows a small list of the
 * players who reacted with it. On touch, press-and-hold opens the same list and the release does not toggle the
 * reaction. A plain tap or click still toggles, as before.
 */
function ReactorButton({ people, label, handle, onClick, className, children, anchorRef, ...rest }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const hold = useRef({ timer: null, held: false, x: 0, y: 0 });
  const hideTimer = useRef(null);
  const list = people || [];
  const canShow = list.length > 0;
  const setRef = (el) => { ref.current = el; if (anchorRef) anchorRef.current = el; };
  const cancelHold = () => { clearTimeout(hold.current.timer); hold.current.timer = null; };
  const cancelHide = () => { clearTimeout(hideTimer.current); hideTimer.current = null; };
  useEffect(() => () => { cancelHold(); cancelHide(); }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.('[data-test="feed-reactors"]')) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    const scroll = () => setOpen(false);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open]);
  const fine = (e) => e.pointerType === 'mouse' && !window.matchMedia('(pointer: coarse)').matches;
  const handlers = {
    onPointerEnter: (e) => { if (fine(e) && canShow) { cancelHide(); setOpen(true); } },
    onPointerLeave: (e) => { if (fine(e)) { cancelHide(); hideTimer.current = setTimeout(() => setOpen(false), 120); } },
    onFocus: (e) => { if (canShow && e.target.matches?.(':focus-visible') && !window.matchMedia('(pointer: coarse)').matches) setOpen(true); },
    onBlur: () => setOpen(false),
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' || !canShow) return;
      hold.current.held = false; hold.current.x = e.clientX; hold.current.y = e.clientY;
      cancelHold();
      hold.current.timer = setTimeout(() => { hold.current.held = true; setOpen(true); }, HOLD_MS);
    },
    onPointerMove: (e) => { if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) cancelHold(); },
    onPointerUp: cancelHold,
    onPointerCancel: () => { cancelHold(); hold.current.held = false; },
    onContextMenu: (e) => { if (canShow && window.matchMedia('(pointer: coarse)').matches) e.preventDefault(); },
    onClick: (e) => {
      e.stopPropagation();
      if (hold.current.held) { hold.current.held = false; e.preventDefault(); return; }
      setOpen(false);
      onClick?.(e);
    },
  };
  return (
    <>
      <button ref={setRef} type="button" className={className} onClick={(e) => e.stopPropagation()} {...rest} {...handlers}>{children}</button>
      {open && canShow && <ReactorPopover anchor={ref} people={list} label={label} handle={handle} onEnter={cancelHide} onLeave={() => { hideTimer.current = setTimeout(() => setOpen(false), 120); }} />}
    </>
  );
}

function ReactorPopover({ anchor, people, label, handle, onEnter, onLeave }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });
  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const el = ref.current;
    if (!a || !el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, a.left + a.width / 2 - w / 2));
    const top = a.top - h - 8 >= 8 ? a.top - h - 8 : Math.min(window.innerHeight - h - 8, a.bottom + 8);
    setPos({ left, top });
  }, [anchor, people]);
  const shown = people.slice(0, REACTOR_SHOWN);
  const more = people.length - shown.length;
  return createPortal(
    <div ref={ref} className="hs-reactors" style={pos} role="tooltip" data-test="feed-reactors" onPointerEnter={onEnter} onPointerLeave={onLeave} onClick={(e) => e.stopPropagation()}>
      <div className="hs-reactors-hd"><span aria-hidden="true">{label}</span> <span className="num">{people.length}</span> {people.length === 1 ? 'reaction' : 'reactions'}</div>
      <ul className="hs-reactors-list">
        {shown.map((p) => (
          <li key={p.id} className="hs-reactor"><Avatar p={p} size={22} /><span className="hs-reactor-name">{handle(p.name)}</span></li>
        ))}
      </ul>
      {more > 0 && <div className="hs-reactors-more">and {more} more</div>}
    </div>, document.body);
}

function Actions({ it, me, handle, reload, onOpen, stop }) {
  const [picker, setPicker] = useState(false);
  const [code, hand] = it.id.split(':');
  const r = it.reactions;
  const act = async (path, body) => { try { await api('POST', `/hoof-social/${code}/${hand}/${path}`, body); await reload(); } catch { /* next refresh shows the truth */ } };
  const chips = r.emoji.filter((x) => x.count > 0);
  const wrap = (fn) => (e) => { e.stopPropagation(); fn(e); };
  return (
    <>
      <div className="hs-actions" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="hs-act hs-reply" onClick={wrap(() => onOpen(it.id))} data-test="feed-reply" aria-label={`${it.comments.length} replies`}><span aria-hidden="true">💬</span> <span className="num">{it.comments.length}</span></button>
        <ReactorButton people={r.by?.like} label="👍" handle={handle} type="button" className={`hs-act hs-like ${r.mine === 'like' ? 'on' : ''}`} aria-pressed={r.mine === 'like'} onClick={() => act('react', { kind: 'like' })} data-test="feed-like" disabled={!me}><span aria-hidden="true">👍</span> <span className="num">{r.likes}</span></ReactorButton>
        <ReactorButton people={r.by?.dislike} label="👎" handle={handle} type="button" className={`hs-act hs-dislike ${r.mine === 'dislike' ? 'on' : ''}`} aria-pressed={r.mine === 'dislike'} onClick={() => act('react', { kind: 'dislike' })} data-test="feed-dislike" disabled={!me}><span aria-hidden="true">👎</span> <span className="num">{r.dislikes}</span></ReactorButton>
        <span className="hs-react-wrap">
          <button type="button" className={`hs-act hs-react ${picker ? 'on' : ''}`} aria-expanded={picker} aria-label="React with an emoji" onClick={wrap(() => setPicker((v) => !v))} data-test="feed-react" disabled={!me}><span aria-hidden="true">☺</span><span className="hs-plus" aria-hidden="true">+</span></button>
          {picker && (
            <span className="hs-picker" role="menu" data-test="feed-picker">
              {r.emoji.map((x) => (
                <button key={x.e} type="button" role="menuitemcheckbox" aria-checked={x.mine} className={`hs-pick ${x.mine ? 'on' : ''}`} aria-label={`React ${x.e}`} data-test={`feed-emoji-${x.e}`} onClick={wrap(async () => { await act('emoji', { emoji: x.e }); setPicker(false); })}>{x.e}</button>
              ))}
            </span>
          )}
        </span>
      {chips.length > 0 && (
        <div className="hs-chips" onClick={(e) => e.stopPropagation()}>
          {chips.map((x) => (
            <ReactorButton people={x.by} label={x.e} handle={handle} key={x.e} type="button" className={`hs-chip ${x.mine ? 'on' : ''}`} aria-pressed={x.mine} onClick={() => act('emoji', { emoji: x.e })} data-test={`feed-chip-${x.e}`} disabled={!me}>{x.e} <span className="num">{x.count}</span></ReactorButton>
          ))}
        </div>
      )}
      </div>
    </>
  );
}

function CompactPicker({ anchor, r, onPick, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });
  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const el = ref.current;
    if (!a || !el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, a.right - w));
    const top = a.top - h - 6 >= 8 ? a.top - h - 6 : Math.min(window.innerHeight - h - 8, a.bottom + 6);
    setPos({ left, top });
  }, [anchor]);
  useEffect(() => {
    const outside = (e) => { if (!ref.current?.contains(e.target) && !anchor.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    const scroll = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={ref} className="hs-picker hs-picker-floating" style={pos} role="menu" data-test="feed-picker" onClick={(e) => e.stopPropagation()}>
      {r.emoji.map((x) => (
        <button key={x.e} type="button" role="menuitemcheckbox" aria-checked={x.mine} className={'hs-pick ' + (x.mine ? 'on' : '')} aria-label={'React ' + x.e} data-test={'feed-emoji-' + x.e} onClick={(e) => { e.stopPropagation(); onPick(x.e); }}>{x.e}</button>
      ))}
    </div>, document.body);
}

/** Two-line post for the small home embed. Shows only the same public cards as the full page. */
function CompactPost({ it, now, me, handle, reload, onOpen }) {
  const [picker, setPicker] = useState(false);
  const anchor = useRef(null);
  const close = useCallback(() => setPicker(false), []);
  const author = it.win || it.loss;
  const name = handle(author.name);
  const [code, hand] = it.id.split(':');
  const r = it.reactions;
  const top = r.emoji.filter((x) => x.count > 0).sort((a, b) => b.count - a.count)[0];
  const act = async (path, body) => { try { await api('POST', '/hoof-social/' + code + '/' + hand + '/' + path, body); await reload(); } catch { /* next refresh shows the truth */ } };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(e); };
  const result = it.win && it.loss
    ? (it.covered ? 'took ' + money(it.win.net) + ' off ' + handle(it.loss.name) : 'won ' + money(it.win.net) + ' · ' + handle(it.loss.name) + ' lost ' + money(Math.abs(it.loss.net)))
    : it.win ? 'won ' + money(it.win.net) : 'lost ' + money(Math.abs(it.loss.net));
  const meta = [money(it.pot) + ' pot', kindLabel(it), ...it.tags].join(' · ');
  return (
    <article className="hs-post hs-compact" data-test="feed-item" data-id={it.id} onClick={(e) => { if (e.currentTarget.contains(e.target)) onOpen(it.id); }}>
      <Avatar p={author} size={28} />
      <div className="hs-c1">
        <span className="hs-c1-text" data-test="feed-body" title={name + ' ' + result}>
          <span className="hs-name">{name}</span>{' '}<Body it={it} handle={handle} compact />
        </span>
        <time className="hs-time">{shortAgo(it.at, now)}</time>
      </div>
      <div className="hs-c2">
        <span className={'hs-c2-hand' + (it.endedBy === 'fold' ? ' hs-handname-fold' : '')} data-test="feed-media" title={meta}>{winningHandText(it)}</span>
        <span className="hs-cpot num" title={meta}>{money(it.pot)}</span>
        <span className="hs-cacts" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="hs-cact" onClick={stop(() => onOpen(it.id))} data-test="feed-reply" aria-label={it.comments.length + ' replies'}>
            <span aria-hidden="true">💬</span>{it.comments.length > 0 && <span className="num">{it.comments.length}</span>}
          </button>
          <ReactorButton people={r.by?.like} label="👍" handle={handle} type="button" className={'hs-cact hs-like ' + (r.mine === 'like' ? 'on' : '')} aria-pressed={r.mine === 'like'} aria-label={'Like, ' + r.likes} onClick={() => act('react', { kind: 'like' })} data-test="feed-like" disabled={!me}>
            <span aria-hidden="true">👍</span>{r.likes > 0 && <span className="num">{r.likes}</span>}
          </ReactorButton>
          <ReactorButton people={r.by?.dislike} label="👎" handle={handle} type="button" className={'hs-cact hs-dislike ' + (r.mine === 'dislike' ? 'on' : '')} aria-pressed={r.mine === 'dislike'} aria-label={'Dislike, ' + r.dislikes} onClick={() => act('react', { kind: 'dislike' })} data-test="feed-dislike" disabled={!me}>
            <span aria-hidden="true">👎</span>{r.dislikes > 0 && <span className="num">{r.dislikes}</span>}
          </ReactorButton>
          <ReactorButton anchorRef={anchor} people={top?.by} label={top?.e} handle={handle} type="button" className={'hs-cact hs-cemoji ' + (top?.mine || picker ? 'on' : '')} aria-expanded={picker} aria-label="React with an emoji" onClick={() => setPicker((v) => !v)} data-test="feed-react" disabled={!me}>
            {top ? <><span aria-hidden="true">{top.e}</span><span className="num">{top.count}</span></> : <span aria-hidden="true">☺+</span>}
          </ReactorButton>
        </span>
      </div>
      {picker && <CompactPicker anchor={anchor} r={r} onClose={close} onPick={async (emoji) => { setPicker(false); await act('emoji', { emoji }); }} />}
    </article>
  );
}

/** One tweet-like post. */
function Post({ it, now, me, handle, reload, onOpen, detail = false }) {
  const author = it.win || it.loss;
  const name = handle(author.name);
  const open = () => { if (!detail) onOpen(it.id); };
  return (
    <article className={`hs-post ${detail ? 'detail' : ''}`} data-test="feed-item" data-id={it.id} onClick={open}>
      <Avatar p={author} size={detail ? 40 : 34} />
      <div className="hs-main">
        <div className="hs-byline">
          <span className="hs-name">{name}</span>
          <span className="hs-handle">{handleOf(name)}</span>
          <span className="hs-dot">·</span>
          <span className="hs-kind">{kindLabel(it)}</span>
          <span className="hs-dot">·</span>
          <time className="hs-time">{shortAgo(it.at, now)}</time>
        </div>
        <p className="hs-body" data-test="feed-body"><Body it={it} handle={handle} /></p>
        <Media it={it} />
        <Actions it={it} me={me} handle={handle} reload={reload} onOpen={onOpen} />
      </div>
    </article>
  );
}

function Replies({ it, now, me, handle, reload }) {
  const authorName = (it.win || it.loss)?.name;
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, hand] = it.id.split(':');
  const len = [...text].length;
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy || len > 280) return;
    setBusy(true); setErr('');
    try { await api('POST', `/hoof-social/${code}/${hand}/comments`, { text }); setText(''); await reload(); }
    catch (x) { setErr(x.message || 'Could not post that.'); }
    finally { setBusy(false); }
  };
  const del = async (cid) => {
    try { await api('DELETE', `/hoof-social/${code}/${hand}/comments/${cid}`); await reload(); }
    catch (x) { setErr(x.message || 'Could not delete that.'); }
  };
  return (
    <div className="hs-thread" data-test="feed-comments">
      {me && authorName && <p className="hs-replying" data-test="feed-replying">Replying to <span className="hs-replying-to">{handleOf(handle(authorName))}</span></p>}
      {me && (
        <form className="hs-composer" onSubmit={send}>
          <textarea className="hs-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Post your reply" aria-label="Post your reply" rows={1} data-test="feed-comment-input" />
          <span className={`hs-count num ${len > 280 ? 'over' : ''}`} data-test="feed-comment-count">{280 - len}</span>
          <button type="submit" className="btn small primary hs-send" disabled={!text.trim() || busy || len > 280} data-test="feed-comment-send">Reply</button>
        </form>
      )}
      {err && <p className="error small hs-err" role="alert" data-test="feed-comment-error">{err}</p>}
      {it.comments.length === 0 && <p className="hs-none">No replies yet.</p>}
      {it.comments.map((c) => (
        <div className="hs-replyrow" key={c.id} data-test="feed-comment">
          <Avatar p={c.player} size={34} />
          <div className="hs-replybody">
            <div className="hs-byline">
              <span className="hs-name">{handle(c.player.name)}</span>
              <span className="hs-handle">{handleOf(handle(c.player.name))}</span>
              <span className="hs-dot">·</span>
              <time className="hs-time">{shortAgo(c.at, now)}</time>
            </div>
            <div className="hs-replytext">{c.text}</div>
          </div>
          {c.canDelete && <button type="button" className="hs-del" onClick={() => del(c.id)} aria-label="Delete reply" data-test="feed-comment-delete">Delete</button>}
        </div>
      ))}
    </div>
  );
}

export function HoofSocialPage({ path = window.location.pathname }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const touch = useCoarsePointer();
  const { d, err, load } = useFeed();
  const m = path.match(/^\/hoof-social\/([A-Za-z0-9]+)\/(\d+)\/?$/);
  const threadId = m ? `${m[1].toUpperCase()}:${m[2]}` : null;
  useEffect(() => { document.title = "Hoof Social · Buffalo Bill's Academy"; }, []);
  const openThread = (id) => navigate(threadPath(id));
  const errText = err ? (err.status === 404 ? 'Hoof Social is off right now.' : err.status === 401 ? 'Sign in to see Hoof Social.' : (err.message || 'Could not load Hoof Social.')) : '';
  const thread = threadId && d ? d.items.find((i) => i.id === threadId) : null;
  return (
    <div className={`screen hoof-social ${touch ? 'touch' : ''}`} data-test="hoof-social">
      <div className="hs-col">
        <div className="hs-pagehd">
          {threadId
            ? <button type="button" className="hs-back" onClick={() => navigate('/hoof-social')} data-test="feed-thread-back" aria-label="Back to Hoof Social">←</button>
            : null}
          <h1 className="hs-pagetitle">{threadId ? 'Thread' : <>Hoof <span className="script neon-pink">Social</span></>}</h1>
          {!threadId && <span className="pf-sub">Big Hold'em wins and losses · last {d?.windowHours || 24} hours</span>}
          <button type="button" className="linkish pf-back" onClick={() => navigate('/')}>Poker lobby →</button>
        </div>
        {err ? <p className="error" role="alert" data-test="feed-error">{errText}</p>
          : !d ? <p className="muted" role="status">Loading…</p>
            : threadId ? (
              !thread ? <p className="muted pf-empty" data-test="feed-thread-missing">This hoof has left the feed.</p> : (
                <div className="hs-timeline" data-test="feed-thread">
                  <Post it={thread} now={d.now} me={d.me} handle={handle} reload={load} onOpen={openThread} detail />
                  <Replies it={thread} now={d.now} me={d.me} handle={handle} reload={load} />
                </div>
              )
            ) : d.items.length === 0 ? <p className="muted pf-empty" data-test="feed-empty">No pots over {money(d.minPot)} in the last {d.windowHours} hours.</p>
              : <div className="hs-timeline" data-test="feed-list">{d.items.map((it) => <Post key={it.id} it={it} now={d.now} me={d.me} handle={handle} reload={load} onOpen={openThread} />)}</div>}
      </div>
    </div>
  );
}

const HOME_TAB_KEY = 'asyncPoker.home.socialTab';

/**
 * Home page module below Up Now: one small bordered box with two tabs, Hoof Social (default) and Leaderboard.
 * Both tabs use the same fixed height and their own inner scroll. The last tab is remembered on this device.
 */
export function HoofSocialModule({ leaderboard = null }) {
  const { safe: family } = useModes();
  const handle = (n) => (family ? familyHandle(n) : n);
  const { d, err, load } = useFeed(30000);
  const uid = useId();
  const [slot, setSlot] = useState(null);
  const [tab, setTab] = useState(() => {
    try { return window.localStorage.getItem(HOME_TAB_KEY) === 'leaderboard' ? 'leaderboard' : 'hoof'; }
    catch { return 'hoof'; }
  });
  const items = d ? d.items : [];
  const openThread = (id) => navigate(threadPath(id));
  const current = leaderboard && tab === 'leaderboard' ? 'leaderboard' : 'hoof';
  const choose = (next) => {
    setTab(next);
    try { window.localStorage.setItem(HOME_TAB_KEY, next); } catch { /* private browsing */ }
  };
  const onKey = (e) => {
    if (!leaderboard || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 'hoof' : e.key === 'End' ? 'leaderboard' : current === 'hoof' ? 'leaderboard' : 'hoof';
    choose(next);
    document.getElementById(uid + '-' + next + '-tab')?.focus();
  };
  const tabButton = (key, label) => (
    <button type="button" role="tab" id={uid + '-' + key + '-tab'} aria-controls={uid + '-panel'} aria-selected={current === key} tabIndex={current === key ? 0 : -1}
      className={'hs-tab ' + (current === key ? 'on' : '')} onClick={() => choose(key)} data-test={'home-tab-' + key}>{label}</button>
  );
  return (
    <section className="hs-embed" data-test="hoof-social-module" aria-label="Hoof Social and Leaderboard">
      <div className="hs-embed-hd">
        <div className="hs-tabs" role="tablist" aria-label="Home activity" onKeyDown={onKey}>
          {tabButton('hoof', 'Hoof Social')}
          {leaderboard && tabButton('leaderboard', 'Leaderboard')}
        </div>
        {current === 'hoof'
          ? <button type="button" className="hs-embed-all" onClick={() => navigate('/hoof-social')} data-test="hoof-social-see-all">See all →</button>
          : <div className="hs-embed-slot" ref={setSlot} />}
      </div>
      <div key={current} id={uid + '-panel'} className={'hs-embed-scroll ' + (current === 'leaderboard' ? 'hs-lb-scroll' : '')}
        data-test={current === 'hoof' ? 'hoof-social-module-scroll' : 'home-leaderboard-scroll'} tabIndex={0} role="tabpanel" aria-labelledby={uid + '-' + current + '-tab'}>
        {current === 'leaderboard'
          ? React.cloneElement(leaderboard, { controls: slot })
          : err ? <p className="hs-embed-empty" role="status">{err.message || 'Could not load Hoof Social.'}</p>
            : !d ? <p className="hs-embed-empty">Loading…</p>
              : items.length === 0 ? <p className="hs-embed-empty">No pots over {money(d.minPot)} in the last {d.windowHours} hours.</p>
                : items.map((it) => <CompactPost key={it.id} it={it} now={d.now} me={d.me} handle={handle} reload={load} onOpen={openThread} />)}
      </div>
    </section>
  );
}
