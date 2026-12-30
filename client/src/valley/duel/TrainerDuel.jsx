// Classic GBA-era handheld monster-RPG battle presentation for Shaft 13 NPC trainers.
// 100% original pixel-art styling, copy, and chiptune Web Audio; server-authoritative via send({ act }).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JAR_TIERS } from '../../../../server/engine/jars.js';
import { TrainerPixelSprite, BugPixelSprite, GbaStatusBox, TYPE_LABEL, typeColor } from './PixelSprites.jsx';
import {
  isDuelSoundOn,
  setDuelSound,
  playTransition,
  playSendOut,
  playCursor,
  playDenied,
  playHit,
  playHeal,
  playFaint,
  playVictory,
  playDefeat,
} from './duelSfx.js';
import './TrainerDuel.css';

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

function eventMessage(ev, playerName, enemyName) {
  const actor = ev.by === 0 ? playerName : enemyName;
  const move = ev.move || 'Strike';
  if (!ev.hit) return `${actor} used ${move}! The attack missed!`;
  if (ev.heal > 0 && ev.damage === 0) return `${actor} used ${move}! Recovered ${ev.heal} HP.`;
  const parts = [`${actor} used ${move}!`];
  if (ev.critical) parts.push('A critical strike!');
  else if (ev.eff > 1.1) parts.push('Strong matchup!');
  else if (ev.eff > 0 && ev.eff < 0.9) parts.push('Not very effective...');
  if (ev.damage > 0) parts.push(`(-${ev.damage} HP)`);
  return parts.join(' ');
}

export default function TrainerDuel({
  battle,
  me = null,
  send,
  onRelease,
  preview = false,
  onExitPreview = null,
}) {
  const [soundOn, setSoundOn] = useState(() => isDuelSoundOn());
  const [menu, setMenu] = useState('root'); // 'root' | 'fight'
  const [hoveredMove, setHoveredMove] = useState(null);
  const [surge, setSurge] = useState(false);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [shutter, setShutter] = useState(false);
  const [sendStage, setSendStage] = useState('done'); // 'enemy' | 'player' | 'done'
  const [fainting, setFainting] = useState(false);
  const [shake, setShake] = useState(false);
  const [pAnim, setPAnim] = useState('');
  const [eAnim, setEAnim] = useState('');
  const [fullMsg, setFullMsg] = useState('');
  const [typedLen, setTypedLen] = useState(0);
  const [xpPct, setXpPct] = useState(44);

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

  const sayText = useCallback((text) => {
    setFullMsg(text || '');
    setTypedLen(0);
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Snappy GBA typewriter effect (~15ms/char)
  useEffect(() => {
    if (!fullMsg || typedLen >= fullMsg.length) return;
    const id = setTimeout(() => setTypedLen((n) => Math.min(fullMsg.length, n + 2)), 18);
    return () => clearTimeout(id);
  }, [fullMsg, typedLen]);

  // Initialize when a new battle starts
  useEffect(() => {
    if (!battle) return;
    clearTimers();
    setMenu('root');
    setHoveredMove(null);
    setBusy(false);
    setAnimating(false);
    setSurge(false);
    setFainting(false);
    setShake(false);
    setPAnim('');
    setEAnim('');
    setXpPct(44);
    lastRoundRef.current = battle.round ?? 0;
    prevPhaseRef.current = battle.phase ?? null;
    prevEnemySpeciesRef.current = battle.enemy?.species ?? null;

    if (battle.phase === 'ambush') {
      setShutter(true);
      setSendStage('intro');
      playTransition();
      sayText(`${battle.trainer.title} ${battle.trainer.name} blocks your path! “${battle.trainer.challenge}”`);
      later(() => setShutter(false), 420);
    } else if (battle.phase === 'active') {
      // Mid-duel reload / resume
      setSendStage('done');
      sayText(`What will ${battle.player?.name || 'your partner'} do?`);
    } else if (battle.phase === 'resolved') {
      setSendStage('done');
      if (battle.outcome === 'win') {
        setXpPct(100);
        sayText(`You bested ${battle.trainer.name}! Claimed $${(battle.rewards?.purse ?? battle.trainer.purse).toLocaleString('en-US')} and +${battle.rewards?.xp ?? battle.trainer.xp} EXP!`);
      } else {
        sayText(`${battle.player?.name || 'Your partner'} ran out of energy! Pulled back to Camp.`);
      }
    }
  }, [battle?.id, clearTimers, later, sayText]);

  // Reset busy/surge when round advances
  useEffect(() => {
    setBusy(false);
    if (!battle || (battle.player?.grit ?? 0) < (battle.player?.gritMax ?? 3)) {
      setSurge(false);
    }
  }, [battle?.round, battle?.phase]);

  // Safety timeout so buttons never lock permanently on a dropped socket frame
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setBusy(false), 2600);
    return () => clearTimeout(t);
  }, [busy]);

  // Phase transitions: ambush -> active (send-out sequence) and active -> resolved (faint beat)
  useEffect(() => {
    const prev = prevPhaseRef.current;
    const curr = battle?.phase;
    prevPhaseRef.current = curr;
    if (!battle) return;

    if (prev === 'ambush' && curr === 'active' && (battle.round ?? 0) === 0) {
      setMenu('root');
      setSendStage('enemy');
      playSendOut();
      setEAnim('enter');
      sayText(`${battle.trainer.name} sends out ${battle.enemy.name}!`);
      later(() => {
        setEAnim('');
        setSendStage('player');
        playSendOut();
        setPAnim('enter');
        sayText(`Go, ${battle.player.name}!`);
      }, 650);
      later(() => {
        setPAnim('');
        setSendStage('done');
        sayText(`What will ${battle.player.name} do?`);
      }, 1300);
    } else if (prev === 'active' && curr === 'resolved') {
      const won = battle.outcome === 'win';
      setMenu('root');
      setFainting(true);
      playFaint();
      if (won) {
        setEAnim('faint');
        sayText(`${battle.enemy.name} collapsed!`);
      } else {
        setPAnim('faint');
        sayText(`${battle.player.name} collapsed!`);
      }
      later(() => {
        setFainting(false);
        if (won) {
          playVictory();
          setXpPct(100);
          const purse = (battle.rewards?.purse ?? battle.trainer.purse).toLocaleString('en-US');
          const xp = battle.rewards?.xp ?? battle.trainer.xp;
          sayText(`${battle.player.name} gained +${xp} EXP! You bested ${battle.trainer.name} and claimed $${purse}!`);
        } else {
          playDefeat();
          sayText(`Pulled back to Camp. Visit Nurse Hikari to heal before heading back out.`);
        }
      }, 900);
    }
  }, [battle?.phase, battle?.round, battle?.outcome, later, sayText]);

  // Enemy multi-bug squad tag-in
  useEffect(() => {
    const sp = battle?.enemy?.species;
    if (sp && prevEnemySpeciesRef.current && sp !== prevEnemySpeciesRef.current && battle?.phase === 'active') {
      playSendOut();
      setEAnim('enter');
      sayText(`${battle.trainer.name} sends out ${battle.enemy.name}!`);
      later(() => setEAnim(''), 620);
    }
    prevEnemySpeciesRef.current = sp;
  }, [battle?.enemy?.species, battle?.phase, later, sayText]);

  // Animate each event in the latest resolved round
  useEffect(() => {
    if (!battle || battle.round <= lastRoundRef.current) return;
    lastRoundRef.current = battle.round;
    const events = battle.lastRoundEvents?.length ? battle.lastRoundEvents : [];
    if (!events.length) return;

    setMenu('root');
    setAnimating(true);
    let offset = 0;

    events.forEach((ev) => {
      later(() => {
        const isPlayer = ev.by === 0;
        sayText(eventMessage(ev, battle.player?.name || 'Partner', battle.enemy?.name || 'Rival'));

        if (ev.heal > 0 && ev.damage === 0) {
          playHeal();
          if (isPlayer) setPAnim('heal');
          else setEAnim('heal');
        } else if (!ev.hit) {
          if (isPlayer) setPAnim('lunge');
          else setEAnim('lunge');
        } else {
          playHit(ev.critical, ev.eff ?? 1);
          const bigHit = ev.critical || (ev.eff ?? 1) > 1.1 || ev.surged;
          if (bigHit) {
            setShake(true);
            later(() => setShake(false), 320);
          }
          if (isPlayer) {
            setPAnim('lunge');
            setEAnim(bigHit ? 'crit' : 'hit');
          } else {
            setEAnim('lunge');
            setPAnim(bigHit ? 'crit' : 'hit');
          }
        }
      }, offset);

      offset += 640;
      later(() => {
        setPAnim('');
        setEAnim('');
      }, offset - 100);
    });

    later(() => {
      setAnimating(false);
      if (battle.phase === 'active') {
        sayText(`What will ${battle.player?.name || 'your partner'} do?`);
      }
    }, offset + 120);
  }, [battle?.round, battle?.lastRoundEvents, battle?.phase, later, sayText]);

  // Auto-battle toggle driver
  useEffect(() => {
    if (!auto || !battle || busy || animating || sendStage !== 'done' || fainting) {
      if (auto && battle?.phase === 'ambush' && !shutter) {
        const id = setTimeout(() => {
          playCursor();
          send({ act: 'trainerBegin' });
        }, 650);
        return () => clearTimeout(id);
      }
      return;
    }
    if (battle.phase === 'active') {
      const choice = pickAutoMove(battle.moves, battle.player?.grit, battle.player?.gritMax);
      if (!choice) return;
      const id = setTimeout(() => {
        setBusy(true);
        playCursor();
        send({ act: 'trainerMove', moveId: choice });
      }, 360);
      return () => clearTimeout(id);
    }
  }, [auto, battle, busy, animating, sendStage, fainting, shutter, send]);

  const playerColors = useMemo(() => me?.colors || { skin: '#d8a47f', jacket: '#2d5c7a' }, [me?.colors]);
  const playerOutfit = useMemo(() => me?.outfit || { helmet: '#f0b429', hair: '#2c1e16', glasses: 'none' }, [me?.outfit]);

  if (!battle) return null;

  const { phase, trainer, player, enemy, moves: rawMoves = [], outcome, rewards } = battle;
  // Classic GBA 4-move grid (basic + top 3 unlocked specials)
  const moves = rawMoves.length > 4
    ? [rawMoves[0], ...rawMoves.slice(1).sort((a, b) => (b.power || 0) - (a.power || 0)).slice(0, 3)]
    : rawMoves;

  const canSurge = (player?.grit ?? 0) >= (player?.gritMax ?? 3);
  const locked = busy || animating || sendStage !== 'done' || fainting;
  const shownText = fullMsg.slice(0, typedLen);
  const typing = typedLen < fullMsg.length;
  const activeMove = hoveredMove || moves.find((m) => !m.blocked) || moves[0] || null;

  const chooseMove = (m) => {
    if (locked || m.blocked) {
      playDenied();
      return;
    }
    playCursor();
    setBusy(true);
    setMenu('root');
    const id = surge && canSurge && !m.still ? `surge:${m.id}` : m.id;
    send({ act: 'trainerMove', moveId: id });
  };

  const handleDialogTap = () => {
    if (typing) {
      setTypedLen(fullMsg.length);
      return;
    }
    if (phase === 'ambush') {
      playCursor();
      send({ act: 'trainerBegin' });
    }
  };

  const showEnemyTrainer = phase === 'ambush' || (phase === 'resolved' && !fainting);
  const showPlayerTrainer = phase === 'ambush' || sendStage === 'enemy';
  const showEnemyBug = (phase === 'active' && sendStage !== 'intro') || (phase === 'resolved' && fainting);
  const showPlayerBug = (phase === 'active' && sendStage !== 'intro' && sendStage !== 'enemy') || (phase === 'resolved' && fainting);
  const showResultMenu = phase === 'resolved' && !fainting;

  const supplyLine = rewards
    ? [
        rewards.jars > 0 && rewards.jar ? `+${rewards.jars} ${JAR_TIERS[rewards.jar]?.short || 'Jar'}` : null,
        rewards.supplies?.resin ? `+${rewards.supplies.resin} Resin` : null,
        rewards.supplies?.fiber ? `+${rewards.supplies.fiber} Fiber` : null,
      ].filter(Boolean).join(' · ')
    : '';

  return (
    <div
      className="gb-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Trainer battle with ${trainer.name}`}
      data-test="trainer-duel"
      data-phase={showResultMenu ? 'resolved' : phase}
    >
      <div className={`gb-frame${shake ? ' gb-shake' : ''}`}>
        {shutter && <div className="gb-shutter" aria-hidden="true" />}

        {/* UPPER BATTLE STAGE (~66% height) */}
        <section className="gb-stage" data-test={phase === 'ambush' ? 'td-intro' : 'td-arena'}>
          {/* Compact top-right utility controls */}
          <div className="gb-util-bar">
            {preview && <span className="gb-preview-pill">PREVIEW</span>}
            <button
              type="button"
              className={`gb-util-btn${auto ? ' is-on' : ''}`}
              data-test="td-auto-btn"
              onClick={() => { playCursor(); setAuto((v) => !v); }}
              aria-pressed={auto}
            >
              {auto ? 'AUTO ON' : 'AUTO'}
            </button>
            <button
              type="button"
              className="gb-util-btn"
              data-test="td-sound-btn"
              onClick={() => setSoundOn(setDuelSound(!soundOn))}
              aria-pressed={soundOn}
            >
              {soundOn ? 'SFX' : 'MUTE'}
            </button>
            {preview && onExitPreview && (
              <button type="button" className="gb-util-btn gb-util-close" data-test="td-exit-preview" onClick={onExitPreview}>
                ✕
              </button>
            )}
          </div>

          {/* UPPER-LEFT: Enemy Status Box */}
          <div className="gb-slot-tl">
            {phase === 'ambush' ? (
              <div className="gb-trainer-tag">
                <span className="gb-tr-title">{trainer.title}</span>
                <strong className="gb-tr-name">{trainer.name}</strong>
                <span className="gb-tr-purse">${trainer.purse.toLocaleString('en-US')} Purse · {trainer.region}</span>
              </div>
            ) : (
              <GbaStatusBox fighter={enemy} side="enemy" squad={enemy.squad} />
            )}
          </div>

          {/* UPPER-RIGHT: Raised Oval Platform + Rival Trainer / Enemy Creature */}
          <div className="gb-slot-tr">
            <div className="gb-platform gb-platform-enemy" aria-hidden="true" />
            {showEnemyTrainer && (
              <TrainerPixelSprite
                colors={trainer.colors}
                outfit={trainer.outfit}
                back={false}
                anim={phase === 'ambush' ? 'slide-right' : 'slide-right'}
              />
            )}
            {showEnemyBug && <BugPixelSprite fighter={enemy} side="enemy" anim={eAnim} />}
          </div>

          {/* LOWER-LEFT: Raised Oval Platform + Player Trainer Back-Sprite / Partner */}
          <div className="gb-slot-bl">
            <div className="gb-platform gb-platform-player" aria-hidden="true" />
            {showPlayerTrainer && (
              <TrainerPixelSprite
                colors={playerColors}
                outfit={playerOutfit}
                back
                anim="slide-left"
              />
            )}
            {showPlayerBug && <BugPixelSprite fighter={player} side="player" anim={pAnim} />}
          </div>

          {/* LOWER-RIGHT: Player Status Box (HP + Numeric HP + EXP Bar) */}
          <div className="gb-slot-br">
            {phase !== 'ambush' && (
              <GbaStatusBox fighter={player} side="player" xpPct={xpPct} />
            )}
          </div>
        </section>

        {/* LOWER GBA COMMAND CONSOLE (~34% height) */}
        <section className="gb-console" data-test={showResultMenu ? 'td-result' : 'gb-console'}>
          {phase === 'active' && menu === 'fight' && !locked ? (
            /* CLASSIC FIGHT 2x2 MOVE GRID + RIGHT PP/TYPE BOX */
            <div className="gb-fight-console" data-test="gb-move-menu">
              <div className="gb-move-grid">
                {moves.map((m) => {
                  const off = !!m.blocked;
                  const armed = surge && canSurge && !m.still;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`gb-move-btn${off ? ' is-off' : ''}${armed ? ' is-surge' : ''}`}
                      disabled={off}
                      data-test={`td-move-${m.id}`}
                      onMouseEnter={() => setHoveredMove(m)}
                      onFocus={() => setHoveredMove(m)}
                      onClick={() => chooseMove(m)}
                    >
                      <span className="gb-mv-dot" style={{ background: typeColor(m.type) }} />
                      <span className="gb-mv-name">{m.name}</span>
                      <span className="gb-mv-pp">{m.left != null ? `${m.left}/${m.uses}` : '∞'}</span>
                    </button>
                  );
                })}
              </div>

              <div className="gb-move-info">
                <div className="gb-mi-row">
                  <span className="gb-mi-label">USES</span>
                  <span className="gb-mi-val">
                    {activeMove?.left != null ? `${activeMove.left} / ${activeMove.uses}` : '∞'}
                  </span>
                </div>
                <div className="gb-mi-row">
                  <span className="gb-mi-label">TYPE</span>
                  <span className="gb-mi-type" style={{ background: typeColor(activeMove?.type) }}>
                    {TYPE_LABEL[activeMove?.type] || 'NORMAL'}
                  </span>
                </div>
                <div className="gb-mi-row">
                  <span className="gb-mi-label">PWR</span>
                  <span className="gb-mi-val">{activeMove?.power || '—'}</span>
                </div>
                <button
                  type="button"
                  className="gb-back-btn"
                  data-test="gb-back-btn"
                  onClick={() => { playCursor(); setMenu('root'); }}
                >
                  ◀ BACK
                </button>
              </div>
            </div>
          ) : (
            /* CLASSIC TWO-LINE DIALOG BOX + 2x2 COMMAND MENU */
            <div className="gb-main-console">
              <div
                className="gb-dialog"
                role="button"
                tabIndex={0}
                onClick={handleDialogTap}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleDialogTap(); }}
                data-test="gb-dialog"
              >
                <p className="gb-dialog-text">
                  {shownText}
                  {!typing && <span className="gb-arrow" aria-hidden="true">▼</span>}
                </p>
                {showResultMenu && (
                  <p className="gb-dialog-sub">
                    “{outcome === 'win' ? trainer.defeatLine : trainer.victoryLine}”
                    {outcome === 'win' && supplyLine ? ` · ${supplyLine}` : ''}
                  </p>
                )}
              </div>

              {phase === 'ambush' && (
                <div className="gb-action-box">
                  <button
                    type="button"
                    className="gb-big-btn"
                    data-test="td-begin-btn"
                    onClick={() => { playCursor(); send({ act: 'trainerBegin' }); }}
                  >
                    ▶ BATTLE!
                  </button>
                </div>
              )}

              {phase === 'active' && (
                <div className="gb-cmd-grid" data-test="gb-cmd-menu">
                  <button
                    type="button"
                    className="gb-cmd-btn gb-cmd-fight"
                    data-test="gb-cmd-fight"
                    disabled={locked}
                    onClick={() => { playCursor(); setHoveredMove(moves[0] || null); setMenu('fight'); }}
                  >
                    FIGHT
                  </button>
                  <button
                    type="button"
                    className={`gb-cmd-btn gb-cmd-grit${surge ? ' is-armed' : ''}`}
                    data-test="gb-cmd-grit"
                    disabled={locked}
                    onClick={() => {
                      if (!canSurge) {
                        playDenied();
                        sayText(`Grit is ${player.grit}/${player.gritMax}. Charge to ${player.gritMax} to unleash Grit Surge!`);
                        return;
                      }
                      playCursor();
                      const next = !surge;
                      setSurge(next);
                      sayText(next ? `Grit Surge armed! Pick an attack in FIGHT!` : `Grit Surge disarmed.`);
                    }}
                  >
                    {surge ? 'SURGE ON' : `GRIT ${player.grit}/${player.gritMax}`}
                  </button>
                  <button
                    type="button"
                    className="gb-cmd-btn gb-cmd-partner"
                    data-test="gb-cmd-partner"
                    disabled={locked}
                    onClick={() => {
                      playCursor();
                      sayText(`${player.name} (Lv${player.level} ${TYPE_LABEL[player.type] || player.type}) · ATK ${player.atk} / DEF ${player.def}. Only 1 partner in Shaft 13!`);
                    }}
                  >
                    PARTNER
                  </button>
                  <button
                    type="button"
                    className="gb-cmd-btn gb-cmd-run"
                    data-test="gb-cmd-run"
                    disabled={locked}
                    onClick={() => {
                      playDenied();
                      sayText('No running from a Shaft 13 trainer challenge!');
                    }}
                  >
                    RUN
                  </button>
                </div>
              )}

              {showResultMenu && (
                <div className="gb-action-box">
                  <div className={`gb-outcome-badge ${outcome === 'win' ? 'is-win' : 'is-loss'}`}>
                    {outcome === 'win' ? 'VICTORY!' : 'DEFEATED'}
                  </div>
                  <button
                    type="button"
                    className="gb-big-btn"
                    data-test="td-done-btn"
                    onClick={() => { playCursor(); send({ act: 'trainerDone' }); }}
                  >
                    {preview ? 'FINISH' : outcome === 'win' ? 'CONTINUE' : 'TO CAMP'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
