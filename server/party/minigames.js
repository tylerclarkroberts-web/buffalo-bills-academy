// Hoedown mini games: the catalogue the server and the browser share. Every game is a score attack: each player plays
// their own run on the same seeded course, higher is better, and nobody sees a score until everyone has played (or the
// clock ran out). The browser has the games themselves (client/src/party/games/); the server keeps only what it needs
// to pick one, sanity-check a score, and play for a CPU.
//
// max: the most a perfect run can score (anything above is refused). minMs: the shortest a real run can take, from the
// moment the browser asked to start. cpu: [mean, spread] of a CPU's score, roughly a decent friend.
// ffa: always every player for themselves (no teams). noBets: side bets off (the outcome is written in advance).
// boss: everyone against one (Keetch Ball; see keetchOdds in rules.js). roles: different instructions per side.
// live: half the games are played by everyone at the same moment (a lobby that waits up to 48 hours, then starts the
// instant the whole table is there; see LIVE in server/party/index.js). The rest are play-anytime score attacks.

export const MINIGAMES = [
  { id: 'quickdraw', live: true, name: 'Quick Draw', tag: 'High noon. Wait for it.', how: ['Calhoun drops the hankie.', 'Tap the moment you see DRAW.', 'Tap early and you shoot your own boot.'], controls: 'Tap', secs: 25, minMs: 9000, max: 3000, cpu: [1500, 300], stars: 'avatar' },
  { id: 'lasso', name: 'Bug Wrangler', tag: 'Rope the runaways.', how: ['Bugs bolt across the corral.', 'Tap to throw when one is inside the loop.', 'Gold rims score double.'], controls: 'Tap', secs: 30, minMs: 25000, max: 20000, cpu: [1500, 450], stars: 'bugs' },
  { id: 'derby', live: true, name: 'Roach Derby', tag: 'Your bug. Twelve seconds. Go.', how: ['Tap left, right, left, right.', 'Keep the rhythm for a slipstream boost.', 'Same foot twice and your bug trips.'], controls: 'Tap L / R', secs: 12, minMs: 11000, max: 3000, cpu: [1100, 220], stars: 'bug' },
  { id: 'minecart', name: 'Acid Express', tag: 'Three tracks. One cart. No brakes.', how: ['Tap left or right to switch track.', 'Grab nuggets. Dodge rocks and acid.', 'It speeds up. It does not stop.'], controls: 'Tap sides', secs: 30, minMs: 25000, max: 2500, cpu: [450, 150], stars: 'avatar' },
  { id: 'smoke', name: 'Smoke Signals', tag: 'Calhoun says. You repeat.', how: ['Watch the fires puff.', 'Tap them back in the same order.', 'One wrong fire and you are done.'], controls: 'Tap', secs: 60, minMs: 3000, max: 3000, cpu: [800, 250], stars: 'avatar' },
  { id: 'whack', live: true, name: 'Whack-a-Mazode', tag: 'The mine has holes. Things live in them.', how: ['Bonk every Mazode that pops up.', 'Gold Heeshee: big points.', 'Leave the faun alone.'], controls: 'Tap', secs: 30, minMs: 25000, max: 15000, cpu: [3000, 700], stars: 'avatar' },
  { id: 'jar', name: 'Jar Season', tag: 'It is raining bugs.', how: ['Drag the jar under falling bugs.', 'Your own bug is worth triple.', 'Purple acid cracks the jar.'], controls: 'Drag', secs: 30, minMs: 25000, max: 3000, cpu: [600, 180], stars: 'bug' },
  { id: 'tumble', name: 'Cactus Hop', tag: 'Run. Jump. Regret.', how: ['Tap to hop. Hold to hop higher.', 'Clear the cacti, snakes and skulls.', 'One bump and the run is over.'], controls: 'Tap / hold', secs: 45, minMs: 2500, max: 3000, cpu: [900, 300], stars: 'avatar' },
  { id: 'bottles', live: true, name: 'Bottle Shoot', tag: 'Six shots. Mind the hat.', how: ['Tap bottles to shoot them.', 'Hit in a row for a combo.', "Never shoot the Foreman's hat."], controls: 'Tap', secs: 25, minMs: 20000, max: 30000, cpu: [3500, 1000], stars: 'avatar' },
  { id: 'chili', live: true, name: 'Chili Cook-off', tag: 'Eat fast. Not that fast.', how: ['Tap to eat a spoonful.', 'Heat builds. Let it cool or you blow.', 'Blowing up costs you three seconds.'], controls: 'Tap', secs: 20, minMs: 18000, max: 400, cpu: [62, 12], stars: 'avatar' },
  // The five Tyler asked for by name. spank, vespa: live. cowmilk, holly, keetch: play anytime.
  { id: 'cowmilk', name: 'Wild Cow Milking', tag: 'Mug the cow. Fill the bottle. Run it back.', how: ['Tap when the cow runs into your rope.', 'Squeeze left, right, left while she stands still.', 'She bucks when the needle goes red: hang on.'], controls: 'Tap L / R', secs: 30, minMs: 25000, max: 15000, cpu: [2600, 700], stars: 'avatar' },
  { id: 'spank', live: true, name: 'Birthday Spankings', tag: 'Somebody has a birthday. Somebody has a paddle.', how: ['One of you is the birthday kid. Everyone else has a paddle.', 'Kid: drag to run, grab cake to sprint, last till the candles burn down.', 'Paddles: chase, tap to swat. Most swats wins if the kid gets caught.'],
    roles: { kid: { how: ['It is your birthday. They have paddles.', 'Drag to run. Grab cake for a sprint.', 'Outlast the candles and you escape and win.'], controls: 'Drag' }, chaser: { how: ['Drag to chase the birthday kid.', 'Tap to swat when you are close.', 'Most swats wins. If the kid escapes, the kid wins.'], controls: 'Drag / tap' } },
    controls: 'Drag / tap', secs: 25, minMs: 20000, max: 10000, cpu: [1400, 450], stars: 'avatar', ffa: true },
  { id: 'holly', name: 'Shoot Your Shot', tag: "Holly's at the barn dance. Everybody has a chance. Supposedly.", how: ['Holly glances over. Pick your best line.', 'Tap on the beat to dance.', 'Fill her heart meter and win her attention.'], controls: 'Tap', secs: 25, minMs: 20000, max: 6000, cpu: [900, 250], stars: 'avatar', ffa: true, noBets: true },
  { id: 'vespa', live: true, name: 'Vespa Touge', tag: "Pink Vespa. A buddy in the sidecar. Draper's Akagi farms.", how: ['Hold the left or right side to steer.', 'Hold into a hairpin to drift: drifts score big.', 'Hay bales and cows cost you speed.'], controls: 'Hold L / R', secs: 40, minMs: 35000, max: 8000, cpu: [2400, 600], stars: 'avatar' },
  { id: 'keetch', name: 'Keetch Ball', tag: 'Everybody vs Connor. Connor is enormous.', how: ['Tap a ball to boot it at Connor.', 'He charges: swipe up or down to dodge.', 'The posse wins or loses together.'],
    roles: { posse: { how: ['Tap a ball to boot it at Connor.', 'He charges: swipe up or down to dodge.', 'The posse wins or loses together.'], controls: 'Tap / swipe' }, connor: { how: ['You are Connor. You are enormous.', 'Tap the posse to bulldoze them.', 'Shrug off the balls. Win it alone.'], controls: 'Tap' } },
    controls: 'Tap / swipe', secs: 25, minMs: 20000, max: 15000, cpu: [2400, 700], stars: 'avatar', boss: true },
];
export const MG = Object.fromEntries(MINIGAMES.map((g) => [g.id, g]));

/** A score the server will accept: a whole number from 0 to the game's max. */
export function cleanScore(id, score) {
  const g = MG[id]; const n = Math.floor(Number(score));
  if (!g || !Number.isFinite(n) || n < 0) return null;
  return Math.min(n, g.max) === n ? n : null;
}

// How to play, in full: what scores, how you win, and the house rules. Shown on every game's card (practice and
// board) and on the "How THE GFR Party works" page. `win` is the default free-for-all; team rounds (2v2, 1v3) rank
// by team average instead, and the specials (spank, holly, keetch) say how theirs work.
export const PLAY = {
  quickdraw: { score: 'Five draws. Each one scores 600 minus your reaction in milliseconds (a 200 ms draw = 400). Tap before DRAW and that draw scores 0.', win: 'Highest total wins.' },
  lasso: { score: '100 a bug roped, 200 for gold-rimmed bugs and your own. Every catch in a row adds 25 more.', win: 'Most points when the 30 seconds run out wins.' },
  derby: { score: 'Your score is how far your bug runs in 12 seconds. Alternate L and R; a steady rhythm builds a slipstream boost, the same foot twice trips you.', win: 'Furthest bug wins.' },
  minecart: { score: '10 a nugget, 50 a gem. A rock or acid costs 30 and your streak.', win: 'Most points before the line ends (30 seconds) wins.' },
  smoke: { score: '10 a fire repeated right, plus a bonus every round you clear. Rounds get longer.', win: 'One wrong fire ends your run. Highest score wins.' },
  whack: { score: '100 a Mazode, 300 for the gold Heeshee, +10 per hit in a row (up to +100). Bonking the faun costs 200.', win: 'Most points in 30 seconds wins.' },
  jar: { score: '10 a bug caught, 30 for your own bug, +50 every 10 in a row. Purple acid costs 30 and cracks the jar.', win: 'Most points in 30 seconds wins.' },
  tumble: { score: 'Distance: one point every 10 paces you survive.', win: 'One bump ends it. Furthest run wins.' },
  bottles: { score: 'Each bottle has a value; every 3 hits in a row raises your multiplier (up to x5). Shooting the Foreman\'s hat costs 300.', win: 'Most points in 25 seconds wins.' },
  chili: { score: 'One point a spoonful. Overheat and you blow: three seconds lost.', win: 'Most spoonfuls in 20 seconds wins.' },
  cowmilk: { score: '400 for roping the cow, then milk by squeezing L-R-L in rhythm (quick squeezes add more). A buck spills milk.', win: 'Most milk (points) in the time wins.' },
  spank: { score: 'Birthday kid: points for every second you last, plus cake. Paddles: points for every swat landed.', win: 'The kid escapes and wins if their score beats the best paddle; then the paddles rank by swats. Caught: best paddle wins and the kid comes last.', note: 'One player is the birthday kid each time it comes up: whoever has had the fewest birthdays so far, so it goes round the table.' },
  holly: { score: 'Pick lines and dance on the beat to fill Holly\'s heart meter.', win: 'Holly walks off on everybody. Unless Breiden is at the table: he gets his guitar, sings "Dear Holly", and wins (first prize). Your score never changes the ending.', note: 'Side bets are off for this one: the ending is written in advance.' },
  vespa: { score: 'Distance on the mountain road plus every drift you bank. Hay bales and cows cost speed.', win: 'Most points at the end of the run wins.' },
  keetch: { score: 'Boot balls into Connor for points; getting bulldozed costs 60.', win: 'Everybody vs Connor. The posse has about a 60% chance to win as a team (each side\'s scores nudge it, 45% to 75%). One roll decides it: every posse player gets the team prize, or Connor does.', note: 'If Connor is at the table he plays Connor (tap the posse to bulldoze them); otherwise he is a CPU boss.' },
};

/** The prize for a mini game: free-for-all 10 / 5 / 2 nuggets for 1st / 2nd / 3rd, a winning team 10 each, a team tie 3. */
export const PRIZE_LINE = 'Prize on the board: 10 / 5 / 2 nuggets for 1st / 2nd / 3rd (a winning team: 10 each).';
