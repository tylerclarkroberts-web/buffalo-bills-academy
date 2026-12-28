// One-time, Dec 27, 2026: lifts Kyle's pending Foreman typing test w9s0r_x-p9za. He clocked out of Heeshee Mazode shift
// hzSzE7uIuz5VWISF after 117s, and the old rule locked anyone who quit a Heeshee shift more than 5s in, whether or not
// they ever saw or heard it. Only that exact lock is lifted: no money, no other player, no other lock, and no later
// legitimate heeshee-quit. migrations.json says it is done; a second boot is a no-op.
export const HEESHEE_QUIT_PARDON_ID = 'kyle heeshee-quit unseen pardon v1';
export const KYLE_ID = '78cc8acb-ea3f-43e7-983e-7d16629bb4a5';
export const KYLE_LOCK_ID = 'w9s0r_x-p9za';

/** Safe to call on every boot. Returns what it did, or why it did nothing. */
export function migrateHeesheeQuitPardon({ store, foreman, now = () => Date.now(), playerId = KYLE_ID, lockId = KYLE_LOCK_ID } = {}) {
  const doc = store.loadDoc('migrations', { done: {} }); doc.done ||= {};
  if (doc.done[HEESHEE_QUIT_PARDON_ID]) return { skipped: 'done' };
  if (!store.players?.[playerId] || !foreman) return { skipped: 'no player' }; // another server's data: nothing to do, nothing marked
  const pend = foreman.pending(playerId);
  let cleared = false;
  if (pend?.id === lockId && pend.kind === 'typing' && pend.reason === 'heeshee-quit') {
    const pending = { ...foreman.doc.pending }; delete pending[playerId];
    const next = { ...foreman.doc, pending };
    store.saveDoc('foreman', next); foreman.doc = next; cleared = true;
  }
  doc.done[HEESHEE_QUIT_PARDON_ID] = { at: now(), playerId, cleared, lockId: pend?.id || null };
  store.saveDoc('migrations', doc);
  return { cleared };
}
