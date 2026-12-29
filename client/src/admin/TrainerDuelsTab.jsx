// Back office → Trainer Duels: play or watch a full Shaft 13 card duel before flipping TRAINER_DUELS_LIVE.
// Runs purely in the browser against server/engine/bout.js — no chips move, no saves are touched.
import React, { useMemo, useState } from 'react';
import { TRAINERS, DUEL_TRICK_CARDS, TRAINER_DUELS_LIVE, REGION_NAMES } from '../../../server/valley/trainerRoster.js';
import { startBout, stepBout, moveStates, GRIT_MAX } from '../../../server/engine/bout.js';
import { battleFor } from '../../../server/engine/bug-combat.js';
import { typeOf } from '../../../server/engine/bug-types.js';
import { LEVEL_CAP, givenName } from '../../../server/engine/creatures.js';
import TrainerDuel from '../valley/duel/TrainerDuel.jsx';
import { useLoad, Panel } from './AdminPage.jsx';

const SAMPLE_PARTNERS = [
  { species: 'arthropleura', name: 'Localis', level: 22, evo: 1 },
  { species: 'anomalocaris', name: 'Riptide', level: 26, evo: 2, shiny: true },
  { species: 'pulmonoscorpius', name: 'Stingray', level: 18, evo: 1 },
  { species: 'meganeura', name: 'Dartwing', level: 20, evo: 1 },
];

const TRICK_ID_SET = new Set(DUEL_TRICK_CARDS.map((c) => c.id));

function attachTricks(S) {
  for (const card of DUEL_TRICK_CARDS) {
    if (!S.side[0].moves.some((m) => m.id === card.id)) {
      S.side[0].moves.push({ ...card });
    }
  }
  return S;
}

function pickTrainerChoice(S) {
  const s = S.side[1];
  if (s.grit >= GRIT_MAX) {
    const st = moveStates(S, 1);
    const moves = s.moves.filter((m) => m.unlocked && !st[m.id]?.blocked && !m.still);
    if (moves.length) {
      moves.sort((a, b) => (b.power || 0) - (a.power || 0));
      return 'surge:' + moves[0].id;
    }
  }
  return undefined;
}

function buildPreviewBattle(trainer, partner, seed) {
  const playerFighter = {
    species: partner.species,
    name: partner.name || givenName(partner.species),
    level: partner.level,
    evo: partner.evo || 1,
    shiny: !!partner.shiny,
    health: 100,
    mood: 100,
    gear: 0.06,
    defense: 0.06,
    battle: battleFor(partner.species, partner.level, 0, null, partner.evo || 1),
  };
  const level = Math.min(LEVEL_CAP, Math.max(trainer.baseLevel, partner.level + (trainer.levelBoost || 2)));
  const party = trainer.squad.map((entry, idx) => {
    const lv = Math.min(LEVEL_CAP, Math.max(10, level - idx));
    const evo = entry.evo || 0;
    return {
      id: `${trainer.id}:${idx}`,
      species: entry.species,
      name: entry.name || givenName(entry.species),
      level: lv,
      health: 100,
      mood: 100,
      gear: entry.gear ?? 0.06,
      defense: entry.defense ?? 0.06,
      ...(entry.shiny ? { shiny: true } : {}),
      ...(evo ? { evo } : {}),
      battle: battleFor(entry.species, lv, 0, { stance: trainer.stance || 'aggressive' }, evo),
    };
  });
  const trainerFighter = { ...party[0], party };
  return {
    id: `preview-${trainer.id}-${seed}`,
    trainerId: trainer.id,
    trainer,
    phase: 'ambush',
    seed,
    playerFighter,
    trainerFighter,
    choices: [],
    outcome: null,
    rewards: null,
  };
}

function buildPreviewView(b) {
  const def = b.trainer;
  const S = attachTricks(startBout(b.playerFighter, b.trainerFighter, b.seed));
  for (const c0 of b.choices) {
    if (S.over) break;
    stepBout(S, c0, pickTrainerChoice(S));
  }
  const pSide = S.side[0];
  const eSide = S.side[1];
  const mapLog = (r) => ({
    round: r.round,
    by: r.by,
    move: r.ability || r.moveId || '',
    moveId: r.moveId || '',
    moveType: r.moveType || null,
    effect: r.effect || null,
    damage: r.dmg || 0,
    heal: r.healed || 0,
    back: r.back || 0,
    hit: r.hit !== false,
    critical: !!r.critical,
    parried: !!r.parried,
    shattered: !!r.shattered,
    surged: !!r.surged,
    swapTo: r.swapTo ?? null,
    hp: Array.isArray(r.hp) ? [...r.hp] : null,
    text: r.line || '',
  });
  const cardStatsOf = (side) => {
    const scale = side.stats?.statScale || 1;
    return {
      atk: Math.round((side.st?.atk || 5) * scale * 100),
      def: Math.round((side.st?.def || 5) * scale * 100),
      spd: Math.round((side.st?.spd || 5) * scale * 100),
    };
  };
  const st0 = b.phase === 'active' ? moveStates(S, 0) : null;
  const fmt = (m) => ({
    id: m.id,
    name: m.name,
    kind: m.kind || (m.still ? 'skill' : 'attack'),
    type: m.moveType || m.type || typeOf(pSide.c.species),
    power: m.power || 0,
    effect: m.effect || null,
    still: !!m.still,
    uses: m.uses || null,
    left: st0?.[m.id]?.left ?? null,
    blocked: st0?.[m.id]?.blocked || null,
    summary: m.description || m.summary || '',
  });
  return {
    id: b.id,
    trainerId: def.id,
    duelMode: true,
    phase: b.phase,
    round: S.round,
    outcome: b.outcome,
    rewards: b.rewards,
    trainer: {
      id: def.id,
      name: def.name,
      title: def.title,
      region: REGION_NAMES[def.region] || 'Shaft 13',
      challenge: def.challenge,
      defeatLine: def.defeatLine,
      victoryLine: def.victoryLine,
      purse: def.purse,
      xp: def.xp,
      colors: def.colors,
      outfit: def.outfit,
      face: def.face,
    },
    player: {
      species: pSide.c.species,
      name: pSide.c.name,
      type: typeOf(pSide.c.species),
      level: pSide.c.level,
      hp: Math.max(0, S.hp[0]),
      maxHp: S.maxHp[0],
      grit: pSide.grit || 0,
      gritMax: GRIT_MAX,
      evo: pSide.c.evo || 0,
      shiny: !!pSide.c.shiny,
      ...cardStatsOf(pSide),
      status: { guard: pSide.guard > 0, parry: pSide.parry > 0, venom: !!pSide.venom, weaken: pSide.weaken < 1 },
    },
    enemy: {
      species: eSide.c.species,
      name: eSide.c.name,
      type: typeOf(eSide.c.species),
      level: eSide.c.level,
      hp: Math.max(0, S.hp[1]),
      maxHp: S.maxHp[1],
      grit: eSide.grit || 0,
      gritMax: GRIT_MAX,
      evo: eSide.c.evo || 0,
      shiny: !!eSide.c.shiny,
      ...cardStatsOf(eSide),
      status: { guard: eSide.guard > 0, parry: eSide.parry > 0, venom: !!eSide.venom, weaken: eSide.weaken < 1 },
      squad: (S.party?.[1] || []).map((slot, idx) => ({
        slot: idx,
        species: slot.fighter.species,
        name: slot.fighter.name,
        level: slot.fighter.level,
        hp: idx === S.active[1] ? S.hp[1] : slot.hp,
        maxHp: slot.maxHp,
        active: idx === S.active[1],
        fainted: (idx === S.active[1] ? S.hp[1] : slot.hp) <= 0,
      })),
    },
    moves: b.phase === 'active' ? pSide.moves.filter((m) => m.unlocked && !TRICK_ID_SET.has(m.id)).map(fmt) : [],
    tricks: b.phase === 'active' ? pSide.moves.filter((m) => m.unlocked && TRICK_ID_SET.has(m.id)).map(fmt) : [],
    logs: S.rounds.slice(-4).map(mapLog),
    lastRoundEvents: S.round > 0 ? S.rounds.filter((r) => r.round === S.round).map(mapLog) : [],
  };
}

export default function TrainerDuelsTab({ players = [] }) {
  const { data } = useLoad('/admin/big-hands/cast');
  const [castId, setCastId] = useState(null);
  const [partnerIdx, setPartnerIdx] = useState(0);
  const [active, setActive] = useState(null);

  const cast = useMemo(() => {
    if (!data?.players) return [];
    const seen = Object.fromEntries(players.map((p) => [p.id, p.lastSeen || 0]));
    const photo = (p) => (p.avatar?.kind === 'photo' ? 1 : 0);
    return [...data.players].sort((a, b) => photo(b) - photo(a) || (seen[b.id] || 0) - (seen[a.id] || 0));
  }, [data, players]);

  const byId = useMemo(() => Object.fromEntries(cast.map((p) => [p.id, p])), [cast]);
  const chosenPlayer = byId[castId] || byId[data?.me] || cast[0] || { id: 'preview-miner', name: 'Tyler' };
  const partner = SAMPLE_PARTNERS[partnerIdx] || SAMPLE_PARTNERS[0];

  const launch = (trainer) => {
    setActive(buildPreviewBattle(trainer, partner, `prev-${Date.now()}`));
  };

  const handleSend = (msg) => {
    setActive((prev) => {
      if (!prev) return null;
      if (msg.act === 'trainerBegin' && prev.phase === 'ambush') {
        return { ...prev, phase: 'active' };
      }
      if (msg.act === 'trainerDone' || msg.act === 'trainerRelease') {
        return null;
      }
      if (msg.act === 'trainerMove' && prev.phase === 'active') {
        const S = attachTricks(startBout(prev.playerFighter, prev.trainerFighter, prev.seed));
        for (const c0 of prev.choices) {
          if (S.over) break;
          stepBout(S, c0, pickTrainerChoice(S));
        }
        if (S.over) return prev;
        const raw = msg.moveId;
        const wantSurge = typeof raw === 'string' && raw.startsWith('surge:');
        const id = wantSurge ? raw.slice(6) : raw;
        const st = moveStates(S, 0);
        const picked = S.side[0].moves.find((m) => m.id === id && m.unlocked && !st[m.id]?.blocked);
        if (!picked) return prev;
        const choice0 = wantSurge && S.side[0].grit >= GRIT_MAX && !picked.still ? 'surge:' + picked.id : picked.id;
        stepBout(S, choice0, pickTrainerChoice(S));
        const nextChoices = [...prev.choices, choice0];
        if (S.over) {
          const won = S.winner === 0;
          return {
            ...prev,
            choices: nextChoices,
            phase: 'resolved',
            outcome: won ? 'win' : 'loss',
            rewards: won
              ? { purse: prev.trainer.purse, xp: prev.trainer.xp, jar: prev.trainer.jar, jars: prev.trainer.jarCount || 0, supplies: prev.trainer.supplies }
              : null,
          };
        }
        return { ...prev, choices: nextChoices };
      }
      return prev;
    });
  };

  const view = useMemo(() => (active ? buildPreviewView(active) : null), [active]);

  return (
    <div className="bo-tab" data-test="bo-duels">
      <Panel
        title="Shaft 13 Trainer Duels · Preview"
        right={
          <small className="muted">
            Live gate: <b>TRAINER_DUELS_LIVE = {String(TRAINER_DUELS_LIVE)}</b> (preview only, no chips move)
          </small>
        }
      >
        <div className="bo-cast">
          <label>
            Challenger
            <select className="bo-input" data-test="bo-duel-player" value={chosenPlayer.id} onChange={(e) => setCastId(e.target.value)}>
              {cast.length ? cast.map((p) => <option key={p.id} value={p.id}>{p.name}</option>) : <option value="preview-miner">Tyler</option>}
            </select>
          </label>
          <label>
            Partner Bug
            <select className="bo-input" data-test="bo-duel-partner" value={partnerIdx} onChange={(e) => setPartnerIdx(Number(e.target.value))}>
              {SAMPLE_PARTNERS.map((p, i) => (
                <option key={p.name} value={i}>{p.name} ({p.species} · Lv {p.level})</option>
              ))}
            </select>
          </label>
        </div>
      </Panel>

      <Panel title="Pick any of the 8 Shaft 13 Trainers to duel">
        <div className="bo-scenes">
          {TRAINERS.map((tr) => (
            <button
              key={tr.id}
              type="button"
              className="bo-btn bo-scene"
              data-test="bo-duel-play"
              data-trainer={tr.id}
              onClick={() => launch(tr)}
            >
              <b>{tr.name}</b>
              <span>
                {tr.title} · {tr.squad.length}-bug · ${tr.purse.toLocaleString('en-US')}
                <em>▶ Duel</em>
              </span>
            </button>
          ))}
        </div>
      </Panel>

      {view && (
        <TrainerDuel
          battle={view}
          me={{ id: chosenPlayer.id, name: chosenPlayer.name }}
          playerAvatar={chosenPlayer.avatar || null}
          send={handleSend}
          preview
          onExitPreview={() => setActive(null)}
        />
      )}
    </div>
  );
}
