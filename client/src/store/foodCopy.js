// Plain-language copy for bug food and heals. Mechanics stay on the server.
export const FOOD_COOLDOWN_MS = 15 * 60e3;

export function foodEffect(x) {
  if (!x) return '';
  if (x.use === 'heal') {
    const amount = x.hp >= 100 ? 'a bug to full health' : `${x.hp}% of a bug's health`;
    return `Heals ${amount}. This is a heal, not a meal. It will not wake a fainted bug.`;
  }
  if (x.use === 'food') {
    let line = `A bigger meal than the free Feed: +${x.food} Fed and 9 XP now, and packs a lunch (+${x.heal}% HP the first time this bug drops below half health in its next fight). One lunch at a time; it keeps the bigger.`;
    if (x.days) line += ` Also stocks the Automatic Feeder for ${x.days} days.`;
    return line;
  }
  if (x.use === 'feeder') return 'Fills Fed, Mood and Clean, keeps them full, and pauses starvation for 14 days.';
  return '';
}

export function fedMessage(fed) {
  if (!fed) return 'Fed.';
  const lunch = fed.lunchKept && fed.lunch
    ? `Kept the bigger lunch (${fed.lunch.name}, +${fed.lunch.heal}% HP).`
    : fed.lunch
      ? `Lunch packed for the next fight: +${fed.lunch.heal}% HP when health drops below half.`
      : '';
  return `${fed.name} ate ${fed.item}. +${fed.food} Fed, +${fed.xp} XP. ${lunch}`.trim();
}

export function lunchLabel(lunch) {
  if (!lunch) return '';
  return `🍱 Lunch packed: ${lunch.name} (+${lunch.heal}% HP below half in the next fight)`;
}

export function foodWaitMs(usedAt, serverNow, cooldown = FOOD_COOLDOWN_MS) {
  if (!cooldown) return 0;
  return Math.max(0, (usedAt || 0) + cooldown - (serverNow || 0));
}
