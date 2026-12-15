// The Tri-County Bug Circuit, the Barn's single-player campaign (server/circuit.js). A trail of stops through the
// area; picking one shows who is there and, when there is a fight, which of your bugs to send in. The fight itself
// plays in the Barn's ring like any other (the Barn page follows it), so this only starts rounds and shows progress.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { navigate } from '../App.jsx';
import { readBarnUrl, barnUrl } from './circuitNav.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { typeOf, edge, RARITY, rarityOf } from '../../../server/engine/bug-types.js';
import { TypeChip } from './BugCard.jsx';
import { drawBug } from './sprite.js';

function Thumb({ species, level, style, w = 52, h = 42 }) {
  const ref = useRef(null);
  const [photo, setPhoto] = useState(species === 'steeze' ? '/api/steeze.png' : null);
  useEffect(() => {
    const c = ref.current, kind = BY_ID[species]; if (!c || !kind || photo) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    drawBug(x, kind, { w: c.width, h: c.height, still: true, style, level });
  }, [species, level, JSON.stringify(style || null), photo]);
  if (species === 'steeze' && photo) {
    return (
      <span className="cc-thumb cc-steeze-face" style={{ width: w, height: h }} aria-hidden="true">
        <img src={photo} alt="" onError={() => setPhoto(null)} />
      </span>
    );
  }
  return <canvas ref={ref} className="cc-thumb" style={{ width: w, height: h }} aria-hidden="true" />;
}

/** A fair ribbon: a rosette with its number, coloured once won. */
function Rosette({ n, on, size = 30 }) {
  return <svg className={`cc-rosette${on ? ' on' : ''}`} viewBox="0 0 30 40" width={size * 0.75} height={size} role="img" aria-label={on ? `Ribbon ${n}, won` : `Ribbon ${n}, not yet`}>
    <path d="M9 22 L5 39 L11 35 L14 39 L15 24 Z M21 22 L25 39 L19 35 L16 39 L15 24 Z" className="tails" />
    <circle cx="15" cy="14" r="13" className="petals" /><circle cx="15" cy="14" r="8.5" className="eye" />
    <text x="15" y="18" textAnchor="middle">{n}</text>
  </svg>;
}
const Clipboard = () => <svg viewBox="0 0 16 16" width="26" height="26" aria-hidden="true" shapeRendering="crispEdges"><rect x="2" y="2" width="12" height="13" fill="#b8874a" /><rect x="4" y="4" width="8" height="9" fill="#f3ecd2" /><rect x="5" y="1" width="6" height="3" fill="#8a8f9a" /><rect x="5" y="6" width="6" height="1" fill="#8a7a66" /><rect x="5" y="8" width="5" height="1" fill="#8a7a66" /><rect x="5" y="10" width="6" height="1" fill="#8a7a66" /></svg>;
const Cross = () => <svg viewBox="0 0 12 12" width="24" height="24" aria-hidden="true" shapeRendering="crispEdges"><rect x="1" y="1" width="10" height="10" fill="#fff" /><rect x="5" y="2.5" width="2" height="7" fill="#e65d70" /><rect x="2.5" y="5" width="7" height="2" fill="#e65d70" /></svg>;

function Icon({ stop }) {
  if (stop.kind === 'talk') return <Clipboard />;
  if (stop.kind === 'quest') return <span className="cc-errand" aria-hidden="true">!</span>;
  if (stop.kind === 'center') return <Cross />;
  const lead = stop.bugs[0];
  return <Thumb species={lead.species} level={lead.level} w={40} h={32} />;
}
const stateOf = (stop, run, tolls) => run?.stop === stop.id ? `Round ${run.foe + 1} of ${stop.bugs.length}`
  : stop.done ? (stop.kind === 'champion' ? 'Yours' : stop.kind === 'leader' ? 'Ribbon won' : stop.kind === 'boss' ? 'Card won' : stop.kind === 'wild' ? 'Caught' : stop.kind === 'quest' ? 'Done' : stop.kind === 'talk' ? 'Registered' : tolls?.[stop.id] === 'paid' ? 'Paid' : 'Beaten')
  : !stop.open ? 'Not yet' : stop.kind === 'center' ? 'Open' : 'Up next';

function Say({ who, lines }) {
  return <div className="cc-say">{lines.map((line, k) => <p key={k}>{k === 0 && <b>{who}</b>}{line}</p>)}</div>;
}

/** Pick the team before a gauntlet, then choose a standing bug for each round. Fainted, beaten and unfit bugs sit it out. */
function Pick({ bugs, ready, run, foe, selected, pickBug, teamSize }) {
  return <div className="cc-pick" role="group" aria-label={teamSize > 1 ? 'Your lineup' : 'Send in'}>
    {bugs.map((bug) => {
      const off = !ready.includes(bug);
      const out = run?.out.includes(bug.id), hp = run?.hp[bug.id], e = edge(typeOf(bug.species), typeOf(foe.species));
      const slot = selected.indexOf(bug.id), on = slot >= 0;
      const curHp = hp != null ? Math.max(1, Math.round((bug.maxHp * hp) / 100)) : bug.hp;
      const reason = bug.fainted ? 'Fainted' : out ? 'Out of this one' : bug.heesheeHeld ? 'Held by the Heeshee' : "Can't fight";
      return <button key={bug.id} aria-pressed={on} className={`cc-bug${on ? ' on' : ''}`} disabled={off || (teamSize > 1 && !on && selected.length === teamSize)} onClick={() => pickBug(bug.id)} data-test="circuit-bug">
        <Thumb species={bug.species} level={bug.level} style={bug.style} />
        <span><b>{bug.partner ? '★ ' : ''}{bug.name}</b><small>Lv {bug.level} <TypeChip type={typeOf(bug.species)} small />{bug.maxHp ? <> · <span className="num">{bug.fainted ? `0/${bug.maxHp}` : `${curHp}/${bug.maxHp}`} HP</span></> : null}{bug.lunch ? <> · 🍱+{bug.lunch.heal}%</> : null}</small>
          {off ? <small>No XP · {reason}</small> : <span>
            <small>XP on win · </small><small className={e > 0 ? 'cc-good' : e < 0 ? 'cc-bad' : ''}>{e > 0 ? 'Type edge' : e < 0 ? 'Weak to it' : 'Even types'}</small>{teamSize > 1 && on && slot === 0 && <small> · First in</small>}
          </span>}
        </span>
      </button>;
    })}
  </div>;
}

const HEESHEE_NO_BATTLE = "You can't battle a bug, your bug is lost.";
function Stop({ stop, areaId, c, b, busy, act: run0, setC, pin, pick, next, onArea, afterName }) {
  const onward = stop.done && next && next.id !== stop.id ? <button className="btn primary" onClick={() => pick(next.id)} data-test="circuit-next">On to {next.who}</button>
    : stop.done && (stop.kind === 'leader' || stop.kind === 'boss') && onArea ? <button className="btn primary" onClick={onArea} data-test="circuit-next-area">On to {afterName}</button> : null;
  const act = (work) => { pin(stop.id); return run0(work); }; // stay on this stop after acting, so its reply or result is seen
  const run = c.run?.stop === stop.id ? c.run : null;
  const bugs = (b.stable?.bugs || []).filter((bug) => bug.stage === 'creature');
  const pool = run ? bugs.filter((bug) => run.roster.includes(bug.id)) : bugs;
  const foe = stop.bugs?.[run ? run.foe : 0];
  const lost = bugs.some((bug) => bug.heesheeHeld);
  const many = stop.bugs?.length > 1;
  const ready = lost ? [] : pool.filter((bug) => !bug.fainted && !run?.out.includes(bug.id) && (!(many || run) || (!bug.sick && !bug.taken)));
  const [sel, setSel] = useState(null), [reply, setReply] = useState(null), [rematch, setRematch] = useState(false);
  const [team, setTeam] = useState([]);
  const leader = stop.kind === 'leader', boss = stop.kind === 'boss', wild = stop.kind === 'wild', judge = stop.kind === 'judge', champ = stop.kind === 'champion';
  const canRematch = !!stop.done && ['trainer', 'rival', 'toll', 'leader', 'boss', 'judge'].includes(stop.kind);
  const inExhibition = canRematch && (rematch || !!run?.exhibition);
  const teamSize = many && !run ? stop.bugs.length : 1;
  const buildingTeam = teamSize > 1;
  const members = team.filter((id) => ready.some((bug) => bug.id === id)).slice(0, teamSize);
  const chosen = buildingTeam ? ready.find((bug) => bug.id === members[0]) : ready.find((bug) => bug.id === sel) || ready.find((bug) => bug.partner) || ready[0];
  const pickTeamBug = (id) => setTeam(members.includes(id) ? members.filter((pick) => pick !== id) : [...members, id]);
  useEffect(() => { setReply(null); setRematch(false); }, [stop.id]);
  const fight = () => act(async () => {
    setC(await api('POST', '/circuit/fight', { stop: stop.id, ...(buildingTeam ? { bugs: members } : { bug: chosen.id }), ...(inExhibition ? { rematch: true, exhibition: true } : {}) }));
    if (buildingTeam) { setTeam([]); setSel(chosen.id); }
  });
  const payToll = () => act(async () => { const r = await api('POST', '/circuit/toll', { stop: stop.id }); setReply(r.reply); setC(r); });
  const paid = c.tolls?.[stop.id] === 'paid';
  const centerUrl = `/barn/center?from=circuit&area=${encodeURIComponent(areaId)}`;
  if (stop.kind === 'center') {
    const hurt = bugs.filter((bug) => bug.health > 0 && bug.health < 100 && !bug.fainted && !bug.sick && !bug.taken && !bug.heesheeHeld);
    const patchAll = () => act(async () => {
      for (const bug of hurt) await api('POST', '/barn/heal', { bug: bug.id, mode: 'heal' });
      setC(await api('GET', '/circuit'));
    });
    return <div className="cc-stop" data-test="circuit-stop">
      <h3>{stop.who}</h3><Say who={stop.who} lines={stop.lines} />
      <div className="barn-row">
        {hurt.length > 0 && <button className="btn primary" disabled={busy || !!b.live} onClick={patchAll} data-test="circuit-patch">Patch up ({hurt.length === 1 ? hurt[0].name : `${hurt.length} bugs`}, free)</button>}
        <button className={hurt.length > 0 ? 'btn ghost' : 'btn'} onClick={() => navigate(centerUrl)} data-test="circuit-center">Go in</button>
      </div>
    </div>;
  }
  if (stop.kind === 'quest') return <div className="cc-stop" data-test="circuit-stop">
    <h3>{stop.who}<small> · {stop.title}</small></h3>
    <Say who={stop.who} lines={stop.done ? [reply || 'Much obliged. That is all I needed.'] : stop.intro} />
    {stop.done ? <p className="small cc-done">Errand run.</p> : <>
      <p className="small cc-need" data-test="circuit-need"><b>Wanted:</b> {stop.need} <span className="muted">Pays ${stop.reward}.</span></p>
      <div className="barn-row"><button className="btn primary" disabled={busy || !stop.open} onClick={() => act(async () => { const r = await api('POST', '/circuit/quest', { stop: stop.id }); setReply(r.reply); setC(r); })} data-test="circuit-quest">{stop.open ? 'I have that' : 'Not yet'}</button></div>
    </>}
  </div>;
  if (stop.kind === 'talk') return <div className="cc-stop" data-test="circuit-stop">
    <h3>{stop.who}</h3>
    {!stop.done ? <>
      <Say who={stop.who} lines={[...stop.lines, stop.ask.q]} />
      <div className="cc-answers">{stop.ask.options.map(([text], k) => <button key={k} className="btn" disabled={busy} onClick={() => act(async () => { const r = await api('POST', '/circuit/talk', { stop: stop.id, answer: k }); setReply(r.reply); setC(r); })} data-test="circuit-answer">{text}</button>)}</div>
    </> : <><Say who={stop.who} lines={[...(reply ? [reply] : [`Conceived: ${c.conceived || 'somewhere'}. It's on file. Somewhere.`]), ...stop.after]} />{onward}</>}
  </div>;
  const foeRarity = wild ? rarityOf(foe?.species) : 0, wildTier = RARITY[foeRarity] || RARITY[1], wildIsRare = foeRarity >= 3;
  return <div className="cc-stop" data-test="circuit-stop">
    <h3>{stop.who}{(leader || judge) && <small> · {stop.title}</small>}{boss && <small> · Feature presentation</small>}</h3>
    {champ && <p className="cc-poster cc-rare" data-test="circuit-champion">Held by {stop.heldBy}{stop.since ? ` since ${new Date(stop.since).toLocaleDateString()}` : ' for the house'}</p>}
    {wild && <p className={`cc-poster${wildIsRare ? ' cc-rare' : ''}`} data-test="circuit-rare">{wildTier.mark} {wildTier.name} · wild · you carry {c.jars} {c.jars === 1 ? 'jar' : 'jars'}</p>}
    {boss && <p className="cc-poster" data-test="circuit-poster">“{stop.poster}” · one of a kind · no jar will hold it</p>}
    <Say who={stop.who} lines={champ ? (stop.done ? ['Your bug sits at the card table. It fights whoever comes, without you.'] : stop.intro) : wild ? (stop.done ? ['It is in your barn now.'] : stop.intro) : inExhibition ? (run ? [run.out.length ? stop.sub : run.foe ? stop.next : stop.intro.at(-1)] : stop.intro) : stop.done ? [paid ? reply || stop.paid : stop.won] : run ? [run.out.length ? stop.sub : run.foe ? stop.next : stop.intro.at(-1)] : stop.intro} />
    <div className="cc-lineup" aria-label={many ? `${stop.who}'s bugs, in order` : `${stop.who}'s bug`}>
      {stop.bugs.map((bug, k) => { const beaten = (stop.done && !inExhibition) || (run && k < run.foe), up = (!stop.done || inExhibition) && k === (run ? run.foe : 0);
        const foeHp = bug.maxHp ? (up && run?.foeHp < 100 ? `${Math.max(1, Math.round((bug.maxHp * run.foeHp) / 100))}/${bug.maxHp} HP` : `${bug.maxHp}/${bug.maxHp} HP`) : (up && run?.foeHp < 100 ? `${run.foeHp}% HP` : '');
        return <div key={k} className={`cc-foe${beaten ? ' beaten' : ''}${up ? ' up' : ''}`} data-test="circuit-foe">
          <Thumb species={bug.species} level={bug.level} />
          <span><b>{bug.name}</b><small>Lv {bug.level} <TypeChip type={typeOf(bug.species)} small />{foeHp ? <> · <span className="num">{foeHp}</span></> : null}</small>{BY_ID[bug.species]?.name !== bug.name && <small>{BY_ID[bug.species]?.name}</small>}</span>
        </div>; })}
    </div>
    {stop.done && !inExhibition ? <><p className="small cc-done">{champ ? 'You are the Grand Champion until somebody takes it off you.' : leader ? `Ribbon ${c.ribbons.filter((r) => r.at).length} of ${c.ribbons.length} is yours.` : boss ? `You hold the “${stop.poster}” card.` : wild ? 'Caught. It has a stall in your barn.' : paid ? 'Paid. You are through.' : 'Beaten · purse paid.'}</p>
      {(onward || (canRematch && bugs.length > 0)) && <div className="barn-row">{onward}{canRematch && bugs.length > 0 && <button className="btn ghost" disabled={busy || !!b.live} onClick={() => setRematch(true)} data-test="circuit-rematch">{paid ? 'Fight anyway (no purse)' : 'Fight again (no purse)'}</button>}</div>}</>
      : !stop.open ? <p className="small muted">Finish the stops before this one first.</p>
      : !bugs.length ? <p className="small muted">You need a hatched bug. The mines sometimes leave an egg behind.</p>
      : <>
        <p className="small muted cc-send">{buildingTeam ? `Pick ${teamSize} bugs · ${members.length}/${teamSize} selected · ${inExhibition ? 'Rematch · no purse' : `$${stop.purse} purse${leader ? ' and the ribbon' : boss ? ' and the card' : ''}`}` : inExhibition ? (run ? 'Rematch · send in' : 'Rematch · no purse') : run ? 'Send in' : wild ? (c.jars ? 'Send in · knock it out, then jar it' : 'Send in · you have no jars: the General Store sells them') : champ ? `Send in · the rosette${stop.purse ? ` and $${stop.purse}` : ''}` : `Send in · $${stop.purse} purse${boss ? ' and its card' : ''}`}</p>
        <Pick bugs={pool} ready={ready} run={run} foe={foe} selected={buildingTeam ? members : [chosen?.id]} pickBug={buildingTeam ? pickTeamBug : setSel} teamSize={teamSize} />
        <div className="barn-row cc-go">
          <button className="btn primary" disabled={busy || !chosen || !!b.live || (buildingTeam && members.length < teamSize)} onClick={fight} data-test="circuit-fight">{b.live ? 'A fight is on' : buildingTeam && ready.length < teamSize ? `Need ${teamSize} fit bugs` : buildingTeam ? 'Start match' : chosen ? `Send in ${chosen.name}` : 'Nobody fit to fight'}</button>
          {!stop.done && stop.kind === 'toll' && <button className="btn" disabled={busy || !!b.live || stop.toll > b.bankroll} onClick={payToll} data-test="circuit-toll">{stop.toll > b.bankroll ? `Need $${stop.toll}` : `Pay the $${stop.toll} toll`}</button>}
          {run && <button className="btn ghost" disabled={busy || !!b.live} onClick={() => act(async () => { setRematch(false); setC(await api('POST', '/circuit/give-up')); })} data-test="circuit-giveup">Walk away</button>}
          {inExhibition && !run && <button className="btn ghost" disabled={busy} onClick={() => setRematch(false)}>Never mind</button>}
        </div>
        {lost && <p className="small" role="status" data-test="circuit-heeshee-no-battle">{HEESHEE_NO_BATTLE}</p>}
        {!ready.length && !lost && bugs.some((bug) => bug.fainted) && <p className="small muted">Everyone's out cold. <button className="linklike" onClick={() => navigate(centerUrl)}>Bug Center</button></p>}
      </>}
  </div>;
}

export default function Circuit({ b, busy, act, boutOpen }) {
  const [c, setC] = useState(null);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState(() => readBarnUrl(window.location.search).stop);
  const [areaId, setAreaId] = useState(() => readBarnUrl(window.location.search).area);
  const detail = useRef(null);
  const reqSeq = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname.replace(/\/$/, '') !== '/barn') return;
      const u = readBarnUrl(window.location.search);
      if (u.room !== 'circuit') return;
      setAreaId(u.area);
      setSel(u.stop);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const takeC = (next) => {
    if (!next?.areas) return;
    reqSeq.current += 1;
    setC(next);
    setErr('');
  };
  const load = () => {
    const seq = ++reqSeq.current;
    if (!c) setErr('');
    api('GET', '/circuit').then((r) => {
      if (!mounted.current || seq !== reqSeq.current) return;
      if (!r?.areas) throw new Error('Could not load the circuit.');
      setC(r);
      setErr('');
    }).catch((e) => {
      if (!mounted.current || seq !== reqSeq.current) return;
      setErr(e.message);
    });
  };
  useEffect(() => { if (!c || !boutOpen) load(); }, [b.live, boutOpen]); // load on mount, and reload once a round finishes
  if (!c) return <div className="cc-wrap barn-none">{err ? <><p role="alert">{err}</p><button className="btn" onClick={load}>Try again</button></> : <p className="muted">Unrolling the map…</p>}</div>;
  // The area on show: the one you picked, otherwise the furthest one that is open.
  const reached = c.areas.filter((a) => a.open), area = reached.find((a) => a.id === areaId) || reached.find((a) => a.stops.some((s) => !s.done && !['center', 'boss', 'wild', 'quest'].includes(s.kind))) || reached.at(-1) || c.areas[0];
  const after = c.areas[c.areas.indexOf(area) + 1];
  // what to do next: the first stop the area is waiting on, then anything optional left (a rare, the boss)
  const todo = area.stops.filter((s) => s.open && !s.done && s.kind !== 'center'), next = todo.find((s) => !['wild', 'boss', 'quest'].includes(s.kind)) || todo[0] || area.stops.at(-1);
  const stop = area.stops.find((s) => s.id === sel) || next;
  const goArea = (id) => {
    setAreaId(id);
    setSel(null);
    navigate(barnUrl({ room: 'circuit', area: id }));
  };
  // On a phone the stop sits under the trail: tapping one brings it up.
  const pick = (id) => {
    setAreaId(area.id);
    setSel(id);
    navigate(barnUrl({ room: 'circuit', area: area.id, stop: id }));
    requestAnimationFrame(() => {
      const el = detail.current;
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) {
        el.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth' });
      }
    });
  };
  const pin = (id) => {
    setAreaId(area.id);
    setSel(id);
    navigate(barnUrl({ room: 'circuit', area: area.id, stop: id }), { replace: true });
  };
  const stageOneHold = area.id === 'starlite' && b.stable?.bugs?.some((bug) => bug.evolveReady?.from === 0 && bug.level >= bug.evolveReady.capBefore);
  return <div className="cc-wrap" data-test="circuit">
    <div className="cc-top">
      <div><span className="cc-org">Tri-County Invertebrate Athletic Association</span>
        {c.areas.length > 1 && <div className="cc-areas" role="group" aria-label="Areas">{c.areas.map((a) => <button key={a.id} className={`btn small${a.id === area.id ? ' on' : ' ghost'}`} aria-pressed={a.id === area.id} disabled={!a.open} title={a.open ? undefined : a.anyOrder ? 'Win ribbon 2 first' : a.ribbon > 8 ? 'Win all eight ribbons first' : `Win ribbon ${a.ribbon - 1} first`} onClick={() => goArea(a.id)} data-test="circuit-area">{a.ribbon > 8 ? '' : `${a.ribbon}. `}{a.short || a.name}{a.open ? (c.ribbons[a.ribbon - 1]?.at ? ' ✓' : '') : ' 🔒'}</button>)}</div>}
        <h2>{area.name}</h2><p className="small muted">{area.blurb}{area.anyOrder ? ' Areas 3 to 6 can be won in any order; whoever you leave for later trains harder.' : ''}{stageOneHold ? ' Take your bug to the Acid Mines as your partner.' : ''}</p></div>
      <div className="cc-won">
        {c.prizes.length > 0 && <details className="cc-prizes" data-test="circuit-prizes"><summary>{c.prizes.length} {c.prizes.length === 1 ? 'prize' : 'prizes'}</summary><ul>{c.prizes.map((prize) => <li key={prize.id}><b>{prize.name}.</b> {prize.does}</li>)}</ul></details>}
        <div className="cc-rack" aria-label="Ribbons">{c.ribbons.map((r) => <Rosette key={r.n} n={r.n} on={!!r.at} />)}</div>
        <div className="cc-cards" aria-label={`Feature presentation cards: ${c.cards.filter((card) => card.at).length} of ${c.cards.length}`} data-test="circuit-cards">{c.cards.map((card) => <span key={card.id} className={`cc-card${card.at ? ' on' : ''}`} title={card.at ? `“${card.poster}”` : 'A feature presentation you have not beaten'}>{card.at ? <Thumb species={card.species} level={10} w={26} h={22} /> : '?'}</span>)}</div>
      </div>
    </div>
    <div className="cc-body">
      <ol className="cc-trail" aria-label={`${area.name} stops`}>
        {area.stops.map((s) => { const wildTier = s.kind === 'wild' ? (RARITY[rarityOf(s.bugs?.[0]?.species)] || RARITY[1]) : null; return <li key={s.id}>
          <button className={`cc-node${s.id === stop.id ? ' on' : ''}${s.done ? ' done' : ''}${!s.open ? ' locked' : ''}${s.kind === 'leader' ? ' leader' : ''}${s.kind === 'boss' ? ' boss' : ''}`} aria-current={s.id === stop.id ? 'step' : undefined} onClick={() => pick(s.id)} data-test="circuit-node">
            <span className="cc-icon"><Icon stop={s} /></span>
            <span className="cc-label"><b>{s.who}</b><small>{s.kind === 'champion' ? `Held by ${s.heldBy}` : s.title || (s.bugs ? `${s.bugs[0].name} · Lv ${s.bugs[0].level}` : '')}{s.kind === 'quest' ? (s.done ? '' : ` · errand · $${s.reward}`) : wildTier && !s.done ? ` · ${wildTier.mark} ${wildTier.name.toLowerCase()}` : s.purse && !s.done ? ` · $${s.purse}` : ''}</small></span>
            <span className={`cc-state${s.done ? ' done' : ''}`}>{s.done ? '✓ ' : ''}{stateOf(s, c.run, c.tolls)}</span>
          </button>
        </li>; })}
      </ol>
      <div ref={detail} className="cc-detail"><Stop key={stop.id} stop={stop} areaId={area.id} c={c} b={b} busy={busy} act={act} setC={takeC} pin={pin} pick={pick} next={next} onArea={after?.open && area.stops.find((s) => s.kind === 'leader')?.done ? () => goArea(after.id) : null} afterName={after?.name} /></div>
    </div>
  </div>;
}
