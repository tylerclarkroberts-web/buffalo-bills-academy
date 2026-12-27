import React, { useEffect, useRef } from 'react';

/** A clue as pixels only. The server sends a picture, this paints it: nothing to read out of the page's text. */
export default function CanvasArt({ src, label, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const c = ref.current;
      if (!c) return;
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
    };
    img.src = src;
    return () => { img.onload = null; };
  }, [src]);
  return <canvas ref={ref} className={`sec-art ${className}`} role="img" aria-label={label} />;
}
