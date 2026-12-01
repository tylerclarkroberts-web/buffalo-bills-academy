# Calhoun's preflop charts

Static tables read once at startup by `server/engine/preflop-charts.js`. Pure data: no network calls and no AI at runtime.

- `pushfold.json`: Nash push/fold charts (chip EV, no antes, blinds 0.5/1, stacks 1–20 BB in half-BB steps, 1–8 players left behind the shover). We computed these ourselves with `node scripts/solve-pushfold.mjs`, which takes about 40 s on 8 cores. They were checked against the heads-up chart HoldemResources.net publishes (https://www.holdemresources.net/hr/sngs/hune.html). The file also has `vsRandom`: each class's all-in equity against one random hand, which sets the "top N%" order.
- `leakproof-6max-100bb-norake-1.0.0.json`: Preflop ranges: Leakproof 6max-100bb-norake 1.0.0 (https://github.com/a-hanamoto/leakproof-preflop-ranges), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changed: whitespace removed only; the data is otherwise identical to `data/6max-100bb-norake/1.0.0/nodes.json`.
- Full-ring early seats (UTG, UTG+1, UTG+2) are three range strings in `preflop-charts.js`. They come from AceSolver's free 9-max 100bb cash opening charts (https://acesolver.com/preflop-charts), read 2026-11-30.
