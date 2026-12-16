// One to three short lecture cards lead to the Foreman's server-held challenge. Farewells are dialogue only.
import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { emptyTypingTrace, recordTypingInput, publicTypingTrace, endTypingComposition } from '../../../server/foremanTyping.js';
import { reducedMotion } from '../themes/store.js';
import { ForemanScene } from './foremanScene.js';
import { ForemanAudio } from './foremanAudio.js';
import './foreman.css';

export default function Foreman({ pending, sound, onDone }) {
  const rescue = pending.reason === 'valley-rescue';
  const farewell = pending.reason === 'paid' || pending.reason === 'heeshee' || rescue || pending.reason === 'early-shift';
  const typingTest = pending.kind === 'typing' || pending.reason === 'heeshee-quit';
  const prompt = pending.prompt || '';
  const dialog = useRef(null);
  const canvas = useRef(null), scene = useRef(null), audio = useRef(null), input = useRef(null), starting = useRef(null), strokes = useRef(emptyTypingTrace());
  const still = useRef(reducedMotion()).current;
  const [script] = useState(() => {
    if (farewell) return [pending.lines.join(' ')];
    if (pending.mood) return typingTest ? [pending.lines[0], ''] : pending.lines;
    const count = 1 + Math.floor(Math.random() * 3);
    // Math boxes can hold two sayings. Split short lectures when the draw needs more cards.
    const lines = pending.lines.length > count
      ? pending.lines
      : pending.lines.flatMap((line) => line.match(/\S.*?(?:[.!?](?=\s|$)|$)/g) || [line]);
    const leadIn = typingTest ? 'Type it. Mean it.' : lines.length > count ? lines.at(-1) : '';
    return [...lines.slice(0, count), leadIn];
  });
  const [card, setCard] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [problem, setProblem] = useState(pending.problem);
  const [answer, setAnswer] = useState('');
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState(null);
  const [nowTick, setNowTick] = useState(0);
  const [grade, setGrade] = useState(null); // last failed typing attempt
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const stage = done ? 'done' : farewell ? 'farewell' : card < script.length - 1 ? 'opener' : typingTest ? 'typing' : 'math';
  const text = feedback ?? script[card];
  // The speed needed comes from the server, which decides "phone" from the request (temporary 35 WPM phone pace).
  const [pace, setPace] = useState({ wpm: pending.wpm || 80, phone: !!pending.phonePace });
  const paceFrom = (r) => { if (r?.wpm) setPace({ wpm: r.wpm, phone: !!r.phonePace }); };
  useEffect(() => {
    if (!typingTest || !pending.id) return;
    api('GET', '/mines/foreman').then((r) => { if (r?.pending?.id === pending.id) paceFrom(r.pending); }).catch(() => {});
  }, [pending.id]);
  if (!audio.current) audio.current = new ForemanAudio();

  useEffect(() => {
    scene.current = new ForemanScene(canvas.current, { still });
    const resize = new ResizeObserver(() => scene.current?.resize());
    resize.observe(canvas.current);
    return () => { resize.disconnect(); scene.current?.dispose(); audio.current?.dispose(); };
  }, []);
  useEffect(() => {
    if (stage === 'math' || stage === 'typing') dialog.current?.focus({ preventScroll: true });
  }, [stage]);
  useEffect(() => { audio.current.music(sound); }, [sound]);
  useEffect(() => {
    if (stage !== 'typing' || !startedAt || grade) return undefined;
    const id = setInterval(() => setNowTick(Date.now()), 200);
    return () => clearInterval(id);
  }, [stage, startedAt, grade]);

  function reject(jab) {
    setFeedback(jab);
    if (scene.current) scene.current.yell = 1;
    if (sound) audio.current.grunt(true);
    input.current?.focus();
  }
  function blockPaste(e) { e.preventDefault(); }
  function resetTrace() { strokes.current = emptyTypingTrace(); }
  // React 19's onBeforeInput is still backed by textInput/keypress and has no inputType,
  // so a synthetic handler never counts inserts (trace.inserts stays 0 → 'keys' fail).
  // A native beforeinput listener gets the real inputType/data, including 2-char inserts
  // (double-space period). Paste, drop, and replacement stay blocked via preventDefault.
  useEffect(() => {
    if (stage !== 'typing') return undefined;
    const el = input.current;
    if (!el) return undefined;
    const onBeforeInput = (e) => {
      if (recordTypingInput(strokes.current, e.inputType, e.data).blocked) e.preventDefault();
    };
    const onCompositionEnd = () => endTypingComposition(strokes.current);
    el.addEventListener('beforeinput', onBeforeInput);
    el.addEventListener('compositionend', onCompositionEnd);
    return () => { el.removeEventListener('beforeinput', onBeforeInput); el.removeEventListener('compositionend', onCompositionEnd); };
  }, [stage]);
  async function beginTyping() {
    if (startedAt) return startedAt;
    if (starting.current) return starting.current;
    starting.current = (async () => {
      const r = await api('POST', '/mines/foreman/typing/start', { id: pending.id });
      paceFrom(r);
      const at = r.startedAt || Date.now();
      setStartedAt(at);
      setNowTick(Date.now());
      setGrade(null);
      return at;
    })();
    try { return await starting.current; }
    catch (err) { setFeedback(err.message); return null; }
    finally { starting.current = null; }
  }
  async function onTyped(e) {
    const v = e.target.value;
    setTyped(v);
    if (!startedAt && v) beginTyping();
  }
  const elapsedMin = startedAt ? Math.max(0.001, ((nowTick || Date.now()) - startedAt) / 60000) : 0;
  const liveWpm = startedAt && typed.length ? (typed.length / 5) / elapsedMin : 0;
  const liveAcc = (() => {
    if (!typed.length) return 1;
    let ok = 0;
    for (let i = 0; i < typed.length; i++) if (typed[i] === prompt[i]) ok++;
    return ok / typed.length;
  })();
  async function submitTyping(e) {
    e?.preventDefault?.();
    if (busy || !typed) return;
    let start = startedAt;
    if (!start) start = await beginTyping();
    if (!start) return;
    setBusy(true);
    try {
      const r = await api('POST', '/mines/foreman/typing/submit', { id: pending.id, text: typed, trace: publicTypingTrace(strokes.current) });
      if (r.passed) { setDone(r); setFeedback(r.line); audio.current.music(false); }
      else {
        setGrade(r); setStartedAt(null); setTyped(''); resetTrace();
        reject(r.jab);
      }
    } catch (err) { setFeedback(err.message); }
    finally { setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault(); if (busy || !/^\d{1,6}$/.test(answer.trim())) return;
    setBusy(true);
    try {
      const r = await api('POST', '/mines/foreman/answer', { id: pending.id, answer: answer.trim() });
      setAnswer('');
      if (r.correct) { setDone(r); setFeedback(r.line); audio.current.music(false); refreshSession(); }
      else { setProblem(r.problem); reject(r.jab); }
    } catch (err) { setFeedback(err.message); } finally { setBusy(false); }
  }

  const who = typingTest && !pending.mood ? 'THE FOREMAN  ·  EXTRA MAD' : 'THE FOREMAN';
  const promptChars = prompt.split('').map((ch, i) => {
    const got = typed[i];
    const cls = got == null ? 'wait' : got === ch ? 'ok' : 'bad';
    return <i key={i} className={cls}>{ch}</i>;
  });
  return (
    <div ref={dialog} tabIndex={-1} className={`fm${typingTest ? ' fm-mad' : ''}${!still && (pending.reason === 'blackout' || rescue) ? ' fm-wake' : ''}`} data-stage={stage} data-test={typingTest ? 'fm-typing' : undefined} role="dialog" aria-modal="true" aria-label="The foreman">
      <canvas ref={canvas} className="fm-stage" aria-hidden="true" />
      <div className="fm-box">
        <div className="fm-who">{who}</div>
        {text && <p className="fm-line" aria-live="polite">{text}</p>}
        {stage === 'opener' && card === 0 && pending.lostLine && <p className="fm-line">{pending.lostLine}</p>}
        {stage === 'opener' && (
          <div className="fm-math">
            <button autoFocus className="m-btn" data-test="fm-continue" onClick={() => setCard(card + 1)}>[ CONTINUE ]</button>
          </div>
        )}
        {farewell && (
          <div className="fm-math">
            <button autoFocus className="m-btn" data-test="fm-done" disabled={busy} onClick={async () => {
              if (rescue) {
                setBusy(true);
                try { await api('POST', '/valley/rescue', { id: pending.id }); }
                catch (err) { setFeedback(err.message); setBusy(false); return; }
              }
              onDone();
            }}>{rescue ? '[ BACK TO OFFICE ]' : pending.reason === 'early-shift' ? '[ DESCEND ]' : pending.reason === 'paid' ? '[ BACK HOME ]' : '[ BACK TO SHIFT REPORT ]'}</button>
          </div>
        )}
        {stage === 'typing' && (
          <form className="fm-type" onSubmit={submitTyping} autoComplete="off">
            <div className="fm-prompt" data-test="fm-prompt" aria-hidden="true">{promptChars}</div>
            <label className="sr-only" htmlFor="fm-type-input">Type the Foreman's sentence</label>
            <textarea
              id="fm-type-input"
              ref={input}
              data-test="fm-type-input"
              value={typed}
              onChange={onTyped}
              onPaste={blockPaste}
              onDrop={blockPaste}
              onContextMenu={blockPaste}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              autocapitalize="off"
              autocorrect="off"
              rows={3}
              enterKeyHint="done"
            />
            <div className="fm-stats" aria-live="polite">
              <span data-test="fm-wpm">WPM <b className={liveWpm >= pace.wpm ? 'ok' : 'wait'}>{startedAt ? liveWpm.toFixed(0) : '—'}</b></span>
              <span data-test="fm-acc">ACC <b className={liveAcc >= (pending.accuracy || 0.95) ? 'ok' : 'wait'}>{typed ? `${Math.round(liveAcc * 100)}%` : '—'}</b></span>
              <span className="fm-need" data-test="fm-need" data-phone={pace.phone ? '1' : undefined}>{pace.phone ? `Phone pace: ${pace.wpm} WPM today` : `${pace.wpm} WPM`} · {Math.round((pending.accuracy || 0.95) * 100)}%</span>
            </div>
            {grade && !grade.passed && <p className="fm-jab" data-test="fm-typing-result">{grade.wpm} WPM · {Math.round((grade.accuracy || 0) * 100)}%</p>}
            <div className="fm-type-actions">
              <button className="m-btn" type="submit" data-test="fm-typing-submit" disabled={busy || !typed}>{busy ? '[ WAIT ]' : '[ SUBMIT ]'}</button>
            </div>
          </form>
        )}
        {stage === 'math' && (
          <form className="fm-math" onSubmit={submit}>
            <label htmlFor="fm-ans" className={`fm-q ${problem.word ? 'word' : ''}`} data-test="fm-q">{problem.word ? problem.text : `${problem.text} =`}</label>
            <input id="fm-ans" ref={input} inputMode="numeric" autoComplete="off" maxLength={6} value={answer} onChange={(e) => setAnswer(e.target.value.replace(/[^\d]/g, ''))} />
            <button className="m-btn" disabled={busy || !answer}>[ ANSWER ]</button>
          </form>
        )}
        {stage === 'done' && (
          <div className="fm-math">
            {typingTest
              ? <span className="fm-q" data-test="fm-typing-pass">{done.wpm} WPM · {Math.round((done.accuracy || 0) * 100)}% · CLEARED</span>
              : <span className="fm-q">{done.bonus ? `+$${done.bonus} "CAN COUNT" BONUS` : done.misses ? 'NO BONUS AFTER A MISS' : 'CLOCK-IN CLEARED'}</span>}
            <button autoFocus className="m-btn" data-test="fm-typing-done" onClick={() => onDone(done)}>[ BACK TO THE MINE ]</button>
          </div>
        )}
      </div>
    </div>
  );
}
