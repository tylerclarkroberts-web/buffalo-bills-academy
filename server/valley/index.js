import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { idOf } from '../barn.js';
import { GUIDE_TRIPS } from './offering.js';
import { changeGuide } from './guideSwap.js';
import { Gate } from './access.js';
import { givenName, levelFor, STAGE_CAPS } from '../engine/creatures.js';
import { GameError } from '../engine/game.js';
import { inCamp, LIMIT, regions } from './land.js';
import { medic, species, shipmentValue, drillArmValue } from './catalog.js';
import { validKeepsakes } from './den.js';
import { earnsClearance, firstSurveys, noteTypes, recipes } from './research.js';
import { validNaturalHistory } from './naturalHistory.js';
import { validDinosaurLog } from './dinosaurField.js';
import { validTraces } from './traces.js';
import { validTraining } from './training.js';
import { validTrainers, validTrainerBattle } from './trainers.js';
import { validDiveLog } from './diving.js';
import { validCase } from './mystery.js';
import { validCampaign } from './campaign/index.js';
import { validCollection, validSpecimen } from './expedition.js';
import { lockerFor, validOutfit } from './locker.js';
import { World, newWorld } from './world.js';
import { validOrigin } from './acid.js';

// The office gets a fingerprint for switching partners only. Decisions
// require the actual price quote, first requested at the Follower's reveal.
const scoutToken = token => createHash('sha256').update('scouts:' + token).digest('base64url');

function validSave(doc) {
  const record = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const known = (id) => typeof id === 'string' && Object.hasOwn(species, id);
  // The constructor migrates old journals and may immediately replay a deposit.
  // Check their inputs before either the Barn or the valley can be written.
  const validNotes = (notes) => notes == null || (record(notes) && Object.entries(notes).every(([id, list]) =>
    known(id) && Array.isArray(list) && list.every(k => typeof k === 'string' && Object.hasOwn(noteTypes, k)) &&
    new Set(list).size === list.length
  ));
  const validBait = (n) => n == null || (record(n) && n.kind === 'bait' && typeof n.id === 'string' &&
    typeof n.bait === 'string' && Object.hasOwn(recipes, n.bait) && [n.x, n.z, n.until].every(Number.isFinite));
  const validBurned = (b) => b == null || (record(b) && [b.x, b.z, b.at].every(Number.isFinite) &&
    Math.abs(b.x) <= LIMIT && Math.abs(b.z) <= LIMIT);
  const cargo = a => record(a) && Number.isSafeInteger(a.value) &&
    (a.origin === undefined || (record(a.origin) && validOrigin(a.origin))) &&
    (a.dangerMult === undefined || (Number.isFinite(a.dangerMult) && a.dangerMult >= 1 && a.dangerMult <= 2.5)) &&
    (a.lifetimePartner === undefined || typeof a.lifetimePartner === 'boolean') &&
    (a.drill === undefined || typeof a.drill === 'boolean') && a.value === shipmentValue(a);
  const areas = (list) => Array.isArray(list) && new Set(list).size === list.length &&
    list.every((n) => Number.isInteger(n) && n >= 0 && n < regions.length);
  const stock = bag => record(bag) && Object.values(bag).every(n => Number.isFinite(n) && n >= 0);
  const journal = (h) =>
    record(h) && (doc.version < 6 || stock(h.stock)) &&
    (h.acid == null || (cargo(h.acid) && typeof h.acid.id === 'string' && h.acid.id && typeof h.acid.loaded === 'boolean')) &&
    (h.acidLessons === undefined || (Number.isInteger(h.acidLessons) && h.acidLessons >= 0 && h.acidLessons <= 3)) &&
    (h.lastShipment == null || (record(h.lastShipment) && Number.isFinite(h.lastShipment.at) && Number.isSafeInteger(h.lastShipment.value))) &&
    validBurned(h.burned) &&
    validDinosaurLog(h.dinosaurLog) && validTraces(h) && validTraining(h) && validTrainers(h) && validDiveLog(h.diveLog) &&
    validKeepsakes(h) && validNaturalHistory(h) && validCase(h) && validCampaign(h) && validCollection(h) && validNotes(h.notes) && (h.lead == null || known(h.lead)) &&
    Array.isArray(h.book) && h.book.every(known) &&
    (doc.version < 3 || (
      Array.isArray(h.tagged) && h.tagged.every(known) && record(h.trails) &&
      areas(h.samples) && areas(h.reports) &&
      (h.clearance === undefined || (record(h.clearance) && h.reports.length >= firstSurveys &&
        typeof h.clearance.jar === 'boolean' && typeof h.clearance.guiding === 'boolean'))
    ));
  return (
    record(doc) &&
    [1, 2, 3, 4, 5, 6, 7, 8].includes(doc.version) &&
    (doc.pyramid === undefined || doc.pyramid === 1) &&
    (doc.opened === null || Number.isFinite(doc.opened)) &&
    ['profiles', 'runs', 'pairs', 'rescues'].every((k) => record(doc[k])) &&
    (!doc.admissions || record(doc.admissions)) &&
    Array.isArray(doc.wilds) &&
    Array.isArray(doc.nodes) &&
    Object.values(doc.profiles).every(journal) &&
    doc.wilds.every((w) => record(w) && typeof w.id === 'string' && known(w.species) &&
      (!(w.owner || w.contest || w.aggro) || Number.isFinite(w.level))) &&
    doc.nodes.every(record) &&
    Object.entries(doc.runs).every(([id, p]) =>
      record(p) && p.id === id && Object.hasOwn(doc.profiles, id) && record(p.partner) && validBait(p.lure) &&
      (doc.version < 6 || (stock(p.items) && typeof p.run === 'string' && typeof p.partner.species === 'string' &&
        [p.x, p.z, p.partner.x, p.partner.z, p.partner.level, p.partner.hp].every(Number.isFinite))) &&
      (p.samples == null || areas(p.samples)) &&
      (p.dressing == null || typeof p.dressing === 'boolean') &&
      validBurned(p.burned) &&
      validTrainerBattle(p.trainerBattle) &&
      (p.acid == null || (cargo(p.acid) && !doc.profiles[id].acid)) &&
      (!p.guardian || (record(p.guardian) && p.guardian.id === 'county-' + id &&
        p.guardian.species === 'arthropleura' && p.guardian.county === true && doc.profiles[id].notebook &&
        !doc.profiles[id].countyCatch && [p.guardian.x, p.guardian.z, p.guardian.hp].every(Number.isFinite))) &&
      Array.isArray(p.haul) && p.haul.every((c) => record(c) && known(c.species) && validSpecimen(c.specimen) &&
        (c.county === undefined || (c.county === true && c.species === 'arthropleura' &&
          doc.profiles[id].notebook && !doc.profiles[id].countyCatch && !p.guardian && p.haul.length === 1)))
    )
  );
}

export class Expedition {
  constructor(service, env) {
    this.service = service;
    this.gate = new Gate(env);
    this.open = this.gate.enabled;
    this.tickets = new Map();
    this.clients = new Map();
    this.server = new WebSocketServer({
      noServer: true,
      maxPayload: 2048,
      perMessageDeflate: {
        serverNoContextTakeover: true,
        clientNoContextTakeover: true,
        threshold: 1024,
        zlibDeflateOptions: { level: 3 },
      },
    });
    const { store, barn, now } = service;
    let existing = store.loadDoc('valley', null);
    if (!validSave(existing) && fs.existsSync(path.join(store.dir, 'valley.json'))) {
      existing = null;
      // Never overwrite an unreadable expedition save with a blank valley.
      this.open = false;
      console.error('Shaft 13 sealed: restore the valley save before reopening.');
    }
    const doc = existing || newWorld(null);
    this.world = new World(
      doc,
      now,
      (p) => {
        if (!p.haul.length) return 'Supplies banked.';
        // Checkpoint the arriving pack before the atomic ownership write.
        this.save();
        return barn.depositValley(p.id, p.run, p.haul);
      },
      (id) => barn.siftTailings(id),
      (id, cargo) => {
        // Commit the loaded cart before touching the wallet. A failed payment
        // leaves the canister loaded, safe to send again after reconnecting.
        this.save();
        return service.accounts.recordAcidShipment(store.players[id], cargo.id, drillArmValue(shipmentValue(cargo), cargo.drill));
      },
      service.shop,
      (id) => {
        const player = service.accounts.ensure(store.players[id]);
        if (player.bankroll < medic.fee) return false;
        const draft = { ...player };
        service.accounts.change(draft, -medic.fee, 'heal', 'Shaft 13: Nurse Hikari', { save: false, notify: false });
        store.commitPlayerDrafts([draft]);
        service.accounts.publish(player, draft.txns.at(-1));
        return true;
      },
      (id, battleId, trainer, bornAt) => {
        // Checkpoint the victory before touching the wallet so a crash cannot mint money twice.
        this.save();
        const player = service.accounts.ensure(store.players[id]);
        if (player.mining?.lastTrainerBattle === battleId) {
          return { purse: trainer.purse, xp: trainer.xp, jar: trainer.jar || null, jars: 0 };
        }
        const draft = { ...player, mining: { ...player.mining, lastTrainerBattle: battleId } };
        service.accounts.change(draft, trainer.purse, 'valley-trainer', 'Shaft 13 trainer: ' + trainer.name, { save: false, notify: false });
        store.commitPlayerDrafts([draft]);
        service.accounts.publish(player, draft.txns.at(-1));
        let newLevel = null;
        const pen = barn.doc.pens[id];
        if (pen && pen.stage === 'creature' && !pen.diedAt && (!bornAt || pen.bornAt === bornAt)) {
          const updated = { ...pen, xp: (pen.xp || 0) + trainer.xp };
          barn.commitPen(id, updated);
          newLevel = levelFor(updated.xp, updated.cap);
        }
        let jars = 0;
        if (trainer.jar && trainer.jarCount > 0 && service.shop?.grantWheelItem) {
          for (let i = 0; i < trainer.jarCount; i++) {
            const g = service.shop.grantWheelItem(id, trainer.jar);
            if (g?.granted) jars++;
          }
        }
        return { purse: trainer.purse, xp: trainer.xp, jar: trainer.jar || null, jars, newLevel };
      }
    );
    if (!this.open) return;
    // The Shop has already reconciled outstanding jar receipts. Clear the
    // playtest before the normal resume path can bank a discarded pack.
    // Save the marker with the reset, never against an unreadable or sealed file.
    if (doc.pyramid === undefined) {
      for (const w of doc.wilds) if (w.owner || w.contest || w.aggro) this.world.reset(w);
      Object.assign(doc, { profiles: {}, runs: {}, pairs: {}, rescues: {}, pyramid: 1 });
      delete doc.admissions;
    }
    // All miners start at the pyramid. Gear refunds, legacy bucket
    // settlements and fossil migration wait for the explicit public launch.
    if (this.gate.public) {
      doc.opened ??= now();
      delete doc.admissions;
      this.migrateOnLaunch();
    }
    // A crash after the wallet commit may leave a paid cart in the checkpoint,
    // even if its owner quit camp. Reconcile the receipt without minting money.
    for (const [id, h] of Object.entries(doc.profiles)) {
      if (!h.acid?.loaded) continue;
      const paid = store.players[id]?.mining?.lastAcidShipment;
      if (paid?.id === h.acid.id) {
        h.lastShipment = paid;
        delete h.acid;
      }
    }
    for (const p of Object.values(doc.runs)) {
      if (!p.safe && inCamp(p)) {
        p.dodge = 0;
        this.world.stepMiner(p);
      }
      if (p.safe && !p.acid) this.world.leave(p);
    }
    this.save();
    if (Object.values(doc.runs).some((p) => this.world.active(p))) this.timer = setInterval(() => this.tick(), 50);
  }
  migrateOnLaunch() {
    const { store, barn, mines, now } = this.service;
    for (const [id, shift] of Object.entries(mines.doc.active)) {
      if (String(shift.shaft) === '13' && store.players[id]) mines.settle(store.players[id], shift);
    }
    // Preserve the species, identity and shine of the old hatch queue, including frozen stalls.
    let changed = false;
    for (const id of Object.keys(store.players)) {
      const pens = [...barn.bugs(id), ...barn.farmBugs(id)];
      const used = new Set(pens.map((p) => p.bornAt));
      let at = now();
      for (const pen of pens) {
        if (pen.stage !== 'egg' || !pen.fossil || pen.tailings) continue;
        while (used.has(at)) at--;
        pen.hatchAt = at--;
        barn.hatchIfDue(id, pen, now(), pen !== barn.doc.pens[id] && !pen.farmedAt);
        pen.cap = STAGE_CAPS[0];
        if (pen.farmedAt) pen.farmedAt = now();
        barn.saw(id, pen.species);
        changed = true;
      }
    }
    if (changed) barn.save();
  }
  canEnter() { return this.open; }
  requireAccess(id) {
    if (!this.canEnter(id)) throw new GameError('Shaft 13 is closed for safety.', 403);
  }
  /** Security took them: hang up the live socket. Their run, pack and locker are left alone. */
  kick(id) {
    for (const [token, ticket] of this.tickets) if (ticket.id === id) this.tickets.delete(token);
    this.clients.get(id)?.close(4003, 'Security wants a word');
  }
  forget(id) {
    for (const [token, ticket] of this.tickets) if (ticket.id === id) this.tickets.delete(token);
    this.clients.get(id)?.terminate();
    this.clients.delete(id);
    if (this.world.forget(id)) this.save();
  }
  save() {
    this.service.store.saveDoc('valley', this.world.doc);
    this.world.dirty = false;
  }
  travelBlock(player) {
    const { mines, barn } = this.service,
      id = player.id;
    if (this.world.doc.rescues[id]) return 'The Foreman wants a word.';
    if (mines.doc.active[id]) return 'Finish your shift first.';
    if (mines.guideCare(player)) return 'Visit the nurse at the Bug Center.';
    if (mines.foreman?.pending(id)) return 'Settle up with the Foreman first.';
    // A new trip takes a snapshot of a free, healthy partner. Reconnecting keeps the
    // existing snapshot even if that bug has since entered a farm fight or lost one.
    const run = this.world.players[id];
    if (!run && (player.barnBouts?.open || barn.fights.fightOf(id))) return 'Finish your bout or cancel the posting first.';
    const pen = barn.refresh(id);
    const farmKnockout = !!run && (pen?.faintedIn === 'ring' || pen?.faintedIn === 'circuit');
    if (!barn.standing(pen, { allowFainted: farmKnockout })) return 'Choose a healthy, battle-ready Barn partner.';
    if (run && run.bornAt !== pen.bornAt) return 'Your partner is no longer available. Evacuate the expedition.';
    return '';
  }
  reason(player) {
    return this.travelBlock(player) || (this.service.barn.shaftPaid(player.id) ? '' : 'Speak to the Foreman at Shaft 13 first.');
  }
  // The original partner may be outside the level or species range of
  // the offering. Look it up independently so the miner can switch back.
  guideDuty(player) {
    const { barn } = this.service, id = player.id;
    const duty = barn.doc.guideDuty?.[id];
    if (!duty || barn.whereIs(id, duty.guide) !== 'partner') return null;
    const home = [...barn.bugs(id), ...barn.farmBugs(id)].find(p => idOf(p) === duty.home);
    if (!home) return null;
    return { ...duty, homeName: givenName(home.species, home.name), where: barn.whereIs(id, home),
      ...(barn.doc.pens[id].lifetimePartner ? { spared: true } : {}),
      trips: player.mining?.guideTrips?.[duty.guide] || 0, goal: GUIDE_TRIPS };
  }
  switchGuide(player, body) {
    this.requireAccess(player.id);
    const { barn } = this.service, duty = this.guideDuty(player);
    const reason = this.travelBlock(player);
    if (reason) throw new GameError(reason, 409);
    if (duty) {
      if (body?.bug !== duty.home || body?.partner !== duty.guide || body?.where !== duty.where) {
        throw new GameError('Your guide changed. Check the office before switching back.', 409);
      }
    } else {
      const quote = barn.shaftOffering(player.id);
      const pick = quote.bugs.find(b => b.id === body?.bug);
      if (quote.reason || !pick || pick.blocked || scoutToken(quote.token) !== body?.token || pick.where !== body?.where) {
        throw new GameError('Your Barn changed. Check the scout list again.', 409);
      }
    }
    changeGuide(barn, player.id, body);
    return { ok: true };
  }
  // The office only needs potential guides. Keep the rest of the roster,
  // the price and the final selection rules inside the pyramid.
  scouts(player) {
    const quote = this.offering(player);
    if (quote.paid) return { paid: true, bugs: [] };
    const { partner, guideGoal, token } = quote;
    const reason = quote.reason && (/Rare|spare|pyramid|offering/i.test(quote.reason)
      ? 'Your partner needs backup. Raise another available Barn bug to level 10 or higher.'
      : quote.reason);
    const bugs = reason ? [] : quote.bugs.filter(b => !b.blocked)
      .sort((a,b) => b.trips - a.trips || b.level - a.level)
      .map(({ id, species, name, level, where, trips, rare, shiny, evo, style, variety, botched, spared }) =>
        ({ id, species, name, level, where, trips, rare, shiny, evo, style, variety, botched, ...(spared ? { spared: true } : {}) }));
    return { partner, guideGoal, token: scoutToken(token), reason, bugs };
  }
  offering(player, scout) {
    this.requireAccess(player.id);
    const quote = this.service.barn.shaftOffering(player.id);
    if (!quote.paid) {
      const partner = this.service.barn.doc.pens[player.id], duty = this.guideDuty(player);
      // Bind the review to this descent even when several guides have five trips.
      if (scout !== undefined) quote.token = scoutToken(quote.token + ':' + scout);
      if (partner) quote.partner = { id: idOf(partner), name: givenName(partner.species, partner.name) };
      quote.reason = this.travelBlock(player) || (duty ? 'Switch back to ' + duty.homeName + ' at the office first.' : quote.reason);
    }
    return quote;
  }
  checkDecision(player) {
    this.requireAccess(player.id);
    const barn = this.service.barn;
    if (!barn.shaftPaid(player.id)) {
      const duty = this.guideDuty(player);
      if (duty) throw new GameError('Switch back to ' + duty.homeName + ' at the office first.', 409);
      const reason = this.travelBlock(player);
      if (reason) throw new GameError(reason, 409);
    }
  }
  reviewed(player, body) {
    const quote = this.service.barn.shaftOffering(player.id);
    if (quote.paid) return body;
    const scout = body?.scout;
    const trained = quote.bugs.filter(b => !b.blocked && b.trips >= GUIDE_TRIPS);
    // Older clients without a scout-specific quote are safe only with one possible guide.
    if (trained.length <= 1 && body?.token === quote.token) return body;
    if (body?.token !== scoutToken(quote.token + ':' + scout)) {
      throw new GameError('Your Barn or guide changed. Review the offering again.', 409);
    }
    return { ...body, token: quote.token };
  }
  refuse(player, body) {
    this.checkDecision(player);
    return this.service.barn.refuseShaft(player.id, this.reviewed(player, body));
  }
  offer(player, body) {
    this.checkDecision(player);
    return this.service.barn.offerShaft(player.id, this.reviewed(player, body));
  }
  locker(player) {
    return lockerFor(player.id, this.service.avatars?.info(player), player.mining?.locker);
  }
  office(player) {
    const id = player.id,
      d = this.world.doc,
      visited = !!d.profiles[id];
    if (!this.canEnter(id))
      return {
        open: false,
        resume: !!d.runs[id],
        eligible: false,
        reason: 'Shaft 13 is closed for safety.',
      };
    const duty = this.guideDuty(player), care = this.service.mines.guideCare(player);
    const { barn } = this.service;
    const paid = barn.shaftPaid(id);
    const reason = this.travelBlock(player);
    // Even a temporarily unavailable bug counts toward the Foreman's warning.
    // Farm bugs' hunger clocks are frozen, even during a long absence.
    const strong = pen => pen.stage === 'creature' && levelFor(pen.xp, pen.cap) >= 10;
    const now = barn.now();
    const needsLevelTen = !paid && !barn.bugs(id).some(p => strong(p) && now < barn.deathAt(p)) &&
      !barn.farmBugs(id).some(strong);
    return {
      open: true,
      ...(duty ? { duty } : {}),
      ...(care ? { care } : {}),
      paid,
      needsLevelTen,
      locker: this.locker(player),
      visited,
      countyJar: !d.profiles[id]?.countyCatch,
      surveyJar: d.profiles[id]?.clearance?.jar || earnsClearance(d.profiles[id], d.runs[id]),
      resume: !!d.runs[id],
      rescue: d.rescues[id] && barn.doc.shaftOfferings?.[id]?.betrayed
        ? { ...d.rescues[id], lines: ['Your bug brought you back. Sign here.', ...d.rescues[id].lines.slice(2).filter(line => line.startsWith('Lost '))] }
        : d.rescues[id] || null,
      eligible: paid && !reason,
      reason,
    };
  }
  saveOutfit(player, choices) {
    this.requireAccess(player.id);
    if (!validOutfit(choices)) throw new GameError('Check your locker choices and try again.');
    if (choices.photo && player.avatar?.kind !== 'photo')
      throw new GameError('Your profile photo is missing. Choose a generated face.', 409);
    this.service.accounts.ensure(player);
    const mining = { ...player.mining, locker: choices };
    this.service.store.commitPlayerDrafts([{ ...player, mining }]);
    const locker = this.locker(player);
    const miner = this.world.players[player.id];
    // Publish only after commit. A second tab in the office must not
    // replace a moving or duelling actor in the middle of a fight.
    if (miner?.safe && !miner.duel && !miner.drill) this.world.dressMiner(miner, locker);
    return locker;
  }
  ack(id, receipt) {
    this.requireAccess(id);
    const d = this.world.doc;
    if (d.rescues[id]?.id === receipt) {
      delete d.rescues[id];
      this.save();
    }
  }
  evacuate(id) {
    // The shaft can close mid-trip. Let them reclaim their own
    // partner without granting entry or banking the pack.
    const p = this.world.players[id];
    if (!p) return this.requireAccess(id);
    this.world.leave(p);
    this.save();
    this.clients.get(id)?.close(4001, 'Evacuated');
  }
  ticket(req) {
    this.requireAccess(req.player.id);
    if (!this.gate.public && !req.sessionId) throw new GameError('Sign in first.', 401);
    const reason = this.reason(req.player);
    if (reason) throw new GameError(reason, 409);
    const t = this.service.now();
    for (const [k, a] of this.tickets) if (a.until < t || a.id === req.player.id) this.tickets.delete(k);
    const ticket = randomBytes(32).toString('hex');
    this.tickets.set(ticket, { id: req.player.id, sid: req.sessionId, until: t + 30000 });
    return { ticket, locker: this.locker(req.player) };
  }
  attach(http) {
    http.on('upgrade', (req, socket, head) => {
      if (!this.open || req.url !== '/api/valley/live') return socket.destroy();
      const origin = req.headers.origin;
      if (origin && !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin))
        return socket.destroy();
      this.server.handleUpgrade(req, socket, head, (ws) => this.join(ws));
    });
  }
  valid(a) {
    return this.canEnter(a.id) && !this.detention?.isDetained(a.id) && this.service.barn.shaftPaid(a.id) &&
      (a.sid ? this.service.sessions.lookup(a.sid)?.playerId === a.id : this.gate.public);
  }
  join(ws) {
    ws.on('error', () => ws.terminate());
    const timeout = setTimeout(() => ws.terminate(), 6000);
    timeout.unref();
    ws.once('message', (data) => {
      clearTimeout(timeout);
      try {
        const token = String(data),
          a = this.tickets.get(token);
        this.tickets.delete(token);
        if (!a || a.until < this.service.now() || !this.valid(a)) return ws.close(4003, 'Sign in again');
        const { id } = a,
          { store, barn } = this.service,
          player = store.players[id];
        if (!player || this.reason(player)) return ws.close(4003, 'Check the office');
        const pen = barn.doc.pens[id],
          world = this.world;
        world.clock();
        const fighter = { ...barn.fighter(id, pen), shiny: pen.shiny, bornAt: pen.bornAt, specimen: pen.specimen };
        const { mines } = this.service;
        const pick = { rate: mines.gear(id).rate, chimera: mines.chimera(id) };
        const p = world.connect(id, player.name, fighter, this.service.avatars?.info(player), player.mining?.locker, pick);
        if (!p) return ws.close(4004, 'All eight bunks are occupied');
        // Drill Arm on the evolved partner: same rule the Acid Mines use at clock-in.
        p.drillArm = mines.part(id) === 'drill';
        p.fossilAt = (barn.doc.tailings?.[id] || 0) / 1000;
        this.clients.get(id)?.close(4002, 'Playing in another tab');
        this.clients.set(id, ws);
        ws.auth = a;
        ws.alive = true;
        ws.on('pong', () => (ws.alive = true));
        let messages = 0,
          second = 0;
        ws.on('message', (buf) => {
          if (this.clients.get(id) !== ws || world.players[id] !== p) return;
          if (second !== Math.floor(world.t)) {
            second = Math.floor(world.t);
            messages = 0;
          }
          if (++messages > 65) return;
          let msg;
          try {
            msg = JSON.parse(String(buf));
          } catch {
            return;
          }
          try {
            if (msg?.act === 'compact') {
              ws.lastSent = {};
              return;
            }
            world.action(p, msg);
            // Checkpoint the spent jar and its outcome before another message
            // or inventory read can settle the pending shop debit.
            if (msg?.act === 'capture' && world.dirty) this.save();
            // Keep the one-time Scrip debit and Grapple Gun ownership in the same checkpoint.
            if (msg?.act === 'campaignBuyGear' && msg.gearId === 'grapple-gun' && world.dirty) this.save();
          } catch (e) {
            console.error('Expedition action failed', e);
            ws.close(1011, 'Action interrupted. Rejoin to check your pack.');
          }
        });
        ws.on('close', () => {
          if (this.clients.get(id) !== ws) return;
          this.clients.delete(id);
          world.disconnect(id); // next protected tick flushes the dirty checkpoint
        });
        if (!this.timer) this.timer = setInterval(() => this.tick(), 50);
      } catch (e) {
        console.error('Shaft 13 admission failed', e);
        ws.close(1011, 'Could not enter the valley');
      }
    });
  }
  tick() {
    const world = this.world;
    try {
      world.step();
      if (world.dirty || world.frame % 100 === 0) this.save();
      for (const [id, ws] of this.clients) {
        if (ws.readyState !== 1) continue;
        if (!world.players[id]) {
          // Only the victim receives a final scene, after the loss is saved.
          // Ordinary exits and evacuations use the same close code without it.
          const receipt = world.doc.rescues[id];
          if (receipt) {
            const { id, cause, attacker } = receipt;
            ws.send(JSON.stringify({ rescue: { id, cause, attacker } }));
          }
          ws.close(4001, 'Back to the office');
          continue;
        }
        if (world.frame % 100 === 0) {
          if (!ws.alive || !this.valid(ws.auth)) {
            ws.terminate();
            continue;
          }
          ws.alive = false;
          ws.ping();
        }
        if (world.frame % 2 === 0 && ws.bufferedAmount < 65536) {
          const frame = world.snapshot(world.players[id]);
          if (frame.safe) frame.canPayMedic = this.service.store.players[id].bankroll >= medic.fee;
          // Ordered delivery. Update the cache only when sending a frame so
          // a slow client always receives important changes on the next tick.
          if (ws.lastSent) for (const key of ['home', 'plots']) {
            const encoded = JSON.stringify(frame[key]);
            if (ws.lastSent[key] === encoded) delete frame[key];
            else ws.lastSent[key] = encoded;
          }
          ws.send(JSON.stringify(frame));
        }
      }
      if (!this.clients.size && !Object.values(world.players).some((p) => world.active(p))) {
        clearInterval(this.timer);
        this.timer = null;
        this.save();
      }
    } catch (e) {
      clearInterval(this.timer);
      this.timer = null;
      console.error('Expedition checkpoint failed', e);
      for (const ws of this.clients.values()) ws.close(1011, 'Expedition paused');
    }
  }
  close() {
    clearInterval(this.timer);
    for (const ws of this.server.clients) ws.terminate();
    this.clients.clear();
    this.server.close();
    if (this.open) {
      for (const id of [...this.world.online]) this.world.disconnect(id);
      try {
        this.save();
      } catch (e) {
        console.error('Could not save the valley during shutdown', e);
      }
    }
  }
}
