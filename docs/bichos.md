# Bichos

Turn-based bug artillery at `/bichos`, our parody of the classic worms-on-islands games. The art, sounds, names and code are all our own. Bugs come from your barn (hatched, alive, never steeze), and generic strays fill the empty slots. Every bug has the same stats: 100 HP, the same walk, jump and weapons. The species is only a look. It's free: no bankroll, bets or ledger.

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
- **vs CPU** is instant. The CPU plans and plays its goes on the server as soon as yours lands, and you watch them as replays.

## Win XP
- **+30 XP** to the bug you played with when you win a match: your partner (the first bug the barn lists), else your first barn bug. Strays-only teams have no bug to pay, so no XP.
- It goes through the barn's own XP (`barn.grantXp`), so levels and evolution checks behave as everywhere else. Server-side, in `Bichos.awardWin`, when the match ends. The answer is written once to the match (`result.xp`: bug, XP, level before and after), so reloads, replays and a second call can't pay again. No money, bankroll or ledger is touched.
- **Anti-farming:** vs-CPU wins pay **3 a day per player** (Denver days). A 4th shows "No XP this time" and pays 0. Matches with two or more human teams pay up to 10 a day per player as a backstop against two accounts trading wins. Walkovers pay nothing: you must have played at least one go. Losing pays nothing.
- The victory card shows `+30 XP` and the bug's name (and `level 4 → 5!` when it levels up).

## Code
- `server/bichos/`: `core.js` (trig table, PRNG), `terrain.js`, `weapons.js`, `sim.js` (the engine), `ai.js` (CPU), `index.js` (tables, routes, clock).
- `client/src/bichos/`: `BichosPage.jsx` (setup and room), `Game.jsx` (match), `render.js` (art), `sfx.js`, `lines.js`.
- Tests: `test/bichos-sim.test.js`, `test/bichos-service.test.js`, `test/bichos-xp.test.js`. E2E and screenshots: `npm run build && npm run e2e:bichos`.
