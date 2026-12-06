# Bug variety

**Only botched Stage II bugs still wear it.** Since the Stage II redraw (`client/src/barn/stageTwoArt.js`) a clean Stage II
bug is drawn bare, exactly as its species' design, on every surface: no base, colouring, pattern, ailment marks, fruit or
tool. Its variety is still stored on the pen, and its ailments are still named in text on its stall and card (the base
and tool lines are left off). `test/stage-two-art.test.js` checks it draws the same whatever its variety.

**Stage I & Shinies.** Stage I monsters use dedicated 32×32 retro GBA/GBC-style front/3-quarter poses and punchy 5-tone palettes (`client/src/barn/stageOneArt.js`), switching from 6 hatchling `LARVAE` forms to full species silhouettes at level 3 while Stage II (`stageTwoArt.js`), botched Stage II, Stage III and `steeze` keep their existing designs. Every bug also has a 1-in-64 deterministic **Shiny** roll (`server/engine/shiny.js`, `shinyPal`): shinies swap palettes across Stage I, II and III, gleam with pixel star sparkles in sprites, cards, Barn stalls and mine billboards, chime when entering a bout, and remain strictly cosmetic.

**Otherwise only Stage II wears it.** Stage I (larvae and grown Stage I bugs) and Stage III ignore `variety`, pixel for pixel; `test/bug-variety.test.js` pins the Stage I poses across Lv 1, 3 and 10 on the 1x, 2x and 4x grids and `test/stage-two-art.test.js` pins Stage II/III invariance.

Every bug is still given its look once, from its id (`server/engine/variety.js`), stored on its pen as `pen.variety`,
so a bug already has its look the day it evolves. When it is a botched Stage II bug it shows:

- **Base**: wheels, hover rotor, tank tracks or slug foot (a quarter each), instead of the iron legs its machine body
  had. Every Stage II bug has one; a look stored with the old `legs` value is given one of the four from its seed.
- **Ailments**: one, sometimes two (about 30%), each with a small cartoon visual and a one-line flavour: Bug Pox, Warty
  Wobbles, Itchy Rash, Banged Up, The Sniffles, Hot Head, Eye Twitch, Side-Eye, Nervous Sweats, Big Grin, Little Rain
  Cloud, Neat Freak, Night Owl, Dizzy Spells.
- **Fruit and veg accent**: a few faint pixels toned into the body (leaf sprig, strawberry seeds, cherry stem, pea pod,
  lemon peel, carrot top, pumpkin rib, grape cluster).
- **Colouring**: a turn of the colour wheel (about a third stay near their species' colours, the rest go anywhere) and
  a tone, plus usually a morph: two-tone, inverted, melanic (dark, accent still bright), pale or vivid.
- **Shell pattern**, bold, inked in a colour that stands out from the body: stripes, spots, chevrons, camo, checker,
  bands, freckles (or plain, rarely).
- **Plating**: what its metal is finished in (its base and tool, and a botched bug's machine body): iron, brass, copper,
  gunmetal, gold, or painted red, teal, olive or cream.
- **Mining tool**: fixed per species (`server/engine/tools.js`), held, big and turned up, in its right hand (each Stage II
  design says where that is: `hand` in `stageTwoArt.js`); named with a line on its Stage II card and in the Bugdex.

The Bugdex's Stage II tile and card show a sample look for the species. Stall quirk lines and card notes appear only on
a Stage II bug. The photo bug (steeze) is never changed.

**Botched rebuilds look wrong on purpose** (`client/src/barn/botchedArt.js`). A bug whose `style.botched` is one of the six
quirk words keeps its machine body, cel-shaded like Stage II (flat tones, dark coloured 1px outline, one highlight, no
dithering), but wears a too-human face painted over the porcelain mask, in the style of a Pokémon FireRed battle sprite,
on every surface (stall, card, ring, bout, mine, Bug Center reveal). Each has a tell and a small GBA-style idle over 8 beats
(`poseOf`): a two-frame breathe plus the tell as a frame swap. Lazy has half-lidded eyes, one that opens wrong, and drool;
berserk has red eyes, a small third eye, a vein and a snarl, and jitters a pixel; haywire has spiral and extra eyes and a
forearm that swings between three poses; the Stage III men are polite (neat hair, too-wide smile, bow tie), salaried
(comb-over, glasses, tie and badge) and squeamish (huge eyes, sweat, green). A mild tint per quirk is the only grade. A
Stage II botched bug also has its forearm on backwards, ending in a porcelain hand with the thumb on the wrong side
(`backwardsArm` in `evolutionArt.js`). It is cosmetic only. The idle beat rides above the rotor bit in `spriteCanvas`'s
`frame` (`frame = rotor | beat << 1`). Any other value of `botched` (including the old `true`) and every clean bug draw
exactly as before; `test/botched-art.test.js` pins that.

None of it is read by fights, the gym or the mines. Live bugs are assigned on the next boot (`Barn.migrate`), with
exactly the look the formula gives, and nothing else on the pen changes; a stored variety always wins over the formula
after that. Drawing is in `client/src/barn/varietyArt.js`, called from `sprite.js` (`spriteArt`, Stage II only), and
reaches every surface through the bug's `style.variety` (`Barn.looksOf`, rooms, the mine's other-miner view).
