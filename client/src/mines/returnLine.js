// A local story callback only. The Barn independently validates every offering.
const memories = new Map();
const key = miner => 'acidMine.returnLine.' + miner;

function remembered(miner) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key(miner)));
    if (Array.isArray(value)) return value.filter(Number.isSafeInteger);
  } catch { /* Private browsing or an interrupted save. */ }
  return memories.get(miner) || [];
}

export function hasSavedYou(miner, id) {
  return !!miner && Number.isSafeInteger(id) && remembered(miner).includes(id);
}

export function rememberRescue(miner, id) {
  if (!miner || !Number.isSafeInteger(id)) return;
  const ids = [id, ...remembered(miner).filter(other => other !== id)].slice(0, 32);
  memories.set(miner, ids);
  try { window.localStorage.setItem(key(miner), JSON.stringify(ids)); } catch { /* Keep it for this visit. */ }
}

// On the catwalk, choose a friend to go ahead of the lift party. The scout
// will be on the final list. Only an explicit guide swap changes partners.
export function scoutsFor(quote) {
  if (!quote || quote.paid || quote.reason) return [];
  const bugs = quote.bugs.filter(b => !b.blocked);
  return bugs.sort((a, b) => (b.trips || 0) - (a.trips || 0) || Number(b.required) - Number(a.required));
}

export function testimony(scout, count) {
  return [
    ['auditor', 'July ’94. One county inspector. Two cards punched IN. The second punch used up the ride home.'],
    ['witness', 'The Foreman could’ve fixed it. He put his bug back in his shirt pocket and ordered the bricks.'],
    ['auditor', 'Past the seal lies the Valley. Forty kinds of Relic. A camp of your own. Thirteen hundred dollars for a canister of First Acid.'],
    ['witness', 'When the floor gave way in Seven, ' + scout + ' could’ve run. Instead, you felt a tug on the line.'],
    ['auditor', 'The fire binds that instinct to the cable. Payroll wants ' + (count === 1 ? 'one bug' : count + ' bugs') + '. You’ll never get ' + (count === 1 ? 'it' : 'them') + ' back.'],
    ['witness', 'Every time that lift pulls you home, you’ll know who’s pulling.'],
  ];
}
