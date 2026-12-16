import React from 'react';
import face from './foreman-face.json';

// The same faceted portrait used by the quiz rig. Keep the original eyes,
// mouth and expression. Only the posture and the light in the office change.
const facets = [];
for (let i = 0; i < face.tris.length; i += 9) {
  const points = face.tris.slice(i, i + 6).join(' ');
  const ink = 'rgb(' + face.tris.slice(i + 6, i + 9).join(',') + ')';
  facets.push(<polygon key={i} points={points} stroke={ink} fill={ink} />);
}

const poses = {
  stern:        { tilt: -2, drop: 0, card: 21, hand: 195 },
  quiet:        { tilt:  3, drop: 8, card: -8, hand: 156 },
  warning:      { tilt: -4, drop: 5, card: 32, hand: 87 },
  sad:          { tilt:  9, drop: 22, card: 67, hand: 0 },
  grieving:     { tilt: 14, drop: 37, card: 0, hand: 2 },
  disappointed: { tilt:  6, drop: 24, card: 89, hand: 35 },
  afraid:       { tilt: -8, drop: 9, card: 54, hand: 65 },
  proud:        { tilt: -3, drop: -9, card: 60, hand: 177 },
};

function HardHat() {
  return <>
    <path fill="#271916" d="M145 182L166 93L211 48L279 26L339 35L397 62L435 124L445 174L493 195L482 214L322 227L171 220L111 203L112 187Z" />
    <path fill="#c57828" d="M151 182L172 94L216 51L279 30L337 39L392 65L431 126L442 180Z" />
    <path fill="#f7b643" d="M151 182L172 94L216 51L263 40L222 94L199 173Z" />
    <path fill="#ffe392" d="M167 129L172 94L216 51L263 40L215 61L183 96Z" />
    <path fill="#925021" d="M225 159L244 92L280 53L303 45L275 89L264 144Z" />
    <path fill="#ffcb5a" d="M252 124L270 71L297 44L319 42L282 83L271 139Z" />
    <path fill="#76351e" d="M371 57L395 118L401 173L443 180L431 126L392 65Z" />
    <path fill="#403028" d="M153 147Q293 117 437 148L441 172Q309 149 148 178Z" />
    <path fill="#e9a734" d="M115 189L172 167L280 154L406 164L490 196L332 203L114 198Z" />
    <path fill="#ffda74" d="M115 189L172 167L280 154L404 164L321 169L190 180L114 198Z" />
    <path fill="#653118" d="M114 198L332 203L490 196L480 207L302 220L170 214Z" />
    <path fill="none" stroke="#975921" strokeWidth="3" d="M179 134L190 111M185 130L196 110M238 179L249 176" />
    <g transform="translate(349 120) rotate(7)">
      <path fill="#271f20" d="M-53 -5L-30 -46L13 -46L42 -18L40 27L11 48L-35 37Z" />
      <circle cx="3" cy="0" r="40" fill="#96613c" stroke="#301b14" strokeWidth="5" />
      <circle cx="3" cy="0" r="33" fill="#302e29" stroke="#f5ca72" strokeWidth="3" />
      <circle cx="3" cy="0" r="25" fill="url(#fs-lens)" />
      <path d="M-17 -3L-12 -17L4 -21L-6 -9Z" fill="#fff1bb" />
      <path d="M12 15L23 4L20 14L7 22Z" fill="#c98757" />
    </g>
  </>;
}

function Timecard() {
  return <g transform="rotate(-12 147 540)">
    <path fill="#1d1111" opacity=".58" d="M65 556L60 421L77 386L201 386L221 410L224 607L80 608Z" />
    <path fill="url(#fs-paper)" d="M67 556V410L80 390H201L215 408V590L202 593L195 590L179 596H67Z" />
    <path fill="#7f3326" d="M77 410H206V445H77Z" />
    <g textAnchor="middle" fontFamily="monospace" fontWeight="bold">
      <text x="142" y="436" fontSize="27" fill="#f9d99b">AUG ’94</text>
      <text x="103" y="463" fontSize="14" fill="#704334">IN</text>
      <text x="172" y="463" fontSize="14" fill="#704334">OUT</text>
    </g>
    <path fill="none" d="M78 468H205M78 490H205M78 512H205M78 534H205M78 556H205M139 446V584" stroke="#865133" strokeWidth="2" opacity=".68" />
    {[477,499,521].map(y => <circle key={y} cx="96" cy={y} r="6" fill="#34211b" />)}
    <path fill="none" d="M150 482L157 472L162 483L169 476L171 486L192 474M148 503L164 496L176 504L197 495" stroke="#673322" strokeWidth="3" />
    <path fill="#fce0ae" opacity=".45" d="M69 522L214 474L214 479Z" />
    <path fill="#352025" d="M-4 671L13 561L61 508L122 507L135 523L130 546L99 570L98 666Z" />
    <path fill="#c67f58" d="M4 649L18 566L63 514L119 512L130 525L121 544L90 562L85 601L47 642Z" />
    <path fill="#8f4a36" d="M5 658L18 566L44 555L55 591L95 571L88 636Z" />
    <path fill="#ecab76" d="M22 562L63 514L119 512L88 529L48 548Z" />
    <path fill="#e0a280" d="M89 525L116 516L123 526L116 536L93 541Z" />
  </g>;
}

// Chipped blue enamel, still full. Keep the rim level as he raises it.
function Saucer() {
  return <g data-test="guide-saucer" className="fs-saucer">
    <path fill="#321c19" d="M4 664L49 575L88 548L105 500L132 488L226 507L259 496L271 507L270 532L244 562L189 582L130 676Z" />
    <path fill="#995337" d="M34 640L58 577L96 550L111 504L141 496L226 513L259 501L265 513L255 537L232 558L174 586L130 641Z" />
    <path fill="#5d2c25" d="M95 538L127 510L257 519L236 549L195 558L129 555Z" />
    <path fill="#ac5431" stroke="#3e201e" strokeWidth="7" d="M-5 667L6 602L60 562L145 628L138 681Z" />
    <path fill="#dd844b" d="M6 608L60 566L141 629L56 584Z" />
    <g strokeLinejoin="round">
      <path fill="#573631" stroke="#231b1e" strokeWidth="7" d="M72 489L100 518Q190 567 283 519L308 489Z" />
      <path fill="#bf9c70" d="M71 488Q179 536 307 487L286 512Q202 558 106 520Z" />
      <path fill="#f6dcb0" d="M72 489L122 495L163 518L212 534Q150 537 104 516Z" />
      <ellipse cx="190" cy="485" rx="119" ry="33" fill="#ffebc6" stroke="#242126" strokeWidth="6" />
      <ellipse cx="190" cy="484" rx="113" ry="28" fill="#e2c69a" stroke="#2f5672" strokeWidth="6" />
      <path fill="#735344" d="M99 484Q131 455 247 469L278 482L221 502H154Z" />
      <ellipse cx="190" cy="487" rx="89" ry="18" fill="#548291" />
      <path fill="#a2c9c6" d="M117 492L156 482L191 489L204 486L227 499L161 503Z" />
      <path fill="#fff2cc" d="M115 483L156 475L173 477L139 481ZM184 497L211 493L222 494L205 498Z" />
      <path fill="#412f27" d="M256 511L263 504L270 506L274 503L279 508L265 513L262 518Z" />
    </g>
    <path fill="#d78b61" stroke="#482421" strokeWidth="5" d="M78 556L79 516L101 501L138 508L152 522L144 537L126 540L106 535L95 559" />
    <path fill="#f9bb88" d="M84 518L102 504L137 511L123 516L94 518Z" />
    <path fill="#e5a583" d="M121 512L137 513L147 522L140 531L122 526Z" />
    <path fill="#cb7b52" stroke="#61372a" strokeWidth="4" d="M166 558L194 541L226 533L235 540L230 553L192 570" />
    <path fill="#f4b386" d="M197 543L226 536L232 542L219 545Z" />
  </g>;
}

function PocketHand() {
  return <>
    <path fill="#371c19" d="M633 648H489L411 604L340 589L317 573L319 559L300 551L305 534L296 527L302 504L332 497L324 478L338 469L403 494L434 506L498 526L538 564L629 585Z" />
    <path fill="#905039" d="M621 643H503L408 598L333 582L322 570L329 557L305 546L313 534L302 524L308 507L347 503L331 481L340 474L401 500L435 511L493 532L533 569L612 591Z" />
    <path fill="#c87e56" d="M323 512L368 507L335 480L340 474L401 500L435 511L493 532L502 560L472 587L425 593L333 579L322 570L329 557L305 546L313 534L302 524L308 507Z" />
    <path fill="#ecad78" d="M308 508L370 506L334 480L340 474L403 501L492 532L446 528L390 512L307 518Z" />
    <path fill="none" stroke="#6b392c" strokeWidth="4" d="M314 533L386 542L413 552M327 557L388 568L411 579M365 506L416 517" />
    <path fill="#e1a078" d="M311 513L328 511L333 521L313 523ZM315 536L333 538L333 548L312 546ZM332 562L347 564L349 574L329 572Z" />
    <path fill="none" stroke="#713e30" strokeWidth="3" d="M353 581L385 590L394 595M416 547L428 543M408 568L419 565" />
    <path fill="#95402a" stroke="#3d211b" strokeWidth="7" d="M491 621L538 556L621 575V673H527Z" />
    <path fill="#bc6239" d="M502 616L539 562L596 577L544 586Z" />
  </>;
}

export default function ForemanPortrait({ mood, saucer }) {
  const pose = poses[mood] || poses.quiet;
  return <svg className="fs-portrait" data-test="foreman-portrait" viewBox="0 0 620 660" aria-hidden="true">
    <defs>
      {/* Clip the stray scan fragment beside the cheek to the silhouette. */}
      <clipPath id="fs-cut"><path d="M120 70H470L414 262L405 300L411 331L411 455H120Z" /></clipPath>
      <radialGradient id="fs-lens" cx=".33" cy=".23" r=".78">
        <stop stopColor="#ffdf9b" /><stop offset=".34" stopColor="#ad8457" /><stop offset="1" stopColor="#26252a" />
      </radialGradient>
      <linearGradient id="fs-paper" x1="0" y1="0" x2=".45" y2="1">
        <stop stopColor="#fee4a8" /><stop offset=".8" stopColor="#bb8951" /><stop offset="1" stopColor="#815036" />
      </linearGradient>
      <linearGradient id="fs-shade" x1="0" y1="0" x2=".86" y2=".75">
        <stop stopColor="#ffd07c" /><stop offset=".5" stopColor="#d08c59" stopOpacity="0" /><stop offset="1" stopColor="#140d16" stopOpacity=".62" />
      </linearGradient>
      <pattern id="fs-stitch" width="9" height="9" patternUnits="userSpaceOnUse">
        <path stroke="#dec98a" strokeWidth="1.4" opacity=".14" d="M-1 1L1 -1M0 9L9 0M8 10L10 8" />
      </pattern>
    </defs>
    {/* Faded timecard rack in the lamp light. */}
    <g transform="translate(-22 80) skewY(-9)" opacity=".55">
      {Array.from({ length: 6 }, (_, i) => <g key={i} transform={'translate(0 ' + i * 50 + ')'}>
        <path fill="#301d18" d="M0 0H198V54H0Z" />
        <path fill="#9b7145" d="M17 39V7H68V39M82 39V14H133V39M146 39V9H190V39Z" />
        <path stroke="#502e1d" strokeWidth="4" d="M21 14H63M87 22H128M151 17H185" />
        <path stroke="#9b6541" strokeWidth="4" d="M0 40H198" />
      </g>)}
    </g>
    <path fill="#301d20" d="M-14 672L4 472L49 423L188 362L310 343L488 410L571 455L641 666Z" />
    <path fill="#93432e" d="M-9 655L13 475L60 422L205 368L300 350L482 418L565 460L633 667Z" />
    <path fill="#d5753b" d="M13 475L60 422L205 368L147 437L91 455L16 526Z" />
    <path fill="#632c26" d="M381 383L488 420L565 460L481 462L426 529L283 479L93 493L172 404Z" />
    <path fill="#b9784e" d="M216 292H360L378 404L298 482L203 388Z" />
    <path fill="#67392c" d="M205 326L355 316L372 406L294 465Z" />
    <path fill="#c96839" stroke="#462422" strokeWidth="6" d="M181 350L281 454L211 420L168 459L144 395ZM384 368L305 470L400 435L443 462L440 404Z" />
    <path fill="#1d2931" stroke="#27191c" strokeWidth="7" d="M100 405L152 385L209 462L416 476L453 404L509 427L464 523L506 668H126L172 507Z" />
    <path fill="#3d5668" d="M109 410L149 395L201 465L167 488ZM422 480L455 411L500 432L461 501ZM164 479L462 493L482 668H133Z" />
    <path fill="url(#fs-stitch)" d="M164 479L462 493L482 668H133Z" />
    <path stroke="#ba8a50" strokeWidth="2" strokeDasharray="7 6" d="M183 485L445 497" />
    <path fill="#1f313f" stroke="#a47b49" strokeWidth="3" strokeDasharray="7 5" d="M301 508L435 515L429 610L361 628L294 605Z" />
    <path stroke="#0b151f" strokeWidth="12" d="M291 510L442 517" />
    <path stroke="#728398" strokeWidth="4" d="M294 517L437 524" />
    {[180,445].map(x => <g key={x} transform={'translate(' + x + ' ' + (x === 180 ? 469 : 484) + ')'}>
      <circle r="19" fill="#382722" /><circle r="15" fill="#bb8042" /><circle r="10" fill="#553527" />
      <path fill="#f9d687" d="M-14 -3L-9 -13L3 -15L-3 -11Z" />
    </g>)}
    <g className="fs-pose" transform={'translate(0 ' + pose.drop + ') rotate(' + pose.tilt + ' 300 376)'}>
      <g clipPath="url(#fs-cut)">
        <g transform="translate(162 98) scale(1.2) rotate(-21 120 150)">{facets}</g>
      </g>
      <HardHat />
    </g>
    {saucer ? <Saucer /> : <g className="fs-pose" transform={'translate(0 ' + pose.card + ')'}><Timecard /></g>}
    <g className="fs-pose" transform={'translate(0 ' + pose.hand + ')'}><PocketHand /></g>
    <path fill="url(#fs-shade)" opacity=".48" d="M0 0H620V660H0Z" />
  </svg>;
}
