// Generates optional Lost Valley Foley sound effects with ElevenLabs.
// Existing files under client/public/valley/sfx/ are kept unless --force is passed.
//   npm run valley:sfx
// Reads ELEVENLABS_API_KEY from the shell, ./.env.local, or the main worktree's .env.local.
import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { VALLEY_SFX } from '../client/src/valley/sfxBank.js';

const OUT_DIR = new URL('../client/public/valley/sfx/', import.meta.url);

function parseEnvValue(text, names) {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!names.includes(key)) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value) return value;
  }
  return '';
}

async function readKeyFromFile(filePath) {
  try {
    const text = await readFile(filePath, 'utf8');
    return parseEnvValue(text, ['ELEVENLABS_API_KEY']);
  } catch {
    return '';
  }
}

function mainWorktreePath() {
  try {
    const out = execFileSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' });
    const first = out.split(/\r?\n/).find((line) => line.startsWith('worktree '));
    return first ? first.slice('worktree '.length).trim() : '';
  } catch {
    return '';
  }
}

async function resolveApiKey() {
  const fromEnv = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (fromEnv) return fromEnv;

  const localEnv = path.resolve('.env.local');
  const fromLocal = await readKeyFromFile(localEnv);
  if (fromLocal) return fromLocal;

  const mainRoot = mainWorktreePath();
  if (mainRoot) {
    const mainEnv = path.join(mainRoot, '.env.local');
    if (path.resolve(mainEnv) !== localEnv) {
      const fromMain = await readKeyFromFile(mainEnv);
      if (fromMain) return fromMain;
    }
  }
  return '';
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const requested = args.filter((arg) => arg !== '--force');
const clipNames = requested.length
  ? requested
  : Object.keys(VALLEY_SFX).filter((name) => VALLEY_SFX[name].source !== 'cc0');

for (const name of clipNames) {
  if (!Object.hasOwn(VALLEY_SFX, name)) {
    console.error(`Unknown SFX clip "${name}". Valid clips: ${Object.keys(VALLEY_SFX).join(', ')}`);
    process.exit(1);
  }
  if (VALLEY_SFX[name].source === 'cc0' && !force) {
    console.error(`"${name}" is mastered from CC0 recordings (scripts/valley-cc0-sfx.mjs). Pass --force to overwrite with ElevenLabs.`);
    process.exit(1);
  }
}

const apiKey = await resolveApiKey();
if (!apiKey) {
  console.error('No ELEVENLABS_API_KEY found. Add ELEVENLABS_API_KEY=... to .env.local and run `npm run valley:sfx`.');
  process.exit(1);
}

const client = new ElevenLabsClient({ apiKey });
let preferredFormat = 'mp3_44100_96';

async function convertClip(clip) {
  const request = {
    text: clip.prompt,
    durationSeconds: clip.durationSeconds,
    promptInfluence: clip.promptInfluence ?? 0.45,
    outputFormat: preferredFormat,
  };
  try {
    return await client.textToSoundEffects.convert(request);
  } catch (err) {
    if (preferredFormat === 'mp3_44100_96' && (err?.statusCode === 400 || err?.statusCode === 402 || err?.statusCode === 403)) {
      preferredFormat = 'mp3_44100_64';
      return await client.textToSoundEffects.convert({ ...request, outputFormat: preferredFormat });
    }
    throw err;
  }
}

await mkdir(OUT_DIR, { recursive: true });

for (const name of clipNames) {
  const fileUrl = new URL(`${name}.mp3`, OUT_DIR);
  if (!force && (await access(fileUrl).then(() => true, () => false))) {
    console.log(`${name}.mp3 (exists, skipped; pass --force to regenerate)`);
    continue;
  }

  const audio = await convertClip(VALLEY_SFX[name]);
  await writeFile(fileUrl, Readable.fromWeb(audio));
  const info = await stat(fileUrl);
  console.log(`${name}.mp3 (${Math.round(info.size / 1024)} KB)`);
}
