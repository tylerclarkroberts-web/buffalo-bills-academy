// v75: the Bug Center, an option inside the Barn (/barn/center). A clinic in the spirit of the handheld classics:
// a reception counter with the nurse behind it, the healing machine, a tiled floor, waiting benches and a PC in the
// corner. Original pixel art (SVG rects), every sign and line in Japanese (訳 shows the English). Talking to Nurse
// Hikari heals a fainted bug to full while its pod lights up the machine to a little WebAudio jingle.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, refreshSession, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { barnUrl } from '../barn/circuitNav.js';
import Dizzy from '../barn/Dizzy.jsx';
import { NURSE, STEEZE_WHO, greetingFor, healRequest, newsAfter, newsAsEvolved, WAIT, done, NO, REST, OOPS, SIGNS, PANELS, PANELS2, PICK, RECEIPT, BACK, COUNTER, TONIC, TONIC_PANELS, TONIC_RECEIPT, tonicAfter, tonicGroupsFor, tonicConsentFor, after, consentFor, donorPreview, loadEn, saveEn, usd, healPlan, healAllRequest, greetingAll, allHealed, isSteezePatient } from './script.js';
import { healChime, podBlip, drill, whisk } from './chime.js';
import { drawBug } from '../barn/sprite.js';
import { uncannyOf } from '../barn/botchedArt.js';
import { BY_ID, STAGE_CAPS } from '../../../server/engine/creatures.js';
import { movesFor } from '../../../server/engine/bug-combat.js';
import { TONIC_DAILY_MAX, cannotTonicDonor, cannotTonicTarget, tonicPreview } from '../../../server/engine/tonic.js';
import { evolutionName } from '../../../server/engine/bug-nicknames.js';
import EvoBadge, { stageName } from '../barn/evoBadge.js';
import './bugcenter.css';

const W = 160, H0 = 112; // a portrait phone gets a deeper room (more floor), never a narrower one
const SOUND_KEY = 'bba.centerSound';
const PORTRAIT = '/bugcenter/hikari.webp';
const PORTRAIT_FLUSHED = '/bugcenter/hikari-flushed.webp';
export const MOMENT_HOLD_MS = 1500; // the evolution moment ignores taps this long, so a tap-through cannot skip it

function Sign({ k, en, x, y, H, size = 1, className = '' }) {
  const s = SIGNS[k];
  return (
    <span className={`bc-sign bc-sign-${k} ${className}`} style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, '--s': size }} lang="ja" title={s.en} data-test={`sign-${k}`}>
      {s.rt ? <ruby>{s.ja}<rt>{s.rt}</rt></ruby> : s.ja}
      {en && <small lang="en">{s.en}</small>}
    </span>
  );
}

/** Nurse Hikari as a little sprite behind the counter (the big portrait is for talking). */
function NurseSprite({ bow, flushed }) {
  const r = (x, y, w, h, f) => <rect x={x} y={y} width={w} height={h} fill={f} />;
  // After STEEZE's heal: same uniform and pose, but messier hair, a deeper blush and a shy look.
  if (flushed) {
    return (
      <g className={`bc-nurse flushed ${bow ? 'bow' : ''}`} data-test="bc-nurse-flushed">
        {r(70, 32, 20, 24, '#e9767c')}{/* hair, messier back */}
        {r(68, 36, 3, 4, '#e9767c')}{r(89, 37, 3, 6, '#e9767c')}{r(74, 29, 2, 4, '#e9767c')}{/* flyaways + tuft */}
        {r(73, 46, 14, 12, '#9fe3c8')}{r(78, 46, 4, 12, '#ffffff')}{r(77, 46, 6, 2, '#ffffff')}{/* uniform */}
        {r(87, 43, 3, 11, '#e9767c')}{r(87, 54, 3, 1, '#ffe37a')}{/* braid a little off + firefly tie */}
        {r(74, 35, 12, 11, '#ffe2d2')}{/* face */}
        {r(73, 32, 15, 5, '#f08a8e')}{r(72, 36, 3, 6, '#f08a8e')}{r(85, 36, 3, 7, '#f08a8e')}{/* uneven bangs */}
        {r(76, 29, 10, 4, '#ffffff')}{r(80, 30, 2, 2, '#6fcfa8')}{/* cap slightly askew */}
        {r(76, 26, 1, 3, '#6fcfa8')}{r(84, 27, 1, 3, '#6fcfa8')}{r(75, 25, 2, 2, '#6fcfa8')}{r(84, 26, 2, 2, '#6fcfa8')}{/* antenna ribbons */}
        {r(77, 39, 2, 2, '#4a2a2a')}{r(81, 39, 2, 2, '#4a2a2a')}{/* both eyes open, bashful */}
        {r(75, 41, 3, 2, '#f48a96')}{r(82, 41, 3, 2, '#f48a96')}{r(79, 43, 2, 1, '#c45a64')}{/* deeper blush, small mouth */}
      </g>
    );
  }
  return (
    <g className={`bc-nurse ${bow ? 'bow' : ''}`}>
      {r(71, 33, 18, 22, '#e9767c')}{/* hair, back */}
      {r(73, 46, 14, 12, '#9fe3c8')}{r(78, 46, 4, 12, '#ffffff')}{r(77, 46, 6, 2, '#ffffff')}{/* uniform */}
      {r(86, 44, 3, 10, '#e9767c')}{r(86, 54, 3, 1, '#ffe37a')}{/* side braid + firefly tie */}
      {r(74, 35, 12, 11, '#ffe2d2')}{/* face */}
      {r(73, 33, 14, 4, '#f08a8e')}{r(73, 37, 2, 5, '#f08a8e')}{r(85, 37, 2, 6, '#f08a8e')}{/* bangs */}
      {r(75, 30, 10, 4, '#ffffff')}{r(79, 31, 2, 2, '#6fcfa8')}{/* cap */}
      {r(76, 27, 1, 3, '#6fcfa8')}{r(83, 27, 1, 3, '#6fcfa8')}{r(75, 26, 2, 2, '#6fcfa8')}{r(83, 26, 2, 2, '#6fcfa8')}{/* antenna ribbons */}
      {r(77, 39, 2, 2, '#4a2a2a')}{r(81, 40, 3, 1, '#4a2a2a')}{/* one eye open, one wink */}
      {r(76, 42, 2, 1, '#f7a3a8')}{r(82, 42, 2, 1, '#f7a3a8')}{r(79, 43, 2, 1, '#c45a64')}
    </g>
  );
}

function Room({ H, lit, pod, bow, flushed, en, onNurse }) {
  const by = H - 22, my = H - 8; // benches and the door mat sit at the front of the room
  const r = (x, y, w, h, f, extra = {}) => <rect x={x} y={y} width={w} height={h} fill={f} {...extra} />;
  const slots = [[104, 49], [111, 49], [118, 49], [104, 54], [111, 54], [118, 54]];
  return (
    <>
      <svg className="bc-room" viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" aria-hidden="true">
        <defs>
          <pattern id="bc-tiles" width="16" height="16" patternUnits="userSpaceOnUse">
            {r(0, 0, 16, 16, '#fff3f0')}{r(0, 0, 8, 8, '#f6c6cc')}{r(8, 8, 8, 8, '#f6c6cc')}{r(0, 0, 16, 1, '#ead6d2')}
          </pattern>
        </defs>
        {r(0, 0, W, 58, '#fdebe6')}{r(0, 0, W, 5, '#e65d70')}{r(0, 5, W, 1, '#ffffff')}{r(0, 44, W, 3, '#e65d70')}{r(0, 47, W, 11, '#f7d5cf')}
        {r(0, 58, W, H - 58, 'url(#bc-tiles)')}
        {/* big sign plate */}{r(50, 8, 60, 13, '#ffffff')}{r(50, 8, 60, 1, '#e65d70')}{r(50, 20, 60, 1, '#e65d70')}{r(50, 8, 1, 13, '#e65d70')}{r(109, 8, 1, 13, '#e65d70')}
        {/* clinic emblem: a heart with antennae */}{r(76, 22, 3, 3, '#e65d70')}{r(81, 22, 3, 3, '#e65d70')}{r(77, 25, 6, 2, '#e65d70')}{r(79, 27, 2, 1, '#e65d70')}{r(77, 20, 1, 2, '#6fcfa8')}{r(82, 20, 1, 2, '#6fcfa8')}
        {/* healing machine */}
        <g className={`bc-machine ${lit ? 'lit' : ''}`}>
          {r(98, 36, 27, 23, '#6b7280')}{r(99, 37, 25, 21, '#dfe4ec')}{r(101, 39, 21, 5, '#24384a')}{r(102, 41, 6, 1, '#7dffb0', { className: 'bc-scan' })}
          {slots.map(([x, y], i) => <g key={i}>{r(x - 2, y - 2, 5, 4, '#8a93a0')}{r(x - 1, y - 1, 3, 2, lit ? '#ffe36e' : '#b9c1cc', { className: lit ? `bc-light l${i}` : '' })}</g>)}
          {pod && <g className="bc-pod" data-test="bc-pod">{r(102, 46, 5, 2, '#ff8fa0')}{r(102, 48, 5, 2, '#ffffff')}{r(102, 47, 5, 1, '#3a2a2a')}</g>}
        </g>
        {/* PC corner */}
        {r(4, 63, 26, 3, '#a26a44')}{r(6, 66, 2, 10, '#7a4e30')}{r(26, 66, 2, 10, '#7a4e30')}
        {r(8, 47, 18, 15, '#c9d0d8')}{r(10, 49, 14, 10, '#3d8bea', { className: 'bc-screen' })}{r(15, 62, 4, 1, '#9aa3ad')}{r(9, 62, 16, 1, '#e5e8ec')}
        {/* plants */}
        {r(40, 52, 6, 6, '#c9744a')}{r(39, 44, 8, 8, '#3fa36b')}{r(41, 41, 4, 4, '#57c27f')}
        {r(132, 52, 6, 6, '#c9744a')}{r(131, 44, 8, 8, '#3fa36b')}{r(133, 41, 4, 4, '#57c27f')}
        {/* nurse, then the counter in front of her */}
        <g onClick={onNurse} className="bc-nurse-hit" data-test="bc-nurse">
          <NurseSprite bow={bow} flushed={flushed} />
          {r(68, 24, 24, 36, 'transparent')}
        </g>
        {r(32, 57, 96, 4, '#ffffff')}{r(34, 61, 92, 12, '#e2545f')}{r(34, 66, 92, 2, '#c03a48')}{r(34, 73, 92, 2, '#a52f3c')}
        {r(56, 55, 8, 2, '#ffe37a')}{r(57, 53, 6, 2, '#fff7c2')}{/* the little bell */}
        {/* waiting benches */}
        {r(8, by + 3, 36, 5, '#4a90c8')}{r(8, by, 36, 3, '#6aaee0')}{r(10, by + 8, 2, 6, '#2f5f86')}{r(40, by + 8, 2, 6, '#2f5f86')}
        {r(116, by + 3, 36, 5, '#4a90c8')}{r(116, by, 36, 3, '#6aaee0')}{r(118, by + 8, 2, 6, '#2f5f86')}{r(148, by + 8, 2, 6, '#2f5f86')}
        {H > 128 && (() => { const cy = Math.round((75 + by) / 2), rx = 34, ry = Math.min(12, Math.round((by - 75) / 2) - 3); return <g aria-hidden="true">{/* the round welcome rug */}
          <ellipse cx={80} cy={cy} rx={rx} ry={ry} fill="#e65d70" /><ellipse cx={80} cy={cy} rx={rx - 4} ry={ry - 2} fill="#ffd6dc" /><ellipse cx={80} cy={cy} rx={rx - 12} ry={Math.max(2, ry - 5)} fill="#9fe3c8" />
          {r(76, cy - 2, 3, 2, '#ffffff')}{r(81, cy - 2, 3, 2, '#ffffff')}{r(76, cy, 8, 1, '#ffffff')}{r(77, cy + 1, 6, 1, '#ffffff')}{r(79, cy + 2, 2, 1, '#ffffff')}{r(77, cy - 4, 1, 2, '#ffffff')}{r(82, cy - 4, 1, 2, '#ffffff')}</g>; })()}
        {H > 160 && <>{r(70, by + 2, 20, 8, '#ffffff')}{r(72, by + 4, 16, 1, '#c9d0d8')}{r(72, by + 6, 12, 1, '#c9d0d8')}{r(66, by + 10, 28, 2, '#d9b7b0')}</>}{/* a magazine table on a deep floor */}
        {/* door mat */}
        {r(62, my, 36, 8, '#e65d70')}{r(64, my + 2, 32, 4, '#f08a96')}
      </svg>
      <Sign H={H} k="title" en={en} x={80} y={14.5} size={1.9} />
      <Sign H={H} k="desk" en={en} x={80} y={67.5} size={0.85} className="on-red" />
      <Sign H={H} k="machine" en={en} x={111.5} y={32} size={0.8} />
      <Sign H={H} k="pc" en={en} x={17} y={43} size={0.75} />
      <Sign H={H} k="wait" en={en} x={26} y={by - 6} size={0.75} />
      <Sign H={H} k="hours" en={en} x={134} y={by - 6} size={0.7} />
      <Sign H={H} k="mat" en={en} x={80} y={my + 4} size={0.6} className="on-red" />
    </>
  );
}

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const INK = '#0b0810', LAMP = '#fff3c4', NIGHT = '#14101c';
const PANEL_ART = [
  // The door, swung in, with the light across the floor and two boots standing in it.
  (r) => <>{r(0, 0, 120, 80, '#1b1526')}{r(0, 58, 120, 22, '#120e1a')}{r(0, 56, 120, 2, '#2a2233')}
    {r(0, 44, 30, 14, '#241c30')}{r(0, 43, 32, 2, '#32283f')}{r(12, 40, 5, 3, '#3a3046')}{r(13, 39, 3, 1, '#4a3d5c')}
    {r(70, 8, 34, 50, '#3a3046')}{r(72, 10, 30, 48, LAMP)}{r(72, 10, 2, 48, '#ffffff')}
    {r(84, 10, 18, 48, '#4a3d5c')}{r(87, 14, 12, 16, '#3a3046')}{r(87, 34, 12, 18, '#3a3046')}{r(85, 34, 2, 3, '#ffd76a')}
    {r(64, 58, 22, 4, '#ffe9a8')}{r(54, 62, 34, 4, '#f2d98c')}{r(42, 66, 48, 5, '#d9bf70')}{r(28, 71, 64, 9, '#b89e55')}
    {r(75, 38, 4, 20, INK)}{r(80, 38, 4, 20, INK)}{r(73, 56, 6, 2, INK)}{r(80, 56, 6, 2, INK)}
    {r(60, 60, 16, 2, '#4a3d1e')}{r(46, 64, 24, 2, '#4a3d1e')}{r(30, 68, 36, 3, '#4a3d1e')}{r(10, 73, 50, 4, '#4a3d1e')}</>,
  // Somebody, in a welding mask, with a case.
  (r) => <>{r(0, 0, 120, 80, NIGHT)}{r(26, 0, 68, 80, '#d9bf70')}{r(30, 0, 60, 80, LAMP)}
    {r(48, 11, 24, 16, INK)}{r(50, 9, 20, 3, INK)}{r(53, 16, 14, 5, '#2a2233')}{r(61, 17, 5, 2, '#b455ff')}{r(55, 17, 2, 1, '#e7d0ff')}{r(52, 27, 16, 2, INK)}
    {r(56, 28, 8, 4, INK)}{r(40, 31, 40, 11, INK)}{r(43, 41, 34, 24, INK)}{r(40, 63, 40, 11, INK)}{r(38, 70, 44, 4, INK)}
    {r(46, 73, 10, 7, INK)}{r(64, 73, 10, 7, INK)}{r(35, 34, 7, 28, INK)}{r(34, 60, 7, 5, INK)}{r(78, 34, 7, 24, INK)}
    {r(79, 56, 7, 2, INK)}{r(73, 58, 20, 13, INK)}{r(82, 62, 2, 3, '#ffd76a')}{r(75, 60, 16, 1, '#2a2233')}
    {r(50, 44, 20, 1, '#2a2233')}{r(50, 44, 1, 20, '#2a2233')}{r(69, 44, 1, 20, '#2a2233')}{r(57, 50, 6, 5, '#2a2233')}</>,
  // The tray. One of these is not a surgical instrument, and one of them is the arm.
  (r) => <>{r(0, 0, 120, 80, NIGHT)}{r(8, 16, 104, 54, '#22384a')}{r(8, 16, 104, 2, '#2e4a60')}
    {r(12, 21, 96, 44, '#aab3bd')}{r(13, 22, 94, 42, '#e5e8ec')}{r(13, 61, 94, 3, '#c9d0d8')}
    {r(20, 27, 2, 11, '#8a93a0')}{r(21, 27, 1, 9, '#ffffff')}{r(20, 38, 2, 18, '#3d444d')}
    {r(28, 32, 3, 24, '#7c8690')}{r(26, 26, 7, 7, '#7c8690')}{r(28, 26, 3, 4, '#e5e8ec')}{r(28, 33, 1, 22, '#c9d0d8')}
    {r(36, 31, 11, 14, '#e2545f')}{r(36, 31, 11, 2, '#f08a96')}{r(38, 45, 6, 11, '#a52f3c')}{r(40, 24, 2, 7, '#3d444d')}{r(35, 47, 3, 3, '#3a2a2a')}{r(44, 35, 2, 6, '#3a2a2a')}
    {r(52, 27, 4, 24, '#aab3bd')}{r(52, 27, 1, 24, '#e8eef4')}{[0, 1, 2, 3, 4, 5].map((i) => r(56, 28 + i * 4, 2, 2, '#7c8690', { key: i }))}{r(51, 50, 6, 8, '#c9744a')}{r(51, 50, 6, 1, '#e09a6c')}
    {r(64, 44, 2, 12, '#3d444d')}{r(62, 28, 1, 16, '#8a93a0')}{r(64, 27, 2, 17, '#8a93a0')}{r(67, 28, 1, 16, '#8a93a0')}{r(63, 27, 4, 1, '#8a93a0')}{r(62, 43, 6, 1, '#8a93a0')}
    {r(73, 27, 5, 8, '#8a93a0')}{r(74, 28, 2, 4, '#e8eef4')}{r(75, 35, 1, 21, '#8a93a0')}
    {r(83, 31, 6, 9, '#9aa5b1')}{r(84, 31, 1, 9, '#e8eef4')}{r(82, 40, 8, 4, '#ffb347')}{r(83, 44, 6, 12, '#9aa5b1')}{r(84, 44, 1, 12, '#e8eef4')}{r(82, 25, 2, 6, '#2b3138')}{r(88, 25, 2, 6, '#2b3138')}{r(85, 27, 2, 4, '#2b3138')}{r(87, 46, 1, 8, '#b455ff')}
    {r(96, 29, 2, 2, '#5a626c')}{r(100, 35, 2, 2, '#5a626c')}{r(95, 42, 2, 2, '#5a626c')}{r(101, 47, 2, 2, '#5a626c')}{r(94, 53, 11, 5, LAMP)}{r(96, 55, 7, 1, '#8a2a3a')}</>,
  // The curtain round the machine, lit from inside: the specialist, the table, the bug, and an arm that was not there before.
  (r) => <>{r(0, 0, 120, 80, NIGHT)}{r(0, 72, 120, 8, '#120e1a')}{r(26, 72, 68, 2, '#5a2a8a')}
    {r(16, 8, 88, 2, '#8a93a0')}{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => r(18 + i * 8, 10, 2, 2, '#5a626c', { key: i }))}
    {r(18, 12, 84, 60, '#e65d70')}{r(32, 12, 56, 60, '#f08a96')}{r(44, 12, 32, 60, '#f7a3a8')}
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <g key={i}>{r(18 + i * 7, 12, 2, 60, '#c03a48')}{r(20 + i * 7, 12, 1, 60, '#ffb3bd')}</g>)}
    <g opacity="0.72">{r(38, 24, 11, 10, '#5a1626')}{r(36, 26, 15, 6, '#5a1626')}{r(41, 34, 5, 2, '#5a1626')}{r(35, 36, 17, 30, '#5a1626')}{r(33, 60, 21, 8, '#5a1626')}
      {r(52, 38, 10, 3, '#5a1626')}{r(61, 31, 3, 11, '#5a1626')}{r(60, 29, 5, 3, '#5a1626')}
      {r(58, 56, 34, 3, '#5a1626')}{r(62, 59, 3, 11, '#5a1626')}{r(85, 59, 3, 11, '#5a1626')}
      {r(66, 46, 18, 10, '#5a1626')}{r(64, 49, 2, 5, '#5a1626')}{r(68, 41, 1, 5, '#5a1626')}{r(71, 42, 1, 4, '#5a1626')}
      {r(82, 36, 3, 12, '#5a1626')}{r(80, 32, 2, 5, '#5a1626')}{r(85, 32, 2, 5, '#5a1626')}{r(82, 34, 3, 2, '#5a1626')}</g>
    {r(18, 70, 84, 2, '#b455ff')}
    {r(65, 27, 2, 2, '#ffe36e', { className: 'bc-spark' })}{r(68, 24, 1, 1, '#fff7c2', { className: 'bc-spark' })}{r(59, 25, 1, 1, '#fff7c2', { className: 'bc-spark' })}{r(69, 30, 2, 1, '#ffe36e', { className: 'bc-spark' })}{r(86, 29, 2, 2, '#e7d0ff', { className: 'bc-spark' })}</>,
];
const TONIC_PANEL_ART = [
  // Panel 1: Hikari putting on fluffy pink earmuffs while long pale fingers reach out of the curtain for the jar.
  (r) => <>{r(0, 0, 120, 80, '#fdebe6')}{r(0, 58, 120, 22, '#f6c6cc')}{r(52, 8, 58, 52, '#f08a96')}{r(76, 8, 6, 52, '#14101c')}
    {r(0, 56, 48, 24, '#e65d70')}{r(10, 52, 6, 4, '#ffe37a')}{r(20, 26, 20, 24, '#e9767c')}{r(23, 30, 14, 12, '#ffe2d2')}{r(24, 21, 12, 4, '#ffffff')}{r(18, 30, 5, 10, '#ffb3bd')}{r(37, 30, 5, 10, '#ffb3bd')}
    {r(78, 30, 18, 3, '#d7dde4')}{r(78, 36, 16, 3, '#d7dde4')}{r(96, 27, 10, 16, '#dfe8f0')}{r(98, 25, 6, 2, '#8a93a0')}{r(99, 36, 4, 4, '#2b2430')}</>,
  // Panel 2: Stainless tray with mortar & pestle, grinder, whisk, soup spoon and empty saucer.
  (r) => <>{r(0, 0, 120, 80, '#14101c')}{r(8, 14, 104, 56, '#2e4a60')}{r(12, 18, 96, 48, '#dfe6ee')}
    {r(20, 24, 20, 16, '#6a737d')}{r(24, 28, 12, 8, '#5fe37a')}{r(34, 19, 4, 14, '#8a93a0')}
    {r(50, 22, 18, 22, '#4a525c')}{r(68, 26, 10, 3, '#c9744a')}
    {r(20, 50, 26, 4, '#9fe3c8')}{r(46, 46, 14, 12, '#8a93a0')}
    {r(66, 52, 22, 3, '#aab3bd')}{r(84, 50, 8, 7, '#ffffff')}
    {r(86, 22, 16, 16, '#ffffff')}{r(89, 25, 10, 10, '#e5e8ec')}</>,
  // Panel 3: Backlit curtain with the specialist furiously whisking as emerald droplets splatter inside.
  (r) => <>{r(0, 0, 120, 80, NIGHT)}{r(18, 10, 84, 62, '#e65d70')}{r(32, 10, 56, 62, '#f08a96')}
    <g opacity="0.76">{r(38, 20, 11, 10, '#5a1626')}{r(35, 32, 17, 34, '#5a1626')}{r(50, 36, 16, 4, '#5a1626')}{r(64, 25, 4, 14, '#5a1626')}{r(60, 48, 28, 12, '#5a1626')}</g>
    {r(56, 26, 3, 3, '#6cf27c', { className: 'bc-spark' })}{r(72, 30, 4, 3, '#6cf27c', { className: 'bc-spark' })}{r(49, 40, 3, 2, '#9bff8c')}{r(82, 38, 3, 3, '#6cf27c')}</>,
  // Panel 4: Floor tiles under curtain hem; grey hand sliding out glowing emerald-amber dish + tiny pink umbrella.
  (r) => <>{r(0, 0, 120, 80, '#fdebe6')}{r(0, 0, 120, 34, '#e65d70')}{r(0, 34, 120, 3, '#c03a48')}
    {r(0, 37, 120, 43, '#f6c6cc')}{r(0, 37, 30, 20, '#d8f3e8')}{r(60, 37, 30, 20, '#d8f3e8')}{r(30, 57, 30, 23, '#d8f3e8')}{r(90, 57, 30, 23, '#d8f3e8')}
    {r(66, 32, 22, 18, '#d4dbe3')}{r(56, 48, 18, 4, '#d4dbe3')}
    {r(26, 48, 34, 14, '#ffffff')}{r(30, 45, 26, 10, '#dfe6ee')}{r(33, 46, 20, 4, '#7bf088')}{r(48, 38, 10, 5, '#ff8fa0')}</>,
];
/** One story panel: the illustration if it has loaded, the pixel stand-in otherwise. */
function Panel({ cap, i }) {
  const src = cap?.src || `/bugcenter/evo-${(cap?.art ?? i) + 1}.webp`;
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { setDrawn(false); }, [src]);
  const svg = cap?.tonicArt != null ? TONIC_PANEL_ART[cap.tonicArt] : PANEL_ART[cap?.art ?? i];
  return (
    <>
      <img key={src} className="bc-panel" src={src} alt="" hidden={!drawn} onLoad={() => setDrawn(true)} draggable="false" data-test="bc-panel-art" />
      {!drawn && svg && <svg className="bc-panel" viewBox="0 0 120 80" shapeRendering="crispEdges" aria-hidden="true">{svg(rect)}</svg>}
    </>
  );
}
const rect = (x, y, w, h, f, extra = {}) => <rect x={x} y={y} width={w} height={h} fill={f} {...extra} />;

function Receipt({ evolved }) {
  if (evolved.donor) { // paid in parts: no money moved, and the receipt says whose
    const Line = ({ k, v, className = '' }) => <div className={`bc-rrow ${className}`}><span><span lang="ja">{RECEIPT[k].ja}</span> <small>{RECEIPT[k].en}</small></span><b>{v}</b></div>;
    return (
      <div className="bc-receipt" data-test="bc-receipt" lang="en">
        <h2><span lang="ja">{RECEIPT.title.ja}</span> <small>{RECEIPT.title.en}</small>{evolved.copy && <em className="bc-rcopy" data-test="bc-receipt-copy"><span lang="ja">{RECEIPT.copy.ja}</span> {RECEIPT.copy.en}</em>}</h2>
        <Line k="body" v={RECEIPT.included.en} /><Line k="labour" v={RECEIPT.included.en} />
        {evolved.botched && <Line k="wrong" v={RECEIPT.free.en} />}
        <Line k="parts" v={evolved.donor.name} className="total" />
        <p className="bc-rfoot"><span lang="ja">{RECEIPT.foot.ja}</span> {RECEIPT.foot.en}</p>
      </div>
    );
  }
  const { had, took, left } = evolved.bill, arm = Math.round(took * 40) / 100, labour = Math.round(took * 35) / 100, hush = Math.round((took - arm - labour) * 100) / 100;
  const Row = ({ k, v, className = '' }) => <div className={`bc-rrow ${className}`}><span><span lang="ja">{RECEIPT[k].ja}</span> <small>{RECEIPT[k].en}</small></span><b>{v}</b></div>;
  return (
    <div className="bc-receipt" data-test="bc-receipt" lang="en">
      <h2><span lang="ja">{RECEIPT.title.ja}</span> <small>{RECEIPT.title.en}</small>{evolved.copy && <em className="bc-rcopy" data-test="bc-receipt-copy"><span lang="ja">{RECEIPT.copy.ja}</span> {RECEIPT.copy.en}</em>}</h2>
      <Row k={evolved.stage === 2 ? 'body' : 'arm'} v={money(arm)} /><Row k="labour" v={money(labour)} /><Row k="hush" v={money(hush)} />
      {evolved.botched && <Row k="wrong" v={RECEIPT.free.en} />}
      <Row k="total" v={money(took)} className="total" />
      <Row k="had" v={money(had)} /><Row k="left" v={money(left)} />
      <p className="bc-rfoot"><span lang="ja">{RECEIPT.foot.ja}</span> {RECEIPT.foot.en}</p>
    </div>
  );
}

/** One bug, drawn still, for the consent screen and the evolution moment. `plain` draws it as it was before (no evolved style). */
function Still({ species, style, level, size = 128, plain = false, label, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, bug = BY_ID[species]; if (!c || !bug) return;
    const { evo: _e, variety: _v, botched: _b, ...rest } = style || {};
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    const draw = (t, still) => { x.clearRect(0, 0, c.width, c.height); drawBug(x, bug, { w: c.width, h: c.height, t, still, fill: 0.9, style: plain ? rest : style, level }); };
    // a botched rebuild does not hold still: its face idles (barn/botchedArt.js), unless the player asked for less motion
    const idle = !plain && uncannyOf(style?.botched) && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!idle) { draw(0, true); return undefined; }
    let raf = 0; const loop = (t) => { draw(t, false); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [species, style, level, plain, size]);
  return <canvas ref={ref} width={size} height={size} className={className || undefined} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })} />;
}

/** Before the bill: one screen, always in English. What it becomes and what it costs; nothing is taken until the button. */
function Consent({ pen, c, onYes, onDecline, onNo }) {
  const k = consentFor(pen, pen?.specialist, c.donor || null);
  if (!k) return null;
  return (
    <div className="bc-op bc-consent" data-test="bc-consent" role="dialog" aria-label={k.title} lang="en" onClick={(e) => e.stopPropagation()}>
      <Still species={pen.species} style={pen.style} level={pen.level} size={112} plain label={k.name} />
      <h2 className="bc-consent-title" data-test="bc-consent-title">{k.title}</h2>
      {k.cost?.bill && <p className="bc-consent-cost" data-test="bc-consent-cost">The specialist takes half your cash: <b>{usd(k.cost.bill.took)}</b><small>You have {usd(k.cost.bill.had)}. No refunds.</small></p>}
      {k.cost?.parts && <p className="bc-consent-cost" data-test="bc-consent-cost">He takes <b>{k.cost.parts.name}</b> for parts.<small>It does not come back. No cash.</small>{k.splice && <small className="bc-consent-splice" data-test="bc-consent-splice">{k.splice.line}</small>}</p>}
      {c.err && <p className="bc-consent-err" role="alert">{c.err}</p>}
      <div className="bc-consent-acts">
        <button className="bc-choice" onClick={onYes} disabled={c.busy} data-test="bc-consent-yes">{c.busy ? '…' : k.button}</button>
        <button className="bc-choice ghost" onClick={onDecline} disabled={c.busy} data-test="bc-consent-decline">{pen?.sick ? 'Flush it out · Keep as-is' : 'Take it back · Keep as-is'}</button>
        <button className="bc-choice ghost" onClick={onNo} disabled={c.busy} data-test="bc-consent-no">Not now</button>
      </div>
    </div>
  );
}

/** The curtain opens: before and after side by side, the stage change, the new level cap and what got better. */
function Moment({ evolved, before, after, held }) {
  const to = evolved.stage || 1, from = to - 1;
  const capBefore = evolved.capBefore ?? STAGE_CAPS[from], capAfter = evolved.capAfter ?? STAGE_CAPS[to];
  const learned = (after?.abilities || []).filter((m) => m.unlocked && !(before?.abilities || []).find((o) => o.name === m.name && o.unlocked)).map((m) => m.name);
  const hp = before && after && before !== after && before.maxHp && after.maxHp ? [before.maxHp, after.maxHp] : null;
  const sameForm = after?.id === evolved.id && (after?.evo ?? after?.style?.evo) === to;
  const botched = evolved.botched ?? (sameForm ? after.botched ?? after.style?.botched : null);
  const afterStyle = { ...(after?.style || before?.style), evo: to, botched };
  const name = evolutionName(evolved.name, { botched });
  const back = BACK(name);
  return (
    <div className="bc-moment" data-test="bc-reveal" lang="en">
      <EvoBadge evo={to} botched={botched} test="bc-stage" />
      <div className="bc-moment-pair">
        <figure><Still species={evolved.species} style={(before || after)?.style} level={evolved.levelBefore} plain label={`${evolved.name} before`} /><figcaption>{stageName(from)}</figcaption></figure>
        <span className="bc-moment-arrow" aria-hidden="true">→</span>
        <figure className="now"><Still species={evolved.species} style={afterStyle} level={evolved.levelAfter} label={`${name}, ${stageName(to)}`} /><figcaption>{stageName(to)}</figcaption></figure>
      </div>
      <p className="bc-moment-name"><span lang="ja">{back.ja}</span><small>{back.en}</small></p>
      <dl className="bc-moment-stats" data-test="bc-moment-stats">
        {capBefore < capAfter && <div><dt>Level cap</dt><dd>{capBefore} → {capAfter}</dd></div>}
        <div><dt>Level</dt><dd>{evolved.levelBefore} → {evolved.levelAfter}</dd></div>
        {hp && <div><dt>HP</dt><dd>{hp[0]} → {hp[1]}</dd></div>}
        {learned.length > 0 && <div><dt>New move</dt><dd>{learned.join(', ')}</dd></div>}
      </dl>
      {held && <span className="bc-moment-hold" aria-hidden="true" />}
    </div>
  );
}

/** One healed bug, drawn still; the row pops them in one after another. */
function CheerBug({ bug, i }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, sp = BY_ID[bug.species]; if (!c || !sp) return;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    drawBug(x, sp, { w: c.width, h: c.height, still: true, fill: 0.92, style: bug.style, level: bug.level });
  }, [bug]);
  return (
    <figure className="bc-cheer-bug" style={{ '--i': i }} data-test="bc-cheer-bug">
      <span className="bc-heart" aria-hidden="true">♥</span>
      <canvas ref={ref} width={96} height={96} role="img" aria-label={`${bug.name}, healed`} />
      <figcaption>{bug.name}</figcaption>
    </figure>
  );
}

/** The all-healed moment: everyone the machine just treated, back on their feet together. Tap to go on. */
function Cheer({ cheer, en, onNext }) {
  const n = cheer.bugs.length;
  return (
    <div className="bc-op bc-cheer" data-test="bc-cheer" role="button" tabIndex={0} aria-label="Next" onClick={(e) => { e.stopPropagation(); onNext(); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNext(); } }}>
      <p className="bc-cheer-title" aria-live="polite">{n > 1 ? '全員元気！' : '元気になった！'}<small lang="en">{n > 1 ? `All ${n} healed!` : 'Healed!'}</small></p>
      <div className="bc-cheer-row" data-count={n}>{cheer.bugs.map((bug, i) => <CheerBug key={bug.id} bug={bug} i={i} />)}</div>
      <p className="bc-cheer-bill" data-test="bc-cheer-bill">{cheer.cost ? `$${cheer.cost}` : '無料'}<small lang="en">{cheer.cost ? (cheer.each ? `Paid · ${cheer.paid} × $${cheer.each}` : `Paid · ${cheer.paid} ${cheer.paid === 1 ? 'bug' : 'bugs'}`) : 'No charge'}</small></p>
      <span className="bc-op-next" aria-hidden="true">▼</span>
    </div>
  );
}

function TonicReceipt({ tonic }) {
  const Line = ({ k, v, className = '' }) => <div className={`bc-rrow ${className}`}><span><span lang="ja">{k.ja}</span> <small>{k.en}</small></span><b>{v}</b></div>;
  return (
    <div className="bc-receipt" data-test="bc-tonic-receipt" lang="en">
      <h2><span lang="ja">{RECEIPT.title.ja}</span> <small>{RECEIPT.title.en}</small></h2>
      <Line k={TONIC_RECEIPT.ingredients} v={`${tonic.donor.name} (Lv ${tonic.donor.level})`} />
      <Line k={TONIC_RECEIPT.extraction} v={RECEIPT.included.en} />
      <Line k={TONIC_RECEIPT.shell} v={RECEIPT.free.en} />
      <Line k={RECEIPT.hush} v={RECEIPT.included.en} />
      <Line k={TONIC_RECEIPT.fed} v={`${tonic.fed}%`} />
      <Line k={TONIC_RECEIPT.xp} v={`+${tonic.xp} XP · ${tonic.name}`} className="total" />
      <p className="bc-rfoot"><span lang="ja">{RECEIPT.foot.ja}</span> {RECEIPT.foot.en}</p>
    </div>
  );
}

/** The Tonic aftermath: recipient glowing, exact XP gained, Fed 100%, mood note, and level jumps. */
function TonicMoment({ tonic, before, after, held }) {
  const afterMoves = after?.abilities || movesFor(tonic.species, tonic.levelAfter, before?.legacyAbilities || 0, after?.evo || before?.evo || 0);
  const learned = afterMoves.filter((m) => m.unlocked && m.level > tonic.levelBefore).map((m) => m.name);
  return (
    <div className="bc-moment bc-moment-tonic" data-test="bc-tonic-reveal" lang="en">
      <p className="bc-tonic-badge">+{tonic.xp} XP{tonic.affinity?.label ? ` · ${tonic.affinity.label}` : ''}</p>
      <div className="bc-moment-pair">
        <figure className="now"><Still species={tonic.species} style={after?.style || before?.style} level={tonic.levelAfter} label={`${tonic.name}, Lv ${tonic.levelAfter}`} /></figure>
      </div>
      <p className="bc-moment-name"><span lang="ja">{tonic.name}ちゃん、つやつや。</span><small>{tonic.name} drank the bowl clean.</small></p>
      <dl className="bc-moment-stats" data-test="bc-tonic-stats">
        <div><dt>Level</dt><dd>{tonic.levelAfter > tonic.levelBefore ? `${tonic.levelBefore} → ${tonic.levelAfter}` : `Lv ${tonic.levelAfter}`}</dd></div>
        <div><dt>Fed</dt><dd>100%</dd></div>
        {tonic.moodDelta !== 0 && <div><dt>Mood</dt><dd>{tonic.moodDelta} (same species)</dd></div>}
        {learned.length > 0 && <div><dt>New move</dt><dd>{learned.join(', ')}</dd></div>}
        <div><dt>Today</dt><dd>{tonic.tonicsToday}/{tonic.tonicMax}</dd></div>
      </dl>
      {held && <span className="bc-moment-hold" aria-hidden="true" />}
    </div>
  );
}

/** Consent screen before handing a spare bug over for Tonic extraction. */
function TonicConsent({ target, donor, busy, err, onYes, onNo }) {
  const p = tonicPreview(target, donor);
  const copy = tonicConsentFor(target, donor, p);
  if (!p || !copy) return null;
  return (
    <div className="bc-op bc-consent" data-test="bc-tonic-consent" role="dialog" aria-label={copy.title} lang="en" onClick={(e) => e.stopPropagation()}>
      <div className="bc-tonic-pair">
        <figure className="bc-tonic-fig bc-tonic-fig-gone">
          <Still species={donor.species} style={donor.style} level={donor.level} size={96} label={`${donor.name}, sacrificed`} />
          <figcaption><b>{donor.name}</b><small className="bc-tonic-tag-gone">Gone forever</small></figcaption>
        </figure>
        <span className="bc-moment-arrow" aria-hidden="true">→</span>
        <figure className="bc-tonic-fig bc-tonic-fig-drink">
          <Still species={target.species} style={target.style} level={p.levelAfter} size={96} label={`${target.name}, drinks tonic`} />
          <figcaption><b>{target.name}</b><small className="bc-tonic-tag-xp">+{p.xp} XP</small></figcaption>
        </figure>
      </div>
      <h2 className="bc-consent-title">{copy.title}</h2>
      <p className="bc-consent-cost">
        {copy.teamWarn && <small className="bc-tonic-team-warn">{copy.teamWarn}</small>}
        <b>+{p.xp} XP</b> to {target.name} ({p.levelAfter > p.levelBefore ? `Lv ${p.levelBefore} → Lv ${p.levelAfter}` : `Lv ${p.levelBefore}`})
        <small>{p.affinity?.label ? `${p.affinity.label} · ` : ''}Fills Fed to 100%{p.moodDelta ? ` · ${p.moodDelta} Mood (it knows what that was)` : ''}</small>
        <small>{TONIC.warn.en}</small>
      </p>
      {err && <p className="bc-consent-err" role="alert">{err}</p>}
      <div className="bc-consent-acts">
        <button type="button" className="bc-choice" onClick={onYes} disabled={busy} data-test="bc-tonic-confirm">{busy ? '…' : copy.confirm}</button>
        <button type="button" className="bc-choice ghost" onClick={onNo} disabled={busy} data-test="bc-tonic-no">Not now</button>
      </div>
    </div>
  );
}

/** The specialist's second trade behind the curtain: pick who drinks, and pick a bug to sacrifice for the bowl. */
function TonicCounter({ b, initialBugId = null, onPickBug, onPickDonor, onClose }) {
  const bugs = (b?.stable?.bugs || []).filter((x) => x.stage === 'creature');
  const openBoutBornAt = b?.openBout?.petBornAt || null;
  const [pickId, setPickId] = useState(() => (
    bugs.find((x) => x.id === initialBugId)
    || bugs.find((x) => !cannotTonicTarget(x))
    || bugs.find((x) => x.partner)
    || bugs[0]
  )?.id ?? null);
  const target = bugs.find((x) => x.id === pickId) || bugs[0] || null;
  const targetWhy = target ? (b?.live ? 'Finish your live fight first.' : cannotTonicTarget(target)) : TONIC.noTarget.en;
  const { farmSpares, barnSpares, total } = tonicGroupsFor(b?.stable, target?.id ?? null, openBoutBornAt);
  const renderRow = (d) => {
    const donorWhy = b?.live ? 'Finish your live fight first.' : cannotTonicDonor(d);
    const p = target ? tonicPreview(target, d) : null;
    const disabled = !target || !!targetWhy || !!donorWhy || !p;
    return (
      <div className="bc-part bc-tonic-row" key={d.id} data-test="bc-tonic-row">
        <div className="bc-tonic-donor">
          <Still species={d.species} style={d.style} level={d.level} size={72} className="bc-tonic-thumb" />
          <div>
            <b>{d.shiny ? '✦ ' : ''}{d.name} <small>· Lv {d.level} · {d.partner ? <span className="bc-tonic-partner-tag">★ Partner</span> : d.whereLabel}</small></b>
            {donorWhy ? <p>{donorWhy}</p>
              : targetWhy ? <p>Pick a bug ready to drink above.</p>
                : p ? <p><span className="bc-tonic-gain"><b>{target.name} gets +{p.xp} XP</b>{p.levelAfter > p.levelBefore ? ` (Lv ${p.levelBefore} → Lv ${p.levelAfter})` : ''}</span>{p.affinity?.label ? ` · ${p.affinity.label}` : ''}{p.moodDelta ? ` · ${p.moodDelta} Mood` : ''}</p>
                  : null}
          </div>
        </div>
        <button
          type="button"
          className="bc-choice ghost bc-sacrifice-btn"
          disabled={disabled}
          aria-label={target && p ? `Sacrifice ${d.name} so ${target.name} gets +${p.xp} XP` : `Sacrifice ${d.name}`}
          onClick={() => onPickDonor(target, d)}
          data-test="bc-tonic-pick"
        >
          {disabled ? '—' : 'Sacrifice'}
        </button>
      </div>
    );
  };
  return (
    <div className="bc-counter" data-test="bc-tonic-counter" role="dialog" aria-label={TONIC.title.en} lang="en" onClick={(e) => e.stopPropagation()}>
      <h2><span lang="ja">{TONIC.heading.ja}</span> <small>{TONIC.heading.en}</small></h2>
      <p className="bc-counter-note bc-tonic-intro"><span className="bc-tonic-ja" lang="ja">{TONIC.hand.ja}</span><span>{TONIC.hand.en} <b>{TONIC.rule.en}</b></span></p>
      <div className="bc-tonic-section">
        <h3 className="bc-tonic-step"><span>{TONIC.stepDrink.en}</span> <small>{TONIC.stepDrinkSub.en}</small></h3>
        {!bugs.length ? <p className="bc-counter-note" role="status">{TONIC.noTarget.en}</p> : <>
          <div className="bc-counter-pick bc-tonic-targets" role="group" aria-label="Who drinks the tonic" data-test="bc-tonic-targets">
            {bugs.map((x) => {
              const why = cannotTonicTarget(x);
              return (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={x.id === target?.id}
                  className={`bc-choice ${x.id === target?.id ? 'bc-tonic-target-on' : 'ghost'}${why ? ' bc-tonic-target-dim' : ''}`}
                  onClick={() => { setPickId(x.id); onPickBug?.(x.id); }}
                  data-test="bc-tonic-target"
                >
                  {x.partner ? '★ ' : ''}{x.name} · Lv {x.level}
                </button>
              );
            })}
          </div>
          {target && (
            <div className={`bc-tonic-drinker${targetWhy ? ' blocked' : ''}`} role="status" data-test="bc-tonic-drinker">
              <Still species={target.species} style={target.style} level={target.level} size={80} className="bc-tonic-drinker-thumb" />
              <div>
                <b>{target.partner ? '★ ' : ''}{target.name} <small>· Lv {target.level}</small></b>
                <p>{targetWhy || `At the dish · ${target.tonicsToday || 0}/${target.tonicMax || TONIC_DAILY_MAX} bowls today`}</p>
              </div>
            </div>
          )}
        </>}
      </div>
      <div className="bc-tonic-section">
        <h3 className="bc-tonic-step bc-tonic-step-danger"><span>{TONIC.stepSacrifice.en}</span> <small>{TONIC.stepSacrificeSub.en}</small></h3>
        {!total ? <p className="bc-counter-note" data-test="bc-tonic-none"><span lang="ja">{TONIC.none.ja}</span> <small>{TONIC.none.en}</small></p>
          : farmSpares.length > 0 ? <>
            <p className="bc-tonic-group">{TONIC.groupFarm.en} ({farmSpares.length})</p>
            {farmSpares.map(renderRow)}
            {barnSpares.length > 0 && <>
              <p className="bc-tonic-group bc-tonic-group-warn">{TONIC.groupBarn.en}</p>
              {barnSpares.map(renderRow)}
            </>}
          </>
            : <>
              <p className="bc-tonic-group bc-tonic-group-warn">{TONIC.noFarmNote.en}</p>
              {barnSpares.map(renderRow)}
            </>}
      </div>
      <button type="button" className="bc-choice ghost bc-close-btn" onClick={onClose} data-test="bc-tonic-close" title={TONIC.close.en}><span lang="ja">{TONIC.close.ja}</span> <small lang="en">{TONIC.close.en}</small></button>
    </div>
  );
}

/** The specialist's visit: four still panels, the receipt, then the curtain opens. Tap (or Enter) to go on. */
function Operation({ op, pen, en, onNext, now }) {
  const P = op.panels, evolved = op.r?.evolved, tonic = op.r?.tonic;
  const shown = op.r || op.news ? op.step : Math.min(op.step, P.length - 1);
  const newPen = op.subject || op.r?.stable?.bugs.find((bug) => bug.id === (evolved?.id ?? tonic?.id)) || pen;
  const held = shown > P.length && now - (op.momentAt || 0) < MOMENT_HOLD_MS;
  const cap = P[shown];
  const showEn = en || op.news || evolved?.copy || !!tonic;
  return (
    <div className="bc-op" data-test="bc-op" data-step={shown} role="button" tabIndex={0} aria-label="Next"
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNext(); } }}>
      {shown < P.length && <>
        <Panel key={shown} cap={cap} i={shown} />
        <p className="bc-cap" aria-live="polite">{cap.ja}{showEn && <small lang="en">{cap.en}</small>}</p>
      </>}
      {shown === P.length && evolved && <Receipt evolved={evolved} />}
      {shown === P.length && tonic && <TonicReceipt tonic={tonic} />}
      {shown > P.length && evolved && <Moment evolved={evolved} before={op.before || newPen} after={newPen} held={held} />}
      {shown > P.length && tonic && <TonicMoment tonic={tonic} before={op.before || newPen} after={newPen} held={held} />}
      {!held && <span className="bc-next bc-op-next" aria-hidden="true">{op.waiting ? '…' : '▼'}</span>}
    </div>
  );
}

/** His parts counter: a price list for any evolved bug you keep. Buying asks twice; a bought part fits straight on. */
function Counter({ bugs = [], initialBugId = null, onPickBug, en, onClose }) {
  const [v, setV] = useState(null);
  const [sure, setSure] = useState(null); // the part whose price was tapped once
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const evolved = bugs.filter((x) => x.stage === 'creature' && x.evo > 0);
  const [pickId, setPickId] = useState(() => (evolved.find((x) => x.id === initialBugId) || evolved.find((x) => x.partner) || evolved[0])?.id ?? null);
  const target = evolved.find((x) => x.id === pickId) || evolved[0] || null;
  useEffect(() => { api('GET', '/shop').then(setV).catch((e) => setErr(e.message)); }, []);
  const run = (path, body) => { setBusy(true); setErr(''); api('POST', path, body).then((r) => { setV(r); setSure(null); refreshSession(); }).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
  const parts = v?.items.filter((x) => x.cat === 'parts') || [];
  const on = target ? v?.bugEq?.[target.id]?.part : null;
  const holdersOf = (x) => evolved.filter((b) => b.id !== target?.id && v?.bugEq?.[b.id]?.part === x.id);
  const hasSpare = (x) => (v?.own?.[x.id] || 0) - holdersOf(x).length - (on === x.id ? 1 : 0) > 0;
  const dollars = (n) => `$${n.toLocaleString('en-US')}`;
  return (
    <div className="bc-counter" data-test="bc-counter" role="dialog" aria-label={COUNTER.title.en} lang="en" onClick={(e) => e.stopPropagation()}>
      <h2><span lang="ja">{COUNTER.title.ja}</span> <small>{COUNTER.title.en}</small></h2>
      <p className="bc-counter-note"><span lang="ja">{COUNTER.hand.ja}</span>{en && <small> {COUNTER.hand.en}</small>}</p>
      {evolved.length > 1 && (
        <div className="bc-counter-pick" role="group" aria-label="Evolved bug" data-test="bc-counter-pick">
          {evolved.map((b) => <button key={b.id} type="button" className={`bc-choice ${b.id === target?.id ? '' : 'ghost'}`} onClick={() => { setPickId(b.id); onPickBug?.(b.id); setSure(null); }} data-test="bc-counter-bug">{b.partner ? '★ ' : ''}{b.name}</button>)}
        </div>
      )}
      {!target ? <p className="bc-counter-note" data-test="bc-counter-none"><span lang="ja">{COUNTER.none.ja}</span> <small>{COUNTER.none.en}</small></p> : <>
        {!target.partner && <p className="bc-counter-note">{target.name} is in a stall — parts work in the Acid Mines while {target.name} is your ★ Partner.</p>}
        {parts.map((x) => {
          const from = holdersOf(x), spare = hasSpare(x);
          return (
            <div className="bc-part" key={x.id} data-test="bc-part">
              <div><b>{x.emoji} {x.name}</b>{on === x.id && <small data-test="bc-part-on"> · on {target.name}</small>}<p>{x.desc}</p></div>
              {on === x.id ? <button className="bc-choice ghost" disabled={busy} onClick={() => run('/shop/equip', { id: null, slot: 'part', bug: target.id })}>Take off</button>
                : (v.own[x.id] && (spare || from.length > 0)) ? <button className="bc-choice" disabled={busy} onClick={() => run('/shop/equip', { id: x.id, bug: target.id })}>{spare ? 'Fit' : `Move from ${from[0].name}`}</button>
                  : sure === x.id ? <button className="bc-choice" disabled={busy} onClick={() => run('/shop/buy', { id: x.id, confirm: true, equip: true, bug: target.id })} data-test="bc-part-confirm">Pay {dollars(x.price)}</button>
                    : <button className="bc-choice ghost" disabled={busy || x.price > v.bankroll} onClick={() => setSure(x.id)} data-test="bc-part-buy">{dollars(x.price)}</button>}
            </div>
          );
        })}
        {v && <p className="bc-counter-note"><span lang="ja">{COUNTER.one.ja}</span> <small>{COUNTER.one.en} You have {dollars(Math.floor(v.bankroll))}.</small></p>}
      </>}
      {err && <p className="bc-counter-note" role="alert">{err}</p>}
      <button className="bc-choice ghost" onClick={onClose} data-test="bc-counter-close" title={COUNTER.close.en}>{COUNTER.close.ja}{en && <small lang="en"> {COUNTER.close.en}</small>}</button>
    </div>
  );
}

/** Typewriter text: tap once to finish the line, again to go on. */
function useTyped(text, speed = 34) {
  const [n, setN] = useState(0);
  useEffect(() => { setN(0); }, [text]);
  useEffect(() => {
    if (!text || n >= text.length) return undefined;
    const id = setTimeout(() => setN((k) => k + 1), speed);
    return () => clearTimeout(id);
  }, [text, n]);
  return [text ? text.slice(0, n) : '', !text || n >= text.length, () => setN(text ? text.length : 0)];
}

export default function BugCenter() {
  const [b, setB] = useState(null);
  const [err, setErr] = useState('');
  const { me } = useSession();
  const [en, setEnOn] = useState(() => loadEn(globalThis.localStorage, me?.id)); // 訳, remembered per player
  useEffect(() => { setEnOn(loadEn(globalThis.localStorage, me?.id)); }, [me?.id]);
  const setEn = (on) => { setEnOn(on); saveEn(globalThis.localStorage, me?.id, on); };
  const [consent, setConsent] = useState(null); // the English bill screen before the specialist: { panels, donor, busy, err }
  const [tonicConsent, setTonicConsent] = useState(null); // { target, donor, busy, err }
  const [, setTick] = useState(0); // re-renders the evolution moment once its hold is over
  const [sound, setSound] = useState(() => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; } });
  // talk: null (looking around) | { lines, i, mode: 'talk' | 'ask' | 'heal' }
  const [talk, setTalk] = useState(null);
  const [op, setOp] = useState(null); // the specialist's visit: { step, r (the server's answer, once billed), waiting }
  const partsEntry = (() => {
    const q = new URLSearchParams(window.location.search);
    const bug = Number(q.get('bug'));
    return { open: q.get('parts') === '1', tonic: q.get('tonic') === '1', bug: Number.isFinite(bug) && bug > 0 ? bug : null, from: q.get('from') || null, area: q.get('area') || null };
  })();
  const [counter, setCounter] = useState(partsEntry.open); // his parts counter is open
  const [tonicOpen, setTonicOpen] = useState(partsEntry.tonic && !partsEntry.open); // his tonic reduction counter is open
  const [pickedBugId, setPickedBugId] = useState(partsEntry.bug);
  const [lit, setLit] = useState(false);
  const [pod, setPod] = useState(false);
  const [cheer, setCheer] = useState(null); // the all-healed moment: { bugs, cost, paid, each, lines }
  const fit = useRef(null); const [box, setBox] = useState({ w: 0, h: 0, H: H0 });
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { try { localStorage.setItem(SOUND_KEY, sound ? '1' : '0'); } catch { /* private */ } }, [sound]);
  useEffect(() => {
    document.title = "バグセンター · Buffalo Bill's Academy";
    api('GET', '/barn').then(setB).catch((e) => setErr(e.message));
  }, []);
  const busyRef = useRef(false);
  busyRef.current = !!(talk || op || cheer || consent || tonicConsent);
  // A tab left open through a mine shift would otherwise keep a stale healthy barn view and offer a normal heal.
  useEffect(() => {
    const refresh = () => {
      if (busyRef.current) return;
      api('GET', '/barn').then(setB).catch(() => {});
    };
    const onVis = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  useEffect(() => {
    if (!tonicConsent && !tonicOpen && !counter) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (tonicConsent) { if (!tonicConsent.busy) setTonicConsent(null); return; }
      if (tonicOpen) { setTonicOpen(false); return; }
      if (counter) setCounter(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tonicConsent, tonicOpen, counter]);
  useLayoutEffect(() => {
    const el = fit.current; if (!el) return undefined;
    const on = () => {
      const cw = el.clientWidth, ch = el.clientHeight; if (!cw || !ch) return;
      const H = Math.round(Math.max(H0, Math.min(176, (W * ch) / cw)));
      const k = Math.min(cw / W, ch / H); setBox({ w: Math.floor(W * k), h: Math.floor(H * k), H });
    };
    on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect();
  }, [b !== null]);
  const bugs = b?.stable?.bugs || [];
  const pen = bugs.find((bug) => bug.sick) || bugs.find((bug) => bug.taken) || bugs.find((bug) => bug.fainted) || bugs.find((bug) => bug.hurt && bug.stage === 'creature') || b?.pen || null;
  const line = talk ? talk.lines[talk.i] : null;
  const [typed, full, finish] = useTyped(line?.ja || '');
  const start = () => {
    if (talk) return;
    const g = greetingFor(b), plan = g.kind === 'news' ? null : healPlan(b);
    // Two or more knocked out: everyone is seen together, one question, the whole bill up front (one bug keeps its yes/no).
    if (plan?.bugs.length > 1) { setTalk({ lines: greetingAll(plan), i: 0, mode: 'talk', kind: 'all', plan }); return; }
    setTalk({ lines: g.lines, i: 0, mode: 'talk', kind: g.kind, news: g.news || null });
  };
  const next = () => {
    if (!talk || talk.mode === 'heal') return;
    if (!full) return finish();
    if (line.ask || line.pick || line.choices) return; // waiting for an answer
    if (line.call && talk.kind === 'news') {
      const evolved = newsAsEvolved(talk.news);
      const subject = bugs.find((bug) => bug.id === talk.news?.id) || bugs.find((bug) => bug.species === talk.news?.species) || null;
      setTalk(null);
      setOp({ step: 0, r: { evolved }, panels: PANELS, news: true, subject });
      return;
    }
    if (line.call) { setTalk(null); setConsent({ panels: pen?.taken ? PANELS2 : PANELS }); return; }
    if (line.end || talk.i + 1 >= talk.lines.length) { setTalk(null); return; }
    setTalk({ ...talk, i: talk.i + 1 });
  };
  // The bill was taken on the consent screen's button (agree, below); the panels, receipt and moment only tell the story.
  // A news recap already has the receipt payload and never calls /barn/heal.
  const agree = () => {
    if (!consent || consent.busy) return;
    const c = consent, quote = !c.donor ? pen?.specialist?.bill?.took : undefined;
    setConsent({ ...c, busy: true, err: '' });
    api('POST', '/barn/heal', healRequest(pen, { specialist: true, donor: c.donor?.id, quote }))
      .then((r) => { setConsent(null); setOp({ step: 0, r, panels: c.panels, before: pen }); refreshSession(); })
      .catch((e) => {
        if (e.code === 'bill_changed') { api('GET', '/barn').then((view) => { setB(view); setConsent({ ...c, busy: false, err: e.message }); }).catch(() => setConsent({ ...c, busy: false, err: e.message })); return; }
        setConsent(null); setTalk({ lines: [OOPS(e.message)], i: 0, mode: 'talk' });
      });
  };
  const decline = () => {
    if (!consent || consent.busy) return;
    const c = consent;
    setConsent({ ...c, busy: true, err: '' });
    api('POST', '/barn/heal', healRequest(pen, { decline: true }))
      .then((r) => {
        setConsent(null); setB(r); refreshSession();
        const patient = r.stable?.bugs.find((bug) => bug.id === pen?.id) || r.pen;
        setTalk({ lines: done(patient, true, 0), i: 0, mode: 'talk' });
      })
      .catch((e) => { setConsent(null); setTalk({ lines: [OOPS(e.message)], i: 0, mode: 'talk' }); });
  };
  const agreeTonic = () => {
    if (!tonicConsent || tonicConsent.busy) return;
    const tc = tonicConsent;
    setTonicConsent({ ...tc, busy: true, err: '' });
    api('POST', '/barn/tonic', { bug: tc.target.id, donor: tc.donor.id })
      .then((r) => { setTonicConsent(null); setTonicOpen(false); setOp({ step: 0, r, panels: TONIC_PANELS, before: tc.target }); refreshSession(); })
      .catch((e) => {
        if (e.status === 409) { api('GET', '/barn').then(setB).catch(() => {}); }
        setTonicConsent({ ...tc, busy: false, err: e.message });
      });
  };
  const opNext = () => {
    if (!op || op.waiting) return;
    const P = op.panels;
    if (op.step < P.length - 1) {
      if (sound && op.r?.tonic && (op.step === 0 || op.step === 1)) whisk();
      else if (sound && !op.r?.tonic && op.step >= 1) drill();
      setOp({ ...op, step: op.step + 1 });
      return;
    }
    if (op.step === P.length - 1) { if (op.r || op.news) setOp({ ...op, step: P.length }); return; }
    if (op.step === P.length) { if (sound) healChime(); setOp({ ...op, step: op.step + 1, momentAt: Date.now() }); later(() => setTick((n) => n + 1), MOMENT_HOLD_MS + 20); return; }
    if (Date.now() - (op.momentAt || 0) < MOMENT_HOLD_MS) return; // the moment holds; a tap-through cannot skip it
    if (op.news) {
      // Ack only after the reveal, so backing out mid-recap leaves the news pending.
      setOp({ ...op, waiting: true });
      api('POST', '/barn/evo-news/ack').then((view) => {
        setB(view);
        refreshSession();
        setOp(null);
        setTalk({ lines: newsAfter(op.r?.evolved || talk?.news), i: 0, mode: 'talk' });
      }).catch((e) => { setOp({ ...op, waiting: false }); setTalk({ lines: [OOPS(e.message)], i: 0, mode: 'talk' }); });
      return;
    }
    if (op.r?.tonic) {
      const { tonic, ...view } = op.r;
      setB(view); setOp(null); setTalk({ lines: tonicAfter(tonic), i: 0, mode: 'talk' });
      return;
    }
    const { healed: _h, cost: _c, evolved, ...view } = op.r;
    setB(view); setOp(null); setTalk({ lines: after(evolved), i: 0, mode: 'talk' });
    // Seen through to the end: no "evolved!" note waiting in the Barn for this one.
    api('POST', '/barn/evo-news/ack', { bug: evolved.id }).then(() => refreshSession()).catch(() => {});
  };
  const heal = async (pay) => {
    setTalk({ lines: [WAIT], i: 0, mode: 'heal' });
    setPod(true); if (sound) podBlip();
    const t0 = Date.now();
    let r = null, failed = null;
    const call = api('POST', '/barn/heal', healRequest(pen, { pay: !!pay })).then((x) => { r = x; }).catch((e) => { failed = e; });
    later(() => { setLit(true); if (sound) healChime(); }, 700);
    await call;
    const wait = Math.max(0, 3300 - (Date.now() - t0));
    later(() => {
      setLit(false); setPod(false);
      if (failed && (failed.code === 'specialist_required' || (failed.status === 409 && /specialist/i.test(failed.message || '')))) {
        api('GET', '/barn').then((view) => {
          setB(view);
          const g = greetingFor(view);
          setTalk({ lines: g.lines, i: 0, mode: 'talk', kind: g.kind, news: g.news || null });
        }).catch((e) => setTalk({ lines: [OOPS(e.message)], i: 0, mode: 'talk' }));
        return;
      }
      if (failed) { setTalk({ lines: [OOPS(failed.message)], i: 0, mode: 'talk' }); return; }
      const { healed, cost, ...view } = r; setB(view);
      const patient = view.stable?.bugs.find((bug) => bug.id === pen?.id) || view.pen;
      setTalk({ lines: done(patient, healed, cost), i: 0, mode: 'talk', flushed: isSteezePatient(patient) });
    }, wait);
  };
  // One tap for the whole waiting room (POST /barn/heal-all). `total` is what the button said: the server never bills more.
  const healEveryone = async (kind) => {
    const plan = talk?.plan; if (!plan) return;
    setTalk({ lines: [WAIT], i: 0, mode: 'heal' });
    setPod(true); if (sound) podBlip();
    const t0 = Date.now();
    let r = null, failed = null;
    const call = api('POST', '/barn/heal-all', healAllRequest(plan, kind)).then((x) => { r = x; }).catch((e) => { failed = e; });
    later(() => { setLit(true); if (sound) healChime(); }, 700);
    await call;
    later(() => {
      setLit(false); setPod(false);
      if (failed?.status === 409) { // the bill or the waiting room changed: show the new one
        api('GET', '/barn').then((view) => { setB(view); const next = healPlan(view); setTalk(next ? { lines: greetingAll(next), i: 0, mode: 'talk', kind: 'all', plan: next } : { lines: greetingFor(view).lines, i: 0, mode: 'talk' }); })
          .catch((e) => setTalk({ lines: [OOPS(e.message)], i: 0, mode: 'talk' }));
        return;
      }
      if (failed) { setTalk({ lines: [OOPS(failed.message)], i: 0, mode: 'talk' }); return; }
      const { healedAll = [], cost = 0, waiting = [], ...view } = r; setB(view); refreshSession();
      const shown = healedAll.map((h) => view.stable?.bugs.find((bug) => bug.id === h.id) || h);
      const flushed = shown.some(isSteezePatient);
      const lines = allHealed(shown, cost, waiting);
      if (!healedAll.length) { setTalk({ lines, i: 0, mode: 'talk', flushed }); return; }
      const paidIds = new Set(healedAll.filter((h) => h.paid).map((h) => h.id));
      const paidBugs = plan.paid.filter((b) => paidIds.has(b.id));
      const firstCost = paidBugs[0]?.healCost || 0;
      const each = paidBugs.length && paidBugs.every((b) => b.healCost === firstCost) ? firstCost : 0;
      setTalk(null); setCheer({ bugs: shown, cost, paid: paidIds.size, each, lines, flushed });
    }, Math.max(0, 3300 - (Date.now() - t0)));
  };
  const cheerNext = () => { const lines = cheer?.lines; const flushed = !!cheer?.flushed; setCheer(null); if (lines) setTalk({ lines, i: 0, mode: 'talk', flushed }); };
  const plan = !talk && !op && !cheer && !consent && !tonicConsent ? healPlan(b) : null;
  if (!b) return <div className="screen bc"><div className="bc-loading muted">{err ? <p role="alert">{err}</p> : 'いらっしゃいませ…'}</div></div>;
  const portrait = talk && talk.mode !== 'heal';
  return (
    <div className="screen bc" data-test="bug-center" lang="ja">
      <div className="bc-fit" ref={fit}>
        <div className={`bc-scene${op || counter || tonicOpen || cheer || consent || tonicConsent ? ' bc-dark' : ''}`} style={{ width: box.w, height: box.h, '--u': `${box.w / W}px` }} onClick={consent || tonicConsent ? undefined : counter ? () => setCounter(false) : tonicOpen ? () => setTonicOpen(false) : talk ? next : op ? opNext : cheer ? cheerNext : undefined}>
          <Room H={box.H} lit={lit} pod={pod} bow={talk?.mode === 'heal'} flushed={!!talk?.flushed} en={en} onNurse={(e) => { e.stopPropagation(); if (consent || tonicConsent) return; if (counter) { setCounter(false); return; } if (tonicOpen) { setTonicOpen(false); return; } if (cheer) cheerNext(); else if (talk) next(); else if (op) opNext(); else start(); }} />
          {plan && plan.bugs.length > 1 && <div className="bc-status" data-test="bc-status"><Dizzy size={22} label={`${plan.bugs.length} bugs fainted`} /> <span>{plan.bugs.length}匹：<b>ひんし</b></span>{en && <small lang="en">{plan.bugs.length} fainted</small>}</div>}
          {cheer && <Cheer cheer={cheer} en={en} onNext={cheerNext} />}
          {!(plan && plan.bugs.length > 1) && !cheer && !consent && !tonicConsent && pen?.stage === 'creature' && pen.fainted && !talk && !op && <div className="bc-status" data-test="bc-status"><Dizzy size={22} label={`${pen.name} ${pen.sick ? 'is not well' : 'fainted'}`} /> <span>{pen.name}：<b>{pen.sick ? 'むらさき' : pen.taken ? 'おあずかり' : 'ひんし'}</b></span>{en && <small lang="en">{pen.sick ? 'purple' : pen.taken ? 'collected' : 'fainted'}</small>}</div>}
          {op && <Operation op={op} pen={pen} en={en} onNext={opNext} now={Date.now()} />}
          {consent && <Consent pen={pen} c={consent} onYes={agree} onDecline={decline} onNo={() => { setConsent(null); setTalk({ lines: [NO], i: 0, mode: 'talk' }); }} />}
          {tonicConsent && <TonicConsent target={tonicConsent.target} donor={tonicConsent.donor} busy={tonicConsent.busy} err={tonicConsent.err} onYes={agreeTonic} onNo={() => setTonicConsent(null)} />}
          {counter && <Counter bugs={bugs} initialBugId={pickedBugId} onPickBug={setPickedBugId} en={en} onClose={() => setCounter(false)} />}
          {tonicOpen && !tonicConsent && <TonicCounter b={b} initialBugId={pickedBugId} onPickBug={setPickedBugId} onPickDonor={(target, donor) => { setPickedBugId(target.id); setTonicConsent({ target, donor, busy: false, err: '' }); }} onClose={() => setTonicOpen(false)} />}
          {portrait && <div className="bc-talk" data-test="bc-dialogue">
            <img className={`bc-portrait${talk.flushed ? ' flushed' : ''}`} style={{ height: Math.round(Math.min(box.h * 1.04, (box.w * (box.w / box.h > 1.3 ? 0.5 : 0.98)) / 0.75)) }} src={talk.flushed ? PORTRAIT_FLUSHED : PORTRAIT} alt={`${NURSE.en}, the Bug Center nurse`} data-test="bc-portrait" data-flushed={talk.flushed ? '1' : undefined} draggable="false" />
            <div className="bc-box" role="dialog" aria-label={line.who === 'steeze' ? STEEZE_WHO.en : NURSE.en}>
              {line.who === 'steeze'
                ? <span className="bc-who bc-who-steeze" title={STEEZE_WHO.en} data-test="bc-who">{STEEZE_WHO.en}</span>
                : <span className="bc-who" title={NURSE.en} data-test="bc-who"><ruby>{NURSE.ja}<rt>{NURSE.kana}</rt></ruby></span>}
              <p className="bc-line" aria-live="polite">{typed}{full && !line.ask && !line.pick && !line.choices && <span className="bc-next" aria-hidden="true">▼</span>}</p>
              {(en || line.both) && full && <p className="bc-en" lang="en">{line.en}</p>}
              {line.pick && full && <div className="bc-ask bc-pick" data-test="bc-pick">
                {pen.donors.map((d) => {
                  const sp = donorPreview(pen.species, d.species);
                  return <button key={d.id} className="bc-choice bc-donor-btn" lang="en" onClick={(e) => { e.stopPropagation(); setTalk(null); setConsent({ panels: PANELS2, donor: d }); }} data-test="bc-donor"><span>{d.name} · Lv {d.level}</span>{sp && <small>{sp.short}</small>}</button>;
                })}
                <button className="bc-choice ghost" onClick={(e) => { e.stopPropagation(); setTalk({ lines: [NO], i: 0, mode: 'talk' }); }} data-test="bc-pick-no" title={PICK.not.en}>{PICK.not.ja}</button>
                <p className="bc-pick-warn"><span lang="ja">{PICK.warn.ja}</span> <span lang="en">{PICK.warn.en}</span></p>
              </div>}
              {line.choices && full && <div className="bc-ask bc-ask-all" data-test="bc-choices">
                {line.choices.map((c) => <button key={c.kind} className={`bc-choice${c.main ? '' : ' ghost'}`} lang="ja" title={c.en} data-test={`bc-heal-${c.kind}`}
                  onClick={(e) => { e.stopPropagation(); if (c.kind === 'no') setTalk({ lines: [talk.plan?.paid.length ? REST : NO], i: 0, mode: 'talk' }); else healEveryone(c.kind); }}>
                  {c.ja}{(en || c.kind !== 'no') && <small lang="en">{c.en}</small>}</button>)}
              </div>}
              {line.ask && full && <div className="bc-ask">
                <button className="bc-choice" onClick={(e) => { e.stopPropagation(); heal(line.pay); }} data-test="bc-yes" title="Yes">はい</button>
                <button className="bc-choice ghost" onClick={(e) => { e.stopPropagation(); setTalk({ lines: [line.pay ? REST : NO], i: 0, mode: 'talk' }); }} data-test="bc-no" title="No">いいえ</button>
              </div>}
            </div>
          </div>}
          {talk?.mode === 'heal' && <div className="bc-box bc-box-heal" data-test="bc-healing"><p className="bc-line">{typed}</p>{en && <p className="bc-en" lang="en">{line.en}</p>}</div>}
        </div>
      </div>
      <nav className="bc-bar">
        <button className="btn ghost small" onClick={() => navigate(partsEntry.open ? `/barn?tab=gear${pickedBugId ? `&bug=${pickedBugId}` : ''}` : partsEntry.from === 'circuit' ? barnUrl({ room: 'circuit', area: partsEntry.area }) : '/barn')} title={partsEntry.from === 'circuit' ? 'Back to the Circuit' : 'Back to the Barn'} data-test="bc-back">◀ 牧場へ{(en || partsEntry.open) && <small lang="en"> Barn</small>}</button>
        <button className="btn ghost small" onClick={() => { setTonicOpen(false); setCounter(!counter); }} disabled={!!talk || !!op || !!cheer || !!consent || !!tonicConsent} aria-pressed={counter} title="Parts counter" data-test="bc-parts">{COUNTER.title.ja}{(en || bugs.some((x) => x.evo > 0)) && <small lang="en"> {COUNTER.title.en}</small>}</button>
        <button className="btn ghost small" onClick={() => { setCounter(false); setTonicOpen(!tonicOpen); }} disabled={!!talk || !!op || !!cheer || !!consent || !!tonicConsent} aria-pressed={tonicOpen} title="Specialist tonic" data-test="bc-tonic">{TONIC.title.ja}{(en || (b?.stable?.farm?.length > 0)) && <small lang="en"> {TONIC.title.en}</small>}</button>
        <button className="btn" onClick={start} disabled={!!talk || !!op || !!cheer || !!consent || !!tonicConsent || counter || tonicOpen} title="Talk to the nurse" data-test="bc-talk">話しかける{en && <small lang="en"> Talk</small>}</button>
        <button className={`btn ghost small ${en ? 'on' : ''}`} onClick={() => setEn(!en)} aria-pressed={en} title="Show English" data-test="bc-en">訳</button>
        <button className="btn ghost small" onClick={() => setSound(!sound)} aria-pressed={sound} title="Jingle on/off">{sound ? '🔊' : '🔈'}</button>
      </nav>
    </div>
  );
}
