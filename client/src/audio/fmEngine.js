// Bunkmeister FM engine: one <audio> element for the whole app, kept outside React so moving between
// games (which swap whole pages) never restarts or interrupts the station. Plays the playlist in order
// and wraps from the last track back to the first. Browsers only allow sound after a tap, so it never
// starts by itself: a remembered "on" waits for the next tap anywhere.
import { TRACKS, nextIndex, prevIndex, loadPrefs, savePrefs, STATION } from './fmPlaylist.js';
import { setFmPlaying } from './fmBus.js';

const listeners = new Set();
let audio = null;
let prefs = null;
let playing = false; // actually making sound
let wantOn = false; // the player wants to play (remembered "on"), possibly waiting for a tap
let blocked = false; // waiting for a user gesture
let error = '';
let inMine = false;
let allowed = false; // unlocked only after the session confirms a level 2+ player
let restricted = false;
let pendingPlay = false;
let resumeAfterMine = false;
let open = false;
let armed = false;
let lastSave = 0;
let snapshot = null;

const store = () => { try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => {} }; } };

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function buildSnapshot() {
  const t = TRACKS[prefs.track] || TRACKS[0];
  const time = audio ? Math.floor(safeNum(audio.currentTime, prefs.pos)) : Math.floor(safeNum(prefs.pos, 0));
  const duration = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : t.duration;
  const next = {
    playing, wantOn, blocked, inMine, error, open, vol: prefs.vol, track: prefs.track, title: t.title,
    time, duration, count: TRACKS.length,
  };
  if (snapshot && Object.keys(next).every((k) => Object.is(next[k], snapshot[k]))) return snapshot;
  snapshot = next;
  return snapshot;
}

function init() {
  if (prefs) return;
  prefs = loadPrefs(store());
  wantOn = prefs.on;
  blocked = prefs.on;
  open = prefs.open;
  buildSnapshot();
}

/** Always returns a stable cached snapshot reference (safe for React useSyncExternalStore). */
export function state() {
  init();
  return snapshot || buildSnapshot();
}

function emit() {
  init();
  const prev = snapshot;
  const next = buildSnapshot();
  if (next === prev) return;
  for (const f of [...listeners]) {
    try { f(next); } catch { /* isolate listener errors */ }
  }
}

/** Subscribe without synchronous callback (required by React useSyncExternalStore). */
export function subscribe(fn) {
  init();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function persist(extra = {}) {
  init();
  if (!allowed) return;
  const pos = audio ? safeNum(audio.currentTime, prefs.pos) : safeNum(prefs.pos, 0);
  prefs = { ...prefs, on: wantOn, open, pos, ...extra };
  savePrefs(store(), prefs);
}

function el() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'none';
  audio.volume = prefs.vol;
  audio.src = TRACKS[prefs.track].src;
  if (prefs.pos > 0) { const p = prefs.pos; audio.addEventListener('loadedmetadata', () => { try { audio.currentTime = p; } catch { /* */ } }, { once: true }); }
  audio.addEventListener('ended', () => { if (!allowed || inMine) return; step(1, { auto: true }); });
  audio.addEventListener('play', () => { if (!allowed || inMine) { try { audio.pause(); } catch { /* */ } return; } playing = true; blocked = false; error = ''; setFmPlaying(true); mediaState(); emit(); });
  audio.addEventListener('pause', () => { playing = false; setFmPlaying(false); mediaState(); persist(); emit(); });
  audio.addEventListener('error', () => { error = 'This track did not load.'; playing = false; setFmPlaying(false); emit(); });
  audio.addEventListener('timeupdate', () => {
    const now = Date.now();
    if (now - lastSave > 4000) { lastSave = now; persist(); }
    position();
    emit();
  });
  audio.addEventListener('loadedmetadata', () => { position(); emit(); });
  try { window.addEventListener('pagehide', () => persist()); } catch { /* */ }
  return audio;
}

function load(i, pos = 0) {
  const a = el();
  prefs.track = i;
  prefs.pos = pos;
  a.src = TRACKS[i].src;
  if (pos > 0) a.addEventListener('loadedmetadata', () => { try { a.currentTime = pos; } catch { /* */ } }, { once: true });
  metadata();
}

async function start() {
  if (!allowed || inMine) return;
  let a;
  try { a = el(); } catch { error = 'Audio unavailable.'; emit(); return; }
  // Mark the intent immediately so entering a mine before playback starts still remembers it.
  pendingPlay = true;
  wantOn = true;
  try {
    await a.play();
    if (!allowed || inMine) { try { a.pause(); } catch { /* */ } return; }
    pendingPlay = false;
    blocked = false;
  } catch (e) {
    if (!allowed || inMine) return;
    pendingPlay = false;
    // NotAllowedError: needs a tap first. Anything else (missing file) surfaces as an error.
    if (e && e.name === 'NotAllowedError') blocked = true;
    else if (e && e.name !== 'AbortError') error = 'This track did not load.';
  }
  persist();
  emit();
}

function step(dir, { auto = false } = {}) {
  init();
  if (!allowed || inMine) return;
  const i = dir > 0 ? nextIndex(prefs.track) : prevIndex(prefs.track);
  const wasPlaying = playing || auto || wantOn;
  load(i, 0);
  persist({ pos: 0 });
  if (wasPlaying) start(); else emit();
}

export const fm = {
  /** Gate the station on the signed-in player's level. Ignore remembered playback for level 1. */
  setAccess(on, { discard = false } = {}) {
    init();
    on = !!on;
    if (on) {
      if (allowed) return;
      allowed = true;
      if (restricted) {
        const saved = loadPrefs(store());
        wantOn = saved.on;
        blocked = saved.on;
        open = saved.open;
        restricted = false;
      }
      arm();
      emit();
      return;
    }
    if (discard) {
      prefs = { ...prefs, on: false, open: false };
      savePrefs(store(), prefs);
    }
    if (!allowed && restricted) {
      if (discard) { wantOn = false; blocked = false; open = false; emit(); }
      return;
    }
    allowed = false;
    restricted = true;
    pendingPlay = false;
    resumeAfterMine = false;
    wantOn = false;
    blocked = false;
    open = false;
    if (audio) { try { audio.pause(); } catch { /* */ } }
    playing = false;
    setFmPlaying(false);
    mediaState();
    emit();
  },
  play() { init(); if (!allowed) return; arm(); return start(); },
  pause() { init(); if (!allowed) return; if (inMine) resumeAfterMine = false; pendingPlay = false; wantOn = false; blocked = false; if (audio) { try { audio.pause(); } catch { /* */ } } persist(); emit(); },
  toggle() { init(); if (!allowed) return; if (playing) fm.pause(); else fm.play(); },
  next() { init(); if (!allowed) return; arm(); step(1); },
  prev() {
    init(); if (!allowed) return; arm();
    if (inMine) return;
    if (audio && safeNum(audio.currentTime, 0) > 4) { try { audio.currentTime = 0; } catch { /* */ } persist({ pos: 0 }); emit(); return; }
    step(-1);
  },
  playTrack(index) {
    init(); if (!allowed) return; arm();
    if (inMine) return;
    const i = Math.max(0, Math.min(TRACKS.length - 1, Number(index) || 0));
    load(i, 0);
    persist({ pos: 0 });
    return start();
  },
  setVolume(v) {
    init(); if (!allowed) return;
    prefs.vol = Math.min(1, Math.max(0, Number(v) || 0));
    if (audio) { try { audio.volume = prefs.vol; } catch { /* */ } }
    persist(); emit();
  },
  setOpen(v) { init(); if (!allowed) return; open = !!v; persist(); emit(); },
  /** Lobby entry: open the player and start the station (called from a tap). */
  openAndPlay() { init(); if (!allowed) return; open = true; arm(); return start(); },
  /** The mines have their own sound. Suspend the station without losing the listener's track or position. */
  setInMine(on) {
    init();
    on = !!on;
    if (on === inMine) return;
    inMine = on;
    if (on) {
      resumeAfterMine = wantOn && (blocked || (!!audio && (playing || pendingPlay || !audio.paused)));
      if (audio) {
        try { audio.pause(); } catch { /* */ }
        playing = false;
        pendingPlay = false;
        persist();
      }
      setFmPlaying(false);
      mediaState();
      emit();
      return;
    }
    const resume = resumeAfterMine;
    resumeAfterMine = false;
    emit();
    if (resume && wantOn) start();
  },
  /** Test hook. */
  _audio() { return audio; },
};

// A remembered "on" resumes on the first tap or key press anywhere, as browsers require a gesture.
function arm() {
  if (!allowed || armed || typeof window === 'undefined') return;
  armed = true;
  init();
  mediaSession();
  if (!wantOn) return;
  const resume = (e) => {
    if (!allowed || !wantOn || playing) return;
    // Taps on the player itself are handled by its own buttons.
    if (e.target && e.target.closest && e.target.closest('[data-fm-player]')) return;
    start();
  };
  window.addEventListener('pointerdown', resume, { capture: true, passive: true });
  window.addEventListener('keydown', resume, { capture: true });
  window.addEventListener('touchend', resume, { capture: true, passive: true });
}

function mediaSession() {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null;
  if (!ms) return;
  const on = (name, fn) => { try { ms.setActionHandler(name, fn); } catch { /* unsupported action */ } };
  on('play', () => fm.play());
  on('pause', () => { if (!inMine) fm.pause(); });
  on('nexttrack', () => fm.next());
  on('previoustrack', () => fm.prev());
  on('seekto', (d) => { if (!inMine && audio && d && Number.isFinite(d.seekTime)) { try { audio.currentTime = d.seekTime; } catch { /* */ } position(); } });
  on('stop', () => { if (!inMine) fm.pause(); });
  metadata();
}
function metadata() {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null;
  if (!ms || typeof window === 'undefined' || typeof window.MediaMetadata !== 'function' || !prefs) return;
  try { ms.metadata = new window.MediaMetadata({ title: TRACKS[prefs.track].title, artist: STATION, album: STATION }); } catch { /* */ }
}
function mediaState() {
  try { if (typeof navigator !== 'undefined' && navigator.mediaSession) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'; } catch { /* */ }
}
function position() {
  try {
    if (typeof navigator !== 'undefined' && navigator.mediaSession?.setPositionState && audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      const pos = Math.min(safeNum(audio.currentTime, 0), audio.duration);
      navigator.mediaSession.setPositionState({ duration: audio.duration, position: pos, playbackRate: audio.playbackRate || 1 });
    }
  } catch { /* */ }
}

export function bootFm() { arm(); }
