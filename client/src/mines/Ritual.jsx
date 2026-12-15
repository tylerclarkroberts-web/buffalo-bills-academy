import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { reducedMotion } from '../themes/store.js';
import { preferences } from '../valley/preferences.js';
import { makeRitualScene } from './ritualScene.js';
import { ritualAudio } from './ritualAudio.js';
import { rememberRescue, scoutsFor, testimony } from './returnLine.js';
import { enterPress, movePress, pressTiming, seals } from './timePress.js';
import './ritual.css';

const duration = { ...pressTiming, collapse: 2.1, pull: 1.35, safe: 2.35, snatch: 2.3, pursuit: 3.2, fetch: 2.2, throw: 2.4, stomp: .85, rescue: 2.8, fall: 3.5 };
const place = { partner: 'Partner', stall: 'Barn', farm: 'GFR Farms' };
const detail = b => (b.rare ? 'Rare · ' : '') + 'Lv ' + b.level + ' · ' + place[b.where];
const price = n => n === 1 ? 'one bug' : n + ' bugs';

function Browse({ bugs, index, browse, disabled, progress }) {
  const bug = bugs[index];
  return <div className="rite-select">
    {bugs.length > 1 && <button disabled={disabled} aria-label="Previous bug" onClick={() => browse(-1)}>‹</button>}
    <div><strong>{bug.name}</strong><span>{detail(bug)}{progress && ' · ' + progress}{bugs.length > 1 && ' · ' + (index + 1) + '/' + bugs.length}</span></div>
    {bugs.length > 1 && <button data-test="ritual-forward" disabled={disabled} aria-label="Next bug" onClick={() => browse(1)}>›</button>}
  </div>;
}

function Names({ bugs }) {
  return <ul className="rite-names" aria-label="Permanent losses" tabIndex={0}>
    {bugs.map(b => <li key={b.id}><b>{b.name}</b> <small>{detail(b)}</small></li>)}
  </ul>;
}

// One continuous clock for camera movement, impact sounds and the hit target.
// Pausing a tab must never skip a shot or advance a choice for the player.
function Stage({ shot, still, onReady, onError, finish, claw, score, stones }) {
  const canvas = useRef(), state = useRef(), clock = useRef(0);
  useLayoutEffect(() => {
    state.current = { ...shot, elapsed: 0, finish };
    score.current?.cue(shot);
  }, [shot.phase, shot.stomps, shot.bug?.id, shot.speaker, shot.press]);
  useLayoutEffect(() => { state.current.finish = finish; });
  useEffect(() => {
    let scene, frame, last, dead = false;
    function paint(now) {
      if (dead) return;
      const s = state.current;
      if (!document.hidden) {
        const dt = Math.min(.12, (now - (last ?? now)) / 1000);
        clock.current += dt;
        s.elapsed += dt;
        try {
          const targets = scene.draw({ ...s, time: clock.current });
          const hit = targets?.claw;
          if (targets?.stones && s.projected !== targets.stones) {
            s.projected = targets.stones;
            targets.stones.forEach((area, i) => {
              if (stones.current[i]) Object.assign(stones.current[i].style, area);
            });
          }
          if (claw.current && hit) {
            claw.current.style.left = hit.x * 100 + '%';
            claw.current.style.top = hit.y * 100 + '%';
          }
          score.current?.tick(s);
        } catch { onError(); return; }
        const seconds = s.shaft7 && s.phase === 'approach' ? 2.7 : duration[s.phase];
        if (!s.done && seconds && s.elapsed >= (still && s.phase !== 'knock' ? .55 : seconds)) {
          s.done = true;
          s.finish();
        }
      }
      last = now;
      frame = requestAnimationFrame(paint);
    }
    try {
      scene = makeRitualScene(canvas.current, { still, shaft7: shot.shaft7, onError, onReady() {
        if (dead) return;
        frame = requestAnimationFrame(paint);
        onReady();
      } });
    } catch { onError(); }
    return () => { dead = true; cancelAnimationFrame(frame); scene?.dispose(); };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" />;
}

function useScore(ctx, sound, still, ready, shot) {
  const score = useRef();
  useEffect(() => {
    if (!sound || !ctx || !ready) return;
    try {
      const track = ritualAudio(ctx, preferences(), still);
      score.current = track;
      track.cue(shot);
      return () => { track.dispose(); score.current = null; };
    } catch { /* The ceremony still works without audio. */ }
  }, [ctx, sound, ready]);

  return score;
}

// The haul has already settled. This is still the walk through Shaft 7, with
// its pixel guide, before the player reaches the lift and sees their payslip.
export function GuideReturn({ miner, trip, sound, toggleSound, ctx, onDone }) {
  const [still] = useState(() => reducedMotion() || preferences().still);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState('approach');
  const [pulls, setPulls] = useState(0);
  const [landed, setLanded] = useState(false), [answered, setAnswered] = useState(false);
  const claw = useRef(), panel = useRef();
  const chase = trip.trips === 2;
  const shot = { phase, bug: trip, stomps: pulls, shaft7: true };
  const score = useScore(ctx, sound, still, ready && !failed, shot);
  const exit = useRef(onDone);
  useLayoutEffect(() => { exit.current = onDone; });
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); exit.current(); }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => { panel.current?.scrollTo(0, 0); }, [phase, answered]);

  function finish() {
    if (phase === 'approach') setPhase(chase ? 'snatch' : 'collapse');
    if (phase === 'snatch') setPhase('thief');
    if (phase === 'pursuit') setPhase('fetch');
    if (phase === 'fetch' || phase === 'safe') setLanded(true);
    if (phase === 'collapse') setPhase('reach');
    if (phase === 'pull') {
      if (pulls < 3) setPhase('reach');
      else {
        rememberRescue(miner, trip.id);
        setPhase('safe');
      }
    }
  }
  const act = phase === 'thief' ? () => setPhase('pursuit') : phase === 'reach' ? () => {
    setPulls(n => n + 1);
    setPhase('pull');
  } : null;
  const lift = <button data-test="walk-lift" onClick={onDone}>Ride up together</button>;
  return <main className="rite rite-walk" data-test="guide-walk" data-phase={failed ? 'failed' : !ready ? 'loading' : phase}
    aria-label="Shaft 7 · The walk back" onKeyDown={e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }}>
    {!failed && <Stage {...{ shot, still, finish, claw, score }} onReady={() => setReady(true)} onError={() => setFailed(true)} />}
    <header>
      <span>SHAFT 7</span>
      <button onClick={toggleSound} aria-pressed={sound}>♪ Sound {sound ? 'on' : 'off'}</button>
      <button className="rite-exit" data-test="walk-skip" onClick={onDone}>Skip</button>
    </header>
    {act && !failed && <button ref={claw} tabIndex={-1} aria-hidden="true" className="rite-claw" onClick={act} />}
    <section ref={panel} className="rite-script" aria-live="polite" aria-atomic="true">
      {failed ? <><p>The lamp went out. Your haul is safe.</p>{lift}</>
        : !ready ? <p role="status">Heading back to the lift…</p>
        : phase === 'approach' ? <>
          <small>On the way back · Shift {trip.trips} together</small>
          <p>{chase ? trip.name + ' stops. Something giggles up ahead.' : 'One last stretch of boards before the lift.'}</p>
        </> : phase === 'thief' ? <>
          <small>Heeshee Mazode</small>
          <p>That’s your pickaxe. {trip.name} is waiting for a sign.</p>
          <button data-test="walk-signal" onClick={act}>Point down the tunnel</button>
        </> : phase === 'fetch' && landed ? <>
          <small>{trip.name}</small>
          <p>Handle first. Just the way you taught {trip.name}.</p>
          {lift}
        </> : phase === 'reach' ? <>
          <small>Return line · {pulls + 1} of 3</small>
          <p>{[trip.name + ' came back for you.', 'The line slips. ' + trip.name + ' digs in.', 'The boards are splitting. One more.'][pulls]}</p>
          <button data-test="walk-pull" onClick={act}>{pulls ? 'Pull together' : 'Take the line'}</button>
        </> : phase === 'safe' ? <>
          <small>{trip.name}</small>
          <p>{answered ? 'Two little taps come back.' : trip.name + ' checks you over, then taps your helmet twice.'}</p>
          {answered ? lift : <button data-test="walk-answer" disabled={!landed} onClick={() => {
            setAnswered(true);
            score.current?.reply();
          }}>Tap twice back</button>}
        </> : null}
    </section>
  </main>;
}

function PressScript({ press, name, step }) {
  const { phase, echoes, voided, lane, row } = press;
  const hint = voided.length ? 'Payroll denied your claim. Try another seal.' : [
    name + ' taps twice. Find the seal that answers twice.',
    'Different seals. Same two knocks.',
    'One last row. Listen for two.',
  ][row];
  if (phase === 'hall') return <><small>County payroll · The Time Press</small><p>{name} taps your wrist. Twice.</p></>;
  if (phase === 'stamp') return <p>{name} yanks you clear. Payroll marks you absent.</p>;
  if (phase === 'unseal') return <p>Two in. Two out. The gate remembers.</p>;
  if (phase === 'crossing') return null;
  return <>
    <small>The Time Press · {row+1} / 3</small>
    {phase === 'checked' ? <>
      <p data-test="press-echoes" data-count={echoes}>{['','One knock.', 'Two knocks.', 'Three knocks.'][echoes]} <span>Try another seal or step.</span></p>
      <button data-test="press-step" onClick={step}>Step on the {seals[lane]}</button>
    </> : phase === 'knock' ? <p>Listening…</p> : <>
      <p>{hint}</p>
      <span>Tap a seal or press 1–3</span>
    </>}
  </>;
}

export default function Ritual({ sound, toggleSound, ctx, onExit, onDuty }) {
  const [still] = useState(() => reducedMotion() || preferences().still);
  const [ready, setReady] = useState(false), [sceneError, setSceneError] = useState(false);
  const [phase, setPhase] = useState('approach'), [line, setLine] = useState(0);
  const [quote, setQuote] = useState(null), [error, setError] = useState('');
  const [index, setIndex] = useState(0), [picked, setPicked] = useState([]);
  const [switching, setSwitching] = useState(false);
  const [companion, setCompanion] = useState(0);
  const [press, setPress] = useState(null);
  const stones = useRef([]);
  const [turn, setTurn] = useState(0), [stomps, setStomps] = useState(0);
  const [armed, setArmed] = useState(false);
  const flick = useRef(), claw = useRef(), committed = useRef(false), panel = useRef();
  const bugs = quote?.bugs || [], count = quote?.count || 0;
  const scouts = React.useMemo(() => scoutsFor(quote), [quote]);
  const scout = scouts[companion];
  const trained = scout && scout.trips >= quote.guideGoal;
  // A scout and any required spares are always on the review list. Browsing
  // a different scout before crossing does not add both to the offering.
  const chosen = bugs.filter(b => b.required || b === scout || picked.includes(b.id));
  const recognition = phase === 'demand' && line === 3;
  const bug = press || phase === 'approach' || recognition ? scout
    : phase === 'choose' ? bugs[index]
    : ['arrival', 'demand', 'open'].includes(phase) ? null : chosen[turn];
  const savedMe = !!bug && bug.id === scout?.id;
  const last = turn === count - 1;
  const script = testimony(scout?.name, count);
  const [speaker, text] = phase === 'demand' ? script[line] : [];
  const shot = { phase: phase === 'error' ? 'arrival' : recognition ? 'remember' : phase, press, stomps, speaker, bug, savedMe: phase === 'open' || savedMe };

  async function read() {
    setError('');
    setQuote(null);
    try {
      const q = await api('GET', '/valley/offering');
      setPicked([]); setCompanion(0);
      const choice = q.bugs.find(b => !b.blocked && !b.required) || q.bugs.find(b => b.required);
      setIndex(Math.max(0, q.bugs.indexOf(choice)));
      setQuote(q);
    } catch (e) { setError(e.message); }
  }
  useEffect(() => { read(); }, []);
  const score = useScore(ctx, sound, still, ready && !sceneError, shot);

  async function takeGuide() {
    if (switching) return;
    setSwitching(true);
    try {
      await api('POST', '/valley/guide', { bug: scout.id, where: scout.where, partner: quote.partner.id, token: quote.token });
      onDuty();
    } catch (e) {
      setError(e.message + ' Check the office before switching again.');
      setSwitching(false);
    }
  }

  function leave() {
    if (switching) return;
    if (sceneError || phase === 'error' || phase === 'open' || phase === 'rescue') return onExit();
    if (committed.current) return;
    if (['ledge', 'confirm', 'stomp', 'throw'].includes(phase)) setPhase('rescue');
    else if (turn > 0 && phase === 'farewell') {
      setTurn(turn - 1); setStomps(3); setPhase('rescue');
    } else onExit();
  }

  function passage(next) {
    setPress(next);
    setPhase(next?.phase || 'arrival');
  }
  const browse = step => {
    if (switching) return;
    if (phase === 'approach') setCompanion((companion + step + scouts.length) % scouts.length);
    else setIndex((index + step + bugs.length) % bugs.length);
  };
  useEffect(() => {
    function key(e) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); leave(); }
      if (press) {
        if (['1','2','3'].includes(e.key)) {
          e.preventDefault();
          e.target.blur?.();
          passage(movePress(press, 'knock', Number(e.key)-1));
        } else if (e.key === 'Enter' && phase === 'checked' && !e.target.closest?.('button')) {
          e.preventDefault();
          passage(movePress(press, 'step'));
        }
        return;
      }
      if ((phase === 'choose' && bugs.length > 1) || (phase === 'approach' && scouts.length > 1)) {
        if (e.key === 'ArrowRight') browse(1);
        if (e.key === 'ArrowLeft') browse(-1);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  useEffect(() => {
    panel.current?.scrollTo(0, 0);
    if (phase !== 'confirm') return;
    // Do not let a double tap on the ledge accept a permanent loss.
    const delay = setTimeout(() => setArmed(true), 1200);
    return () => clearTimeout(delay);
  }, [phase]);

  function finish() {
    if (press) { passage(movePress(press, 'finish')); return; }
    if (phase === 'throw') setPhase('ledge');
    if (phase === 'rescue') onExit();
    if (phase === 'stomp') {
      if (stomps < 3) setPhase(last && stomps === 2 ? 'confirm' : 'ledge');
      else if (last) setPhase('saving');
      else { setTurn(turn + 1); setStomps(0); setPhase('farewell'); }
    }
    if (phase === 'fall') {
      if (turn === 0) setPhase('open');
      else setTurn(turn - 1);
    }
  }

  function startThrow(e) {
    if (!e.isPrimary || e.button !== 0) return;
    flick.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function releaseThrow(e) {
    if (!e.isPrimary || flick.current == null) return;
    if (flick.current - e.clientY > Math.min(innerHeight * .12, 84)) setPhase('throw');
    flick.current = null;
  }

  function stomp() {
    setStomps(stomps + 1);
    setPhase('stomp');
  }

  // The only write in the sequence. Finish the boot animation while waiting
  // for the receipt. Never retry a write on a lost response.
  const [result, setResult] = useState(null);
  async function commit() {
    if (!armed || committed.current || phase !== 'confirm') return;
    committed.current = true;
    stomp();
    const body = { token: quote.token, scout: scout.id, bugs: chosen.map(b => b.id) };
    let receipt;
    try {
      receipt = await api('POST', '/valley/offering', body);
    } catch (e) {
      try {
        receipt = (await api('GET', '/valley/offering')).receipt;
        if (!receipt) return setResult({ error: e.message + ' Check your Barn before trying again.' });
      } catch { return setResult({ error: 'Payroll lost the connection. Check the office for your receipt.' }); }
    }
    if (receipt?.bugs?.length !== count || !receipt.bugs.every(b => body.bugs.includes(b.id))) {
      setResult({ error: 'A different offering is on file. Check the office.' });
    } else setResult({ ok: true });
  }
  useEffect(() => {
    if (phase !== 'saving' || !result) return;
    if (result.ok) setPhase('fall');
    else { setPhase('error'); setError(result.error); }
  }, [phase, result]);

  const selected = chosen.includes(bug);
  function choiceStatus() {
    if (phase !== 'choose' || !bug) return '';
    if (bug.blocked) return bug.blocked;
    if (savedMe) return 'Your scout · required';
    if (bug.required) return 'Required';
    const quota = bug.rare ? quote.rareCount : count - quote.rareCount;
    const same = chosen.filter(b => b.rare === bug.rare);
    if (selected || same.length < quota) return '';
    if (!same.some(b => picked.includes(b.id))) return 'Your scout fills this place.';
    return 'Unselect another ' + (bug.rare ? 'Rare' : 'non-Rare') + ' first.';
  }
  const status = choiceStatus();
  const taking = !committed.current && ['throw', 'ledge', 'stomp', 'confirm', 'farewell'].includes(phase);
  const done = sceneError || error || quote?.paid || phase === 'open';
  const loading = !ready || !quote;
  const next = () => {
    if (phase === 'arrival') setPhase('demand');
    else if (line < script.length - 1) setLine(line + 1);
    else setPhase('choose');
  };

  const hitAction = phase === 'ledge' ? stomp : null;

  return <main className="rite" data-test="ritual" data-row={press ? press.row+1 : undefined} data-phase={loading && !done ? 'loading' : phase}
    aria-label="Shaft 13 · The pyramid" onKeyDown={e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }}>
    {!sceneError && <Stage {...{ shot, still, finish, claw, score, stones }} onReady={() => setReady(true)} onError={() => setSceneError(true)} />}
    <header>
      <span>SHAFT 13</span>
      <button onClick={toggleSound} aria-pressed={sound}>♪ Sound {sound ? 'on' : 'off'}</button>
      {(done || !committed.current) && <button className="rite-exit" disabled={switching} onClick={leave} data-test="ritual-leave">
        {done || phase === 'rescue' ? 'Back to office' : taking ? (count > 1 ? 'Save them all' : 'Save my bug') : phase === 'approach' ? 'Head home' : 'Say no & leave'}
      </button>}
    </header>
    {press && !sceneError && seals.map((seal,i) =>
      <button key={seal} className="rite-stone" data-test={'press-stone-'+i} ref={el => { stones.current[i] = el; }}
        disabled={!['listen','checked'].includes(phase) || press.voided.includes(i)}
        aria-label={'Knock on the ' + seal + (press.heard[i] ? ', ' + press.heard[i] + ' knocks' : '')}
        aria-pressed={press.lane === i} onClick={() => passage(movePress(press, 'knock', i))} />
    )}
    {phase === 'farewell' && !sceneError && <div className="rite-flick" aria-hidden="true"
      onPointerDown={startThrow} onPointerUp={releaseThrow} onPointerCancel={() => { flick.current = null; }} />}
    {hitAction && !sceneError &&
      <button ref={claw} tabIndex={-1} aria-hidden="true" className="rite-claw" onClick={hitAction} />}
    <section ref={panel} className="rite-script" aria-live="polite" aria-atomic="true">
      {sceneError ? <p>{committed.current ? 'The picture went out. Check the office for your receipt.' : 'The pyramid could not load. Your bugs are safe.'}</p>
        : error ? <><p role="alert">{error}</p>{!committed.current && <button onClick={read}>Try again</button>}</>
        : quote?.paid ? <p>Paid in full. The lift is yours.</p>
        : loading ? <p role="status">Lighting the passage…</p>
        : phase === 'approach' ? <>
          <small>{trained ? 'Shaft 13 · The sealed passage' : 'Shaft 7 · Choose a guide'}</small>
          {scout ? <>
            <p>{trained ? scout.name + ' got you home from Seven. The pyramid wants your scout.' : 'To open the lift, you’ll have to sacrifice the bug you mine with.'}</p>
            <Browse bugs={scouts} index={companion} browse={browse} disabled={switching} progress={trained ? scout.trips + '/' + quote.guideGoal + ' trips' : null} />
            {!trained ? <>
              <span>{scout.trips}/{quote.guideGoal} paid trips · {quote.partner.name} will wait {scout.where === 'farm' ? 'at GFR Farms' : 'in the Barn'}. Switch back between shifts.</span>
              <button data-test="ritual-guide" disabled={switching} onClick={takeGuide}>{switching ? 'Switching…' : 'Make ' + scout.name + ' my Shaft 7 guide'}</button>
            </> : <button data-test="ritual-cross" onClick={() => passage(enterPress())}>Enter the pyramid</button>}
          </> : <><p>{quote.reason}</p><button onClick={onExit}>Back to office</button></>}
        </> : press ? <PressScript press={press} name={scout.name} step={() => passage(movePress(press, 'step'))} />
        : phase === 'arrival' ? <>
          <small>Department of unpaid time · July 1994</small>
          <h1>The Last Minute</h1>
          <button data-test="ritual-next" onClick={next}>Approach the clock</button>
        </> : phase === 'demand' ? <>
          <small>The {speaker}</small>
          <p>“{text}”</p>
          <button data-test="ritual-next" onClick={next}>{line === script.length - 1 ? 'See the names' : 'Continue'}</button>
        </> : phase === 'choose' ? <>
          <small>{quote.eligible} at Lv 10+ · {count} owed{quote.rareCount ? ' · ' + quote.rareCount + ' Rare' : ''}</small>
          <Browse bugs={bugs} index={index} browse={browse} />
          {savedMe && <span>{bug.name} pulled you out.</span>}
          <div className="rite-actions">
            {status ? <span>{status}</span> :
              <button data-test="ritual-pick" onClick={() => setPicked(selected ? picked.filter(id => id !== bug.id) : [...picked, bug.id])}>
                {selected ? 'Unselect' : 'Select'}
              </button>}
            <button data-test="ritual-review" disabled={chosen.length !== count} onClick={() => setPhase('review')}>Review {chosen.length}/{count}</button>
          </div>
        </> : phase === 'review' ? <>
          <small>One-time sacrifice · permanent</small>
          <Names bugs={chosen} />
          <span>Nothing is lost until you confirm the last stomp.</span>
          <div className="rite-actions"><button onClick={() => setPhase('choose')}>Go back</button>
            <button data-test="ritual-begin" onClick={() => setPhase('farewell')}>Carry to the edge</button></div>
        </> : phase === 'farewell' ? <>
          <small>{bug.name} · {turn + 1} of {count}</small>
          <p>{savedMe ? bug.name + ' puts the same claw that held the line in your palm.' : turn === 0 ? bug.name + ' knows this part. You put out your hand and the two of you go home.' :
            'The clock hasn’t moved. ' + bug.name + ' climbs into your hand without being asked.'}</p>
          <button data-test="ritual-throw" onClick={() => setPhase('throw')}>Throw into the fire · flick up or press</button>
        </> : phase === 'ledge' ? <>
          <small>{bug.name} · {turn + 1} of {count}</small>
          <p>{savedMe ? ['One little claw catches the edge. Two taps.', 'Two more. Just like on your helmet.', 'The claw is slipping. You can still pull everyone up.'][stomps] : ['One little claw catches the edge.', 'It still knows your step.', 'Time will hold here. You can still save everyone.'][stomps]}</p>
          <button data-test="ritual-stomp" onClick={stomp}>Stomp on the claw · {stomps + 1}/3</button>
        </> : phase === 'confirm' ? <>
          <small>Last chance · permanent loss</small>
          <Names bugs={chosen} />
          <div className="rite-actions">
            <button onClick={leave}>{count > 1 ? 'Pull everyone up' : 'Pull back up'}</button>
            <button className="rite-final" disabled={!armed} data-test="ritual-final" onClick={commit}>Final stomp · lose {price(count)} forever</button>
          </div>
        </> : phase === 'saving' ? <p role="status">Waiting for the clock…</p>
        : phase === 'rescue' ? <p>{savedMe ? 'You tap twice. ' + bug.name + ' taps back.' : count > 1 ? 'You take them all home.' : 'There. That’s how you usually do it.'}</p>
        : phase === 'fall' ? <small>{bug.name}</small>
        : phase === 'open' ? <>
          <small>Payroll · paid in full</small>
          <p>The cable pulls twice.</p>
          <button onClick={onExit}>Return to Shaft 13</button>
        </> : null}
    </section>
  </main>;
}
