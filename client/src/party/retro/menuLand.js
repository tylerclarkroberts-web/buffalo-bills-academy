// A tiny panorama for Dead Bug Gulch. Compose relative to the edges so that
// even a portrait screen gets both mesas and a patch of blue for the title.
export function drawGulch(canvas) {
  const c = canvas.getContext('2d'), w = 480 * canvas.width / canvas.height;
  c.scale(canvas.height / 480, canvas.height / 480);
  const poly = (fill, ...points) => {
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  };
  const place = (draw, x, y, sx, sy = sx) => {
    c.save(); c.translate(x, y); c.scale(sx, sy); draw(); c.restore();
  };
  const sky = c.createLinearGradient(0, 0, 0, 198);
  sky.addColorStop(0, '#1467c6'); sky.addColorStop(.48, '#53c8fa'); sky.addColorStop(1, '#ffeeac');
  c.fillStyle = sky; c.fillRect(0, 0, w, 202);
  function cloud() {
    poly('#cdf3ff', 0, 0, 17, -8, 35, -9, 48, -25, 70, -25, 83, -15, 97, -13, 106, -5, 132, 0, 71, 4);
    poly('#fffce4', 0, 0, 17, -10, 33, -10, 46, -26, 70, -26, 84, -16, 98, -15, 107, -6, 96, -8, 76, -9, 68, -18, 53, -17, 40, -6, 26, -7);
  }
  place(cloud, -20, 63, 1.4);
  place(cloud, w + 20, 83, -1.63, 1.2);
  place(cloud, w * .64, 38, .66);
  for (let x = -42; x < w + 60; x += 82) {
    const h = 125 + 14 * Math.sin(x);
    poly('#bd8891', x - 96, 204, x, h, x + 24, h, x + 95, 204);
    poly('#da9993', x - 96, 204, x, h, x + 24, h, x - 32, 204);
  }
  function mesa() {
    poly('#d9603e', -80, 0, -39, -30, -28, -103, 13, -105, 23, -96, 31, -42, 70, 0);
    poly('#ae3a39', -80, 0, -39, -30, -28, -103, -14, -100, -21, -38, 0, -12, 24, 0);
    poly('#ff9a4e', 12, -104, 23, -96, 31, -42, 70, 0, 26, -12, 12, -52);
    poly('#f48146', -22, -36, -14, -100, -2, -103, 0, -70);
    poly('#ef7442', -80, 0, -32, -29, -21, -38, -44, 0);
    poly('#ffaf5b', -30, -105, 16, -106, 25, -98, 23, -93, 12, -99, -30, -98);
    poly('#f59043', -35, -65, 15, -71, 28, -64, 28, -61, 11, -66, -35, -60);
    poly('#843044', -39, -30, -35, -60, -25, -61, -31, -36);
    poly('#b33a33', 0, -34, 7, -78, 11, -35, 27, -15);
  }
  const span = Math.min(1, w / 600);
  for (const side of [-1, 1]) {
    const x = side === 1 ? w : 0;
    place(mesa, x - side * 106 * span, 207, -side * span * .74, .61);
    place(mesa, x - side * 54 * span, 209, side * span * .6, side > 0 ? 1.29 : 1);
    place(mesa, x, 210, side * span * 1.6, side > 0 ? 1.04 : 1.21);
  }
  const ground = c.createLinearGradient(0, 195, 0, 480);
  ground.addColorStop(0, '#ffdc7b'); ground.addColorStop(1, '#dc6637');
  c.fillStyle = ground; c.fillRect(0, 195, w, 285);
  poly('#ffbe55', 0, 180, w, 209, w, 217, 0, 226);
  poly('#ffdb74', w * .48, 207, w * .6, 207, w, 480, 0, 480, w * .36, 285);
  poly('#e9913b', 0, 263, w * .39, 239, 0, 316);
  poly('#ec983b', w, 221, w * .57, 255, w, 262);
  function cactus() {
    poly('#b56335', -8, 0, 13, -6, 55, 7, 15, 7);
    poly('#185844', -8, 0, -10, -32, -28, -33, -38, -42, -38, -65, -32, -69, -26, -65, -25, -50,
      -10, -48, -10, -84, -3, -92, 6, -91, 12, -84, 11, -60, 23, -62, 24, -79, 30, -84, 37, -79,
      36, -57, 28, -48, 10, -46, 8, 0);
    poly('#45b751', -7, 0, -10, -83, -3, -92, 7, -89, 3, -7);
    poly('#c0ec52', -10, -32, -10, -84, -3, -92, -4, -45);
    poly('#76c94b', -38, -42, -38, -65, -32, -69, -32, -45, -11, -39);
    poly('#5ec442', 11, -60, 23, -62, 24, -79, 30, -84, 30, -59);
  }
  function shrub() {
    poly('#ad552c', -30, 0, 18, -7, 44, 3);
    poly('#3f713b', -28, 0, -40, -22, -15, -11, -26, -40, -6, -19, 9, -39, 7, -12, 33, -21, 23, 0);
    poly('#87b534', -30, 0, -40, -22, -4, -1, -26, -40, 4, -11, 8, -36, 15, 0);
    poly('#dbdf48', -8, 0, -14, -19, 0, -6, 20, -17, 9, 0);
  }
  function fence() {
    for (const y of [0, 22]) {
      poly('#8e4735', 0, y, 219, y - 18, 220, y - 9, 0, y + 14);
      poly('#ffa347', 0, y, 219, y - 18, 219, y - 15, 0, y + 5);
    }
    for (let x = 12; x < 220; x += 62) {
      const y = x * -.09;
      poly('#67333a', x, y - 7, x + 7, y - 15, x + 20, y - 14, x + 21, y + 48, x + 3, y + 52);
      poly('#bf5e36', x + 8, y - 10, x + 20, y - 14, x + 21, y + 48, x + 8, y + 50);
      poly('#ffc264', x, y - 7, x + 7, y - 15, x + 20, y - 14, x + 8, y - 8);
    }
  }
  place(cactus, w - 33, 256, -.7, .7);
  place(cactus, 76, 244, .38);
  place(fence, -6, 267, 1);
  place(fence, w + 15, 254, -1, 1);
  for (let i = 0; i < 120; i++) {
    const x = w * ((i * .717) % 1), y = 235 + (i * 89) % 272;
    place(() => poly(i % 2 ? '#e79549' : '#ffc563', 0, 0, 4, -2, 16, 0, 10, 2), x, y, (y - 140) / 300);
  }
  place(shrub, w - 83, 340, 1.2);
  place(shrub, 18, 298, .7);
  place(cactus, 54, 439, 1.68);
  place(shrub, 55, 456, 1.5);
  place(cactus, w - 28, 490, -1.64, 1.64);
  place(shrub, w - 64, 494, 2.4);
}
