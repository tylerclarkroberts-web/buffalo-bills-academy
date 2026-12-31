// The lobby's "Whose turn" panel and its nudge: every Hold'em or SCUM table you're seated at where someone is up,
// grouped by the player who is up (a running total of the games each one is holding up) with the longest wait. When it's someone else, you can send your partner bug to their Slack DMs
// to hurry them along. Guntrad's bot carries it, through the same Slack switch, lookup and opt-out as turn alerts.
// Limits: one nudge per sender, per target, per table, per turn, and never twice within NUDGE_COOLDOWN_MS; plus
// NUDGE_SENDER_MAX an hour per sender overall. Tables with any bot never nudge (same rule as every table alert).
// Records live in their own small doc (turn-nudges.json) and are pruned after a day.
import { GameError } from './engine/game.js';
import { BY_ID, givenName, levelFor } from './engine/creatures.js';
import { isHeesheeHeld } from './barn.js';
import { tableHasBots, isBotPlayerId, scumTurns, SLACK_ALLOWED_POSTS } from './slack.js';
import { bichosTurns } from './bichos/index.js';
import { coloniaTurns, coloniaHasFriends } from './colonia/index.js';
import { partyTurns } from './party/index.js';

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
  const look = { speciesId: pen.species, level: levelFor(pen.xp || 0, pen.cap), style: (typeof barn.looksOf === 'function' ? barn.looksOf(playerId, pen) : null) || null };
  return { name, species, state: held ? 'held' : pen.faintedAt ? 'fainted' : 'ok', ...look };
}

const listOf = (names) => (names.length <= 2 ? names.join(' and ') : names.length === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`);

/**
 * What Guntrad's bot DMs the player who's up. Public facts only: who sent it, the tables, the links.
 * `tables`: the ones this nudge is about ([{ name, url, game }]); `count`: how many games (shared with the sender)
 * they're holding up in all; `heldMs`: the longest of those waits. The old single-table form ({ table, url, game }) still works.
 */
export function pokeMessage({ from, bug, table, url, game = 'holdem', tables, count, heldMs = null }) {
  const list = (tables && tables.length ? tables : [{ name: table, url, game }]).filter((t) => t && t.url);
  const label = (t, md) => `${t.game === 'scum' ? 'SCUM ' : t.game === 'bichos' ? 'Bichos ' : t.game === 'colonia' ? 'Colonia ' : t.game === 'party' ? 'GFR Party ' : ''}${md ? `*${esc(t.name)}*` : t.name}`;
  const where = listOf(list.map((t) => label(t, true))), plainWhere = listOf(list.map((t) => label(t, false)));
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
  const n = Math.max(count || 0, list.length);
  const had = heldFor(heldMs);
  const line = [n > 1 ? `You're holding up ${n} games.` : '', had ? (n > 1 ? `The oldest has waited ${had}.` : `You've had it for ${had}.`) : '', tail].filter(Boolean).join(' ');
  const buttons = list.slice(0, 3).map((t, i) => ({ type: 'button', text: { type: 'plain_text', text: list.length > 1 ? `Open ${t.name}`.slice(0, 70) : 'Open the table' }, url: t.url, action_id: `open_table_${i}`, ...(i === 0 ? { style: 'primary' } : {}) }));
  return {
    text: `${plain}${n > 1 ? ` You're holding up ${n} games.` : ''} ${list[0].url}`,
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: line ? `${head}\n${line}` : head } },
      { type: 'actions', elements: buttons },
    ],
  };
}

export class TurnNudges {
  constructor({ service, slack, barn, scumTables = () => [], bichosTables = () => [], coloniaTables = () => [], partyTables = () => [], partyOk = null, avatars = null, publicUrl }) {
    this.service = service; this.slack = slack; this.barn = barn; this.scumTables = scumTables; this.bichosTables = bichosTables; this.coloniaTables = coloniaTables; this.avatars = avatars;
    this.partyTables = partyTables; this.partyOk = partyOk;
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
    for (const t of this.bichosTables() || []) {
      if (t.status !== 'playing' || !(t.seats || []).some((s) => s && !s.left && s.id === viewer.id)) continue;
      const f = bichosTurns(t, now)[0];
      if (!f) continue;
      out.push({ game: 'bichos', code: t.code, name: t.name, path: `/bichos/${t.code}`, actorId: f.playerId, actorName: t.seats[f.seat]?.name || 'Someone',
        since: f.turnStart ?? null, deadline: f.deadline ?? null, key: f.key, bots: !coloniaHasFriends(t) });
    }
    for (const t of this.coloniaTables() || []) {
      if (t.status !== 'playing' || !(t.seats || []).some((s) => s && !s.left && s.id === viewer.id)) continue;
      const f = coloniaTurns(t, now)[0];
      if (!f) continue;
      out.push({ game: 'colonia', code: t.code, name: t.name, path: `/colonia/${t.code}`, actorId: f.playerId, actorName: t.seats[f.seat]?.name || 'Someone',
        since: f.turnStart ?? null, deadline: f.deadline ?? null, key: f.key, bots: !coloniaHasFriends(t) });
    }
    // GFR Party: the same rows as the other games, for anyone the party gate lets in. A table with CPUs never nudges.
    for (const t of (this.partyOk && !this.partyOk.can(viewer)) ? [] : (this.partyTables() || [])) {
      if (t.status !== 'playing' || !(t.seats || []).some((s) => s && !s.bot && !s.left && s.id === viewer.id)) continue;
      // Mini games (live lobbies and play-anytime rounds) get their own floating banner, not a Whose turn row.
      const waiting = partyTurns(t, now).filter((x) => x.phase === 'turn');
      if (!waiting.length) continue;
      const f = waiting.find((x) => x.playerId === viewer.id) || waiting[0];
      out.push({ game: 'party', code: t.code, name: t.name, path: '/party/' + t.code, actorId: f.playerId, actorName: t.seats[f.seat]?.name || 'Someone',
        since: f.turnStart ?? null, deadline: f.deadline ?? null, key: f.key, bots: t.seats.some((s) => s?.bot) });
    }
    return out.sort((a, b) => (b.actorId === viewer.id) - (a.actorId === viewer.id) || (a.since ?? Infinity) - (b.since ?? Infinity));
  }

  /** Why this viewer can't nudge this row right now, or null if they can. */
  blocked(viewer, row) {
    if (row.actorId === viewer.id) return 'you';
    if (row.bots || isBotPlayerId(row.actorId)) return 'bots';
    if (!this.slack?.enabled || !SLACK_ALLOWED_POSTS.has('poke')) return 'off';
    if (!this.slack.mayAlert(this.player(row.actorId))) return 'no-slack';
    const rec = this.doc.pokes[this.recKey(row, viewer.id)];
    if (rec && rec.key === row.key) return 'sent';
    if (rec && this.now() - rec.at < NUDGE_COOLDOWN_MS) return 'cooldown';
    return null;
  }
  recKey(row, fromId) { return `${row.game}:${row.code}:${fromId}:${row.actorId}`; }

  /** Pokes already sent this turn to whoever is up in `row`, by sender id. */
  doorstep(row) {
    const out = [];
    for (const [k, r] of Object.entries(this.doc.pokes)) {
      const [game, code, from, to] = k.split(':');
      if (game === row.game && code === row.code && to === row.actorId && r.key === row.key) out.push({ from, bug: r.bug || null });
    }
    return out;
  }

  /**
   * The panel, grouped by who is up: a running total of the games each player is holding up (at tables you share),
   * the longest wait, the tables, and whether you can send your bug. You first, then most games, then longest wait.
   */
  view(viewer) {
    const now = this.now();
    const bug = partnerOf(this.barn, viewer.id, now);
    const people = new Map();
    for (const row of this.turns(viewer)) {
      const you = row.actorId === viewer.id;
      let p = people.get(row.actorId);
      if (!p) {
        const pl = this.player(row.actorId);
        p = { id: row.actorId, name: pl?.name || row.actorName, you, avatar: pl && this.avatars ? this.avatars.info(pl) : null, count: 0, since: null, tables: [], doorstep: { mine: null, others: [] } };
        people.set(row.actorId, p);
      }
      const why = this.blocked(viewer, row);
      const rec = this.doc.pokes[this.recKey(row, viewer.id)];
      p.count++;
      if (row.since != null && (p.since == null || row.since < p.since)) p.since = row.since;
      p.tables.push({ game: row.game, code: row.code, name: row.name, path: row.path, since: row.since, deadline: row.deadline,
        ...(row.others ? { others: row.others } : {}),
        ...(you ? {} : { nudge: { ok: !why, why, ...(why === 'cooldown' ? { until: rec.at + NUDGE_COOLDOWN_MS } : {}) } }) });
      for (const d of this.doorstep(row)) {
        if (d.from === viewer.id) p.doorstep.mine = d.bug || 'Your nudge';
        else if (!p.doorstep.others.some((o) => o.from === d.from)) p.doorstep.others.push({ from: d.from, name: this.player(d.from)?.name || 'Someone', bug: d.bug });
      }
    }
    const list = [...people.values()].map((p) => {
      p.doorstep.others = p.doorstep.others.slice(0, 3).map(({ name, bug: b }) => ({ name, bug: b }));
      if (!p.you) {
        const ok = p.tables.filter((t) => t.nudge?.ok).length;
        const whys = p.tables.map((t) => t.nudge?.why).filter(Boolean);
        const why = ok ? null : ['sent', 'cooldown', 'no-slack', 'off', 'bots'].find((w) => whys.includes(w)) || whys[0] || null;
        p.nudge = { ok: ok > 0, why, tables: ok };
      }
      p.tables.sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity));
      return p;
    }).sort((a, b) => (b.you - a.you) || (b.count - a.count) || ((a.since ?? Infinity) - (b.since ?? Infinity)));
    // the crown: whoever is holding up the most games (ties: the longest wait). You can wear it too.
    const top = [...list].sort((a, b) => (b.count - a.count) || ((a.since ?? Infinity) - (b.since ?? Infinity)))[0] || null;
    return { people: list, top: top && list.length > 1 ? top.id : null, bug, serverNow: now };
  }

  prune() {
    const now = this.now();
    for (const [k, r] of Object.entries(this.doc.pokes)) if (now - r.at > KEEP_MS) delete this.doc.pokes[k];
  }
  save() { this.service.store.saveDoc('turn-nudges', this.doc); }

  /**
   * Send your bug to the player who is up. With `code`, about that one table; without it, about every table where
   * you may still nudge them (one DM). Resolves to the fresh view; throws a GameError with a short reason.
   */
  async poke(viewer, { game, code, to } = {}) {
    const mine = this.turns(viewer);
    let rows;
    if (code) {
      const row = mine.find((r) => r.game === game && r.code === String(code).toUpperCase());
      if (!row) throw new GameError("You're not at that table.", 404);
      if (to && row.actorId !== to) throw new GameError('Their turn is over.', 409);
      rows = [row];
    } else {
      rows = mine.filter((r) => r.actorId === to);
      if (!rows.length) throw new GameError("They're not holding anything up.", 409);
    }
    const target = this.player(rows[0].actorId);
    const them = target?.name || rows[0].actorName;
    const ready = rows.filter((r) => !this.blocked(viewer, r));
    if (!ready.length) {
      const whys = rows.map((r) => this.blocked(viewer, r));
      const why = ['you', 'bots', 'off', 'no-slack', 'sent', 'cooldown'].find((w) => whys.includes(w));
      if (why === 'you') throw new GameError("It's your turn. Go play.", 400);
      if (why === 'bots') throw new GameError('No Slack nudges at tables with bots.', 400);
      if (why === 'off') throw new GameError('Slack is not switched on.', 503);
      if (why === 'no-slack') throw new GameError(`${them} isn't on Slack.`, 409);
      if (why === 'sent') throw new GameError(`Already nudged ${them} this turn.`, 429);
      throw new GameError(`You nudged ${them} less than an hour ago.`, 429);
    }
    const now = this.now();
    this.prune();
    const sentThisHour = new Set(Object.entries(this.doc.pokes).filter(([k, r]) => k.split(':')[2] === viewer.id && now - r.at < 3600e3).map(([k, r]) => `${k.split(':')[3]}@${r.at}`)).size; // one DM, however many tables it names
    if (sentThisHour >= NUDGE_SENDER_MAX) throw new GameError('That is plenty of nudging for one hour.', 429);
    const bug = partnerOf(this.barn, viewer.id, now);
    const claimed = ready.map((row) => { const k = this.recKey(row, viewer.id); const prev = this.doc.pokes[k]; this.doc.pokes[k] = { key: row.key, at: now, ...(bug?.state === 'ok' ? { bug: bug.name } : {}) }; return [k, prev]; });
    this.save(); // claimed before sending: a double tap never sends twice
    const sinces = mine.filter((r) => r.actorId === rows[0].actorId).map((r) => r.since).filter((x) => x != null);
    const msg = pokeMessage({ from: viewer.name, bug, tables: ready.map((r) => ({ name: r.name, game: r.game, url: `${this.publicUrl}${r.path}` })),
      count: mine.filter((r) => r.actorId === rows[0].actorId).length, heldMs: sinces.length ? now - Math.min(...sinces) : null });
    let r;
    try { r = await this.slack.send(target, msg, 'poke', null); } catch { r = null; }
    if (!r?.ok) {
      for (const [k, prev] of claimed) { if (prev) this.doc.pokes[k] = prev; else delete this.doc.pokes[k]; }
      this.save();
      if (r?.error === 'no_slack_user') throw new GameError(`${them} isn't on Slack.`, 409);
      throw new GameError("Slack didn't answer. Try again in a minute.", 502);
    }
    return { ...this.view(viewer), sent: { to: rows[0].actorId, tables: ready.map((x) => x.code) } };
  }
}
