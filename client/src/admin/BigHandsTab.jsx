// Back office → Big Hands: watch every big-pot cutscene with real faces before a table ever sees it.
// Nothing here is a hand: no chips move, nothing is written, and no show is marked watched.
import React, { useState } from 'react';
import { BIG_POT_DOLLARS, MEGA_POT_DOLLARS, MIN_BIG_BLIND, SCENES, FOLD_SCENES, POWER_SCENE, POWER_POT_DOLLARS, SPLIT2_SCENES, SPLIT3_SCENES, SPLIT_POT_PARODIES_LIVE } from '../../../server/bigHand.js';
import { FOLD_REGRET_CUTSCENE_POT, FOLD_REGRET_LIVE, FOLD_REGRET_SCENE } from '../../../server/foldRegret.js';
import { avatarSrc } from '../avatar/Bust.jsx';
import { useModes } from '../modes/Modes.jsx';
import { reducedMotion } from '../themes/store.js';
import { BigHandShow } from '../table/bighand/BigHandShow.jsx';
import { level, unlock } from '../table/bighand/sfx.js';
import { useLoad, Panel } from './AdminPage.jsx';

const MAX_LOSERS = 5;
const BB = 20;
const money = (n) => '$' + n.toLocaleString('en-US');
const TIERS = [
  { tier: 'top30', label: `First tier: ${money(BIG_POT_DOLLARS)}+ contested pot (6 scenes, ~7.5s)`, pot: 1500 },
  { tier: 'top5', label: `Top tier: ${money(MEGA_POT_DOLLARS)}+ contested pot (4 scenes, ~13.5–14.5s)`, pot: 6000 },
];

export default function BigHandsTab({ players }) {
  const { data, error } = useLoad('/admin/big-hands/cast');
  const { safe } = useModes();
  const [family, setFamily] = useState(safe);
  const [winnerId, setWinnerId] = useState(null);
  const [loserIds, setLoserIds] = useState(null);
  const [playing, setPlaying] = useState(null); // { scene, big }

  if (error) return <p className="neg bo-empty">{error.message}</p>;
  if (!data) return <p className="muted bo-empty">Rounding up the cast…</p>;

  // Photo faces first, then whoever was around most recently.
  const seen = Object.fromEntries(players.map((p) => [p.id, p.lastSeen || 0]));
  const photo = (p) => p.avatar?.kind === 'photo';
  const cast = [...data.players].sort((a, b) => photo(b) - photo(a) || (seen[b.id] || 0) - (seen[a.id] || 0));
  const byId = Object.fromEntries(cast.map((p) => [p.id, p]));
  const mine = byId[data.me];
  const winner = byId[winnerId] || (mine && photo(mine) ? mine : cast[0]);
  const losers = (loserIds || cast.filter((p) => p.id !== winner?.id).slice(0, 3).map((p) => p.id)).filter((id) => byId[id] && id !== winner?.id);
  const toggle = (id) => setLoserIds(losers.includes(id) ? losers.filter((x) => x !== id) : [...losers, id]);

  const play = (scene, tier, pot, ways = 1) => {
    unlock(); // inside the tap, so the browser lets the sound start
    const who = (id, amount) => (amount != null ? { playerId: id, name: byId[id].name, amount } : { playerId: id, name: byId[id].name });
    const winIds = [winner?.id, ...cast.map((p) => p.id).filter((id) => id !== winner?.id)].filter(Boolean).slice(0, ways);
    const share = Math.round(pot / Math.max(1, winIds.length));
    const winList = winIds.length ? winIds.map((id) => who(id, share)) : [{ playerId: 'preview', name: 'You', amount: pot }];
    const winSet = new Set(winIds);
    const loseList = losers.filter((id) => !winSet.has(id)).map((id) => who(id));
    setPlaying({ scene, big: { tier, number: 0, endedAt: 0, bb: BB, pot, winners: winList, losers: loseList, endedBy: 'showdown' } });
  };

  return (
    <div className="bo-tab" data-test="bo-bighands">
      <Panel title="Cast" right={<small className="muted">Preview only: no chips move</small>}>
        <div className="bo-cast">
          <label>Winner
            <select className="bo-input" data-test="bo-bighand-winner" value={winner?.id || ''} onChange={(e) => setWinnerId(e.target.value)}>
              {cast.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label><input type="checkbox" data-test="bo-bighand-family" checked={family} onChange={(e) => setFamily(e.target.checked)} /> Family Mode</label>
          <small className="muted">Losers: {losers.length} of {MAX_LOSERS}</small>
        </div>
        <div className="bo-faces" role="group" aria-label="Losers">
          {cast.filter((p) => p.id !== winner?.id).sort((a, b) => losers.includes(b.id) - losers.includes(a.id)).map((p) => (
            <button key={p.id} type="button" className="bo-face" data-test="bo-bighand-loser" aria-pressed={losers.includes(p.id)} disabled={!losers.includes(p.id) && losers.length >= MAX_LOSERS} onClick={() => toggle(p.id)}>
              {photo(p) ? <img src={avatarSrc(p.id, p.avatar)} alt="" loading="lazy" /> : <i />}{p.name}
            </button>
          ))}
        </div>
      </Panel>
      {level() === 0 && <p className="bo-note muted small">Sound is off because your table music is off or muted.</p>}
      {reducedMotion() && <p className="bo-note muted small">Reduce Motion is on, so this device shows one still frame per scene.</p>}
      <p className="bo-note muted small" data-test="bo-bighand-stakes">Live tables play these only at ${MIN_BIG_BLIND / 2}/${MIN_BIG_BLIND} and above (${MIN_BIG_BLIND}+ big blind), on a contested pot of {money(BIG_POT_DOLLARS)}+ (first tier, 6 scenes) or {money(MEGA_POT_DOLLARS)}+ (top tier, 4 scenes). Previews here work at any stakes.</p>
      {TIERS.map(({ tier, label, pot }) => (
        <Panel key={tier} title={label}>
          <div className="bo-scenes">
            {SCENES[tier].map((scene) => (
              <button key={scene.id} type="button" className="bo-btn bo-scene" data-test="bo-bighand-play" data-scene={scene.id} onClick={() => play(scene, tier, pot)}>
                <b>{scene.title}</b><span>{scene.ms / 1000}s<em>▶ Play</em></span>
              </button>
            ))}
          </div>
        </Panel>
      ))}
      <Panel title={`Big-pot fold wins: ${money(BIG_POT_DOLLARS)}+ contested pot (${FOLD_SCENES.length} scenes, rotating)`}>
        <div className="bo-scenes">
          {FOLD_SCENES.map((scene) => (
            <button key={scene.id} type="button" className="bo-btn bo-scene" data-test="bo-bighand-play" data-scene={scene.id} onClick={() => play(scene, 'top30', 2400)}>
              <b>{scene.title}</b><span>{scene.ms / 1000}s<em>▶ Play</em></span>
            </button>
          ))}
          <button type="button" className="bo-btn bo-scene" data-test="bo-bighand-play" data-scene={POWER_SCENE.id} onClick={() => play(POWER_SCENE, 'top5', 12400)}>
            <b>{POWER_SCENE.title}</b><span>{POWER_SCENE.ms / 1000}s · over {money(POWER_POT_DOLLARS)}<em>▶ Play</em></span>
          </button>
        </div>
      </Panel>
      <Panel title={`Split-pot parodies: 2-way & 3-way (contested pot over ${money(BIG_POT_DOLLARS)}, any stakes · ${SPLIT_POT_PARODIES_LIVE ? 'live' : 'preview-only'})`}>
        <div className="bo-scenes">
          {SPLIT2_SCENES.map((scene) => (
            <button key={scene.id} type="button" className="bo-btn bo-scene" data-test="bo-bighand-play" data-scene={scene.id} onClick={() => play(scene, 'top30', 2400, 2)}>
              <b>{scene.title}</b><span>{scene.ms / 1000}s · 2-way<em>▶ Play</em></span>
            </button>
          ))}
          {SPLIT3_SCENES.map((scene) => (
            <button key={scene.id} type="button" className="bo-btn bo-scene" data-test="bo-bighand-play" data-scene={scene.id} onClick={() => play(scene, 'top30', 3600, 3)}>
              <b>{scene.title}</b><span>{scene.ms / 1000}s · 3-way<em>▶ Play</em></span>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={`Fold regret: folded the best hand at showdown (${money(FOLD_REGRET_CUTSCENE_POT)}+ pot, private to folder · ${FOLD_REGRET_LIVE ? 'live' : 'preview-only'})`}>
        <div className="bo-scenes">
          <button type="button" className="bo-btn bo-scene" data-test="bo-bighand-play" data-scene={FOLD_REGRET_SCENE.id} onClick={() => play(FOLD_REGRET_SCENE, 'top30', 1850)}>
            <b>{FOLD_REGRET_SCENE.title}</b><span>{FOLD_REGRET_SCENE.ms / 1000}s · private parody<em>▶ Play</em></span>
          </button>
        </div>
      </Panel>
      {playing && (
        <BigHandShow code="PREVIEW" big={playing.big} family={family} avatars={Object.fromEntries(cast.map((p) => [p.id, p.avatar]))}
          preview={{ scene: playing.scene, onExit: () => setPlaying(null) }} onDone={() => setPlaying(null)} />
      )}
    </div>
  );
}
