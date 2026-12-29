// Staged trading-card duel presentation for Shaft 13 NPC Trainer battles.
// 100% original editorial gilded-card aesthetic; server-authoritative via send({ act }).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JAR_TIERS } from '../../../../server/engine/jars.js';
import TrainerPortrait from './TrainerPortrait.jsx';
import CreatureCard, { LpMeter, TYPE_LABEL, typeColor } from './CreatureCard.jsx';
import {
  isDuelSoundOn,
  setDuelSound,
  playIntro,
  playSummon,
  playCard,
  playHit,
  playGuard,
  playHeal,
  playFinalBlow,
  playVictory,
  playDefeat,
} from './duelSfx.js';
import './TrainerDuel.css';

const EFFECT_TAG = {
  strike: 'Attack',
  pierce: 'Pierce DEF',
  venom: 'Poison',
  drain: 'Drain HP',
  guard: 'Guard',
  clam: 'Counter',
  bounce: 'Reflect',
  weaken: 'Weaken',
  heal: 'Recover',
  cleave: 'High Crit',
  quick: 'Priority +1',
  headbutt: 'Flinch',
  swift: 'Sure Hit',
  takedown: 'Heavy',
  spines: 'Spines',
  egg: 'Hazard',
  jam: 'Disrupt',
};

function pickAutoMove(moves, grit, gritMax) {
  const usable = (moves || []).filter((m) => !m.blocked);
  if (!usable.length) return null;
  const attacks = usable.filter((m) => !m.still && (m.power || 0) > 0);
  const pool = attacks.length ? attacks : usable;
  pool.sort((a, b) => (b.power || 0) - (a.power || 0));
  const best = pool[0];
  const canSurge = (grit ?? 0) >= (gritMax ?? 3);
  return canSurge && !best.still ? `surge:${best.id}` : best.id;
}

export default function TrainerDuel({
  battle,
  me = null,
  playerAvatar = null,
  send,
  onRelease,
  preview = false,
  onExitPreview = null,
}) {
  const [soundOn, setSoundOn] = useState(() => isDuelSoundOn());
  const [surge, setSurge] = useState(false);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [summoning, setSummoning] = useState(false);
  const [finalBlow, setFinalBlow] = useState(false);
  const [pAnim, setPAnim] = useState('');
  const [eAnim, setEAnim] = useState('');
  const [pPopup, setPPopup] = useState(null);
  const [ePopup, setEPopup] = useState(null);
  const [banner, setBanner] = useState(null);
  const [ticker, setTicker] = useState('');

  const lastRoundRef = useRef(battle?.round ?? 0);
  const prevPhaseRef = useRef(battle?.phase ?? null);
  const prevEnemySpeciesRef = useRef(battle?.enemy?.species ?? null);
  const timersRef = useRef([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  }, []);

  const later = useCallback((fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Reset state when a brand-new battle starts
  useEffect(() => {
    clearTimers();
    setBusy(false);
    setAnimating(false);
    setSurge(false);
    setFinalBlow(false);
    setPAnim('');
    setEAnim('');
    setPPopup(null);
    setEPopup(null);
    setBanner(null);
    setTicker('');
    lastRoundRef.current = battle?.round ?? 0;
    prevPhaseRef.current = battle?.phase ?? null;
    prevEnemySpeciesRef.current = battle?.enemy?.species ?? null;
    if (battle?.phase === 'ambush') {
      playIntro();
    }
  }, [battle?.id, clearTimers]);

  // Reset busy/surge on round or phase change
  useEffect(() => {
    setBusy(false);
    if (!battle || (battle.player?.grit ?? 0) < (battle.player?.gritMax ?? 3)) {
      setSurge(false);
    }
  }, [battle?.round, battle?.phase]);

  // Safety valve: never leave cards locked forever if a socket frame drops
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setBusy(false), 2600);
    return () => clearTimeout(t);
  }, [busy]);

  // Summon sequence when entering active phase from ambush (round 0)
  useEffect(() => {
    const prev = prevPhaseRef.current;
    const curr = battle?.phase;
    prevPhaseRef.current = curr;

    if (prev === 'ambush' && curr === 'active' && (battle?.round ?? 0) === 0) {
      setSummoning(true);
      setPAnim('summon');
      setEAnim('summon');
      setBanner({ text: 'SUMMONED · DUEL!', tone: 'gold' });
      playSummon();
      later(() => {
        setPAnim('');
        setEAnim('');
        setBanner(null);
        setSummoning(false);
      }, 1100);
    } else if (prev === 'active' && curr === 'resolved') {
      // Dramatic Final Blow beat before revealing result screen
      setFinalBlow(true);
      const won = battle?.outcome === 'win';
      setBanner({ text: won ? 'FINAL BLOW!' : 'PARTNER DOWN!', tone: won ? 'gold' : 'crimson' });
      if (won) setEAnim('ko');
      else setPAnim('ko');
      playFinalBlow();
      later(() => {
        setFinalBlow(false);
        setBanner(null);
        if (won) playVictory();
        else playDefeat();
      }, 950);
    }
  }, [battle?.phase, battle?.round, battle?.outcome, later]);

  // Detect enemy squad tag-in (multi-bug bosses) and play fresh summon slam
  useEffect(() => {
    const sp = battle?.enemy?.species;
    if (sp && prevEnemySpeciesRef.current && sp !== prevEnemySpeciesRef.current && battle?.phase === 'active') {
      setEAnim('summon');
      playSummon();
      later(() => setEAnim(''), 650);
    }
    prevEnemySpeciesRef.current = sp;
  }, [battle?.enemy?.species, battle?.phase, later]);

  // Animate each event from the most recent server-resolved round
  useEffect(() => {
    if (!battle || battle.round <= lastRoundRef.current) return;
    lastRoundRef.current = battle.round;
    const events = battle.lastRoundEvents?.length ? battle.lastRoundEvents : [];
    if (!events.length) return;

    setAnimating(true);
    let offset = 0;
    events.forEach((ev, idx) => {
      const key = `${battle.round}-${idx}-${Date.now()}`;
      later(() => {
        const isPlayer = ev.by === 0;
        setTicker(ev.text || ev.move || '');

        if (ev.effect === 'clam' || ev.effect === 'guard' || ev.effect === 'bounce') {
          playGuard();
          if (isPlayer) {
            setPAnim('guard');
            setPPopup({ key, text: ev.move.toUpperCase(), tone: 'guard' });
          } else {
            setEAnim('guard');
            setEPopup({ key, text: ev.move.toUpperCase(), tone: 'guard' });
          }
          setBanner({ text: `${ev.move.toUpperCase()}!`, tone: 'guard' });
        } else if (ev.heal > 0 && ev.damage === 0) {
          playHeal();
          if (isPlayer) {
            setPAnim('heal');
            setPPopup({ key, text: `+${ev.heal} LP`, tone: 'heal' });
          } else {
            setEAnim('heal');
            setEPopup({ key, text: `+${ev.heal} LP`, tone: 'heal' });
          }
          setBanner({ text: `RECOVERED +${ev.heal} LP`, tone: 'heal' });
        } else if (!ev.hit) {
          if (isPlayer) {
            setPAnim('lunge');
            setEPopup({ key, text: 'MISS', tone: 'miss' });
          } else {
            setEAnim('lunge');
            setPPopup({ key, text: 'MISS', tone: 'miss' });
          }
          setBanner({ text: `${ev.move} MISSED!`, tone: 'muted' });
        } else {
          playHit(ev.critical);
          const dmgText = ev.critical ? `CRIT -${ev.damage}!` : `-${ev.damage}`;
          if (isPlayer) {
            setPAnim('lunge');
            setEAnim(ev.critical ? 'crit' : 'hit');
            setEPopup({ key, text: dmgText, tone: ev.critical ? 'crit' : 'dmg' });
            if (ev.back > 0) setPPopup({ key: key + 'b', text: `COUNTER -${ev.back}`, tone: 'crit' });
          } else {
            setEAnim('lunge');
            setPAnim(ev.critical ? 'crit' : 'hit');
            setPPopup({ key, text: dmgText, tone: ev.critical ? 'crit' : 'dmg' });
            if (ev.back > 0) setEPopup({ key: key + 'b', text: `COUNTER -${ev.back}`, tone: 'guard' });
          }
          if (ev.parried) {
            playGuard();
            setBanner({ text: `SNAP COUNTER! -${ev.back} LP`, tone: 'guard' });
          } else if (ev.critical) {
            setBanner({ text: `CRITICAL STRIKE! -${ev.damage} LP`, tone: 'crimson' });
          } else if (ev.surged) {
            setBanner({ text: `GRIT SURGE · ${ev.move.toUpperCase()}!`, tone: 'gold' });
          } else {
            setBanner({ text: `${ev.move} · -${ev.damage} LP`, tone: isPlayer ? 'gold' : 'crimson' });
          }
        }
      }, offset);

      offset += 560;
      later(() => {
        setPAnim('');
        setEAnim('');
      }, offset - 90);
    });

    later(() => {
      setBanner(null);
      setAnimating(false);
    }, offset + 120);
  }, [battle?.round, battle?.lastRoundEvents, later]);

  // Auto-duel driver (plays turns automatically while respecting animations)
  useEffect(() => {
    if (!auto || !battle || busy || animating || summoning || finalBlow) return;
    if (battle.phase === 'ambush') {
      const id = setTimeout(() => {
        playCard();
        send({ act: 'trainerBegin' });
      }, 650);
      return () => clearTimeout(id);
    }
    if (battle.phase === 'active') {
      const choice = pickAutoMove(battle.moves, battle.player?.grit, battle.player?.gritMax);
      if (!choice) return;
      const id = setTimeout(() => {
        setBusy(true);
        playCard();
        send({ act: 'trainerMove', moveId: choice });
      }, 380);
      return () => clearTimeout(id);
    }
  }, [auto, battle, busy, animating, summoning, finalBlow, send]);

  const toggleSound = () => {
    const next = setDuelSound(!soundOn);
    setSoundOn(next);
  };

  const playerDisplay = useMemo(() => ({
    id: me?.id || 'player',
    name: me?.name || 'You',
    avatar: playerAvatar || null,
    face: me?.face || null,
    colors: me?.colors || { skin: '#d8a47f', jacket: '#2c5a7a' },
    outfit: me?.outfit || null,
  }), [me, playerAvatar]);

  if (!battle) return null;

  const { phase, trainer, player, enemy, moves: rawMoves = [], tricks = [], logs = [], outcome, rewards } = battle;
  const moves = rawMoves.length > 4 ? [rawMoves[0], ...rawMoves.slice(1).sort((a, b) => (b.power || 0) - (a.power || 0)).slice(0, 3)] : rawMoves;
  const canSurge = (player?.grit ?? 0) >= (player?.gritMax ?? 3);
  const cardsLocked = busy || animating || summoning || finalBlow;

  const playMoveCard = (card, isTrick = false) => {
    if (cardsLocked || card.blocked) return;
    setBusy(true);
    playCard();
    const id = !isTrick && surge && canSurge && !card.still ? `surge:${card.id}` : card.id;
    send({ act: 'trainerMove', moveId: id });
  };

  const showResult = phase === 'resolved' && !finalBlow;
  const showArena = phase === 'active' || (phase === 'resolved' && finalBlow);

  return (
    <div
      className="td-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Trainer duel with ${trainer.name}`}
      data-test="trainer-duel"
      data-phase={showResult ? 'resolved' : showArena ? 'active' : phase}
    >
      <div className="td-shell">
        {/* Top editorial duel bar */}
        <header className="td-topbar">
          <div className="td-topbar-left">
            <span className="td-badge-live">{preview ? 'PREVIEW DUEL' : 'SHAFT 13 DUEL'}</span>
            <span className="td-topbar-title">{trainer.name}</span>
            <span className="td-topbar-sub">{trainer.title} · {trainer.region}</span>
          </div>
          <div className="td-topbar-right">
            {showArena && <span className="td-turn-pill">TURN {battle.round + 1}</span>}
            <button
              type="button"
              className={`td-chip-btn${auto ? ' is-on' : ''}`}
              data-test="td-auto-btn"
              onClick={() => setAuto((v) => !v)}
              aria-pressed={auto}
              title="Toggle Auto-Duel"
            >
              {auto ? 'AUTO ON' : 'AUTO'}
            </button>
            <button
              type="button"
              className="td-chip-btn"
              data-test="td-sound-btn"
              onClick={toggleSound}
              aria-pressed={soundOn}
              title="Toggle Duel Sound"
            >
              {soundOn ? 'SFX ON' : 'SFX OFF'}
            </button>
            {preview && onExitPreview && (
              <button type="button" className="td-chip-btn td-chip-exit" data-test="td-exit-preview" onClick={onExitPreview}>
                Close
              </button>
            )}
          </div>
        </header>

        {/* STAGE 1: FACE-OFF INTRO */}
        {phase === 'ambush' && (
          <section className="td-intro" data-test="td-intro">
            <div className="td-faceoff">
              <div className="td-duelist td-duelist-player">
                <TrainerPortrait
                  id={playerDisplay.id}
                  name={playerDisplay.name}
                  avatar={playerDisplay.avatar}
                  face={playerDisplay.face}
                  colors={playerDisplay.colors}
                  outfit={playerDisplay.outfit}
                  side="player"
                  size="lg"
                />
                <div className="td-duelist-meta">
                  <div className="td-duelist-role">CHALLENGER</div>
                  <div className="td-duelist-name">{playerDisplay.name}</div>
                  <div className="td-duelist-sub">
                    {player.name} · Lv {player.level}
                  </div>
                </div>
              </div>

              <div className="td-vs-col">
                <div className="td-vs-crest">VS</div>
                <div className="td-vs-kicker">EYES MET · NO ESCAPE</div>
              </div>

              <div className="td-duelist td-duelist-enemy">
                <TrainerPortrait
                  id={trainer.id}
                  name={trainer.name}
                  face={trainer.face}
                  colors={trainer.colors}
                  outfit={trainer.outfit}
                  side="enemy"
                  size="lg"
                />
                <div className="td-duelist-meta">
                  <div className="td-duelist-role">{trainer.title}</div>
                  <div className="td-duelist-name">{trainer.name}</div>
                  <div className="td-duelist-sub">
                    {enemy.name} · Lv {enemy.level}
                    {enemy.squad?.length > 1 ? ` · ${enemy.squad.length}-Bug Squad` : ''}
                  </div>
                </div>
              </div>
            </div>

            <blockquote className="td-quote">“{trainer.challenge}”</blockquote>

            <div className="td-intro-foot">
              <span className="td-purse-pill">${trainer.purse.toLocaleString('en-US')} Purse</span>
              <button
                type="button"
                className="td-primary-btn"
                data-test="td-begin-btn"
                onClick={() => {
                  playCard();
                  send({ act: 'trainerBegin' });
                }}
              >
                Summon &amp; Duel
              </button>
            </div>
          </section>
        )}

        {/* STAGE 2 & 3: SUMMON & ACTIVE CARD DUEL ARENA */}
        {showArena && (
          <section className="td-arena" data-test="td-arena">
            {/* Dual LP & Trainer Strip */}
            <div className="td-hud-row">
              <div className="td-hud-side td-hud-player">
                <TrainerPortrait
                  id={playerDisplay.id}
                  name={playerDisplay.name}
                  avatar={playerDisplay.avatar}
                  face={playerDisplay.face}
                  colors={playerDisplay.colors}
                  outfit={playerDisplay.outfit}
                  side="player"
                  size="sm"
                />
                <div className="td-hud-lp-col">
                  <div className="td-hud-who">{playerDisplay.name}</div>
                  <LpMeter hp={player.hp} maxHp={player.maxHp} tone="player" grit={player.grit} gritMax={player.gritMax} />
                </div>
              </div>

              <div className="td-hud-center">
                {banner ? (
                  <div className={`td-clash-banner td-banner-${banner.tone || 'gold'}`} data-test="td-clash-banner">
                    {banner.text}
                  </div>
                ) : (
                  <div className="td-clash-idle">
                    {ticker || logs.at(-1)?.text || 'Play a Move Card or Set a Trap'}
                  </div>
                )}
              </div>

              <div className="td-hud-side td-hud-enemy">
                <div className="td-hud-lp-col td-hud-lp-right">
                  <div className="td-hud-who">{trainer.name}</div>
                  <LpMeter hp={enemy.hp} maxHp={enemy.maxHp} tone="enemy" grit={enemy.grit} gritMax={enemy.gritMax} />
                </div>
                <TrainerPortrait
                  id={trainer.id}
                  name={trainer.name}
                  face={trainer.face}
                  colors={trainer.colors}
                  outfit={trainer.outfit}
                  side="enemy"
                  size="sm"
                />
              </div>
            </div>

            {/* Center Monster Card Field */}
            <div className="td-field">
              <CreatureCard fighter={player} side="player" anim={pAnim} popup={pPopup} />
              <div className="td-field-divider" aria-hidden="true">
                <span className="td-field-vs">VS</span>
              </div>
              <CreatureCard fighter={enemy} side="enemy" anim={eAnim} popup={ePopup} squad={enemy.squad} />
            </div>

            {/* Bottom Card Hand + Trap Zone */}
            <div className="td-deck-row" data-test="td-hand">
              <div className="td-hand-group">
                <div className="td-zone-label">
                  <span>MOVE HAND</span>
                  {canSurge && (
                    <button
                      type="button"
                      className={`td-surge-pill${surge ? ' is-armed' : ''}`}
                      data-test="td-surge-btn"
                      disabled={cardsLocked}
                      onClick={() => setSurge((v) => !v)}
                    >
                      {surge ? 'SURGE ARMED' : 'ARM GRIT SURGE'}
                    </button>
                  )}
                </div>
                <div className="td-move-hand">
                  {moves.map((m) => {
                    const disabled = cardsLocked || !!m.blocked;
                    const armed = surge && canSurge && !m.still;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`td-play-card${disabled ? ' is-disabled' : ''}${armed ? ' is-surge' : ''}`}
                        style={{ '--cc': typeColor(m.type) }}
                        disabled={disabled}
                        data-test={`td-move-${m.id}`}
                        onClick={() => playMoveCard(m, false)}
                      >
                        <div className="td-pc-top">
                          <span className="td-pc-type">{TYPE_LABEL[m.type] || m.type}</span>
                          <span className="td-pc-uses">
                            {m.blocked ? m.blocked : m.left != null ? `${m.left}/${m.uses}` : '∞'}
                          </span>
                        </div>
                        <div className="td-pc-name">{m.name}</div>
                        <div className="td-pc-foot">
                          <span className="td-pc-pwr">{m.power ? `PWR ${m.power}` : (EFFECT_TAG[m.effect] || 'Tactic')}</span>
                          {m.power > 0 && m.effect && m.effect !== 'strike' && (
                            <span className="td-pc-eff">{EFFECT_TAG[m.effect] || m.effect}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {tricks.length > 0 && (
                <div className="td-trap-group">
                  <div className="td-zone-label">
                    <span>TRAP / TRICK</span>
                  </div>
                  <div className="td-trap-hand">
                    {tricks.map((tr) => {
                      const disabled = cardsLocked || !!tr.blocked;
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          className={`td-trap-card td-kind-${tr.kind || 'trap'}${disabled ? ' is-disabled' : ''}`}
                          disabled={disabled}
                          data-test={`td-trick-${tr.id.replace('trick:', '')}`}
                          title={tr.summary}
                          onClick={() => playMoveCard(tr, true)}
                        >
                          <div className="td-trap-top">
                            <span className="td-trap-tag">{tr.kind === 'trick' ? 'TRICK' : 'TRAP'}</span>
                            <span className="td-trap-uses">{tr.left ?? 0}/{tr.uses}</span>
                          </div>
                          <div className="td-trap-name">{tr.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* STAGE 4: RESULT SCREEN */}
        {showResult && (
          <section className="td-result" data-test="td-result">
            <div className={`td-result-kicker ${outcome === 'win' ? 'is-win' : 'is-loss'}`}>
              {outcome === 'win' ? 'DUEL VICTORY' : 'DUEL DEFEAT'}
            </div>

            <div className="td-result-portraits">
              <div className="td-res-duelist">
                <TrainerPortrait
                  id={playerDisplay.id}
                  name={playerDisplay.name}
                  avatar={playerDisplay.avatar}
                  face={playerDisplay.face}
                  colors={playerDisplay.colors}
                  outfit={playerDisplay.outfit}
                  side="player"
                  size="sm"
                  dim={outcome !== 'win'}
                />
                <span className="td-res-name">{playerDisplay.name}</span>
              </div>
              <span className="td-res-sep">{outcome === 'win' ? 'DEFEATED' : 'FELL TO'}</span>
              <div className="td-res-duelist">
                <TrainerPortrait
                  id={trainer.id}
                  name={trainer.name}
                  face={trainer.face}
                  colors={trainer.colors}
                  outfit={trainer.outfit}
                  side="enemy"
                  size="sm"
                  dim={outcome === 'win'}
                />
                <span className="td-res-name">{trainer.name}</span>
              </div>
            </div>

            <blockquote className="td-quote">
              “{outcome === 'win' ? trainer.defeatLine : trainer.victoryLine}”
            </blockquote>

            {outcome === 'win' && rewards && (
              <div className="td-rewards" data-test="td-rewards">
                <div className="td-reward-box">
                  <span className="td-reward-label">Cash Purse</span>
                  <span className="td-reward-val">+${rewards.purse.toLocaleString('en-US')}</span>
                </div>
                <div className="td-reward-box">
                  <span className="td-reward-label">Partner XP</span>
                  <span className="td-reward-val">+{rewards.xp} XP</span>
                </div>
                <div className="td-reward-box">
                  <span className="td-reward-label">Field Supplies</span>
                  <span className="td-reward-val">
                    {[
                      rewards.jars > 0 && rewards.jar ? `+${rewards.jars} ${JAR_TIERS[rewards.jar]?.short || 'Jar'}` : null,
                      rewards.supplies?.resin ? `+${rewards.supplies.resin} Resin` : null,
                      rewards.supplies?.fiber ? `+${rewards.supplies.fiber} Fiber` : null,
                    ].filter(Boolean).join(' · ') || 'Logged'}
                  </span>
                </div>
              </div>
            )}

            {outcome === 'loss' && (
              <p className="td-loss-note">
                Your partner fainted and you were pulled back to Camp. Visit Nurse Hikari to heal before heading back out.
              </p>
            )}

            <button
              type="button"
              className="td-primary-btn"
              data-test="td-done-btn"
              onClick={() => send({ act: 'trainerDone' })}
            >
              {preview ? 'Finish Preview' : outcome === 'win' ? 'Continue Expedition' : 'Return to Camp'}
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
