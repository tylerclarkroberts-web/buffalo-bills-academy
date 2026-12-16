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
  { voice: 'office0', mood: 'stern', text: 'Thirteen? Shut the door a minute. The boys still think it was a wiring problem.' },
  { voice: 'intake1', mood: 'quiet', text: 'July of ’94. First Acid came trickling through a crack under the pyramid. We filled one can. Worth a month’s pay.' },
  { voice: 'intake2', mood: 'quiet', text: 'That acid came from someplace else, kid. I put my eye to that crack and saw blue sky. Then it closed.' },
  { voice: 'intake3', mood: 'sad', text: 'We built a machine down there to open it again. Keep the acid coming. To get it started, I had the boys drain the nursery’s heat line.' },
  { voice: 'intake4', mood: 'sad', text: 'By morning, thousands of bug eggs had gone cold. I held one up to my lamp. Usually you can see ’em moving.' },
  { voice: 'office3', mood: 'warning', text: 'Then the Follower stepped out of the rock. He looked right at me and said, “What you’ve done here is an abomination.”' },
  { voice: 'office4', mood: 'stern', text: 'He cursed my three miners to roam these tunnels forever. Osama Kash, Jafar and Heeshee Mazode. Only two still look like men.' },
  { voice: 'office5', mood: 'quiet', text: 'I gave the order. The Follower told me I could reopen Thirteen if I proved I could be trusted with that power. I refused.' },
  { voice: 'office6', mood: 'sad', text: 'My bug rode home in this pocket. Lived another eleven years. I still cup my hand over it when I bend down.' },
  { voice: 'office7', mood: 'sad', text: 'I laid the last brick myself. Thirty-two years, and every now and then I hear those boys on the other side.' },
  { voice: 'office8', mood: 'warning', text: 'The riches down there could buy this whole county. The power’s what scares me. To make it to Thirteen, you’ll need a good strong bug that’s bonded to you.' },
  { voice: 'office9', mood: 'quiet', text: 'Pick a level ten bug or better. Go back to Shaft Seven. Clock in together, bring home three paid shifts, then come see me.' },
];

export function lastWarning(name, partner) {
  return [
    { mood: 'quiet', text: 'Three shifts. I heard about the pit. ' + name + ' had a clear run to the lift and came back for you.' },
    { mood: 'sad', text: 'I can take you down in the lift. Getting inside is another matter. I made it all the way to that door once.' },
    { mood: 'warning', text: (partner ? 'I’ll put ' + partner + ' back on the roster. ' : '') + name + ' rides down with you. You sure you want me to pull that lever?' },
  ];
}

export function homecoming(name, opened) {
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
    { mood: 'proud', text: 'Come on. I’m taking you two to breakfast.' },
  ];
}

const storyKey = id => 'acidMine.thirteen.1994.' + id;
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

export function testimony(scout, count) {
  return [
    ['osama', 'We were the last crew down here in July of ’94. We’ve been trying to get out ever since.'],
    ['heeshee', 'I know that little one. Took the pick right out of my hands.'],
    ['jafar', 'He makes us chase you. Watch what happens when he pulls those strings.', 'bound'],
    ['heeshee', 'I tried to stop. I can’t.'],
    ['follower', 'They drained the nursery for a few tanks of acid. Your Foreman gave the order.'],
    ['follower', 'The source of First Acid lies behind this seal. I need to know what you’re willing to give up to reach it. I asked your Foreman the same question.'],
    ['jafar', 'I watched him button his shirt pocket over that little bug. Then he walked away.'],
    ['follower', 'When the floor gave way, ' + scout + ' turned back for you. You felt two taps against your helmet.', 'remember'],
    ['follower', 'Your Foreman was willing to spend a thousand lives for acid. I asked for one he loved.', 'question'],
    ['follower', 'To break the seal, sacrifice ' + scout + ' in the fire.' + (count > 1 ? ' The rite takes ' + count + ' bugs in all, including ' + scout + '.' : '') + ' The dead do not return.', 'reveal'],
    ['osama', 'You can say no. I saw him do it.'],
  ];
}
