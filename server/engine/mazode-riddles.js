// The Heeshee Mazode's riddles. SERVER ONLY: nothing under client/ may import this file (the answers are in it).
// Multiple choice, four options, the right one listed first here; server/mazodeChase.js shuffles them per ask.
// Three tiers: one easier, one a tad harder, one medium-hard per catch. All three are now genuinely harder
// than the old chestnut pool; keep options short: they are buttons on a phone.
// `answers` is the displayed option plus fair synonyms, used by matchAnswer (case, articles, simple plurals).
const NAMES = { e: 'easy', t: 'tad', m: 'medium' };
const uniq = (xs) => [...new Set(xs.filter((s) => String(s || '').trim()))];
const R = (k, list) => list.map((row, i) => {
  const extras = Array.isArray(row[row.length - 1]) ? row[row.length - 1] : [];
  const fields = Array.isArray(row[row.length - 1]) ? row.slice(0, -1) : row;
  const [q, ...options] = fields;
  return { id: `${k}${String(i + 1).padStart(2, '0')}`, tier: NAMES[k], q, options, answers: uniq([options[0], ...extras]) };
});

/** Lowercase, strip punctuation, drop a leading a/an/the, and fold simple English plurals. */
export function normalizeAnswer(s) {
  let t = String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(a|an|the)\s+/, '');
  return t.split(' ').filter(Boolean).map(singular).join(' ');
}
function singular(w) {
  if (w.length <= 3) return w;
  if (/(?:s|x|z|ch|sh)es$/.test(w)) return w.replace(/es$/, '');
  if (/ies$/.test(w) && w.length > 4) return w.replace(/ies$/, 'y');
  if (/s$/.test(w) && !/ss$/.test(w)) return w.replace(/s$/, '');
  return w;
}

/** True when `text` is the riddle's right option or a listed synonym, after normalizeAnswer. */
export function matchAnswer(text, riddle) {
  const got = normalizeAnswer(text);
  if (!got) return false;
  const accepted = (riddle && riddle.answers) || (riddle && riddle.options && riddle.options.slice(0, 1)) || [];
  return accepted.some((a) => normalizeAnswer(a) === got);
}

export const RIDDLES = {
  easy: R('e', [
    ["I am always coming, but I never arrive. What am I?", "Tomorrow", "A train", "The mail", "Payday", ["tomorrows"]],
    ["I follow you in the light, stretch at sunset, and die in the dark. What am I?", "A shadow", "A dog", "Smoke", "A ghost", ["shadows"]],
    ["The doctor is the cook's son, but the cook is not his father. Who is the cook?", "His mother", "His uncle", "His brother", "A stranger", ["mother", "mom", "mum", "mama", "the mother", "his mom"]],
    ["I am odd. Remove a letter and I become even. What number am I?", "Seven", "Nine", "Three", "Five", ["7"]],
    ["Throw a ball hard; it comes back, hitting nothing, caught by no one. How?", "Throw it up", "With a bat", "On a string", "A boomerang", ["throw it upward", "toss it up", "straight up", "up", "throw it upwards"]],
    ["I have two sides, I settle bets, and I never have arms. What am I?", "A coin", "A die", "A judge", "A scale", ["coins", "a quarter", "a penny", "a nickel", "a dime"]],
    ["I have a spine and many leaves, but I never grew in a garden. What am I?", "A book", "A fern", "A table", "A ribcage", ["books", "a novel", "a volume", "a tome", "a paperback"]],
    ["My teeth line up, I eat wood, and I leave a little pile of dust. What am I?", "A saw", "A beaver", "A termite", "A shark", ["saws", "a handsaw", "a hacksaw", "a sawblade", "saw blade"]],
    ["You take me from a mine, put me in a wooden case, and I mark your work. What am I?", "Pencil lead", "Gold", "A diamond", "A nail", ["graphite", "a pencil", "pencils", "lead", "pencil"]],
    ["I have a bank and I run all day, but I am not in finance. What am I?", "A river", "A banker", "A clock", "A horse", ["rivers", "a stream", "a creek", "a brook"]],
    ["I am a word of three letters. Add two and I have fewer. What word?", "Few", "Less", "Short", "Small"],
    ["What can you drop without ever picking it up?", "A hint", "A vase", "A ball", "A pickaxe", ["hints", "a clue", "clues", "a suggestion", "suggestion"]],
    ["A bowl has six apples. You take four. How many do you have?", "Four", "Two", "Six", "Ten", ["4", "four apples"]],
    ["I wear rings, I am not married, and they tell my age. What am I?", "A tree", "A boxer", "A planet", "A binder", ["trees", "an oak", "a stump", "an oak tree"]],
    ["I have a head and a foot, but no body, and I stay in a bedroom. What am I?", "A bed", "A river", "A ghost", "A worm", ["beds", "a bedframe", "a bed frame"]],
    ["What kind of tree can you carry in your hand?", "A palm", "An oak", "A pine", "A maple", ["palm tree", "palms", "a palm tree"]],
    ["I have a deck and a bridge, but I do not cross a river. What am I?", "A ship", "A violin", "A road", "A card", ["a boat", "a vessel", "ships", "boats"]],
    ["People buy me to eat, but nobody ever eats me. What am I?", "A plate", "A menu", "A napkin", "A cookbook", ["plates", "a dish", "dishes", "a bowl", "bowls"]],
    ["I have many days, I hang on a wall, and I live none of them. What am I?", "A calendar", "A clock", "A diary", "A picture", ["calendars", "a datebook"]],
    ["I have an eye, I have no face, and I can tear a roof off. What am I?", "A hurricane", "A needle", "A potato", "A hook", ["a cyclone", "a typhoon", "hurricanes", "cyclone", "typhoon"]],
    ["You see me in the water, but I never get wet. What am I?", "A reflection", "A fish", "A boat", "A dock", ["reflections", "an image", "your reflection"]],
    ["I can be grown or bought, painted or left bare, long or short. What am I?", "Fingernails", "Hair", "Grass", "A fence", ["a nail", "nails", "a fingernail", "fingernail", "toenails", "a toenail"]],
    ["I have a cap and a stem, I appear after rain, but I am not a flower. What am I?", "A mushroom", "A tulip", "An umbrella", "A nail", ["mushrooms", "a toadstool", "toadstools", "a fungus"]],
    ["What building has the most stories?", "A library", "A tower", "A hotel", "A barn", ["libraries", "a bookshop", "a bookstore", "the library"]],
    ["I start with P, end with E, and have thousands of letters. What am I?", "A post office", "An envelope", "A page", "A puzzle", ["post office", "the post office", "postoffice"]],
    ["I have a face and no body, and I live in a deck. What am I?", "A card", "A clock", "A coin", "A portrait", ["cards", "a face card", "a playing card", "playing cards"]],
    ["I fall in winter, I bury roads, and I melt in the sun. What am I?", "Snow", "Ash", "Leaves", "Sand", ["snowflakes", "a snowfall", "snows"]],
    ["I wear a hard coat, I explode when I get hot, and I am a snack. What am I?", "Popcorn", "An egg", "A chestnut", "A bomb", ["a popcorn kernel", "kernels", "popped corn", "a kernel"]],
    ["I have no wings, but I can fly. I have no eyes, but I can cry. What am I?", "A cloud", "A plane", "A bird", "An onion", ["clouds", "a raincloud", "a rain cloud"]],
    ["What comes down but never goes up?", "Rain", "A balloon", "A miner", "A price", ["rainfall", "the rain", "raindrops", "a raindrop"]],
  ]),
  tad: R('t', [
    ["Which English word has three double letters in a row?", "Bookkeeper", "Balloon", "Sweetness", "Committee", ["book-keeper", "book keeper", "bookkeepers"]],
    ["How do you take one from nine and leave ten?", "Roman IX to X", "Subtract", "Cross one out", "Add a one", ["ix to x", "roman numerals", "from ix", "ix minus i"]],
    ["Two coins add to thirty cents; one is not a nickel. What are they?", "Quarter+nickel", "Two dimes", "Six nickels", "A half-dollar", ["a quarter and a nickel", "quarter and nickel", "25 and 5", "quarter + nickel"]],
    ["Brothers I have none, but this man's father is my father's son. Who is pictured?", "His son", "His father", "Himself", "His uncle", ["my son", "the son", "his child", "his boy", "a son"]],
    ["A boat is full of people, but there is not a single person on board. How?", "All are married", "It's empty", "They're dolls", "They're ghosts", ["everyone is married", "they're all married", "all married", "no one is single", "nobody is single"]],
    ["Which letter of the alphabet has the most water?", "C", "I", "T", "R", ["sea", "the letter c", "the sea"]],
    ["Before anyone found it, what was the world's highest mountain?", "Everest", "K2", "Kilimanjaro", "Denali", ["mount everest", "mt everest", "mt. everest"]],
    ["A boat's ladder has 3 rungs under water. The tide rises 3 feet. Then how many?", "Still three", "Six", "Nine", "None", ["3", "three", "still 3", "the same", "three rungs", "same three"]],
    ["How far can a dog run into the woods?", "Halfway", "To the end", "A mile", "Until dark", ["half way", "half-way", "to the middle", "the middle", "half way in"]],
    ["If you throw a blue stone into the Red Sea, what does it become?", "Wet", "Purple", "Red", "Salt", ["it gets wet", "a wet stone", "wet stone", "damp", "soaked"]],
    ["An electric train runs west in an east wind. Which way does the smoke go?", "There is none", "West", "East", "Straight up", ["no smoke", "it has no smoke", "nowhere", "it doesn't", "none", "no way"]],
    ["A farmer has 17 sheep. All but nine die. How many are left?", "Nine", "Eight", "Seventeen", "Zero", ["9", "9 sheep"]],
    ["What walks on its head all day?", "A shoe nail", "An ant", "A tightrope", "A bat", ["a nail", "a horseshoe nail", "nails", "a tack", "a hobnail"]],
    ["I live alone in a house with no doors. To leave, I must break the wall. What am I?", "A chick", "A prisoner", "A worm", "A miner", ["a chicken", "a hatchling", "a bird", "an unhatched chick", "a baby bird"]],
    ["I am full of answers, but I never answer you. What am I?", "A dictionary", "A teacher", "A phone", "A riddle", ["dictionaries", "a lexicon", "the dictionary"]],
    ["A plane crashes on a border. Where do they bury the survivors?", "You don't", "In both", "In neither", "At sea", ["you don't bury them", "they aren't buried", "nowhere", "you don't bury survivors", "you do not"]],
    ["Five machines take five minutes to make five widgets. 100 machines, 100 widgets: how long?", "Five minutes", "100 minutes", "20 minutes", "1 minute", ["5 minutes", "5 min", "five min", "5", "five"]],
    ["What is in the middle of both nowhere and there?", "Here", "The letter H", "A road", "Nothing"],
    ["He was born in 1995 and died in 1995, yet he lived 70 years. How?", "Room 1995", "He time-traveled", "It's a typo", "He was a ghost", ["hospital room", "house number", "room number", "a room number"]],
    ["What invention lets you look through a wall?", "A window", "A camera", "An x-ray", "A hole", ["windows", "a pane"]],
    ["I go up and down, yet I stay in one place, and I have steps. What am I?", "Stairs", "An elevator", "A yo-yo", "A river", ["a staircase", "a stair", "steps", "a stairway", "the stairs"]],
    ["What kind of coat is always wet when you put it on?", "A coat of paint", "A raincoat", "A fur coat", "A trench coat", ["paint", "paint coat", "wet paint"]],
    ["I have a mouth, I never speak, and I swallow trains. What am I?", "A tunnel", "A dragon", "A station", "A cave", ["tunnels", "a railway tunnel", "a subway", "a tube"]],
    ["She shoots him, holds him under water, hangs him, then they dine. How?", "Photography", "Murder", "A play", "A dream", ["she's a photographer", "a photograph", "camera", "she photographed him", "a photo"]],
    ["I have a heel and a toe, I shrink in the wash, and I come in pairs.", "Socks", "Gloves", "Shoes", "Fish", ["a sock", "a pair of socks", "sox"]],
    ["What has a heart that doesn't beat?", "An artichoke", "A statue", "A stone", "A clock", ["artichoke", "artichokes"]],
    ["In a race, you pass the person in second place. What place are you in?", "Second", "First", "Third", "Last", ["2nd", "2", "second place"]],
    ["I have a handle, a rose, and I rain on flowers. What am I?", "A watering can", "A teapot", "A vase", "A hose", ["a watering pot", "watering can"]],
    ["What belongs to you but is used more by other people?", "Your name", "Your shirt", "Your house", "Your voice", ["my name", "a name", "name", "one's name"]],
    ["A butcher is six feet tall and wears a size ten shoe. What does he weigh?", "Meat", "200 pounds", "Flour", "His hat", ["meats", "he weighs meat"]],
  ]),
  medium: R('m', [
    ["A man asks for water; the bartender points a gun; the man says thanks and leaves. Why?", "Hiccups", "A robbery", "A joke", "He's a cop", ["he had hiccups", "the hiccups", "hiccoughs", "scare the hiccups", "hiccup"]],
    ["A is B's brother. B is C's brother. C is not A's brother. How can that be?", "C is a sister", "C is a cousin", "C is adopted", "It's a lie", ["c is female", "c is a girl", "c is his sister", "c is a woman", "c is a she"]],
    ["How can a man go eight days without sleep?", "He sleeps at night", "Coffee", "He died", "He can't", ["sleeps each night", "he slept at night", "he sleeps nights"]],
    ["Count the letters in one, two, three, and so on. What follows 3, 3, 5, 4, 4, 3, 5, 5, 4?", "3", "5", "4", "2", ["three", "3 letters"]],
    ["Two ducks in front of a duck, two behind a duck, one in the middle. How many ducks?", "Three", "Five", "Six", "Four", ["3", "3 ducks"]],
    ["A clock strikes six in five seconds. How long to strike twelve?", "Eleven seconds", "Ten seconds", "Twelve sec", "Six seconds", ["11 seconds", "11s", "11", "eleven"]],
    ["Divide 30 by half and add ten. What do you get?", "Seventy", "Twenty-five", "Forty", "Twenty", ["70"]],
    ["All but two rotten, all but two fresh, all but two half-rotten. How many apples?", "Six", "Two", "Four", "Eight", ["6", "6 apples"]],
    ["A dark room, a candle, a stove, a lamp, one match. What do you light first?", "The match", "The candle", "The lamp", "The stove", ["match", "a match", "the matchstick", "matchstick"]],
    ["He leaves home, takes three lefts, and is back. Two masked men wait. Who are they?", "Catcher, umpire", "Robbers", "Umpires", "His sons", ["the catcher and the umpire", "catcher and umpire", "umpire and catcher", "a catcher and umpire"]],
    ["Which year reads the same right-side up and upside down?", "1961", "1968", "1971", "1981", ["nineteen sixty-one"]],
    ["A six-letter word: take one letter away and twelve remain. What is it?", "Dozens", "Twelve", "Months", "Inches", ["dozen", "a dozen"]],
    ["They are born at the same time, to the same parents, but are not twins. How?", "They're triplets", "Adopted", "A lie", "Time zones", ["they are triplets", "triplets", "they're two of triplets", "they are two of triplets"]],
    ["I have a head, feet, and a tail like a cat, but I am not a cat. What am I?", "A kitten", "A fox", "A lion", "A stuffed cat", ["a kitty", "a baby cat", "kittens", "a kit"]],
    ["First two letters a man, first three a woman, first four a great man, all a great woman?", "Heroine", "Herself", "Heart", "Henry", ["a heroine"]],
    ["Write eleven thousand eleven hundred eleven. What number is that?", "12,111", "11,111", "11,1111", "1,111,111", ["12111", "twelve thousand one hundred eleven"]],
    ["What is at the end of a rainbow?", "The letter W", "A pot of gold", "Rain", "Ireland", ["w", "a w", "letter w"]],
    ["You are a bus driver. After four stops, what color are the driver's eyes?", "Yours", "Brown", "Blue", "Unknown", ["my eyes", "your eyes", "the same as yours", "whatever yours are", "your own"]],
    ["How many times can you subtract five from twenty-five?", "Once", "Five", "Twenty-five", "Zero", ["1", "one time", "only once", "one"]],
    ["He rides the lift down, but up only to floor seven, unless it rains. Why?", "Can't reach 10", "It's broken", "For exercise", "He's afraid", ["he's too short", "he can't reach the button", "too short to reach 10", "a short person", "he's a dwarf", "can't reach the button", "too short"]],
    ["Start with 8 letters; remove one at a time, and a word remains down to 1. What word?", "Starting", "Stronger", "Stringed", "Stampers", ["start"]],
    ["A father dies in a crash. The surgeon says, 'I can't operate, that's my son.' How?", "She's the mother", "Adopted", "A stepfather", "Time travel", ["the mother", "surgeon is his mother", "the surgeon is the mother", "it's his mother", "mom is the surgeon"]],
    ["What do you get if you multiply every number on a phone keypad?", "Zero", "A huge number", "45", "362880", ["0", "nothing", "nought"]],
    ["How can you make the word six into an odd number?", "Remove the S", "Add 1", "Divide by 2", "Write 5", ["take away s", "drop the s", "take the s", "six to ix", "s off", "remove s"]],
    ["What letter comes next: O, T, T, F, F, S, S, E, N, ?", "T", "O", "P", "W", ["the letter t", "ten"]],
    ["I am the only number whose letters equal my value. What number am I?", "Four", "Five", "Three", "Seven", ["4"]],
    ["A snail climbs a 10-foot well, 3 feet by day, 2 down by night. How many days out?", "Eight", "Ten", "Thirty", "Seven", ["8", "8 days", "eight days"]],
    ["A mile-long train at a mile a minute enters a mile-long tunnel. How long is it inside?", "Two minutes", "One minute", "Half a minute", "Three minutes", ["2 minutes", "2 min", "two min"]],
    ["I have branches and a vault, but no leaves and no door to a crypt. What am I?", "A bank", "A church", "A tree", "A castle", ["banks", "a bank building"]],
    ["He walks in the rain, no hat, no umbrella, and not a hair gets wet. How?", "He is bald", "He is indoors", "He is swimming", "A wig", ["he's bald", "bald", "no hair", "he has no hair", "he is baldheaded"]],
  ]),
};

export const TIERS = ['easy', 'tad', 'medium'];
export const RIDDLE_BY_ID = Object.fromEntries(TIERS.flatMap((t) => RIDDLES[t].map((r) => [r.id, r])));
