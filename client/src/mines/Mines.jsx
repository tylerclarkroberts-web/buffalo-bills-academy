import React, { useEffect, useRef, useState } from 'react';
import Bout from '../barn/Bout.jsx';
import { mergeFight } from '../barn/liveFight.js';
import BugCard from '../barn/BugCard.jsx';
import { keptOf, keptLine } from '../barn/evoBadge.js';
import { createPvpClient, minerHint, pvpAmbush, pvpChallenge, pvpLunge, pvpForfeit, pvpMove, pvpWild, pvpJar, pvpSaw } from './pvpClient.js';
import DuelPicker from './DuelPicker.jsx';
import { LUNGE, lungeAim, CHIMERA_MINE_MULT, CHIMERA_SWING_MULT } from '../../../server/engine/chimera.js';
import { isElHaloActive } from '../modes/store.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { combatStats } from '../../../server/engine/bug-combat.js';
import { api, useSession, refreshSession } from '../api.js';
import { navigate } from '../App.jsx';
import { SignIn } from '../Home.jsx';
import { rng, veinChain, eggSpot, findSpots, geigerBars, farthest, RUBBLE } from '../../../server/engine/maze.js';
import { shiftMaze, tierInfo, tierLight } from '../../../server/engine/mine-tiers.js';
import { trainingTier } from '../../../server/engine/training-shaft.js';
import { WormSwarm } from './worms.js';
import Worms from './Worms.jsx';
import { stickPad } from './controls.js';
import { createMiningClient, readMineReceipt, rememberMineReceipt } from './miningClient.js';
import MineMap, { wildWhat } from './MineMap.jsx';
import { markWild, readExploration, rememberExploration, revealExploration } from './exploration.js';
import { TYPES, typeOf, edge, isRarePlus } from '../../../server/engine/bug-types.js';

// The BUG menu: what you can tell your guide. It leads to the acid unasked; the rest are orders.
const HEESHEE_GONE = 'Your bug is nowhere to be found. The Heeshee Mazode took it.';
const HEESHEE_NO_BATTLE = "You can't battle a bug, your bug is lost.";
const BUG_ORDERS = [
  { id: 'come', icon: '🫳', name: 'COME HERE', line: (n) => `${n} TURNS ROUND AND COMES TO HEEL.` },
  { id: 'acid', icon: '🧪', name: 'FIND ACID', line: (n) => `${n} IS AFTER THE ACID AGAIN. FOLLOW IT.` },
  { id: 'someone', icon: '👤', name: 'FIND SOMEONE', line: (n) => `${n} HAS SOMEBODY'S SCENT. FOLLOW IT. QUIETLY.` },
  { id: 'lift', icon: '🛗', name: 'TO THE LIFT', line: (n) => `${n} KNOWS THE WAY OUT. FOLLOW IT TO THE LIFT.` },
];
const EGG_MS = 30000; // an egg (when the server put one in this shift) lies near the start for the first 30 s
import { MineScene, TILE } from './scene.js';
import { MineAudio } from './audio.js';
import { usePayrollSignal } from './shaftPayroll.js';
import { Rescue } from '../valley/Rescue.jsx';
import MinerLocker from '../valley/MinerLocker.jsx';
import { soundscape } from '../valley/audio.js';
import GuideCare from './GuideCare.jsx';
import GuideGift from './GuideGift.jsx';
import GuideEncounter from './GuideEncounter.jsx';
import BunkmanjiShaft from './BunkmanjiShaft.jsx';
import { markGuideMoment, planGuideMoment } from './guideTiming.js';
import BugFriendship from './bugFriendship.jsx';
import StickIntro, { stickIntroSeen } from './StickIntro.jsx';
import { Stalker, lineOfSight } from './stalker.js';
import { FaunFollower } from './faunFollower.js';
import { BugGuide } from './bugGuide.js';
import { decorateGuide } from './guideAppearance.js';
import { HeesheeMazode, panOf, proximity, heesheeNoticed } from './heeshee.js';
import { TampererAmbush } from './tamperer.js';
import { bondingGuide, defenseLine } from './guideDefense.js';
import { decoySpot, sabotagedBars, DECOY_RELOCATE_STEPS } from '../../../server/engine/tamperer.js';
// The tamperers never say who they are, and neither does the HUD.
const SHOVE_LINES = ['THEY SLAM YOU INTO THE ROCK.', 'THEY SHAKE YOU LIKE A STUCK VENDING MACHINE.', 'SOMEBODY IS CRANKING THE GEIGER KNOB. HARD.', 'THEY SMACK THE GEIGER. IT SHRIEKS.', 'A FOREARM ACROSS YOUR CHEST. YOU ARE NOT GOING ANYWHERE.', 'THEY TAKE YOUR HARD HAT, LOOK AT IT, PUT IT BACK WRONG.'];
const DECOY_LINES = ['SO CLOSE. NO. DEEPER.', 'IT JUMPED. THE NEEDLE SAYS FURTHER IN.', 'BIGGEST READING OF YOUR LIFE. KEEP GOING.', 'RIGHT HERE. NOPE. DOWN THERE.', 'THE GEIGER IS PRACTICALLY PURRING. DEEPER.'];
import { VeinTracker } from './vein.js';
import DoorHall from './DoorHall.jsx';
import Foreman from './Foreman.jsx';
import ForemanStory from './ForemanStory.jsx';
import { foremanWarning, foremanAccount, foremanTracks, lastWarning, heardAccount, rememberAccount } from './returnLine.js';
import TiltControls from './TiltControls.jsx';
import { paidFarewell } from './paidFarewell.js';
import { SHAFTS, MINER_HP, SHAFT_13_SEALED_TAG, SHAFT_13_SEALED_LINES } from '../../../server/catalog/mine.js';
import { DANCES, DANCE_BY_ID } from '../../../server/engine/dances.js';
import { Crew, CREW, Flicker, ScareGate } from './horror.js';
import JumpScare from './JumpScare.jsx';
import './mines.css';
import { fm } from '../audio/fmEngine.js';
import { MINE_LORE } from '../../../server/engine/lore.js';
import { GET_UP, HITS_TO_DROP, HIT_FORGET_MS } from '../../../server/engine/npc-miners.js';
import { MazodeChase } from './MazodeChase.jsx';
import { clockInLine, DYING_GO } from '../barn/evoNotes.js';
import MoriaChamber from './MoriaChamber.jsx';
import { MoriaAudio } from './moriaAudio.js';
import { DEATH as MORIA_DEATH, createMellonListener, resetMellon, hearLetter, matchesMellonInput, isTouchMoriaEnv } from './moria.js';

const Ritual = React.lazy(() => import('./Ritual.jsx'));
const Shaft13 = React.lazy(() => import('./Shaft13.jsx'));
const Valley = React.lazy(() => import('../valley/Valley.jsx'));

// A cached scene may only need a frame. Stay dark during the cut and
// offer the way back if the lift is waiting on the network.
function ShaftLoading({ phase, onExit }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 1600);
    return () => clearTimeout(timer);
  }, []);
  return <main className="shaft-loading" data-test="shaft-loading">
    <span className={slow ? undefined : 'sr-only'} role="status">
      {phase === 'valley' ? 'Checking the date…' : phase === 'descent' ? 'Lowering the lift…' : 'Lighting the passage…'}
    </span>
    {slow && <button onClick={onExit}>Back to office</button>}
  </main>;
}

const LINES = [
  'FOREMAN: "THE ACID WON\'T MINE ITSELF."',
  'TIP: WALKING IS FASTER THAN NOT WALKING.',
  'SAFETY NOTICE: DO NOT DRINK THE ACID. AGAIN.',
  'YOU HAVE BEEN PROMOTED TO: MINER (LEVEL 1).',
  'GRIND REPORT: SLIGHTLY CLOSER TO A NEW HAT.',
  'IT HAS BEEN 0 DAYS SINCE A TUNNEL INCIDENT.',
  'A DISTANT VOICE: "JUST ONE MORE SHIFT."',
  'YOUR HEADLAMP IS MOSTLY WORKING.',
  'THE COMPANY STORE THANKS YOU FOR YOUR SERVICE.',
  'RUMOR: SOMEONE FOUND SKELETONS DOWN HERE. THEY GOT PAID TO FORGET.',
  'SAFETY NOTICE: IF YOU SEE SOMEONE PALE IN THE TUNNELS, WAVE. HE IS SHY.',
  'XP +1. THERE IS NO XP. KEEP DIGGING.',
  'ACHIEVEMENT LOCKED: SEEING THE SUN.',
  'SAFETY NOTICE: THE HILLS DO NOT HAVE EYES. STOP ASKING.',
  'TIP: THE BUCKET GOES UNDER THE ACID.',
  'NEAREST TOWN: WENDOVER. NEAREST HELP: NO.',
  'FOREMAN: "LESS LOOKING AROUND, MORE ACID, SPORT."',
  'THE CANARY QUIT. IT LEFT A NOTE. THE NOTE WAS SCREAMING.',
  'RUMOR: THE LAST CREW IS STILL ON THE CLOCK.',
  'SAFETY NOTICE: THE ACID IS NOT FOR YOUR SKIN, EYES, OR CURIOSITY.',
  'IT HAS BEEN 0 DAYS SINCE SOMEONE COUNTED THE MINERS.',
  'THIS MINE HAS BEEN IN OPERATION SINCE 1966. B.C.',
  'FOREMAN: "I DON\'T PAY YOU TO WALK. I BARELY PAY YOU TO MINE."',
  'COMPANY POLICY: TEETH FOUND ON SHIFT BELONG TO THE COMPANY.',
  'GRIND REPORT: YOU ARE 0.3% CLOSER TO A SECOND HAT.',
  'A CHILD IS LAUGHING DOWN THE TUNNEL. NO CHILDREN ARE ON PAYROLL.',
  'SOMEONE SCRATCHED TALLY MARKS BY THE DOOR. THEY STOP AT 4,000.',
  'YOUR HEADLAMP FLICKERED. IT IS FINE. IT SAW SOMETHING, IS ALL.',
  'THE WALLS ARE SWEATING. DO NOT TAKE IT PERSONALLY.',
  'WORKERS\' COMP IS A TOWEL. THE TOWEL IS MISSING.',
  'FOREMAN: "I HAVE SEEN MUD WITH MORE HUSTLE."',
  'ACHIEVEMENT LOCKED: ALL ORIGINAL FINGERS.',
  'SAFETY NOTICE: THE EMERGENCY EXIT IS A PAINTING OF AN EMERGENCY EXIT.',
  'TIP: LEFT IS THE OTHER RIGHT.',
  'RUMOR: A MINER TOOK A WRONG TURN IN \'87. HE STILL CASHES HIS CHECKS.',
  'SOMEONE DREW A FAMILY ON THE WALL. THERE ARE TOO MANY OF THEM.',
  'THE COMPANY STORE NOW SELLS EYEWASH. ONE EYE PER CUSTOMER.',
  'XP +0. SOMETHING ELSE LEVELED UP.',
  'NOTICE: THE BREAK ROOM IS BEING USED BY SOMETHING ELSE.',
  'THE "0 DAYS" SIGN HAS NEVER NEEDED CHANGING.',
  'FOREMAN: "YOU CALL THAT WALKING?"',
  'TIP: ACID BURNS. THIS HAS BEEN YOUR TRAINING.',
  'SAFETY NOTICE: BOOTS FOUND IN THE TUNNELS ARE OCCUPIED.',
  'THE MINE CART WENT BY AGAIN. THERE ARE NO TRACKS.',
  'YOUR BUCKET HAS A SMALL HOLE. SO DOES YOUR CONTRACT.',
  'TIP: IF YOU ARE READING THIS, YOU ARE NOT MINING.',
  'FOREMAN: "THAT BUCKET BETTER COME BACK HEAVIER THAN IT LEFT."',
  'THERE IS A LAWN CHAIR DOWN HERE. IT IS FACING YOU.',
  'PAYROLL REMINDER: HAZARD PAY IS A FEELING.',
  'SAFETY NOTICE: DO NOT WHISTLE. SOMETHING DOWN HERE KNOWS THE HARMONY.',
  'NOTICE: THE VENDING MACHINE ONLY TAKES TEETH.',
  'RUMOR: THE FOREMAN HAS NEVER BEEN SEEN LEAVING.',
  'EMPLOYEE OF THE MONTH: [REDACTED]. THIRD MONTH RUNNING. STILL MISSING.',
  'YOU FOUND A HARD HAT. IT IS WARM. PUT IT BACK.',
  'TIP: DEAD ENDS ARE WHERE THE TUNNEL STOPS.',
  'A DISTANT VOICE: "IS IT LUNCH?" IT HAS NOT BEEN LUNCH IN YEARS.',
  'THE AIR DOWN HERE IS 40% AIR.',
  'FOREMAN: "BREAKS ARE A SURFACE THING."',
  'GRIND REPORT: PRODUCTIVITY UP. HEADCOUNT DOWN. UNRELATED.',
  'THE PREVIOUS MINER LEFT YOU A NOTE. IT SAYS "DON\'T."',
  'MORALE IS HIGH. MORALE IS MANDATORY.',
  'YOU FOUND A CASINO CHIP. THE CASINO BURNED DOWN IN 1962.',
  'REMINDER: SUNLIGHT IS A PERK, NOT A RIGHT.',
  'TIP: HOLD THE BUCKET BY THE HANDLE. THAT IS WHAT IT IS FOR.',
  'THE ACID LOOKED AT YOU FIRST.',
  'A DISTANT VOICE: "HEY." JUST "HEY." KEEP WALKING.',
  'A DISTANT VOICE: "YOU DROPPED THIS." YOU DID NOT DROP ANYTHING.',
  ...MINE_LORE, // the whole-set rumour, scratched into the rock (server/engine/lore.js)
];
// Only while the visitor is on shift with you.
const VISITOR_LINES = [
  'SAFETY NOTICE: THAT IS NOT A CO-WORKER. CO-WORKERS BLINK.',
  'SAFETY NOTICE: DO NOT FEED HIM.',
  'IF HE WAVES BACK, THAT IS BETWEEN YOU AND HIM.',
  'THE GEIGER IS CLICKING IN MORSE. IT SAYS "BEHIND."',
];
// v79: the acid worms and the cave-ins get their own lines.
const WORM_LINES = ['AN ACID WORM IS ON YOUR GOGGLES. IT IS LOOKING AT YOU.', 'WORM. FACE. KNIFE. IN THAT ORDER.', 'IT IS WARM AND IT IS WIGGLING. CUT IT OFF.', 'THE WORM WOULD LIKE TO BE FRIENDS. CUT IT OFF.'];
const SUCK_LINE = "IT'S SUCKING YOUR ACID.";
// Miner health (hurt in server/mines.js): what is taking a piece out of you right now. A cave-in has its own lines.
const HURT_LINES = { worm: 'THE WORM HAS STARTED ON YOU. CUT IT OFF.', acid: 'YOU ARE STANDING IN THE ACID. IT IS NOT A HOT TUB. STEP BACK.', bug: 'THAT WILD BUG GOT A CHEAP SHOT IN BEFORE IT WENT BACK DOWN.', bunkmanji: 'BUNKMANJI DID THAT. FINISH THE GAME.' };
const CUT_LINES = ['SHLICK. TWO WORMS NOW, BOTH LEAVING.', 'CLEAN CUT. THE FOREMAN WOULD BE PROUD. HE WOULD NOT SAY SO.', 'YOU BOWIE\'D IT.', 'WORM REMOVED. GOGGLES STILL STICKY.'];
const CAVE_LINE = 'THE ROOF CAME DOWN HERE. GO AROUND.';
// Horror Night (server/engine/horror.js decides when): once the lights go, the ticker changes its tune.
const HORROR_LINES = [
  'FOREMAN: "THE LIGHTS ARE A SURFACE THING."',
  'SOMEONE IS CRYING IN SHAFT 12. NOBODY IS ON SHIFT IN SHAFT 12.',
  'THE LAST CREW IS STILL ON THE CLOCK. THEY ARE SMILING ABOUT IT.',
  'THEY ONLY WALK WHEN YOU LOOK AWAY. SO DON\'T.',
  'POINT THE LAMP AT IT. IT HATES THE LAMP.',
  'PAYROLL REMINDER: SCREAMING IS UNPAID.',
  'YOUR HEADLAMP IS DOING ITS BEST. ITS BEST IS NOT GOOD.',
  'SAFETY NOTICE: IF IT SMILES, DO NOT SMILE BACK. IT WILL TAKE THAT AS A YES.',
  'THE ACID STILL GLOWS. FOLLOW THE GLOW. ONLY THE GLOW.',
  'HEADCOUNT: YOU. HEADCOUNT AGAIN: YOU AND FOUR.',
];
const LOW_FLASH_KEY = 'bba.mines.lowFlash';
function readLowFlash() {
  try { const v = localStorage.getItem(LOW_FLASH_KEY); if (v === '1' || v === '0') return v === '1'; } catch { /* private mode */ }
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// The training shaft (server/engine/training-shaft.js): a new miner's first ten clock-ins. One line for the office and
// one for the tunnel, per stretch of the ramp.
const TRAINING_OFFICE = {
  front: 'Your own practice tunnel. The acid is right there when the lift opens.',
  straight: 'Same tunnel, a little longer. Walk straight, fill the bucket.',
  turns: 'Now with a corner or two. It still only goes one way.',
  long: 'Last practice run, a bit farther. After this, the real Shaft 7.',
};
const TRAINING_HINT = {
  front: 'POOL DEAD AHEAD. WALK UP, HOLD MINE.',
  straight: 'ONE STRAIGHT TUNNEL. THE ACID IS AT THE END.',
  turns: 'ONE TUNNEL, A CORNER OR TWO. NO WRONG WAYS.',
  long: 'LAST PRACTICE RUN. A LITTLE FARTHER. STILL NO WRONG WAYS.',
};

/** The day's tier: picks lit for how rough it is (out of five) and its name. */
export function TierBadge({ tier }) {
  const t = tierInfo(tier); if (!t) return null;
  return (
    <span className={`m-tier t${t.tier}`} data-test="mine-tier" aria-label={`Today's dig: ${t.tier} of 5, ${t.name.toLowerCase()}`}>
      <span className="m-picks" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= t.tier ? '' : 'off'}>⛏</i>)}</span>
      <span className="m-tier-name" aria-hidden="true">{t.name}</span>
    </span>
  );
}

const ART = {
  ambushed: String.raw`
      _____
     /     \    tap
    | x   x |  tap
     \  ^  /
      |||||`,
  defeated: String.raw`
    ___________
   | GAME OVER |
   |  ~  .  ~  |
   |___________|`,
  motherlode: String.raw`
        .    *    .
     .  /\  /\  /\   .
   *   /##\/##\/##\     *
      /############\
     /##############\
  __/################\__`,
  aliens: String.raw`
   .-"""-.        ___      ___
  /  o o  \      |o o|    |o o|
  \   ^   /      | - |    | - |
   '-----'      /|___|\  /|___|\
   /|   |\       |$$$|    |   |
  (_|___|_)      /   \    /   \
`,
  diamonds: String.raw`
      _______________
     /_______________\
      ||  <>  <> <> ||
      ||<>  <>  <>  ||
      ||  <>  <>  <>||
     _||____________||_`,
  dud: String.raw`

       ~~~~~~~~~~~~~
     ~~   m u d    ~~
       ~~~~~~~~~~~~~
`,
  normal: String.raw`
         ________
        |  ____  |
        | |~~~~| |
        | |~~~~| |
        |________|
          ACID`,
  fossil: String.raw`
       .-------.
     .'  _   _  '.
    /   (((@)))   \
    |   '-----'   |
     '._________.'`,
};

/** The Bug Gym: what an unruly guide says when it refuses to walk. */
const BALK_LINES = [
  (n) => `${n} STOPS DEAD AND GLARES AT THE WALL.`,
  (n) => `${n} IS NOT TAKING ORDERS RIGHT NOW.`,
  (n) => `${n} FLEXES AT A STALACTITE. GIVE IT A SECOND.`,
  (n) => `${n} REFUSES. THE JUICE IS TALKING.`,
];
/** A tired or juiced guide, in the HUD: how much it drags and its roid rage chance. */
function GymChip({ gym }) {
  const hot = gym.rage >= 0.3;
  return <div className={`m-gym${hot ? ' hot' : ''}`} data-test="mine-gym">{[gym.mineSpeed < 1 ? `TIRED · PACE ${Math.round(gym.mineSpeed * 100)}%` : '', gym.roid > 0 ? 'JUICED' : ''].filter(Boolean).join(' · ')}{gym.rage > 0 ? ` · ROID RAGE ${Math.round(gym.rage * 100)}%` : ''}</div>;
}

export default function Mines() {
  const { me, loading } = useSession();
  const [phase, setPhase] = useState('intro');
  const [shift, setShift] = useState(null);
  const [result, setResult] = useState(null);
  const [sick, setSick] = useState(null); // the partner drank purple acid: its name and what the shift still paid
  const [fused, setFused] = useState(null); // ...on a Heeshee shift: it went into the pick (the Chimera Pickaxe)
  const [err, setErr] = useState('');
  const [starting, setStarting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const exitShift = useRef(null);
  const [sound, setSound] = useState(false);
  const [seenRescue, setSeenRescue] = useState(null);
  const [lecture, setLecture] = useState(null); // server-held quiz, or a local paid-shift farewell
  const [office, setOffice] = useState(null);
  const [officeError, setOfficeError] = useState('');
  const [reload, setReload] = useState(0);
  const [shaft, setShaft] = useState(null); // null = auto ('13' if resuming expedition, else '7')
  const [heardBy, setHeardBy] = useState(null);
  const [retell, setRetell] = useState(false);
  const [postponed, setPostponed] = useState(false);
  const [escort, setEscort] = useState(null);
  const going = office?.shafts.find((s) => s.id === '7');
  const selectedShaftId = shaft || (office?.valley?.resume ? '13' : '7');
  const duty = office?.valley?.duty;
  const care = me && phase === 'intro' && !lecture && office?.valley?.care;
  const sealedOffice = !care && phase === 'intro' && !lecture && !officeError && !starting && me &&
    selectedShaftId === '13' && office?.valley?.open && !office.valley.paid;
  const warning = sealedOffice && office.valley.needsLevelTen;
  const account = sealedOffice && !warning && (retell || (heardBy !== me.id && !heardAccount(me.id)));
  const sendOff = sealedOffice && !warning && !account && !postponed && office.partner && duty && duty.trips >= duty.goal;
  const talking = !!(care || warning || account || sendOff || lecture?.reason === 'early-shift');
  const audio = useRef(null);
  if (!audio.current) audio.current = new MineAudio();
  useEffect(() => {
    if (talking) audio.current.stop();
    else if (phase === 'intro' && sound) audio.current.start();
  }, [talking, phase, sound]);
  // Bunkmeister FM stays on the surface: the shift office, not the mines themselves.
  const insideMine = ['boarding', 'ritual', 'descent', 'valley', 'play'].includes(phase);
  React.useLayoutEffect(() => {
    fm.setInMine(insideMine);
  }, [insideMine]);
  React.useLayoutEffect(() => () => fm.setInMine(false), []);
  const score = useRef(null);
  if (!score.current) score.current = soundscape();
  const officeSound = useRef(false);
  const explicitMute = useRef(null);

  useEffect(() => {
    if (phase !== 'descent' && phase !== 'valley') return;
    const visibility = () => {
      if (document.hidden) {
        audio.current.stop();
        score.current.pause();
      } else if (sound) {
        if (phase === 'descent') audio.current.start();
        score.current.resume();
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [phase, sound]);

  useEffect(() => {
    document.title = 'ACID MINES · SHIFT OFFICE';
    document.body.classList.add('in-mines');
    return () => { document.body.classList.remove('in-mines'); score.current.pause(); audio.current?.dispose(); };
  }, []);
  function showOffice(o) {
    setOffice(o);
    if (o.valley?.rescue) setLecture({ ...o.valley.rescue, reason: 'valley-rescue' });
  }
  useEffect(() => {
    if (!me || phase !== 'intro') return;
    let live = true;
    setOfficeError('');
    api('GET', '/mines/office').then((o) => {
      if (live) showOffice(o);
    }).catch((e) => { if (live) setOfficeError(e.message); });
    return () => { live = false; };
  }, [me?.id, phase, reload]);
  useEffect(() => { if (me) api('GET', '/mines/foreman').then((v) => v?.pending && setLecture(v.pending)).catch(() => {}); }, [!!me]);
  useEffect(() => { if (phase === 'result') rememberMineReceipt(me?.id, result?.shiftId); }, [phase, me?.id, result?.shiftId]);
  function complete(v, toSurface = false) {
    if (v.chimera) { // it drank the purple acid with the Heeshee about: it is the pick now
      rememberMineReceipt(me?.id, v.result?.shiftId);
      setFused({ ...v.chimera, result: v.result || null }); setPhase('chimera'); refreshSession(); return;
    }
    if (v.sick || v.taken) { // whichever way the shift ended, this comes first
      rememberMineReceipt(me?.id, v.result?.shiftId);
      setSick({ name: v.sick || v.taken, taken: !!v.taken, result: v.result || null }); setPhase('sick'); refreshSession(); return;
    }
    if (toSurface && (v.result || Object.hasOwn(v, 'pending'))) {
      rememberMineReceipt(me?.id, v.result?.shiftId);
      refreshSession(); navigate('/'); return;
    }
    if (v.result) {
      setResult(v.result); setPhase('result'); refreshSession();
      if (v.result.foreman) setLecture(v.result.foreman);
    } else if (Object.hasOwn(v, 'pending')) {
      setPhase('intro');
      if (v.pending) {
        const lostLine = v.fossilLost ? (v.fossilLost === 'amber' ? 'That lump of amber in your coat stayed at the bottom of Shaft 13.' : 'That slab of shale in your coat stayed at the bottom of Shaft 13.') : null;
        setLecture(lostLine ? { ...v.pending, lostLine } : v.pending);
      }
    }
  }
  async function quit(toSurface = false) {
    if (leaving) return;
    setLeaving(true);
    try { complete(await api('POST', '/mines/quit', { shiftId: shift?.shiftId }), toSurface); }
    catch (e) { setErr(e.message); }
    finally { setLeaving(false); }
  }
  function leave() {
    if (lecture || starting || leaving) return;
    if (phase === 'play' && shift) return exitShift.current ? exitShift.current() : quit();
    const farewell = phase === 'result' ? paidFarewell(result) : null;
    if (farewell) setLecture(farewell);
    else navigate('/');
  }
  // Unlock while the miner is actually clicking the lift. The punch-clock animation
  // and the WebSocket handshake both finish outside the browser's gesture window.
  function startSound(expedition = false) {
    try {
      if (!audio.current.start()) return false;
      if (phase === 'valley' || phase === 'ritual' || talking) audio.current.stop(); // leave the mine hum underground
      if (expedition) score.current.enable(audio.current.ctx);
      setSound(true);
      return true;
    } catch { return false; }
  }
  function prepareExpedition(ritual = false) {
    officeSound.current = sound;
    if (explicitMute.current == null) {
      try { explicitMute.current = localStorage.getItem('shaft13-muted') === '1'; }
      catch { explicitMute.current = false; }
    }
    if (!explicitMute.current) startSound(!ritual);
    if (ritual) audio.current.stop();
  }
  function toggleSound() {
    if (sound) {
      audio.current.stop();
      score.current.disable();
      setSound(false);
    } else if (!startSound(phase === 'descent' || phase === 'valley')) return;
    explicitMute.current = sound;
    try { localStorage.setItem('shaft13-muted', sound ? '1' : '0'); } catch { /* private mode */ }
  }

  // The other lift has no shift clock, bucket, or mine heartbeat. Only the
  // valley server can admit a traveler or resume an existing expedition.
  const showArrival = useRef(false);
  const leaveTunnel = React.useCallback((firstPunch = false) => {
    showArrival.current = firstPunch;
    audio.current.stop();
    setPhase('valley');
  }, []);
  function travel() {
    prepareExpedition(); // Resume at the saved position.
    leaveTunnel();
  }
  async function evacuate() {
    if (!window.confirm('Evacuate Shaft 13? You’ll lose unbanked catches, supplies, samples and First Acid. Your partner and camp deposits are safe.')) return;
    try {
      await api('POST', '/valley/evacuate', {});
      setOffice(null); setReload(n => n+1);
    } catch (e) { window.alert(e.message); }
  }
  function returnToOffice(rescueId) {
    if (typeof rescueId === 'string') setSeenRescue(rescueId);
    score.current.disable();
    if (sound && officeSound.current) audio.current.start();
    else { audio.current.stop(); setSound(false); }
    setOffice(null); setPhase('intro'); refreshSession();
  }
  function visitOffice(tab) {
    setPostponed(false);
    setShaft(tab);
    setOffice(null);
    setPhase('intro');
  }
  async function returnGuide(enter = false) {
    const duty = office.valley.duty;
    if (!duty || starting) return;
    setPostponed(true);
    if (enter) {
      prepareExpedition(true);
      setEscort(duty.guide);
      setPhase('boarding');
    }
    setStarting(true);
    try {
      await api('POST', '/valley/guide', { partner: duty.guide, bug: duty.home, where: duty.where });
      // A late roster receipt must not pull a player back out of the office.
      if (enter) setPhase(current => current === 'boarding' ? 'ritual' : current);
      else visitOffice('13');
    } catch (e) {
      if (enter) setPhase(current => current === 'boarding' ? 'intro' : current);
      setErr(e.message);
    } finally { setReload(n => n + 1); setStarting(false); }
  }
  function descend() {
    prepareExpedition();
    if (office.valley.visited) { leaveTunnel('cart'); return; }
    setLecture({ reason: 'early-shift' });
  }
  function endLecture() {
    setLecture(null);
    if (lecture.reason === 'paid') navigate('/');
    else if (lecture.reason === 'early-shift') setPhase('descent');
    else if (lecture.reason === 'valley-rescue') { setOffice(null); setReload((n) => n + 1); }
    else if (lecture.reason !== 'heeshee') setPhase('intro');
  }

  async function start(solo = false) {
    if (lecture || starting) return;
    setStarting(true);
    setErr('');
    try {
      const afterShiftId = result?.shiftId || readMineReceipt(me?.id);
      const s = await api('POST', '/mines/start', { rulesVersion: 2, ...(going ? { shaft: going.id } : {}), ...(afterShiftId ? { afterShiftId } : {}), ...(solo === true || office?.heesheeHold?.alone ? { alone: true } : {}) });
      if (s.result || Object.hasOwn(s, 'pending')) { complete(s); return; }
      setShift({ ...s, localStart: Date.now() - (s.serverNow - s.startedAt) });
      setResult(null);
      setPhase('play');
      if (going?.fare) refreshSession(); // the elevator fare just left the bankroll in the header
    } catch (e) {
      if (e.code === 'guide_care') { visitOffice('7'); setReload(n => n + 1); return; }
      if (e.code === 'foreman') { const v = await api('GET', '/mines/foreman').catch(() => null); if (v?.pending) { setLecture(v.pending); return; } }
      setErr(e.message);
    } finally { setStarting(false); }
  }
  async function finish() {
    try {
      const r = await api('POST', '/mines/finish', { shiftId: shift.shiftId });
      complete({ result: r });
      return true;
    } catch (e) {
      if (e.status === 425) return false;
      setErr(e.message); setPhase('intro'); return true;
    }
  }

  if (lecture?.reason === 'early-shift') return <ForemanStory key="tracks" pages={foremanTracks} sound={sound} toggleSound={toggleSound} ctx={audio.current.ctx}
    accept="Follow the tracks" decline="Go back" onAccept={endLecture}
    onDecline={() => { setLecture(null); returnToOffice(); }} />;
  if (warning) return <ForemanStory key="level-ten" pages={foremanWarning} sound={sound} toggleSound={toggleSound} ctx={audio.current.ctx}
    accept="Visit the Barn" decline="Back to Shaft 7"
    onAccept={() => navigate('/barn')} onDecline={() => setShaft('7')} />;
  if (account) return <ForemanStory key="1994" pages={foremanAccount} sound={sound} toggleSound={toggleSound} ctx={audio.current.ctx}
    accept="I’ll find a guide" decline="Leave it sealed"
    onAccept={() => { rememberAccount(me.id); setHeardBy(me.id); setRetell(false); }}
    onDecline={() => { setRetell(false); setShaft('7'); }} />;
  if (sendOff) return <ForemanStory key="send-off" pages={lastWarning(duty.spared)}
    sound={sound} toggleSound={toggleSound} ctx={audio.current.ctx}
    accept={'Ride down with ' + office.partner.name} decline="Stay here" note={duty.homeName + ' returns to the roster.'}
    onAccept={() => returnGuide(true)} onDecline={() => setPostponed(true)} />;
  if (phase === 'boarding') return <ShaftLoading phase={phase} onExit={returnToOffice} />;
  if (phase === 'ritual') return (
    <React.Suspense fallback={<ShaftLoading phase={phase} onExit={returnToOffice} />}>
      <Ritual escort={escort} onDuty={() => { setShaft('7'); returnToOffice(); }} sound={sound} toggleSound={toggleSound} ctx={audio.current.ctx} onExit={returnToOffice} />
    </React.Suspense>
  );
  if (phase === 'descent' || phase === 'valley') return (
    <React.Suspense fallback={<ShaftLoading phase={phase} onExit={returnToOffice} />}>
      {phase === 'descent'
        ? <Shaft13 valley={office.valley} audio={audio.current} score={score.current} sound={sound} toggleSound={toggleSound} onExit={returnToOffice} onTravel={leaveTunnel} />
        : <Valley arrival={showArrival.current} onExit={returnToOffice} sound={sound} audio={score.current} toggleSound={toggleSound} />}
    </React.Suspense>
  );
  return (
    <div className={`mines${lecture ? ' has-foreman' : ''}`}>
      <div className="crt" aria-hidden="true" />
      <div inert={!!lecture} aria-hidden={!!lecture || undefined}>
        <header className="m-top">
          <button className="m-link" disabled={starting || leaving} onClick={leave}>◄ SURFACE</button>
          <span className="m-brand">ACID MINE CO.<span className="m-dim m-shaft"> · {phase === 'play' && shift?.training ? 'TRAINING SHAFT' : (phase === 'play' && office?.shafts.find((s) => s.id === shift?.shaft))?.name || (selectedShaftId === '13' ? 'SHAFT 13' : office?.training ? 'TRAINING SHAFT' : 'SHAFT 7')}</span></span>
          <span className="m-right">
            {me && <span className="m-bank">${me.bankroll.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>}
            <button className="m-link" onClick={toggleSound} aria-pressed={sound}>{sound ? '♪ ON' : '♪ OFF'}<span className="sr-only"> sound</span></button>
          </span>
        </header>
        {err && <div className="m-err" role="alert" onClick={() => setErr('')}>! {err}</div>}
        {phase === 'intro' && officeError && <div role="alert" className="m-err">{officeError} <button className="m-link" onClick={() => setReload((n) => n + 1)}>RETRY OFFICE</button></div>}
        {care && <GuideCare key={care.id + care.stage} care={care} bankroll={me.bankroll} ctx={sound ? audio.current.ctx : null}
          busy={starting} onSolo={() => start(true)} onRefresh={patient => {
            if (patient) setOffice(o => ({ ...o, valley: { ...o.valley, care: patient } }));
            else { visitOffice('7'); setReload(n => n + 1); }
          }} />}
        {phase === 'intro' && !care && <Intro me={me} loading={loading} covered={!!(lecture || err || officeError)} audio={sound ? audio.current : null} onStart={start} starting={starting} office={office} shaft={selectedShaftId} onShaft={tab => { setPostponed(false); setShaft(tab); }} onOffice={showOffice} onReturnGuide={() => returnGuide()} onRetell={() => setRetell(true)} onReadyGuide={() => setPostponed(false)} onRitual={() => { setEscort(null); prepareExpedition(true); setPhase('ritual'); }} onDescend={descend} onTravel={travel} onEvacuate={evacuate} />}
        {phase === 'play' && shift && <Shift key={shift.shiftId} shift={shift} me={me} audio={audio.current} sound={sound} onFinish={finish} onQuit={quit} onComplete={complete} exitShift={exitShift} onLeaving={setLeaving} />}
        {phase === 'sick' && sick && <Sick sick={sick} />}
        {phase === 'chimera' && fused && <ChimeraFused c={fused} onBack={() => { setFused(null); setPhase('intro'); }} />}
        {phase === 'result' && result && <Result r={result} ctx={sound && !lecture ? audio.current.ctx : null} onOffice={() => visitOffice('13')} onAgain={() => result.guideTrip?.trips === 3 || office?.valley?.care ? visitOffice('7') : start()} onLeave={leave} starting={starting} fare={going?.fare} />}
      </div>
      {lecture?.reason === 'valley-rescue' && seenRescue !== lecture.id
        ? <Rescue key={lecture.id} cause={lecture.cause} onDone={() => setSeenRescue(lecture.id)} />
        : lecture && <Foreman key={lecture.id} pending={lecture} sound={sound} onDone={endLecture} />}
    </div>
  );
}

/** Once a day the Foreman's nephew works a shift for whoever hired him at the General Store. */
function Nephew({ hired }) {
  const [state, setState] = useState(hired), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const send = async () => {
    setBusy(true); setErr('');
    try { setState((await api('POST', '/mines/nephew')).nephew); refreshSession(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="m-nephew">
      {state.ready ? <button className="m-btn ghost" disabled={busy} onClick={send} data-test="nephew-send">[ SEND THE NEPHEW ]</button>
        : <p className="m-dim" data-test="nephew">THE NEPHEW BROUGHT BACK ${state.today.amount}. {state.today.line}</p>}
      {state.days > 0 && <details className="m-dim" data-test="nephew-record">
        <summary>HIS RECORD · {state.days} {state.days === 1 ? 'DAY' : 'DAYS'} · ${state.total.toLocaleString('en-US')}</summary>
        <p>BEST DAY ${state.best}{state.raise ? ` · RAISE +$${state.raise} A DAY` : ''}</p>
        <p>{Object.entries(state.tally).map(([name, n]) => `${name} ${n}`).join(' · ')}</p>
      </details>}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}

const PART_BLURB = {
  lamp: '🔦 LAMP EYE (PEEKS POOL)',
  plunger: '🪠 PLUNGER ARM (DRY POOL FIX)',
  hoist: '🏗️ HOIST CLAW (RETIRED)',
  drill: '🛠️ DRILL ARM (+10% ACID PAY)',
};

function Intro({ me, loading, covered, audio, onStart, starting, office, shaft, onShaft, onOffice, onReturnGuide, onRetell, onReadyGuide, onRitual, onDescend, onTravel, onEvacuate }) {
  const units = office?.capacity || 100;
  // Signed out: the sign-in form takes the place of the orientation, so the page still fits one screen.
  const [signing, setSigning] = useState(false);
  const [brief, setBrief] = useState('orientation');
  const [sealedTap, setSealedTap] = useState(0);
  const [locker, setLocker] = useState(null);
  const allShafts = office?.shafts || [];
  const shaft13 = allShafts.find((s) => s.id === '13');
  const valley = office?.valley;
  const is13 = shaft === '13';
  const shaft13Open = !!valley?.open;
  const owes = shaft13Open && !valley.paid;
  const closed = valley?.open === false;
  const sealed = closed && !valley.resume;
  const showPayroll = sealed && !loading && !covered && !starting;
  const signal = usePayrollSignal(showPayroll ? me?.id : null, is13, audio);
  const training = office?.training, trainingStep = training && trainingTier(training.trip);
  if (signing && !me) {
    return (
      <main className="m-intro m-intro-signin">
        <section className="m-box">
          <h2>&gt; PAYROLL OFFICE</h2>
          <p>Sign in so payroll knows where to send your money.</p>
          <SignIn compact next="/mines" />
          <button className="m-link" onClick={() => setSigning(false)}>◄ BACK TO ORIENTATION</button>
        </section>
      </main>
    );
  }
  const p = office?.partner;
  const duty = valley?.duty;
  const dutyLine = duty && p && (
    <div className="m-duty" data-test="guide-duty">
      <span>{p.name} · {duty.trips}/{duty.goal} full buckets together · 100/100</span>
      <button type="button" className="m-link" disabled={starting} onClick={onReturnGuide} data-test="guide-return">
        Switch back to {duty.homeName} · {p.name} to {duty.where === 'farm' ? 'GFR Farms' : 'Barn'}
      </button>
    </div>
  );
  const partnerStrip = p && !office?.heesheeHold?.alone && (
    <div className="m-partner" data-test="mine-partner">
      <span><button type="button" className="m-link" onClick={() => navigate(`/barn?tab=gear${p.id ? `&bug=${p.id}` : ''}`)}>★ {p.name}</button> Lv {p.level} · {p.sick ? <button type="button" className="m-link" onClick={() => navigate('/barn/center')}>DYING (BUG CENTER ►)</button> : p.taken ? <button type="button" className="m-link" onClick={() => navigate('/barn/center')}>COLLECTED (BUG CENTER ►)</button> : p.fainted ? <button type="button" className="m-link" onClick={() => navigate('/barn/center')}>FAINTED (BUG CENTER ►)</button> : `HP ${p.hp}/${p.maxHp}`}</span>
      {p.part && <span>{PART_BLURB[p.part] || p.part.toUpperCase()}</span>}
      {p.lunch && <span>🍱 +{p.lunch.heal}% HP LUNCH</span>}
      {(p.jars > 0 || p.heals > 0) && <span>{p.jars > 0 ? `🫙 ×${p.jars}` : ''}{p.jars > 0 && p.heals > 0 ? ' · ' : ''}{p.heals > 0 ? `✚ ×${p.heals}` : ''}</span>}
      {p.rage > 0 && <span className="m-rage-warn">💉 ROID RAGE {Math.round(p.rage * 100)}%</span>}
    </div>
  );
  const shaft7Sub = valley?.resume ? 'PAUSED · EXPEDITION ACTIVE' : 'ACID SHIFT · FREE';
  const shaft13Sub = closed ? shaft13?.status || SHAFT_13_SEALED_TAG
    : owes ? 'THE PYRAMID · SEALED' : valley?.resume ? 'EXPEDITION IN PROGRESS' : 'THE EARLY SHIFT · OFF THE CLOCK';
  return (
    <main className={`m-intro${office?.today && !is13 && !training ? ' has-today' : ''}${is13 ? ' is-13' : ''}`} data-test="mine-intro">
      <div className="hazard-bar" />
      <h1 className="m-title glitch" data-text="THE ACID MINES">THE ACID MINES</h1>
      <p className="m-sub">NOW HIRING · ALL SHIFTS · NO EXPERIENCE · NO QUESTIONS</p>
      <section className={`m-deck${is13 ? ' is-13' : ''}${is13 && shaft13Open ? ' is-open' : ''}`} data-test="mine-deck">
        <div className="m-shaft-picker" role="tablist" aria-label="Choose a shaft">
          <button
            id="m-shaft-tab-7"
            type="button"
            role="tab"
            aria-selected={!is13}
            aria-controls="m-shaft-panel"
            data-test="mine-shaft-7"
            className={`m-shaft-tab${!is13 ? ' on' : ''}`}
            onClick={() => { setSealedTap(0); onShaft('7'); }}
          >
            <span className="m-shaft-name">{training ? 'TRAINING' : 'SHAFT 7'}</span>
            <span className="m-shaft-sub">{training ? `TRIP ${training.trip} OF ${training.of}` : shaft7Sub}</span>
          </button>
          <button
            id="m-shaft-tab-13"
            type="button"
            role="tab"
            aria-selected={is13}
            aria-controls="m-shaft-panel"
            data-test="mine-shaft-13-tab"
            className={`m-shaft-tab is-13${closed ? ' is-sealed' : shaft13Open ? ' is-open' : ''}${is13 ? ' on' : ''}${signal ? ' is-punching' : ''}`}
            onClick={() => onShaft('13')}
          >
            <span className="m-shaft-name">SHAFT 13</span>
            {sealed && <span className="m-shaft-lamp" aria-hidden="true" />}
            <span className="m-shaft-sub" aria-live="polite">{signal ? '1 STILL CLOCKED IN' : shaft13Sub}</span>
          </button>
        </div>
        <div
          id="m-shaft-panel"
          className={`m-shaft-panel${is13 ? ' is-13' : ''}${is13 && shaft13Open ? ' is-open' : ''}`}
          role="tabpanel"
          aria-labelledby={`m-shaft-tab-${is13 ? '13' : '7'}`}
          data-test="mine-shaft-panel"
        >
          {!is13 ? (
            <>
              {training && (
                <div className="m-training" data-test="mine-training">
                  <p className="m-training-lead">{TRAINING_OFFICE[trainingStep]}</p>
                  <ol className="m-training-trips" aria-label={`Training trip ${training.trip} of ${training.of}`}>
                    {Array.from({ length: training.of }, (_, i) => <li key={i} className={i + 1 < training.trip ? 'done' : i + 1 === training.trip ? 'now' : ''} />)}
                  </ol>
                </div>
              )}
              {office?.today && !training && (
                <div className="m-today" data-test="mine-today">
                  <span className="m-dim">TODAY'S DIG</span><TierBadge tier={office.today.tier} />
                  <span className="m-dim"><span className="m-blurb">{tierInfo(office.today.tier).blurb} </span>{office.today.pay > 1 ? <><span className="m-pay-word">HAZARD </span>PAY ×{office.today.pay}</> : <span className="m-pay-word">STANDARD PAY</span>}</span>
                </div>
              )}
              <p className="m-shaft-meta" data-test="mine-shaft-7-info">
                <span>FREE RIDE</span>
                <span>{units.toLocaleString('en-US')}u BUCKET</span>
                <span>PAID SHIFT</span>
                {office?.extractionRate > 5 && <span>{office.extractionRate}u/s</span>}
                {office?.lamp && <span>HEADLAMP</span>}
              </p>
              <div className="m-go">
                {office?.heesheeHold && <p className="m-dim m-heeshee-hold" role="status" data-test="mine-heeshee-hold">{office.heesheeHold.line}</p>}
                {me && office?.evolveReady && <p className="m-evolve-ready" role="status" data-test="mine-evolve-ready">{clockInLine(office.evolveReady, p?.level)}</p>}
                {office?.chimera && <p className="m-chimera-office" data-test="mine-chimera" style={{ '--chimera-vein': office.chimera.tint?.vein, '--chimera-eye': office.chimera.tint?.eye }}><b>⛏ CHIMERA PICKAXE</b> · {String(office.chimera.name).toUpperCase()} LIVES IN IT · {CHIMERA_MINE_MULT}× MINING · LUNGE</p>}
                {partnerStrip}
                {dutyLine}
                {loading ? null : me
                  ? <button className="m-btn" data-test="mine-clock-in" disabled={starting || !!valley?.resume} onClick={onStart}>{office?.heesheeHold?.alone ? '[ CLOCK IN ALONE ]' : training ? '[ CLOCK IN · TRAINING ]' : '[ CLOCK IN · SHAFT 7 ]'}</button>
                  : <div className="m-signin"><button className="m-btn" data-test="mine-clock-in" onClick={() => setSigning(true)}>[ SIGN IN TO CLOCK IN ]</button><span className="m-dim">Sign in so payroll knows where to send your money.</span></div>}
                {me && valley?.resume && <span className="m-early-reason">Finish or evacuate your Shaft 13 expedition first.</span>}
                {me && office?.nephew && <Nephew hired={office.nephew} />}
              </div>
            </>
          ) : (
            <>
              <div className="m-mystery" data-test="mine-shaft-13-hints">
                <div className="m-s13-head">
                  <span className="m-s13-tag">{closed ? 'SEALED \'94' : owes ? 'THE PYRAMID' : valley?.resume ? 'EXPEDITION ACTIVE' : 'THE EARLY SHIFT'}</span>
                  <span className="m-s13-status">{closed ? shaft13Sub : owes ? 'BONDED GUIDE · LV 10+' : 'OFF THE CLOCK · NO BUCKET'}</span>
                </div>
                <p className="m-mystery-lead">
                  {owes ? duty ? (duty.trips >= duty.goal ? 'Your guide knows the way home. The Foreman wants a word.' : 'Fill the bucket to 100/100 with your guide in Shaft 7.')
                    : 'Five full buckets in Shaft 7. Same guide every time.' : !closed
                    ? 'Bring a healthy partner. Catches to camp. First Acid to the cart.'
                    : 'Bricked up in \'94. Payroll won\'t say what the last crew actually built down there.'}
                </p>
                {sealed && (
                  <div className="m-timecard" data-test="mine-shaft-13-payroll">
                    <span>PAYROLL · COUNTY INSPECTOR</span>
                    <span>IN <b>AUG ’94</b></span>
                    <span>OUT <b>—</b></span>
                  </div>
                )}
                {closed && sealedTap > 0 && (
                  <p className="m-sealed-note" role="status" data-test="mine-shaft-13-note">{SHAFT_13_SEALED_LINES[(sealedTap - 1) % SHAFT_13_SEALED_LINES.length]}</p>
                )}
              </div>
              <div className={`m-go${shaft13Open ? ' m-early-shift' : ''}`}>
                {shaft13Open && partnerStrip}
                {loading || (me && !valley) ? null : !me ? (
                  <div className="m-signin">
                    <button className="m-btn" data-test="mine-clock-in" onClick={() => setSigning(true)}>[ SIGN IN TO CLOCK IN ]</button>
                    <span className="m-dim">Sign in so payroll knows where to send your money.</span>
                  </div>
                ) : owes && duty ? (
                  <>
                    {dutyLine}
                    {duty.trips < duty.goal ? <button type="button" className="m-btn" onClick={() => onShaft('7')}>[ GO TO SHAFT 7 ]</button>
                      : <button type="button" className="m-btn" data-test="guide-enter" onClick={onReadyGuide} disabled={starting}>[ TALK TO THE FOREMAN ]</button>}
                  </>
                ) : owes ? (
                  <>
                    <button type="button" className="m-btn" data-test="mine-pyramid" onClick={onRitual}>[ CHOOSE A GUIDE ]</button>
                    {valley.reason && <span className="m-early-reason">{valley.reason}</span>}
                  </>
                ) : shaft13Open && valley.resume ? (
                  <>
                    <button className="m-btn" disabled={starting || !valley.eligible} data-test="mine-resume-valley" onClick={onTravel}>[ CLOCK IN · RESUME EXPEDITION ]</button>
                    {valley.reason && <span className="m-early-reason">{valley.reason}</span>}
                    <button className="m-link" onClick={onEvacuate}>Evacuate · lose unbanked haul</button>
                  </>
                ) : shaft13Open ? (
                  <>
                    <button type="button" className="m-btn" disabled={starting || (valley.visited && !valley.eligible)} data-test="mine-shaft-13"
                      onClick={() => valley.locker.saved ? onDescend() : setLocker('enter')}>{valley.visited ? '[ RIDE TO CAMP ► ]' : '[ CLOCK IN · THE EARLY SHIFT ]'}</button>
                    {valley.eligible && p?.jars === 0 && <button type="button" className="m-link" onClick={() => navigate('/store')}>{valley.surveyJar ? 'Survey jar included' : valley.countyJar ? 'County jar included' : 'No jars'} · General Store ►</button>}
                    {!valley.eligible && <span className="m-early-reason">{valley.reason}</span>}
                  </>
                ) : (
                  <>
                    <button type="button" className="m-btn m-btn-sealed" data-test="mine-shaft-13-sealed" disabled>[ SHAFT 13 SEALED ]</button>
                    <button type="button" className="m-btn ghost m-btn-knock" data-test="mine-shaft-13-knock" onClick={() => setSealedTap((n) => n + 1)}>[ KNOCK ON THE MASONRY ]</button>
                    {valley?.resume && <button className="m-link" onClick={onEvacuate}>Evacuate Shaft 13 · lose unbanked haul</button>}
                  </>
                )}
                {me && shaft13Open && <button type="button" className="m-link" data-test="mine-locker"
                  aria-haspopup="dialog" onClick={() => setLocker('edit')}>Miner locker ►</button>}
              </div>
            </>
          )}
        </div>
      </section>
      {me && shaft13Open && locker && <MinerLocker key={me.id} id={me.id} locker={valley.locker}
        onUpdate={updated => onOffice({ ...office, valley: { ...valley, locker: updated } })}
        entering={locker === 'enter'} onCancel={() => setLocker(null)} onDone={(updated) => {
          setLocker(null);
          if (updated) onOffice({ ...office, valley: { ...valley, locker: updated } });
          if (locker === 'enter') onDescend();
        }} />}
      <div className={`m-brief${is13 ? ' is-13' : ''}${is13 && shaft13Open ? ' is-open' : ''}`} data-test="mine-brief">
        <div className="m-brief-tabs" role="tablist" aria-label="Shift brief">
          <button type="button" role="tab" className={brief === 'orientation' ? 'on' : ''} aria-selected={brief === 'orientation'} data-test="mine-brief-orientation" onClick={() => setBrief('orientation')}>{is13 ? 'SHAFT 13 NOTES' : 'SHIFT ORIENTATION'}</button>
          <button type="button" role="tab" className={brief === 'down' ? 'on' : ''} aria-selected={brief === 'down'} data-test="mine-brief-down" onClick={() => setBrief('down')}>WHAT'S DOWN THERE</button>
        </div>
        {!is13 ? (
          <div className="m-cols">
            <section className={`m-box${brief === 'orientation' ? ' on' : ''}`} data-test="mine-orientation">
              <h2>&gt; SHIFT ORIENTATION</h2>
              <ol>
                <li>Descend. <span className="m-dim">WASD / arrows · Shift to run · phones: stick to walk, hold ◂/▸ to turn, drag to look. TILT for motion; Recenter / Use touch to switch.</span></li>
                <li>Follow the clicks. Closer is faster; face the right tunnel for a boost.</li>
                <li>Hold <b>MINE</b> at a wet pool. Drain it, then follow the clicks. Farther from the lift is richer.</li>
                <li>One bucket. {units.toLocaleString('en-US')} units. Clock out anytime, or fill it for automatic pay.</li>
                <li>A hatched barn bug leads you to the glow. Knocked out? Take it to the <b>Bug Center</b> in the Barn. Fight damage stays until patched up with snacks or at the Bug Center.</li>
                <li><b>Shared shafts.</b> From behind: <b>X</b> or <b>Assassinate</b> for their acid and up to $100. Face to face: <b>Challenge</b> for a 1v1, 2v2 or 3v3 bug battle. Need a day-old account and three finished shifts. Guests and the lift are protected.</li>
              </ol>
              <p className="m-dim">Acid is ready when you find it. Payroll weighs the bucket when you finish.</p>
            </section>
            <section className={`m-box${brief === 'down' ? ' on' : ''}`} data-test="mine-down-there">
              <h2>&gt; WHAT'S DOWN THERE</h2>
              <ul className="m-finds">
                <li><b>ACID.</b> Buckets of it. This is the job.</li>
                <li><b>MUD.</b> Some days it is just mud.</li>
                <li><b>???</b> Old-timers whisper about a motherlode, a well full of something shiny, and things that are not from here.</li>
              </ul>
              <p className="m-dim">Nobody knows the odds. Payroll will not say. Every shift pays something.</p>
              {me && <button className="m-link" onClick={() => navigate('/store')}>FASTER TOOLS & HEADLAMPS: GENERAL STORE ►</button>}
            </section>
          </div>
        ) : (
          <div className="m-cols">
            <section className={`m-box${brief === 'orientation' ? ' on' : ''}`} data-test="mine-orientation">
              <h2>&gt; SHAFT 13 NOTES</h2>
              <ol data-test="mine-harm">
                {owes && <li><b>Only a full bucket counts toward the five.</b> <button className="m-link" data-test="story-replay" onClick={onRetell}>Talk to the Foreman</button></li>}
                <li><b>Off the clock.</b> No shift timer, no bucket, and no payroll quota.</li>
                <li><b>Bring a healthy partner bug.</b> Whatever is past the bend, you do not go alone.</li>
                <li><b>The '94 seal.</b> Most of the old binder was shredded. Payroll kept the county inspector’s last timecard.</li>
              </ol>
              <p className="m-dim">The county still lists his lunch break as unpaid.</p>
            </section>
            <section className={`m-box${brief === 'down' ? ' on' : ''}`} data-test="mine-down-there">
              <h2>&gt; WHAT'S DOWN THERE</h2>
              <ul className="m-finds">
                {!owes && <li><b>THE '94 PROJECT.</b> The crew built something heavy at the bottom of the shaft in '94. Two weeks later, the company bricked the whole level shut.</li>}
                <li><b>THE INSPECTOR.</b> Clocked in August 3, 1994. Never clocked out. The company blamed the wiring.</li>
                <li><b>STRANGE BUGS.</b> Old-timers swear the things past the bend aren't in the regular Bugdex — and shouldn't still be walking around.</li>
                <li><b>???</b> The last requisition was for a pair of sunglasses. Underground.</li>
              </ul>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

const DRY_LINES = [
  'DRY. SOMEONE GOT HERE FIRST, OR NOBODY EVER DID.',
  'A CRATER AND A SMELL. THE ACID MOVED ON.',
  'THE FOREMAN SAYS THE VEIN IS "MIGRATORY." HE SAYS IT LIKE THAT.',
  'EMPTY. THE CLICKS ARE COMING FROM DEEPER IN.',
  'DRIED UP. YOUR BUCKET JUDGES YOU.',
  'NOTHING BUT DAMP ROCK. KEEP WALKING.',
];

function Shift({ shift, me, audio, sound, onFinish, onQuit, onComplete, exitShift, onLeaving }) {
  const bucketShift = shift.rulesVersion === 2;
  const canvas = useRef(null);
  const sceneRef = useRef(null);
  const [moment, setMoment] = useState(false);
  const momentBlocked = useRef(false);
  const momentSpent = useRef(false); // the moment has been on screen: this shift never plans it again
  const client = useRef(null);
  const [bucket, setBucket] = useState(shift);
  const bucketRef = useRef(shift);
  const [mineError, setMineError] = useState(null);
  const errorRef = useRef(null);
  const [clockingOut, setClockingOut] = useState(false);
  const closing = useRef(false);
  const [near, setNear] = useState(false);
  const [bars, setBars] = useState(1);
  const geiger = useRef({ bars: 1, facing: 0 });
  // The tamperers: whether they have hold of you, and the wrecked geiger's chase (decoy, where it has been, how many hops).
  const tamperHeld = useRef(false);
  const wreck = useRef({ on: false, decoy: null, trail: [], hops: 0, flutterAt: 0, shoves: 0 });
  const [tamperFx, setTamperFx] = useState('');
  const [tamperHit, setTamperHit] = useState(0);
  const [wrecked, setWrecked] = useState(false);
  const [legacyProgress, setProgress] = useState(0);
  const progress = bucketShift ? bucket.collected / bucket.capacity : legacyProgress;
  const [holding, setHolding] = useState(false);
  const holdingRef = useRef(false);
  const drillSaid = useRef(false);
  const [mapOpen, setMapOpen] = useState(false);
  const mapRef = useRef(false), mapButton = useRef(null);
  const hold = value => { if (value && tamperHeld.current) return; if (value) stopDance(); holdingRef.current = value; setHolding(value); };
  // v89: dances. Cosmetic only: the server passes the id on to the other miners and nothing else reads it.
  const [dance, setDance] = useState(null);
  const danceRef = useRef(null);
  const [picker, setPicker] = useState(false);
  const pickerRef = useRef(false);
  const showPicker = (v) => { pickerRef.current = v; setPicker(v); if (v) { showBugMenu(false); setHealMenu(false); } };
  // The BUG menu and the guide it talks to (made with the scene, below).
  const [bugMenu, setBugMenu] = useState(false), [bugOrder, setBugOrder] = useState('acid');
  const bugMenuRef = useRef(false), guideRef = useRef(null);
  const showBugMenu = (v) => { bugMenuRef.current = v; setBugMenu(v); if (v) { pickerRef.current = false; setPicker(false); setHealMenu(false); } };
  const giveOrder = (id) => {
    showBugMenu(false);
    const order = BUG_ORDERS.find((o) => o.id === id), guide = guideRef.current;
    if (stolenRef.current || guide?.state === 'stolen') {
      setLine(HEESHEE_GONE); setStatus(HEESHEE_GONE);
      api('POST', '/mines/bug/order', { shiftId: shift.shiftId, order: id, rulesVersion: 2 }).catch(() => {});
      return;
    }
    if (order && guide?.order(id)) { setBugOrder(id); setLine(order.line((shift.bug?.name || 'Your bug').toUpperCase())); }
  };
  const canFightWild = useRef(!!shift.bug && !shift.bugStolen);
  // A wild bug within reach: the miner is asked before anything starts, and picks which bug goes in. It waits meanwhile.
  const [wildAsk, setWildAsk] = useState(null);
  const wildAskRef = useRef(null), wildActs = useRef(null), wildBugs = useRef([]);
  const [stickIntro, setStickIntro] = useState(null);
  const stickIntroRef = useRef(null);
  function stopDance() {
    if (!danceRef.current) return;
    danceRef.current = null; setDance(null); sceneRef.current?.stopDance(); audio?.danceBeat(false);
  }
  function startDance(id) {
    const d = DANCE_BY_ID[id]; showPicker(false);
    if (!d || !sceneRef.current || battleRef.current || doomRef.current || mapRef.current || done.current) return;
    if (holdingRef.current) { holdingRef.current = false; setHolding(false); client.current?.stop().catch(() => {}); }
    keys.clear();
    sceneRef.current.startDance(id);
    if (danceRef.current !== id) setLine(d.line);
    danceRef.current = id; setDance(id); audio?.danceBeat(true);
    pvp.current?.beat();
  }
  const release = () => { hold(false); client.current?.stop().catch(() => {}); };
  const [elapsed, setElapsed] = useState(0);
  const [purple, setPurple] = useState(false); // the partner has found the purple acid; the shift ends a few seconds on
  const purpleRef = useRef(false);
  // A fainted bug stays home until the Bug Center heals it (and the Foreman lends you Gerald if you meet someone).
  const training = trainingTier(shift.training);
  const [line, setLine] = useState(shift.bugStolen ? HEESHEE_GONE : shift.bugFainted ? `${String(shift.bugFainted.name).toUpperCase()} IS FAINTED AND STAYED IN THE BARN. THE BUG CENTER HAS A BED FOR IT.` : training ? TRAINING_HINT[training] : LINES[shift.seed % LINES.length]);
  const [status, setStatus] = useState(shift.bugStolen ? HEESHEE_GONE : 'FIND THE ACID POOL');
  const [stolen, setStolen] = useState(!!shift.bugStolen);
  const stolenRef = useRef(!!shift.bugStolen);
  // The guide knocked out (at clock-in, or in a fight since): it stays off the job until it is healed. Heal items carried
  // from the General Store go on it from the HUD (POST /shop/use); none of them wakes a fainted one.
  const [guideOut, setGuideOut] = useState(!!shift.bugFainted);
  const guideOutRef = useRef(!!shift.bugFainted);
  const [guideHp, setGuideHp] = useState(shift.bug?.maxHp ? { hp: shift.bug.hp, maxHp: shift.bug.maxHp, health: shift.bug.health } : null);
  const guideHpRef = useRef(guideHp);
  const [kit, setKit] = useState([]);
  const [healMenu, setHealMenu] = useState(false);
  const healBusy = useRef(false);
  const takeKit = (v) => setKit((v?.items || []).filter((x) => x.use === 'heal' && v.own?.[x.id] > 0).map((x) => ({ id: x.id, name: x.name, emoji: x.emoji, hp: x.hp, have: v.own[x.id] })));
  const [friendshipOn, setFriendshipOn] = useState(false);
  useEffect(() => {
    if (shift.bug && !shift.bugStolen) api('GET', '/shop').then((v) => {
      takeKit(v);
      setFriendshipOn(!v.noGags);
    }).catch(() => {});
  }, []);
  const faintGuide = () => {
    if (guideOutRef.current) return;
    guideOutRef.current = true; setGuideOut(true); setHealMenu(false);
    guideRef.current?.faint(); bugMenuRef.current = false; setBugMenu(false);
    setLine(`${String(shift.bug?.name || 'YOUR BUG').toUpperCase()} FAINTED. NO HELP FROM IT DOWN HERE TILL THE BUG CENTER SEES IT.`);
  };
  const applyHeal = async (id) => {
    if (healBusy.current) return;
    healBusy.current = true; setHealMenu(false);
    try {
      const r = await api('POST', '/shop/use', { id }); takeKit(r);
      if (r.healed) setGuideHp({ hp: r.healed.hp, maxHp: r.healed.maxHp, health: r.healed.health });
      const item = kit.find((x) => x.id === id);
      setLine(`${String(shift.bug?.name || 'YOUR BUG').toUpperCase()} ${item?.id === 'heal-jerky' ? 'CHEWS' : 'DOWNS'} THE ${String(item?.name || 'IT').toUpperCase()}. HP ${r.healed?.hp}/${r.healed?.maxHp}.`);
    } catch (e) { setLine(String(e.message || 'THAT DID NOT WORK.').toUpperCase()); }
    finally { healBusy.current = false; }
  };
  const done = useRef(false);
  const [maze] = useState(() => ({ ...shiftMaze(shift) })); // v79: the day's tier decides the size and the cave-ins. A copy: shiftMaze keeps the one it built, and this page moves `pool` as the vein goes on (grid and dist are shared and never written)
  const tier = tierInfo(shift.tier);
  // v79: acid worms (none on the easy days). They hold off while acid is in reach, in a battle or behind the door.
  // After a second on your goggles they drink from the bucket (the server decides how much).
  const swarm = useRef(null); if (!swarm.current) swarm.current = new WormSwarm(tierInfo(shift.tier ? (shift.shaft && shift.shaft !== '7' ? Math.min(5, Math.max(3, shift.tier + 1)) : shift.tier) : null));
  const [worms, setWorms] = useState([]);
  const [cutting, setCutting] = useState([]);
  const nearRef = useRef(false);
  const pendingSlash = useRef([]); // ids cut locally, waiting for the heartbeat to confirm
  const cutWorm = useRef(null);
  cutWorm.current = (id, angle = -0.6) => {
    const w = swarm.current.slash(id); if (!w) return;
    setWorms([...swarm.current.worms]); setCutting((c) => [...c, { w, angle }]); audio?.slash();
    setTimeout(() => setCutting((c) => c.filter((x) => x.w.id !== w.id)), 700);
    if (swarm.current.cuts % 3 === 1) setLine(CUT_LINES[swarm.current.cuts % CUT_LINES.length]);
    if (bucketShift) { pendingSlash.current.push(w.id); pvp.current?.beat(); }
  };
  const [eggLocation] = useState(() => eggSpot(maze, shift.seed)); // worked out once, not on every render
  const [chain] = useState(() => veinChain(maze, shift.seed));
  const vein = useRef(null); if (!vein.current) vein.current = new VeinTracker();
  const mapPools = () => bucketShift ? bucketRef.current.pools : chain.map((p, i) => ({ ...p, id: `legacy-${i}`, quantity: null, remaining: i === 0 && vein.current.flowing ? 1 : 0 }));
  const explored = useRef(null);
  if (!explored.current) explored.current = readExploration(me?.id, shift.shiftId, maze.grid, mapPools(), undefined, shift.wilds);
  const saveChart = () => rememberExploration(me?.id, shift.shiftId, explored.current);
  const chartPosition = () => {
    const s = sceneRef.current;
    return s ? { x: s.pos.x / TILE, y: s.pos.y / TILE, yaw: s.yaw } : { ...maze.start, yaw: -maze.facing - Math.PI / 2 };
  };
  const chart = () => {
    const pos = chartPosition();
    if (revealExploration(explored.current, maze.grid, pos.x, pos.y, mapPools(), bucketShift ? bucketRef.current.currentPoolId : 'legacy-0')) saveChart();
  };
  const dreadEl = useRef(null);
  const visitorHere = useRef(false);
  const [visitor, setVisitor] = useState(false);
  const [doorNear, setDoorNear] = useState(false);
  const [liftNear, setLiftNear] = useState(false);
  const surfaceExit = useRef(false);
  const [doom, setDoom] = useState(false);
  const doomRef = useRef(false);
  const soundWas = useRef(false);
  // The Doors of Durin (moria.js): 'closed' or 'open' when you stand at them, and their own sound. Closed, they say
  // nothing: stand close and type the word straight on the keyboard.
  const [moriaNear, setMoriaNear] = useState(false);
  const moriaNearRef = useRef(false);
  const [moriaHear, setMoriaHear] = useState(false);
  const moriaHearRef = useRef(false); // close enough to the closed Doors that they hear the keyboard
  const [moriaTouch, setMoriaTouch] = useState(() => isTouchMoriaEnv());
  const [moriaSpeakOpen, setMoriaSpeakOpen] = useState(false);
  const [moriaWord, setMoriaWord] = useState('');
  const [moriaKb, setMoriaKb] = useState(0);
  const moriaKeys = useRef(null); if (!moriaKeys.current) moriaKeys.current = createMellonListener();
  const moriaTyped = useRef(null); // touch-only input for speaking the password on mobile
  const moriaAudio = useRef(null);
  const [moriaBugGone, setMoriaBugGone] = useState(false); // the goblins took it down the well; it stays gone
  const moriaBugGoneRef = useRef(false);
  const inMoriaRef = useRef(false); // inside the Mines of Moria (any of its rooms): the heartbeat tells the server, which hides this miner from everyone else in the tunnels
  const [eggNear, setEggNear] = useState(false);
  const [carryingFossil, setCarryingFossil] = useState(shift.fossil?.carried ? shift.fossil.kind : null);
  // The old-timers (server/npcMiners.js): the one you're facing, what they last said, and the smokes you've pocketed.
  const [npcAt, setNpcAt] = useState(null); // { id, name, title, hits, hitAt, upAt, smokes, say, hello }
  const npcRef = useRef(null), npcBusy = useRef(false), npcSwing = useRef(0), npcSeq = useRef(0), npcActs = useRef(null), npcSeenRef = useRef(null);
  const [smokes, setSmokes] = useState(shift.smokes || 0);
  // Chasing the Heeshee Mazode for your bug (server/mazodeChase.js): its latest word, the route it runs, and the calls.
  const [mazode, setMazode] = useState(null);
  const mazodeRef = useRef(null), mazodeRoute = useRef(shift.mazode?.route || null), mazodeActs = useRef(null);
  // SWING lights up while a swing would land on the Heeshee: the same check the swing itself uses (scene.heesheeInReach).
  const [mazodeReach, setMazodeReach] = useState(false);
  const mazodeReachRef = useRef(false);
  const eggRef = useRef(shift.egg ? 'there' : null); // there | taking | taken | gone
  const grabEgg = useRef(null);
  const [tiltActive, setTiltActive] = useState(false);
  const tiltActiveRef = useRef(false);
  const keys = useRef(new Set()).current;
  // Horror Night: the shift was stamped at clock-in (shift.horror). Starts normal; the lights go at lightsOutMs.
  const horror = shift.horror || null;
  const [dark, setDark] = useState(false);
  const darkRef = useRef(false);
  const [banner, setBanner] = useState(false);
  const [scare, setScare] = useState(0);
  const [ambushFlash, setAmbushFlash] = useState(false);
  const scareRef = useRef(0);
  const [lowFlash, setLowFlash] = useState(readLowFlash);
  const lowFlashRef = useRef(lowFlash);
  const crewRef = useRef(null);
  const gate = useRef(null); if (!gate.current) gate.current = new ScareGate();
  const lightsOut = useRef(null);
  const jump = useRef(null);
  const horrorEl = useRef(null);
  // v71: the shared mine. Other miners, a back you could stab, and a bug battle in progress.
  const [otherMiners, setOtherMiners] = useState('');
  const [prey, setPrey] = useState(null);
  const preyRef = useRef(null);
  // The Chimera Pickaxe's lunge (server/engine/chimera.js): who it has locked on to, and when it can go again.
  const chimera = shift.chimera || null;
  const [lungeTarget, setLungeTarget] = useState(null);
  const lungeRef = useRef(null), lungeReadyAt = useRef(0), screechAt = useRef(0);
  const screech = () => { const t = Date.now(); if (!chimera || t - screechAt.current < 900) return; screechAt.current = t; audio?.screech(); };
  const ambushBusy = useRef(false);
  const [duel, setDuel] = useState({ target: null, invite: null, party: [] });
  const [duelPicker, setDuelPicker] = useState(null);
  const [duelBusy, setDuelBusy] = useState(false);
  const [duelError, setDuelError] = useState('');
  const duelPickerRef = useRef(null), duelAction = useRef(null), duelRequest = useRef(false), duelTime = useRef(0);
  const [battle, setBattle] = useState(null);
  const battleRef = useRef(null);
  const dismissed = useRef(new Set());
  const afterBattle = useRef(null); // a finished shift that waits until you have read the battle's last line
  const pvp = useRef(null);
  const pvpSend = (path, body) => api('POST', path, { rulesVersion: 2, shiftId: shift.shiftId, ...body });
  const accept = state => {
    if (state.ambushBug && canFightWild.current && !battleRef.current && !doomRef.current && !done.current) {
      wildActs.current?.springAmbush?.(state.ambushBug);
    }
    if (state.velvetFound && state.velvetFound !== bucketRef.current?.velvetFound) {
      audio?.chunk();
      setLine('YOU PULLED A CROWN ROYAL VELVET BAG OUT OF THE MUCK! GUARANTEED CATCH ON ANY BUG.');
    }
    if (state.result || Object.hasOwn(state, 'pending')) {
      done.current = true; hold(false); onComplete(state, surfaceExit.current); return;
    }
    if (state.bugFainted && shift.bug) faintGuide();
    if (state.fossil?.carried) setCarryingFossil(state.fossil.kind);
    const previous = bucketRef.current;
    bucketRef.current = state; setBucket(state); errorRef.current = null; setMineError(null);
    if (state.collected > previous.collected) {
      audio?.chunk(); screech(); // with the chimera, the pick shrieks as it bites
      if (darkRef.current && gate.current.roll(Date.now())) jump.current?.(); // a chunk of rock comes away, and something with it
    } else if (state.sucking && state.collected < previous.collected) {
      setLine(SUCK_LINE);
    }
    sceneRef.current?.setDeposits(state.pools, state.currentPoolId);
    const pool = state.pools.find(p => p.id === state.currentPoolId);
    vein.current.flowing = !!pool?.remaining;
    vein.current.inspected = pool?.quantity != null;
    if (state.currentPoolId !== previous.currentPoolId) {
      hold(false); setNear(false);
      const dry = state.pools.find(p => p.id === previous.currentPoolId)?.quantity === 0;
      setStatus(dry ? 'DRY. FOLLOW THE CLICKS.' : 'POOL DRAINED. FOLLOW THE CLICKS.');
      setLine(dry ? DRY_LINES[state.pools.findIndex(p => p.id === state.currentPoolId) % DRY_LINES.length] : 'YOU HAVE REMOVED THE WET FROM THIS HOLE.');
    } else if (pool?.remaining) {
      setStatus('FIND THE ACID POOL');
      if (previous.pools.find(p => p.id === pool.id)?.quantity == null) setLine(pool.quantity >= state.capacity ? 'A GUSHER. ONE HOLE, ONE WHOLE BUCKET. TELL NOBODY.'
        : pool.quantity <= 10 ? 'A PUDDLE. IT IS STILL, TECHNICALLY, ACID.' : pool.rich >= 1.5 * (SHAFTS.find(s => s.id === state.shaft)?.quality || 1) ? `THE DEEP STUFF. PAYROLL PAYS ×${pool.rich.toFixed(1)} FOR IT AND ASKS NO QUESTIONS.` : 'TAKE WHAT YOU CAN CARRY.');
    } else {
      setStatus(pool?.quantity != null ? 'POOLS DRAINED. CLOCK OUT WITH YOUR HAUL.' : 'FIND THE ACID POOL');
    }
    if (state.spill && state.spill.poolId !== previous.spill?.poolId) {
      setStatus('CAVE-IN.'); setLine('THE ROOF CAME DOWN ON YOU AND THE BUCKET. A QUARTER OF IT IS NOW FLOOR. SO IS SOME OF YOU.');
    } else if (state.hurtBy === 'cave' && state.hp < (previous.hp ?? MINER_HP) && state.caught === previous.caught) {
      setStatus('CAVE-IN.'); setLine('THE ROOF CAME DOWN ON YOUR HEAD. THE BUCKET WAS EMPTY. LUCKY BUCKET.');
    }
    // mech parts (server/catalog/mine.js): what the bug's part just did
    const bugName = String(shift.bug?.name || 'YOUR BUG').toUpperCase();
    if (state.caught && state.caught !== previous.caught) { setStatus('CAVE-IN.'); setLine(`THE ROOF CAME DOWN. ${bugName} HELD THE BUCKET UP OUT OF IT. NOBODY HELD YOU UP.`); }
    if (state.plunged && state.plunged !== previous.plunged) setLine(`NEARLY DRY. ${bugName} PLUNGED IT AND HALF A BUCKET CAME UP. DO NOT LOOK AT THE PLUNGER.`);
  };
  const fail = error => {
    errorRef.current = error; setMineError(error); hold(false);
    if (sceneRef.current) sceneRef.current.mining = false;
  };
  async function clockOut(toSurface = false) {
    if (!bucketShift) return onQuit(toSurface);
    if (closing.current || done.current) return;
    surfaceExit.current = toSurface;
    closing.current = true; hold(false); setClockingOut(true); onLeaving(true);
    try { await client.current.clockOut(); } catch { /* the request lane keeps the error and confirmed bucket */ }
    finally { surfaceExit.current = false; closing.current = false; setClockingOut(false); onLeaving(false); }
  }
  const retry = async () => {
    if (closing.current || done.current) return;
    try { await client.current.probe(bucketRef.current.currentPoolId); } catch { /* keep the recovery control visible */ }
  };
  const freeze = (stopMining = true) => { stopDance(); showPicker(false); showBugMenu(false); if (stopMining) release(); keys.clear(); const s = sceneRef.current; if (s) { s.input.f = s.input.s = s.input.t = 0; s.input.run = false; s.mining = false; } };
  const showDuelPicker = (match) => {
    if (match) { duelAction.current?.focus({ preventScroll: true }); freeze(); setHealMenu(false); }
    duelPickerRef.current = match; setDuelPicker(match); setDuelError('');
  };
  const syncDuel = ({ serverNow, challengeTarget, challenge, challengeParty }) => {
    if (serverNow < duelTime.current) return;
    duelTime.current = serverNow;
    setDuel({ target: challengeTarget || null, invite: challenge || null, party: challengeParty || [] });
  };
  const changeDuel = async (action, match, bugs) => {
    if (duelRequest.current || battleRef.current || closing.current || done.current) return;
    duelRequest.current = true; setDuelBusy(true); setDuelError('');
    try {
      syncDuel(await pvpChallenge(pvpSend, action, match.id, bugs));
      showDuelPicker(null);
    } catch (e) {
      if (duelPickerRef.current) setDuelError(e.message);
      else setLine(String(e.message).toUpperCase());
    } finally {
      duelRequest.current = false; setDuelBusy(false); pvp.current?.beat();
    }
  };
  useEffect(() => { if (sceneRef.current) sceneRef.current.covered = !!battle || mapOpen; }, [battle, mapOpen]);
  const showMap = (open) => {
    if (open) { freeze(); chart(); }
    mapRef.current = open; setMapOpen(open);
  };
  const showBattle = (b) => {
    if (!b || dismissed.current.has(b.id)) return;
    if (duelPickerRef.current) showDuelPicker(null);
    if (wildAskRef.current) { wildAskRef.current = null; setWildAsk(null); if (sceneRef.current) sceneRef.current.heldWild = null; } // a fight has started, this one or another miner's: the question is moot
    if (b.wildId && markWild(explored.current, sceneRef.current?.wilds.get(b.wildId))) saveChart();
    if (mapRef.current) showMap(false);
    if (!battleRef.current) { freeze(); audio?.dread(false); }
    // The server sends only the blows this page has not seen; the ring wants the whole fight so far, plus what the mine adds at the end.
    const m = mergeFight(battleRef.current, b);
    if (m === battleRef.current) return;
    const raid = m.over?.raid, sign = m.over?.won ? '+' : '−';
    if (m.over) Object.assign(m, { xpEarned: m.over.bug?.xp, levelBefore: m.over.bug?.levelBefore, levelAfter: m.over.bug?.levelAfter,
      ...(m.over.reason === 'abandoned' || m.over.reason === 'draw' ? { result: 'draw', verdict: m.wild ? 'Time. It wanders off unbeaten.' : 'No contest. Nobody gets robbed.' } : {}),
      ...(m.over.reason === 'decision' ? { verdict: `${m.over.won ? m.you.name : m.them.name} wins on points.` }
        : m.wild && m.over.reason === 'jarred' ? { verdict: m.over.replaced ? (m.over.farm ? `In the jar. ${m.over.caught} is off to GFR Farms, and ${m.over.replaced} was let go.` : `In the jar. ${m.over.caught} takes a stall, and ${m.over.replaced} was let go.`) : m.over.farm && m.over.duplicate ? `In the jar. You already keep one in the barn, so ${m.over.caught} is off to GFR Farms.` : m.over.farm ? `In the jar. Every stall is taken, so ${m.over.caught} is off to GFR Farms.` : m.over.bumped ? `In the jar. ${m.over.caught} has a stall waiting. ${m.over.bumped} is off to GFR Farms.` : `In the jar. ${m.over.caught} has a stall waiting.` }
        : m.wild && m.over.rage ? { rage: m.over.rage, verdict: `ROID RAGE. ${m.you.name} saw red and crushed the ${m.over.rage.killed} before you could get a jar on it. Nothing left to catch.` }
        : m.wild && m.over.reason === 'fainted' && m.over.won ? { verdict: m.jar ? `${m.them.name} is out cold. Jar it before it comes to.` : m.over.awake ? `${m.them.name} comes to and slinks off into the dark.` : `The wild ${m.them.name} slinks off into the dark.` }
        : m.wild && m.over.reason !== 'fainted' && m.over.reason !== 'draw' && m.over.reason !== 'abandoned' ? { verdict: 'You ran. It keeps the tunnel.' } : {}),
      spoils: raid ? [`${sign}$${raid.cash}${raid.cashCapped ? ' (daily loss cap)' : ''}`, `${sign}${Math.floor(m.over.won ? raid.gained || raid.acid : raid.acid)} acid`,
        ...(m.over.won && raid.fossilStolen ? [`+1 ${raid.fossilStolen === 'amber' ? 'amber lump' : 'shale fossil'}`] : []),
        ...(!m.over.won && raid.fossilLost ? [`−1 ${raid.fossilLost === 'amber' ? 'amber lump' : 'shale fossil'}`] : []),
        ...(raid.tobacco?.length ? [`${sign}${raid.tobacco.join(', ')}`] : [])] : [] });
    battleRef.current = m; setBattle(m);
  };
  const onPvp = (v) => {
    if (done.current) return;
    if (v.ended) {
      if (v.battle && !dismissed.current.has(v.battle.id)) { afterBattle.current = v; showBattle(v.battle); return; }
      if (battleRef.current) { afterBattle.current = v; return; }
      if (v.result || Object.hasOwn(v, 'pending')) accept(v);
      return;
    }
    sceneRef.current?.setOthers(v.others || []); guideRef.current?.setOthers(v.others || []);
    if (Array.isArray(v.wilds)) sceneRef.current?.setWilds(v.wilds);
    if (v.ambushBug && canFightWild.current && !battleRef.current && !doomRef.current && !done.current) {
      wildActs.current?.springAmbush?.(v.ambushBug);
    }
    if (v.mazode) mazodeActs.current?.sync(v.mazode); // the Heeshee chase: did you keep up?
    if (v.egg === false && eggRef.current === 'there') {
      eggRef.current = 'gone'; sceneRef.current?.removeEgg('sink'); setEggNear(false);
    }
    if (typeof v.canFightWild === 'boolean') canFightWild.current = v.canFightWild;
    if (v.bugFainted === true && shift.bug && !stolenRef.current) faintGuide();
    if (v.bugHp && v.bugHp.hp !== guideHpRef.current?.hp) { guideHpRef.current = v.bugHp; setGuideHp(v.bugHp); }
    if (stolenRef.current || shift.bugStolen) canFightWild.current = false;
    const p = ambushBusy.current ? null : v.ambush;
    if ((p?.id || null) !== (preyRef.current?.id || null)) { preyRef.current = p; setPrey(p); }
    if (!duelRequest.current) syncDuel(v);
    if (chimera) {
      const l = ambushBusy.current || p ? null : v.lunge || null; // a plain backstab, when there is one, comes first
      const was = lungeRef.current; lungeRef.current = l; // its latest spot, every beat
      if ((l?.id || null) !== (was?.id || null)) setLungeTarget(l);
      if (v.chimera?.cooldownMs > 0) lungeReadyAt.current = Math.max(lungeReadyAt.current, Date.now() + v.chimera.cooldownMs);
    }
    if (v.snap && sceneRef.current) sceneRef.current.pos.set(v.snap.x * TILE, v.snap.y * TILE);
    setOtherMiners(minerHint(v, chartPosition(), maze.grid));
    if (v.battle) showBattle(v.battle);
    else if (battleRef.current && !battleRef.current.over) { battleRef.current = null; setBattle(null); } // restart: the battle is gone
    if (v.notice) {
      const n = v.notice;
      setLine(n.kind === 'ambush' ? `YOU GOT ${n.loser.toUpperCase()} FROM BEHIND. +$${n.cash}, +${Math.floor(n.gained)} ACID${n.fossilStolen ? `, AND THEIR ${n.fossilStolen === 'amber' ? 'AMBER' : 'FOSSIL'}` : ''}.` : `YOU BEAT ${n.loser.toUpperCase()}. +$${n.cash}, +${Math.floor(n.gained)} ACID${n.tobacco?.length ? `, ${n.tobacco.length} SMOKE${n.tobacco.length > 1 ? 'S' : ''}` : ''}${n.fossilStolen ? `, AND THEIR ${n.fossilStolen === 'amber' ? 'AMBER' : 'FOSSIL'}` : ''}.`);
      if (v.shift) { if (battleRef.current && (v.shift.result || Object.hasOwn(v.shift, 'pending'))) afterBattle.current = v.shift; else accept(v.shift); }
    }
    // Drill Arm: your bug kept drilling the pool you started after you let go or walked off.
    if (v.drillDone) { accept(v.drillDone); return; }
    if (v.drill?.ended && bucketShift) {
      const prev = bucketRef.current;
      const next = { ...prev, collected: v.drill.collected, rich: v.drill.rich ?? prev.rich, pools: v.drill.pools ?? prev.pools, currentPoolId: v.drill.currentPoolId ?? prev.currentPoolId, drillAuto: null };
      bucketRef.current = next; setBucket(next);
      sceneRef.current?.setDeposits(next.pools, next.currentPoolId);
      setLine(`${String(shift.bug?.name || 'YOUR BUG').toUpperCase()} FINISHED THE POOL FOR YOU.`);
      drillSaid.current = false;
    } else if (v.drill && bucketShift && !v.drillDone) {
      const prev = bucketRef.current;
      const next = { ...prev, collected: v.drill.collected, rich: v.drill.rich ?? prev.rich, pools: v.drill.pools ?? prev.pools, currentPoolId: v.drill.currentPoolId ?? prev.currentPoolId, drillAuto: v.drill.drillAuto || null };
      bucketRef.current = next; setBucket(next);
      sceneRef.current?.setDeposits(next.pools, next.currentPoolId);
      if (!drillSaid.current) { drillSaid.current = true; setLine(`${String(shift.bug?.name || 'YOUR BUG').toUpperCase()} KEEPS DRILLING. THE DRILL ARM DOES NOT STOP WHEN YOU DO.`); }
    }
    if (v.worms) {
      const pending = pendingSlash.current;
      const list = v.worms.filter((w) => !pending.includes(w.id));
      pendingSlash.current = pending.filter((id) => v.worms.some((w) => w.id === id));
      const before = new Set(swarm.current.worms.map((w) => w.id));
      swarm.current.sync(list);
      setWorms((old) => (old.length || swarm.current.worms.length ? [...swarm.current.worms] : old)); // no worms then or now: no re-render
      const landed = swarm.current.worms.find((w) => !before.has(w.id));
      if (landed) { audio?.splat(); setLine(WORM_LINES[landed.id % WORM_LINES.length]); }
    }
    if (v.collected != null && bucketShift && !v.ended) {
      const prev = bucketRef.current;
      // Health only goes down, and a cave-in is the pool's news (accept): a beat answered just before it must not undo or announce it.
      const hit = v.hurtBy !== 'cave' && v.hp < (prev.hp ?? MINER_HP);
      if (v.collected !== prev.collected || !!v.sucking !== !!prev.sucking || hit) {
        const next = { ...prev, collected: v.collected, rich: v.rich ?? prev.rich, sucking: !!v.sucking, sucked: v.sucked, ...(hit ? { hp: v.hp, hurtBy: v.hurtBy } : {}) };
        bucketRef.current = next; setBucket(next);
        if (v.sucking && v.collected < prev.collected) setLine(SUCK_LINE);
        if (hit) setLine(HURT_LINES[v.hurtBy]);
      }
    }
  };
  const stab = async () => {
    const target = preyRef.current; if (!target || ambushBusy.current || battleRef.current || closing.current || done.current) return;
    ambushBusy.current = true;
    preyRef.current = null; setPrey(null);
    try {
      const r = await pvpAmbush(pvpSend, target.id);
      const raid = r.raid;
      if (raid) { audio?.chunk(); setLine(`YOU GOT ${raid.loser.toUpperCase()} FROM BEHIND. +$${raid.cash}${raid.cashCapped ? ' (THEY HIT THEIR DAILY LOSS CAP)' : ''}, +${Math.floor(raid.gained)} ACID${raid.spilled ? ` (${Math.floor(raid.spilled)} SPILLED: BUCKET FULL)` : ''}.`); }
      const { raid: _raid, ...state } = r; void _raid;
      if (state.pools || state.result || Object.hasOwn(state, 'pending')) accept(state);
    } catch (e) { setLine(String(e.message || 'TOO LATE.').toUpperCase()); }
    finally { ambushBusy.current = false; }
  };
  /** SWING with a miner locked on: the pick drags you to them and it counts as an ambush. False when there is nobody to lunge at. */
  const lunge = () => {
    const target = lungeRef.current, s = sceneRef.current;
    if (!chimera || !target || !s || ambushBusy.current || battleRef.current || closing.current || done.current || doomRef.current || tamperHeld.current) return false;
    if (Date.now() < lungeReadyAt.current) { setLine('THE PICK IS STILL CATCHING ITS BREATH.'); return true; }
    ambushBusy.current = true; lungeRef.current = null; setLungeTarget(null);
    const me = chartPosition(), drawn = s.miners?.map?.get(target.id), at = drawn ? { x: drawn.x / TILE, y: drawn.z / TILE } : target;
    const aim = lungeAim(maze.grid, me, at);
    const to = aim.ok ? aim.to : at;
    const from = s.lungeTo(to.x, to.y, LUNGE.ms); audio?.lunge();
    lungeReadyAt.current = Date.now() + LUNGE.cooldownMs;
    pvpLunge(pvpSend, target.id).then((r) => {
      const raid = r.raid;
      if (r.landed) s.pos.set(r.landed.x * TILE, r.landed.y * TILE);
      if (raid) { audio?.bonk(); audio?.screech({ vol: 0.55 }); setLine(`THE PICK GOT ${raid.loser.toUpperCase()}. +$${raid.cash}${raid.cashCapped ? ' (THEY HIT THEIR DAILY LOSS CAP)' : ''}, +${Math.floor(raid.gained)} ACID${raid.spilled ? ` (${Math.floor(raid.spilled)} SPILLED: BUCKET FULL)` : ''}.`); }
      const { raid: _raid, landed: _l, cooldownMs: _c, ...state } = r; void _raid; void _l; void _c;
      if (state.pools || state.result || Object.hasOwn(state, 'pending')) accept(state);
    }).catch((e) => {
      s.dash = null; s.pos.set(from.x, from.y); lungeReadyAt.current = e.status === 429 ? lungeReadyAt.current : Date.now() + 600; // a miss costs nothing but a moment
      setLine(String(e.message || 'IT LUNGES AT NOTHING.').toUpperCase());
    }).finally(() => { ambushBusy.current = false; pvp.current?.beat(); });
    return true;
  };
  const battleMove = async (moves, extra) => { const b = battleRef.current; if (!b) return; try { showBattle((await pvpMove(pvpSend, b.id, moves, b.rounds.length, extra)).battle); } catch (e) { setLine(String(e.message).toUpperCase()); } };
  // Throw a jar at the wild bug: true if it held, false if it got out, or the server's reason for refusing.
  /** `landed` resolves when the thrown jar has finished rocking: the result is not shown before then. */
  const battleJar = async (landed, jar) => {
    const b = battleRef.current; if (!b) return 'That fight is over.';
    try {
      const r = await pvpJar(pvpSend, b.id, b.rounds.length, jar);
      Promise.resolve(landed).then(() => {
        if (r.freeSwing?.hpAfter != null) {
          const next = { ...bucketRef.current, hp: r.freeSwing.hpAfter, hurtBy: 'bug' };
          bucketRef.current = next; setBucket(next);
        }
        showBattle(r.battle);
      });
      return r;
    } catch (e) { return e.message; }
  };
  const battleForfeit = async () => { try { await pvpForfeit(pvpSend); } catch { /* the next heartbeat tells */ } pvp.current?.beat(); };
  const battleDone = () => {
    const b = battleRef.current; if (b) dismissed.current.add(b.id);
    if (darkRef.current) audio?.dread(true);
    battleRef.current = null; setBattle(null);
    const end = afterBattle.current; afterBattle.current = null;
    if (end && (end.result || Object.hasOwn(end, 'pending'))) accept(end);
  };
  const move = (f, t, run = false) => {
    const s = sceneRef.current;
    if (!s || s.momentFrame || doomRef.current || battleRef.current || mapRef.current || duelPickerRef.current) return;
    if (danceRef.current) { if (!f && !t) return; stopDance(); } // moving ends the dance
    s.input.f = f; s.input.t = t; s.input.s = 0; s.input.run = run === true && !s.chasing; // phone sprint; never while chasing the Heeshee
  };
  const setTiltMode = (active) => {
    tiltActiveRef.current = active; setTiltActive(active); keys.clear();
    move(0, 0);
  };

  const chasingMazode = mazode?.phase === 'chase';
  useEffect(() => {
    const mark = (on) => { if (mazodeReachRef.current !== on) { mazodeReachRef.current = on; setMazodeReach(on); } };
    if (!chasingMazode) { mark(false); return undefined; }
    let raf = 0;
    const step = () => {
      const sc = sceneRef.current;
      mark(mazodeRef.current?.phase === 'chase' && !!sc && typeof sc.heesheeInReach === 'function' && sc.heesheeInReach());
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); mark(false); };
  }, [chasingMazode]);

  const doorRef = useRef(false);
  const liftRef = useRef(false);
  const takeLift = useRef(null);
  takeLift.current = () => {
    if (doomRef.current || mapRef.current || battleRef.current || closing.current || done.current) return;
    freeze(false); clockOut(true);
  };
  // The door beside the lift opens into the Hall of Doors. Opening it only changes this page: the music pauses, the mine stops drawing,
  // the controls go to the game. The shift clock is the server's; it keeps running and nothing here can stop it.
  const openDoor = useRef(null);
  openDoor.current = () => {
    if (doomRef.current || mapRef.current || battleRef.current || closing.current || done.current) return;
    freeze();
    doomRef.current = true; setDoom(true);
    sceneRef.current?.setPaused(true);
    soundWas.current = !!audio?.on; if (audio?.on) audio.stop();
  };
  const closeDoor = () => {
    doomRef.current = false; setDoom(false);
    sceneRef.current?.setPaused(false);
    if (soundWas.current && sound) audio?.start();
    window.focus();
  };
  // Mellon, typed straight on the keyboard while you stand close to the closed Doors: the lines flare and they grind open.
  const openMoriaByWord = useRef(null);
  openMoriaByWord.current = () => {
    if (!moriaAudio.current) moriaAudio.current = new MoriaAudio();
    try { moriaAudio.current.setMuted(localStorage.getItem('bba.moria.muted') === '1'); } catch { /* private mode */ }
    resetMellon(moriaKeys.current);
    moriaHearRef.current = false;
    setMoriaHear(false);
    setMoriaSpeakOpen(false);
    setMoriaWord('');
    setMoriaKb(0);
    moriaTyped.current?.blur();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
    sceneRef.current?.openMoria(); moriaAudio.current.mellon();
    setLine('THE RUNES BLAZE. THE DOORS GRIND OPEN.');
  };
  /** One typed letter while the closed Doors are listening. True when it completed the word. */
  const moriaLetter = (key) => {
    if (!hearLetter(moriaKeys.current, key, performance.now())) return false;
    openMoriaByWord.current();
    return true;
  };
  /** Touch devices: synchronously focus the mobile password input inside the user's tap gesture so iOS Safari opens the keyboard. */
  const moriaPhoneKeys = useRef(null);
  moriaPhoneKeys.current = () => {
    if (!moriaHearRef.current) return;
    setMoriaTouch(true);
    const el = moriaTyped.current;
    if (el && document.activeElement !== el) {
      el.focus({ preventScroll: true });
    }
    setMoriaSpeakOpen(true);
  };
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (!mq?.addEventListener) return;
    const onChange = () => setMoriaTouch(isTouchMoriaEnv());
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  useEffect(() => {
    if (!moriaSpeakOpen) { setMoriaKb(0); return; }
    const vv = window.visualViewport;
    const syncKb = () => {
      const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      setMoriaKb(kb);
    };
    syncKb();
    vv?.addEventListener('resize', syncKb);
    vv?.addEventListener('scroll', syncKb);
    window.addEventListener('resize', syncKb);
    return () => {
      vv?.removeEventListener('resize', syncKb);
      vv?.removeEventListener('scroll', syncKb);
      window.removeEventListener('resize', syncKb);
    };
  }, [moriaSpeakOpen]);
  // Through the Doors: like the Hall of Doors, only this page changes. The shift clock is the server's and keeps going.
  const enterMoria = useRef(null);
  enterMoria.current = () => {
    if (doomRef.current || mapRef.current || battleRef.current || closing.current || done.current) return;
    const m = sceneRef.current?.moria; if (!m || m.state === 'closed') return;
    if (doomRef.current || mapRef.current || battleRef.current) { if (m.state === 'entered') m.state = 'open'; return; }
    freeze(); m.state = 'entered';
    doomRef.current = true; setDoom('moria');
    inMoriaRef.current = true;
    pvp.current?.beat(); // tell the server straight away that you are in Moria: your avatar leaves the tunnels
    sceneRef.current?.setPaused(true);
    soundWas.current = !!audio?.on; if (audio?.on) audio.stop();
  };
  // The goblins dragged your bug down the well: the server archives it (gone from the barn and the mine, kept on record),
  // and the mine shows it gone straight away, without waiting for a reload.
  const moriaBugTaken = useRef(null);
  const syncMoria = async () => { try { await pvp.current?.sync?.(); } catch { /* the request reports any failure */ } };
  moriaBugTaken.current = async () => {
    if (moriaBugGoneRef.current) return;
    moriaBugGoneRef.current = true; setMoriaBugGone(true);
    const sc = sceneRef.current;
    if (sc?.bugMesh) sc.bugMesh.group.visible = false;
    if (guideRef.current) guideRef.current.state = 'stolen';
    canFightWild.current = false;
    shift.bug = null; // the page's own shift object: the bug is gone for the rest of this shift
    await syncMoria();
    api('POST', '/mines/moria/bug-taken', { shiftId: shift.shiftId }).catch(() => {
      // try once more; if it still fails the bug is still shown gone here, and the next visit will not bring it back into the chamber
      api('POST', '/mines/moria/bug-taken', { shiftId: shift.shiftId }).catch(() => {});
    });
  };
  const moriaFetchLostBug = useRef(null);
  moriaFetchLostBug.current = () => api('GET', '/mines/moria/lost-bug');
  const moriaRescueBug = useRef(null);
  moriaRescueBug.current = async (bugId = null) => {
    await syncMoria();
    const res = await api('POST', '/mines/moria/bug-rescued', { shiftId: shift.shiftId, bugId });
    if (res?.rescued) {
      moriaBugGoneRef.current = false; setMoriaBugGone(false);
      if (res.bug && res.where === 'partner') {
        shift.bug = res.bug;
        if (sceneRef.current?.bugMesh) sceneRef.current.bugMesh.group.visible = true;
        if (guideRef.current) guideRef.current.state = 'follow';
        canFightWild.current = true;
      }
    }
    return res;
  };
  const leaveMoria = ({ dead, escaped, rescuedName } = {}) => {
    if (moriaBugGoneRef.current && sceneRef.current?.bugMesh) sceneRef.current.bugMesh.group.visible = false;
    doomRef.current = false; setDoom(false);
    sceneRef.current?.moriaReturn();
    inMoriaRef.current = false;
    pvp.current?.beat(); // back in the tunnels: the next heartbeat would do it, but say so now so your avatar is back straight away
    sceneRef.current?.setPaused(false);
    if (soundWas.current && sound) audio?.start();
    if (escaped) {
      setLine(rescuedName
        ? `YOU ESCAPED ACROSS THE BRIDGE OF KHAZAD-DÛM WITH ${String(rescuedName).toUpperCase()}!`
        : 'YOU ESCAPED ACROSS THE BRIDGE OF KHAZAD-DÛM AND EMERGED BACK IN SHAFT 7.');
    } else {
      setLine(dead ? MORIA_DEATH.back : 'BACK IN THE TUNNEL. THE DOORS GRIND SHUT BEHIND YOU.');
    }
    window.focus();
  };
  useEffect(() => {
    let lastNear = false, lastBars = 1;
    const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (bucketShift) {
      client.current = createMiningClient({
        send: (path, body) => api('POST', path, { rulesVersion: 2, shiftId: shift.shiftId, ...body }),
        onState: accept, onError: fail,
      });
      exitShift.current = clockOut;
      const pool = shift.pools.find(p => p.id === shift.currentPoolId);
      if (pool) maze.pool = pool;
      vein.current.flowing = !!pool?.remaining;
      vein.current.inspected = pool?.quantity != null;
      if (vein.current.inspected && !vein.current.flowing) setStatus('POOLS DRAINED. CLOCK OUT WITH YOUR HAUL.');
    }
    // The server decided at clock-in whether he's on shift today (shift.scare); when and where he shows is up to how you move.
    const dark = shift.shaft && shift.shaft !== '7' ? 1 : 0;
    audio?.enter(dark);
    // How far the lamp reaches and the fog sits: the shaft (and a headlamp), then the day's tier (never so dark a pool in reach is lost).
    const base = { fogFar: [17, 8][dark] + (shift.lamp ? 8 : 0), lampReach: shift.lamp ? 18 : [11, 5.5][dark] };
    const light = tier ? tierLight(base, tier.tier) : { ...base, ambient: 1, flicker: 0 };
    const stalker = new Stalker(maze, { armed: !!shift.scare, afterMs: shift.scare?.afterMs, rand: rng((shift.seed ^ 0x5eed) >>> 0) });
    // The faun never shares a shift with the visitor; the server already guaranteed that.
    const faun = (!shift.scare && shift.faun) ? new FaunFollower(maze, { armed: true, rand: rng((shift.seed ^ 0xfa17) >>> 0) }) : null;
    // One exclusive slot: the Heeshee never shares a shift with the visitor or the faun (server/mines.js rollScare).
    const heeshee = (shift.heeshee && !shift.scare && !shift.faun) ? new HeesheeMazode(maze, { armed: true, hasBug: !!(shift.bug && !shift.bugStolen), rand: rng((shift.seed ^ 0x4ee5) >>> 0) }) : null;
    // The tamperers (server roll, shift.tamperer): a few tiles in they get you; a reload after keeps the geiger wrecked.
    const tamperer = shift.tamperer ? new TampererAmbush(maze, { who: shift.tamperer.who, afterTiles: shift.tamperer.afterTiles, tampered: !!shift.tamperer.tampered, rand: rng((shift.seed ^ 0x7a3e) >>> 0) }) : null;
    const decoyRand = rng((shift.seed ^ 0xdec0) >>> 0);
    const acidTiles = () => [...(shift.pools || []), maze.pool, shift.purplePool].filter(Boolean).map((p) => ({ x: p.x, y: p.y }));
    /** Send the wrecked geiger somewhere new: deep, nowhere near real acid, nowhere it already sent you. */
    const moveDecoy = (s) => {
      const w = wreck.current, from = { x: Math.round(s.pos.x / TILE), y: Math.round(s.pos.y / TILE) };
      if (w.decoy) { w.trail = [...w.trail, { x: w.decoy.x, y: w.decoy.y }].slice(-6); w.hops++; }
      const next = decoySpot(maze, { acid: acidTiles(), from, avoid: w.trail, rand: decoyRand });
      if (next) { w.decoy = next; s.setDecoy(next); }
    };
    // Only a real sighting or hearing counts: the Foreman's heeshee-quit typing test needs this report, and a miner
    // who never saw or heard the Heeshee should not be locked for clocking out.
    let heesheeNoticedOnce = false;
    const heesheeNoticedNow = () => {
      const sc = sceneRef.current;
      if (!heeshee?.present || !sc) return false;
      const los = lineOfSight(maze.grid, sc.pos.x, sc.pos.y, heeshee.x, heeshee.z);
      return heesheeNoticed(heeshee, { x: sc.pos.x, z: sc.pos.y, yaw: sc.yaw, los, fogFar: sc.scene?.fog?.far });
    };
    const reportHeesheeSeen = () => {
      if (!shift.heeshee || shift.bugStolen) return;
      heesheeNoticedOnce = true;
      const body = JSON.stringify({ shiftId: shift.shiftId });
      const headers = { 'content-type': 'application/json' };
      try {
        if (typeof fetch === 'function') fetch('/api/mines/heeshee/seen', { method: 'POST', credentials: 'same-origin', headers, body, keepalive: true }).then((r) => { if (!r.ok) heesheeNoticedOnce = false; }).catch(() => { heesheeNoticedOnce = false; });
      } catch { /* leaving the page */ }
    };
    const onPageHide = () => { if (heesheeNoticedOnce || heesheeNoticedNow()) reportHeesheeSeen(); };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onPageHide);
    // v64: a living hatched Barn bug comes along and pathfinds toward the current glow.
    const bugGuide = (shift.bug && !shift.bugStolen) ? new BugGuide(maze, { armed: true, bug: decorateGuide(shift.bug) }) : null;
    guideRef.current = bugGuide;
    // Inspect on arrival: the server confirms the pool's fixed amount before collection.
    const askVein = async () => {
      const v = vein.current;
      if (closing.current || done.current || errorRef.current || doomRef.current) return;
      v.asking = true;
      try {
        if (bucketShift) { await pvp.current?.sync(); await client.current.probe(bucketRef.current.currentPoolId); return; } // accept() reads the answer
        const r = await api('POST', '/mines/probe', { shiftId: shift.shiftId });
        v.flowing = !!r.flowing; v.inspected = true; sceneRef.current?.setAcid(v.flowing);
        if (v.flowing) { setStatus('FIND THE ACID POOL'); setLine('FILL THE BUCKET.'); }
      } catch { v.fail(Date.now()); } finally { v.asking = false; }
    };
    const encounter = bondingGuide(shift) ? planGuideMoment(shift, me?.id, TILE) : null;
    const scene = new MineScene(canvas.current, maze, {
      onNear: (d, path, facing) => {
        if (encounter && !momentSpent.current && encounter(scene, d, path, momentBlocked.current || document.hidden || done.current ||
          closing.current || tamperHeld.current || scene.dash || scene.paused ||
          !scene.defense?.ready || scene.defense.queue.length, bucketRef.current)) {
          drag = tap = null;
          // Stop the active extraction now, before the guide takes the camera.
          freeze();
          setMoment(true);
          return;
        }
        const v = vein.current; v.reach(d);
        // Bucket shifts only ask at the pool: there a probe is the look that reveals the deposit.
        if (v.wantProbe(Date.now())) askVein();
        const n = v.canMine() && !done.current;
        if (n) { stalker.acidFound(); bugGuide?.acidFound(); }
        if (n !== lastNear) { lastNear = n; nearRef.current = n; setNear(n); if (!n) release(); }
        const w = wreck.current;
        if (tamperHeld.current) { // they have the geiger: it screams and flails
          const t = performance.now(); if (t - w.flutterAt < 70) return; w.flutterAt = t;
          const b = 1 + Math.floor(Math.random() * 10); geiger.current = { bars: Math.max(6, b), facing: 1 };
          if (b !== lastBars) { lastBars = b; setBars(b); }
          return;
        }
        if (w.on && w.decoy) { // wrecked: it reads the decoy, hot and twitchy, and jumps deeper when you get there
          if (path <= DECOY_RELOCATE_STEPS) {
            moveDecoy(scene); caveHold = Date.now() + 4500;
            setLine(DECOY_LINES[w.hops % DECOY_LINES.length]); setStatus('THE GEIGER SAYS DEEPER.'); audio?.tamperStatic(0.35);
          }
          const flutter = Math.random() < 0.04 ? (Math.random() < 0.5 ? -1 : 1) : 0;
          const b = Math.max(1, Math.min(10, sabotagedBars(path, facing) + flutter));
          geiger.current = { bars: b, facing };
          if (b !== lastBars) { lastBars = b; setBars(b); }
          return;
        }
        geiger.current = { bars: geigerBars(path), facing };
        const b = geigerBars(path, 48, facing);
        if (b !== lastBars) { lastBars = b; setBars(b); }
      },
      stalker, bugGuide, faun, heeshee, tamperer, bonding: bondingGuide(shift), guards: shift.bug?.guards, localStart: shift.localStart, reduceMotion: reduce, lowFlash: lowFlashRef.current,
      depth: dark, ...light, lampPower: tier ? Math.min(1.15, Math.max(0.7, tier.lamp)) : 1,
      onDread: (level) => { dreadEl.current?.style.setProperty('--dread', level.toFixed(2)); },
      onEvent: (e, id) => {
        if (e === 'bug-defense') {
          caveHold = Date.now() + 4000;
          setLine(defenseLine(shift.bug?.name, id));
          audio?.bonk();
        }
        if (e === 'npc-up') npcSeenRef.current?.(id, { upAt: 0, smokes: 0, hits: 0, say: GET_UP[Math.floor(Math.random() * GET_UP.length)], hello: null });
        if (e === 'moria-enter') enterMoria.current?.();
        if (e === 'appear') { visitorHere.current = true; setVisitor(true); audio?.dread(true); setLine('SOMEONE ELSE IS ON SHIFT TODAY.'); }
        if (e === 'vanish') {
          visitorHere.current = false; setVisitor(false); audio?.dread(darkRef.current);
          if (id !== 'guide') setLine('THE ACID GLOWS. HE\'S GONE.');
          dreadEl.current?.style.setProperty('--dread', '0');
        }
        if (e === 'bug-appear') {
          const nm = shift.bug?.name || 'Your bug';
          setLine(`${nm.toUpperCase()} KNOWS THE WAY. FOLLOW IT TO THE ACID.`);
          setStatus('YOUR BUG IS LEADING. FOLLOW IT.');
        }
        if (e === 'bug-done') setLine('YOUR BUG SETTLES BY THE GLOW. THE ACID IS HERE.');
        if (e === 'bug-balk') { const nm = (shift.bug?.name || 'Your bug').toUpperCase(); setLine(BALK_LINES[Math.floor(Math.random() * BALK_LINES.length)](nm)); }
        if (e === 'bug-nobody') { setBugOrder(bugGuide.mode); setLine('NOBODY ELSE IS DOWN HERE. YOUR BUG LOOKS RELIEVED.'); }
        if (e === 'bug-retarget') {
          const nm = shift.bug?.name || 'Your bug';
          setLine(`${nm.toUpperCase()} FOUND THE NEXT GLOW. FOLLOW IT.`);
          setStatus('YOUR BUG IS LEADING. FOLLOW IT.');
        }
        if (e === 'faun-appear') setLine('A FAUN TROTTED IN BEHIND YOU. HE IS BLEATING.');
        if (e.startsWith('tamper-')) {
          const w = wreck.current; caveHold = Date.now() + 6000;
          if (e === 'tamper-rush') { tamperHeld.current = true; freeze(); setTamperFx('held'); audio?.tamperStatic(0.5); setLine('SOMEBODY GRABS YOU BY THE COLLAR.'); setStatus('THEY HAVE YOU.'); }
          if (e === 'tamper-grab') { setTamperHit((n) => n + 1); audio?.tamperShove(1); setLine('HANDS ON YOU. HANDS ON THE GEIGER.'); }
          if (e === 'tamper-shove') { setTamperHit((n) => n + 1); audio?.tamperShove(0.8); setLine(SHOVE_LINES[w.shoves++ % SHOVE_LINES.length]); }
          if (e === 'tamper-wrench') {
            audio?.tamperWrench(); setLine('THEY RIP THE GEIGER OFF YOUR BELT AND TWIST SOMETHING INSIDE IT.');
            api('POST', '/mines/tamper', { shiftId: shift.shiftId }).catch(() => {});
          }
          if (e === 'tamper-flee') {
            tamperHeld.current = false; setTamperFx(''); w.on = true; moveDecoy(scene); setWrecked(true);
            audio?.tamperScuttle(); setLine('THEY SHOVE IT BACK AT YOU AND BOLT. THE GEIGER IS GOING NUTS.'); setStatus('THE GEIGER SAYS DEEPER.');
          }
          if (e === 'tamper-gone') setLine('GONE. THE GEIGER HAS NEVER BEEN THIS SURE OF ANYTHING.');
        }
        if (e === 'faun-bleat') audio?.bleat();
        if (e === 'heeshee-appear') {
          setLine('SOMETHING IS MOVING IN THE DARK. IT DOES NOT WALK RIGHT.');
          if (!heesheeNoticedOnce && heesheeNoticedNow()) reportHeesheeSeen();
        }
        if (e === 'heeshee-noise') {
          const hm = sceneRef.current?.heeshee; const pos = sceneRef.current?.pos;
          if (hm && pos) audio?.heesheeNoise({ kind: ['breath', 'click', 'warble'][Math.floor(Math.random() * 3)], dist: Math.hypot(pos.x - hm.x, pos.y - hm.z), pan: panOf(pos.x, pos.y, sceneRef.current.yaw, hm.x, hm.z), vol: 0.55 });
        }
        if (e === 'heeshee-freeze') { /* feathers snap; the lamp already dims */ }
        if (e === 'heeshee-lunge') audio?.heesheeNoise({ kind: 'warble', dist: 1.2, pan: 0, vol: 0.8 });
        if (e === 'heeshee-steal') {
          stolenRef.current = true; setStolen(true); showBugMenu(false);
          bugGuide?.steal();
          audio?.heesheeSting();
          const hm = sceneRef.current?.heeshee, pos = sceneRef.current?.pos;
          if (hm && pos) audio?.heesheeSqueal({ dist: Math.hypot(pos.x - hm.x, pos.y - hm.z), pan: panOf(pos.x, pos.y, sceneRef.current.yaw, hm.x, hm.z), vol: 0.9 });
          setLine(HEESHEE_GONE); setStatus(HEESHEE_GONE);
          api('POST', '/mines/heeshee/steal', { shiftId: shift.shiftId, rulesVersion: 2 }).then((r) => { if (r?.mazode) mazodeActs.current?.sync(r.mazode); }).catch(() => {});
        }
        if (e === 'heeshee-squeal') {
          const hm = sceneRef.current?.heeshee, pos = sceneRef.current?.pos;
          if (hm && pos) audio?.heesheeSqueal({ dist: Math.hypot(pos.x - hm.x, pos.y - hm.z), pan: panOf(pos.x, pos.y, sceneRef.current.yaw, hm.x, hm.z), vol: 0.7 });
        }
        if (e === 'heeshee-gone' && !mazodeRef.current) setLine(stolenRef.current ? HEESHEE_GONE : 'WHATEVER IT WAS, IT WENT BACK INTO THE DARK.');
        if (e === 'heeshee-slow') { setLine('IT\'S SLOWING DOWN. CATCH IT.'); audio?.heesheeNoise({ kind: 'breath', dist: 3, pan: 0, vol: 0.7 }); }

      },
    });
    sceneRef.current = scene;
    if (tamperer?.tampered) { wreck.current.on = true; moveDecoy(scene); setWrecked(true); } // back from a reload: still wrecked
    window.__acidTamper = tamperer ? { // read-mostly, for the e2e
      get state() { return tamperer.state; }, get holding() { return tamperer.holding; }, get who() { return tamperer.who; },
      get wrecked() { return wreck.current.on; }, get decoy() { return wreck.current.decoy; }, get trail() { return wreck.current.trail; }, get hops() { return wreck.current.hops; },
      get bars() { return geiger.current.bars; }, get painted() { return !!scene.tampererMesh?.painted; }, acid: acidTiles,
      spring() { tamperer.minMs = 0; tamperer.walked = 1e9; },
    } : null;
    if (shift.purplePool) scene.addPurple(shift.purplePool, { calls: !!shift.purpleCalls });
    chart();
    if (me) scene.setSelf(me);
    if (chimera) scene.setChimera(chimera); // the bug in the pick: it looks it, and swings three times as fast
    if (!bucketShift) scene.setAcid(vein.current.flowing);
    if (bucketShift) scene.setDeposits(shift.pools, shift.currentPoolId);
    if (eggRef.current) { if (eggLocation && Date.now() - shift.localStart < EGG_MS) scene.addEgg(eggLocation); else eggRef.current = null; }
    scene.addFinds(findSpots(maze, shift.seed, [...(shift.pools || chain), eggLocation, shift.fossil]));
    scene.clockSkew = shift.startedAt - shift.localStart; // the server's clock from this one, for where the wild bugs have roamed to
    scene.setWilds(shift.wilds || []);
    scene.setNpcs(shift.npcs || []);
    // what the server last said about each old-timer, with its clocks turned into this browser's
    const local = (v) => { const { downMs, ...rest } = v; return { ...rest, ...(downMs !== undefined ? { upAt: downMs > 0 ? Date.now() + downMs : 0 } : {}), ...(v.hits !== undefined ? { hitAt: Date.now() } : {}) }; };
    const npcSeen = new Map((shift.npcs || []).map((n) => [n.id, local(n)]));
    const npcShow = (id, patch) => { // the prompt follows the server's answer for whoever you're facing
      const base = npcSeen.get(id); if (!base) return;
      const n = { ...base, ...patch }; npcSeen.set(id, n);
      if (npcRef.current?.id === id) { npcRef.current = n; setNpcAt(n); }
    };
    npcSeenRef.current = npcShow;
    const npcCall = async (path, id) => {
      const r = await api('POST', `/mines/npc/${path}`, { shiftId: shift.shiftId, npc: id });
      if (sceneRef.current !== scene) return null;
      if (typeof r.totalSmokes === 'number') setSmokes(r.totalSmokes);
      return r;
    };
    // The chase: whatever the server last said goes to the Heeshee (it runs on the server's clock) and the card.
    const chaseSync = (v) => {
      if (!v || sceneRef.current !== scene) return;
      if (v.route) mazodeRoute.current = v.route;
      if (!mazodeRoute.current || !heeshee) return;
      const prev = mazodeRef.current, view = { ...v, skew: v.serverNow - Date.now() };
      const key = (x) => x && `${x.phase}:${x.riddle?.n ?? ''}:${x.last?.n ?? ''}:${x.lostMs > 0}`;
      mazodeRef.current = view;
      heeshee.follow(view, mazodeRoute.current, view.skew);
      scene.chasing = view.phase === 'chase';
      if (key(prev) !== key(view)) setMazode(view);
      if (prev?.phase === view.phase) return;
      const nm = String(shift.bug?.name || 'Your bug').toUpperCase();
      if (view.phase === 'chase') { setLine(`IT HAS ${nm}. GO AFTER IT.`); setStatus('CHASE THE HEESHEE'); }
      if (view.phase === 'caught') { freeze(false); setStatus('IT IS LAUGHING AT YOU'); setLine('IT STOPS. IT TURNS ROUND. IT IS LAUGHING.'); audio?.heesheeNoise({ kind: 'warble', dist: 1.4, pan: 0, vol: 0.9 }); }
      if (view.phase === 'flee') { setLine(String(view.say || HEESHEE_GONE).toUpperCase()); setStatus(HEESHEE_GONE); audio?.heesheeSting(); }
      if (view.phase === 'gone') { setLine(view.say ? String(view.say).toUpperCase() : HEESHEE_GONE); setStatus(HEESHEE_GONE); }
      if (view.phase === 'freed') {
        stolenRef.current = false; setStolen(false); canFightWild.current = true;
        setLine(`YOU GOT ${nm} BACK. THE HEESHEE SULKS OFF.`); setStatus(guideRef.current ? 'YOUR BUG IS LEADING. FOLLOW IT.' : 'FIND THE ACID POOL');
      }
    };
    mazodeActs.current = {
      sync: chaseSync,
      answer: async (n, pick) => {
        try { const r = await api('POST', '/mines/heeshee/answer', { shiftId: shift.shiftId, n, pick }); chaseSync(r?.mazode); }
        catch (e) { setLine(String(e.message).toUpperCase()); }
      },
      // Space / SWING with it right in front of you: it lurches now; the server says whether it counted.
      swing: () => {
        if (mazodeRef.current?.phase !== 'chase' || !scene.heesheeInReach()) return false;
        scene.hitHeeshee(); audio?.bonk();
        api('POST', '/mines/heeshee/hit', { shiftId: shift.shiftId }).then((r) => {
          if (r?.mazode) chaseSync(r.mazode);
          if (r && !r.hit && !r.ignored && r.mazode?.phase === 'chase') setLine(r.miss === 'ceiling' ? 'IT\'S ON THE ROOF. WAIT FOR IT TO DROP.' : 'IT TWISTS AWAY FROM THE PICK.');
        }).catch(() => {});
        return true;
      },
    };
    if (shift.mazode && !['gone', 'freed'].includes(shift.mazode.phase)) chaseSync(shift.mazode); // back on the page mid-chase
    window.__acidMazode = { get view() { return mazodeRef.current; }, get route() { return mazodeRoute.current; } }; // read-only, for the e2e
    npcActs.current = {
      talk: async () => {
        const n = npcRef.current; if (!n || npcBusy.current) return;
        npcBusy.current = true;
        try {
          const r = await npcCall('talk', n.id); if (!r) return;
          scene.talkNpc(n.id);
          npcShow(n.id, { ...local(r.npc), say: r.tip || r.line, hello: r.tip ? r.line : null });
        } catch (e) { setLine(String(e.message).toUpperCase()); } finally { npcBusy.current = false; }
      },
      // Space (or SWING on a phone): the pick goes round wherever you are. Up against an old-timer, it lands.
      swing: async () => {
        const t = Date.now(); if (t - npcSwing.current < (chimera ? Math.round(320 / CHIMERA_SWING_MULT) : 320)) return; npcSwing.current = t; // one swing at a time (the chimera comes round three times as fast)
        if (mazodeActs.current?.swing()) return; // the Heeshee comes first
        if (lunge()) return; // then a miner the chimera has locked on to
        const n = npcRef.current, lands = !!n && !(n.upAt > t);
        scene.hitNpc(lands ? n.id : null); if (lands) audio?.bonk(); else audio?.swish();
        if (!lands) return;
        const seq = ++npcSeq.current;
        try {
          const r = await npcCall('hit', n.id); if (!r || (r.ignored && !r.line)) return;
          const knocked = r.down && !r.ignored;
          if (knocked) {
            scene.setNpcDown(n.id, r.npc.downMs, r.npc.smokes); audio?.thud();
            setLine(r.empty || r.said);
          }
          if (!knocked && seq === npcSeq.current && !r.ignored) scene.setNpcHits(n.id, r.npc.hits);
          if (knocked || seq === npcSeq.current) npcShow(n.id, { ...local(r.npc), say: r.line, hello: null });
        } catch (e) { setLine(String(e.message).toUpperCase()); }
      },
      pickup: async () => {
        const n = npcRef.current; if (!n || !(n.smokes > 0) || npcBusy.current) return;
        npcBusy.current = true;
        try {
          const r = await npcCall('pickup', n.id); if (!r) return;
          scene.setNpcSmokes(n.id, 0); audio?.chunk();
          setLine(`YOU POCKET ${r.took} ${r.took === 1 ? 'CIGARETTE' : 'CIGARETTES'}. ${r.totalSmokes} BUMMED SMOKES TO YOUR NAME.`);
          npcShow(n.id, { ...local(r.npc), say: null });
        } catch (e) {
          scene.setNpcSmokes(n.id, 0); npcShow(n.id, { smokes: 0 });
          setLine(String(e.message).toUpperCase());
        } finally { npcBusy.current = false; }
      },
    };
    const wildRetryAt = new Map();
    let askingWild = false;
    window.__forceAskSteeze = () => {
      const w = [...scene.wilds.values()].find((x) => x.species === 'steeze');
      if (w) askWild(w);
    };
    window.__forceAskLouse = () => {
      const w = [...scene.wilds.values()].find((x) => x.species === 'menacanthus');
      if (w) askWild(w);
    };
    const askWild = (wild) => {
      if (duelPickerRef.current) showDuelPicker(null);
      showPicker(false); showBugMenu(false); scene.heldWild = wild.id;
      if (wild.species === 'dryococelus' && !stickIntroRef.current) {
        const short = stickIntroSeen();
        stickIntroRef.current = { id: wild.id, short };
        scene.introLook = true;
        setStickIntro({ wild, short });
        return;
      }
      wildAskRef.current = { id: wild.id, species: wild.species, level: wild.level, shiny: !!wild.shiny, ambush: !!wild.ambush, x: wild.x, y: wild.y, stray: wild.stray, legendary: wild.legendary || wild.species === 'dryococelus', at: Date.now() + (scene.clockSkew || 0) }; setWildAsk(wildAskRef.current);
    };
    const leaveWild = (retryMs) => {
      const ask = wildAskRef.current || stickIntroRef.current; if (!ask) return;
      wildRetryAt.set(ask.id, Date.now() + retryMs); wildAskRef.current = null; setWildAsk(null);
      stickIntroRef.current = null; setStickIntro(null);
      scene.introLook = false; scene.introDim = false;
      if (scene.heldWild === ask.id) scene.heldWild = null;
    };
    const meetWild = async (id, bug, at) => {
      askingWild = true;
      try {
        const view = await pvpWild(pvpSend, id, bug, at);
        if (sceneRef.current === scene) onPvp(view);
      } catch (e) {
        if (sceneRef.current !== scene || done.current) return;
        if (!wildRetryAt.has(id)) setLine(e.message === HEESHEE_NO_BATTLE ? HEESHEE_NO_BATTLE : String(e.message).toUpperCase());
        wildRetryAt.set(id, Date.now() + (/another miner is fighting/i.test(e.message) ? 5000 : 1500));
      } finally { askingWild = false; if (scene.heldWild === id) scene.heldWild = null; }
    };
    wildActs.current = {
      fight: (bug) => { const ask = wildAskRef.current; if (!ask) return; wildAskRef.current = null; setWildAsk(null); meetWild(ask.id, bug, ask.at); },
      leave: () => leaveWild(10000), // long enough to walk on past it
      springAmbush: (bug) => {
        if (!bug || wildAskRef.current || battleRef.current || stickIntroRef.current) return;
        audio?.rubbleAmbush?.();
        if (sceneRef.current && !lowFlashRef.current) sceneRef.current.shake = 0.85;
        setAmbushFlash(true);
        setTimeout(() => setAmbushFlash(false), 520);
        setLine(bug.shiny ? '★ SHINY! SOMETHING GLOWING BURST OUT OF THE CAVE-IN!' : 'THE RUBBLE SHIFTS — A WILD BUG SCRAMBLED OUT OF THE CAVE-IN!');
        askWild({ ...bug, ambush: true });
      },
      finishStickIntro: () => {
        const intro = stickIntroRef.current, held = intro && scene.wilds.get(intro.id);
        stickIntroRef.current = null; setStickIntro(null);
        scene.introLook = false; scene.introDim = false;
        if (held) {
          wildAskRef.current = { id: held.id, species: held.species, level: held.level, stray: held.stray, legendary: true, at: Date.now() + (scene.clockSkew || 0) };
          setWildAsk(wildAskRef.current);
        } else if (scene.heldWild === intro?.id) scene.heldWild = null;
      },
    };
    grabEgg.current = async () => {
      if (eggRef.current !== 'there') return;
      eggRef.current = 'taking'; setEggNear(false);
      try {
        await pvp.current?.sync?.();
        await api('POST', '/mines/egg', { shiftId: shift.shiftId });
        eggRef.current = 'taken'; scene.removeEgg('take'); audio?.chunk();
        setLine('YOU POCKET THE EGG. IT IS WARM. IT KICKED. IT LIVES IN YOUR BARN NOW.');
      } catch { eggRef.current = 'gone'; scene.removeEgg('sink'); }
    };
    if (bucketShift) {
      pvp.current = createPvpClient({
        send: pvpSend, onView: onPvp,
        paused: () => isElHaloActive(), // the hall's rooms call no mine API: hold the heartbeat while El Halo is up
        fast: () => (!!battleRef.current && !battleRef.current.over) || mazodeRef.current?.phase === 'chase', // a bug battle and the Heeshee chase play off the heartbeat: keep it quick, even in a background tab
        pose: () => (done.current ? null : { x: scene.pos.x / TILE, y: scene.pos.y / TILE, yaw: scene.yaw, have: battleRef.current?.rounds.length || 0, dance: danceRef.current,
          ...(doomRef.current || document.hidden ? { away: true } : {}),
          ...(inMoriaRef.current ? { moria: true } : {}), // inside the Mines of Moria: hidden from the other miners
          ...(pendingSlash.current.length ? { slash: pendingSlash.current.slice() } : {}) }),
        onError: (e) => { if (e.code === 'mine_reload') fail(e); },
      });
      pvp.current.beat();
    }
    if (horror) {
      const phone = !!window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 720;
      const crew = new Crew(maze.grid, { max: phone ? CREW.maxPhone : CREW.maxDesktop, pool: () => maze.pool });
      scene.setHorror({ crew, flicker: new Flicker({ calm: lowFlashRef.current }) }); crewRef.current = crew;
    }
    lightsOut.current = () => {
      if (!horror || darkRef.current || done.current) return;
      darkRef.current = true; setDark(true); scene.lightsOut(); audio?.lightsOut(); gate.current.arm(Date.now());
      setLine('SOMETHING TRIPPED THE BREAKER. THE ACID IS STILL GLOWING.');
      const seenKey = `bba.horror.seen.${shift.day || new Date().toDateString()}`;
      let seen = false; try { seen = !!localStorage.getItem(seenKey); localStorage.setItem(seenKey, '1'); } catch { /* private mode */ }
      if (!seen) { setBanner(true); setTimeout(() => setBanner(false), 6500); }
    };
    jump.current = () => {
      if (!darkRef.current || scareRef.current || doomRef.current || battleRef.current || done.current) return;
      if (scene.defendJump()) return;
      scareRef.current = Date.now(); setScare(scareRef.current); audio?.sting();
      setTimeout(() => { scareRef.current = 0; setScare(0); }, 900);
    };
    const lightsTimer = horror ? setTimeout(() => lightsOut.current(), Math.max(0, shift.localStart + horror.lightsOutMs - Date.now())) : null;
    if (horror) window.__acidHorror = { lightsOut: () => lightsOut.current(), scare: () => jump.current(), gate: gate.current, get dark() { return darkRef.current; }, get crew() { return crewRef.current; } };
    window.__acidMine = scene; // handy for debugging and automated screenshots; the server still decides everything
    if (heeshee) window.__acidHeeshee = {
      get state() { return heeshee.state; },
      get present() { return heeshee.present; },
      get carrying() { return !!heeshee.carrying; },
      get bugCarried() { return !!scene.bugCarried; },
      get pos() { return { x: heeshee.x, z: heeshee.z }; },
      place(x, z, yaw) { heeshee.state = 'wandering'; heeshee.x = x; heeshee.z = z; if (Number.isFinite(yaw)) heeshee.facing = yaw; heeshee.pause = 0; if (scene.heesheeMesh) scene.heesheeMesh.group.visible = true; },
      lookAt() { /* put it in front of the lamp, a few tiles out */ const d = 3.4; heeshee.x = scene.pos.x - Math.sin(scene.yaw) * d; heeshee.z = scene.pos.y - Math.cos(scene.yaw) * d; heeshee.facing = Math.atan2(scene.pos.x - heeshee.x, scene.pos.y - heeshee.z); heeshee.state = 'wandering'; heeshee.pause = 0.2; if (scene.heesheeMesh) scene.heesheeMesh.group.visible = true; },
      lunge() { heeshee.hasBug = !!(guideRef.current?.armed && !['stolen', 'fainted'].includes(guideRef.current.state)); heeshee.state = 'lunging'; heeshee.lungeT = 0.4; heeshee.events.push('lunge'); },
    };

    window.__acidWorms = { spawn: () => { const w = swarm.current.spawn(); setWorms([...swarm.current.worms]); return w; }, cut: (id) => cutWorm.current(id ?? null), get count() { return swarm.current.worms.length; }, get sucking() { return swarm.current.worms.some((w) => w.sucking); } };
    const sync = () => {
      if (scene.momentFrame || tiltActiveRef.current || mapRef.current) return;
      scene.input.f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      scene.input.s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
      scene.input.t = (keys.has('arrowright') || keys.has('e') ? 1 : 0) - (keys.has('arrowleft') || keys.has('q') ? 1 : 0);
      scene.input.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    };
    const down = (e) => {
      if (scene.momentFrame || doomRef.current || closing.current || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'k' && !e.metaKey && !e.ctrlKey && !e.altKey && swarm.current.worms.length) { e.preventDefault(); cutWorm.current(null); return; }
      if (battleRef.current || duelPickerRef.current) return;
      if (k === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey && !(moriaHearRef.current && !mapRef.current)) { e.preventDefault(); if (!e.repeat) showMap(!mapRef.current); return; }
      if (mapRef.current) return;
      if ((k === ' ' || k === 'enter') && e.target.closest?.('button, a')) return;
      if (k === 'f' && !e.repeat) {
        if (liftRef.current) { takeLift.current(); return; }
        if (doorRef.current) { openDoor.current(); return; }
        if (moriaNearRef.current === 'open') { enterMoria.current(); return; }
      }
      if (k === 'g' && eggRef.current === 'there') { grabEgg.current(); return; }
      if (npcRef.current && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (k === 't' && !e.repeat) { npcActs.current?.talk(); return; }
        if (k === 'g' && !e.repeat) { npcActs.current?.pickup(); return; }
      }
      if (k === 'x' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && preyRef.current) { stab(); return; }
      if (k === 'c' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && duelAction.current) { duelAction.current.click(); return; }
      if (stickIntroRef.current && k === 'escape') { wildActs.current?.finishStickIntro(); return; }
      if (wildAskRef.current && (k === 'escape' || /^[1-9]$/.test(k))) { // the wild bug's question: a number sends that bug in, Escape leaves it
        if (k === 'escape') wildActs.current?.leave(); else if (!e.repeat && wildBugs.current[Number(k) - 1]) wildActs.current?.fight(wildBugs.current[Number(k) - 1].id);
        return;
      }
      if (k === 'b' && !e.repeat) { showPicker(!pickerRef.current); return; }
      if (k === 'v' && !e.repeat) {
        if (stolenRef.current || guideRef.current?.state === 'stolen') {
          showBugMenu(false); setLine(HEESHEE_GONE); setStatus(HEESHEE_GONE);
          api('POST', '/mines/bug/order', { shiftId: shift.shiftId, order: 'come', rulesVersion: 2 }).catch(() => {});
          return;
        }
        if (guideRef.current && !guideOutRef.current) { showBugMenu(!bugMenuRef.current); return; }
      }
      if (k === 'escape' && bugMenuRef.current) { showBugMenu(false); return; }
      if (bugMenuRef.current && /^[1-4]$/.test(k)) { giveOrder(BUG_ORDERS[Number(k) - 1].id); return; }
      if (k === 'escape' && pickerRef.current) { showPicker(false); return; }
      const mz = mazodeRef.current; // a riddle on screen: 1-4 answers it
      if (mz?.phase === 'caught' && mz.riddle && Date.now() + (mz.skew || 0) >= mz.riddle.askedAt && /^[1-4]$/.test(k)) { document.querySelector(`[data-test=mazode-opt-${Number(k) - 1}]`)?.click(); return; }
      if (mz?.phase === 'caught' && /^[1-9]$/.test(k)) return;
      if (/^[1-9]$/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) { startDance(DANCES[Number(k) - 1].id); return; }
      if (danceRef.current && ['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) stopDance();
      if (k === ' ' && (!nearRef.current || mazodeRef.current?.phase === 'chase' || lungeRef.current)) { e.preventDefault(); if (danceRef.current) stopDance(); else npcActs.current?.swing(); return; } // away from the acid, Space swings the pick
      if (k === ' ' || k === 'enter') { if (!errorRef.current) hold(true); e.preventDefault(); return; }
      if (k.startsWith('arrow')) e.preventDefault();
      keys.add(k === 'shift' ? e.code : k); sync();
      if (moriaHearRef.current && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && k.length === 1) moriaLetter(k);
    };
    const up = (e) => { if (doomRef.current) return; const k = e.key.toLowerCase(); if (k === ' ' || k === 'enter') { release(); return; } keys.delete(k === 'shift' ? e.code : k); sync(); };
    const stopInput = () => { release(); keys.clear(); scene.input.f = scene.input.s = scene.input.t = 0; scene.input.run = false; };
    const hidden = () => { if (document.hidden) stopInput(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    window.addEventListener('blur', stopInput); document.addEventListener('visibilitychange', hidden);
    // mouse / touch look: drag anywhere on the view
    let drag = null;
    const c = canvas.current;
    let tap = null;
    let touchTap = null;
    const ts = (e) => {
      if (scene.momentFrame || mapRef.current || e.touches.length !== 1) { touchTap = null; return; }
      const t = e.touches[0];
      touchTap = { x: t.clientX, y: t.clientY };
    };
    const te = (e) => {
      const start = touchTap; touchTap = null;
      if (!start || scene.momentFrame || mapRef.current || e.changedTouches.length !== 1) return;
      const t = e.changedTouches[0];
      if (Math.hypot(t.clientX - start.x, t.clientY - start.y) >= 16) return;
      if (scene.moria?.state === 'closed' && moriaHearRef.current && scene.hitsMoria(t.clientX, t.clientY)) {
        e.preventDefault();
        moriaPhoneKeys.current?.();
      }
    };
    const tc = () => { touchTap = null; };
    const pd = (e) => { if (scene.momentFrame || mapRef.current) return; drag = { x: e.clientX, y: e.clientY }; tap = { x: e.clientX, y: e.clientY }; c.setPointerCapture?.(e.pointerId); };
    const pm = (e) => { if (scene.momentFrame || mapRef.current) { drag = tap = null; return; } if (!drag) return; if (scene.dance) { scene.danceOrbit = (scene.danceOrbit || 0) - (e.clientX - drag.x) * 0.006; drag = { x: e.clientX, y: e.clientY }; return; } scene.yaw -= (e.clientX - drag.x) * 0.006; scene.pitch = Math.max(-0.6, Math.min(0.6, scene.pitch - (e.clientY - drag.y) * 0.004)); drag = { x: e.clientX, y: e.clientY }; };
    const pu = (e) => { drag = null; const tol = e.pointerType === 'touch' ? 16 : 8; if (!scene.momentFrame && !mapRef.current && tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < tol) { if (scene.hitsEgg(e.clientX, e.clientY)) grabEgg.current(); else if (scene.hitsLift(e.clientX, e.clientY)) takeLift.current(); else if (scene.hitsDoor(e.clientX, e.clientY)) openDoor.current(); else if (scene.hitsMoria(e.clientX, e.clientY)) { if (scene.moria.state === 'closed') { if (e.pointerType === 'touch') moriaPhoneKeys.current?.(); } else enterMoria.current(); } } tap = null; };
    c.addEventListener('touchstart', ts, { passive: true }); c.addEventListener('touchend', te); c.addEventListener('touchcancel', tc, { passive: true });
    c.addEventListener('pointerdown', pd); c.addEventListener('pointermove', pm); c.addEventListener('pointerup', pu); c.addEventListener('pointercancel', pu);
    let lastTick = Date.now();
    const caveSeen = new Set(); let caveHold = 0; // the cave-in line stays up a few seconds before the chatter returns
    const tick = setInterval(() => {
      if (!doomRef.current && !done.current && !document.hidden) chart();
      setElapsed(Math.floor((Date.now() - shift.localStart) / 1000) * 1000); // whole seconds: the clock shows no more, and the same value does not re-render the page
      // The purple pool. Everybody passes it; only a bug on a purple shift goes in, when its miner walks by or the backstop runs out.
      const pp = shift.purplePool;
      if (pp && !purpleRef.current && !battleRef.current && !doomRef.current && !done.current) {
        const by = Math.hypot(scene.pos.x / TILE - pp.x, scene.pos.y / TILE - pp.y) < 1.7, name = String(shift.bug?.name || 'YOUR BUG').toUpperCase();
        if (shift.purple && (by || Date.now() - shift.localStart >= shift.purple.afterMs)) {
          purpleRef.current = true; setPurple(1); hold(false); bugGuide?.setPool(pp); // it walks in and drinks,
          setTimeout(() => { if (bugGuide) { bugGuide.slow = 0.4; bugGuide.order('come'); } setPurple(2); }, PURPLE_MS * 0.35); // comes back to you, slowly,
          setTimeout(() => { if (bugGuide) bugGuide.down = true; setPurple(3); }, PURPLE_MS * 0.75); // and falls over
          setLine(by ? `${name} IS HEADING STRAIGHT FOR THE PURPLE STUFF.` : `${name} HAS WANDERED OFF AND FOUND SOMETHING PURPLE.`);
          setTimeout(() => exitShift.current?.(), PURPLE_MS);
        } else if (by && !shift.purple) {
          purpleRef.current = true; // said once
          setLine(shift.bug ? `THAT'S WEIRD. NEVER SEEN ACID LIKE THAT BEFORE. ${name} WON'T GO NEAR IT.` : 'THAT\'S WEIRD. NEVER SEEN ACID LIKE THAT BEFORE.');
        }
      }
      const nowMs = Date.now(), dtMs = Math.min(1000, nowMs - lastTick); lastTick = nowMs;
      const out = maze.dist[Math.round(scene.pos.y / TILE)]?.[Math.round(scene.pos.x / TILE)]; // worms keep to the far tunnels: none at the lift, twice as many at the far end
      // Bucket shifts: the server lands worms and drains the haul. Legacy shifts still spawn in the browser only.
      const landed = bucketShift ? null : swarm.current.tick(dtMs, { hold: nearRef.current || !bucketRef.current.collected || doomRef.current || done.current || document.hidden, scale: out >= 0 ? 2 * out / farthest(maze) : 1 });
      if (landed) { setWorms([...swarm.current.worms]); audio?.splat(); setLine(WORM_LINES[landed.id % WORM_LINES.length]); }
      if (!landed) { // a cave-in a step or two ahead: say so once (not on the tick a worm lands, or its line would swallow this one)
        const tx = Math.round(scene.pos.x / TILE), ty = Math.round(scene.pos.y / TILE), fx = -Math.sin(scene.yaw), fz = -Math.cos(scene.yaw);
        const [dx, dy] = Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx), 0] : [0, Math.sign(fz)];
        for (let k = 1; k <= 2; k++) {
          const v = maze.grid[ty + dy * k]?.[tx + dx * k];
          if (v === RUBBLE) { const key = `${tx + dx * k},${ty + dy * k}`; if (!caveSeen.has(key)) { caveSeen.add(key); setLine(CAVE_LINE); caveHold = Date.now() + 4000; } break; }
          if (v !== 0) break;
        }
      }
      if (heeshee?.present) {
        const d = Math.hypot(scene.pos.x - heeshee.x, scene.pos.y - heeshee.z);
        audio?.heesheeDread(proximity(d));
        if (!heesheeNoticedOnce && heesheeNoticedNow()) reportHeesheeSeen();
      } else if (heeshee) audio?.heesheeDread(0);
      const dv = scene.doorView(), lv = scene.liftView();
      const l = lv.dist < 2.1 && lv.facing > 0.75 && (dv.dist >= 2.1 || lv.facing >= dv.facing);
      if (l !== liftRef.current) { liftRef.current = l; setLiftNear(l); }
      const n = !l && dv.dist < 2.1 && dv.facing > 0.75;
      if (n !== doorRef.current) { doorRef.current = n; setDoorNear(n); }
      const mv = scene.moria ? scene.moriaView() : null, ms = scene.moria?.state;
      const mn = !l && !n && mv && mv.dist < 2.1 && mv.facing > 0.6 && (ms === 'closed' || ms === 'open') ? ms : false;
      if (mn !== moriaNearRef.current) { moriaNearRef.current = mn; setMoriaNear(mn); }
      const mh = !doomRef.current && !mapRef.current && scene.moriaHears();
      if (!mh && moriaHearRef.current) { resetMellon(moriaKeys.current); setMoriaSpeakOpen(false); setMoriaWord(''); if (document.activeElement === moriaTyped.current) moriaTyped.current?.blur(); }
      if (mh !== moriaHearRef.current) { moriaHearRef.current = mh; setMoriaHear(mh); }
      const closest = scene.nearestWild();
      if (closest && !battleRef.current && !doomRef.current && !mapRef.current && !scareRef.current && !done.current && !document.hidden) {
        const { wild, tiles } = closest;
        let sighting;
        for (const bug of scene.wilds.values()) {
          if (!explored.current.wilds.has(bug.id) && scene.seesWild(bug)) {
            markWild(explored.current, bug);
            pvpSaw(pvpSend, bug.id).catch(() => {}); // a fight with it counts too, so a lost request costs nothing
            sighting ??= bug;
          }
        }
        if (sighting) {
          saveChart();
          const lean = shift.bug ? edge(typeOf(shift.bug.species), typeOf(sighting.species)) : 0; // your partner's type against its
          setLine(`${sighting.stray ? '' : 'A '}${wildWhat(sighting)} (${TYPES[typeOf(sighting.species)]?.name || 'BUG'}), LEVEL ${sighting.level}, IS IN THE TUNNEL.${lean > 0 ? ' YOUR BUG\'S TYPE BEATS IT.' : lean < 0 ? ' ITS TYPE BEATS YOUR BUG\'S.' : ''}`.toUpperCase());
        }
        const asked = wildAskRef.current?.ambush ? wildAskRef.current : ((wildAskRef.current && scene.wilds.get(wildAskRef.current.id)) || (stickIntroRef.current && scene.wilds.get(stickIntroRef.current.id)));
        if (wildAskRef.current || stickIntroRef.current) { if (!asked || Math.hypot(scene.pos.x / TILE - asked.x, scene.pos.y / TILE - asked.y) > (wildAskRef.current?.ambush ? 2.8 : 2.2)) leaveWild(3000); } // walked off: that is a no
        else if (tiles <= 1 && !askingWild && nowMs >= (wildRetryAt.get(wild.id) || 0)) {
          if (stolenRef.current || shift.bugStolen) {
            setLine(HEESHEE_NO_BATTLE); setStatus(HEESHEE_NO_BATTLE);
            wildRetryAt.set(wild.id, nowMs + 4000);
          } else if (canFightWild.current) askWild(wild);
        }
      }
      { // an old-timer within reach and in front of you
        const nv = scene.npcView();
        const id = !battleRef.current && !doomRef.current && !mapRef.current && !done.current && !wildAskRef.current && nv.dist < 2.8 && nv.facing > 0.4 ? nv.npc.id : null;
        if (id !== (npcRef.current?.id || null)) {
          const n = id ? { ...npcSeen.get(id), say: null, hello: null } : null;
          npcRef.current = n; setNpcAt(n);
        }
      }
      if (eggRef.current === 'there') {
        if (Date.now() - shift.localStart > EGG_MS) { eggRef.current = 'gone'; scene.removeEgg('sink'); setEggNear(false); }
        else { const ev = scene.eggView(); setEggNear(ev.dist < 1.9 && ev.facing > 0.4); }
      }
    }, 250);
    const flavor = setInterval(() => { if (Date.now() < caveHold) return; const pool = darkRef.current ? HORROR_LINES : visitorHere.current ? VISITOR_LINES : LINES; setLine(pool[Math.floor(Math.random() * pool.length)]); }, 6500);
    return () => {
      client.current?.dispose(); pvp.current?.dispose(); pvp.current = null; exitShift.current = null;
      scene.dispose(); sceneRef.current = null; delete window.__acidMine; delete window.__acidTamper; delete window.__acidHeeshee; delete window.__acidMazode; delete window.__acidWorms;
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onPageHide);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
      c.removeEventListener('touchstart', ts); c.removeEventListener('touchend', te); c.removeEventListener('touchcancel', tc);
      c.removeEventListener('pointerdown', pd); c.removeEventListener('pointermove', pm); c.removeEventListener('pointerup', pu); c.removeEventListener('pointercancel', pu);
      window.removeEventListener('blur', stopInput); document.removeEventListener('visibilitychange', hidden);
      clearInterval(tick); clearInterval(flavor); clearTimeout(lightsTimer); delete window.__acidHorror; audio?.danceBeat(false);
      audio?.dread(false); audio?.leave(); // clocking out: the normal music comes back
    };
  }, []);

  // while he follows: a quiet heartbeat, quicker the closer he is
  useEffect(() => {
    if (!visitor || !audio) return;
    let id;
    const beat = () => {
      if (doomRef.current) { id = setTimeout(beat, 1000); return; }
      const level = parseFloat(dreadEl.current?.style.getPropertyValue('--dread') || '0.3') || 0.3;
      audio.heartbeat(level);
      id = setTimeout(beat, 60000 / (58 + 52 * level));
    };
    id = setTimeout(beat, 1200);
    return () => clearTimeout(id);
  }, [visitor, audio]);

  // Horror Night, once the lights are out: screams far off, crying, whispers when one of them is close, and a
  // heartbeat that hammers harder the closer the nearest one is. All synthesized (audio.js), all placed around you.
  useEffect(() => {
    if (!dark || !audio) return;
    const quiet = () => doomRef.current || !!battleRef.current || document.hidden || done.current;
    const around = (r0, r1) => { const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0); return [Math.cos(a) * r, Math.sin(a) * r]; };
    const rel = (m) => { const s = sceneRef.current; if (!s) return [0, -3]; const dx = m.x - s.pos.x, dz = m.z - s.pos.y; return [dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), -dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw)]; };
    const timers = [];
    const every = (fn, lo, hi, first = lo) => { let id; const go = (ms) => { id = setTimeout(() => { if (!quiet()) fn(); go(lo + Math.random() * (hi - lo)); }, ms); timers.push(() => clearTimeout(id)); }; go(first + Math.random() * (hi - lo) * 0.3); };
    every(() => audio.scream(...around(16, 30)), 16000, 38000, 5000);
    every(() => audio.sob(...around(7, 15)), 20000, 42000, 11000);
    every(() => { const m = crewRef.current?.nearest(); if (m && m.dist < 7) audio.whisper(...rel(m)); }, 5000, 11000, 3000);
    let hb;
    const beat = () => {
      const c = crewRef.current?.closeness || 0;
      horrorEl.current?.style.setProperty('--near', c.toFixed(2));
      if (c > 0.05 && !quiet()) audio.thump(c);
      hb = setTimeout(beat, c > 0.05 ? 60000 / (62 + 78 * c) : 700);
    };
    hb = setTimeout(beat, 1500);
    return () => { for (const t of timers) t(); clearTimeout(hb); };
  }, [dark, audio]);
  const toggleFlash = () => {
    const v = !lowFlashRef.current; lowFlashRef.current = v; setLowFlash(v);
    try { localStorage.setItem(LOW_FLASH_KEY, v ? '1' : '0'); } catch { /* private mode */ }
    const scene = sceneRef.current;
    if (scene) scene.lowFlash = v;
    if (scene?.horror) scene.horror.flicker.calm = v;
  };

  // geiger clicks: they land at random like the real thing, on average every 1400 ms at one bar down to every 60 ms
  // at ten, with a small directional boost. Read live values so turning never restarts the timer.
  useEffect(() => {
    if (!audio) return;
    const wait = () => {
      const { bars, facing } = geiger.current;
      const mean = 1400 * (60 / 1400) ** ((bars - 1) / 9) / (1 + 0.2 * facing);
      return Math.max(12, -Math.log(1 - Math.random()) * mean);
    };
    let id = setTimeout(function click() { if (!doomRef.current && !sceneRef.current?.momentFrame) audio.tick(geiger.current.bars === 10 ? 1.3 : 1); id = setTimeout(click, wait()); }, wait());
    return () => clearTimeout(id);
  }, [audio]);

  useEffect(() => {
    const s = sceneRef.current; if (s) s.mining = holding && near && !mineError && !clockingOut;
    if (bucketShift) {
      if (holding && holdingRef.current && near && !mineError && !clockingOut && !done.current) {
        client.current.start(bucketRef.current.currentPoolId); setLine('MINING ACID. SOMEHOW.');
      }
      return () => { client.current?.stop().catch(() => {}); };
    }
    // Legacy shifts retain their original four-second collection rule.
    if (!holding || !near || done.current) return;
    const id = setInterval(() => {
      setProgress((p) => {
        const np = Math.min(1, p + 0.025);
        if (Math.random() < 0.3) audio?.chunk();
        return np;
      });
    }, 100);
    return () => clearInterval(id);
  }, [holding, near, mineError, clockingOut]);
  useEffect(() => {
    if (bucketShift || progress < 1 || done.current) return;
    let cancelled = false, timer;
    const go = async () => {
      if (done.current || cancelled) return;
      setStatus('WEIGHING YOUR BUCKET…');
      const ok = await onFinish();
      if (ok) done.current = true; else if (!cancelled) timer = setTimeout(go, 800);
    };
    go();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [progress >= 1]);

  const secs = Math.floor(elapsed / 1000);
  const showDuel = !battle && !doom && !mapOpen && !wildAsk && !stickIntro && !stolen && mazode?.phase !== 'caught';
  useEffect(() => { if (!showDuel && duelPickerRef.current) showDuelPicker(null); }, [showDuel]);
  const duelOffer = duel.invite || duel.target;
  const busy = !!(mineError || clockingOut || mapOpen || dance || picker || bugMenu || healMenu || battle || duelPicker ||
    duelOffer || wildAsk || stickIntro || npcAt || liftNear || doorNear || eggNear || near || holding || progress >= 1);
  const danger = !!(visitor || prey || lungeTarget || doom || purple || mazode || stolen || guideOut || scare ||
    ambushFlash || tamperFx || wrecked || worms.length || cutting.length);
  // A live battle, rescue or server event always takes priority. The shift
  // clock, check-ins and settlement keep running under the short camera cut.
  const interrupted = !!(danger || mineError || clockingOut || mapOpen || dance || picker || bugMenu ||
    healMenu || battle || duelPicker || duel.invite || wildAsk || stickIntro || progress >= 1);
  momentBlocked.current = interrupted;
  const inMoment = moment && !interrupted;
  useEffect(() => { if (moment && interrupted) setMoment(false); }, [moment, interrupted]);
  // Spent only once it is really on screen: a moment cancelled by a danger event stays armed for later in the shift.
  useEffect(() => {
    if (!inMoment) return;
    momentSpent.current = true;
    markGuideMoment(shift, me?.id);
  }, [inMoment, shift, me?.id]);
  return (
    <><div className={`m-play${inMoment ? ' is-bonding' : ''}${dark ? ' horror' : ''}${scare && !lowFlash ? ' m-shake' : ''}${tamperFx ? ' m-tampered' : ''}`} data-test="mine-play">
      <canvas ref={canvas} className="m-canvas" aria-label="First-person view of the mine tunnels" />
      <BunkmanjiShaft shift={shift} sceneRef={sceneRef} audio={audio} bug={shift.bug} bugName={shift.bug?.name} still={lowFlash || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
        guards={() => ({ battle: !!(battle || battleRef.current || prey || duelPicker), moria: inMoriaRef.current, hall: doomRef.current || isElHaloActive(), chase: mazodeRef.current?.phase === 'chase' || mazodeRef.current?.phase === 'caught',
          horror: !!horror, bonding: inMoment, menu: !!(picker || bugMenu || healMenu || mapOpen || dance || wildAsk || stickIntro || duel.invite), training: !!shift.training,
          away: !!(document.hidden || clockingOut || mineError || done.current || progress >= 1), busy: !!(purple || tamperFx || worms.length) })}
        onState={(state) => {
          if (state.result || Object.hasOwn(state, 'pending')) return accept(state);
          const next = { ...bucketRef.current, hp: state.hp, hurtBy: state.hurtBy };
          bucketRef.current = next; setBucket(next); setLine(HURT_LINES.bunkmanji);
        }} />
      {tamperFx && <div className="m-tamper-vignette" data-test="tamper-hold" aria-hidden="true" />}
      {tamperHit > 0 && <div key={tamperHit} className={`m-tamper-hit${lowFlash ? ' low' : ''}`} aria-hidden="true" />}
      {tier && <div className="m-dark" style={{ '--dark': [0, 0.15, 0.35, 0.65, 1][tier.tier - 1] }} aria-hidden="true" />}
      {friendshipOn && shift.shaft === '7' && !horror && shift.bug?.name && (
        <BugFriendship sceneRef={sceneRef} miner={me?.id} bug={shift.bug} trip={shift.guideTripNumber} blocked={inMoment || busy || danger} still={lowFlash} />
      )}
      <div className="m-hud tl">{training ? <span className="m-tier m-training-chip" data-test="mine-training-chip">TRAINING · {shift.training}/{shift.trainingOf}</span> : tier && <TierBadge tier={tier.tier} />}<div>SHIFT TIME {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</div><div className="m-dim">{near && progress < 1 && status === 'FIND THE ACID POOL' ? 'ACID FOUND. FILL THE BUCKET.' : status}</div>{carryingFossil && <div className="m-fossil-carry" data-test="fossil-carrying" role="status">{carryingFossil === 'amber' ? '◆ AMBER IN SATCHEL · REACH THE LIFT' : '◆ FOSSIL IN SATCHEL · REACH THE LIFT'}</div>}{shift.bug?.gym && !stolen && !guideOut && <GymChip gym={shift.bug.gym} />}{chimera && <div className="m-chimera" data-test="chimera-chip" style={{ '--chimera-vein': chimera.tint?.vein, '--chimera-eye': chimera.tint?.eye }}>⛏ {String(chimera.name).toUpperCase()} · {CHIMERA_MINE_MULT}×</div>}{guideOut && <div className="m-down" data-test="bug-fainted" role="status">{String(shift.bug?.name || shift.bugFainted?.name || 'YOUR BUG').toUpperCase()} FAINTED · NO HELP</div>}{otherMiners && <div className="m-others" data-test="others">{otherMiners}</div>}
        {showDuel && duelOffer && <div className="m-duel-action" data-test="mine-duel-action">
          {duel.invite && <div role="status">{duelOffer.incoming ? `${duelOffer.name} wants a ${duelOffer.size}v${duelOffer.size}`
            : `${duelOffer.size}v${duelOffer.size} sent to ${duelOffer.name}`}</div>}
          {duel.invite && !duelOffer.incoming
            ? <button type="button" className="m-link" disabled={duelBusy || clockingOut} onClick={() => changeDuel('cancel', duelOffer)}>WITHDRAW</button>
            : <button type="button" className="m-link" ref={duelAction} data-test="mine-duel-open" aria-haspopup="dialog" aria-keyshortcuts="C"
              disabled={duelBusy || clockingOut} onClick={() => showDuelPicker(duelOffer)}>
              {duelOffer.incoming ? 'REVIEW' : `CHALLENGE ${duelOffer.name.toUpperCase()}`}<span className="m-key"> · C</span>
            </button>}
        </div>}
      </div>
      <div className="m-hud tr">
        <div className={`geiger ${bars >= 8 ? 'hot' : bars >= 5 ? 'warm' : ''}${wrecked || tamperFx ? ' wrecked' : ''}`} data-test="geiger">ACID {'▮'.repeat(bars)}{'▯'.repeat(10 - bars)}</div>
        {bucket.peek != null && <div className="m-rod" data-test="peek">NEXT POOL <b>{Math.round(bucket.peek)}</b></div>}
        <div className="m-meters">{bucketShift && <div className={`m-bucket-status${bucket.sucking ? ' sucking' : ''}`} data-test="bucket-status">
          <span>{bucket.capacity > 100 ? 'HAUL' : 'BUCKET'} {Math.floor(bucket.collected)} / {bucket.capacity}{bucket.rich > 1.004 && <span className="m-rich" data-test="bucket-rich"> · ACID ×{bucket.rich.toFixed(2)}</span>}</span>
          <div className="m-bucket" role="progressbar" aria-label="Acid collected" aria-valuemin={0} aria-valuemax={bucket.capacity} aria-valuenow={bucket.collected}><div style={{ width: `${progress * 100}%` }} /></div>
          {bucket.sucking && <div className="m-suck-flecks" aria-hidden="true"><i /><i /><i /><i /></div>}
          {bucket.drillAuto && <div className="m-drill-auto" data-test="drill-auto">🛠️ YOUR BUG IS DRILLING</div>}
        </div>}
        {bucket.hp < MINER_HP && <div className="m-bucket-status m-health" data-test="health">
          <span>YOU {bucket.hp} / {MINER_HP}</span>
          <div className="m-bucket" role="progressbar" aria-label="Your health" aria-valuemin={0} aria-valuemax={MINER_HP} aria-valuenow={bucket.hp}><div style={{ width: `${100 * bucket.hp / MINER_HP}%` }} /></div>
        </div>}</div>
        <button className="m-link" disabled={clockingOut} onClick={() => clockOut()}>{clockingOut ? 'WEIGHING…' : 'CLOCK OUT'}</button>
        {dark && <button className="m-link m-flash-btn" data-test="flash-toggle" aria-pressed={lowFlash} onClick={toggleFlash}>{lowFlash ? 'FLASHING: LOW' : 'FLASHING: ON'}</button>}
        {!doom && !battle && <div className="m-tools">
          <button ref={mapButton} className="m-link" data-test="map-button" aria-haspopup="dialog" aria-expanded={mapOpen} disabled={clockingOut} onClick={() => showMap(true)}>MAP<span className="m-key"> M</span></button>
          <button className={`m-link m-dance-btn${dance ? ' on' : ''}`} data-test="dance-btn" aria-expanded={picker} aria-label={dance ? 'Stop dancing' : 'Dance'}
            onClick={() => (dance ? stopDance() : showPicker(!picker))}>{dance ? '■ STOP' : '♫ DANCE'}<span className="m-key"> B</span></button>
          {shift.bug && !stolen && !guideOut && !moriaBugGone && <button className={`m-link m-dance-btn${bugMenu ? ' on' : ''}`} data-test="bug-btn" aria-expanded={bugMenu} aria-label={`Tell your bug what to do${guideHp ? `, HP ${guideHp.hp} of ${guideHp.maxHp}` : ''}`}
            onClick={() => showBugMenu(!bugMenu)}>🐞 BUG{guideHp ? ` ${guideHp.hp}/${guideHp.maxHp}` : ''}<span className="m-key"> V</span></button>}
          {shift.bug && !stolen && !guideOut && kit.length > 0 && <button className={`m-link m-dance-btn${healMenu ? ' on' : ''}`} data-test="heal-btn" aria-expanded={healMenu}
            aria-label={`Heal your bug${guideHp ? `, HP ${guideHp.hp} of ${guideHp.maxHp}` : ''}`} onClick={() => { showBugMenu(false); showPicker(false); setHealMenu(!healMenu); }}>✚ {guideHp ? `${guideHp.hp}/${guideHp.maxHp}` : 'HEAL'}</button>}
        </div>}
      </div>
      {picker && !doom && !battle && <DancePicker current={dance} onPick={startDance} onClose={() => showPicker(false)} />}
      {mineError && <div className="m-recovery" role="alert">
        <span>{mineError.message}</span>
        <button className="m-btn" disabled={clockingOut} onClick={mineError.code === 'mine_reload' ? () => window.location.reload() : retry}>{mineError.code === 'mine_reload' ? 'RELOAD' : 'RETRY'}</button>
      </div>}
      {stolen && !(mazode && ['chase', 'caught', 'laugh', 'flee'].includes(mazode.phase)) && <div className="m-stolen" data-test="heeshee-stolen" role="status">Your bug is nowhere to be found. The Heeshee Mazode took it.</div>}
      <MazodeChase view={mazode} bugName={shift.bug?.name} onAnswer={(n, i) => mazodeActs.current?.answer(n, i)} />
      <div className="m-ticker" aria-live="polite">{line}</div>
      {chimera && lungeTarget && !prey && !battle && !doom && !mapOpen && <LungeReticle target={lungeTarget} scene={sceneRef} />}
      {prey && !battle && !doom && !mapOpen && (
        <div className="m-door-prompt m-stab" data-test="ambush-prompt">
          <span className="m-dim">{prey.name.toUpperCase()} HASN'T SEEN YOU.</span>
          <button className="m-btn" aria-keyshortcuts="X" disabled={clockingOut} onClick={stab} data-test="ambush">ASSASSINATE<span className="m-key"> · X</span></button>
        </div>
      )}
      {near && !prey && !dance && mazode?.phase !== 'caught' && (
        <div className="m-mine">
          {!bucketShift && <div className="m-bucket"><div style={{ width: `${progress * 100}%` }} /></div>}
          <button className={`m-btn big ${holding ? 'on' : ''}`} disabled={!!mineError || clockingOut} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); hold(true); }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(); } }} onBlur={release}>
            {progress >= 1 ? 'BUCKET FULL' : holding ? 'MINING…' : 'HOLD TO MINE'}
          </button>
          <div className="m-dim small">or hold SPACE</div>
        </div>
      )}
      {eggNear && !doom && !near && !prey && !dance && mazode?.phase !== 'caught' && (
        <div className="m-door-prompt" data-test="egg-prompt">
          <span className="m-dim">AN EGG. STILL WARM.</span>
          <button className="m-btn" onClick={() => grabEgg.current()} data-test="egg-take">[ PICK IT UP ]</button>
          <span className="m-dim small">or press G</span>
        </div>
      )}
      {liftNear && !doom && !battle && !near && !eggNear && !prey && !dance && mazode?.phase !== 'caught' && (
        <div className="m-door-prompt" data-test="lift-prompt">
          <span className="m-dim">IT PASSED AN INSPECTION. ONCE.</span>
          <button className="m-btn" disabled={clockingOut} onClick={() => takeLift.current()} data-test="lift-up">{clockingOut ? 'WEIGHING…' : '[ LIFT TO SURFACE ]'}</button>
          <span className="m-dim small">Clock out · game room · F</span>
        </div>
      )}
      {doorNear && !doom && !battle && !near && !eggNear && !prey && !dance && mazode?.phase !== 'caught' && (
        <div className="m-door-prompt" data-test="door-prompt">
          <span className="m-dim">A DOOR. VOICES BEHIND IT.</span>
          <button className="m-btn" onClick={() => openDoor.current()} data-test="door-open">[ OPEN THE DOOR ]</button>
          <span className="m-dim small">or press F</span>
        </div>
      )}
      {moriaNear === 'open' && !doom && !battle && !near && !eggNear && !liftNear && !doorNear && !prey && !dance && mazode?.phase !== 'caught' && (
        <div className="m-door-prompt m-moria-prompt" data-test="moria-prompt">
          <span className="m-dim">STAIRS GO DOWN INTO THE DARK.</span>
          <button className="m-btn" onClick={() => enterMoria.current()} data-test="moria-enter">[ GO IN ]</button>
          <span className="m-dim small">or walk in · F</span>
        </div>
      )}
      {/* Touch/coarse-pointer devices only (desktop never renders this): native label tap + compact iOS-keyboard input bar */}
      {moriaTouch && moriaHear && moriaNear !== 'open' && !doom && !battle && !near && !eggNear && !liftNear && !doorNear && !prey && !dance && mazode?.phase !== 'caught' && (
        <>
          {!moriaSpeakOpen && (
            <label htmlFor="moria-speak-input" className="m-moria-speak-pill" data-test="moria-speak">[ SPEAK ]</label>
          )}
          <form
            className={`m-moria-speak-bar${moriaSpeakOpen ? ' is-open' : ''}${moriaKb > 40 ? ' has-kb' : ''}`}
            style={{ '--moria-kb': `${moriaKb}px` }}
            data-test="moria-speak-bar"
            onSubmit={(e) => {
              e.preventDefault();
              if (!moriaHearRef.current) return;
              if (matchesMellonInput(moriaWord)) openMoriaByWord.current();
              else setMoriaWord('');
            }}
          >
            <input
              id="moria-speak-input"
              ref={moriaTyped}
              className="m-moria-typed"
              type="text"
              inputMode="text"
              enterKeyHint="go"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Speak, friend..."
              value={moriaWord}
              data-test="moria-typed"
              aria-label="Speak the password to open the Doors"
              onFocus={() => setMoriaSpeakOpen(true)}
              onBlur={() => {
                setMoriaSpeakOpen(false);
                setMoriaKb(0);
                try { window.scrollTo(0, 0); } catch { /* ignore */ }
              }}
              onChange={(e) => {
                const v = e.currentTarget.value;
                setMoriaWord(v);
                if (moriaHearRef.current && matchesMellonInput(v)) openMoriaByWord.current();
              }}
              onCompositionEnd={(e) => {
                const v = e.currentTarget.value;
                setMoriaWord(v);
                if (moriaHearRef.current && matchesMellonInput(v)) openMoriaByWord.current();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { e.currentTarget.blur(); }
                e.stopPropagation();
              }}
            />
            <button type="submit" className="m-moria-speak-go" data-test="moria-speak-go" onPointerDown={(e) => e.preventDefault()}>GO</button>
            <button type="button" className="m-moria-speak-close" data-test="moria-speak-close" aria-label="Close keyboard"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => { setMoriaWord(''); setMoriaSpeakOpen(false); moriaTyped.current?.blur(); }}>×</button>
          </form>
        </>
      )}
      {npcAt && !doom && !battle && !near && !eggNear && !liftNear && !doorNear && !moriaNear && !prey && !dance && !wildAsk && mazode?.phase !== 'caught' && (
        <NpcPrompt npc={npcAt} smokes={smokes} onTalk={() => npcActs.current?.talk()} onPickup={() => npcActs.current?.pickup()} />
      )}
      <div ref={dreadEl} className={`m-dread ${visitor ? 'on' : ''}`} aria-hidden="true" />
      {horror && <div ref={horrorEl} className={`m-horror-veil${dark ? ' on' : ''}`} aria-hidden="true" />}
      {banner && <div className="m-horror-banner" role="status" data-test="horror-banner">The lights feel wrong tonight…</div>}
      {scare > 0 && <JumpScare key={scare} calm={lowFlash} />}
      {ambushFlash && <div className={`m-ambush-flash${lowFlash ? ' calm' : ''}`} aria-hidden="true" />}
      {purple && <div className={`m-purple${lowFlash ? ' calm' : ''}`} role="status" data-test="purple"><p>{String(shift.bug?.name || 'Your bug').toUpperCase()} {[, 'IS DRINKING IT.', 'IS COMING BACK. SLOWLY.', 'HAS FALLEN OVER.'][purple]}</p></div>}
      {doom === true && <DoorHall elapsedMs={elapsed} onExit={closeDoor} />}
      {doom === 'moria' && <MoriaChamber elapsedMs={elapsed} audio={moriaAudio.current} lowFlash={lowFlash} Pad={MovePad} onExit={leaveMoria} bug={shift.bug && !stolen && !guideOut && !moriaBugGone ? { species: shift.bug.species, style: shift.bug.style || null, name: shift.bug.name || null } : null} onBugTaken={() => moriaBugTaken.current?.()} onFetchLostBug={() => moriaFetchLostBug.current?.()} onRescueBug={(bugId) => moriaRescueBug.current?.(bugId)} onMythrilState={() => api('GET', '/mines/moria/mythril')} onMythrilFound={async () => { await syncMoria(); return api('POST', '/mines/moria/bug-found'); }} onMythrilClaim={async () => { await syncMoria(); return api('POST', '/mines/moria/mythril'); }} onLembasState={() => api('GET', '/mines/moria/lembas')} onLembasEat={async () => { await syncMoria(); return api('POST', '/mines/moria/lembas'); }}
        reduceMotion={!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches} />}
      {battle && <Bout key={battle.id} bout={battle} reduced={!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches} onLine={battleMove} onForfeit={battleForfeit} onJar={battleJar} onClose={battleDone} closeLabel={battle.result === 'won' ? 'Back to mining' : 'Continue'} />}
      {!doom && !battle && (!near || mazode?.phase === 'chase' || (chimera && lungeTarget)) && !mapOpen && !dance && !worms.length && mazode?.phase !== 'caught' && ( // a worm on your face: the knife takes this corner (K / CUT); Space still swings
        <button type="button" className={'m-swing' + (mazodeReach ? ' in-reach' : '')} data-test="swing" data-reach={mazodeReach ? '1' : undefined} aria-label={mazodeReach ? 'Swing the pickaxe: the Heeshee Mazode is in reach' : 'Swing the pickaxe'} aria-keyshortcuts="Space"
          onPointerDown={(e) => { e.preventDefault(); npcActs.current?.swing(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); npcActs.current?.swing(); } }}>⛏<span>{mazodeReach ? 'HIT!' : 'SWING'}</span></button>
      )}
      <div className="m-movement" inert={doom || battle || mazode?.phase === 'caught' ? '' : undefined} aria-hidden={doom || battle || mazode?.phase === 'caught' || undefined} style={mazode?.phase === 'caught' ? { visibility: 'hidden' } : undefined}>
        <TiltControls onInput={move} onActiveChange={setTiltMode} paused={inMoment || holding || doom || !!battle || mapOpen || !!duelPicker} />
        {!tiltActive && <MovePad apply={move} chasing={mazode?.phase === 'chase'} />}
      </div>
      {inMoment && <GuideEncounter mine={sceneRef.current} miner={me?.id}
        trip={{ ...shift.bug, trips: shift.guideTripNumber }} ctx={audio?.ctx} sound={sound} onDone={() => setMoment(false)} />}
    </div>
    {showDuel && duelPicker && <DuelPicker key={duelPicker.id} match={duelPicker} party={duel.party}
      available={duelPicker.incoming ? duel.invite?.id === duelPicker.id : duel.target?.id === duelPicker.id} maxSize={duel.target?.maxSize || 0}
      busy={duelBusy} error={duelError} onClose={() => showDuelPicker(null)} onDecline={() => changeDuel('cancel', duelPicker)}
      onSubmit={(bugs) => changeDuel(duelPicker.incoming ? 'accept' : 'send', duelPicker, bugs)} />}
    {bugMenu && !doom && !battle && <BugOrders current={bugOrder} onPick={giveOrder} onClose={() => showBugMenu(false)} />}
    {healMenu && !doom && !battle && !guideOut && <HealKit kit={kit} onPick={applyHeal} onClose={() => setHealMenu(false)} />}
    {stickIntro && !doom && !battle && <StickIntro short={stickIntro.short} onDone={() => wildActs.current?.finishStickIntro()} onScratch={() => audio?.stickScratch()} onDim={(on) => { if (sceneRef.current) sceneRef.current.introDim = on; }} />}
    {wildAsk && !stickIntro && !doom && !battle && <WildPrompt wild={wildAsk} bugsRef={wildBugs} onFight={(bug) => wildActs.current?.fight(bug)} onLeave={() => wildActs.current?.leave()} />}
    {mapOpen && <MineMap maze={maze} explored={explored.current} pools={mapPools()} wilds={[...explored.current.wilds].map(id => sceneRef.current?.wilds.get(id)).filter(Boolean)}
      pose={chartPosition()} onClose={() => showMap(false)} returnFocus={mapButton} />}
    {battle && <Bout key={battle.id} bout={battle} nonModal reduced={!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches} onLine={battleMove} onForfeit={battleForfeit} onJar={battleJar} onClose={battleDone} closeLabel={battle.result === 'won' ? 'Back to mining' : 'Continue'} />}
    {!doom && <Worms worms={worms} cutting={cutting} onCut={(id, a) => cutWorm.current(id, a)} />}</>
  );
}

/** An old-timer within reach: what they said, how hurt they are, and TALK (or the smokes on the floor). The pick is always free: Space / SWING. */
function NpcPrompt({ npc, smokes, onTalk, onPickup }) {
  const [, tick] = useState(0);
  const left = Math.max(0, (npc.upAt || 0) - Date.now());
  useEffect(() => { if (!left) return undefined; const id = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(id); }, [left > 0, npc.upAt]);
  const hits = npc.hits > 0 && Date.now() - (npc.hitAt || 0) < HIT_FORGET_MS ? npc.hits : 0;
  const clock = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
  return (
    <div className="m-door-prompt m-npc" data-test="npc-prompt" role="group" aria-label={npc.name}>
      <span className="m-npc-name">{npc.name}{!left && <span className="m-dim small">{npc.title}</span>}</span>
      {npc.hello && <span className="m-npc-say m-dim" data-test="npc-hello">“{npc.hello}”</span>}
      {npc.say && <span className={`m-npc-say${left ? ' m-dim' : ''}`} data-test="npc-say" aria-live="polite">“{npc.say}”</span>}
      {left > 0 ? <span className="m-dim small" data-test="npc-down">OUT COLD · UP IN {clock}</span>
        : hits > 0 && <span className="m-npc-hits" data-test="npc-hits" aria-label={`${hits} of ${HITS_TO_DROP} hits`}>{'●'.repeat(hits)}{'○'.repeat(Math.max(0, HITS_TO_DROP - hits))}</span>}
      <div className="m-npc-acts">
        {left > 0 ? (npc.smokes > 0
          ? <button className="m-btn" data-test="npc-pickup" onClick={onPickup}>PICK UP {npc.smokes} {npc.smokes === 1 ? 'SMOKE' : 'SMOKES'}<span className="m-key"> · G</span></button>
          : <span className="m-dim small">{smokes ? `${smokes} BUMMED SMOKES IN YOUR POCKET` : 'NOTHING ON THE FLOOR'}</span>)
          : <button className="m-btn ghost" data-test="npc-talk" onClick={onTalk}>TALK<span className="m-key"> · T</span></button>}
      </div>
    </div>
  );
}

/**
 * A wild bug within reach: fight it with your mine party, or leave it. The partner leads unless a number says another
 * of the three does. CHANGE PARTY swaps who comes along, and that is kept for next time. Escape leaves.
 */
function WildPrompt({ wild, bugsRef, onFight, onLeave }) {
  const [stable, setStable] = useState(null), [changing, setChanging] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    api('GET', '/barn').then((b) => { if (on) setStable(b.stable || { bugs: [] }); }).catch(() => { if (on) setStable({ bugs: [] }); });
    return () => { on = false; bugsRef.current = []; };
  }, [wild.id]);
  const hatched = (stable?.bugs || []).filter((bug) => bug.stage === 'creature');
  const bugs = stable && (stable.party || hatched.map((bug) => bug.id)).map((id) => hatched.find((bug) => bug.id === id)).filter((bug) => bug && !bug.fainted);
  useEffect(() => { bugsRef.current = changing ? [] : bugs || []; });
  const type = typeOf(wild.species), wildHp = combatStats(wild.level, wild.species).maxHp, picks = stable?.partyPicks || [];
  const toggle = async (id) => {
    if (busy) return;
    setBusy(true);
    try { setStable((await api('POST', '/barn/party', { bugs: picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id] })).stable); } catch { /* the list stays as it was */ }
    setBusy(false);
  };
  const partyHasRare = hatched.some((x) => (x.partner || picks.includes(x.id)) && isRarePlus(x.species));
  const row = (bug) => `${bug.name.toUpperCase()} · ${(TYPES[typeOf(bug.species)]?.name || '').toUpperCase()} · LV ${bug.level}${bug.maxHp ? ` · ${bug.fainted ? 'FAINTED' : `${bug.hp}/${bug.maxHp} HP`}` : ''}`;
  return (
    <div className="m-dances m-orders m-wild" role="dialog" aria-label="A wild bug" data-test="wild-prompt">
      <div className="m-wild-card" data-test="wild-card"><BugCard species={wild.species} bug={{ name: wild.stray?.name || BY_ID[wild.species]?.name, level: wild.level, shiny: !!wild.shiny, style: wild.shiny ? { shiny: true } : null }} /></div>
      <p className="m-wild-what">{wild.ambush && <span className="m-ambush-tag">⚡ OUT OF THE CAVE-IN! · </span>}{(wild.stray ? '' : 'A ') + wildWhat(wild).toUpperCase()} · {(TYPES[type]?.name || 'BUG').toUpperCase()} · LEVEL {wild.level} · {wildHp} HP. {changing ? 'WHO COMES ALONG:' : bugs === null ? 'IT WAITS.' : bugs.length ? 'SEND IN:' : 'NONE OF YOUR BUGS CAN FIGHT.'}</p>
      {stable && <p className={`m-wild-have${keptOf(stable, wild.species) ? '' : ' new'}`} data-test="wild-have">{keptLine(keptOf(stable, wild.species)).toUpperCase()}</p>}
      {changing ? <>
        {hatched.map((bug) => { const inParty = bug.partner || picks.includes(bug.id), full = !inParty && picks.length >= 2, rareBlocked = !inParty && partyHasRare && isRarePlus(bug.species); return (
          <button key={bug.id} type="button" className={`m-dance${inParty ? ' on' : ''}`} aria-pressed={inParty} disabled={bug.partner || busy || full || rareBlocked} data-test="party-pick" onClick={() => toggle(bug.id)}>
            <span className="m-dance-icon" aria-hidden="true">{bug.partner ? '★' : inParty ? '✓' : '＋'}</span>
            <span className="m-dance-name">{row(bug)}{bug.partner ? ' · PARTNER' : rareBlocked ? ' · 1 RARE MAX' : ''}</span>
          </button>); })}
        <button type="button" className="m-dance" data-test="party-done" onClick={() => setChanging(false)}><span className="m-dance-icon" aria-hidden="true">‹</span><span className="m-dance-name">DONE · TWO COME ALONG</span></button>
      </> : <>
        {(bugs || []).map((bug, i) => { const lean = edge(typeOf(bug.species), type); return (
          <button key={bug.id} type="button" className={`m-dance${i === 0 ? ' on' : ''}`} data-test="wild-send" onClick={() => onFight(bug.id)}>
            <span className="m-dance-icon" aria-hidden="true">{lean > 0 ? '▲' : lean < 0 ? '▼' : '◆'}</span>
            <span className="m-dance-name">{i === 0 ? '' : 'LEAD WITH '}{row(bug)}{lean > 0 ? ` · BEATS ${(TYPES[type]?.name || '').toUpperCase()}` : lean < 0 ? ` · LOSES TO ${(TYPES[type]?.name || '').toUpperCase()}` : ''}</span><span className="m-key">{i + 1}</span>
          </button>); })}
        {hatched.length > 1 && <button type="button" className="m-dance m-wild-change" data-test="party-change" onClick={() => setChanging(true)}><span className="m-dance-icon" aria-hidden="true">⇄</span><span className="m-dance-name">CHANGE PARTY</span></button>}
        <button type="button" className="m-dance" data-test="wild-leave" onClick={onLeave}><span className="m-dance-icon" aria-hidden="true">✕</span><span className="m-dance-name">LEAVE IT</span><span className="m-key">ESC</span></button>
      </>}
    </div>
  );
}

/** v89: nine dances in a 3×3 grid. Number keys 1–9 do the same without opening it. */
function DancePicker({ current, onPick, onClose }) {
  const first = useRef(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="m-dances" role="dialog" aria-label="Dance" data-test="dance-picker" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      {DANCES.map((d, i) => (
        <button key={d.id} ref={i === 0 ? first : null} type="button" className={`m-dance${current === d.id ? ' on' : ''}`} data-test={`dance-${d.id}`} onClick={() => onPick(d.id)}>
          <span className="m-dance-icon" aria-hidden="true">{d.icon}</span><span className="m-dance-name">{d.name}</span><span className="m-key">{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

/** The BUG menu: four orders for your guide. Opens like the dance picker; 1 to 4 pick while it is open. */
function BugOrders({ current, onPick, onClose }) {
  const first = useRef(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="m-dances m-orders" role="dialog" aria-label="Tell your bug" data-test="bug-orders" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      {BUG_ORDERS.map((o, i) => (
        <button key={o.id} ref={i === 0 ? first : null} type="button" className={`m-dance${current === o.id ? ' on' : ''}`} aria-pressed={current === o.id} data-test={`bug-order-${o.id}`} onClick={() => onPick(o.id)}>
          <span className="m-dance-icon" aria-hidden="true">{o.icon}</span><span className="m-dance-name">{o.name}</span><span className="m-key">{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

/** The heal button's menu: what you carry from the General Store, one tap each. Shaped like the BUG menu. */
function HealKit({ kit, onPick, onClose }) {
  const first = useRef(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="m-dances m-orders m-heal" role="dialog" aria-label="Heal your bug" data-test="heal-kit" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      {kit.map((x, i) => (
        <button key={x.id} ref={i === 0 ? first : null} type="button" className="m-dance" data-test={`heal-${x.id}`} onClick={() => onPick(x.id)}>
          <span className="m-dance-icon" aria-hidden="true">{x.emoji}</span><span className="m-dance-name">{x.name} ×{x.have}</span><span className="m-key">+{x.hp}%</span>
        </button>
      ))}
    </div>
  );
}

/** Phone controls: stick for walking and gentle steering; hold the arrows to turn. Push the stick to its edge to sprint (not while chasing the Heeshee). */
function MovePad({ apply, chasing = false }) {
  const base = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);
  const stick = useRef({ x: 0, y: 0 });
  const turn = useRef(0); // -1 / 0 / +1 from the side buttons
  const active = useRef(false);
  const chasingRef = useRef(chasing);
  chasingRef.current = chasing;
  const push = () => {
    const { x, y } = stick.current;
    const pad = stickPad(x, y, { chasing: chasingRef.current });
    const t = turn.current || pad.t;
    setSprinting(pad.run);
    apply(pad.f, t, pad.run);
  };
  const pushRef = useRef(push);
  pushRef.current = push;
  // The chase starts or ends while the thumb is still on the stick: sprint stops (or comes back) without waiting for a move.
  useEffect(() => { if (active.current) pushRef.current(); }, [chasing]);
  const move = (e) => {
    if (!active.current) return;
    const r = base.current.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.current = { x, y }; setKnob({ x, y }); push();
  };
  // A pointer that only passes over the pad (a mouse, beside a keyboard) has nothing to let go of: it must not stop a walk held on the keys.
  const end = () => { if (!active.current) return; active.current = false; stick.current = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); push(); };
  // Pointer capture keeps the turn going if the thumb drifts a little off the button; letting go, a cancel, or losing capture stops it.
  const hold = (dir) => (e) => { e.preventDefault(); turn.current = dir; try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* capture unsupported */ } push(); };
  const release = () => { if (!turn.current) return; turn.current = 0; push(); };
  return (
    <div className="m-pad" data-test="mine-pad">
      <button type="button" className="m-turn" aria-label="Turn left" data-test="mine-turn-l"
        onPointerDown={hold(-1)} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>◂</button>
      <div className={'m-stick' + (sprinting ? ' sprint' : '')} ref={base} data-sprint={sprinting ? '1' : undefined} onPointerDown={(e) => { active.current = true; base.current.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} aria-label="Walk">
        <div className="m-knob" style={{ transform: `translate(${knob.x * 38}px, ${knob.y * 38}px)` }} />
      </div>
      <button type="button" className="m-turn" aria-label="Turn right" data-test="mine-turn-r"
        onPointerDown={hold(1)} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>▸</button>
    </div>
  );
}

const PURPLE_MS = 8000; // from the bug going for the purple acid to the shift ending

/** The shift ended because the partner drank purple acid. One way out. */
function Sick({ sick }) {
  const r = sick.result;
  return (
    <main className={`m-result m-sick${sick.taken ? '' : ' dying'}`} data-test="sick">
      <div className="hazard-bar" />
      <p className="m-sub">SHIFT REPORT</p>
      <h1 className="m-title" data-test="sick-title">{String(sick.name).toUpperCase()} {sick.taken ? 'LEFT WITH SOMEONE' : 'IS DYING'}</h1>
      <p className="m-story">{sick.taken ? 'He was waiting at the lift. It went without being asked. He left a ticket.' : 'It drank the purple acid. The shift is over.'}</p>
      <p className={sick.taken ? 'm-dim' : 'm-urgent'} role={sick.taken ? undefined : 'alert'} data-test="sick-next">{sick.taken ? 'THE BUG CENTER CAN GET IT BACK: ONE OF YOUR OTHER BUGS FOR PARTS, OR HALF YOUR CASH.' : DYING_GO.toUpperCase()}</p>
      {r && <p className="m-dim">{sick.taken ? 'THE SHIFT PAID' : 'THE ACID YOU HAD STILL PAID'} +${r.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>}
      <div className="m-actions">
        <button className={`m-btn${sick.taken ? '' : ' urgent'}`} onClick={() => navigate('/barn/center')} data-test="sick-center">[ BUG CENTER ]</button>
      </div>
    </main>
  );
}

/**
 * The lock-on: a red reticle over the miner the Chimera Pickaxe could lunge at, following them where they are drawn,
 * and the eye in the pick looks at them. Pointer events pass through it; SWING (Space) does the lunge.
 */
function LungeReticle({ target, scene }) {
  const el = useRef(null);
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const s = scene.current, box = el.current;
      if (s && box) {
        const drawn = s.miners?.map?.get(target.id), x = drawn ? drawn.x / TILE : target.x, y = drawn ? drawn.z / TILE : target.y;
        const at = s.screenOf(x, y, 1.15);
        box.style.left = `${Math.min(92, Math.max(8, at.x * 100))}%`; box.style.top = `${Math.min(80, Math.max(14, at.y * 100))}%`;
        box.style.opacity = at.front ? '' : '0';
        s.setChimeraLook({ x: Math.max(-1, Math.min(1, at.x * 2 - 1)), y: Math.max(-1, Math.min(1, 1 - at.y * 2)) });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); scene.current?.setChimeraLook(null); };
  }, [target.id]);
  return (
    <div className="m-lunge" ref={el} data-test="lunge-reticle" role="status" aria-label={`Locked on to ${target.name}. Swing to lunge.`}>
      <span className="m-lunge-ring" aria-hidden="true" /><span className="m-lunge-tag">{String(target.name).toUpperCase()} · SWING</span>
    </div>
  );
}

/** The partner drank the purple acid on a Heeshee shift, and went into the pick. One way out: back to the office. */
function ChimeraFused({ c, onBack }) {
  const r = c.result;
  return (
    <main className="m-result m-sick m-chimera-fused" data-test="chimera-fused" style={{ '--chimera-vein': c.tint?.vein, '--chimera-eye': c.tint?.eye }}>
      <div className="hazard-bar" />
      <p className="m-sub">SHIFT REPORT</p>
      <pre className="m-art m-chimera-art" aria-hidden="true">{CHIMERA_ART}</pre>
      <h1 className="m-title" data-test="chimera-title">{String(c.name).toUpperCase()} IS THE PICK NOW</h1>
      <p className="m-story">It drank the purple acid with the Heeshee watching. Something went wrong in the right way. Its legs went into the haft. Its eye is in the iron. It is not coming out.</p>
      <p className="m-urgent" role="alert" data-test="chimera-next">CHIMERA PICKAXE · {CHIMERA_MINE_MULT}× MINING · SWING TO LUNGE AT MINERS · IT SCREAMS WHEN IT EATS</p>
      <p className="m-dim">{String(c.name).toUpperCase()} HAS LEFT THE BARN. NO BUG CENTER, NO BILL.</p>
      {r && <p className="m-dim">THE ACID YOU HAD STILL PAID +${r.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>}
      <div className="m-actions">
        <button className="m-btn urgent" onClick={onBack} data-test="chimera-back">[ BACK TO THE SHIFT OFFICE ]</button>
      </div>
    </main>
  );
}
const CHIMERA_ART = String.raw`
      ,/\^^/\,
   __/ (  O  ) \__
  /__<|  \_/  |>__\
       \|||||/
        |:::|
        |:::|
        |:::|
       (_____)`;

function Result({ r, ctx, onOffice, onAgain, onLeave, starting, fare }) {
  const big = ['motherlode', 'aliens', 'diamonds'].includes(r.outcome);
  return (
    <main className={`m-result o-${r.outcome}${r.guideTrip ? ' guide-receipt' : ''} ${big ? 'jackpot' : ''}`}>
      <div className="hazard-bar" />
      <p className="m-sub">SHIFT REPORT</p>
      {!r.guideTrip?.gift && <pre className="m-art" aria-hidden="true">{ART[r.outcome]}</pre>}
      <h1 className="m-title">{r.title}</h1>
      {(!r.guideTrip || !r.training) && <p className="m-story">{r.text}</p>}
      {r.guideTrip && <GuideGift trip={r.guideTrip} ctx={ctx} />}
      {!!r.partnerBonus?.amount && <p data-test="lifetime-pay">{r.partnerBonus.name} · Lifetime Partner · +20% acid pay (+${r.partnerBonus.amount})</p>}
      {r.training && <p className="m-dim m-training-done" data-test="training-result">{r.training.trip >= r.training.of ? 'TRAINING DONE. YOUR NEXT SHIFT IS THE REAL SHAFT 7.' : `TRAINING TRIP ${r.training.trip} OF ${r.training.of}`}</p>}
      {r.pvp ? <div className="m-pay lost" data-test="pvp-loss">−${r.pvp.cash.toLocaleString('en-US')}</div> : <div className="m-pay">+${r.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}</div>}
      {r.pvp && <p className="m-twin" data-test="pvp-receipt">{r.pvp.by.toUpperCase()} TOOK {r.pvp.cash ? `$${r.pvp.cash}` : 'NO CASH (YOU HIT TODAY\'S LOSS CAP)'}{r.pvp.acid ? `, ${Math.floor(r.pvp.acid)} ACID` : ''}{r.pvp.tobacco?.length ? ` AND YOUR ${r.pvp.tobacco.map((t) => t.toUpperCase()).join(', ')}` : ''}. NO PAY FOR THIS SHIFT.</p>}
      {r.pvp?.fainted && <p className="m-twin" data-test="pvp-fainted">{typeof r.pvp.fainted === 'string' ? r.pvp.fainted.toUpperCase() : 'YOUR BUG'} FAINTED. <button className="m-link" onClick={() => navigate('/barn/center')}>BUG CENTER ►</button></p>}
      {r.twin && <p className="m-twin" data-test="twin">THE OTHER FAUN WAS WAITING AT THE ELEVATOR. HE TOOK ${r.twin.took.toLocaleString('en-US', { maximumFractionDigits: 2 })} AND SAID THANK YOU.</p>}
      {r.capacity != null && <p className="m-dim">{r.collected.toLocaleString('en-US', { maximumFractionDigits: 2 })} / {r.capacity} UNITS COLLECTED{r.rich ? <span data-test="result-rich"> · ACID QUALITY ×{r.rich.toFixed(2)}</span> : null}{r.sucked > 0 ? <span data-test="result-sucked"> · WORMS DRANK {Number(r.sucked).toLocaleString('en-US', { maximumFractionDigits: 2 })}</span> : null}</p>}
      {r.fossil && <p className="m-twin" data-test="fossil-result">{r.fossil.kind === 'amber' ? 'AMBER LUMP' : 'SHALE FOSSIL'} BROUGHT UP ALIVE · {r.fossil.where === 'farm' ? 'BARN FULL — ON ICE AT GFR FARMS' : 'UNDER A HEAT LAMP IN THE BARN'}.</p>}
      {r.fossilsSteeped > 0 && <p className="m-dim" data-test="fossil-steeped">SHAFT 13 VAPORS STEEPED YOUR INCUBATING {r.fossilsSteeped === 1 ? 'FOSSIL' : 'FOSSILS'} (−4H).</p>}
      {r.fossilLost && <p className="m-twin" data-test="fossil-lost">THE {r.fossilLost === 'amber' ? 'AMBER LUMP' : 'SHALE FOSSIL'} IN YOUR SATCHEL WAS TAKEN.</p>}
      {r.bugReturned && <p className={`m-dim m-bug-back${r.bugShaken ? ' shaken' : ''}`} data-test="heeshee-return">YOUR BUG IS BACK. HE'S SHAKEN UP, BUT THE CIGARETTES HELPED.</p>}
      <p className="m-dim">BANKROLL NOW ${r.bankroll.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>
      <div className="m-actions">
        {r.guideTrip && r.guideTrip.trips >= r.guideTrip.goal && <button className="m-btn" onClick={onOffice} disabled={starting}>[ SHAFT 13 OFFICE ]</button>}
        <button className="m-btn" disabled={starting} onClick={onAgain}>[ ANOTHER SHIFT{fare ? ` · $${fare} FARE` : ''} ]</button>
        <button className="m-btn ghost" disabled={starting} onClick={onLeave}>[ BACK TO THE CARD ROOM ]</button>
      </div>
    </main>
  );
}
