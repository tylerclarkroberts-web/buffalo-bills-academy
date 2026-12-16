import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { reducedMotion } from '../themes/store.js';
import { preferences } from '../valley/preferences.js';
import { makeRitualScene } from './ritualScene.js';
import useScore from './useScore.js';
import { GuidePortrait } from './GuideGift.jsx';
import PyramidControls from './PyramidControls.jsx';
import ForemanStory from './ForemanStory.jsx';
import { scoutsFor, testimony, voices, lastWarning, homecoming } from './returnLine.js';
import { trapFrame, trapDuration } from './timePress.js';
import './ritual.css';

const duration = { throw: 2.4, stomp: .85, rescue: 2.8, fall: 3.5, unlock: 7 };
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
function Stage({ shot, still, onReady, onError, finish, claw, score, setBeat, controller }) {
  const canvas = useRef(), state = useRef(), clock = useRef(0);
  useLayoutEffect(() => {
    state.current = { ...shot, elapsed: 0, finish };
    score.current?.cue(shot);
  }, [shot.phase, shot.stomps, shot.bug?.id, shot.speaker, shot.cue, shot.voice]);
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
          if (s.phase === 'trap') {
            const { beat, pose } = trapFrame(s.elapsed, still);
            s.trapTime = pose;
            if (beat !== s.beat) { s.beat = beat; setBeat(beat); }
          }
          const targets = scene.draw({ ...s, speech: score.current?.speechLevel, time: clock.current, input:controller?.current?.read() });
          if (targets?.route) {
            controller.current?.update(targets.route);
            score.current?.walk(targets.route);
          }
          const hit = targets?.claw;
          if (claw.current && hit) {
            claw.current.style.left = hit.x * 100 + '%';
            claw.current.style.top = hit.y * 100 + '%';
          }
          score.current?.tick(s);
        } catch { onError(); return; }
        const seconds = s.phase === 'trap' ? trapDuration(still)
          : s.phase === 'unlock' && still ? 4
          : duration[s.phase] && (still ? .55 : duration[s.phase]);
        if (!s.done && seconds && s.elapsed >= seconds) {
          s.done = true;
          s.finish();
        }
      }
      last = now;
      frame = requestAnimationFrame(paint);
    }
    try {
      scene = makeRitualScene(canvas.current, { still, onError, onReady() {
        if (dead) return;
        frame = requestAnimationFrame(paint);
        onReady();
      } });
    } catch { onError(); }
    return () => { dead = true; cancelAnimationFrame(frame); scene?.dispose(); };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" />;
}

// Release the pyramid renderer and score before the lift meets the Foreman.
// Leaving the guide picker or an unresolved receipt has no story outcome.
export default function Ritual(props) {
  const [ride, setRide] = useState(null);
  const { sound, toggleSound, ctx, onExit } = props;
  if (ride) return <ForemanStory key="homecoming" pages={ride.pages} together={ride.together} sound={sound} toggleSound={toggleSound}
    ctx={ctx} accept="Back to the office" decline={null} onAccept={onExit} />;
  return <Pyramid {...props} onReturn={(name, opened, betrayed) =>
    setRide({ pages: homecoming(name, opened, betrayed), together: !opened })} />;
}

function Pyramid({ sound, toggleSound, ctx, onExit, onDuty, escort, onReturn }) {
  const [still] = useState(() => reducedMotion() || preferences().still);
  const [ready, setReady] = useState(false), [sceneError, setSceneError] = useState(false);
  const [phase, setPhase] = useState('approach'), [line, setLine] = useState(0);
  const [guides, setGuides] = useState(null), [warning, setWarning] = useState(false);
  const refusing = useRef(false);
  const [returning, setReturning] = useState(false);
  const [asking, setAsking] = useState(false);
  const [quote, setQuote] = useState(null), [error, setError] = useState('');
  const [index, setIndex] = useState(0), [picked, setPicked] = useState([]);
  const [switching, setSwitching] = useState(false);
  const [companion, setCompanion] = useState(0);
  const [beat, setBeat] = useState('step');
  const controller = useRef(null);
  const trapped = phase === 'trap';
  const alone = phase === 'return';
  const walking = alone || ['explore', 'corridor', 'chamber'].includes(phase);
  const conversation = useRef('arrival');
  const [turn, setTurn] = useState(0), [stomps, setStomps] = useState(0);
  const [armed, setArmed] = useState(false);
  const flick = useRef(), claw = useRef(), committed = useRef(false), panel = useRef();
  const bugs = quote?.bugs || [], count = quote?.count || 0;
  const scouts = React.useMemo(() => scoutsFor(guides), [guides]);
  const scout = scouts[companion];
  const trained = scout && scout.trips >= guides.guideGoal;
  // A scout and any required spares are always on the review list. Browsing
  // a different scout before crossing does not add both to the offering.
  const chosen = bugs.filter(b => b.required || b.id === scout?.id || picked.includes(b.id));
  const script = testimony(count, scout?.spared);
  const { speaker, text, cue, voice } = phase === 'demand' ? script[line] : {};
  // Leave a breath between the price and Osama. Declining stays available
  // even during the line, and nothing advances without a deliberate press.
  const [listened, setListened] = useState(null);
  const pause = cue === 'reveal' ? (count > 1 ? 9500 : 8600)
    : cue === 'remember' ? 1650 : voice === 'osamaNo' ? 3550 : 0;
  useEffect(() => {
    if (!pause) return;
    const id = setTimeout(() => setListened(line), pause);
    return () => clearTimeout(id);
  }, [pause, line]);
  const recognition = cue === 'remember';
  const bug = alone ? null : walking || trapped || phase === 'approach' || recognition ? scout
    : phase === 'choose' ? bugs[index]
    : ['arrival', 'demand', 'unlock', 'open'].includes(phase) ? null : chosen[turn];
  const savedMe = !!bug && bug.id === scout?.id;
  const last = turn === count - 1;
  const shot = { phase: phase === 'error' ? 'arrival' : recognition ? 'remember' : phase, stomps, speaker, cue, voice, bug, savedMe: phase === 'open' || savedMe };

  async function read() {
    setError('');
    setGuides(null);
    try {
      const list = await api('GET', '/valley/scouts');
      const options = scoutsFor(list);
      const ready = options.findIndex(b => b.id === escort && b.trips >= list.guideGoal);
      setGuides(list);
      setCompanion(Math.max(0, ready));
      if (ready >= 0) setPhase('explore');
    } catch (e) { setError(e.message); }
  }

  // Ask for the price only once the miner has reached the Follower. The
  // selected companion must still be eligible after the walk and dialogue.
  async function reveal() {
    if (asking) return;
    setAsking(true);
    setError('');
    try {
      const q = await api('GET', '/valley/offering');
      if (q.paid) { setGuides(q); return; }
      if (q.reason || !q.bugs.some(b => b.id === scout.id && !b.blocked && b.trips >= q.guideGoal)) {
        setError(q.reason || 'Your guide is no longer available. Check the roster at the office.');
        return;
      }
      const choice = q.bugs.find(b => !b.blocked && !b.required) || q.bugs.find(b => b.required);
      setIndex(Math.max(0, q.bugs.indexOf(choice)));
      setQuote(q);
      setLine(line + 1);
    } catch (e) { setError(e.message); }
    finally { setAsking(false); }
  }
  useEffect(() => { read(); }, []);
  const score = useScore(ctx, sound, still, ready && !sceneError && !warning, shot);

  async function takeGuide() {
    if (switching) return;
    setSwitching(true);
    try {
      await api('POST', '/valley/guide', { bug: scout.id, where: scout.where, partner: guides.partner.id, token: guides.token });
      onDuty();
    } catch (e) {
      setError(e.message + ' Check the office before switching again.');
      setSwitching(false);
    }
  }

  // Turning around on the way in is different from refusing the price.
  // A lost response can safely retry this idempotent, non-destructive write.
  async function savePartner() {
    if (!quote || committed.current || refusing.current) return;
    refusing.current = true;
    setReturning(true);
    setError('');
    try {
      const record = await api('POST', '/valley/refuse', { scout: scout.id, token: quote.token });
      if (!record?.spared || record.scout !== scout.id) throw Error('No matching guide on file.');
      onReturn(scout.name, false);
    } catch (e) {
      refusing.current = false;
      setReturning(false);
      setError('Couldn’t confirm the bond. ' + e.message);
    }
  }

  function leave() {
    if (switching || refusing.current) return;
    if (alone || phase === 'open' || (sceneError && result?.ok)) return onReturn(result.betrayedName || scout.name, true, result.betrayed);
    if (sceneError || error || guides?.paid || !quote) return onExit();
    if (committed.current) return;
    if (['ledge', 'confirm', 'stomp', 'throw'].includes(phase)) setPhase('rescue');
    else if (turn > 0 && phase === 'farewell') {
      setTurn(turn - 1); setStomps(3); setPhase('rescue');
    } else savePartner();
  }

  const browse = step => {
    if (switching) return;
    if (phase === 'approach') setCompanion((companion + step + scouts.length) % scouts.length);
    else setIndex((index + step + bugs.length) % bugs.length);
  };
  useEffect(() => {
    function key(e) {
      if (warning || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); leave(); }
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
    if (trapped) setPhase('corridor');
    if (phase === 'unlock') setPhase('open');
    if (phase === 'throw') setPhase('ledge');
    if (phase === 'rescue') savePartner();
    if (phase === 'stomp') {
      if (stomps < 3) setPhase(last && stomps === 2 ? 'confirm' : 'ledge');
      else if (last) setPhase('saving');
      else { setTurn(turn + 1); setStomps(0); setPhase('farewell'); }
    }
    if (phase === 'fall') {
      if (turn === 0) setPhase('unlock');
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

  // The only destructive write. Finish the boot animation while waiting
  // for the receipt. Never retry a write on a lost response.
  const [result, setResult] = useState(null);
  async function commit() {
    if (!armed || refusing.current || committed.current || phase !== 'confirm') return;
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
    } else setResult({ ok: true, betrayed: receipt.betrayed, betrayedName: receipt.bugs.find(b => b.spared)?.name });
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
  const done = sceneError || error || guides?.paid || phase === 'open';
  const loading = (phase !== 'approach' && !ready) || !guides;
  const next = () => {
    if (phase === 'arrival') setPhase('demand');
    else if (recognition) reveal();
    else if (line < script.length - 1) setLine(line + 1);
    else setPhase('choose');
  };

  // Keep the walker's exact position, the open door and any quote while
  // away from the fire. Walking out before the demand is still a plain exit.
  function stepBack() {
    conversation.current = phase;
    setPhase('chamber');
  }
  function interact(target) {
    if (refusing.current) return;
    if (target === 'lift') return leave();
    setPhase(target === 'press' ? 'trap' : target === 'door' ? 'chamber' : conversation.current);
  }
  const hitAction = phase === 'ledge' ? stomp : null;

  return <main className="rite" data-test="ritual" data-beat={trapped ? beat : undefined} data-phase={loading && !done ? 'loading' : phase}
    aria-label="Shaft 13 · The pyramid" onKeyDown={e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }}>
    {warning && <ForemanStory pages={lastWarning(scout.spared)} sound={sound} toggleSound={toggleSound} ctx={ctx}
      accept={'Ride down with ' + scout.name} decline="Stay here" onDecline={() => setWarning(false)}
      onAccept={() => { setWarning(false); setPhase('explore'); }} />}
    {phase === 'approach' && scout && <div className="rite-portrait"><GuidePortrait bug={scout} /></div>}
    {phase === 'explore' && ready && !still && <div className="rite-grille" aria-hidden="true" />}
    {phase !== 'approach' && !sceneError && <Stage {...{ shot, still, finish, claw, score, setBeat, controller }} onReady={() => setReady(true)} onError={() => setSceneError(true)} />}
    {walking && !loading && !done && !sceneError && !returning && <PyramidControls key={phase} phase={phase} name={scout.name} controller={controller}
      onEnter={interact} />}
    <header>
      <span>SHAFT 13</span>
      <button onClick={toggleSound} aria-pressed={sound}>♪ Sound {sound ? 'on' : 'off'}</button>
      {!done && ['arrival','demand','choose'].includes(phase) &&
        <button data-test="ritual-step-back" disabled={asking || returning} onClick={stepBack}>Step back</button>}
      {(done || alone || !committed.current) && <button className="rite-exit" disabled={switching || returning} onClick={leave} data-test="ritual-leave">
        {done || alone || phase === 'rescue' ? 'Back to office' : taking ? (count > 1 ? 'Save them all' : 'Save my bug') : phase === 'approach' ? 'Head home' : !quote ? 'Leave pyramid' : 'Say no & leave'}
      </button>}
    </header>
    {phase === 'farewell' && !sceneError && <div className="rite-flick" aria-hidden="true"
      onPointerDown={startThrow} onPointerUp={releaseThrow} onPointerCancel={() => { flick.current = null; }} />}
    {hitAction && !sceneError &&
      <button ref={claw} tabIndex={-1} aria-hidden="true" className="rite-claw" onClick={hitAction} />}
    <section hidden={walking && !loading && !done && !sceneError && !returning} ref={panel} className="rite-script" aria-live="polite" aria-atomic="true">
      {sceneError ? <p>{committed.current ? 'The picture went out. Check the office for your receipt.' : 'The pyramid could not load. Return to the office to try again.'}</p>
        : returning ? <p role="status">Heading back up together…</p>
        : error ? <><p role="alert">{error}</p>{!committed.current && <button onClick={quote ? savePartner : phase === 'demand' ? reveal : read}>Try again</button>}</>
        : guides?.paid ? <p>The gate is open. The lift is yours.</p>
        : loading ? <p role="status">Lighting the passage…</p>
        : walking ? null : phase === 'approach' ? <>
          <small>{trained ? 'Shaft 13 · The sealed passage' : 'Shaft 7 · Choose a level 10+ guide'}</small>
          {scout ? <>
            {trained && <p>{scout.name} got you home from Seven.</p>}
            <Browse bugs={scouts} index={companion} browse={browse} disabled={switching} progress={trained ? scout.trips + '/' + guides.guideGoal + ' trips' : null} />
            {!trained ? <>
              <span>{scout.trips}/{guides.guideGoal} full buckets · {guides.partner.name} will wait {scout.where === 'farm' ? 'at GFR Farms' : 'in the Barn'}. Switch back between shifts.</span>
              <button data-test="ritual-guide" disabled={switching} onClick={takeGuide}>{switching ? 'Switching…' : 'Make ' + scout.name + ' my Shaft 7 guide'}</button>
            </> : <button data-test="ritual-cross" onClick={() => setWarning(true)}>Talk to the Foreman</button>}
          </> : <><p>{guides.reason || 'Find a healthy level 10+ guide in the Barn.'}</p><button onClick={onExit}>Back to office</button></>}
        </> : trapped ? <p className="rite-trap-caption">
          {beat === 'safe' ? scout.name + ' is still holding on.'
            : still && beat === 'catch' ? scout.name + ' grabs your wrist.'
            : still && beat === 'pull' ? 'One hard pull and you’re off the plate.'
            : still && beat === 'impact' ? 'The press hits where you stood.'
            : null}
        </p>
        : phase === 'arrival' ? <>
          <small>The buried pyramid · Furnace room</small>
          <h1>The Unfinished Shift</h1>
          <button data-test="ritual-next" onClick={next}>Listen to the crew</button>
        </> : phase === 'demand' ? <>
          {recognition ? <p>{scout.name} taps twice.</p> : <>
            <small data-test="ritual-speaker">{voices[speaker]}</small>
            <p>“{text}”</p>
          </>}
          {cue === 'reveal' && <span>Sacrifice {scout.name}{count > 1 && ' and ' + (count - 1) + (count === 2 ? ' other bug' : ' other bugs')}</span>}
          <button data-test="ritual-next" onClick={next} disabled={asking || (pause > 0 && listened !== line)}>{asking ? 'Listening…' : recognition ? 'What do you want?' : line === script.length - 1 ? 'See the names' : script[line].reply || 'Continue'}</button>
        </> : phase === 'choose' ? <>
          <small>{quote.eligible} at Lv 10+ · {count} owed{quote.rareCount ? ' · ' + quote.rareCount + ' Rare' : ''}</small>
          <Browse bugs={bugs} index={index} browse={browse} />
          <div className="rite-actions">
            {status ? <span>{status}</span> :
              <button data-test="ritual-pick" onClick={() => setPicked(selected ? picked.filter(id => id !== bug.id) : [...picked, bug.id])}>
                {selected ? 'Unselect' : 'Select'}
              </button>}
            <button data-test="ritual-review" disabled={chosen.length !== count} onClick={() => setPhase('review')}>Review {chosen.length}/{count}</button>
          </div>
        </> : phase === 'review' ? <>
          <small>Permanent sacrifice</small>
          <Names bugs={chosen} />
          <div className="rite-actions"><button onClick={() => setPhase('choose')}>Go back</button>
            <button data-test="ritual-begin" onClick={() => setPhase('farewell')}>Carry to the edge</button></div>
        </> : phase === 'farewell' ? <>
          <small>{bug.name} · {turn + 1} of {count}</small>
          <p>{savedMe ? 'The same claw that caught you rests in your palm.' : bug.name + ' climbs into your hand.'}</p>
          <button data-test="ritual-throw" onClick={() => setPhase('throw')}>Throw into the fire · flick up or tap</button>
        </> : phase === 'ledge' ? <>
          <small>{bug.name} · {turn + 1} of {count}</small>
          <p>{savedMe ? ['Two taps.', 'Two more.', 'The claw slips.'][stomps] : ['One claw holds on.', 'Still holding.', 'The claw slips.'][stomps]}</p>
          <button data-test="ritual-stomp" onClick={stomp}>Stomp on the claw</button>
        </> : phase === 'confirm' ? <>
          <small>Last chance · permanent loss</small>
          <Names bugs={chosen} />
          <div className="rite-actions">
            <button onClick={leave}>{count > 1 ? 'Pull everyone up' : 'Pull back up'}</button>
            <button className="rite-final" disabled={!armed} data-test="ritual-final" onClick={commit}>Final stomp · lose {price(count)} forever</button>
          </div>
        </> : phase === 'saving' ? <p role="status">Waiting for the clock…</p>
        : phase === 'rescue' ? <p>{savedMe ? 'You tap twice. ' + bug.name + ' taps back.' : bug.name + ' holds on tight.'}</p>
        : phase === 'fall' ? <small>{bug.name}</small>
        : phase === 'open' ? <>
          <small>Shaft 13 · Gate unlocked</small>
          <div className="rite-actions">
            <button data-test="ritual-walk-out" onClick={() => setPhase('return')}>Walk back</button>
            <button onClick={leave}>Return to Shaft 13</button>
          </div>
        </> : null}
    </section>
  </main>;
}
