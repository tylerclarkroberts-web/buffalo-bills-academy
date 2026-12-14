// Scientific bug names, restored after #385's curated nicknames (Tyler: "change the bug names to the scientific bug names").
//
// The Academy's scientific bug name is the one new bugs got before #385: the species' genus (the first word of its
// scientific name, e.g. "Lamprima" for Lamprima aurata), plus a roman numeral from the second bug of that species on
// ("Lamprima II", "Nemoptera III"). Full binomials are not used as bug names: several run past the 24-character rename
// limit (e.g. "Pseudocreobotra wahlbergii"), nine species are catalogued by genus only, and every bug of a species
// would share one binomial, while bug names are unique across the Academy. The full scientific name still shows on
// each bug's card and fact card.
//
// PRE_NICKNAME_NAMES: the 86 bugs that #385 renamed, keyed by species and bug id (eggAt || bornAt), as
// [nickname #385 gave it, scientific name it had before]. Captured from the pre-#385 backup taken before v209.
// The migration only uses an entry while the bug still answers to that exact nickname.
export const PRE_NICKNAME_NAMES = {
  'acanthaspis:1795941563232': ['Antcoat', 'Acanthaspis'],
  'arachnocampa:1795713600361': ['Glowtackle', 'Arachnocampa'],
  'arachnocampa:1796423270248': ['Glowline 2', 'Arachnocampa II'],
  'arachnocampa:1796684576171': ['Lurebead', 'Arachnocampa III'],
  'arachnocampa:1796916221046': ['Glowline', 'Arachnocampa IV'],
  'brachinus:1795450658793': ['Kettlepop', 'Brachinus'],
  'brevisana:1795671480174': ['Thornsiren', 'Brevisiana'],
  'brevisana:1796074727265': ['Loud Thorn', 'Brevisiana II'],
  'brevisana:1796154115776': ['Thornsiren 2', 'Brevisiana III'],
  'brevisana:1796515767655': ['Shrillbill', 'Brevisiana IV'],
  'ceroplophana:1796188883572': ['Bonkhelm', 'Ceroplophana'],
  'chrysochroa:1796536695872': ['Flashfoil', 'Chrysochroa'],
  'dasymutilla:1795451268533': ['Feltsting', 'Dasymutilla'],
  'deroplatys:1795799957915': ['Drop Leaf', 'Deroplatys'],
  'deroplatys:1796492222991': ['Leafbluff', 'Deroplatys II'],
  'dytiscus:1795552273445': ['Bubbleback', 'Dytiscus'],
  'empusa:1795025584523': ['Spirehead', 'Empusa'],
  'empusa:1795117297275': ['Night Cone', 'Empusa II'],
  'graphocephala:1796067139405': ['Fizzstripe', 'Graphocephala'],
  'graphocephala:1796524107515': ['Taffyhop', 'Graphocephala II'],
  'halobates:1795202956391': ['Saltstride', 'Halobates'],
  'halobates:1796190233739': ['Saltstride 2', 'Halobates II'],
  'halobates:1796514282622': ['Saltstride 3', 'Halobates III'],
  'halobates:1796674895574': ['Stormstep', 'Halobates IV'],
  'halobates:1796835039201': ['Seasprint', 'Halobates V'],
  'lamprima:1793834063911': ['Giltjaw', 'Lamprima'],
  'lamprima:1795043770868': ['Goldgrip', 'Lamprima II'],
  'macrodontia:1795555095368': ['Sawjaw 2', 'Macrodontia'],
  'macrodontia:1795755890624': ['Sawjaw', 'Macrodontia II'],
  'macrodontia:1796170863212': ['Sawjaw 3', 'Macrodontia IV'],
  'macrodontia:1796329542586': ['Toothbeam', 'Macrodontia V'],
  'macrodontia:1796609908488': ['Antlerjaw', 'Macrodontia VI'],
  'manticora:1795713542979': ['Doomrunner', 'Manticora'],
  'manticora:1796144318008': ['Blackjaw', 'Manticora II'],
  'mantispa:1795124075598': ['Glassgrip', 'Mantispa'],
  'melanophila:1795117606595': ['Sootseeker', 'Melanophila'],
  'melanophila:1796190864872': ['Heatknob', 'Melanophila II'],
  'melanophila:1796243654906': ['Ash Scout', 'Melanophila III'],
  'myrmeleon:1796188980915': ['Gritgrin', 'Myrmeleon'],
  'nemoptera:1794865301747': ['Stillspoon', 'Nemoptera'],
  'nemoptera:1795296692705': ['Spoonwind 2', 'Nemoptera III'],
  'nemoptera:1795489001302': ['Spoonwind', 'Nemoptera II'],
  'nemoptera:1795878093054': ['Scootspoon', 'Nemoptera IV'],
  'nemoptera:1796411827894': ['Spoonwind 3', 'Nemoptera V'],
  'notonecta:1795932376647': ['Bellyup', 'Notonecta'],
  'odontomachus:1796683088842': ['Snaplatch', 'Odontomachus'],
  'pachyrhynchus:1793849565809': ['Dotlock', 'Pachyrhynchus'],
  'peruphasma:1796103961023': ['Redwink 2', 'Peruphasma'],
  'peruphasma:1796609548361': ['Blacktwig', 'Peruphasma II'],
  'peruphasma:1796769768461': ['Sootstick', 'Peruphasma III'],
  'peruphasma:1796929570184': ['Redwink', 'Peruphasma IV'],
  'phanaeus:1795811246965': ['Dunglow', 'Phanaeus II'],
  'phanaeus:1795932635453': ['Crown Roller', 'Phanaeus III'],
  'phanaeus:1796243568615': ['Tumblegem', 'Phanaeus'],
  'pheropsophus:1795490192497': ['Jetsplash', 'Pheropsophus'],
  'pheropsophus:1796081807620': ['Jetsplash 4', 'Pheropsophus II'],
  'pheropsophus:1796190373521': ['Jetsplash 2', 'Pheropsophus III'],
  'pheropsophus:1796443528409': ['Jetsplash 3', 'Pheropsophus IV'],
  'pheropsophus:1796693403256': ['Sputterpot', 'Pheropsophus V'],
  'pheropsophus:1796928654988': ['Toad Pop', 'Pheropsophus VI'],
  'phloeodes:1795742185227': ['Rivetback 6', 'Phloeodes'],
  'phloeodes:1795742472446': ['Tirestop', 'Phloeodes II'],
  'phloeodes:1795792917281': ['Rivetback 5', 'Phloeodes III'],
  'phloeodes:1796248807245': ['Rivetback 2', 'Phloeodes IV'],
  'phloeodes:1796331800301': ['Rivetback 4', 'Phloeodes V'],
  'phloeodes:1796360475374': ['Rivetback 3', 'Phloeodes VI'],
  'phloeodes:1796673466030': ['Hardhat', 'Phloeodes VII'],
  'phloeodes:1796683441431': ['Rivetback', 'Phloeodes VIII'],
  'photuris:1795551578650': ['Flashfib', 'Photuris'],
  'photuris:1795799810610': ['Lurelamp', 'Photuris II'],
  'photuris:1796915520445': ['Blinkbait', 'Photuris III'],
  'phrictus:1793843314942': ['Fiveprong', 'Phrictus'],
  'phrictus:1796356935768': ['Bonkcrest', 'Phrictus II'],
  'phrixothrix:1793412813205': ['Red Cab', 'Phrixothrix'],
  'phrixothrix:1796610126138': ['Glowrail', 'Phrixothrix III'],
  'platymeris:1795878422669': ['Spotspit', 'Platymeris'],
  'platymeris:1795885393181': ['Inkdart', 'Platymeris II'],
  'polyphylla:1794980806451': ['Pineplume', 'Polyphylla'],
  'pseudocreobotra:1795720426089': ['Petalsnap', 'Pseudocreobotra'],
  'pyrops:1793815414488': ['Wicknose', 'Pyrops'],
  'pyrops:1794339219244': ['Sapstick', 'Pyrops II'],
  'pyrops:1795748576722': ['Candle Snoot', 'Pyrops III'],
  'pyrrhocoris:1795906376723': ['Redbutton', 'Pyrrhocoris'],
  'sphaerocoris:1793819523061': ['Ringpaint', 'Sphaerocoris'],
  'trachelophorus:1796915768059': ['Highbonk', 'Trachelophorus'],
  'umbonia:1795577100062': ['Stemguard', 'Umbonia'],
};

/** True when `name` is one of #385's curated nicknames for this species ("Goldgrip", or a numbered "Spoonwind 3"). */
export function isCuratedNickname(bug, name, nicknames) {
  const choices = nicknames?.[bug?.id];
  if (!choices || typeof name !== 'string') return false;
  const lower = name.trim().toLowerCase();
  if (choices.some((choice) => choice.toLowerCase() === lower)) return true;
  const m = lower.match(/^(.+) ([2-9]\d*)$/);
  return !!m && m[1] === choices[0].toLowerCase();
}
