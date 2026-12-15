// Small shared pieces: the wordmark, the mute toggle, a player's hatted head, a bug portrait, and a game's
// thumbnail (the game's own first second, drawn small, so the art always matches the real thing).
import React, { useEffect, useRef, useState } from 'react';
import { Bust } from '../avatar/Bust.jsx';
import { loadGame } from './games/index.js';
import { Juice, headSprite, bugSprite, muted, setMuted, sfx, hush } from './kit.js';
import { bugSticker, planOf, colourOf } from './p5/bug.js';
import { paintedBug, img, ART } from './p5/art.js';
import { portrait } from './retro/sprites.js';
import { photoUrl } from './p5/avatar.js';

export { Logo as Wordmark } from './retro/menu.jsx';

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

/** A player's head: their selfie and General Store wear if they have a photo, else the board's rider from the belt up. */
export function Head(props) {
  const url = photoUrl(props.person);
  const [failed, setFailed] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    img(url).ready.then((im) => { if (live && !im.ok) setFailed(url); });
    return () => { live = false; };
  }, [url]);
  if (!url || failed === url) return <RiderHead {...props} />;
  const { person, size = 40, className = '' } = props;
  return <span className={`hd-head photo ${className}`} style={{ display: 'inline-block', width: size, height: size * 1.15 }} aria-hidden="true"><Bust id={person.id} avatar={person.avatar} size={size} still /></span>;
}

function RiderHead({ person, size = 40, hat, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, 96, 110);
    ctx.drawImage(portrait(hat ? { ...person, hatColor: hat } : person, 'bust'), 0, 0);
  }, [person, hat]);
  return <canvas ref={ref} width={96} height={110} className={`hd-head ${className}`} style={{ width: size, height: size * 1.15 }} aria-hidden="true" />;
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
      let frame = thumbCache.get(id);
      const mod = frame ? null : await loadGame(id).catch(() => null);
      if (dead) return;
      if (!frame) {
        const W = 360, H = 300;
        frame = document.createElement('canvas'); frame.width = W; frame.height = H;
        const ctx = frame.getContext('2d');
        hush.on = true;
        try {
          const juice = new Juice(), head = headSprite({ ...THUMB_ME, hatColor: '#6b4426' });
          const g = mod.create({ w: W, h: H, seed: 7, me: { ...THUMB_ME, head }, juice, thumb: true });
          // The wranglers start beyond the fence. Let them wander into frame.
          const frames = id === 'lasso' ? 58 : 24;
          for (let i = 0; i < frames; i++) { g.update(1 / 30); if (g.over) break; }
          juice.begin(ctx); g.draw(ctx); juice.end(ctx, W, H);
          thumbCache.set(id, frame);
        } catch {
          ctx.fillStyle = '#3175bc'; ctx.fillRect(0, 0, W, H);
          ctx.drawImage(portrait(THUMB_ME, 'win'), 72, 30, 216, 240);
        } finally { hush.on = false; }
      }
      c.getContext('2d').drawImage(frame, 0, 0);
    };
    const t = setTimeout(draw, 30);
    return () => { dead = true; clearTimeout(t); };
  }, [id]);
  return <canvas ref={ref} width={360} height={300} className={`hd-art ${big ? 'big' : ''}`} aria-hidden="true" />;
}
