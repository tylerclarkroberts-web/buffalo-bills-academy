// The two strangers who rough you up and wreck your geiger counter, as standing billboards that always face you.
// Private painted art is served from /api/mine-visitor-1.png and -2.png when the overlay files are on the server
// (server/assets, gitignored); without them, a faceted low-poly drawing made right here stands in.
import * as THREE from 'three';

/** Height in metres (the roof is 2.6). Both are tall; the first one's feet are most of the reason. */
export const TAMPERER_HEIGHT = { 1: 2.32, 2: 2.2 };
const W = 512, H = 1024;

function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const shade = (c, k) => { const [r, g, b] = hex(c); const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')'; };

/** A faceted polygon: the base colour, cut into triangles from a shifted centre, each lit a little differently. */
function facet(x, pts, color, rand, { spread = 0.22, light = [-0.6, -0.8], edge = null } = {}) {
  const n = pts.length; let cx = 0, cy = 0; for (const [a, b] of pts) { cx += a; cy += b; } cx /= n; cy /= n;
  cx += (rand() - 0.5) * 12; cy += (rand() - 0.5) * 12;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
    const mx = (ax + bx) / 2 - cx, my = (ay + by) / 2 - cy, len = Math.hypot(mx, my) || 1;
    const k = ((mx / len) * light[0] + (my / len) * light[1]) * spread + (rand() - 0.5) * spread * 0.9;
    x.fillStyle = shade(color, k); x.strokeStyle = x.fillStyle; x.lineWidth = 1;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(ax, ay); x.lineTo(bx, by); x.closePath(); x.fill(); x.stroke();
  }
  if (edge) { x.strokeStyle = edge; x.lineWidth = 2; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.stroke(); }
}
/** A strip of gold border along a polyline, with a little repeating pattern. */
function goldBand(x, pts, w, rand) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2;
    facet(x, [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]], '#6e5222', rand, { spread: 0.18 });
    x.strokeStyle = '#d9b25a'; x.lineWidth = 2;
    for (let t = 0; t < L; t += 10) { const px = ax + dx * t / L, py = ay + dy * t / L; x.beginPath(); x.moveTo(px + nx * 0.6, py + ny * 0.6); x.lineTo(px + dx / L * 5 - nx * 0.6, py + dy / L * 5 - ny * 0.6); x.stroke(); }
    x.strokeStyle = '#2a1c08'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(ax + nx, ay + ny); x.lineTo(bx + nx, by + ny); x.moveTo(ax - nx, ay - ny); x.lineTo(bx - nx, by - ny); x.stroke();
  }
}
function foot(x, cx, y, dir, rand) {
  const s = '#c98f5f';
  facet(x, [[cx - 30 * dir, y - 120], [cx + 22 * dir, y - 120], [cx + 34 * dir, y - 50], [cx + 110 * dir, y - 20], [cx + 112 * dir, y + 22], [cx - 70 * dir, y + 24], [cx - 74 * dir, y - 18], [cx - 40 * dir, y - 60]].map(([a, b]) => [a, b]), s, rand, { spread: 0.3 });
  for (let t = 0; t < 5; t++) { const tx = cx + (110 - t * 34) * dir * 0.92 - 10 * dir, ty = y + 8 + (t === 0 ? 2 : 0), r = t === 0 ? 20 : 15 - t;
    facet(x, [[tx - r, ty], [tx - r * 0.6, ty - r], [tx + r * 0.6, ty - r], [tx + r, ty], [tx + r * 0.6, ty + r * 0.8], [tx - r * 0.6, ty + r * 0.8]], '#d69c6a', rand, { spread: 0.3 });
    x.fillStyle = '#efcfa8'; x.fillRect(tx - r * 0.4, ty - r * 0.55, r * 0.8, r * 0.4); }
}
/** The first one: towering black turban with a gold medallion, pointed beard, crimson robe with gold borders over black, a cobra staff, a green parrot, enormous bare feet. */
function drawFirst(x, rand) {
  // cobra staff (behind the hand)
  facet(x, [[92, 330], [104, 330], [112, 900], [98, 900]], '#7a4a22', rand, { spread: 0.25 });
  for (let y = 420; y < 900; y += 60) { x.fillStyle = '#4e2e12'; x.fillRect(93, y, 18, 4); }
  facet(x, [[70, 300], [80, 250], [100, 228], [122, 250], [132, 300], [118, 334], [86, 334]], '#a8763d', rand, { spread: 0.3 }); // hood
  facet(x, [[90, 236], [100, 214], [112, 236], [108, 258], [94, 258]], '#8a5a2a', rand); // head
  x.fillStyle = '#120a04'; x.fillRect(94, 232, 4, 4); x.fillRect(104, 232, 4, 4);
  x.strokeStyle = '#5a3412'; x.lineWidth = 2; for (let y = 262; y < 330; y += 9) { x.beginPath(); x.moveTo(90, y); x.lineTo(112, y); x.stroke(); }
  // feet first so the hem falls over them
  foot(x, 170, 960, -1, rand); foot(x, 345, 960, 1, rand);
  // black inner robe
  facet(x, [[200, 290], [310, 290], [340, 560], [372, 850], [140, 850], [170, 560]], '#1b1a1d', rand, { spread: 0.35 });
  for (let i = 0; i < 6; i++) facet(x, [[150 + i * 37, 850], [168 + i * 37, 650], [186 + i * 37, 850]], '#232227', rand, { spread: 0.4 });
  // crimson outer robe, two panels with gold borders
  const L = [[205, 285], [150, 320], [112, 450], [118, 620], [176, 742], [228, 700], [214, 520]];
  const R = [[305, 285], [370, 320], [412, 470], [404, 640], [330, 742], [290, 700], [300, 520]];
  facet(x, L, '#8e1f1c', rand, { spread: 0.35 }); facet(x, R, '#8e1f1c', rand, { spread: 0.35 });
  goldBand(x, [[214, 520], [228, 700], [176, 742], [118, 620]], 16, rand);
  goldBand(x, [[300, 520], [290, 700], [330, 742], [404, 640]], 16, rand);
  // crimson sash
  facet(x, [[180, 455], [330, 455], [334, 498], [176, 498]], '#a12520', rand, { spread: 0.3 });
  facet(x, [[244, 470], [272, 470], [282, 600], [256, 640], [238, 600]], '#9a2320', rand, { spread: 0.3 });
  // left hand on the staff, right arm raised with the parrot
  facet(x, [[80, 380], [124, 372], [130, 420], [84, 428]], '#c48a58', rand, { spread: 0.3 });
  facet(x, [[124, 380], [168, 360], [176, 420], [128, 428]], '#7e1b19', rand);
  facet(x, [[360, 330], [392, 250], [418, 258], [402, 340]], '#1d1c20', rand);
  facet(x, [[388, 240], [420, 236], [424, 270], [392, 274]], '#c48a58', rand, { spread: 0.3 });
  // parrot
  facet(x, [[400, 236], [416, 170], [440, 150], [462, 170], [466, 230], [448, 250]], '#4ea83a', rand, { spread: 0.35 });
  facet(x, [[444, 230], [470, 238], [500, 330], [478, 324]], '#3a8a2e', rand, { spread: 0.3 });
  facet(x, [[420, 150], [446, 132], [468, 150], [448, 170]], '#66c24c', rand, { spread: 0.3 });
  facet(x, [[420, 152], [406, 160], [414, 172]], '#c22a2a', rand);
  x.fillStyle = '#0c0c0c'; x.fillRect(434, 146, 5, 5);
  // neck, face, pointed beard, turban
  facet(x, [[236, 250], [276, 250], [280, 296], [232, 296]], '#b97c4c', rand, { spread: 0.25 });
  facet(x, [[214, 168], [296, 168], [300, 222], [282, 262], [230, 262], [210, 222]], '#c88b5a', rand, { spread: 0.32 });
  facet(x, [[222, 236], [290, 236], [284, 270], [262, 318], [248, 318], [228, 270]], '#17120f', rand, { spread: 0.3 });
  x.fillStyle = '#c88b5a'; x.fillRect(244, 244, 24, 10); // the lip under the moustache
  x.fillStyle = '#0d0907'; x.beginPath(); x.moveTo(222, 196); x.lineTo(250, 190); x.lineTo(248, 198); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(290, 196); x.lineTo(262, 190); x.lineTo(264, 198); x.closePath(); x.fill(); // angry brows
  x.fillStyle = '#f2e6cc'; x.fillRect(230, 204, 16, 6); x.fillRect(266, 204, 16, 6); x.fillStyle = '#1a0f08'; x.fillRect(238, 204, 6, 6); x.fillRect(268, 204, 6, 6);
  facet(x, [[254, 208], [262, 232], [248, 232]], '#b07448', rand);
  facet(x, [[176, 150], [186, 80], [222, 44], [290, 44], [326, 80], [336, 150], [300, 182], [212, 182]], '#1a191c', rand, { spread: 0.5 });
  for (let i = 0; i < 5; i++) { x.strokeStyle = '#2c2a30'; x.lineWidth = 2; x.beginPath(); x.moveTo(184 + i * 12, 160 - i * 20); x.quadraticCurveTo(256, 60 + i * 18, 330 - i * 12, 160 - i * 20); x.stroke(); }
  facet(x, [[238, 92], [274, 92], [274, 122], [238, 122]], '#c99a3a', rand, { spread: 0.3, edge: '#6a4c18' });
  x.fillStyle = '#5a2a10'; x.fillRect(248, 100, 16, 14);
}
/** The second one: white wrapped turban, a big black beard, a white button-up shirt tucked into a white wrap. */
function drawSecond(x, rand) {
  // white wrap and sandalled feet
  facet(x, [[150, 560], [362, 560], [376, 940], [136, 940]], '#e9e9ec', rand, { spread: 0.18 });
  for (let i = 0; i < 6; i++) facet(x, [[146 + i * 38, 940], [170 + i * 36, 640 + (i % 2) * 40], [190 + i * 38, 940]], '#dcdce2', rand, { spread: 0.25 });
  facet(x, [[150, 540], [362, 540], [366, 590], [146, 590]], '#f2f2f4', rand, { spread: 0.2 });
  for (const cx of [210, 300]) { facet(x, [[cx - 34, 940], [cx + 34, 940], [cx + 40, 990], [cx - 40, 990]], '#b98058', rand, { spread: 0.25 }); x.fillStyle = '#5a3a1e'; x.fillRect(cx - 40, 980, 80, 10); }
  // shirt, sleeves, hands
  facet(x, [[180, 300], [332, 300], [366, 340], [356, 548], [156, 548], [146, 340]], '#f4f4f6', rand, { spread: 0.2 });
  facet(x, [[146, 340], [180, 310], [176, 520], [150, 640], [118, 632], [124, 470]], '#ececf0', rand, { spread: 0.24 });
  facet(x, [[366, 340], [334, 310], [338, 520], [362, 640], [394, 632], [388, 470]], '#e6e6ea', rand, { spread: 0.24 });
  facet(x, [[118, 632], [150, 640], [146, 700], [124, 712], [112, 680]], '#b47b50', rand, { spread: 0.3 });
  facet(x, [[362, 640], [394, 632], [400, 680], [388, 712], [366, 700]], '#b47b50', rand, { spread: 0.3 });
  x.fillStyle = '#c9c9d0'; x.fillRect(254, 320, 4, 228); for (let y = 340; y < 540; y += 46) { x.fillStyle = '#9c9ca6'; x.beginPath(); x.arc(262, y, 4, 0, Math.PI * 2); x.fill(); }
  facet(x, [[210, 296], [256, 336], [236, 352], [196, 312]], '#fafafa', rand, { spread: 0.15, edge: '#c8c8d0' });
  facet(x, [[302, 296], [256, 336], [276, 352], [316, 312]], '#fafafa', rand, { spread: 0.15, edge: '#c8c8d0' });
  // neck, face, beard, turban
  facet(x, [[236, 250], [276, 250], [278, 300], [234, 300]], '#a86f45', rand, { spread: 0.25 });
  facet(x, [[212, 150], [300, 150], [306, 210], [292, 250], [220, 250], [206, 210]], '#c48c5e', rand, { spread: 0.3 });
  facet(x, [[204, 196], [220, 236], [256, 248], [292, 236], [308, 196], [312, 250], [292, 300], [256, 318], [220, 300], [200, 250]], '#141214', rand, { spread: 0.45 });
  facet(x, [[226, 224], [256, 218], [286, 224], [276, 238], [236, 238]], '#18161a', rand);
  x.fillStyle = '#9a5a46'; x.fillRect(244, 240, 24, 6);
  x.fillStyle = '#1b1410'; x.fillRect(222, 172, 26, 6); x.fillRect(264, 172, 26, 6);
  x.fillStyle = '#efe5d2'; x.fillRect(228, 184, 16, 7); x.fillRect(268, 184, 16, 7); x.fillStyle = '#3a2412'; x.fillRect(234, 184, 6, 7); x.fillRect(272, 184, 6, 7);
  facet(x, [[254, 190], [262, 214], [248, 214]], '#ad744a', rand);
  facet(x, [[196, 162], [200, 104], [236, 70], [292, 68], [322, 104], [320, 160], [290, 148], [222, 148]], '#f0f0f2', rand, { spread: 0.28 });
  for (let i = 0; i < 4; i++) { x.strokeStyle = '#cfcfd6'; x.lineWidth = 2; x.beginPath(); x.moveTo(200, 150 - i * 20); x.lineTo(320, 112 - i * 12); x.stroke(); }
}


// From behind, mid-sprint: the same palettes and silhouettes, seen as they bolt down the tunnel. No private back art
// exists, so the back is always drawn here, even when the painted front is loaded.

/** A foot seen from behind, kicking up as it runs: heel toward the camera, toes pushing off. */
function heel(x, cx, y, up, color, rand, w = 1) {
  const yy = y - up;
  facet(x, [[cx - 52 * w, yy + 12], [cx - 46 * w, yy - 52], [cx - 18 * w, yy - 92], [cx + 18 * w, yy - 92], [cx + 46 * w, yy - 52], [cx + 52 * w, yy + 12], [cx, yy + 22]], color, rand, { spread: 0.3 });
  if (up > 30) facet(x, [[cx - 34 * w, yy + 18], [cx + 34 * w, yy + 18], [cx + 30 * w, yy + 36], [cx - 30 * w, yy + 36]], shade(color, -0.35), rand, { spread: 0.2 }); // sole, lifted
}
/** The first one from behind: back of the dark pleated turban, long black hair down the back, crimson robe with gold borders, black hem below, a hand on the staff, bare heels kicking. */
function drawFirstBack(x, rand) {
  // staff, held up in the hand on the viewer's left
  facet(x, [[92, 250], [104, 250], [112, 880], [98, 880]], '#7a4a22', rand, { spread: 0.25 });
  for (let y = 420; y < 880; y += 60) { x.fillStyle = '#4e2e12'; x.fillRect(93, y, 18, 4); }
  facet(x, [[70, 300], [80, 250], [100, 228], [122, 250], [132, 300], [118, 334], [86, 334]], '#a8763d', rand, { spread: 0.3 });
  // feet: left planted, right kicked up behind
  heel(x, 196, 976, 0, '#c98f5f', rand, 1.25); heel(x, 330, 976, 70, '#cf9563', rand, 1.1);
  // black inner robe hem and the legs moving under it
  facet(x, [[200, 640], [312, 640], [356, 856], [150, 856]], '#1b1a1d', rand, { spread: 0.35 });
  for (let i = 0; i < 5; i++) facet(x, [[158 + i * 40, 856], [176 + i * 40, 700], [196 + i * 40, 856]], '#232227', rand, { spread: 0.4 });
  // crimson outer robe, one wide back, flaring as it runs
  const B = [[212, 292], [160, 318], [112, 420], [96, 540], [120, 636], [168, 712], [256, 730], [344, 712], [392, 636], [416, 540], [400, 420], [352, 318], [300, 292]];
  facet(x, B, '#8e1f1c', rand, { spread: 0.35 });
  for (let i = 0; i < 5; i++) facet(x, [[196 + i * 26, 300], [186 + i * 30, 620], [206 + i * 30, 728], [226 + i * 26, 640]], i % 2 ? '#7a1a18' : '#9a2521', rand, { spread: 0.3 });
  goldBand(x, [[120, 636], [168, 712], [256, 730], [344, 712], [392, 636]], 18, rand);
  goldBand(x, [[104, 470], [96, 540], [120, 636]], 14, rand); goldBand(x, [[408, 470], [416, 540], [392, 636]], 14, rand);
  // sash ends hanging at the back, sleeves out mid-stride
  facet(x, [[236, 470], [280, 470], [286, 580], [262, 620], [240, 580]], '#9a2320', rand, { spread: 0.3 });
  facet(x, [[112, 420], [70, 470], [76, 530], [124, 500]], '#7e1b19', rand, { spread: 0.3 });
  facet(x, [[400, 420], [446, 470], [440, 530], [390, 500]], '#7e1b19', rand, { spread: 0.3 });
  facet(x, [[80, 372], [124, 364], [130, 416], [84, 424]], '#c48a58', rand, { spread: 0.3 });
  facet(x, [[436, 526], [470, 540], [458, 584], [428, 566]], '#c48a58', rand, { spread: 0.3 });
  facet(x, [[450, 540], [500, 610], [486, 640], [432, 570]], '#3f8f33', rand, { spread: 0.3 }); // the parrot, tucked and flapping, green tail down
  // neck, long black hair down the back, turban from behind
  facet(x, [[234, 246], [278, 246], [282, 296], [230, 296]], '#a86f45', rand, { spread: 0.25 });
  facet(x, [[208, 150], [304, 150], [316, 240], [300, 330], [276, 350], [236, 350], [212, 330], [196, 240]], '#141113', rand, { spread: 0.45 });
  facet(x, [[176, 150], [186, 80], [222, 44], [290, 44], [326, 80], [336, 150], [300, 186], [212, 186]], '#1a191c', rand, { spread: 0.5 });
  for (let i = 0; i < 5; i++) { x.strokeStyle = '#2c2a30'; x.lineWidth = 2; x.beginPath(); x.moveTo(184 + i * 12, 160 - i * 20); x.quadraticCurveTo(256, 60 + i * 18, 330 - i * 12, 160 - i * 20); x.stroke(); }
  facet(x, [[246, 172], [270, 172], [264, 212], [240, 206]], '#221f24', rand); // the wrap tucked in at the back
}
/** The second one from behind: back of the white wrapped turban, dark hair at the nape, white shirt back, white wrap, running; the bottom fades just like the front. */
function drawSecondBack(x, rand) {
  for (const cx of [214, 302]) { facet(x, [[cx - 34, 950], [cx + 34, 950], [cx + 38, 990], [cx - 38, 990]], '#b98058', rand, { spread: 0.25 }); x.fillStyle = '#5a3a1e'; x.fillRect(cx - 38, 980, 76, 10); }
  facet(x, [[150, 560], [362, 560], [376, 1000], [136, 1000]], '#e9e9ec', rand, { spread: 0.18 });
  for (let i = 0; i < 6; i++) facet(x, [[146 + i * 38, 1000], [170 + i * 36, 640 + (i % 2) * 40], [190 + i * 38, 1000]], '#dcdce2', rand, { spread: 0.25 });
  facet(x, [[150, 540], [362, 540], [366, 590], [146, 590]], '#f2f2f4', rand, { spread: 0.2 });
  // shirt back: a centre seam, sleeves swinging
  facet(x, [[180, 300], [332, 300], [366, 340], [356, 548], [156, 548], [146, 340]], '#f4f4f6', rand, { spread: 0.2 });
  x.strokeStyle = '#d6d6dc'; x.lineWidth = 3; x.beginPath(); x.moveTo(256, 312); x.lineTo(256, 546); x.stroke();
  facet(x, [[218, 300], [294, 300], [256, 336]], '#eaeaee', rand, { spread: 0.2 }); // yoke
  facet(x, [[146, 340], [180, 310], [176, 520], [142, 620], [112, 608], [124, 470]], '#ececf0', rand, { spread: 0.24 });
  facet(x, [[366, 340], [334, 310], [338, 520], [372, 600], [400, 588], [388, 470]], '#e6e6ea', rand, { spread: 0.24 });
  facet(x, [[112, 608], [142, 620], [138, 674], [118, 684], [106, 652]], '#b47b50', rand, { spread: 0.3 });
  facet(x, [[372, 600], [400, 588], [408, 634], [396, 664], [376, 654]], '#b47b50', rand, { spread: 0.3 });
  // neck, dark hair at the nape, turban from behind
  facet(x, [[236, 250], [276, 250], [278, 300], [234, 300]], '#a86f45', rand, { spread: 0.25 });
  facet(x, [[212, 170], [300, 170], [304, 222], [290, 252], [222, 252], [208, 222]], '#2a2830', rand, { spread: 0.4 });
  facet(x, [[196, 162], [200, 104], [236, 70], [292, 68], [322, 104], [320, 160], [300, 190], [256, 198], [212, 190]], '#f0f0f2', rand, { spread: 0.28 });
  for (let i = 0; i < 4; i++) { x.strokeStyle = '#cfcfd6'; x.lineWidth = 2; x.beginPath(); x.moveTo(200, 150 - i * 20); x.lineTo(320, 112 - i * 12); x.stroke(); }
  x.globalCompositeOperation = 'destination-out';
  const gr = x.createLinearGradient(0, 910, 0, 1000); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = gr; x.fillRect(0, 910, W, 114);
  x.globalCompositeOperation = 'source-over';
}
/** The drawn stand-in, for when the painted art is not on this server. */
export function drawTamperer(who, canvas = document.createElement('canvas')) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d'); x.clearRect(0, 0, W, H);
  const rand = seeded(who === 2 ? 0x5eed2 : 0x5eed1);
  if (who === 2) drawSecond(x, rand); else drawFirst(x, rand);
  return canvas;
}

/** The drawn back, for when they bolt. */
export function drawTampererBack(who, canvas = document.createElement('canvas')) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d'); x.clearRect(0, 0, W, H);
  const rand = seeded(who === 2 ? 0xbac2 : 0xbac1);
  if (who === 2) drawSecondBack(x, rand); else drawFirstBack(x, rand);
  return canvas;
}

/** A loaded painting, its bottom softened if the artwork stops short of the feet (a cropped hem should not end in a hard line). */
function prepare(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas');
  c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const row = x.getImageData(0, h - 2, w, 1).data; let solid = 0; for (let i = 3; i < row.length; i += 4) solid += row[i] > 200 ? 1 : 0;
  if (solid > w * 0.12) {
    x.globalCompositeOperation = 'destination-out';
    const gr = x.createLinearGradient(0, h * 0.9, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = gr; x.fillRect(0, h * 0.9, w, h * 0.1);
  }
  return c;
}

export function buildTamperer(who = 1) {
  const height = TAMPERER_HEIGHT[who] || 2.2;
  const group = new THREE.Group();
  const tex = new THREE.CanvasTexture(drawTamperer(who)); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, fog: false, color: new THREE.Color(0xe8d6bf) });
  const plane = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(plane, mat); mesh.renderOrder = 6; group.add(mesh);
  let frontW = height * W / H;
  const fit = (aspect) => { frontW = height * aspect; mesh.scale.set(frontW, height, 1); mesh.position.y = height / 2; };
  fit(W / H);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0x020100, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015; shadow.scale.set(1.2, 0.6, 1); group.add(shadow);
  const fill = new THREE.PointLight(0xffb070, 0.5, 3); fill.position.set(0.2, height * 0.7, 0.5); group.add(fill);
  const bt = new THREE.CanvasTexture(drawTampererBack(who)); bt.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: bt, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, fog: false, color: new THREE.Color(0xe8d6bf) }));
  back.renderOrder = 6; back.scale.set(height * W / H, height, 1); back.position.y = height / 2; back.visible = false; group.add(back);
  const out = {
    group, mesh, mat, who, painted: false, back: false, turn: 0,
    /** The pivot as they whip round to flee: u 0 (facing you) to 1 (their back). Halfway they are edge-on and swap sides. */
    setTurn(u, lean = 0) {
      const t = Math.max(0, Math.min(1, u)), side = Math.cos(t * Math.PI), away = t >= 0.5, k = Math.max(0.06, Math.abs(side));
      this.back = away; this.turn = t;
      mesh.visible = !away; back.visible = away;
      mesh.scale.x = frontW * k;
      back.scale.x = height * W / H * k;
      mesh.rotation.z = lean; back.rotation.z = lean;
    },
    dispose() { mat.map?.dispose?.(); mat.dispose(); back.material.map?.dispose?.(); back.material.dispose(); plane.dispose(); shadow.geometry.dispose(); shadow.material.dispose(); },
  };
  new THREE.ImageLoader().load('/api/mine-visitor-' + who + '.png', (img) => {
    const t = new THREE.CanvasTexture(prepare(img)); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    const old = mat.map; mat.map = t; mat.needsUpdate = true; old?.dispose?.();
    fit((img.naturalWidth || img.width) / (img.naturalHeight || img.height)); if (out.turn) out.setTurn(out.turn); out.painted = true;
  }, undefined, () => { /* 404: keep the drawing */ });
  group.visible = false;
  return out;
}
