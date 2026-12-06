// Coach Deb Pugh's zero-risk Sparring Ring: step-by-step drills for the battle mechanics plus a free matchup lab.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BY_ID, ROSTER, LEVEL_CAP } from '../../../server/engine/creatures.js';
import { TYPES, typeOf, edge } from '../../../server/engine/bug-types.js';
import { line as fightLine } from '../../../server/engine/bout.js';
import {
  LOANERS,
  SPAR_LESSONS,
  armSparBluff,
  buildSparBoutView,
  createSparSession,
  fighterFromPen,
  pickDummyFor,
  stepSparSession,
} from '../../../server/engine/spar.js';
import Bout from './Bout.jsx';

const DONE_KEY = 'bba.sparDone';
const loadDone = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(DONE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};
const saveDone = (ids) => {
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...new Set(ids)])); } catch {}
};

export default function Spar({ b, reduced, sound, onSound, defaultBugId = null, Thumb }) {
  const realBugs = useMemo(
    () => (b?.stable?.bugs || []).filter((bug) => bug.stage === 'creature' && bug.species !== 'steeze'),
    [b?.stable?.bugs],
  );
  const pool = useMemo(() => [...realBugs, ...LOANERS], [realBugs]);

  const [doneDrills, setDoneDrills] = useState(loadDone);
  const [youId, setYouId] = useState(() => defaultBugId && pool.some((p) => p.id === defaultBugId) ? defaultBugId : (realBugs[0]?.id || LOANERS[0].id));
  const pickedPen = useMemo(() => pool.find((p) => p.id === youId) || LOANERS[0], [pool, youId]);

  const [youLevel, setYouLevel] = useState(() => pickedPen.level || 7);
  useEffect(() => { setYouLevel(pickedPen.level || 7); }, [pickedPen.id, pickedPen.level]);

  const [testLunch, setTestLunch] = useState(() => !!pickedPen.lunch);
  useEffect(() => { setTestLunch(!!pickedPen.lunch); }, [pickedPen.id, pickedPen.lunch]);

  const [startGrit, setStartGrit] = useState(false);
  const [autoClock, setAutoClock] = useState(false);

  const [dummySpec, setDummySpec] = useState(() => pickDummyFor(pickedPen.species, 'even', pickedPen.level || 7).species);
  const [dummyLevel, setDummyLevel] = useState(() => pickedPen.level || 7);

  const [session, setSession] = useState(null);
  const [boutView, setBoutView] = useState(null);
  const sessionRef = useRef(null);
  sessionRef.current = session;

  const syncView = (nextSession) => {
    setSession({ ...nextSession });
    setBoutView(buildSparBoutView(nextSession));
    if (nextSession.done && nextSession.drill) {
      setDoneDrills((prev) => {
        if (prev.includes(nextSession.drill)) return prev;
        const updated = [...prev, nextSession.drill];
        saveDone(updated);
        return updated;
      });
    }
  };

  const applyDummyPreset = (rel) => {
    const d = pickDummyFor(pickedPen.species, rel, dummyLevel);
    setDummySpec(d.species);
  };

  const youPreview = useMemo(() => fighterFromPen(pickedPen, {
    level: youLevel,
    lunch: testLunch ? (pickedPen.lunch || { name: 'Sugarcane Nub', heal: 12 }) : null,
  }), [pickedPen, youLevel, testLunch]);

  const dummyPreview = useMemo(() => fighterFromPen({
    species: dummySpec,
    name: `Sparring ${BY_ID[dummySpec]?.name.split(' ').pop() || 'Bug'}`,
    owner: 'Coach Deb Pugh',
    level: dummyLevel,
    condition: 85,
    gearBonus: 0,
    defenseBonus: 0,
  }), [dummySpec, dummyLevel]);

  const previewFav = useMemo(() => Math.round(fightLine(youPreview, dummyPreview) * 100), [youPreview, dummyPreview]);

  const startDrill = (drillId) => {
    const s = createSparSession({ drill: drillId });
    syncView(s);
  };

  const startFreeSpar = () => {
    const s = createSparSession({
      you: youPreview,
      them: dummyPreview,
      startGrit: startGrit ? 3 : 0,
      autoClock,
      seed: `spar:free:${Date.now()}`,
    });
    syncView(s);
  };

  useEffect(() => {
    if (!session?.autoClock || session.S?.over) return undefined;
    const id = setInterval(() => {
      const cur = sessionRef.current;
      if (!cur || !cur.autoClock || cur.S?.over) return;
      stepSparSession(cur);
      syncView(cur);
    }, 1500);
    return () => clearInterval(id);
  }, [session?.id, session?.autoClock, session?.S?.over]);

  const handleSparAct = (pickId) => {
    const cur = sessionRef.current;
    if (!cur || cur.S.over) return;
    stepSparSession(cur, pickId);
    syncView(cur);
  };

  const handleLine = (moves, extra) => {
    const cur = sessionRef.current;
    if (!cur || cur.S.over) return;
    if (extra?.bluff) {
      if (armSparBluff(cur)) syncView(cur);
      return;
    }
    cur.queue = Array.isArray(moves) ? moves.slice(0, 3) : [];
    syncView(cur);
  };

  const handleInspectMove = (moveId, surgeOn) => {
    const cur = sessionRef.current;
    if (!cur || cur.S.over) return;
    const nextMoveId = moveId || cur.selectedMove || 'basic';
    const nextSurge = !!surgeOn;
    if (cur.selectedMove === nextMoveId && !!cur.surge === nextSurge) return;
    cur.selectedMove = nextMoveId;
    cur.surge = nextSurge;
    setBoutView(buildSparBoutView(cur));
  };

  const handleReset = () => {
    const cur = sessionRef.current;
    if (!cur) return;
    if (cur.drill) startDrill(cur.drill);
    else startFreeSpar();
  };

  const nextDrillId = session?.drill
    ? SPAR_LESSONS[(SPAR_LESSONS.findIndex((d) => d.id === session.drill) + 1) % SPAR_LESSONS.length]?.id
    : null;
  const hasMoreDrills = !!(session?.drill && SPAR_LESSONS.findIndex((d) => d.id === session.drill) < SPAR_LESSONS.length - 1);

  const sparPool = useMemo(() => ROSTER.filter((x) => x.id !== 'steeze'), []);
  const relEdge = edge(typeOf(youPreview.species), typeOf(dummyPreview.species));

  return (
    <div className="spar" data-test="barn-spar">
      <div className="spar-head">
        <div>
          <h2 className="spar-title">Sparring Ring · Coach Deb Pugh</h2>
          <p className="small muted">Real combat math, zero stakes. No bug faints, no lunches are spent, and wait-for-you beats hold until you click.</p>
        </div>
        <span className="small num muted" data-test="spar-progress">{doneDrills.length}/{SPAR_LESSONS.length} drills</span>
      </div>

      <section className="spar-section" aria-label="Guided drills">
        <h3 className="spar-kicker">Drills</h3>
        <div className="spar-drills">
          {SPAR_LESSONS.map((lesson) => {
            const done = doneDrills.includes(lesson.id);
            return (
              <div key={lesson.id} className={`spar-drill${done ? ' done' : ''}`} data-test={`spar-drill-${lesson.id}`}>
                <div className="spar-drill-copy">
                  <b>{lesson.title}{done ? ' ✓' : ''}</b>
                  <span className="small muted">{lesson.tagline}</span>
                </div>
                <button type="button" className={`btn small${done ? ' ghost' : ''}`} onClick={() => startDrill(lesson.id)} data-test={`spar-start-${lesson.id}`}>
                  {done ? 'Replay' : 'Start drill'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="spar-section" aria-label="Free spar matchup lab">
        <h3 className="spar-kicker">Practice Matchup</h3>
        <div className="spar-lab">
          <div className="spar-col">
            <label className="small">
              Your corner
              <select value={youId} onChange={(e) => setYouId(e.target.value)} data-test="spar-you">
                {realBugs.length > 0 && (
                  <optgroup label="Your Barn (100% HP in spar)">
                    {realBugs.map((bug) => (
                      <option key={bug.id} value={bug.id}>
                        {bug.name} · Lv {bug.level} {TYPES[typeOf(bug.species)]?.name}{bug.fainted ? ' (fainted in stall)' : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Coach Loaners">
                  {LOANERS.map((loan) => (
                    <option key={loan.id} value={loan.id}>
                      {loan.name} · Lv {loan.level} {TYPES[typeOf(loan.species)]?.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <div className="spar-row-inline">
              <label className="small">
                Lv
                <input type="number" min={1} max={LEVEL_CAP} value={youLevel} onChange={(e) => setYouLevel(Math.max(1, Math.min(LEVEL_CAP, Number(e.target.value) || 1)))} data-test="spar-you-lv" />
              </label>
              <label className="small spar-check"><input type="checkbox" checked={testLunch} onChange={(e) => setTestLunch(e.target.checked)} data-test="spar-lunch-toggle" /> Lunch</label>
              <label className="small spar-check"><input type="checkbox" checked={startGrit} onChange={(e) => setStartGrit(e.target.checked)} data-test="spar-grit-toggle" /> 3/3 ⚡</label>
              <label className="small spar-check" title="Let turns tick automatically every 1.5s like PvP"><input type="checkbox" checked={autoClock} onChange={(e) => setAutoClock(e.target.checked)} data-test="spar-clock-toggle" /> Live clock</label>
            </div>
          </div>

          <div className="spar-col">
            <label className="small">
              Sparring dummy
              <select value={dummySpec} onChange={(e) => setDummySpec(e.target.value)} data-test="spar-dummy">
                {sparPool.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name} · {TYPES[typeOf(sp.id)]?.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="spar-row-inline">
              <label className="small">
                Lv
                <input type="number" min={1} max={LEVEL_CAP} value={dummyLevel} onChange={(e) => setDummyLevel(Math.max(1, Math.min(LEVEL_CAP, Number(e.target.value) || 1)))} data-test="spar-dummy-lv" />
              </label>
              <button type="button" className="btn small ghost" onClick={() => applyDummyPreset('weak')}>You beat</button>
              <button type="button" className="btn small ghost" onClick={() => applyDummyPreset('even')}>Even</button>
              <button type="button" className="btn small ghost" onClick={() => applyDummyPreset('strong')}>Beats you</button>
              <button type="button" className="btn small ghost" onClick={() => applyDummyPreset('mirror')}>Mirror</button>
            </div>
          </div>
        </div>

        <div className="spar-launch">
          <div className="spar-preview small">
            {Thumb && <Thumb bug={youPreview} />}
            <span>
              <b>{youPreview.name}</b> Lv {youLevel} ({TYPES[typeOf(youPreview.species)]?.name}) vs <b>{dummyPreview.name}</b> Lv {dummyLevel} ({TYPES[typeOf(dummyPreview.species)]?.name})
              {' · '}
              <span className="num">favoured {previewFav}%</span>
              {relEdge !== 0 && <> · <b>{relEdge > 0 ? 'TYPE EDGE (yours)' : 'type edge (theirs)'}</b></>}
            </span>
          </div>
          <button type="button" className="btn small" onClick={startFreeSpar} data-test="spar-start-free">Start practice spar</button>
        </div>
      </section>

      {boutView && (
        <Bout
          key={boutView.id}
          bout={boutView}
          reduced={reduced}
          sound={sound}
          onSound={onSound}
          onLine={handleLine}
          onSparAct={handleSparAct}
          onSparReset={handleReset}
          onSparNext={hasMoreDrills ? () => startDrill(nextDrillId) : undefined}
          onInspectMove={handleInspectMove}
          onClose={() => { setSession(null); setBoutView(null); }}
        />
      )}
    </div>
  );
}
