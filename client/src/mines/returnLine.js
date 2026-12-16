// A local story callback only. The Barn independently validates every offering.
const memories = new Map();
const key = miner => 'acidMine.returnLine.' + miner;

function remembered(miner) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key(miner)));
    if (Array.isArray(value)) return value.filter(Number.isSafeInteger);
  } catch { /* Private browsing or an interrupted save. */ }
  return memories.get(miner) || [];
}

export function hasSavedYou(miner, id) {
  return !!miner && Number.isSafeInteger(id) && remembered(miner).includes(id);
}

export function rememberRescue(miner, id) {
  if (!miner || !Number.isSafeInteger(id)) return;
  const ids = [id, ...remembered(miner).filter(other => other !== id)].slice(0, 32);
  memories.set(miner, ids);
  try { window.localStorage.setItem(key(miner), JSON.stringify(ids)); } catch { /* Keep it for this visit. */ }
}

// On the catwalk, choose a friend to go ahead of the lift party. The scout
// will be on the final list. Only an explicit guide swap changes partners.
export function scoutsFor(quote) {
  if (!quote || quote.paid || quote.reason) return [];
  const bugs = quote.bugs.filter(b => !b.blocked);
  return bugs.sort((a, b) => (b.trips || 0) - (a.trips || 0) || Number(!!b.required) - Number(!!a.required));
}

// What's told at the office and what stays behind the door are separate.
// Remember hearing the story on this browser only. No access rights live here.
export const foremanWarning = [
  { mood: 'warning', text: 'Shaft Thirteen’s dangerous, kid. If the floor goes, I can’t get down there to pull you out.' },
  { mood: 'quiet', text: 'You’ll need a powerful bug you can count on. Raise one to level ten, then come back and see me.' },
];

export const foremanAccount = [
  { voice: 'office10', mood: 'stern', text: 'You’ve been staring at that door all week. Whatever you’re thinking, the answer’s no.', reply: 'I want to go down there.' },
  { voice: 'office0', mood: 'stern', text: 'Thirteen? Shut the door a minute. The boys still think it was a wiring problem.' },
  { voice: 'office11', mood: 'quiet', text: 'July of ’94. We broke through the front of a pyramid under Seven. Inside, my meter pegged so hard the needle bent.' },
  { voice: 'office12', mood: 'quiet', text: 'We followed that reading. Cut Shaft Thirteen straight into the cavern under it.' },
  { voice: 'intake1', mood: 'quiet', text: 'First Acid came trickling through a crack in the rock. We filled one can. Worth a month’s pay.' },
  { voice: 'intake2', mood: 'quiet', text: 'That acid came from someplace else, kid. I put my eye to that crack and saw blue sky. Then it closed.' },
  { voice: 'intake3', mood: 'quiet', text: 'We built a machine to hold it open. Keep the acid coming. Right where the footings had to go, we found a nursery.' },
  { voice: 'intake4', mood: 'sad', text: 'Thousands of bug eggs. I asked for one afternoon to move ’em. Heeshee Mazode was Foreman back then. He gave the order to bulldoze.' },
  { voice: 'office13', mood: 'sad', text: 'Jafar and Osama Kash saw those eggs. Climbed on the dozers anyway. You could hear ’em popping over the engines.' },
  { voice: 'office14', mood: 'quiet', text: 'August third, the Inspector went through to see what we’d done. I was supposed to mind the switch till he got back.' },
  { voice: 'office3', mood: 'warning', text: 'Then the Follower stepped out of the rock. He looked right at me and said, “What you’ve done here is an abomination.”' },
  { voice: 'office4', mood: 'stern', text: 'He cursed those three to work these tunnels forever. Jafar and Osama Kash still look like men. You’ve seen what’s left of Heeshee.' },
  { voice: 'office5', mood: 'quiet', text: 'He sealed the way in. The Inspector was still on the other side. He told me what it’d cost to open that door again. I couldn’t do it.' },
  { voice: 'office6', mood: 'sad', text: 'My bug rode home in this pocket. Lived another eleven years. I still cup my hand over it when I bend down.' },
  { voice: 'office7', mood: 'sad', text: 'Thirty-two years. That much acid would buy the whole county. Some mornings I still get down here early to check the lift.', reply: 'Let me try.' },
  { voice: 'office8', mood: 'warning', text: 'Damn it, kid. All right. You won’t make it to Thirteen without a good strong bug that’s bonded to you.' },
  { voice: 'office9', mood: 'quiet', text: 'Pick a level ten bug or better. Go back to Shaft Seven. Clock in together, bring home five paid shifts, then come see me.' },
];

export function lastWarning(name, partner, spared = false) {
  return [
    { mood: 'quiet', text: spared ? 'You and ' + name + ' got out together. Why in God’s name would you want to go back?' : 'Five shifts. I heard about the pit. ' + name + ' had a clear run to the lift and came back for you.' },
    { mood: 'sad', text: 'I can take you down in the lift. Getting inside is another matter. I made it all the way to that door once.' },
    { mood: 'warning', text: (partner ? 'I’ll put ' + partner + ' back on the roster. ' : '') + name + ' rides down with you. You sure you want me to pull that lever?' },
  ];
}

export function homecoming(name, opened, betrayed = false) {
  if (opened && betrayed) return [
    { mood: 'quiet', text: 'Where’s ' + name + '?' },
    { mood: 'disappointed', text: 'You both got out. You were standing right here.' },
    { mood: 'disappointed', text: 'And you went back?' },
    { mood: 'afraid', text: 'I let you down there twice.' },
    { mood: 'afraid', text: 'Get the fuck out of my office.' },
  ];
  if (opened) return [
    { mood: 'quiet', text: 'I heard the lift. Where’s ' + name + '?' },
    { mood: 'disappointed', text: 'I put a saucer of water down here. Figured after that heat, first thing ' + name + ' would want was a drink.' },
    { mood: 'disappointed', text: 'That bug pulled you out of the pit. I really thought you’d bring it home.' },
    { mood: 'afraid', text: 'Leave the door open, would you? Please.' },
    { mood: 'afraid', text: 'The lift’s yours. From now on, wait till I’ve gone home to use it.' },
  ];
  return [
    { mood: 'quiet', text: 'Hold still a second. Is that…' },
    { mood: 'proud', text: 'Well, hello there, ' + name + '. There’s a saucer of water for you under my desk.' },
    { mood: 'proud', text: 'For thirty-two years I’ve wondered if anyone else would make the same choice I did.' },
    { mood: 'proud', text: 'You brought each other home. I’m proud of you, kid. Both of you.' },
    { mood: 'proud', partner: name, text: 'Come on. I’m taking you two to breakfast.' },
  ];
}

const storyKey = id => 'acidMine.thirteen.1994.nursery.' + id;
const heard = new Set();
export function heardAccount(id) {
  if (heard.has(id)) return true;
  try { return window.localStorage.getItem(storyKey(id)) === '1'; } catch { return false; }
}
export function rememberAccount(id) {
  heard.add(id);
  try { window.localStorage.setItem(storyKey(id), '1'); } catch { /* Keep it this visit. */ }
}

export const voices = {
  osama: 'Osama Kash', jafar: 'Jafar', heeshee: 'Heeshee Mazode', follower: 'The Follower',
};

export function testimony(scout, count, spared = false) {
  return [
    ['osama', 'I used to get Sundays off. Haven’t had one since August of ’94.'],
    ['heeshee', 'I know that little one. Took the pick right out of my hands.'],
    ['jafar', 'He makes us chase you. Watch what happens when he pulls those strings.', 'bound'],
    ['heeshee', 'I tried to stop. I can’t.'],
    ['follower', 'An afternoon. That was all it would have taken to move my children. Heeshee would not spare them an afternoon.'],
    ['follower', 'These three spent thousands of lives and gave up nothing. I sealed the way to the source. Your Foreman asked me to open it.'],
    ['jafar', 'I watched him button his shirt pocket over that little bug. Then he walked away.'],
    ['follower', spared ? 'Do you know why ' + scout + ' followed you back in here? Because last time, you took ' + scout + ' home.' : 'Two taps on your helmet. That was ' + scout + ', coming back for you. You still carry that little blue stone.', 'remember'],
    ['follower', 'No one passes this door again without knowing the name of what it costs them.', 'question'],
    ['follower', 'To break the seal, sacrifice ' + scout + ' in the fire.' + (count > 1 ? ' The rite takes ' + count + ' bugs in all, including ' + scout + '.' : '') + ' I will open the door. I will not forgive you. The dead do not return.', 'reveal'],
    ['osama', 'You can say no. I saw him do it.'],
  ];
}
