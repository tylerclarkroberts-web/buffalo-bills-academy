// The Foreman's 9th grade math worksheet: how a negative bankroll gets cleared. The server writes and grades it.
import React, { useEffect, useState } from 'react';
import { api, refreshSession, useSession, signInUrl } from '../api.js';
import { useCoarsePointer } from '../ui.jsx';
import { Link } from '../Shell.jsx';
import { money } from '../util.js';
import './leprechaun.css';

const PER_PAGE = 4; // phones turn pages instead of scrolling

export default function Worksheet() {
  const { me, loading } = useSession();
  const coarse = useCoarsePointer();
  const [sheet, setSheet] = useState(null); const [answers, setAnswers] = useState(Array(12).fill(''));
  const [marks, setMarks] = useState([]); const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [paid, setPaid] = useState(null);
  const key = `bba.worksheet.${me?.id}`;
  useEffect(() => {
    if (!me) return;
    api('GET', '/foreman-math').then(setSheet).catch((e) => setMsg(e.message));
    try { const a = JSON.parse(sessionStorage.getItem(key)); if (a?.length === 12) setAnswers(a); } catch { /* fresh sheet */ }
  }, [me?.id]);
  const type = (i, v) => {
    const next = answers.map((a, k) => (k === i ? v : a)); setAnswers(next);
    setMarks((m) => m.map((x, k) => (k === i ? undefined : x)));
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const hand = async (e) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      const r = await api('POST', '/foreman-math', { answers });
      setMarks(r.results);
      if (r.passed) { setPaid(r.paid); try { sessionStorage.removeItem(key); } catch { /* fine */ } await refreshSession(); }
      else {
        const wrong = r.results.filter((x) => !x).length;
        if (wrong) { setPage(Math.floor(r.results.indexOf(false) / PER_PAGE)); setMsg(`${12 - wrong} of 12. Fix the red ones.`); }
        else setMsg(`All 12 right. Now cash out the ${money(r.tableChips)} you still have on a table. It pays first.`);
      }
    } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  };

  if (!me) return <div className="screen lg-desk">{!loading && <div className="lg-paper lg-blank"><h1>The Foreman&rsquo;s worksheet</h1><a className="lg-ink-btn" href={signInUrl('/worksheet')}>Sign in</a></div>}</div>;
  if (!sheet) return <div className="screen lg-desk"><p className="muted">{msg || 'Sharpening a pencil\u2026'}</p></div>;
  if (paid !== null || !sheet.questions.length) {
    const stamped = paid !== null || !!sheet.paidAt;
    return (
      <div className="screen lg-desk">
        <div className="lg-paper lg-blank" data-test="worksheet-done">
          <p className="lg-kicker">The Foreman &middot; Ledger</p>
          <h1>{stamped ? 'Debt cleared.' : 'You owe nothing.'}</h1>
          {stamped && <p className="lg-stamp" data-test="paid-stamp">Paid in full</p>}
          <p className="lg-sub">{paid !== null ? `${money(paid)} forgiven. Bankroll back to $0.` : 'Come back if you end up in the red.'}</p>
          <Link to="/" className="lg-ink-btn">Back to the lobby</Link>
        </div>
      </div>
    );
  }
  const pages = Math.ceil(sheet.questions.length / PER_PAGE);
  const shown = coarse ? sheet.questions.slice(page * PER_PAGE, (page + 1) * PER_PAGE) : sheet.questions;
  const filled = answers.filter((a) => a.trim()).length;
  return (
    <div className="screen lg-desk">
      <form className="lg-paper" onSubmit={hand} data-test="worksheet">
        <header className="lg-head">
          <div>
            <p className="lg-kicker">The Foreman &middot; 9th grade math &middot; about 5 minutes</p>
            <h1>Work off your debt.</h1>
          </div>
          <p className="lg-owed"><span>You owe</span>{money(sheet.debt)}</p>
        </header>
        <ol className="lg-qs">
          {shown.map((q) => (
            <li key={q.id} className={marks[q.id] === true ? 'ok' : marks[q.id] === false ? 'no' : ''}>
              <span className="lg-n">{q.id + 1}</span>
              <label htmlFor={`q${q.id}`}><small>{q.topic}</small>{q.text}</label>
              <input id={`q${q.id}`} data-test={`q${q.id}`} value={answers[q.id]} onChange={(e) => type(q.id, e.target.value)} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck="false" maxLength={24} aria-invalid={marks[q.id] === false} />
              <i aria-label={marks[q.id] === true ? 'Right' : marks[q.id] === false ? 'Wrong' : undefined}>{marks[q.id] === true ? '\u2713' : marks[q.id] === false ? '\u2717' : ''}</i>
            </li>
          ))}
        </ol>
        <footer className="lg-foot">
          <p role="status" data-test="worksheet-msg">{msg || 'All 12 right clears it. Fractions like 1/2 are fine.'}</p>
          {coarse && (
            <div className="lg-pager">
              <button type="button" className="lg-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Back</button>
              <span>{page + 1} / {pages}</span>
              <button type="button" className="lg-ghost" data-test="worksheet-next" disabled={page === pages - 1} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
          {(!coarse || page === pages - 1 || filled === 12) && <button type="submit" className="lg-ink-btn" data-test="worksheet-submit" disabled={busy || filled < 12}>{busy ? 'Grading\u2026' : filled < 12 ? `${filled} of 12 answered` : 'Hand it in'}</button>}
        </footer>
      </form>
    </div>
  );
}
