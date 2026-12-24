// Cheap Rent free-spins counter for The Hobbit Hole (display only; the server decides every spin and payout).
//
// The bug this fixes: the old counter used the FINAL spin list length (cr.spins.length), which already included
// retriggers that had not been revealed yet. So the "N LEFT" pill started inflated, and when "+3 MORE FREE SPINS!"
// appeared the counter did not tick up (it just kept counting down), which looked like the extra spins were never added.
//
// Here the counter only knows about spins that have been announced: it starts at spinsAwarded and grows only when a
// retrigger is shown. "left" = announced spins not yet started, including the one about to spin.

export function startCheapRent(spinsAwarded) {
  return { awarded: Math.max(0, Number(spinsAwarded) || 0), played: 0 };
}

/** Spins left to play, including the one about to start (or in progress). */
export function leftToPlay(c) {
  return Math.max(0, c.awarded - c.played);
}

/** Call when a free spin starts. */
export function beginFreeSpin(c) {
  return { awarded: c.awarded, played: c.played + 1 };
}

/** Call when the retrigger on the spin just played is revealed. Returns the new state and how many were added. */
export function revealRetrigger(c, retrigger) {
  const added = Math.max(0, Math.floor(Number(retrigger) || 0));
  return { state: { awarded: c.awarded + added, played: c.played }, added };
}
