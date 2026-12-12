/** Merge a page of a live fight (the server sends only the blows after `from`) into what the page already holds. */
export function mergeFight(held, page) {
  const before = held?.id === page.id ? held : null;
  const from = page.from || 0;
  // A poll can arrive after a move response even though the poll was served first.
  if (before && (from + page.rounds.length < before.rounds.length || (before.live === false && page.live))) return before;
  return { ...page, rounds: [...(before?.rounds.slice(0, from) || []), ...page.rounds] };
}
