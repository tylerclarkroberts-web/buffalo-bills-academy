// Generates optional El Halo Foley SFX and TTS voice clips with ElevenLabs.
// Existing files under client/public/elhalo/foley/ are kept unless --force is passed.
//   npm run elhalo:sfx
// Reads ELEVENLABS_API_KEY from the shell, ./.env.local, or the main worktree's .env.local.
import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { ELHALO_FOLEY, ELHALO_VOICES, FOLEY_CLIPS } from '../client/src/mines/elhalo/foleyBank.js';

const OUT_DIR = new URL('../client/public/elhalo/foley/', import.meta.url);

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
// Even a named --force run must leave the recorded bank and its credits in sync.
const clipNames = (requested.length ? requested : FOLEY_CLIPS).filter((name) => !ELHALO_FOLEY[name]?.source);
if (!clipNames.length) {
  console.log('Skipping supplied recordings. Use node scripts/elhalo-cc0-sfx.mjs to rebuild the CC0 recordings.');
  process.exit(0);
}

for (const name of clipNames) {
  if (!Object.hasOwn(ELHALO_FOLEY, name) && !Object.hasOwn(ELHALO_VOICES, name)) {
    console.error(`Unknown clip "${name}". Valid clips: ${FOLEY_CLIPS.join(', ')}`);
    process.exit(1);
  }
}

const apiKey = await resolveApiKey();
if (!apiKey) {
  console.error('No ELEVENLABS_API_KEY found. Add ELEVENLABS_API_KEY=... to .env.local and run `npm run elhalo:sfx`.');
  process.exit(1);
}

const client = new ElevenLabsClient({ apiKey });

async function convertFoley(clip) {
  return await client.textToSoundEffects.convert({
    text: clip.prompt,
    durationSeconds: clip.durationSeconds,
    promptInfluence: clip.promptInfluence ?? 0.45,
    outputFormat: 'mp3_44100_64',
  });
}

async function convertVoice(spec) {
  const payload = {
    text: spec.text,
    modelId: spec.modelId || 'eleven_multilingual_v2',
    outputFormat: 'mp3_44100_64',
    voiceSettings: {
      stability: spec.stability ?? 0.35,
      similarityBoost: spec.similarityBoost ?? 0.8,
      style: spec.style ?? 0.7,
      useSpeakerBoost: true,
    },
  };
  try {
    return await client.textToSpeech.convert(spec.voiceId, payload);
  } catch (err) {
    if (
      spec.fallbackVoiceId &&
      (err?.statusCode === 400 || err?.statusCode === 402 || err?.statusCode === 403 || err?.statusCode === 404)
    ) {
      return await client.textToSpeech.convert(spec.fallbackVoiceId, payload);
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

  const audio = Object.hasOwn(ELHALO_VOICES, name)
    ? await convertVoice(ELHALO_VOICES[name])
    : await convertFoley(ELHALO_FOLEY[name]);
  await writeFile(fileUrl, Readable.fromWeb(audio));
  const info = await stat(fileUrl);
  console.log(`${name}.mp3 (${Math.round(info.size / 1024)} KB)`);
}
