// The lobby's "Whose turn" panel and its nudge: every Hold'em or SCUM table you're seated at where someone is up,
// who it is and how long they've had it. When it's someone else, you can send your partner bug to their Slack DMs
// to hurry them along. Guntrad's bot carries it, through the same Slack switch, lookup and opt-out as turn alerts.
// Limits: one nudge per sender, per target, per table, per turn, and never twice within NUDGE_COOLDOWN_MS; plus
// NUDGE_SENDER_MAX an hour per sender overall. Tables with any bot never nudge (same rule as every table alert).
// Records live in their own small doc (turn-nudges.json) and are pruned after a day.
import { GameError } from './engine/game.js';
import { BY_ID, givenName } from './engine/creatures.js';
import { isHeesheeHeld } from './barn.js';
import { tableHasBots, isBotPlayerId, scumTurns } from './slack.js';

export const NUDGE_COOLDOWN_MS = 3600e3;   // the same target at the same table: at most one an hour, even across turns
export const NUDGE_SENDER_MAX = 10;        // and nobody sends more than this many in an hour
const KEEP_MS = 24 * 3600e3;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** How long someone has had the turn, in words: "2 hours", "40 minutes", "a minute". */
export function heldFor(ms) {
  if (!(ms > 0)) return null;
  const m = Math.round(ms / 60000);
  if (m < 2) return 'a minute';
  if (m < 90) return `${m} minutes`;
  const h = Math.round(ms / 3600e3);
  if (h < 36) return `${h} hours`;
  return `${Math.round(h / 24)} days`;
}

/** The viewer's partner bug and whether it can make the trip: ok, fainted, held (the Heeshee has it) or null. */
export function partnerOf(barn, playerId, now = Date.now()) {
  const pen = barn?.doc?.pens?.[playerId];
  if (!pen || pen.stage !== 'creature') return null;
  if (typeof barn.deathAt === 'function' && now >= barn.deathAt(pen)) return null;
  const species = BY_ID[pen.species]?.name || 'bug';
  const name = givenName(pen.species, pen.name) || species;
  const cur = barn.mines?.doc?.active?.[playerId];
  const held = isHeesheeHeld(pen) || !!pen.taken || !!(cur && !cur.settlement && cur.heesheeStolen);
  return { name, species, state: held ? 'held' : pen.faintedAt ? 'fainted' : 'ok' };
}

/** What Guntrad's bot DMs the player who's up. Public facts only: who sent it, the table, the link. */
export function pokeMessage({ from, bug, table, url, heldMs = null, game = 'holdem' }) {
  const where = game === 'scum' ? `SCUM *${esc(table)}*` : `*${esc(table)}*`;
  const plainWhere = game === 'scum' ? `SCUM ${table}` : table;
  const who = bug && bug.species && bug.species !== bug.name ? `${bug.name} the ${bug.species}` : bug?.name;
  let head, plain, tail = '';
  if (bug?.state === 'ok') {
    head = `🐛 ${esc(from)} sent *${esc(who)}* to remind you it's your turn at ${where}.`;
    plain = `${from} sent ${who} to remind you it's your turn at ${plainWhere}.`;
    tail = `${esc(bug.name)} will sit here until you go.`;
  } else if (bug?.state === 'fainted') {
    head = `${esc(from)} tried to send ${esc(bug.name)}, but it's fainted. So ${esc(from)} is telling you in person: it's your turn at ${where}.`;
    plain = `${from} says it's your turn at ${plainWhere}.`;
  } else if (bug?.state === 'held') {
    head = `The Heeshee Mazode has ${esc(from)}'s ${esc(bug.name)}, so ${esc(from)} came alone: it's your turn at ${where}.`;
    plain = `${from} says it's your turn at ${plainWhere}.`;
  } else {
    head = `${esc(from)} is nudging you: it's your turn at ${where}.`;
    plain = `${from} says it's your turn at ${plainWhere}.`;
  }
  const had = heldFor(heldMs);
  const line = [had ? `You've had it for ${had}.` : '', tail].filter(Boolean).join(' ');
  return {
    text: `${plain} ${url}`,
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: line ? `${head}\n${line}` : head } },
      { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Open the table' }, url, style: 'primary', action_id: 'open_table' }] },
    ],
  };
}

export class TurnNudges {
  constructor({ service, slack, barn, scumTables = () => [], avatars = null, publicUrl }) {
    this.service = service; this.slack = slack; this.barn = barn; this.scumTables = scumTables; this.avatars = avatars;
    this.publicUrl = String(publicUrl || slack?.publicUrl || 'https://buffalobillsacademy.com').replace(/\/+$/, '');
    this.doc = service.store.loadDoc('turn-nudges', { pokes: {} });
    this.doc.pokes ||= {};
  }
  now() { return this.service.now(); }
  player(id) { return this.service.store.players?.[id] || null; }

  /** Every Hold'em / SCUM table this player sits at where someone is up. Your turns first, then oldest waiting first. */
  turns(viewer) {
    const now = this.now(), out = [];
    for (const t of this.service.store.allTables()) {
      if (t.status === 'closed' || !t.hand) continue;
      if (!t.seats.some((s) => s && s.playerId === viewer.id)) continue;
      const seat = t.hand.toAct;
      const s = seat == null ? null : t.seats[seat];
      if (!s) continue;
      const turnMs = (t.settings?.turnSeconds || 0) * 1000;
      const since = t.hand.deadline != null && turnMs > 0 ? t.hand.deadline - turnMs : (t.hand.startedAt || null);
      out.push({ game: 'holdem', code: t.code, name: t.name, path: `/t/${t.code}`, actorId: s.playerId, actorName: s.name,
        since, deadline: t.hand.deadline ?? null, key: `${t.hand.number}:${t.hand.street}:${seat}:${t.hand.deadline}`, bots: tableHasBots(t) });
    }
    for (const t of this.scumTables() || []) {
      if (t.status !== 'playing' || !(t.seats || []).some((s) => s && !s.left && s.id === viewer.id)) continue;
      const waiting = scumTurns(t, now);
      if (!waiting.length) continue;
      const f = waiting.find((x) => x.playerId === viewer.id) || waiting[0];
      out.push({ game: 'scum', code: t.code, name: t.name, path: `/scum/${t.code}`, actorId: f.playerId, actorName: t.seats[f.seat]?.name || 'Someone',
        since: f.turnStart ?? null, deadline: f.deadline ?? null, key: f.key, bots: false, others: waiting.length - 1 });
    }
    return out.sort((a, b) => (b.actorId === viewer.id) - (a.actorId === viewer.id) || (a.since ?? Infinity) - (b.since ?? Infinity));
  }

  /** Why this viewer can't nudge this row right now, or null if they can. */
  blocked(viewer, row) {
    if (row.actorId === viewer.id) return 'you';
    if (row.bots || isBotPlayerId(row.actorId)) return 'bots';
    if (!this.slack?.enabled) return 'off';
    if (!this.slack.mayAlert(this.player(row.actorId))) return 'no-slack';
    const rec = this.doc.pokes[this.recKey(row, viewer.id)];
    if (rec && rec.key === row.key) return 'sent';
    if (rec && this.now() - rec.at < NUDGE_COOLDOWN_MS) return 'cooldown';
    return null;
  }
  recKey(row, fromId) { return `${row.game}:${row.code}:${fromId}:${row.actorId}`; }

  view(viewer) {
    const now = this.now();
    const bug = partnerOf(this.barn, viewer.id, now);
    const turns = this.turns(viewer).map((row) => {
      const p = this.player(row.actorId);
      const you = row.actorId === viewer.id;
      const why = this.blocked(viewer, row);
      const rec = this.doc.pokes[this.recKey(row, viewer.id)];
      return {
        game: row.game, code: row.code, name: row.name, path: row.path, since: row.since, deadline: row.deadline,
        actor: { id: row.actorId, name: p?.name || row.actorName, you, avatar: p && this.avatars ? this.avatars.info(p) : null },
        ...(row.others ? { others: row.others } : {}),
        ...(you ? {} : { nudge: { ok: !why, why, ...(why === 'cooldown' ? { until: rec.at + NUDGE_COOLDOWN_MS } : {}) } }),
      };
    });
    return { turns, bug, serverNow: now };
  }

  prune() {
    const now = this.now();
    for (const [k, r] of Object.entries(this.doc.pokes)) if (now - r.at > KEEP_MS) delete this.doc.pokes[k];
  }
  save() { this.service.store.saveDoc('turn-nudges', this.doc); }

  /** Send your bug. Resolves to the fresh view; throws a GameError with a short reason the button can show. */
  async poke(viewer, { game, code, to } = {}) {
    const row = this.turns(viewer).find((r) => r.game === game && r.code === String(code || '').toUpperCase());
    if (!row) throw new GameError("You're not at that table.", 404);
    if (to && row.actorId !== to) throw new GameError('Their turn is over.', 409);
    const why = this.blocked(viewer, row);
    const target = this.player(row.actorId);
    const them = target?.name || row.actorName;
    if (why === 'you') throw new GameError("It's your turn. Go play.", 400);
    if (why === 'bots') throw new GameError('No Slack nudges at tables with bots.', 400);
    if (why === 'off') throw new GameError('Slack is not switched on.', 503);
    if (why === 'no-slack') throw new GameError(`${them} isn't on Slack.`, 409);
    if (why === 'sent') throw new GameError(`Already nudged ${them} this turn.`, 429);
    if (why === 'cooldown') throw new GameError(`You nudged ${them} less than an hour ago.`, 429);
    const now = this.now();
    this.prune();
    const mine = Object.entries(this.doc.pokes).filter(([k, r]) => k.split(':')[2] === viewer.id && now - r.at < 3600e3).length;
    if (mine >= NUDGE_SENDER_MAX) throw new GameError('That is plenty of nudging for one hour.', 429);
    const k = this.recKey(row, viewer.id), prev = this.doc.pokes[k];
    this.doc.pokes[k] = { key: row.key, at: now }; this.save(); // claimed before sending: a double tap never sends twice
    const bug = partnerOf(this.barn, viewer.id, now);
    const msg = pokeMessage({ from: viewer.name, bug, table: row.name, game: row.game, url: `${this.publicUrl}${row.path}`, heldMs: row.since ? now - row.since : null });
    let r;
    try { r = await this.slack.send(target, msg, 'poke', null); } catch { r = null; }
    if (!r?.ok) {
      if (prev) this.doc.pokes[k] = prev; else delete this.doc.pokes[k];
      this.save();
      if (r?.error === 'no_slack_user') throw new GameError(`${them} isn't on Slack.`, 409);
      throw new GameError("Slack didn't answer. Try again in a minute.", 502);
    }
    return { ...this.view(viewer), sent: { code: row.code, to: row.actorId } };
  }
}
