# Locked In (formerly Lock In 90): project context for Claude Code

Hassan's 90-day fitness challenge PWA (vanilla JS, Firebase Auth + Firestore, Arabic/English via i18n.js).
Live site: https://hassanabdelshafy21.github.io/Lock-in-90/ (GitHub Pages, from `main`).
Branch `android-health` wraps the same app as an Android APK (Capacitor 8) and reads band data from Health Connect.
Working preferences: show designs and get approval before building; suggestions to the user are soft, never forced;
explain decisions in detail.

## Where things stand
- v37: APK verified on Hassan's phone (sign-in, Health Connect, Kieslect data). `android-health` merged into `main`;
  keep working on `main` (health/native code is gated by `NATIVE` / `HC.supported()`, the website is unaffected).
- Band screen (Me > Health band > See all band data): recovery score (`core.js` `recovery`), sleep stages, tiles vs 7-day
  average, workouts, 7-day chart, "What your band sends". Kieslect sends sleep+stages, HRV, RHR, HR, SpO2, steps, kcal;
  no skin temperature. Its own scores (body battery, stress…) never reach Health Connect.
- Strava posting (v37): the phone writes ready-made posts to `users/{uid}/stravaOut/{key}`; `tick.mjs` `stravaPost` posts
  them (needs `activity:write`, reconnect via strava-connect; the app shows the link), skips time overlaps, never
  re-imports its own posts. Lyfta is no longer used: Lock In 90 is the only workout logger.
- APK: Android back closes layers then goes to Today then minimises (`@capacitor/app`); padlock launch screen held
  until the first real draw (`@capacitor/splash-screen`); icons generated into `native/res/` and copied by patch-android.

## Build the APK (Windows)
```
git checkout android-health && npm install && npm run android:init
cd android && gradlew signingReport   # copy the debug SHA1
```
Firebase console: add Android app, package `io.github.hassanabdelshafy21.lockin90`, paste SHA-1, THEN download
`google-services.json` into `android/app/` (git-ignored). Then `npm run android` (opens Android Studio, press Run).
Later updates: `git pull && npm run android`. On the phone: Me > Health band > Connect.

## Working in WSL (Hassan's setup)
- Keep the repo in the WSL filesystem (`~/Lockin90/Lock-in-90`), not `/mnt/c`: faster npm/gradle and no line-ending trouble.
- Toolchain installed without sudo: Node in `~/.local/node`, JDK 21 in `~/.local/jdk21`, SDK in `~/Android/Sdk`;
  `~/.lockin-env.sh` (sourced by .profile/.bashrc) puts them first on PATH (Windows npm leaks in via /mnt/c otherwise).
  `yes | sdkmanager --licenses` exits 141 (SIGPIPE) but works.
- Build: `node native/build-www.mjs && npx cap sync android && node native/patch-android.mjs && cd android && ./gradlew assembleDebug`.
  No adb on Windows: copy the APK to the phone and tap it (installs over the old one, keeps data).
- `npm run android` ends with `cap open android` (opens Android Studio), which does nothing useful in WSL. Use instead:
  `node native/build-www.mjs && npx cap sync android && cd android && ./gradlew assembleDebug`
  APK: `android/app/build/outputs/apk/debug/app-debug.apk`.
- Needs in WSL: Node 22+, JDK 21, Android SDK command-line tools (`ANDROID_HOME`, accept licenses, `platforms;android-36`,
  `build-tools`). Versions per Capacitor 8 docs; check them if Gradle complains.
- The debug SHA-1 belongs to the keystore of whoever builds: WSL's `~/.android/debug.keystore` differs from Windows
  Android Studio's. Register the SHA-1 from the machine that builds (`./gradlew signingReport`) and keep building there,
  or add both SHA-1s in Firebase.
- WSL cannot see USB phones. Install with Windows adb: `adb.exe install -r app-debug.apk` (copy the APK to a Windows path
  first, e.g. `/mnt/c/Users/<you>/Downloads/`), or use wireless debugging, or just copy the APK to the phone.

## Fasting today (v35, on main)
A single row at the top of the Today list: tap it when fasting (`settings.fastDays[date] = true`), tap again to undo. Nothing else
about the day changes (same meals, same plan, streak intact). `core.js`: `fastingDay`, `isFasting`, `prayerTimes(date)`
(NOAA solar equations for Cairo: fajr 19.5 deg, Maghrib = sunset + 1 min; checked against published EGAS timetables, within ~2 min,
never early), used by the countdown row and by `waterPace` (water window iftar -> fajr). Ramadan mode keeps its own manual times and
wins when both apply. `scripts/tick.mjs` shifts water reminders to the evening on fasting days. Cairo is hard-coded: another city
needs a location setting.

## Cardio in workouts (v36, on main)
Add exercise > Cardio chip lists the 14 library cardio exercises. A cardio exercise is a minutes card (`e.cd = {min}`), not kg x reps; Done pushes `{mode, min, kind:'easy', src:'finisher', ex}` to `day.stamina` (counts for the cardio score), Undo removes it. Cardio is excluded from set counts, volume, `structOf` (plan diff). Not available in the routine editor yet (toast explains).

## Architecture decisions
- Capacitor, files bundled in the APK (`native/build-www.mjs` copies app files to `www/` and vendors Firebase into
  `www/vendor/firebase`; `--cdn` skips that). `www/` and `android/` are git-ignored (generated).
- No service worker when `NATIVE` (files are local; it would serve stale copies).
- Google blocks WebView sign-in: native sign-in via `@capacitor-firebase/authentication` (`skipNativeAuth`), then
  `signInWithCredential` in web code.
- `native/patch-android.mjs`: minSdk 26, `rgcfaIncludeGoogle`, extra Health Connect read permissions the Capgo plugin
  lacks (body temperature, total calories, exercise, history) and the `<queries>` entry. Safe to re-run.
- Health plugin: `@capgo/capacitor-health` (^8.7.0), read-only. ALL plugin-specific code is `read()/status()/connect()`
  in `health.js`; it returns a fixed raw shape and `summarize()` builds daily docs. Swapping plugins = rewriting those.
- `privacy.html` is also copied to `www/privacypolicy.html`: Capgo shows it from Health Connect's permission dialog.
  If the permission dialog does not appear on a device, check the plugin's manifest/privacy wiring first.
- Health data: `users/{uid}/health/{date}` (schema v1, `docs/health-schema.md`), written only by the phone, kept apart
  from `days/{date}` because the app overwrites that doc whole. Existing Firestore rule (`users/{uid}/**`) already covers it.
  Sleep belongs to the wake-up date; naps are <3 h starting 10:00-20:00; HRV/SpO2/temp use the sleep window.
  Temperature `loc` is always "unknown" with Capgo. The recovery score is NOT stored: the agent computes it from a
  7-14 day baseline.
- Sync: first connect reads 30 days; each app open/resume re-reads the last 3 days (max every 15 min); a day is
  rewritten only if content changed. Delete = two-tap, writes tombstones `{deleted:true}`.

## Tests (not in the repo; were run from /home/claude/work/tests, Playwright + node)
Unit: `TZ=Africa/Cairo node unit/health.test.mjs` (summarize). Browser: t38 (band card/sync/partial/delete with a
Capgo-API stub `hcstub.js`), t39 (Arabic), regressions t16/t20/t22. If rebuilding tests, fake `window.Capacitor.Plugins.Health`
(isAvailable, checkAuthorization, requestAuthorization, openHealthConnectSettings, queryAggregated, readSamples, queryWorkouts).

## Done in v38 (2026-11-25)
- Workout notification (APK): `native/android/` WorkoutService (foreground service, type specialUse), WorkoutActionReceiver
  (buttons work while the WebView is paused; taps queue in SharedPreferences when the app is dead), WorkoutNotifPlugin
  (show/clear/ask/ping + "action" events). patch-android copies them, registers the plugin in MainActivity, adds the
  manifest entries. train.js `showWo` routes to it when native; `restAfter()` tells it the coming rest so "Set done"
  starts the countdown instantly; JS later syncs the exact end (`notifAction(id|at)`).
- Reminders in the APK: `@capacitor-firebase/messaging`, tokens in `settings.push.android`; tick.mjs `fcm()` sends Android
  notifications (channel "reminders", icon ic_stat_notify). Test button uses the local `ping`.
- Coach: `scripts/coach.mjs` (called by tick.mjs). Morning 05:00–13:00 once the band synced; evening 30 min after a
  workout or from 21:30 if anything was logged. Claude Code headless, pinned version, `--model sonnet --tools ""`,
  empty cwd/HOME, only the token in env. Saved to `users/{uid}/briefings/{date}` {morning|evening: {head,text,at,rec}},
  Today shows the latest ("Coach" card), pushed like reminders. Switches: Me > Reminders (coachAm/coachPm).
  Needs the user's GitHub secret CLAUDE_CODE_OAUTH_TOKEN; without it the coach silently does nothing.
- Split nights (a part ending after 18:00 counts toward the next morning), band card second row (recovery, steps,
  oxygen), never-sent tiles hidden, Arabic for Strava/coach/recovery explainer, keep-screen-on during workouts.

## Done in v39 (2026-11-25)
- Renamed to **Locked In** (user-facing text only; app id, repo, Firebase, URLs unchanged). Logo "R6": black ring + bolt
  on neon lime (#A3E635, ink #0B0F14). All icons come from `native/make-icons.mjs` (needs sharp; run from a folder that
  has it). Android launch screen = lime disc on black; `#boot` in index.html draws the same disc so Android hands
  over at once and it pulses until the first real draw (`splashDone`).
- Sheets/panels: overscroll contained, page locked behind (CSS :has).
- Me: Strava card always visible with the next step (keys → connect → connected/posting); Coach card (status, setup,
  history). tick writes `meta/jobs` (stravaKeys, stravaCid, coachToken) and coach writes `meta/coach` (ok/err).
  Strava posting is on by default (settings.strava.post === false turns it off).
- Today: "Turn on notifications" card in the APK until on or dismissed (settings.nag.push). Step goal (band.stepGoal).
- privacy.html now describes the coach (summaries sent to Claude).

## Done in v40 (2026-11-25)
- GitHub's scheduler runs tick.yml 6-12 h apart instead of every 30 min. Fix: an outside timer (cron-job.org) calls
  workflow_dispatch every 30 min with a fine-grained token (Actions read/write on this repo only); steps in `docs/timer.md`.
  The schedule stays as a backup; double runs are safe (reminder sent-log, stravaOut status, briefing exists check,
  concurrency group). The app warns in Me (Strava card, or Coach card if Strava isn't connected) when `meta/jobs.at`
  is 75+ min old, linking to docs/timer.md.

## Done in v41 (2026-11-25): redesign
- Approved design: claude.ai artifact "Locked In Redesign" (private canvas). Logo A6 "Big beat" (dumbbell whose bar is a
  heartbeat, lime-to-cyan spike, white plates, on #0B0F14); `native/make-icons.mjs` draws every icon from it, including
  `native/res/drawable/ic_stat_notify.xml`.
- Tokens: replaced in v47 (see "Done in v47"). Light and dark: `html[data-theme]`
  forces one, otherwise `prefers-color-scheme`. `settings.theme` 'auto'|'dark'|'light' (You > Appearance), mirrored in
  localStorage `lk-theme` (index.html sets data-theme before first paint). `applyTheme()` also sets Android status-bar
  icon colour via WorkoutNotifPlugin `bars({light})`. New v3 component styles are appended at the end of styles.css.
- Tabs (v47 order: Today · Food · Train · Body · You; `#fab` replaced by the shortcuts row). Old Progress split: Journey (`#journey`, from Today's "Day N" / chain; tabs chain|week|friends via
  `S.jtab`), Body (`bodyViewHTML`: band if on, weight, today's note, check-in, photos), Food (`foodHTML`: meals/daily,
  water, supplements, fasting, nutrients, calories), Train tab "Progress" (`S.trainTab='prog'`, muscles + rank).
  `progressParts(R)` builds the parts. `viewOf()` maps old `#progress`/`#me` links. `data-act="panel"` now goes to the
  screen (`goPanel`), the bottom panels are no longer opened.
- Today: header (date, Day N of 90, chain, You), day bar, day card (`ring4` four-goal ring, "N to go", hours left,
  band strip only when a band is connected), goal rows with direct actions (`goalsHTML`: log, +250, Start, Took them),
  Up next, coach card (only when on), notes, list.
- Optional extras (off by default): band (`settings.band.on`), coach (`settings.aiCoach`; tick's coach() returns early
  unless true; without a band the morning briefing comes at 07:30 instead of after band data), Strava, coach link.
  You groups: Your plan / Optional extras / App.
- Preview harness (not in the repo): scratchpad `harness/` serves the repo with Firebase stubbed by in-memory data
  (`fs.js`, options ?theme ?band ?coach ?lang=ar ?tracker) and screenshots with headless Edge (`shots.sh`).

## Done in v42 (2026-11-25): simpler Food
- Approved design: "Food v2" row on the redesign canvas. `mealsHTML` now = `foodSumHTML` (kcal left ring, protein bar,
  carbs/fat) + one row per meal (`.mrow2`) with one ✓ (`data-act="meal" data-v="plan"`, tap again to undo). Tapping the
  meal opens `openMealOpts(id)` (sheet scope 'mopts'): as planned, something different (swap → inline editor `.medit`),
  same as before (openCopy), free cheat meal (or turn it on), off-plan, not today (skip). Choices go through `mopt`,
  which closes the sheet and re-dispatches the existing `meal` action. `gramsField()` adds − / + (`gstep`) to every
  food editor (5 g steps, 10 g from 100 g, 50 ml for drinks).

## Reset rule (v43, on main)
Challenge: only a missed workout (training day) or off-plan food/extra resets to Day 1 (`evalDay().broke`). Eating less than
the plan, water and supplements don't reset; a closed day that didn't break counts toward the 90 (`dayHeld`). Tracker unchanged.

## Done in v44 (2026-11-28): Couch to 5K as a cardio option
- Spec `docs/couch-to-5k.md`, approved design canvas linked there. Plan table in core.js (`C25K_W`, `c25kParts(w,r)` adds the
  5-min warm-up/cool-down, `c25kStats`, `c25kCore` one-line text, `c25kNext`, `c25kDone`); all 27 sessions checked against
  the NHS page's listed totals on 2026-11-28 (weeks 6-9 included). Note NHS week 3 has no walk after the last run (25 min).
- train.js: `settings.train.cardio.program` 'stamina' (default, old `cardioBlock`) | 'c25k' | 'own'; `cardioOffer()` picks
  the block (summary sheet after a workout and `tr-cardio`). `settings.train.c25k` {week, run, where, gap, repeat, ask,
  log}. Run screen `#c25k` (overlay, z 27) + minimised bar `#c5mini`, state `RUN` in localStorage `lk-c25k` (survives a
  reload), timed by end timestamps. End early asks "Count this run?". A finished run pushes `day.stamina`
  `{mode:'Couch to 5K · W1 R1', min, kind:'easy', src:'finisher', t, c25k:{w,r}}` and advances; `c25kUndone()` moves the
  plan back (Undo on Run done, and `stamdel` in app.js). "Too hard" sets `repeat` (week's 3rd run: `ask` = that week, the
  prompt then offers "Repeat Week N?"). Android back minimises the run (`TR.runBack()`).
- APK: WorkoutService mode `run` gets the rest of the session (`segs` JSON: end, title, body, buzz) and switches/buzzes on its
  own with the screen off (partial wake lock, WAKE_LOCK added by patch-android); `runpause`, `rundone`. The open app buzzes
  itself (`cue`). Website: vibration + a notification at each switch when allowed; it can't time with the screen off.
- Tested in headless Edge with a stand-in app (scratchpad, not in the repo): 47 checks (picker, prompt, own cardio, timer
  switching by time, buzzes, pause, skip/back, minimise/back, end early yes/no, full run, done tiles, feel, plan, rest-day
  note, undo, week rollover + repeat offer, stamina unchanged, finished plan, reload). Not yet tried on the phone.
- v44.1 (Hassan couldn't find it before a workout): "Then: Couch to 5K · Week N · Run N · NN min" row at the bottom of
  Next in your plan (`c25kThen`, opens the 9 weeks), and a Couch to 5K card at the top of Train › Cardio (`c25kCardHTML`:
  progress, the next session, "Start a run now" for a day without the gym, "See the 9 weeks"; an offer card when not
  chosen). Fixed: the 0.8 s "show a left-over run" timer could hide a run started right after the app opened.
- Strava worker (v44 Strava, waiting on a Strava subscription) is in `git stash` on Hassan's WSL copy, not on GitHub. If it
  comes back: Couch to 5K entries should post as sport Run (`STV_SPORT` maps by mode).

## Done in v45 (2026-11-29): Recipes in Food
- Spec + what differed: `docs/recipes.md` (top section). `recipes.js` (engine + screens, `initRecipes(ctx)`, actions
  `rc-…`/`rcm-…` routed from app.js), `recipes-data.js` (60 everyday `MINE` + 15 `TREND`, items `[food, g, amount?, name?]`,
  macros computed from FOODS), ~50 ingredient foods added to data.js (onion, garlic, quinoa, wrap, pita, avocado…).
- Book: private only. `private/gorilla-fitness-recipe-book.pdf` → `private/book-src/book.py` (hand transcription, book
  macros as printed) → `~/.venvs/book/bin/python -I private/book-src/build.py` → `private/book/recipes.json` +
  `img/<id>.webp` (400 px). `native/build-www.mjs` copies `private/book/` to `www/book/` only if it exists; the app
  fetches `book/recipes.json` lazily and the website (404) shows "Your book is in the Android app". 101 recipes.
- View `recipes` (Food tab stays lit; `S.rc` {src, q, chips, more, id, lc, mt, meal}). Matching follows the plan: a meal's
  main food = the item giving most protein (most kcal for fruit), grouped in families (`FAM`); a recipe matches by its
  own main food, or fits = ±15% kcal and protein ≥85%. Book macros = printed + the change of any swapped food.
  Low carb rules `LOWC`; Use my Meal N = the plan's food and grams, oil capped at 3 g, low carb on if the meal has <15 g carbs.
- Cook it: planned meal → `{status:'swap', items:[item], rec}` (item `rec` = recipe id; ours are combo items with
  parts, book = one item at its printed numbers); no meal → an extra (off:false). Free extras: `settings.freeExtras`
  (default 6, editor in You › Meal plan) log `{…, off:false, free:true}`. Favourites `settings.recipeFav`; own recipes
  `users/{uid}/recipes/{id}`, own photos `users/{uid}/recipePhotos/{id}` {img dataURL ≤100 KB} (both in `SYNCED`).
- Tests (scratchpad, not in the repo): stand-in harness 41 checks (filters, tags, fit maths, swaps, logging + pillars
  clean, free extras, + Mine, website without book, Arabic) and the real index.html/app.js with Firebase replaced by
  in-memory stubs via an import map (15 checks). Not yet tried on the phone.
- v45.1 (Hassan asked for both): ingredients show a kitchen measure and grams together ("2¼ tsp · 10 g", "3 eggs · 150 g").
  `house(it)`: the recipe's own wording if it has one, else the food's `units` rounded to quarters (within 12%, 35% under
  5 g); foods weighed anyway (meat, fish, most vegetables) stay grams only. Units added for lemon juice, yogurts, herbs,
  spinach, lettuce, cottage cheese; avocado's unit is now "avocado" 160 g. Arabic keeps "2¼" left-to-right (LRI/PDI).
  "Fits my plan" and all matching read the plan for the day being edited, so a plan change shows at once.

## Done in v46 (2026-12-05): one session (lifting, then cardio), jump rope, the session summary
- Hassan asked: Finish after the lifts goes straight into the cardio, both in one session; Couch to 5K 3 days a week and
  jump rope the other 2, chosen per workout; a detailed, shareable summary better than Hevy's and Lyfta's.
- Cardio per workout: `routine.after` = 'main' (the cardio program: Couch to 5K / stamina / own) | 'rope' | 'none'. Not set:
  with Couch to 5K, runs and rope alternate down the plan (≤3 runs, so a rest day sits between runs), else 'main'
  (`afterOf`). Edited in Train › Cardio after lifting ("After each workout" rows, warns about back-to-back runs) and in
  each workout's ⋯ menu. A started workout can change it for today only: `wo.after` (also 'own'); `wo.cdSkip` = skipped.
- The session: the live workout ends with a "After lifting" card (what, minutes, run/walk bar, today's choice); the button
  says "Finish lifting, start cardio". `finishWorkout` → (update-workout question) → `afterLift` → `openCardioStep`
  ("<name>: now cardio": Lifting done + the block + "Something else today?" + Skip). Logging any cardio (run, rope, stamina,
  own) then opens the summary; the run/rope done screen has "See the full session".
- Jump rope: our own 8-week plan, 2 sessions a week (`ROPE_W`: 8×30 s on/30 off … 5×3 min/60 s), 2 min warm-up without the
  rope, 2 min cool-down. `settings.train.rope` {week, ses, log, ask, repeat}. Runs on the Couch to 5K run screen (`RUN.k =
  'rope'`: JUMP/REST, rounds, tips, same native notification). Day entry: `{mode:'Jump rope · W1 S1', min, kind:'intervals',
  src:'finisher', jump (s), rounds, rope:{w,s}}`; removing it moves the plan back (`c25kUndone`). Couch to 5K entries now
  also keep `run` (seconds run). Cardio tab has a jump rope card for other days.
- Summary (`summaryHTML`, full sheet): workout number, date and time span; one session bar (lifting amber, then the cardio's
  own run/walk or jump/rest parts as done); tiles time (lifting + cardio), volume (± % vs the same workout last time),
  sets/reps, records; records list with what each beat (heaviest weight, est. 1RM, best set kg×reps, most reps/longest hold);
  every exercise with all sets (W/D/F, best set outlined, RPE), tag vs last time or "First time"; cardio details; body map +
  sets per muscle for this session; strength rank and points gained; next time and its cardio; sticky Share / Done.
- Share (`openShare`/`cardCanvas`): canvas 1080×1920 (Story) or 1080×1350 (Post); Full workout or Big numbers; Dark, Light,
  My photo (picked on the phone, never uploaded, dark gradient over it) or See-through PNG (Hevy has this) for overlaying
  in Instagram/Snapchat. Arabic: labels via `trText`, mirrored layout, numbers isolated (FSI/PDI).
- Fix: the WebView has no Web Share API and ignores downloads, so share images never left the APK. `WorkoutNotif.shareImage`
  ({data base64, name, text, save}) opens Android's share sheet through the FileProvider, or saves to Pictures/Locked In
  (Android 10+). `TR.shareImage` is used by the session card and the old day, week and month cards in app.js.
- Tests (scratchpad): run5 in the real app, English 30 and Arabic 31 checks (cardio card, menu, live card, finish → step,
  rope timer, plan moves, summary contents, share variants, no untranslated text); Couch to 5K suites 48/10 and recipes
  42/15 still pass (only the known favicon 404). Not yet tried on the phone.

## Done in v46.1 (2026-12-05): treadmill speeds, electrolyte drinks, your own drink
- Treadmill speeds for Couch to 5K (only when "Where you run" = Treadmill): `c25k.spd` {e, w, r} in km/h (defaults 5.0 /
  5.5 / 7.5, steps of 0.5), always shown in km/h and mph. Set in Train › Cardio after lifting and in the run block; the run
  screen shows the current part's speed big with −/+ (saves for next time), "Treadmill to X" for the next part, and the
  notification title/body carry it. Incline 1% tip. Run entries keep `km` (worked out from the parts done × speeds) and
  `spd` {r, w}; done screen and summary show "About X km". After Easy / Too hard the done screen offers run speed ±0.5
  (a button, never automatic).
- Electrolyte drinks in Egyptian brands (`el_*`, drinks, count toward water, search "electrolytes"/"الكتروليت"): Powerade,
  Powerade Zero, Gatorade, Gatorade Zero, Prime Hydration, Liquid I.V., rehydration salts (Rehydran/Lohydran, WHO formula).
  No Egyptian label online: Gulf/UK or US labels, each with a "compare with your bottle" note.
- Food: corn starch added; "Hot chocolate, home-made" (Hassan's recipe: 1.5 tbsp cocoa, 0.5 tbsp corn starch, 250 ml
  full-fat milk = 192 kcal a mug; sugar/honey add-ins). New "☕ My own drink" in the food search: the recipe builder in drink
  mode (`SH.recipe.drink`): ingredients for one cup keep their tbsp/cup, live totals, saved as a drink with a "cup" unit.
  Recipe ingredients now keep their unit (su/sq) and drink flag.
- Tests (scratchpad h/spd.mjs 11/11 en+ar, h/drink.mjs 12/12 en+ar).

## Done in v47 (2026-12-07): redesign 2026 (docs/redesign-2026.md, Train option A)
- Step 0, the workout notification runs the workout (APK): `native/android/WorkoutQueue.java` (plain Java, unit-tested:
  scratchpad javatest/QueueTest 21/21) holds the rest of the workout. The app sends `queue` JSON with `show()` (`woQueue`/
  `nativeQ` in train.js: key "i:j", exercise, "Set 1 of 2", target with the effort note, kg, reps = last time at this
  weight else the low end, rest, hard, doneOnly for timed/cardio), hard sets done/total, name, t0, sound flags,
  undoKey. Done / Reps… (RemoteInput) / Skip set / +30 s / Skip rest / Undo set move the notification on by themselves;
  logs wait in the saved queue and reach the app live (event 'log'|'skipset'|'undo') or on resume (`drain`: logs, undone,
  mode, endAt, rest) and are applied with their tap time and `s.nf` ("from notification · check the reps" until edited).
  Rest keeps a partial wake lock to its end + 5 s; 3 short beeps for the last 3 s, a long one and a buzz (AudioTrack;
  headphones → sonification, else alarm stream when "Play on silent"); music ducks. JS beeps only on the website.
  State saved to SharedPreferences `lockin_wo_state` on every change, restored in onCreate, START_STICKY, stale after 4 h;
  swiped away → re-posted (delete intent). FOREGROUND_SERVICE_IMMEDIATE, progress bar, Android 16 ProgressStyle +
  requestPromotedOngoing (POST_PROMOTED_NOTIFICATIONS). Battery: Train settings "Keep workouts running in the
  background" (isIgnoringBatteryOptimizations, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS), a soft note once at the first workout
  (`t.battAsked`). New train settings: restSound, restLoud, beep3, remind60, rir, prog.
- Design system v4 (styles.css top; token names kept): light #EEF0F3 ground, white cards, ink #15171C; dark #0F1115 / #1A1D23.
  Colour only on data: --prot --carb --fat --water --train (--train-ink) --supp; calories = ink. --bad/--warn/--good are
  neutral now (no red anywhere; reds removed from CSS, JS canvases, coach.html; heat maps use a cyan scale). Instrument Sans
  (fonts/InstrumentSans-latin*.woff2, OFL, in the SW cache), big numbers `.bignum` font-stretch 80%; Arabic keeps
  Alexandria. Cards radius 20, no shadows. Content max-width 560. v47 component blocks are appended at the end.
- Nav: 5 labels with a 3 px ink bar. Shortcuts row `#scuts` above it per screen (`settings.shortcuts` {today, food, train,
  body}, ≤3; You › Shortcuts sheet `openScuts`); hidden during a live workout (`body.live`, tab bar hidden too) and runs.
- Today: header date + Day N (tracker: date only), week strip (Mon–Sun unless settings.weekStart; 4 bars), nutrition
  (`settings.kcalView` left|eaten; macro ranges = plan target ±7% or `settings.ranges`), water + supplements halves
  (`suppnext`: the next slot due), training card (`TR.todayInfo`), weight trend (`C.weightTrend` Holt smoothing over
  weigh-ins + check-ins; `settings.trend` 'goal' pulls the slope to the goal rate). Optional cards follow.
- Food: `timelineHTML` (TL_H 33 px/hour, `settings.timeline` {from,to} default 7–23), tiles stack without overlap, `t` on
  meals (`mealT`: set when logged within 2 h of the plan time, or dragged; kept on undo) and extras (`nowT`); recipe meals
  expand ("Show ingredients", `S.tlOpen`); drag an upcoming meal's grip (15-min snap, `day.meals[id].t` only); "Usual
  around now" (`usualNow`: ±45 min on 3+ of 14 days or yesterday; never off-plan/cheat); Log sheet "Copy from another day";
  meal sheet top row (macros, ★ → Daily one tap, Copy to…, Remove). Recipes button in the header.
- Train A: header plan · week, segment Plan · Cardio · Progress (Exercises, Calisthenics chips), week session chips,
  next workout card (dose + effort, last time, tip `planTip`), hard sets this week vs goal band (6–8 for lyfta2, else
  10–20), Couch to 5K card with km. Built-in plan `LYFTA_PLAN_2026` (`tr-lyfta2`, split 'lyfta2', `e.eff` per exercise).
  Progress › Levels (e1RM per muscle, 8 weeks). Live workout: current exercise card only (others in Coming up, `tr-jump`),
  Set/kg/Reps/✓, RIR chips (`s.rir`), `rirTip`, warm-ups fold (`S.wuOpen`), Skip today (`e.skipT`, struck in Coming up,
  not counted), dark rest bar (+30 s, Skip). Finish: plan changes with a switch each (`tr-updsw`, `applyChanges`).
- Couch to 5K: `c25k.spd` {r 8.0, w 5.5} (warm-up/cool-down at walk speed), run screen speed card (−0.5 −0.1 +0.1 +0.5) and
  distance card; distance from timestamps (`RUN.acc`, `RUN.mt`, `RUN.sp` log; booked at every switch/pause/skip/speed
  change; saved in lk-c25k). Done: distance, time, run/walk at speed, pace, "Treadmill says … → Use" (`kmSrc:'typed'`);
  `km` on the stamina entry and `c25k.log`; totals on Train and the 9-week plan. Check: W3R2 at 8.0/5.5 = 2.67 km.
- Body: trend weight, change/rate for 7/14/30/90 (`S.bodyN`), chart (trend line over weigh-in dots), "Trend uses",
  average calories/protein, band card (recovery, sleep + deep, HRV vs usual), 3 latest photos.
- Wording neutral: "Fresh start", "didn’t count", "reset" (no "missed"/"broke"). Arabic: RTL mirror works (week strip,
  timeline); ~230 v47 keys + patterns; keys with "5K" are written "{n}K".
- Tests (scratchpad h/): v47.mjs 43/43 in light, dark and tracker; run47.mjs 16/16 (2.67 km, speed change + pause + reload
  2.74, override, totals); shots47.mjs screenshots + Arabic untranslated scan; older suites updated to the new UI
  (run5 30+31, run 47/48 favicon only, run2 10, run3 42, run4 15, spd 10+10, drink 12+12).

## Done in v47.1 (2026-12-11): fixes from the phone
- Today's "Daily, one tap" card (`dailyCard`) shows every Daily item (it showed only the first 3, so new ones seemed not
  to be added), in the v47 style (no emoji, + / ✓ / ×2 circle), Edit → Food › Daily. Food › Daily rows restyled too.
- Timeline: when a tile sits lower to clear the one above, every later hour label moves with it (`YM` offset map) and the
  now line takes its own slot, so labels, tiles and the now line agree and nothing overlaps (gap 8 px).
- Share image and summary: km from the session's runs (Distance tile instead of Sets, the strip legend, "km ran" on the
  big-numbers card; summary Time tile "lifting + cardio · X km").
- Brands: `brands-off.js` (generated by scratchpad off/build.mjs from Open Food Facts, Egypt, sorted by scans; only labels
  whose kcal agree with P/C/F; per 100 g, servings, sodium/sugar/…; drinks count toward water) merged into BRANDS unless
  the barcode is already there. Danone HiPRO yogurt drinks added by hand (Carrefour Egypt label, 260 g = 187 kcal).
  OFF rate-limits anonymous searches (~10/min, 100 a page): the download needs a slow loop with retries.
- Edit / Delete your own foods (picked food view, `editfood`/`delfood`): label foods reopen `customForm` filled (`SH.cf.editId`),
  recipes and own drinks reopen the builder (`SH.recipe.editId`); saving keeps the same id. Recipes now store each
  ingredient's `per` (+ fid, unit); older ones (name + g only) are rebuilt from the food list by id or name. Delete is
  two-tap and writes the `{deleted:true}` tombstone. Logged days keep their own copy; favourites and Daily items take the
  new numbers (`foodChanged`).
- Light-mode fix: sheets sit on --bg, which equals --field in light, so search box, grey buttons and Quick add tiles were
  invisible. Inside `.sheet`, `--field` = --surface; sheet segmented controls are a well with an ink pill.
- Search order: Basics before Egyptian brands unless a query word is in a brand name (`brandQ` in `libMatches`), so
  "cacao"/"milk" show the plain food first and "danone"/"juhayna" the packs. BRANDS = 592 (537 from OFF, 2026-12-11;
  Cadbury, Pepsi, Teama still refused by OFF's rate limit, retry later).
- Tests (scratchpad h/): editf.mjs 16/16 (en/ar, light/dark); v47 43, run47 16, run5 30+31, daily 8, share 3, spd 10+10,
  drink 12+12, brand 9+9.

## Done in v47.2 (2026-12-12): coach link from the APK
- In the APK the page is https://localhost/, so `coachURL()` and the group invite built dead localhost links, "Send to
  coach" had no navigator.share, and "Open" (window.open) went nowhere. Now `siteBase()` = the live site (`SITE`) when
  NATIVE or on a local host; `shareText()` uses WorkoutNotif `shareText` (ACTION_SEND text/plain) in the APK, Web Share in
  browsers, else clipboard; `openLink()` uses WorkoutNotif `openUrl` (ACTION_VIEW, https only). Publishing to
  `shares/{token}` and coach.html were fine. Test: scratchpad h/coach.mjs 7/7 en+ar (link, share, open, publish, coach
  page renders the published doc).
- Coach page redesigned to design system v4 (coach.html styles only map its old variable names to the app's tokens:
  --good = training cyan "done", --gold = soft cyan "partly", --bad = grey "not done"). Header on the ground (name over
  a big "Day N of 90"), white cards radius 20, no shadows, Instrument Sans (Alexandria in Arabic), the app's line icons
  instead of emoji, calories in ink (off plan hollow, off target grey), protein mark violet, weight trend in ink. Wording
  neutral: "Water under goal", "Training not done", "Didn't count" (Arabic added). Screens: scratchpad h/coachshots.mjs
  <light|dark> <en|ar> [desktop] (full sample summary, red-colour scan).

## Next steps
1. Hassan: install the v47.1 APK (then the v47 checks below): a whole workout with the screen off and Spotify on, the phone on vibrate; swipe the
   notification; close the app from recents mid-rest. Then a Couch to 5K run on the treadmill (speeds, distance).
   Before: the v46.1 APK: set your treadmill speeds (Train › Cardio after lifting), make your hot chocolate with
   "☕ My own drink" if your milk differs. Then do a workout, Finish → cardio → summary → Share (try Save image and Instagram). Check the
   suggested run/rope split in Train › Cardio after lifting. Then the v45 Recipes and the v44 Couch to 5K run
   with the screen locked (buzzes at each switch?). Optional: free-licensed photos for our recipes (`img/recipes/`).
   Before: install the v42 APK (then switch on Coach in You > Optional extras if wanted).
   Earlier: install the v38 APK, turn on notifications (Me > Reminders), try a workout with the screen locked, allow
   Strava posting once, add the CLAUDE_CODE_OAUTH_TOKEN secret. Fix whatever the real phone shows.
2. Later: remote MCP connector (get_today, get_week_summary, log_note); release signing so updates install in place.

## Agent design rules (from the user)
Agents read daily summaries, never raw samples. Claude API calls never use a key inside the APK. Agents act on trends
against the user's own baseline, not single readings. Agents only advise; challenge reset rules stay in the app.
Hassan wears the band on the upper arm while lifting.
