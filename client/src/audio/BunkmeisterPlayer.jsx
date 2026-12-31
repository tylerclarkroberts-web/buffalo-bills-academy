// Bunkmeister FM: the site-wide radio player. Mounted once at the app root, so it stays put while the
// pages underneath change. Collapsed it is a small pill; tap it to open the controls.
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSession, currentSession } from '../api.js';
import { fmAvailable, takeFmUnlockToast } from './fmAccess.js';
import { fm, state, subscribe, bootFm } from './fmEngine.js';
import { TRACKS, STATION, fmtTime } from './fmPlaylist.js';
import './bunkmeister.css';

function useFmAvailable() {
  const { me, loading } = useSession();
  return !loading && fmAvailable(me);
}

export function useFm() { return useSyncExternalStore(subscribe, state, state); }

/** Isolates Bunkmeister FM so an audio/UI error can never unmount or blank out the app. */
class FmErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { try { console.error('[Bunkmeister FM]', err); } catch { /* */ } }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Lobby / games-list entry: opens the player and starts the station. */
export function BunkmeisterEntry(props) {
  return <FmErrorBoundary><BunkmeisterEntryGate {...props} /></FmErrorBoundary>;
}

function BunkmeisterEntryGate(props) {
  return useFmAvailable() ? <BunkmeisterEntryInner {...props} /> : null;
}

function BunkmeisterEntryInner({ variant = 'card' }) {
  const s = useFm();
  const go = () => { if (s.open && s.playing) fm.setOpen(true); else fm.openAndPlay(); };
  if (variant === 'promo') {
    return (
      <div className="slots-promo bx-promo bmfm-promo" data-test="bunkmeister-entry">
        <RadioArt />
        <div className="sp-txt">
          <b className="western">{STATION}</b>
          <span className="small sp-desc">All eight songs, on repeat, while you play.</span>
          <button type="button" className="btn small sp-go" onClick={go} data-test="bunkmeister-go">{s.playing ? 'Open the radio' : 'Tune in'} <span className="arrow">→</span></button>
        </div>
      </div>
    );
  }
  return (
    <section className="panel lb-card lb-slots bmfm-card" data-test="bunkmeister-card">
      <div className="panel-head"><span className="western">{STATION}</span><span className="ph-sub">Radio · {TRACKS.length} songs</span></div>
      <div className="panel-body">
        <div className="slots-promo bx-promo bare bmfm-promo" data-test="bunkmeister-entry">
          <RadioArt />
          <div className="sp-txt">
            <span className="small sp-desc">{s.playing ? 'On air: ' + s.title : 'All eight songs, on repeat, while you play.'}</span>
            <button type="button" className="btn small sp-go" onClick={go} data-test="bunkmeister-go">{s.playing ? 'Open the radio' : 'Tune in'} <span className="arrow">→</span></button>
          </div>
        </div>
      </div>
    </section>
  );
}

function RadioArt() {
  return (
    <svg viewBox="0 0 48 48" className="sp-art bmfm-art" aria-hidden="true">
      <rect x="4" y="14" width="40" height="27" rx="4" fill="#1d1712" stroke="#c79a46" strokeWidth="1.5" />
      <path d="M12 14 34 5" stroke="#c79a46" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="16" cy="27.5" r="7.5" fill="#efe4c8" /><circle cx="16" cy="27.5" r="2" fill="#1d1712" />
      <path d="M28 22h12M28 27.5h12M28 33h8" stroke="#c79a46" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const Icon = ({ k }) => {
  const p = {
    play: <path d="M7 4.5v15l12-7.5z" />,
    pause: <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" />,
    next: <path d="M5 5v14l9-7zM15.5 5h2.5v14h-2.5z" />,
    prev: <path d="M19 5v14l-9-7zM6 5h2.5v14H6z" />,
    close: <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />,
  }[k];
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">{p}</svg>;
};

function useCoarse() {
  const [coarse, setCoarse] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (!mq) return undefined;
    const on = () => setCoarse(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return coarse;
}

/** Mobile-only header pill (pointer: coarse). Sits in the app header row beside the balance pill. */
function BunkmeisterHeaderPillInner() {
  const coarse = useCoarse();
  const s = useFm();
  useEffect(() => { bootFm(); }, []);
  if (!coarse || s.inMine) return null;
  return (
    <button
      type="button"
      className={'bmfm-hdr-pill' + (s.playing ? ' playing' : '') + (s.open ? ' open' : '')}
      onClick={() => fm.setOpen(!s.open)}
      aria-expanded={s.open}
      aria-label={STATION + (s.playing ? ', playing ' + s.title : '')}
      data-test="bunkmeister-pill"
      data-playing={s.playing ? '1' : '0'}
    >
      <Bars on={s.playing} />
      <span>FM</span>
    </button>
  );
}

function BunkmeisterHeaderPillGate() {
  return useFmAvailable() ? <BunkmeisterHeaderPillInner /> : null;
}

export function BunkmeisterHeaderPill() {
  return <FmErrorBoundary><BunkmeisterHeaderPillGate /></FmErrorBoundary>;
}

function Bars({ on }) {
  return <span className={'bmfm-bars' + (on ? ' on' : '')} aria-hidden="true"><i /><i /><i /></span>;
}

/**
 * Where the pill can sit, best first. Each spot is a corner anchor; the pill is a small round button,
 * so it fits the gaps beside headers and banners. Touch screens ((pointer: coarse) only, never width)
 * get their own order because their headers and bottom controls are laid out differently.
 */
const SPOTS_FINE = [
  { id: 'tl', x: 'left', y: 'top', dx: 8, dy: 46 },     // left margin of the tournament / banner rows
  { id: 'tr', x: 'right', y: 'top', dx: 8, dy: 56 },    // mines: right margin under the top strip
  { id: 'tr2', x: 'right', y: 'top', dx: 8, dy: 92 },
  { id: 'bl', x: 'left', y: 'bottom', dx: 8, dy: 30 },
  { id: 'br', x: 'right', y: 'bottom', dx: 8, dy: 30 },
  { id: 'tl2', x: 'left', y: 'top', dx: 8, dy: 96 },
  { id: 'ml', x: 'left', y: 'middle', dx: 6, dy: 0 },
  { id: 'mr', x: 'right', y: 'middle', dx: 6, dy: 0 },
];
const SPOTS_COARSE = [
  { id: 'tr', x: 'right', y: 'top', dx: 6, dy: 86 },    // right margin under the phone header, beside a banner
  { id: 'tl', x: 'left', y: 'top', dx: 6, dy: 46 },
  { id: 'tr0', x: 'right', y: 'top', dx: 6, dy: 4 },
  { id: 'tr2', x: 'right', y: 'top', dx: 6, dy: 104 },
  { id: 'tl2', x: 'left', y: 'top', dx: 6, dy: 96 },
  { id: 'mr', x: 'right', y: 'middle', dx: 6, dy: 0 },
  { id: 'ml', x: 'left', y: 'middle', dx: 6, dy: 0 },
  { id: 'br', x: 'right', y: 'bottom', dx: 6, dy: 80 },
  { id: 'bl', x: 'left', y: 'bottom', dx: 6, dy: 80 },
];

const INTERACTIVE = 'a,button,input,select,textarea,summary,canvas,video,[role="button"],[role="link"],[role="tab"],[role="slider"],[role="dialog"],[tabindex]:not([tabindex="-1"]),[class*="joystick"],[class*="joy-"],.ev-actions';

function rectFor(spot, w, h) {
  const W = window.innerWidth, H = window.innerHeight;
  const left = spot.x === 'left' ? spot.dx : spot.x === 'right' ? W - spot.dx - w : Math.round((W - w) / 2);
  const top = spot.y === 'top' ? spot.dy : spot.y === 'bottom' ? H - spot.dy - h : Math.round((H - h) / 2) + spot.dy;
  return { left, top, right: left + w, bottom: top + h };
}

const hits = (a, b, pad = 2) => a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;

/** Extra gaps along the two side edges, used only when none of the preferred spots is free. */
function candidates(coarse) {
  const list = [...(coarse ? SPOTS_COARSE : SPOTS_FINE)];
  const H = window.innerHeight;
  for (let y = 8; y < H * 0.65; y += 24) {
    for (const x of ['right', 'left']) list.push({ id: 'edge-' + x + '-' + y, x, y: 'top', dx: 6, dy: y });
  }
  return list;
}

/** Things the pill must not cover: controls, readable text, pictures, and anything floating over the page. */
function blockers(root, areas) {
  const out = [];
  const vw = window.innerWidth, vh = window.innerHeight;
  // All candidate spots sit in a strip along one side or the other, so two strips rule out most elements quickly.
  const strips = ['left', 'right'].map((side) => {
    const w = Math.max(...areas.map((a) => a.right - a.left)) + 8;
    return side === 'left' ? { left: 0, right: w + 8, top: 0, bottom: vh } : { left: vw - w - 8, right: vw, top: 0, bottom: vh };
  });
  const near = (r) => {
    if (!(r.width > 1 && r.height > 1)) return false;
    let inStrip = false;
    for (const st of strips) if (hits(st, r)) { inStrip = true; break; }
    if (!inStrip) return false;
    for (const a of areas) if (hits(a, r)) return true;
    return false;
  };
  const shown = (el) => {
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) !== 0 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  };
  for (const el of document.body.querySelectorAll('*')) {
    if (root.contains(el)) continue;
    const r = el.getBoundingClientRect();
    // Text can overflow its own box a little; use the element box to skip most of the page cheaply.
    
    
    if (near(r)) {
      if (el.matches(INTERACTIVE)) {
        // The game world itself is a canvas behind the HUD; a small radio button may sit over scenery.
        const world = (el.tagName === 'CANVAS' || el.tagName === 'VIDEO') && r.width > vw * 0.5 && r.height > vh * 0.5;
        if (!world && shown(el)) {
          // A control stretched across the page (a banner's dismiss strip) only counts where its label is drawn.
          if (r.width > vw * 0.4 && el.childNodes.length && [...el.childNodes].every((n) => n.nodeType === 3)) {
            const rg = document.createRange(); rg.selectNodeContents(el); const g = rg.getBoundingClientRect();
            out.push({ left: g.left - 8, right: g.right + 8, top: r.top, bottom: r.bottom });
          } else out.push(r);
        }
      } else if ((el.tagName === 'IMG' || el.tagName.toLowerCase() === 'svg') && r.width >= 12 && r.height >= 12 && r.width < vw * 0.9 && shown(el)) {
        out.push(r);
      }
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' && r.width >= 4 && r.height >= 4 && r.width <= vw * 0.9 && r.height <= vh * 0.9 && shown(el)) out.push(r);
    }
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim() || el.matches('script,style,noscript')) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const t of rg.getClientRects()) if (near(t) && shown(el)) out.push(t);
    }
  }
  return out;
}

function useFmSpot(root, open, hidden) {
  const [spot, setSpot] = useState(null);
  const current = useRef(null);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    let timer = 0, last = 0, lastPath = '';
    const place = () => {
      timer = 0; last = Date.now();
      const el = root.current;
      const pill = el && el.querySelector('.bmfm-pill');
      if (!pill) return;
      const path = window.location.pathname + window.location.search;
      const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
      const prev = current.current;
      // Don't move the controls out from under someone while the panel is open on the same page.
      if (prev && openRef.current && path === lastPath && prev.coarse === coarse) return;
      lastPath = path;
      const list = candidates(coarse);
      const w = pill.offsetWidth || 36, h = pill.offsetHeight || 36;
      const areas = list.map((s) => rectFor(s, w, h));
      const blocks = blockers(el, areas);
      const scoreOf = (i) => {
        let n = 0;
        for (const b of blocks) if (hits(areas[i], b)) n++;
        return n;
      };
      // Stay put while the current spot is still free, so the button doesn't jump around.
      let best = null, bestScore = Infinity;
      if (prev && prev.coarse === coarse && prev.path === path) {
        const i = list.findIndex((s) => s.id === prev.id);
        if (i >= 0 && scoreOf(i) === 0) { best = list[i]; bestScore = 0; }
      }
      if (!best) {
        for (let i = 0; i < list.length; i++) {
          const score = scoreOf(i);
          if (score < bestScore) { best = list[i]; bestScore = score; }
          if (score === 0) break;
        }
      }
      const next = { ...best, coarse, path };
      if (!prev || prev.id !== next.id || prev.coarse !== next.coarse || prev.tucked !== next.tucked || prev.path !== path) {
        current.current = next;
        setSpot((old) => (old && old.id === next.id && old.coarse === next.coarse && old.tucked === next.tucked ? old : next));
      }
      el.dataset.spot = next.id;
    };
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(place, Math.max(60, 800 - (Date.now() - last)));
    };
    place();
    const later = [300, 900, 2000, 4000].map((ms) => setTimeout(schedule, ms));
    const own = (m) => root.current && root.current.contains(m.target);
    const mo = new MutationObserver((ms) => { if (ms.some((m) => !own(m))) schedule(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    const mq = window.matchMedia?.('(pointer: coarse)');
    window.addEventListener('resize', schedule);
    window.addEventListener('popstate', schedule);
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    mq?.addEventListener?.('change', schedule);
    const tick = setInterval(() => { if (!document.hidden) schedule(); }, 1500);
    return () => {
      clearTimeout(timer);
      later.forEach(clearTimeout); clearInterval(tick); mo.disconnect();
      window.removeEventListener('resize', schedule); window.removeEventListener('popstate', schedule); window.removeEventListener('scroll', schedule, true);
      mq?.removeEventListener?.('change', schedule);
    };
  }, [root, hidden]);
  return spot;
}

function spotStyle(spot) {
  if (!spot) return { visibility: 'hidden' };
  const st = {};
  if (spot.x === 'left') st.left = spot.dx; else if (spot.x === 'right') st.right = spot.dx; else { st.left = '50%'; st.transform = 'translateX(-50%)'; }
  if (spot.y === 'top') { st.top = spot.dy; st.flexDirection = 'column-reverse'; }
  else if (spot.y === 'bottom') st.bottom = spot.dy;
  else { st.top = '50%'; st.transform = (st.transform ? st.transform + ' ' : '') + 'translateY(-50%)'; }
  if (spot.x === 'right') st.alignItems = 'flex-end';
  return st;
}

function BunkmeisterPlayerInner() {
  const coarse = useCoarse();
  const s = useFm();
  const root = useRef(null);
  useEffect(() => { bootFm(); }, []);
  // Desktop only: tuck the floating pill on each screen. Mobile uses the header pill + bottom sheet.
  const spot = useFmSpot(root, s.open, s.inMine || coarse);
  useEffect(() => {
    if (!s.open) return undefined;
    const off = (e) => { if (root.current && !root.current.contains(e.target) && !(e.target.closest && e.target.closest('[data-test^="bunkmeister-"]'))) fm.setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') fm.setOpen(false); };
    document.addEventListener('pointerdown', off);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', off); window.removeEventListener('keydown', key); };
  }, [s.open]);

  const label = s.playing ? s.title : s.blocked ? 'Tap to resume' : STATION;
  if (s.inMine) return null;
  if (coarse) {
    if (!s.open) return null;
    return (
      <div
        ref={root}
        className="bmfm-sheet-backdrop"
        onClick={(e) => { if (e.target === e.currentTarget) fm.setOpen(false); }}
        data-fm-player
        data-test="bunkmeister-player"
        data-playing={s.playing ? '1' : '0'}
        data-track={s.track}
      >
        <div className="bmfm-sheet" role="dialog" aria-modal="true" aria-label={STATION} data-test="bunkmeister-panel">
          <div className="bmfm-sheet-grip" aria-hidden="true" />
          <div className="bmfm-head">
            <span className="bmfm-station"><Bars on={s.playing} /> {STATION}</span>
            <button type="button" className="bmfm-ico bmfm-sheet-close" onClick={() => fm.setOpen(false)} aria-label="Close the player" data-test="bunkmeister-close"><Icon k="close" /></button>
          </div>
          <div className="bmfm-now" data-test="bunkmeister-title">
            <span className="bmfm-kicker">{s.playing ? 'Now playing' : s.blocked ? 'Tap play to resume' : 'Paused'} · {s.track + 1} of {s.count}</span>
            <b>{s.title}</b>
          </div>
          <div className="bmfm-progress" aria-hidden="true"><span style={{ width: (s.duration ? Math.min(100, (s.time / s.duration) * 100) : 0) + '%' }} /></div>
          <div className="bmfm-times"><span>{fmtTime(s.time)}</span><span>{fmtTime(s.duration)}</span></div>
          <div className="bmfm-controls bmfm-sheet-controls">
            <button type="button" className="bmfm-ico" onClick={() => fm.prev()} aria-label="Previous song" data-test="bunkmeister-prev"><Icon k="prev" /></button>
            <button type="button" className="bmfm-ico bmfm-play" onClick={() => fm.toggle()} aria-label={s.playing ? 'Pause' : 'Play'} data-test="bunkmeister-toggle"><Icon k={s.playing ? 'pause' : 'play'} /></button>
            <button type="button" className="bmfm-ico" onClick={() => fm.next()} aria-label="Next song" data-test="bunkmeister-next"><Icon k="next" /></button>
            <label className="bmfm-vol">
              <span className="sr-only">Volume</span>
              <input type="range" min="0" max="1" step="0.05" value={s.vol} onChange={(e) => fm.setVolume(e.target.value)} aria-label="Volume" data-test="bunkmeister-volume" />
            </label>
          </div>
          {s.error && <p className="bmfm-err" role="status">{s.error}</p>}
          <ol className="bmfm-sheet-list" aria-label="Playlist" data-test="bunkmeister-list">
            {TRACKS.map((t, i) => (
              <li key={t.file}>
                <button
                  type="button"
                  className={'bmfm-track-btn' + (i === s.track ? ' on' : '')}
                  onClick={() => fm.playTrack(i)}
                  data-test={'bunkmeister-track-' + i}
                >
                  <span className="bmfm-track-num">{i + 1}</span>
                  <span className="bmfm-track-name">{t.title}</span>
                  <span className="bmfm-track-dur">{fmtTime(t.duration)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }
  return (
    <div ref={root} className={'bmfm' + (spot && spot.coarse ? ' coarse' : '') + (s.open ? ' open' : '') + (s.playing ? ' playing' : '')} style={spotStyle(spot)} data-fm-player data-test="bunkmeister-player" data-playing={s.playing ? '1' : '0'} data-track={s.track}>
      {s.open && (
        <div className="bmfm-panel" role="dialog" aria-label={STATION} data-test="bunkmeister-panel">
          <div className="bmfm-head">
            <span className="bmfm-station"><Bars on={s.playing} /> {STATION}</span>
            <button type="button" className="bmfm-ico" onClick={() => fm.setOpen(false)} aria-label="Close the player" data-test="bunkmeister-close"><Icon k="close" /></button>
          </div>
          <div className="bmfm-now" data-test="bunkmeister-title">
            <span className="bmfm-kicker">{s.playing ? 'Now playing' : s.blocked ? 'Tap play to resume' : 'Paused'} · {s.track + 1} of {s.count}</span>
            <b>{s.title}</b>
          </div>
          <div className="bmfm-progress" aria-hidden="true"><span style={{ width: (s.duration ? Math.min(100, (s.time / s.duration) * 100) : 0) + '%' }} /></div>
          <div className="bmfm-times"><span>{fmtTime(s.time)}</span><span>{fmtTime(s.duration)}</span></div>
          <div className="bmfm-controls">
            <button type="button" className="bmfm-ico" onClick={() => fm.prev()} aria-label="Previous song" data-test="bunkmeister-prev"><Icon k="prev" /></button>
            <button type="button" className="bmfm-ico bmfm-play" onClick={() => fm.toggle()} aria-label={s.playing ? 'Pause' : 'Play'} data-test="bunkmeister-toggle"><Icon k={s.playing ? 'pause' : 'play'} /></button>
            <button type="button" className="bmfm-ico" onClick={() => fm.next()} aria-label="Next song" data-test="bunkmeister-next"><Icon k="next" /></button>
            <label className="bmfm-vol">
              <span className="sr-only">Volume</span>
              <input type="range" min="0" max="1" step="0.05" value={s.vol} onChange={(e) => fm.setVolume(e.target.value)} aria-label="Volume" data-test="bunkmeister-volume" />
            </label>
          </div>
          {s.error && <p className="bmfm-err" role="status">{s.error}</p>}
          <ol className="bmfm-list" aria-label="Playlist">
            {TRACKS.map((t, i) => (
              <li key={t.file} className={i === s.track ? 'on' : ''}><span>{i + 1}</span>{t.title}</li>
            ))}
          </ol>
        </div>
      )}
      <button type="button" className="bmfm-pill" onClick={() => fm.setOpen(!s.open)} aria-expanded={s.open} aria-label={STATION + (s.playing ? ', playing ' + s.title : '')} data-test="bunkmeister-pill">
        <Bars on={s.playing} />
        <span className="bmfm-pill-txt">{label}</span>
      </button>
    </div>
  );
}

function BunkmeisterPlayerGate() {
  const { me, loading } = useSession();
  const available = !loading && fmAvailable(me);
  const id = me?.id || null;
  const [toastFor, setToastFor] = useState(null);
  useLayoutEffect(() => {
    if (!loading) fm.setAccess(available, { discard: !!id && !available });
  }, [available, loading, id]);
  useEffect(() => {
    if (loading || !id) return;
    if (takeFmUnlockToast(currentSession().me)) setToastFor(id);
  }, [available, loading, id]);
  useEffect(() => {
    if (!toastFor) return undefined;
    const timer = setTimeout(() => setToastFor(null), 3200);
    return () => clearTimeout(timer);
  }, [toastFor]);
  if (!available) return null;
  return (
    <>
      <BunkmeisterPlayerInner />
      {toastFor === id && <div className="toast bmfm-toast" role="status" data-test="bunkmeister-unlocked">Bunkmeister FM unlocked</div>}
    </>
  );
}

export default function BunkmeisterPlayer() {
  return <FmErrorBoundary><BunkmeisterPlayerGate /></FmErrorBoundary>;
}
