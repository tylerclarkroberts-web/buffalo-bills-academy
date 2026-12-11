# Hoedown (party board)

Mario Party style board game on the board **Dead Bug Gulch**. The plan for what's next is in [gfr-party-roadmap.md](gfr-party-roadmap.md). 2–4 seats (CPU fill allowed), 6/10/15 rounds, async with 24-hour turns.

## Code map
- `server/party/rules.js`: pure, seeded game rules (board graph, spaces, items, events, buckle, bonuses). Every rule change is a push to `g.feed`; turn-end/minigame/mg-result/finale events carry a `snap` for client playback.
- `server/party/minigames.js`: the fifteen mini games (caps, CPU score spreads, `live: true` on the seven live ones).
- `server/party/index.js`: tables, clocks, live lobbies, money (`PartyMoney`), routes under `/api/party/*`, turn alert facts.
- `client/src/party/`: `PartyPage` (front + practice), `Table` (lobby, playback, controls, live lobby, bet slip), `Board` (SVG world), `Overlays`, `Runner` + `games/*.js` (canvas mini games).

## Clocks
- Every decision has a 24h clock; a reminder fact fires 4h before expiry. Timeouts: auto-roll and take the first fork/skip shop; async mini game scores 0; no side bet.
- Live mini games (quickdraw, derby, whack, bottles, chili, spank, vespa) open a lobby for up to 48h. Presence is a heartbeat on `POST /api/party/tables/:code/here` (stale after 12s). When every active human is present a 4s 3-2-1 starts on a shared clock; a drop reverts to gathering. A mid-run drop scores 0. After 48h the round falls back to play-anytime with a fresh 24h clock.
- `PARTY_TICK_MS=0` disables the background tick so tests drive the clock with `party.now`.

## Money
Play money only, through `accounts.change` with types `party-buyin`, `party-bet`, `party-win`, `party-bet-win`, `party-refund`. Every move is keyed (pending → done, reconciled on boot) so payouts are idempotent; balances never go negative. Escrow is counted in the owner's net worth as the private `partyEscrow`. `canBet` is not used by Hoedown (it only gates Conquest).

## The special games (15 mini games: 7 live, 8 play-anytime)
- **Wild Cow Milking** (async): grab her and hold on through the bucking, then squeeze L/R on the beat; strain breaks her free.
- **Birthday Spankings** (live, free-for-all): the birthday kid is whoever has had the fewest birthdays (a seeded coin toss on ties), so it goes round. The kid runs; everyone else chases with a paddle. The kid escapes (and wins) if their score is at least the best chaser's; otherwise the chasers rank by swats and the kid is last. Cartoon slapstick only.
- **Shoot Your Shot** (async, free-for-all, no side bets): everyone tries to get Holly's attention and she always walks off, so nobody wins. If Breiden's account is at the table, a guitar drops, he sings "Dear Holly" and he wins (winner payout); everyone else gets the losing payout. Bets are refused with "No bets on this one."
- **Vespa Touge** (live, 2v2): two pink Vespas, a driver steering and a sidecar leaning into each turn; team score is the average.
- **Keetch Ball** (async, mode `boss`): everybody vs Connor. Connor holds the only ball. If Connor's account is seated he plays Connor's side; otherwise Connor is a CPU boss and the whole table is the posse. The server decides with a hidden seeded roll: the posse wins with probability `keetchOdds` = 60% at average play on both sides, moved by skill (5 points per standard deviation of the team's mean z-score minus Connor's), clamped to 45–75%. Side bets stay on (posse or Connor) and the dock shows the odds note. The result's `story` carries the odds and outcome.

## Cast (who is Breiden, who is Connor)
`server/party/cast.js` maps roles to **account ids**, never display names, so nobody can type their way into a role. Override with the `PARTY_CAST` env var, JSON like `{"breiden":["<account id>"],"connor":["<account id>"]}`; bad JSON falls back to the built-in list. `Party` takes `cast` (app passes `loadCast(env)`), seats get `player.cast` at start, and `GET /api/party` returns `role` (for practice) and `boss` (Connor's avatar for the CPU boss).
