# Party mode (local board-game stub)

A Mario Party style board game for 2 to 4 players on one device, built into Buffalo Bill's Academy. This doc is the
plan for Connor. The code in this PR is only a stub: a board, a dice roll and turn rotation.

> **There is already a board game here.** THE GFR Party (`/party`, code in `client/src/party/` and `server/party/`,
> notes in [hoedown.md](hoedown.md)) is an async Mario Party style board on Dead Bug Gulch with 15 mini games. It is in
> private testing behind an allowlist, and it has optional play-money buy-ins and side bets. Party mode is a separate,
> **local-first** stub at `/party-mode` with no server and no money. See the open questions at the end about whether the
> two should merge.

## Ground rules

- **No money.** Party-mode coins are board points for one game. They live in React state in the browser. Nothing here
  reads or writes the bankroll, ledger, credits, bets, barn or any saved player data. No Slack, no alerts, no secrets.
- **No private art.** The stub draws plain coloured circles and letters. Don't add Guntrad's face (`dealer.png`),
  steeze, Joe's real-face art or the ad faces. Placeholder tokens stay until Tyler picks art.
- **Hidden.** `/party-mode` uses the same allowlist as THE GFR Party (`PARTY_ALLOWLIST`, default Tyler only; everyone
  with `DEV_LOGIN=1` locally). Everyone else, signed out included, gets a plain 404 from the server, and the client
  only renders the page when `/api/me` says `party: true`. There is no lobby card or nav link.

## Code map

| File | What it is |
| --- | --- |
| `client/src/partymode/rules.js` | Pure rules: board, seeded dice, rolling and walking, landing effects, turn rotation, rounds, the minigame slot, standings. No React, no DOM, so Node tests import it directly and a later online server could run it too. |
| `client/src/partymode/PartyModePage.jsx` | Setup (players, characters, rounds), the SVG board, dice, scores, the minigame placeholder and the results screen. |
| `client/src/partymode/partymode.css` | Placeholder styling. |
| `client/src/App.jsx`, `client/src/Shell.jsx` | Route `/party-mode` (lazy chunk, gated on `me.party`); arcade shell (no top bar). |
| `server/app.js` | `/party-mode` added to the GFR Party allowlist 404. |
| `test/party-mode.test.js` | Turn rotation, round ends, seeded dice, and the route gate. |

## The game

### Players
- 2 to 4 seats, **local first**: everyone shares one phone, tablet or laptop and passes it around (hotseat).
- Each seat picks a character (duplicates allowed; the log puts the seat number in front of the name).
- Game length: 3, 5 or 10 rounds.
- Online play is a later phase (see milestones).

### Board
- One loop of 24 spaces, drawn on an ellipse. Forks, shortcuts and rides are not in the stub. GFR Party's Dead Bug
  Gulch graph (`server/party/board.js`) is a good reference if we want branches.
- Space kinds in the stub:

| Space | Stub effect |
| --- | --- |
| Start (S) | Nothing. |
| Blue (+) | +3 coins. |
| Red (-) | -3 coins (never below 0). |
| Event (!) | One of three small events: the faun gives 5 coins, the Foreman fines 2, Ratjar moves 1 coin from a rival. |
| Item (I) | +1 item. Items are counted but do nothing yet. |
| Golden Bug (★) | One spot on the board. Stop on it with 20+ coins to buy a Golden Bug; then it moves to another spot. |

- Planned spaces: shops (buy items), traps, character spaces, and board hazards that fit the Academy (a flood in the
  mine, the Heeshee wandering a stretch of the loop).

### Turns
1. The current seat rolls one die (1 to 6) and walks that many spaces clockwise.
2. The space it stops on does its thing.
3. "Next player" hands the die to the next seat.
4. When the last seat has moved, the round ends and the **minigame slot** opens.
5. After the minigame, the next round starts with seat 0. After the last round, the results screen shows.

The dice come from a seeded 32-bit generator stored in the game state, so the same seed replays the same game. That
makes tests, replays and a future online version easier.

### Mini games between rounds
The stub shows a placeholder card ("Mini game slot") with a skip button. The plan is to reuse what the Academy already
has, cut down to 30 to 60 seconds:

- **Quick Throwdown**: Thorax Throwdown (`server/throwdown/engine.js` runs in the browser) with a short timer or one
  stock. Hotseat on one device needs shared controls (two touch halves or keyboard halves), which Throwdown does not
  have today.
- **Mine dash**: a short Acid Mines sprint (reach the exit, or collect the most acid in a time limit).
- **GFR Party mini games**: the 15 canvas games in `client/src/party/games/` (quickdraw, derby, whack, bottles...)
  already support several players. Reusing them would need care: some reference cast art.

Placements should pay coins (for example 10 / 5 / 2 / 0), as in `MG_PRIZE` in `server/party/rules.js`.

### Characters
The existing roster, as placeholder tokens: Guntrad, the Foreman, Ratjar, Nosferstu, Heeshee Mazode, Joe Herkimer,
Pit Boss Guntrad, and "Your barn bug" (a stand-in for one of the player's own bugs). Character abilities (a better
die, cheaper Golden Bugs) are not designed yet.

### Winning
Most Golden Bugs at the end of the last round. Coins break ties. If both are equal, the seats share the rank. Bonus
stars at the end (most mini games won, and so on) are a later idea; GFR Party has three (`BONUSES`).

## Milestones

### Phase 0: stub (this PR)
- [x] Hidden route `/party-mode` behind the GFR Party allowlist
- [x] Setup: 2 to 4 seats, character pick, 3/5/10 rounds
- [x] SVG loop board with coin, red, event, item and Golden Bug spaces (placeholder shapes)
- [x] Dice roll and walking
- [x] Turn rotation and round ends
- [x] Minigame placeholder between rounds
- [x] Results and standings
- [x] Unit tests for turn rotation and the route gate

### Phase 1: a real local game
- [ ] Items that do something (extra die, swap places, steal coins)
- [ ] More event variety, with Academy voices
- [ ] Board branches (forks) with a choice prompt
- [ ] Passing animation for the token, dice animation, sound (respect reduced motion and mute)
- [ ] Save and resume a local game in `sessionStorage` (never on the server)
- [ ] Phone-upright and laptop layout pass

### Phase 2: mini games
- [ ] Minigame picker between rounds
- [ ] Quick Throwdown (short timer, hotseat controls)
- [ ] Mine dash
- [ ] Coin payouts by placement

### Phase 3: online (later)
- [ ] Decide: extend GFR Party's async tables, or a new live room
- [ ] Server-side rules (the pure `rules.js` can move or be shared)
- [ ] Still no money

## Open questions for Tyler

1. **GFR Party already exists.** Should party mode become the local/hotseat version of THE GFR Party (sharing its
   board, mini games and cast), or stay a separate game? If they merge, the name and route need a decision.
2. Should it ever use play money? The stub says no. GFR Party has optional play-money buy-ins and side bets.
3. Golden Bug price and starting coins (stub: 20 and 10). Should the price go up each time one is bought?
4. Does the Golden Bug move after it is bought (stub: yes), and can you buy it by passing it or only by stopping on it
   (stub: stop)?
5. Which characters are playable, and do they get abilities? Is "your barn bug" wanted as a character?
6. Which mini games first: quick Throwdown, mine dash, or reuse GFR Party's?
7. Who gets access while it's hidden? Right now it follows the GFR Party allowlist (Tyler only in production).
