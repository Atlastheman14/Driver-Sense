# Road Sense v2 — Handoff

Build log for the v2 change order (CO-3). Updated after each work package (WP).
All v2 work is on branch `v2`. v1 at `game/` stays live and unchanged.

## Running the tests

| What | PowerShell | Bash |
|---|---|---|
| Once, before the first run | `npm install` | `npm install` |
| v2, everything (default) | `node tests/run-all.js` | `node tests/run-all.js` |
| List every text for review | `node tests/make-texts.js` | `node tests/make-texts.js` |
| Play v2 on a phone, same Wi-Fi | `node tests/serve.js` | `node tests/serve.js` |

`GAME` is a path relative to the repo root. The tests are for v2 only. v1's own drives are in git at `09c9a0f:tests/scoring-tests.js`.

The page tests drive the Edge or Chrome already installed on the PC through `playwright-core`; `jsqr` reads the QR back. Those are the only dev dependencies. No test touches the real score board. Nothing from `node_modules/` ships with the game.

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

## WP3 — Cues, hazards and signs (2026-12-11)

**Decisions by Norman**

- **360 s, 50 cues.** Locked decision 5 said 300 s; 50 cues no longer fit with the longer warnings and lesson cards.
- The person in the road crosses, instead of standing still.
- The traffic-lights sign is removed, as well as the tunnel.
- The hazard values below, two of them beyond ±25%.

**What changed** (all in `game-v2/index.html`)

- **Hazards:** `ACTORS` holds one script per moving hazard. `hazardBoxes()` gives the boxes you can touch; drawing uses the same script, so what you see is what you can hit.
- **Cues:** every cue has its warning distance, Spanish name and tip. `rule` keeps the English text for WP5.
- **Bag:** each cue twice, speed limits once, never the same cue twice running.
- **Ghost, lesson cards, reckless driver:** as the order describes.
- **Traffic:** `roadToQuiet()` is the one place that decides when the road must be empty: someone crossing, a lesson card, the reckless driver or an overtake.
- **Signs:** redrawn after the course's drawings in `figuras-nc/` (Núcleo Común 2). The order names `figuras/`, which has none of these signs.

**Where this differs from the change order**

| Order | Built | Why |
|---|---|---|
| Dog 450 px, 90 px/s, 0.6 s pause | 500, 110, 0.45 | As written, a driver who does everything right still hits it |
| Chickens 500 px, 60 px/s, 40 px apart | 700, 75, in a loose bunch | Same |
| Walker 500 px, stays 1.2 s | 620, 0.95 s | Same |
| Side-road car 600 px, waits 2.0 s | 900, 1.3 s | Same |
| 35 km/h cues announced at 1000 px | 1050 | 1000 leaves 3 px to spare, less than one frame |
| Pothole: any contact loses | Rolling over it at ≤ 30 wins | Otherwise "slow to 30" could never win |
| No traffic near vehicle hazards | Also none while a person or animal crosses | Oncoming cars would drive over them |
| Reckless driver at any cue from 12 to 40 | Not at 20, 30 or 40 | Those cues are followed by a lesson card |
| Tick sound for the reckless driver | Not yet | WP8 builds the sound |

**Tests added or changed**

- `tests/cue-tests.js` (new, 62 checks), `tests/fairness-tests.js` (new, 27 checks: 200 approaches per hazard).
- `tests/road-tests.js`, `tests/layout-tests.js`: updated for 360 s, the new driver, hazard side roads and Spanish texts. The small print on a speed panel is exempt from the 13 px rule; its number is not.

**Notes for later work packages**


## WP4 — Score, faults and the discount code (2026-12-11)

**Decision by Norman:** the time limit is **420 s** (was 360, and 300 in the change order), so a timid driver can finish.

**What changed**

- **Score:** `(points − driving faults) ÷ cues judged`. It used to divide by cues *announced*, so it dipped until you reached each cue. A hazard you crash into now counts as a lost cue.
- **`outcome()`** is the only place that decides finished, passed (80%) and discount (90%).
- **"Tus 3 lecciones":** `topLessons()`. It shows "Tu lección" or "Tus 2 lecciones" when there are fewer than three, and no praise after a crash.
- **Faults F5–F7** (rain and night) work but stay off until WP7 sets `G.rainRun` or `G.nightRun`.
- **Discount code:** `refCode()`, `honduranDate()` and `newRunId()`. The run id shows on every end screen.
- **`game-v2/verificar.html`** (new): checks a code. The game does not link to it.

**The secret is public.** `SECRET` can be read in the page source, and this repo is public. The change order accepts that for a 10% promotion. **If it changes, change it in both files** (the tests compare them); older codes then stop working.

**Codes need https.** Browsers only allow the code function on secure pages, so over the home Wi-Fi server (`tests/serve.js`) the end screen says it could not make one. It works on the PC and will work on the live site.

**Tests added or changed**

- `tests/score-tests.js` (new, 41 checks).
- `tests/cue-tests.js`: adds a timid driver, who must finish within the time limit.
- `tests/serve.js`: uses the next free port if 8080 is taken.

## WP5 — Screens, brand and language (2026-12-11)

**What changed**

- **Texts:** all 212 live in `TEXT`, Spanish and English side by side. `t(key)` reads them; `data-t` attributes fill the page. Reasons and endings are stored as keys (`why.sign`, `crash.dog`), not words.
- **Screens:** home, pause, end, coaching, guide and board are full pages outside `#stage`, sized in CSS px.
- **Brand:** palette, Zilla Slab and Archivo (190 KB in all, licences included), plates and favicon in `game-v2/assets/`.
- **Crash:** the last picture before contact is held for 1.5 s, dimmed (`drawCrash()`).
- **Sharing:** the picture is drawn when the end screen opens, so `navigator.share()` runs straight from the tap. Where sharing is not allowed it saves the picture and copies the address.
- **Keyboard:** Enter or Space on a button presses that button; it used to restart the run.

**Where this differs from the change order** (approved in the WP5 plan)

| Order | Built | Why |
|---|---|---|
| Match the mockup's road picture | Same picture, with rounded corners, sidewalks and the framed lane symbol | Norman asked for these in WP2 |
| QR encoder in the game | A finished QR picture | The address is fixed. If `ZAP_ADDRESS` changes, remake the QR: a test compares them |
| Share the game's address | `https://kmcero.lat/juego` (`GAME_URL`) | It survives moving the game |
| "Ver mi peor momento", "Publicar puntaje" and the Noche tile | Not there yet | WP6 and WP7 build them |
| v1's guide of signs | Kept, under "¿Cómo se juega?" | It was useful and had no place on the new home screen |

**Tests added or changed**

- `tests/screen-tests.js` (new, 68 checks). One check swaps every text for a marker and walks through the game, so any text that bypasses `t()` shows up.
- Older tests now compare text keys, not English words. `tests/wp1-tests.js` finds your best score on the home screen, where it moved.
- `tests/make-texts.js` (new): writes `ROAD-SENSE-TEXTS.md` next to the change order. Not a test.

**Notes for later work packages**

- **WP7:** put the replay button after `#eLost`, and the Noche tile in `.pick`, which makes room for a third.
- **WP8:** `MUTED` is kept and both mute buttons work; nothing plays yet.
- **WP9:** kmcero.lat/juego frames the game with `allow="fullscreen; autoplay"`. Sharing and copying inside it need `allow="fullscreen; autoplay; web-share; clipboard-write"`.

## WP6 — Public score board (2026-12-12)

**What changed**

- **End screen:** "Publicar puntaje" for finished runs only, once per run.
- **Board:** this month and all time, top 20. Requests go out only when someone opens the board or posts; they wait 5 s at most and never throw (`askBoard()`).
- **Nicknames:** `cleanNick()`, then `rudeName()`: words that must stand alone, and stems that count anywhere. "Vergara", "Maricela" and "Computadora" pass.
- **Note under the nickname:** now asks players not to use their full name, because it is public and many are 14 to 17.

**The database**

Norman ran the change order's SQL, then this, because new Supabase projects keep tables closed and the order's SQL does not open them:

```sql
revoke all on public.scores from anon, authenticated;
grant select (nickname, score, vehicle, night, rain, hidden, created_at) on public.scores to anon;
grant insert (nickname, score, vehicle, duration_s, night, rain) on public.scores to anon;
alter table public.scores drop constraint if exists scores_duration_s_check;
alter table public.scores add constraint scores_duration_s_check check (duration_s between 60 and 420);
notify pgrst, 'reload schema';
```

Checked against the real board: it refuses a score of 101, bad nicknames, unknown vehicles, a chosen date, hidden rows, 421 s, edits and deletions, and accepts 420 s. One test score, "Prueba" (98%), was posted through the game.

**If the time limit ever changes, change `scores_duration_s_check` too.**

**Hiding a score:** Supabase → Table Editor → `scores` → find the row → set `hidden` to `true` → Save. It leaves the board and nothing is deleted. Try it on "Prueba".

**Anyone technical can post a made-up score.** The key is public and the board cannot watch people drive. The limits are 0 to 100, 20 posts a minute for everyone together, and hiding rows. Do not attach a prize to first place.

**Where this differs from the change order** (approved in the WP6 plan)

| Order | Built | Why |
|---|---|---|
| `limit=20` | `limit=100`, then each nickname once, 20 shown | One keen player could fill the board |
| One post per run | Also, after a lost connection, it asks whether the score arrived before sending again | Avoids posting a run twice |
| Insert policy checks `hidden` only | Posting a date or `hidden` is refused | A made-up date could hold the top of a month |

**Tests:** `tests/board-tests.js` (new, 39 checks) uses a fake server and never touches the real board.

## WP7 — Rain, night drive and replay (2026-12-12)

**What changed**

- **Rain run:** 1 run in 4, chosen in `restart()`. Wet road, `rainBrake` 22, wipers stay on.
- **Night run:** a switch on the home screen, hidden until the first pass (`roadsense.nightUnlocked`). It works with car or motorcycle. `drawNight()` darkens the ground only, so hazards and signs keep their daytime colours; with the lights off it covers everything.
- **60 km/h** in both (`wetNightLimit`, `openLimit()`). A red strip shows as soon as you pass it; F7 costs the point after 2 s.
- **Replay:** `record()` keeps the last 3 s, 30 pictures a second. `moment()` saves a clip the first time something goes wrong, and `worstMoment()` picks which one to show. `drawReplay()` swaps `G` for a recorded picture, draws with the game's own code and puts `G` back.
- **End screen:** "Inicio" next to "Jugar otra vez". There was no way back to the home screen before.
- **Street lamps** no longer stand across a sign or a hazard's name.
- **Speed display** rounds up, so it never says 30 when you are at 30.4 and losing the point.

**60 is the game's limit, not the law.** Exam question J-004 marks "60 km/h, el límite que rige de noche" as wrong: the law asks for a speed that lets you stop within what you can see (NC 3 §2.2). So the texts give the reason first and say "en este juego, 60 o menos". Keep that wording.

**Where this differs from the change order** (approved in the WP7 plan)

| Order | Built | Why |
|---|---|---|
| Record the whole run at 10 per second, 3,000 at most | 30 per second, only around each possible worst moment: 440 at most in the tests | 420 s at 10 per second is 4,200; 10 per second in slow motion looks jerky |
| Record a list of drawn shapes | Record the state of the road and draw it with the game's code | It looks exactly like the game |
| A zone's moment is its end | When the limit was first broken | The end of the zone shows nothing wrong |
| Rain runs leave out `rain` and `slippery` | Also the 80 sign, in rain and night runs | 80 on the sign while 60 costs a point |
| 25% of runs | Never a phone's first run | Learn the normal game first |
| Wipers stay on in rain | Lights too, if switched on. Not required | Car 5: low beams in the rain, always |
| Night opens at the first pass | A passed run already saved on the phone counts too | |

**Test addresses, only while `VERSION` ends in `-dev`:** `?lluvia` makes every run rainy, `?noche` shows the Noche tile. **WP9: the release version must not end in `-dev`.**

**Measured:** the slowest of 20 timid drivers needed 395 s in rain and 400 s at night, of 420. Drawing a night frame takes about 18 ms with the processor slowed 4× and no graphics chip (6 ms by day). **Not yet tested on a real phone.**

**Tests added or changed**

- `tests/extras-tests.js` (new, 85 checks).
- `tests/fairness-tests.js`: every hazard and the stop line again at 60, on a wet road and at night (49 checks).
- `tests/browser.js`: rain is off in all tests except where a test turns it on, because it comes by chance.
- `tests/driver.js`: the scripted driver switches on wipers or lights and allows for wet brakes.
- `tests/board-tests.js`: the board now also asks for `night` and `rain`, to show a moon or a raindrop.
- `tests/screen-tests.js`, `tests/layout-tests.js`: three tiles, the new buttons and the new texts.

## WP8 — Music and sound (2026-12-12)

**What changed**

- **No sound files.** The tune (`TUNE`, `BARS`: 16 bars, 30 s, original) and the effects (`EFFECTS`) are generated with Web Audio. `game-v2/MUSIC-LICENCES.md` lists them.
- `wakeSound()` creates and resumes the audio inside the tap. `quiet()` suspends it: pause, hidden page, phone turned, home. After a run the tune stops at once and the rest 1.2 s later.
- `sound(name)` notes what happened; `playSounds()` plays it once per picture. A crash is heard alone.
- If sound fails or is refused, the game carries on without it. When muted, no audio is created.
- Volumes: `CONFIG.sound`.

**Where this differs from the change order** (approved in the WP8 plan)

| Order | Built | Why |
|---|---|---|
| A tick when any vehicle appears | Only for the overtaker and the reckless driver (two quick ticks) | Ordinary cars would add 72 ticks to a run |
| Leave `assets/audio/` empty | No folder until there is a track | Git does not keep empty folders |

**To use a real track later:** add the file under `game-v2/assets/audio/`, play it through `AUDIO.bus` in place of `queueMusic()`, and list it in `MUSIC-LICENCES.md` first. The order asks for 2 or 3 proposals from Pixabay Music when Norman is ready.

**Not yet heard on a real phone.** An iPhone with its side switch on silent may play nothing.

**Tests:** `tests/sound-tests.js` (new, 39 checks).

## WP9 — Full test and release (2026-12-13)

**Players reach the game through kmcero.lat/juego, which frames `/game/` directly.** The front page of this repository does not move them: the website has to change too (`juego.html`, the English game page and both home pages).

**Release order,** each step only after Norman says yes:

1. Push `v2`. Nothing changes for players.
2. Merge into `main`. v2 is live at `/game-v2/` with no link to it, still `v2.0-dev`, for testing on real phones.
3. Switch: `VERSION` becomes `v2.0`, the front page leads to `game-v2/`, and Norman uploads the four website pages.

**To go back:** undo the switch commit and upload the four old website pages. v1 stays at `/game/`.

**What changed**

- "Versión anterior" in the home footer opens v1. It shows once `VERSION` no longer ends in `-dev`.
- The road is not drawn while a full page covers it. The browser had so little spare time that the picture to share took 1 to 2 s; now 0.1 to 0.4 s.
- `tests/release-tests.js` (new, 8 checks): version, front page, v1 link and test addresses must all say the same thing.

**Played in real time, complete, with sound:** car, motorcycle, English, rain, night. All 50 points, 289 to 319 s, no errors.

**After Norman's test (14 Dec): lit sections at night,** to rest the eyes. Street lamps now light 3,600 of every 6,400 px, and the whole scene brightens gradually among them (`DARK` 0.8, `DARK_LIT` 0.42, over about 2 s at 60 km/h). [TUNABLE] The scene gets one shade at a time: shading it along the road took 220 ms a picture on the slowed processor.

### Acceptance list (change order §6)

| Item | State |
|---|---|
| Tests pass; changed v1 tests listed | Proven |
| v1 unchanged | Proven |
| No Nostr, Olympics or Gamestr; boot works | Proven |
| Road, bends, vehicles follow the curve | Proven; Norman approved it |
| 300 s timer, 50 cues, 80 / 90, endings | Proven, with **420 s** (Norman, WP4) |
| Faults F1 to F7; "Tus 3 lecciones" | Proven |
| One second to react: dry, rain, night | Proven |
| Every hazard beatable; pedestrian lane never a way round | Proven |
| Honduran signs | Proven |
| Half as many speed limits, no repeats, tunnel gone | Proven. The traffic-lights sign is gone too (Norman, WP3) |
| One vehicle at a time; one reckless driver | Proven |
| Ghost and lesson cards | Proven |
| Layout, 44 px buttons, 13 px text | Proven, except 10 px labels in the HUD and on the control buttons (WP2) |
| Turning the phone; keyboard | Proven with emulated phones |
| Home screen; Jugar in sight | Proven |
| End screen order, code, WhatsApp link | Proven, plus "Inicio" and the night notice (WP7) |
| Typing never drives | Proven |
| Share picture | Proven. **Share menu: real phones** |
| Lightning QR | Proven |
| Board | Proven against the real one |
| Rain, night, replay | Proven |
| Sound | Proven; Norman approved it. **iPhone: real phone** |
| Brand, no crash imagery | Proven |
| Spanish and English | Proven |
| 60 pictures a second on a mid-range Android | **Real phone** |
| Inside WhatsApp, Facebook and Instagram | **Real phone, after step 2** |
| `[DEFAULT]`, `[TUNABLE]` and open questions listed | Below |
| Nothing pushed without approval | True |

## v1 tests updated because a rule changed

All in `tests/scoring-tests.js`, WP3. Still 17 cases.

| Old case | Now | Rule that changed |
|---|---|---|
| Lights on / nothing pressed for the tunnel | Wipers on / not on in the rain | Tunnel removed |
| Pothole in the other lane, moves into it | Moves round it, then back into it | Lane hazards are always in your lane |
| Stopped car in the other lane, swerves into it | Moves over, then swerves back into it | Same |
| Person: brakes to 28 and moves over | Brakes to 28 and lets them cross | The person crosses |
| Person: brakes to 28 but rolls into them | Creeps up at 28 and touches them anyway | Same |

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
| WP4 | Codes expire after 30 days (confirmed by Norman) |
| WP5 | A crash holds its last picture for 1.5 s |
| WP5 | A run with fewer than 10 judged cues has no score, so nothing to share |
| WP8 | Volumes: music 0.35, effects 0.6 (from the order) |
| WP7 | It never rains at night. The `rain` stretch can still come up in a night run |
| WP7 | The start card stays 3 s, or up to 5 s while the wipers or lights it asks for are off |
| WP4 | In "Tus 3 lecciones", cues that share a tip count as one lesson (left and right bend, for example) |
| WP4 | The checking page ignores case and spaces, and reads O as 0, I and L as 1 |

## `[TUNABLE]` values moved

| WP | Value | From | To | Why |
|---|---|---|---|---|
| WP2 | `curve.amp` | [60, 100] | [95, 115] | Norman: stronger bends. Beyond ±25%, at his request |
| WP2 | `curve.bend` | [1200, 1600] | [800, 1100] | Same |
| WP2 | `trafficGap` | [2600, 4200] | [900, 1900] | Norman: more traffic. Beyond ±25%, at his request |
| WP2 | `oncomingGap` | [2800, 4600] | [300, 1300] | Same |
| WP2 | `overtake.chance` | 0.35 | 0.44 | Same |

## Open questions

- **Does the game's 10% combine with the vale** (US$5 off Km 2)? The game does not need the answer; whoever answers WhatsApp will.
- The home screen shows **v2.0-dev** until the switch, then **v2.0**.
