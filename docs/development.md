# Development and troubleshooting

## Install and run

Use Node.js 22.12+ from the repository root:

```sh
npm ci
npm run build
npm run server
```

Open http://localhost:3000. Stop with Ctrl+C. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

| Command | Behavior |
| --- | --- |
| `npm ci` | Installs the committed lockfile's dependencies. |
| `npm run build` | Builds `client/` into `dist/`. |
| `npm run server` | Serves the existing build on port 3000; it does not build. |
| `npm start` | Installs if Vite is missing, builds if the index is missing or `client/` is newer, then starts. Rebuild explicitly after dependency/configuration changes. |
| `npm run dev` | Watched API server on 3000 and Vite on 5173; see the login limitation below. |
| `npm test` | Runs `test/*.test.js` with Node's native test runner. |
| `node scripts/colonia-models.mjs` | Re-bakes Colonia's 3D models (`client/src/colonia/coloniaMeshesData.js`) and their credits file. Blender, found automatically or with `--blender <path>`, adds the occlusion pass; `--no-shade` bakes without it. |

There is no separate lint command.

### Development authentication on port 5173

Vite proxies `/api` but not `/auth/*`; login, registration, logout and password changes therefore fail on 5173. Use the built frontend on 3000 for a complete local flow. A working health endpoint does not verify login.

## Environment configuration

The app reads the shell environment; it does not load `.env` files automatically. [.env.example](../.env.example) lists optional integration settings without credentials.

| Variable | Purpose / default |
| --- | --- |
| `PORT` | HTTP port; `3000`. |
| `DATA_DIR` | Local data directory; repository `data/`. |
| `STATIC_DIR` | Built frontend directory; repository `dist/`. |
| `PUBLIC_URL` | Public origin for redirects, OAuth, `/robots.txt` and `/sitemap.xml`. Leave unset for ordinary local testing; those two files then name `buffalobillsacademy.com`. |
| `REDIRECT_HOSTS` | Comma-separated extra hostnames that 301-redirect to `PUBLIC_URL`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` | Optional Google login requires all three, a random session secret and the configured callback. |
| `SLACK_BOT_TOKEN` | Optional Slack integration. Posts only rare poker hands (full house or better) that win a pot of $3,000 or more; leave unset when testing without Slack. |
| `RESEND_API_KEY` / `POSTMARK_SERVER_TOKEN` / `SENDGRID_API_KEY` | Turn-alert email. Whichever one is set picks the provider (`EMAIL_PROVIDER=resend\|postmark\|sendgrid\|none` forces one). None set = email is off and nothing is sent. |
| `EMAIL_FROM` | Sender, e.g. `Buffalo Bill's Academy <turns@buffalobillsacademy.com>`. The domain must be verified with the provider. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Turn-alert web push. Both keys are required (else push is off); the subject is `mailto:you@example.com` or an https URL (defaults to `PUBLIC_URL`). |
| `DEV_LOGIN` | `1` enables development sign-in and test hooks. Leave unset outside local testing. |
| `MINE_QUIET` | `0` turns off [quiet shifts](acid-mines.md#quiet-shifts) (half of ordinary Shaft 7 shifts with no visitors or wild bugs). On by default. |
| `MINE_TRAINING` | `0` sends new miners straight to Shaft 7 instead of the ten-trip [training shaft](acid-mines.md#training-shaft). On by default. |
| `SHAFT_13_OPEN` | Unset, `playtest`, `1` and `public` allow signed-in miners to meet the Foreman without a password. Use `0` to seal the shaft. Only `public` settles legacy shifts and gear. Both open modes require the guide trips and pyramid. [Back up the saves before upgrading](acid-mines.md#shaft-13--the-early-shift). |
| `ALLOW_GUEST` | `0` disables guest creation. Username accounts need no Google setup. |
| `CONQUESTK_URL`, `CONQUESTK_SERVICE_TOKEN` | Optional ConquestK origin and dedicated server credential; see [integration setup and recovery](conquest-integration.md). |
| `CONQUESTK_BETTING_ENABLED`, `CONQUESTK_PILOT_PLAYER_IDS` | New-bet switch (disabled by default) and optional player allowlist. Existing-bet recovery stays enabled. |
| `ADMIN_PLAYER_IDS`, `ADMIN_EMAILS` | Who may open `/admin` (comma-separated player ids; Google-verified emails). Nobody by default. A JSON list of ids in `<DATA_DIR>/admins.json` also works. |
| `ADMIN_GEO` | `0` turns off the admin page's IP location lookups (ip-api.com, server-side, cached in `geo.json`). |
| `PARTY_ALLOWLIST` | Who can see THE GFR Party: comma-separated player ids, `*` for everyone, empty for nobody. Unset, it is the built-in testers, or everyone with `DEV_LOGIN`. |
| `SCUM_PAYOUTS` | `0` turns off Async Scum title payouts. |
| `NSKT_MINT` | Overrides the Nisket Coin mint address. |

### Turn alerts: email and web push

When it becomes a player's move (Hold'em, Blackjack, Async Scum, Bichos, THE GFR Party) or a Barn challenge arrives, `server/turnAlerts.js` can email them and push to their phone. Each channel is a no-op until its key is set, and tests and local dev never send anything real (the senders are injected). Players choose email, push, both or neither, plus which games, on **Profile > Alerts**; every email has a one-click unsubscribe.

One-time setup (nothing is generated or set for you):

1. **Email.** Make a [Resend](https://resend.com) account, verify the sending domain (DNS records), then set `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `Buffalo Bill's Academy <turns@buffalobillsacademy.com>`) in the deployment environment. Postmark or SendGrid work the same way with their own key variable.
2. **Push.** Generate a keypair once, on your own machine: `npx web-push generate-vapid-keys`. Then set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (e.g. `mailto:you@example.com`) the same way. Keep the private key secret and never change the pair later (every device would have to re-subscribe).
3. Deploy. Players tap **Notify me** (Calhoun's invite on the lobby, or Profile > Alerts). iPhones must add the site to the Home Screen first; Calhoun shows the steps.

The home-screen bonus ($1,000 play money plus 10 smokes, once per player) is paid by `server/installBonus.js` after the first push is delivered and acknowledged by the installed app; see the header of that file for exactly how it is written to the ledger and how double grants are prevented.

Google OAuth's callback is `<PUBLIC_URL>/auth/google/callback`; when `PUBLIC_URL` is unset, it uses the request origin.

For an alternate local port in PowerShell:

```powershell
$env:PORT = '3001'
npm.cmd run server
```

Unset inherited integration credentials for isolated testing. Never commit credentials, private photos, sessions or production game state. [.gitignore](../.gitignore) excludes local data, environment files, dependencies and builds.

## Code map

| Area | Entry points |
| --- | --- |
| Client routing, navigation and lobby | `client/src/main.jsx`, `App.jsx`, `Shell.jsx`, `Home.jsx`; HTTP/session helpers in `api.js`. |
| Server wiring, accounts and storage | `server/index.js`, `app.js`, `auth.js`, `accounts.js`, `store.js`. |
| Poker | `server/service.js`, `server/engine/`, `client/src/TablePage.jsx`, `client/src/table/`. |
| Other games | Matching blackjack, slots, mines and barn modules under `server/` and `client/src/`; bug rules in `server/engine/bug-combat.js` and `bout.js`. |
| Rooms | `server/rooms.js`, `server/catalog/room.js`, `client/src/room/`. |
| Selfies | `client/src/avatar/AvatarMaker.jsx`, `head-segmenter.worker.js`, `CutoutEditor.jsx`, `head-mask.js`. |
| ConquestK | `server/conquest.js`, `client/src/Conquest.jsx`, `test/conquest*.test.js`. |
| Admin dashboard | `server/admin/` (telemetry, geo, report, routes), `client/src/admin/`, `test/admin.test.js`. Preview with made-up data: `scripts/admin-demo-seed.mjs`. |

Poker uses Server-Sent Events to trigger a refetch of each player's view; the public lobby polls every 15 seconds. The same stream marks a signed-in, seated player as at the table while their page is in front (`here` in the view); a page in the background reconnects with `?away` and does not count. This is held in memory only, shown to anyone who can view the table, and dropped a few seconds after that player's last such page closes. A refetch sends `?since=<seq>` (the newest log line the page holds) and gets only newer lines, plus `logStart` so the page can drop lines the server no longer keeps; a request without it gets the whole log. The pure poker engine accepts injected time/randomness for deterministic tests.

New poker log entries include compact public table frames for visual catch-up, within the existing 300-entry limit. Frames keep historical occupants and chip counts, never decks or private hole cards; publicly shown cards appear only from their reveal onward. Old entries without frames remain readable in the log and are not reconstructed for playback. Closed tables stay in `tables/` for good, because their ledgers feed lifetime poker numbers (profiles, the leaderboard, the poker watches); two weeks after closing, the server trims a table's log to its last 50 lines of plain text (no frames or events) and leaves everything else as it was.

Queued tobacco moments keep a bounded public `pendingSmokes` list in the table until their scheduled time. The normal table timer records each due moment with its current public frame, including in lobbies and after restart; closing the table cancels pending moments. The shop's inventory and legacy tobacco history remain separate.

Calhoun the Cowboy Cricket (`server/calhoun.js`, `server/engine/calhoun.js`) reads a seated player's own hand from that player's table view only. Each read costs one Hand-Rolled or Filtered Cigarette from the shop inventory, which covers the rest of that street; `shop.json` keeps the last paid street per player under `calhoun`. Reads move no money.

## Local persistence

`server/store.js` keeps state in memory and writes JSON under `DATA_DIR`, including `players.json`, per-table files in `tables/`, feature/session documents and avatars. Writes use a temporary file followed by rename. Room layout metadata lives separately in `rooms.json`; money, ownership and pet clocks remain in their existing systems. See [room compatibility and persistence](personal-rooms.md#api-and-persistence) before changing its schema or rolling back.

Bot Detention (`server/detention.js`, thresholds in `server/engine/detention.js`) keeps evidence, open incidents and history in `detention.json`. A held player's non-GET API calls answer 423 (428 while a human check is waiting); it never writes balances. To free someone by hand, use Admin → Security, or remove their entry under `active` with the server stopped. Browser-automation signals are collected only on Fly (`FLY_APP_NAME`).

Blackjack earnings in `blackjack.json` accumulate net results when a player cashes out or a human house returns its bank; active sessions are excluded. Older saves recover surviving cash-out records and returned house results, but replaced seats cannot be recovered, so older totals may be incomplete. Keep the earnings fields, and `seatTotals` (lifetime seat stats of pruned tables, which the admin report adds to the tables still on disk), when maintaining or restoring this file. Tables with individual continuous play keep `round: null` and store each seat's own deck, round and last hand under `lanes` (keyed by seat index); seat chips and a human house's bank stay on the table, so cash-out and earnings work as before.

Version-2 mining saves resolved deposits, bucket contents and prepared settlements in `mines.json`. Bankroll, transaction, statistics and the payment receipt commit together in `players.json`; shift-keyed receipts and Foreman markers make recovery idempotent across the separate files. Holds are memory-only. Read [Mines compatibility and recovery](acid-mines.md#persistence-and-recovery) before changing this flow or rolling back; new bucket shifts must not be processed by the legacy settlement path.

The admin dashboard adds files and never changes existing ones: `access.json` (per-player IPs, devices, visits and time by area), `ledger.jsonl` (every bankroll change; players' own `txns` keep only their last 200), `events.jsonl` (sign-ins, mine clock-ins/settlements, blackjack settlements and Kash bets) and `geo.json` (IP location cache). On first start it copies surviving `txns` and blackjack table logs in once, marked `r: 1` (reconstructed). Lines and visits older than 180 days are dropped at startup and once a day after that. Sessions also remember the sign-in IP and user agent. Nothing before the first start with this code recorded IPs, devices or visits. The Usage tab adds `usage-YYYY-MM.json`: per Denver day and signed-in player, page views and foreground time by route (first path segment) from `client/src/usageBeacon.js`, which posts to `/api/usage/beat` only while a tab is visible and touched in the last 90 s. Months older than six are deleted; nothing else is written. Everything else on that tab is rebuilt from the files above, players' `createdAt`, `battles.json` and the poker table logs.

`moneyTotals.json` marks the one-time backfill of lifetime money by ledger type (`p.moneyBy`, `server/moneyTotals.js`), which the money leaderboard sums instead of rereading the ledger. The backfill reads the admin ledger (180 days) plus each player's last 200 transactions, so older activity counts only as far as those reach; after it, `Accounts.log` keeps `moneyBy` current. A new ledger type must be added to `SOURCE_TYPES` or its money never reaches the board. Keep the file with the data directory: without it the next start rebuilds `moneyBy` from whatever the ledger and `txns` still hold.

Finished games are pruned from their whole-file documents, at startup and hourly after that. They go 30 days after they end, provided no money is still in play on them. Exceptions:
- Closed Bichos and Scum tables, and finished Bichos tutorials, go after one day.
- Colonia keeps its newest 40 finished games, and drops lobbies nobody started within 14 days.
- Hold'em table files are kept: profiles, the leaderboard and the poker titles sum every ledger.

The admin overview lists the data files by size.

Preserve the data directory. Stop the server before manual state maintenance and keep a backup. Atomic replacement is not a transaction across files, and separate processes do not share memory: multiple writers/replicas must not share one data directory. [ConquestK](conquest-integration.md#persistence-and-recovery) has additional ledger/recovery requirements.

## Validation and known baseline

Run focused tests for the changed behavior, build for frontend changes, and use the full suite for cross-cutting changes. For example:

```sh
node --test test/public-tables.test.js test/delete-account.test.js
npm run build
npm test
```

Exercise actual HTTP requests, invalid input and old saved records when changing API or persistence behavior. For UI changes, check the main interaction, loading/empty/error states, keyboard access, desktop and narrow/short mobile layouts. Poker/blackjack sizing changes also need 1440p and 4K checks at 100% scaling. Model tests and browser emulation do not establish physical-phone, Safari or GPU performance.

- Show-card requests to `POST /api/tables/:code/show` should include the original `handNumber`; stale requests are rejected before affecting a later hand. `which: "none"` saves dismissal without revealing more cards. Keep the legacy omitted-hand behavior covered by `test/showcards.test.js`.
- Mine tilt controls are opt-in and require a secure context (normally HTTPS, not a phone-accessible HTTP LAN address). Sensor data stays local and unsaved; touch fallback remains available. See `client/src/mines/tilt.js` and `test/mines-tilt.test.js`; real-phone comfort and Safari support remain unverified.
- Bucket shifts require versioned probe/extraction requests and server-confirmed collection. The [Mines API and checks](acid-mines.md#api-and-compatibility) cover immediate deposit availability, late responses, stop/retry, expiry, legacy saves and settlement recovery. `npm run sim:mines -- 5000` compares unguided and ideal-route timings on daily mazes using the fixed fill rolls and extraction rate, including incomplete buckets when deposits run out; it does not verify human play.
- For [Shaft 13](acid-mines.md#shaft-13--the-early-shift), run `node scripts/stress-valley.mjs` with the server dependencies installed. It starts a disposable local server, fills all eight camp sites over WebSockets, reconnects the miners and replays interrupted deposits and shipments to check for duplicate catches or payments.

Windows temporary-file renames can fail with `EPERM`. Retry with `TEMP` and `TMP` pointing to a writable workspace-local temporary directory excluded from commits. Record the actual rerun result; an environment failure proves neither a code regression nor a passing check.

Treat any failure as new. Put per-change commands, results and browser evidence in the PR; keep only actionable known limitations here.

## Selfie avatar checks

Run `node --test test/avatar-mask.test.js test/selfie-framing.test.js test/cutout-brush.test.js test/head-segmenter.test.js test/avatar-upload.test.js test/facegate.test.js`, then build. Use synthetic or explicitly authorized test photos.

Check camera/upload, framing, automatic removal, manual fallback, brush/keyboard edits, preview, save retry, cancel and page exit. Inspect actual network traffic: the model/runtime must load from this origin, only the finished PNG should upload on save, and the only third-party request should be MediaPipe's metrics post to `odml.pa.googleapis.com`. Original photos, masks and worker input stay local; leaving or successful save clears editing copies. Verify real inference, not just a model download. Preserve model notices and recheck the hash/outbound requests when upgrading; see [Selfie avatars](selfie-avatars.md#model-licensing-and-maintenance).
