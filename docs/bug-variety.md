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

**Botched rebuilds look wrong on purpose.** A bug whose `style.botched` is one of the six quirk words is drawn as a cute
monster gone wrong (direction A), on every surface (stall, pen, card, ring, bout, mine, Bug Center reveal, bichos and party).
Each species gets one clean 64x64 GBA base sprite of its own (`client/src/barn/botchedSprites.js`, at most 16 colours,
used **only** for a botched bug: a clean bug keeps its own art), with anchor spots marked on it: the eyes, mouth, brow,
crown, neck, the backwards forearm (elbow, wrist), the other forearm, the feeler tips and the waist. The quirks are a
shared parts system (`client/src/barn/botchedParts.js`) placed by those anchors and painted from one small quirk palette
(`QUIRK_PAL`): lazy has heavy lids and drool; berserk has slanted red eyes, a cluster of extra red eyes, a split grin and
one swollen, veined forearm; haywire has a red spiral eye and a pinprick one and sparking feelers; and the Stage III men
believe they are people: polite (round glasses, bow tie, little moustache, neat parting), salaried (comb-over, long
necktie, bags under the eyes) and squeamish (wide pinprick eyes, a cowlick, sweat). Every one keeps the tell: one
forearm on backwards, ending in a pale human hand with the thumb on the wrong side. The idle is a GBA one over 8 beats:
odd beats breathe (everything above the waist settles one pixel) and beats 6-7 swap in the quirk's tell frame (a blink
and a Z, the extra eyes all looking, the eyes swapping, a blink and a wave, a glance and a sweat drop, darting pupils).
The beat rides above the rotor bit in `spriteCanvas`'s `frame` (`frame = rotor | beat << 1`). A species with no base yet
keeps the earlier drawing (`client/src/barn/botchedArt.js`: its machine body with a too-human face). It is cosmetic
only. Any other value of `botched` (including the old `true`) and every clean bug draw exactly as before;
`test/botched-art.test.js` and `test/botched-parts.test.js` pin that.

None of it is read by fights, the gym or the mines. Live bugs are assigned on the next boot (`Barn.migrate`), with
exactly the look the formula gives, and nothing else on the pen changes; a stored variety always wins over the formula
after that. Drawing is in `client/src/barn/varietyArt.js`, called from `sprite.js` (`spriteArt`, Stage II only), and
reaches every surface through the bug's `style.variety` (`Barn.looksOf`, rooms, the mine's other-miner view).
