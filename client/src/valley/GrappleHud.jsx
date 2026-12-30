import React, { useEffect, useState } from 'react';
import './grapple.css';

const TIP_GRAPPLE_KEY = 'bba_s13_tip_grapple_v1';

function readTipFlag(key) {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return true;
  }
}

function saveTipFlag(key) {
  try {
    window.localStorage.setItem(key, '1');
  } catch {}
}

// Single Grapple button. Shown on touch devices only (gated on pointer: coarse in CSS);
// desktop uses the O key. Dimmed when no sturdy tree is in view or the line is rewinding.
export function GrappleAction({ s, me, burned, fighting, coarse, target, onGrapple }) {
  const g = s?.grapple;
  if (!coarse || !g?.owned || burned || s?.safe || me?.swimming || me?.diving || fighting) return null;
  if (s?.tree?.state) return null;
  const cd = Math.ceil(g.cooldown || 0);
  const rewinding = g.blocked === 'cooldown' && cd > 0;
  const ready = !g.blocked && !!target;
  return (
    <button
      type="button"
      className={'s13-grapple-btn' + (ready ? ' s13-grapple-ready' : '')}
      data-act="grapple"
      disabled={!ready}
      onClick={onGrapple}
      aria-label={rewinding ? 'Grapple rewinding, ' + cd + ' seconds' : ready ? 'Grapple to tree' : 'Grapple, no tree in view'}
      title={rewinding ? 'Grapple rewinding' : ready ? 'Zip up to the marked tree' : 'Face a sturdy tree within 25 m'}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="s13-grapple-icon">
        <path d="M8 14V6M8 6 4.5 3.2M8 6l3.5-2.8M4.5 3.2 3 5.4M11.5 3.2 13 5.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="8" cy="14" r="1.3" fill="currentColor" />
      </svg>
      <span>{rewinding ? 'Grapple ' + cd + 's' : 'Grapple'}</span>
    </button>
  );
}


// Compact desktop indicator: the tree marker is in the world; this ring dims when no shot is available.
export function GrappleReticle({ s, target, burned, fighting, coarse }) {
  const g = s?.grapple;
  if (coarse || !g?.owned || burned || s.safe || fighting || s.tree?.state) return null;
  const cd = Math.ceil(g.cooldown || 0);
  const ready = !!target && !g.blocked;
  const label = cd > 0 ? 'Grapple ' + cd + 's' : ready ? 'Grapple' : 'No grapple target';
  return (
    <div className={'s13-grapple-reticle' + (ready ? ' s13-grapple-ready' : '')} data-test="grapple-reticle" aria-label={label}>
      <svg aria-hidden="true" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 1v3M10 16v3M1 10h3M16 10h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <kbd>O</kbd>
      <span>{label}</span>
    </div>
  );
}

// One-time cozy hint the first time the owned Grapple Gun has a tree lined up.
export function GrappleTooltip({ s, target, burned, coarse }) {
  const [tip, setTip] = useState(false);
  const show = !!s?.grapple?.owned && !!target && !s?.tree?.state && !burned && !s?.safe;
  useEffect(() => {
    if (s?.tree?.state) {
      setTip(false);
      return;
    }
    if (!show || readTipFlag(TIP_GRAPPLE_KEY)) return;
    saveTipFlag(TIP_GRAPPLE_KEY);
    setTip(true);
  }, [show, s?.tree?.state]);
  useEffect(() => {
    if (!tip) return;
    const timer = setTimeout(() => setTip(false), 5000);
    return () => clearTimeout(timer);
  }, [tip]);
  if (!tip || !show) return null;
  return (
    <div className="s13-tr-tip s13-grapple-tip" role="status" onClick={() => setTip(false)}>
      <span>{coarse ? 'Tree in sight · Tap Grapple to zip up into the branches.' : 'Tree in sight · Press O to zip up into the branches.'}</span>
    </div>
  );
}
