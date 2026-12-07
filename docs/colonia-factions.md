# Colonia: more colonies (proposal)

Ideas only, nothing here is built. The point is to reach a roster the size of Polytopia's while keeping Colonia's
own shape. Numbers are first guesses for playtesting, not balance.

Checked against `main` at `54f8115` (after #335 and #347). Hooks are named rather than numbered, because `main` moves:
look up the name in `server/colonia/rules.js` unless another file is given.

## Where we are, and what "like Polytopia" means here

Polytopia has 16 regular tribes (one shared tech tree, units and buildings) and 4 special tribes (their own tree,
units and buildings). Each tribe has a starting tech, a starting unit, a star count, a colour and its own country.
Colonia has 4 colonies, all regular in that sense, and each already carries more than a Polytopia tribe does.

| Polytopia | Colonia today | For 20 |
|---|---|---|
| Starting tech | `tech`, plus whatever it needs (`withNeeds`) | already there |
| Starting unit | everyone starts with a Grunt (`generate`) | new `start` field, read there |
| Stars (2-7) | everyone starts with 5 sugar (`START_SUGAR`) | new `sugar` field |
| Colour | none; seats use the four `COLORS` in `meshes3d.js` | new `color` for the picker only |
| Home country | `land` (field / woods / rock / water + resource) | already there |
| Tribe flavour | `unique` bug, own building, `cheap` branch | already there |
| Special tribe | none | 4 colonies that bend one rule |

Target: **16 regular + 4 special = 20** (12 new regular, 4 new special). A table still seats four (`MAX_PLAYERS`) and
the server hands a CPU seat any free colony (`freeTribe`), so twenty colonies changes the picker and the art, not the table.

## Regular colonies (12 new)

Every perk is something the CPU gets without new decision logic, except where noted. A colony's own bug may change
name, cost, attack or guard, but **not hp** (`maxHp` reads `UNITS`). The rules allow one `unique` bug per colony
(`unitOf`); a second changed price needs a new hook. The species named are the ones that fit each theme, not full
casts. All ids exist in `server/engine/bugs.js`.

| # | Colony | Land | Head start | Starts with | Sugar | Colour | Perk | Its own bug | Its own building | Cheap | Species that fit |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Weevil Co-op | field / crumbs | Foraging | Grunt | 5 | #2f6fb5 | Their crumbs feed 2 | Billbug: a Stinger for 2 | Granary (field, 4): feeds 1 and pays 1 sugar a turn, one a mound | Food | pachyrhynchus, eupholus, trachelophorus, ceroplophana |
| 2 | Cleanup Crew | field / crumbs | Foraging | Grunt | 5 | #7a4a2b | Compost heaps feed 2 per garden beside them | Dung Roller: a Grunt that guards 3 | Midden (field, 4): feeds 1 and counts as a garden for heaps and works beside it | Food | phanaeus, polyphylla, lamprima, macrodontia |
| 3 | Picasso Assembly | field / crumbs | none | Critic | 10 | #d6457f | Statues pay 2 sugar a turn | Critic: a Scout for 2 | Gallery (field, 6): +1 sugar a turn and +300 score, one a mound | Food | sphaerocoris, chrysochroa, pachyrhynchus, pyrops |
| 4 | Globe-head Society | woods / aphids | Scouting | Knobhead | 5 | #8a5cc2 | Decoys: the first blow a bug takes each turn does 1 less | Knobhead: a Shield for 2 | Gall nursery (empty woods, 5): feeds 2 | Army | bocydium, phrictus, umbonia, graphocephala |
| 5 | Diving Club | water / fish | Fishing | Grunt | 5 | #1f9aa8 | Docks cost 2 and feed 2 | Backswimmer: a Spitter for 2 | Fish weir (water, 4): feeds 2 | Water | dytiscus, notonecta, lethocerus, gyrinus |
| 6 | Caddis Bureau | rocks / quartz | Climbing | Grunt | 5 | #9a8f7a | Gravel works count as quartz pits for kilns beside them | Case-cutter: a Borer for 4 | Gravel works (bare rock, 3): feeds 2 | Ground | helicopsyche, phloeodes, onymacris, trachelophorus |
| 7 | Lacewing Fellowship | field / crumbs | Fungus Gardens | Lacewing | 4 | #7ec242 | Nurses heal 5 instead of 3 | Lacewing: a Nurse for 2 | Aphidary (field, 4): feeds 2 | Food | mantispa, nemoptera, graphocephala, pyrops |
| 8 | Lantern Trust | rocks / quartz | Scouting | Lampwright | 5 | #f08a24 | Lamps: every bug sees a tile further | Lampwright: a Scout for 2 | Lamp room (bare rock, 4): shows the land 3 tiles around it | Roaming | photuris, phrixothrix, pyrops, melanophila |
| 9 | Cicada Choir | woods / aphids | Trail Blazing | Grunt | 5 | #4f5d2f | Brood: every fifth turn each mound hatches a free Grunt | Chorister: a Scout for 1 | Twig nursery (empty woods, 4): feeds 1, one a mound | Roaming | brevisana, phrictus, umbonia, bocydium |
| 10 | Bertholdia Society | woods / aphids | Scouting | Jammer | 5 | #a33d5c | Jamming: shots from two tiles or more do 1 less to them | Jammer: a Spitter for 2 | Scale store (field, 4): feeds 2 | Army | bertholdia, brevisana, pyrops, graphocephala |
| 11 | Longhorn Guild | rocks / quartz | Climbing | Sawyer | 4 | #3a3f4a | Borers cost 4 | Sawyer: a Grunt that hits 3, for 3 | Sawmill (bare rock, 4): feeds 2 | Ground | macrodontia, ceroplophana, trachelophorus, lamprima |
| 12 | Mantis Order | woods / aphids | none | Reaper | 5 | #e8e4d8 | Stalking: a bug that has not moved this turn hits 1 harder | Mantis: a Reaper for 6 | Nymphery (empty woods, 5): feeds 2 | Army | mantispa, deroplatys, empusa, pseudocreobotra |

What each one touches, beyond adding a row to `TRIBES`:

- **#1 Weevil Co-op**: crumbs feed 2 is the `gather` branch of `apply` (`feed(m, G.pop)`). Granary sugar needs a general
  rule in `income`, which today adds sugar for one building only, the `vent` (the Workshop and Statue picks
  are counted by `m.shop` and `m.parks`).
- **#2 Cleanup Crew**: heap yield is `B.per * beside(x, y, B.near)` in the `build` branch of `apply`. A Midden that
  counts as a garden has to be added in three places: `beside`, the `near` count in `canBuild`, and the loop that
  feeds boosters beside a new building.
- **#3 Picasso Assembly**: the Statue is the level-5 pick `park` in `PICK`; its sugar is counted in `income` and its
  score in `score`. Gallery sugar and score need the same two lines.
- **#4 Globe-head Society**: a per-bug flag set in `strike` and cleared in `startTurn`.
- **#5 Diving Club**: Dock price and yield are one row of `BUILD` that every colony shares, so this needs the
  per-colony building hook below. The CPU already builds docks and sails (`stepsTo`, `stepsFrom` in `ai.js`).
- **#6 Caddis Bureau**: `near: 'mine'` is matched by exact building id in `beside`, in `canBuild` and in the booster
  loop; a Gravel works has to count as a mine in all three.
- **#7 Lacewing Fellowship**: the price comes free with `unique`; the mend of 3 is hard-coded in `endTurn`.
- **#8 Lantern Trust**: `look` already adds 1 for a Scout's `far` skill and 1 more on a mountain; the perk adds it for
  everyone. The Lamp room reveals on build, in the `build` branch of `apply`.
- **#9 Cicada Choir**: a turn counter in `startTurn` that puts a Grunt on each mound.
- **#10 Bertholdia Society**: one line in `strike`, beside the existing `shell` and `hotshot` handling.
- **#11 Longhorn Guild**: the Sawyer comes free with `unique`; Borers for 4 is a second price, and `unitCost` only
  knows the Ants' cheap Grunt today.
- **#12 Mantis Order**: one line in `strike` for Stalking. A Reaper without Frenzy is fine: `generate` places the
  starting bug, it does not train it.

Cheap branches repeat, as Polytopia's starting techs do. Food is the only branch no colony has yet. #3 is the Luxidoor
shape (no head start, more sugar) and #12 the Vengir shape (no head start, starts with the strong bug). #4, #7, #8,
#10, #11 and #12 start with their own bug rather than a Grunt, as Hoodrick, Ai-Mo, Quetzali and Vengir do.

The existing four need colours in the same pass: Ants #c8371f, Ironclads #5d6673, Sticks #3c7a35, Bombardiers #d8a621.

**Not a bug.** STEEZE is the mines in-joke and a Barn species, not an insect, so he is out of the twenty. If the roster
should carry one table joke, he is the obvious candidate: sees the whole map from turn one, costs 1, builds nothing.
The server already refuses him as a Barn partner (`heroOf` in `server/colonia/index.js`).

## Special colonies (4 new)

Each bends one rule, as Aquarion, Elyrion, Polaris and Cymanti do. None of them has a whole tech tree of its own;
that would mean a second rules file. All four are expensive.

| Colony | Colour | The bend | Its own bug | Its own building | Species | Cost |
|---|---|---|---|---|---|---|
| Skater Fleet | #7fd6e8 | Bugs walk on water as if it were open field. No docks, no rafts. They cannot climb rocks. | Skimmer: walks 3, hits 2 | Buoy (water, 3): feeds 1 | halobates, micronecta, notonecta, dytiscus, lethocerus | High: `reachable`, the shoreline rule in the `attack` branch, the CPU's `stepsTo` / `stepsFrom`, the map-fairness check `connected` in `newGame` |
| Louse Delegation | #e8d9b0 | They cannot gather or build food at all. Every blow they land pays 1 sugar; every kill grows their nearest mound by 1. | Louse: a Nurse for 1 | Hostel (field, 4): +2 bugs to the mound | menacanthus, and the rest shared | Medium-high: the `gather` and `build` branches, attack rewards in the `attack` branch, the CPU's gather and build loops |
| The Clearing (hissers) | #6e5a3a | A bug that ends its go on woods or bare rock eats it: the tile becomes field. | Hisser: a Shield that hits 2 | Larder (field, 4): feeds 1 per cleared tile beside it | gromphadorhina, and the rest shared | High: tiles change under everyone in the `move` branch, links (`connectedMounds`), trails (`paved`), and the terrain art |
| Glowworm Grotto | #243a6b | Their bugs cannot be seen beyond 2 tiles, and they see 2 tiles further in the dark. | Glowworm: a Spitter that hits 3 | Snare (empty woods, 4): an enemy that walks onto it stops there | arachnocampa, photuris, phrixothrix | High: see below |

On Glowworm Grotto: hiding is expressible, because `viewFor`, `sawEvent` and `scrubEvent` already filter by what a
player has explored. But every place that asks what a colony can see has to learn the rule: those three, the CPU's two
`foes` lists, and the replay on the board. It is a fog change, not a stat change.

## What has to be built once, whatever we pick

1. **Starting bug, sugar and colour per colony** (`start`, `sugar`, `color` in `TRIBES`; `generate` reads them).
2. **A second price hook.** `unitCost` knows one discount (the Ants' Grunt) and `unique` one changed bug; `BUILD` is
   shared, and its `tribe` field only says who may build a row. Per-colony building prices and yields, and a second
   unit price, need something like a `buildOf(tribe, what)`.
3. **Art per colony.** `TRIBE_LOOK` in `units3d.js`, `CLIMATE_3D`, `CAP_NAMES` and `TOWN_NAMES` in `meshes3d.js` each
   hold four entries and each falls back to the Ants without a word. `generate` stamps every region with its nearest
   colony's climate, so a colony with no climate entry draws on Ants' soil.
4. **The picker.** `.co-tribes` in `ColoniaPage.jsx` draws one radio per colony in a two-column grid (one column under
   520px in `colonia.css`) and colours each picture by its position in the list. Twenty is ten rows on a desktop and
   twenty on a phone; it needs a scroll, a search, or regular / special tabs, and a per-colony colour. Not checked at
   phone width.
5. **Copy.** The fight breakdown in `descriptions.js` names perks one by one, and the woods hint in `ColoniaPage.jsx`
   names the Stick Cult; a new perk that changes a fight needs a line in both.
6. **Tests.** *each tribe plays differently* in `test/colonia.test.js` is written for the four. It should loop over
   `TRIBES`. The 3D test already does.

## Casting is a data question, not a blocker

- The Barn has 57 species (`server/engine/bugs.js`). A colony's `cast` lists one per unit type, and there are eleven
  types now that the Reaper is in. The four colonies cast 44, so **13 are free**: `bocydium`, `helicopsyche`,
  `lethocerus`, `sphaerocoris`, `brevisana`, `micronecta`, `bertholdia`, `gromphadorhina`, `notonecta`, `halobates`,
  `arachnocampa`, `steeze`, `menacanthus`.
- Nothing on `main` reads `cast`. The board draws `TRIBE_LOOK[tribe]`, and only the Behemoth takes a species palette,
  from the player's Barn partner (`hero.sp` in `units3d.js`). A new colony is therefore playable without new species,
  and a wrong or missing cast id is silent because nothing looks at it yet.
- If the cast is ever drawn: the twelve free insects (STEEZE aside) more than fill one new colony's eleven roles; every
  other new colony shares species with the four, which nothing stops.
- Adding species to the Barn is its own project: each needs sourced facts and a sprite `look`.

## Suggested first slice

1. The shared plumbing (items 1-4 above), plus two regular colonies whose hooks are a line or two each and need no new
   price hook: Bertholdia Society (one line in `strike`) and Lacewing Fellowship (price through `unique`, heal 5 in
   `endTurn`). That proves the pattern at six colonies.
2. Then the building hooks, with Weevil Co-op (crumbs feed 2, Granary sugar): three colonies want a sugar-paying building.
3. Then one special, probably Skater Fleet, since sailing is already in `reachable` and the CPU already sails.
4. Casting pass and lobby at phone width, in that order.
