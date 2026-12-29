// Bunkmanji on a Shaft 7 shift: the drums behind the wall, the dig, and (once it is out) the hauntings.
// The browser paces them and draws them; the server decides what each one costs (server/mines.js, bunkmanjiHit).
import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { CurseFx, DigControl, Unearthed } from '../bunkmanji/CurseFx.jsx';
import { HAZARD_CUES } from '../bunkmanji/sounds.js';
import { HAZARD_MS, STRIKE_MS, TILE, bunkmanjiDrumGain, bunkmanjiSpot7, curseBlocked, curseDelayMs, nextHazard } from '../../../server/engine/bunkmanji.js';
import { shiftMaze } from '../../../server/engine/mine-tiers.js';

const hash = (text) => [...String(text)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** `guards()` returns the flags that hold the curse off (engine CURSE_GUARDS); `onState` takes the server's answer. */
export default function BunkmanjiShaft({ shift, sceneRef, audio, guards, onState, bugName, bug, still }) {
  const [view, setView] = useState(shift.bunkmanji || null);
  const [gain, setGain] = useState(0);
  const [atWall, setAtWall] = useState(false);
  const [digging, setDigging] = useState(false);
  const [unearthed, setUnearthed] = useState(false);
  const [haunt, setHaunt] = useState(null);
  const [problem, setProblem] = useState('');
  const spot = useRef(undefined);
  if (spot.current === undefined) spot.current = shift.training || (shift.shaft || '7') !== '7' || !shift.bunkmanji ? null : bunkmanjiSpot7(shiftMaze(shift), [...(shift.pools || []), shift.purplePool]);
  const live = useRef({});
  live.current = { view, guards, onState, bug, bugName };
  const run = useRef({ n: 0, wait: 0, delay: null, event: null, placed: null });

  useEffect(() => {
    const seed = hash(shift.shiftId);
    let last = performance.now();
    const drop = () => { run.current.event = null; run.current.wait = 0; run.current.delay = null; sceneRef.current?.endHaunt(); setHaunt(null); };
    const strike = async (e) => {
      e.sent = true;
      try {
        const state = await api('POST', '/mines/bunkmanji/hit', { shiftId: shift.shiftId, eventId: e.id, kind: e.kind });
        const result = state.bunkmanjiHit;
        if (result) {
          if (result.rescued) { sceneRef.current?.rescueHaunt(live.current.bug); audio?.bunkmanjiCue('rescue'); }
          audio?.bunkmanjiCue('hurt');
          if (e.kind === 'crazy_hunter') audio?.bunkmanjiCue('blunderbuss');
          if (run.current.event === e) setHaunt({ id: e.id, kind: e.kind, result, bug: live.current.bugName });
        }
        live.current.onState(state);
      } catch (err) {
        if (err.status === 409 && /lifted/.test(err.message)) setView((v) => ({ ...v, cursed: false }));
        if (run.current.event === e) drop();
      }
    };
    const id = setInterval(() => {
      const s = sceneRef.current, now = performance.now(), dt = Math.min(500, now - last);
      last = now;
      if (!s) return;
      const r = run.current, v = live.current.view;
      if (!v) return;
      if (spot.current && r.placed !== s) { s.setBunkmanji(spot.current, v.found); r.placed = s; }
      const flags = live.current.guards();
      const where = !v.found && spot.current ? s.bunkmanjiView() : null;
      const loud = where && !flags.moria && !flags.hall ? bunkmanjiDrumGain(where.dist) : 0;
      audio?.bunkmanjiDrums(loud, where?.right || 0, where?.ahead || 0);
      setGain(Math.round(loud * 20) / 20);
      setAtWall(!!where && where.dist < 2 && where.facing > 0.5 && !curseBlocked({ ...flags, horror: false, menu: flags.menu, bonding: flags.bonding }));
      if (!v.cursed || shift.training) return;
      const e = r.event;
      if (e) {
        const age = now - e.at;
        if (!e.sent && curseBlocked(flags)) return drop();
        if (!e.sent && age >= STRIKE_MS) strike(e);
        if (age >= HAZARD_MS + 300) { r.n++; drop(); }
        return;
      }
      if (curseBlocked(flags)) return;
      r.delay ??= curseDelayMs(r.n);
      r.wait += dt;
      if (r.wait < r.delay) return;
      const kind = nextHazard(r.n, seed);
      r.event = { id: `${shift.shiftId.slice(0, 40)}:${Date.now().toString(36)}`, kind, at: now, sent: false };
      s.startHaunt(kind);
      audio?.bunkmanjiCue(HAZARD_CUES[kind]);
      setHaunt({ id: r.event.id, kind, bug: live.current.bugName });
    }, 100);
    return () => { clearInterval(id); audio?.bunkmanjiDrums(0); };
  }, []);

  const dug = async () => {
    const s = sceneRef.current;
    if (!s || digging) return;
    setDigging(true);
    try {
      const res = await api('POST', '/mines/bunkmanji/found', { shiftId: shift.shiftId, x: s.pos.x / TILE, y: s.pos.y / TILE });
      audio?.bunkmanjiCue('burst');
      s.setBunkmanji(spot.current, true);
      run.current.n = 0; run.current.wait = 0; run.current.delay = null;
      setView(res.bunkmanji); setAtWall(false); setUnearthed(true); setTimeout(() => setUnearthed(false), 5000);
      refreshSession().catch(() => {});
    } catch (e) { setProblem(e.message); setTimeout(() => setProblem(''), 3000); }
    finally { setDigging(false); }
  };

  return (
    <>
      {gain > 0.12 && <div className="bk-drumring" data-test="bunkmanji-drums" style={{ '--gain': gain }} aria-hidden="true" />}
      {atWall && !view?.found && <DigControl onDone={dug} onPick={() => { audio?.bunkmanjiCue('dig'); }} busy={digging} />}
      {problem && <div className="bk-fx"><div className="bk-banner" role="alert"><span>{problem}</span></div></div>}
      <CurseFx haunt={haunt} still={still} />
      <Unearthed show={unearthed} />
    </>
  );
}
