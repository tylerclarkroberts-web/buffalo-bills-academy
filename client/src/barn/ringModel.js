// The ring's start-a-bout flow as plain data, so it can be tested without a browser: who you could fight, what it
// would cost each side, and why a button is off. The server still decides every stake, line and result; this only
// arranges what GET /api/barn already sent.
import { riskFor } from '../../../server/engine/bug-combat.js';
import { edge, typeOf, isRarePlus } from '../../../server/engine/bug-types.js';
import { money } from '../util.js';

/** Stakes offered as one-tap chips before "Other". Every one is a multiple of the $10 stake step. */
export const STAKE_PRESETS = [0, 10, 50, 100, 250, 500];

export const pct = (p) => Math.round(p * 100);

/** Your bugs that can step into the ring (hatched), in stall order. */
export const fightersOf = (b) => (b?.stable?.bugs || []).filter((bug) => bug.stage === 'creature');

/** The bug you fight with: the one you picked, else the first standing, else the first. */
export const pickMine = (fighters, withId) => fighters.find((bug) => bug.id === withId) || fighters.find((bug) => !bug.fainted) || fighters[0] || null;

/** The most you can put on a bout right now. */
export const stakeCap = (b) => Math.max(0, Math.min(b?.maxStake ?? 0, b?.bankroll ?? 0));

/** A stake box opens on $100, or the most this owner can cover, in steps. */
export const openingStake = (b) => { const step = b?.stakeStep || 10; return Math.max(0, Math.min(100, Math.floor(stakeCap(b) / step) * step)); };

/** The chips that fit this wallet. Free is always there. */
export const stakeChips = (b) => { const step = b?.stakeStep || 10, cap = stakeCap(b); return STAKE_PRESETS.filter((v) => v === 0 || (v <= cap && v % step === 0)); };

/** A typed stake as the server will take it: a whole number of steps, within what you can cover; null if it is not one. */
export function cleanStake(raw, b) {
  const step = b?.stakeStep || 10, n = Number(raw);
  if (raw === '' || raw === null || !Number.isFinite(n) || n < 0) return null;
  if (n % step !== 0) return null;
  return n;
}

/** Which way the type edge goes, in words; '' when neither has it. The line already counts it. */
export function edgeNote(mineSpecies, theirSpecies) {
  const e = edge(typeOf(mineSpecies), typeOf(theirSpecies));
  return e > 0 ? 'Your type has the edge' : e < 0 ? 'Their type has the edge' : '';
}

/**
 * Everyone you could fight, as rows. Open bouts come first (they start the moment you join), then every other
 * player's bug you can call out. A bug already posted in an open bout is listed once, as the bout.
 */
export function opponents({ b, meId, mine, odds = null }) {
  const rows = [], posted = new Set();
  for (const entry of b?.bouts || []) {
    if (entry.hostId === meId) continue;
    const t = mine && entry.terms?.[mine.id];
    posted.add(`${entry.hostId}|${entry.fighter.name}|${entry.fighter.species}`);
    rows.push({ key: `bout:${entry.id}`, kind: 'bout', id: entry.id, ownerId: entry.hostId, owner: entry.hostName, bug: entry.fighter,
      win: t ? t.win : null, risk: t ? t.risk : entry.stake, stake: entry.stake, expiresAt: entry.expiresAt, can: true, why: '' });
  }
  const outgoing = b?.challenges?.outgoing || [];
  const calls = [];
  for (const bug of b?.roster || []) {
    if (bug.ownerId === meId || posted.has(`${bug.ownerId}|${bug.name}|${bug.species}`)) continue;
    const sent = outgoing.find((c) => c.to === bug.ownerId && c.toBug === bug.id) || null;
    const why = bug.heesheeHeld ? 'lost to the Heeshee' : !bug.fights ? 'too young' : bug.fainted ? 'fainted' : '';
    calls.push({ key: `call:${bug.ownerId}:${bug.id}`, kind: 'call', ownerId: bug.ownerId, owner: bug.owner, bug,
      win: winOf(odds, mine, bug), sent, can: !why, why, busy: !!bug.inRing });
  }
  calls.sort((x, y) => Number(y.can) - Number(x.can)); // stable: the server's level order holds within each group
  return [...rows, ...calls];
}

/** Your picked bug's chance against `bug`, from GET /api/barn/odds (`odds`); null until that bug's odds are in. */
export function winOf(odds, mine, bug) {
  if (!mine || !odds || String(odds.bug) !== String(mine.id)) return null;
  return odds.lines?.[`${bug.ownerId}:${bug.id}`] ?? null;
}

/** Incoming challenges, from your corner: your chance is the other side of the challenger's line. */
export const incoming = (b) => (b?.challenges?.incoming || []).map((c) => ({ ...c, win: c.line != null ? 1 - c.line : null, risk: c.risk ?? c.stake }));

/**
 * What each corner puts up. `kind`: 'bout' (joining an open bout), 'accept', 'call' (you name the stake) or 'post'.
 * Returns { you, them } in dollars; `them` is null when nobody knows yet (a posted bout's joiner pays by the line).
 */
export function termsFor(kind, { stake = 0, risk = 0, win = null } = {}) {
  if (kind === 'bout' || kind === 'accept') return { you: risk, them: stake };
  if (kind === 'call') return { you: stake, them: stake > 0 && win ? riskFor(stake, win) : stake };
  return { you: stake, them: null };
}

/** Why the big button is off, in a few words; '' when it can go. Checked in the order a person would fix them. */
export function blocker({ mine, b, unsaved = false, kind, row = null, call = null, stake = 0 }) {
  if (!mine) return 'You need a hatched bug to fight.';
  if ((b?.stable?.bugs || []).some((bug) => bug.heesheeHeld)) return "You can't battle a bug, your bug is lost.";
  if (unsaved) return 'Save or discard your Combat changes first.';
  if (kind !== 'accept' && mine.fainted) return `${mine.name} fainted. The Bug Center can fix that.`;
  if (kind !== 'accept' && !mine.arena) return `Bouts unlock at level ${mine.arenaLevel}.`;
  if (kind === 'accept') {
    if (call?.wait) return call.wait;
    if (b?.openBout) return 'Cancel your open bout to accept.';
    const called = fightersOf(b).find((bug) => bug.id === call?.toBug);
    if (!called) return 'That bug is not in your barn any more.';
    if (called.fainted) return `${called.name} fainted. The Bug Center can fix that.`;
  }
  if (kind === 'bout' && b?.openBout) return 'Cancel your open bout to join another.';
  if (kind === 'post' && b?.openBout) return 'You already have a bout posted.';
  if (row && !row.can) return `${row.bug.name} is ${row.why}.`;
  if (kind === 'bout' && row?.expiresAt != null && b?.serverNow != null && row.expiresAt <= b.serverNow) return 'That bout has closed.';
  const you = kind === 'bout' ? row?.risk : kind === 'accept' ? call?.risk : stake;
  if (you > (b?.bankroll ?? 0)) return `You need ${money(you)} for this one.`;
  return '';
}

// ---- Player challenges: you call out a player for a matched squad of one to three bugs.
export const SQUAD_MAX = 3;

/** Can this bug of yours walk into a player challenge right now? */
export const canSquad = (bug) => !!bug && bug.stage === 'creature' && !bug.fainted && !!bug.arena && !bug.heesheeHeld && !bug.sick && !bug.taken && bug.species !== 'steeze';

/** Pick up to `max` bugs from `bugs`, keeping at most one Rare/Legendary bug. */
export function capSquadRares(bugs, max = SQUAD_MAX) {
  const out = [], seen = new Set();
  let rares = 0;
  for (const bug of bugs) {
    if (!bug || seen.has(bug.id)) continue;
    if (isRarePlus(bug.species)) {
      if (rares >= 1) continue;
      rares++;
    }
    seen.add(bug.id);
    out.push(bug);
    if (out.length >= max) break;
  }
  return out;
}

/** Everyone else with a bug old enough to fight, most bugs first. `bugs` is how many they could bring, three at most (at most 1 Rare). */
export function rivals(b, meId) {
  const by = new Map(), rareSeen = new Set();
  for (const bug of b?.roster || []) {
    if (bug.ownerId === meId || !bug.fights) continue;
    const row = by.get(bug.ownerId) || { id: bug.ownerId, name: bug.owner, bugs: 0 };
    if (isRarePlus(bug.species)) {
      if (rareSeen.has(bug.ownerId)) { by.set(bug.ownerId, row); continue; }
      rareSeen.add(bug.ownerId);
    }
    row.bugs = Math.min(SQUAD_MAX, row.bugs + 1); by.set(bug.ownerId, row);
  }
  return [...by.values()].sort((x, y) => y.bugs - x.bugs || x.name.localeCompare(y.name));
}

const WEEK = 7 * 86400e3;

/**
 * One petty line about you and them, from your record against each other (`b.rivals[id].h2h`: your wins, losses and
 * draws, and the latest fight). A fight in the last week gets a mention. `ago` formats how long since.
 */
export function grudgeLine(h2h, ago, now, { recent = true } = {}) {
  const { w = 0, l = 0, d = 0, last = null } = h2h || {};
  if (!(w + l + d)) return 'Never fought you. Suspicious.';
  const score = l - w >= 3 && w + l + d >= 4 ? `Your nemesis. Leads you ${l}–${w}.`
    : w - l >= 3 && w + l + d >= 4 ? `You own them, ${w}–${l}.`
    : w > l ? `You lead ${w}–${l}.` : l > w ? `Leads you ${l}–${w}.` : `Even at ${w}–${l}${d ? `, ${d} drawn` : ''}.`;
  const fresh = recent && last && now - last.at < WEEK ? ` ${{ lost: 'Beat you', won: 'Lost to you', draw: 'Drew with you' }[last.result]} ${ago(last.at)}.` : '';
  return score + fresh;
}

/** A Grudge Match one of you let run out, this week (`b.rivals[id].rot`): it beats any other line on the row. */
export function rotLine(rot) {
  return !rot ? '' : rot.by === 'them' ? 'Let your Grudge Match rot.' : 'You let theirs rot. They noticed.';
}

/** The line under a friend's name on their sheet: the record, and how the last one went, bugs named. */
export function lastTime(h2h, name, ago) {
  const last = h2h?.last;
  if (!last?.yours || !last?.theirs) return '';
  return last.result === 'draw' ? `Last time your ${last.yours} and ${name}'s ${last.theirs} drew, ${ago(last.at)}.`
    : last.result === 'won' ? `Last time your ${last.yours} beat ${name}'s ${last.theirs}, ${ago(last.at)}.`
    : `Last time ${name}'s ${last.theirs} beat your ${last.yours}, ${ago(last.at)}.`;
}

/**
 * Your friends as the Ring lists them, one row each: whatever is addressed to you first (a Grudge Match, then a bug
 * called out), then open bouts, then the people you are waiting on, then everyone else by your latest fight with them.
 * `kind` says what a tap opens: 'squad-accept', 'accept', 'bout' or 'person' (their sheet). `tag` is the row's one
 * status word: 'called', 'now', 'waiting', 'ring' or null. A person with two things for you gets a row for each.
 */
/** What sits next to a friend's name: how many bugs they keep, their best level, and their record against people. */
export function statsOf(b, id) {
  const bugs = (b?.roster || []).filter((bug) => bug.ownerId === id);
  return { bugs: bugs.length, top: bugs.reduce((m, bug) => Math.max(m, bug.level || 0), 0), rec: b?.vsPeople?.[id] || null };
}

export function people(b, meId) {
  const rows = [], listed = new Set(), roster = b?.roster || [];
  const theirs = (id) => roster.filter((bug) => bug.ownerId === id && bug.fights);
  const lastAt = (id) => b?.rivals?.[id]?.h2h?.last?.at || 0;
  for (const c of b?.playerChallenges?.incoming || []) {
    rows.push({ key: `squad:${c.id}`, kind: 'squad-accept', ref: c.id, id: c.from, name: c.fromName, tag: 'called', until: c.expiresAt, rank: 0,
      line: c.wait || `Wants you, personally · ${c.bugs.length}v${c.bugs.length} · ${c.stake ? `${money(c.stake)} each` : 'free'}` });
    listed.add(c.from);
  }
  for (const c of incoming(b)) {
    rows.push({ key: `call:${c.id}`, kind: 'accept', ref: c.id, id: c.from, name: c.fromName, tag: 'called', until: c.expiresAt, rank: 1,
      line: c.wait || `${c.fromBugName} wants your ${c.toBugName} · ${c.stake ? `you risk ${money(c.risk)}` : 'free'}` });
    listed.add(c.from);
  }
  for (const bout of b?.bouts || []) {
    if (bout.hostId === meId || listed.has(bout.hostId)) continue;
    rows.push({ key: `bout:${bout.id}`, kind: 'bout', ref: bout.id, id: bout.hostId, name: bout.hostName, tag: 'now', until: bout.expiresAt, stake: bout.stake, rank: 2,
      line: `${bout.fighter.name} is standing in the ring` });
    listed.add(bout.hostId);
  }
  const sentTo = (id) => (b?.playerChallenges?.outgoing || []).find((c) => c.to === id) || (b?.challenges?.outgoing || []).find((c) => c.to === id) || null;
  for (const rival of rivals(b, meId)) {
    if (listed.has(rival.id)) continue;
    const sent = sentTo(rival.id), bugs = theirs(rival.id);
    const allOut = bugs.length > 0 && bugs.every((bug) => bug.fainted || bug.heesheeHeld);
    rows.push({ key: `person:${rival.id}`, kind: 'person', id: rival.id, name: rival.name, tag: sent ? 'waiting' : bugs.some((bug) => bug.inRing) ? 'ring' : null,
      until: sent?.expiresAt ?? null, rank: sent ? 3 : 4, at: lastAt(rival.id), allOut });
  }
  for (const row of rows) row.stats = statsOf(b, row.id);
  return rows.sort((x, y) => x.rank - y.rank || (y.at || 0) - (x.at || 0) || x.name.localeCompare(y.name));
}

/** What a player challenge costs and how many walk in, in one line. */
export function squadTerms({ count = 0, stake = 0 }) {
  const cash = stake > 0 ? `${money(stake)} each · winner takes ${money(stake * 2)}` : 'No money on it. Just the grudge.';
  return count ? `${count === 1 ? 'One bug' : `${count} bugs`} a side · ${cash}` : cash;
}

/** Why a player challenge cannot be sent or accepted yet; '' when it can go. */
export function squadBlocker({ b, unsaved = false, accepting = false, challenge = null, target = null, picked = [], stake = 0 }) {
  if (!fightersOf(b).length) return 'You need a hatched bug to fight.';
  if ((b?.stable?.bugs || []).some((bug) => bug.heesheeHeld)) return "You can't battle a bug, your bug is lost.";
  if (unsaved) return 'Save or discard your Combat changes first.';
  if (accepting && challenge?.wait) return challenge.wait;
  if (accepting && b?.openBout) return 'Cancel your open bout to accept.';
  if (!accepting && !target) return 'Pick who you are calling out.';
  if (!fightersOf(b).some(canSquad)) return 'None of your bugs can fight right now.';
  const byId = new Map(fightersOf(b).map((bug) => [bug.id, bug]));
  if (picked.filter((id) => isRarePlus(byId.get(id)?.species)).length > 1) return 'Only one rare bug per squad.';
  const count = challenge?.bugs?.length;
  if (accepting && count > 1) {
    const standing = fightersOf(b).filter(canSquad);
    if (standing.length >= count && capSquadRares(standing, SQUAD_MAX).length < count) {
      return 'Only one rare bug per squad — you need a common or uncommon bug standing too.';
    }
  }
  if (accepting && picked.length !== count) return `Pick exactly ${count} ${count === 1 ? 'bug' : 'bugs'} for this challenge.`;
  if (!picked.length) return 'Pick at least one bug.';
  if (stake > (b?.bankroll ?? 0)) return `You need ${money(stake)} for this one.`;
  return '';
}
