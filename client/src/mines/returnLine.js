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
  { voice: 'rookie0', mood: 'warning', text: 'Shaft Thirteen’s dangerous, kid. If the floor goes, I can’t get down there to pull you out.' },
  { voice: 'rookie1', mood: 'quiet', text: 'You’ll need a powerful bug you can count on. Raise one to level ten, then come back and see me.' },
];

export const foremanAccount = [
  { voice: 'office10', mood: 'stern', text: 'You’ve been staring at that door all week. Whatever you’re thinking, the answer’s no.', reply: 'What happened down there?' },
  { voice: 'officeSilence', mood: 'sad', text: 'I can’t talk about that, kid. You go down there, you might not come back.', reply: 'I still want to go.' },
  { voice: 'officeBucket', mood: 'warning', text: 'Then pick a strong bug. One you trust with your life. Level ten or better. Five full buckets together in Shaft Seven.' },
];

export function lastWarning(spared) {
  return [
    spared ? { voice: 'officeAgain', mood: 'sad', text: 'You both got out. Why go back?' }
      : { voice: 'officePit', mood: 'quiet', text: 'I heard about the pit. Came back for you, huh?' },
    { voice: 'officeLever', mood: 'warning', text: 'I can get you down there. I can’t get you through that door. You sure, kid?' },
  ];
}

export const foremanTracks = [
  { voice: 'officeTracks', mood: 'grieving', text: 'The tracks’ll take you there… I still can’t bring myself to put his saucer away.' },
];

// Only fixed lines have recordings. Player-chosen names stay in captions.
export function homecoming(name, opened, betrayed = false) {
  const missing = { mood: 'quiet', text: 'Where’s ' + name + '?' };
  if (opened && betrayed) return [
    missing,
    { voice: 'betrayed1', mood: 'disappointed', text: 'You both got out. You were standing right here.' },
    { voice: 'officeTogether', mood: 'grieving', text: 'He drank out of that little saucer. I can still see him.' },
    { voice: 'betrayed2', mood: 'disappointed', text: 'And you went back?' },
    { voice: 'betrayed4', mood: 'afraid', text: 'Get the fuck out of my office.' },
  ];
  if (opened) return [
    missing,
    { voice: 'officeSaucer', mood: 'grieving', text: 'I put a saucer of water out for him. Poor little guy… He must’ve been so scared.' },
    { voice: 'officePitReturn', mood: 'disappointed', text: 'When you fell in that pit, he came back for you. I thought you’d do the same for him.' },
    { voice: 'officePlea', mood: 'afraid', text: 'Leave the door open… Would you… Please.' },
    { voice: 'afraid4', mood: 'afraid', text: 'The lift’s yours. From now on, wait till I’ve gone home to use it.' },
  ];
  return [
    { mood: 'quiet', text: 'Well, hello there, ' + name + '. Here you go. Your very own saucer of water.' },
    { voice: 'proud3', mood: 'proud', text: 'You brought each other home. I’m proud of you, kid. Both of you.' },
    { voice: 'proud4', mood: 'proud', partner: name, text: 'Come on. I’m taking you two to breakfast.' },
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

// The Foreman talks about the guide. The crew tell their own story in person.
export const shiftMemory = {
  1: { voice: 'officeSpark', text: 'Mine used to bring me those.' },
  4: { voice: 'officeBetter', text: 'Good to see him back on his feet.' },
};

// The crew fall quiet. Ask the server for the price only after the two taps.
export function testimony(count, spared = false) {
  return [
    ...(!spared ? [
      { speaker: 'heeshee', voice: 'heesheePick', text: 'I know that little one. Took the pick right out of my hands.' },
      { speaker: 'osama', voice: 'osamaSunday', text: 'I used to get Sundays off. Haven’t had one since August of ’94.', reply: 'What happened in ’94?' },
      { speaker: 'jafar', voice: 'jafarSignal', text: 'We picked up a signal inside this pyramid. Dug Thirteen to see where it led.' },
      { speaker: 'heeshee', voice: 'heesheeAcid', text: 'Past that gate, there was a crack in the rock. First Acid coming through, clear as water.' },
      { speaker: 'osama', voice: 'osamaMachine', text: 'We built a machine to hold the crack open. Right where the bugs had laid their eggs.', reply: 'What did you do with the eggs?' },
      { speaker: 'jafar', voice: 'jafarSupper', text: 'We could’ve moved every egg by supper.' },
      { speaker: 'heeshee', voice: 'heesheeQuota', text: 'I had a quota.' },
      { speaker: 'osama', voice: 'osamaWheels', text: 'I drove the dozer. I knew what was under the wheels.', reply: 'Is that why you’re still here?' },
      { speaker: 'jafar', voice: 'jafarBound', cue: 'bound', text: 'The Follower put the three of us back on shift. When he lifts his hand, we move.' },
      { speaker: 'jafar', voice: 'jafarForever', text: 'I asked him when we could go home. He said never.', reply: 'The Foreman got out.' },
      { speaker: 'jafar', voice: 'jafarPocket', text: 'Your Foreman was the switchman then. He stood right there. Both hands over his shirt pocket.' },
    ] : []),
    { cue: 'remember' },
    count > 1
      ? { speaker: 'follower', voice: 'followerMany', cue: 'reveal', text: 'Give your guide and the others to the fire. That is the price to be paid. And the door will open.' }
      : { speaker: 'follower', voice: 'followerGuide', cue: 'reveal', text: 'Give your guide to the fire. That is the price to be paid. And the door will open.' },
    { speaker: 'osama', voice: 'osamaNo', text: 'You can say no… I saw him do it.' },
  ];
}
