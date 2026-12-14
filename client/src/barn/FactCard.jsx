// The species fact card: sprite, name, where it is found, what it eats, and about three strange facts,
// all on one sheet, the most striking fact first. Opens once after a catch, and from a bug's stall.
// STEEZE, Stage II barn names and botched rebuilds are labelled Academy lore, never as science.
import { sizeName } from '../../../server/valley/expedition.js';
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { factCard } from '../../../server/engine/bug-facts.js';
import { RARITY, rarityOf, typeOf, isExtinct } from '../../../server/engine/bug-types.js';
import { effectiveStats, archetypeOf } from '../../../server/engine/bug-combat.js';
import { JAR_TIERS } from '../../../server/engine/jars.js';
import { TypeChip } from './BugCard.jsx';
import { drawBug } from './sprite.js';
import { evolutionName, nextBugNickname } from '../../../server/engine/bug-nicknames.js';
import './factcard.css';

function Art({ bug, style, level }) {
  const ref = useRef(null);
  const [photo, setPhoto] = useState(bug.id === 'steeze' ? '/api/steeze.png' : null);
  useEffect(() => {
    const c = ref.current; if (!c || photo) return;
    c.width = 448; c.height = 190;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    drawBug(x, bug, { w: c.width, h: c.height, still: true, fill: 1, style, level });
  }, [bug.id, level, JSON.stringify(style || null), photo]);
  if (bug.id === 'steeze' && photo) {
    return <div className="bf-window bf-steeze" aria-hidden="true"><img className="bf-art bf-photo" src={photo} alt="" onError={() => setPhoto(null)} /></div>;
  }
  return <div className="bf-window" aria-hidden="true"><canvas ref={ref} className="bf-art" /></div>;
}

export default function FactCard({ species, bug = null, field = null, caught = false, renameId = null, caughtJar = null, hatchedFossil = null, name = '', onClose, reduced = false }) {
  const card = factCard(species, { evo: bug?.evo ?? bug?.style?.evo ?? 0, botched: bug?.botched || null });
  const spec = BY_ID[species];
  const dialog = useRef(null);
  const closeBtn = useRef(null);
  const still = reduced || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [curName, setCurName] = useState(name || '');
  const [draft, setDraft] = useState(name || '');
  const [saving, setSaving] = useState(false);
  const [lastSuggestion, setLastSuggestion] = useState('');
  const [nickMsg, setNickMsg] = useState('');
  const [nickErr, setNickErr] = useState('');
  useEffect(() => { dialog.current?.showModal(); closeBtn.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { setCurName(name || ''); setDraft(name || ''); }, [name]);
  if (!card || !spec) return null;

  const evo = bug?.evo ?? bug?.style?.evo ?? 0;
  const st = effectiveStats(species, evo);
  const arch = archetypeOf(species, evo);
  const rare = RARITY[rarityOf(species)] || RARITY[1];
  const shiny = !!(bug?.shiny || bug?.style?.shiny);
  const shownName = evolutionName(curName, bug);
  const canRename = !!(renameId && !spec.fixedName && !bug?.stray);
  const suggestion = canRename ? nextBugNickname(species, lastSuggestion, curName, draft) : null;
  const jarLabel = caughtJar && JAR_TIERS[caughtJar] ? JAR_TIERS[caughtJar].short : null;

  const changeDraft = (value) => {
    setDraft(value);
    setNickErr('');
    setNickMsg('');
  };

  const saveNick = async (e) => {
    e?.preventDefault?.();
    const clean = draft.trim();
    if (!clean || clean === curName || saving) return;
    setSaving(true); setNickErr(''); setNickMsg('');
    try {
      const r = await api('POST', '/barn/name', { bug: renameId, name: clean });
      setCurName(r.name);
      setDraft(r.name);
      setNickMsg(`Answers to "${r.name}" now.`);
    } catch (err) {
      setNickErr(err.message || 'Could not save nickname.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className={`bf-card${field ? ' bf-field' : ''}${still ? ' still' : ''}${card.kind === 'lore' ? ' lore' : ''}${caught ? ' collector' : ''}${isExtinct(species) ? ' extinct' : ''}`}
      data-test="fact-card"
      data-species={species}
      aria-labelledby="bf-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === dialog.current) onClose(); }}
    >
      <div className="bf-sheet" data-test="fact-sheet">
        {caught && (
          <div className="bf-collector-top" data-test="fact-collector">
            <span className="bf-kicker" data-test="fact-caught">{hatchedFossil ? `⛏ Hatched · ${hatchedFossil === 'amber' ? 'Shaft 13 Amber' : 'Shaft 13 Shale'}` : `✦ Caught${jarLabel ? ` · ${jarLabel}` : ''}`}</span>
            <span className="bf-badges">
              {isExtinct(species) && <span className="bf-extinct" data-test="fact-extinct">SHAFT 13 RELIC</span>}
              <span className={`bf-rarity r${rarityOf(species)}`}>{rare.name}</span>
              {shiny && <span className="bf-shiny">★ SHINY 1/64</span>}
              <TypeChip type={typeOf(species)} small />
            </span>
          </div>
        )}
        {field && <div className="bf-collector-top">
          <span className="bf-kicker">{bug.level ? 'Hunt Lv ' + bug.level : 'Field journal'}</span>
          <span className="bf-badges">
            <span className={`bf-rarity r${rarityOf(species)}`}>{rare.name}</span>
            {shiny && <span className="bf-shiny">★ SHINY</span>}
            <TypeChip type={typeOf(species)} small />
          </span>
        </div>}
        <Art bug={spec} style={bug?.style} level={bug?.level ?? 10} />
        <h3 id="bf-title">{card.name}</h3>
        {shownName && shownName !== card.name && <p className="bf-aka">Goes by <b>{shownName}</b></p>}
        <p className="bf-sci"><i>{card.sci}{card.genus ? ' (genus)' : ''}</i>{card.order ? ` · ${card.order}` : ''}{caught && bug?.level ? ` · Lv ${bug.level}` : ''}</p>
        {caught && (
          <p className="bf-stats num" data-test="fact-stats">
            <span>{arch}</span> · HP {st.hp} · ATK {st.atk} · DEF {st.def} · SPD {st.spd}
          </p>
        )}
        {canRename && (
          <form className="bf-nick" onSubmit={saveNick} aria-busy={saving} data-test="fact-nick-form">
            <input
              type="text"
              maxLength={24}
              value={draft}
              onChange={(e) => changeDraft(e.target.value)}
              readOnly={saving}
              aria-invalid={!!nickErr}
              aria-describedby={nickErr ? 'bf-nick-error' : undefined}
              placeholder="Give it a nickname"
              aria-label="Bug nickname"
              data-test="fact-nick-input"
            />
            <button type="submit" className="btn small ghost" disabled={saving || !draft.trim() || draft.trim() === curName} data-test="fact-nick-save">
              {saving ? 'Saving…' : 'Save name'}
            </button>
            {suggestion && (
              <button type="button" className="btn small ghost bf-suggest" disabled={saving} onClick={() => {
                changeDraft(suggestion);
                setLastSuggestion(suggestion);
              }} data-test="fact-nick-suggest">Try {suggestion}</button>
            )}
          </form>
        )}
        {canRename && <p className="bf-nick-ok" role="status" data-test="fact-nick-ok">{nickMsg}</p>}
        {nickErr && <p id="bf-nick-error" className="bf-nick-err" role="alert" data-test="fact-nick-err">{nickErr}</p>}
        <div className="bf-body" data-test="fact-body">
          {bug?.specimen?.cm && <div data-test="specimen">
            <p className="bf-dt">{sizeName(bug.specimen) && sizeName(bug.specimen) + ' specimen · '}{bug.specimen.trait} · {bug.specimen.cm} cm · {(bug.specimen.grams / 1000).toFixed(2)} kg</p>
            {(bug.specimen.mark || bug.specimen.code) && <p className="bf-dd">{[bug.specimen.mark, bug.specimen.code && 'Field ID ' + bug.specimen.code].filter(Boolean).join(' · ')}</p>}
            {bug.specimen.caught && <p className="bf-dd">{bug.specimen.discoverer} · {bug.specimen.location} · {new Date(bug.specimen.caught).toLocaleDateString()}</p>}
          </div>}
          {field && <div className="bf-field-note">
            <p className="bf-dt">Shaft 13 · {field.condition || 'Resident'}</p>
            {bug.catchLevel != null && <p className="bf-dd">Hunts scale with your partner. Arrives in the Barn at Lv {bug.catchLevel}.</p>}
            {bug.boot && <p className="bf-dd">The county inspector swore that was his missing left boot. It’s a curled fern. He filed for reimbursement anyway.</p>}
            <p className="bf-dd">{field.tell}</p>
          </div>}
          <p className="bf-dt">{card.foundLabel}</p>
          <p className="bf-dd">{card.found}</p>
          <p className="bf-dt">{card.eatsLabel}</p>
          <p className="bf-dd">{card.eats}</p>
          <p className="bf-dt">{card.factsLabel}</p>
          <ul className="bf-facts" data-test="fact-list">
            {card.facts.map((text) => <li key={text}>{text}</li>)}
          </ul>
          {card.lore.map((l) => (
            <div key={l.key} className="bf-lore" data-test={`fact-lore-${l.key}`}>
              <p className="bf-dt">{l.label}</p>
              <p className="bf-dd">{l.text}</p>
            </div>
          ))}
        </div>
        <div className="bf-acts">
          {field && <span>Time keeps moving</span>}
          <button type="button" ref={closeBtn} className="btn small" onClick={onClose} data-test="fact-close">{caught ? 'To the stall' : 'Close'}</button>
        </div>
      </div>
    </dialog>
  );
}
