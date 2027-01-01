// Express app: JSON API under /api, live updates via Server-Sent Events, and the built React app.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GameError, recordTableMoment } from './engine/game.js';
import { Tourney } from './tourney.js';
import { BUGS, givenName } from './engine/bugs.js';
import { PokerService } from './service.js';
import { setupAuth, Sessions, authConfig } from './auth.js';
import { Expedition } from './valley/index.js';
import { Mines } from './mines.js';
import { Bunkmanji } from './bunkmanji.js';
import { NpcMiners } from './npcMiners.js';
import { MazodeChase } from './mazodeChase.js';
import { mineDay, dailyLayout } from './engine/daily-maze.js';
import { Foreman } from './foreman.js';
import { isPhoneRequest } from './foremanTyping.js';
/** A phone, from the request itself (client hint or User-Agent), for the Foreman's temporary phone pace. */
const phoneOf = (req) => isPhoneRequest({ ua: req.get('user-agent') || '', chMobile: req.get('sec-ch-ua-mobile') || '' });
import { migrateFirstChimera } from './chimeraMigration.js';
import { migrateKrampusPardon } from './krampusPardon.js';
import { migrateHeesheeQuitPardon } from './heesheeQuitPardon.js';
import { migrateDec24PromptnessRestore } from './promptnessDec24Restore.js';
import { xpFor } from './engine/creatures.js';
import { creditGearRefunds } from './gearRefund.js';
import { BattleLog, BATTLE_TYPES } from './battles.js';
import { Barn, strongestTrainers } from './barn.js';
import { backfillMoneyTotals } from './moneyTotals.js';
import { tableNets, earningsOf, gameBoard, bugStats, hasBugActivity } from './gameBoards.js';
import { Trades } from './trades.js';
import { Circuit, isCircuitFoe } from './circuit.js';
import { pacer } from './apiPace.js';
import { Detention, mountDetention } from './detention.js';
import { Shop, SMOKE } from './shop.js';
import { Briefcase } from './briefcase.js';
import { Calhoun } from './calhoun.js';
import { ITEM } from './catalog/index.js';
import { Fawn } from './fawn.js';
import { Monorail } from './monorail.js';
import { Foff } from './foff.js';
import { Slots, SLOTS } from './slots/index.js';
import { HobbitHoleSlots } from './slots/hobbitHole.js';
import { KyleLamaniteSlots } from './slots/kyleLamanite.js';
import { SlotsEngagement } from './slots/engagement.js';
import { SlotsFun } from './slots/fun.js';
import { Blackjack } from './blackjack/index.js';
import { Scum, LIMITS as LIMITS_SCUM } from './scum/index.js';
import { Avatars } from './avatars.js';
import { PokerBoard } from './pokerBoard.js';
import { WatchStipends } from './watchStipends.js';
import { RareHands } from './rareHands.js';
import { HoofSocial, FeedError, HOOF_SOCIAL_LIVE } from './hoofSocial.js';
import { PRIVACY_HTML, TERMS_HTML } from './legal.js';
import { Market } from './market.js';
import { cents } from './accounts.js';
import { canonicalRedirect } from './canonical.js';
import { verifyPassword } from './passwords.js';
import { SlackClient, SlackAlerts, tableHasBots } from './slack.js';
import { SlackRareHands } from './slackRareHands.js';
import { DEFAULT_ACADEMY_CHANNEL } from './wanted.js';
import { createMailer } from './mailer.js';
import { createPusher } from './push.js';
import { TurnAlerts } from './turnAlerts.js';
import { InstallBonus } from './installBonus.js';
import { LeprechaunGold } from './leprechaunGold.js';
import { notePage } from './emailTemplate.js';
import { TurnNudges } from './whoseTurn.js';
import { tableOpenGames, rememberOpenGameInvite } from './openGames.js';
import { joinAllPlan, joinAllOpen } from './joinAllOpen.js';
import { openGameChallenges } from './openGameChallenges.js';
import { cheapestBuyIn, isBroke as brokeCheck, bustedAndBroke } from './broke.js';
import { Conquest, mountConquest } from './conquest.js';
import { Rooms } from './rooms.js';
import { Pvp, PVP } from './pvp.js';
import { ElHalo } from './elhalo/index.js';
import { Bichos, bichosTurns } from './bichos/index.js';
import { Colonia } from './colonia/index.js';
import { Throwdown } from './throwdown/index.js';
import { Party, partyTurns, partyMinigameFor } from './party/index.js';
import { loadCast } from './party/cast.js';
import { partyGate } from './party/gate.js';
import { Telemetry, watchBlackjack } from './admin/telemetry.js';
import { Geo } from './admin/geo.js';
import { adminConfig, isAdmin, isAdminPlayer, mountAdmin } from './admin/index.js';
import { dataFiles } from './admin/report.js';
import { UsageLog } from './admin/usage.js';
import { listTurns, registerTurnSource, scumSource, sortTurns } from './turns.js';
import { WantedShame, SAMPLE_NAME } from './wanted.js';
import { PromptnessBonus } from './promptness-bonus.js';
import { PokerStatus } from './pokerStatus.js';
import { applyHtmlMeta } from './pageMeta.js';
import { robotsTxt, sitemapXml } from './crawlers.js';
import { injectEventThemeScript } from './engine/event-theme.js';

export function createApp({ dataDir, staticDir, now, env = process.env, devLogin, fetchImpl, geoFetch, marketSources, randInt, scareInt, poolInt, vein, eggInt, foremanInt, snapshots, dealerFile, authLimits, slackFetch, slackRetryMs, slackSendRetryMs, emailFetch, pushSend, turnAlertGrace, botDelayScale, conquestFetch, conquestPollMs, pvpInt, leprechaun, apiPacing = now === undefined ? {} : null } = {}) {
  const service = new PokerService({ dataDir, now });
  const tourney = new Tourney(service);
  const config = authConfig(env);
  if (devLogin !== undefined) config.devLogin = devLogin;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(canonicalRedirect({ publicUrl: env.PUBLIC_URL, extraHosts: (env.REDIRECT_HOSTS || '').split(',').map((h) => h.trim()) }));
  const smallJson = express.json({ limit: '16kb' });
  const avatarJson = express.json({ limit: '260kb' });
  const fightJson = express.json({ limit: '200kb' }); // a whole fight's input log
  app.use((req, res, next) => (req.path === '/api/me/avatar' ? avatarJson : /^\/api\/tables\/[^/]+\/fight\/(submit|stream)$/.test(req.path) ? fightJson : smallJson)(req, res, next));

  const sessions = new Sessions({ store: service.store, now: service.now });
  // v74 admin dashboard: visits, IPs, devices and a full money ledger from here on (server/admin/)
  const telemetry = new Telemetry({ store: service.store, now: service.now });
  const usageLog = new UsageLog({ store: service.store, now: service.now }); // the Usage tab's page views and foreground time (usage-YYYY-MM.json)
  service.accounts.onLog = (p, e) => telemetry.ledger(p, e);
  const adminCfg = adminConfig(env, service.store.dir);
  const { middleware: auth, googleOn } = setupAuth(app, { service, sessions, config, fetchImpl, limits: authLimits,
    onLogin: (req, p, how) => telemetry.login(req, p, how), onLogout: (req, id) => telemetry.logout(req, id) });
  const conquest = new Conquest({ service, sessions, env, fetchImpl: conquestFetch || fetchImpl, pollMs: conquestPollMs });
  service.conquest = conquest;
  const accounts = service.accounts;
  // test hooks (local dev server only, never with DEV_LOGIN off): a short incubation and an egg in every shift, for the e2e
  const barnTest = !!config.devLogin;
  if (botDelayScale !== undefined) service.bots.delayScale = botDelayScale;
  else if (barnTest && env.BOT_DELAY_SCALE) service.bots.delayScale = Math.max(0, Number(env.BOT_DELAY_SCALE) || 0); // e2e only: quicker bots
  const barn = new Barn({ store: service.store, accounts, now: service.now, incubateMs: barnTest ? env.BARN_INCUBATE_MS : undefined, forceEgg: barnTest && env.BARN_TEST_EGG === '1', startXp: barnTest ? env.BARN_TEST_XP : 0, starveMs: barnTest ? env.BARN_TEST_STARVE_MS : undefined, eggInt });
  barn.battleLog = new BattleLog({ store: service.store, now: service.now }); // every finished bug fight, for the leaderboard
  const circuit = new Circuit({ store: service.store, barn, accounts, now: service.now }); // its fights run on the Barn's ring clock (pvp's sweep)
  const foreman = new Foreman({ store: service.store, barn, accounts, now: service.now, randInt: foremanInt, mobileTypingUntil: env.MOBILE_TYPING_UNTIL });
  // v79 test hook (dev login only): MINE_TEST_TIER=1..5 makes every day that tier, for screenshots of each difficulty.
  const mineTier = barnTest && Number(env.MINE_TEST_TIER) >= 1 && Number(env.MINE_TEST_TIER) <= 5 ? Number(env.MINE_TEST_TIER) : null;
  const mines = new Mines({ store: service.store, accounts, now: service.now, randInt, scareInt, poolInt, vein, barn, foreman,
    shaft13Open: false, forceFossil: barnTest && env.MINE_TEST_FOSSIL === '1',
    // New miners' first ten clock-ins go to the training shaft (engine/training-shaft.js). MINE_TRAINING=0 turns it off: for tests that need a brand-new account in the real Shaft 7.
    training: env.MINE_TRAINING !== '0',
    // Half of ordinary Shaft 7 shifts are quiet: no visitors or wild bugs (mines.js, quietRoll). MINE_QUIET=0 turns it off, for tests that need an encounter.
    quiet: env.MINE_QUIET !== '0',
    ...(mineTier ? { layout: (now, shaft) => dailyLayout(mineDay(now), mineTier, shaft) } : {}) });
  // e2e only (dev login): MINE_TEST_TAMPERER=1|2 sends that tamperer on every shift, 0 never.
  if (barnTest && ['0', '1', '2'].includes(env.MINE_TEST_TAMPERER)) mines.tampererForce = env.MINE_TEST_TAMPERER === '0' ? false : Number(env.MINE_TEST_TAMPERER);
  const bunkmanji = new Bunkmanji({ store: service.store, now: service.now }); // the board game buried in the mines
  // Security's Back Room: proof of bots locks play until the player escapes (server/detention.js). Browser-automation checks run
  // on the live Fly machine only, so tests and local e2e browsers (which are automation) are left alone.
  const detention = new Detention({ store: service.store, now: service.now, exempt: (p) => isAdminPlayer(p, adminCfg), automation: !config.devLogin && !!env.FLY_APP_NAME });
  mines.bunkmanji = bunkmanji;
  const avatars = new Avatars({ dir: service.store.dir, store: service.store, now: service.now });
  service.avatars = avatars;
  // v34: the General Store. Avatars carry what you wear; the barn reads bug looks, toy and gear bonuses from it.
  const shop = new Shop({ store: service.store, accounts, barn, now: service.now });
  const calhoun = new Calhoun({ shop, now: service.now }); // the cricket in the chair (server/calhoun.js)
  circuit.shop = shop; // jars for the circuit's wild bugs
  mines.owned = (id) => shop.doc.inv[id]?.own;
  mines.shop = shop;
  const npcs = new NpcMiners({ store: service.store, mines, now: service.now }); // the old-timers down the mine
  mines.npcs = npcs;
  calhoun.npcs = npcs; // Calhoun takes the smokes you bummed off them
  const mazode = new MazodeChase({ store: service.store, mines, now: service.now }); // chasing the Heeshee Mazode for your bug
  mines.chase = mazode;
  barn.mines = mines; // so a mid-shift steal is visible to barn/circuit fight gates
  const trades = new Trades({ store: service.store, accounts, barn, now: service.now }); // the trading post: bugs and cash between players
  barn.foreman = foreman; // in-game Foreman notes (stall-price credit, etc.) show on the barn and in /me
  const fawn = new Fawn({ store: service.store, accounts, shop, now: service.now });
  const monorail = new Monorail({ store: service.store, accounts, now: service.now });
  // v71: the shared daily mine. Test hook (dev login + PVP_TEST=1 only): skip the greenhorn rules for the two-browser e2e.
  if (barnTest && env.PVP_TEST === '1') { PVP.minShifts = 0; PVP.minAgeMs = 0; if (env.PVP_TEST_GRACE_MS) PVP.graceMs = Math.max(0, Number(env.PVP_TEST_GRACE_MS) || 0); }
  // e2e only (dev login + GYM_TEST_RAGE=1): a juiced bug's roid rage always goes off, so the screenshot can show it
  const pvp = new Pvp({ store: service.store, accounts, mines, shop, barn, avatars, now: service.now, randInt: pvpInt, rageInt: barnTest && env.GYM_TEST_RAGE === '1' ? () => 0 : undefined });
  // A pickaxe hit only counts from where the server last had you (pvp's checked heartbeat), right up against the old-timer.
  npcs.pose = (playerId, shiftId) => { const pr = pvp.presence.get(playerId); return pr && pr.shiftId === shiftId && service.now() - pr.at < PVP.staleMs ? { x: pr.x, y: pr.y } : null; };
  mines.pose = npcs.pose;
  mines.inMoria = (playerId, shiftId) => pvp.enteredMoriaDoor(playerId, shiftId);
  // The Heeshee chase reads the same checked position, with when it was taken (the hit is judged against where it was then).
  mazode.pose = (playerId, shiftId) => { const pr = pvp.presence.get(playerId); return pr && pr.shiftId === shiftId && service.now() - pr.at < PVP.staleMs ? { x: pr.x, y: pr.y, at: pr.at } : null; };
  const pvpSweep = setInterval(() => { try { pvp.sweep(); } catch (e) { console.error('[pvp] sweep', e); } }, 1000);
  pvpSweep.unref?.();
  const foff = new Foff({ store: service.store, accounts, shop, avatars, now: service.now });
  avatars.wearOf = (id) => shop.wearOf(id);
  // The Roly Polyex: the poker leaderboard's top spot (server/pokerBoard.js). Checked after every finished hand and at boot.
  const pokerBoard = new PokerBoard({ store: service.store, now: service.now, eligible: (p) => typeof p.bankroll === 'number' && (googleOn ? !!(p.google || p.login) : true) });
  pokerBoard.avatarOf = (p) => avatars.info(p);
  barn.avatarOf = (p) => avatars.info(p); // the Ring shows each friend's face
  avatars.watchOf = (id) => pokerBoard.watchKind(id);
  service.pokerBoard = pokerBoard;
  service.onHandsRecorded = () => { pokerBoard.update(); try { if (watchStipends.live && watchStipends.syncHolds(service.now())) watchStipends.save(); } catch (e) { console.error('[watch-stipends] sync', e?.message || e); } };
  pokerBoard.update();
  // Watch stipends: daily pay and weekly hold bonuses for the three watch holders (server/watchStipends.js).
  const watchStipends = new WatchStipends({ store: service.store, accounts, board: pokerBoard, now: service.now });
  service.watchStipends = watchStipends;
  watchStipends.start();
  // The Rare Hand leaderboard (server/rareHands.js): backfills from every table's saved history at boot, then keeps up
  // after each table change, and writes what it finds to rare-hands.json so rolled-over logs never lose a rare hand.
  const rareHands = new RareHands({ store: service.store, now: service.now, eligible: (p) => typeof p.bankroll === 'number' && (googleOn ? !!(p.google || p.login) : true) });
  rareHands.avatarOf = (p) => avatars.info(p);
  service.rareHands = rareHands;
  barn.styleOf = (id, bug) => shop.bugStyle(id, bug);
  service.shop = shop;
  const briefcase = new Briefcase({ shop, npcs, barn, now: service.now }); // read-only inventory for /briefcase

  // Progressive jackpots: SLOTS_TEST_JACKPOT=mini|major|grand forces a win every spin (off: never), dev login only.
  const jackpotForce = barnTest && ['mini', 'major', 'grand', 'off'].includes(env.SLOTS_TEST_JACKPOT) ? env.SLOTS_TEST_JACKPOT : null;
  // v39 slots. SLOTS_TEST_FORCE (toot|stash|free) is honoured only with dev login, for the e2e recording.
  // Display-only slots bookkeeping (biggest hit tonight + session recap). Never moves money.
  const slotsFun = new SlotsFun({ store: service.store, now: service.now });
  service.slotsFun = slotsFun;
  // SLOTS_TEST_WIN_X / HOBBIT_SLOTS_WIN_X (small|nice|big|huge|mega|none or a number/range) draw real spins until one
  // lands in that win band, for local QA of the win celebrations. Dev login only; never in production.
  const slotsForceX = barnTest && env.SLOTS_TEST_WIN_X ? String(env.SLOTS_TEST_WIN_X) : null;
  const hobbitForceX = barnTest && env.HOBBIT_SLOTS_WIN_X ? String(env.HOBBIT_SLOTS_WIN_X) : null;
  const slots = new Slots({ store: service.store, accounts, now: service.now, jackpotForce, force: barnTest && ['toot', 'stash', 'free'].includes(env.SLOTS_TEST_FORCE) ? env.SLOTS_TEST_FORCE : null, fun: slotsFun, forceX: slotsForceX });
  service.slots = slots;
  const hobbitSlots = new HobbitHoleSlots({ store: service.store, accounts, now: service.now, jackpotForce, force: barnTest && ['cheapRent', 'fiveInOneBed', 'fiveFull'].includes(env.HOBBIT_SLOTS_FORCE) ? env.HOBBIT_SLOTS_FORCE : null, fun: slotsFun, forceX: hobbitForceX });
  service.hobbitSlots = hobbitSlots;
  const kyleSlots = new KyleLamaniteSlots({ store: service.store, accounts, now: service.now, jackpotForce, force: barnTest && ['wildCharge', 'rebukeMystery', 'hoardPick', 'holdSpin', 'freeSpins'].includes(env.KYLE_SLOTS_FORCE) ? env.KYLE_SLOTS_FORCE : null, fun: slotsFun, forceX: slotsForceX });
  service.kyleSlots = kyleSlots;
  // v44 blackjack (play money). BJ_TICK_MS=0 disables the clock (tests drive it).
  const bj = new Blackjack({ store: service.store, accounts, getPlayer: (id) => service.getPlayer(id), now: service.now, tickMs: env.BJ_TICK_MS !== undefined ? Number(env.BJ_TICK_MS) : 1000, avatars, barn });
  service.blackjack = bj;
  // Async Scum (play for pride; no money). SCUM_TICK_MS=0 / SCUM_BOT_MS let tests drive the clock and the bots.
  const scum = new Scum({ store: service.store, getPlayer: (id) => service.getPlayer(id), now: service.now, tickMs: env.SCUM_TICK_MS !== undefined ? Number(env.SCUM_TICK_MS) : 1000, botMs: env.SCUM_BOT_MS !== undefined ? Number(env.SCUM_BOT_MS) : 1400, avatars, barn, accounts, payouts: env.SCUM_PAYOUTS !== '0' });
  service.scum = scum;
  const unregisterScumTurns = registerTurnSource(scumSource(scum));
  // Bichos (free artillery with your bugs; 24-hour goes). BICHOS_TICK_MS=0 lets tests drive the clock.
  const bichos = new Bichos({ store: service.store, now: service.now, barn, accounts: service.accounts, tickMs: env.BICHOS_TICK_MS !== undefined ? Number(env.BICHOS_TICK_MS) : 30000 });
  service.bichos = bichos;
  const unregisterBichosTurns = registerTurnSource({ game: 'bichos', list: (player) => Object.values(bichos.doc.tables).flatMap((t) => bichosTurns(t, service.now()).filter((f) => f.playerId === player.id)
    .map((f) => ({ code: t.code, name: t.name, path: `/bichos/${t.code}`, action: 'play', waitingSince: f.turnStart || 0, deadline: f.deadline }))) });
  // Hoedown (party board with mini games; optional play-money buy-in and side bets). PARTY_TICK_MS=0 lets tests drive the clock.
  const party = new Party({ store: service.store, accounts, barn, avatars, now: service.now, cast: loadCast(env), tickMs: env.PARTY_TICK_MS !== undefined ? Number(env.PARTY_TICK_MS) : 5000 });
  service.party = party;
  const partyOk = partyGate(env.PARTY_ALLOWLIST === undefined && config.devLogin ? { PARTY_ALLOWLIST: '*' } : env); // private testing: everyone else gets 404s and never hears of it
  service.partyOk = partyOk;
  if (barnTest && Number(env.SLOTS_TEST_GAP_MS) >= 0 && env.SLOTS_TEST_GAP_MS) SLOTS.minGapMs = Number(env.SLOTS_TEST_GAP_MS); // e2e only: quicker API spins
  const market = new Market({ store: service.store, accounts, now: service.now, fetchImpl, sources: marketSources, snapshots: snapshots ?? (env.NODE_ENV === 'production' && !marketSources) });
  service.market = market; service.mines = mines; service.pvp = pvp; service.barn = barn; service.trades = trades; service.circuit = circuit; service.sessions = sessions;
  try {
    const mig = mines.migrateHeesheeSteals();
    if (mig.activeStolen || mig.stamped) console.log('[heeshee] mid-shift steals', mig);
  } catch (e) { console.error('[heeshee] migrate', e); }
  try {
    const done = migrateFirstChimera({ store: service.store, barn, foreman, now: service.now });
    if (!done.skipped) console.log('[chimera] first pick', done);
  } catch (e) { console.error('[chimera] migrate', e); }
  try {
    const krampus = migrateKrampusPardon({ store: service.store, foreman, now: service.now });
    if (!krampus.skipped) console.log('[krampus] kyle pardon', krampus);
  } catch (e) { console.error('[krampus] migrate', e); }
  try {
    const heesheeQuit = migrateHeesheeQuitPardon({ store: service.store, foreman, now: service.now });
    if (!heesheeQuit.skipped) console.log('[heeshee-quit] kyle pardon', heesheeQuit);
  } catch (e) { console.error('[heeshee-quit] migrate', e); }
  try {
    const filled = barn.battleLog.backfill({ players: service.store.players, barn, pvp });
    if (!filled.skipped && (filled.entries || filled.players)) console.log(`[battles] backfilled ${filled.entries} fights for ${filled.players} players`);
  } catch (e) { console.error('[battles] backfill', e); }
  // Circuit rematches logged before they stopped counting come off the board once (server/battles.js). Deletes nothing.
  try {
    const voided = barn.battleLog.voidCircuitRepeats(isCircuitFoe);
    if (!voided.skipped) console.log(`[battles] circuit rematches left off the board: ${voided.voided} fights, ${voided.players} players`);
  } catch (e) { console.error('[battles] circuit rematches', e); }
  try {
    const { credited } = creditGearRefunds({ store: service.store, accounts, now: service.now });
    if (credited.length) console.log('[gear-refund]', credited.map((c) => `${c.name} +$${c.amount}`).join(', '));
  } catch (e) { console.error('[gear-refund]', e); }
  const guestAllowed = config.allowGuest;
  const slack = new SlackAlerts({ service, publicUrl: env.PUBLIC_URL || 'https://buffalobillsacademy.com',
    client: new SlackClient({ token: env.SLACK_BOT_TOKEN, baseUrl: env.SLACK_API_URL || undefined, fetchImpl: slackFetch || fetchImpl || globalThis.fetch, retryDelayMs: slackRetryMs ?? 1500 }), ...(slackSendRetryMs ? { retryMs: slackSendRetryMs } : {}) });
  service.slack = slack;
  const slotsEngagement = new SlotsEngagement({
    store: service.store,
    now: service.now,
    slackClient: slack.client,
    channel: env.SLACK_ACADEMY_CHANNEL,
    publicUrl: env.PUBLIC_URL || 'https://buffalobillsacademy.com',
    env,
    forceSecret: barnTest ? (env.SLOTS_TEST_SECRET === '1' ? 'on' : env.SLOTS_TEST_SECRET === 'off' ? 'off' : null) : null,
  });
  slots.engagement = slotsEngagement;
  hobbitSlots.engagement = slotsEngagement;
  kyleSlots.engagement = slotsEngagement;
  service.slotsEngagement = slotsEngagement;
  // Turn alerts by email and web push (server/turnAlerts.js): beside Slack, same hooks, each channel a no-op without its key.
  const publicUrl = env.PUBLIC_URL || 'https://buffalobillsacademy.com';
  const mailer = createMailer({ env, fetchImpl: emailFetch || fetchImpl || globalThis.fetch });
  const pusher = createPusher({ env, publicUrl, sendImpl: pushSend });
  const installBonus = new InstallBonus({ store: service.store, accounts, npcs, now: service.now });
  installBonus.reconcile(); // a home-screen bonus claimed just before a crash is finished once (never doubled)
  const alerts = new TurnAlerts({ service, mailer, pusher, bonus: installBonus, publicUrl, ...(turnAlertGrace ? { grace: turnAlertGrace } : {}),
    allowGame: (p, game) => game !== 'party' || partyOk.can(p),
    tables: { bj: () => Object.values(bj.doc?.tables || {}), scum: () => Object.values(scum.doc?.tables || {}), bichos: () => Object.values(bichos.doc?.tables || {}), colonia: () => Object.values(colonia.doc?.tables || {}), party: () => Object.values(party.doc?.tables || {}) } });
  service.alerts = alerts;
  // Leprechaun Gold (Dec 22-23, 2026). A test that fakes pushes leaves the event off unless it asks for it.
  const goldOpts = leprechaun === undefined ? (pushSend ? null : {}) : leprechaun;
  const gold = new LeprechaunGold({ service, accounts, pusher, ...(goldOpts || {}), enabled: !!goldOpts });
  service.leprechaun = gold;
  const challengeOpen = (id) => barn.doc.challenges.some((c) => c.id === id) || barn.doc.playerChallenges.some((c) => c.id === id);
  alerts.challengeOpen = challengeOpen;
  alerts.fightHeld = (id) => { const fight = barn.fights.get(id); return !!fight && barn.fights.held(fight); };
  service.onTableChanged = (t, actorId) => { slack.tableChanged(t, actorId); alerts.observe('holdem', t, actorId); };
  const slackRareHands = new SlackRareHands({ store: service.store, client: slack.client, channel: String(env.SLACK_ACADEMY_CHANNEL || '').trim() || DEFAULT_ACADEMY_CHANNEL,
    publicUrl, hasBots: tableHasBots });
  service.slackRareHands = slackRareHands;
  service.onTableChanged = ((prev) => (t, actorId) => { prev?.(t, actorId); rareHands.onTable(t); slackRareHands.onTable(t); })(service.onTableChanged);
  // The Hold'em highlights feed (server/hoofSocial.js): big wins and losses from the last few hours, with reactions and comments.
  const hoofSocial = new HoofSocial({ store: service.store, now: service.now, live: HOOF_SOCIAL_LIVE });
  hoofSocial.avatarOf = (p) => avatars.info(p);
  service.hoofSocial = hoofSocial;
  service.onTableChanged = ((prev) => (t, actorId) => { prev?.(t, actorId); hoofSocial.onTable(t); })(service.onTableChanged);
  barn.onChallenge = (facts) => { slack.challenged(facts); alerts.challenged(facts); };
  barn.onAccepted = (facts) => { slack.accepted(facts); alerts.accepted(facts); };
  barn.onWaiting = (facts) => { slack.waiting(facts); alerts.waiting(facts); };
  slack.challengeOpen = challengeOpen;
  // v48: blackjack turn DMs (same opt-in, dedupe, reminders, retries as poker)
  slack.bjSource = { all: () => Object.values(bj.doc?.tables || {}) };
  bj.onChange = (t, actorId) => { slack.bjChanged(t, actorId); alerts.observe('bj', t, actorId); };
  slack.scumSource = { all: () => Object.values(scum.doc?.tables || {}) };
  scum.onChange = (t, actorId) => { slack.scumChanged(t, actorId); alerts.observe('scum', t, actorId); };
  // Colonia (free grid conquest; 24-hour goes). COLONIA_TICK_MS=0 lets tests drive the clock.
  const throwdown = new Throwdown({ store: service.store, barn, now: service.now });
  const colonia = new Colonia({ store: service.store, barn, accounts: service.accounts, now: service.now, tickMs: env.COLONIA_TICK_MS !== undefined ? Number(env.COLONIA_TICK_MS) : 30000 });
  slack.coloniaSource = { all: () => Object.values(colonia.doc?.tables || {}) };
  colonia.onChange = (t, actorId) => { slack.coloniaChanged(t, actorId); alerts.observe('colonia', t, actorId); };
  slack.bichosSource = { all: () => Object.values(bichos.doc?.tables || {}) };
  bichos.onChange = (t, actorId) => { slack.bichosChanged(t, actorId); alerts.observe('bichos', t, actorId); };
  party.onChange = (t, actorId) => alerts.observe('party', t, actorId); // email/push only: Hoedown never posts to Slack
  // Lobby "Whose turn" panel + send-your-bug Slack nudges (same Slack switch and opt-out as turn alerts).
  const turnNudges = new TurnNudges({ service, slack, barn, avatars, scumTables: () => Object.values(scum.doc?.tables || {}), bichosTables: () => Object.values(bichos.doc?.tables || {}), coloniaTables: () => Object.values(colonia.doc?.tables || {}), partyTables: () => Object.values(party.doc?.tables || {}), partyOk });
  service.turnNudges = turnNudges;
  const wanted = new WantedShame({ service, slack, env });
  slack.wanted = wanted;
  service.wanted = wanted;
  const promptnessBonus = new PromptnessBonus({ store: service.store, accounts, wanted, shop, barn, now: service.now, tickMs: env.PROMPTNESS_TICK_MS !== undefined ? Number(env.PROMPTNESS_TICK_MS) : 60_000 });
  // Slack wanted posters are retired; the Promptness streak now resets on missed turns (turn clock ran out).
  const noteMissedTurn = (playerId, info = {}) => {
    try { promptnessBonus.recordMissedTurn(playerId, info); } catch (e) { console.error('[promptness-bonus] missed turn:', e?.message || e); }
  };
  service.onMissedTurn = noteMissedTurn;
  scum.onMissedTurn = noteMissedTurn;
  bj.onMissedTurn = noteMissedTurn;
  party.onMissedTurn = noteMissedTurn;
  bichos.onMissedTurn = noteMissedTurn;
  colonia.onMissedTurn = noteMissedTurn;
  promptnessBonus.alerts = alerts;
  promptnessBonus.service = service;
  try {
    const restore = migrateDec24PromptnessRestore({ store: service.store, accounts, promptness: promptnessBonus, now: service.now });
    if (!restore.skipped) console.log('[promptness] dec 24 party restore', JSON.stringify(restore.results));
  } catch (e) { console.error('[promptness] dec 24 restore', e?.message || e); }
  alerts.promptnessNote = (pid) => promptnessBonus.turnNote(pid);
  service.promptnessBonus = promptnessBonus;
  const pokerStatus = new PokerStatus({ store: service.store, accounts, shop, barn, now: service.now });
  service.pokerStatus = pokerStatus;
  watchBlackjack(bj, telemetry);
  bj.prune(); // after watchBlackjack, so telemetry forgets each pruned code too
  telemetry.backfill(service.store.players);
  backfillMoneyTotals(service.store, telemetry.readLedger());
  mines.onShiftStart = (id, s, fare) => telemetry.shiftStart(id, s, fare);
  mines.onShiftEnd = (id, s, receipt) => telemetry.shiftEnd(id, s, receipt);
  mines.onLegend = (id, kind, data) => telemetry.event('legend-stick', id, { kind, ...data });
  slack.sweep();

  const valley = new Expedition(service, env);
  mines.valley = valley;
  valley.detention = detention;
  detention.onDetain = (id) => valley.kick(id);
  valley.world.bunkmanji = bunkmanji;
  mines.shaft13Open = valley.open && valley.gate.public;
  if (mines.shaft13Open) shop.refundShaft13();
  barn.onExpedition = id => !!valley.world.players[id];
  const api = express.Router();
  const needPlayer = (req, res, next) => (req.player ? next() : res.status(401).json({ error: 'Please sign in first' }));
  const wrap = (fn, inviteGame) => async (req, res) => {
    try {
      const view = await fn(req, res);
      if (inviteGame && req.method === 'GET' && view?.code) {
        rememberOpenGameInvite({ player: req.player, service, bj, scum, bichos, colonia, game: inviteGame, code: view.code });
      }
      res.json(view ?? { ok: true });
    } catch (e) {
      if (e instanceof GameError) res.status(e.status).json({ ...(e.data || {}), error: e.message, ...(e.code ? { code: e.code } : {}) });
      else { console.error(e); res.status(500).json({ error: 'Something went wrong' }); }
      if (e.status === 429 && /^\/(bj|slots|tables)\//.test(req.path)) detention.paceTrip(req.player);
    }
  };
  api.use(auth);
  if (apiPacing) api.use(pacer({ now: apiPacing.now, onLimit: (req) => detention.flood(req.player) }));
  // Ahead of the "is anyone looking" stamp: this poll must not hold back turn alerts.
  api.get('/detention/status', needPlayer, wrap((req) => detention.status(req.player)));
  api.use(detention.guard); // 423 while detained, 428 while a human check is waiting
  api.use((req, res, next) => { if (req.player) alerts.touch(req.player.id); next(); }); // anyone active in the last 3 minutes is looking: no email or push
  api.use((req, res, next) => { try { telemetry.hit(req); } catch { /* never block a request */ } next(); });
  // Page views and foreground time from the browser (client/src/usageBeacon.js). Admin stats only: never fails, never answers with data.
  api.post('/usage/beat', (req, res) => { try { usageLog.beat(req.player, req.body, req.get('user-agent')); } catch { /* admin stats only */ } res.status(204).end(); });

  const netWorth = (p) => {
    accounts.ensure(p);
    const holdings = market.holdingsValue(p);
    const chips = service.chipsInPlay(p.id);
    const riskEscrow = conquest.escrow(p);
    const barnEscrow = barn.escrow(p);
    const partyEscrow = party.escrow(p);
    return { bankroll: p.bankroll, holdings, chips, riskEscrow, barnEscrow, partyEscrow, total: cents(p.bankroll + holdings + chips + riskEscrow + barnEscrow + partyEscrow) };
  };
  const rooms = new Rooms({ store: service.store, shop, barn, avatars, netWorth, gunnarPlayerId: env.GUNNAR_ROOM_PLAYER_ID?.trim() });
  service.rooms = rooms;
  // Roly Polyex state for /me. A gain moment also says whether Calhoun may smoke for this player (tobacco opt-out).
  const watchOf = (p) => { const w = pokerBoard.viewFor(p.id); if (w.moment) w.moment.noSmoke = !!shop.doc.inv[p.id]?.noSmoke; return w; };
  const meView = (p) => {
    accounts.ensure(p);
    const evoNews = barn.evoNewsOf(p.id); // same helper as GET /barn: pending Stage II recap, if any
    const dying = barn.dyingOf(p.id); // drank the purple acid, not treated yet
    return { id: p.id, name: p.name, kind: p.kind || 'guest', email: p.login?.email || p.google?.email || null, picture: p.google?.picture || null,
      username: p.login?.username || null, hasPassword: !!p.login?.hash, googleLinked: !!p.google && p.kind !== 'dev',
      signedIn: !!(p.google || p.login), bankroll: p.bankroll, worth: netWorth(p), broke: isBroke(p), minBuyIn: minBuyIn(), avatar: avatars.info(p), hasAvatar: !!p.avatar, slack: slack.status(p), promptness: promptnessBonus.status(p), pokerStatus: pokerStatus.status(p), foffWatched: foff.watched(p), barnChallenges: barn.challengeCount(p.id), ...(evoNews ? { evoNews } : {}), ...(dying ? { dying } : {}), watch: watchOf(p), ...(watchStipends.pendingFor(p.id) ? { watchDelivery: watchStipends.pendingFor(p.id) } : {}), gold: service.leprechaun?.summary(p), ...(monorail.summary(p) ? { monorail: monorail.summary(p) } : {}), ...(foreman.noteOf(p.id) ? { foremanNote: foreman.noteOf(p.id) } : {}), ...(foreman.visitOf(p.id) ? { visit: foreman.visitOf(p.id) } : {}) };
  };
  const minBuyIn = () => cheapestBuyIn(service.store.allTables());
  const isBroke = (p) => brokeCheck({ bankroll: p.bankroll, holdings: market.holdingsValue(p), chipsInPlay: service.chipsInPlay(p.id) + barn.escrow(p) + party.escrow(p), minBuyIn: minBuyIn() });
  // Adds `me.broke` to a table view: busted here, can't afford a rebuy, nothing left anywhere.
  const tableView = (code, p, since) => {
    const v = service.view(code, p);
    // ?since=<seq>: the page already holds the log up to that line, so send only newer lines. logStart is the oldest
    // line the server still keeps (older ones fell off); the page drops what it holds below that.
    const after = since === undefined || since === '' ? NaN : Number(since);
    if (Number.isInteger(after) && after >= 0 && after <= (v.log.at(-1)?.seq ?? 0)) {
      v.logStart = v.log.find((e) => Number.isInteger(e.seq))?.seq ?? after + 1;
      v.log = v.log.filter((e) => e.seq > after);
      v.logSince = after;
    }
    const s = v.me.seat !== null ? v.seats[v.me.seat] : null;
    let broke = false;
    if (p && s) {
      accounts.ensure(p);
      broke = bustedAndBroke({ busted: s.busted, econ: v.econ, bankroll: p.bankroll, holdings: market.holdingsValue(p), buyIn: v.settings.buyIn, otherChips: service.chipsInPlay(p.id, v.code) + barn.escrow(p) + party.escrow(p) });
    }
    v.me = { ...v.me, broke };
    Object.assign(v, shop.tableInfo(v.code, p?.id));
    v.calhoun = calhoun.info(service.getTable(v.code), p?.id);
    return v;
  };

  api.get('/health', (req, res) => res.json({ ok: true, time: service.now() }));
  app.get('/healthz', (req, res) => res.json({ ok: true }));
  api.get('/auth/config', (req, res) => res.json({ hoofSocial: HOOF_SOCIAL_LIVE, google: googleOn, password: true, dev: config.devLogin, guest: guestAllowed }));
  api.post('/players', wrap((req) => {
    if (!guestAllowed) throw new GameError('Please sign in first.', 403);
    return service.createPlayer(req.body?.name, { hidden: req.body?.hidden === true });
  }));
  // Attach an old name-only (browser token) player to the signed-in account, keeping its tables and chips.
  api.post('/auth/claim-legacy', needPlayer, wrap((req) => {
    const legacy = service.playerFromToken(req.body?.token);
    const me = req.player;
    if (!legacy || legacy.id === me.id) return { merged: false, me: meView(me) };
    if (legacy.google || legacy.login) throw new GameError('That player already belongs to another account.', 409);
    if (!req.sessionId || !(me.google || me.login)) throw new GameError('Sign in first.', 401);
    const fresh = !me.barnBouts && !conquest.hasHistory(me) && !service.store.allTables().some((t) => t.ledger[me.id]) && (me.txns || []).every((x) => x.type === 'start') && !Object.keys(me.holdings || {}).length;
    if (!fresh) return { merged: false, me: meView(me), reason: 'Your signed-in account already has history, so the old player was left as is.' };
    rooms.forget(me.id);
    if (me.google) legacy.google = me.google;
    if (me.login) legacy.login = me.login;
    legacy.kind = me.kind;
    avatars.move(me, legacy);
    sessions.reassign(me.id, legacy.id);
    service.forgetPlayer(me.id);
    accounts.ensure(legacy); accounts.save();
    return { merged: true, me: meView(legacy) };
  }));
  api.get('/me', needPlayer, wrap((req) => ({ ...meView(req.player), ...(isAdmin(req, adminCfg) ? { admin: true } : {}), ...(partyOk.can(req.player) ? { party: true } : {}), ...(bunkmanji.view(req.player.id).found ? { bunkmanji: bunkmanji.view(req.player.id) } : {}), ...(detention.isDetained(req.player.id) ? { detention: { id: detention.incident(req.player.id).id, escortSeen: detention.incident(req.player.id).escortSeen } } : {}) })));
  api.get('/promptness', needPlayer, wrap((req) => promptnessBonus.status(req.player)));
  api.post('/promptness/spin', needPlayer, wrap((req) => promptnessBonus.spin(req.player)));
  api.post('/promptness/notice/dismiss', needPlayer, wrap((req) => promptnessBonus.dismissNotice(req.player, req.body?.id)));
  api.get('/poker-status', needPlayer, wrap((req) => pokerStatus.status(req.player)));
  api.post('/poker-status/claim', needPlayer, wrap((req) => pokerStatus.claim(req.player, { mode: req.body?.mode, rewardId: req.body?.rewardId })));
  api.patch('/me', needPlayer, wrap((req) => {
    const b = req.body || {};
    if (b.username != null) service.changeUsername(req.player, b.username);
    if (b.name != null) service.renamePlayer(req.player, b.name);
    if (b.username == null && b.name == null) throw new GameError('Send a name or username to change.', 400);
    return meView(req.player);
  }));
  api.get('/my-tables', needPlayer, wrap((req) => service.tablesFor(req.player)));
  api.get('/open-games', needPlayer, wrap((req, res) => {
    res.set('Cache-Control', 'no-store');
    const player = req.player;
    const tables = [
      ...tableOpenGames({ player, service, bj, scum, bichos, colonia, party, partyOk }),
      ...openGameChallenges({ player, barn, elhalo, now: service.now() }),
    ].filter((game) => !game.seated);
    tables.sort((a, b) => Number(!!b.invite) - Number(!!a.invite) || b.createdAt - a.createdAt);
    const joinAll = joinAllPlan(player, { service, bj, scum, bichos, colonia, party, partyOk });
    return { tables, joinAll: { count: joinAll.count, cost: joinAll.cost, needsAck: joinAll.needsAck } };
  }));
  // Join all open games: one tap sits you at every joinable table under Open games (Barn bouts and El Halo stay manual).
  api.post('/open-games/join-all', needPlayer, wrap((req) => joinAllOpen(accounts.ensure(req.player), { service, accounts, bj, scum, bichos, colonia, party, partyOk })));
  api.get('/whose-turn', needPlayer, wrap((req) => turnNudges.view(req.player)));
  api.post('/whose-turn/nudge', needPlayer, wrap((req) => turnNudges.poke(req.player, { game: req.body?.game, code: req.body?.code, to: req.body?.to }))); // no code: every table where they're up
  // Hoedown turns join the in-app queue here rather than through registerTurnSource, so they never feed the Slack wanted-poster count.
  const partyQueue = (player) => (!partyOk.can(player) ? [] : Object.values(party.doc.tables)).flatMap((t) => partyTurns(t, service.now()).filter((f) => f.playerId === player.id && f.phase === 'turn' && !t.g?.turn?.rolled) // turns list: only while it is your roll
    .map((f) => ({ game: 'party', code: t.code, name: t.name, path: `/party/${t.code}`, action: 'play', waitingSince: f.turnStart || 0, deadline: f.deadline ?? null })));
  // Pending GFR Party mini games for the signed-in player: the top banner reads these (never part of the turns list itself).
  const partyMinigames = (player) => (!partyOk.can(player) ? [] : Object.values(party.doc.tables).map((t) => partyMinigameFor(t, player.id, service.now())).filter(Boolean))
    .sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity));
  // The Your turns queue, exactly as the header's "Your turns" pill counts it (Hold'em, unseen sweep notices, Scum, Bichos,
  // GFR Party rolls; never Blackjack, Colonia, Barn challenges or GFR Party mini games).
  const openTurns = (player) => sortTurns([...listTurns({ player, service, bj, now: service.now() }), ...partyQueue(player)]);
  api.get('/turns', needPlayer, wrap((req) => ({ turns: openTurns(req.player), partyMinigames: partyMinigames(req.player) })));
  // Home Screen icon badge: every push to a player carries this count as `badge` (server/turnAlerts.js, server/leprechaunGold.js).
  const openTurnCount = (player) => openTurns(player).length;
  alerts.openTurnCount = openTurnCount;
  gold.openTurnCount = openTurnCount;
  // Tourney: always-open house tables, one per stakes level (server/tourney.js)
  api.get('/tourney', wrap((req) => tourney.lobby(req.player ? accounts.ensure(req.player) : null)));
  api.post('/tourney/:level/sit', needPlayer, wrap((req) => tourney.sit(accounts.ensure(req.player), String(req.params.level))));
  api.get('/public-tables', needPlayer, wrap((req) => service.publicTables(req.player)));
  api.post('/tables', needPlayer, wrap((req) => {
    const t = service.createTable(req.player, req.body || {});
    return { code: t.code };
  }));
  api.get('/tables/:code', wrap((req) => tableView(req.params.code, req.player, req.query.since), 'holdem'));
  const tableAction = (name, fn) => api.post(`/tables/:code/${name}`, needPlayer, wrap((req) => {
    fn(req.params.code.toUpperCase(), req.player, req.body || {});
    return tableView(req.params.code, req.player, req.query.since);
  }));
  tableAction('join', (c, p, b) => service.join(c, accounts.ensure(p), b.seat));
  tableAction('start', (c, p) => service.start(c, p));
  tableAction('settings', (c, p, b) => service.updateSettings(c, p, b));
  tableAction('visibility', (c, p, b) => {
    if (b.visibility !== 'public') throw new GameError('Tables can only go from Private to Public.');
    service.makePublic(c, p);
  });
  tableAction('action', (c, p, b) => service.act(c, p, { type: b.type, amount: b.amount === undefined ? undefined : Number(b.amount), handNumber: b.handNumber }));
  tableAction('rebuy', (c, p) => service.rebuy(c, accounts.ensure(p)));
  tableAction('sitout', (c, p, b) => service.sitOut(c, p, b.sitOut !== false));
  tableAction('autocheck', (c, p, b) => service.autoCheck(c, p, b.on !== false)); // v42
  tableAction('checkfold', (c, p, b) => service.checkFold(c, p, b.on !== false, { handNumber: b.handNumber, street: b.street }));
  tableAction('leave', (c, p) => service.leave(c, p));
  tableAction('show', (c, p, b) => service.show(c, p, b.which, b.handNumber));
  tableAction('showdown-seen', (c, p, b) => service.showdownSeen(c, p, b.number)); // v49
  tableAction('sweep-seen', (c, p, b) => service.sweepSeen(c, p, b.id)); // once-only clean-sweep replay
  tableAction('say', (c, p, b) => service.say(c, p, typeof b.text === 'string' ? b.text : ''));
  tableAction('close', (c, p) => service.close(c, p));
  // Fight Guntrad (big blind side game). Money only moves on the server, from a re-simulated replay.
  tableAction('fight/start', (c, p) => service.fightStart(c, p));
  tableAction('fight/decline', (c, p) => service.fightDecline(c, p));
  tableAction('fight/forfeit', (c, p, b) => service.fightForfeit(c, p, typeof b.id === 'string' ? b.id : null));
  tableAction('fight/finish-him', (c, p, b) => service.fightFinishHim(c, p, typeof b.id === 'string' ? b.id : ''));
  tableAction('fight/submit', (c, p, b) => service.fightSubmit(c, p, { id: String(b.id || ''), log: b.log, frames: b.frames }));
  api.post('/tables/:code/fight/stream', needPlayer, wrap((req) => service.fightStream(req.params.code.toUpperCase(), req.player, { id: String(req.body?.id || ''), from: req.body?.from, log: req.body?.log, frame: req.body?.frame })));
  api.get('/tables/:code/fight/watch', wrap((req) => service.fightWatch(req.params.code.toUpperCase(), req.query.since)));

  // Server-Sent Events: pushes the table's version number whenever it changes; the client then re-fetches its own view.
  api.get('/tables/:code/events', (req, res) => {
    let t;
    try { t = service.getTable(req.params.code); } catch (e) { return res.status(404).end(); }
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (v, extra) => res.write(`data: ${JSON.stringify({ version: v, ...extra })}\n\n`);
    send(t.version);
    const unsub = service.subscribe(t.code, send);
    // A signed-in player's page in front counts as being at the table; a page in the background listens with ?away.
    const leave = req.player && !('away' in req.query) ? service.enter(t.code, req.player.id) : null;
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ping); unsub(); leave?.(); });
  });
  // ----- profile & leaderboard -----
  const gamesFor = (pid, publicOnly = false) => service.store.allTables().filter((t) => t.ledger[pid] && (!publicOnly || t.visibility === 'public')).map((t) => {
    const l = t.ledger[pid];
    const i = t.seats.findIndex((s) => s && s.playerId === pid);
    const hp = t.hand?.players?.[i];
    const onTable = i >= 0 ? t.seats[i].stack + (hp?.playerId === pid ? (hp.total || 0) + (t.hand.blinds?.[i] || 0) : 0) : 0;
    return { code: t.code, name: t.name, status: t.status, economy: !!t.econ, buyIn: l.buyIn, cashOut: l.cashOut, onTable, net: onTable + l.cashOut - l.buyIn, createdAt: t.createdAt, hands: t.handNumber };
  }).sort((a, b) => b.createdAt - a.createdAt);
  const profile = (p, { self }) => {
    accounts.ensure(p);
    const games = gamesFor(p.id);
    const st = p.stats;
    const port = market.portfolio(p);
    const unrealized = Object.values(port.holdings).reduce((a, h) => a + (h.unrealized || 0), 0);
    const worth = netWorth(p);
    if (!self) { delete worth.riskEscrow; delete worth.barnEscrow; delete worth.partyEscrow; }
    return {
      id: p.id, name: p.name, picture: p.google?.picture || null, avatar: avatars.info(p), kind: p.kind || 'guest', since: p.createdAt,
      ...(pokerBoard.isHolder(p.id) ? { rolyPolyex: { since: pokerBoard.doc.since, ...(watchStipends.info() ? { stipend: watchStipends.info().roly.note } : {}) } } : {}),
      ...(pokerBoard.isSecond(p.id) ? { grandCicada: { since: pokerBoard.doc.secondSince, ...(watchStipends.info() ? { stipend: watchStipends.info().cicada.note } : {}) } } : {}),
      ...(pokerBoard.isLast(p.id) ? { casiRoach: { since: pokerBoard.doc.lastSince, ...(watchStipends.info() ? { stipend: watchStipends.info().roach.note } : {}) } } : {}),
      ...(self ? { email: p.login?.email || p.google?.email || null, username: p.login?.username || null, txns: (p.txns || []).slice(-40).reverse() } : {}),
      worth,
      promptness: promptnessBonus.status(p),
    pokerStatus: pokerStatus.status(p),
      tourney: tourney.champs.forPlayer(p.id),
      poker: { lifetimeNet: games.reduce((a, g) => a + g.net, 0), gamesPlayed: games.length, games: self ? games : gamesFor(p.id, true), handsPlayed: st.handsPlayed, handsWon: st.handsWon,
        winRate: st.handsPlayed ? st.handsWon / st.handsPlayed : 0, biggestPot: st.biggestPot },
      mining: { shifts: p.mining.shifts, earned: p.mining.earned, best: p.mining.best, jackpots: p.mining.jackpots, history: p.mining.history.slice(-12).reverse().map(({ t, outcome, amount }) => ({ t, outcome, amount })) }, // v38: shift times are stored, not shown
      invest: { ...port, unrealized: cents(unrealized), pnl: cents(unrealized + port.realized) },
    };
  };
  api.get('/profile', needPlayer, wrap((req) => profile(req.player, { self: true })));
  api.get('/players/:id/profile', wrap((req) => {
    const p = service.getPlayer(req.params.id);
    if (!p || p.hidden) throw new GameError('No such player', 404);
    return { ...profile(p, { self: req.player?.id === p.id }), roomVisitAvailable: !!((req.player?.google || req.player?.login) && rooms.isOpen(p.id)) };
  }));
  // v179: the poker leaderboard (hands won, money won) and the Roly Polyex moments. Reading is open like /leaderboard.
  api.get('/poker/board', wrap((req) => ({ ...pokerBoard.board(req.player?.id || null), ...(watchStipends.info() ? { stipends: watchStipends.info() } : {}) })));
  // Guntrad delivered a watch payout: mark that delivery seen. Display only; the money already settled.
  api.post('/watch-stipends/ack', needPlayer, wrap((req) => ({ watchDelivery: watchStipends.ack(req.player.id, String(req.body?.id || '')) })));
  // Rare hands: full houses and better that won a showdown, with the pot and who they beat. Reading is open like /poker/board.
  api.get('/poker/rare-hands', wrap((req) => rareHands.board(req.player?.id || null)));
  // Hold'em highlights feed. Signed-in players read it and react; the gate HOOF_SOCIAL_LIVE turns it all off (404).
  const feedCall = (fn) => (req, res) => { try { res.json(fn(req)); } catch (e) { if (e instanceof FeedError) return res.status(e.status).json({ error: e.message }); throw e; } };
  const feedAdmin = (req) => isAdmin(req, adminCfg);
  api.get('/hoof-social', needPlayer, feedCall((req) => hoofSocial.feed(req.player.id, { admin: feedAdmin(req) })));
  api.get('/hoof-social/events', needPlayer, (req, res) => {
    if (!hoofSocial.live) return res.status(404).end();
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write(`data: ${JSON.stringify({ rev: hoofSocial.rev })}\n\n`);
    const off = hoofSocial.listen((rev) => res.write(`data: ${JSON.stringify({ rev })}\n\n`));
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ping); off(); });
  });
  const feedId = (req) => `${String(req.params.code || '').toUpperCase()}:${Number(req.params.hand)}`;
  api.post('/hoof-social/:code/:hand/react', needPlayer, feedCall((req) => hoofSocial.react(req.player.id, feedId(req), req.body?.kind)));
  api.post('/hoof-social/:code/:hand/emoji', needPlayer, feedCall((req) => hoofSocial.emoji(req.player.id, feedId(req), req.body?.emoji)));
  api.post('/hoof-social/:code/:hand/comments', needPlayer, feedCall((req) => hoofSocial.comment(req.player.id, feedId(req), req.body?.text)));
  api.delete('/hoof-social/:code/:hand/comments/:id', needPlayer, feedCall((req) => hoofSocial.deleteComment(req.player.id, feedId(req), String(req.params.id), { admin: feedAdmin(req) })));
  api.post('/poker/watch/ack', needPlayer, wrap((req) => { pokerBoard.ack(req.player.id, Number(req.body?.id) || 0); return { watch: pokerBoard.viewFor(req.player.id) }; }));
  let elhalo = null;
  // Every board reads the same players: signed in (when Google sign-in is on), with a bankroll, and not hidden.
  const boardEligible = (p) => !!p && !p.hidden && typeof p.bankroll === 'number' && (googleOn ? !!(p.google || p.login) : true);
  // The game boards' shared context, built per request (never at boot: El Halo is created further down). The helpers are
  // memoized for that one request only, so a board never serves a figure from before the last hand or bet.
  const once = (fn) => { let done = false, value; return () => (done ? value : ((done = true), (value = fn()))); };
  const boards = () => ({
    service, avatars, tourney, bj, slots, kyleSlots, scum, bichos, colonia, throwdown, party, foff, npcs, foreman, valley, pokerBoard, barn, circuit,
    get elhalo() { return elhalo; },
    eligible: boardEligible,
    tableNets: once(() => tableNets(service)),
    foffAces: once(() => { const out = {}; for (const a of foff.doc.aces || []) out[a.pid] = (out[a.pid] || 0) + 1; return out; }),
    typing: once(() => {
      const out = {};
      for (const e of foreman.doc.typingLog || []) {
        if (e.k !== 'submit' || !e.p) continue;
        const row = (out[e.p] ||= { wpm: 0, passes: 0 });
        if (Number(e.wpm) > row.wpm) row.wpm = Number(e.wpm);
        if (e.passed) row.passes += 1;
      }
      return out;
    }),
  });
  api.get('/leaderboard', wrap(async (req) => {
    const sort = req.query.sort ?? 'wealth';
    const direction = req.query.direction ?? 'desc';
    if (!['wealth', 'earnings', 'mining', 'poker', 'blackjack', 'slots', 'investing', 'bugs', 'games', 'gifts'].includes(sort) || !['asc', 'desc'].includes(direction)) {
      throw new GameError('Choose a leaderboard category and sort direction.', 400);
    }
    await market.quotes().catch(() => null); // refresh prices (cached 60s)
    const ctx = boards();
    const rows = Object.values(service.store.players)
      .filter(boardEligible)
      .map((p) => {
        const { riskEscrow: _privateRiskEscrow, barnEscrow: _privateBarnEscrow, partyEscrow: _privatePartyEscrow, ...worth } = netWorth(p);
        const { earnings, blackjackPartial } = earningsOf(p, ctx); // every source, server/gameBoards.js
        return { id: p.id, name: p.name, picture: p.google?.picture || null, avatar: avatars.info(p), ...worth, earnings, blackjackPartial, hands: p.stats?.handsPlayed || 0, shifts: p.mining?.shifts || 0, cups: tourney.champs.total(p.id) };
      })
      .sort((a, b) => {
        const value = (r) => sort === 'wealth' ? r.total : r.earnings[sort === 'earnings' ? 'total' : sort];
        return (direction === 'asc' ? 1 : -1) * (value(a) - value(b)) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
      });
    return { rows: rows.slice(0, 200), me: req.player?.id || null, googleOnly: googleOn, sort, direction };
  }));
  // One board per game, for the leaderboard's Games section. Reading is open like /leaderboard, except THE GFR Party,
  // which stays as hidden as its own pages: anyone the party gate turns away gets the same 404 as a made-up game.
  api.get('/games/:game', wrap((req) => {
    const game = String(req.params.game || '').toLowerCase();
    if (game === 'party' && !partyOk.can(req.player)) throw new GameError('No board for that game.', 404);
    const board = gameBoard(game, boards(), req.player?.id || null);
    if (!board) throw new GameError('No board for that game.', 404);
    return board;
  }));

  // ----- bug battles on the leaderboard (server/battles.js) -----
  api.get('/battles', wrap((req) => {
    const ctx = boards();
    // Everyone with anything bug-shaped to their name: fights, a barn, the Bugdex, the Circuit or bug money.
    const rows = Object.values(service.store.players).filter(boardEligible)
      .map((p) => ({ id: p.id, name: p.name, picture: p.google?.picture || null, avatar: avatars.info(p), ...barn.battleLog.statsOf(p.id), stats: bugStats(p, ctx) }))
      .filter((r) => hasBugActivity(r.stats));
    // the strongest bug trainer: whoever owns the living hatched bug with the highest level (XP stays private)
    const bugTrainers = strongestTrainers(barn, { eligible: boardEligible }).map((row) => {
      const { xp: _xp, ...bug } = row.bug;
      return { id: row.id, name: row.name, picture: row.picture, avatar: avatars.info(row.player), bug };
    });
    return { rows, me: req.player?.id || null, types: BATTLE_TYPES, coverage: barn.battleLog.coverage(), bugTrainers };
  }));
  // A player's fights in detail: what signed-in players can already see of a bug's record and recent fights, pot included.
  api.get('/battles/:id', needPlayer, wrap((req) => {
    const p = service.getPlayer(req.params.id);
    if (!boardEligible(p)) throw new GameError('No such player', 404);
    const type = BATTLE_TYPES.includes(req.query.type) ? req.query.type : null;
    return { id: p.id, name: p.name, picture: p.google?.picture || null, avatar: avatars.info(p), self: req.player.id === p.id,
      ...barn.battleLog.statsOf(p.id), history: barn.battleLog.historyOf(p.id, { type }), coverage: barn.battleLog.coverage() };
  }));

  // Room views are permission-checked snapshots, never reusable public profile/store responses.
  api.use('/room', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/room', needPlayer, wrap((req) => rooms.owner(req.player)));
  api.patch('/room/layout', needPlayer, wrap((req) => rooms.saveLayout(req.player, req.body)));
  api.get('/players/:id/room', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, needPlayer,
    wrap((req) => rooms.visit(req.player, service.getPlayer(req.params.id))));

  // ----- Acid Mines -----
  api.get('/fawn', needPlayer, wrap((req) => fawn.status(accounts.ensure(req.player))));
  api.post('/fawn/claim', needPlayer, wrap((req) => fawn.claim(accounts.ensure(req.player))));
  api.get('/monorail', needPlayer, wrap((req) => monorail.status(accounts.ensure(req.player))));
  api.post('/monorail/invest', needPlayer, wrap((req) => monorail.invest(accounts.ensure(req.player), req.body?.amount)));
  const mineOffice = req => ({ ...mines.office(req.player), valley: valley.office(req.player) });
  api.get('/mines/office', needPlayer, wrap(mineOffice));
  api.post('/valley/guide', needPlayer, wrap(req => valley.switchGuide(req.player, req.body)));
  api.post('/valley/guide-care', needPlayer, wrap(req => mines.treatGuide(req.player, req.body)));
  api.get('/valley/scouts', needPlayer, wrap(req => valley.scouts(req.player)));
  api.get('/valley/offering', needPlayer, wrap(req => valley.offering(req.player, req.query.scout)));
  api.post('/valley/refuse', needPlayer, wrap(req => valley.refuse(req.player, req.body)));
  api.post('/valley/offering', needPlayer, wrap(req => valley.offer(req.player, req.body)));
  api.post('/valley/enter', needPlayer, wrap(req => valley.ticket(req)));
  api.post('/valley/locker', needPlayer, wrap(req => valley.saveOutfit(req.player, req.body)));
  api.post('/valley/rescue', needPlayer, wrap(req => valley.ack(req.player.id, req.body?.id)));
  api.post('/valley/evacuate', needPlayer, wrap(req => valley.evacuate(req.player.id)));
  api.use((req, res, next) => {
    if (req.method === 'POST' && req.player && barn.onExpedition(req.player.id) &&
        /^\/barn\/(partner|farm|release|bounty|evolve|bury)(\/|$)/.test(req.path))
      return res.status(409).json({ error: 'Return from Shaft 13 first.' });
    next();
  });
  api.post('/foff/claim', needPlayer, wrap((req) => foff.claim(accounts.ensure(req.player))));
  api.post('/foff/quest', needPlayer, wrap((req) => foff.quest(accounts.ensure(req.player), String(req.body?.id || ''))));
  api.post('/foff/watching', needPlayer, wrap((req) => foff.startWatching(req.player)));
  api.post('/foff/watched', needPlayer, wrap((req) => foff.markWatched(req.player)));
  api.get('/foff/board', wrap((req) => foff.board(req.player?.id)));
  api.post('/foff/round', needPlayer, wrap((req) => foff.recordRound(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/nephew', needPlayer, wrap((req) => mines.sendNephew(accounts.ensure(req.player))));
  api.post('/mines/start', needPlayer, wrap((req) => mines.start(accounts.ensure(req.player), req.body)));
  api.post('/mines/probe', needPlayer, wrap((req) => mines.probe(accounts.ensure(req.player), req.body?.shiftId, req.body)));
  api.post('/mines/extract', needPlayer, wrap((req) => mines.extract(accounts.ensure(req.player), req.body?.shiftId, req.body)));
  api.post('/mines/egg', needPlayer, wrap((req) => mines.takeEgg(accounts.ensure(req.player), String(req.body?.shiftId || ''))));
  // The old-timers: talk for a tip, or hit them with the pickaxe (they just take it). Smokes are a keepsake count.
  api.post('/mines/npc/talk', needPlayer, wrap((req) => npcs.talk(accounts.ensure(req.player), req.body?.shiftId, req.body?.npc)));
  api.post('/mines/npc/hit', needPlayer, wrap((req) => npcs.hit(accounts.ensure(req.player), req.body?.shiftId, req.body?.npc)));
  api.post('/mines/npc/pickup', needPlayer, wrap((req) => npcs.pickup(accounts.ensure(req.player), req.body?.shiftId, req.body?.npc)));
  // ----- the Barn (v30) -----
  api.get('/barn', needPlayer, wrap((req) => barn.view(req.player.id, { seen: req.query.seen === '1' })));
  api.get('/barn/odds', needPlayer, wrap((req) => barn.odds(req.player.id, String(req.query.bug || ''), req.query.owner ? String(req.query.owner) : null)));
  api.post('/barn/care', needPlayer, wrap((req) => barn.care(req.player.id, String(req.body?.action || ''), req.body?.bug)));
  api.post('/barn/name', needPlayer, wrap((req) => barn.rename(req.player.id, req.body || {})));
  api.post('/barn/partner', needPlayer, wrap((req) => barn.setPartner(req.player.id, req.body?.bug))); // which bug comes with you
  api.post('/barn/stalls', needPlayer, wrap((req) => barn.buildStall(req.player.id)));
  // GFR Farms: send a stall bug to the farm, or bring one back (to a free stall, or swapped for `swap`, a stall bug)
  api.post('/barn/farm', needPlayer, wrap((req) => barn.toFarm(req.player.id, req.body?.bug)));
  api.post('/barn/farm/back', needPlayer, wrap((req) => barn.fromFarm(req.player.id, req.body?.bug, req.body?.swap ?? null)));
  api.post('/barn/gym', needPlayer, wrap((req) => barn.train(req.player.id, String(req.body?.path || ''), req.body?.bug))); // the Bug Gym: one session on one path
  api.patch('/barn/battle', needPlayer, wrap((req) => barn.setBattle(req.player.id, req.body)));
  api.post('/barn/bout', needPlayer, wrap((req) => barn.bout(req.player.id)));
  api.post('/barn/bouts', needPlayer, wrap((req) => barn.openBout(req.player.id, req.body)));
  api.post('/barn/bouts/:id/join', needPlayer, wrap((req) => barn.joinBout(req.player.id, req.params.id, req.body)));
  api.delete('/barn/bouts/:id', needPlayer, wrap((req) => barn.cancelBout(req.player.id, req.params.id)));
  api.post('/barn/challenges', needPlayer, wrap((req) => barn.challenge(req.player.id, req.body)));
  api.post('/barn/challenges/:id/accept', needPlayer, wrap((req) => barn.acceptChallenge(req.player.id, req.params.id, req.body)));
  api.delete('/barn/challenges/:id', needPlayer, wrap((req) => barn.dropChallenge(req.player.id, req.params.id)));
  api.post('/barn/party', needPlayer, wrap((req) => barn.setParty(req.player.id, req.body))); // who comes to the mine besides the partner
  api.post('/barn/player-challenges', needPlayer, wrap((req) => barn.challengePlayer(req.player.id, req.body)));
  api.post('/barn/player-challenges/:id/accept', needPlayer, wrap((req) => barn.acceptPlayerChallenge(req.player.id, req.params.id, req.body)));
  api.delete('/barn/player-challenges/:id', needPlayer, wrap((req) => barn.dropPlayerChallenge(req.player.id, req.params.id)));
  api.get('/barn/fight', needPlayer, wrap((req) => barn.liveFight(req.player.id, req.query.id, req.query.have, { turnMode: req.query.turn === '1' })));
  api.post('/barn/fight/:id/moves', needPlayer, wrap((req) => barn.lineUp(req.player.id, req.params.id, req.body)));
  // Server-Sent Events for a live fight you are in: a bare tick on every change (a pick, a round, the end); the page then re-fetches its own view.
  api.get('/barn/fight/:id/events', needPlayer, (req, res) => {
    const fight = barn.fights.get(String(req.params.id));
    if (!fight || fight.over || barn.fights.sideOf(fight, req.player.id) < 0) return res.status(404).end();
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const off = barn.fights.listen(fight.id, () => res.write('data: {}\n\n'));
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ping); off(); });
  });
  api.post('/barn/fight/:id/leave', needPlayer, wrap((req) => barn.leaveFight(req.player.id, req.params.id)));
  api.post('/barn/fight/:id/forfeit', needPlayer, wrap((req) => barn.forfeitFight(req.player.id, req.params.id, req.body || {})));
  api.post('/barn/kill-decision', needPlayer, wrap((req) => barn.decideKill(req.player.id, req.body || {})));
  api.post('/barn/kill-notice/ack', needPlayer, wrap((req) => barn.ackKillNotice(req.player.id, req.body?.id)));
  api.get('/barn/fights/:id', needPlayer, wrap((req) => barn.fight(req.params.id)));
  // The Tri-County Bug Circuit: the Barn's single-player campaign. Its fights are followed with /barn/fight like any other.
  api.get('/circuit', needPlayer, wrap((req) => circuit.view(req.player.id)));
  api.post('/circuit/talk', needPlayer, wrap((req) => circuit.talk(req.player.id, req.body || {})));
  api.post('/circuit/fight', needPlayer, wrap((req) => circuit.fight(req.player.id, req.player.name, req.body || {})));
  api.post('/circuit/quest', needPlayer, wrap((req) => circuit.quest(req.player.id, req.body || {})));
  api.post('/circuit/jar', needPlayer, wrap((req) => circuit.jar(req.player.id, req.body || {})));
  api.post('/circuit/toll', needPlayer, wrap((req) => circuit.payToll(req.player.id, req.body || {})));
  api.post('/circuit/give-up', needPlayer, wrap((req) => circuit.giveUp(req.player.id)));
  api.post('/barn/bounty', needPlayer, wrap((req) => { barn.sellBounty(req.player.id, req.body?.bug); return trades.view(req.player.id); })); // the Foreman's bounty: one bug a day
  // The trading post. Cash offered is held from the offer until the trade closes (server/trades.js).
  api.get('/barn/trades', needPlayer, wrap((req) => trades.view(req.player.id, { seen: req.query.seen === '1' })));
  api.post('/barn/trades', needPlayer, wrap((req) => trades.propose(req.player.id, req.body || {})));
  api.post('/barn/trades/:id/accept', needPlayer, wrap((req) => trades.accept(req.player.id, req.params.id)));
  api.post('/barn/trades/:id/decline', needPlayer, wrap((req) => trades.decline(req.player.id, req.params.id)));
  api.delete('/barn/trades/:id', needPlayer, wrap((req) => trades.cancel(req.player.id, req.params.id)));
  // The board: bugs posted at an asking price. Buying pays the price and moves the bug at once; offers go through /barn/trades.
  api.post('/barn/listings', needPlayer, wrap((req) => trades.post(req.player.id, req.body || {})));
  api.delete('/barn/listings/:id', needPlayer, wrap((req) => trades.unpost(req.player.id, req.params.id)));
  api.post('/barn/listings/:id/buy', needPlayer, wrap((req) => trades.buy(req.player.id, req.params.id, req.body?.ask)));
  api.get('/barn/waiting', needPlayer, wrap((req) => ({ challenges: barn.challengeCount(req.player.id), watch: pokerBoard.signal(req.player.id), delivery: watchStipends.pendingFor(req.player.id)?.id || null }))); // polled for the Barn button's count
  api.post('/barn/bury', needPlayer, wrap((req) => barn.bury(req.player.id, req.body?.bug)));
  api.post('/barn/release', needPlayer, wrap((req) => barn.release(req.player.id, req.body?.bug))); // let a living bug go: a stray in the mines
  api.post('/barn/heal-all', needPlayer, wrap((req) => barn.healAll(req.player.id, { pay: req.body?.pay ?? [], total: req.body?.total }))); // the Bug Center: every knocked-out bug at once, rested ones free
  api.post('/barn/heal', needPlayer, wrap((req) => barn.heal(req.player.id, { pay: req.body?.pay === true, bug: req.body?.bug, donor: req.body?.donor, mode: req.body?.mode, confirmEvolve: req.body?.confirmEvolve === true, declineEvolve: req.body?.declineEvolve === true, specialist: req.body?.specialist === true, quote: req.body?.quote }))); // the Bug Center nurse: free after an hour's rest, or paid now. A sick or collected bug is rebuilt only with confirmEvolve (the consent screen) and the quote it showed.
  api.post('/barn/tonic', needPlayer, wrap((req) => barn.extractTonic(req.player.id, { bug: req.body?.bug, donor: req.body?.donor }))); // the specialist's tonic behind the curtain: reduces a spare bug into flat XP for an active Barn bug
  api.post('/barn/hold-form', needPlayer, wrap((req) => barn.setHoldForm(req.player.id, { bug: req.body?.bug, hold: req.body?.hold !== false }))); // keep a bug off the purple acid / lift specialist (or let it off the leash)
  api.post('/barn/evo-news/ack', needPlayer, wrap((req) => barn.ackEvoNews(req.player.id, req.body?.bug ?? null))); // one-time Stage II recap: stamps evoNewsSeen, charges nothing
  api.post('/barn/foreman-note/ack', needPlayer, wrap((req) => foreman.ackNote(req.player.id, req.body?.id))); // dismiss a Foreman note; no money moves
  api.post('/visit/ack', needPlayer, wrap((req) => foreman.ackVisit(req.player.id, req.body?.id))); // dismiss a character visit (Krampus); no money moves
  // Bunkmanji: found only by digging it up; its board is 404 for everyone who has not.
  api.post('/mines/bunkmanji/found', needPlayer, wrap((req) => mines.bunkmanjiFound(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/bunkmanji/hit', needPlayer, wrap((req) => mines.bunkmanjiHit(accounts.ensure(req.player), req.body || {})));
  api.get('/bunkmanji/state', needPlayer, wrap((req) => bunkmanji.state(req.player.id)));
  api.post('/bunkmanji/roll', needPlayer, wrap((req) => bunkmanji.roll(req.player.id)));
  api.post('/bunkmanji/finish', needPlayer, wrap((req) => bunkmanji.finish(req.player.id)));
  api.post('/mines/quit', needPlayer, wrap((req) => { pvp.forfeit(req.player.id); return mines.quit(accounts.ensure(req.player), req.body?.shiftId, req.body); })); // clocking out mid-battle forfeits it
  api.post('/mines/moria/bug-taken', needPlayer, wrap((req) => mines.moriaBugTaken(accounts.ensure(req.player), req.body?.shiftId)));
  api.get('/mines/moria/lost-bug', needPlayer, wrap((req) => mines.moriaLostBug(accounts.ensure(req.player))));
  api.post('/mines/moria/bug-found', needPlayer, wrap((req) => mines.moriaBugFound(accounts.ensure(req.player))));
  api.get('/mines/moria/mythril', needPlayer, wrap((req) => mines.moriaMythrilState(accounts.ensure(req.player))));
  api.post('/mines/moria/mythril', needPlayer, wrap((req) => mines.moriaMythrilClaim(accounts.ensure(req.player))));
  api.get('/mines/moria/lembas', needPlayer, wrap((req) => mines.moriaLembasState(accounts.ensure(req.player))));
  api.post('/mines/moria/lembas', needPlayer, wrap((req) => mines.moriaLembasEat(accounts.ensure(req.player))));
  api.post('/mines/moria/bug-rescued', needPlayer, wrap((req) => mines.moriaBugRescued(accounts.ensure(req.player), req.body?.shiftId, req.body || {})));
  api.post('/mines/heeshee/steal', needPlayer, wrap((req) => mines.stealBug(accounts.ensure(req.player), req.body?.shiftId)));
  api.post('/mines/heeshee/hit', needPlayer, wrap((req) => mazode.hit(accounts.ensure(req.player), req.body?.shiftId)));
  api.post('/mines/heeshee/answer', needPlayer, wrap((req) => mazode.answer(accounts.ensure(req.player), req.body?.shiftId, req.body?.n, req.body?.pick)));
  api.post('/mines/tamper', needPlayer, wrap((req) => mines.tamper(accounts.ensure(req.player), req.body?.shiftId)));
  api.post('/mines/heeshee/seen', needPlayer, wrap((req) => mines.seeHeeshee(accounts.ensure(req.player), req.body?.shiftId)));
  api.post('/mines/bug/order', needPlayer, wrap((req) => mines.orderBug(accounts.ensure(req.player), req.body?.shiftId, req.body)));
  // v71: the shared daily mine (server/pvp.js). The browser reports its position; the server decides who saw whom.
  api.post('/mines/pvp/tick', needPlayer, wrap((req) => pvp.tick(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/ambush', needPlayer, wrap((req) => pvp.ambush(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/challenge', needPlayer, wrap((req) => pvp.challenge(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/challenge/accept', needPlayer, wrap((req) => pvp.acceptChallenge(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/challenge/cancel', needPlayer, wrap((req) => pvp.cancelChallenge(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/lunge', needPlayer, wrap((req) => pvp.lunge(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/move', needPlayer, wrap((req) => pvp.move(accounts.ensure(req.player), req.body || {})));
  api.post('/mines/pvp/wild', needPlayer, wrap((req) => pvp.meetWild(accounts.ensure(req.player), req.body || {}))); // walked up to a wild bug
  api.post('/mines/pvp/saw', needPlayer, wrap((req) => pvp.sawWild(req.player, req.body || {}))); // caught sight of a wild bug: one for the Bugdex
  api.post('/mines/pvp/jar', needPlayer, wrap((req) => pvp.jar(accounts.ensure(req.player), req.body || {}))); // a jar thrown at the wild bug you are fighting
  api.post('/mines/pvp/forfeit', needPlayer, wrap((req) => { const b = pvp.forfeit(req.player.id); return b ? { battle: pvp.battleView(b, req.player.id) } : { battle: null }; }));
  // EL HALO (Hall of Doors): the shared horde match (free to play; daily wave cash + partner bug XP + saved look).
  elhalo = new ElHalo({ tickMs: env.ELHALO_TICK_MS !== undefined ? Number(env.ELHALO_TICK_MS) : undefined, now: service.now, testHooks: barnTest, store: service.store, accounts: service.accounts, barn });
  elhalo.mount(api, needPlayer);
  pvp.exempt = (pid) => elhalo.current.has(pid); // in the El Halo room the mine heartbeat is held on purpose: not idle
  bichos.mount(api, needPlayer, wrap);
  colonia.mount(api, needPlayer, wrap);
  throwdown.mount(api, needPlayer, wrap);
  // Off the allowlist, the only party thing that works is an invite: look at one party's lobby, join it, play it once seated.
  api.use('/party', (req, res, next) => {
    if (partyOk.can(req.player)) return next();
    const m = req.path.match(/^\/tables\/([A-Za-z0-9]{4,8})(?:\/([a-z]+))?\/?$/);
    if (!m || !req.player) return res.status(404).json({ error: 'Not found' });
    const no = party.guestAccess(req.player, m[1], m[2] || null, req.method);
    return no ? res.status(no.status).json({ error: no.error }) : next();
  });
  party.mount(api, needPlayer, wrap);
  api.get('/mines/foreman', needPlayer, wrap((req) => foreman.view(req.player.id, { phone: phoneOf(req) })));
  api.post('/mines/foreman/answer', needPlayer, wrap((req) => {
    const writtenAt = foreman.doc.pending[req.player.id]?.problemAt;
    const out = foreman.answer(accounts.ensure(req.player), String(req.body?.id || ''), req.body?.answer);
    if (out.correct && writtenAt) detention.answered(req.player, service.now() - writtenAt);
    return out;
  }));
  api.post('/mines/foreman/typing/start', needPlayer, wrap((req) => foreman.startTyping(accounts.ensure(req.player), String(req.body?.id || ''), { phone: phoneOf(req) })));
  api.post('/mines/foreman/typing/submit', needPlayer, wrap((req) => {
    const out = foreman.gradeTyping(accounts.ensure(req.player), String(req.body?.id || ''), req.body?.text, req.body?.trace);
    if (out.fail === 'early' || out.fail === 'keys') detention.pasted(req.player);
    return out;
  }));
  api.post('/mines/finish', needPlayer, wrap((req) => mines.finish(accounts.ensure(req.player), req.body?.shiftId, req.body)));

  // ----- investing (play money) -----
  api.get('/market', wrap(async (req) => ({ quotes: await market.quotes(), portfolio: req.player ? market.portfolio(accounts.ensure(req.player)) : null, bankroll: req.player?.bankroll ?? null })));
  api.post('/market/buy', needPlayer, wrap((req) => market.buy(accounts.ensure(req.player), String(req.body?.sym), req.body?.usd)));
  api.post('/market/sell', needPlayer, wrap((req) => market.sell(accounts.ensure(req.player), String(req.body?.sym), { units: req.body?.units, all: req.body?.all === true })));

  // ----- deleting an account -----
  // Refused while seated at an open table (chips there are real bankroll money). Removes the player record,
  // their sessions, avatar file and any mine shift. Table ledgers keep the name for past results.
  function deletePlayer(p) {
    if (p.bankroll < 0) throw new GameError('Clear your Foreman\u2019s debt before deleting your account.', 409);
    barn.expireBouts();
    if (p.barnBouts?.open) throw new GameError('Cancel your open barn bout before deleting your account.', 409);
    if (conquest.hasPending(p)) throw new GameError('Wait for your Risk bets to settle before deleting your account.', 409);
    if (conquest.data(p).link?.active) throw new GameError('Unlink ConquestK on the Risk bets page before deleting your account.', 409);
    if (conquest.data(p).pendingLink || conquest.linkChanges.has(p.id)) throw new GameError('Finish or unlink your pending ConquestK account link before deleting your account.', 409);
    if (conquest.hasRetainedHistory(p)) throw new GameError('Risk account history must be retained. Contact the Academy operator to anonymize your account.', 409);
    const seated = service.store.allTables().some((t) => t.status !== 'closed' && t.seats.some((x) => x && x.playerId === p.id)) || bj.seatedOpen(p.id) || scum.seatedOpen(p.id);
    if (seated) throw new GameError('Leave your tables first, then delete your account.', 409);
    rooms.forget(p.id);
    try { fs.unlinkSync(avatars.file(p.id)); } catch { /* no photo */ }
    pvp.forget(p.id); mines.forget(p.id); npcs.forget(p.id); mazode.forget(p.id); trades.forget(p.id); // open trade offers called off, held cash returned
    valley.forget(p.id); barn.forget(p.id); foreman.forget(p.id); calhoun.forget(p.id); shop.forget(p.id); slots.forget(p.id); hobbitSlots.forget(p.id); kyleSlots.forget(p.id); slotsEngagement.forget(p.id); slotsFun.forget(p.id); foff.forget(p.id); bunkmanji.forget(p.id);
    for (const [k, x] of Object.entries(sessions.doc.sessions)) if (x.playerId === p.id) delete sessions.doc.sessions[k];
    sessions.save();
    service.forgetPlayer(p.id); // also drops a guest's browser token, so it stops working right away
  }
  api.delete('/me', needPlayer, wrap(async (req, res) => {
    const p = req.player;
    if (req.body?.confirm !== 'DELETE') throw new GameError('Type DELETE to confirm.', 400);
    if (p.login?.hash && !(await verifyPassword(String(req.body?.password || ''), p.login.hash))) throw new GameError('That password is not right.', 401);
    deletePlayer(p);
    res.setHeader('Set-Cookie', 'bba_sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure');
    return { deleted: true };
  }));
  // Operator path, no network surface: put a JSON list of usernames/ids in <data>/admin-delete.json and
  // restart; each is deleted with the same rules as above on boot and the file is renamed to *.done.
  (function pendingDeletes() {
    const f = path.join(service.store.dir, 'admin-delete.json');
    if (!fs.existsSync(f)) return;
    let list = [];
    try { list = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { list = []; }
    const results = (Array.isArray(list) ? list : []).map((key) => {
      const k = String(key).toLowerCase();
      const p = service.store.players[key] || Object.values(service.store.players).find((x) => x.login?.username === k);
      if (!p) return `${key}: not found`;
      try { deletePlayer(p); return `${key}: deleted`; } catch (e) { return `${key}: kept (${e.message})`; }
    });
    console.log('[admin-delete]', results.join('; '));
    fs.writeFileSync(`${f}.done`, JSON.stringify({ at: service.now(), results }, null, 2));
    fs.unlinkSync(f);
  })();

  // ----- Slack turn alerts -----
  api.get('/me/slack', needPlayer, wrap((req) => (req.query.check ? slack.check(req.player) : slack.status(req.player))));
  api.post('/me/slack/prefs', needPlayer, wrap((req) => slack.setOn(req.player, req.body?.on !== false)));
  api.post('/me/slack', needPlayer, wrap((req) => slack.connect(req.player, req.body?.email)));
  api.delete('/me/slack', needPlayer, wrap((req) => slack.disconnect(req.player)));
  api.post('/me/slack/test', needPlayer, wrap((req) => slack.test(req.player)));
  // Email + web push turn alerts: one set of switches (email, push, per game). See server/turnAlerts.js.
  api.get('/me/notify', needPlayer, wrap((req) => alerts.status(req.player)));
  api.post('/me/notify/prefs', needPlayer, wrap(async (req) => { const out = await alerts.setPrefs(req.player, req.body); if (req.body?.push === true) await gold.claim(req.player); return out; }));
  api.post('/me/notify/email', needPlayer, wrap((req) => alerts.setEmail(req.player, req.body?.email)));
  api.delete('/me/notify/email', needPlayer, wrap((req) => alerts.clearEmail(req.player)));
  api.post('/me/notify/test', needPlayer, wrap((req) => alerts.test(req.player, req.body?.channel === 'push' ? 'push' : 'email')));
  api.post('/me/notify/push', needPlayer, wrap(async (req) => {
    const out = await alerts.subscribe(req.player, { subscription: req.body?.subscription, standalone: req.body?.standalone === true });
    await gold.claim(req.player); // notifications on is the whole price of Leprechaun Gold
    return out;
  }));
  // Leprechaun Gold and the Foreman's math worksheet (server/leprechaunGold.js).
  api.get('/leprechaun', wrap((req) => gold.view(req.player)));
  api.post('/leprechaun/claim', needPlayer, wrap(async (req) => ({ ...(await gold.claim(req.player)), ...gold.view(req.player) })));
  api.get('/foreman-math', needPlayer, wrap((req) => gold.worksheet(req.player)));
  api.post('/foreman-math', needPlayer, wrap((req) => gold.submit(req.player, req.body?.answers)));
  api.delete('/me/notify/push', needPlayer, wrap((req) => alerts.unsubscribePush(req.player, req.body?.endpoint)));
  // The service worker's ack of a delivered push. No session: the one-use nonce that only a real push can carry is the proof.
  api.post('/push/ack', wrap((req) => alerts.ack(req.body?.nonce, req.body?.standalone === true)));

  // ----- the General Store (play money only) -----
  // test hook (local dev server only, and only with SHOP_TEST_CASH=1): set your own play-money bankroll for the e2e
  if (barnTest && Number(env.SMOKE_TEST_GAP_MS) > 0) SMOKE.gapMs = Number(env.SMOKE_TEST_GAP_MS); // e2e only: shorter tobacco queue gap
  if (barnTest && env.SHOP_TEST_CASH === '1') api.post('/dev/cash', needPlayer, wrap((req) => { const p = accounts.ensure(req.player); const want = Math.max(0, Math.floor(Number(req.body?.to) || 0)); accounts.change(p, want - p.bankroll, 'dev', 'e2e cash'); return { bankroll: p.bankroll }; }));
  // test hook (local dev server only, BARN_TEST_SPECIES=1): swap your own hatched bug's species, so the e2e can page every Field notes sheet
  if (barnTest && env.BARN_TEST_SPECIES === '1') api.post('/dev/species', needPlayer, wrap((req) => { const pen = barn.doc.pens[req.player.id]; const id = String(req.body?.id || ''); if (!pen || !BUGS.some((b) => b.id === id)) throw new GameError('no', 400); pen.species = id; if (pen.stage === 'creature') pen.name = givenName(id, pen.name); barn.save(); return { species: id, name: pen.name }; }));
  api.get('/bj', needPlayer, wrap((req) => ({ ...bj.info(), tables: bj.list(req.player) })));
  api.post('/bj/preview', needPlayer, wrap((req) => bj.preview(req.body?.settings || {})));
  api.post('/bj/tables', needPlayer, wrap((req) => bj.create(req.player, req.body || {})));
  api.get('/bj/tables/:code', needPlayer, wrap((req) => bj.view(req.player, req.params.code), 'bj'));
  for (const [path, fn] of Object.entries({ join: (p, c, b) => bj.join(p, c, b?.ack === true), start: (p, c) => bj.start(p, c), leave: (p, c) => bj.leave(p, c), close: (p, c) => bj.close(p, c), sitout: (p, c) => bj.sitOut(p, c),
    bet: (p, c, b) => bj.bet(p, c, b), sneak: (p, c, b) => bj.sneak(p, c, b), insure: (p, c, b) => bj.insure(p, c, b?.yes), act: (p, c, b) => bj.act(p, c, b?.action), house: (p, c, b) => bj.setHouse(p, c, b?.playerId), 'kash-catch': (p, c) => bj.kashCatch(p, c), 'kash-hit': (p, c, b) => bj.kashHit(p, c, b), 'kash-finish': (p, c, b) => bj.kashFinish(p, c, b), 'kash-dismiss': (p, c) => bj.kashDismiss(p, c), autopilot: (p, c, b) => bj.setAutopilot(p, c, b?.on), deal: (p, c, b) => bj.dealerAct(p, c, b?.action), tip: (p, c, b) => bj.tip(p, c, b), say: (p, c, b) => bj.say(p, c, b?.text), presence: (p, c, b) => bj.presence(p, c, b) })) {
    api.post(`/bj/tables/:code/${path}`, needPlayer, wrap((req) => fn(req.player, req.params.code, req.body || {})));
  }
  // Async Scum: /scum (your tables) and /scum/CODE (invite link)
  api.get('/scum', needPlayer, wrap((req) => ({ limits: LIMITS_SCUM, payouts: scum.payouts, tables: scum.list(req.player) })));
  api.post('/scum/tables', needPlayer, wrap((req) => scum.create(req.player, req.body || {})));
  api.get('/scum/tables/:code', needPlayer, wrap((req) => scum.view(req.player, req.params.code, { away: 'away' in req.query }), 'scum'));
  for (const [path, fn] of Object.entries({ join: (p, c) => scum.join(p, c), start: (p, c) => scum.start(p, c), leave: (p, c) => scum.leave(p, c), close: (p, c) => scum.close(p, c),
    play: (p, c, b) => scum.play(p, c, b.cards), pass: (p, c) => scum.pass(p, c), tribute: (p, c, b) => scum.tribute(p, c, b.beg), give: (p, c, b) => scum.give(p, c, b.cards),
    say: (p, c, b) => scum.say(p, c, typeof b.text === 'string' ? b.text : '') })) {
    api.post(`/scum/tables/:code/${path}`, needPlayer, wrap((req) => fn(req.player, req.params.code, req.body || {})));
  }
  api.post('/scum/tables/:code/royal', needPlayer, wrap((req) => scum.command(req.player, req.params.code, req.body || {})));
  api.post('/scum/tables/:code/royal/seen', needPlayer, wrap((req) => scum.seenRoyal(req.player, req.params.code, req.body || {})));
  api.get('/slots/jackpots', needPlayer, wrap(() => ({ 'tootin-weenies': slots.jackpot.view(), 'hobbit-hole': hobbitSlots.jackpot.view(), 'kyle-the-lamanite': kyleSlots.jackpot.view() })));
  api.get('/slots', needPlayer, wrap((req) => slots.view(req.player)));
  api.post('/slots/spin', needPlayer, wrap((req) => slots.spin(req.player, req.body?.bet, { auto: req.body?.auto === true })));
  api.post('/slots/end', needPlayer, wrap((req) => slots.end(req.player)));
  api.get('/slots/hobbit-hole', needPlayer, wrap((req) => hobbitSlots.view(req.player)));
  api.post('/slots/hobbit-hole/spin', needPlayer, wrap((req) => hobbitSlots.spin(req.player, req.body?.bet, { auto: req.body?.auto === true })));
  api.post('/slots/hobbit-hole/end', needPlayer, wrap((req) => hobbitSlots.end(req.player)));
  api.get('/slots/kyle-the-lamanite', needPlayer, wrap((req) => kyleSlots.view(req.player)));
  api.post('/slots/kyle-the-lamanite/spin', needPlayer, wrap((req) => kyleSlots.spin(req.player, req.body?.bet, { auto: req.body?.auto === true })));
  api.post('/slots/kyle-the-lamanite/end', needPlayer, wrap((req) => kyleSlots.end(req.player)));
  api.post('/slots/kyle-the-lamanite/ack', needPlayer, wrap((req) => kyleSlots.ackReplay(req.player, req.body || {})));
  api.post('/slots/kyle-the-lamanite/buy', needPlayer, wrap((req) => kyleSlots.buyFeature(req.player, req.body || {})));
  api.get('/slots/engagement', needPlayer, wrap((req) => slotsEngagement.fullView(req.player)));
  api.post('/slots/daily-spin', needPlayer, wrap((req) => {
    const machine = req.body?.machine === 'hobbit-hole' ? 'hobbit-hole' : req.body?.machine === 'tootin-weenies' ? 'tootin-weenies' : req.body?.machine === 'kyle-the-lamanite' ? 'kyle-the-lamanite' : '';
    const target = machine === 'hobbit-hole' ? hobbitSlots : machine === 'tootin-weenies' ? slots : machine === 'kyle-the-lamanite' ? kyleSlots : null;
    if (!target) throw new GameError('Pick a valid slot machine.', 400);
    return slotsEngagement.claimDailySpin(req.player, machine, (effectiveBet, meta) => target.freeSpin(req.player, effectiveBet, meta));
  }));
  // Read-only: biggest hit tonight and the current visit's totals (never changes anything).
  api.get('/slots/fun', needPlayer, wrap((req) => slotsFun.peek(req.player.id)));
  // The player left a machine: returns the visit recap once (10+ spins), then starts a fresh visit. No money moves.
  api.post('/slots/recap', needPlayer, wrap((req) => slotsFun.takeRecap(req.player.id)));
  api.post('/slots/title', needPlayer, wrap((req) => slotsEngagement.setTitle(req.player, req.body?.titleId ?? null)));
  // Horror Night override for local testing and the e2e: {on: true|false|null}. DEV_LOGIN only; never in production.
  if (barnTest) api.post('/dev/kyle-force', needPlayer, wrap((req) => { const f = req.body?.feature; kyleSlots.force = ['wildCharge', 'rebukeMystery', 'hoardPick', 'holdSpin', 'freeSpins'].includes(f) ? f : null; return { force: kyleSlots.force }; }));
  if (barnTest) api.post('/dev/horror', needPlayer, wrap((req) => { const v = req.body?.on; mines.horrorForce = v === true || v === false ? v : null; return { force: mines.horrorForce, on: mines.horrorOn() }; }));
  if (barnTest) api.post('/dev/worms', needPlayer, wrap((req) => mines.debugWorm(req.player, req.body || {})));
  if (barnTest) api.post('/dev/legend', needPlayer, wrap((req) => mines.forceStick(req.player.id, req.body?.on)));
  if (barnTest) api.post('/dev/steeze', needPlayer, wrap((req) => mines.forceSteeze(req.player.id, req.body?.on)));
  if (barnTest) api.post('/dev/tamperer', needPlayer, wrap((req) => { const v = req.body?.on; mines.tampererForce = v === 1 || v === 2 ? v : v === false ? false : null; return { force: mines.tampererForce, lostBug: mines.lostBugToHeeshee(req.player.id) }; }));
  if (barnTest) api.post('/dev/heeshee', needPlayer, wrap((req) => {
    const v = req.body?.on; mines.heesheeForce = v === true || v === false ? v : null;
    let bug = null;
    if (req.body?.bug) {
      const id = req.player.id;
      try {
        const now = service.now();
        const view = barn.view(id);
        if (view?.pen?.stage !== 'creature') {
          try { barn.layEgg(id); } catch { /* already has an egg or a bug */ }
          const pen = barn.doc.pens[id];
          if (pen?.stage === 'egg' && barn.hatchIfDue(id, pen, (pen.hatchAt || now) + 1)) barn.save();
        }
        bug = barn.view(id)?.pen?.stage === 'creature' ? { name: barn.view(id).pen.name, species: barn.view(id).pen.species } : null;
      } catch (e) { bug = { error: String(e.message || e) }; }
    }
    return { force: mines.heesheeForce, bug };
  }));
  // The Chimera Pickaxe for the e2e: {purpleMs} makes the partner due and puts purple acid that many ms into each shift;
  // {fuse: true} fuses the partner now; {clear: true} empties the pick and stops the purple. DEV_LOGIN only; never in production.
  if (barnTest) api.post('/dev/chimera', needPlayer, wrap((req) => {
    const id = req.player.id, b = req.body || {};
    if (b.clear) { delete barn.doc.chimera[id]; barn.save(); mines.purpleForce = null; return { chimera: null }; }
    if (barn.doc.pens[id]?.stage !== 'creature') {
      try { barn.layEgg(id); } catch { /* already has an egg or a bug */ }
      const pen = barn.doc.pens[id];
      if (pen?.stage === 'egg' && barn.hatchIfDue(id, pen, (pen.hatchAt || service.now()) + 1)) barn.save();
    }
    if (b.purpleMs === 0) mines.purpleForce = null;
    if (Number(b.purpleMs) > 0) { const pen = barn.doc.pens[id]; if (pen?.stage === 'creature') { pen.xp = Math.max(pen.xp || 0, xpFor(11)); barn.save(); } mines.purpleForce = Number(b.purpleMs); }
    const fused = b.fuse ? barn.fuseChimera(id) : null;
    return { chimera: fused || mines.chimera(id), purpleMs: mines.purpleForce };
  }));
  if (barnTest) api.post('/dev/holdem-rig', needPlayer, wrap((req) => {
    const deck = req.body?.deck;
    service.rigDeck(String(req.body?.code || '').toUpperCase(), req.player, deck);
    return { ok: true };
  }));
  if (barnTest) api.post('/dev/bj-rig', needPlayer, wrap((req) => {
    const t = bj.table(req.body?.code); if (t.hostId !== req.player.id && t.house.id !== req.player.id) throw new GameError('no', 403);
    const deck = req.body?.deck; if (!Array.isArray(deck) || deck.length < 4) throw new GameError('Need a deck.', 400);
    t.deck = deck.slice();
    if (t.lanes) for (const l of Object.values(t.lanes)) l.deck = deck.slice();
    bj.save(); return { ok: true, left: t.deck.length };
  }));
  if (barnTest) api.post('/dev/bj-pit', needPlayer, wrap((req) => bj.forcePit(req.player, req.body?.code, req.body || {})));
  api.get('/briefcase', needPlayer, wrap((req) => briefcase.view(req.player))); // own items only; never writes
  api.get('/shop', needPlayer, wrap((req) => shop.view(req.player)));
  api.post('/shop/buy', needPlayer, wrap((req) => shop.buy(req.player, String(req.body?.id || ''), { confirm: req.body?.confirm === true, bug: req.body?.bug ?? null, equip: req.body?.equip === true })));
  api.post('/shop/equip', needPlayer, wrap((req) => shop.equip(req.player, { id: req.body?.id == null ? null : String(req.body.id), slot: String(req.body?.slot || ''), bug: req.body?.bug ?? null })));
  api.post('/shop/use', needPlayer, wrap((req) => shop.use(req.player, String(req.body?.id || ''), { bug: req.body?.bug ?? null })));
  api.post('/shop/fit', needPlayer, wrap((req) => { const b = req.body || {}; return shop.setFit(req.player, { id: String(b.id || ''), x: b.x, y: b.y, s: b.s, reset: b.reset === true }); }));
  // v36: gags (formerly pranks).
  const optOut = wrap((req) => shop.setNoGags(req.player, req.body?.optOut === true));
  const fireGag = wrap((req) => {
    const t = service.getTable(req.params.code);
    const ev = shop.gag(t, req.player, { item: String(req.body?.item || ''), target: String(req.body?.target || '') });
    service.mutate(t.code, (tb, ctx) => recordTableMoment(tb, 'gag', { ...ev, name: ITEM[ev.item].name }, ctx), req.player.id);
    service.push(t.code, { gag: ev });
    return { ok: true, gag: ev };
  });
  const hostGags = wrap((req) => {
    const t = service.getTable(req.params.code);
    shop.setTableOff(t, req.player, req.body?.off === true);
    service.push(t.code, { gagsOff: req.body?.off === true });
    return tableView(t.code, req.player);
  });
  // v37: tobacco moments (one-time use; queued one a minute per table; kept 24h so each viewer sees it once).
  api.post('/me/smoke', needPlayer, wrap((req) => shop.setNoSmoke(req.player, req.body?.optOut === true)));
  api.post('/tables/:code/smoke', needPlayer, wrap((req) => {
    const t = service.getTable(req.params.code);
    const ev = shop.smoke(t, req.player, { item: String(req.body?.item || '') });
    service.mutate(t.code, (tb, ctx) => recordTableMoment(tb, 'smoke', ev, ctx), req.player.id);
    service.push(t.code, { smoke: ev });
    return { ok: true, smoke: ev };
  }));
  // Calhoun the Cowboy Cricket: a cigarette for a read of your own hand. Everyone sees him light up; only you get the advice.
  api.post('/tables/:code/calhoun', needPlayer, wrap((req) => {
    const t = service.getTable(req.params.code);
    const r = calhoun.ask(t, req.player, { item: req.body?.item ? String(req.body.item) : null });
    if (r.spent && !r.pocketed) service.push(t.code, { calhoun: { at: service.now(), by: req.player.name } });
    return r;
  }));
  // v52: spectacles (one-time use, the whole table watches; follows the gag switches).
  api.post('/tables/:code/spectacle', needPlayer, wrap((req) => { // (not /show: that one shows your cards)
    const t = service.getTable(req.params.code);
    const ev = shop.spectacle(t, req.player, { item: String(req.body?.item || '') });
    service.mutate(t.code, (tb, ctx) => recordTableMoment(tb, 'show', ev, ctx), req.player.id);
    service.push(t.code, { show: ev });
    return { ok: true, show: ev };
  }));
  api.post('/tables/:code/tobacco', needPlayer, wrap((req) => {
    const t = service.getTable(req.params.code);
    shop.setSmokeOff(t, req.player, req.body?.off === true);
    service.push(t.code, { smokeOff: req.body?.off === true });
    return tableView(t.code, req.player);
  }));
  api.post('/me/gags', needPlayer, optOut);
  api.post('/tables/:code/gag', needPlayer, fireGag);
  api.post('/tables/:code/gags', needPlayer, hostGags);

  // ----- avatars -----
  api.post('/me/avatar', needPlayer, wrap((req) => ({ avatar: avatars.setAvatar(req.player, req.body || {}) })));
  api.post('/me/avatar/skin-tone', needPlayer, wrap((req) => ({ avatar: avatars.setSkinTone(req.player, req.body?.skinTone) })));
  api.delete('/me/avatar', needPlayer, wrap((req) => { avatars.remove(req.player); return { avatar: avatars.info(req.player) }; }));
  api.get('/avatars/:id.png', (req, res) => {
    const buf = avatars.read(req.params.id);
    if (!buf) return res.status(404).json({ error: 'No avatar' });
    res.set('cache-control', 'public, max-age=86400').type('png').send(buf);
  });
  // The dealer: a low-poly cut-out made from a photo Tyler supplied. Only the low-poly version is deployed.
  const dealerPath = dealerFile || path.join(import.meta.dirname, 'assets', 'dealer.png');
  api.get('/dealer.png', (req, res) => (fs.existsSync(dealerPath) ? res.set('cache-control', 'public, max-age=86400').type('png').sendFile(dealerPath) : res.status(404).json({ error: 'No dealer' })));
  // The mine tamperers' painted art: private overlay files (gitignored), 404 without them; the mine then draws its own.
  for (const n of [1, 2]) {
    const art = path.join(import.meta.dirname, 'assets', `mine-visitor-${n}.png`);
    api.get(`/mine-visitor-${n}.png`, (req, res) => (fs.existsSync(art) ? res.set('cache-control', 'public, max-age=86400').type('png').sendFile(art) : res.status(404).json({ error: 'No art here.' })));
  }
  const steezePath = path.join(import.meta.dirname, 'assets', 'steeze.png');
  const steezeEvoPath = path.join(import.meta.dirname, 'assets', 'steeze-evo.png');
  api.get('/steeze.png', (req, res) => (fs.existsSync(steezePath) ? res.set('cache-control', 'public, max-age=86400').type('png').sendFile(steezePath) : res.status(404).json({ error: 'No STEEZE' })));
  api.get('/steeze-evo.png', (req, res) => (fs.existsSync(steezeEvoPath) ? res.set('cache-control', 'public, max-age=86400').type('png').sendFile(steezeEvoPath) : res.status(404).json({ error: 'No evolved STEEZE' })));

  const geo = new Geo({ store: service.store, now: service.now, fetchImpl: geoFetch !== undefined ? geoFetch : (env.ADMIN_GEO === '0' ? null : globalThis.fetch) });
  api.get('/admin/bj/pov-preview', (req, res) => {
    if (!isAdmin(req, adminCfg)) return res.status(403).json({ error: 'Not found' });
    res.set('Cache-Control', 'no-store');
    res.json({ preview: true, label: 'Preview: not a real game', path: '/admin/bj-preview' });
  });
  api.get('/admin/mine-preview', (req, res) => {
    if (!isAdmin(req, adminCfg)) return res.status(403).json({ error: 'Not found' });
    res.set('Cache-Control', 'no-store');
    res.json({ preview: true, label: 'Preview: not a real shift', path: '/admin/mine-preview' });
  });
  api.get('/admin/bj/pov', needPlayer, (req, res) => {
    if (!isAdmin(req, adminCfg)) return res.status(403).json({ error: 'Not found' });
    res.set('Cache-Control', 'no-store');
    res.json({ enabled: !bj.povDisabled() });
  });
  api.post('/admin/bj/pov', needPlayer, wrap((req) => {
    if (!isAdmin(req, adminCfg)) { const e = new GameError('Not found', 403); throw e; }
    if (typeof req.body?.enabled !== 'boolean') throw new GameError('enabled must be true or false', 400);
    return bj.setPovEnabled(req.body.enabled);
  }));
  // Back office, Big Hands tab: names and faces to cast in a preview of the big-pot shows. Read only.
  api.get('/admin/big-hands/cast', (req, res) => {
    if (!isAdmin(req, adminCfg)) return res.status(403).json({ error: 'Not found' });
    res.set('Cache-Control', 'no-store');
    res.json({ me: req.player.id, players: Object.values(service.store.players).map((p) => ({ id: p.id, name: p.name, avatar: avatars.info(p) })) });
  });
  api.get('/admin/wanted', (req, res) => {
    if (!isAdmin(req, adminCfg)) return res.status(403).json({ error: 'Not found' });
    res.json(wanted.status());
  });
  api.post('/admin/wanted', needPlayer, wrap((req) => {
    if (!isAdmin(req, adminCfg)) { const e = new GameError('Not found', 403); throw e; }
    const body = req.body || {};
    const patch = {};
    if (body.enabled !== undefined) patch.enabled = !!body.enabled;
    if (body.channel !== undefined) patch.channel = String(body.channel);
    return wanted.setConfig(patch);
  }));
  api.get('/admin/wanted-poster', (req, res) => {
    if (!isAdmin(req, adminCfg)) return res.status(403).json({ error: 'Not found' });
    try {
      const name = String(req.query.name || SAMPLE_NAME).slice(0, 40);
      const png = wanted.previewPng({ name });
      res.set('Cache-Control', 'no-store');
      res.type('image/png').end(png);
    } catch (e) {
      res.status(500).json({ error: 'Could not render the sample poster' });
    }
  });

  mountAdmin({ api, wrap, telemetry, geo, cfg: adminCfg, mines, getUsageCtx: () => ({
    now: service.now(), players: service.store.players, ledger: telemetry.readLedger(), events: telemetry.readEvents(), access: telemetry.doc, sessions: sessions.doc.sessions,
    battles: barn.battleLog?.doc?.entries || [], tables: service.store.allTables(), tracked: usageLog.days(), trackedSince: usageLog.since }), getCtx: () => ({
    now: service.now(), players: service.store.players, ledger: telemetry.readLedger(), events: telemetry.readEvents(), access: telemetry.doc, worth: netWorth,
    docs: { mines: mines.doc, pvp: pvp.doc, fawn: fawn.doc, monorail: monorail.doc, foff: foff.doc, slots: slots.doc, blackjack: bj.doc, sessions: sessions.doc },
    stickDay: mines.stickDayInfo(), files: dataFiles(service.store.dir) }) });
  mountDetention({ api, wrap, needPlayer, detention, isAdmin: (req) => isAdmin(req, adminCfg), players: () => service.store.players });
  mountConquest({ app, api, conquest, auth, wrap });
  api.use((req, res) => res.status(404).json({ error: 'Not found' }));
  // Links in the emails (public, signed tokens, no session). Unsubscribe is one click and has an undo; confirming an
  // address takes a button press (so a mail scanner opening the link can't confirm it).
  const page = (res, status, title, body, action) => res.status(status).set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).type('html').send(notePage({ title, body, action }));
  const unsub = (req, res) => {
    const p = alerts.unsubscribe(req.query.t, false);
    if (!p) return page(res, 400, 'That link has expired', 'Open your email settings from your profile to change what you get.');
    return page(res, 200, 'You are unsubscribed', 'No more turn emails. Push alerts and the other switches are untouched. Changed your mind?', { href: `/email/resubscribe?t=${encodeURIComponent(req.query.t)}`, label: 'Turn emails back on' });
  };
  app.get('/email/unsubscribe', unsub);
  app.post('/email/unsubscribe', unsub); // RFC 8058 one-click (List-Unsubscribe-Post)
  app.post('/email/resubscribe', (req, res) => alerts.unsubscribe(req.query.t, true)
    ? page(res, 200, 'Turn emails are back on', 'We will email you when it is your turn, and never more than a few a day.')
    : page(res, 400, 'That link has expired', 'Open your email settings from your profile to change what you get.'));
  app.get('/email/confirm', (req, res) => alerts.verify(req.query.t, 'c')
    ? page(res, 200, 'Email me at this address?', 'One tap and turn emails start going here.', { href: `/email/confirm?t=${encodeURIComponent(req.query.t)}`, label: 'Yes, email me' })
    : page(res, 400, 'That link has expired', 'Ask for a new confirmation email from your profile.'));
  app.post('/email/confirm', (req, res) => alerts.confirm(req.query.t)
    ? page(res, 200, 'Confirmed', 'Turn emails are on for this address. You can switch them off any time from your profile.')
    : page(res, 400, 'That link has expired', 'Ask for a new confirmation email from your profile.'));
  app.get('/email/stop', (req, res) => alerts.verify(req.query.t, 's')
    ? page(res, 200, 'Stop emailing this address?', 'We will not send it anything else from Buffalo Bill\u2019s Academy.', { href: `/email/stop?t=${encodeURIComponent(req.query.t)}`, label: 'Never email this address' })
    : page(res, 400, 'That link has expired', 'Nothing was changed.'));
  app.post('/email/stop', (req, res) => alerts.stop(req.query.t)
    ? page(res, 200, 'Done', 'We will not email that address again.')
    : page(res, 400, 'That link has expired', 'Nothing was changed.'));
  app.use('/api', api);

  app.get('/wanted/:id.png', (req, res) => {
    const png = wanted.readPublic(req.params.id);
    if (!png) return res.status(404).type('text').send('Not found');
    res.set({ 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.type('image/png').end(png);
  });
  // THE GFR Party pages and art: a plain 404 for anyone off the allowlist (signed out included), before the SPA fallback, except:
  // An invite link (/party/CODE) opens for everyone: the page is only the app shell, and the API decides what a visitor
  // sees (signed out, the app shows a sign-in). The art is for signed-in players. Everything else stays private.
  const inviteLink = (u) => /^\/party\/(?!practice\/?$)[A-Za-z0-9]{4,8}\/?$/.test(u);
  app.get(['/party', '/party/{*rest}', '/party-art/{*rest}'], auth, (req, res, next) => {
    if (partyOk.can(req.player)) return next();
    if (inviteLink(req.path) || (req.path.startsWith('/party-art/') && req.player)) return next();
    return res.status(404).type('text').send('Not found');
  });
  app.get('/privacy', (req, res) => res.type('html').send(PRIVACY_HTML));
  app.get('/terms', (req, res) => res.type('html').send(TERMS_HTML));
  // Crawlers get these two files themselves; without the routes the SPA fallback answers them with the app shell.
  app.get('/robots.txt', (req, res) => res.set('Cache-Control', 'public, max-age=3600').type('text/plain').send(robotsTxt(env.PUBLIC_URL)));
  app.get('/sitemap.xml', (req, res) => res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(sitemapXml(env.PUBLIC_URL)));
  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    // Fly's proxy doesn't compress, so vite.config.js gzips the big files at build time and writes <file>.gz next to
    // each one: the Hall of Doors' Doom and Nanosaur builds and the app's own bundles. These routes stream the .gz from
    // disk (nothing held in this small machine's memory, nothing compressed while people wait), with a size hint for
    // the doors' progress bars. Fixed names or types only; without a .gz (dev) or gzip support it falls through to the
    // plain static file.
    const gzFrom = (dir, typeOf, cacheControl) => {
      const meta = new Map();
      return (req, res, next) => {
        const type = typeOf(req.params.file);
        if (!type || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
        let hit = meta.get(req.params.file);
        if (!hit) {
          const f = path.join(dir, req.params.file), gz = `${f}.gz`;
          if (!fs.existsSync(f) || !fs.existsSync(gz)) return next();
          const raw = fs.statSync(f), z = fs.statSync(gz);
          hit = { gz, gzSize: z.size, size: raw.size, etag: `"n${raw.size.toString(36)}-${Math.floor(raw.mtimeMs).toString(36)}-${z.size.toString(36)}"` };
          meta.set(req.params.file, hit);
        }
        if (req.headers['if-none-match'] === hit.etag) return res.status(304).end();
        res.set({ 'Content-Type': type, 'Content-Encoding': 'gzip', 'Content-Length': hit.gzSize, 'X-Bba-Size': hit.size, ETag: hit.etag, Vary: 'Accept-Encoding', 'Cache-Control': cacheControl });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(hit.gz).on('error', () => res.destroy()).pipe(res);
      };
    };
    const DOOM_GZ = { 'websockets-doom.wasm': 'application/wasm', 'websockets-doom.js': 'text/javascript; charset=utf-8', 'freedoom1.wad': 'application/octet-stream' };
    const NANO_GZ = { 'Nanosaur.data': 'application/octet-stream', 'Nanosaur.wasm': 'application/wasm', 'Nanosaur.js': 'text/javascript; charset=utf-8' };
    const ASSET_GZ = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', wasm: 'application/wasm', svg: 'image/svg+xml' };
    app.get('/doom/:file', gzFrom(path.join(staticDir, 'doom'), (f) => Object.hasOwn(DOOM_GZ, f) && DOOM_GZ[f], 'public, max-age=86400'));
    app.get('/nanosaur/:file', gzFrom(path.join(staticDir, 'nanosaur'), (f) => Object.hasOwn(NANO_GZ, f) && NANO_GZ[f], 'public, max-age=86400'));
    // Vite names these by content hash, so a new build means a new name: cache them for good.
    app.get('/assets/:file', gzFrom(path.join(staticDir, 'assets'), (f) => /^[\w.-]+$/.test(f) && ASSET_GZ[f.split('.').pop()], 'public, max-age=31536000, immutable'));
    const appHtml = () => fs.readFileSync(path.join(staticDir, 'index.html'), 'utf8');
    // The SPA shell names this deploy's hashed bundles, so it must never be cached: a stale
    // index.html on iOS Safari/Chrome would keep loading the previous deploy's JS.
    const NO_CACHE = 'no-cache, no-store, must-revalidate';
    const noCacheHtml = (res) => res.set({ 'Cache-Control': NO_CACHE, Pragma: 'no-cache', Expires: '0' });
    const sendApp = (req, res) => { noCacheHtml(res); res.type('html').send(injectEventThemeScript(applyHtmlMeta(appHtml(), req.path), env.EVENT_THEME)); };
    // /elhalo is the game route. public/elhalo/ holds musica and the lobby thumb, and express.static
    // would 301 /elhalo to /elhalo/ (a path the client treats as the lobby). Serve the app instead.
    app.get(['/elhalo', '/elhalo/'], sendApp);
    app.use(express.static(staticDir, {
      index: false,
      maxAge: '1h',
      // a direct /index.html (or any other .html) hit gets the same no-cache treatment as the shell
      setHeaders: (res, file) => {
        if (file.endsWith('.html')) noCacheHtml(res);
        else if (/[\\/](sw\.js|manifest\.webmanifest)$/.test(file)) res.set('Cache-Control', 'no-cache'); // the service worker must update promptly
        else if (file.startsWith(path.resolve(staticDir, 'assets') + path.sep)) res.set('Cache-Control', 'public, max-age=31536000, immutable'); // Vite names these by content hash: a new build means a new name
      },
    }));
    app.get('/{*splat}', sendApp);
  } else {
    app.get('/', (req, res) => res.type('text').send('API is running. Build the web app with `npm run build` to play in the browser.'));
  }
  const shutdown = () => { valley.close(); alerts.close(); elhalo.shutdown(); unregisterScumTurns(); unregisterBichosTurns(); bichos.stop(); colonia.stop(); party.stop(); scum.stop(); telemetry.shutdown(); usageLog.shutdown(); clearInterval(pvpSweep); conquest.shutdown(); gold.close(); service.shutdown(); market.shutdown(); slack.shutdown(); wanted.shutdown(); promptnessBonus.shutdown(); watchStipends.stop(); };
  return { app, service, shutdown, leprechaun: gold, monorail, valley, bj, scum, telemetry, elhalo, bichos, colonia, throwdown, party, alerts, installBonus, promptnessBonus, npcs, detention };
}
