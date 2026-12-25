// One-time, Christmas Eve 2026: Krampus lifts Kyle's Foreman typing-test lock and leaves him a visit explaining what
// happened. Kyle ran into the Heeshee Mazode in Shaft 13 and bailed before it took his bug, which locked him behind the
// 80 WPM / 95% typing test; he went 0-for-11. Nothing else: no money, no other player, no other lock.
// migrations.json says it is done; a second boot is a no-op.
export const KRAMPUS_PARDON_ID = 'krampus kyle typing pardon v1';
export const KYLE_ID = '78cc8acb-ea3f-43e7-983e-7d16629bb4a5';
export const KRAMPUS_VISIT_KEY = 'krampus-kyle-pardon-v1';

/** Safe to call on every boot. Returns what it did, or why it did nothing. */
export function migrateKrampusPardon({ store, foreman, now = () => Date.now(), playerId = KYLE_ID } = {}) {
  const doc = store.loadDoc('migrations', { done: {} }); doc.done ||= {};
  if (doc.done[KRAMPUS_PARDON_ID]) return { skipped: 'done' };
  if (!store.players?.[playerId] || !foreman) return { skipped: 'no player' }; // another server's data: nothing to do, nothing marked
  const pend = foreman.pending(playerId);
  let cleared = false;
  if (pend?.kind === 'typing' && pend.reason === 'heeshee-quit') {
    const pending = { ...foreman.doc.pending }; delete pending[playerId];
    const next = { ...foreman.doc, pending };
    store.saveDoc('foreman', next); foreman.doc = next; cleared = true;
    foreman.leaveVisit(playerId, { key: KRAMPUS_VISIT_KEY, kind: 'krampus' });
  }
  doc.done[KRAMPUS_PARDON_ID] = { at: now(), playerId, cleared, lockId: pend?.id || null };
  store.saveDoc('migrations', doc);
  return { cleared, visited: cleared };
}
