import React, { useLayoutEffect, useRef } from 'react';

const GAP = 8;
const UPPER = '.ev-legendary-banner, .ev-status, .ev-target, .ev-burn-banner, .ev-guide';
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
        if (legendary) {
          down(legendary, bottomOf(header) + GAP);
          const floor = rect(legendary).bottom + GAP;
          down(status, floor);
          for (const target of targets) down(target, floor);
        }
        if (burn) {
          // Use the space freed by the duplicate nurse marker.
          const floor = bottomOf([...header, ...all('.ev-legendary-banner, .ev-status, .ev-target')]) + GAP;
          const r = rect(burn);
          const top = parseFloat(getComputedStyle(burn).top) || 0;
          save(burn, 'top');
          burn.style.top = Math.ceil(top + floor - r.top) + 'px';
        }
        if (guide && (burn || legendary)) {
          avoidDown(guide, [...header, ...all('.ev-legendary-banner, .ev-status, .ev-target, .ev-burn-banner')]);
        }
        const stealth = one('.s13-stealth-hud');
        const run = one('.ev-run');
        if (stealth && run) avoidUp(stealth, [run]);
        avoidUp(toast, all('.ev-stick, .ev-run, .ev-actions, .s13-stealth-hud, .ev-hint'));
      } else {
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
