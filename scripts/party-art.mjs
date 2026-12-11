// Turns generated art into the webp the page ships.
//
//   node scripts/party-art.mjs [--out <dir>] [--max <px>] [--lo <px>] [--quality <n>] [--as <name>] <file...>
//
// The image model hands back big JPEGs (the party board is 4 MB at 3072x5472). Each file is resized so its long side
// is at most --max and written as <name>.webp into --out, which defaults to client/public/party-art/anime. The
// sources are left alone, so the same file can be run again at another size or quality. --as names the output when a
// source is not already called what it ships as, and takes one file at a time. --lo also writes <name>-lo.webp, the
// small copy the board and the mini-game intro card paint before the full one arrives.
//
// Long-side caps that match the art each file replaces:
//   board 5120 (lo 1024) · cast portrait 1365 · event card 1024 · mini-game background 2048 (lo 384)
//
//   node scripts/party-art.mjs --max 5120 --lo 1024 --as board .art-staging/party-board-anime-4k.jpg
//   node scripts/party-art.mjs --max 2048 --lo 384 --as bg-quickdraw .art-staging/party-bg-quickdraw-anime.jpg

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  if (i < 0) return fallback;
  const v = args[i + 1];
  if (v == null) { console.error('--' + name + ' needs a value'); process.exit(1); }
  args.splice(i, 2);
  return v;
};

const outDir = path.resolve(ROOT, opt('out', 'client/public/party-art/anime'));
const max = Number(opt('max', 2880));
const lo = opt('lo', null);
const quality = Number(opt('quality', 82));
const as = opt('as', null);
const files = args;

if (!files.length) {
  console.error('usage: node scripts/party-art.mjs [--out dir] [--max px] [--lo px] [--quality n] [--as name] <file...>');
  process.exit(1);
}
if (as && files.length > 1) { console.error('--as takes one file at a time'); process.exit(1); }
const px = (v) => Number.isFinite(v) && v >= 1;
if (!px(max) || !px(quality) || quality > 100 || (lo != null && !px(Number(lo)))) {
  console.error('--max, --lo and --quality have to be numbers (quality 1-100)');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
const write = async (src, out, cap) => {
  await sharp(src).resize({ width: cap, height: cap, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toFile(out);
  const m = await sharp(out).metadata();
  return `${path.relative(ROOT, out)} ${m.width}x${m.height} ${(fs.statSync(out).size / 1024).toFixed(0)} kB`;
};

for (const file of files) {
  const src = path.resolve(file);
  if (!fs.existsSync(src)) { console.error('no such file: ' + src); process.exitCode = 1; continue; }
  const name = (as || path.basename(src).replace(/\.[^.]+$/, '')) + '.webp';
  const before = await sharp(src).metadata();
  console.log(`${path.basename(src)} ${before.width}x${before.height} -> ${await write(src, path.join(outDir, name), max)}`);
  if (lo != null) console.log('   ' + (await write(src, path.join(outDir, name.replace(/\.webp$/, '-lo.webp')), Number(lo))));
}
