// One-time: one miner's partner drank the purple acid on a Heeshee Mazode shift on Dec 10, 2026, before the Chimera
// Pickaxe existed. It came home dying instead, the Foreman wrongly read the purple ending as bailing on the Heeshee, and
// they were locked behind the typing test. This puts that bug in their pick, as it would be now, and lifts the lock.
// Nothing else: no money, no other player, no other bug. migrations.json says it is done; a second boot is a no-op.
export const FIRST_CHIMERA_ID = 'first chimera pickaxe v1';
export const FIRST_CHIMERA = {
  playerId: '1c5f5482-c94a-4743-a1fd-49ecbe424e3b',
  bug: 1796929570184,                               // the Peruphasma (its Barn id: hatched Dec 10, 2026)
  species: 'peruphasma',
  shiftId: 'V4X18i259ah4KpXK',                      // the Heeshee shift it drank on
  at: 1796936558130,                                // when that shift ended
};

/** Safe to call on every boot. Returns what it did, or why it did nothing. */
export function migrateFirstChimera({ store, barn, foreman, now = () => Date.now(), target = FIRST_CHIMERA } = {}) {
  const doc = store.loadDoc('migrations', { done: {} }); doc.done ||= {};
  if (doc.done[FIRST_CHIMERA_ID]) return { skipped: 'done' };
  const id = target.playerId;
  if (!store.players?.[id] || !barn) return { skipped: 'no player' }; // another server's data: nothing to do, and nothing marked
  let fused = barn.chimeraOf(id) ? null : barn.fuseChimera(id, { bug: target.bug, shiftId: target.shiftId, at: target.at });
  if (!fused && !barn.chimeraOf(id)) {
    const there = [...barn.bugs(id), ...barn.farmBugs(id)].some((pen) => Number(pen.eggAt || pen.bornAt) === target.bug);
    if (there) return { skipped: 'busy' }; // in a fight or otherwise not fusable right now: try again next boot
  }
  if (fused && fused.species !== target.species) return { skipped: 'species' }; // never happens; the id is the bug
  let cleared = false;
  const pend = foreman?.pending?.(id);
  if (pend?.kind === 'typing' && pend.reason === 'heeshee-quit') {
    const pending = { ...foreman.doc.pending }; delete pending[id];
    const next = { ...foreman.doc, pending };
    store.saveDoc('foreman', next); foreman.doc = next; cleared = true;
  }
  doc.done[FIRST_CHIMERA_ID] = { at: now(), playerId: id, ...(fused ? { fused: fused.name } : { fused: null }), cleared };
  store.saveDoc('migrations', doc);
  return { fused: fused?.name || null, cleared };
}
