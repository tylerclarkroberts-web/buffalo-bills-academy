// The big-pot show: a full-screen 3D cutscene that everyone at the table sits through. No skip, no close,
// no Escape, no backdrop dismiss (only the back-office preview can be closed). It only counts time while the page is actually on screen.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { headParts, looks } from '../../avatar/genbust.js';
import { drawHead } from '../../avatar/drawHead.js';
import { avatarSrc } from '../../avatar/Bust.jsx';
import { reducedMotion } from '../../themes/store.js';
import { familyHandle } from '../../modes/family.js';
import { chips } from '../../util.js';
import { isSplitScene, sceneFor } from '../../../../server/bigHand.js';
import { CUES } from './cues.js';
import { FOLD_CUES } from './foldCues.js';
import { BIG_WIN_CUES } from './bigWinCues.js';
import { FOLD_REGRET_CUES } from './foldRegretScene.js';
import { SPLIT_CUES } from './splitCues.js';
import { FOLD_REGRET_SCENE } from '../../../../server/foldRegret.js';
import { play, unlock } from './sfx.js';
import { countdown, finishShow, showKey } from './watched.js';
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

/**
 * A live table passes no `preview`: there is then no way out until the clock runs down. The back office passes
 * preview={{ scene, onExit }} to play one chosen scene, with a Close button and Escape, and nothing marked watched.
 */
export function BigHandShow({ code, big, avatars, family, onDone, preview = null, regret = null, onReady = null }) {
  const scene = preview ? preview.scene : regret ? FOLD_REGRET_SCENE : sceneFor(big, code);
  const canSkip = !!preview; // only the back-office preview can be closed early
  const total = scene.ms / 1000;
  const host = useRef(null), box = useRef(null), bar = useRef(null), flash = useRef(null), stamp = useRef(null);
  const [left, setLeft] = useState(() => Math.max(0, total - (regret?.progress?.scene || 0)));
  const [card, setCard] = useState(false); // no WebGL: a still title card holds the same time
  const finished = useRef(onDone); finished.current = onDone;
  const exit = useRef(preview?.onExit); exit.current = preview?.onExit;
  const ready = useRef(onReady); ready.current = onReady;
  const afterReveal = useRef(!!onReady);
  const name = (n) => (family ? familyHandle(n) : n);
  const winnerNames = big.winners.map((w) => name(w.name)).join(' & ');

  // Nothing behind the show can be clicked, focused or typed into while it runs.
  useEffect(() => {
    const root = document.getElementById('root'), was = root?.inert, focus = document.activeElement;
    if (root) root.inert = true;
    box.current?.focus();
    const swallow = (e) => {
      const act = showKey(e, canSkip);
      if (act === 'pass') return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (act === 'exit') exit.current();
    };
    window.addEventListener('keydown', swallow, true);
    return () => { window.removeEventListener('keydown', swallow, true); if (root) root.inert = !!was; focus?.focus?.(); };
  }, []);

  useEffect(() => {
    const progress = regret?.progress || null;
    let raf = 0, stop = false, done = false, elapsed = progress?.scene || 0, last = null, cue = 0, shown = '', show = null, drawn = '';
    const complete = () => { if (done || stop) return; done = true; finishShow(code, big, !!preview || !!regret); finished.current(); };
    const failsafe = setTimeout(complete, Math.max(2000, (total - elapsed + 1.5) * 1000));
    const still = reducedMotion();
    const resumedFrom = elapsed;
    const cues = CUES[scene.id] || FOLD_CUES[scene.id] || BIG_WIN_CUES[scene.id] || FOLD_REGRET_CUES[scene.id] || SPLIT_CUES[scene.id] || [];
    const actors = (list, offset) => Promise.all(list.slice(0, 5).map(async (p, i) => ({
      name: name(p.name), img: await portrait(p.playerId, avatars?.[p.playerId]),
      color: offset === 0 ? SHIRTS[i % SHIRTS.length] : looks(avatars?.[p.playerId]?.seed ?? p.playerId).shirt || SHIRTS[(i + offset) % SHIRTS.length],
    })));
    let announced = false;
    const announce = () => {
      if (announced || !afterReveal.current || stop) return;
      announced = true;
      if (box.current) box.current.dataset.enter = '1';
      ready.current?.();
    };
    const giveUp = (e) => {
      console.warn('big-pot show: falling back to a title card', e);
      const cur = show; show = null;
      cur?.dispose();
      host.current?.replaceChildren?.();
      if (box.current) box.current.dataset.gl = 'card';
      setCard(true);
    };
    const frame = (now) => {
      // Pausing removes the show; React can detach its DOM before the effect cleanup cancels the frame.
      if (stop) return;
      if (!box.current || !bar.current) return;
      const dt = last === null || document.hidden ? 0 : Math.min(0.2, (now - last) / 1000);
      last = document.hidden ? null : now;
      elapsed += dt;
      const t = Math.min(total, elapsed);
      if (show) {
        try {
          if (still) {
            const size = `${host.current.clientWidth}x${host.current.clientHeight}`;
            if (size !== drawn) { drawn = size; show.stillFrame(); }
          } else {
            const out = show.frame(t);
            flash.current.style.background = out.flash?.[0] || 'transparent';
            flash.current.style.opacity = out.flash?.[1] || 0;
            stamp.current.textContent = out.label || '';
          }
          if (show && !show.isHealthy()) giveUp(new Error('WebGL context unhealthy during playback'));
          else box.current.dataset.t = t.toFixed(2);
        } catch (e) { giveUp(e); }
      }
      announce();
      while (cue < cues.length && cues[cue][0] <= elapsed) {
        const [at, sound] = cues[cue++];
        if (!progress || at >= resumedFrom) play(sound);
      }
      if (progress) progress.scene = elapsed;
      bar.current.style.width = `${(t / total) * 100}%`;
      const clock = countdown(total - elapsed);
      if (clock !== shown) { shown = clock; setLeft(total - elapsed); }
      if (elapsed >= total + 0.35) { complete(); return; }
      raf = requestAnimationFrame(frame);
    };
    unlock();
    Promise.all([actors(big.winners, 0), actors(big.losers, 4), document.fonts?.load('400 150px Anton').catch(() => {})]).then(async ([win, lose]) => {
      if (stop) return;
      if (!lose.length) lose = [{ name: 'THE HOUSE', img: null, color: '#64748b' }];
      try {
        const { createShow } = await import('./show3d.js');
        if (stop) return;
        show = createShow(host.current, { sceneId: scene.id, winners: win, losers: lose, pot: (regret || scene.id === FOLD_REGRET_SCENE.id) ? ('$' + chips(big.pot)) : `+${chips(big.pot)}`, family, still, onLost: (err) => { if (!stop) giveUp(err); } });
        if (box.current) box.current.dataset.gl = show.mode || 'webgl';
      } catch (e) { giveUp(e); }
      raf = requestAnimationFrame(frame);
    });
    return () => { stop = true; clearTimeout(failsafe); cancelAnimationFrame(raf); const cur = show; show = null; cur?.dispose(); };
  }, []);

  const mega = big.tier === 'top5';
  const folded = !preview && !regret && big.endedBy === 'fold';
  const isRegret = !!regret || scene.id === FOLD_REGRET_SCENE.id;
  const isSplit = !isRegret && isSplitScene(scene.id);
  const splitWays = scene.ways || big.winners.length;
  const tierLabel = isRegret ? 'FOLD REGRET' : isSplit ? `${splitWays}-WAY SPLIT POT` : folded ? 'BIG POT FOLD' : mega ? 'TOP 5% MEGA POT' : 'TOP 30% BIG POT';
  const splitSummary = isSplit && big.winners.every((w) => typeof w.amount === 'number' && w.amount > 0)
    ? big.winners.map((w) => `${name(w.name)} (${chips(w.amount)})`).join(' & ')
    : winnerNames;
  return createPortal(
    <div ref={box} tabIndex={-1} className={`bighand ${mega && !isRegret ? 'mega' : ''}${scene.id === 'curb-stomp' ? ' noir' : ''}${isRegret ? ' regret' : ''}`} role="dialog" aria-modal="true" aria-label={isRegret ? `Fold regret cutscene: ${scene.title}` : `${winnerNames} won a big pot. ${scene.title}`} onPointerDown={unlock} data-test="bighand" data-after-reveal={afterReveal.current ? '1' : undefined} data-scene={scene.id} data-tier={isRegret ? 'regret' : isSplit ? `split${splitWays}` : big.tier}>
      <header className="bh-board">
        <div className="bh-tier">{tierLabel}</div>
        {preview && <button type="button" className="bh-exit" data-test="bighand-exit" onClick={preview.onExit}>✕ Close preview</button>}
        <div className="bh-row">
          <h2 className="bh-title">{scene.title}</h2>
          <div className="bh-clock" data-test="bighand-clock">{countdown(left)}</div>
        </div>
        <div className="bh-bar"><span ref={bar} /></div>
      </header>
      <div className="bh-stage" aria-hidden="true">
        <div className="bh-view" ref={host} />
        {card && <div className="bh-card" data-test="bighand-card"><b>{isRegret ? 'FOLDED.' : mega ? 'MEGA POT!' : 'BIG POT!'}</b><i>{isRegret ? `Would have won $${chips(big.pot)}` : winnerNames}</i></div>}
        <div className="bh-flash" ref={flash} />
        <div className="bh-stamp" ref={stamp} />
      </div>
      <footer className="bh-foot">
        {isRegret ? (
          <>
            <div className="bh-winner"><b>{winnerNames}</b> folded the winner <em>{'$' + chips(big.pot)}</em><span>{regret?.handName ? ` · ${regret.handName}` : ' · final pot'}</span></div>
            <div className="bh-losers">{regret?.why || 'Private to you · Future self tried to warn you'}</div>
          </>
        ) : (
          <>
            <div className="bh-winner"><b>{isSplit ? splitSummary : winnerNames}</b> {big.winners.length > 1 || isSplit ? 'split' : 'takes'} <em>{chips(big.pot)}</em><span> · {Math.round(big.pot / big.bb)} BB pot</span></div>
            <div className="bh-losers">{folded ? 'Folded:' : 'Roasted:'} {big.losers.map((l) => name(l.name)).join(', ') || 'the house'}</div>
          </>
        )}
      </footer>
    </div>,
    document.body,
  );
}
