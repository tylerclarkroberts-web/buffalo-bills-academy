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
let pendingPlay = false;
let resumeAfterMine = false;
let open = false;
let armed = false;
let lastSave = 0;

const store = () => { try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => {} }; } };

function init() {
  if (prefs) return;
  prefs = loadPrefs(store());
  wantOn = prefs.on;
  blocked = prefs.on;
  open = prefs.open;
}

export function state() {
  init();
  const t = TRACKS[prefs.track];
  return {
    playing, wantOn, blocked, inMine, error, open, vol: prefs.vol, track: prefs.track, title: t.title,
    time: audio ? audio.currentTime : prefs.pos, duration: audio && Number.isFinite(audio.duration) ? audio.duration : t.duration,
    count: TRACKS.length,
  };
}
function emit() { const s = state(); listeners.forEach((f) => f(s)); }
export function subscribe(fn) { init(); listeners.add(fn); fn(state()); return () => listeners.delete(fn); }

function persist(extra = {}) {
  init();
  prefs = { ...prefs, on: wantOn, open, pos: audio ? audio.currentTime : prefs.pos, ...extra };
  savePrefs(store(), prefs);
}

function el() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'none';
  audio.volume = prefs.vol;
  audio.src = TRACKS[prefs.track].src;
  if (prefs.pos > 0) { const p = prefs.pos; audio.addEventListener('loadedmetadata', () => { try { audio.currentTime = p; } catch { /* */ } }, { once: true }); }
  audio.addEventListener('ended', () => { if (inMine) return; step(1, { auto: true }); });
  audio.addEventListener('play', () => { if (inMine) { audio.pause(); return; } playing = true; blocked = false; error = ''; setFmPlaying(true); mediaState(); emit(); });
  audio.addEventListener('pause', () => { playing = false; setFmPlaying(false); mediaState(); persist(); emit(); });
  audio.addEventListener('error', () => { error = 'This track did not load.'; playing = false; setFmPlaying(false); emit(); });
  audio.addEventListener('timeupdate', () => {
    const now = Date.now();
    if (now - lastSave > 4000) { lastSave = now; persist(); }
    position();
    emit();
  });
  audio.addEventListener('loadedmetadata', () => { position(); emit(); });
  window.addEventListener('pagehide', () => persist());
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
  if (inMine) return;
  const a = el();
  // Mark the intent immediately so entering a mine before playback starts still remembers it.
  pendingPlay = true;
  wantOn = true;
  try {
    await a.play();
    if (inMine) { a.pause(); return; }
    pendingPlay = false;
    blocked = false;
  } catch (e) {
    if (inMine) return;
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
  if (inMine) return;
  const i = dir > 0 ? nextIndex(prefs.track) : prevIndex(prefs.track);
  const wasPlaying = playing || auto || wantOn;
  load(i, 0);
  persist({ pos: 0 });
  if (wasPlaying) start(); else emit();
}

export const fm = {
  play() { init(); arm(); return start(); },
  pause() { init(); if (inMine) resumeAfterMine = false; pendingPlay = false; wantOn = false; blocked = false; if (audio) audio.pause(); persist(); emit(); },
  toggle() { init(); if (playing) fm.pause(); else fm.play(); },
  next() { init(); arm(); step(1); },
  prev() {
    init(); arm();
    if (inMine) return;
    if (audio && audio.currentTime > 4) { audio.currentTime = 0; persist({ pos: 0 }); emit(); return; }
    step(-1);
  },
  setVolume(v) {
    init();
    prefs.vol = Math.min(1, Math.max(0, Number(v) || 0));
    if (audio) audio.volume = prefs.vol;
    persist(); emit();
  },
  setOpen(v) { init(); open = !!v; persist(); emit(); },
  /** Lobby entry: open the player and start the station (called from a tap). */
  openAndPlay() { init(); open = true; arm(); return start(); },
  /** The mines have their own sound. Suspend the station without losing the listener's track or position. */
  setInMine(on) {
    init();
    on = !!on;
    if (on === inMine) return;
    inMine = on;
    if (on) {
      resumeAfterMine = wantOn && (blocked || (!!audio && (playing || pendingPlay || !audio.paused)));
      if (audio) {
        audio.pause();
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
  if (armed || typeof window === 'undefined') return;
  armed = true;
  init();
  mediaSession();
  if (!wantOn) return;
  const resume = (e) => {
    if (!wantOn || playing) return;
    // Taps on the player itself are handled by its own buttons.
    if (e.target && e.target.closest && e.target.closest('[data-fm-player]')) return;
    start();
  };
  window.addEventListener('pointerdown', resume, { capture: true, passive: true });
  window.addEventListener('keydown', resume, { capture: true });
  window.addEventListener('touchend', resume, { capture: true, passive: true });
}

function mediaSession() {
  const ms = navigator.mediaSession;
  if (!ms) return;
  const on = (name, fn) => { try { ms.setActionHandler(name, fn); } catch { /* unsupported action */ } };
  on('play', () => fm.play());
  on('pause', () => { if (!inMine) fm.pause(); });
  on('nexttrack', () => fm.next());
  on('previoustrack', () => fm.prev());
  on('seekto', (d) => { if (!inMine && audio && d && Number.isFinite(d.seekTime)) { audio.currentTime = d.seekTime; position(); } });
  on('stop', () => { if (!inMine) fm.pause(); });
  metadata();
}
function metadata() {
  const ms = navigator.mediaSession;
  if (!ms || typeof window.MediaMetadata !== 'function' || !prefs) return;
  try { ms.metadata = new window.MediaMetadata({ title: TRACKS[prefs.track].title, artist: STATION, album: STATION }); } catch { /* */ }
}
function mediaState() {
  try { if (navigator.mediaSession) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'; } catch { /* */ }
}
function position() {
  try {
    if (navigator.mediaSession?.setPositionState && audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate || 1 });
    }
  } catch { /* */ }
}

export function bootFm() { arm(); }
