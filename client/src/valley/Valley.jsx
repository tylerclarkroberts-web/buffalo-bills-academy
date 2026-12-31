import { weatherName } from './weatherCues.js';
import { hauntAt } from '../../../server/valley/haunts.js';
import { lampSeconds } from '../../../server/valley/nightShift.js';
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { reducedMotion } from '../themes/store.js';
import { arrivalFrame, duration, impact, vista, createCartRide, stepCartRide, CART_PORTAL } from './arrival.js';
import { Rescue } from './Rescue.jsx';
import { createScene } from './scene.js';
import { regions, region, distance, waterDepth, clearLine } from '../../../server/valley/land.js';
import { atFossil, diveSite, diveThreshold } from '../../../server/valley/diving.js';
import { nearestPass } from '../../../server/valley/traces.js';
import { lavaDistance } from '../../../server/valley/lava.js';
import { Lesson, AcidLesson } from './FieldGuide.jsx';
import { approach } from './inspector.js';
import { inspector } from '../../../server/valley/mystery.js';
import { JAR_TIERS } from '../../../server/engine/jars.js';
import { species, capacity, acidValueTier, firstAcidValue, drillArmValue, medic, SEEP_REACH } from '../../../server/valley/catalog.js';
import {
  firstSurveys,
  learning,
  requirement,
  PULSE_PERIOD,
  PULSE_CENTER,
  sealWidth,
  sealsNeeded,
  clues,
  studyTicks,
  noteTypes,
} from '../../../server/valley/research.js';
import { nearbyService } from './Outpost.jsx';
import MinerLocker from './MinerLocker.jsx';
import { nearbyExhibits } from './displays.js';
import { Giant, Warning, escapePoint } from './DinoLog.jsx';
import { dinosaurs, nearbyHide, isPredator, pursuer } from '../../../server/valley/dinosaurField.js';
import { DrillHud } from './Training.jsx';
import { practiceCommands } from '../../../server/valley/training.js';
import { useCaseFilm, CaseCaption } from './Casebook.jsx';
import { preferences, savePreferences } from './preferences.js';
import { insideStrike } from '../../../server/valley/encounters.js';
import { Details, Radar } from './panels.jsx';
import { sizeName } from '../../../server/valley/expedition.js';
import FactCard from '../barn/FactCard.jsx';
import BunkmanjiValley from './BunkmanjiValley.jsx';
import TrainerBattle from './TrainerBattle.jsx';
import CampaignDialogue from './campaign/CampaignDialogue.jsx';
import CampaignJournal from './campaign/CampaignJournal.jsx';
import NuisanceEncounter from './campaign/NuisanceEncounter.jsx';
import HudSpacing from './HudSpacing.jsx';
import { TreeRocksActions, TreeRocksTooltip } from './TreeRocksHud.jsx';
import { GoatActions } from './GoatHud.jsx';
import { GrappleAction, GrappleReticle, GrappleTooltip } from './GrappleHud.jsx';
import { bestGrappleTree } from '../../../server/valley/grapple.js';
import TouchThreat, { useCoarsePointer } from './TouchThreat.jsx';
import './valley.css';

const keyMap = {
  KeyE: 'main',
  KeyU: 'findAcid',
  KeyI: 'inspect',
  KeyQ: 'skill',
  KeyF: 'guard',
  KeyP: 'lamp',
  KeyR: 'recall',
  KeyC: 'capture',
  KeyG: 'tag',
  Space: 'dodge',
  KeyX: 'scan',
  KeyN: 'dive',
  KeyY: 'look',
  KeyH: 'sneak',
  KeyL: 'bait',
  KeyT: 'track',
  Tab: 'next',
  KeyM: 'map',
  KeyJ: 'journal',
  KeyK: 'campaign',
  KeyB: 'camp',
  KeyV: 'climbTree',
  KeyO: 'grapple',
  KeyZ: 'throwRock',
  Escape: 'menu',
};
const walkKeys = [
  'ShiftLeft',
  'ShiftRight',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'KeyZ',
  'KeyV',
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function skyLabel(s, me) {
  const area = region(me.x, me.z);
  const coastal = area === 2 || area === 6;
  if (!s.safe && coastal && s.floodWarning) return 'Flood in ' + Math.ceil(300 - s.time % 300) + 's';
  if (s.warning) return weatherName(s.warning, area) + ' in ' + s.changeIn + 's';
  const tide = !s.safe && coastal && s.event === 'Eclipse flood'
    ? s.low ? 'Great ebb' : 'Flood'
    : s.low ? 'low tide' : 'high tide';
  return (s.night ? 'Night' : 'Day') + ' · ' + weatherName(s.weather, area) + ' · ' + tide;
}

const bearing = (me, other) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
    (Math.round((Math.atan2(other.x - me.x, me.z - other.z) * 4) / Math.PI) + 8) % 8
  ];
const facing = (me, a) => Math.cos(Math.atan2(a.x - me.x, me.z - a.z) - me.yaw) > 0.5;

const CAMPAIGN_KINDS = new Set(['campaignNpc', 'campaignRune', 'campaignObj']);
function info(s, selection) {
  const me = s.players.find((p) => p.id === s.me);
  const station = nearbyService(s, me);
  const near = [
    ...nearbyExhibits(s, me),
    ...(station ? [station] : []),
    ...s.wilds,
    ...s.players.filter((p) => p !== me),
    ...s.nodes.filter((n) => n.kind !== 'track' && n.kind !== 'bait' && n.kind !== 'nest' && distance(n, me) < 9),
    ...(s.campaign?.npcs || []).filter((n) => distance(n, me) < 9).map((n) => ({ ...n, kind: 'campaignNpc' })),
    ...(s.campaign?.worldRunes || []).filter((r) => distance(r, me) < 9).map((r) => ({ ...r, kind: 'campaignRune', name: 'Rune ' + r.numeral + ' · ' + r.name })),
    ...(s.campaign?.objectives || []).filter((o) => distance(o, me) < 9).map((o) => ({ ...o, kind: 'campaignObj' })),
  ].sort((a, b) => distance(a, me) - distance(b, me));
  const hunt = s.wilds.find((a) => a.id === s.hunt);
  // Miners arrive with their backs to the empty cart. Leave the trail and
  // nearby players in focus until they turn around, tap it or bring cargo.
  const freight = near.find((a) => {
    if (a.kind === 'acid') return !s.safe && !s.target && !s.acid && !s.home.acid && distance(a, me) <= 5;
    if (a.kind !== 'cart' || !s.safe || me.duel || distance(a, me) > 5) return false;
    return s.home.acid || facing(me, a);
  });
  // After sealing the millipede the only job here is getting it to camp.
  // A nearby supply or another miner must not displace the return marker.
  const target = s.clearing
    ? hunt || s.wilds.find(a => a.county) || s.nodes.find(a => a.kind === 'inspector')
    : hunt ||
    (s.observation && near.find((a) => a.id === s.observation.id)) ||
    (me.mining && (!me.mining.bug || distance(me, me.mining) <= 6) && near.find(a => a.id === me.mining.id)) ||
    near.find((a) => a.id === (me.duel || selection)) ||
    near.find((a) => (a.kind === 'inspector' && distance(a, me) <= 5) || (a.county && !s.safe && distance(a, me) < 12)) ||
    freight ||
    (s.guide?.firstHunt && !s.safe && near.find((a) => a.id === s.guide.id && distance(a, me) <= 12)) ||
    near.find((a) => a.kind && a.id === s.guide?.id && distance(a, me) <= 5) ||
    near.find(
      (a) =>
        a.display &&
        distance(a, me) <= 5 &&
        (!station || station.place === 'pen' || distance(a, me) < distance(station, me))
    ) ||
    station ||
    // Campaign NPCs, runes and objectives within reach take priority over
    // distant wild bugs both in camp and in the field so Talk / Collect Rune /
    // Retrieve reliably appear when standing next to them.
    near.find((a) => CAMPAIGN_KINDS.has(a.kind) && distance(a, me) <= 6.5) ||
    near.find((a) => (s.safe ? !!a.partner || a.inspectable : !a.partner) && distance(a, me) < (a.kind ? 5 : 20));
  const canContest = target?.owner && target.owner !== s.me && !target.spent && !hunt;
  const main = target?.kind ? 'use' : target?.partner ? 'duel' : canContest ? 'contest' : 'attack';
  const label =
    main === 'use'
      ? {
          inspector: 'Take notebook',
          cart: !s.home.acid ? 'Read' : 'Load & send',
          case: 'Inspect',
          keepsake: 'Inspect',
          trace: 'Read trace',
          service: { locker: 'Miner locker', stove: 'Cook', desk: 'Study', station: 'Forecast', exhibit: 'Bug card' }[target.place] || 'Visit',
          sign: 'Study',
          card: 'Read',
          relic: 'Tune',
          chair: 'Sit',
          campaignNpc: 'Talk',
          campaignRune: 'Collect Rune',
          campaignObj: 'Retrieve',
        }[target.kind] || 'Gather'
      : main === 'duel'
        ? 'Challenge'
        : main === 'contest'
          ? 'Contest'
          : hunt
            ? 'Attack'
            : 'Engage';
  return { me, pet: me.partner, near, target, hunt, main, label };
}

// Keep the first crossing to one instruction. The Log has the full checklist.
function fieldHint(s, guide, jar, outOfJars) {
  if (s.findingAcid || s.findingGoats || s.acid || guide?.label === 'Inspector') return null;
  if (guide?.label === 'Arthropleura') return 'Engage the millipede · Your partner will fight';
  if (guide?.label === 'Bank specimen') return 'Cross the camp ring to keep the millipede';
  if (guide?.label === 'Bank catch') return 'Cross the camp ring to keep your catch';
  if ((!learning(s.home) && !guide?.firstHunt) || s.home.acid) return null;
  if (s.haul.length) return 'Get to camp alive to keep your catch';
  if (guide?.kind === 'sign') return 'Study each sign along the trail';
  switch (guide?.label) {
    case 'Tag a local':
      return 'Engage a local bug · Tagging costs no jar';
    case 'Timecard':
      return 'Read the Inspector’s timecard';
    case 'Sample':
      return 'Gather a supply here · Get it back alive';
    case 'Study behavior':
      return 'Guard a strike or sneak up on a feeding bug';
    case 'Watch quietly':
      return 'Sneak · Stand still facing a meal or nap within 18 m';
    case 'File at camp':
      return 'Cross the camp ring to file your survey';
    case 'Ready to catch':
      return jar ? species[guide.species].name + ' · Catch on green' : outOfJars;
  }
  if (s.safe && !s.home.pin && learning(s.home))
    return s.home.reports.length + '/' + firstSurveys + (firstSurveys === 1 ? ' survey' : ' surveys') + ' · Open Log';
  return null;
}

// The pick can disappear under a held finger. Stop the browser's synthetic
// tap from hitting the action that moved into its place (usually Dodge).
// A native, non-passive listener keeps the pointer hold and cancels only the tap.
function pickTouch(button) {
  const preventTap = event => event.preventDefault();
  button.addEventListener('touchstart', preventTap, { passive: false });
  return () => button.removeEventListener('touchstart', preventTap);
}

function Joystick({ input }) {
  const [pos, set] = useState([0, 0]);
  function drag(e) {
    const r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2;
    const k = Math.max(r.width * 0.27, Math.hypot(x, y));
    input.current.joy = [x / k, y / k];
    set([(x / k) * 28, (y / k) * 28]);
  }
  return (
    <div
      className="ev-stick"
      aria-label="Walk"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
      }}
      onLostPointerCapture={() => {
        input.current.joy = [0, 0];
        set([0, 0]);
      }}
    >
      <i style={{ transform: 'translate(' + pos[0] + 'px,' + pos[1] + 'px)' }} />
    </div>
  );
}
function Meter({ value, total = 100, kind, guard = false, exposed = false }) {
  return (
    <div className={'ev-meter ' + kind + (exposed ? ' exposed' : '')}>
      <i style={{ width: (100 * Math.max(0, value)) / total + '%' }} />
      {guard && <span className="ev-guard" aria-hidden="true" />}
    </div>
  );
}

function SoundButton({ sound, toggleSound }) {
  return (
    <button
      data-act="sound"
      aria-label={sound ? 'Mute sound' : 'Enable sound'}
      aria-pressed={sound}
      onClick={toggleSound}
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor" />
        <path d={sound ? 'M16 8Q20 12 16 16 M19 5Q26 12 19 19' : 'M16 9L22 15 M16 15L22 9'} />
      </svg>
    </button>
  );
}

export default function Valley({ onExit, sound, audio, toggleSound, arrival }) {
  const canvas = useRef(),
    view = useRef(),
    ws = useRef(),
    act = useRef(),
    exit = useRef(onExit);
  exit.current = onExit;
  const [options, configure] = useState(preferences);
  const [celebration, celebrate] = useState(null);
  const input = useRef({
    keys: new Set(),
    joy: [0, 0],
    yaw: -0.165,
    pitch: 0.31,
    distance: options.zoom,
    reduced: options.still || reducedMotion(),
  });
  const curtain = useRef();
  const [death, setDeath] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [cartDir, setCartDir] = useState(0);
  const [cartCommitted, setCartCommitted] = useState(false);
  const [cartMoved, setCartMoved] = useState(false);
  const [acidDismissed, setAcidDismissed] = useState(0);
  const [stranded, setStranded] = useState(false);
  const [s, set] = useState(),
    [selection, select] = useState(null),
    [panel, show] = useState(''),
    [error, fail] = useState(''),
    [attempt, retry] = useState(0);
  const silent = !sound;
  const touchHud = useCoarsePointer();
  const [preview, place] = useState(null);
  const [autoRun, setAutoRun] = useState(false);
  const [sneak, setSneak] = useState(false);
  const pointerPos = useRef(null);
  const [campaignModal, setCampaignModal] = useState(null);
  const [dialogueNpc, setDialogueNpc] = useState(null);
  const [card, setCard] = useState(null);
  const [locker, setLocker] = useState(null);
  const [localNote, setLocalNote] = useState('');
  const localNoteTimer = useRef(null);
  const snapAtRef = useRef(0);
  const [pulseLag, setPulseLag] = useState(0);
  const flashNote = (msg) => {
    setLocalNote(msg);
    clearTimeout(localNoteTimer.current);
    localNoteTimer.current = setTimeout(() => setLocalNote(''), 2200);
  };
  useEffect(() => () => clearTimeout(localNoteTimer.current), []);
  const state = useRef();
  const current = s && info(s, selection);
  const { me, pet, target, hunt, near, main, label } = current || {};
  const pursued = pursuer(s?.dinosaurs);
  const visitor =
    pursued ||
    (!hunt &&
      !me?.duel &&
      !me?.swimming &&
      s?.dinosaurs
        ?.filter((d) => d.fade > 0.2 && distance(d, me) < 115)
        .sort((a, b) => distance(a, me) - distance(b, me))[0]);
  const watchingDino = visitor && (pursued || !target);
  const shelter = me && nearbyHide(me);
  const concealed = shelter && me.sneaking && (!pursued || pursued.mode === 'search');
  const pool = me?.swimming && diveSite(me);
  const newFossil = pool && !s.home.diveLog?.includes(pool.id);
  const recordable = newFossil && atFossil(me, pool);
  const canDive = me?.swimming && !!pet.hp && (me.diving || me.depth >= diveThreshold);
  const cart = target?.kind === 'cart';
  const cartAway = cart && !s.home.acid && s.home.lastShipment && Math.abs(s.time - s.home.lastShipment.at) < 2;
  const seep = target?.kind === 'acid';
  const seepValue = seep ? drillArmValue(firstAcidValue(me.partner, target), s.drillArm && !!pet?.hp) : 0;
  const seepTier = seep ? (target.tier || acidValueTier(seepValue)) : null;
  const full = seep && !!(s.acid || s.home.acid);
  const burned = !!(s?.burned || me?.burned);
  const canSearch = !burned && !!pet?.hp && !s.acid && !s.home.acid && !s.clearing && !s.drill && !s.lesson &&
    !me.swimming && !pursued && !me.duel && !hunt && !s.target;
  const canMine = canSearch && seep && ((me.mining?.id === target.id && !me.mining.bug) || distance(me, target) <= SEEP_REACH);
  const track = s?.nodes
    .filter((n) => n.kind === 'track' && (!s.home.pin || !n.species || n.species === s.home.pin))
    .sort((a, b) => distance(a, me) - distance(b, me))[0];
  const cam = input.current;
  cam.preview = preview;
  cam.quality = options.quality;

  function adjust(name, value) {
    const updated = { ...options, [name]: value };
    if (name === 'zoom') cam.distance = value;
    if (name === 'still') cam.reduced = value || reducedMotion();
    configure(updated);
    savePreferences(updated);
    audio.mix(updated);
  }
  function endCelebration() {
    cam.homecoming = 0;
    celebrate(null);
  }
  cam.target = target?.id;
  cam.panel = s?.lesson || (card ? 'card' : panel);
  cam.autoRun = autoRun;
  const inField = !!(s && !s.safe && !me.swimming && pet.hp && !hunt && !me.duel && !s.target);
  const canSneak = (inField && !s.clearing) || (!!pursued && !me.swimming);
  cam.sneak = canSneak && sneak;
  useEffect(() => {
    if (!canSneak) setSneak(false);
  }, [canSneak]);
  function beginArrival(ride = false) {
    cam.keys.clear();
    cam.joy = [0, 0];
    cam.drag = null;
    cam.elapsed = 0;
    cam.cartThrottle = 0;
    cam.lastThrottle = 0;
    cam.cartMovedFlag = false;
    cam.cartAudio = { nextWheels: 0.18, nextBrake: 0 };
    cam.film = ride ? createCartRide() : arrivalFrame(0, cam.reduced, false);
    setCartDir(0);
    setCartCommitted(false);
    setCartMoved(false);
    show('');
    setPlaying(true);
    if (ride) audio.stopSong();
    audio.sceneCue(cam.film.ride ? 'gate' : 'rift');
  }
  function finishArrival() {
    if (cam.film) audio.stopScene();
    if (cam.film && (cam.film.ride ? !cam.film.done : cam.elapsed < duration)) audio.stopSong();
    cam.cartThrottle = 0;
    cam.keys.clear();
    cam.film = null;
    setCartDir(0);
    setPlaying(false);
  }
  // Advance on rendered frames only. Shader compilation, admission and hidden
  // tabs shouldn't consume the landing before the player sees the portal.
  function advanceFilm(dt) {
    if (document.hidden) return;
    if (cam.film.ride) {
      const prev = cam.film;
      const throttle = cam.cartThrottle || Number(cam.keys.has('cartUp')) - Number(cam.keys.has('cartDown'));
      if (throttle !== cam.lastThrottle) {
        cam.lastThrottle = throttle;
        setCartDir(throttle);
      }
      const film = stepCartRide(prev, throttle, dt);
      if (film.done) return finishArrival();
      if (film.committed && !prev.committed) {
        setCartCommitted(true);
        audio.sceneCue('charge');
      }
      if (!cam.cartMovedFlag && film.distance > 12) {
        cam.cartMovedFlag = true;
        setCartMoved(true);
      }
      const ca = cam.cartAudio;
      if (film.shot === 'tunnel') {
        audio.tunnel(film.distance, film.committed ? 1 : 0, true);
        if (Math.floor(film.distance / 4.5) !== Math.floor(prev.distance / 4.5)) {
          audio.sceneCue('joint', clamp(Math.abs(film.speed) / 18, 0.35, 1.2));
        }
        const absSpeed = Math.abs(film.speed);
        const sr = clamp(absSpeed / 32, 0, 1);
        const fastShift = Math.abs(prev.speed) < 15 && absSpeed >= 15;
        if (absSpeed < 0.8) {
          ca.nextWheels = Math.min(ca.nextWheels, film.t + 0.12);
        } else if (fastShift || (absSpeed > 2.4 && film.t >= ca.nextWheels)) {
          const fast = absSpeed >= 15;
          audio.sceneCue(fast ? 'wheelsFast' : 'wheels', sr);
          ca.nextWheels = film.t + (fast ? 1.45 : 1.7);
        }
        if (!film.committed && throttle < 0 && prev.speed > 9 && film.t >= ca.nextBrake) {
          audio.sceneCue('brake', clamp(prev.speed / 26, 0.38, 0.85));
          ca.nextBrake = film.t + 0.85;
        }
      } else {
        if (prev.shot === 'tunnel') audio.sceneCue('rift');
        if (prev.liftTime < 0.25 && film.liftTime >= 0.25) audio.sceneCue('brake');
        if (prev.liftTime < 0.92 && film.liftTime >= 0.92) audio.sceneCue('shut');
      }
      cam.film = film;
      const el = curtain.current;
      if (el) {
        el.dataset.shot = film.shot;
        el.classList.toggle(
          'ev-crossing',
          (film.shot === 'tunnel' && film.committed && film.distance >= CART_PORTAL - 6) ||
            (film.shot === 'lift' && film.liftTime < 0.28)
        );
        el.style.setProperty('--title', 0);
        el.style.setProperty('--shade', film.shade);
        el.style.setProperty('--bars', film.bars);
      }
      return;
    }
    const t = cam.elapsed;
    cam.elapsed += dt;
    if (cam.elapsed >= duration) return finishArrival();
    const film = arrivalFrame(cam.elapsed, cam.reduced, false);
    if (t < impact && cam.elapsed >= impact) audio.cue('landing');
    if (t < vista && cam.elapsed >= vista) audio.cue('vista');
    cam.film = film;
    const el = curtain.current;
    if (el) {
      el.dataset.shot = film.shot;
      el.classList.remove('ev-crossing');
      el.style.setProperty('--title', film.title);
      el.style.setProperty('--shade', film.shade);
      el.style.setProperty('--bars', 1 - film.blend);
    }
  }
  const watcher = s && !s.safe && !me.swimming && s.wilds.find((w) => w.watching);
  const threatened =
    !!s &&
    !s.safe &&
    (!!pursued ||
      !!watcher ||
      me.hurt > 0 ||
      pet.hurt > 0 ||
      s.wilds.some(
        (w) =>
          w.aim &&
          (insideStrike(w.aim, me) ||
            insideStrike(w.aim, pet) ||
            distance(w.aim, me) < w.aim.r + 1.5 ||
            distance(w.aim, pet) < w.aim.r + 1)
      ));
  const contest = hunt?.contest;
  const challengeAt = contest?.start;
  const lava = me ? lavaDistance(me.x, me.z) : Infinity;
  const shark = me?.shark?.at > s?.time;
  const hazard = shark || lava <= 0;
  const danger = threatened || !!contest || hazard;
  const discovery = useCaseFilm(s, cam, audio, danger || !!death || playing || !!panel || !!card || !!error);
  const incoming = s && !s.safe && s.wilds.find((w) => w.aim && (insideStrike(w.aim, me) || insideStrike(w.aim, pet)));
  const pass = me && !hunt && !me.duel && !s.drill && !me.swimming && nearestPass(s.time, me);
  const call = s && !target && s.wilds.find((w) => w.encounter?.call);
  useEffect(() => {
    if (!celebration) return;
    if (panel || card || danger || s?.invite || me?.duel || !s?.safe || error) {
      endCelebration();
      return;
    }
    const stop = (event) => { if (!event?.repeat) endCelebration(); };
    const timer = setTimeout(stop, 3800);
    window.addEventListener('pointerdown', stop, true);
    window.addEventListener('keydown', stop, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', stop, true);
      window.removeEventListener('keydown', stop, true);
    };
  }, [celebration, !!panel, !!card, !!s?.invite, !!me?.duel, s?.safe, error, danger]);
  const canInspect = !s?.clearing && target?.inspectable && !danger && !hunt?.ready && !me.duel;
  function inspect(a) {
    if (!a || danger) return;
    if (a.inspectable) send({ act: 'inspect', id: a.id });
    audio.cue('tap');
    cam.keys.clear();
    cam.joy = [0, 0];
    setCard(a);
  }
  // Even if a strike is already incoming, a new rival gets a visible warning.
  // Use the start time so repeated snapshots don't keep closing the field kit.
  useEffect(() => {
    if (threatened || hazard || challengeAt != null) {
      if (cam.pitch < 0.09) cam.pitch = 0.31;
      setCard(null);
      show('');
      place(null);
    }
  }, [threatened, hazard, challengeAt, pursued?.id]);
  function send(action) {
    if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(action));
  }
  const miningInput = useRef(null);
  function releasePick(source) {
    const held = miningInput.current;
    if (!held || (source != null && held.source !== source)) return;
    clearInterval(held.timer);
    miningInput.current = null;
    send({ act: 'stopMining' });
  }
  function swingPick(source) {
    if (!canMine || miningInput.current || cam.panel || document.hidden) return;
    const id = target.id;
    const strike = () => send({ act: 'mine', id });
    strike();
    miningInput.current = { source, id, timer: setInterval(strike, 250) };
  }
  // Server progress is authoritative. Losing the target, switching panels
  // or moving away must release the pick even if the button disappeared.
  useEffect(() => {
    if (!canMine || cam.panel || miningInput.current?.id !== target?.id) releasePick();
  }, [canMine, target?.id, cam.panel]);
  function choose(id) {
    if (cam.pitch < 0.09) cam.pitch = 0.31;
    select(id);
    const a = near?.find((n) => n.id === id);
    if (a) cam.yaw = Math.atan2(a.x - me.x, me.z - a.z);
  }
  act.current = (action) => {
    if (!s || s.lesson || s.trainerBattle) return;
    if (s.drill) {
      if (action === 'menu' || action === 'stopTraining') send({ act: 'stopTraining' });
      else if (practiceCommands.includes(action) && s.time >= s.drill.at) {
        send({ act: action, cueAt: s.drill.at });
        audio.cue(action);
      }
      return;
    }
    if (action === 'campaign') {
      if (dialogueNpc) { setDialogueNpc(null); return; }
      setCampaignModal((v) => (v ? null : 'quests'));
      return;
    }
    if (action === 'menu' && (campaignModal || dialogueNpc)) {
      setCampaignModal(null);
      setDialogueNpc(null);
      return;
    }
    if (campaignModal || dialogueNpc || s.campaign?.nuisanceEncounter) return;
    if (action === 'tag' && s.goatMeat?.count > 0 && !s.hunt && !me?.duel && !s.clearing && !s.safe) action = 'throwMeat';
    if ((action === 'skill' || (action === 'capture' && !caught)) && canSneak) action = 'sneak';
    if (action === 'camp' && !s.safe) action = 'home';
    if (s.clearing && ['bait', 'scan', 'next'].includes(action)) return;
    if (action === 'bait' && (!inField || pursued)) return;
    if (pursued && ['main', 'next', 'inspect', 'scan'].includes(action)) return;
    if (['camp', 'map', 'journal', 'menu', 'bait'].includes(action)) {
      place(null);
      show(panel === action || (action === 'menu' && panel) ? '' : action);
      return;
    }
    if (panel) return;
    if (action === 'guard' && !s.target && !hunt && !me.duel && !incoming) action = 'lamp';
    if (action === 'findAcid') {
      if (canSearch && !seep) {
        select(null);
        send({ act: 'findAcid' });
        audio.cue('tap');
      }
      return;
    }
    if (action === 'findGoats' || action === 'nextGoat') {
      if (canSearch) {
        select(null);
        send({ act: action });
        audio.cue('tap');
      }
      return;
    }
    if (action === 'nextAcid') {
      if (canSearch && (s.findingAcid || seep)) {
        select(null);
        send({ act: 'nextAcid' });
        audio.cue('tap');
      }
      return;
    }
    if (action === 'lamp') {
      send({ act: 'lamp' });
      return;
    }
    if (action === 'dive') {
      if (canDive) send({ act: 'dive' });
      return;
    }
    if (action === 'recordDive' || (me.swimming && action === 'main')) {
      if (recordable) send({ act: 'recordDive', id: pool.id });
      return;
    }
    if (action === 'look' && visitor) {
      cam.yaw = Math.atan2(visitor.x - me.x, me.z - visitor.z);
      // Raise the view for a treetop grazer and look over the helmet at a low pack.
      if (visitor.species === 'brontosaurus') cam.pitch = -Math.atan2(6.5, distance(me, visitor) + cam.distance);
      else if (visitor.pack) cam.pitch = 0.34;
      else cam.pitch = visitor.species === 'brachiosaurus' ? 0.02 : 0.13;
      return;
    }
    if (action === 'sneak') {
      if (!canSneak) return;
      setAutoRun(false);
      setSneak((v) => !v);
      return;
    }
    if (action === 'climbTree') {
      if (s.tree?.state) {
        send({ act: 'climbDown' });
      } else {
        setSneak(false);
        setAutoRun(false);
        audio.cue('treeClimb');
        send({ act: 'climbTree' });
      }
      return;
    }
    if (action === 'grapple') {
      if (!s.grapple?.owned || s.tree?.state) return;
      if (s.grapple.blocked && ['cooldown', 'burned', 'bitten'].includes(s.grapple.blocked)) {
        send({ act: 'grapple', yaw: cam.yaw });
        return;
      }
      if (s.grapple.blocked) return;
      const aimYaw = cam.yaw;
      const tgt = me && bestGrappleTree(me, aimYaw, s.sea);
      if (!tgt) return;
      setSneak(false);
      setAutoRun(false);
      audio.cue('grappleFire');
      send({ act: 'grapple', yaw: aimYaw });
      return;
    }
    if (action === 'pickupRocks') {
      send({ act: 'pickupRocks' });
      return;
    }
    if (action === 'throwRock') {
      if (!s.rocks || s.rocks.count <= 0 || s.rocks.cooldown > 0) return;
      let pt = null;
      if (pointerPos.current && !window.matchMedia?.('(pointer: coarse)').matches) {
        pt = view.current?.pickGround?.(pointerPos.current.x, pointerPos.current.y, 0);
      }
      audio.cue('rockThrow');
      send(pt ? { act: 'throwRock', x: pt.x, z: pt.z } : { act: 'throwRock' });
      return;
    }
    if (action === 'takeGoat') {
      audio.cue('goatPoof');
      send({ act: 'takeGoat' });
      return;
    }
    if (action === 'throwMeat') {
      if (!s.goatMeat || s.goatMeat.count <= 0 || s.goatMeat.cooldown > 0) return;
      let pt = null;
      if (pointerPos.current && !window.matchMedia?.('(pointer: coarse)').matches) {
        pt = view.current?.pickGround?.(pointerPos.current.x, pointerPos.current.y, 0);
      }
      audio.cue('meatThrow');
      send(pt ? { act: 'throwMeat', x: pt.x, z: pt.z } : { act: 'throwMeat' });
      return;
    }
    if (action === 'inspect') {
      if (canInspect) inspect(target);
      return;
    }
    if (action === 'next') {
      const choices = near.filter((n) => !n.kind || distance(n, me) <= 5);
      choose(choices[(choices.indexOf(target) + 1) % choices.length]?.id);
      return;
    }
    if (action === 'guide' || action === 'track') {
      const waypoint = action === 'track' && track && !me.swimming && !pursued ? track : guide;
      if (!waypoint) return;
      if (cam.pitch < 0.09) cam.pitch = 0.31;
      cam.yaw = Math.atan2(waypoint.x - me.x, me.z - waypoint.z);
      select(null);
      return;
    }
    if (action === 'home') {
      if (cam.pitch < 0.09) cam.pitch = 0.31;
      cam.yaw = Math.atan2(-me.x, me.z);
      select(null);
      return;
    }
    if (action === 'main' && target?.kind === 'campaignNpc' && !me.duel) {
      send({ act: 'campaignTalk', npcId: target.id });
      setDialogueNpc(target.id);
      return;
    }
    if (action === 'main' && target?.kind === 'campaignRune' && !me.duel) {
      send({ act: 'campaignCollectRune', runeId: target.id });
      return;
    }
    if (action === 'main' && target?.kind === 'campaignObj' && !me.duel) {
      send({ act: 'campaignInteractObjective', objectiveId: target.id });
      return;
    }
    if (action === 'main' && target?.kind === 'service' && !me.duel) {
      if (target.display) return inspect(target.display);
      if (target.site && target.site.id !== s.me && ['tent', 'pen'].includes(target.place)) {
        show('visit:' + target.site.id);
        return;
      }
      show({ locker: 'locker', desk: 'journal', station: 'map', medic: 'medic', stove: 'stove' }[target.place] || 'camp');
      return;
    }
    if (action === 'main' && !me.duel && (cart || seep)) {
      if (seep) return swingPick('KeyE');
      if (cartAway || !pet.hp || distance(me, target) > 5) return;
      if (s.home.acid) {
        send({ act: 'ship' });
        audio.cue('tap');
        return;
      }
    }
    if (action === 'main' && !target && !me.duel) return;
    if (action === 'main') action = me.duel ? 'attack' : main;
    if (action === 'capture' || action === 'tag') {
      if (!caught || (contest && contest.start <= s.time)) return;
      if (hunt.altitude > 0.15) return flashNote('Wait for it to land.');
      if (remaining > 7 || !hasLine) return flashNote('Get within 7 m with a clear path.');
      if (action === 'capture' && needs) return flashNote('Catch locked · ' + needs);
      if (action === 'capture' && !jar) return flashNote(outOfJars);
      if (action === 'tag' && (hunt.county || hunt.seals)) return;
      send({ act: action, id: target?.id, phase: pulsePhase, ...(action === 'capture' && !hunt?.county && { jar }) });
      audio.cue(action === 'tag' ? 'tap' : action);
      return;
    }
    send({ act: action, id: target?.id });
    audio.cue(action);
  };
  useEffect(() => {
    let live = true,
      frame,
      socket,
      last = performance.now(),
      moved = 0,
      previous;
    const i = input.current;
    fail('');
    setStranded(false);
    set(null);
    state.current = null;
    const timeout = setTimeout(() => {
      if (live && !state.current) {
        fail('The lift stopped responding.');
        socket?.close();
      }
    }, 16000);
    const unlock = () => {
      if (!i.death) audio.resume();
    };
    const cartDriveTag = (e) => {
      const k = e.key?.toLowerCase();
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || k === 'w') return 'cartUp';
      if (e.code === 'KeyS' || e.code === 'ArrowDown' || k === 's') return 'cartDown';
      return null;
    };
    const stop = () => {
      releasePick();
      i.keys.clear();
      i.joy = [0, 0];
      i.drag = null;
      i.cartThrottle = 0;
      setCartDir(0);
    };
    const key = (e) => {
      if (!state.current || i.death || i.panel === 'locker') return;
      if (i.film) {
        if (e.code === 'Escape' && !e.repeat) {
          e.preventDefault();
          finishArrival();
          return;
        }
        if (i.film.ride && !i.film.committed && !e.altKey && !e.metaKey && !e.ctrlKey) {
          const tag = cartDriveTag(e);
          if (tag) {
            e.preventDefault();
            if (!e.repeat) {
              unlock();
              i.keys.add(tag);
            }
          }
        }
        return;
      }
      if (state.current.lesson) {
        if (e.repeat) e.preventDefault();
        return;
      }
      if (i.panel === 'card') {
        if (e.code === 'KeyI') {
          e.preventDefault();
          setCard(null);
        }
        return;
      }
      if ((e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) && e.code !== 'Escape')
        return;
      if (!(e.code in keyMap) && !walkKeys.includes(e.code)) return;
      if (i.panel && (e.code === 'Tab' || walkKeys.includes(e.code))) return;
      if (i.panel && e.code === 'Space' && ['BUTTON', 'SUMMARY'].includes(e.target.tagName)) return;
      e.preventDefault();
      if (e.repeat) return;
      unlock();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (state.current && !state.current.safe) { setAutoRun(false); setSneak((v) => !v); } }
      i.keys.add(e.code);
      if (keyMap[e.code]) act.current(keyMap[e.code]);
    };
    const up = (e) => {
      releasePick(e.code);
      i.keys.delete(e.code);
      const tag = cartDriveTag(e);
      if (tag) i.keys.delete(tag);
    };
    const wheel = (e) => {
      e.preventDefault();
      if (i.film || i.death) return;
      i.distance = clamp(i.distance + e.deltaY * 0.009, 5, 15);
    };
    const el = canvas.current;
    const lost = (e) => {
      e.preventDefault();
      fail('The view lost its graphics connection. Rejoin to resume.');
      socket?.close();
    };
    const listen = [
      [window, 'keydown', key],
      [window, 'keyup', up],
      [window, 'blur', stop],
      [window, 'pointerdown', unlock],
      [document, 'visibilitychange', stop],
      [el, 'wheel', wheel],
      [el, 'webglcontextlost', lost],
    ];
    for (const [o, k, f] of listen) o.addEventListener(k, f, { passive: false });
    function draw(now) {
      if (!live) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (state.current && !state.current.lesson && !i.film && !i.death) {
        const locked = !!(i.panel || state.current.trainerBattle || state.current.campaign?.nuisanceEncounter);
        const k = (a, b) => Number(i.keys.has(a) || i.keys.has(b));
        if (!locked) i.pitch = clamp(i.pitch + dt * (k('PageDown') - k('PageUp')), -1.15, 1.1);
        if (!locked) i.yaw += dt * 2.2 * (Number(i.keys.has('KeyV')) - Number(i.keys.has('KeyZ')));
        const right = i.joy[0] + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
        const forward = -i.joy[1] + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
        if (now - moved >= 50) {
          moved = now;
          const x = locked ? 0 : Math.sin(i.yaw) * forward + Math.cos(i.yaw) * right;
          const z = locked ? 0 : -Math.cos(i.yaw) * forward + Math.sin(i.yaw) * right;
          // Only repeat idle input on a heartbeat.
          if (
            x ||
            z ||
            i.sneak ||
            i.moving ||
            i.sentYaw !== i.yaw ||
            i.sentSneak !== i.sneak ||
            now - (i.lastSent ?? 0) > 1500
          ) {
            const isBurned = !!state.current?.burned;
            send({ act: 'move', x, z, yaw: i.yaw, sneak: isBurned ? false : i.sneak, run: isBurned ? false : (i.autoRun || !!k('ShiftLeft', 'ShiftRight')) });
            i.moving = !!(x || z);
            i.sentYaw = i.yaw;
            i.sentSneak = i.sneak;
            i.lastSent = now;
          }
        }
      }
      if (state.current && !(i.death && i.reduced)) {
        try {
          if (i.death) i.death.t = Math.max(0, (now - i.death.start) * 0.001);
          if (i.film) advanceFilm(dt);
          if (i.homecoming) i.homecoming = Math.min(1, i.homecoming + dt / 3.8);
          view.current.draw(state.current, i, dt);
        } catch (e) {
          if (i.death) {
            setDeath({ ...i.death, fallback: true });
            return;
          }
          fail('Could not render the valley. ' + e.message);
          socket?.close();
          return;
        }
      }
      frame = requestAnimationFrame(draw);
    }
    async function connect() {
      try {
        view.current = createScene(el, {
          onPickStrike: (chimera) => audio.cue(chimera ? 'chimeraCut' : 'pickCut'),
          onRockLand: () => audio.cue('rockThunk'),
          onGoatBleat: () => audio.cue('goatBleat'),
        });
        const r = await api('POST', '/valley/enter', {});
        if (!live) return;
        setLocker(r.locker);
        socket = ws.current = new WebSocket(
          (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/valley/live'
        );
        socket.onopen = () => socket.send(r.ticket);
        socket.onmessage = (e) => {
          if (!live) return;
          const next = JSON.parse(e.data);
          clearTimeout(timeout);
          if (next.rescue) {
            stop();
            finishArrival();
            setCard(null);
            show('');
            place(null);
            select(null);
            i.death = { ...next.rescue, start: performance.now(), t: 0 };
            setDeath(next.rescue);
            if (i.reduced) audio.pause();
            else audio.fall(i.death.cause);
            return;
          }
          const p = next.players.find((p) => p.id === next.me);
          // A fresh socket always gets a complete snapshot first.
          next.home ??= state.current?.home;
          next.plots ??= state.current?.plots;
          if (!previous) {
            send({ act: 'compact' });
            send({ act: 'lessons' });
            i.yaw = next.safe ? Math.atan2(inspector.x - p.x, p.z - inspector.z) : p.yaw;
            if (arrival && !attempt && next.safe && !next.invite && !p.duel) {
              if (i.reduced) audio.cue('rift');
              else beginArrival(arrival === 'cart');
            }
          }
          if (i.film && (!next.safe || next.invite || p.duel)) finishArrival();
          if (i.panel === 'locker' && (!next.safe || p.duel || next.drill)) show('');
          const prev = state.current;
          if (next.tree?.grapple && next.tree.state === 'perched' && prev?.tree?.grapple && prev.tree.state === 'climbing')
            audio.cue('grappleLand');
          if (next.lesson && next.lesson !== prev?.lesson) {
            stop();
            i.moving = false;
            setAutoRun(false);
            show('');
            setCard(null);
            select(null);
            place(null);
          }
          if (prev && !prev.safe && next.safe && !next.invite && !p.duel && !i.panel) {
            if (next.home.clearance && !prev.home.clearance) {
              audio.cue('clearance');
              celebrate({ cleared: true });
            } else if (next.home.lastTrip?.first && prev.home.lastTrip?.at !== next.home.lastTrip.at) {
              if (!i.reduced) i.homecoming = 0.001;
              celebrate({ name: next.home.lastTrip.names[0] });
            }
          }
          if (prev && !prev.acid && next.acid) audio.cue('found');
          if (prev?.acid && next.home.acid) audio.cue('clearance');
          if (state.current?.home.acid && !next.home.acid && next.home.lastShipment) audio.cue('shipment');
          i.inspectorVisit = approach(i.inspectorVisit, next, p, i.film || i.panel);
          const hideVisitors = !!(i.film || i.discovery || i.preview || next.lesson);
          if (i.film?.shot !== 'tunnel')
            audio.update(next, { ...p, yaw: i.yaw }, waterDepth, i.inspectorVisit, hideVisitors);
          previous = true;
          snapAtRef.current = performance.now();
          state.current = next;
          set(next);
        };
        socket.onclose = (e) => {
          if (!live) return;
          clearTimeout(timeout);
          if (i.death) return;
          audio.pause();
          if (i.film) finishArrival();
          stop();
          setCard(null);
          show('');
          place(null);
          select(null);
          if (e.code === 4001) {
            exit.current();
            return;
          }
          if (e.code !== 4002 && previous) setStranded(true);
          fail(e.reason || 'Connection lost. Rejoin to resume your expedition.');
          state.current = null;
        };
        frame = requestAnimationFrame(draw);
      } catch (e) {
        clearTimeout(timeout);
        if (live) {
          fail(e.message);
          api('GET', '/mines/office')
            .then((o) => {
              if (live) setStranded(!!o.valley?.resume);
            })
            .catch(() => {});
        }
      }
    }
    connect();
    return () => {
      live = false;
      stop();
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      for (const [o, k, f] of listen) o.removeEventListener(k, f);
      socket?.close();
      view.current?.dispose();
      audio.pause();
    };
  }, [attempt]);

  function cartControl(dir) {
    const release = () => {
      if (cam.cartThrottle === dir) {
        cam.cartThrottle = 0;
        setCartDir(0);
      }
    };
    return {
      className: dir > 0 ? `ev-cart-go${cartDir === 1 ? ' is-active' : ''}` : cartDir === -1 ? 'is-active' : '',
      onPointerDown(e) {
        audio.resume();
        e.currentTarget.setPointerCapture(e.pointerId);
        cam.cartThrottle = dir;
        setCartDir(dir);
      },
      onLostPointerCapture: release,
      onPointerCancel: release,
      onKeyDown(e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          audio.resume();
          cam.cartThrottle = dir;
          setCartDir(dir);
        }
      },
      onKeyUp(e) {
        if (e.key === 'Enter' || e.key === ' ') release();
      },
      onBlur: release,
    };
  }
  function holdToMine() {
    const cut = me.mining;
    const percent = Math.min(99, Math.floor((cut?.progress || 0) * 100));
    return (
      <button
        key="mine" ref={pickTouch} data-act="mine" className="ev-bright ev-mine"
        disabled={!canMine}
        onPointerDown={e => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          swingPick(e.pointerId);
        }}
        onPointerUp={e => releasePick(e.pointerId)}
        onPointerCancel={e => releasePick(e.pointerId)}
        onLostPointerCapture={e => releasePick(e.pointerId)}
        onContextMenu={e => e.preventDefault()}
        onKeyDown={e => {
          if (e.code !== 'Enter' && e.code !== 'Space') return;
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) swingPick(e.code);
        }}
        onBlur={() => releasePick()}
      >
        <kbd>E</kbd>{cut ? (cut.bug ? 'Bug drilling' : cut.paused ? 'Resume' : 'Mining') + ' · ' + percent + '%' : 'Hold to mine'}
      </button>
    );
  }
  function button(a, text, hot, primary = false, disabled = false) {
    const wait = Math.max(0, Math.ceil((s.timers[a] || 0) - s.time));
    return (
      <button
        key={a}
        data-act={a}
        data-target={a === 'main' && target?.kind === 'keepsake' ? target.id : undefined}
        aria-pressed={a === 'sneak' ? sneak : undefined}
        data-burn-disabled={burned && (a === 'sneak' || a === 'dodge') ? 'true' : undefined}
        aria-label={a === 'bait' && s.lure ? 'Bait · ' + text + ' remaining' : undefined}
        className={primary ? 'ev-bright' : ''}
        disabled={disabled || wait > 0 || (burned && (a === 'sneak' || a === 'dodge'))}
        onClick={() => act.current(a)}
      >
        {hot && <kbd>{hot}</kbd>}
        {wait ? wait + 's' : text}
      </button>
    );
  }
  const wild = target?.species && species[target.species];
  const fighting = !!(hunt || s?.target || me?.duel);
  // Grapple reticle follows the camera: same targeting rules the server applies to the fired yaw.
  const grappleTarget =
    s?.grapple?.owned && me && !s.tree?.state && !s.safe && !burned && !me.swimming && !me.diving && !fighting &&
    (!s.grapple.blocked || s.grapple.blocked === 'cooldown')
      ? bestGrappleTree(me, cam.yaw, s.sea)
      : null;
  const acidStep = Math.max(s?.home?.acidLessons || 0, acidDismissed);
  const acidLesson =
    !s || s.lesson || s.drill || panel || playing || pursued || incoming || fighting || me?.swimming || s.clearing
      ? null
      : acidStep < 3 && s.safe && (s.acid || s.home.acid)
        ? 'acidCart'
        : acidStep < 1 && (s.findingAcid || seep)
          ? 'acidMine'
          : acidStep === 1 && !s.safe && (seep || !!me.mining || (visitor && distance(me, visitor) < 60))
            ? 'acidHide'
            : null;
  cam.panel = s?.lesson || acidLesson || (card ? 'card' : dialogueNpc ? 'dialogue' : campaignModal ? 'campaign' : s?.campaign?.nuisanceEncounter ? 'nuisance' : panel);
  const exploring = inField && !pursued && !s.clearing;
  const focusable = exploring && near.filter(a => distance(a, me) <= (a.kind ? 5 : 21)).length > 1;
  const title =
    target?.kind === 'sign'
      ? clues[target.clue] + ' · ' + species[target.speciesId].name
      : target &&
        (wild?.name ||
          target.name ||
          {
            acid: 'First Acid',
            cart: 'Mine cart',
            chair: 'Stone seat',
            card: 'Timecard in amber',
            relic: 'Blue crystal',
            fiber: 'Plant fiber',
          }[target.kind] ||
          target.kind);
  const remaining = seep ? Math.ceil(distance(me, target) * 10) / 10 : target ? Math.ceil(distance(me, target)) : 0;
  const caught = hunt?.ready > 0 && hunt.owner === s.me;
  const pulseActive = !!(caught && (!contest || contest.start > s.time) && !(hunt.altitude > 0.15));
  useEffect(() => {
    if (!pulseActive) {
      setPulseLag(0);
      return undefined;
    }
    let id;
    const step = () => {
      setPulseLag(Math.min(0.22, Math.max(0, (performance.now() - snapAtRef.current) / 1000)));
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [pulseActive]);
  const liveReady = caught ? Math.max(0, hunt.ready - (pulseActive ? pulseLag : 0)) : 0;
  const pulsePhase = caught ? (((hunt.window - liveReady) % PULSE_PERIOD) + PULSE_PERIOD) % PULSE_PERIOD : 0;
  const pulse = caught ? pulsePhase / PULSE_PERIOD : 0;
  const hasLine = !wild || !me || !target || clearLine(me, target, s.sea);
  const rival = contest && s.players.find((p) => p.id === (hunt.owner === s.me ? contest.id : hunt.owner));
  const placeName = me && hauntAt(me);
  const here = s && (s.safe ? 'Base camp' : placeName?.name || regions[region(me.x, me.z)]);
  const sensed = s?.instinct && s.dinosaurs?.find((d) => d.id === s.instinct.id);
  const instinctHint =
    sensed &&
    options.alerts &&
    {
      freeze: 'Your partner froze',
      protect: 'Your partner stepped in front',
      threaten: 'Your partner is hissing',
      inspect: 'Your partner is watching the brush',
      warn: 'Your partner caught a scent',
    }[s.instinct.reaction];
  const battery = Math.ceil(((me?.battery ?? lampSeconds) / lampSeconds) * 100);
  const status = me && [
    s.haul.length ? s.haul.length + '/' + (s.home.book.length ? capacity(s.home.tier) : 1) + ' caught' : null,
    s.acid ? 'First Acid · $' + drillArmValue(s.acid.value, s.acid.drill).toLocaleString('en-US') : s.safe && s.home.acid && 'First Acid',
    !s.safe && (s.haul.length || s.acid) && 'At risk',
    burned ? (s.healing ? 'Healing at Nurse' : 'Burned · Crawling') : me.treeState === 'perched' ? 'Up a tree' : me.treeState === 'climbing' ? (s.tree?.grapple ? 'Grappling…' : 'Climbing…') : me.diving ? 'Diving' : me.swimming ? 'Swimming' : me.sneaking ? (concealed ? 'Hidden' : pursued ? 'Exposed' : 'Quiet') :
      me.running ? 'Running' : me.depth > .05 ? 'Wading' : null,
  ].filter(Boolean).join(' · ');
  const lampKey = s?.target || hunt || me?.duel || incoming ? 'P' : 'F';
  const needs = target?.county ? (s.haul.length ? 'Bank your haul first' : '') :
    wild &&
    ((!hunt?.jar && requirement(s.home, s, wild.id)) ||
      (s.haul.length >= capacity(s.home.tier) ? 'Pack full · Return to camp' : ''));
  const jar = target?.county ? 'jar' : hunt?.jar || s?.nextJar;
  const outOfJars = s?.jars ? 'Choose Velvet Bag in Log' : 'No jars · General Store';
  const tagOnly = !target?.county && (needs || !jar);
  const velvet = !tagOnly && JAR_TIERS[jar].master;
  const green = caught && sealWidth(hunt.species, s.home.tier, s.home, tagOnly || velvet ? null : jar);
  const onBeat = caught && Math.abs(pulsePhase - PULSE_CENTER) <= green;
  const tagBeat = caught && Math.abs(pulsePhase - PULSE_CENTER) <= sealWidth(hunt.species, s.home.tier, s.home);
  const firstTag = needs && !s.home.tagged.length && learning(s.home);
  const sealHint = target?.county
    ? needs || (remaining > 7 ? 'Move within 7 m' : !hasLine ? 'Clear path needed' : 'Free county jar · Catch on green')
    : remaining > 7
      ? 'Move within 7 m'
      : !hasLine
        ? 'Clear path needed'
        : needs
          ? firstTag
            ? 'Tag on green · No jar needed'
            : 'Tag on green · Catch locked: ' + needs
          : !jar
            ? outOfJars
            : velvet
              ? 'Velvet Bag · Seal any time'
              : s.home.clearance?.jar && jar === 'jar' && !hunt?.jar
                ? 'Free survey jar · Catch on green'
                : JAR_TIERS[jar].short + ' · Seal on green';
  const seals = wild && sealsNeeded(wild.id);
  // Three plain steps so a new miner can see where the catch stands and what comes next.
  const floorHp = hunt ? Math.ceil(hunt.maxHp * 0.22) : 0;
  const broken = !!hunt && (caught || (hunt.seals || 0) > 0);
  const weakened = broken || (!!hunt && hunt.hp <= floorHp);
  const catchSteps = hunt && wild ? [
    [weakened ? 'Weakened' : 'Weaken it', weakened ? 'done' : 'now'],
    [broken ? 'Guard broken' : hunt.exposed > s.time ? 'Exposed: attack!' : 'Dodge its strike, then attack',
      broken ? 'done' : weakened ? 'now' : 'next'],
    [tagOnly ? 'Tag on green' : (hunt.seals || 0) > 0 && seals > 1 ? 'Seal ' + (hunt.seals + 1) + '/' + seals + ' on green' : 'Catch on green',
      caught ? 'now' : 'next'],
  ] : [];
  const gearRate = s?.miningRate || 1;
  const gearNote = gearRate > 1
    ? 'Mining gear ×' + +gearRate.toFixed(1) + ' · ' + s?.miningSeconds + 's cut'
    : 'No mining gear · ' + s?.miningSeconds + 's cut';
  const dinoStrike = !!pursued?.aim && pursued.mode === 'bite' &&
    Math.hypot(pursued.aim.x - me.x, pursued.aim.z - me.z) <= pursued.aim.r + 1.5;
  const guide = pursued
    ? !shelter && !me.swimming && escapePoint(me)
    : s?.findingAcid || s?.findingGoats || s?.acid ? s.guide
    : newFossil && (me.diving || !s.home.waypoint || (s.home.waypoint.x === pool.x && s.home.waypoint.z === pool.z))
      ? { ...pool, label: me.diving ? 'Fossil' : pool.habitat }
      : s?.guide;
  const guideDistance =
    guide && Math.ceil(Math.max(0, distance(me, guide) - (['File at camp', 'Bank specimen', 'Bank catch'].includes(guide.label) ? 68 : 0)));
  const atCart = cart && guide?.id === target.id && remaining <= 5;
  const flightHint =
    wild &&
    (target.altitude > 0.15 || (target.aim && target.altitude != null)) &&
    (target.overWater
      ? 'Over deep water · Wait for the bank'
      : target.aim
        ? 'Incoming dive · Dodge or guard'
        : target.behavior === 'feed' || target.behavior === 'sleep' || target.ready
          ? 'Landing…'
          : target.behavior === 'lured'
            ? 'Descending to bait'
            : !target.owner && target.altitude > 1.85
              ? s.target === target.id
                ? pet.altitude != null
                  ? 'Intercepting'
                  : 'Watch for the dive'
                : 'Flying · Pollen draws it down'
              : null);
  const sighting =
    target?.interaction &&
    {
      fish: 'Watching the shallows',
      prey:
        target.interaction.den && target.interaction.progress > 0.48 ? 'Dragging dinner home' : 'Stalking a jewel bug',
      swoop: 'Watching a griffinfly dive',
      court: 'Courtship display',
      mate: 'Mating',
      lay: 'Laying eggs',
      duel: 'Fighting for territory',
    }[target.interaction.kind];
  const study =
    wild &&
    inField &&
    !target.owner &&
    !target.aim &&
    (s.observation
      ? noteTypes[s.observation.behavior] + ' · Studying ' + Math.floor((s.observation.ticks / studyTicks) * 100) + '%'
      : ['feed', 'sleep'].includes(target.behavior)
        ? noteTypes[target.behavior] +
          (s.home.notes?.[wild.id]?.includes(target.behavior)
            ? target.wakesIn
              ? ' · Wakes in ' + target.wakesIn + 's'
              : ' · Logged'
            : me.sneaking
              ? ' · Face it and stay still'
              : ' · Sneak to study')
        : sighting ||
          {
            buried: 'Buried · Watch the rim',
            thicket: 'Camouflaged · Check the spines',
            drinking: 'Drinking · Sneak to study',
            perch: 'Overhead · Watch the silk',
            flee: 'Spooked · Slow down',
            defend: 'Guarding its nest',
            lured: 'Following bait',
            stalk: 'Stalking · Break sight',
            prowl: 'Prowling · Keep your distance',
            raid: 'Raiding a clutch',
            alert: 'Alert · Back away',
            chase: 'Hunting prey',
            scatter: 'Fleeing a predator',
            spar: 'Defending territory',
            herd: 'Moving with the herd',
            scavenge: 'Scavenging',
            shelter: 'Sheltering · Approach quietly',
          }[target.behavior]);
  return (
    <>
      <div className="ev" data-test="valley">
        <HudSpacing />
        <canvas
        onMouseMove={(e) => { pointerPos.current = { x: e.clientX, y: e.clientY }; }}
          ref={canvas}
          aria-label="The Lost Valley"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            cam.drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch };
          }}
          onPointerMove={(e) => {
            const d = cam.drag;
            if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const dx = e.clientX - d.x,
              dy = e.clientY - d.y;
            if (Math.hypot(dx, dy) > 5) d.moved = true;
            if (d.moved) {
              cam.yaw = d.yaw + dx * 0.005;
              cam.pitch = clamp(d.pitch + dy * 0.004, -1.15, 1.1);
            }
          }}
          onPointerUp={(e) => {
            if (cam.drag && !cam.drag.moved && !s?.drill) {
              const id = view.current?.pick(e.clientX, e.clientY);
              const exhibit = near?.find((a) => a.display && a.id === id);
              if (exhibit) inspect(exhibit.display);
              else select(id);
            }
            cam.drag = null;
          }}
          onPointerCancel={() => (cam.drag = null)}
        />
        {death ? (
          <Rescue
            cause={death.cause}
            still={cam.reduced}
            live={!!s && !error && !death.fallback}
            onDone={() => exit.current(death.id)}
          >
            <SoundButton sound={sound} toggleSound={toggleSound} />
          </Rescue>
        ) : error ? (
          <div className="ev-screen">
            <h2>The Early Shift</h2>
            <p role="alert">{error}</p>
            <button onClick={() => retry(attempt + 1)}>Rejoin</button>
            <button onClick={onExit}>Office</button>
            {stranded && (
              <button
                onClick={async () => {
                  if (
                    !window.confirm('Evacuate to the office? You’ll lose unbanked catches, supplies, samples and First Acid. Your partner and camp deposits are safe.')
                  )
                    return;
                  try {
                    await api('POST', '/valley/evacuate', {});
                    onExit();
                  } catch (e) {
                    fail(e.message);
                  }
                }}
              >
                Evacuate · lose haul
              </button>
            )}
          </div>
        ) : !s ? (
          <div className="ev-screen" role="status">
            CHECKING THE DATE…<button onClick={onExit}>Back</button>
          </div>
        ) : s.lesson ? (
          <Lesson key={s.lesson} page={s.lesson} carrying={!!s.haul.length} send={send} />
        ) : acidLesson ? (
          <AcidLesson
            key={acidLesson}
            page={acidLesson}
            onDismiss={(step, skip) => {
              setAcidDismissed(skip ? 3 : step);
              send({ act: 'acidLesson', step, skip });
            }}
          />
        ) : s.drill ? (
          <DrillHud s={s} pet={pet} act={(a) => act.current(a)} />
        ) : playing ? (
          <div
            className="ev-arrival"
            ref={curtain}
            data-test="valley-arrival"
            data-shot={cam.film?.shot}
            data-ride={cam.film?.ride ? '1' : undefined}
          >
            {!cam.film?.ride && (
              <div className="ev-arrival-title" role="status">
                <span>63 million years earlier</span>
                <strong>The Lost Valley</strong>
                <span>Base camp · Your tent is at site {s.slot + 1}</span>
              </div>
            )}
            <div className="ev-film-tools">
              <SoundButton sound={sound} toggleSound={toggleSound} />
              <button data-test="arrival-skip" onClick={finishArrival}>
                <kbd>Esc</kbd> Skip
              </button>
            </div>
            {cam.film?.ride && !cartCommitted && (
              <div className="ev-cart-controls" data-test="cart-controls">
                {!cartMoved && <span className="ev-cart-help">W / ↑ faster · S / ↓ brake &amp; back</span>}
                <div className="ev-cart-steps">
                  <button type="button" {...cartControl(-1)} data-test="cart-brake" aria-label="Hold to brake or reverse">
                    ▼ Brake
                  </button>
                  <button type="button" {...cartControl(1)} data-test="cart-go" aria-label="Hold to go faster">
                    ▲ Faster
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {!playing && (!arrival || attempt > 0 || cam.reduced) && <div className="ev-rejoin" aria-hidden="true" />}
            <CaseCaption film={discovery} />
            {celebration && (
              <div className="ev-homecoming" role="status">
                {celebration.cleared ? (
                  <>
                    <small>County inspection · {firstSurveys} surveys filed</small>
                    <strong className={cam.reduced ? '' : 'ev-stamp'}>Cleared to catch</strong>
                    <span>One free Tupperware jar. The lid is on loan.</span>
                  </>
                ) : (
                  <>
                    <small>First live specimen · Site {s.slot + 1}</small>
                    <strong>{celebration.name}</strong>
                    <span>{s.home.lastTrip.receipt} · Amber canvas unlocked</span>
                  </>
                )}
                <button onClick={endCelebration}>Continue</button>
              </div>
            )}
            {!panel && <>
            {s.geysers?.some((g) => g.age < 1.8) && <div className="ev-geyser-flash" aria-hidden="true" />}
            {burned && (
              <div className={'ev-burn-banner' + (s.healing ? ' ev-burn-healing' : '')} role="status" data-test="burn-banner">
                {s.healing ? (
                  <>
                    <div className="ev-burn-head">
                      <span className="ev-burn-tag ev-burn-tag-heal">NURSE HIKARI</span>
                      <strong>Treating acid burns · {Math.ceil(s.healing.remaining)}s</strong>
                    </div>
                    <div className="ev-burn-bar" aria-label="Healing progress">
                      <span style={{ width: Math.round(s.healing.progress * 100) + '%' }} />
                    </div>
                  </>
                ) : (
                  <div className="ev-burn-head">
                    <span className="ev-burn-tag">BURNED</span>
                    <strong>Crawl to Nurse Hikari</strong>
                    <button
                      type="button"
                      className="ev-burn-dir"
                      data-test="face-nurse"
                      onClick={() => {
                        cam.yaw = Math.atan2(medic.x - me.x, me.z - medic.z);
                      }}
                    >
                      <span
                        className="ev-burn-arrow"
                        style={{
                          transform: 'rotate(' + (Math.atan2(medic.x - me.x, me.z - medic.z) - cam.yaw) + 'rad)',
                        }}
                      >
                        ↑
                      </span>
                      {Math.ceil(distance(me, medic))} m
                    </button>
                  </div>
                )}
              </div>
            )}
            {s.legendary && (
              <div className={'ev-legendary-banner' + (s.legendary.rarest ? ' ev-legendary-rarest' : '')} role="status">
                <span className="ev-legendary-tag">{s.legendary.rarest ? 'APEX LEGENDARY' : 'LEGENDARY'}</span>
                <strong>{s.legendary.name}</strong>
                <span className="ev-legendary-meta">Lv {s.legendary.level} · {s.legendary.regionName}</span>
              </div>
            )}
            <div className="ev-compass">
              <button aria-label="Map" onClick={() => show('map')}>
                <Radar s={s} me={me} yaw={cam.yaw} />
              </button>
              <div>
                <strong>{here}</strong>
                <small className={s.warning || (!s.safe && s.floodWarning && [2, 6].includes(region(me.x, me.z))) ? 'ev-warning' : undefined}>{skyLabel(s, me)}</small>
                <button
                  data-act={s.safe ? "camp" : "home"}
                  aria-label={s.safe ? 'Open camp' : 'Face camp'}
                  onClick={() => act.current(s.safe ? 'camp' : 'home')}
                >
                  {s.safe ? (
                    <><kbd>B</kbd> Camp · Site {s.slot + 1}</>
                  ) : (
                    <>
                      <span
                        style={{
                          display: 'inline-block',
                          transform: 'rotate(' + (Math.atan2(-me.x, me.z) - cam.yaw) + 'rad)',
                        }}
                      >
                        ↑
                      </span>{' '}
                      Camp · {Math.ceil(Math.hypot(me.x, me.z) - 68)} m
                    </>
                  )}
                </button>
              </div>
            </div>
            <nav>
              <SoundButton sound={sound} toggleSound={toggleSound} />
              {(s.night || me.lamp || !!s.den?.depth) && !caught && (
                <button
                  type="button"
                  data-act="lamp"
                  aria-label={'Headlamp · ' + battery + '% · ' + lampKey}
                  title="Headlamp · P any time, F outside combat"
                  aria-pressed={!!me.lamp}
                  onClick={() => act.current('lamp')}
                >
                  <kbd>{lampKey}</kbd>
                  <svg
                    width="21"
                    height="19"
                    viewBox="0 0 22 18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M10 2C-1 2-1 16 10 16Q13 9 10 2ZM15 5L20 3M15 9H21M15 13L20 15" />
                  </svg>
                  {(me.lamp || battery < 20) && <small>{battery}%</small>}
                </button>
              )}
              {exploring && (me.sneaking || s.lure || guide?.label === 'Watch quietly') &&
                button('bait', s.lure ? Math.max(1, Math.ceil(s.lure.until - s.time)) + 's' : 'Bait', 'L')}
              {!fighting && !pursued && button('journal', 'Log', 'J')}
              {!fighting && !pursued && s.campaign && (
                <button
                  type="button"
                  data-act="campaign"
                  data-test="open-campaign"
                  onClick={() => setCampaignModal('quests')}
                >
                  <kbd>K</kbd> Campaign{s.campaign.runeCount > 0 ? ' · ' + s.campaign.runeCount + '/13' : ''}
                </button>
              )}
              <button data-act="menu" aria-label="Field kit" aria-keyshortcuts="Escape" onClick={() => act.current('menu')}>
                <kbd>Esc</kbd> Kit
              </button>
            </nav>
            <aside className="ev-status">
              {me?.mining?.bug && (
                <div className="ev-bug-drill" data-test="bug-drill">
                  <span>🛠️ {pet?.name || 'Your bug'} {me.mining.threatened ? 'paused · seep guard' : me.mining.paused ? 'paused drilling' : 'is drilling'} · {Math.floor((me.mining.progress || 0) * 100)}%</span>
                  <progress aria-label="Your bug's drilling progress" value={me.mining.progress || 0} max="1" />
                </div>
              )}
              <div>
                You <span>{me.hp}</span>
              </div>
              <Meter value={me.hp} kind="miner" />
              <div>
                {pet.name}
                <span>{pet.hp || 'DOWN'}</span>
              </div>
              <Meter value={pet.hp} total={pet.maxHp} kind="bug" />
              {status && <small>{status}</small>}
              {(me.air != null || (wild && !target.county && !caught)) && <small className="ev-jar">
                {me.air != null
                  ? me.diving
                    ? 'Air ' + Math.ceil(me.air) + 's · ' + (me.dive || 0).toFixed(1) + ' m'
                    : me.dive
                      ? 'Surfacing…'
                      : 'Catching breath…'
                  : hunt?.jar
                    ? JAR_TIERS[jar].short + ' in use'
                    : jar
                      ? JAR_TIERS[jar].short + ' ×' + s.jarStock[jar]
                      : s.jars
                        ? 'Choose bag in Log'
                        : 'No jars'}
              </small>}
            </aside>
            </>}
            {guide && !(burned && guide.kind === 'medic') && !(seep && guide.id === target.id) && !(s.clearing && !s.safe && target && remaining <= (target.county ? 12 : 5)) && !atCart && (!!pet.hp || !!pursued) && !hunt && !me.duel && !panel && (
              <button
                className={wild && me.sneaking ? 'ev-guide ev-side' : 'ev-guide'}
                aria-label={guide.label + ' · ' + guideDistance + ' m'}
                data-act="guide"
                onClick={() => act.current('guide')}
              >
                <span
                  style={{
                    display: 'inline-block',
                    transform: 'rotate(' + (Math.atan2(guide.x - me.x, me.z - guide.z) - cam.yaw) + 'rad)',
                  }}
                >
                  ↑
                </span>{' '}
                <span className="ev-guide-label">
                  {guide.label} · {guideDistance}&nbsp;m
                  {guide.kind === 'acid' && guide.value && <small> · ${guide.value.toLocaleString('en-US')}</small>}
                </span>
                {!track && <kbd>T</kbd>}
              </button>
            )}
            {!panel &&
              s.players
                .filter((p) => p.id !== s.me && distance(p, me) < 26)
                .map((p) => {
                  const pt = view.current?.projectEntity?.(p.id);
                  return (
                    pt && (
                      <span className="ev-name" key={p.id} style={{ left: pt.x, top: pt.y }}>
                        {p.name}
                      </span>
                    )
                  );
                })}
            {!panel && watchingDino && (
              touchHud ? (
                <TouchThreat
                  animal={visitor}
                  me={me}
                  look={() => act.current('look')}
                  bearing={bearing(me, visitor)}
                  legendary={s.legendary}
                  still={cam.reduced}
                />
              ) : (
                <Giant animal={visitor} me={me} look={() => act.current('look')} bearing={bearing(me, visitor)} />
              )
            )}
            {!panel && !watchingDino && !me.swimming && target && !cartAway && (!s.clearing || (target.county && !s.safe)) && (
              <section className={wild && !s.hunt && !s.target ? 'ev-target ev-watching' : 'ev-target'}>
                <strong>
                  {sizeName(target.specimen) && sizeName(target.specimen) + ' '}
                  {target.shiny ? '✦ ' : ''}
                  {title}
                  {' '}<span className="ev-range">{wild && '· Lv ' + target.level + ' '}· {remaining} m</span>
                  {target.altitude > 0.5 && <span className="ev-range"> · ↑{Math.round(target.altitude)} m</span>}
                </strong>
                {visitor && !seep && !cart && !s.target && !s.observation && (
                  <button className="ev-look" data-act="look" onClick={() => act.current('look')}>
                    <kbd>Y</kbd> Look · {dinosaurs[visitor.species].name}
                  </button>
                )}
                {target.display?.specimen?.cm && (
                  <small>
                    {target.display.specimen.cm} cm · {target.display.specimen.mark || target.display.specimen.trait}
                  </small>
                )}
                {seep && (
                  <>
                    <small>
                      {full ? 'Ship your canister first' : (
                        <>
                          <span className={'ev-tier ev-tier-' + seepTier}>
                            {seepTier === 'high' ? 'High value' : seepTier === 'medium' ? 'Medium value' : 'Low value'}
                          </span>
                          {' · '}
                          {!canMine
                            ? '$' + seepValue.toLocaleString('en-US') + ' · Move within ' + SEEP_REACH + ' m'
                            : '$' + seepValue.toLocaleString('en-US') + ' at cart · ' +
                              Math.ceil((1 - (me.mining?.progress || 0)) * s.miningSeconds) + 's'}
                        </>
                      )}
                    </small>
                    {me.mining && <progress aria-label="First Acid mined" value={me.mining.progress} max="1" />}
                    {gearNote && <small className="ev-gear-note">{gearNote}</small>}
                  </>
                )}
                {cart && (
                  <small>
                    {s.home.acid ? 'Ready to ship → bank' : 'From'} · $
                    {(s.home.acid ? drillArmValue(s.home.acid.value, s.home.acid.drill) : s.acid ? drillArmValue(s.acid.value, s.acid.drill) : drillArmValue(firstAcidValue(me.partner), s.drillArm && !!pet?.hp)).toLocaleString('en-US')}
                  </small>
                )}
                {wild && (
                  <>
                    <Meter
                      value={target.hp}
                      total={target.maxHp}
                      kind="wild"
                      guard={!!target.owner && !target.ready}
                      exposed={target.exposed > s.time}
                    />
                    <small>
                      {contest
                        ? contest.start > s.time
                          ? 'RIVAL IN ' + Math.ceil(contest.start - s.time)
                          : 'CONTEST · ' + Math.ceil(contest.end - s.time) + 's'
                        : s.timers.clamp > s.time
                          ? 'Partner trapped · Keep moving'
                          : target.encounter?.cue || flightHint
                          ? target.encounter?.cue || flightHint
                          : target.ready
                            ? sealHint
                            : target.owner
                              ? hunt
                                ? target.exposed > s.time
                                  ? (s.target ? 'EXPOSED · Use ' + pet.power + ' to break!' : 'EXPOSED · Attack now to break!')
                                  : target.hp <= Math.ceil(target.maxHp * 0.22)
                                    ? 'Braced at 22% · Dodge or guard its strike'
                                    : needs
                                      ? firstTag
                                        ? 'Guard a strike, then attack'
                                        : needs === '0/1 survey · Open Log' || /surveys? · Open Log$/.test(needs)
                                          ? 'Catch opens after your survey · Tag on green for now'
                                          : 'Catch locked · ' + needs
                                      : !jar
                                        ? outOfJars
                                        : seals > 1
                                          ? target.seals + '/' + seals + ' seals'
                                          : target.county ? 'Your partner is attacking' : 'Your claim'
                                : 'Claimed'
                              : target.county
                                ? needs || 'Engage to send your partner'
                                : study || (needs ? (learning(s.home) ? 'Catch opens after your first survey · Engage, then tag it on green' : 'Catch locked · ' + needs) : !jar ? outOfJars : 'Engage · your partner fights')}
                    </small>
                    {canInspect && (
                      <button className="ev-inspect" data-act="inspect" onClick={() => inspect(target)}>
                        <kbd>I</kbd> Bug card
                      </button>
                    )}
                  </>
                )}
                {rival && (
                  <>
                    <small>
                      {rival.name} · {rival.partner.name}
                    </small>
                    <Meter value={rival.partner.hp} total={rival.partner.maxHp} kind="bug" />
                  </>
                )}
                {target.partner && (
                  <>
                    <small>{target.partner.name}</small>
                    <Meter value={target.partner.hp} total={target.partner.maxHp} kind="wild" />
                  </>
                )}
                {caught && (!contest || contest.start > s.time) && (
                  <div className={options.timing ? 'ev-pulse ev-large' : 'ev-pulse'} data-open={onBeat}>
                    {options.timing && <span>{velvet ? (onBeat ? 'Tag now' : '') : onBeat ? 'NOW' : 'Wait'}</span>}
                    <i style={{ width: green * 125 + '%' }} />
                    <b style={{ left: pulse * 100 + '%' }} />
                  </div>
                )}
                {wild && hunt && !contest && (
                  <ol className="ev-catch-steps" aria-label="How to catch">
                    {catchSteps.map(([text, state], i) => (
                      <li key={i} data-state={state}>{text}</li>
                    ))}
                  </ol>
                )}
              </section>
            )}
            {!panel && (
              <div className="ev-toast" role="status">
                {shark ? (
                  'Shark · Leave the red circle or dodge!'
                ) : lava <= 0 ? (
                  'Lava · Get off the glowing rock!'
                ) : pursued ? (
                  touchHud && watchingDino ? (
                    <span className="ev-folded-threat"><Warning animal={pursued} me={me} /></span>
                  ) : (
                    <Warning animal={pursued} me={me} />
                  )
                ) : !pet.hp ? (
                  s.safe ? 'Partner down · Camp → Medic tent' : 'Partner down · Carry it to camp'
                ) : incoming && options.alerts ? (
                  (insideStrike(incoming.aim, me) ? (incoming.aim.pounce ? 'Pounce · Dodge!' : 'Dodge') : 'Guard') +
                  ' · ' +
                  species[incoming.species].name
                ) : (
                  (lava < 6 && 'Lava ahead · Keep off the glow') ||
                  (watcher && options.alerts && 'Stalked · ' + bearing(me, watcher) + ' · Sneak away or break sight') ||
                  (shelter && (me.sneaking ? (shelter.r ? 'Hidden in long grass' : 'Hidden in gold ferns') : 'Sneak here to hide')) ||
                  (cam.inspectorVisit?.radio != null && !discovery && (
                    <span className="ev-transmission">Inspector’s recording · “Dale? Who’s going through my coat?”</span>
                  )) ||
                  (s.clearing && !s.safe && !hunt && target?.kind === 'inspector' && remaining > 5 && 'Approach the county lamp') ||
                  (s.clearing && !s.safe ? (s.haul.length ? 'Cross the gold ring to keep your catch' :
                    s.notice?.startsWith('Missed') ? 'Missed · Try again for free' : null) :
                  localNote ||
                  s.notice ||
                  (s.safe && s.acid && 'Take First Acid to the Mine Cart by the lift to get paid ($' + drillArmValue(s.acid.value, s.acid.drill).toLocaleString('en-US') + ')') ||
                  (s.safe && s.home.acid && 'Mine Cart ready · Press E to load & send ($' + drillArmValue(s.home.acid.value, s.home.acid.drill).toLocaleString('en-US') + ' to your bank)') ||
                  (s.safe && guide?.label === 'Inspector' && (
                      <>63 million years earlier. The portal leads back to Shaft 13.<br />Follow the rails north to the Inspector.</>
                    )) ||
                  (instinctHint && instinctHint + ' · ' + bearing(me, sensed)) ||
                  (isPredator(visitor?.species) && visitor.mode !== 'leave' &&
                    (touchHud && watchingDino
                      ? <span className="ev-folded-threat">Predator nearby · Stay quiet</span>
                      : 'Predator nearby · Stay quiet')) ||
                  (me.running && (s.acid || s.haul.length > 0) && 'Your pack rattles · Walk to avoid predators') ||
                  (watchingDino &&
                    !s.home.dinosaurLog?.includes(visitor.species) &&
                    'Watch from within 80 m to log a sighting') ||
                  (recordable && 'Glowing fossil · ' + pool.name) ||
                  (me.diving && (me.air <= 5 ? 'Low air · Surfacing soon' : pool?.habitat || 'Underwater')) ||
                  (canDive && newFossil && 'Dive and follow the glow') ||
                  (me.treeState === 'perched' && 'Up a tree · Safe in the branches') ||
                  (me.swimming && 'Swimming · Reach shore to hunt') ||
                  (s.slip?.line && s.slip.kind !== 'ford' && s.slip.line) ||
                  (me.lamp && battery <= 5 && 'Lamp fading · Recharge at camp') ||
                  (s.faun?.line && 'Faun · “' + s.faun.line + '”') ||
                  (pet.behavior === 'alert'
                    ? 'Your partner senses danger.'
                    : pet.behavior === 'lured'
                      ? 'Your partner found a trail.'
                      : call
                        ? 'Two notes in the ferns · ' + bearing(me, call) + ' · ' + Math.ceil(distance(me, call)) + ' m'
                        : null) ||
                  (pass &&
                    pass.gap > -125 &&
                    pass.gap < -10 &&
                    cam.pitch > -0.16 &&
                    options.alerts &&
                    'Wingbeats · ' + bearing(me, pass) + ' · Drag up or hold Page Up') ||
                  (placeName && !hunt && !me.duel && placeName.hint) ||
                  (!hunt && !me.duel && !cart && fieldHint(s, guide, jar, outOfJars)))
                )}
              </div>
            )}
            {s.invite && (
              <div className="ev-invite">
                {s.invite.name} · Friendly duel?
                <button onClick={() => send({ act: 'accept', id: s.invite.id })}>Accept</button>
                <button onClick={() => send({ act: 'decline' })}>Decline</button>
              </div>
            )}
            {!panel && (
              <>
                <TreeRocksTooltip s={s} me={me} burned={burned} />
                <GrappleTooltip s={s} target={grappleTarget} burned={burned} coarse={touchHud} />
                <Joystick input={input} />
                {!burned && !me.swimming && !caught && (s.safe || !s.clearing || !!s.haul.length) && (
                  <button
                    className="ev-run"
                    data-act="run"
                    aria-pressed={autoRun}
                    onClick={() => {
                      setSneak(false);
                      setAutoRun((v) => !v);
                    }}
                  >
                    {autoRun ? 'Running' : 'Run'}
                  </button>
                )}
                {s.safe && !s.home.notebook && !s.notice && !fighting && (
                  <div className="ev-hint">
                    WASD walk · Shift run · Drag to look
                  </div>
                )}
                <div className="ev-actions">
                <GrappleReticle s={s} target={grappleTarget} burned={burned} fighting={fighting} coarse={touchHud} />
                  {canSearch && !me.treeState && !seep && !incoming && (
                    <button data-act="findAcid" aria-pressed={!!s.findingAcid} onClick={() => act.current('findAcid')}
                      aria-label={pet.name + (s.findingAcid ? ', stop searching for acid' : ', find acid')}>
                      <kbd>U</kbd>
                      <svg aria-hidden="true" className="ev-bug-order" viewBox="0 0 16 16">
                        <path fill="none" stroke="currentColor" strokeWidth="1.5" d="M6 4 4 1m6 3 2-3M5 8 1 5m4 5H1m4 2-3 3m9-7 4-3m-4 5h4m-4 2 3 3"/>
                        <path fill="currentColor" d="M5 6a3 3 0 0 1 6 0zm-1 1h3.4v8C4 14 3 11 4 7m8 0H8.6v8C12 14 13 11 12 7"/>
                      </svg>
                      {s.findingAcid ? 'Stop search' : 'Find acid'}
                    </button>
                  )}
                  {canSearch && !me.treeState && !seep && !incoming && (
                    <button data-act="findGoats" aria-pressed={!!s.findingGoats} onClick={() => act.current('findGoats')}
                      aria-label={pet.name + (s.findingGoats ? ', stop looking for goats' : ', find goats')}>
                      <span aria-hidden="true" className="ev-bug-order">🐐</span>
                      {s.findingGoats ? 'Stop search' : 'Find goats'}
                    </button>
                  )}
                  {canSearch && s.findingGoats && !s.findingAcid && !incoming && (
                    <button data-act="nextGoat" onClick={() => act.current('nextGoat')}
                      aria-label={pet.name + ', find a different goat'}>
                      Other goat
                    </button>
                  )}
                  {canSearch && (s.findingAcid || seep) && !incoming && (
                    <button data-act="nextAcid" onClick={() => act.current('nextAcid')}
                      aria-label={pet.name + ', find a different acid seep'}>
                      Other seep
                    </button>
                  )}
                  {canSneak && !me.treeState &&
                    button('sneak', shelter && !me.sneaking ? 'Hide' : me.sneaking && (pursued || shelter) ? 'Stand' : 'Sneak', 'Q')}
                  <GrappleAction
                    s={s}
                    me={me}
                    burned={burned}
                    fighting={fighting}
                    coarse={touchHud}
                    target={grappleTarget}
                    onGrapple={() => act.current('grapple')}
                  />
                  <TreeRocksActions
                    s={s}
                    me={me}
                    burned={burned}
                    fighting={fighting}
                    onClimb={() => act.current('climbTree')}
                    onPickupRocks={() => act.current('pickupRocks')}
                    onThrowRock={(pt) => {
                      if (pt) {
                        audio.cue('rockThrow');
                        send({ act: 'throwRock', x: pt.x, z: pt.z });
                      } else {
                        act.current('throwRock');
                      }
                    }}
                    yawRef={{ get current() { return cam.yaw; } }}
                  />
                  <GoatActions
                    s={s}
                    me={me}
                    burned={burned}
                    fighting={fighting}
                    onTakeGoat={() => act.current('takeGoat')}
                    onThrowMeat={(pt) => {
                      if (pt) {
                        audio.cue('meatThrow');
                        send({ act: 'throwMeat', x: pt.x, z: pt.z });
                      } else {
                        act.current('throwMeat');
                      }
                    }}
                    yawRef={{ get current() { return cam.yaw; } }}
                  />
                  {canDive && button('dive', me.diving ? 'Surface' : 'Dive', 'N', false, !me.diving && me.air != null)}
                  {recordable && button('recordDive', 'Record', 'E', true)}
                  {focusable && button('next', 'Focus', 'Tab')}
                  {exploring && !incoming && (!target || !!track || !!wild) &&
                    (track
                      ? button(
                          'track',
                          (track.species ? species[track.species].name : 'Tracks') +
                            ' · ' +
                            Math.ceil(distance(me, track)) +
                            ' m',
                          'T'
                        )
                      : button('scan', 'Scan', 'X'))}
                  {!!pet.hp && incoming && !s.target && !hunt && !me.duel && button('guard', 'Guard', 'F')}
                  {!!pet.hp && fighting && (!caught || contest) && (
                    <>
                      {!!s.target && button('skill', pet.power, 'Q')}
                      {(!hunt?.county || incoming) && button('guard', 'Guard', 'F')}
                      {!!s.target && !hunt?.county && button('recall', 'Recall', 'R')}
                    </>
                  )}
                  {me.duel && button('yield', 'Yield')}
                  {caught &&
                    !hunt.county &&
                    !tagOnly &&
                    !hunt.seals &&
                    !contest &&
                    button(
                      'tag',
                      tagBeat ? 'Tag now' : 'Tag & release',
                      'G',
                      false,
                      remaining > 7 || hunt.altitude > 0.15
                    )}
                  {(!s.safe || me.duel) && (!caught || danger) && (!s.clearing || fighting) &&
                    button('dodge', 'Dodge', 'Space', (!!incoming && insideStrike(incoming.aim, me)) || dinoStrike)}
                  {(!!pet.hp || target?.place === 'medic' || target?.place === 'locker' || CAMPAIGN_KINDS.has(target?.kind)) &&
                    (!watchingDino || (CAMPAIGN_KINDS.has(target?.kind) && !pursued)) &&
                    target &&
                    (!s.safe || target.partner || target.kind === 'service' || CAMPAIGN_KINDS.has(target.kind) || cart) &&
                    !cartAway &&
                    !me.swimming &&
                    (!s.target || caught) &&
                    (!s.clearing || target.county || (target.kind === 'inspector' && remaining <= 5)) &&
                    (caught && (!contest || contest.start > s.time)
                      ? button(
                          tagOnly ? 'tag' : 'capture',
                          tagOnly ? 'Tag & release' : onBeat && !velvet ? (seals > 1 ? 'Seal now!' : 'Catch now!') : seals > 1 ? 'Seal ' + (hunt.seals + 1) + '/' + seals : 'Catch',
                          tagOnly ? 'G' : 'C',
                          true,
                          (hunt.county && !!needs) || remaining > 7 || hunt.altitude > 0.15
                        )
                      : seep && !full ? holdToMine() : button(
                          'main',
                          me.duel ? 'Attack' : label,
                          'E',
                          true,
                          (main === 'duel' && !s.safe) ||
                            (main === 'use' && !target.display && (CAMPAIGN_KINDS.has(target.kind) ? remaining > 7 : (remaining > 5 || full))) ||
                            !!target.overWater ||
                            (!hunt && !!wild && ((target.county && !!needs) || remaining > 21 || (target.owner && !canClaim(target))))
                        ))}
                </div>
              </>
            )}
            {panel && panel !== 'locker' && (
              <Details
                {...{ panel, s, me, show, send, silent, place, preview, options, adjust }}
                face={(plot) => {
                  cam.yaw = Math.atan2(plot.x - me.x, me.z - plot.z);
                  select(null);
                  show('');
                }}
                replay={() => beginArrival()}
                cue={audio.cue}
                toggle={toggleSound}
                inspect={inspect}
                onClose={() => {
                  place(null);
                  show('');
                }}
              />
            )}
          </>
        )}
        {!death && !error && me?.sneaking && <div className="s13-sneak-aura" aria-hidden="true" />}
        {!death && !error && !panel && !campaignModal && !dialogueNpc && s?.campaign && (
          <button
            type="button"
            className={
              's13-stealth-hud' +
              (me?.sneaking ? ' s13-sneaking' : '') +
              ((s.campaign.nuisanceDinos || []).some((d) => d.state === 'suspicious') ? ' s13-warn' : '')
            }
            data-test="stealth-hud"
            onClick={() => setCampaignModal('gear')}
            title="Open Stealth Gear & Campaign Journal"
          >
            <span>{me?.sneaking ? 'SNEAKING' : 'Stealth ' + (s.campaign.stealth?.rating || 0)}</span>
            <span className="s13-desktop-only">·</span>
            <span className="s13-desktop-only">{Math.round((s.campaign.stealth?.detectionMult || 1) * 100)}% detect</span>
            <span>·</span>
            <span>{s.campaign.scrip} Scrip</span>
          </button>
        )}
        {!death && !error && campaignModal && s?.campaign && (
          <CampaignJournal
            campaign={s.campaign}
            stock={s.home?.stock}
            send={send}
            initialTab={campaignModal}
            onClose={() => setCampaignModal(null)}
          />
        )}
        {!death && !error && dialogueNpc && (
          <CampaignDialogue
            npcId={dialogueNpc}
            campaign={s?.campaign}
            burned={burned}
            send={send}
            onClose={() => {
              send({ act: 'campaignTalkClose' });
              setDialogueNpc(null);
            }}
          />
        )}
        {!death && !error && s?.campaign?.nuisanceEncounter && (
          <NuisanceEncounter
            encounter={s.campaign.nuisanceEncounter}
            partner={pet}
            send={send}
          />
        )}
        {!death && !error && s?.trainerBattle && (
          <TrainerBattle battle={s.trainerBattle} me={me} send={send} onRelease={() => send({ act: 'trainerRelease' })} />
        )}
      </div>
      {!death && !error && (
        <BunkmanjiValley s={s} me={me} pet={pet} send={send} audio={audio} yaw={{ get current() { return cam.yaw; } }}
          menu={!!(panel || card || celebration || cam.film || s?.lesson || s?.trainerBattle)} still={cam.reduced} />
      )}
      {panel === 'locker' && s?.safe && !me.duel && !error && locker && (
        <MinerLocker id={s.me} locker={locker} onCancel={() => show('')} onUpdate={setLocker}
          onDone={updated => { setLocker(updated); show(''); }} />
      )}
      {card && (
        <FactCard
          species={card.species}
          bug={card}
          reduced={cam.reduced}
          field={species[card.species]}
          onClose={() => setCard(null)}
        />
      )}
    </>
  );
}
function canClaim(target) {
  return !target.spent && !target.contest;
}
