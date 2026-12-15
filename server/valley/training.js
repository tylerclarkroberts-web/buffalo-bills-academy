// Training belongs to the actual Barn partner. A nickname, evolution or
// repeat visit doesn't reset it. The next beetle of that species starts fresh.
export const commandSeconds = 0.75;
export const badges = ['Quicker recall', '+3 s scan duration', 'Scans ready 4 s sooner'];
export const trained = (h, p) => h.training?.[p.bornAt] || 0;
export const practiceCommands = ['skill', 'guard', 'recall'];
export const dressingHeal = (tier) => (tier >= 3 ? 40 : 25);
export function validTraining(h) {
  const ranks = h.training;
  return (
    ranks == null ||
    (typeof ranks === 'object' &&
      !Array.isArray(ranks) &&
      Object.entries(ranks).every(
        ([id, n]) =>
          String(Number(id)) === id &&
          Number.isFinite(Number(id)) &&
          Number.isInteger(n) &&
          n > 0 &&
          n <= badges.length &&
          n <= h.tier
      ))
  );
}

export function signal(b, act) {
  b.command = act;
  b.commandLeft = commandSeconds;
}

// The client sees one cue at a time. Waiting between cues makes this a
// reaction drill and keeps a held key from completing a second command.
function cue(p, queue, t) {
  const at = t + 1.15;
  const act = queue.splice(Math.floor(Math.random() * queue.length), 1)[0];
  p.drill = { act, at, until: at + 1.9, done: practiceCommands.length - queue.length - 1, queue };
}
export function practiceView({ drill }) {
  if (!drill) return;
  const { act, at, until, done } = drill;
  return { act, at, until, done };
}
export function endPractice(p, note, text) {
  delete p.drill;
  note(text);
}

export function practiceAction(h, p, m, t, note) {
  const b = p.partner;
  if (m.act === 'train') {
    if (
      !p.safe ||
      !b.hp ||
      p.drill ||
      p.hunt ||
      p.target ||
      p.duel ||
      p.invite?.until > t ||
      p.dodge ||
      !Number.isFinite(p.bornAt)
    )
      return false;
    p.gesture = null;
    p.heading = p.yaw;
    b.called = t + 10;
    b.joyUntil = b.feedUntil = 0;
    cue(p, [...practiceCommands], t);
    return true;
  }
  if (!p.drill) return false;
  const { act, at, until, queue } = p.drill;
  if (m.act === 'stopTraining') {
    endPractice(p, note, 'Practice stopped.');
  } else if (practiceCommands.includes(m.act)) {
    if (t < at) endPractice(p, note, 'Too early. Wait for GO.');
    else if (t > until) endPractice(p, note, 'Too late. Try again at camp.');
    else if (act !== m.act) endPractice(p, note, 'Wrong signal. Try again at camp.');
    else {
      signal(b, act);
      if (queue.length) cue(p, queue, t);
      else {
        const level = trained(h, p);
        const earn = level < badges.length && level < h.tier;
        if (earn) (h.training ??= {})[p.bornAt] = level + 1;
        b.joyUntil = t + 2.8;
        endPractice(p, note, '3/3 · ' + (earn ? badges[level] + ' learned!' : 'The Foreman owes you a biscuit.'));
      }
    }
  }
  return true;
}

// A dressing leaves camp in its own slot. It cannot be sold, banked as
// ingredients or used to revive a fallen partner.
export function dressingAction(h, p, m, t, note) {
  if (h.tier < 2 || p.duel) return false;
  if (m.act === 'packDressing' && p.safe && !p.dressing && h.stock.resin >= 1 && h.stock.fiber >= 1) {
    h.stock.resin--;
    h.stock.fiber--;
    p.dressing = true;
    note('Dressing packed. Use it between hunts in Field kit.');
    return true;
  }
  if (m.act !== 'dress' || !p.dressing || p.safe || p.hunt || p.target || p.swimming || !p.hp) return false;
  const b = p.partner;
  const miner = Math.min(100 - p.hp, dressingHeal(h.tier));
  const partner = b.hp > 0 && h.tier >= 4 ? Math.min(b.maxHp - b.hp, 25) : 0;
  const cure = h.tier >= 3 && p.poison > t;
  if (!miner && !partner && !cure) return false;
  delete p.dressing;
  if (cure) p.poison = 0;
  b.hp += partner;
  p.hp += miner;
  note(
    [miner && '+' + miner + ' HP', partner && 'Partner +' + partner + ' HP', cure && 'Poison cured']
      .filter(Boolean)
      .join(' · ')
  );
  return true;
}
