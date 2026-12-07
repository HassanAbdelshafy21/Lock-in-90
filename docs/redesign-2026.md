# Redesign 2026 (MacroFactor-inspired) + Couch to 5K distance + 2026 low-volume plan

Approved design canvas: https://claude.ai/artifact/1VJwBQRf1fc1VNa7zhUogb ("Locked In · Redesign 2026").
Hassan chose **Train option A** (MacroFactor style). Option B (the Jeff Nippard chalkboard card) and the older
"Chalkboard training" canvas are NOT used; this file replaces docs/chalkboard-training.md.
Screens on the canvas: Today, Today dark, Food (timeline), Train A, Live workout, Couch to 5K run, Body.
Hassan said this is the last big design change for a while: build it carefully and completely.

## Why these choices (MacroFactor research, Dec 2026)
- Adherence-neutral: MacroFactor never shows red numbers, warnings or shaming when you go over. Locked In keeps its
  challenge (Day N of 90, the v43 reset rule) but every word and colour stays neutral: no red, no "failed"/"missed";
  over a target just shows the number. The reset itself is stated plainly once, where it happens (Journey).
- Week columns on the dashboard (their Nutrition & Targets widget), calories eaten ↔ left toggle that is remembered,
  a shortcuts toolbar above the tab bar, food as a 24-hour timeline instead of meal buckets, targets shown as ranges,
  trend charts with 7/14/30/90-day intervals and averages that follow the interval.

## Latest MacroFactor updates (Jan–Nov 2026), checked 2026-12-07
Sources: MacroFactor Monthly Jan–Nov 2026 and the 2026 Annual Report (Sept 2026). The canvas boards Food, Live workout
and Shortcuts show these. Build them as part of the screens above.
- **Food timeline (their Year 6 food-log plan):**
  - Recipe meals open inside the timeline. A tile with a recipe has "Show ingredients"; the timeline stretches below
    it, and the hours after it move down while it is open.
  - Hold and drag an upcoming meal to another time. It snaps to 15 min and changes that day only (`day.meals[id].t`).
    The plan's `m.time` is unchanged.
  - "Usual around now": a one-tap suggestion just under the now line. Look at the last 14 days for an item logged
    within ±45 min of now on ≥3 days, or yesterday's item at this time. Only items that did not break a day qualify:
    plan meals, free extras, `off:false`. Never suggest something that would reset the challenge. Log = the same item
    and grams at the current time. A "Copy from another day" row goes in the Log sheet.
  - The meal sheet (`openMealOpts`) gets a top row: macros of the item, then ★ favourite, Copy to…, Remove.
- **Shortcuts (their Nov 2025 revamp, the latest for this):** You › Shortcuts.
  - Choose up to 3 for the row from: Log food, Water, Weigh in, Supplements, Start workout, Couch to 5K run, Recipes,
    Note. Turning all off hides the row.
  - The first is the big ink button; colours follow the data colour.
  - `settings.shortcuts = {today:[…], food:[…], train:[…], body:[…]}`. Defaults: today [food, water, weigh],
    food [food, water], train [start], body [weigh].
- **Workouts (MacroFactor Workouts 2026):**
  - **RIR.** After a set is ticked, "How many more reps could you have done?" shows 0 1 2 3 4+, stored as `s.rir`.
    It is optional and can be turned off in Train settings (`settings.train.rir`, default on).
  - **Target in the dose line.** Show the target: "to failure (0 left)" or "stop 1–2 short".
  - **Tip rule.** The tip uses RIR. At the top of the range with RIR ≤ 1 → add weight. RIR ≥ 3 below the top → add
    weight now ("this set is too light"). Otherwise +1 rep.
  - **Progression order:** `settings.train.prog` 'weight' (default) | 'reps' (reps-first, as in their April update).
  - **Warm-ups fold away.** Once done, warm-ups fold into one line ("1 warm-up done · 25 kg × 10", Show/Hide).
  - **Skip for today.** The exercise menu gets "Skip today". The skip affects this workout only and is shown struck
    through with Undo in Coming up. Not counted as a missed workout.
  - **Plan changes.** The plan-change review at Finish (existing `structOf`/`diffOf`) lists each change ("Swapped X for
    Y", "+1 set on Z") with a switch per change before "Save to my plan" (their workout changelog).
  - **Lock-screen notification (APK).** Show the current set ("Set 2 of 2 · 42.5 kg × 8–12") with Set done, then the
    rest countdown, as now. New option "Rest alert even on silent" (off by default; alarm audio attributes).
  - **Train › Progress → "Levels".** Per-muscle strength from the existing e1RM/rank code, trend over 8 weeks; nothing
    new stored.
- **Weight trend v2 (their beta):** lower-lag trend, e.g. Holt double smoothing over weigh-ins, recalculated when an
  older weigh-in is added. Option in Body: "Trend uses: weigh-ins only (default) / weigh-ins + my goal rate"
  (`settings.trend`).
- **Layouts:** content max-width 560 px, centred, so landscape and tablets look right (their landscape update).
- **Left out on purpose:**
  - AI photo or menu logging, the label scanner, AI custom foods and Plate-Stack AI: each needs an AI key in the app,
    which the agent rules forbid.
  - Apple Watch / Wear OS.
  - The expenditure algorithm: the coach sets the plan.
  - Menstrual-cycle trend.

## Workout notification that runs the workout (APK) — build this first
Canvas board "Workout notification on the lock screen". Hassan wants to do the whole workout from the notification with
the screen off or while in another app. The notification must stay up, log a set, start the rest, say what's next,
and make a sound he can hear at the end of the rest.

What v38 already does (`native/android/WorkoutService.java`, `WorkoutActionReceiver.java`, `WorkoutNotifPlugin.java`):
- A foreground service with an ongoing notification and "✓ Set done" / "+30 s" / "Skip rest".
- A rest countdown drawn by Android (chronometer).
- Taps are queued when the app is dead.
- `appVisible` is set from onResume/onPause.

What is wrong or missing in it:
1. **Rest end can be late with the screen off.** Rest uses `Handler.postDelayed` with no wake lock (only `run` mode
   holds one), so the phone can sleep through it.
   → Hold the partial wake lock during `rest` too: from the start of the rest to its end plus 5 s, then release.
2. **Sound is easy to miss.** The alert plays the default notification ringtone, so it is silent when the phone is on
   vibrate or silent and lost under music.
   → Ship a short sound: 3 short beeps for the last 3 s, then a long beep, plus the existing buzz. Put it in
   `native/res/raw/` (generate it with a small script) or use `ToneGenerator`.
   → Audio: request transient focus with duck (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`) so music dips. Headphones
   connected → `USAGE_ASSISTANCE_SONIFICATION`, so it plays in his ears. No headphones + "Play on silent" on →
   `USAGE_ALARM`, so the speaker plays it even on vibrate/silent.
   → Settings in Train › Workout settings: Rest sound on/off, Play on silent (default off), Beep the last 3 seconds
   (default on), Reminder if I haven't started 60 s after rest (default on, one buzz only).
   → The native side always does the rest-end alert. The JS beep only plays on the website. This avoids double or
   missing sounds when the screen turns off with the app open.
3. **No "what's next" after a tap while the app sleeps.** After a tap from the notification it says "Set logged"
   until the WebView wakes. The JS is paused in the background, so the next set never arrives.
   → The JS sends the whole rest of the workout to `show()`: `queue` JSON
   `[{key, ex, set:'Set 1 of 2', target:'42.5 kg × 8–12 · to failure', kg, reps (last time at this weight, else
   low end), rest}]`, plus `hard` counts (done/total) and the workout name and start time. This works the same way as
   `segs` for runs.
   → On its own, the service:
     - Done → stores `{key, kg, reps, at}` in the SharedPreferences queue;
     - starts that set's rest and shows "Rest · Then: <next> · <target>";
     - at the end: "Go · <next>" with the sound;
     - Done again → the next set;
     - after the last set: "Workout done · Open to finish".
   → "Skip set" moves on without logging. "Undo set" (during rest) removes the last queued set.
   → When the app resumes, `drain()` applies the queued sets with their times. They are marked "from notification",
     and the app shows a small "check reps" hint on those sets until opened. The app then re-sends the queue (it may
     have changed: swaps, added sets).
4. **Typing the real reps.** Add a "Reps…" action with a `RemoteInput` (number). It logs the planned kg × the typed
   reps and starts the rest.
   → Actions per state: set = ✓ Done · Reps… · Skip set; rest = +30 s · Skip rest · Undo set; over = ✓ Done ·
   Reps… · +30 s.
   → Cardio minute cards and timed sets: Done only.
5. **It can be swiped away.** Android 14+ lets people swipe away foreground-service notifications.
   → Add `setDeleteIntent` → the receiver re-posts the notification while a workout is on.
   → Also `setForegroundServiceBehavior(FOREGROUND_SERVICE_IMMEDIATE)` and `setCategory(CATEGORY_WORKOUT)` if the
     SDK has it (else keep "workout").
6. **It disappears if Android kills the app.** The state lives in static fields and the service is
   `START_NOT_STICKY`.
   → Save the state (mode, title, body, endAt, queue, position, segs) to SharedPreferences on every change.
   → Restore it in `onCreate`; use `START_STICKY` while a workout or run is on.
   → Stale state (>4 h old) clears itself.
7. **Content.** Title "Machine Chest Press · Set 1 of 1". Text: the target + last time, then "Next: …".
   Header: "Locked In · Push · 32 min". Progress bar = hard sets done/total (`setProgress`). VISIBILITY_PUBLIC on the
   lock screen (already).
8. **Android 16+ Live Update (if the API is there).** Use `Notification.ProgressStyle` and
   `setRequestPromotedOngoing(true)` so it shows as a chip in the status bar, like MacroFactor's Live Activity.
   Check the Android 16 docs for the exact API and any permission. Fall back silently on older Android.
9. **Battery.** Some phones kill foreground services.
   → In Train › Workout settings show "Keep workouts running in the background", with the status from
   `isIgnoringBatteryOptimizations`. The button opens the battery settings (`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`,
   permission `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` in patch-android).
   → This is a soft suggestion shown once at the first workout, never forced.
10. **Notifications off.** If notifications are blocked (Android 13+), the first workout start asks once.

Couch to 5K runs use the same sound rules (2) and persistence (6). Keep `segs` as it is.

Tests:
- Unit tests for the queue logic: done → rest → over → done; skip; undo; reps typed; last set.
- Drain applies the right kg/reps/times.
- Stale-state clear.
- Website unchanged.
- On the phone (Hassan): screen off for a whole workout, Spotify playing, phone on vibrate, swipe the notification,
  close the app from recents mid-rest.

## Design system (replace the v41 tokens; keep the token names where they exist)
- Light first (default theme 'auto' still follows the phone); dark mode matches (see "Today dark" artboard).
- Light: ground `#EEF0F3`, cards `#FFFFFF`, chip/fields `#E6E9EE`/`#EEF0F3`, ink `#15171C`, muted `#5B616B`,
  hairline `#E1E4E9`, bar track `#ECEEF2`.
  Dark: ground `#0F1115`, cards `#1A1D23`, chip `#252931`, ink `#F1F2F4`, muted `#9AA1AC`, hairline/track `#2A2E36`.
- Colour only on data (light / dark): protein `#6D5BD0`/`#9B8CF2`, carbs `#D9921F`/`#F0B657`, fat `#1E9A8F`/`#43C2B6`,
  water `#3E7BEA`/`#6C9CF5`, training `#0E8FA8`/`#3BB7CF` (text on light `#0A6B7E`), supplements `#C9407F`/`#E57AAE`.
  Calories = ink. Soft fills: water `#E6EEFD`, supps `#FBE7F1`, training `#E3F2F5` (dark: `#1E2A44`, `#3A2032`, `#173840`).
  No other accent colours; no gradients; no shadows on cards. Check 4.5:1 contrast for every text colour used.
- Type: **Instrument Sans** (variable wdth 75-100, wght 400-700), self-hosted woff2 in `fonts/` and in the SW cache.
  Big numbers use `font-stretch: 75-85%`, weight 700, tabular figures. Arabic keeps Alexandria.
- Shapes: cards radius 20, buttons/fields 12-14, pills 999. Primary button = ink fill + card-colour text.
  Touch targets ≥ 44 px. Bottom nav: 5 tabs (Today · Food · Train · Body · You), active = bold label + 3 px ink bar.
- The old floating Log button (#fab) is replaced by the shortcuts row above the nav (per screen, see below).
- The logo/icons (A6 "Big beat") stay.

## Screens
### Today (artboard Today / Today dark)
Header: date line, "Day N of 90" (tap → Journey), avatar button (→ You). Tracker mode: no Day N, show the date only.
1. **Week strip** (7 columns, Mon-Sun): day letter, 4 thin bars (food ink, water, training, supplements) with height =
   share of that goal done (full bar = done, half-opacity when partial, training bar empty on rest days), date number.
   Tap a day → that day's view (same as the current day picker). Today has a filled background.
2. **Nutrition**: big number "Calories left" ↔ "Calories eaten" (tap flips; remember in `settings.kcalView`), "of N kcal".
   Three macro bars (protein, carbs, fat): grams eaten, fill, and the target as a range ("130–150 g"; from the plan's
   targets ±7%, or the coach's range if set). Over the range: bar full, number shown, no colour change.
3. **Water** and **Supplements** half cards: amount + one big action (+ 250 ml; "Took <next slot> ones").
4. **Training**: "Training · <routine>", "N exercises · about M min", the Couch to 5K line if chosen, Start button.
   Rest day: "Rest day" + next session. Done: "Done · N sets · M min" + View.
5. **Weight trend**: trend weight (7-day EWMA of weigh-ins), rate per week, 30-day sparkline. Tap → Body.
6. Existing optional cards keep their place below (coach card, band strip, notes, fasting row) restyled.
Shortcuts above nav: **Log food** (ink, opens the food search/log sheet at the current time), **Water** (+250),
**Weigh in**. Interactive details on the canvas.

### Food (artboard Food) — timeline
- Summary strip: kcal left (big) + protein/carbs/fat mini bars.
- 24-hour timeline (show 07:00-23:00 by default, scroll for the rest; `settings.timeline` {from, to}), hour labels every
  2 h, a "now" line on today. Plan meals sit at their `m.time` (fallback: spread evenly through the day); done meals are
  white tiles with a filled ✓, upcoming meals are dashed outline tiles with an empty ✓ (one tap = as planned, same as
  v42). Swapped meals show the recipe name + "New way of <plan meal>". Extras/free extras appear at the time logged
  (`t` saved on each extra/meal log), smaller, grey ✓. A thin violet bar on the left spans the eating window
  (first to last logged/planned food). Tapping a tile opens the existing `openMealOpts` sheet (all v42 + recipes options).
- Water, supplements, fasting, nutrients, calories sections stay below the timeline, restyled.
- Shortcuts: **Log something now** (adds an extra at the current time), **Water**. "Recipes" button in the header.

### Train (artboard Train A)
- Header: plan name · week number; "Train".
- Week sessions row (5 chips for a 5-day plan): today's session filled ink, others outline with weekday; done ones ✓.
- **Next workout card**: name, "N exercises · N hard sets", each exercise: name, dose ("2 × 6–10 · stop 1–2 short" /
  "· to failure"), last performance ("26 kg × 9"), and a progression tip ("try 26 × 10", "try 42.5", "same weight"):
  rule = all sets at the top of the range last time → +2.5 kg (dumbbells: next pair), else +1 rep. Start button.
- **Hard sets this week** per muscle: bar vs the goal band (6–8 for the 2026 plan; use the plan's own range).
- **Couch to 5K card** (if chosen): next session, runs done, total km, See plan.
- Cardio and Progress keep their content, restyled (segment control at the top of Train: Plan · Cardio · Progress).

### Live workout (artboard Live workout)
Header: minimise, routine name, "mm:ss · n of N hard sets", Finish. Thin cyan progress bar.
Current exercise card: "2 of 6", name, Swap, dose + last time line; set table (Set / kg / Reps / ✓) with grey filled
fields, ✓ turns cyan when done; the progression tip under it. "Coming up" list below (done ones grey).
Rest timer = dark bar pinned at the bottom: big countdown, "rest · then <next>", +30 s, Skip (same timer logic and the
APK notification as now).

### Couch to 5K run (artboard Couch to 5K run) + distance
- Phase pill (Run cyan / Walk blue / Warm-up, Cool-down grey), huge countdown, "then walk 3:00", 9-part segment bar,
  "elapsed of total". End top right; Pause (ink) + Skip at the bottom.
- **Treadmill speed → distance** (only when Where you run = Treadmill):
  speeds `settings.train.c25k.spd = { r: 8.0, w: 5.5 }` km/h (remembered; warm-up/cool-down use walk speed).
  Speed card: "Run speed / Walk speed" for the current part, −0.5 −0.1 +0.1 +0.5 (clamp 1-20); a change applies from that
  moment and is remembered. Distance card: "Distance so far X.XX km", "≈ Y.Y km at the end".
  Maths from timestamps, never ticks: keep `RUN.sp = [[t, kind, kmh], …]`; metres = Σ time spent at each speed ×
  kmh / 3.6; paused time excluded; saved in `lk-c25k`. APK: send the speeds with the notification segments so the
  body can show "Walk 1:30 · 1.2 km".
- Run done (existing screen, restyled): distance, time, running min at run speed, walking min at walk speed, run pace,
  "Treadmill says [ ] km → Use" to replace the estimate (`kmSrc:'typed'`). Outside runs: optional distance field.
- Save `km` (2 decimals) + `kmSrc 'est'|'typed'` on the `day.stamina` entry and `km` on the `c25k.log` entry; ending
  early ("Count this run?" yes) saves the distance so far. Totals on Run done, the Train card and the 9-week plan.
  Strava (if it comes back): sport Run, `distance = km*1000`.
  Check: W3R2 at 8.0/5.5 = 2.67 km.

### Body (artboard Body)
Header "Trends, not single days" / Body, Weigh in button.
Weight card: trend weight (big), change and rate for the range, chart = trend line (ink) over daily weigh-in dots (grey),
range control 7 / 14 / 30 / 90 days. Two half cards: average calories and average protein over the same range.
Band card (only when the band is on): recovery, sleep (+ deep), HRV vs usual range. Progress photos (3 latest + Add).
Check-in and notes stay below, restyled.

### You, Journey, sheets, setup
Restyle with the same system (cards, list rows with 44 px targets, neutral wording). Journey keeps the chain/week/friends
tabs; the chain uses ink for counted days and an outline for open days (no red for missed days; label "reset").

## Built-in plan "ULTIMATE PPL/UL · 2026 low volume"
Hassan's Lyfta ULTIMATE PPL/UL rebuilt with Jeff Nippard's 2025-26 approach: 1-2 hard working sets per exercise (last set
to failure on machines/cables/isolation; squats, RDLs, presses and pull-ups stop 1-2 reps short), seated leg curls,
stretch-friendly picks, pull-ups first. Same format and flow as `LYFTA_PLAN` / `tr-lyfta` (a "Use this program" card,
`split:'lyfta2'`); keep the old plan available. Cardio off in this plan (Couch to 5K covers it). IDs checked in ex/db.json.
```
const LYFTA_PLAN_2026 = [
  ['Push', null, [['Incline_Dumbbell_Press', 2, 6, 10], ['Leverage_Chest_Press', 1, 8, 12], ['Butterfly', 1, 10, 15, 'Pec Deck'],
    ['Cable_Seated_Lateral_Raise', 2, 10, 15], ['Cable_Rope_Overhead_Triceps_Extension', 2, 10, 15], ['Triceps_Pushdown', 1, 10, 15]]],
  ['Pull', null, [['Band_Assisted_Pull-Up', 2, 6, 10, 'Assisted or Weighted Pull-up'], ['Seated_Cable_Rows', 2, 8, 12],
    ['Straight-Arm_Pulldown', 1, 12, 15], ['Reverse_Machine_Flyes', 2, 12, 15], ['Incline_Dumbbell_Curl', 2, 8, 12], ['Hammer_Curls', 1, 10, 12]]],
  ['Legs', null, [['Smith_Machine_Squat', 2, 6, 10], ['Romanian_Deadlift', 2, 8, 10], ['Leg_Extensions', 2, 10, 15],
    ['Seated_Leg_Curl', 2, 10, 15], ['Standing_Calf_Raises', 2, 10, 15], ['Ab_Crunch_Machine', 2, 12, 15]]],
  ['Upper', null, [['Wide-Grip_Lat_Pulldown', 2, 8, 12], ['Dumbbell_Bench_Press', 2, 8, 12], ['Leverage_Iso_Row', 2, 8, 12],
    ['Dumbbell_Shoulder_Press', 1, 8, 12], ['Cable_Seated_Lateral_Raise', 2, 12, 15], ['Dumbbell_Bicep_Curl', 1, 10, 12],
    ['Triceps_Pushdown_-_Rope_Attachment', 1, 10, 15]]],
  ['Lower', null, [['Leg_Press', 2, 10, 15], ['Seated_Leg_Curl', 2, 10, 15], ['Barbell_Hip_Thrust', 2, 8, 12],
    ['Leg_Extensions', 1, 12, 15], ['Thigh_Adductor', 1, 12, 15], ['Seated_Calf_Raise', 2, 12, 15], ['Cable_Crunch', 2, 12, 15]]]
];
```
Per exercise store the effort note: compounds (squat, RDL, presses, pull-ups, rows) "stop 1–2 short", the rest "to failure";
show it in the dose line. "How to run it" note on the plan card: warm up 1-2 lighter sets on the first exercise of each
muscle; add weight when every set hits the top of the range; keep Couch to 5K runs away from the day after Legs.

## How to build it (order)
0. The workout notification section above (native, independent of the look; build and APK-test it first).
1. Tokens + fonts + nav + shortcuts row (remove #fab), light/dark. 2. Today. 3. Food timeline. 4. Train + live workout +
2026 plan. 5. Couch to 5K run + distance. 6. Body. 7. You/Journey/sheets/setup restyle. 8. Arabic (RTL mirror: week
strip and timeline flip; numbers stay LTR) and the tracker mode. Keep every data-act/test hook and data model; this is a
UI rebuild, not a data migration (only additions: `settings.kcalView`, `settings.timeline`, `settings.shortcuts`, `settings.trend`,
`settings.train.rir`/`prog`/`restLoud`, `s.rir`, `day.meals[id].t`, `c25k.spd`, `km`, `kmSrc`, `t` on logs, `split:'lyfta2'`).
Bump APP_VERSION + sw.js cache; README; CLAUDE.md "Done in vNN" (replace the v41 tokens section).
Tests: every tab in light/dark/Arabic/tracker; shortcuts on/off; recipe expand; drag a meal (that day only);
"Usual around now" never offers an off-plan item; RIR chips + tip rule; skip today; warm-up fold; week strip; kcal flip remembered; timeline placement + now line + ticks;
workout set ticking + rest bar + tip rule; C25K distance maths (W3R2 = 2.67 km, speed change mid-part, pause, reload),
treadmill override, km saved/totals/undo; Body ranges + averages; 2026 plan card; no red anywhere (grep for red hexes).
