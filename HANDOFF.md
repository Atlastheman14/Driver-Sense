# Road Sense v2 — Handoff

Build log for the v2 change order (CO-3). Updated after each work package (WP).
All v2 work is on branch `v2`. v1 at `game/` stays live and unchanged.

## Running the tests

| What | PowerShell | Bash |
|---|---|---|
| Once, before the first run | `npm install` | `npm install` |
| v2, everything (default) | `node tests/run-all.js` | `node tests/run-all.js` |
| v1, the scripted drives only | `$env:GAME='game/index.html'; node tests/scoring-tests.js; Remove-Item Env:GAME` | `GAME=game/index.html node tests/scoring-tests.js` |
| Play v2 on a phone, same Wi-Fi | `node tests/serve.js` | `node tests/serve.js` |

`GAME` is a path relative to the repo root. From WP1 on, `run-all.js` is for v2 only: the newer tests check that v1 features are gone, so they fail on v1 by design.

The page tests drive the Edge or Chrome already installed on the PC through `playwright-core`, the only dev dependency. Nothing from `node_modules/` ships with the game.

## WP0 — Branch, tests, baseline (2026-12-11)

**What changed and why**

- Created branch `v2` from `main` (`0c9de6b`).
- Copied `game/index.html` to `game-v2/index.html`, byte for byte. All v2 edits go in the copy.
- Restored `tests/scoring-tests.js` from `fix/score-at-the-cue`; it had never reached `main`.
- Added `tests/run-all.js`, which runs every `tests/*-tests.js` and fails if any file fails, crashes, or if no test files exist.

**Tests added or changed**

- `tests/scoring-tests.js`: reads the game file named in `GAME` (default `game-v2/index.html`) and stops with a clear message if it is missing. The 17 cases and their expected results are unchanged.

**Baseline:** 17 of 17 pass on v1 and on the untouched v2 copy.

## WP1 — Strip sign-in, publishing and hub code (2026-12-11)

**What changed and why** (all in `game-v2/index.html`, 3,046 → 1,948 lines)

- Removed Nostr sign-in, Gamestr publishing and leaderboard, Olympics mode and the old tip box, with their HTML and CSS. The game now makes no network requests.
- Kept `VERSION` and `ZAP_ADDRESS`, moved to the top of the script. `ZAP_ADDRESS` is unused until WP5.
- Kept the Car / Motorcycle click handler. It sat inside the block the change order marks for deletion (v1 lines 2173–2179), so deleting by line range would have broken the vehicle choice.
- Sessions now belong to the device. "Your best run" is the best finished run by score, then by time left. v1 ranked by time left first and skipped anyone not signed in. Old v1 records still load.
- Typing in a text field no longer drives the car or restarts the run.
- Removed the line under the end-screen board that said who the run was recorded for; it only described the sign-in.

**Tests added or changed**

- `tests/wp1-tests.js` (new, 35 checks): old code gone; no lookup of a missing element; boot; a full 50-cue scripted run to the end screen; own best and its ranking; old v1 records; typing "Ana Paz 1234" in three kinds of text field on the start screen, during a run and on the end screen; no script errors; no network requests.
- `tests/browser.js` (new): shared helper that opens the game in a headless browser.
- `package.json`, `package-lock.json`, `.gitignore` (new): dev tooling only.

**Notes for later work packages**

- WP5: on the start and end screens, Enter and Space restart the run even when a button has the keyboard focus. Once the end screen has Share, WhatsApp and Copy buttons, a keyboard user pressing Enter on one of them would restart instead.

## WP2 — Roatán road, bends, traffic, layout (2026-12-11)

**Decisions by Norman**

- Cars ahead signal and turn off. The player never has to pass a moving vehicle.
- Lane faults repeat. Pedestrian lane: 1 on entry, then 1 more per 5 s there. Centre lane without a reason: 1 after 4 s, then 1 more per 5 s. This replaces the change order's "staying 1.2 s = 2 faults", which contradicted WP4's limit of one per 5 s.

**What changed and why** (all in `game-v2/index.html`)

- **Road:** one fixed six-strip cross-section replaces v1's segments. Lane hazards are always in slot 0; the way round is slot 1.
- **Bends:** `curveX()` gives the road's sideways position. Everything painted on the road is drawn with `band()`, so it bends too. Cars are drawn nose-up and turned with `roadAngle()`.
- **Curve cues moved up from WP3:** `curveL` and `curveR` are judged as zones, 50 km/h held from start to end. WP3 gives them their final sign and ghost.
- **Traffic:** at most one moving vehicle in `G.traffic`: `oncoming`, `ahead` or `overtaker`.
- **Overtaker:** before one appears, only "calm" cues are placed (no lane hazard, person, stop line or bend), so the player never needs the centre lane at the same moment. As a second safeguard it waits behind if something blocks the lane.
- **Contact:** boxes of the drawn shapes, 4 px tolerance (`touching()`).
- **Faults F1–F4:** detected, shown in the tip bar and stored in `G.scoredFaults`. `scoredFault()` already limits each to once per 5 s.
- **Endings:** `crash()` is contact only (CHOQUE). `endRun()` is everything else (NO APROBADO).
- **Layout:** the `LAYOUT` table places both the canvas drawing and the page elements.
- **Controls:** plain tap no longer changes lane; swipe is 8%; indicators cancel themselves; the run pauses when a phone is turned; the keyboard never resizes the stage.
- The light pools under street lamps are gone: the scene is now daylight. The lamps stay as scenery.

**Where this differs from the change order**

| Order | Built | Why |
|---|---|---|
| F4 if speed rises by > 10 km/h | Returning to 80 after a sign or zone slowed you is allowed | Careful scripted drivers were being faulted for leaving a slow zone. 0 in 400 drives now |
| Chip text | Small labels are 10 px on a phone | "VELOCIDAD" at 13 px does not fit three chips |
| — | Removed `segMin`, `segMax`, `taper` | They did nothing once the road was fixed |

New tips are in Spanish; older messages stay in English until WP5.

**Tests added or changed**

- `tests/road-tests.js` (new, 73 checks with the changes below), `tests/layout-tests.js` (new, 40 checks).
- `tests/driver.js` (new): the scripted drivers both use.
- `tests/wp1-tests.js`: its own scripted driver is replaced by the shared one, which knows the new lanes and signals.
- `tests/serve.js` (new): serves `game-v2/` to a phone on the same Wi-Fi. Not a test.

**Measured:** careful scripted runs take up to about 235 s of the 300. Drawing a frame takes about 1 ms with the processor slowed 4×. **Not yet tested on a real phone.**

**Notes for later work packages**

- WP5 §5.0: walkers in `#24211D` on the road (`#3E3931`) have a contrast of 1.4:1, but the same section requires 3:1. Needs another colour or a light outline.

## WP2 changes after Norman's first drive (2026-12-11)

| Norman said | Change |
|---|---|
| Bends too gentle; go as far as possible without distortion | Bends lean the road up to about 13° (was 6°). The camera now keeps the visible road centred instead of following a point 250 px ahead; that is what makes room for it. Drift between bends doubled |
| Traffic too quiet | About 63 vehicles per run (was 27), still one at a time (§2 no. 9). Oncoming cars start after 3 cues, not 8. Slow zones no longer empty the road |
| Never met the overtaker | Every run has one, usually 25–45 s in. After that the chance is 0.44 per 45 s |
| Side-road corners are square; show the sidewalk | Rounded corners, with the sidewalk following them into the side road |
| Hitting a person on the shoulder should be an accident, or cost a point | People now walk on the pedestrian lane. Hitting one is CHOQUE at any speed. The painted walking figure is framed and faded so it is not mistaken for a person |
| Speed bumps should be visible | Yellow and dark blocks across all three lanes, at the bump sign |

**Brought forward from WP4 §4.1:** F1–F4 now lower the score by a point each, show "−1" on the road, and are listed with their tips on the end screen. WP4 still adds F5–F7, the discount, "Tus 3 lecciones" and the code.

**For WP3:** `pedLaneStep` uses a walker on the same lane; build it on `G.walkers` and `drawWalker()`.

## v1 tests updated because a rule changed

None yet. All 17 v1 drives pass on the new road unchanged.

## `[DEFAULT]` values chosen during the build

| WP | Choice |
|---|---|
| WP1 | The local board shows one row, your best finished run, not a list of past runs |
| WP2 | Side roads every 1800–3200 px on each side, at least 200 px from any cue |
| WP2 | Cars ahead appear 720 px ahead, slow to 40 km/h and turn off; oncoming cars appear 950 px ahead |
| WP2 | No overtaker in the last 8 cues |
| WP2 | People on the pedestrian lane every 600–1600 px, walking at 5 km/h either way, never starting near a right side road |
| WP2 | Side-road corners: 36 px sidewalk radius, 28 px at the end of the pedestrian lane |
| WP2 | Once past, the overtaker pulls away at your speed + 45 km/h |
| WP2 | Crossing into the oncoming lane shows a warning but is not a scored fault; 3 s there ends the run, as in v1 |
| WP2 | Tips show for 3 s |

## `[TUNABLE]` values moved

| WP | Value | From | To | Why |
|---|---|---|---|---|
| WP2 | `curve.amp` | [60, 100] | [95, 115] | Norman: stronger bends. Beyond ±25%, at his request |
| WP2 | `curve.bend` | [1200, 1600] | [800, 1100] | Same |
| WP2 | `trafficGap` | [2600, 4200] | [900, 1900] | Norman: more traffic. Beyond ±25%, at his request |
| WP2 | `oncomingGap` | [2800, 4600] | [300, 1300] | Same |
| WP2 | `overtake.chance` | 0.35 | 0.44 | Same |

## Open questions

- The start screen shows **v2.0-dev** until release. Norman picks the release number in WP9.
