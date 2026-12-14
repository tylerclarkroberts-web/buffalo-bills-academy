export const BUG_NICKNAMES = {
  ceroplophana: ['Bonkhelm', 'Hornbuck', 'Brasshorn'],
  bocydium: ['Rattlehat', 'Piptop', 'Bobblecap'],
  phrictus: ['Bonkcrest', 'Fiveprong', 'Wartwing'],
  pyrops: ['Wicknose', 'Sapstick', 'Candle Snoot'],
  graphocephala: ['Taffyhop', 'Fizzstripe', 'Candy Zip'],
  umbonia: ['Stemguard', 'Thornwall', 'Pricklepost'],
  trachelophorus: ['Highbonk', 'Lofty', 'Neckroll'],
  eupholus: ['Tinstripe', 'Blueband', 'Blue Bunker'],
  pachyrhynchus: ['Dotlock', 'Polkalock', 'Prism Dot'],
  platymeris: ['Spotspit', 'Inkdart', 'Twinspots'],
  acanthaspis: ['Antcoat', 'Heapcoat', 'Ant Pile'],
  helicopsyche: ['Siltcoil', 'Stonecurl', 'Gritspiral'],
  chrysochroa: ['Flashfoil', 'Gleamdart', 'Sunstripe'],
  lamprima: ['Goldgrip', 'Giltjaw', 'Golden Vice'],
  onymacris: ['Dewstand', 'Sipmist', 'Fogbelly'],
  brachinus: ['Kettlepop', 'Popclank', 'Boilerback'],
  phrixothrix: ['Red Cab', 'Glowrail', 'Lamp Line'],
  macrodontia: ['Sawjaw', 'Toothbeam', 'Antlerjaw'],
  sagra: ['Kickleaf', 'Hopkick', 'Springleaf'],
  manticora: ['Blackjaw', 'Doomrunner', 'Nightgrip'],
  heteropteryx: ['Limebrick', 'Thornbulk', 'Rattleback'],
  mantispa: ['Glassgrip', 'Pocket Claw', 'Quickclasp'],
  nemoptera: ['Spoonwind', 'Scootspoon', 'Stillspoon'],
  pseudocreobotra: ['Petalsnap', 'Bloomfang', 'Pinhole'],
  deroplatys: ['Leafbluff', 'Drop Leaf', 'Swayer'],
  empusa: ['Spirehead', 'Night Cone', 'Tiptop'],
  polyphylla: ['Pineplume', 'Marblefan', 'Fluffpine'],
  phanaeus: ['Dunglow', 'Tumblegem', 'Crown Roller'],
  lethocerus: ['Pondboss', 'Pond Grip', 'Dripguard'],
  sphaerocoris: ['Ringpaint', 'Eleven Dots', 'Stinkspots'],
  pheropsophus: ['Jetsplash', 'Toad Pop', 'Sputterpot'],
  melanophila: ['Ash Scout', 'Sootseeker', 'Heatknob'],
  solenopsis: ['Raftbite', 'Emberstitch', 'Stingskip'],
  pyrrhocoris: ['Redbutton', 'Limepatch', 'Sun Crowd'],
  brevisana: ['Thornsiren', 'Shrillbill', 'Loud Thorn'],
  micronecta: ['Loudpants', 'Pondphone', 'Oarbeat'],
  bertholdia: ['Clickjam', 'Bat Static', 'Jamwing'],
  gromphadorhina: ['Hissbrick', 'Airgrunt', 'Hiss Tank'],
  gryllotalpa: ['Shovelbug', 'Burrowhorn', 'Digalong'],
  dytiscus: ['Bubbleback', 'Diveclamp', 'Air Pocket'],
  notonecta: ['Bellyup', 'Oarflip', 'Backpaddle'],
  gyrinus: ['Splitspin', 'Swirly', 'Ripplewheel'],
  halobates: ['Saltstride', 'Seasprint', 'Stormstep'],
  phloeodes: ['Rivetback', 'Hardhat', 'Tirestop'],
  photuris: ['Blinkbait', 'Flashfib', 'Lurelamp'],
  arachnocampa: ['Glowline', 'Lurebead', 'Glowtackle'],
  myrmeleon: ['Gritgrin', 'Sandfunnel', 'Pitspit'],
  odontomachus: ['Snaplatch', 'Jawjack', 'Latchbite'],
  dasymutilla: ['Feltsting', 'Fuzzjab', 'Velvet Jab'],
  peruphasma: ['Redwink', 'Sootstick', 'Blacktwig'],
  ampulex: ['Greenreins', 'Roach Pilot', 'Mindpin'],
  colobopsis: ['Goo Fuse', 'Splatcap', 'Spicepop'],
  megachile: ['Resinjack', 'Resin Queen', 'Big Buzz'],
  meganeura: ['Coal Kite', 'Skyspan', 'Veinwing'],
  arthropleura: ['Plate Train', 'Slabstride', 'Coalcrawler'],
  isotelus: ['Bay Slab', 'Stoneback', 'Slab King'],
  titanomyrma: ['Queen Bulk', 'Warmwing', 'Fossil Wing'],
  pseudopulex: ['Dino Itch', 'Fleafang', 'Hidepick'],
  jaekelopterus: ['Riverclamp', 'Hooktide', 'Big Pinch'],
  pulmonoscorpius: ['Booklung', 'Quarrytail', 'Kirkton Claw'],
  hallucigenia: ['Wrongside', 'Pinwalk', 'Stilts'],
  chimerarachne: ['Ambertail', 'Resin Lash', 'Silkwhip'],
  anomalocaris: ['Almost Shrimp', 'Rakejaw', 'Cambrian Nipper'],
  hallucinochrysa: ['Fernheap', 'Scraps', 'Brushback'],
  darwinylus: ['Pollen Socks', 'Duster', 'Honeyboots'],
  ceratomyrmex: ['Uppercut', 'Hatchet', 'Hornlock'],
  kalligramma: ['Blink Twice', 'Glimmerwing', 'Flounce'],
  opabinia: ['Five Eyes', 'Snorkel', 'Noodle Nose'],
  callichimaera: ['Paddles', 'Sidecar', 'Bug Eyes'],
  secondhand: ['Repeat Pete', 'Snooze', 'Windup'],
  uniontick: ['Dues', 'Lunchbox', 'Overtime'],
};

export function evolutionName(name, bug) {
  const botched = bug?.botched ?? bug?.style?.botched;
  if (!name || !botched || /^deformed(?:\s|$)/i.test(name)) return name;
  return 'Deformed ' + name;
}

export function nextBugNickname(species, previous, current, draft) {
  const names = BUG_NICKNAMES[species];
  if (!names) return null;

  const start = names.indexOf(previous) + 1;
  const excluded = [current.toLowerCase(), draft.trim().toLowerCase()];
  for (let i = 0; i < names.length; i++) {
    const name = names[(start + i) % names.length];
    if (!excluded.includes(name.toLowerCase())) return name;
  }
  return null;
}
