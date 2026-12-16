import React, { useEffect, useState } from 'react';
import { api, refreshSession } from '../api.js';
import { reducedMotion } from '../themes/store.js';
import { preferences } from '../valley/preferences.js';
import { GuidePortrait, useMineVoice } from './GuideGift.jsx';
import './guideCare.css';

// A night in the Bug Center. The server keeps the time and the paid
// prescription across visits. The clock below only stages the bedside shots.
function bedside(ms, name) {
  if (ms > 13300) return ['10:41 PM', 'You pull up a chair. His foot curls around your finger.'];
  if (ms > 9000) return ['1:16 AM', 'His grip loosens. For a moment you can’t see him breathing.'];
  if (ms > 4800) return ['3:02 AM', 'Keep talking. I think he can hear you.', 'nurseVigil'];
  if (ms > 0) return ['5:49 AM', 'You tell him about the little rock. ' + name + ' squeezes your finger.'];
  return ['6:12 AM', 'His fever broke. You can take him home.', 'nurseMorning'];
}

// Hikari's mint cap, antenna ribbons and firefly braid from the Bug Center.
// She looks down at the patient until the fever breaks.
function Hikari({ dawn }) {
  return <g transform="translate(161 12) scale(2)">
    <path fill="#592d40" d="M6 36V12h2V9h3V6h14v3h3v4h2v14h2v11h-6v-2z" />
    <path fill="#c85461" d="M7 35V15h2v-4h4V9h13v3h2v9h1v8h-4v5z"/>
    <path fill="#a23651" d="M8 27h3v5h12v-7h5v10H8z"/>
    <path fill="#2d545e" d="M3 48V34h2v-4h6v-2h12v2h6v3h2v15z"/>
    <path fill="#81caba" d="M6 48V32h6v-2h10v2h5v3h2v13z"/>
    <path fill="#fbeed5" d="M11 30h11v3h-4v13h-4V33h-3z"/>
    <path fill="#34848c" d="M7 35h3v11H7zm14 2h5v2h-5z"/>
    <path fill="#d7866c" d="M10 17h14v9h-3v3h-4v2h-3v-2h-2v-2h-2z"/>
    <path fill="#ffdcc1" d="M10 17h12v3h2v3h-3v3h-3v2h-6v-2h-2z"/>
    <path fill="#f08880" d="M8 18v-5h2v-2h15v2h2v10h-2v-4h-3v-2h-2v-2h-4v2h-3v1z"/>
    <path fill="#eb736b" d="M25 23h4v3h2v4h-2v4h2v4h-5v-4h-2v-5h2v-3h-1z"/>
    <path fill="#f59a80" d="M26 26h3v2h-3zm-1 5h3v2h-3zm3 4h2v2h-2z"/>
    <path fill="#ffe37a" d="M26 38h5v2h-5z"/>
    <path fill="#fef9e8" d="M10 7h3V5h9v2h3v5H10z"/>
    <path fill="#61b59e" d="M13 5V2h-2V0h3v5zm8 0V1h3v2h-2v2zm-5 2h2v1h1v2h-1v1h-2v-1h-1V8h1z"/>
    {dawn ? <>
      <path fill="#45253a" d="M10 22v-1h1v-1h2v1h1v1zm6 0v-1h1v-1h2v1h1v1z"/>
      <path fill="#b65b5e" d="M13 24h1v1h2v-1h1v2h-4z"/>
    </> : <>
      <path fill="#613346" d="M10 20v-1h2v-1h2v1h-2v1zm6-2h2v1h2v1h-2v-1h-2z"/>
      <path fill="#44273b" d="M10 21h2v2h-2zm6 0h2v2h-2z"/>
      <path fill="#a45657" d="M13 25h3v1h-3z"/>
    </>}
    <path fill="#48626c" d="M1 39l17-4 3 12-18 4z"/>
    <path fill="#ecdabc" d="M2 40l15-4 2 10-15 4z"/>
    <path fill="#ab6566" d="M8 38l4-1 .5 2-4 1z"/>
    <path fill="#ffd5b6" d="M2 42h4v4H2zm15 0h6v4h-6z"/>
    <path fill="#a1d3c5" d="M22 40h7v8h-7z"/>
  </g>;
}

function Bed({ care, dawn, weak, clinic, still }) {
  return <div className="care-scene" data-still={still} data-dawn={dawn} data-weak={weak} aria-hidden="true">
    <div className="care-window"><i /></div>
    <svg className="care-room" viewBox="0 0 240 110" shapeRendering="crispEdges">
      <path fill="#2a364b" d="M0 69h240v41H0z" />
      <path fill="#0f1e34" d="M0 70h240v2H0zm32 18h154v22H32zM0 85h27v25H0z" />
      <path fill="#a7b5c0" d="M32 81V50h3v31zm139-11h4v17h-4zM24 14h22v2H24zm2 0h2v67h-2z"/>
      <path fill="#cafbff" d="M38 16h6v3h2v13h-3v3h-4v-3h-3V19h2z"/>
      <path fill="#56c7c3" d="M37 23h8v8h-8z"/>
      <path stroke="#a7b5c0" fill="none" d="M41 35v12l9 9h18l9 13"/>
      {clinic && <Hikari dawn={dawn} />}
      <path fill="#7f99ab" d="M30 80h155v14H30zM0 80h29v4H0z"/>
      <path fill="#fff1d4" d="M37 76v-9h5v-4h39v4h4v9h90v7H37z"/>
      <path fill="#111b30" d="M5 53h25v21H5zm11 21h3v5h-3z"/>
      <path stroke={weak ? '#ffab87' : '#97ffcc'} fill="none" d={weak ? 'M7 64h8l1-2 1 3 1-1h10' : 'M7 64h6l2-5 2 10 2-7 2 2h7'}/>
      <path fill="#385164" d="M7 95h17v2H7zm131 0h40v8h-40z"/>
    </svg>
    <div className="care-patient"><GuidePortrait bug={care} bandaged={!dawn} /></div>
    <svg className="care-quilt" viewBox="0 0 240 110" shapeRendering="crispEdges">
      <path fill="#357887" d="M44 75h22v-5h49v3h49v3h7v15h-4v10H61v-8H44z"/>
      <path fill="#89ccbd" d="M44 75h22v-5h49v3h49v3h7v4h-57v-3H68v5H44z"/>
      <path fill="#205262" d="M60 89h8v12h-8zm39-6h3v18h-7v-9h4zm50 1h6v17h-4v-9h-2z"/>
      <path fill="#143445" d="M44 84h23v3H44zm19 13h105v4H63z"/>
      <path fill="#80513d" d="M117 110V93h-6V81h-8v-5H84v-7h23v3h12v4h8v5h9v13h5v16z"/>
      <path fill="#e9b282" d="M84 69h23v3h11v5h8v5h5v12h-13v-8h-5v-6h-7v-6H84z"/>
      <path fill="#ffe3c6" d="M85 69h8v3h-8z"/>
      <path fill="#302526" d={weak ? 'M83 67h7v-3h6v-2h3v4h-6v2H83z' : 'M83 67h12v2h3v6h-4v-2h1v-4H83z'} />
      <path fill="#b48a4c" d="M113 94h27v5h7v11h-34z"/>
      <path fill="#ecb961" d="M113 94h27v4h-27z"/>
    </svg>
  </div>;
}

export default function GuideCare({ care, bankroll, ctx, busy, onSolo, onRefresh }) {
  const [clinic, setClinic] = useState(!!care.solo);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [still] = useState(() => reducedMotion() || preferences().still);
  const vigil = care.stage === 'vigil';
  const [remaining, setRemaining] = useState(care.remainingMs);
  useEffect(() => {
    const ends = performance.now() + care.remainingMs;
    setRemaining(care.remainingMs);
    if (!care.remainingMs) return;
    const timer = setInterval(() => {
      const left = Math.max(0, ends - performance.now());
      setRemaining(left);
      if (!left) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [care.remainingMs]);
  const { name, price } = care;
  const short = bankroll < price;
  const [time, text, voice] = vigil ? bedside(remaining, name)
    : care.solo ? ['Shaft 7', name + ' is with the nurse. Finish your shift to come back.']
    : clinic ? ['9:28 PM', 'That cut’s infected. I’m worried. We need to start the medicine now.', 'nurseUrgent']
    : ['At the lift', name + ' won’t get up. His bandage is wet and he’s burning up.'];
  useMineVoice(ctx, voice);
  async function treat(action) {
    if (pending || busy) return;
    setPending(true);
    setError('');
    try {
      const response = await api('POST', '/valley/guide-care', { id: care.id, action });
      refreshSession();
      onRefresh(response.care);
    } catch (e) {
      setError(e.status ? e.message : action === 'medicine'
        ? 'Lost the connection. Try again. You’ll only pay once.'
        : 'Lost the connection. Try taking him home again.');
      // A second tab may have paid or already taken the guide home.
      if (e.status === 409) onRefresh();
      if (e.status === 402) refreshSession();
    } finally { setPending(false); }
  }
  return <main className="guide-care" data-test="guide-care" data-stage={vigil ? remaining ? 'night' : 'morning' : clinic ? 'clinic' : 'lift'}>
    <div className="care-clock">{vigil || clinic ? 'BUG CENTER · ' : 'SHAFT 7 · '}{time}</div>
    {vigil || clinic ? <Bed care={care} clinic={!!voice} still={still} dawn={vigil && remaining <= 4800} weak={remaining > 4800 && remaining < 13300} />
      : <div className="care-lift"><GuidePortrait bug={care} bandaged /></div>}
    <p aria-live="polite">{voice && <b>Nurse Hikari</b>}{voice ? '“' + text + '”' : text}</p>
    {error && <span role="alert">{error}</span>}
    {vigil ? !remaining && <button className="m-btn" disabled={pending} data-test="care-home" onClick={() => treat('home')}>Take {name} home</button>
      : !clinic ? <button className="m-btn" data-test="care-nurse" onClick={() => setClinic(true)}>Take {name} to the Bug Center</button>
      : <>
        {!care.solo && <button className="m-btn" data-test="care-pay" disabled={pending || busy || short} onClick={() => treat('medicine')}>Buy medicine · ${price}</button>}
        {(short || care.solo) && <button className="m-link" data-test="care-solo" disabled={busy || pending} onClick={onSolo}>
          {care.solo ? 'Resume solo shift' : 'Work a solo shift for the medicine'}
        </button>}
      </>}
  </main>;
}
