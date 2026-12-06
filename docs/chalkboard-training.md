# Chalkboard training look + Couch to 5K distance + 2026 low-volume plan (not built yet)

Design (4 phone screens): https://claude.ai/artifact/6epYaZpoB7Egbb4tg6qRPb
1 Train › Today · 2 Live workout · 3 Couch to 5K run with treadmill speed → distance · 4 Run done with distance.
Inspired by a gym poster Hassan liked: off-white frame, huge black heading, charcoal board inside, typewriter list,
dashed separators, the current item in glowing yellow.

## 1. Chalkboard look (Train tab and Couch to 5K only)
Scope: everything under the Train tab (Today card, routine list, Plan, Cardio, Progress cards), the live workout screen and
its exercise cards, the finish summary, and the Couch to 5K card, run screen (`#c25k`, `#c5mini`), Run done and 9-week
plan. Today, Food, Body and You keep the current look.
- Put a class `chalk` on the Train view root and on the run overlay; all new rules are scoped under `.chalk` and appended
  at the end of styles.css. Tokens:
  `--ch-bg:#141516; --ch-paper:#F2F1EC; --ch-board:#3B3D40; --ch-ink:#EDEDEA; --ch-dim:#CFCFCB; --ch-line:#8B8C88;
   --ch-faint:#4A4C4F; --ch-hi:#FDE047;` (yellow glow: `text-shadow:0 0 10px rgba(253,224,71,.45)`).
- Fonts: **Archivo Black** (headings, buttons, uppercase: PUSH, START PUSH, RUN, END) and **Special Elite** (typewriter:
  exercise lists, sets, numbers). Self-host both in `fonts/` as woff2 (the APK works offline; both are open licences:
  Archivo Black OFL, Special Elite Apache 2.0) and add them to the service-worker cache list.
- Card = paper frame (padding 8px, radius 4px, big shadow) with the heading row (Archivo Black 30-34px + small muscle icon),
  then the charcoal board; rows are `N. Exercise` + `sets x reps` in Special Elite, separated by `2px dashed var(--ch-line)`.
  The exercise/part you're on is yellow with the glow. Secondary blocks (rest of workout, "Then: Couch to 5K") are dashed
  outline boxes on the dark background. Primary button: yellow block, Archivo Black. Secondary: paper block.
- Inputs (kg, reps): dashed outline boxes, Special Elite digits. ✓ button: paper, turns yellow when done.
- Arabic: Special Elite/Archivo Black have no Arabic letters. `:lang(ar)` (or `html[dir=rtl]`) keeps the same layout and
  colours but uses the app's Arabic font for words; digits stay in Special Elite.
- Light/dark: the chalkboard look is the same in both app themes.
- Setting: You › Appearance › "Training look": Chalkboard (default) / Standard (`settings.trainLook`).
- Keep every existing action, data-act and test hook; this is a skin plus small layout changes, not a rewrite.

## 2. Couch to 5K: treadmill speed → distance
Only when "Where you run" = Treadmill (`c25k.where === 'tm'`).
- Speeds: `settings.train.c25k.spd = { r: 8.0, w: 5.5 }` (km/h, remembered from the last run; first time: run 8.0, walk 5.5).
  Warm-up and cool-down use the walk speed.
- Run screen: a speed row for the current kind ("Run speed 8.0 km/h" / "Walk speed 5.5 km/h") with −0.5, −0.1, +0.1, +0.5
  (clamp 1-20). A change applies from that moment and is remembered for the next part of that kind and the next run.
  Show "Distance so far X.XX km" and "≈ Y.Y km at the end" (so far + remaining parts × their current speeds).
  The part list shows each part's speed; done parts "done ✓", current "now · 8.0".
- Maths from timestamps, not ticks (the run is timed by end timestamps and survives pause/reload/screen off):
  keep `RUN.sp = [[t, kind, kmh], …]` speed changes and compute metres = Σ over each part of
  (time spent in it at each speed) × kmh / 3.6. Paused time doesn't count. Save in `lk-c25k` with the rest of RUN.
- APK: send the current speeds with the notification segments so the notification body can show the estimated
  distance at each switch ("Walk 1:30 · 1.2 km"); the final number is always recomputed in JS from timestamps.
- Run done: Distance (big, yellow), Time, Running (min at run speed), Walking (min at walk speed), Run pace (min/km at the
  run speed). "Estimated from the speeds you set (speed × time of each part). If the treadmill shows something else,
  type it:" + "Treadmill says [ ] km" + USE → replaces the estimate (`kmSrc:'typed'`).
- Outside runs: no speed row; Run done offers an optional "Distance (km)" field (blank = none).
- Save: the `day.stamina` entry gets `km` (2 decimals) and `kmSrc: 'est'|'typed'`; the `c25k.log` entry gets `km`.
  Ending early ("Count this run?" yes) saves the distance done so far.
- Totals: "Couch to 5K so far: N km" on Run done, the Couch to 5K card and the 9-week plan; the plan lists km per finished run.
- Strava (if the worker comes back): post Couch to 5K entries as sport Run with `distance = km*1000`.

## 3. Built-in plan "ULTIMATE PPL/UL · 2026 low volume"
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
Show a short "How to run it" note on the card: warm up 1-2 lighter sets on the first exercise of each muscle; last set to
failure on machines/cables; squats/RDLs/presses/pull-ups 1-2 reps short; add weight when every set hits the top of the
range; keep Couch to 5K runs away from the day after Legs. The live workout shows "last set to failure" under isolation
exercises of this plan (design screen 2).

## Also
- Arabic for every new string; bump APP_VERSION + sw.js cache; README bullet; CLAUDE.md "Done in vNN".
- Tests: chalk class only on Train + run screens; Standard look switch; speed buttons and clamps; distance maths
  (W3R2 at 8.0/5.5 = 2.67 km; speed change mid-part; pause excluded; reload keeps it); treadmill override; outside run
  optional km; km saved in stamina + log; totals; undo removes km; 2026 plan card + Arabic.
