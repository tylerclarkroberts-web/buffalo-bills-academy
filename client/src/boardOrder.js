// Leaderboard table ordering, kept apart from the JSX so tests can import it.

/**
 * A column is { key, label, get(row) -> number | null, show(row) -> node, tone?(row) -> 'pos' | 'neg' | '', compare?(a, b) }.
 * `get` is what the column sorts by; `compare` replaces that for a column with a ranking rule of its own (win %).
 * `desc` (the first click on a heading) puts the bigger figure, or the better row, first; `asc` turns it round.
 * A row with no figure for the column (null) always sorts last, whichever way the column is pointing.
 */
export function boardOrder(rows, col, dir) {
  const d = dir === 'asc' ? -1 : 1;
  const byName = (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const blank = (v) => v == null || Number.isNaN(v);
  return [...rows].sort((a, b) => {
    if (col.compare) return d * col.compare(a, b) || byName(a, b);
    const x = col.get(a), y = col.get(b);
    if (blank(x) || blank(y)) return blank(x) === blank(y) ? byName(a, b) : blank(x) ? 1 : -1;
    return d * (y - x) || byName(a, b);
  });
}

/** Clicking a heading: a new column sorts best-first; the same column flips. */
export const nextSort = (sort, key) => (sort.key === key ? { key, dir: sort.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' });
