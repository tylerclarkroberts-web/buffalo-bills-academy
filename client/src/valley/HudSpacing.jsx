import React, { useLayoutEffect, useRef } from 'react';

const GAP = 8;
const UPPER = '.ev-threat-line, .ev-legendary-banner, .ev-status, .ev-target, .ev-burn-banner, .ev-guide';
const LOWER = '.ev-toast, .s13-stealth-hud';
const HUD = UPPER + ', ' + LOWER + ', .ev-compass, nav, .ev-stick, .ev-run, .ev-actions, .ev-hint';

// Stack HUD cards according to their actual size as status, targets and alerts change.
export default function HudSpacing() {
  const anchor = useRef(null);
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (!root) return undefined;
    const coarse = window.matchMedia('(pointer: coarse)');
    const changed = new Map();
    let frame = 0;

    const all = (selector) =>
      [...root.children].filter((el) => {
        if (!el.matches(selector)) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      });
    const one = (selector) => all(selector)[0];
    const rect = (el) => el.getBoundingClientRect();

    function save(el, prop) {
      if (!changed.has(el)) changed.set(el, {});
      const saved = changed.get(el);
      if (!(prop in saved)) saved[prop] = el.style[prop];
    }
    function down(el, floor) {
      if (!el) return;
      const r = rect(el);
      if (r.top >= floor - 0.5) return;
      const top = parseFloat(getComputedStyle(el).top) || 0;
      save(el, 'top');
      el.style.top = Math.ceil(top + floor - r.top) + 'px';
    }
    function up(el, ceiling) {
      if (!el) return;
      const r = rect(el);
      if (r.bottom <= ceiling + 0.5) return;
      const bottom = parseFloat(getComputedStyle(el).bottom) || 0;
      save(el, 'bottom');
      el.style.bottom = Math.ceil(bottom + r.bottom - ceiling) + 'px';
    }
    function bottomOf(elements) {
      return Math.max(0, ...elements.map((el) => rect(el).bottom));
    }
    function horizontal(a, b) {
      const x = rect(a), y = rect(b);
      return x.left < y.right && y.left < x.right;
    }
    function avoidDown(el, obstacles) {
      if (!el) return;
      for (let i = 0; i < obstacles.length; i++) {
        const hits = obstacles.filter(
          (o) => o !== el && horizontal(el, o) && rect(el).top < rect(o).bottom + GAP && rect(o).top < rect(el).bottom
        );
        const actual = hits;
        if (!actual.length) break;
        down(el, bottomOf(actual) + GAP);
      }
    }
    function avoidUp(el, obstacles) {
      if (!el) return;
      for (let i = 0; i < obstacles.length; i++) {
        const hits = obstacles.filter(
          (o) =>
            o !== el &&
            horizontal(el, o) &&
            rect(el).bottom + GAP > rect(o).top &&
            rect(o).bottom > rect(el).top
        );
        if (!hits.length) break;
        up(el, Math.min(...hits.map((o) => rect(o).top)) - GAP);
      }
    }

    function restore() {
      for (const [el, saved] of changed) {
        for (const [prop, value] of Object.entries(saved)) el.style[prop] = value;
      }
      changed.clear();
    }

    // Keep the touch threat line at the top, between the existing corner controls.
    function placeThreat(el, header) {
      if (!el) return;
      const base = rect(root);
      save(el, 'top');
      for (const prop of ['left', 'right', 'transform', 'maxWidth']) save(el, prop);

      const initialTop = parseFloat(getComputedStyle(el).top) || 0;
      const initial = rect(el).top;
      el.style.left = base.width / 2 + 'px';
      el.style.right = 'auto';
      el.style.transform = 'none';
      el.style.maxWidth = 'none';
      el.dataset.placed = 'true';
      delete el.dataset.wrap;

      const natural = rect(el).width;
      const height = rect(el).height;
      const gap = 8;
      const obstacles = header.map(rect);
      const candidates = [initial, ...obstacles.map((o) => o.bottom + 4).filter((y) => y > initial)].sort((a, b) => a - b);
      const center = base.left + base.width / 2;

      function intervals(y, h) {
        let spans = [[base.left + gap, base.right - gap]];
        for (const o of obstacles) {
          if (o.bottom + 2 <= y || o.top >= y + h + 2) continue;
          const next = [];
          for (const [l, r] of spans) {
            if (o.right + gap <= l || o.left - gap >= r) next.push([l, r]);
            else {
              if (o.left - gap > l) next.push([l, o.left - gap]);
              if (o.right + gap < r) next.push([o.right + gap, r]);
            }
          }
          spans = next;
        }
        return spans;
      }

      let chosen = null;
      for (const y of candidates) {
        const fits = intervals(y, height).filter(([l, r]) => r - l >= natural - 0.5);
        if (!fits.length) continue;
        fits.sort((a, b) => {
          const ax = Math.max(a[0], Math.min(center - natural / 2, a[1] - natural));
          const bx = Math.max(b[0], Math.min(center - natural / 2, b[1] - natural));
          return Math.abs(ax + natural / 2 - center) - Math.abs(bx + natural / 2 - center);
        });
        const [l, r] = fits[0];
        chosen = { y, x: Math.max(l, Math.min(center - natural / 2, r - natural)) };
        break;
      }

      if (!chosen) {
        const y = Math.max(initial, bottomOf(header) ? bottomOf(header) + 4 : initial);
        el.style.maxWidth = Math.max(0, base.width - gap * 2) + 'px';
        el.dataset.wrap = 'true';
        const w = rect(el).width;
        chosen = { y, x: center - w / 2 };
      }
      el.style.top = Math.ceil(initialTop + chosen.y - initial) + 'px';
      el.style.left = Math.ceil(chosen.x - base.left) + 'px';
    }

    function layout() {
      frame = 0;
      restore();
      const burn = one('.ev-burn-banner');
      const legendary = one('.ev-legendary-banner');
      const status = one('.ev-status');
      const targets = all('.ev-target');
      const guide = one('.ev-guide');
      const toast = one('.ev-toast');
      const header = all('.ev-compass, nav');

      if (coarse.matches) {
        const compact = one('.ev-threat-line');
        const anyLegendary = [...root.children].find((el) => el.matches('.ev-legendary-banner'));
        if (anyLegendary) {
          // Preserve the existing position of the health bars beside the map.
          root.setAttribute('data-hud-legacy', '');
          const originalTop = anyLegendary.style.top;
          down(anyLegendary, bottomOf(header) + GAP);
          const previousFloor = rect(anyLegendary).bottom + GAP;
          anyLegendary.style.top = originalTop;
          root.removeAttribute('data-hud-legacy');
          down(status, previousFloor);
        }
        placeThreat(compact || legendary, header);
        const threat = compact || legendary;
        if (threat) {
          // A wrapped line on a narrow touch screen can reach the health bars.
          if (status && horizontal(threat, status)) {
            const t = rect(threat), st = rect(status);
            if (t.bottom + 4 > st.top && st.bottom > t.top && t.top <= st.top) {
              down(status, t.bottom + 6);
            }
          }
          for (const target of targets) {
            avoidDown(target, status ? [threat, status] : [threat]);
          }
        }
        if (burn) {
          // Use the space freed by the duplicate nurse marker.
          const floor = bottomOf([...header, ...all('.ev-threat-line, .ev-legendary-banner, .ev-status, .ev-target')]) + GAP;
          const r = rect(burn);
          const top = parseFloat(getComputedStyle(burn).top) || 0;
          save(burn, 'top');
          burn.style.top = Math.ceil(top + floor - r.top) + 'px';
        }
        if (guide && (burn || anyLegendary || status?.querySelector('.ev-bug-drill'))) {
          avoidDown(guide, [...header, ...all('.ev-threat-line, .ev-legendary-banner, .ev-status, .ev-target, .ev-burn-banner')]);
        }
        const stealth = one('.s13-stealth-hud');
        const run = one('.ev-run');
        if (stealth && run) avoidUp(stealth, [run]);
        avoidUp(toast, all('.ev-stick, .ev-run, .ev-actions, .s13-stealth-hud, .ev-hint'));
      } else {
        for (const el of root.children) {
          if (el.dataset && el.dataset.placed) {
            delete el.dataset.placed;
            delete el.dataset.wrap;
          }
        }
        if (legendary) {
          for (const target of targets) avoidDown(target, [legendary]);
        }
        if (burn) {
          avoidDown(burn, [...header, ...all('.ev-legendary-banner, .ev-target, .ev-status')]);
          if (guide) avoidDown(guide, [...header, burn]);
        }
      }
      if (!coarse.matches) {
        const stealth = one('.s13-stealth-hud');
        if (stealth && status) avoidUp(stealth, [status]);
        avoidUp(toast, all('.ev-status, .ev-stick, .ev-actions, .s13-stealth-hud, .ev-hint'));
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(layout);
    }

    const resize = new ResizeObserver(schedule);
    const observed = new Set();
    function observe() {
      const next = new Set(
        [...root.children].filter((el) =>
          el.matches(HUD)
        )
      );
      for (const el of observed) {
        if (!next.has(el)) {
          resize.unobserve(el);
          observed.delete(el);
        }
      }
      for (const el of next) {
        if (!observed.has(el)) {
          resize.observe(el);
          observed.add(el);
        }
      }
    }
    const mutation = new MutationObserver((records) => {
      const relevant = records.some((record) => {
        const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (!node || node.tagName === 'CANVAS') return false;
        if (node === root) return true;
        let child = node;
        while (child.parentElement && child.parentElement !== root) child = child.parentElement;
        return child.matches(HUD);
      });
      if (!relevant) return;
      observe();
      schedule();
    });
    mutation.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class'],
    });
    observe();
    layout();
    window.addEventListener('resize', schedule);
    coarse.addEventListener('change', schedule);
    return () => {
      mutation.disconnect();
      resize.disconnect();
      window.removeEventListener('resize', schedule);
      coarse.removeEventListener('change', schedule);
      if (frame) cancelAnimationFrame(frame);
      restore();
    };
  }, []);
  return <span ref={anchor} hidden />;
}
