// Small shared pieces: the wordmark, the mute toggle, a player's hatted head, a bug portrait, and a game's
// thumbnail (the game's own first second, drawn small, so the art always matches the real thing).
import React, { useEffect, useRef, useState } from 'react';
import { Bust } from '../avatar/Bust.jsx';
import { loadGame } from './games/index.js';
import { Juice, headSprite, bugSprite, muted, setMuted, sfx, hush } from './kit.js';
import { bugSticker, planOf, colourOf } from './p5/bug.js';
import { paintedBug, img, ART, headOf } from './p5/art.js';
import { hasPhoto, photoUrl } from './p5/avatar.js';

export function Wordmark({ small = false }) {
  return <h1 className={`hd-word ${small ? 'small' : ''}`}><small>THE</small><span>GFR</span><span>Party</span></h1>;
}

export function Mute() {
  const [m, set] = useState(muted());
  return (
    <button className="hd-mute" aria-label={m ? 'Sound off' : 'Sound on'} aria-pressed={!m} onClick={() => { setMuted(!m); set(!m); if (m) sfx.tap(); }}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {m ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></>}
      </svg>
    </button>
  );
}

/** Renders a player's 240x300 low-poly selfie + General Store wear inside a slanted chip, falling back to painted cast on 404. */
export function PhotoChip({ person }) {
  const url = photoUrl(person);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (!url) return undefined;
    let live = true;
    img(url).ready.then((im) => { if (live && !im.ok) setFailed(true); });
    return () => { live = false; };
  }, [url]);
  if (!url || failed) return <img src={headOf(person)} alt="" draggable="false" decoding="async" />;
  return <Bust id={person.id} avatar={person.avatar} size={64} still />;
}

/** A player's head: selfie + store wear for photo players, painted cast portrait otherwise, in a slanted ink frame. */
export function Head({ person, size = 40, hat, className = '', vector = false }) {
  if (!vector) {
    const photo = hasPhoto(person), hatted = photo && !!person?.avatar?.wear?.hat;
    return (
      <span className={`hd-head p5-chip ${photo ? 'photo' : ''} ${hatted ? 'hatted' : ''} ${className}`} style={{ width: size, height: size * 1.15 }} aria-hidden="true">
        {photo ? <PhotoChip person={person} /> : <img src={headOf(person)} alt="" draggable="false" decoding="async" />}
      </span>
    );
  }
  return <VectorHead person={person} size={size} hat={hat} className={className} />;
}
/** The inked vector head (the mini games' sprite), for places that need a canvas. */
function VectorHead({ person, size = 40, hat, className = '' }) {
  const ref = useRef(null);
  const [, bump] = useState(0);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const spr = headSprite({ ...person, hatColor: hat || person?.hat || '#6b4426' }, () => bump((n) => n + 1));
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(spr, 0, 0, c.width, c.height);
  });
  const px = Math.min(320, Math.round(size * 3));
  return <canvas ref={ref} width={px} height={Math.round(px * 1.15)} className={`hd-head ${className}`} style={{ width: size, height: size * 1.15 }} aria-hidden="true" />;
}

export function BugPic({ bug, size = 36, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    // the painted species art tinted to the species' sprite colour (the inked vector bug until it loads)
    const sprite = bugSprite(bug), plan = planOf(bug?.sp), col = colourOf(bug, sprite);
    const draw = () => { const pb = paintedBug(plan, col, 96); x.clearRect(0, 0, c.width, c.height); if (pb) x.drawImage(pb, 0, 0, c.width, c.height); else x.drawImage(bugSticker(bug, sprite, 96), 0, 0, c.width, c.height); return !!pb; };
    if (!draw()) img(ART.bug(plan)).ready.then(() => { if (ref.current === c) draw(); });
  }, [bug?.sp, bug?.style?.evo, bug?.style?.variety]);
  return <canvas ref={ref} width={Math.round(size * 3)} height={Math.round(size * 3)} className={`hd-bugpic ${className}`} style={{ width: size, height: size }} aria-hidden="true" />;
}

const thumbCache = new Map();
const THUMB_ME = { id: 'thumb', name: 'You', avatar: { kind: 'gen', seed: 'Hoedown Hand' }, bug: { sp: 'roach', name: 'Bug' }, color: '#e0453a' };
/** The game's own art: run it for a moment with nobody touching it and draw that frame. */
export function GameArt({ id, big = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    let dead = false;
    const draw = async () => {
      let url = thumbCache.get(id);
      const mod = url ? null : await loadGame(id).catch(() => null);
      if (dead) return;
      if (!url) {
        const W = 360, H = 300, off = document.createElement('canvas'); off.width = W * 2; off.height = H * 2;
        const ctx = off.getContext('2d'); ctx.scale(2, 2);
        hush.on = true;
        try {
          const juice = new Juice(), head = headSprite({ ...THUMB_ME, hatColor: '#6b4426' });
          const g = mod.create({ w: W, h: H, seed: 7, me: { ...THUMB_ME, head }, juice, thumb: true });
          for (let i = 0; i < 24; i++) { g.update(1 / 30); if (g.over) break; }
          juice.begin(ctx); g.draw(ctx); juice.end(ctx, W, H);
        } catch { ctx.fillStyle = '#d9b47a'; ctx.fillRect(0, 0, W, H); } finally { hush.on = false; }
        url = off.toDataURL(); thumbCache.set(id, url);
      }
      const im = new Image(); im.onload = () => { const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); }; im.src = url;
    };
    const t = setTimeout(draw, 30);
    return () => { dead = true; clearTimeout(t); };
  }, [id]);
  return <canvas ref={ref} width={360} height={300} className={`hd-art ${big ? 'big' : ''}`} aria-hidden="true" />;
}
