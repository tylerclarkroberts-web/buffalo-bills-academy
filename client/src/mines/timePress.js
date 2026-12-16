// A fresh route on each visit. Every row has one stone with two echoes,
// and the safe path visits each lane once. No money or Barn state lives here.
export const seals = ['sun', 'scarab', 'moon'];
export const pressTiming = { hall: 2.85, knock: 1.48, stamp: 2.5, crossing: 1.6, unseal: 2.65 };

function rowStart(route, trail) {
  return { phase: trail.length ? 'listen' : 'hall', route, trail, row: trail.length,
    lane: null, echoes: 0, heard: [0, 0, 0], voided: [] };
}

export function enterPress(random = Math.random) {
  const paths = [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]];
  const path = paths[Math.floor(random()*paths.length)];
  return rowStart(path.map(lane => {
    const row = random() < .5 ? [1,3] : [3,1];
    row.splice(lane, 0, 2);
    return row;
  }), []);
}

// A player must listen before stepping. During a move all other inputs are
// ignored, so holding a key or tapping twice can't walk into the next row.
export function movePress(p, action, lane) {
  // The first footfall trips the whole mechanism. Settle the lanes before
  // the first audible clue, keeping the broken stone out of the solution.
  if (p.phase === 'bait' && action === 'knock' && Number.isInteger(lane) && seals[lane]) {
    const route = p.route.map(row => row.slice());
    if (route[0][lane] === 2) {
      const other = (lane + 1) % 3;
      for (const row of route) [row[lane],row[other]] = [row[other],row[lane]];
    }
    return { ...p, phase:'stamp', lane, route };
  }
  if (action === 'knock' && ['listen', 'checked'].includes(p.phase) &&
      Number.isInteger(lane) && seals[lane] && !p.voided.includes(lane)) {
    return { ...p, phase: 'knock', lane, echoes: p.route[p.row][lane] };
  }
  if (action === 'step' && p.phase === 'checked') {
    return { ...p, phase: p.echoes === 2 ? 'crossing' : 'stamp' };
  }
  if (action !== 'finish') return p;
  switch (p.phase) {
    case 'hall': return { ...p, phase: 'bait' };
    case 'knock': {
      const heard = p.heard.slice();
      heard[p.lane] = p.echoes;
      return { ...p, phase: 'checked', heard };
    }
    case 'stamp': return { ...p, phase: 'listen', voided: [...p.voided, p.lane], lane: null, echoes: 0 };
    case 'crossing': {
      const trail = [...p.trail, p.lane];
      return trail.length === 3 ? { ...p, phase: 'unseal', trail } : rowStart(p.route, trail);
    }
    case 'unseal': return null;
    default: return p;
  }
}
