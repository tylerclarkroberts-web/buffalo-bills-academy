// Downloads CC0 1.0 Freesound recordings (verifying license on each page), masters
// isolated SFX + stereo biome beds via Blender + NumPy, and writes:
//   client/public/valley/sfx/*.mp3
//   client/src/valley/assets/shaft-field.mp3
// Usage: node scripts/valley-cc0-sfx.mjs [--cache <dir>] [--force]
import { access, mkdir, readFile, rename, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const CC0_SOURCES = [
  ['Sahand.Zangeneh', 736279, 'Rain_Water_Drop / Footsteps On Leaves'],
  ['Nox_Sound', 530589, 'Footsteps_Boots_Gritty_Ground_(Gravel)'],
  ['GaryBran', 75266, 'HeavyFootStompsInForest4'],
  ['Nox_Sound', 548384, 'Footsteps_Mountain_Boots_Mud_Mono'],
  ['leonelmail', 504626, 'BODY FALL - V HVY - DIRT'],
  ['KrystianPawlowski', 584891, 'big log on dirt throwing'],
  ['craigsmith', 483287, 'R29-03-Long Rumble for Earthquake or Explosion'],
  ['foad', 243614, 'Thunderstorm lightning strike'],
  ['craigsmith', 486275, 'R30-30-Classic Thunder Clap'],
  ['craigsmith', 438744, 'G46-07-Loud Muffled Thunder Crack'],
  ['craigsmith', 438748, 'G46-11-Rolling Thunder'],
  ['craigsmith', 675994, 'S23-18 Thunderclap; strong; distant'],
  ['craigsmith', 675740, 'S35-11 Volcano explosion with debris; lava. rumble'],
  ['craigsmith', 438689, 'G43-10-Volcanic Eruption'],
  ['uagadugu', 222521, 'Cracking Earthquake'],
  ['xenognosis', 137262, 'Water sizzle 1'],
  ['kr-sound', 545511, 'Steps - Dirt'],
  ['ChristopherJngs', 861369, 'Splashing Footsteps Shallow Water'],
  ['InMotionAudio', 718503, 'WATRImpt_Impact12_InMotionAudio_FREESampleSunday'],
  ['vacuumfan7072', 505708, 'plunge2'],
  ['straget', 412308, 'Big waves hit land'],
  ['qubodup', 792924, 'Bottle Drip'],
  ['qubodup', 792927, 'Fine Water Drop'],
  ['felix.blume', 157912, 'Train passing by in a rail station in Brussels'],
  ['Heigh-hoo', 25824, 'tram_hiroshima'],
  ['hannahbelle144', 625616, 'Metal creaks'],
  ['Breviceps', 456816, 'Creaky Steel and Wood Doors'],
  ['celadon_noise', 399460, 'cemeterygate8'],
  ['A_Kuha', 676412, 'Pulling a lever'],
  ['knufds', 345955, 'Typewriter bell & carriage reset'],
  ['Bidone', 71778, 'Steam Whistle'],
  ['martian', 19290, 'clothxtra foley flap'],
  ['framixo', 463381, 'FlapWings'],
  ['el_boss', 740195, 'Goose Hiss'],
  ['ChunaawChika09', 581157, 'Goose Hiss Short'],
  ['DeqstersLab', 734900, 'Monster Guttural Growl, Dry'],
  ['D.jones', 527844, 'alligator bellows'],
  ['JoMungus', 718593, 'Crispy bite'],
  ['saha213131', 691476, 'goat2'],
  ['apintofmild', 847217, 'Antique Pocket Watch Ticking and Winding'],
  ['nicotep', 619311, 'Ambiente_Lacandon'],
  ['chiara_____', 853114, 'Forest ambience'],
  ['Nimlos', 422048, 'forest_cicada_loop'],
  ['mycompasstv', 462889, 'Frogs croaking & crickets at night in jungle swamp'],
  ['greysound', 32655, 'FrogsAndCrickets'],
  ['timgormly', 148318, 'Lake At Night'],
  ['nyoz', 615747, 'Tropical Rain - light in a forest with drop hitting the leaves'],
  ['yaya-dc', 667775, 'Pluie calme sur feuilles, Nuit, Foret'],
  ['RealSquink', 826443, 'Stream - Flowing, bubbling'],
  ['derjuli', 824106, 'NorthSeaWaves'],
  ['keweldog', 181801, 'breeze'],
  ['florianreichelt', 459981, 'Strong Wind'],
  ['TheKingOfGeeks360', 874260, 'Red-billed Hornbills; Duet Calling'],
  ['guynoland', 549881, 'Parrots'],
  ['betterchinese', 354132, 'Frog croaking sound effect'],
  ['katzlbt', 361117, 'frog_quak'],
  ['j1987', 106114, 'bushmovement'],
  ['vibe_crc', 59315, 'looking_in_bushes'],
];

function findBlender() {
  if (process.env.BLENDER_PATH && existsSync(process.env.BLENDER_PATH)) return process.env.BLENDER_PATH;
  const candidates = [
    'C:/Projects/buffalo-bills-academy/.scratch/blender-4.5.9-windows-x64/blender.exe',
    'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe',
    'blender',
  ];
  return candidates.find((p) => p === 'blender' || existsSync(p)) || 'blender';
}

async function downloadAll(rawDir, force) {
  await mkdir(rawDir, { recursive: true });
  let idx = 0;
  async function worker() {
    while (idx < CC0_SOURCES.length) {
      const [user, id] = CC0_SOURCES[idx++];
      const out = path.join(rawDir, `${id}.mp3`);
      if (!force && (await access(out).then(() => true, () => false))) continue;
      const pageUrl = `https://freesound.org/people/${user}/sounds/${id}/`;
      const res = await fetch(pageUrl, { signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${pageUrl}`);
      const html = await res.text();
      if (!/creativecommons\.org\/publicdomain\/zero\/1\.0/i.test(html)) {
        throw new Error(`Refusing non-CC0 sound: ${pageUrl}`);
      }
      const mp3Url = html.match(/https:\/\/cdn\.freesound\.org\/previews\/[^"']+-hq\.mp3/)?.[0];
      if (!mp3Url) throw new Error(`Missing preview URL on ${pageUrl}`);
      const part = `${out}.part`;
      await execFileAsync('curl.exe', ['--http1.1', '-fsSL', '--retry', '3', '--max-time', '120', '-o', part, mp3Url]);
      await rename(part, out);
      console.log(`Downloaded CC0 ${user}/${id}`);
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
}

async function runBlenderScript(blender, pyExpr, args = []) {
  const { stdout, stderr } = await execFileAsync(
    blender,
    ['--background', '--factory-startup', '--python-expr', pyExpr, '--', ...args],
    { maxBuffer: 16 * 1024 * 1024 }
  );
  if (stderr && /Error:|Traceback/i.test(stderr)) console.error(stderr);
  return stdout;
}

if (import.meta.url === new URL(process.argv[1], 'file://').href || process.argv[1]?.endsWith('valley-cc0-sfx.mjs')) {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const cacheFlag = args.indexOf('--cache');
  const cacheDir = cacheFlag >= 0 ? path.resolve(args[cacheFlag + 1]) : path.join(os.tmpdir(), 'bba-valley-cc0');
  const rawDir = path.join(cacheDir, 'raw');
  const wavDir = path.join(cacheDir, 'wav');
  const masterDir = path.join(cacheDir, 'master');
  const origFieldWav = path.join(cacheDir, 'shaft-field-orig.wav');
  const fieldMp3 = path.resolve('client/src/valley/assets/shaft-field.mp3');
  const sfxDir = path.resolve('client/public/valley/sfx');
  const blender = findBlender();

  await mkdir(wavDir, { recursive: true });
  await mkdir(sfxDir, { recursive: true });
  await downloadAll(rawDir, force);

  // Step 1: Decode raw MP3s + original shaft-field.mp3 in a single Blender pass.
  const decodePy = `
import bpy, os, sys
argv = sys.argv[sys.argv.index('--') + 1:]
raw_dir, wav_dir, field_mp3, orig_field_wav = argv
scene = bpy.context.scene
scene.render.fps = 100
scene.render.fps_base = 1.0
if not scene.sequence_editor:
    scene.sequence_editor_create()
seq = scene.sequence_editor
jobs = [(os.path.join(raw_dir, f"{fid}.mp3"), os.path.join(wav_dir, f"{fid}.wav")) for fid in ${JSON.stringify(CC0_SOURCES.map(([, id]) => id))}]
jobs.append((field_mp3, orig_field_wav))
for src, dst in jobs:
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        continue
    for s in list(seq.sequences_all):
        seq.sequences.remove(s)
    strip = seq.sequences.new_sound("s", src, 1, 1)
    scene.frame_start = 1
    scene.frame_end = max(2, strip.frame_final_duration)
    bpy.ops.sound.mixdown(filepath=dst, check_existing=False, container='WAV', codec='PCM', channels='STEREO', format='S16', mixrate=44100)
    print("Decoded", os.path.basename(dst))
`;
  await runBlenderScript(blender, decodePy, [rawDir, wavDir, fieldMp3, origFieldWav]);

  // Step 2: Master all WAV slices & rebuild shaft-field.wav with NumPy.
  const masterPy = path.resolve('scripts/valley-cc0-master.py');
  const { stdout: masterOut } = await execFileAsync('python', [masterPy, wavDir, masterDir, origFieldWav], {
    maxBuffer: 8 * 1024 * 1024,
  });
  console.log(masterOut.trim());

  // Step 3: Encode all mastered WAVs to 128 kbps MP3s in a single Blender pass.
  const encodePy = `
import bpy, json, os, sys
argv = sys.argv[sys.argv.index('--') + 1:]
master_dir, sfx_dir, field_mp3 = argv
with open(os.path.join(master_dir, 'manifest.json'), 'r', encoding='utf-8') as f:
    manifest = json.load(f)
scene = bpy.context.scene
scene.render.fps = 100
scene.render.fps_base = 1.0
if not scene.sequence_editor:
    scene.sequence_editor_create()
seq = scene.sequence_editor
for name, stereo, dur in manifest:
    src = os.path.join(master_dir, f"{name}.wav")
    dst = field_mp3 if name == 'shaft-field' else os.path.join(sfx_dir, f"{name}.mp3")
    for s in list(seq.sequences_all):
        seq.sequences.remove(s)
    strip = seq.sequences.new_sound("s", src, 1, 1)
    scene.frame_start = 1
    scene.frame_end = max(2, strip.frame_final_duration)
    bpy.ops.sound.mixdown(
        filepath=dst,
        check_existing=False,
        container='MP3',
        codec='MP3',
        channels='STEREO' if stereo else 'MONO',
        mixrate=44100,
        bitrate=128,
    )
    print(f"Encoded {name}.mp3 ({'stereo' if stereo else 'mono'}, {dur:.2f}s)")
`;
  const encOut = await runBlenderScript(blender, encodePy, [masterDir, sfxDir, fieldMp3]);
  console.log(encOut.trim());
  const manifest = JSON.parse(await readFile(path.join(masterDir, 'manifest.json'), 'utf8'));
  for (const [name] of manifest) {
    const p = name === 'shaft-field' ? fieldMp3 : path.join(sfxDir, `${name}.mp3`);
    const info = await stat(p);
    if (info.size < 1500) throw new Error(`Suspiciously small output ${p}: ${info.size} bytes`);
  }
  console.log(`Done: ${manifest.length} CC0 assets mastered and encoded.`);
}
