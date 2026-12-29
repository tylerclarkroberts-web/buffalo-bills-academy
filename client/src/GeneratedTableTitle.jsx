import React, { useLayoutEffect, useRef } from 'react';

// Only generated public names: keep the existing font and shrink it just enough to show the whole name.
export default function GeneratedTableTitle({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let active = true;
    const fit = () => {
      if (!active) return;
      el.style.removeProperty('font-size');
      el.style.removeProperty('line-height');
      if (!el.clientWidth) return;
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      const lineHeight = style.lineHeight;
      const range = document.createRange();
      range.selectNodeContents(el);
      const textWidth = range.getBoundingClientRect().width;
      const boxWidth = el.getBoundingClientRect().width;
      if (textWidth > boxWidth && size > 0 && boxWidth > 0) {
        const scale = el.offsetWidth ? boxWidth / el.offsetWidth : 1;
        const next = size * Math.max(1, boxWidth - 2 * scale) / textWidth;
        el.style.setProperty('font-size', (Math.floor(next * 10) / 10) + 'px', 'important');
        if (lineHeight !== 'normal') el.style.setProperty('line-height', lineHeight);
      }
    };
    fit();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    observer?.observe(el.parentElement || el);
    document.fonts?.ready.then(fit);
    document.fonts?.addEventListener?.('loadingdone', fit);
    return () => {
      active = false;
      observer?.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', fit);
      el.style.removeProperty('font-size');
      el.style.removeProperty('line-height');
    };
  }, [children]);
  return <h1 ref={ref} className="display">{children}</h1>;
}
