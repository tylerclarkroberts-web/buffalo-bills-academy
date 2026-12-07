import { useEffect, useState } from 'react';
import ads from './ads.json';

export const AD_ROTATE_MS = 8000;

function loadAvailable(list) {
  return Promise.all(list.map((ad) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(ad);
    img.onerror = () => resolve(null);
    img.src = ad.src;
  }))).then((rows) => rows.filter(Boolean));
}

/** Compact rotating billboard. Hides itself when none of the listed images are present. */
export function SatireAds() {
  const [ready, setReady] = useState(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    let stop = false;
    loadAvailable(ads).then((rows) => { if (!stop) setReady(rows); });
    return () => { stop = true; };
  }, []);

  useEffect(() => {
    if (!ready || ready.length < 2) return undefined;
    const tick = () => { if (!document.hidden) setI((n) => (n + 1) % ready.length); };
    const id = setInterval(tick, AD_ROTATE_MS);
    return () => clearInterval(id);
  }, [ready, i]);

  if (!ready?.length) return null;
  const cur = ready[i];
  const advance = () => { if (ready.length > 1) setI((n) => (n + 1) % ready.length); };

  return (
    <aside className="satire-bill" data-test="satire-bill">
      <button type="button" className="satire-bill-btn" onClick={advance} aria-label={`Sponsored: ${cur.alt}${ready.length > 1 ? ' Activate to show the next ad.' : ''}`}>
        <span className="satire-bill-frame">
          {ready.map((ad, n) => (
            <img key={ad.id} src={ad.src} alt="" aria-hidden="true" className={n === i ? 'on' : ''} />
          ))}
        </span>
        <span className="satire-bill-tag">Sponsored</span>
        {ready.length > 1 && (
          <span className="satire-bill-dots" aria-hidden="true">
            {ready.map((ad, n) => <i key={ad.id} className={n === i ? 'on' : ''} />)}
          </span>
        )}
      </button>
    </aside>
  );
}
