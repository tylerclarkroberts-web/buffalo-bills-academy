// The counting half of the usage beacon (no DOM, so the tests can drive it with a fake clock).
// A page view is counted when the route changes; time is counted only while the tab is visible and someone
// touched it in the last IDLE_MS. Everything pending goes out in one small batch every SEND_MS.
export const TICK_MS = 5000, IDLE_MS = 90e3, SEND_MS = 30e3, NEW_SESSION_MS = 30 * 60e3;

/** The route key the server also uses: the first path segment ("/t/ABCD" -> "/t"). null for the back office. */
export function routeKey(path) {
  const seg = String(path ?? '').split(/[?#]/)[0].split('/')[1] ?? '';
  const s = seg.toLowerCase();
  if (!/^[a-z0-9-]{0,20}$/.test(s) || s === 'admin' || s === 'api' || s === 'auth') return null;
  return '/' + s;
}

export function createMeter({ now, send, newId }) {
  const t0 = now();
  const st = { route: null, pending: new Map(), lastInput: t0, lastTick: t0, lastSend: t0, lastSeen: t0, sid: newId() };
  const add = (r, v, ms) => { const o = st.pending.get(r) || { v: 0, ms: 0 }; o.v += v; o.ms += ms; st.pending.set(r, o); };
  const ship = (beacon) => {
    if (!st.pending.size) return null;
    const body = { sid: st.sid, items: [...st.pending].map(([r, o]) => ({ r, v: o.v, ms: Math.round(o.ms) })) };
    st.pending.clear();
    send(body, beacon);
    return body;
  };
  // Back after a long break: whatever was pending belongs to the old session, the rest to a new one.
  const touch = (t) => { if (t - st.lastSeen > NEW_SESSION_MS) { ship(false); st.sid = newId(); } st.lastSeen = t; };
  return {
    state: st,
    view(path) {
      const r = routeKey(path);
      if (r === st.route) return;
      st.route = r;
      if (r) { touch(now()); add(r, 1, 0); }
    },
    input() { st.lastInput = now(); },
    /** The tab is back in front: hidden time doesn't count. */
    resume() { st.lastTick = now(); st.lastInput = now(); },
    tick(visible) {
      const t = now(), dt = Math.max(0, Math.min(t - st.lastTick, TICK_MS * 2));
      st.lastTick = t;
      if (visible && st.route && t - st.lastInput < IDLE_MS) { touch(t); add(st.route, 0, dt); }
      if (t - st.lastSend >= SEND_MS) this.flush(false);
    },
    flush(beacon) {
      st.lastSend = now();
      return ship(beacon);
    },
  };
}
