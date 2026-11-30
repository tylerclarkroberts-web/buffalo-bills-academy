// Pure helpers for the Whose turn panel (no JSX, so the node tests can load them).

/** "3h", "40m", "2d": how long the player has had the turn. */
export function heldShort(ms) {
  if (!(ms > 0)) return '';
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
}
/** 0 (just started) .. 1 (18 hours or more): drives the wait colour and the size of the Zzz. */
export const heatOf = (ms) => Math.max(0, Math.min(1, (ms || 0) / (18 * 3600e3)));
/** Calm teal → amber → hot red. */
export function heatColor(t) {
  const hue = t < 0.5 ? 168 - (168 - 42) * (t / 0.5) : 42 - 40 * ((t - 0.5) / 0.5);
  return `hsl(${Math.round(hue)} ${Math.round(62 + 22 * t)}% ${Math.round(62 - 4 * t)}%)`;
}
/** What the nudge button says. A short reason when it can't go. */
export function nudgeLabel(nudge, bug) {
  if (!nudge) return '';
  if (nudge.ok) return bug?.state === 'ok' ? `Send ${bug.name}` : 'Nudge';
  return { sent: 'Nudged ✓', cooldown: 'Nudged ✓', 'no-slack': 'No Slack', bots: 'Bot table', off: 'Slack off' }[nudge.why] || 'Nudge';
}
export const WHY = { sent: 'You already nudged them this turn.', cooldown: 'One nudge an hour per player, per table.', 'no-slack': "They haven't linked Slack.", bots: 'Tables with bots never send Slack messages.', off: 'Slack alerts are switched off.' };
/** The panel's one-line headline. */
export function headline(people, top, who = (n) => n) {
  if (!people.length) return { lead: 'All quiet.', rest: " Nobody's holding anything up." };
  const p = people.find((x) => x.id === top) || people[0];
  const games = p.count === 1 ? 'a game' : `${p.count} games`;
  return p.you ? { lead: 'You', rest: ` are holding up ${games}.`, n: p.count } : { lead: who(p.name), rest: ` is holding up ${games}.`, n: p.count };
}
