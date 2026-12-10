// Who you can saddle up as on the GFR Party board. Pure data: the server checks a seat's pick against it and the
// browser turns a pick into art. `me` is the default and is what every seat has had until now: your own avatar plus
// your partner bug. `bug` hands the whole seat to the partner bug. The rest are Academy regulars.
//
// No art lives here. A pick with no painting under client/public/party-art/chars/ shows a plain silhouette, and
// nobody's real face is ever used: no Guntrad's face, no STEEZE, no Joe Herkimer's photos, no ad faces.
export const PICKS = [
  { id: 'me', name: 'Myself', blurb: 'Your own face and your partner bug, like always.' },
  { id: 'bug', name: 'My barn bug', blurb: 'Your partner bug takes the whole seat.' },
  { id: 'guntrad', name: 'Guntrad', blurb: 'The house dealer. He will not tell you the odds.' },
  { id: 'foreman', name: 'The Foreman', blurb: 'A place of work. You are loitering.' },
  { id: 'ratjar', name: 'Ratjar', blurb: 'The faun with a parcel and no explanation.' },
  { id: 'nosferstu', name: 'Nosferstu', blurb: 'Too tall, too quiet, fingers too long.' },
  { id: 'heeshee', name: 'Heeshee Mazode', blurb: 'It lives in the mine. It does not explain itself.' },
  { id: 'joe-herkimer', name: 'Joe Herkimer', blurb: 'Heavyweight. Slow hands, strong throws.' },
  { id: 'pit-boss', name: 'Pit Boss Guntrad', blurb: 'Vest, bow tie, and the house always gets a cut.' },
];
export const DEFAULT_PICK = 'me';
const IDS = new Set(PICKS.map((p) => p.id));

/** A pick id, or null when nobody rides as that. */
export const cleanPick = (v) => { const id = String(v ?? '').trim().toLowerCase(); return IDS.has(id) ? id : null; };
/** The roster as the browser gets it (id, name, blurb). */
export const roster = () => PICKS.map(({ id, name, blurb }) => ({ id, name, blurb }));
