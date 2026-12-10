# THE GFR Party: roadmap for Connor

A starter for working on the existing **THE GFR Party** (`/party`), the Mario Party style board game on **Dead Bug
Gulch**. It replaces the separate "party mode" stub from draft PR #382, which was closed. The reference notes for the
code are in [hoedown.md](hoedown.md); this doc is the plan.

## Off-limits without Tyler's review

Do not change any of these without Tyler looking first:

- play-money **buy-ins** and **side bets** (`server/party/money.js`, the buy-in and bet code in `server/party/index.js`)
- the **ledger** and ledger types `party-buyin`, `party-bet`, `party-win`, `party-bet-win`, `party-refund`
- **credits**, **betting**, and any **player data** (barn, accounts, saved tables)
- **Slack**, alerts that message people, and **secrets** or env keys

Board nuggets and Gold Buckles are board points inside one game and are fine to work with. Nugget amounts in the rules
are okay to tune only with Tyler's okay if they change how a pot pays out.

## How it works today

### Access: the allowlist gate
`server/party/gate.js`. While Tyler tests it, only allowlisted accounts can open any `/party` page, `/party-art` file or
`/api/party` endpoint. Everyone else, signed out included, gets a plain 404, and no lobby card, turn list, alert or
notification switch mentions it. `PARTY_ALLOWLIST` overrides the list (comma-separated player ids, `*` for everyone,
empty for nobody). With `DEV_LOGIN=1` locally, everyone is allowed. The client checks `me.party` from `/api/me`.

### Setup and seats
- 2 to 4 seats. CPU "cousins" fill empty seats (Pecos Pill Bug, Ma Mantis, Doc Weevil).
- 6, 10 or 15 rounds. Optional play-money buy-in and side bets (off-limits, see above).
- Each seat is shown with the player's avatar and their partner bug as a costume. The bug is read from the Barn and
  never written back.

### The board: Dead Bug Gulch
`server/party/board.js`. A main loop starts at the Academy gate, runs through Academy Town and the Barn, over the east
ford, through the Acid Mine and Squatch Mesa, down the canyon rim, over the west ford and back. There are three forks
(Main Street, the bridge shortcut, the one-way canyon slide), a gated bridge, and two rides (the minecart, the raft).
Six zones: town, barn, river, mine, mesa, canyon.

| Space | What it does |
| --- | --- |
| Academy gate (start) | Where everyone starts. |
| Nugget (blue) | +3 nuggets. |
| Snakebite (red) | -3 nuggets. Blue and red count double in the last 3 rounds (Last Call). |
| Bulletin (!) | An event: the faun (+8), the Foreman, a tumbleweed, the Heeshee, Calhoun, a stampede, acid, charity, or the buckle moving. |
| Calhoun's wheel | Free nuggets, a free item, or a swap with a rival. |
| General store | Buy items (you can carry 3). |
| Hazard | Depends on the zone: a canyon stampede, a flash flood at the fords, or the Heeshee at the mine mouth. |
| Minecart / Raft | Rides to another part of the board. |
| Gold Buckle | One spot on the map. If you pass it or stop on it with 20+ nuggets, you are offered it; buy it and it moves to another spot. |

Items: Snake Eyes (two dice), Loaded Die (pick 1 to 6), Lasso (swap places with a rival), Tumbleweed Trap (the next
rival to stop there pays you 10), Calhoun's Whistle (hop to just before the Gold Buckle).

### Turns and rounds
- Async: each decision has a 24-hour clock, with a reminder 4 hours before it runs out. On timeout the board rolls for
  you and takes the first fork or skips the shop.
- Turn order is a roll-off at the start, highest first.
- A turn: use one item if you like, roll, walk. The walk can stop for a choice (a fork, the Gold Buckle offer, the
  store).
- When every seat has moved, everyone plays the same mini game. Free-for-all rounds pay 10 / 5 / 2 nuggets. Team rounds
  (2v2 or 1v3, split by the space you landed on) pay the winning team 10 each.
- Every rule change is pushed to `g.feed`, and the browser plays the feed back as animation. Events that end a turn,
  mini game or game carry a `snap` so playback can start from any point. The browser remembers how far it has watched
  in `localStorage` (`hoedown.seen.<code>.<player>`).
- All randomness comes from a seeded generator in the game state, so a seed replays the same game.

### Winning
Most Gold Buckles, then most nuggets. At the end, three bonus buckles go out: Fastest Gun (most mini game wins),
Richest Varmint (most nuggets held at once), Trouble Magnet (most bulletin spaces).

### The 15 mini games
`server/party/minigames.js` (rules, score caps, CPU score spreads) and `client/src/party/games/*.js` (canvas games),
run by `client/src/party/Runner.jsx`.

| Mini game | When | Notes |
| --- | --- | --- |
| Quick Draw | live | Tap when Calhoun says DRAW. |
| Bug Wrangler | anytime | Lasso runaway bugs. |
| Roach Derby | live | Alternate left/right taps. |
| Acid Express | anytime | Minecart, three tracks. |
| Smoke Signals | anytime | Repeat Calhoun's puffs. |
| Whack-a-Mazode | live | Bonk Mazodes, leave the faun. |
| Jar Season | anytime | Catch falling bugs. |
| Cactus Hop | anytime | Endless runner. |
| Bottle Shoot | live | Shoot bottles, not the Foreman's hat. |
| Chili Cook-off | live | Eat fast without blowing up. |
| Wild Cow Milking | anytime | Grab, hold, milk on the beat. Hard on purpose. |
| Birthday Spankings | live | The birthday kid runs from the paddles. |
| Shoot Your Shot | anytime | Holly walks off on everyone, unless Breiden is seated. No side bets. |
| Vespa Touge | live, 2v2 | Driver steers, sidecar leans. |
| Keetch Ball | anytime, boss | Everybody vs Connor. |

Live games open a lobby for up to 48 hours. When every active human is present, a 3-2-1 starts on a shared clock. After
48 hours the round falls back to play-anytime. Practice (`/party/practice/<game>`) plays any mini game against three
CPU cousins.

### Files
| File | What it is |
| --- | --- |
| `server/party/board.js` | The Dead Bug Gulch graph: spaces, kinds, zones, forks, rides, hazards. |
| `server/party/rules.js` | Pure seeded board rules: turns, spaces, items, events, Gold Buckle, mini game prizes, bonuses, practice results. |
| `server/party/minigames.js` | The 15 mini games' data. |
| `server/party/index.js` | Tables, clocks, live lobbies, routes under `/api/party/*`, turn alerts. Also the money hooks (off-limits). |
| `server/party/money.js` | Play-money buy-ins, bets and payouts (off-limits). |
| `server/party/gate.js` | The allowlist. |
| `server/party/cast.js` | Breiden and Connor roles by account id. |
| `client/src/party/PartyPage.jsx` | Front page (Your games, New game, Practice) and routing inside `/party`. |
| `client/src/party/Table.jsx` | Lobby, board playback, controls, live lobby, bet slip. |
| `client/src/party/Board.jsx` | The SVG board. |
| `client/src/party/Overlays.jsx`, `p5/Flourish.jsx` | Event cards, cut-ins. |
| `client/src/party/HowItWorks.jsx` | `/party/how`. |
| `client/src/party/copy.js` | Space, item and bulletin words. |
| `client/public/party-art/` | Painted art. The cast folder has painted people. |

## Starter improvement in this PR
- **Fixed: "How it works" lists were invisible.** On `/party/how`, the spaces list and the items list were white text on
  white cards, so only the icons showed (desktop and phone). The p5 skin sets white type on `.hd` and the lists never
  set their own colour. One CSS line in `client/src/party/p5/paint.css` sets dark type, and
  `test/party-how-contrast.test.js` checks the contrast stays at 7:1 or better.

## Known bugs and rough edges (from reading the code and playing locally)
- [ ] **Desktop "How it works" is left-aligned.** `.hd > *` caps children at 880px, but only the top bar, hero, tabs and
  panel are centred, so `/party/how` sits against the left edge with a wide empty strip on the right at 1280px.
- [ ] **Phone board is zoomed in and cropped.** On a 390px phone the board camera shows a small part of the map around
  the start; most zones and their labels are off screen until you pan. Worth a "show whole board" default or a clearer
  overview button (the ⌖ button exists).
- [ ] **Reloading replays old playback.** Opening the table again replays earlier events (including CPU turns and
  bulletin cards) before you reach your move, even though the board is already at your turn. Check whether
  `hoedown.seen` is marked when playback is skipped or the page is left mid-playback.
- [ ] **Side bets default on.** `cleanSettings` sets `bets: true` when the request doesn't say. Changing this touches
  betting, so it is off-limits without Tyler.
- [ ] The phone's mini game card under the board is tall and pushes the score strip up; check short phones.
- Not a bug: the "IT'S YOUR TURN!" cut-in covers the board for 1.8 seconds, then clears.

## Next milestones

### Polish what's there
- [ ] Centre `/party/how` on desktop.
- [ ] Phone board: fit more of the map, or make the overview obvious.
- [ ] Stop old playback replaying on reload.
- [ ] Layout pass on short phones for the mini game card and score strip.

### Board and spaces (ideas carried over from #382)
- [ ] Review the space mix on Dead Bug Gulch: are Nugget / Snakebite / Bulletin / store / hazard balanced over 6, 10
  and 15 rounds?
- [ ] More bulletin events with Academy voices.
- [ ] Items: check each one is worth its price; consider one new item.
- [ ] Gold Buckle: passing it already offers it (see `walk` in `rules.js`). Decide whether the price rises after each sale.

### Mini games
- [ ] **Quick Throwdown**: a short Thorax Throwdown (`server/throwdown/engine.js` runs in the browser) as a GFR Party
  mini game, 30 to 60 seconds.
- [ ] **Mine dash**: a short Acid Mines sprint (reach the exit or collect the most acid in a time limit). Acid Express
  already exists; decide whether a mine dash is different enough.
- [ ] Tune CPU score spreads where a mini game feels too easy or too hard.

### Characters
- [ ] Let players pick a board character from the roster: Guntrad, the Foreman, Ratjar, Nosferstu, Heeshee Mazode, Joe
  Herkimer, Pit Boss Guntrad, or their own barn bug. Today a seat uses the player's avatar plus partner bug.
- [ ] No private art: no Guntrad's face (`dealer.png`), steeze, Joe's real-face art or ad faces. Ask Tyler before using
  any real person's face.

### Local hotseat (from #382, only if Tyler wants it)
- [ ] A pass-the-device mode for 2 to 4 people on one screen, reusing the same rules. No money.

## Open questions for Tyler
1. Who should be able to see THE GFR Party next? It is still allowlisted to you in production.
2. Buy-ins and side bets: keep them, default them off, or remove them? (Off-limits until you decide.)
3. Gold Buckle: should the price go up each time one is bought?
4. Characters: should players pick from the roster, and should characters have abilities?
5. New mini games: quick Throwdown, mine dash, or polishing the existing 15 first?
6. Do you want a local hotseat option inside GFR Party, or keep it async only?
7. Is the 24-hour async clock right, or should there be a faster live option?
