// Bunkmeister FM playlist. The recordings are a private overlay (client/public/bunkmeister-fm/, never committed);
// none of them carried a title or artist tag, so the names come from their lyrics.
export const STATION = 'Bunkmeister FM';
export const BASE = '/bunkmeister-fm/';
export const TRACKS = [
  { file: '01-columbus-day.m4a', title: 'Columbus Day', duration: 236 },
  { file: '02-cranking-our-hogs.m4a', title: 'Cranking Our Hogs', duration: 240 },
  { file: '03-cranking-our-hogs-orcs.m4a', title: "Cranking Our Hogs (Let's Pork Some Orcs)", duration: 240 },
  { file: '04-stay-away-from-the-island.m4a', title: "Geoffrey Epstein, What's Your Problem?", duration: 76.3 },
  { file: '05-keetchs-kingdom.m4a', title: "Let Keetch's Kingdom Burn", duration: 239 },
  { file: '06-tooting-on-the-weenie.m4a', title: 'Tooting on the Weenie', duration: 120 },
  { file: '07-punch-my-penis-please.m4a', title: 'Punch My Penis Please', duration: 159.9 },
  { file: '08-a-punch-in-the-penis.m4a', title: 'A Punch in the Penis', duration: 240 },
].map((t) => ({ ...t, src: BASE + t.file }));

export const clampIndex = (i, n = TRACKS.length) => (Number.isInteger(i) && i >= 0 && i < n ? i : 0);
/** Next track; after the last one it wraps back to the first, so the station loops forever. */
export const nextIndex = (i, n = TRACKS.length) => (clampIndex(i, n) + 1) % n;
export const prevIndex = (i, n = TRACKS.length) => (clampIndex(i, n) - 1 + n) % n;

export const KEY = 'bba.bunkmeister';
export const DEFAULTS = { on: false, vol: 0.7, track: 0, pos: 0, open: false };

export function normalizePrefs(p) {
  p = p && typeof p === 'object' ? p : {};
  const vol = typeof p.vol === 'number' && Number.isFinite(p.vol) ? Math.min(1, Math.max(0, p.vol)) : DEFAULTS.vol;
  const track = clampIndex(p.track);
  const pos = typeof p.pos === 'number' && Number.isFinite(p.pos) && p.pos > 0 && p.pos < TRACKS[track].duration - 1 ? p.pos : 0;
  return { on: p.on === true, vol, track, pos, open: p.open === true };
}

export function loadPrefs(storage) {
  try { return normalizePrefs(JSON.parse(storage.getItem(KEY) || 'null')); } catch { return { ...DEFAULTS }; }
}
export function savePrefs(storage, prefs) {
  try { storage.setItem(KEY, JSON.stringify(normalizePrefs(prefs))); } catch { /* private mode */ }
}

export function fmtTime(s) {
  s = Math.max(0, Math.floor(Number(s) || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
