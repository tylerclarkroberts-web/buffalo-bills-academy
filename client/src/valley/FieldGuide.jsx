import React, { useEffect, useRef } from 'react';

const lessons = {
  notebook: {
    heading: 'Inspector’s notebook',
    key: 'E', action: 'Engage',
    line: 'Face the millipede and choose Engage. Your partner attacks on its own.',
  },
  dodge: {
    heading: 'Get out of the red',
    key: 'Space', action: 'Dodge',
    line: 'Move sideways and dodge out of the circle before the millipede charges.',
  },
  catch: {
    heading: 'Close the lid on green',
    key: 'C', action: 'Catch',
    line: 'Get within 7 m. Press Catch when the white line crosses green. This jar is free to retry.',
  },
};

export function Sketch({ page }) {
  return (
    <svg viewBox="0 0 124 92" width="112" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {page === 'notebook' ? (
        <>
          <path d="M91 17 Q95 1 112 4 M99 22 Q112 10 122 18 M10 84 L89 81" />
          {Array.from({ length: 13 }, (_, i) => (
            <g key={i} transform={'translate(' + (94 - i*6.2) + ' ' + (23 + i*4 - Math.sin(i*.6)*8) + ') rotate(' + (43 + 34*Math.cos(i*.6)) + ')'}>
              <path d="M-7 0 l-8 1 -3 5 M7 0 l8 -2 3 4" />
              <ellipse rx={11 - i*.32} ry="5" fill="#ead6a1" />
            </g>
          ))}
        </>
      ) : page === 'dodge' ? (
        <>
          <ellipse cx="44" cy="53" rx="40" ry="23" fill="#bf4b3038" stroke="#a83117" strokeWidth="3" />
          <ellipse cx="44" cy="53" rx="32" ry="18" stroke="#a83117" strokeDasharray="4 4" />
          <path d="M36 19 L36 45 L54 51 Q59 56 53 58 L25 58 L25 19 Z" fill="#eed69a"/>
          <path d="M25 36 H36 M36 41 H30 M37 45 L32 48 M42 48 L38 51 M26 54 H55"/>
          <path d="M54 39 Q81 21 113 38 L100 27 M113 38 L97 43" strokeWidth="4" stroke="#115d45"/>
          <path d="M90 56 L97 53 L103 63 L118 64 L119 70 L96 73 Z" fill="#195944"/>
        </>
      ) : (
        <>
          <path d="M34 21 L39 77 Q62 84 85 77 L90 21 Z" fill="#f9e9bd" />
          <path d="M45 35 L47 56 M53 31 L53 42 M49 74 Q64 78 78 74" />
          <rect x="29" y="9" width="66" height="14" rx="4" fill="#14604f"/>
          <path d="M50 3 L53 6 M65 2 V6 M81 3 L77 6"/>
          <rect x="7" y="46" width="110" height="20" rx="6" fill="#432320"/>
          <path d="M39 47 H84 V65 H39 Z" fill="#24865b" />
          <path d="M61 46 V66" stroke="white" strokeWidth="4" />
        </>
      )}
    </svg>
  );
}

export function Lesson({ page, carrying, send }) {
  const dialog = useRef(null);
  const card = lessons[page];
  const resume = (skip = false) => send({ act: 'continue', page, skip });
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    el.querySelector('[data-act=continue]').focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog ref={dialog} className="ev-lesson" aria-labelledby="ev-lesson-title" aria-describedby="ev-lesson-text"
      onCancel={e => { e.preventDefault(); resume(); }}>
      <div className="ev-lesson-sheet">
        <div className="ev-lesson-heading">
          <span>{page === 'notebook' ? 'County survey · 1994' : 'Fight paused'}</span>
          <span>{page === 'notebook' ? '01' : page === 'dodge' ? '02' : '03'} / 03</span>
        </div>
        <div className="ev-lesson-body">
          <div className="ev-sketch">
            <Sketch page={page} />
            <b><kbd>{card.key}</kbd>{card.action}</b>
          </div>
          <div>
            <h2 id="ev-lesson-title">{card.heading}</h2>
            {page === 'notebook' && <i>“Dale, one jar in my coat. The millipede got the other one.”</i>}
            <p id="ev-lesson-text">{page === 'notebook' && carrying
              ? 'Bank your haul at camp first. Come back empty-handed to engage the millipede.'
              : card.line}</p>
          </div>
        </div>
        <footer>
          {page === 'notebook' && <small>Read again in <b>Log → Inspector’s notebook</b></small>}
          {page !== 'notebook' && <small>Only your fight is paused.</small>}
          {page !== 'catch' && <button className="ev-skip-tips" onClick={() => resume(true)}>Skip tips</button>}
          <button data-act="continue" onClick={() => resume()}>{page === 'notebook' ? 'Got it' : 'Resume'}</button>
        </footer>
      </div>
    </dialog>
  );
}

const acidLessons = {
  acidMine: {
    step: 1,
    heading: 'Mining First Acid',
    key: 'E', action: 'Hold to mine',
    line: 'Follow your bug to a green seep and hold Mine. Progress stays saved if you pause or run. Use Other seep if a spot looks too hot or low value.',
  },
  acidHide: {
    step: 2,
    heading: 'Hide from dinosaurs',
    key: 'Q', action: 'Sneak',
    line: 'Pick strikes and running draw dinosaurs. Crouch (Q) inside long grass or gold ferns to hide—open ground will not cover you. Walk back with acid so the canister stays quiet.',
  },
  acidCart: {
    step: 3,
    heading: 'Send the cart to get paid',
    key: 'E', action: 'Load & send',
    line: 'First Acid does not hit your bank until you ship it. Walk up to the Mine Cart by the lift and press Load & send.',
  },
};

export function AcidSketch({ page }) {
  return (
    <svg viewBox="0 0 124 92" width="112" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {page === 'acidMine' ? (
        <>
          <ellipse cx="62" cy="70" rx="42" ry="13" fill="#c5ff2155" stroke="#6f9c08" strokeWidth="2.5" />
          <ellipse cx="62" cy="70" rx="25" ry="7" fill="#c5ff21aa" stroke="none" />
          <path d="M36 52 L84 18 M70 15 Q87 12 96 29 M64 25 L54 44" strokeWidth="3.5" />
          <circle cx="48" cy="59" r="3" fill="#c5ff21" />
          <circle cx="76" cy="56" r="2.5" fill="#ffd94a" />
        </>
      ) : page === 'acidHide' ? (
        <>
          <path d="M18 80 Q24 44 16 24 M30 80 Q32 42 40 20 M44 80 Q46 48 56 26 M90 80 Q86 46 78 24 M104 80 Q100 44 110 22"
            stroke="#5f8b2b" strokeWidth="3" />
          <circle cx="66" cy="48" r="10" fill="#ead6a1" />
          <path d="M52 74 Q66 56 80 74 Z" fill="#195944" />
          <path d="M12 80 H114" strokeWidth="2" />
        </>
      ) : (
        <>
          <path d="M10 76 H114" strokeWidth="2.5" />
          <path d="M24 34 H92 L86 64 H30 Z" fill="#a53824" stroke="#364157" strokeWidth="2.5" />
          <ellipse cx="58" cy="30" rx="18" ry="13" fill="#c5ff21" stroke="#364157" strokeWidth="2" />
          <circle cx="38" cy="71" r="8" fill="#364157" />
          <circle cx="78" cy="71" r="8" fill="#364157" />
          <path d="M96 46 H115 M107 39 L115 46 L107 53" stroke="#115d45" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}

export function AcidLesson({ page, onDismiss }) {
  const dialog = useRef(null);
  const card = acidLessons[page];
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    el.querySelector('[data-act=continue]')?.focus({ preventScroll: true });
    return () => { if (el.open) el.close(); };
  }, []);
  if (!card) return null;
  return (
    <dialog ref={dialog} className="ev-lesson" aria-labelledby="ev-acid-lesson-title" aria-describedby="ev-acid-lesson-text"
      onCancel={e => { e.preventDefault(); onDismiss(card.step, false); }}>
      <div className="ev-lesson-sheet">
        <div className="ev-lesson-heading">
          <span>First Acid field guide</span>
          <span>{'0' + card.step} / 03</span>
        </div>
        <div className="ev-lesson-body">
          <div className="ev-sketch">
            <AcidSketch page={page} />
            <b><kbd>{card.key}</kbd>{card.action}</b>
          </div>
          <div>
            <h2 id="ev-acid-lesson-title">{card.heading}</h2>
            <p id="ev-acid-lesson-text">{card.line}</p>
          </div>
        </div>
        <footer>
          <small>Read again in <b>Kit → Controls &amp; tips</b></small>
          {card.step < 3 && <button className="ev-skip-tips" onClick={() => onDismiss(3, true)}>Skip tips</button>}
          <button data-act="continue" onClick={() => onDismiss(card.step, false)}>Got it</button>
        </footer>
      </div>
    </dialog>
  );
}

export function FirstCatchTips() {
  return Object.values(lessons).map(card => (
    <p key={card.key}><b>{card.action} ({card.key})</b> · {card.line}</p>
  ));
}

export function FirstAcidTips() {
  return Object.values(acidLessons).map(card => (
    <p key={card.step}><b>{card.heading} ({card.key})</b> · {card.line}</p>
  ));
}

const controls = [
  ['Moving & looking', [
    ['WASD', 'Walk with the stick. Drag the view to look around.'],
    ['Shift', 'Hold to run, or tap Run. Shallow water is fine.'],
    ['Q', 'Toggle Sneak in the field. Run to stand up. H works too.'],
    ['Z / V', 'Turn left or right. Page Up and Page Down tilt the view.'],
    ['P', 'Headlamp. Predators can spot the light from 35 m. Recharge in camp.'],
  ]],
  ['Partner & combat', [
    ['E', 'Engage within 21 m. Your partner attacks automatically.'],
    ['Space', 'Dodge in the direction you’re moving. Dodge late in shallow water.'],
    ['F', 'Guard your partner for two seconds. Outside combat, F toggles the lamp.'],
    ['Q', 'Use your partner’s power during combat.'],
    ['R', 'Recall your partner. Engage to send them back.'],
    ['C', 'Catch on green within 7 m. Each attempt costs one jar, even on a miss.'],
    ['G', 'Tag and release on green for free. Bring live catches across the camp ring.'],
  ]],
  ['Tracking & surveys', [
    ['J', 'Open the Log to pick a survey, track a species or change jars.'],
    ['M', 'Mark a spot on the map. Tap the compass to open it.'],
    ['U', 'Ask your bug to find acid (or tap Other seep for another). Hold E at the seep; progress saves if you pause. Reach the cart alive and press E to load & send.'],
    ['X / T', 'Scan, then turn toward a track. Without tracks, T faces the gold marker.'],
    ['Tab / I', 'Cycle targets or tap one. Inspect a bug within 18 m to log its details.'],
    ['L', 'Set bait. Sneak, face a meal or a nap and stand still for two seconds to study.'],
    ['B', 'Visit camp services inside the ring.'],
  ]],
  ['Water & wildlife', [
    ['N', 'Dive or surface. Swimming ends a hunt. Dodge the fin and watch your air.'],
    ['E', 'Record a glowing fossil underwater.'],
    ['Y', 'Look at a dinosaur. Break sight and sneak in long grass or gold ferns to hide.'],
  ]],
];

export function Controls({ notebook }) {
  return (
    <>
      <h2>Controls</h2>
      {controls.map(([title, rows]) => (
        <details className="ev-fold" key={title}>
          <summary>{title}</summary>
          <dl className="ev-bindings">
            {rows.map(([key, text]) => <div key={key}><dt>{key}</dt><dd>{text}</dd></div>)}
          </dl>
        </details>
      ))}
      {notebook && <details className="ev-fold"><summary>First catch tips</summary><FirstCatchTips /></details>}
      <details className="ev-fold"><summary>First Acid &amp; hiding tips</summary><FirstAcidTips /></details>
      <details className="ev-fold">
        <summary>Advanced hunts & rivals</summary>
        <p>Grounded partners draw flying bugs down. Guard on impact or leave pollen to bring one to ground.</p>
        <p>Track rarer bugs in the Log. Their counters hit harder after every seal. A miss breaks the seals.</p>
        <p>When a rival contests a claim, protect your partner for 45 seconds or knock theirs out. Carry a downed partner back to camp.</p>
        <p>Walking keeps your jars and acid quiet. Dodge marked pounces. Lava burns even through a dodge.</p>
      </details>
    </>
  );
}
