// The home-screen bonus: ONE time per player, $1,000 of play money plus 10 smokes (the same cigarette count Calhoun
// takes, see server/npcMiners.js), for adding the site to the home screen AND getting a first push notification there.
//
// How a grant is earned (nothing is granted by asking for it):
//   1. In the installed app the player taps "Notify me" and subscribes; the server records the subscription with the
//      page's "I am running standalone" flag, and pushes one welcome notification carrying a secret one-use nonce.
//   2. The service worker, on receiving that push inside the installed app, shows it and POSTs the nonce back (/api/push/ack).
//      Only a real delivery through the browser vendor's push service can bring that nonce to the device.
//   3. The ack is accepted once, within 15 minutes, only if the nonce is unused, was issued to this player and device,
//      and the app reported standalone mode at both subscribe time and ack time. Then, once ever, the claim is paid.
//
// MONEY: the claim row is written to disk BEFORE money moves, then accounts.change(p, 1000, 'install-bonus', '... [install-v1]')
// posts it through the normal bankroll path (a txn in the player's history plus the BBA ledger line, so the last ledger
// balance still equals the bankroll). A restart between the two is repaired by reconcile(), which pays only if no txn with
// that claim's code exists. The claim row means a second grant is impossible: one per account, one per device, the
// nonce is spent first, and the cigarettes are marked done before they are added (so a crash can only underpay).
// Nothing here touches betting, odds or any game's money.
import crypto from 'node:crypto';

export const BONUS = { cash: 1000, smokes: 10, code: 'install-v1', type: 'install-bonus', ttlMs: 15 * 60 * 1000 };
const NOTE = 'Home-screen bonus: first push notification delivered';

export class InstallBonus {
  constructor({ store, accounts, npcs, now }) {
    this.store = store; this.accounts = accounts; this.npcs = npcs; this.now = now;
    this.doc = store.loadDoc('install-bonus', { claims: {}, devices: {}, nonces: {} });
    this.doc.claims ||= {}; this.doc.devices ||= {}; this.doc.nonces ||= {};
  }
  save() { this.store.saveDoc('install-bonus', this.doc); }
  /** Real accounts only (Google or password): no guests, bots or hidden players. */
  eligible(p) { return !!p && !!(p.google || p.login) && !p.hidden && !p.bot; }
  claimed(pid) { return !!this.doc.claims[pid]; }
  /** 'claimed' | 'available' | 'unavailable' (not a real account), for the settings and the invite. */
  status(p) { return this.claimed(p.id) ? 'claimed' : this.eligible(p) ? 'available' : 'unavailable'; }

  /**
   * Start a bonus attempt for one subscribed device: returns the nonce to put in the welcome push, or null when this
   * player has claimed already, the device was used for a claim by anyone, or the player is not eligible.
   */
  issue(p, deviceId, standalone) {
    if (!standalone || !this.eligible(p) || this.claimed(p.id) || this.doc.devices[deviceId]) return null;
    const now = this.now();
    for (const [n, r] of Object.entries(this.doc.nonces)) if (r.exp < now || r.pid === p.id) delete this.doc.nonces[n]; // one live attempt per player
    const nonce = crypto.randomBytes(18).toString('base64url');
    this.doc.nonces[nonce] = { pid: p.id, device: deviceId, exp: now + BONUS.ttlMs };
    this.save();
    return nonce;
  }

  /** The service worker's ack. Returns { granted, cash, smokes } or { granted:false, reason }. Never throws. */
  ack(nonce, standalone) {
    const n = typeof nonce === 'string' ? this.doc.nonces[nonce] : null;
    if (!n) return { granted: false, reason: 'unknown' };
    delete this.doc.nonces[nonce]; this.save(); // spent whatever happens next: a replay finds nothing
    const p = this.store.players[n.pid];
    if (n.exp < this.now()) return { granted: false, reason: 'expired' };
    if (standalone !== true) return { granted: false, reason: 'not_installed' };
    return this.pay(p, n.device);
  }

  pay(p, deviceId) {
    if (!this.eligible(p) || this.claimed(p.id) || this.doc.devices[deviceId]) return { granted: false, reason: 'already' };
    const c = this.doc.claims[p.id] = { at: this.now(), code: BONUS.code, device: deviceId, cash: BONUS.cash, smokes: BONUS.smokes, cashDone: false, smokesDone: false };
    this.doc.devices[deviceId] = p.id;
    this.save(); // the claim is on disk BEFORE anything is paid
    this.payCash(p, c);
    this.paySmokes(p, c);
    this.save();
    return { granted: true, cash: BONUS.cash, smokes: BONUS.smokes };
  }
  payCash(p, c) {
    if (c.cashDone) return;
    if ((p.txns || []).some((x) => x.type === BONUS.type && String(x.note).includes(`[${c.code}]`))) { c.cashDone = true; return; }
    try { this.accounts.change(p, c.cash, BONUS.type, `${NOTE} [${c.code}]`); c.cashDone = true; } catch (e) { console.error('[install-bonus] cash', e.message); }
  }
  paySmokes(p, c) {
    if (c.smokesDone) return;
    c.smokesDone = true; this.save(); // marked first: a crash now underpays the smokes, it can never pay them twice
    try { this.npcs.grantSmokes(p.id, c.smokes); } catch (e) { c.smokesDone = false; console.error('[install-bonus] smokes', e.message); }
  }
  /** On boot: a claim whose money never landed (a crash between the claim and the ledger line) is paid now, once. */
  reconcile() {
    let dirty = false;
    for (const [pid, c] of Object.entries(this.doc.claims)) {
      const p = this.store.players[pid]; if (!p || c.cashDone) continue;
      this.payCash(p, c); dirty = true;
    }
    if (dirty) this.save();
  }
}
