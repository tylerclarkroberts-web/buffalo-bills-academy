// A bug's trading card: what it is, what it does, what beats it. Everything on it is visible — stats, stat total,
// typed 4-move species kit (with Lv 4 off-type coverage), one Species Trait, and type chart.
import React, { useEffect, useRef } from 'react';
import { collectionRarity } from '../../../server/valley/catalog.js';
import { BY_ID, ROSTER, EVOLVE_FROM, MECH_FROM, STAGE_CAPS } from '../../../server/engine/creatures.js';
import { movesFor, traitFor, combatStats, evoPerkFor, effectiveStats, archetypeOf, statTotal } from '../../../server/engine/bug-combat.js';
import EvoBadge from './evoBadge.js';
import { TYPES, MOVE_TYPES, RARITY, LIVE_TYPES, typeOf, weakTo, isValleySpecies } from '../../../server/engine/bug-types.js';
import { drawBug } from './sprite.js';
import { varietyLabels } from '../../../server/engine/variety.js';
import { toolFor } from '../../../server/engine/tools.js';
import { evolutionName } from '../../../server/engine/bug-nicknames.js';
import { varietyFor } from '../../../server/engine/variety.js';
import './bugcard.css';

const GLYPH = { // 16 x 16, one filled path each
  flier: 'M1 12Q7 1 15 3 11 7 14 11 8 9 1 12Z', brawler: 'M4 14Q0 7 6 1 5 7 8 9 11 7 10 1 16 7 12 14Z',
  shell: 'M8 1 14 4V8Q14 13 8 15 2 13 2 8V4Z', toxic: 'M8 1Q13 8 13 10.5A5 5 0 0 1 3 10.5Q3 8 8 1Z',
  ambush: 'M1 8Q8 1 15 8 8 15 1 8ZM8 5.5A2.5 2.5 0 1 0 8 10.5 2.5 2.5 0 1 0 8 5.5Z', dazzle: 'M8 0 10 6 16 8 10 10 8 16 6 10 0 8 6 6Z',
  fire: 'M8 1Q13 6 11 9 14 9 12 13A5 5 0 0 1 4 12Q3 8 6 7 6 4 8 1Z', sonic: 'M1 6h2v4H1zM5 3h2v10H5zM9 5h2v6H9zM13 7h2v2h-2z',
  water: 'M1 5q3.5-4 7 0t7 0v3q-3.5-4-7 0t-7 0zM1 10q3.5-4 7 0t7 0v3q-3.5-4-7 0t-7 0z',
  stone: 'M2 13 4 4 10 2 14 7 12 13Z',
  amber: 'M8 1 13 6 11 14 5 14 3 6Z',
  abyss: 'M8 2C4 2 2 5 2 8c0 2 1.5 3.5 3.5 3.5S8 10 8 10s.5 1.5 2.5 1.5S14 10 14 8c0-3-2-6-6-6ZM5 12l-2 3m5-3v3m3-3 2 3',
  normal: 'M8 2A6 6 0 1 0 8 14A6 6 0 1 0 8 2ZM8 5.2A2.8 2.8 0 1 1 8 10.8A2.8 2.8 0 1 1 8 5.2Z',
};
export const STAGES = ['', 'Stage II', 'Stage III'];
const FROM = [1, EVOLVE_FROM, MECH_FROM];
const DOES = { strike: '', guard: 'and guards', venom: 'and poisons', pierce: 'pierces DEF', heal: 'heals', weaken: 'and weakens', flourish: 'shows off',
  drain: 'drinks half back', bounce: 'sends hit back', spines: 'raises spines', egg: 'lays an egg', jam: 'jams a move',
  tackle: '100% even', quick: '+1 first', cleave: '20% crit', headbutt: '25% flinch', swift: 'never misses', takedown: '25% recoil' };

/** The types some species has that `type` beats, and the ones that beat it. */
export const matchups = (type) => ({ beats: (TYPES[type]?.beats || []).filter((t) => LIVE_TYPES.includes(t)), weak: weakTo(type).filter((t) => LIVE_TYPES.includes(t)) });

export function TypeChip({ type, small = false }) {
  const t = MOVE_TYPES[type]; if (!t) return null;
  return <span className={`bc-type${small ? ' small' : ''}`} style={{ '--tc': t.color }}><svg viewBox="0 0 16 16" aria-hidden="true"><path d={GLYPH[type]} fillRule="evenodd" fill="currentColor" /></svg>{t.name}</span>;
}

function Art({ bug, style, level }) {
  const ref = useRef(null);
  const steezeSrc = bug.id === 'steeze' ? ((style?.evo || 0) >= 1 ? '/api/steeze-evo.png' : '/api/steeze.png') : null;
  const [photo, setPhoto] = React.useState(steezeSrc);
  useEffect(() => { setPhoto(steezeSrc); }, [steezeSrc]);
  useEffect(() => {
    const c = ref.current; if (!c || photo) return;
    c.width = 448; c.height = 252;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    drawBug(x, bug, { w: c.width, h: c.height, still: true, fill: 1, style, level });
  }, [bug.id, level, JSON.stringify(style || null), photo]);
  if (bug.id === 'steeze' && photo) {
    return (
      <div className="steeze-art-wrap" aria-hidden="true">
        <img className="steeze-art" src={photo} alt="" onError={() => setPhoto(null)} />
      </div>
    );
  }
  return <canvas ref={ref} className="bc-art" aria-hidden="true" />;
}

export function VarietyNote({ variety, short = false, bare = false }) {
  const v = varietyLabels(variety); if (!v) return null;
  if (bare) { if (!v.ail.length) return null; v.base = { id: 'legs' }; }
  if (short) return <span className="bs-quirk" data-test="barn-quirk" title={v.ail.map((a) => `${a.name}: ${a.line}`).join('\n')}>{v.ail.map((a) => a.name).join(' · ')}{v.base.id !== 'legs' ? ` · ${v.base.name}` : ''}</span>;
  return <p className="bc-trait bc-quirk" data-test="bug-quirk">{v.ail.map((a) => <span key={a.id}><b>{a.name}.</b> {a.line} </span>)}{v.base.id !== 'legs' && <span className="bc-base">Gets about on {v.base.name.toLowerCase()}.</span>}</p>;
}

export default function BugCard({ species, bug = null, evo = 0 }) {
  const b = BY_ID[species]; if (!b) return null;
  const stage = bug ? (bug.evo ?? bug.style?.evo ?? 0) : evo;
  const rarityNum = collectionRarity(species), relic = isValleySpecies(species);
  const type = typeOf(species), rarity = RARITY[rarityNum], level = bug?.level ?? 10, { beats, weak } = matchups(type);
  const moves = movesFor(species, Math.max(10, bug?.level ?? FROM[stage] ?? 10), bug?.legacyAbilities || 0, stage), trait = traitFor(species, bug?.level ?? FROM[stage] ?? 1), no = ROSTER.indexOf(b) + 1;
  const evoPerk = evoPerkFor({ evo: stage, donorSpecies: bug?.donorSpecies || null, species });
  const record = bug?.record ? `${bug.record.w}–${bug.record.l}` : null;
  const stageTwo = bug ? bug.style?.evo === 1 : evo === 1;
  const bare = stageTwo && !(bug?.style?.botched) && species !== 'steeze';
  const shiny = Boolean(bug?.shiny || bug?.style?.shiny);
  const stats = effectiveStats(species, stage), total = statTotal(stats), arch = archetypeOf(species, stage);
  const artStyle = bug ? (shiny && !bug.style?.shiny ? { ...bug.style, shiny: true } : bug.style) : evo === 1 ? { evo, variety: varietyFor(species, species) } : evo ? { evo } : null;
  const maxHp = bug?.maxHp || combatStats(bug?.level ?? FROM[stage], species, stage).maxHp;
  const hpText = bug?.hp != null && bug.hp < maxHp ? `${bug.hp}/${maxHp}` : maxHp;
  const name = species === 'steeze' && stage >= 1 ? 'CLUBHOUSE STEEZE' : evolutionName(bug?.name || b.name, bug);
  const common = b.name !== name && b.name !== b.sci ? b.name : null;
  const size = b.size?.replace(/\.$/, '');
  const progress = bug ? `Lv ${level}${record ? ` · ${record}` : ''}` : evo ? `Lv ${FROM[evo]}–${STAGE_CAPS[evo]}` : null;
  const details = [size, progress].filter(Boolean).join(' · ');
  return (
    <article className={`bugcard r${rarityNum}${relic ? ' relic' : ''}${shiny ? ' shiny' : ''}`} style={{ '--tc': TYPES[type]?.color || '#c8b888' }} data-test="bug-card" aria-label={`${name}${common ? `, ${common}` : ''}${!bug && evo ? `, ${STAGES[evo]}` : ''}${shiny ? ', shiny' : ''}, ${TYPES[type]?.name} type`}>
      <header>
        <h3>{name}</h3>
        <b className="bc-hp num" data-test="card-hp">{hpText}<i>HP</i></b>
        <TypeChip type={type} />
        {common && <p className="bc-common">{common}</p>}
        <small>{b.order} · <span className="bc-sci"><i>{b.sci}</i>{b.genus && ' (genus)'}</span></small>
        <EvoBadge evo={bug ? (bug.evo || bug.style?.evo || 0) : evo} botched={bug?.botched || bug?.style?.botched || null} small />
      </header>
      <div className="bc-window"><Art bug={b} style={artStyle} level={level} /><i className="bc-foil" aria-hidden="true" /></div>
      {details && <p className="bc-strip">{details}</p>}
      <div className="bc-stats num" data-test="card-stats">
        <span><i>HP</i><b>{stats.hp}</b></span><span><i>ATK</i><b>{stats.atk}</b></span><span><i>DEF</i><b>{stats.def}</b></span><span><i>SPD</i><b>{stats.spd}</b></span><span className="bc-tot"><i>TOT</i><b>{total}</b></span>
        <em className="bc-arch">{arch}{b.lateBloomer && stage === 0 ? ' · Late Bloomer' : ''}</em>
      </div>
      <ul className="bc-moves">
        {moves.map((m) => (
          <li key={m.id} className={bug && level < m.level ? 'locked' : ''}>
            <span className="bc-lv num" title={`Learned at level ${m.level}`}>{m.level}</span>
            <b>{m.name}</b>
            <TypeChip type={m.moveType} small />
            <small>{DOES[m.effect]}</small>
            <span className="bc-pow num">{m.effect === 'heal' ? `+${Math.round(m.heal * combatStats(bug?.level ?? FROM[stage] ?? 1).damageMultiplier)}` : m.effect === 'bounce' ? '↩' : m.power}</span>
          </li>
        ))}
      </ul>
      {trait && <p className="bc-trait"><b>{trait.name}.</b> {trait.description}</p>}
      {stageTwo && !bare && toolFor(species) && <p className="bc-trait bc-tool" data-test="bug-tool" title={toolFor(species).line}><b>Tool: {toolFor(species).name}.</b> {toolFor(species).line}</p>}
      {stageTwo && bug?.style?.variety && <VarietyNote variety={bug.style.variety} bare={bare} />}
      {evoPerk && <p className="bc-trait bc-meta"><b>{evoPerk.name}.</b> {evoPerk.description}</p>}
      <dl className="bc-match">
        <div><dt>weak to</dt><dd>{weak.map((t) => <TypeChip key={t} type={t} small />)}</dd></div>
        <div><dt>beats</dt><dd>{beats.map((t) => <TypeChip key={t} type={t} small />)}</dd></div>
      </dl>
      <p className="bc-fact">{b.facts[(no * 7) % b.facts.length]}</p>
      <footer>
        <span>
          {relic && <span className="bc-relic" data-test="card-relic">Relic</span>}
          {rarity.mark} {rarity.name}
          {shiny && <span className="bc-shiny" data-test="card-shiny">✦ Shiny</span>}
        </span>
        <span className="num">{String(no).padStart(2, '0')}/{ROSTER.length}</span>
      </footer>
    </article>
  );
}
