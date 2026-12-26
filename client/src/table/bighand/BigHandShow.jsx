// The big-pot show: a full-screen bowling monitor that everyone at the table sits through. No skip, no close,
// no Escape, no backdrop dismiss. It only counts time while the page is actually on screen.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { headParts, looks } from '../../avatar/genbust.js';
import { drawHead } from '../../avatar/drawHead.js';
import { avatarSrc } from '../../avatar/Bust.jsx';
import { reducedMotion } from '../../themes/store.js';
import { familyHandle } from '../../modes/family.js';
import { chips } from '../../util.js';
import { pickScene } from '../../../../server/bigHand.js';
import { crt, sky } from './kit.js';
import { SHOWS } from './scenes.js';
import { play, unlock } from './sfx.js';
import { countdown, markWatched } from './watched.js';
import './bighand.css';

const SHIRTS = ['#1f9bff', '#ff8a1f', '#22c55e', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#f472b6', '#64748b'];

function portrait(id, avatar) {
  const src = avatarSrc(id, avatar);
  const drawn = () => {
    const c = document.createElement('canvas'); c.width = 272; c.height = 336;
    const g = c.getContext('2d'); g.scale(4, 4); g.translate(4, 12);
    drawHead(g, headParts(avatar?.seed ?? id, avatar?.skinTone));
    return c;
  };
  if (!src) return Promise.resolve(drawn());
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(drawn());
    setTimeout(() => resolve(img.complete && img.naturalWidth ? img : drawn()), 2500);
    img.src = src;
  });
}

export function BigHandShow({ code, big, avatars, family, onDone }) {
  const scene = pickScene(big.tier, code, big.number);
  const show = SHOWS[scene.id];
  const total = scene.ms / 1000;
  const canvas = useRef(null), box = useRef(null);
  const [left, setLeft] = useState(total);
  const finished = useRef(onDone); finished.current = onDone;
  const name = (n) => (family ? familyHandle(n) : n);

  // Nothing behind the show can be clicked, focused or typed into while it runs.
  useEffect(() => {
    const root = document.getElementById('root'), was = root?.inert, focus = document.activeElement;
    if (root) root.inert = true;
    box.current?.focus();
    const swallow = (e) => {
      if (e.metaKey || e.ctrlKey || e.key === 'F5') return; // reload is fine: it just starts over
      e.preventDefault(); e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', swallow, true);
    return () => { window.removeEventListener('keydown', swallow, true); if (root) root.inert = !!was; focus?.focus?.(); };
  }, []);

  useEffect(() => {
    let raf = 0, stop = false, elapsed = 0, last = null, cue = 0, shown = '';
    const still = reducedMotion();
    const actors = (list, offset) => Promise.all(list.slice(0, 7).map(async (p, i) => ({
      name: name(p.name), img: await portrait(p.playerId, avatars?.[p.playerId]),
      color: offset === 0 ? SHIRTS[i % SHIRTS.length] : looks(avatars?.[p.playerId]?.seed ?? p.playerId).shirt || SHIRTS[(i + offset) % SHIRTS.length],
    })));
    unlock();
    Promise.all([actors(big.winners, 0), actors(big.losers, 4)]).then(([win, lose]) => {
      if (stop) return;
      if (!lose.length) lose = [{ name: 'THE HOUSE', img: null, color: '#64748b' }];
      const frame = (now) => {
        const el = canvas.current;
        if (!el) return;
        const dt = last === null || document.hidden ? 0 : Math.min(0.1, (now - last) / 1000);
        last = document.hidden ? null : now;
        elapsed += dt;
        const W = el.clientWidth, H = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
        const g = el.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const S = { W, H, U: Math.max(0.6, Math.min(2, W / 360, H / 480)), win, lose, family, potText: `+${chips(big.pot)}` };
        const t = still ? show.poster : Math.min(elapsed, total);
        sky(g, S, t);
        g.save(); show.draw(g, S, t); g.restore();
        crt(g, S, still ? 0 : elapsed);
        while (cue < show.cues.length && show.cues[cue][0] <= elapsed) {
          if (elapsed - show.cues[cue][0] < 0.5) play(family && show.cues[cue][1] === 'squish' ? 'boing' : show.cues[cue][1]);
          cue += 1;
        }
        const clock = countdown(total - elapsed);
        if (clock !== shown) { shown = clock; setLeft(total - elapsed); }
        if (elapsed >= total + 0.35) { markWatched(code, big); finished.current(); return; }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => { stop = true; cancelAnimationFrame(raf); };
  }, []);

  const mega = big.tier === 'top5';
  const winnerNames = big.winners.map((w) => name(w.name)).join(' & ');
  return createPortal(
    <div ref={box} tabIndex={-1} className={`bighand ${mega ? 'mega' : ''}`} role="dialog" aria-modal="true" aria-label={`${winnerNames} won a big pot. ${scene.title}`} onPointerDown={unlock} data-test="bighand" data-scene={scene.id} data-tier={big.tier}>
      <header className="bh-board">
        <div className="bh-tier">{mega ? 'TOP 5% MEGA POT — 300 GAME' : 'TOP 30% BIG POT'}</div>
        <div className="bh-row">
          <div className="bh-frames" aria-hidden="true">{Array.from({ length: mega ? 3 : 1 }, (_, i) => <i key={i}>X</i>)}</div>
          <h2 className="bh-title">{scene.title}</h2>
          <div className="bh-clock" data-test="bighand-clock">{countdown(left)}</div>
        </div>
        <div className="bh-bar"><span style={{ width: `${Math.max(0, Math.min(100, 100 - (left / total) * 100))}%` }} /></div>
      </header>
      <canvas ref={canvas} className="bh-stage" aria-hidden="true" />
      <footer className="bh-foot">
        <div className="bh-winner"><b>{winnerNames}</b> {big.winners.length > 1 ? 'split' : 'takes'} <em>{chips(big.pot)}</em><span> · {Math.round(big.pot / big.bb)} BB pot</span></div>
        <div className="bh-losers">Roasted: {big.losers.map((l) => name(l.name)).join(', ') || 'the house'}</div>
      </footer>
    </div>,
    document.body,
  );
}
