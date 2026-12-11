// The house-style flourishes: a slanted wipe between screens, the "IT'S YOUR TURN!" cut-in with the player's anime
// bust, and an ALL-OUT finish for big wins (the winners' busts slashed across a red/ink/paper burst with ransom type).
import { useEffect, useRef, useState } from 'react';
import { animeBust } from './anime.js';
import { ART, castOf, lookOf, img } from './art.js';
import { bugSticker } from './bug.js';
import { BugPic } from '../bits.jsx';
import { bugSprite } from '../kit.js';
import { P5, TAU, ransom, shout, burst, rays, halftone } from './style.js';

const DPR = () => Math.min(3, window.devicePixelRatio || 1);
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

/** Plays a slanted three-band wipe whenever `k` changes (not on first mount). */
export function Wipe({ k }) {
  const [n, setN] = useState(0), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return undefined; } setN((x) => x + 1); const t = setTimeout(() => setN(0), 620); return () => clearTimeout(t); }, [k]);
  if (!n || reduced()) return null;
  return <div className="p5-wipe" key={n} aria-hidden="true"><i /><i /><i /></div>;
}

function useCanvas(draw, deps) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const d = DPR(), r = c.getBoundingClientRect(); c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
    const x = c.getContext('2d'); x.scale(d, d); draw(x, r.width, r.height);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

/** Where the eyes sit in each painted portrait (fraction of its height), for the cut-in's eye strip. */
const EYE_Y = { connor: 0.2, breiden: 0.22 };

/** IT'S YOUR TURN! — slides in for ~1.7 s, then calls onDone. The player's painted portrait, and their eyes in a strip. */
export function TurnCutIn({ person, onDone, line = "IT'S YOUR TURN!" }) {
  useEffect(() => { const t = setTimeout(() => onDone?.(), 1800); return () => clearTimeout(t); }, []);
  const look = lookOf(person), key = look.kind === 'me' ? castOf(person) : look.pick, url = look.full;
  const text = useCanvas((x, w, h) => { ransom(x, line, w / 2, h / 2, Math.min(h * 0.42, w / (line.length * 0.62)), { seed: 5, rot: 0, maxW: w * 0.92 }); }, [line]);
  const eyes = useRef(null);
  useEffect(() => {
    const c = eyes.current; if (!c || !url) return undefined; let live = true;
    const im = img(url);
    im.ready.then(() => {
      if (!live || !im.ok) return;
      const d = DPR(), r = c.getBoundingClientRect(), w = r.width, h = r.height; c.width = Math.round(w * d); c.height = Math.round(h * d);
      const x = c.getContext('2d'); x.scale(d, d);
      const S = w * 0.95, ih = S * (im.naturalHeight / im.naturalWidth), ey = (EYE_Y[key] ?? 0.31) * ih;
      x.drawImage(im, (w - S) / 2, h / 2 - ey, S, ih);
      x.fillStyle = 'rgba(229,22,29,.22)'; x.fillRect(0, 0, w, h);
    });
    return () => { live = false; };
  }, [url]);
  if (reduced()) return null;
  return (
    <div className="p5-cutin" aria-live="polite" data-test="p5-cutin">
      <div className="p5-cutin-eyes"><canvas ref={eyes} /></div>
      <div className="p5-cutin-band" />
      {url && <img src={url} alt="" className="p5-cutin-bust painted" decoding="async" />}
      {look.kind === 'bug' && <BugPic bug={person?.bug} size={144} className="p5-cutin-bust" />}
      <canvas ref={text} className="p5-cutin-text" style={{ height: 96 }} role="img" aria-label={line} />
      <div className="p5-cutin-name">{person?.name || 'You'}</div>
    </div>
  );
}

/**
 * ALL-OUT finish: a 2.6 s canvas animation. The winners' busts burst in from slanted panels over spinning rays,
 * shards fly, then the title slams in ransom type. `people` = the winners.
 */
export function AllOut({ people = [], title = 'ALL-OUT PARTY!', sub = '', onDone, bg = 'allout-bg' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (reduced()) { onDone?.(); return undefined; }
    const c = ref.current; if (!c) return undefined;
    const d = DPR(), r = c.getBoundingClientRect(), w = r.width, h = r.height; c.width = Math.round(w * d); c.height = Math.round(h * d);
    const x = c.getContext('2d'); x.scale(d, d);
    // painted portraits (vector busts until they load) over the painted ALL-OUT background
    const busts = people.slice(0, 4).map((p) => {
      const look = lookOf(p);
      if (look.kind === 'bug') return { vec: bugSticker(p.bug, bugSprite(p.bug), 200) };
      return { vec: animeBust(p, 200, 240, { mood: 'shout' }), pic: img(look.full) };
    });
    const back = img(ART.bg(bg)), backLo = img(ART.bgLo(bg));
    const shards = Array.from({ length: 46 }, (_, i) => ({ a: (i / 46) * TAU + Math.random() * 0.2, v: 300 + Math.random() * 700, s: 6 + Math.random() * 22, c: [P5.red, P5.paper, P5.ink][i % 3], r: Math.random() * TAU }));
    let raf = 0; const t0 = performance.now();
    const frame = (now) => {
      const t = (now - t0) / 1000;
      x.setTransform(d, 0, 0, d, 0, 0);
      x.fillStyle = P5.red; x.fillRect(0, 0, w, h);
      const bk = back.ok ? back : backLo.ok ? backLo : null;
      if (bk) {
        // slow push-in on the painting, with the rays turning faintly on top
        const z = 1.04 + t * 0.03, s2 = Math.max(w / bk.naturalWidth, h / bk.naturalHeight) * z, dw = bk.naturalWidth * s2, dh = bk.naturalHeight * s2;
        x.drawImage(bk, (w - dw) / 2, (h - dh) / 2, dw, dh);
        x.save(); x.globalAlpha = 0.18; rays(x, w / 2, h * 0.45, Math.max(w, h) * 1.2, { n: 18, a: P5.ink, b: 'rgba(0,0,0,0)', spin: t * 0.6 }); x.restore();
      } else {
        rays(x, w / 2, h * 0.45, Math.max(w, h) * 1.2, { n: 18, a: P5.ink, b: P5.red, spin: t * 0.6 });
        halftone(x, 0, 0, w, h, { color: 'rgba(0,0,0,.5)', gap: 10, max: 0, min: 3, dir: 'radial', cx: 0.5, cy: 0.45 });
      }
      // slanted panels with the busts
      const n = Math.max(1, busts.length), pw = w / n;
      busts.forEach((b, i) => {
        const k = Math.min(1, Math.max(0, (t - 0.15 - i * 0.12) / 0.3)), e = 1 - (1 - k) ** 3, off = (1 - e) * (i % 2 ? -h : h);
        x.save(); x.translate(0, off);
        x.beginPath(); x.moveTo(i * pw + 24, h * 0.16); x.lineTo((i + 1) * pw + 24, h * 0.12); x.lineTo((i + 1) * pw - 24, h * 0.7); x.lineTo(i * pw - 24, h * 0.74); x.closePath();
        x.fillStyle = i % 2 ? P5.paper : P5.ink; x.fill(); x.lineWidth = 6; x.strokeStyle = i % 2 ? P5.ink : P5.paper; x.stroke();
        x.save(); x.clip();
        if (b.pic?.ok) { const bh = h * 0.62, bw = bh * (b.pic.naturalWidth / b.pic.naturalHeight); x.drawImage(b.pic, i * pw + pw / 2 - bw / 2, h * 0.1, bw, bh); }
        else { const bw = Math.min(pw * 1.25, h * 0.5), bh = bw * b.vec.height / b.vec.width; x.drawImage(b.vec, i * pw + pw / 2 - bw / 2, h * 0.7 - bh, bw, bh); }
        x.restore();
        x.restore();
      });
      // shards
      if (t > 0.5) for (const s of shards) { const tt = t - 0.5, px = w / 2 + Math.cos(s.a) * s.v * tt, py = h * 0.45 + Math.sin(s.a) * s.v * tt + 300 * tt * tt; x.save(); x.translate(px, py); x.rotate(s.r + tt * 8); x.fillStyle = s.c; x.beginPath(); x.moveTo(-s.s, -s.s * 0.4); x.lineTo(s.s, -s.s * 0.1); x.lineTo(-s.s * 0.2, s.s * 0.7); x.closePath(); x.fill(); x.restore(); }
      // impact burst + title
      if (t > 0.75) {
        const k = Math.min(1, (t - 0.75) / 0.18), sc = 1 + (1 - k) * 1.4;
        x.save(); x.translate(w / 2, h * 0.82); x.scale(sc, sc); x.rotate(-0.08);
        x.fillStyle = P5.paper; burst(x, 0, 0, w * 0.55, w * 0.38, 16, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = P5.ink; x.stroke();
        ransom(x, title, 0, -8, Math.min(46, w / (title.length * 0.8)), { seed: 11, rot: 0, maxW: w * 0.84 });
        if (sub) shout(x, sub, 0, 40, 18, { fill: P5.ink, shadow: P5.red, stroke: P5.paper, rot: 0 });
        x.restore();
      }
      if (t < 2.6) raf = requestAnimationFrame(frame); else onDone?.();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="p5-allout" data-test="p5-allout" aria-label={title}><canvas ref={ref} /></div>;
}
