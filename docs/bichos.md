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
| 🪳 La Cucaracha | 1 | Walks off on its own; ¡YA! pops it |
| 🔫 Escopeta | ∞ | Two straight shots |
| 🩴 La Chancla | 2 | Mom's flip-flop: a swat that launches |
| 🦟 Mosquito Strike | 1 | Tap a target for an air strike |
| 🧨 Dinamita | 1 | Drop it and run |
| 🟢 Mina Ácida | 2 | Proximity mine |
| 🕸️ Seda Ninja | ∞ | Silk rope; ¡YA! lets go |
| 🌀 Bug Hole | 2 | Teleport |
| ⏭️ Pasar | ∞ | Skip |

## Multiplayer: 24-hour goes
Bichos runs on the same clock as Scum and Hold'em.
- **The go is live.** When it's your go you play it in real time: the 45 s aim clock, then the shot. The browser records your inputs, `{frame, kind, ...}` at 60 fps, and posts them once your go settles.
- **The server runs it again.** The engine (`server/bichos/`) is deterministic. It uses only operations IEEE pins down exactly (+ − × ÷ √, floor, round), a fixed whole-degree sine table instead of Math.sin/cos/atan2, and a seeded PRNG kept in the state, so Safari, Chrome and Node agree bit for bit. The server replays your inputs from the saved start state and keeps its own result, plus a digest of the end state. A client that disagrees snaps to the server's board.
- **Replays.** Each go is stored as `{start, carveFrom, events, end}`. When you open a match you watch every go since your last move (×1, ×4 or Skip). The client rebuilds the map up to that go's first crater and runs the same inputs. Tests check the result matches the stored digest bit for bit.
- **Reloads.** When you fire, the inputs so far go to `/progress`. Reloading mid-go picks up from the same spot, so a reload can't re-roll the go. Rewriting earlier inputs is refused (409).
- **Timeouts.** Each go has 24 hours. When that runs out, the go ends where it stands: inputs already saved count, so a fired shot still lands, then the turn passes. Three timeouts in a row and that team walks off: its bugs drop, and the match ends if one team is left.
- **Nudges.** Human-only tables join Up Next / Whose turn, turn DMs and reminders, the same as Scum. Tables with CPU teams never ping anyone.
- **vs CPU** is instant. The CPU plans and plays its goes on the server as soon as yours lands, and you watch them as replays.

## Code
- `server/bichos/`: `core.js` (trig table, PRNG), `terrain.js`, `weapons.js`, `sim.js` (the engine), `ai.js` (CPU), `index.js` (tables, routes, clock).
- `client/src/bichos/`: `BichosPage.jsx` (setup and room), `Game.jsx` (match), `render.js` (art), `sfx.js`, `lines.js`.
- Tests: `test/bichos-sim.test.js`, `test/bichos-service.test.js`. E2E and screenshots: `npm run build && npm run e2e:bichos`.
