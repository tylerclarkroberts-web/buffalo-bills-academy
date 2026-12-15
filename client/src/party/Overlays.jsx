// The big moments, as overlays on the board: character intros, the dice, bulletin cards, Calhoun's wheel, the buckle
// celebration, the mini game announcement and results, and the finale (bonus buckles, podium, payouts).
import React, { useEffect, useMemo, useState } from 'react';
import { MG } from '../../../server/party/minigames.js';
import { ITEMS } from '../../../server/party/rules.js';
import { Head, PhotoChip, BugPic, GameArt } from './bits.jsx';
import { EXITS } from './games/holly.js';
import { EVENT, HAZARD, WHEEL_LABEL, BONUS_COPY, MODE_LABEL, ITEM_ICON, money, ordinal } from './copy.js';
import { ART, EV_ART, preloadBg } from './p5/art.js';
import { hasPhoto } from './p5/avatar.js';
import { WHEEL } from '../../../server/party/rules.js';
import { SEAT_COLORS, sfx, buzz } from './kit.js';
import { navigate } from '../App.jsx';
import { calhounSrc } from './p5/calhoun.js';
import { AllOut } from './p5/Flourish.jsx';

const first = (p) => p?.name?.split(' ')[0] || 'Somebody';

export function Sheet({ title, kicker, art, children, ...rest }) {
  return (
    <div className="hd-sheet" {...rest}>
      {art}
      {kicker && <p className="hd-kicker">{kicker}</p>}
      <h3 className="hd-sheet-title">{title}</h3>
      {children}
    </div>
  );
}

export function Banner({ title, sub, icon, small, tone, seat }) {
  return (
    <div className={`hd-banner ${small ? 'small' : ''} ${tone || ''}`} style={seat != null ? { '--c': SEAT_COLORS[seat] } : undefined} data-test="hd-banner">
      <div className="hd-banner-inner">{icon && <span className="hd-banner-ico">{icon}</span>}<b>{title}</b>{sub && <span>{sub}</span>}</div>
    </div>
  );
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACE_ROT = { 1: 'rotateX(0deg) rotateY(0deg)', 2: 'rotateY(-90deg)', 3: 'rotateX(-90deg)', 4: 'rotateX(90deg)', 5: 'rotateY(90deg)', 6: 'rotateY(180deg)' };
function Cube({ n, rolling, delay = 0, color }) {
  return (
    <div className={`hd-cube-wrap ${rolling ? 'rolling' : 'landed'}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="hd-cube" style={{ transform: rolling ? undefined : FACE_ROT[n], '--c': color }}>
        {[1, 2, 3, 4, 5, 6].map((f) => <div key={f} className={`hd-face f${f}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[f].includes(i) ? 'on' : ''} />)}</div>)}
      </div>
    </div>
  );
}
export function Dice({ dice, rolling, color }) {
  const total = dice.reduce((a, b) => a + b, 0);
  return (
    <div className="hd-dice" data-test="hd-dice">
      <div className="hd-dice-row">{dice.map((n, i) => <Cube key={i} n={n} rolling={rolling} delay={i * 80} color={color} />)}</div>
      {!rolling && <div className="hd-dice-total" style={{ '--c': color }}>{total}</div>}
    </div>
  );
}

export function EventCard({ ev, who, people }) {
  const e = (ev.hazard ? HAZARD[ev.id] : EVENT[ev.id]) || { title: 'Bulletin', line: '' };
  const paint = EV_ART[ev.id];
  const delta = ev.id === 'charity' ? null : ev.delta;
  let line = e.line;
  if (ev.id === 'charity') line = `Bill hands ten nuggets to ${first(people[ev.to])}, then regrets it.`;
  if (ev.id === 'heeshee' && ev.item) line = `It takes ${who}'s ${ITEMS[ev.item]?.name || 'item'} and does not explain itself.`;
  if (ev.hazard && ev.id === 'flood' && ev.bridge !== false) line = 'Three nuggets wash away. The bridge was already under water.';
  if (ev.id === 'foreman' && ev.bridge) line = '"This is a place of work." Six nuggets, and his crew rebuilds the flooded bridge with them.';
  return (
    <div className="hd-scrim" data-test="hd-event">
      <div className={`hd-event ev-${ev.id}`}>
        <div className="hd-event-top"><span className={`hd-event-stamp ${ev.hazard ? 'hz' : ''}`}>{ev.hazard ? 'Hazard' : 'Bulletin'}</span><span className="hd-event-who">{e.who}</span></div>
        <div className={`hd-event-art ${paint ? 'painted' : ''}`}>
          {paint ? <img src={ART.ev(paint)} alt="" className="paint" decoding="async" />
            : e.art ? <img src={calhounSrc(e.art.replace('cal:', ''))} alt="" className="cal" /> : <EventGlyph id={ev.id} />}
        </div>
        <h3>{e.title}</h3>
        <p>{line}</p>
        {delta ? <div className={`hd-event-delta ${delta < 0 ? 'neg' : ''}`}>{delta > 0 ? '+' : ''}{delta} <small>nuggets · {who}</small></div> : null}
      </div>
    </div>
  );
}
function EventGlyph({ id }) {
  if (id === 'heeshee') return <svg viewBox="-50 -50 100 100" width="120" height="120"><path d="M-30,40 C-34,-10 -20,-38 0,-38 C20,-38 34,-10 30,40Z" fill="#0b0b0d" /><g fill="#ffffff"><path d="M-14,-12 l-6,-14 l10,8z M14,-12 l6,-14 l-10,8z" /></g><circle cx="-11" cy="-4" r="5" fill="#ffd21f" /><circle cx="11" cy="-4" r="5" fill="#ffd21f" /><circle cx="-11" cy="-4" r="2" fill="#0b0b0d" /><circle cx="11" cy="-4" r="2" fill="#0b0b0d" /></svg>;
  if (id === 'foreman') return <svg viewBox="-50 -50 100 100" width="120" height="120"><rect x="-26" y="-6" width="52" height="46" rx="8" fill="#e5161d" /><circle cx="0" cy="-16" r="18" fill="#e3b48c" /><path d="M-24,-22 Q0,-48 24,-22 L28,-18 H-28Z" fill="#ffd21f" stroke="#0b0b0d" strokeWidth="2" /><path d="M-8,-12 h5 M3,-12 h5" stroke="#0b0b0d" strokeWidth="2.5" strokeLinecap="round" /><path d="M-6,-3 h12" stroke="#0b0b0d" strokeWidth="2" /><rect x="-10" y="10" width="20" height="24" fill="#ffffff" /><path d="M-6,16 h12 M-6,22 h12 M-6,28 h8" stroke="#0b0b0d" strokeWidth="1.5" /></svg>;
  if (id === 'tumbleweed') return <svg viewBox="-50 -50 100 100" width="120" height="120" className="hd-spin-slow"><g fill="none" stroke="#0b0b0d" strokeWidth="3"><circle r="34" /><path d="M-30,-14 Q0,30 30,-14 M-26,20 Q0,-30 26,20 M-34,0 Q0,12 34,0 M0,-34 Q-10,0 0,34" /></g></svg>;
  if (id === 'stampede') return <svg viewBox="-60 -40 120 80" width="150" height="100"><g fill="#0b0b0d"><ellipse cx="-10" cy="6" rx="34" ry="18" /><circle cx="26" cy="-4" r="13" /><rect x="-36" y="14" width="7" height="22" /><rect x="-20" y="16" width="7" height="20" /><rect x="6" y="16" width="7" height="20" /><rect x="18" y="14" width="7" height="22" /></g><path d="M18,-12 Q4,-30 -4,-24 M34,-12 Q48,-30 56,-24" stroke="#ffffff" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="30" cy="-6" r="2" fill="#fff" /></svg>;
  if (id === 'acid') return <svg viewBox="-50 -50 100 100" width="120" height="120"><path d="M-18,-36 h36 v8 h-6 v18 l22,40 q4,10 -8,10 h-56 q-12,0 -8,-10 l22,-40 v-18 h-6z" fill="#ffffff" stroke="#0b0b0d" strokeWidth="2.5" /><path d="M-25,16 h50 l9,16 q2,8 -6,8 h-56 q-8,0 -6,-8z" fill="#17d6e6" /><circle cx="-6" cy="22" r="4" fill="#bff6fb" /><circle cx="8" cy="30" r="3" fill="#bff6fb" /></svg>;
  if (id === 'charity') return <svg viewBox="-50 -50 100 100" width="120" height="120"><circle r="34" fill="#ffd21f" stroke="#0b0b0d" strokeWidth="3" /><text y="13" textAnchor="middle" fontFamily="Anton, sans-serif" fontSize="38" fill="#0b0b0d">+10</text></svg>;
  return <svg viewBox="-50 -50 100 100" width="120" height="120"><rect x="-28" y="-28" width="56" height="56" transform="translate(4,5) rotate(45)" fill="#e5161d" /><rect x="-28" y="-28" width="56" height="56" transform="rotate(45)" fill="#0b0b0d" stroke="#fff" strokeWidth="3" /><text y="17" textAnchor="middle" fontFamily="Anton, sans-serif" fontSize="46" fill="#fff" fontStyle="italic">!</text></svg>;
}

export function Wheel({ slot, out, item, who, spinning, seat }) {
  const n = WHEEL.length, seg = 360 / n;
  const target = 360 * 6 - slot * seg - seg / 2; // land the slot under the pointer (top)
  const label = (k) => (WHEEL_LABEL[k] || k);
  return (
    <div className="hd-scrim" data-test="hd-wheel">
      <div className="hd-wheel-card">
        <p className="hd-kicker">Calhoun's wheel · {who}</p>
        <div className="hd-wheel-box">
          <img src={calhounSrc('point')} alt="" className="hd-wheel-cal" />
          <div className="hd-wheel-pointer" />
          <svg viewBox="-110 -110 220 220" className="hd-wheel" style={{ transform: `rotate(${target}deg)` }}>
            {WHEEL.map((k, i) => {
              const a0 = (i * seg - 90) * Math.PI / 180, a1 = ((i + 1) * seg - 90) * Math.PI / 180;
              const mid = ((i + 0.5) * seg - 90) * Math.PI / 180;
              return (
                <g key={i}>
                  <path d={`M0,0 L${Math.cos(a0) * 100},${Math.sin(a0) * 100} A100,100 0 0 1 ${Math.cos(a1) * 100},${Math.sin(a1) * 100}Z`} fill={k === 'swap' ? '#e5161d' : k === 'item' ? '#ffffff' : i % 2 ? '#f2a900' : '#ffd21f'} stroke="#0b0b0d" strokeWidth="3" />
                  <text x={Math.cos(mid) * 66} y={Math.sin(mid) * 66 + 6} textAnchor="middle" fontFamily="Anton, sans-serif" fontSize="20" fontStyle="italic" fill={k === 'swap' ? '#fff' : '#0b0b0d'} transform={`rotate(${(i + 0.5) * seg} ${Math.cos(mid) * 66} ${Math.sin(mid) * 66})`}>{label(k)}</text>
                </g>
              );
            })}
            <circle r="100" fill="none" stroke="#0b0b0d" strokeWidth="6" /><circle r="104" fill="none" stroke="#fff" strokeWidth="2" />
            {WHEEL.map((k, i) => { const a = (i * seg - 90) * Math.PI / 180; return <circle key={i} cx={Math.cos(a) * 100} cy={Math.sin(a) * 100} r="4" fill="#fff" stroke="#0b0b0d" strokeWidth="1.5" />; })}
            <circle r="18" fill="#0b0b0d" /><circle r="9" fill="#e5161d" />
          </svg>
        </div>
        <div className={`hd-wheel-out ${spinning ? '' : 'show'}`}>{out === 'item' ? (item ? <>{ITEM_ICON[item]} {ITEMS[item].name}</> : 'Bag full · paid in nuggets') : out === 'swap' ? 'Swap nuggets with the richest' : `${label(out)} nuggets`}</div>
      </div>
    </div>
  );
}

export function BuckleParty({ person }) {
  const bits = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ x: Math.random() * 100, d: Math.random() * 0.6, r: Math.random() * 360, c: ['#e5161d', '#ffffff', '#0b0b0d', '#e5161d', '#ffd21f'][i % 5] })), []);
  return (
    <div className="hd-scrim gold" data-test="hd-buckle-party">
      {bits.map((b, i) => <i key={i} className="hd-confetti" style={{ left: `${b.x}%`, animationDelay: `${b.d}s`, background: b.c, transform: `rotate(${b.r}deg)` }} />)}
      <div className="hd-bp">
        <div className="hd-bp-rays" />
        <svg viewBox="-30 -22 60 44" width="190" height="140" className="hd-bp-buckle"><rect x="-28" y="-20" width="56" height="40" rx="5" fill="#0b0b0d" stroke="#fff" strokeWidth="2.5" /><rect x="-21" y="-13" width="42" height="26" rx="3" fill="#ffd21f" stroke="#0b0b0d" strokeWidth="1.6" /><path d="M0,-10 L2.9,-3.6 L9.8,-3.1 L4.6,1.4 L6.2,8.2 L0,4.6 L-6.2,8.2 L-4.6,1.4 L-9.8,-3.1 L-2.9,-3.6Z" fill="#e5161d" stroke="#0b0b0d" strokeWidth="1.2" /></svg>
        <div className="hd-bp-head"><Head person={person} size={84} hat={person.hat} /></div>
        <h2>{first(person)} got a Gold Buckle!</h2>
      </div>
    </div>
  );
}

export function Intro({ people, order, rolls }) {
  return (
    <div className="hd-scrim dark" data-test="hd-intro">
      <div className="hd-intro">
        <p className="hd-kicker light">Tonight at Dead Bug Gulch</p>
        {people.map((p, i) => {
          const r = rolls?.find((x) => x.seat === i)?.r, place = order.indexOf(i);
          return (
            <div key={i} className="hd-intro-row" style={{ '--c': SEAT_COLORS[i], animationDelay: `${i * 0.75}s` }}>
              <div className="hd-intro-pic"><Head person={p} size={64} hat={p.hat} /></div>
              <div className="hd-intro-name"><b>{p.name}</b><span>{p.bot ? 'CPU cousin' : 'with'} <BugPic bug={p.bug} size={22} /> {p.bug?.name || 'a stray'}</span></div>
              <div className="hd-intro-roll" style={{ animationDelay: `${people.length * 0.75 + 0.3}s` }}><b>{r}</b><small>{ordinal(place + 1)}</small></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MgIntro({ id, mode, teams, people, cast = null }) {
  const m = MG[id];
  preloadBg(id);
  const star = id === 'keetch' ? ['connor'] : id === 'holly' ? ['breiden', 'holly'] : null;
  const starPerson = (k) => (k === 'holly' ? null : people.find((p) => p?.id && p.id === cast?.[k]?.id) || cast?.[k] || null);
  return (
    <div className="hd-scrim dark painted-mgi" data-test="hd-mgintro" style={{ '--mgbg': `url(${ART.bgLo(id)})`, '--mgbg-hi': `url(${ART.bg(id)})` }}>
      <div className="hd-mgi">
        <p className="hd-mgi-kicker">Mini game!</p>
        {star ? <div className="hd-mgi-star">{star.map((k) => {
          const sp = starPerson(k);
          return hasPhoto(sp)
            ? <span key={k} className={`hd-mgi-star-card p5-chip photo ${sp.avatar?.wear?.hat ? 'hatted' : ''}`}><PhotoChip person={sp} /></span>
            : <img key={k} src={ART.cast(k)} alt="" decoding="async" />;
        })}</div>
          : <div className="hd-mgi-art"><GameArt id={id} big /></div>}
        <h2>{m.name}</h2>
        <p className="hd-mgi-mode">{MODE_LABEL[mode]}</p>
        <div className="hd-mgi-teams">
          {teams.map((t, i) => <React.Fragment key={i}>{i > 0 && <span className="hd-vs">vs</span>}<div className="hd-mgi-team">{t.map((s) => <Head key={s} person={people[s]} size={40} hat={people[s].hat} />)}</div></React.Fragment>)}
          {mode === 'boss' && teams.length === 1 && <><span className="hd-vs">vs</span><div className="hd-mgi-team">{cast?.connor && <Head person={{ ...cast.connor, cast: 'connor' }} size={40} hat="#1d130c" />}<span className="hd-mgi-cpu">Connor<small>CPU boss</small></span></div></>}
        </div>
      </div>
    </div>
  );
}

/** The headline and the one-line story for the special games (birthday, Holly, Connor). */
export function storyOf(r, people, mySeat) {
  const st = r.story; if (!st) return null;
  const nm = (s) => (s === mySeat ? 'You' : first(people[s]));
  if (st.kind === 'spank') return st.escaped
    ? { title: `${nm(st.bday)} got away!`, line: `Birthday kid outlasted every paddle. Happy birthday${st.bday === mySeat ? ' to you' : ''}.` }
    : { title: `${nm(st.bday)} got caught`, line: `Most swats wins. Happy birthday${st.bday === mySeat ? ', you poor thing' : ''}.` };
  if (st.kind === 'holly') return st.breiden != null
    ? { title: `${nm(st.breiden)} got the girl`, line: 'A guitar fell out of the rafters. He sang "Dear Holly." It was over before it started.' }
    : { title: 'Holly walked off', line: EXITS[st.ending % EXITS.length] + ' Nobody wins this one.' };
  if (st.kind === 'keetch') {
    const pct = Math.round((st.odds || 0.6) * 100);
    return st.posseWins
      ? { title: 'The posse beat Connor!', line: `Posse had a ${pct}% shot this round and took it.${st.bossCpu ? ' (Connor was the CPU boss.)' : ''}` }
      : { title: 'Connor wins. Again.', line: `Posse had a ${pct}% shot this round. Connor had the other ${100 - pct}%.` };
  }
  return null;
}

export function MgResults({ r, people, mySeat, bet, boss = null, onNext, kicker = null, nextLabel = 'Back to the board', children = null }) {
  const story = storyOf(r, people, mySeat);
  const m = MG[r.id];
  const rows = people.map((p, i) => ({ p, i, score: r.scores[i] ?? 0, award: r.awards[i] || 0, win: r.winners.includes(i), team: r.teams.findIndex((t) => t.includes(i)) })).sort((a, b) => (r.ranks[a.team] - r.ranks[b.team]) || b.score - a.score);
  const won = r.winners.includes(mySeat);
  useEffect(() => { if (won) { sfx.fanfare(); buzz([30, 40, 80]); } }, []);
  const [allOut, setAllOut] = useState(won && (r.awards[mySeat] || 0) > 0);
  return (
    <div className="hd-scrim" data-test="hd-mgresults">
      {allOut && <AllOut people={r.winners.map((s) => ({ ...people[s], hatColor: people[s]?.hat }))} title="ALL-OUT PARTY!" sub={`+${r.awards[mySeat]} TO YOU`} onDone={() => setAllOut(false)} />}
      <div className="hd-results">
        <p className="hd-kicker">{kicker || `Round ${r.round ?? r.n} · ${m.name}`}</p>
        <h2 className="hd-results-title">{story ? story.title : r.winners.length ? (r.mode === 'ffa' ? `${first(people[r.winners[0]])} wins!` : `${r.winners.map((s) => first(people[s])).join(' & ')} win!`) : 'Nobody scored'}</h2>
        {story && <p className="hd-results-story" data-test="hd-story">{story.line}</p>}
        <ol className="hd-results-list">
          {r.story?.kind === 'keetch' && r.story.bossCpu && <li className={`hd-boss-row ${r.story.posseWins ? '' : 'win'}`} style={{ '--c': '#7b4a8f' }}><span className="hd-rank">{r.story.posseWins ? 'Out' : '1st'}</span>{boss ? <Head person={{ ...boss, cast: 'connor' }} size={34} hat="#1d130c" /> : <span className="hd-boss-dot">C</span>}<b className="hd-rname">Connor <small>CPU boss</small></b><span className="hd-rscore">{r.story.posseWins ? 'flattened' : 'undefeated'}</span><span className="hd-raward zero">—</span></li>}
          {rows.map(({ p, i, score, award, win }, k) => (
            <li key={i} className={`${win ? 'win' : ''} ${i === mySeat ? 'me' : ''}`} style={{ '--c': SEAT_COLORS[i], animationDelay: `${0.15 + k * 0.18}s` }}>
              <span className="hd-rank">{ordinal(r.ranks[r.teams.findIndex((t) => t.includes(i))])}</span>
              <Head person={p} size={34} hat={p.hat} />
              <b className="hd-rname">{i === mySeat ? 'You' : first(p)}</b>
              <span className="hd-rscore">{score.toLocaleString()}</span>
              <span className={`hd-raward ${award ? '' : 'zero'}`}>{award ? `+${award}` : '—'}</span>
            </li>
          ))}
        </ol>
        {bet && bet.staked > 0 && <div className={`hd-betresult ${bet.back > bet.staked ? 'up' : bet.back > 0 ? 'even' : 'down'}`} data-test="hd-bet-result"><span>Side bet</span><b>{bet.back > 0 ? `${money(bet.back)} back` : `${money(bet.staked)} lost`}</b><small>you put in {money(bet.staked)} · pool {money(bet.pool)}</small></div>}
        <button className="hd-btn hd-primary hd-wide" onClick={onNext} data-test="hd-results-next">{nextLabel}</button>
        {children}
      </div>
    </div>
  );
}

/** The end: last night's bonus buckles one by one, then the podium, then who got paid. */
export function Finale({ v, g, people, mySeat }) {
  const res = g.result || { bonuses: [], standings: [] };
  const [step, setStep] = useState(0); // 0 intro, 1..3 bonuses, 4 podium, 5 payouts
  const maxStep = 4 + (v.payouts?.length ? 1 : 0);
  useEffect(() => { if (step === 0) sfx.drum(); else if (step <= 3) sfx.coin(); else if (step === 4) { sfx.fanfare(); buzz([40, 60, 120]); } else sfx.win(); }, [step]);
  if (v.status === 'abandoned') return (
    <div className="hd-scrim" data-test="hd-abandoned"><div className="hd-results"><p className="hd-kicker">THE GFR Party</p><h2 className="hd-results-title">Everyone wandered off</h2><p className="hd-fine">Nobody was around to finish it, so every buy-in and open side bet went back to its owner.</p><button className="hd-btn hd-primary hd-wide" onClick={() => navigate('/party')}>Back to THE GFR Party</button></div></div>
  );
  const next = () => setStep((s) => Math.min(maxStep, s + 1));
  const b = res.bonuses[step - 1];
  const champ = res.standings[0];
  return (
    <div className={`hd-scrim ${step >= 4 ? 'dark painted-fin' : ''}`} data-test="hd-finale" data-step={step}>
      {step === 0 && <div className="hd-fin-card"><img src={calhounSrc('hat-tip')} alt="" className="hd-fin-cal" /><p className="hd-kicker">That's the last round</p><h2 className="hd-fin-title">Bonus buckles</h2><p className="hd-fin-line">Calhoun has three more to hand out.</p><button className="hd-btn hd-gold hd-wide" onClick={next} data-test="hd-fin-next">Hand them out</button></div>}
      {b && <div className="hd-fin-card" key={step}>
        <p className="hd-kicker">Bonus {step} of 3</p>
        <h2 className="hd-fin-title">{BONUS_COPY[b.id].name}</h2>
        <p className="hd-fin-line">{BONUS_COPY[b.id].line}</p>
        <div className="hd-fin-who">{b.seats.length ? b.seats.map((s) => <div key={s} className="hd-fin-person" style={{ '--c': SEAT_COLORS[s] }}><Head person={people[s]} size={72} hat={people[s].hat} /><b>{s === mySeat ? 'You' : first(people[s])}</b><span>+1 buckle · {b.value}</span></div>) : <p className="hd-fine">Nobody earned it.</p>}</div>
        <button className="hd-btn hd-gold hd-wide" onClick={next} data-test="hd-fin-next">{step < 3 ? 'Next' : 'And the winner is…'}</button>
      </div>}
      {step === 4 && champ && <ChampAllOut person={people[champ.seat]} me={champ.seat === mySeat} />}
      {step === 4 && <div className="hd-podium-wrap" data-test="hd-podium">
        <div className="hd-rays" />
        <p className="hd-kicker light">GFR Party champion</p>
        <h2 className="hd-champ">{champ ? (champ.seat === mySeat ? 'You win!' : `${first(people[champ.seat])} wins!`) : ''}</h2>
        <div className="hd-podium">
          {[1, 0, 2].map((k) => { const st = res.standings[k]; if (!st) return <div key={k} className="hd-step empty" />; return (
            <div key={k} className={`hd-step p${st.place}`} style={{ '--c': SEAT_COLORS[st.seat], animationDelay: `${[0.5, 1.1, 0.2][k]}s` }}>
              <Head person={people[st.seat]} size={k === 0 ? 76 : 58} hat={people[st.seat].hat} />
              <b>{first(people[st.seat])}</b>
              <span className="hd-step-stats"><i className="hd-ico-buckle" />{st.buckles}<i className="hd-ico-nug" />{st.nuggets}</span>
              <div className="hd-block"><span>{ordinal(st.place)}</span></div>
            </div>); })}
        </div>
        {res.standings[3] && <p className="hd-fourth">{ordinal(res.standings[3].place)}: {first(people[res.standings[3].seat])} · {res.standings[3].buckles} buckles · {res.standings[3].nuggets} nuggets</p>}
        {maxStep > 4 ? <button className="hd-btn hd-gold hd-wide" onClick={next} data-test="hd-fin-next">The pot</button> : <button className="hd-btn hd-gold hd-wide" onClick={() => navigate('/party')}>Back to THE GFR Party</button>}
      </div>}
      {step === 5 && <div className="hd-fin-card hd-payout" data-test="hd-payouts">
        <p className="hd-kicker">The pot · {money(v.payouts.reduce((a, x) => a + x.amount, 0))}</p>
        <h2 className="hd-fin-title">Payday</h2>
        <ol className="hd-pay-list">
          {[...v.payouts].sort((a, b2) => b2.amount - a.amount).map((x, k) => (
            <li key={x.seat} style={{ '--c': SEAT_COLORS[x.seat], animationDelay: `${0.2 + k * 0.35}s` }} className={x.seat === mySeat ? 'me' : ''}>
              <Head person={people[x.seat]} size={40} hat={people[x.seat].hat} /><b>{x.seat === mySeat ? 'You' : first(people[x.seat])}</b><span className="hd-pay-amt">{money(x.amount)}</span>
            </li>))}
        </ol>
        <p className="hd-fine">Paid into each bank as play money. Side bets were settled after each mini game.</p>
        <button className="hd-btn hd-primary hd-wide" onClick={() => navigate('/party')}>Back to THE GFR Party</button>
      </div>}
    </div>
  );
}

function ChampAllOut({ person, me }) {
  const [on, setOn] = useState(true);
  return on ? <AllOut people={[{ ...person, hatColor: person?.hat }]} title={me ? 'YOU WIN!' : 'CHAMPION!'} sub={me ? 'ALL-OUT PARTY' : (person?.name || '').split(' ')[0].toUpperCase()} onDone={() => setOn(false)} bg="finale-bg" /> : null;
}
