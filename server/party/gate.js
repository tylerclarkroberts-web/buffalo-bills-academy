// THE GFR Party is in private testing: only allowlisted accounts can see it. Everyone else gets a 404 from every
// /party page, /party-art file and /api/party endpoint, as if it did not exist, and no card, nav entry, turn
// alert, push, email or notification switch ever mentions it.
// PARTY_ALLOWLIST overrides the default: a comma list of player ids, '*' for everyone (dev and tests), '' for nobody.
export const PARTY_TESTERS = ['e46409fa-9698-4546-a5e9-987eb90defcf']; // Tyler (his Google account)

export function partyGate(env = {}) {
  const raw = env.PARTY_ALLOWLIST;
  const ids = raw === undefined ? PARTY_TESTERS : String(raw).split(',').map((s) => s.trim()).filter(Boolean);
  const all = ids.includes('*');
  const set = new Set(ids);
  const can = (p) => { const id = typeof p === 'string' ? p : p?.id; return !!id && (all || set.has(id)); };
  return { can, all, size: set.size };
}
