// The sender picks one to three bugs in walking order. The accepter picks the same number.
import React, { useState } from 'react';
import { money } from '../util.js';
import { StakePad } from './Ring.jsx';
import { BugName, RealName, BugFacts } from './BugChip.jsx';
import { TAUNTS } from '../../../server/engine/taunts.js';
import { isRarePlus } from '../../../server/engine/bug-types.js';
import { stakeChips, openingStake, cleanStake, stakeCap, rivals, canSquad, capSquadRares, squadBlocker, squadTerms, SQUAD_MAX } from './ringModel.js';

const left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`; };

/** Your bugs as buttons; a tap adds one to the end of the order, another tap takes it out. */
function OrderPicker({ fighters, order, setOrder, max, Thumb }) {
  const hasRare = order.some((id) => isRarePlus(fighters.find((x) => x.id === id)?.species));
  const toggle = (id) => {
    if (order.includes(id)) return setOrder(order.filter((x) => x !== id));
    const bug = fighters.find((x) => x.id === id);
    if (order.length >= max || (hasRare && isRarePlus(bug?.species))) return;
    setOrder([...order, id]);
  };
  return <div className="rs-swap pc-order" role="group" aria-label="Your bugs, in walking order">
    {fighters.map((bug) => { const at = order.indexOf(bug.id), ok = canSquad(bug), rareBlocked = at < 0 && hasRare && isRarePlus(bug.species);
      return <button key={bug.id} type="button" className={`rs-swap-pick${at >= 0 ? ' on' : ''}`} aria-pressed={at >= 0} disabled={!ok || (at < 0 && order.length >= max) || rareBlocked} onClick={() => toggle(bug.id)} data-test="squad-pick"
        aria-label={`${bug.name}, level ${bug.level}${at >= 0 ? `, walks in ${['first', 'second', 'third'][at]}` : ''}`}>
        {at >= 0 && <i className="pc-num num" aria-hidden="true">{at + 1}</i>}
        <Thumb bug={bug} /><BugName bug={bug} /><RealName bug={bug} /><BugFacts bug={bug} />{(!ok || rareBlocked) && <small className="num muted">{bug.fainted ? 'fainted' : !ok ? 'sits out' : '1 rare max'}</small>}
      </button>; })}
  </div>;
}

export default function PlayerChallenge({ b, meId, now, busy, unsaved, fighters, challenge, stamp, Thumb, onClose, send, accept, drop, to: presetTo = null, lead = null, top = null, head = null, theirs = null, onTakeHome = null, here = false }) {
  const accepting = !!challenge, foes = rivals(b, meId);
  const max = challenge?.bugs.length ?? SQUAD_MAX;
  const [to, setTo] = useState(presetTo), [order, setOrder] = useState(() => {
    const standing = fighters.filter(canSquad);
    const leadBug = standing.find((bug) => bug.id === lead);
    const ordered = leadBug ? [leadBug, ...standing.filter((bug) => bug.id !== lead)] : standing;
    return capSquadRares(ordered, accepting ? max : 1).map((bug) => bug.id);
  });
  const [stakeRaw, setStakeRaw] = useState(null), [other, setOther] = useState(false);
  // One taunt picked to start with (a different one for each friend); Another goes round the list and then to none.
  const [taunt, setTaunt] = useState(() => [...String(presetTo || '')].reduce((n, ch) => n + ch.charCodeAt(0), 0) % TAUNTS.length);
  const target = foes.find((f) => f.id === to) || null;
  const picked = order.filter((id) => fighters.some((bug) => bug.id === id && canSquad(bug)));
  const custom = (stakeRaw !== null && !stakeChips(b).includes(Number(stakeRaw))) || stakeRaw === '';
  const stake = accepting ? challenge.stake : stakeRaw === null ? openingStake(b) : cleanStake(stakeRaw, b);
  const sent = !accepting && target ? (b.playerChallenges?.outgoing || []).find((c) => c.to === target.id) : null;
  const why = !accepting && stake === null ? `Pick a stake in steps of ${money(b.stakeStep || 10)}.` : !accepting && stake > stakeCap(b) ? `You can put up ${money(stakeCap(b))} at most.`
    : squadBlocker({ b, unsaved, accepting, challenge, target, picked, stake });
  const name = accepting ? challenge.fromName : target?.name;
  const go = async () => { if (why || busy) return; if (accepting) await accept(challenge, picked); else await send(target.id, picked, stake, TAUNTS[taunt] ? taunt : null); };

  const when = sent ? '' : accepting ? (here ? `It starts when you hit Fight. ${name} is in the barn, so this one could be live.` : `It starts when you hit Fight. ${name} gets five minutes to walk in, then ${name}'s bugs fight on their own.`)
    : !target ? '' : here ? `${name} is in the barn right now. If they take it, stick around: round one waits five minutes for you.` : `${name} has a day to answer. When they do, you get five minutes to walk in.`;
  return <>
    {top || <div className="rs-top">
      <button className="btn ghost rs-back" onClick={onClose} data-test="ring-back" aria-label="Back to the ring">‹ Ring</button>
      <span className="rs-kicker">Grudge Match</span>
      {accepting && <span className="small num muted">{left(challenge.expiresAt - now)} left</span>}
    </div>}
    <div className="pc-body">
      {head}
      {accepting && challenge.taunt && <p className="rs-taunt" data-test="squad-taunt">“{challenge.taunt}”</p>}
      {accepting ? <div className="pc-block">
        <span className="pc-label">{challenge.fromName} brings</span>
        <div className="rs-swap pc-theirs" data-test="squad-theirs">{challenge.bugs.map((bug, i) => <span key={bug.id} className={`rs-swap-pick pc-shown${bug.fainted ? ' pc-out' : ''}`}><i className="pc-num num" aria-hidden="true">{i + 1}</i><Thumb bug={bug} /><BugName bug={bug} /><RealName bug={bug} /><BugFacts bug={bug} /></span>)}</div>
      </div> : presetTo ? (theirs?.length > 0 && <div className="pc-block">
        <span className="pc-label">{name} picks from</span>
        <div className="rs-swap pc-theirs" data-test="squad-their-bench">{theirs.map((bug) => <span key={bug.id} className={`rs-swap-pick pc-shown${bug.fainted || bug.heesheeHeld ? ' pc-out' : ''}`}><Thumb bug={bug} /><BugName bug={bug} /><RealName bug={bug} /><BugFacts bug={bug} />{(bug.fainted || bug.heesheeHeld) && <small className="num muted">{bug.fainted ? 'Bug Center' : 'with the Heeshee'}</small>}</span>)}</div>
      </div>) : <div className="pc-block">
        <span className="pc-label">Who</span>
        {foes.length ? <div className="pc-who" role="radiogroup" aria-label="Who to challenge">{foes.map((f) => <button key={f.id} type="button" role="radio" aria-checked={f.id === to} className={`rs-chip${f.id === to ? ' on' : ''}`} onClick={() => setTo(f.id)} data-test="squad-who">{f.name}<small className="num"> · {f.bugs} bug{f.bugs === 1 ? '' : 's'}</small></button>)}</div>
          : <p className="small muted">Nobody else has a bug old enough. Quiet barn.</p>}
      </div>}
      {!sent && <div className="pc-block">
        <span className="pc-label">Your bugs, in walking order</span>
        <OrderPicker fighters={fighters} order={picked} setOrder={setOrder} max={max} Thumb={Thumb} />
      </div>}
      {!accepting && !sent && <div className={`rs-stake${other ? ' padding' : ''}`} role="group" aria-label="Stake each">
        {other ? <StakePad value={stakeRaw ?? ''} step={b.stakeStep || 10} onChange={setStakeRaw} onDone={() => setOther(false)} />
          : <>{stakeChips(b).map((v) => <button key={v} className={`rs-chip${!custom && stake === v ? ' on' : ''}`} aria-pressed={!custom && stake === v} onClick={() => setStakeRaw(String(v))} data-test="stake-chip">{v ? money(v) : 'Free'}</button>)}
            <button className={`rs-chip${custom ? ' on' : ''}`} aria-pressed={custom} onClick={() => { setOther(true); setStakeRaw(''); }} data-test="stake-other">{custom && stake !== null ? money(stake) : 'Other'}</button></>}
      </div>}
    </div>
    {!accepting && !sent && target && <div className="rs-taunt-pick" data-test="taunt-pick"><p>{TAUNTS[taunt] ? `“${TAUNTS[taunt]}”` : 'No taunt. Very dignified.'}</p><button type="button" className="btn small ghost" onClick={() => setTaunt((taunt + 1) % (TAUNTS.length + 1))} data-test="taunt-next">Another</button></div>}
    <p className="rs-terms num" data-test="squad-terms">{sent ? `Called out${sent.stake ? ` for ${money(sent.stake)} each` : ''}. ${name} has ${left(sent.expiresAt - now)} to answer.` : squadTerms({ count: challenge?.bugs.length ?? picked.length, stake: stake ?? 0 })}</p>
    {when && !why && !stamp && <p className="rs-when small" data-test="squad-when">{when}</p>}
    {why && !sent && !stamp && <p className="rs-why small" role="status" data-test="matchup-why">{why}{onTakeHome && b.openBout && /open bout/.test(why) ? <> <button type="button" className="linklike" onClick={onTakeHome} disabled={busy} data-test="take-home">Take {b.openBout.fighter.name} home{b.openBout.stake ? ` · ${money(b.openBout.stake)} back` : ''}</button></> : null}</p>}
    <div className="rs-go">
      {sent ? <button className="btn rs-big ghost" onClick={() => drop(sent.id)} disabled={busy} data-test="squad-withdraw" data-autofocus>Withdraw the challenge</button>
        : <button className={`btn rs-big${accepting ? ' fight' : ''}`} onClick={go} disabled={busy || !!why || !!stamp} data-autofocus data-test={accepting ? 'squad-accept' : 'squad-send'}>
          {busy ? 'One moment…' : accepting ? <><span className="rs-fight-word">Fight!</span>{stake ? <small className="num">risk {money(stake)}</small> : null}</>
            : <>Call out {name || 'someone'}{stake ? <small className="num">{money(stake)} each</small> : <small>free</small>}</>}
        </button>}
      {accepting && <button className="btn ghost rs-small" onClick={() => drop(challenge.id)} disabled={busy || !!stamp} data-test="squad-decline">Decline</button>}
    </div>
    {accepting && !stamp && <p className="rs-lapse small">Let it lapse and {name} gets to say you let it rot.</p>}
  </>;
}
