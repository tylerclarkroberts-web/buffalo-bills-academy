// The Academy regulars a few Hoedown mini games are written around, by account id: never by a display name, which
// anyone can type into their profile. Shoot Your Shot (holly) belongs to Breiden; Keetch Ball (keetch) is everybody vs
// Connor. PARTY_CAST (JSON, same shape) replaces the list, e.g. for a staging copy of the data or tests.
export const CAST = Object.freeze({
  breiden: ['9dbf29cf-9704-44e7-bdf3-b6d5cd241853'],
  connor: ['1c5f5482-c94a-4743-a1fd-49ecbe424e3b'],
});

export function loadCast(env = process.env) {
  if (!env.PARTY_CAST) return CAST;
  try { const c = JSON.parse(env.PARTY_CAST); return { breiden: [].concat(c.breiden || []).map(String), connor: [].concat(c.connor || []).map(String) }; }
  catch { return CAST; }
}

/** 'breiden', 'connor' or null for an account id. */
export function roleOf(cast, id) {
  if (!id) return null;
  for (const role of ['breiden', 'connor']) if ((cast[role] || []).includes(String(id))) return role;
  return null;
}
