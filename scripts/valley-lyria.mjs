// Generates optional Lost Valley music cues with Google Lyria 3.5 via the Gemini Interactions API.
// Existing files under client/public/valley/lyria/ are kept unless --force is passed.
//   npm run valley:lyria
// Reads GEMINI_API_KEY (or GOOGLE_API_KEY) from the shell, ./.env.local, or the main worktree's .env.local.
import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LYRIA_TRACKS } from '../client/src/valley/lyriaBank.js';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const OUT_DIR = new URL('../client/public/valley/lyria/', import.meta.url);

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
    return parseEnvValue(text, ['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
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
  const fromEnv = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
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

function extractAudioBase64(json) {
  if (typeof json?.output_audio?.data === 'string' && json.output_audio.data) {
    return json.output_audio.data;
  }
  let found = '';
  for (const step of json?.steps || []) {
    if (step?.type !== 'model_output') continue;
    for (const part of step?.content || []) {
      if (part?.type !== 'audio') continue;
      const data = part.data || part.audio?.data;
      if (typeof data === 'string' && data) found = data;
    }
  }
  return found;
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const requested = args.filter((arg) => arg !== '--force');
const trackNames = requested.length ? requested : Object.keys(LYRIA_TRACKS);

for (const name of trackNames) {
  if (!Object.hasOwn(LYRIA_TRACKS, name)) {
    console.error(`Unknown Lyria track "${name}". Valid tracks: ${Object.keys(LYRIA_TRACKS).join(', ')}`);
    process.exit(1);
  }
}

const apiKey = await resolveApiKey();
if (!apiKey) {
  console.error('No GEMINI_API_KEY found. Add GEMINI_API_KEY=... to .env.local and run `npm run valley:lyria`.');
  process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });

for (const name of trackNames) {
  const fileUrl = new URL(`${name}.mp3`, OUT_DIR);
  if (!force && (await access(fileUrl).then(() => true, () => false))) {
    console.log(`${name}.mp3 (exists, skipped; pass --force to regenerate)`);
    continue;
  }

  const track = LYRIA_TRACKS[name];
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Api-Revision': API_REVISION,
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      model: track.model,
      input: track.prompt,
      store: false,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error(`Failed generating ${name} (${response.status}): ${detail.slice(0, 300)}`);
    process.exit(1);
  }

  const json = await response.json();
  const base64 = extractAudioBase64(json);
  if (!base64) {
    console.error(`No audio block returned for ${name}.`);
    process.exit(1);
  }

  const bytes = Buffer.from(base64, 'base64');
  await writeFile(fileUrl, bytes);
  console.log(`${name}.mp3 (${Math.round(bytes.length / 1024)} KB)`);
}
