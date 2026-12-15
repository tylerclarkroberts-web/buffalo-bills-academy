// Downloads CC0 1.0 Freesound recordings (verifying license on each page), masters
// isolated El Halo SFX + seamless stereo ambience loops via Blender + NumPy, and writes:
//   client/public/elhalo/foley/*.mp3
// Usage: node scripts/elhalo-cc0-sfx.mjs [--cache <dir>] [--force]
import { access, mkdir, readFile, rename, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const ELHALO_CC0_SOURCES = [
  ['RealSquink', 826443, 'Stream - Flowing, bubbling'],
  ['guanescape', 639299, 'Cascada / Waterfall C.C. Cacique'],
  ['keweldog', 181801, 'breeze'],
  ['florianreichelt', 459981, 'Strong Wind'],
  ['cyberthilop', 561325, 'Crickets at night (2)'],
  ['kyles', 637416, 'crickets and cycadas day evening or night close'],
  ['Rudmer_Rotteveel', 336011, 'Sharp Explosion 4 (of 5)'],
  ['unfa', 584171, 'Explosion 03'],
  ['craigsmith', 483287, 'R29-03-Long Rumble for Earthquake or Explosion'],
  ['TheLittleCrow', 774245, 'Rocket Launch Boost and Burning (Version A)'],
  ['qubodup', 854476, 'M142 HIMARS Rocket Launch 8'],
  ['cwmcnutt', 520146, 'Wooden-Barrel_One-Hit_5'],
  ['kevinkace', 66772, 'Barrel Break 4'],
  ['Kreastricon62', 241601, 'Smashing a Wooden Container'],
  ['Sadiquecat', 844507, 'Emptying bowl of water'],
  ['xenognosis', 137262, 'Water sizzle 1'],
  ['GameWithBepis', 561471, 'Generic Rifle Cock'],
  ['rammbostein', 267895, 'Mosin Nagant Bolt (fast)'],
  ['TotallyPhilip', 755495, 'Remington 870 12 gauge shotgun pump racking cha chock'],
  ['Siirxe', 728613, 'shotgun reload'],
  ['CoalescenceGames', 812532, 'Handgun clip change'],
  ['areniporgen', 711555, 'SIG Sauer P226 slide release'],
  ['qubodup', 842748, 'Glock 17 Trigger Pull'],
  ['SpliceSound', 218319, 'Winchester 1873, cock and dry fire'],
  ['Hano_van_Dalen', 767308, 'EQUIPTact_Leather Revolver Holster Equip_HvD_OwSFX'],
  ['A_Kuha', 676412, 'Pulling a lever'],
  ['NicJonesAudio', 347603, 'Shell Casing 7'],
  ['Danwardvs', 205126, '.30 Shell Bouncing'],
  ['Metrolynn', 620929, 'empty shotgun shells/casings hitting ground bouncing'],
  ['Nox_Sound', 554367, 'Foley_Impact_Smash_Tiles_Stereo'],
  ['231372', 708904, 'Tile shatter'],
  ['MVMTech', 569356, 'Church Bell'],
  ['patchytherat', 534263, 'bell 6'],
  ['3863', 235363, 'car horn 1'],
  ['Henaway', 127980, 'Big Block V8 Rev'],
  ['overmedium', 651534, 'v8 engine rev'],
  ['LPA134', 329516, 'Hood Impact'],
  ['kwahmah_02', 277058, 'Single Dog Bark'],
  ['wateenfotos', 749351, 'Barking Inez 2'],
  ['Breviceps', 468441, 'Honk! (Vintage Bicycle Horn)'],
  ['GiordanoFabricio', 574316, '82 - Galloping horse Caballo galopando'],
  ['InMotionAudio', 718503, 'WATRImpt_Impact12_InMotionAudio_FREESampleSunday'],
  ['vacuumfan7072', 505708, 'plunge2'],
  ['straget', 412308, 'Big waves hit land'],
  ['drdock', 583256, 'boiling or bubbling'],
  ['craigsmith', 437968, 'G12-35a-Eagle Cries'],
  ['framixo', 463381, 'FlapWings'],
  ['Cinetony', 558214, 'Tawny owl call'],
  ['Sacha.Julien', 753896, 'Adult and young wolves howling far away'],
  ['DaniloSFX', 672732, 'Dog Angry Snarling'],
  ['DeqstersLab', 734900, 'Monster Guttural Growl, Dry'],
  ['leonelmail', 504626, 'BODY FALL - V HVY - DIRT'],
  ['KrystianPawlowski', 584891, 'big log on dirt throwing'],
  ['martian', 19290, 'clothxtra foley flap'],
  ['steveuk87', 490769, 'Punch 2 - Heavy'],
  ['Vassilis02', 553948, 'acoustic guitar'],
  ['KhalDrogo12', 636486, 'Trumpet 4'],
  ['kr-sound', 545511, 'Steps - Dirt'],
  ['Nox_Sound', 530589, 'Footsteps_Boots_Gritty_Ground_(Gravel)'],
  ['ChristopherJngs', 861369, 'Splashing Footsteps Shallow Water'],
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
    while (idx < ELHALO_CC0_SOURCES.length) {
      const [user, id] = ELHALO_CC0_SOURCES[idx++];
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

if (import.meta.url === new URL(process.argv[1], 'file://').href || process.argv[1]?.endsWith('elhalo-cc0-sfx.mjs')) {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const cacheFlag = args.indexOf('--cache');
  const cacheDir = cacheFlag >= 0 ? path.resolve(args[cacheFlag + 1]) : path.join(os.tmpdir(), 'bba-elhalo-cc0');
  const rawDir = path.join(cacheDir, 'raw');
  const wavDir = path.join(cacheDir, 'wav');
  const masterDir = path.join(cacheDir, 'master-elhalo');
  const foleyDir = path.resolve('client/public/elhalo/foley');
  const blender = findBlender();

  await mkdir(wavDir, { recursive: true });
  await mkdir(masterDir, { recursive: true });
  await mkdir(foleyDir, { recursive: true });
  await downloadAll(rawDir, force);

  const decodePy = `
import bpy, os, sys
argv = sys.argv[sys.argv.index('--') + 1:]
raw_dir, wav_dir = argv
scene = bpy.context.scene
scene.render.fps = 100
scene.render.fps_base = 1.0
if not scene.sequence_editor:
    scene.sequence_editor_create()
seq = scene.sequence_editor
for fid in ${JSON.stringify(ELHALO_CC0_SOURCES.map(([, id]) => id))}:
    src = os.path.join(raw_dir, f"{fid}.mp3")
    dst = os.path.join(wav_dir, f"{fid}.wav")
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
  const decOut = await runBlenderScript(blender, decodePy, [rawDir, wavDir]);
  if (decOut.trim()) console.log(decOut.trim());

  const masterPy = path.resolve('scripts/elhalo-cc0-master.py');
  const { stdout: masterOut } = await execFileAsync('python', [masterPy, wavDir, masterDir], {
    maxBuffer: 8 * 1024 * 1024,
  });
  console.log(masterOut.trim());

  const encodePy = `
import bpy, json, os, sys
argv = sys.argv[sys.argv.index('--') + 1:]
master_dir, foley_dir = argv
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
    dst = os.path.join(foley_dir, f"{name}.mp3")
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
  const encOut = await runBlenderScript(blender, encodePy, [masterDir, foleyDir]);
  console.log(encOut.trim());
  const manifest = JSON.parse(await readFile(path.join(masterDir, 'manifest.json'), 'utf8'));
  for (const [name] of manifest) {
    const p = path.join(foleyDir, `${name}.mp3`);
    const info = await stat(p);
    if (info.size < 1500) throw new Error(`Suspiciously small output ${p}: ${info.size} bytes`);
  }
  console.log(`Done: ${manifest.length} El Halo CC0 assets mastered and encoded.`);
}
