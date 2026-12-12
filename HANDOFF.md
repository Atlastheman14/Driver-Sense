# Road Sense v2 — Handoff

Build log for the v2 change order (CO-3). Updated after each work package (WP).
All v2 work is on branch `v2`. v1 at `game/` stays live and unchanged.

## Running the tests

| What | PowerShell | Bash |
|---|---|---|
| Once, before the first run | `npm install` | `npm install` |
| v2, everything (default) | `node tests/run-all.js` | `node tests/run-all.js` |
| v1, the scripted drives only | `$env:GAME='game/index.html'; node tests/scoring-tests.js; Remove-Item Env:GAME` | `GAME=game/index.html node tests/scoring-tests.js` |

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

## v1 tests updated because a rule changed

None yet.

## `[DEFAULT]` values chosen during the build

| WP | Choice |
|---|---|
| WP1 | The local board shows one row, your best finished run, not a list of past runs |

## `[TUNABLE]` values moved

None yet.

## Open questions

- WP1: the start screen still says **v14**, the v1 build number. Which number should v2 show?
