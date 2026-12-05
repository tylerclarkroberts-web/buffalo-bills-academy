# Hoedown (party board)

Mario Party style board game on the board **Dead Bug Gulch**. 2–4 seats (CPU fill allowed), 6/10/15 rounds, async with 24-hour turns.

## Code map
- `server/party/rules.js`: pure, seeded game rules (board graph, spaces, items, events, buckle, bonuses). Every rule change is a push to `g.feed`; turn-end/minigame/mg-result/finale events carry a `snap` for client playback.
- `server/party/minigames.js`: the ten mini games (caps, CPU score spreads, `live: true` on the head-to-head five).
- `server/party/index.js`: tables, clocks, live lobbies, money (`PartyMoney`), routes under `/party/*`, turn alert facts.
- `client/src/party/`: `PartyPage` (front + practice), `Table` (lobby, playback, controls, live lobby, bet slip), `Board` (SVG world), `Overlays`, `Runner` + `games/*.js` (canvas mini games).

## Clocks
- Every decision has a 24h clock; a reminder fact fires 4h before expiry. Timeouts: auto-roll and take the first fork/skip shop; async mini game scores 0; no side bet.
- Live mini games (quickdraw, derby, whack, bottles, chili) open a lobby for up to 48h. Presence is a heartbeat on `POST /party/tables/:code/here` (stale after 12s). When every active human is present a 4s 3-2-1 starts on a shared clock; a drop reverts to gathering. A mid-run drop scores 0. After 48h the round falls back to play-anytime with a fresh 24h clock.
- `PARTY_TICK_MS=0` disables the background tick so tests drive the clock with `party.now`.

## Money
Play money only, through `accounts.change` with types `party-buyin`, `party-bet`, `party-win`, `party-bet-win`, `party-refund`. Every move is keyed (pending → done, reconciled on boot) so payouts are idempotent; balances never go negative. Escrow is counted in the owner's net worth as the private `partyEscrow`. `canBet` is not used by Hoedown (it only gates Conquest).
