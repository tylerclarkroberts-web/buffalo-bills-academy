# Thorax Throwdown: private fighter art

Some guest fighters (`server/throwdown/fighters.js`, `look.sprite`) are drawn as people, not bugs. Joe Herkimer is the first.
Pictures of a real person do **not** go in this repo, in PR diffs, in PR screenshots or in commits.

- The game loads each pose from `client/public/<sprite.base>/` (for Joe: `client/public/throwdown/joe/` = `/throwdown/joe/`): `idle.png`,
  `punch.png`, `jump.png`, `hurt.png` and `portrait.png`. That folder is in `.gitignore`.
- **Without the files** (this repo, CI, a dev machine) every pose is a plain dark silhouette and the portrait is a silhouette bust. The game plays the same.
- **With them**, `client/src/throwdown/guestArt.js` loads them as soon as a match or the select screen needs him; a missing or broken file anywhere in the set falls back to the silhouette.
- The processed PNGs are made from the painted poses (JPGs on a green screen) with `python3 scripts/make-joe-sprites.py IN_DIR OUT_DIR`: soft green-screen key, despill, ink outline, trimmed to one common scale, aligned to a foot baseline (335 px = 1 world unit).
- **Deploy overlay:** like the Guntrad, STEEZE and billboard art, the deploy script copies the five PNGs from the private checkout into the build tree before `vite build`
  (`client/public/throwdown/joe/{idle,punch,jump,hurt,portrait}.png`; list them in the private excluded-files list) and stops if any is missing.
