// Canon Shaft 13 Campaign Content — Phase 1 (Prologue + Act I, 8 Factions, NPCs, Stealth Quests).
// Faithful to "Shaft 13: The Permanent Problem" Master Campaign Bible & Script.

export const FACTIONS = [
  {
    id: 'camp-zero',
    name: 'Academy Base (Camp Zero)',
    era: '1994 CE',
    region: -1,
    regionName: 'Camp Zero',
    leader: 'Foreman Heeshee Mazode & Nurse Hikari',
    blurb: 'Surface hub, Intake Clock, and the tram rails back to Buffalo Bill’s Academy.',
  },
  {
    id: 'chrono-9',
    name: 'Camp Chrono-9',
    era: '2847 CE',
    region: 0,
    regionName: 'Boot Marsh',
    leader: 'Brenda-9 & Kip "Overtime" Vance',
    blurb: 'Future miners trapped by a 63-million-year lapsed ChronoCorp return-elevator subscription.',
  },
  {
    id: 'zog-7',
    name: 'Surveyor Barge Zog-7',
    era: 'Proxima-4',
    region: 2,
    regionName: 'The Dead Sea',
    leader: 'Shop Steward Greg & Vree’la',
    blurb: 'Interstellar Mining Union Local #994 — stranded cephalopod prospectors hooked on Academy Hold’em.',
  },
  {
    id: 'crucible',
    name: 'Order of the Subterranean Crucible',
    era: '1348 CE',
    region: 5,
    regionName: 'Glasswood',
    leader: 'Arch-Geomancer Bartholomew & Sister Maren',
    blurb: 'Medieval Bohemian alchemical miners who mispronounced a Latin ablative into Glasswood.',
  },
  {
    id: 'new-gondwana',
    name: 'Commonwealth of New Gondwana',
    era: '66,000,000 BCE',
    region: 1,
    regionName: 'Amberwood / Fern Hollow',
    leader: 'Arch-Curator Ssrak-Vel',
    blurb: 'Hyper-intelligent evolved dinosaur humanoids deeply mortified by the zealots worshipping them.',
  },
  {
    id: 'scaled-church',
    name: 'Church of the Scaled Resurrection',
    era: '1988 CE',
    region: 6,
    regionName: 'Salt Flats',
    leader: 'Mother Agatha Crumb',
    blurb: 'Cardboard-crested religious fanatics who worship dinosaurs as the Scaled Seraphim.',
  },
  {
    id: 'chrome-harvesters',
    name: 'The Chrome Harvesters',
    era: '2199 / 2847 CE',
    region: 7,
    regionName: 'Cinder Ridge',
    leader: 'Commander Vex-09 & Dr. Splicer-4',
    blurb: 'Eight-foot cyborgs hunting dinosaur DNA because megacorp DRM bricked their synthetic knees.',
  },
  {
    id: 'room-37',
    name: 'Room 37 (Shadow Administration)',
    era: '1972 CE',
    region: 3,
    regionName: 'Red Gorge',
    leader: 'President Richard M. Nixon & Checkers II',
    blurb: 'Wood-paneled 1972 bunker carved into Red Gorge, complete with hidden mics in every camp.',
  },
];

export const FACTIONS_BY_ID = Object.fromEntries(FACTIONS.map((f) => [f.id, f]));

export const CAMPAIGN_NPCS = [
  {
    id: 'npc-heeshee',
    name: 'Foreman Heeshee Mazode',
    title: 'Camp Zero Overseer',
    faction: 'camp-zero',
    region: -1,
    regionName: 'Camp Zero',
    x: -5,
    z: 16,
    accent: '#e8b34a',
  },
  {
    id: 'npc-hikari',
    name: 'Nurse Hikari',
    title: 'Field Medic & Quartermaster',
    faction: 'camp-zero',
    region: -1,
    regionName: 'Camp Zero',
    x: 9,
    z: 15,
    accent: '#6cc8a9',
  },
  {
    id: 'npc-kip',
    name: 'Kip "Overtime" Vance',
    title: 'Camp Chrono-9 Engineer (2847)',
    faction: 'chrono-9',
    region: 0,
    regionName: 'Boot Marsh',
    x: -135,
    z: 135,
    accent: '#59b2ff',
  },
  {
    id: 'npc-greg',
    name: 'Shop Steward Greg',
    title: 'Alien Union Local #994 (Zog-7)',
    faction: 'zog-7',
    region: 2,
    regionName: 'The Dead Sea',
    x: -170,
    z: -146,
    accent: '#b482ff',
  },
  {
    id: 'npc-maren',
    name: 'Sister Maren the Un-Salted',
    title: 'Abbey of the Brass Pick (1348)',
    faction: 'crucible',
    region: 5,
    regionName: 'Glasswood',
    x: 360,
    z: 290,
    accent: '#e2a15b',
  },
  {
    id: 'npc-nixon-drop',
    name: '1972 Sony Wiretap (Room 37)',
    title: 'Nixon Shadow Dead-Drop',
    faction: 'room-37',
    region: 3,
    regionName: 'Red Gorge',
    x: 170,
    z: -150,
    accent: '#d96459',
  },
  {
    id: 'npc-gondwana-envoy',
    name: 'Ssrak-Vel’s Archival Envoy',
    title: 'New Gondwana Dino Gate',
    faction: 'new-gondwana',
    region: 1,
    regionName: 'Amberwood',
    x: 145,
    z: 135,
    accent: '#7cd67c',
  },
  {
    id: 'npc-cult-herald',
    name: 'Scaled Pamphleteer',
    title: 'Church of the Scaled Resurrection',
    faction: 'scaled-church',
    region: 6,
    regionName: 'Salt Flats',
    x: -346,
    z: -338,
    accent: '#f0cc5c',
  },
  {
    id: 'npc-vex-relay',
    name: 'Commander Vex-09 (Beacon)',
    title: 'Chrome Harvesters Drop-Pod',
    faction: 'chrome-harvesters',
    region: 7,
    regionName: 'Cinder Ridge',
    x: 370,
    z: -386,
    accent: '#8ec4d6',
  },
];

export const NPCS_BY_ID = Object.fromEntries(CAMPAIGN_NPCS.map((n) => [n.id, n]));

export const STEALTH_OBJECTIVES = [
  {
    id: 'obj-chrono-relay',
    questId: 'sq-silent-relay',
    name: 'Chrono-9 Harmonic Relay',
    region: 0,
    regionName: 'Boot Marsh',
    x: -175,
    z: 185,
    scripReward: 90,
    stealthBonus: 30,
    faction: 'chrono-9',
    factionDelta: 15,
    guardedBy: 'Velociraptor Prowler',
    note: 'Recovered Kip’s Harmonic Relay right under the Velociraptor Prowler’s snout!',
  },
  {
    id: 'obj-nixon-tape',
    questId: 'sq-nixon-dead-drop',
    name: '1972 Room 37 Dead-Drop Tape',
    region: 3,
    regionName: 'Red Gorge',
    x: 215,
    z: -190,
    scripReward: 110,
    stealthBonus: 35,
    faction: 'room-37',
    factionDelta: 15,
    flag: 'CONSPIRACY_I_TAPE_FOUND',
    guardedBy: 'Dilophosaurus Lurker',
    note: 'Snagged Nixon’s 1972 Sony calibration reel from Red Gorge!',
  },
  {
    id: 'obj-crucible-reagent',
    questId: 'sq-unsalted-reagent',
    name: 'Sulfur-Fern Alchemical Reagent',
    region: 5,
    regionName: 'Glasswood',
    x: 395,
    z: 330,
    scripReward: 100,
    stealthBonus: 30,
    faction: 'crucible',
    factionDelta: 15,
    guardedBy: 'Dilophosaurus Lurker',
    note: 'Secured Sister Maren’s alchemical reagent without waking the Abbey lurker!',
  },
  {
    id: 'obj-zog-ledger',
    questId: 'mq-1-2',
    name: 'Zog-7 Union Poker Ledger',
    region: 2,
    regionName: 'The Dead Sea',
    x: -210,
    z: -180,
    scripReward: 75,
    stealthBonus: 25,
    faction: 'zog-7',
    factionDelta: 12,
    guardedBy: 'Velociraptor Prowler',
    note: 'Recovered Greg’s waterlogged Union Poker Ledger from the Dead Sea flats!',
  },
];

export const OBJECTIVES_BY_ID = Object.fromEntries(STEALTH_OBJECTIVES.map((o) => [o.id, o]));

export const QUESTS = [
  {
    id: 'mq-prologue',
    kind: 'main',
    act: 0,
    title: 'Prologue: Under "Occupants" He Wrote "None"',
    giver: 'Foreman Heeshee Mazode',
    summary: 'Speak with Foreman Heeshee Mazode and Nurse Hikari at Camp Zero about the slipping Intake Clock and the missing Master Gears.',
    target: { x: -5, z: 16, label: 'Foreman Heeshee (Camp Zero)' },
    rewardScrip: 50,
  },
  {
    id: 'mq-1-1',
    kind: 'main',
    act: 1,
    title: 'Act I · 1.1: Error 402: Payment Required',
    giver: 'Brenda-9 / Kip Vance',
    summary: 'Sneak past Boot Marsh nuisance dinosaurs to Camp Chrono-9 and speak with Kip "Overtime" Vance about the lapsed 2847 elevator.',
    target: { x: -135, z: 135, label: 'Camp Chrono-9 (Boot Marsh)' },
    rewardScrip: 85,
  },
  {
    id: 'mq-1-2',
    kind: 'main',
    act: 1,
    title: 'Act I · 1.2: Article 9, Section B',
    giver: 'Shop Steward Greg',
    summary: 'Cross The Dead Sea to Surveyor Barge Zog-7, talk to Shop Steward Greg, and track down where Bartholomew took the Master Gear.',
    target: { x: -170, z: -146, label: 'Surveyor Barge Zog-7 (Dead Sea)' },
    rewardScrip: 95,
  },
  {
    id: 'mq-1-3',
    kind: 'main',
    act: 1,
    title: 'Act I · 1.3: The Ablative of Eternity',
    giver: 'Sister Maren the Un-Salted',
    summary: 'Reach the Abbey of the Brass Pick in Glasswood and resolve Bartholomew’s Reverse Seam ritual to recover Master Gear #1.',
    target: { x: 360, z: 290, label: 'Glasswood Abbey (Glasswood)' },
    rewardScrip: 140,
  },
  {
    id: 'sq-silent-relay',
    kind: 'side',
    act: 1,
    stealth: true,
    title: 'Side Quest: Silent Relay',
    giver: 'Kip "Overtime" Vance',
    summary: 'Sneak past the Boot Marsh Velociraptor Prowler to retrieve Kip’s Chrono-9 Harmonic Relay (extra Scrip if you stay undetected).',
    target: { x: -175, z: 185, label: 'Harmonic Relay (Boot Marsh)' },
    rewardScrip: 90,
  },
  {
    id: 'sq-nixon-dead-drop',
    kind: 'side',
    act: 1,
    stealth: true,
    title: 'Side Quest: The 18½-Minute Dead-Drop',
    giver: '1972 Room 37 Wiretap',
    summary: 'Slip past the Red Gorge Dilophosaurus Lurker to recover Richard Nixon’s missing 1972 Sony calibration tape.',
    target: { x: 215, z: -190, label: '1972 Dead-Drop Tape (Red Gorge)' },
    rewardScrip: 110,
  },
  {
    id: 'sq-unsalted-reagent',
    kind: 'side',
    act: 1,
    stealth: true,
    title: 'Side Quest: Un-Salted Reagent',
    giver: 'Sister Maren the Un-Salted',
    summary: 'Crouch past the Glasswood Dilophosaurus patrol to gather Sister Maren’s sulfur-fern alchemical reagent.',
    target: { x: 395, z: 330, label: 'Alchemical Reagent (Glasswood)' },
    rewardScrip: 100,
  },
  {
    id: 'sq-thirteen-runes',
    kind: 'meta',
    act: 1,
    title: 'Meta-Quest: The Thirteen Runes of the Un-Signed Permit',
    giver: 'Shaft 13 Anomaly',
    summary: 'Collect all 13 glowing basalt-and-iridium Runes scattered across Shaft 13 to decode the 1894 Cosmic Lease Agreement and unlock The Master Time-Punch.',
    target: { x: 4, z: 19, label: 'Scattered Runes (0/13)' },
    rewardScrip: 250,
  },
];

export const QUESTS_BY_ID = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

// Branching dialogue trees straight from the approved script.
export const DIALOGUES = {
  'npc-heeshee': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Foreman Heeshee Mazode',
        tag: 'Camp Zero · 1994',
        text: 'Morning, rookie. Intake Clock’s fine—just a routine barometric burp. Happens every sixty-three million years. Somebody walked off with three Master Gears, and a certain former public servant in Red Gorge is sitting on my original harmonic calibration tape. Oh—and watch the feral dinosaurs. Buy some Sneak Gear in your Campaign Journal before you wander past the fence.',
        choices: [
          {
            id: 'deadpan',
            label: '[Deadpan] "Wait. Did you say a former public servant is living in Red Gorge?"',
            next: 'nixonReply',
            effects: { flag: 'ASKED_ABOUT_NIXON', faction: ['camp-zero', 5] },
          },
          {
            id: 'pragmatic',
            label: '[Pragmatic] "What’s the pay? Chronological coleslaw sounds like hazard overtime."',
            next: 'payReply',
            effects: { flag: 'DEMANDED_HAZARD_PAY', scrip: 25, faction: ['camp-zero', 3] },
          },
          {
            id: 'inspect',
            label: '[Inspect Clock] Examine the faded silver sticker inside the Intake Clock panel.',
            next: 'stickerReply',
            effects: { flag: 'CONSPIRACY_I_1972_CONSOLE', faction: ['camp-zero', -2], faction2: ['room-37', 8] },
          },
        ],
      },
      nixonReply: {
        speaker: 'Foreman Heeshee Mazode',
        tag: 'Camp Zero · 1994',
        text: 'I said nothing of the sort! And if a sweaty guy in a dark suit offers you cottage cheese and asks you to speak clearly into his desk lamp, you tell him Heeshee’s check is in the mail! Now head into Boot Marsh and check out that blue hologram—Camp Chrono-9.',
        choices: [
          {
            id: 'startAct1',
            label: 'Accept the job — launch Act I (Boot Marsh → Camp Chrono-9)',
            next: null,
            effects: { completeQuest: 'mq-prologue', startQuest: 'mq-1-1', setAct: 1 },
          },
        ],
      },
      payReply: {
        speaker: 'Foreman Heeshee Mazode',
        tag: 'Camp Zero · 1994',
        text: 'Hazard pay? Fine—here’s an extra 25 Valley Scrip out of petty cash. Don’t spend it yet. Soft-Soled Moccasins cost 750 Valley Scrip, and the good sneak gear costs a fortune. Start at Camp Chrono-9 in Boot Marsh, and crouch past the raptors.',
        choices: [
          {
            id: 'startAct1',
            label: 'Pocket the Scrip — launch Act I (Boot Marsh → Camp Chrono-9)',
            next: null,
            effects: { completeQuest: 'mq-prologue', startQuest: 'mq-1-1', setAct: 1 },
          },
        ],
      },
      stickerReply: {
        speaker: 'The Switchman (from behind the tram lever)',
        tag: 'Conspiracy I Clue Unlocked',
        text: 'PROPERTY OF WHITE HOUSE COMMUNICATIONS AGENCY — JUNE 1972. Good eyes, rookie. Heeshee painted over it twice, and the paint keeps peeling off. Almost like history don’t like being painted over. Head to Camp Chrono-9 in Boot Marsh—the trail starts there.',
        choices: [
          {
            id: 'startAct1',
            label: 'Log the 1972 console clue — launch Act I',
            next: null,
            effects: { completeQuest: 'mq-prologue', startQuest: 'mq-1-1', setAct: 1 },
          },
        ],
      },
    },
  },
  'npc-hikari': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Nurse Hikari',
        tag: 'Camp Zero Medic Tent',
        text: 'Welcome to Shift One. The Clock is losing four seconds a day. One free piece of advice: don’t sign anything Richard Nixon hands you, don’t let the Cyborgs scan your partner bug, and ALWAYS sneak around the roaming nuisance dinosaurs—my Dino-Musk Decoy Spray in the Stealth Gear tab works wonders.',
        choices: [
          {
            id: 'coaster',
            label: '"Why doesn’t your coffee table wobble?"',
            next: 'runeHint',
            effects: { flag: 'HIKARI_COASTER_HINT', faction: ['camp-zero', 6] },
          },
          {
            id: 'stealthTip',
            label: '"Any tips for sneaking past the raptors?"',
            next: 'stealthReply',
            effects: { faction: ['camp-zero', 4] },
          },
          {
            id: 'bye',
            label: '"Thanks, Nurse Hikari. I’ll keep my head down."',
            next: null,
          },
        ],
      },
      runeHint: {
        speaker: 'Nurse Hikari',
        tag: 'Rune Hint',
        text: 'Oh, that glowing basalt slab? I found it under the Acid Cart’s rear axle. If you’re collecting those thirteen weird Runes, go grab Rune I right by the cart—it’s humming at the same frequency as the County Inspector’s radio.',
        choices: [{ id: 'done', label: 'Good to know!', next: null }],
      },
      stealthReply: {
        speaker: 'Nurse Hikari',
        tag: 'Fieldcraft',
        text: 'Press Shift or C to crouch-sneak. Watch the dinosaur’s sight cone on the ground—if it turns gold with a ?, freeze or duck behind cover. Buy Moccasins, the Fern-Smear Cloak, or Chrono-Muffle Boots in your Campaign Journal (K) with Valley Scrip.',
        choices: [{ id: 'done', label: 'Got it. Staying quiet.', next: null }],
      },
    },
  },
  'npc-kip': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Kip "Overtime" Vance',
        tag: 'Camp Chrono-9 · 2847 CE',
        text: 'Don’t listen to Brenda-9’s hologram. If she pulls your Intake Clock’s Main Spring to ping 2847 billing, ChronoCorp wipes my 63-million-year overtime and the whole Valley collapses into a sinkhole. We don’t have your Master Gears—medieval guys in velvet robes lugged a giant brass cog east to Glasswood, and the space-squids on The Dead Sea traded for a crank-shaft.',
        choices: [
          {
            id: 'crayon',
            label: '[Notice] Ask about the dented 1990s Utah County crayon box on his belt.',
            next: 'crayonReply',
            effects: { flag: 'FLAG_KIP_LINEAGE_CLUE', faction: ['chrono-9', 12] },
          },
          {
            id: 'tablet',
            label: '[Peek] Glance at Brenda-9’s flashing corporate shipping tablet.',
            next: 'tabletReply',
            effects: { flag: 'CONSPIRACY_II_CHICXULUB', faction: ['chrono-9', -4], faction2: ['new-gondwana', 6] },
          },
          {
            id: 'relay',
            label: '[Side Quest] "Need help grabbing your Harmonic Relay past that Raptor?"',
            next: 'relayReply',
            effects: { startQuest: 'sq-silent-relay', faction: ['chrono-9', 8] },
          },
        ],
      },
      crayonReply: {
        speaker: 'Kip "Overtime" Vance',
        tag: 'Conspiracy Clue',
        text: 'Whoa—eyes off the heirloom, pal. Passed down thirty generations. Belonged to my great-great-whatever-grandfather who vanished inspecting a mine in Utah in ’94. Anyway, hit Surveyor Barge Zog-7 on The Dead Sea next—Greg knows where the wizards took your Gear.',
        choices: [
          {
            id: 'advance',
            label: 'Head for Surveyor Barge Zog-7 (Complete Quest 1.1)',
            next: null,
            effects: { completeQuest: 'mq-1-1', startQuest: 'mq-1-2', discoverCamp: 'chrono-9' },
          },
        ],
      },
      tabletReply: {
        speaker: 'Brenda-9’s Tablet (Intercepted)',
        tag: 'Conspiracy II Lead',
        text: 'BULK FREIGHT #0001-B — DELIVERED 66,000,000 BCE — STATUS: IMPACT CONFIRMED. Kip whistles softly: "Yep. ChronoCorp didn’t just miss a delivery—they caused the asteroid. Now go talk to Shop Steward Greg on The Dead Sea before Brenda notices."',
        choices: [
          {
            id: 'advance',
            label: 'Log the Chicxulub lead — head to Zog-7 (Complete Quest 1.1)',
            next: null,
            effects: { completeQuest: 'mq-1-1', startQuest: 'mq-1-2', discoverCamp: 'chrono-9' },
          },
        ],
      },
      relayReply: {
        speaker: 'Kip "Overtime" Vance',
        tag: 'Stealth Side Quest Accepted',
        text: 'You’re a lifesaver! A Velociraptor Prowler is patrolling right around my Harmonic Relay deeper in Boot Marsh. Crouch-sneak past its sight cone, grab it, and I’ll pay you 90 Valley Scrip—plus a 30 Scrip stealth bonus if you stay unseen.',
        choices: [
          {
            id: 'advance',
            label: 'I’ll sneak past the Raptor — and check Zog-7 too.',
            next: null,
            effects: { completeQuest: 'mq-1-1', startQuest: 'mq-1-2', discoverCamp: 'chrono-9' },
          },
        ],
      },
    },
  },
  'npc-greg': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Shop Steward Greg (Glorp-K’thak)',
        tag: 'Surveyor Barge Zog-7 · Alien Union #994',
        text: 'Fresh meat from Camp Zero! I’m a Teamster from Proxima-4—I slow-roll my own mother if she limps under the gun. Brother Bartholomew just bolted east to Glasswood Abbey with your Alchemical-Resonant Master Gear after I stacked his pair of nines.',
        choices: [
          {
            id: 'nixonWatch',
            label: '"Is that a 1972 gold Omega wristwatch on your tentacle?"',
            next: 'watchReply',
            effects: { flag: 'GREG_HAS_NIXON_WATCH', faction: ['zog-7', 10], startQuest: 'sq-nixon-dead-drop' },
          },
          {
            id: 'vreela',
            label: 'Ask Xeno-Geologist Vree’la about her Cinder Ridge iridium scan.',
            next: 'vreelaReply',
            effects: { flag: 'ITEM_KPG_BARCODE_SLAB', faction: ['zog-7', 8], faction2: ['new-gondwana', 8] },
          },
          {
            id: 'gearLead',
            label: '"Just point me to Glasswood Abbey so I can get Master Gear #1."',
            next: 'abbeyReply',
            effects: { faction: ['zog-7', 5] },
          },
        ],
      },
      watchReply: {
        speaker: 'Shop Steward Greg',
        tag: 'Room 37 Lead',
        text: 'Oh, Tricky Dick? Guy’s a shark at politics and a fish at the felt. Lost this watch to me three Tuesdays ago bluffing a four-flush. He’s got a 1972 dead-drop wiretap in Red Gorge—sneak past the Dilophosaurus Lurker if you want his tape. Meanwhile, go settle things with Bartholomew in Glasswood!',
        choices: [
          {
            id: 'advance',
            label: 'Head for Glasswood Abbey (Complete Quest 1.2)',
            next: null,
            effects: { completeQuest: 'mq-1-2', startQuest: 'mq-1-3', discoverCamp: 'zog-7' },
          },
        ],
      },
      vreelaReply: {
        speaker: 'Xeno-Geologist Vree’la',
        tag: 'K-Pg Barcode Slab Acquired',
        text: 'Please take this Encrypted Iridium Plate! It has a 2847 ChronoCorp shipping barcode stamped into the 66-million-year-old crater layer. Arch-Curator Ssrak-Vel in New Gondwana needs to see it—or hide it before it starts a war. Now hurry to Glasswood!',
        choices: [
          {
            id: 'advance',
            label: 'Secure the Iridium Plate — head to Glasswood (Complete Quest 1.2)',
            next: null,
            effects: { completeQuest: 'mq-1-2', startQuest: 'mq-1-3', discoverCamp: 'zog-7' },
          },
        ],
      },
      abbeyReply: {
        speaker: 'Shop Steward Greg',
        tag: 'Surveyor Barge Zog-7',
        text: 'Southeast into Glasswood, kid. Look for the glowing brass furnace and Sister Maren—she’s the only wizard in that abbey with a functioning brain stem. Watch out for the Dilophosaurus Lurker patrolling the cloister.',
        choices: [
          {
            id: 'advance',
            label: 'On my way to Glasswood Abbey (Complete Quest 1.2)',
            next: null,
            effects: { completeQuest: 'mq-1-2', startQuest: 'mq-1-3', discoverCamp: 'zog-7' },
          },
        ],
      },
    },
  },
  'npc-maren': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Sister Maren the Un-Salted',
        tag: 'Abbey of the Brass Pick · 1348 CE',
        text: 'Thank the saints—someone from a century with indoor plumbing! Arch-Geomancer Bartholomew bolted your Alchemical-Resonant Master Gear to the altar to cast the Reverse Seam. If he finishes, he’ll either drop us back into 1348 Bohemia mid-Black Death, or blow a hole straight through New Gondwana’s Senate ceiling!',
        choices: [
          {
            id: 'grammar',
            label: '[Grammar Intervention] Swap his Latin scroll with a 1994 Utah plumbing manual & history note.',
            next: 'grammarWin',
            effects: {
              flag: 'ACT1_GRAMMAR_INTERVENTION',
              flag2: 'MASTER_GEAR_1_RECOVERED',
              faction: ['crucible', 18],
              ally: 'Sister Maren',
            },
          },
          {
            id: 'challenge',
            label: '[Direct Confrontation] Shut down Bartholomew’s brass altar by force and seize Gear #1.',
            next: 'challengeWin',
            effects: {
              flag: 'ACT1_BARTHOLOMEW_CHALLENGED',
              flag2: 'MASTER_GEAR_1_RECOVERED',
              faction: ['crucible', -6],
              faction2: ['camp-zero', 10],
            },
          },
          {
            id: 'reagent',
            label: '[Side Quest] "Need me to sneak past that Dilophosaurus for your alchemical reagent?"',
            next: 'reagentReply',
            effects: { startQuest: 'sq-unsalted-reagent', faction: ['crucible', 8] },
          },
        ],
      },
      grammarWin: {
        speaker: 'Sister Maren & Bartholomew',
        tag: 'Act I Climax — Master Gear #1 Recovered!',
        text: 'Bartholomew reads the 1348 plague entry, turns pale as chalk, and hands over the Alchemical-Resonant Master Gear! Suddenly the earth ROARS—a Chrome Harvester Drop-Pod streaks overhead chased by cardboard-crested Dino-Cultists, and an angry voice booms from a brass floor-grate: "WHO DROPPED A PICKLED TURNIP INTO THE SENATE CHAMBERS?!" (Act II coming in Phase 2!)',
        choices: [
          {
            id: 'finishAct1',
            label: 'Claim Master Gear #1 & +140 Valley Scrip (Complete Act I!)',
            next: null,
            effects: { completeQuest: 'mq-1-3', discoverCamp: 'crucible', setAct: 2 },
          },
        ],
      },
      challengeWin: {
        speaker: 'Arch-Geomancer Bartholomew',
        tag: 'Act I Climax — Master Gear #1 Seized!',
        text: 'You kick the chalk ward aside and pry loose the Alchemical-Resonant Master Gear! Bartholomew sputters in bad Latin as the ground ROARS—a Chrome Harvester Drop-Pod rockets overhead chased by screaming Dino-Cultists, and a furious evolved dinosaur yells up from below: "WHO DROPPED A PICKLED TURNIP INTO THE SENATE CHAMBERS?!" (Act II coming in Phase 2!)',
        choices: [
          {
            id: 'finishAct1',
            label: 'Claim Master Gear #1 & +140 Valley Scrip (Complete Act I!)',
            next: null,
            effects: { completeQuest: 'mq-1-3', discoverCamp: 'crucible', setAct: 2 },
          },
        ],
      },
      reagentReply: {
        speaker: 'Sister Maren the Un-Salted',
        tag: 'Stealth Side Quest Accepted',
        text: 'Bless you. A Dilophosaurus Lurker circles the sulfur-fern patch just southeast of the Abbey. Crouch-sneak past its cone, grab the reagent, and I’ll pay you 100 Valley Scrip.',
        choices: [{ id: 'ok', label: 'I’ll slip past it quietly.', next: null }],
      },
    },
  },
  'npc-nixon-drop': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: '1972 Sony Reel-to-Reel (Room 37)',
        tag: 'Richard Nixon’s Shadow Bunker · Red Gorge',
        text: '*CLICK-HISS* "...listen to me, Heeshee, I am not a dinosaur—wait, is Checkers II chewing the mic wire? Good boy. If an Academy miner finds this dead-drop: my calibration tape is sitting deeper in Red Gorge behind a Dilophosaurus Lurker. Bring it back discreetly. No press. No Post." *BEEP*',
        choices: [
          {
            id: 'accept',
            label: '[Stealth Side Quest] Track down the 1972 Dead-Drop Tape in Red Gorge.',
            next: null,
            effects: { startQuest: 'sq-nixon-dead-drop', discoverCamp: 'room-37', faction: ['room-37', 8] },
          },
          {
            id: 'leave',
            label: 'Leave the tape recorder spinning.',
            next: null,
            effects: { discoverCamp: 'room-37' },
          },
        ],
      },
    },
  },
  'npc-gondwana-envoy': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Arch-Curator Ssrak-Vel’s Envoy',
        tag: 'New Gondwana · 66,000,000 BCE',
        text: 'Greetings, warm-blooded surface tenant. New Gondwana’s lower elevator opens in Act II—assuming the medieval upstairs neighbors stop dropping turnips through our skylight. Please tell the cardboard-crested zealots in the Salt Flats we are municipal engineers, NOT angels.',
        choices: [
          {
            id: 'respect',
            label: '"Your zoning paperwork is safe with me."',
            next: null,
            effects: { discoverCamp: 'new-gondwana', faction: ['new-gondwana', 8] },
          },
        ],
      },
    },
  },
  'npc-cult-herald': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Cardboard-Crested Pamphleteer',
        tag: 'Church of the Scaled Resurrection · 1988',
        text: 'REPENT, WARM-BLOOD! The Scaled Seraphim demand zero-emission pickaxes! Mother Agatha Crumb awaits in the Salt Flats Tabernacle—and beware the unbelieving Velociraptors who have not yet read our pamphlets!',
        choices: [
          {
            id: 'takePamphlet',
            label: 'Take the pine-cone pamphlet cautiously.',
            next: null,
            effects: { discoverCamp: 'scaled-church', faction: ['scaled-church', 6] },
          },
        ],
      },
    },
  },
  'npc-vex-relay': {
    start: 'intro',
    nodes: {
      intro: {
        speaker: 'Commander Vex-09 (Drop-Pod Relay)',
        tag: 'Chrome Harvesters · Cinder Ridge',
        text: '*CLANG-WHIRR* "FLESH-MINER. MY SYNTHETIC KNEECAP DRM EXPIRED 63 MILLION YEARS AGO. WE ONLY WANT DINOSAUR CARTILAGE DNA—AND MAYBE NURSE HIKARI’S IBUPROFEN. STAY LOW AROUND THE CARNOTAURUS STALKERS ON THIS RIDGE."',
        choices: [
          {
            id: 'ack',
            label: '"Copy that, Commander. Keeping low."',
            next: null,
            effects: { discoverCamp: 'chrome-harvesters', faction: ['chrome-harvesters', 8] },
          },
        ],
      },
    },
  },
};
