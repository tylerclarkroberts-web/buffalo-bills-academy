# Colonia

Turn-based bug conquest at `/colonia`: a square map, fog, mounds to take, one go a day. The names, numbers, art and code are our own. Playing is free: no buy-in, no bets, no payouts.

## Playing
- Each colony starts with one mound, one grunt and 5 sugar. Mounds pay sugar every turn; more mounds, more sugar.
- A go: move and fight with each bug, gather food next to your mounds, train bugs, research, then **End turn**.
- A bug that starts its go on a mound that is not yours can take it. Lose every mound and you are out.
- Food grows a mound: gather crumbs and aphids once, or build something that stays. Bigger mounds pay more and hold more bugs.
- Every time a mound grows it offers one of two rewards, and waits for your pick: Workshop or Scouts (level 2), Wall or Hoard (3), Feast or Wider borders (4), Statue or a free Behemoth (5 and every level after).
- Woods and rocks end a bug's walk. So does stepping next to an enemy. A step along a trail costs half; mounds join the trails that reach them.
- Three kills make a veteran: 5 more hp, and healed on the spot.
- Water: a bug that steps onto its own dock sails off on a raft (attack 1, guard 1, 2 tiles a turn), and lands on any shore. War Rafts makes every raft hit for 3 from 2 tiles away.
- Ruins go to the first bug to walk onto them: 8 sugar, the next tech, or old armour that makes it a veteran.
- Every colony's capital sits in its own kind of country: crumb fields for the Ants, quartz rocks for the Ironclads, aphid woods for the Sticks, fishing water for the Bombardiers.
- The game ends when one colony is left, or at the turn limit (30 on the small map, longer on bigger ones), where the highest score wins.
- Maps: small 11, medium 15, large 19, huge 23 tiles a side.

| Bug | Cost | HP | Hit / Guard | Walk | Reach | Needs | Knack |
|---|---|---|---|---|---|---|---|
| Grunt | 2 | 10 | 2 / 2 | 1 | 1 | nothing | hits after walking |
| Shield | 3 | 15 | 1 / 3 | 1 | 1 | Shell | digs in when it stands still; shots from range do less to it |
| Stinger | 3 | 10 | 2 / 2 | 1 | 1 | Ambush | hits after walking; double against fast bugs (walk 3 or more) |
| Borer | 6 | 10 | 3 / 1 | 1 | 1 | Quarrying | hits after walking; mounds and walls are no cover from it |
| Nurse | 4 | 10 | 0 / 1 | 1 | none | Fungus Gardens | cannot fight; heals bugs beside it 3 hp when your turn ends |
| Spitter | 3 | 10 | 2 / 1 | 1 | 2 | Spit | hits after walking |
| Hopper | 5 | 10 | 3 / 1 | 3 | 1 | Wings | hits after walking, then walks again; half again against bugs that shoot |
| Bomber | 8 | 10 | 4 / 0 | 1 | 3 | Blast | walks or shoots, not both |
| Scout | 3 | 5 | 0 / 1 | 3 | none | Scouting | sees a tile further, cannot fight |
| Behemoth | free | 40 | 5 / 4 | 1 | 1 | a level-5 mound | hits after walking |

| Build | Cost | On | Feeds | Needs |
|---|---|---|---|---|
| Sap tap | 3 | empty woods | 1 | Aphid Ranching |
| Fungus garden | 5 | empty field | 2 | Fungus Gardens |
| Quartz pit | 5 | quartz | 2 | Quarrying |
| Dock | 5 | empty water | 1 | Rafts |
| Compost heap | 5 | empty field | 1 per garden beside it | Composting |
| Sap works | 5 | empty field | 1 per sap tap beside it | Composting |
| Kiln | 5 | empty field | 2 per quartz pit beside it | Hot Chemistry |
| Trail | 2 | field or woods, not a rival's | nothing; bugs walk it at half cost | Trail Blazing |

A heap, works or kiln needs at least one of its buildings beside it, keeps counting as more go up, and a mound's land holds one of each.

Research runs in five lines: Foraging → Aphid Ranching → Fungus Gardens → Composting (food), Climbing → Quarrying → Hot Chemistry (ground), Thick Shells → Spitting → Wings (army), Fishing → Rafts → War Rafts (water), Scouting → Trail Blazing → Ambush (roaming). Fish are gathered once, like crumbs (2 sugar, feeds 1). A tech costs more the more mounds you hold.

| Colony | Starts with | Perk | Its own bug | Its own building | Cheap techs |
|---|---|---|---|---|---|
| Fire Ant Syndicate | Forage | Grunts cost 1, and each mound holds one more bug | Raider: a Hopper for 4 | Brood chamber (field, 5): 2 more bugs, one a mound | Water |
| Ironclad Order | Shell | Guard ×1.5 on their own land | Bulwark: a Shield that guards 4 | Stoneworks (bare rock, 4): feeds 3 | Ground |
| Stick Cult | Climb | Woods do not slow them, and they take cover in woods | Lurker: a Spitter that hits 3 | Canopy farm (empty woods, 6): feeds 2 | Roaming |
| Bombardier Union | Spit | +1 damage at range | Grenadier: a Bomber for 6 | Sulphur works (field, 5): 2 sugar a turn, one a mound | Army |

A colony's own building needs no tech. Its cheap branch costs 30% less. Every capital starts with two tiles of its own country inside its borders: one to gather, one bare to build on.

A fight is worked out before the blow lands, so the board can show the damage both ways before you commit.

## Multiplayer: 24-hour goes
- A table is 2 to 4 colonies, friends or CPU, joined by its invite link.
- Each go has 24 hours. A missed go is ended for you; three in a row and the colony walks off.
- Tables with no CPU show in Up Next and Whose Turn, and send the same opt-in Slack, email and push nudges as Bichos.
- When you open the game, what the others did since your last look is replayed on the board. Tap to skip.

## Code map
- `server/colonia/rules.js`: the whole game as pure functions. The server is the authority; the client imports the same file to light up legal moves. `viewFor` cuts the state down to what one colony has seen.
- `server/colonia/ai.js`: the CPU. It plays through the same `apply` a player does. It goes for mounds it has seen, explores when it sees none, keeps a bug on a mound with an enemy close, and picks up ruins. It trains a mix of bugs for what it can see, with one Nurse and one early Scout. It never sails or lays trails.
- `server/colonia/index.js`: tables, seats, clocks, routes.
- `client/src/colonia/`: `board.js` draws the canvas and the replay, `ColoniaPage.jsx` is the lobby and the game, `ColoniaCard.jsx` is the Games card.
- `test/colonia.test.js` covers the rules, the CPU and the HTTP service.
