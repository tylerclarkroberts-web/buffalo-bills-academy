// /bichos: the Bichos front end (your matches, pick a squad and an island) and /bichos/CODE (a match: its
// waiting room, then the game). Full screen like El Halo; no money anywhere.
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { refreshTurns } from '../turns/useTurns.js';
import { generate, W, H, WATER0 } from '../../../server/bichos/terrain.js';
import { THEMES, bugSprite } from './render.js';
import './bichos.css';

const Game = lazy(() => import('./Game.jsx'));
const THEME_IDS = ['granero', 'minas', 'jardin', 'desierto'];
const LEVEL_LABEL = { facil: 'Fácil', normal: 'Normal', chingon: 'Chingón' };

export function BugIcon({ sp, size = 40 }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    const spr = bugSprite(sp, null); x.imageSmoothingEnabled = false;
    if (spr) x.drawImage(spr, 0, 0, c.width, c.height); else { x.fillStyle = '#c96'; x.beginPath(); x.arc(c.width / 2, c.height / 2, c.width / 3, 0, 6.3); x.fill(); }
  }, [sp]);
  return <canvas ref={ref} width={64} height={64} style={{ width: size, height: size }} className="bx-bugicon" aria-hidden="true" />;
}

function IslandThumb({ theme }) {
  const ref = useRef(null);
  useEffect(() => {
    let dead = false;
    const t = setTimeout(() => {
      const c = ref.current; if (!c || dead) return;
      const th = THEMES[theme], x = c.getContext('2d'), w = c.width, h = c.height;
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, th.sky[2]); g.addColorStop(1, th.sky[0]); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const m = generate(THEME_IDS.indexOf(theme) * 977 + 31, theme), img = x.getImageData(0, 0, w, h), d = img.data;
      const sx = W / w, sy = H / h;
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        const X = Math.floor(xx * sx), Y = Math.floor(yy * sy), i = (yy * w + xx) * 4;
        if (m[Y * W + X]) { const top = !m[Math.max(0, Y - 6) * W + X]; const c2 = top ? th.top[1] : th.soil; d[i] = c2[0]; d[i + 1] = c2[1]; d[i + 2] = c2[2]; }
        else if (Y > WATER0) { d[i] = parseInt(th.water[0].slice(1, 3), 16); d[i + 1] = parseInt(th.water[0].slice(3, 5), 16); d[i + 2] = parseInt(th.water[0].slice(5, 7), 16); }
      }
      x.putImageData(img, 0, 0);
    }, 30 + THEME_IDS.indexOf(theme) * 60);
    return () => { dead = true; clearTimeout(t); };
  }, [theme]);
  return <canvas ref={ref} width={120} height={54} className="bx-thumb" aria-hidden="true" />;
}

function Logo({ small = false }) {
  return (
    <div className={`bx-logo ${small ? 'small' : ''}`} aria-label="Bichos">
      <span className="bx-logo-word">BICHOS</span>
      {!small && <span className="bx-logo-sub">Armagedón en el granero</span>}
    </div>
  );
}

function Front() {
  const { me } = useSession();
  const [data, setData] = useState(null);
  const [mode, setMode] = useState('cpu');
  const [theme, setTheme] = useState('granero');
  const [cpu, setCpu] = useState(1);
  const [level, setLevel] = useState('normal');
  const [water, setWater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const [quitCode, setQuitCode] = useState('');
  useEffect(() => { api('GET', '/bichos').then(setData).catch((e) => setErr(e.message)); }, []);
  if (!me) return <div className="bx-front"><Logo /><p className="bx-note">Sign in on the lobby first.</p><button type="button" className="bx-btn" onClick={() => navigate('/')}>Back to the lobby</button></div>;
  const go = async () => {
    setBusy(true); setErr('');
    try { const v = await api('POST', '/bichos/tables', { mode, theme, cpu: mode === 'cpu' ? cpu : 0, level, water }); refreshTurns(); navigate(`/bichos/${v.code}`); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const tables = (data?.tables || []).filter((t) => t.status !== 'over' || !(t.vsCpu ?? t.mode === 'cpu')).slice(0, 4);
  const bonus = data?.bonus, lead = (data?.squad || []).find((b) => b.own) || null;
  const startTutorial = async () => { setBusy(true); setErr(''); try { const v = await api('POST', '/bichos/tutorial'); refreshTurns(); navigate(`/bichos/${v.code}`); } catch (e) { setErr(e.message); setBusy(false); } };
  const forfeit = async () => { setBusy(true); try { const b = await api('POST', '/bichos/tutorial/skip'); refreshTurns(); setData((d) => ({ ...d, bonus: b })); setAsk(false); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const endMatch = async (code) => {
    setBusy(true); setErr('');
    try {
      try { await api('POST', `/bichos/tables/${code}/leave`); } catch (e) { if (e?.status !== 404) throw e; }
      setQuitCode('');
      setData((d) => (d ? { ...d, tables: d.tables.filter((x) => x.code !== code) } : d));
      refreshTurns();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const guided = bonus?.tutorial === 'new';   // your first Bichos is the tutorial: it is the whole screen until you take it or skip it
  return (
    <div className="bx-front" data-test="bichos-front">
      <div className="bx-front-top"><button type="button" className="bx-back" onClick={() => navigate('/?tab=games')}>← Lobby</button></div>
      <Logo />
      {tables.length > 0 && (
        <section className="bx-list" aria-label="Your matches">
          {tables.map((t) => (quitCode === t.code ? (
            <div key={t.code} className="bx-row bx-row-confirm" role="group" aria-label={`End ${t.name}?`} data-test="bichos-row-ask">
              <span className="bx-row-name">End {t.name}?</span>
              <span className="bx-row-acts">
                <button type="button" className="bx-btn small" disabled={busy} onClick={() => setQuitCode('')} data-test="bichos-row-keep">Keep</button>
                <button type="button" className="bx-btn small primary" disabled={busy} onClick={() => endMatch(t.code)} data-test="bichos-row-end">End</button>
              </span>
            </div>
          ) : (
            <div key={t.code} className="bx-row-wrap">
              <button type="button" className={`bx-row ${t.myTurn ? 'up' : ''}`} onClick={() => navigate(`/bichos/${t.code}`)} data-test="bichos-row">
                <span className="bx-row-dots">{t.teams.map((x, i) => x && <i key={i} style={{ background: x.color || '#888' }} />)}</span>
                <span className="bx-row-name">{t.name}</span>
                <span className="bx-row-lab">{t.label}</span>
              </button>
              {(t.vsCpu ?? t.mode === 'cpu') && (
                <button type="button" className="bx-row-quit" disabled={busy} onClick={() => setQuitCode(t.code)} aria-label={`Quit ${t.name}`} data-test="bichos-row-quit">Quit</button>
              )}
            </div>
          )))}
        </section>
      )}
      {guided && (
        <section className="bx-guide" data-test="bichos-guide">
          <small>Start here</small>
          <h2>Learn Bichos in two minutes.</h2>
          <p>{lead ? `${lead.name} ` : 'One of your bugs '}against one easy CPU bug. Walk, jump, aim, fire, change weapons, read the wind. Every step waits for you.</p>
          <div className="bx-pay" data-test="bichos-tut-pay">
            <div><b>${bonus.rewards.tutorial.cash}</b><span>for finishing</span></div>
            <div><b>+{bonus.rewards.tutorial.xp} XP</b><span>{bonus.hasBug && lead ? `for ${lead.name}` : 'for a barn bug'}</span></div>
          </div>
          {err && <p className="bx-err">{err}</p>}
          <button type="button" className="bx-btn primary big" disabled={busy} onClick={startTutorial} data-test="bichos-tut-start">{bonus.activeTutorial ? 'Resume the tutorial' : 'Start the tutorial'}</button>
          <p className="bx-then" data-test="bichos-first-banner">Then win your first real match for <b>$1,000 + 100 XP</b>.</p>
          {ask ? (
            <div className="bx-ask" role="alertdialog" aria-label="Skip the tutorial">
              <span>Skip it and the ${bonus.rewards.tutorial.cash} + {bonus.rewards.tutorial.xp} XP is gone for good. You can still replay it for practice.</span>
              <button type="button" className="bx-btn small primary" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="bx-btn small" disabled={busy} onClick={forfeit} data-test="bichos-tut-forfeit">Skip, forfeit</button>
            </div>
          ) : <button type="button" className="bx-linkbtn" onClick={() => setAsk(true)} data-test="bichos-tut-skip-link">Skip the tutorial · forfeits the ${bonus.rewards.tutorial.cash}</button>}
        </section>
      )}
      {!guided && bonus?.firstWin === 'open' && (
        <div className="bx-banner-first" data-test="bichos-first-banner"><small>First win</small><b>$1,000 + 100 XP</b><span>Win any match, once per player</span></div>
      )}
      {!guided && <section className="bx-setup" data-test="bichos-setup">
        <div className="bx-seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'cpu'} className={mode === 'cpu' ? 'on' : ''} onClick={() => setMode('cpu')}>vs CPU</button>
          <button type="button" role="tab" aria-selected={mode === 'friends'} className={mode === 'friends' ? 'on' : ''} onClick={() => setMode('friends')}>With friends</button>
        </div>
        <div className="bx-squad" data-test="bichos-squad">
          {(data?.squad || Array(4).fill(null)).map((b, i) => (
            <div key={i} className="bx-sq">{b ? <BugIcon sp={b.sp} size={46} /> : <span className="bx-bugicon ph" />}<b>{b?.name || '…'}</b>{b && <small>{b.own ? 'your barn' : 'stray'}</small>}</div>
          ))}
        </div>
        <div className="bx-islands" role="radiogroup" aria-label="Island">
          {THEME_IDS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={theme === id} className={`bx-isl ${theme === id ? 'on' : ''}`} onClick={() => setTheme(id)}>
              <IslandThumb theme={id} /><span>{THEMES[id].label}</span>
            </button>
          ))}
        </div>
        <div className="bx-opts">
          {mode === 'cpu' && <label className="bx-opt"><span>CPU teams</span><span className="bx-mini">{[1, 2, 3].map((n) => <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>)}</span></label>}
          <label className="bx-opt"><span>CPU skill</span><span className="bx-mini">{Object.entries(LEVEL_LABEL).map(([k, l]) => <button key={k} type="button" className={level === k ? 'on' : ''} onClick={() => setLevel(k)}>{l}</button>)}</span></label>
          <label className="bx-opt"><span>Agua sube <small>sea rises every go</small></span><button type="button" className={`bx-sw ${water ? 'on' : ''}`} role="switch" aria-checked={water} onClick={() => setWater(!water)}><i /></button></label>
        </div>
        {err && <p className="bx-err">{err}</p>}
        <button type="button" className="bx-btn primary big" disabled={busy || !data} onClick={go} data-test="bichos-start">{busy ? 'Building islands…' : mode === 'cpu' ? '¡A la guerra!' : 'Make the match'}</button>
        <p className="bx-note">{mode === 'cpu' ? 'Instant. The CPU goes right after you.' : 'Up to 4 teams. Everyone gets 24 hours a go.'} Free to play.</p>
        {bonus && bonus.tutorial !== 'new' && <button type="button" className="bx-linkbtn" onClick={startTutorial} data-test="bichos-tut-replay-link">{bonus.activeTutorial ? 'Resume the tutorial' : bonus.tutorial === 'done' ? 'Replay the tutorial' : 'Take the tutorial (practice, no reward)'}</button>}
      </section>}
    </div>
  );
}

function Room({ code }) {
  const { me } = useSession();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [cpu, setCpu] = useState(0);
  const [copied, setCopied] = useState(false);
  const [gameKey, setGameKey] = useState(0);
  const load = () => api('GET', `/bichos/tables/${code}`).then((x) => { setV(x); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v?.status !== 'lobby') return undefined; const id = setInterval(load, 4000); return () => clearInterval(id); }, [v?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return <div className="bx-front"><Logo /><p className="bx-note">Sign in on the lobby, then open the invite again.</p><button type="button" className="bx-btn" onClick={() => navigate('/')}>Lobby</button></div>;
  if (err && !v) return <div className="bx-front"><Logo small /><p className="bx-err">{err}</p><button type="button" className="bx-btn" onClick={() => navigate('/bichos')}>Bichos home</button></div>;
  if (!v) return <div className="bx-front"><Logo small /><p className="bx-note">Loading…</p></div>;
  const act = async (path, body) => { setBusy(true); setErr(''); try { const x = await api('POST', `/bichos/tables/${code}/${path}`, body); refreshTurns(); if (x?.code) setV(x); else load(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  if (v.status === 'playing' || v.status === 'over') {
    const rematch = v.mode === 'tutorial' ? async () => { try { const x = await api('POST', '/bichos/tutorial'); refreshTurns(); navigate(`/bichos/${x.code}`); setGameKey((k) => k + 1); } catch (e) { setErr(e.message); } }
      : (v.vsCpu || v.mode === 'cpu') ? async () => { try { const x = await api('POST', '/bichos/tables', { mode: 'cpu', ...v.settings, cpu: Math.max(1, v.settings?.cpu || v.seats?.filter((s) => s?.bot).length || 1) }); refreshTurns(); navigate(`/bichos/${x.code}`); setGameKey((k) => k + 1); } catch (e) { setErr(e.message); } } : null;
    return <Suspense fallback={<div className="bx-front"><Logo small /></div>}><Game key={`${code}.${gameKey}`} view={v} onExit={() => navigate('/bichos')} onRematch={rematch} /></Suspense>;
  }
  const url = `${window.location.origin}/bichos/${code}`;
  const share = async () => {
    try { if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ title: 'Bichos', text: `Bring your bugs. ${v.name}`, url }); else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } } catch { /* cancelled */ }
  };
  const seated = v.me >= 0;
  return (
    <div className="bx-front" data-test="bichos-room">
      <div className="bx-front-top"><button type="button" className="bx-back" onClick={() => navigate('/bichos')}>← Bichos</button></div>
      <Logo small />
      <h2 className="bx-room-name">{v.name}</h2>
      <section className="bx-seats">
        {v.seats.map((s, i) => s && (
          <div key={i} className="bx-seat"><b>{s.teamName}</b><span className="bx-seat-bugs">{s.bugs.map((b, k) => <BugIcon key={k} sp={b.sp} size={30} />)}</span><small>{s.name}{v.hostId && i === 0 ? ' · host' : ''}</small></div>
        ))}
        {v.seats.length < 4 && <div className="bx-seat open">Waiting for teams… ({v.seats.length}/4)</div>}
      </section>
      <button type="button" className="bx-btn" onClick={share}>{copied ? 'Link copied!' : 'Share the invite link'}</button>
      {!seated && <button type="button" className="bx-btn primary big" disabled={busy} onClick={() => act('join')} data-test="bichos-join">Bring my bugs</button>}
      {v.isHost && (
        <>
          <label className="bx-opt"><span>Add CPU teams</span><span className="bx-mini">{[0, 1, 2, 3].filter((n) => n + v.seats.length <= 4).map((n) => <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>)}</span></label>
          <button type="button" className="bx-btn primary big" disabled={busy || v.seats.length + cpu < 2} onClick={() => act('start', { cpu })} data-test="bichos-room-start">Start the war</button>
          {v.seats.length + cpu < 2 && <p className="bx-note">Two teams to fight: share the link or add a CPU team.</p>}
        </>
      )}
      {seated && !v.isHost && <p className="bx-note">Waiting for {v.seats[0]?.name || 'the host'} to start.</p>}
      {err && <p className="bx-err">{err}</p>}
      <p className="bx-note">24 hours a go. Free to play.</p>
    </div>
  );
}

export default function BichosPage({ code }) {
  return <div className="bx-root">{code ? <Room key={code} code={code} /> : <Front />}</div>;
}
