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
  { id: 'cowmilk', name: 'Wild Cow Milking', tag: 'Grab her. Hold on. Milk her. She fights back.', how: ['GRAB: she bucks and zigzags. Press and hold the moment she is in reach.', 'HOLD: keep your grip and brace against each shake until she settles.', 'MILK: squeeze L, R, L, R on the beat. Dodge the kicks. Strain breaks her free.'], controls: 'Hold / tap L R', secs: 40, minMs: 30000, max: 9000, cpu: [1300, 800], stars: 'avatar' },
  { id: 'spank', live: true, name: 'Birthday Spankings', tag: 'Somebody has a birthday. Somebody has a paddle.', how: ['One of you is the birthday kid. Everyone else has a paddle.', 'Kid: drag to run, grab cake to sprint, last till the candles burn down.', 'Paddles: chase, tap to swat. Most swats wins if the kid gets caught.'],
    roles: { kid: { how: ['It is your birthday. They have paddles.', 'Drag to run. Grab cake for a sprint.', 'Outlast the candles and you escape and win.'], controls: 'Drag' }, chaser: { how: ['Drag to chase the birthday kid.', 'Tap to swat when you are close.', 'Most swats wins. If the kid escapes, the kid wins.'], controls: 'Drag / tap' } },
    controls: 'Drag / tap', secs: 25, minMs: 20000, max: 10000, cpu: [1400, 450], stars: 'avatar', ffa: true },
  { id: 'holly', name: 'Shoot Your Shot', tag: "Holly's at the barn dance. Everybody has a chance. Supposedly.", how: ['Holly glances over. Pick your best line.', 'Tap on the beat to dance.', 'Fill her heart meter and win her attention.'], controls: 'Tap', secs: 25, minMs: 20000, max: 6000, cpu: [900, 250], stars: 'avatar', ffa: true, noBets: true },
  { id: 'vespa', live: true, name: 'Vespa Touge', tag: 'Two to a pink Vespa. Driver steers. Sidecar leans.', how: ['2v2: each Vespa carries a driver and a sidecar passenger.', 'Driver: hold the left or right half to steer; hold into a hairpin to drift.', 'Sidecar: lean the way of every turn, on time. Late or wrong and you spin out.'], controls: 'Hold L / R', secs: 40, minMs: 35000, max: 8000, cpu: [2400, 600], stars: 'avatar', teams2: true,
    roles: { driver: { how: ['You are the driver. Hold the left or right half to steer.', 'Hold into a hairpin at speed to drift; hold both sides to brake.', 'Your sidecar must lean each turn. Their misses slow you both.'], controls: 'Hold L / R' }, sidecar: { how: ['You are the sidecar. Your driver does the steering.', 'Lean the way of each turn: hold that side as the corner arrives.', 'Late or wrong lean = spin-out and lost time. Clean leans score big.'], controls: 'Hold L / R' } } },
  { id: 'keetch', name: 'Keetch Ball', tag: 'Connor has the only ball. Take him down.', how: ['Connor holds the only ball and runs people over with it.', 'Dodge his charge: tap a lane or swipe up or down.', 'Then swarm him: tap to punch, flick right to tackle, dogpile when he is winded.'],
    roles: { posse: { how: ['Connor holds the only ball and runs people over with it.', 'Dodge his charge: tap a lane or swipe up or down.', 'Swarm him: tap to punch, flick right to tackle, dogpile when he is winded.'], controls: 'Tap / swipe' }, connor: { how: ['You are Connor. You have the only ball. You are enormous.', 'Tap a runner to bulldoze them with the ball.', 'Do not get dogpiled: three on you at once and you are down.'], controls: 'Tap' } },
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
  cowmilk: { score: 'Milk is 3 points a millilitre (a perfect beat gives the most), plus 40 for every second you keep her held, plus 250 for each full 600 ml bottle.', win: 'Most points in 40 seconds wins. A casual run scores low: most people lose their grip and spill milk. Cousins fail often too.', note: 'Two phases. GRAB: she bucks and zigzags; hold when she is in reach, brace each shake (tap the side opposite the shake) or you are thrown off. MILK: squeeze L-R-L-R on the beat; tapping off-beat, twice on one side, or during a kick spills milk and builds strain. Full strain and she breaks free: back to GRAB.' },
  spank: { score: 'Birthday kid: points for every second you last, plus cake. Paddles: points for every swat landed.', win: 'The kid escapes and wins if their score beats the best paddle; then the paddles rank by swats. Caught: best paddle wins and the kid comes last.', note: 'One player is the birthday kid each time it comes up: whoever has had the fewest birthdays so far, so it goes round the table.' },
  holly: { score: 'Pick lines and dance on the beat to fill Holly\'s heart meter.', win: 'Holly walks off on everybody. Unless Breiden is at the table: he gets his guitar, sings "Dear Holly", and wins (first prize). Your score never changes the ending.', note: 'Side bets are off for this one: the ending is written in advance.' },
  vespa: { score: 'Team race. Driver: distance plus banked drifts. Sidecar: distance plus a bonus for every clean lean, bigger on hairpins. Your team score is the average of both of you.', win: 'The Vespa team with the higher average wins (10 nuggets each, a tie 3).', note: 'Two Vespas, two to a bike: with four players the lobby splits into two teams, first seat drives, second rides the sidecar. With fewer players everyone drives with a CPU sidecar. A wrong or late lean spins the bike out and costs about a second and a half.' },
  keetch: { score: 'Punch 60 (combo +20), tackle 240, double during a dogpile. Getting run over costs 60. As Connor: 120 for every runner you bulldoze.', win: 'Everybody vs Connor. The posse has about a 60% chance to take him down as a team at average play (each side\'s scores nudge it, 45% to 75%). One roll decides it: every posse player gets the team prize, or Connor does.', note: 'Connor holds the only ball: nobody else has one, nobody kicks or throws. If Connor is at the table he plays the juggernaut (tap runners to bulldoze them); otherwise he is a CPU boss.' },
};

/** The prize for a mini game: free-for-all 10 / 5 / 2 nuggets for 1st / 2nd / 3rd, a winning team 10 each, a team tie 3. */
export const PRIZE_LINE = 'Prize on the board: 10 / 5 / 2 nuggets for 1st / 2nd / 3rd (a winning team: 10 each).';
