// Forced line-of-sight NPC Bug Trainer battle overlay for Shaft 13.
// Compact, no-scroll editorial layout; no Run / Flee / Escape option.
import React, { useEffect, useState } from 'react';
import { JAR_TIERS } from '../../../server/engine/jars.js';
import TrainerDuel from './duel/TrainerDuel.jsx';

const TYPE_LABEL = {
  stone: 'Stone', amber: 'Amber', abyss: 'Abyss', flier: 'Flier',
  brawler: 'Brawler', shell: 'Shell', ambush: 'Ambush', toxic: 'Toxic',
  dazzle: 'Dazzle', sonic: 'Sonic', water: 'Water', fire: 'Fire',
};

function hpPct(hp, maxHp) {
  if (!maxHp) return 0;
  return Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
}

function HpBar({ hp, maxHp, tone = 'player' }) {
  const pct = hpPct(hp, maxHp);
  const low = pct <= 25;
  return (
    <div className="tb-bar-wrap">
      <div className="tb-bar-track">
        <div
          className={`tb-bar-fill tb-bar-${tone}${low ? ' tb-bar-low' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="tb-hp-num">{hp}/{maxHp} HP</span>
    </div>
  );
}

function GritPips({ grit, max }) {
  return (
    <div className="tb-grit" title={`Grit ${grit}/${max}`}>
      <span className="tb-grit-label">GRIT</span>
      {Array.from({ length: max }).map((_, idx) => (
        <span key={idx} className={`tb-pip${idx < grit ? ' tb-pip-on' : ''}`} />
      ))}
    </div>
  );
}

export default function TrainerBattle({ battle, me = null, send, onRelease }) {
  const [surge, setSurge] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBusy(false);
    if (!battle || (battle.player?.grit ?? 0) < (battle.player?.gritMax ?? 3)) {
      setSurge(false);
    }
  }, [battle?.round, battle?.phase, battle?.id]);
  // A move the server never answers (dropped socket frame, rejected choice)
  // must not leave every move button disabled for good.
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setBusy(false), 2500);
    return () => clearTimeout(timer);
  }, [busy]);

  if (!battle) return null;

  const broken =
    !battle.trainer ||
    !['ambush', 'active', 'resolved'].includes(battle.phase) ||
    (battle.phase !== 'resolved' && (!battle.player || !battle.enemy));
  if (broken) {
    return (
      <div className="tb-backdrop" role="dialog" aria-modal="true" aria-label="Trainer battle interrupted">
        <div className="tb-card tb-phase-broken">
          <div className="tb-result">
            <div className="tb-kicker">TRAINER BATTLE INTERRUPTED</div>
            <p className="tb-loss-note">Something went wrong with this trainer. You can keep exploring.</p>
            <button type="button" className="tb-primary-btn" onClick={() => (onRelease ? onRelease() : send({ act: 'trainerRelease' }))}>
              Continue Expedition
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (battle.duelMode) {
    return <TrainerDuel battle={battle} me={me} send={send} onRelease={onRelease} />;
  }

  const { phase, trainer, player, enemy, moves = [], logs = [], outcome, rewards } = battle;
  const canSurge = (player?.grit ?? 0) >= (player?.gritMax ?? 3);

  function chooseMove(move) {
    if (busy || move.blocked) return;
    setBusy(true);
    const id = surge && canSurge && !move.still ? `surge:${move.id}` : move.id;
    send({ act: 'trainerMove', moveId: id });
  }

  return (
    <div className="tb-backdrop" role="dialog" aria-modal="true" aria-label={`Trainer battle with ${trainer.name}`}>
      <div className={`tb-card tb-phase-${phase}`}>
        {phase === 'ambush' && (
          <div className="tb-ambush">
            <div className="tb-alert-badge" aria-hidden="true">!</div>
            <div className="tb-kicker">EYES MET · NO ESCAPE</div>
            <h2 className="tb-name">{trainer.name}</h2>
            <div className="tb-sub">{trainer.title} · {trainer.region}</div>
            <blockquote className="tb-quote">“{trainer.challenge}”</blockquote>
            <div className="tb-preview">
              <span>{enemy.name}</span>
              <span className="tb-lv">Lv {enemy.level}</span>
              {enemy.squad?.length > 1 && <span className="tb-squad-tag">{enemy.squad.length}-Bug Squad</span>}
              <span className="tb-purse-tag">${trainer.purse.toLocaleString('en-US')} Purse</span>
            </div>
            <button
              type="button"
              className="tb-primary-btn"
              onClick={() => send({ act: 'trainerBegin' })}
            >
              Face Challenger
            </button>
          </div>
        )}

        {phase === 'active' && (
          <div className="tb-arena">
            <header className="tb-head">
              <div>
                <div className="tb-head-title">{trainer.name}</div>
                <div className="tb-head-sub">{trainer.title} · {trainer.region}</div>
              </div>
              <div className="tb-lock-pill">NO ESCAPE · R{battle.round + 1}</div>
            </header>

            <div className="tb-fighters">
              <div className="tb-fighter tb-enemy">
                <div className="tb-fighter-top">
                  <span className="tb-bug-name">{enemy.name}</span>
                  <span className="tb-meta">Lv {enemy.level} · {TYPE_LABEL[enemy.type] || enemy.type}</span>
                </div>
                <HpBar hp={enemy.hp} maxHp={enemy.maxHp} tone="enemy" />
                <div className="tb-fighter-foot">
                  <GritPips grit={enemy.grit} max={enemy.gritMax} />
                  {enemy.squad?.length > 1 && (
                    <div className="tb-squad-pips" aria-label="Trainer squad status">
                      {enemy.squad.map((m) => (
                        <span
                          key={m.slot}
                          className={`tb-squad-dot${m.fainted ? ' tb-dot-ko' : m.active ? ' tb-dot-now' : ''}`}
                          title={`${m.name} (Lv ${m.level})`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="tb-fighter tb-player">
                <div className="tb-fighter-top">
                  <span className="tb-bug-name">{player.name}</span>
                  <span className="tb-meta">Lv {player.level} · {TYPE_LABEL[player.type] || player.type}</span>
                </div>
                <HpBar hp={player.hp} maxHp={player.maxHp} tone="player" />
                <div className="tb-fighter-foot">
                  <GritPips grit={player.grit} max={player.gritMax} />
                  {canSurge && (
                    <button
                      type="button"
                      className={`tb-surge-btn${surge ? ' tb-surge-on' : ''}`}
                      onClick={() => setSurge((v) => !v)}
                    >
                      {surge ? 'SURGE ARMED' : 'ARM SURGE'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="tb-log" aria-live="polite">
              {logs.length ? (
                logs.slice(-3).map((entry, idx) => (
                  <div key={`${entry.round}-${idx}`} className={`tb-log-line tb-by-${entry.by}`}>
                    {entry.text}
                  </div>
                ))
              ) : (
                <div className="tb-log-line tb-log-intro">“{trainer.challenge}”</div>
              )}
            </div>

            <div className="tb-moves">
              {moves.map((m) => {
                const disabled = busy || !!m.blocked;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`tb-move-btn${disabled ? ' tb-move-off' : ''}${surge && canSurge && !m.still ? ' tb-move-surge' : ''}`}
                    disabled={disabled}
                    onClick={() => chooseMove(m)}
                  >
                    <div className="tb-move-top">
                      <span className="tb-move-name">{m.name}</span>
                      <span className="tb-move-type">{TYPE_LABEL[m.type] || m.type}</span>
                    </div>
                    <div className="tb-move-sub">
                      <span>{m.power ? `PWR ${m.power}` : (m.effect || 'Tactic')}</span>
                      <span>
                        {m.blocked
                          ? m.blocked
                          : m.left != null
                            ? `${m.left}/${m.uses} left`
                            : '∞'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {phase === 'resolved' && (
          <div className="tb-result">
            <div className={`tb-kicker ${outcome === 'win' ? 'tb-win' : 'tb-loss'}`}>
              {outcome === 'win' ? 'TRAINER DEFEATED' : 'DEFEATED'}
            </div>
            <h2 className="tb-name">{trainer.name}</h2>
            <blockquote className="tb-quote">
              “{outcome === 'win' ? trainer.defeatLine : trainer.victoryLine}”
            </blockquote>
            {outcome === 'win' && rewards && (
              <div className="tb-rewards">
                <div className="tb-reward-item">
                  <span className="tb-reward-label">Cash Purse</span>
                  <span className="tb-reward-val">+${rewards.purse.toLocaleString('en-US')}</span>
                </div>
                <div className="tb-reward-item">
                  <span className="tb-reward-label">Partner XP</span>
                  <span className="tb-reward-val">+{rewards.xp} XP</span>
                </div>
                <div className="tb-reward-item">
                  <span className="tb-reward-label">Field Supplies</span>
                  <span className="tb-reward-val">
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
              <p className="tb-loss-note">
                Your partner fainted and you were pulled back to Camp. Visit Nurse Hikari to heal before heading back out.
              </p>
            )}
            <button
              type="button"
              className="tb-primary-btn"
              onClick={() => send({ act: 'trainerDone' })}
            >
              {outcome === 'win' ? 'Continue Expedition' : 'Return to Camp'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
