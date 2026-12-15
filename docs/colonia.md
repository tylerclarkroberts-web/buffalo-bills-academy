# Colonia

Turn-based bug conquest at `/colonia`: a square map, fog, mounds to take, one go a day. The names, numbers, art and code are our own. Playing is free: no buy-in, no bets. A win pays a prize: cash to the winner's bankroll and XP to their Barn bug.

## Playing
- Each colony starts with one mound, its starting bug (`Grunt` by default, or its own starter) and its starting sugar (`5` by default). Mounds pay sugar every turn; an enemy standing on your mound sieges it (0 income while occupied).
- A go: move, fight or **Rest** with each bug, gather food next to your mounds, train bugs, research, then **End turn**.
- A bug that starts its go on a mound that is not yours can take it.
- **Win modes:** **Might** (hold every original capital, no turn limit) or **Glory** (highest score at the turn limit, or hold every capital first).
- Food grows a mound: gather crumbs, aphids or fish once, build something that stays, or connect a mound to your capital with trails and docks (+1 food to both once).
- Every time a mound grows it offers one of two rewards, and waits for your pick: Workshop or Scouts (level 2), Wall or Hoard (3), Feast or Wider borders (4), Statue or a free Behemoth (5 and every level after). Level-5 mounds summon your Barn partner bug as the Behemoth, and wins give it +30 XP (daily caps match Bichos). A win also pays cash to the winner's bankroll: $200 against the CPU (one a day per player) or $600 against friends (three a day), counted by Denver day. The winner must have played a go, and so must somebody else at the table, so a table somebody walked out of pays nothing.
- Woods and rocks end a bug's walk. So does stepping next to an enemy. A step along a trail costs half; mounds join the trails that reach them.
- Three kills make a veteran: 5 more hp, and healed on the spot.
- Water: a bug that steps onto its own dock sails off on a raft (attack 1, guard 1, 2 tiles a turn), and lands on any shore. War Rafts makes every raft hit for 3 from 2 tiles away.
- Ruins go to the first bug to walk onto them: 8 sugar, the next tech, or old armour that makes it a veteran.
- Every colony's capital sits in its own climate.
- Maps: small 11, medium 15, large 19, huge 23 tiles a side.

| Bug | Cost | HP | Hit / Guard | Walk | Reach | Needs | Knack |
|---|---|---|---|---|---|---|---|
| Grunt | 2 | 10 | 2 / 2 | 1 | 1 | nothing | hits after walking |
| Shield | 3 | 15 | 1 / 3 | 1 | 1 | Shell | digs in when it stands still; shots from range do less to it |
| Stinger | 3 | 10 | 2 / 2 | 1 | 1 | Ambush | hits after walking; double against fast bugs (walk 3 or more) |
| Borer | 6 | 10 | 3 / 1 | 1 | 1 | Quarrying | hits after walking; mounds and walls are no cover from it |
| Nurse | 4 | 10 | 0 / 1 | 1 | none | Fungus Gardens | cannot fight; heals bugs beside it 3 hp when your turn ends |
| Spitter | 3 | 10 | 2 / 1 | 1 | 2 | Spit | hits after walking |
| Hopper | 5 | 10 | 3 / 1 | 3 | 1 | Wings | flies over water; hits after walking, then walks again; half again against bugs that shoot |
| Bomber | 8 | 10 | 4 / 0 | 1 | 3 | Blast | walks or shoots, not both; splashes adjacent enemies |
| Reaper | 8 | 10 | 4 / 1 | 3 | 1 | Frenzy | hits after walking; kills let it strike again |
| Scout | 3 | 5 | 0 / 1 | 3 | none | Scouting | flies over water; sees a tile further, cannot fight |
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
| Trail | 2 | field or woods, not a rival's | nothing; bugs walk it at half cost and link mounds | Trail Blazing |

A heap, works or kiln needs at least one of its buildings beside it, keeps counting as more go up, and a mound's land holds one of each.

Research runs in five lines: Foraging → Aphid Ranching → Fungus Gardens → Composting (food), Climbing → Quarrying → Hot Chemistry (ground), Thick Shells → Spitting → Wings → Frenzy (army), Fishing → Rafts → War Rafts (water), Scouting → Trail Blazing → Ambush (roaming). Fish are gathered once, like crumbs (2 sugar, feeds 1). A tech costs more the more mounds you hold.

### Regular colonies (16)

| Colony | Starts with | Perk | Its own bug | Its own building | Cheap techs |
|---|---|---|---|---|---|
| Fire Ant Syndicate | Forage, Grunt, 5 | Grunts cost 1, and each mound feeds one more bug | Raider: a Hopper for 4 | Brood chamber (field, 5): 2 more bugs, one a mound | Water |
| Ironclad Order | Shell, Grunt, 5 | Guard ×1.5 on their own land | Bulwark: a Shield that guards 4 | Stoneworks (bare rock, 4): feeds 3 | Ground |
| Stick Cult | Climb, Grunt, 5 | Woods do not slow them, and they take cover in woods | Lurker: a Spitter that hits 3 | Canopy farm (empty woods, 5): feeds 2 | Roaming |
| Bombardier Union | Spit, Grunt, 5 | +1 damage at range | Grenadier: a Bomber for 6 | Sulphur works (field, 5): feeds 1, 2 sugar a turn, one a mound | Army |
| Weevil Co-op | Forage, Grunt, 5 | Crumbs feed 2 | Billbug: a Stinger for 2 | Granary (field, 4): feeds 1, 1 sugar a turn, one a mound | Food |
| Cleanup Crew | Forage, Grunt, 5 | Compost heaps feed 2 per garden beside them | Dung Roller: a Grunt that guards 3 | Midden (field, 4): feeds 1, counts as a garden for heaps and works | Food |
| Picasso Assembly | No tech, Critic, 10 | Statues pay 2 sugar a turn | Critic: a Scout for 2 | Gallery (field, 6): +1 sugar a turn, +300 score, one a mound | Food |
| Globe-head Society | Scouting, Knobhead, 5 | Decoys: first blow a bug takes each turn does 1 less | Knobhead: a Shield for 2 | Gall nursery (empty woods, 5): feeds 2 | Army |
| Diving Club | Fishing, Grunt, 5 | Docks cost 2 and feed 2 | Backswimmer: a Spitter for 2 | Fish weir (water, 4): feeds 2 | Water |
| Caddis Bureau | Climbing, Grunt, 5 | Gravel works count as quartz pits for kilns | Case-cutter: a Borer for 4 | Gravel works (bare rock, 3): feeds 2 | Ground |
| Lacewing Fellowship | Fungus Gardens, Lacewing, 4 | Nurses cost 2 and heal 5 | Lacewing: a Nurse for 2 | Aphidary (field, 4): feeds 2 | Food |
| Lantern Trust | Scouting, Lampwright, 5 | Lamps: every bug sees a tile further | Lampwright: a Scout for 2 | Lamp room (bare rock, 4): shows land 3 tiles around it | Roaming |
| Cicada Choir | Trail Blazing, Grunt, 5 | Brood: every 5th turn each mound hatches a free Grunt | Chorister: a Scout for 1 | Twig nursery (empty woods, 4): feeds 1, one a mound | Roaming |
| Bertholdia Society | Scouting, Jammer, 5 | Jamming: shots from 2+ tiles do 1 less to them | Jammer: a Spitter for 2 | Scale store (field, 4): feeds 2 | Army |
| Longhorn Guild | Climbing, Sawyer, 4 | Borers cost 4 | Sawyer: a Grunt that hits 3 for 3 | Sawmill (bare rock, 4): feeds 2 | Ground |
| STEEZE | No tech, Steeze, 9 | Sees the whole map from turn one | Steeze: a Grunt for 1 | None (does not build) | Roaming |

### Special colonies (4)

| Colony | Starts with | Rule bend | Its own bug | Its own building | Cheap techs |
|---|---|---|---|---|---|
| Skater Fleet | Fishing, Skimmer, 5 | Walks on water like open field; no docks, rafts, or rock climbing | Skimmer: walks 3, hits 2, guards 1 for 3 | Buoy (water, 3): feeds 1, links mounds | Water |
| Louse Delegation | Fungus Gardens, Grunt, 5 | Cannot gather or build food; blows pay 1 sugar, kills feed nearest mound +1 | Louse: a Nurse for 1 | Hostel (field, 4): +2 bug cap | Army |
| The Clearing | Climbing, Hisser, 5 | Ending a turn on woods or bare rock clears it to field | Hisser: a Shield that hits 2 | Larder (field, 4): feeds 1 per cleared tile beside it, one a mound | Army |
| Glowworm Grotto | Scouting, Glowworm, 5 | Hidden beyond 2 tiles; sees 2 tiles further | Glowworm: a Spitter that hits 3 | Snare (empty woods, 4): stops enemy movement | Army |

A colony's own building needs no tech (except STEEZE, which builds nothing). Its cheap branch costs 30% less. Every capital starts with two tiles of its own country inside its borders: one to gather, one bare to build on.

A fight is worked out before the blow lands, so the board can show the damage both ways before you commit.

## Multiplayer: 24-hour goes
- A table is 2 to 4 colonies, friends or CPU, joined by its invite link.
- Each go has 24 hours. A missed go is ended for you; three in a row and the colony walks off.
- Tables with no CPU show in Up Next and Whose Turn, and send the same opt-in Slack, email and push nudges as Bichos.
- When you open the game, what the others did since your last look is replayed on the board (and marked `/seen` once watched). Tap the board or the skip pill to skip. You can also play with Arrow/WASD keys, `Enter` to act, `Q`/`R` (or right-drag / two-finger twist) to rotate the map, `C` to recenter, `N` next bug, `T` tech tree, and `E` end turn.

## Code map
- `server/colonia/rules.js`: the whole game as pure functions. The server is the authority; the client imports the same file to light up legal moves. Attacking out of fog reveals your square to the defender; `viewFor` and `scrubEvent` withhold unexplored tiles, hidden attacker/link coordinates, and the map seed.
- `server/colonia/ai.js`: the CPU. It plays through the same `apply` a player does, chains Reaper kills, heals garrisoned or wounded bugs, builds docks, and lays trails toward its capital.
- `server/colonia/index.js`: tables, seats, clocks, routes, `/seen`, pruning, Barn partner XP and the win prize.
- `client/src/colonia/`: `meshes3d.js` and `units3d.js` build chunked low-poly Three.js terrain and bug figurines, `board.js` runs the orthographic 3D stage and animations, `ColoniaPage.jsx` is the lobby, HUD, and radial Tech Tree, and `ColoniaCard.jsx` is the Games card.
- `client/src/colonia/coloniaMeshesData.js` is generated: `scripts/colonia-models.mjs` bakes the Blender-built `.glb` models in `client/src/colonia/assets/` (made by the `scripts/colonia*.py` scripts beside it) and the few third-party models credited in `client/public/credits/Colonia-Models-LICENSE.txt` into it, and rewrites that credits file. Re-bake after changing a model.
- `test/colonia.test.js` covers the rules, the CPU and the HTTP service.
