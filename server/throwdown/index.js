// Thorax Throwdown service: who you can fight as (your own barn bugs, then the whole roster) and your record against the
// CPU. Matches run in the browser on the shared engine (server/throwdown/engine.js); the server only keeps a win/loss
// tally in throwdown.json. Free to play: no buy-in, no bets, no bankroll, no ledger, no XP, no Slack.
import { BY_ID, givenName, levelFor } from '../engine/creatures.js';
import { FIGHTER_IDS, STAGES, CPU_LEVELS, fighterSpec, ARCHETYPE_LABEL } from './engine.js';
import { GUEST_BY_ID } from './fighters.js';

const clean = (v, n = 24) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
export const MAX_OWN = 8;

/** What the select screen shows for one fighter: its name, look and the numbers that matter in a fight. */
export function card(sp, extra = {}) {
  const s = fighterSpec(sp, { level: extra.level || 1 });
  const g = GUEST_BY_ID[s.sp];
  if (g) extra = { guest: true, blurb: g.blurb, ...extra };
  const b = g || BY_ID[s.sp];
  return { sp: s.sp, species: g ? g.species : b.name, name: extra.name || b.name, kind: s.kind, arch: s.arch, archLabel: ARCHETYPE_LABEL[s.arch], jumps: s.jumps + 1,
    power: Math.round(s.dmgMul * 100), speed: Math.round(s.run * 1000), weight: s.weight, moves: s.moves, pal: g ? null : b.look?.pal || null, ...extra };
}

export class Throwdown {
  constructor({ store, barn = null, now = () => Date.now() }) {
    Object.assign(this, { store, barn, now });
    this.doc = store.loadDoc('throwdown', { records: {} }); this.doc.records ||= {};
  }
  save() { this.store.saveDoc('throwdown', this.doc); }

  /** Your barn bugs (partner first, then stalls, then the farm), living and hatched, never STEEZE. */
  mine(p) {
    const out = [];
    try {
      const pens = [...(this.barn?.bugs?.(p.id) || []), ...(this.barn?.farmBugs?.(p.id) || [])];
      for (const pen of pens) {
        if (out.length >= MAX_OWN) break;
        if (!pen?.species || !BY_ID[pen.species] || pen.species === 'steeze' || !pen.bornAt || pen.diedAt || pen.stage === 'dead' || pen.stage === 'egg') continue;
        let style = null; try { style = this.barn.looksOf?.(p.id, pen) || null; } catch { /* plain look */ }
        out.push(card(pen.species, { name: clean(givenName(pen.species, pen.name), 18), level: levelFor(pen.xp || 0, pen.cap), own: true, evo: style?.evo || 0, shiny: !!style?.shiny, variety: style?.variety || null }));
      }
    } catch { /* no barn: roster only */ }
    return out;
  }
  record(p) { const r = this.doc.records[p.id]; return r ? { w: r.w, l: r.l, kos: r.kos, falls: r.falls, best: r.best ?? null } : { w: 0, l: 0, kos: 0, falls: 0, best: null }; }
  view(p) {
    return { mine: this.mine(p), roster: FIGHTER_IDS.map((id) => card(id)), stages: Object.values(STAGES).map((s) => ({ id: s.id, name: s.name, blurb: s.blurb })),
      levels: Object.entries(CPU_LEVELS).map(([id, l]) => ({ id: Number(id), name: l.name })), record: this.record(p) };
  }
  /** A finished match against the CPU, as the browser saw it. Only a tally: it moves nothing else. */
  result(p, body = {}) {
    const r = this.doc.records[p.id] ||= { w: 0, l: 0, kos: 0, falls: 0, best: null, at: 0 };
    if (this.now() - (r.at || 0) < 15000) return { record: this.record(p), saved: false }; // a match takes longer than this
    const won = body.won === true;
    r.w += won ? 1 : 0; r.l += won ? 0 : 1;
    r.kos += int(body.kos, 0, 20); r.falls += int(body.falls, 0, 20);
    const secs = int(body.secs, 0, 600);
    if (won && secs > 0 && (r.best == null || secs < r.best)) r.best = secs;
    r.at = this.now();
    this.save();
    return { record: this.record(p), saved: true };
  }
  mount(api, needPlayer, wrap) {
    api.get('/throwdown', needPlayer, wrap((req) => this.view(req.player)));
    api.post('/throwdown/result', needPlayer, wrap((req) => this.result(req.player, req.body || {})));
  }
}
