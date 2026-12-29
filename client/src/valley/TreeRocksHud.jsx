import React, { useEffect, useRef, useState } from 'react';
import './treeRocks.css';

const TIP_TREE_KEY = 'bba_s13_tip_tree_v1';
const TIP_ROCK_KEY = 'bba_s13_tip_rock_v1';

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

// Cozy, minimal action buttons + rock count chip for Shaft 13 tree climbing & rock distraction.
// Renders inside .ev-actions without moving any existing controls.
// Touch drag-to-aim is gated strictly on (pointer: coarse).
export function TreeRocksActions({ s, me, burned, fighting, onClimb, onThrowRock, onPickupRocks, yawRef }) {
  const tree = s?.tree;
  const rocks = s?.rocks;
  const inTree = !!tree?.state;
  const perched = tree?.state === 'perched';
  const climbing = tree?.state === 'climbing';
  const canClimbNow = !burned && !s?.safe && !me?.swimming && !me?.diving && !fighting && (inTree || !!tree?.nearby);
  const climbCd = Math.ceil(tree?.cooldown || 0);

  const canShowRock =
    !burned &&
    !s?.safe &&
    !me?.swimming &&
    !me?.diving &&
    !me?.duel &&
    !s?.hunt &&
    !s?.clearing &&
    !climbing &&
    !!rocks;

  const canGrabRocks = canShowRock && !inTree && !!rocks?.pile && rocks.count < rocks.max;

  // Touch drag-to-aim state for coarse-pointer devices (drag from Throw button to aim angle & distance)
  const dragRef = useRef(null);
  const [aimPreview, setAimPreview] = useState(null);

  const handleTouchStart = (e) => {
    if (!rocks || rocks.count <= 0 || rocks.cooldown > 0) return;
    if (e.pointerType !== 'touch') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      dx: 0,
      dy: 0,
      moved: false,
    };
  };

  const handleTouchMove = (e) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x0;
    d.dy = e.clientY - d.y0;
    const len = Math.hypot(d.dx, d.dy);
    if (len > 14) {
      d.moved = true;
      const dist = Math.round(Math.max(6, Math.min(26, 8 + len * 0.16)));
      setAimPreview({ dx: d.dx, dy: d.dy, dist });
    }
  };

  const handleTouchEnd = (e) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    setAimPreview(null);
    if (d.moved && me) {
      const len = Math.hypot(d.dx, d.dy);
      const dist = Math.max(6, Math.min(26, 8 + len * 0.16));
      // Screen-relative drag: up = forward along camera yaw, right = right of yaw
      const screenAngle = Math.atan2(d.dx, -d.dy);
      const worldYaw = (yawRef?.current ?? me.yaw ?? 0) + screenAngle;
      onThrowRock({
        x: me.x + Math.sin(worldYaw) * dist,
        z: me.z - Math.cos(worldYaw) * dist,
      });
    } else {
      onThrowRock();
    }
  };

  const handleClick = (e) => {
    // Touch devices fire pointerup above; avoid double-throw
    if (e.detail === 0 || !window.matchMedia?.('(pointer: coarse)').matches) {
      onThrowRock();
    }
  };

  return (
    <>
      {canClimbNow && (
        <button
          type="button"
          className={'s13-tree-btn' + (perched ? ' ev-bright' : '')}
          data-act={inTree ? 'climbDown' : 'climbTree'}
          disabled={!inTree && climbCd > 0}
          onClick={onClimb}
          title={inTree ? 'Climb back down (20s cooldown)' : 'Climb sturdy tree out of dinosaur reach'}
        >
          <kbd>V</kbd>
          {climbing ? 'Climbing…' : perched ? 'Climb down' : climbCd > 0 ? 'Climb ' + climbCd + 's' : 'Climb tree'}
        </button>
      )}
      {canGrabRocks && (
        <button
          type="button"
          className="s13-rock-pile-btn"
          data-act="pickupRocks"
          onClick={onPickupRocks}
          title="Scoop pebbles to refill rocks to 3"
        >
          Grab rocks
        </button>
      )}
      {canShowRock && (
        <button
          type="button"
          className={'s13-rock-btn' + (me?.sneaking ? ' s13-rock-sneak' : '')}
          data-act="throwRock"
          disabled={rocks.count <= 0 || rocks.cooldown > 0}
          onClick={handleClick}
          onPointerDown={handleTouchStart}
          onPointerMove={handleTouchMove}
          onPointerUp={handleTouchEnd}
          onPointerCancel={() => {
            dragRef.current = null;
            setAimPreview(null);
          }}
          title={
            rocks.count > 0
              ? 'Throw rock to distract dinosaurs (Z · aims toward cursor on desktop, tap or drag on phone)'
              : 'Next rock ready in ' + Math.ceil(rocks.regenIn || 45) + 's or grab a rock pile'
          }
          aria-label={'Throw rock, ' + rocks.count + ' of ' + rocks.max + ' remaining'}
        >
          <kbd>Z</kbd>
          <span className="s13-rock-label">
            {aimPreview ? 'Aim ' + aimPreview.dist + 'm' : 'Rock'}
          </span>
          <span className="s13-rock-chip" aria-hidden="true">
            {rocks.count}/{rocks.max}
          </span>
        </button>
      )}
    </>
  );
}

// Short, one-time cozy tooltip pill shown the first time a miner nears a climbable tree or sneaks with rocks.
export function TreeRocksTooltip({ s, me, burned }) {
  const [tip, setTip] = useState(null);

  useEffect(() => {
    if (burned || s?.safe) return;
    if (s?.tree?.nearby && !s?.tree?.state && !readTipFlag(TIP_TREE_KEY)) {
      saveTipFlag(TIP_TREE_KEY);
      setTip('Sturdy tree · Press V (or tap Climb tree) to climb above dinosaurs.');
      const timer = setTimeout(() => setTip(null), 6500);
      return () => clearTimeout(timer);
    }
    if (me?.sneaking && (s?.rocks?.count || 0) > 0 && !readTipFlag(TIP_ROCK_KEY)) {
      saveTipFlag(TIP_ROCK_KEY);
      setTip('Sneaking · Press Z (or tap Rock) to toss a pebble and lure dinosaurs away.');
      const timer = setTimeout(() => setTip(null), 6500);
      return () => clearTimeout(timer);
    }
  }, [Boolean(s?.tree?.nearby), Boolean(s?.tree?.state), Boolean(me?.sneaking), s?.rocks?.count, burned, s?.safe]);

  if (!tip) return null;
  return (
    <div className="s13-tr-tip" role="status" onClick={() => setTip(null)}>
      <span>{tip}</span>
    </div>
  );
}
