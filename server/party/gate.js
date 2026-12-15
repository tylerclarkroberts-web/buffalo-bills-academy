// THE GFR Party is open to every signed-in player (Tyler, Dec 15 2026). Signed-out visitors still get a 404 from
// every /party page, /party-art file and /api/party endpoint (bar an invite link).
// PARTY_ALLOWLIST still overrides the default: a comma list of player ids, '*' for everyone, '' for nobody.
// PARTY_TESTERS is who had it during private testing; it is no longer the default.
export const PARTY_TESTERS = ['e46409fa-9698-4546-a5e9-987eb90defcf']; // Tyler (his Google account)

export function partyGate(env = {}) {
  const raw = env.PARTY_ALLOWLIST;
  const ids = raw === undefined ? ['*'] : String(raw).split(',').map((s) => s.trim()).filter(Boolean);
  const all = ids.includes('*');
  const set = new Set(ids);
  const can = (p) => { const id = typeof p === 'string' ? p : p?.id; return !!id && (all || set.has(id)); };
  return { can, all, size: set.size };
}
