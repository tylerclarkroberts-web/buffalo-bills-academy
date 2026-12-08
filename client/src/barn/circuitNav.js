// Pure URL/query helpers for Barn rooms and Bug Circuit stage navigation.
export const ROOMS = ['stalls', 'ring', 'spar', 'circuit', 'gym', 'dex', 'trade'];
export const TABS = ['card', 'stats', 'gear', 'combat', 'notes'];

/** Read Barn room/tab/circuit selection from a query string (defaults to stalls/card). */
export function readBarnUrl(search = '') {
  const q = new URLSearchParams(search);
  const rawRoom = q.get('room');
  const rawTab = q.get('tab');
  const rawBug = Number(q.get('bug'));
  const room = ROOMS.includes(rawRoom) ? rawRoom : 'stalls';
  const tab = TABS.includes(rawTab) ? rawTab : 'card';
  const bug = Number.isFinite(rawBug) && rawBug > 0 ? rawBug : null;
  const pin = q.get('pin') || null;
  const area = q.get('area') || null;
  const stop = q.get('stop') || null;
  return { room, tab, bug, pin, area, stop };
}

/** Build a clean `/barn` URL for the given room, tab, bug, pin, and circuit area/stop. */
export function barnUrl({ room = 'stalls', tab = 'card', bug = null, pin = null, area = null, stop = null } = {}) {
  const q = new URLSearchParams();
  if (room && room !== 'stalls' && ROOMS.includes(room)) q.set('room', room);
  if (tab && tab !== 'card' && TABS.includes(tab)) q.set('tab', tab);
  if (Number.isFinite(bug) && bug > 0) q.set('bug', String(bug));
  if (pin) q.set('pin', String(pin));
  if (room === 'circuit') {
    if (area) q.set('area', String(area));
    if (stop) q.set('stop', String(stop));
  }
  const s = q.toString();
  return s ? `/barn?${s}` : '/barn';
}
