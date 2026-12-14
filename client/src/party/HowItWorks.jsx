// /party/how: "How THE GFR Party works", the whole game on one page: the board, the spaces, Gold Buckles, items,
// mini games (live or play-anytime, each with a practice link), side bets, the 24-hour clock and the 48-hour live lobby.
import React from 'react';
import { navigate } from '../App.jsx';
import { MINIGAMES, PLAY } from '../../../server/party/minigames.js';
import { ITEMS, BUCKLE_PRICE, START_NUGGETS, SPACE_NUGGETS, LAST_CALL, TRAP_TOLL, BONUSES } from '../../../server/party/rules.js';
const BET_SIZES = [10, 25, 50, 100], SHARES4 = [0.6, 0.3, 0.1]; // server/party/money.js (kept out of the browser: it imports the ledger)
import { GameArt, Mute, Wordmark } from './bits.jsx';
import { Gulch } from './retro/menu.jsx';
import { ITEM_ICON, SPACE } from './copy.js';
import { sfx } from './kit.js';

const SPACES = [
  ['blue', `+${SPACE_NUGGETS.blue} nuggets.`],
  ['red', `${SPACE_NUGGETS.red} nuggets. Nuggets and Snakebites count double in the last ${LAST_CALL} rounds (Last Call).`],
  ['event', 'The bulletin board: the faun, the Foreman, Calhoun, the Heeshee, a stampede… good or bad, you find out.'],
  ['lucky', "Calhoun's wheel: free nuggets, a free item, or a swap with a rival."],
  ['shop', 'The general store: buy items with nuggets (you carry 3 at most).'],
  ['hazard', 'Zone hazards: a canyon stampede (-5 and shoved back), a flash flood at the fords (-3, and the bridge floods shut until the Foreman fixes it), the Heeshee at the mine mouth (steals an item or -5).'],
  ['cart', 'Rides: the minecart from the Barn up to the Acid Mine, the raft down the Muddy River. Stop on the ticket and you ride.'],
];

export function HowItWorks() {
  const live = MINIGAMES.filter((g) => g.live), any = MINIGAMES.filter((g) => !g.live);
  const game = (g) => (
    <button key={g.id} className="hd-how-game" onClick={() => { sfx.tap(); navigate(`/party/practice/${g.id}`); }} data-test={`hd-how-${g.id}`}>
      <GameArt id={g.id} />
      <span><b>{g.name}</b><small>{g.tag}</small><small className="hd-how-win">{PLAY[g.id].win}</small></span>
      <i>Practice ›</i>
    </button>
  );
  return (
    <div className="hd hd-paper hd-how" data-test="hd-how">
      <Gulch />
      <div className="hd-top"><button className="hd-link" onClick={() => navigate('/party')}>← GFR Party</button><Mute /></div>
      <header className="hd-how-head"><Wordmark /><p className="hd-kicker">How THE GFR Party works</p></header>

      <section><h3>The idea</h3>
        <p>A board game for up to four (CPU cousins fill empty seats). Everyone starts with {START_NUGGETS} nuggets. Each round every player takes a turn on the board, then everyone plays the same mini game. After the last round the most <b>Gold Buckles</b> wins; nuggets break a tie.</p></section>

      <section><h3>Your turn</h3>
        <p>Use an item if you like, roll the die, walk. At a fork you pick the way: Main Street, the bridge shortcut, or the one-way canyon slide. Where you stop decides what happens.</p>
        <ul className="hd-how-spaces">{SPACES.map(([k, line]) => <li key={k}><i className={k} style={{ background: SPACE[k].color }}>{SPACE[k].short}</i><span><b>{SPACE[k].name}</b> {line}</span></li>)}</ul></section>

      <section><h3>Gold Buckles</h3>
        <p>One Gold Buckle sits somewhere on the map. Pass it with {BUCKLE_PRICE} nuggets and you can buy it; then it moves somewhere else. At the end three bonus buckles go out: {BONUSES.map((b) => `${b.name} (${b.why})`).join(', ')}.</p></section>

      <section><h3>Items</h3>
        <ul className="hd-how-items">{Object.entries(ITEMS).map(([k, it]) => <li key={k}><i>{ITEM_ICON[k]}</i><span><b>{it.name}</b> · {it.price} nuggets. {it.desc.replace('pays you 10', `pays you ${TRAP_TOLL}`)}</span></li>)}</ul></section>

      <section><h3>Mini games</h3>
        <p>Every game is a score attack on the same course for everyone. Free-for-all rounds pay 10 / 5 / 2 nuggets; when the board splits you into teams (2v2 or 1v3, by the colour of the space you stopped on) the higher team average wins 10 each.</p>
        <p><b className="hd-live-tag">LIVE</b> Seven games are played by everyone at the same moment. The round opens a lobby that waits up to <b>48 hours</b> and starts with a 3-2-1 the second the whole table is in (CPU cousins are always in). If the table never gathers, it turns into a play-anytime run on a fresh 24-hour clock.</p>
        <div className="hd-how-games">{live.map(game)}</div>
        <p><b>Play anytime</b> The other eight: everyone plays their own run whenever they like before the clock runs out; nobody sees a score until everyone has played.</p>
        <div className="hd-how-games">{any.map(game)}</div>
        <p className="hd-fine">Specials: <b>Birthday Spankings</b> picks a birthday kid each time (it goes round); the kid wins by outlasting the paddles. <b>Shoot Your Shot</b>: Holly walks off on everybody unless Breiden is at the table, who wins with his guitar (<a href="/party/practice/holly?as=breiden" onClick={(e) => { e.preventDefault(); navigate('/party/practice/holly?as=breiden'); }}>try it as Breiden</a>). <b>Keetch Ball</b>: Connor has the only ball and runs people over with it; everybody else is a brawler (tap to punch, flick to tackle, dogpile when he is winded). About a 60% chance for the posse (<a href="/party/practice/keetch?as=connor" onClick={(e) => { e.preventDefault(); navigate('/party/practice/keetch?as=connor'); }}>try it as Connor</a>). <b>Vespa Touge</b> is 2v2: two to a Vespa, the driver steers and the sidecar leans each turn on time, or the bike spins out; your team score is the average of the pair (<a href="/party/practice/vespa?as=driver" onClick={(e) => { e.preventDefault(); navigate('/party/practice/vespa?as=driver'); }}>drive</a> or <a href="/party/practice/vespa?as=sidecar" onClick={(e) => { e.preventDefault(); navigate('/party/practice/vespa?as=sidecar'); }}>ride the sidecar</a>). <b>Wild Cow Milking</b> is hard on purpose: grab the cow and hold on through her shakes, then milk on the beat while she kicks; mistakes spill milk or let her break free.</p></section>

      <section><h3>Side bets</h3>
        <p>If the table turned side bets on, you can back who wins each mini game: {BET_SIZES.map((b) => `$${b}`).join(', ')}, one bet per game, locked when the game starts. Everyone who backed the winner splits the pool by stake; if nobody did, bets go back. No bets on Shoot Your Shot.</p></section>

      <section><h3>The clock</h3>
        <p><b>24 hours a move.</b> A reminder comes 4 hours before your clock runs out; miss it and the board rolls for you. Live mini games wait up to 48 hours for everyone.</p></section>

      <section><h3>Money</h3>
        <p>Free tables play for bragging rights. A buy-in table puts everyone's buy-in in the pot; at the end it pays {SHARES4.map((x) => `${Math.round(x * 100)}%`).join(' / ')} to 1st / 2nd / 3rd with four players. Play money only.</p></section>

      <section><h3>Try it</h3>
        <p>Practice tab: every game solo vs three CPU cousins, live ones with a lobby that fills at once. Nothing counts. New game tab: pick rounds (15 rounds plays all 15 games), Free buy-in, and 3 CPU cousins for a full board game on your own.</p>
        <div className="hd-row"><button className="hd-btn hd-primary" onClick={() => navigate('/party?tab=practice')}>Practice</button><button className="hd-btn hd-ghost" onClick={() => navigate('/party?tab=new')}>New game</button></div></section>
    </div>
  );
}
