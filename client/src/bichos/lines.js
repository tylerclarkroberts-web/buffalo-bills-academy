// What the bugs shout. Spanglish, short, said in speech bubbles (never out loud).
export const LINES = {
  turn: ['¡Ándale!', 'Mi turno, compadres.', 'Hold my horchata.', '¡Vámonos!', '¡Aguas, bichos!', 'Watch and learn.', 'Órale, here we go.', 'Con permiso…'],
  fire: ['¡Fuego!', '¡Toma!', 'Take that!', '¡Ay, sí!', 'Special delivery.', '¡Ahí te va!'],
  hurt: ['¡Ay, mi madre!', '¡Auch!', 'Rude.', 'My antennae!', '¡No manches!', 'That was my good leg.'],
  die: ['Adiós, amigos…', 'Tell mamá…', 'Bye-bye.', 'Me muero.', 'Avenge me… or don\'t.'],
  drown: ['¡Glub glub!', '¡No sé nadar!', 'Six legs, zero strokes.'],
  crate: ['¡Regalito!', 'Free stuff!', '¡Mío!'],
  miss: ['¿Y eso?', 'Meant to do that.', 'The wind, man.'],
  win: ['¡Ganamos!', '¡Campeones!', 'Too easy.'],
};
export const WORDS = ['¡PUM!', '¡KABOOM!', '¡ZAS!', '¡ÓRALE!', '¡PAF!', '¡CHALE!'];
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
