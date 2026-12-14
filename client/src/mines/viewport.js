/**
 * Tell `onChange` whenever `el` may have a new size, however the browser reports it.
 * A phone turned sideways and back fires `resize` before iOS Safari has laid the page out again, so the first read
 * is often the old orientation's size. ResizeObserver catches the layout when it lands; visualViewport and
 * orientationchange cover older WebKit; the short retries after a turn cover whatever is left. Callers must read
 * the element's size themselves and skip work when it has not changed. Returns a function that stops watching.
 */
export function watchViewport(el, onChange) {
  const timers = new Set();
  const fire = () => { try { onChange(); } catch { /* a bad frame must not break the page */ } };
  const settle = () => {
    fire();
    for (const ms of [60, 180, 400, 900]) {
      const t = setTimeout(() => { timers.delete(t); fire(); }, ms);
      timers.add(t);
    }
  };
  const ro = typeof ResizeObserver === 'function' && el ? new ResizeObserver(fire) : null;
  ro?.observe(el);
  window.addEventListener('resize', settle);
  window.addEventListener('orientationchange', settle);
  window.visualViewport?.addEventListener('resize', fire);
  screen.orientation?.addEventListener?.('change', settle);
  return () => {
    ro?.disconnect();
    window.removeEventListener('resize', settle);
    window.removeEventListener('orientationchange', settle);
    window.visualViewport?.removeEventListener('resize', fire);
    screen.orientation?.removeEventListener?.('change', settle);
    for (const t of timers) clearTimeout(t);
    timers.clear();
  };
}

/** The drawing-buffer size for a w×h box at `scale`, in the box's own aspect (never squeezed to fit a minimum). */
export function bufferSize(w, h, scale, minSide = 100) {
  let bw = w * scale, bh = h * scale;
  const k = Math.max(1, minSide / Math.max(1, Math.min(bw, bh)));
  bw *= k; bh *= k;
  return [Math.max(1, Math.round(bw)), Math.max(1, Math.round(bh))];
}
