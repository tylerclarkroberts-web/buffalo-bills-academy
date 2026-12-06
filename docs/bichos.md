# Bichos

Turn-based bug artillery at `/bichos`, our parody of the classic worms-on-islands games. The art, sounds, names and code are all our own. Bugs come from your barn (hatched, alive, never steeze), and generic strays fill the empty slots. Every bug has the same stats: 100 HP, the same walk, jump and weapons. The species is only a look. Playing is free: no buy-in, no bets. The only money is two one-time rewards (the tutorial and your first win, below), paid into your bankroll through the ledger.

## Playing
- Teams of 4 on generated islands over water. There are four islands (Granero, Minas, Jardín, Desierto), each with destructible terrain, mines and acid drums.
- A go: 45 s to walk, jump, aim and fire. After you fire you get 5 s to retreat, then everything settles.
- Wind, charge-to-power, knockback, fall damage and drowning all apply. Weapon and health crates parachute in.
- Sudden death starts after `max(12, teams × 9)` goes, and from then the sea rises every go. The **Agua sube** option makes it rise from the first go.
- Last team with a bug standing wins.

| Weapon | Ammo | What it does |
|---|---|---|
| 🚀 Bugzooka | ∞ | Rides the wind, bursts on contact |
| 💣 Granada | ∞ | Bounces, 1–5 s fuse |
| 🪅 Piñata Bomb | 3 | Splits into five candy bombs |
| 🍌 Plátano Bomba | 1 | Five plantains of pure regret |
| ✝️ Santa Granada | 1 | ¡ALELUYA! Huge |
| 🪳 La Cucaracha | 1 | Walks off on its own; tap ¡YA! to pop it |
| 🔫 Escopeta | ∞ | Two straight shots |
| 🩴 La Chancla | 2 | Mom's flip-flop: a swat that launches |
| 🦟 Mosquito Strike | 1 | Tap a target for an air strike |
| 🧨 Dinamita | 1 | Drop it and run |
| 🟢 Mina Ácida | 2 | Proximity mine |
| 🕸️ Seda Ninja | ∞ | Silk rope: ◀ ▶ swing, ▲ ▼ climb, SOLTAR lets go |
| 🌀 Bug Hole | 2 | Teleport |
| ⏭️ Pasar | ∞ | Skip |

## Controls (phone first)
- **Pad**: Salto / Mortal and ◀ ▶ on the left; the weapon button in the middle (tap for the menu: an icon and one line for every weapon); ▲ ▼ and the big button on the right.
- **Aim** by dragging anywhere on the map, or nudge with ▲ ▼. A dotted guide runs to the crosshair, and while you hold the big button its ring fills and a short arc shows the throw without wind.
- **The big button** changes with what's next: FUEGO (hold for power, or tap), SOLTAR on the silk, ¡YA! while the roach runs, ¡CORRE! during the 5 s retreat.
- **Fuse** weapons get a 1–5 s picker over the map. One line above the pad always says what to do next.
- **First go**: a short how-to card (walk, aim, power, weapons). The clock waits while it's open, and it can be reopened from ⋯ → How to play.
- **Not your go**: "Waiting on X", with their deadline in Mountain time and the hours left. Replays play with ×4 and Skip.
- Keyboard: ← → walk (swing on the silk), ↑ ↓ aim (climb on the silk), Space fires, Enter jumps, Backspace flips back, X is SOLTAR / ¡YA!.

## Multiplayer: 24-hour goes
Bichos runs on the same clock as Scum and Hold'em.
- **The go is live.** When it's your go you play it in real time: the 45 s aim clock, then the shot. The browser records your inputs, `{frame, kind, ...}` at 60 fps, and posts them once your go settles.
- **The server runs it again.** The engine (`server/bichos/`) is deterministic. It uses only operations IEEE pins down exactly (+ − × ÷ √, floor, round), a fixed whole-degree sine table instead of Math.sin/cos/atan2, and a seeded PRNG kept in the state, so Safari, Chrome and Node agree bit for bit. The server replays your inputs from the saved start state and keeps its own result, plus a digest of the end state. A client that disagrees snaps to the server's board.
- **Replays.** Each go is stored as `{start, carveFrom, events, end}`. When you open a match you watch every go since your last move (×1, ×4 or Skip). The client rebuilds the map up to that go's first crater and runs the same inputs. Tests check the result matches the stored digest bit for bit.
- **Reloads.** When you fire, the inputs so far go to `/progress`. Reloading mid-go picks up from the same spot, so a reload can't re-roll the go. Rewriting earlier inputs is refused (409).
- **Timeouts.** Each go has 24 hours. When that runs out, the go ends where it stands: inputs already saved count, so a fired shot still lands, then the turn passes. Three timeouts in a row and that team walks off: its bugs drop, and the match ends if one team is left.
- **Nudges.** Human-only tables join Up Next / Whose turn, turn DMs and reminders, the same as Scum. Tables with CPU teams never ping anyone.
- **vs CPU** is instant. The CPU plans and plays its goes on the server as soon as yours lands, and you watch them as replays. You can end a vs-CPU match any time from `⋯ → Quit match` (while `← Back to Bichos` just leaves the screen) or from `Your matches` on `/bichos`, with no XP and nothing lost.

## Win XP
- **+30 XP** to the bug you played with when you win a match: your partner (the first bug the barn lists), else your first barn bug. Strays-only teams have no bug to pay, so no XP.
- It goes through the barn's own XP (`barn.grantXp`), so levels and evolution checks behave as everywhere else. Server-side, in `Bichos.awardWin`, when the match ends. The answer is written once to the match (`result.xp`: bug, XP, level before and after), so reloads, replays and a second call can't pay again. The +30 itself moves no money; the one-time first-win bonus is paid in the same place (below).
- **Anti-farming:** vs-CPU wins pay **3 a day per player** (Denver days). A 4th shows "No XP this time" and pays 0. Matches with two or more human teams pay up to 10 a day per player as a backstop against two accounts trading wins. Walkovers pay nothing: you must have played at least one go. Losing pays nothing.
- The victory card shows `+30 XP` and the bug's name (and `level 4 → 5!` when it levels up).

## The tutorial (your first Bichos)
A guided 1-on-1: **one of your bugs against one gentle CPU bug**, instant (no 24-hour clock). New players see it as the whole lobby screen; everyone can replay it from the lobby or from ⋯ → Replay the tutorial.
- **Map and CPU.** A fixed island (`server/bichos/tutorial.js`, seed 76: a long flat ridge), your bug on the left, the CPU bug on the right with a stiff wind on go 1. The CPU bug has 20 HP so one decent hit ends it; the CPU (`ai.js`, level `tutor`, not selectable anywhere else) stands still and fires the Bugzooka well wide of everyone, itself included. Everything else is the real engine, server re-run included.
- **Coach marks** (`client/src/bichos/tutorial.js`) wait for what you actually do: walk, jump, aim, wind (tap Got it), power (hold FUEGO about half a second), fire, retreat; then go 2: the turn clock and 24-hour goes with friends (Got it), the weapon menu, the Granada, its fuse, throw. Each step rings the control it wants. Do things out of order and the marks catch up. Marks survive a reload of the same go (localStorage). From go 3, a line says where your last shot landed (short, past, or close).
- **The clock stands still** while you read: the frame counter (and so the server's re-run of the go) only advances while something moves, a button is held or a shot is flying.
- **Skip** forfeits the reward for good and says so first (lobby link, the coach card, ⋯). A replay after a skip, or after finishing, is practice: it never pays.
- **Reward:** finishing it (win the match, having played a go) pays **$500 and +100 XP** to your partner bug (else your first barn bug), once per player ever. Lose it and nothing is lost: try again. Players with no barn bug get the cash and no XP.

## First real win bonus
**$1,000 and +100 XP** to the bug you played with (the same bug as the +30), once per player ever, on your first non-tutorial win: against the CPU at any skill, or against friends. Stacks with the +30. It is not limited by the daily XP cap. You must have played a go (walkovers pay nothing). Shown on the lobby, the games-list card (until claimed), the tutorial's end card, and the victory card when it is paid. Existing players who already won are still eligible once.

## Bonus money rules
- Both rewards are claimed in `Bichos.claim`: the claim is written to `bichos.json` (`bonus[playerId].tutorial|firstWin`) **before** any money or XP moves, so a crash can only underpay, never pay twice. Reloads, replays, a second request, a race (the server is single-threaded and the claim is synchronous) and restarts all find the claim and pay nothing.
- Cash goes through `accounts.change` with the ledger reasons **`bichos_tutorial`** and **`bichos_first_win`**: the player's txn line and the append-only BBA ledger line (`ledger.jsonl`) are written together, so the last ledger balance equals the bankroll and backups' continuity checks stay valid. A claim whose money never landed (crash between the two writes) is paid once at the next boot (`reconcile`), after checking the player's txns for it.
- Endpoints: `GET /api/bichos/bonus` (what is on offer), `POST /api/bichos/tutorial` (start or resume), `POST /api/bichos/tutorial/skip`.

## Code
- `server/bichos/`: `core.js` (trig table, PRNG), `terrain.js`, `weapons.js`, `sim.js` (the engine), `ai.js` (CPU), `index.js` (tables, routes, clock).
- `client/src/bichos/`: `BichosPage.jsx` (setup and room), `Game.jsx` (match), `render.js` (art), `sfx.js`, `lines.js`.
- `server/bichos/tutorial.js` (tutorial map and match), `client/src/bichos/tutorial.js` (the coach steps).
- Tests: `test/bichos-sim.test.js`, `test/bichos-service.test.js`, `test/bichos-xp.test.js`, `test/bichos-bonus.test.js` (tutorial, rewards, ledger). E2E and screenshots: `npm run build && npm run e2e:bichos`.
