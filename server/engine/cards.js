// Cards are 2-character strings: rank + suit, e.g. "As" (ace of spades), "Td" (ten of diamonds).
// The browser imports this file (the equity bar reads ranks and suits), so nothing here may need Node: the shuffle,
// which draws from node:crypto, is in shuffle.js.

export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export function newDeck() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  return deck;
}

export const rankOf = (card) => RANKS.indexOf(card[0]) + 2; // 2..14
export const suitOf = (card) => card[1];
