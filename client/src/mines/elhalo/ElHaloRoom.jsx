import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './elhalo.css';
import { createGame } from './game.js';
import { isCoarse, watchCoarse, needsRotatePrompt, loadSettings, saveSettings, DEFAULT_SETTINGS, canHaptic, GP_HINT } from './controls.js';
import { PAD_ICONS, ICON_SIZE, iconPath } from './padIcons.js';
import { getLookMeta, saveLook } from './net.js';
import { LOOK, LOOK_KEYS, LOOK_EN, DEFAULT_LOOK, cleanLook, lookNeedWave, lookUnlocked, DIFFICULTIES, WEAPONS, BADGES, MODES, PVP, TEAMS, PVP_BADGES } from './logic.js';
import { mountTooltips, t, loadEnglish, saveEnglish } from './translate.js';
import { MUSIC_LEVELS } from './audio.js';
import { LOOK_SWATCH } from './models.js';
import { setElHaloActive } from '../../modes/store.js';

// The EL HALO door in the Hall of Doors: a shared horde match in a sunset box canyon. You wait in the lobby first (pick
// your poncho, sombrero, bigote, bandana and boots; get ready), then everyone drops into the same world: waves of
// luchadores (one in five a high-flying volador), el gordo from wave 3, mariachis, granjeros, padres, chupacabras and worse
// after dark, a supply truck between waves, every building wide open (La Michoacana, the mission, the mansion), street dogs,
// an elote man, and friendly fire very much on. The server
// runs the match (server/elhalo); this folder is its own chunk, loaded when the door opens. Free play: no money.
const coarseNow = () => isCoarse();
const ph = (i, en = false) => (!i ? '' : i.phase === 'pvp' ? (en ? (MODES[i.md]?.en || 'PVP') : (MODES[i.md]?.name || 'PVP')) : i.phase === 'wave' ? (en ? `WAVE ${i.wave}` : `OLEADA ${i.wave}`) : i.phase === 'truck' ? (en ? `${i.winter?"CHRISTMAS EXPRESS":"THE TRUCK"} · WAVE ${i.wave}` : `${i.winter?"EXPRESO NAVIDEÑO":"LA TROCA"} · OLEADA ${i.wave}`) : i.phase === 'break' ? (i.wave ? (en ? `WAVE ${i.wave + 1} IN ${i.cd}` : `OLEADA ${i.wave + 1} EN ${i.cd}`) : (en ? `STARTS IN ${i.cd}` : `EMPIEZA EN ${i.cd}`)) : i.phase === 'over' ? (en ? "IT'S OVER" : 'SE ACABÓ') : i.phase === 'lobby' ? (en ? 'IN THE LOBBY' : 'EN EL LOBBY') : (en ? 'EMPTY' : 'VACÍO'));
const MUSIC_LABEL_EN = { ALTA: 'HIGH', BAJA: 'LOW', OFF: 'OFF' };
const LOOK_LABEL = { poncho: 'PONCHO', sombrero: 'SOMBRERO', hatColor: 'COLOR', bigote: 'BIGOTE', cuello: 'CUELLO', cuelloColor: 'COLOR', botas: 'BOTAS' };
const LOOK_LABEL_EN = { poncho: 'PONCHO', sombrero: 'SOMBRERO', hatColor: 'COLOR', bigote: 'MUSTACHE', cuello: 'COLLAR', cuelloColor: 'COLOR', botas: 'BOOTS' };
const rgb = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
const DOTS = ['#1aa6a6', '#f2598c', '#ffbf26', '#8c66f2', '#66cc4d', '#ff8026', '#4d8cff', '#f2f2f2', '#eb3d47', '#3ddbad', '#d966eb', '#c2db38'];
// Only Normal and Heroic difficulties. Only the host picks.
const DIFFS = [{ id: 'normal', label: 'NORMAL' }, { id: 'heroico', label: 'HEROICO' }];
const FF_LABEL = (on) => (on ? 'AMIGOS: SÍ LASTIMAR' : 'AMIGOS: NO LASTIMAR');
const FF_EN = (on) => (on ? 'FRIENDS: YES HURTING' : 'FRIENDS: NO HURTING');
// the English behind a Spanish string: t() knows the game's copy, and the countdown's bare "EN" becomes "IN".
const enOf = (s) => { const e = t(s); return e ? e.replace(/\sEN\s/g, ' IN ') : (s === 'CONECTANDO…' ? 'CONNECTING…' : null); };
// the end-of-round badges keep their English in the rules table
const badgeEn = (id) => BADGES.find((b) => b.id === id)?.en || PVP_BADGES.find((b) => b.id === id)?.en || '';
const FF_TEAM = (on, en) => (en ? (on ? 'TEAMMATES: YES HURTING' : 'TEAMMATES: NO HURTING') : (on ? 'EQUIPO: SÍ LASTIMAR' : 'EQUIPO: NO LASTIMAR'));
const TEAM_DOT = ['#4d8cff', '#ff8026'];

// the touch pad's icons, and the one card that says what they are: shown by itself the first time
// the pad appears on this device, and from CONTROLES in the menu after that
const ICON_D = Object.fromEntries(Object.entries(PAD_ICONS).map(([k, rows]) => [k, iconPath(rows)]));
const PadIcon = ({ name }) => (
  <svg className="elh-ico" viewBox={`0 0 ${ICON_SIZE} ${ICON_SIZE}`} shapeRendering="crispEdges" aria-hidden="true"><path d={ICON_D[name]} fill="currentColor" /></svg>
);
const HELP_SEEN = 'bba.elhalo.padhelp';
const PAD_WORDS = [['jump', 'JUMP'], ['swap', 'SWAP'], ['nade', 'GRENADE'], ['ads', 'SCOPE']];
function PadHelp({ onClose, english = false }) {
  return (
    <div className={`elh-help${onClose ? ' open' : ''}`} data-test="elhalo-help" role={onClose ? 'dialog' : 'status'} aria-label="Touch controls">
      <p>Left thumb moves. Right thumb looks. Hold FIRE and drag to aim. Hold SWAP to drop gun. The gun reloads itself.</p>
      <ul>
        {PAD_WORDS.map(([id, word]) => <li key={id} data-en={word}>{id === 'nade' ? <i aria-hidden="true">✶</i> : <PadIcon name={id} />}{word}</li>)}
      </ul>
      {onClose && <button type="button" className="m-link" onClick={onClose} data-test="elhalo-help-close" data-en="CLOSE">{english ? 'CLOSE' : 'CERRAR'}</button>}
    </div>
  );
}

// the lobby: who's here and ready, your look with a live turntable preview, and the button that gets you in
function Lobby({ m, info, touch, gpad, look, bestWave, bestDiff, setLookAt, game, note, english, onToggleEnglish }) {
  const joined = m === 'lobby';
  const running = info && !['lobby', 'idle', undefined].includes(info.phase);
  const roster = info?.roster || [];
  const df = info?.df || 'normal';
  const pay = DIFFICULTIES[df]?.pay ?? 1;
  const ff = !!info?.ff;
  const isHost = !!info?.host;
  const md = info?.md || 'horda', pvp = md !== 'horda';
  const onlyHost = english
    ? (info?.hostName ? `Only ${info.hostName} can change this` : 'Only the host can change this')
    : (info?.hostName ? `Solo ${info.hostName} puede cambiar esto` : 'Solo el anfitrión puede cambiar esto');
  const [busy, setBusy] = useState(false);
  const [showLook, setShowLook] = useState(false);
  const subTap = useRef({ n: 0, at: 0 });
  const tapSub = () => {
    const now = Date.now();
    subTap.current = now - subTap.current.at < 1600 ? { n: subTap.current.n + 1, at: now } : { n: 1, at: now };
    if (subTap.current.n >= 3) { subTap.current.n = 0; onToggleEnglish?.(); }
  };
  const act = async (fn) => { if (busy) return; setBusy(true); try { await fn(); } finally { setBusy(false); } };
  const unlockedBest = Math.max(bestWave || 0, info?.bestWave || 0);
  const recDiff = bestDiff || 'normal';
  const recDiffText = english ? (DIFFICULTIES[recDiff]?.en || 'NORMAL') : (DIFFICULTIES[recDiff]?.name || 'NORMAL');
  const liveEs = info ? (info.players ? `${info.players} EN LA CANCHA · ${ph(info, false)}` : 'NADIE TODAVÍA · YOU START IT') : 'CONECTANDO…';
  const liveEn = info ? (info.players ? `${info.players} IN THE CANYON · ${ph(info, true)}` : 'NOBODY YET · YOU START IT') : 'CONNECTING…';
  return (
    <div className="elh-lobby" data-test="elhalo-lobby">
      <div className="elh-lb-head">
        <h2 className="elh-logo elh-lb-logo">EL HALO</h2>
        <p className="elh-sub" data-en={pvp ? 'NO HORDE. JUST YOUR FRIENDS.' : 'HORDE IN THE CANYON'} data-test="elhalo-sub" onClick={tapSub}>{pvp ? (english ? 'NO HORDE. JUST YOUR FRIENDS.' : 'SIN HORDA. NOMÁS TUS AMIGOS.') : (english ? 'HORDE IN THE CANYON' : 'HORDA EN EL CAÑÓN')}</p>
        {unlockedBest > 0 && (
          <p className="elh-lb-rec" data-test="elhalo-best-record" data-en={`BEST: WAVE ${unlockedBest} · ${DIFFICULTIES[recDiff]?.en || 'NORMAL'}`}>
            {english ? `BEST: WAVE ${unlockedBest} · ${recDiffText}` : `RÉCORD: OLEADA ${unlockedBest} · ${recDiffText}`}
          </p>
        )}
      </div>
      <div className="elh-lb-preview" data-preview data-test="elhalo-preview" aria-label="Your character, turning slowly" role="img" />
      <div className="elh-lb-panel">
        {pvp && joined && (
          <button type="button" className="elh-looks-toggle" aria-expanded={showLook} aria-controls="elh-looks"
            data-test="elhalo-looks-toggle" data-en="OUTFIT" onClick={() => setShowLook(v => !v)}>
            {showLook ? '▾' : '▸'} {english ? 'OUTFIT' : 'ATUENDO'}
          </button>
        )}
        <div className="elh-lb-looks" id="elh-looks" data-test="elhalo-looks">
          {LOOK_KEYS.map((k, i) => {
            if (info?.winter && (k === 'sombrero' || k === 'hatColor')) return null;
            const opts = LOOK[k], v = look[i] ?? 0, o = opts[v];
            const rawName = typeof o === 'string' ? o : o?.name ?? String(v);
            const enName = LOOK_EN[k]?.[v];
            const showName = english && enName ? enName : rawName;
            const need = lookNeedWave(k, v), ok = lookUnlocked(k, v, unlockedBest);
            const name = ok ? showName : (english ? `🔒 ${showName} (W.${need})` : `🔒 ${rawName} (OL.${need})`);
            const sw = LOOK_SWATCH[k]?.[v] || null;
            return (
              <div className="elh-sel" key={k} data-test={`look-${k}`}>
                <small data-en={LOOK_LABEL_EN[k] || undefined}>{english ? (LOOK_LABEL_EN[k] || k.toUpperCase()) : (LOOK_LABEL[k] || k.toUpperCase())}</small>
                <button type="button" aria-label={`Previous ${LOOK_LABEL[k]}`} onClick={() => setLookAt(i, (v + opts.length - 1) % opts.length)} data-test={`look-${k}-prev`}>‹</button>
                <span data-en={ok ? (enName || undefined) : `LOCKED · WAVE ${need}`}>{sw && <i style={{ background: rgb(sw) }} />}{name}</span>
                <button type="button" aria-label={`Next ${LOOK_LABEL[k]}`} onClick={() => setLookAt(i, (v + 1) % opts.length)} data-test={`look-${k}-next`}>›</button>
              </div>
            );
          })}
        </div>
        <ul className="elh-roster" data-test="elhalo-roster" aria-label="Players">
          {roster.length ? roster.map((r) => (
            <li key={r.id} className={`${r.me ? 'me' : ''}${r.ready ? ' ready' : ''}`} data-test="roster-row">
              <i style={{ background: md === 'teams' && (r.team === 0 || r.team === 1) ? TEAM_DOT[r.team] : DOTS[r.color % DOTS.length] }} />
              <b>{r.name}</b>{r.host && <em title="Host">★</em>}
              <span data-en={running ? 'PLAYING' : r.ready ? '✓ IN CANYON' : undefined}>{running ? (english ? 'PLAYING' : 'JUGANDO') : r.ready ? (english ? '✓ IN CANYON' : '✓ EN CANCHA') : '…'}</span>
            </li>
          )) : <li className="empty" data-en="NOBODY YET">{english ? 'NOBODY YET' : 'NADIE TODAVÍA'}</li>}
        </ul>
        <p className="elh-live" data-test="elhalo-live" data-en={liveEn}>{english ? liveEn : liveEs}</p>
        <div className="elh-lb-diffs" role="group" aria-label={english ? 'Mode' : 'Modo'}>
          {Object.values(MODES).map((mo) => (
            <button key={mo.id} type="button" className={`m-btn${md === mo.id ? ' on' : ''}`} aria-pressed={md === mo.id} disabled={!isHost} title={isHost ? undefined : onlyHost}
              onClick={() => act(() => game()?.setMode?.(mo.id))} data-test={`elhalo-mode-${mo.id}`} data-en={mo.en}>{english ? mo.en : mo.name}</button>
          ))}
        </div>
        {!pvp && (
        <div className="elh-lb-diffs" role="group" aria-label={english ? 'Difficulty' : 'Dificultad'}>
          {DIFFS.map((d) => (
            <button key={d.id} type="button" className={`m-btn${df === d.id ? ' on' : ''}`} aria-pressed={df === d.id} disabled={!isHost} title={isHost ? undefined : onlyHost}
              onClick={() => act(() => game()?.setDifficulty?.(d.id))} data-test={`elhalo-diff-${d.id}`} data-en={DIFFICULTIES[d.id]?.en || d.label}>{english ? (DIFFICULTIES[d.id]?.en || d.label) : d.label}</button>
          ))}
        </div>
        )}
        {pvp && (
          <div className="elh-lb-diffs" role="group" aria-label={english ? 'Kill limit and clock' : 'Bajas y reloj'}>
            {(PVP.kills[md] || []).map((k) => (
              <button key={k} type="button" className={`m-btn${info?.lk === k ? ' on' : ''}`} aria-pressed={info?.lk === k} disabled={!isHost} title={isHost ? undefined : onlyHost}
                onClick={() => act(() => game()?.setMode?.(md, { kills: k }))} data-test={`elhalo-kills-${k}`} data-en={`${k} KILLS`}>{k} {english ? 'KILLS' : 'BAJAS'}</button>
            ))}
            {PVP.mins.map((mn) => (
              <button key={mn} type="button" className={`m-btn${info?.lm === mn ? ' on' : ''}`} aria-pressed={info?.lm === mn} disabled={!isHost} title={isHost ? undefined : onlyHost}
                onClick={() => act(() => game()?.setMode?.(md, { mins: mn }))} data-test={`elhalo-mins-${mn}`}>{mn} MIN</button>
            ))}
          </div>
        )}
        {md === 'teams' && joined && (
          <div className="elh-lb-diffs elh-lb-teams" role="group" aria-label={english ? 'Your side' : 'Tu lado'}>
            {TEAMS.map((tm) => (
              <button key={tm.id} type="button" className={`m-btn${info?.team === tm.id ? ' on' : ''}`} aria-pressed={info?.team === tm.id} style={{ '--team': TEAM_DOT[tm.id] }}
                onClick={() => act(() => game()?.setTeam?.(info?.team === tm.id ? -1 : tm.id))} data-test={`elhalo-team-${tm.id}`} data-en={tm.en}>{english ? tm.en : tm.name}</button>
            ))}
          </div>
        )}
        <p className="elh-set">
          {pvp
            ? <span className="elh-pay" data-test="elhalo-pvp-pay" data-en={`PAYS $${PVP.pay.finish} · +$${PVP.pay.win} TO WIN`}>{english ? `PAYS $${PVP.pay.finish} · +$${PVP.pay.win} TO WIN` : `PAGA $${PVP.pay.finish} · +$${PVP.pay.win} SI GANAS`}</span>
            : <span className="elh-pay" data-test="elhalo-diff-pay" data-en={`PAYS ${pay}×`}>{english ? `PAYS ${pay}×` : `PAGA ${pay}×`}</span>}
          {md !== 'ffa' && (
          <button type="button" className={`elh-ff${ff ? ' on' : ''}`} aria-pressed={ff} disabled={!isHost} title={isHost ? undefined : onlyHost}
            onClick={() => act(() => game()?.setFriendlyFire?.(!ff))} data-test="elhalo-ff" data-en={md === 'teams' ? FF_TEAM(ff, true) : FF_EN(ff)}>{md === 'teams' ? FF_TEAM(ff, english) : (english ? FF_EN(ff) : FF_LABEL(ff))}</button>
          )}
        </p>
        {note && <p className="elh-note" role="alert">{note}</p>}
        <div className="elh-lb-btns">
          {!joined && <button className="m-btn" onClick={() => act(() => game()?.start())} disabled={m === 'loading' || busy} data-test="elhalo-start" data-en={running ? 'COME IN!' : 'JOIN ME'}>▸ {running ? (english ? 'COME IN!' : '¡ENTRAR!') : (english ? 'JOIN ME' : 'UNIRME')}</button>}
          {joined && <button className={`m-btn${info?.ready ? ' on' : ''}`} onClick={() => act(() => game()?.enter())} data-test="elhalo-ready" data-en="ENTER">▸ {english ? 'ENTER' : 'ENTRAR'}</button>}
          {joined && info?.host && <button className="m-btn alt" onClick={() => act(() => game()?.begin())} data-test="elhalo-begin" data-en="START">▸ {english ? 'START' : 'EMPEZAR'}</button>}
        </div>
        {joined && <p className="elh-keys" data-en="ROAM · SHOOT THE TOWER BELL TO START">{english ? 'ROAM · SHOOT THE TOWER BELL TO START' : 'PASEO · DISPARA A LA CAMPANA DE LA TORRE'}</p>}
        {gpad && <p className="elh-keys" data-test="elhalo-gamepad-hint">{joined ? `A enter${info?.host ? ' · Menu start' : ''}` : GP_HINT}</p>}
        {!touch && !gpad && !joined && <p className="elh-keys">WASD · mouse · click fire · right-click zoom · E action / pickup · X drop · G grenade · T grenade type · F smack · R reload · Q swap · Tab scores</p>}
      </div>
    </div>
  );
}

function Board({ rows, onClose, touch, english = false }) {
  const meta = rows.meta || { md: 'horda' }, pvp = meta.md !== 'horda';
  const dot = (r) => <i style={{ background: `rgb(${r.color.map((v) => Math.round(v * 255)).join(',')})` }} />;
  const tag = (r) => (r.away ? <span data-en="(AWAY)">{english ? ' (AWAY)' : ' (fuera)'}</span> : r.downed ? ' ↓' : r.dead ? ' ✝' : '');
  if (pvp) {
    const teams = meta.md === 'teams';
    return (
      <div className="elh-board" data-test="elhalo-board" role="dialog" aria-label="Scoreboard">
        {teams && <p className="elh-board-head" data-test="elhalo-board-teams"><b style={{ color: TEAM_DOT[0] }}>{english ? 'NORTH' : 'NORTE'} {meta.ts[0]}</b> · <b style={{ color: TEAM_DOT[1] }}>{meta.ts[1]} {english ? 'SOUTH' : 'SUR'}</b> <small>{english ? `TO ${meta.lk}` : `A ${meta.lk}`}</small></p>}
        <table>
          <thead><tr><th data-en="PLAYER">{english ? 'PLAYER' : 'JUGADOR'}</th><th title="Score" data-en="SCORE">PTS</th><th title="Kills">✶</th><th title="Assists">+</th><th title="Deaths">✝</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`${r.me ? 'me' : ''}${r.away ? ' away' : ''}`}>
                <td>{dot(r)}{r.name}{tag(r)}</td><td>{r.frags}</td><td>{r.pvp}</td><td>{r.assists}</td><td>{r.deaths}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {touch && <button className="m-link" onClick={onClose} data-test="elhalo-board-close" data-en="CLOSE">{english ? 'CLOSE' : 'CERRAR'}</button>}
      </div>
    );
  }
  return (
    <div className="elh-board" data-test="elhalo-board" role="dialog" aria-label="Scoreboard">
      <table>
        <thead><tr><th data-en="PLAYER">{english ? 'PLAYER' : 'JUGADOR'}</th><th data-en="POINTS">PTS</th><th title="Horde kills">✶</th><th title="Player kills">PVP</th><th title="Times downed">↓</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`${r.me ? 'me' : ''}${r.away ? ' away' : ''}`}>
              <td><i style={{ background: `rgb(${r.color.map((v) => Math.round(v * 255)).join(',')})` }} />{r.name}{r.away ? <span data-en="(AWAY)">{english ? ' (AWAY)' : ' (fuera)'}</span> : r.downed ? ' ↓' : r.dead ? ' ✝' : ''}</td>
              <td>{r.score.toLocaleString()}</td><td>{r.kills}</td><td>{r.pvp}</td><td>{r.deaths}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {touch && <button className="m-link" onClick={onClose} data-test="elhalo-board-close" data-en="CLOSE">{english ? 'CLOSE' : 'CERRAR'}</button>}
    </div>
  );
}

export default function ElHaloRoom({ onExit, elapsedMs, exitLabel = '◄ BACK TO THE HALL', showShift = true, inline = false }) {
  const canvas = useRef(null), stage = useRef(null), game = useRef(null), hostRef = useRef(null), roomRef = useRef(null);
  const [touch, setTouch] = useState(coarseNow);
  const [gpad, setGpad] = useState(false); // a controller is plugged in (browsers show one only after a button on it is pressed)
  useEffect(() => {
    const see = () => { try { setGpad([...(navigator.getGamepads?.() || [])].some((q) => q?.connected)); } catch { setGpad(false); } };
    see(); window.addEventListener('gamepadconnected', see); window.addEventListener('gamepaddisconnected', see);
    return () => { window.removeEventListener('gamepadconnected', see); window.removeEventListener('gamepaddisconnected', see); };
  }, []);
  const [muted, setMuted] = useState(() => localStorage.getItem('bba.elhalo.muted') === '1');
  const [english, setEnglish] = useState(() => loadEnglish());
  const toggleEnglish = () => setEnglish((v) => !v);
  const [mode, setMode] = useState({ mode: 'loading' });
  const [info, setInfo] = useState(null);
  const [board, setBoard] = useState(null); // rows while the scoreboard is open
  const [look, setLook] = useState(DEFAULT_LOOK);
  const [bestWave, setBestWave] = useState(0);
  const [bestDiff, setBestDiff] = useState(null);
  const [music, setMusic] = useState(() => Math.max(0, Math.min(MUSIC_LEVELS.length - 1, +(localStorage.getItem('bba.elhalo.music') || 0) || 0)));
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(() => loadSettings());
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [rotateOk, setRotateOk] = useState(false);
  const [help, setHelp] = useState(null); // 'auto' the first time the pad shows, 'open' from the menu
  const saveT = useRef(0);
  const equipped = useRef(DEFAULT_LOOK);
  const exitRef = useRef(onExit); exitRef.current = onExit;
  const fsOnce = useRef(false);

  useEffect(() => {
    setElHaloActive(true);
    return () => setElHaloActive(false);
  }, []);
  useEffect(() => watchCoarse(setTouch), []);
  useEffect(() => {
    const go = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', go);
    window.visualViewport?.addEventListener('resize', go);
    screen.orientation?.addEventListener?.('change', go);
    return () => {
      window.removeEventListener('resize', go);
      window.visualViewport?.removeEventListener('resize', go);
      screen.orientation?.removeEventListener?.('change', go);
    };
  }, []);
  const tall = needsRotatePrompt(vp.w, vp.h);
  useEffect(() => { if (!tall) setRotateOk(false); }, [tall]);
  const padLive = touch && mode.mode === 'playing' && !(info?.phase === 'over' && info?.joined && info?.last);
  useEffect(() => { // the controls card: once per device, by itself, for a few seconds
    if (!padLive) return undefined;
    try { if (localStorage.getItem(HELP_SEEN) === '1') return undefined; localStorage.setItem(HELP_SEEN, '1'); } catch { return undefined; }
    setHelp('auto');
    const gone = () => setHelp((h) => (h === 'auto' ? null : h));
    const id = setTimeout(gone, 12000);
    return () => { clearTimeout(id); gone(); };
  }, [padLive]);

  useEffect(() => {
    const prevTitle = document.title; document.title = 'EL HALO · HALL OF DOORS';
    let g;
    try {
      g = createGame({ canvas: canvas.current, root: stage.current, touch, muted, musicLevel: music, english, reduceMotion: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
        onMode: (m, extra) => setMode({ mode: m, ...extra }), onInfo: setInfo, onBoard: (on) => setBoard(on ? game.current?.board() : null) });
    } catch (err) { setMode({ mode: 'error', msg: String(err?.message || err) }); return () => { document.title = prevTitle; }; }
    game.current = g; window.__elHalo = g;
    getLookMeta().then((meta) => {
      if (!meta || game.current !== g) return;
      const bw = meta.bestWave || 0;
      setBestWave(bw);
      setBestDiff(meta.bestDiff || null);
      if (meta.look) { const c = cleanLook(meta.look, bw); equipped.current = c; setLook(c); g.setLook(c); }
    });
    const onKey = (e) => {
      if (e.key === 'Tab' && g.mode === 'playing') { e.preventDefault(); if (e.type === 'keydown') setBoard(g.board()); else setBoard(null); return; }
      if (e.defaultPrevented || e.type !== 'keydown' || e.key !== 'Escape') return;
      if (g.locked() || g.justUnlocked()) return; // that Esc just released the mouse: the menu shows, you stay
      e.preventDefault(); exitRef.current();
    };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); g.dispose(); if (window.__elHalo === g) delete window.__elHalo; game.current = null; document.title = prevTitle; };
  }, []);
  useEffect(() => mountTooltips(roomRef.current), []); // the English behind the Spanish: one tooltip for the whole room
  useEffect(() => { localStorage.setItem('bba.elhalo.muted', muted ? '1' : '0'); game.current?.setMuted(muted); }, [muted]);
  useEffect(() => { saveEnglish(english); game.current?.setEnglish?.(english); }, [english]);
  useEffect(() => { if (info?.myColor !== null && info?.myColor !== undefined) game.current?.setLook(look, info.myColor); }, [info?.myColor]);
  useEffect(() => { game.current?.setPadMode(touch); }, [touch]);
  const setLookAt = (i, v) => {
    const bw = Math.max(bestWave, info?.bestWave || 0);
    const next = look.slice();
    next[i] = v;
    setLook(next);
    game.current?.setLook(next, info?.myColor ?? undefined);
    // A locked preview must neither replace an equipped slot nor cancel a pending save.
    if (!lookUnlocked(LOOK_KEYS[i], v, bw)) return;
    const saved = equipped.current.slice();
    saved[i] = v;
    equipped.current = saved;
    clearTimeout(saveT.current);
    saveT.current = setTimeout(() => saveLook(saved), 250);
  };
  const cycleMusic = () => { const n = (music + 1) % MUSIC_LEVELS.length; setMusic(n); localStorage.setItem('bba.elhalo.music', String(n)); game.current?.setMusicLevel(n); };
  const changeControls = (partial) => { const next = saveSettings({ ...settings, ...partial }); setSettings(next); game.current?.setControls(next); };
  const goFs = () => {
    if (!touch || fsOnce.current) return;
    const el = document.querySelector('.app') || document.querySelector('.m-elh');
    if (!el || document.fullscreenElement || document.webkitFullscreenElement) return;
    fsOnce.current = true;
    try { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => { fsOnce.current = false; }); } catch { fsOnce.current = false; }
  };
  useEffect(() => { // keep an open scoreboard fresh
    if (!board) return undefined;
    const id = setInterval(() => game.current && setBoard(game.current.board()), 500);
    return () => clearInterval(id);
  }, [!!board]);
  useEffect(() => { // pinch-zoom off while you're in a match (two thumbs are move + look, not a zoom)
    const inMatch = mode.mode === 'playing' || mode.mode === 'paused';
    if (!inMatch) return undefined;
    const meta = document.querySelector('meta[name="viewport"]');
    const prev = meta?.getAttribute('content') || '';
    meta?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    const block = (e) => e.preventDefault();
    document.addEventListener('gesturestart', block, { passive: false });
    document.addEventListener('gesturechange', block, { passive: false });
    document.addEventListener('gestureend', block, { passive: false });
    return () => {
      if (meta && prev) meta.setAttribute('content', prev);
      document.removeEventListener('gesturestart', block);
      document.removeEventListener('gesturechange', block);
      document.removeEventListener('gestureend', block);
    };
  }, [mode.mode]);

  const secs = Math.floor(elapsedMs / 1000);
  // Pin the portal host on first render. On inline /elhalo we stay inside .stage so .topbar remains accessible.
  if (!inline && !hostRef.current) hostRef.current = document.querySelector('.mines') || document.body;
  const host = hostRef.current;
  const m = mode.mode;
  const over = info?.phase === 'over' && info?.joined && info?.last;
  const inMatch = m === 'playing' || m === 'paused';
  const collapseBar = touch && inMatch;
  const showRotate = tall && !rotateOk;
  const compactExit = touch ? '◄ SALIR' : exitLabel;
  const exitEn = /SALIR/.test(collapseBar ? exitLabel : compactExit) ? 'LEAVE' : 'BACK TO THE HALL';
  const musicTag = english ? (MUSIC_LABEL_EN[MUSIC_LEVELS[music][0]] || MUSIC_LEVELS[music][0]) : MUSIC_LEVELS[music][0];
  const openBoard = () => setBoard((b) => (b ? null : game.current.board()));
  const menuBits = (
    <>
      <button type="button" className="m-btn m-doom-exit" onClick={onExit} data-test="elhalo-exit" data-en={exitEn}>{collapseBar ? exitLabel : compactExit}</button>
      <button type="button" className="m-link" onClick={() => { openBoard(); setMenu(false); }} data-test="elhalo-board-btn" data-en="SCOREBOARD">{english ? 'SCOREBOARD' : 'MARCADOR'}</button>
      <button type="button" className="m-link" onClick={() => { setHelp('open'); setMenu(false); }} data-test="elhalo-help-btn" data-en="CONTROLES">{english ? 'CONTROLS' : 'CONTROLES'}</button>
      <button type="button" className="m-link" onClick={cycleMusic} data-test="elhalo-music" title="Music volume" data-en="MUSIC">{english ? 'MUSIC' : 'MÚSICA'} {musicTag}</button>
      <button type="button" className="m-link" onClick={() => setMuted((v) => !v)} aria-pressed={!muted} data-test="elhalo-mute" data-en={muted ? 'SOUND OFF' : 'SOUND ON'}>{muted ? '♪ OFF' : '♪ ON'}<span className="sr-only"> game sound</span></button>
    </>
  );
  const room = (
    <div className={`m-doom m-elh${inline ? ' elh-inline' : ''}${touch ? ' touch' : ''}${inMatch ? ' elh-inmatch' : ''}${touch && vp.w * vp.h >= 700 * 800 ? ' elh-large' : ''}`} role="dialog" aria-label="El Halo" data-test="elhalo-room" data-mode={m} data-lang={english ? 'en' : 'es'} onPointerDown={goFs} ref={roomRef}>
      {!collapseBar && (
        <div className="m-doom-bar m-elh-bar">
          <button className="m-btn m-doom-exit" onClick={onExit} data-test="elhalo-exit" data-en={exitEn}>{compactExit}</button>
          <span className="m-elh-name" aria-hidden="true">EL HALO</span>
          {showShift && <span className="m-dim m-doom-clock" title="Your shift is still on the clock while you're in here">SHIFT {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</span>}
          {touch && m === 'playing' && <button className="m-link" onClick={openBoard} data-test="elhalo-board-btn" data-en="SCOREBOARD">{english ? 'SCOREBOARD' : 'MARCADOR'}</button>}
          <button className="m-link" onClick={cycleMusic} data-test="elhalo-music" title="Music volume" data-en="MUSIC">{english ? 'MUSIC' : 'MÚSICA'} {musicTag}</button>
          <button className="m-link" onClick={() => setMuted((v) => !v)} aria-pressed={!muted} data-test="elhalo-mute" data-en={muted ? 'SOUND OFF' : 'SOUND ON'}>{muted ? '♪ OFF' : '♪ ON'}<span className="sr-only"> game sound</span></button>
        </div>
      )}
      {collapseBar && (
        <button type="button" className="elh-pause" data-test="elhalo-pause" aria-label="Menu" aria-expanded={menu} onClick={() => { setHelp(null); setMenu((v) => !v); }}>{menu ? '✕' : '☰'}</button>
      )}
      {collapseBar && menu && (
        <div className="elh-menu" data-test="elhalo-menu">
          {menuBits}
          <ControlSettings settings={settings} onChange={changeControls} touch english={english} onToggleEnglish={toggleEnglish} />
          {info?.phase === 'lobby' && info?.host && <button type="button" className="m-btn alt" onClick={() => { setMenu(false); game.current?.begin(); game.current?.resume(); }} data-test="elhalo-roam-begin" data-en={info?.md && info.md !== 'horda' ? 'START MATCH' : 'START WAVES'}>▸ {info?.md && info.md !== 'horda' ? (english ? 'START MATCH' : 'EMPEZAR RETA') : (english ? 'START WAVES' : 'EMPEZAR OLEADAS')}</button>}
          {info?.phase === 'lobby' && <button type="button" className="m-link" onClick={() => { setMenu(false); game.current?.backToLobby(); }} data-test="elhalo-back-lobby" data-en="CHANGE LOOK">{english ? 'CHANGE LOOK' : 'CAMBIAR LOOK'}</button>}
          {m === 'paused' && !over && <button type="button" className="m-btn" onClick={() => { setMenu(false); game.current?.resume(); }} data-test="elhalo-resume" data-en="BACK IN">▸ BACK IN</button>}
        </div>
      )}
      <div className="elh-stage" ref={stage}>
        <canvas ref={canvas} className="elh-canvas" data-test="elhalo-canvas" />
        <div className={`elh-hud${over ? ' is-over' : ''}`} aria-hidden={m !== 'playing' || over}>
          <div className="elh-shield-alert" data-h="shieldalert" data-test="elhalo-shield-alert" />
          <div className="elh-vig" data-h="vig" />
          <div className="elh-dmg-edges" data-h="dmgedges" data-test="elhalo-dmg-edges"><i className="top" data-h="dmgT" /><i className="right" data-h="dmgR" /><i className="bottom" data-h="dmgB" /><i className="left" data-h="dmgL" /></div>
          <div className="elh-dir" data-h="dir" data-test="elhalo-dmg-dir"><span data-h="dir0" /><span data-h="dir1" /><span data-h="dir2" /><span data-h="dir3" /></div>
          <div className="elh-top">
            <div className="elh-score"><b data-h="score" data-test="elhalo-pts">0</b><small data-en={info?.md && info.md !== 'horda' ? 'TO' : 'WAVE'}>{info?.md && info.md !== 'horda' ? (english ? 'TO' : 'A') : (english ? 'WAVE' : 'OLEADA')} <span data-h="wave">1</span></small><small className="elh-left" data-h="left" /></div>
            <div className="elh-bars" data-h="bars" data-test="elhalo-shield">
              <div className="elh-shield"><i data-h="shield" /></div>
              <div className="elh-health"><i data-h="health" /></div>
              <small className="elh-shield-warn" data-h="shieldwarn" data-en="SHIELDS DOWN!">{english ? 'SHIELDS DOWN!' : '¡SIN ESCUDO!'}</small>
              <small className="elh-count" data-h="count" />
            </div>
            <div className="elh-ammo" data-h="ammo" data-test="elhalo-ammo-hud">
              <span className="elh-wmeta">
                <i className="elh-wicon" data-h="wicon" data-w="rifle" aria-hidden="true" />
                <span className="elh-wname" data-h="wname" data-en={WEAPONS.rifle.en}>{english ? WEAPONS.rifle.en : 'RIFLE DE ASALTO'}</span>
              </span>
              <b className="elh-ammo-read" data-h="magread" data-test="elhalo-ammo">32 / 192</b>
              <span hidden data-h="mag">32</span><span hidden data-h="reserve">192</span>
              <div className="elh-ammo-toast" data-h="ammotoast" data-test="elhalo-ammo-toast" />
              <span className="elh-ammo-hint" data-h="ammohint" data-test="elhalo-ammo-hint" />
              <i className="elh-reload" data-h="reloadbar"><em data-h="reloadfill" /></i>
              <span className="elh-slots" data-h="slots" />
              <span className="elh-nades" data-h="nades" aria-label="Grenades: piñatas and stickies" data-en="✶ PIÑATA / ◆ STICKY">✶2 ◆0</span>
              <div className="elh-pickfeed" data-h="pickfeed" data-test="elhalo-pickfeed" />
            </div>
          </div>
          <div className="elh-radar" data-test="elhalo-radar"><canvas data-h="radar" className="elh-radarcv" /></div>
          <div className="elh-feed" data-h="feed" data-test="elhalo-feed" />
          <button type="button" className="elh-keydrop" data-h="keyDrop" aria-label={english ? 'Drop floodgate key' : 'Soltar llave'}>
            <svg viewBox="0 0 32 24" width="30" height="23" fill="none" stroke="currentColor" strokeWidth="3.5"><circle cx="8" cy="12" r="6" /><path d="M14 12H30M27 12V20M21 12V18" /></svg>
            <span data-h="keyLabel" />
          </button>
          <button type="button" className="elh-seat-switch" data-h="seatSwitch" data-test="elhalo-seat" />
          <div className="elh-scope" data-h="scope" data-test="elhalo-scope" />
          <div className="elh-optic" data-h="optic" data-test="elhalo-optic"><span className="elh-optic-ring"><i className="t" /><i className="r" /><i className="b" /><i className="l" /><em /></span><small data-h="opticLabel">2×</small></div>
          <div className="elh-reticle" data-h="reticle" data-test="elhalo-reticle"><span /></div>
          <div className="elh-hs" data-h="hs" data-test="elhalo-headshot" data-en="HEADSHOT!">{english ? 'HEADSHOT!' : '¡CABEZA!'}</div>
          <div className="elh-bleed" data-h="bleed" data-test="elhalo-bleed"><i /></div>
          <div className="elh-chile" data-h="chile" data-test="elhalo-chile-timer">
            <span className="elh-chilename" data-h="chilename" />
            <span className="elh-chiletime" data-h="chiletime" data-test="elhalo-chile-time" />
            <i className="elh-chilebar"><em data-h="chilebar" /></i>
          </div>
          <div className="elh-announce">
            <div className="elh-banner" data-h="bannerwrap" role="status"><span className="elh-banner-main" data-h="banner" /><span className="elh-banner-sub" data-h="bannersub" /></div>
            <div className="elh-medal" data-h="medal" role="status" />
          </div>
          <div className="elh-schnuttin" data-h="schnuttin" data-test="elhalo-schnuttin" role="status" />
          <div className="elh-prompt" data-h="prompt" data-test="elhalo-prompt" />
          <div className="elh-pbar" data-h="pbar"><i data-h="promptbar" /></div>
          <div className="elh-down" data-h="down" data-test="elhalo-down" />
        </div>
        {touch && (
          <div className="elh-pad" data-test="elhalo-pad" hidden={m !== 'playing' || over}
            onPointerDownCapture={help === 'auto' ? () => setHelp(null) : undefined}>
            <div className="elh-look" data-pad="look" />
            <div className="elh-stick" data-pad="stick" data-test="elhalo-stick"><div className="elh-base" data-pad="base"><div className="elh-knob" data-pad="knob" /></div></div>
            <button type="button" data-pad-btn="act" className="act" data-h="actbtn" data-test="pad-act" data-en="ACTION">{english ? 'ACTION' : 'ACCIÓN'}</button>
            <button type="button" data-pad-btn="fire" className="fire" data-test="pad-fire">FIRE</button>
            <button type="button" data-pad-btn="jump" data-test="pad-jump" aria-label="Jump"><PadIcon name="jump" /></button>
            <button type="button" data-pad-btn="swap" data-test="pad-swap" aria-label="Swap guns"><PadIcon name="swap" /></button>
            <button type="button" data-pad-btn="grenade" className="nade" data-test="pad-grenade" aria-label="Throw a grenade" data-en="✶ PIÑATA / ◆ STICKY"><span className="frag">✶</span><span className="stk">◆</span><b /></button>
            <button type="button" data-pad-btn="ads" className="ads" data-h="zoombtn" data-test="pad-ads" aria-label="Scope"><PadIcon name="ads" /></button>
            <button type="button" data-pad-btn="equip" className="equip" data-h="equipbtn" data-test="pad-equip" aria-label="Use equipment"><span>⬡</span></button>
          </div>
        )}
        {padLive && help && <PadHelp onClose={help === 'open' ? () => setHelp(null) : null} english={english} />}
        {showRotate && (
          <div className={`elh-rotate${inMatch ? '' : ' slim'}`} data-test="elhalo-rotate">
            <p data-en="Turn your phone sideways to move and aim at the same time.">{english ? 'Turn your phone sideways to move and aim at the same time.' : 'Gira el teléfono de lado para mover y apuntar al mismo tiempo.'}</p>
            <button type="button" data-test="elhalo-rotate-dismiss" onClick={() => setRotateOk(true)} data-en="PLAY ANYWAY">{english ? 'PLAY ANYWAY' : 'JUGAR ASÍ'}</button>
          </div>
        )}
        {board && m === 'playing' && <Board rows={board} touch={touch} onClose={() => setBoard(null)} english={english} />}
        {(m === 'title' || m === 'loading' || m === 'lobby') && (
          <Lobby m={m} info={info} touch={touch} gpad={gpad} look={look} bestWave={bestWave} bestDiff={bestDiff} setLookAt={setLookAt} game={() => game.current} note={mode.note} english={english} onToggleEnglish={toggleEnglish} />
        )}
        {m === 'paused' && !over && !collapseBar && (
          <div className="elh-card" data-test="elhalo-paused">
            <h2 className="elh-logo sm" data-en="PAUSED">{english ? 'PAUSED' : 'PAUSA'}</h2>
            <p>The horde doesn't pause. Neither do your friends.</p>
            <ControlSettings settings={settings} onChange={changeControls} english={english} onToggleEnglish={toggleEnglish} />
            {info?.phase === 'lobby' && info?.host && <button type="button" className="m-btn alt" onClick={() => { game.current?.begin(); game.current?.resume(); }} data-test="elhalo-roam-begin" data-en={info?.md && info.md !== 'horda' ? 'START MATCH' : 'START WAVES'}>▸ {info?.md && info.md !== 'horda' ? (english ? 'START MATCH' : 'EMPEZAR RETA') : (english ? 'START WAVES' : 'EMPEZAR OLEADAS')}</button>}
            {info?.phase === 'lobby' && <button type="button" className="m-link" onClick={() => game.current?.backToLobby()} data-test="elhalo-back-lobby" data-en="CHANGE LOOK">{english ? 'CHANGE LOOK' : 'CAMBIAR LOOK'}</button>}
            <button className="m-btn" onClick={() => game.current?.resume()} data-test="elhalo-resume" data-en="BACK IN">▸ BACK IN</button>
            <p className="elh-keys" data-en="ESC AGAIN TO GO BACK TO THE HALL">{english ? 'ESC AGAIN TO GO BACK TO THE HALL' : 'Esc again to go back to the hall'}</p>
          </div>
        )}
        {over && (m === 'playing' || m === 'paused') && (() => {
          const rows = info.last.board || [];
          const myRow = rows.find((r) => r.id === info.myId || r.me) || rows[0];
          if (info.last.mode && info.last.mode !== 'horda') { // PvP: who won, the score, a little money
            const lst = info.last, teams = lst.mode === 'teams', wins = lst.winners || [];
            const winName = rows.find((r) => r.won)?.name || '?';
            const headEs = teams ? (lst.winTeam >= 0 ? `¡GANÓ EL ${TEAMS[lst.winTeam].name}!` : '¡EMPATE!') : wins.length === 1 ? (wins[0] === info.myId ? '¡GANASTE!' : `¡GANÓ ${winName}!`) : wins.length ? '¡EMPATE!' : 'NADIE GANÓ';
            const headEn = teams ? (lst.winTeam >= 0 ? `${TEAMS[lst.winTeam].en} WINS!` : "IT'S A TIE!") : wins.length === 1 ? (wins[0] === info.myId ? 'YOU WON!' : `${winName} WINS!`) : wins.length ? "IT'S A TIE!" : 'NOBODY WON';
            const cash = myRow?.gains?.cash || 0;
            const gainEs = `${cash > 0 ? `+$${cash}` : '—'} · ${myRow?.frags ?? 0} PTS`;
            return (
              <div className="elh-card elh-over" data-test="elhalo-over">
                <h2 className="elh-logo sm" data-test="elhalo-over-winner" data-en={headEn}>{english ? headEn : headEs}</h2>
                {teams
                  ? <p className="elh-final" data-test="elhalo-over-teams"><span style={{ color: TEAM_DOT[0] }}>{english ? 'NORTH' : 'NORTE'}</span> <b>{lst.teams?.[0] ?? 0}</b> · <b>{lst.teams?.[1] ?? 0}</b> <span style={{ color: TEAM_DOT[1] }}>{english ? 'SOUTH' : 'SUR'}</span></p>
                  : <p className="elh-final" data-en={`FREE-FOR-ALL · FIRST TO ${lst.kills}`}>{english ? 'FREE-FOR-ALL' : 'TODOS CONTRA TODOS'} · {english ? 'FIRST TO' : 'A'} <b>{lst.kills}</b></p>}
                {myRow && <p className="elh-over-gains" data-test="elhalo-over-gains" data-en={`GAINS: ${gainEs}`}><span>{english ? 'GAINS:' : 'GANADO:'}</span> <b>{gainEs}</b></p>}
                <div className="elh-over-scroll" data-test="elhalo-leaderboard-wrap">
                  <table className="elh-overboard" data-test="elhalo-leaderboard">
                    <thead><tr>
                      <th data-en="PLAYER">{english ? 'PLAYER' : 'JUGADOR'}</th><th title="Kills" data-en="KILLS">✶</th><th title="Assists" data-en="ASSISTS">+</th><th title="Deaths" data-en="DEATHS">✝</th><th title="Score" data-en="SCORE">PTS</th>
                      <th title="Gained" data-en="GAINS">{english ? 'GAINS' : 'GANADO'}</th>
                    </tr></thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.id} className={[row.id === info.myId || row.me ? 'me' : '', row.won ? 'top-killer' : ''].filter(Boolean).join(' ')} data-test={`elhalo-row-${row.id}`}>
                          <td>
                            {teams && (row.team === 0 || row.team === 1) && <i className="elh-teamdot" style={{ background: TEAM_DOT[row.team] }} />}
                            <span className="elh-overname">{row.name}</span>
                            {row.won && <span className="elh-crown" title="Winner" data-test="elhalo-top-killer">✶</span>}
                            {!!row.badges?.length && (
                              <span className="elh-badges">
                                {row.badges.map((b) => <i key={b.id} data-test={`elhalo-badge-${b.id}`} title={b.name} data-en={badgeEn(b.id)}>{english ? (badgeEn(b.id) || b.name) : b.name}</i>)}
                              </span>
                            )}
                          </td>
                          <td>{row.kills}</td><td>{row.assists || 0}</td><td>{row.deaths || 0}</td><td>{row.frags}</td>
                          <td className="elh-gain-cell">{row.gains?.cash > 0 ? `+$${row.gains.cash}` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="elh-overacts">
                  <button type="button" className="m-btn" onClick={() => game.current?.again()} data-test="elhalo-again" data-en="ANOTHER ROUND">▸ {english ? 'ANOTHER ROUND' : 'OTRA RONDA'}</button>
                  <button type="button" className="m-btn alt" onClick={() => game.current?.leaveLobby()} data-test="elhalo-over-back" data-en="LEAVE">{english ? 'LEAVE' : 'SALIR'}</button>
                </div>
                <p className="elh-keys" data-en={`NEW ROUND IN ${info.cd}`}>{english ? `NEW ROUND IN ${info.cd}` : `NUEVA RONDA EN ${info.cd}`}</p>
              </div>
            );
          }
          const myG = myRow?.gains || {};
          const overDiff = info.last.diff && DIFFICULTIES[info.last.diff] ? DIFFICULTIES[info.last.diff] : DIFFICULTIES.normal;
          const gainBits = [];
          if (myG.cash > 0) gainBits.push(`+$${myG.cash}`);
          if (myG.xp > 0) gainBits.push(`+${myG.xp} XP${myG.bugName ? ` ${myG.bugName}` : ''}`);
          if (myG.unlocked?.length) gainBits.push(english ? `+${myG.unlocked.length} LOOK` : `+${myG.unlocked.length} LOOK`);
          if (myRow) gainBits.push(`${(myRow.pts ?? myRow.score ?? 0).toLocaleString()} PTS`);
          const fmtGain = (r) => {
            const g = r.gains || {};
            const p = [];
            if (g.cash > 0) p.push(`+$${g.cash}`);
            if (g.xp > 0) p.push(`+${g.xp} XP`);
            if (g.unlocked?.length) p.push(`+${g.unlocked.length}★`);
            return p.length ? p.join(' · ') : `${(r.pts ?? r.score ?? 0).toLocaleString()}p`;
          };
          return (
          <div className="elh-card elh-over" data-test="elhalo-over">
            <h2 className="elh-logo sm" data-en="IT'S OVER">{english ? "IT'S OVER" : 'SE ACABÓ'}</h2>
            <p className="elh-final" data-en={`WAVE ${info.last.wave} · ${overDiff.en}`}>
              {english ? 'WAVE' : 'OLEADA'} <b data-test="elhalo-over-wave">{info.last.wave}</b> · <span>{english ? overDiff.en : overDiff.name}</span>
            </p>
            {myRow && (
              <p className="elh-over-gains" data-test="elhalo-over-gains" data-en={`GAINS: ${gainBits.join(' · ')}`}>
                <span>{english ? 'GAINS:' : 'GANADO:'}</span> <b>{gainBits.join(' · ')}</b>
              </p>
            )}
            <div className="elh-over-scroll" data-test="elhalo-leaderboard-wrap">
              <table className="elh-overboard" data-test="elhalo-leaderboard">
                <thead>
                  <tr>
                    <th data-en="PLAYER">{english ? 'PLAYER' : 'JUGADOR'}</th>
                    <th title="Kills" data-en="KILLS">✶</th>
                    <th title="Assists" data-en="ASSISTS">+</th>
                    <th title="Revives" data-en="REVIVES">↑</th>
                    <th title="Downs" data-en="DOWNS">↓</th>
                    <th title="Gained" data-en="GAINS">{english ? 'GAINS' : 'GANADO'}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className={[row.id === info.myId || row.me ? 'me' : '', row.topKiller ? 'top-killer' : '', row.topReviver ? 'top-reviver' : ''].filter(Boolean).join(' ')} data-test={`elhalo-row-${row.id}`}>
                      <td>
                        <span className="elh-overname">{row.name}</span>
                        {row.topKiller && <span className="elh-crown" title="Most kills" data-test="elhalo-top-killer">✶</span>}
                        {row.topReviver && <span className="elh-crown up" title="Most revives" data-test="elhalo-top-reviver">↑</span>}
                        {!!row.badges?.length && (
                          <span className="elh-badges">
                            {row.badges.map((b) => <i key={b.id} data-test={`elhalo-badge-${b.id}`} title={b.name} data-en={badgeEn(b.id)}>{english ? (badgeEn(b.id) || b.name) : b.name}</i>)}
                          </span>
                        )}
                      </td>
                      <td>{row.kills}</td>
                      <td>{row.assists || 0}</td>
                      <td>{row.revives || 0}</td>
                      <td>{row.deaths || 0}</td>
                      <td className="elh-gain-cell">{fmtGain(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="elh-overacts">
              <button type="button" className="m-btn" onClick={() => game.current?.again()} data-test="elhalo-again" data-en="ANOTHER ROUND">▸ {english ? 'ANOTHER ROUND' : 'OTRA RONDA'}</button>
              <button type="button" className="m-btn alt" onClick={() => game.current?.leaveLobby()} data-test="elhalo-over-back" data-en="LEAVE">{english ? 'LEAVE' : 'SALIR'}</button>
            </div>
            <p className="elh-keys" data-en={`NEW ROUND IN ${info.cd}`}>{english ? `NEW ROUND IN ${info.cd}` : `NUEVA RONDA EN ${info.cd}`}</p>
          </div>
          );
        })()}
        {m === 'error' && <div className="elh-card" data-test="elhalo-error">{/webgl/i.test(mode.msg || '')
          ? <p>This door needs WebGL, and this browser said no.</p>
          : <><p>This door is jammed on our end. Your browser did nothing wrong.</p><p className="elh-keys">{mode.msg}</p></>}</div>}
      </div>
    </div>
  );
  return inline ? room : createPortal(room, host);
}

function ControlSettings({ settings, onChange, touch = false, english = false, onToggleEnglish }) {
  const s = settings || DEFAULT_SETTINGS;
  return (
    <div className="elh-settings" data-test="elhalo-settings">
      <label data-en="LOOK">{english ? 'LOOK' : 'MIRAR'}<input type="range" min="0.4" max="2.4" step="0.05" value={s.hipSens} onChange={(e) => onChange({ hipSens: +e.target.value })} data-test="elhalo-hip-sens" /></label>
      <label data-en="AIM (ADS)">{english ? 'AIM (ADS)' : 'MIRA (ADS)'}<input type="range" min="0.4" max="2.4" step="0.05" value={s.adsSens} onChange={(e) => onChange({ adsSens: +e.target.value })} data-test="elhalo-ads-sens" /></label>
      <label className="check" data-en="AUTO-FIRE"><input type="checkbox" checked={!!s.autoFire} onChange={(e) => onChange({ autoFire: e.target.checked })} data-test="elhalo-autofire" /> AUTO-FIRE</label>
      <label className="check" data-en="INVERT"><input type="checkbox" checked={!!s.invert} onChange={(e) => onChange({ invert: e.target.checked })} data-test="elhalo-invert" /> {english ? 'INVERT' : 'INVERTIR'}</label>
      {touch && canHaptic() && <label className="check" data-en="VIBRATE"><input type="checkbox" checked={s.haptics !== false} onChange={(e) => onChange({ haptics: e.target.checked })} data-test="elhalo-haptics" /> {english ? 'VIBRATE' : 'VIBRAR'}</label>}
      {onToggleEnglish && (
        <button type="button" className={`elh-lang-secret${english ? ' on' : ''}`} onClick={onToggleEnglish} data-test="elhalo-lang-toggle">
          {english ? '✓ gringo mode · español' : '¿no hablas español?'}
        </button>
      )}
    </div>
  );
}
