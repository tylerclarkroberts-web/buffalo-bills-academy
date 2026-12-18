// Bug battle board ordering, kept apart from the JSX so tests can import it.
export const RANK_MIN = 3; // fewer decided fights than this and a perfect record would top the board: they rank after

const rec = (r, kind) => (kind === 'all' ? r.total : r.by[kind]);

/** The ranking rule: enough decided fights first, then win %, then more wins, then more fights. `kind` is 'all' or a fight type. */
export function compareBattles(a, b, kind = 'all') {
  const A = rec(a, kind), B = rec(b, kind), qa = A.w + A.l >= RANK_MIN, qb = B.w + B.l >= RANK_MIN;
  return (qb - qa) || ((B.pct ?? -1) - (A.pct ?? -1)) || (B.w - A.w) || (B.n - A.n) || a.name.localeCompare(b.name);
}

/** Everyone who has fought, best first. */
export function rankBattles(rows, kind = 'all') {
  return rows.filter((r) => rec(r, kind)?.n > 0).toSorted((a, b) => compareBattles(a, b, kind));
}
