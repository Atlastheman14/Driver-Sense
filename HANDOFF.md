# Road Sense v2 — Handoff

Build log for the v2 change order (CO-3). Updated after each work package (WP).
All v2 work is on branch `v2`. v1 at `game/` stays live and unchanged.

## Running the tests

| What | PowerShell | Bash |
|---|---|---|
| v2 (default) | `node tests/run-all.js` | `node tests/run-all.js` |
| v1 | `$env:GAME='game/index.html'; node tests/run-all.js; Remove-Item Env:GAME` | `GAME=game/index.html node tests/run-all.js` |

`GAME` is a path relative to the repo root. Needs Node only, no packages.

## WP0 — Branch, tests, baseline (2026-12-11)

**What changed and why**

- Created branch `v2` from `main` (`0c9de6b`).
- Copied `game/index.html` to `game-v2/index.html`, byte for byte. All v2 edits go in the copy.
- Restored `tests/scoring-tests.js` from `fix/score-at-the-cue`; it had never reached `main`.
- Added `tests/run-all.js`, which runs every `tests/*-tests.js` and fails if any file fails, crashes, or if no test files exist.

**Tests added or changed**

- `tests/scoring-tests.js`: reads the game file named in `GAME` (default `game-v2/index.html`) and stops with a clear message if it is missing. The 17 cases and their expected results are unchanged.

**Baseline:** 17 of 17 pass on v1 and on the untouched v2 copy.

## v1 tests updated because a rule changed

None yet.

## `[DEFAULT]` values chosen during the build

None yet.

## `[TUNABLE]` values moved

None yet.

## Open questions

None from WP0.
