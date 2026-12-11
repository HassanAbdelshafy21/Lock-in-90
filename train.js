// Train v2: programs for gym, dumbbells or no equipment, a guided workout logger, cardio after lifting,
// and a library of 880+ exercises (free-exercise-db, public domain) with start/end photos.
import * as C from './core.js';
import * as PG from './program.js';
import { trText } from './i18n.js';

let X = null;                       // app context (state + helpers), set by initTrain
export function initTrain(ctx) {
  X = ctx;
  document.addEventListener('pointerdown', sortStart, { passive: false });
  document.addEventListener('pointermove', sortMove, { passive: false });
  document.addEventListener('pointerup', sortEnd); document.addEventListener('pointercancel', sortEnd);
}
const $ = id => document.getElementById(id);
const esc = s => X.esc(s);

/* ---------- exercise library ---------- */
let DB = null, dbP = null, HOW = null, howP = null;
export function loadDB() {
  if (DB) return Promise.resolve(DB);
  return dbP = dbP || fetch('ex/db.json').then(r => r.json()).then(a => {
    DB = { list: a.map(r => ({ id: r[0], name: r[1], eq: r[2], pm: r[3], sm: r[4], lv: r[5], cat: r[6], mech: r[7], img: r[8] })), by: {} };
    DB.list.forEach(e => DB.by[e.id] = e); X.draw(); return DB;
  }).catch(() => { dbP = null; return null; });
}
function loadHow() { return howP = howP || fetch('ex/howto.json').then(r => r.json()).then(j => HOW = j).catch(() => { howP = null; return null; }); }
const ex = id => { if (CX[id]) { const c = CX[id], ph = c.ph && DB && DB.by[c.ph]; return { id, name: c.name, eq: 'body only', pm: c.pm || [], sm: [], img: ph ? ph.img : 0, mech: 'compound', cat: 'strength', lv: 'i', cx: true }; } return (DB && DB.by[id]) || { id, name: ((X && X.S.settings && X.S.settings.train && (X.S.settings.train.custom || {})[id]) || {}).name || String(id).replace(/^x-/, '').replace(/[_-]/g, ' '), eq: '', pm: [], sm: [], img: 0 }; };
const img = (id, i) => `ex/${encodeURIComponent((CX[id] && CX[id].ph) || id)}-${i}.webp`;
const CX = {}; // calisthenics steps that have no entry of their own in the library (filled from PATHS below)

export const MUSCLES = ['chest', 'shoulders', 'lats', 'middle back', 'traps', 'biceps', 'triceps', 'forearms', 'abdominals', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'lower back', 'adductors', 'abductors', 'neck'];
const MUS_L = { 'chest': 'Chest', 'shoulders': 'Shoulders', 'lats': 'Lats', 'middle back': 'Middle back', 'traps': 'Traps', 'biceps': 'Biceps', 'triceps': 'Triceps', 'forearms': 'Forearms', 'abdominals': 'Abs', 'quadriceps': 'Quads', 'hamstrings': 'Hamstrings', 'glutes': 'Glutes', 'calves': 'Calves', 'lower back': 'Lower back', 'adductors': 'Inner thighs', 'abductors': 'Outer hips', 'neck': 'Neck' };
const EQ_L = { 'barbell': 'Barbell', 'dumbbell': 'Dumbbells', 'cable': 'Cable', 'machine': 'Machine', 'body only': 'Bodyweight', 'kettlebells': 'Kettlebell', 'bands': 'Bands', 'medicine ball': 'Medicine ball', 'exercise ball': 'Exercise ball', 'foam roll': 'Foam roller', 'e-z curl bar': 'EZ bar', 'other': 'Other', '': 'Bodyweight' };
const musL = m => MUS_L[m] || m, eqL = e => EQ_L[e || ''] || e;
const TIMED = new Set(['Plank', 'Side_Bridge', 'Push_Up_to_Side_Plank', 'Superman']);
const isTimed = id => TIMED.has(id) || !!(CX[id] && CX[id].hold);
const BW = e => !e.eq || e.eq === 'body only' || e.eq === 'other' && /Pull|Chin|Dip|Row/.test(e.id);

/* ---------- movement patterns: candidates for a full gym, dumbbells + bench, and no equipment ---------- */
const PAT = {
  squat: [['Barbell_Squat', 'Hack_Squat', 'Smith_Machine_Squat', 'Goblet_Squat'], ['Goblet_Squat', 'Dumbbell_Squat'], ['Bodyweight_Squat', 'Freehand_Jump_Squat']],
  legpress: [['Leg_Press', 'Hack_Squat', 'Smith_Machine_Squat'], ['Dumbbell_Step_Ups', 'Dumbbell_Squat'], ['Step-up_with_Knee_Raise', 'Bodyweight_Squat']],
  hinge: [['Romanian_Deadlift', 'Stiff-Legged_Dumbbell_Deadlift', 'Smith_Machine_Stiff-Legged_Deadlift'], ['Stiff-Legged_Dumbbell_Deadlift'], ['Single_Leg_Glute_Bridge', 'Hyperextensions_With_No_Hyperextension_Bench']],
  deadlift: [['Barbell_Deadlift', 'Trap_Bar_Deadlift', 'Romanian_Deadlift'], ['Stiff-Legged_Dumbbell_Deadlift'], ['Hyperextensions_With_No_Hyperextension_Bench', 'Single_Leg_Glute_Bridge']],
  lunge: [['Barbell_Walking_Lunge', 'Dumbbell_Lunges', 'Dumbbell_Rear_Lunge'], ['Dumbbell_Lunges', 'Dumbbell_Rear_Lunge', 'Dumbbell_Step_Ups'], ['Bodyweight_Walking_Lunge', 'Crossover_Reverse_Lunge']],
  hipthrust: [['Barbell_Hip_Thrust', 'Barbell_Glute_Bridge'], ['Single_Leg_Glute_Bridge'], ['Single_Leg_Glute_Bridge', 'Butt_Lift_Bridge']],
  legext: [['Leg_Extensions', 'Single-Leg_Leg_Extension'], [], []],
  legcurl: [['Lying_Leg_Curls', 'Seated_Leg_Curl', 'Standing_Leg_Curl'], [], ['Floor_Glute-Ham_Raise']],
  calf: [['Standing_Calf_Raises', 'Seated_Calf_Raise', 'Calf_Press_On_The_Leg_Press_Machine'], ['Standing_Dumbbell_Calf_Raise', 'Dumbbell_Seated_One-Leg_Calf_Raise'], ['Standing_Dumbbell_Calf_Raise']],
  hpush: [['Barbell_Bench_Press_-_Medium_Grip', 'Dumbbell_Bench_Press', 'Machine_Bench_Press', 'Smith_Machine_Bench_Press'], ['Dumbbell_Bench_Press'], ['Pushups', 'Push-Up_Wide', 'Incline_Push-Up']],
  incpush: [['Incline_Dumbbell_Press', 'Barbell_Incline_Bench_Press_-_Medium_Grip', 'Smith_Machine_Incline_Bench_Press'], ['Incline_Dumbbell_Press'], ['Decline_Push-Up', 'Push-Ups_With_Feet_Elevated']],
  dips: [['Dips_-_Chest_Version', 'Dip_Machine', 'Decline_Barbell_Bench_Press'], ['Decline_Dumbbell_Bench_Press'], ['Bench_Dips']],
  fly: [['Butterfly', 'Cable_Crossover', 'Dumbbell_Flyes', 'Low_Cable_Crossover'], ['Dumbbell_Flyes', 'Incline_Dumbbell_Flyes'], ['Push-Up_Wide']],
  vpush: [['Dumbbell_Shoulder_Press', 'Standing_Military_Press', 'Machine_Shoulder_Military_Press', 'Arnold_Dumbbell_Press'], ['Dumbbell_Shoulder_Press', 'Arnold_Dumbbell_Press'], ['Handstand_Push-Ups', 'Decline_Push-Up']],
  lateral: [['Side_Lateral_Raise', 'Cable_Seated_Lateral_Raise', 'Seated_Side_Lateral_Raise'], ['Side_Lateral_Raise', 'Seated_Side_Lateral_Raise'], ['Lateral_Raise_-_With_Bands']],
  frontraise: [['Front_Dumbbell_Raise', 'Front_Cable_Raise', 'Front_Plate_Raise'], ['Front_Dumbbell_Raise'], []],
  reardelt: [['Reverse_Machine_Flyes', 'Face_Pull', 'Cable_Rear_Delt_Fly'], ['Reverse_Flyes'], ['Back_Flyes_-_With_Bands']],
  vpull: [['Wide-Grip_Lat_Pulldown', 'Close-Grip_Front_Lat_Pulldown', 'Pullups', 'V-Bar_Pulldown'], ['One-Arm_Dumbbell_Row'], ['Pullups', 'Chin-Up', 'Inverted_Row']],
  hpull: [['Seated_Cable_Rows', 'Bent_Over_Barbell_Row', 'One-Arm_Dumbbell_Row', 'Leverage_Iso_Row', 'Lying_T-Bar_Row'], ['One-Arm_Dumbbell_Row', 'Bent_Over_Two-Dumbbell_Row'], ['Inverted_Row']],
  pullover: [['Straight-Arm_Pulldown', 'Rope_Straight-Arm_Pulldown', 'Bent-Arm_Dumbbell_Pullover'], ['Bent-Arm_Dumbbell_Pullover'], ['Superman']],
  shrug: [['Barbell_Shrug', 'Dumbbell_Shrug', 'Leverage_Shrug'], ['Dumbbell_Shrug'], []],
  biceps: [['Barbell_Curl', 'EZ-Bar_Curl', 'Preacher_Curl', 'Incline_Dumbbell_Curl'], ['Dumbbell_Bicep_Curl', 'Incline_Dumbbell_Curl'], ['Chin-Up']],
  hammer: [['Hammer_Curls', 'Cable_Hammer_Curls_-_Rope_Attachment', 'Concentration_Curls'], ['Hammer_Curls', 'Concentration_Curls'], []],
  triceps: [['Triceps_Pushdown_-_Rope_Attachment', 'Triceps_Pushdown', 'Triceps_Pushdown_-_V-Bar_Attachment'], ['Standing_Dumbbell_Triceps_Extension', 'Seated_Triceps_Press'], ['Bench_Dips', 'Push-Ups_-_Close_Triceps_Position']],
  triover: [['Cable_Rope_Overhead_Triceps_Extension', 'Lying_Triceps_Press', 'Close-Grip_Barbell_Bench_Press'], ['Seated_Triceps_Press'], ['Push-Ups_-_Close_Triceps_Position']],
  abs: [['Cable_Crunch', 'Hanging_Leg_Raise', 'Plank', 'Ab_Roller'], ['Plank', 'Reverse_Crunch'], ['Plank', 'Reverse_Crunch', 'Mountain_Climbers']]
};
const EQI = { gym: 0, db: 1, home: 2 };
const R_TPL = {
  FBA: ['Full body A', [['squat', 'main'], ['hpush', 'main'], ['hpull', 'acc'], ['hinge', 'acc'], ['lateral', 'iso'], ['abs', 'iso']]],
  FBB: ['Full body B', [['deadlift', 'main'], ['vpush', 'main'], ['vpull', 'acc'], ['lunge', 'acc'], ['biceps', 'iso'], ['triceps', 'iso']]],
  FBC: ['Full body C', [['legpress', 'acc'], ['incpush', 'acc'], ['hpull', 'acc', 1], ['legcurl', 'iso'], ['reardelt', 'iso'], ['calf', 'iso']]],
  UA: ['Upper A', [['hpush', 'main'], ['hpull', 'main'], ['vpush', 'acc'], ['vpull', 'acc'], ['lateral', 'iso'], ['biceps', 'iso'], ['triceps', 'iso']]],
  UB: ['Upper B', [['incpush', 'main'], ['vpull', 'main', 1], ['hpull', 'acc', 1], ['fly', 'iso'], ['reardelt', 'iso'], ['hammer', 'iso'], ['triover', 'iso']]],
  LA: ['Lower A', [['squat', 'main'], ['hinge', 'acc'], ['legext', 'iso'], ['legcurl', 'iso'], ['calf', 'iso'], ['abs', 'iso']]],
  LB: ['Lower B', [['deadlift', 'main'], ['lunge', 'acc'], ['hipthrust', 'acc'], ['legcurl', 'iso', 1], ['calf', 'iso', 1], ['abs', 'iso', 1]]],
  PUSH: ['Push', [['hpush', 'main'], ['incpush', 'acc'], ['vpush', 'acc'], ['lateral', 'iso'], ['fly', 'iso'], ['triceps', 'iso'], ['triover', 'iso']]],
  PULL: ['Pull', [['vpull', 'main'], ['hpull', 'acc'], ['hpull', 'acc', 1], ['pullover', 'iso'], ['reardelt', 'iso'], ['biceps', 'iso'], ['hammer', 'iso']]],
  LEGS: ['Legs', [['squat', 'main'], ['hinge', 'acc'], ['legpress', 'acc'], ['legcurl', 'iso'], ['legext', 'iso'], ['calf', 'iso'], ['abs', 'iso']]],
  PUSH2: ['Push B', [['incpush', 'main', 1], ['hpush', 'acc', 1], ['vpush', 'acc', 1], ['lateral', 'iso', 1], ['dips', 'acc'], ['triover', 'iso', 1]]],
  PULL2: ['Pull B', [['hpull', 'main', 1], ['vpull', 'acc', 1], ['shrug', 'iso'], ['reardelt', 'iso', 1], ['biceps', 'iso', 1], ['hammer', 'iso', 1]]],
  LEGS2: ['Legs B', [['deadlift', 'main'], ['legpress', 'acc', 1], ['lunge', 'acc'], ['hipthrust', 'acc'], ['legcurl', 'iso', 1], ['calf', 'iso', 1]]],
  CHEST: ['Chest day', [['hpush', 'main'], ['incpush', 'acc'], ['dips', 'acc'], ['fly', 'iso'], ['fly', 'iso', 1], ['triceps', 'iso']]],
  BACK: ['Back day', [['vpull', 'main'], ['hpull', 'acc'], ['hpull', 'acc', 1], ['pullover', 'iso'], ['shrug', 'iso'], ['biceps', 'iso']]],
  SHO: ['Shoulder day', [['vpush', 'main'], ['lateral', 'iso'], ['lateral', 'iso', 1], ['frontraise', 'iso'], ['reardelt', 'iso'], ['abs', 'iso']]],
  ARMS: ['Arm day', [['biceps', 'acc'], ['triceps', 'acc'], ['hammer', 'iso'], ['triover', 'iso'], ['biceps', 'iso', 1], ['triceps', 'iso', 1], ['abs', 'iso']]]
};
export const SPLITS = {
  fb2: { name: 'Full body, 2 days', days: 2, r: ['FBA', 'FBB'], why: 'Every muscle twice a week in two sessions. Best when time is short.' },
  fb3: { name: 'Full body, 3 days', days: 3, r: ['FBA', 'FBB', 'FBC'], why: 'The classic start: big lifts three times a week, easy to recover from.' },
  ppl3: { name: 'Push / Pull / Legs', days: 3, r: ['PUSH', 'PULL', 'LEGS'], why: 'Each session focuses on one movement type. Each muscle once a week.' },
  ul4: { name: 'Upper / Lower', days: 4, r: ['UA', 'LA', 'UB', 'LB'], why: 'Every muscle twice a week with room for more sets. Great second-year plan.' },
  pplul: { name: 'Push / Pull / Legs / Upper / Lower', days: 5, r: ['PUSH', 'PULL', 'LEGS', 'UA', 'LB'], why: 'Five days, most muscles twice a week.' },
  bro5: { name: 'Body-part split', days: 5, r: ['CHEST', 'BACK', 'SHO', 'LEGS', 'ARMS'], why: 'One body part per day, lots of volume each time. The common gym split.' },
  ppl6: { name: 'Push / Pull / Legs × 2', days: 6, r: ['PUSH', 'PULL', 'LEGS', 'PUSH2', 'PULL2', 'LEGS2'], why: 'Six days, every muscle twice a week. For people who love the gym.' }
};
export function recSplit(days, level) { return days <= 2 ? 'fb2' : days === 3 ? (level === 'new' ? 'fb3' : 'ppl3') : days === 4 ? 'ul4' : days === 5 ? 'pplul' : 'ppl6'; }
const DOSE = {
  muscle: { main: [3, 6, 10, 150], acc: [3, 8, 12, 120], iso: [3, 10, 15, 75] },
  strength: { main: [4, 4, 6, 180], acc: [3, 6, 10, 120], iso: [2, 10, 12, 75] },
  fat: { main: [3, 8, 12, 120], acc: [3, 10, 12, 90], iso: [3, 12, 15, 60] },
  fit: { main: [3, 8, 12, 120], acc: [3, 10, 15, 90], iso: [2, 12, 15, 60] }
};
export const GOALS = [['fat', 'Lose fat'], ['muscle', 'Build muscle'], ['strength', 'Get stronger'], ['fit', 'Get fit and healthy']];
export const LEVELS = [['new', 'New to the gym', 'Under 6 months'], ['some', 'Some experience', '6 months to 2 years'], ['exp', 'Experienced', 'Over 2 years']];
export const EQUIP = [['gym', 'Full gym', 'Machines, cables, barbells, dumbbells'], ['db', 'Dumbbells and a bench', 'Home or a small gym'], ['home', 'No equipment', 'Bodyweight only, anywhere']];
function buildRoutine(key, cfg) {
  const [name, slots] = R_TPL[key], used = new Set(), e = EQI[cfg.equip] ?? 0, dose = DOSE[cfg.goal] || DOSE.muscle, out = [];
  for (const [pat, kind, vi = 0] of slots) {
    const tiers = PAT[pat]; let cand = tiers[e].length ? tiers[e] : e === 2 ? [] : tiers[Math.min(2, e + 1)];
    const pool = cand.slice(vi % Math.max(1, cand.length)).concat(cand.slice(0, vi % Math.max(1, cand.length)));
    const id = pool.find(x => !used.has(x)); if (!id) continue; used.add(id);
    let [sets, lo, hi, rest] = dose[kind];
    if (cfg.level === 'new') sets = Math.min(sets, kind === 'iso' ? 2 : 3); else if (cfg.level === 'exp' && kind !== 'iso') sets += 1;
    if (isTimed(id)) { lo = 20; hi = 45; }
    out.push({ id, sets, lo, hi, rest });
  }
  return { id: key + '-' + Math.random().toString(36).slice(2, 6), name, ex: out };
}
export function makePlan(cfg) { const sp = SPLITS[cfg.split] || SPLITS.fb3; return sp.r.map(k => buildRoutine(k, cfg)); }
const WEEKDAYS = { 2: [0, 3], 3: [6, 1, 3], 4: [6, 0, 2, 3], 5: [6, 0, 1, 2, 3], 6: [6, 0, 1, 2, 3, 4] };

/* ---------- cardio after lifting ---------- */
export const CARDIO = [
  ['Walking_Treadmill', 'Incline walk', 'Treadmill at 8–12% incline, 5–6 km/h. Easy on the joints, burns well.'],
  ['Bicycling_Stationary', 'Bike', 'Moderate resistance, 80–90 pedal turns a minute.'],
  ['Elliptical_Trainer', 'Elliptical', 'Stand tall and push through your heels.'],
  ['Stairmaster', 'Stair climber', 'Slow and steady, hands off the rails.'],
  ['Rowing_Stationary', 'Rowing', 'Legs, then body, then arms.'],
  ['Jogging_Treadmill', 'Jog', 'Easy jog.'],
  ['Rope_Jumping', 'Jump rope', 'Rounds of 1 minute on, 30 seconds off.']
];
const CARDIO_KIND = { z2: 'Easy, steady (Zone 2)', int: 'Intervals: 30 s hard, 60 s easy' };
export function cardioDefault(goal) { return goal === 'fat' ? { on: true, min: 20, mode: 'Walking_Treadmill', kind: 'z2' } : goal === 'fit' ? { on: true, min: 15, mode: 'Bicycling_Stationary', kind: 'z2' } : { on: true, min: 10, mode: 'Bicycling_Stationary', kind: 'z2' }; }


/* ---------- the owner's own Lyfta program (ULTIMATE PPL/UL), offered only to the owner ---------- */
const LYFTA_PLAN = [
  ['Push 1', null, [['Dumbbell_Bench_Press', 3, 15, 15], ['Dumbbell_Shoulder_Press', 3, 12, 12, 'Seated Shoulder Press'], ['Dumbbell_Flyes', 3, 15, 15], ['Cable_Seated_Lateral_Raise', 3, 15, 15, 'Lever Lateral Raise'], ['Triceps_Pushdown', 3, 15, 15], ['Triceps_Pushdown_-_Rope_Attachment', 2, 12, 12, 'Single-Arm Rope Pushdown']]],
  ['Pull 1', null, [['Wide-Grip_Lat_Pulldown', 4, 15, 20], ['Leverage_Iso_Row', 3, 15, 15, 'Lever Narrow Grip Seated Row'], ['Straight-Arm_Pulldown', 3, 12, 15], ['Face_Pull', 3, 12, 15], ['Dumbbell_Bicep_Curl', 2, 12, 15, 'Biceps Curl'], ['One_Arm_Dumbbell_Preacher_Curl', 2, 15, 15, 'Dumbbell Preacher Curl'], ['Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench', 2, 25, 25, 'One-Arm Reverse Wrist Curl'], ['Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench', 2, 25, 25, 'One-Arm Wrist Curl']]],
  ['Leg 1', null, [['Smith_Machine_Squat', 4, 12, 15, 'Smith Full Squat'], ['Barbell_Full_Squat', 2, 5, 5, 'Barbell Pause Full Squat'], ['Romanian_Deadlift', 3, 10, 12], ['Bodyweight_Walking_Lunge', 2, 14, 14, 'Walking Lunge'], ['Seated_Leg_Curl', 2, 12, 12], ['Calf_Press_On_The_Leg_Press_Machine', 3, 25, 30], ['Ab_Crunch_Machine', 3, 20, 20, 'Lever Total Abdominal Crunch']]],
  ['Upper 1', null, [['Band_Assisted_Pull-Up', 3, 10, 12, 'Assisted Pull-up'], ['Incline_Dumbbell_Press', 3, 12, 15], ['Leverage_Iso_Row', 3, 12, 15, 'Lever Narrow Grip Seated Row'], ['Cable_Seated_Lateral_Raise', 3, 12, 12, 'Cable One-Arm Lateral Raise'], ['Dumbbell_Bicep_Curl', 3, 12, 12, 'Biceps Curl'], ['Triceps_Pushdown', 3, 12, 15]]],
  ['Lower', 'Stairmaster', [['Thigh_Adductor', 3, 25, 25, 'Lever Seated Hip Adduction'], ['Thigh_Abductor', 3, 20, 25, 'Lever Seated Hip Abduction'], ['Romanian_Deadlift', 3, 12, 12], ['Leg_Extensions', 3, 15, 15], ['Standing_Calf_Raises', 2, 20, 20], ['Ab_Crunch_Machine', 3, 20, 20, 'Lever Total Abdominal Crunch']]]
];
/* ULTIMATE PPL/UL · 2026 low volume (v47, docs/redesign-2026.md): Hassan's Lyfta plan rebuilt the Jeff Nippard 2025-26
   way: 1-2 hard working sets each, the last set to failure on machines, cables and isolation; squats, RDLs, presses,
   pull-ups and rows stop 1-2 reps short. Seated leg curls, stretch-friendly picks, pull-ups first. No cardio block in the
   workouts (Couch to 5K covers it). */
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
// compounds stop short; everything else goes to failure on the last set
const STOP_SHORT = new Set(['Incline_Dumbbell_Press', 'Band_Assisted_Pull-Up', 'Seated_Cable_Rows', 'Smith_Machine_Squat', 'Romanian_Deadlift', 'Dumbbell_Bench_Press', 'Leverage_Iso_Row', 'Dumbbell_Shoulder_Press']);
const effOf = id => STOP_SHORT.has(id) ? 'stop 1–2 short' : 'to failure';
function lyfta2Routines() { return LYFTA_PLAN_2026.map(([name, cd, list], i) => ({ id: 'L26-' + i + '-' + Math.random().toString(36).slice(2, 5), name, lyfta2: true, ...(cd ? { cd } : {}), ex: list.map(([id, sets, lo, hi, nm]) => ({ id, sets, lo, hi, eff: effOf(id), ...(nm ? { nm } : {}) })) })); }
// Train › Progress › Levels (v47): per muscle, your strongest lift's estimated 1-rep max now and its 8-week line
// (from the e1RM you already log; nothing new is stored). Weekly best, so one off day doesn't drag it down.
function levelsHTML() {
  const today = X.today(), ss = sessions(), weeks = 8, byG = {};
  ss.filter(k => k >= C.addDays(today, -weeks * 7 - 6)).forEach(k => { const w = X.S.days[k].wo; (w.ex || []).forEach(e => { if (e.cd) return; const g = MG[(ex(e.id).pm || [])[0]]; if (!g) return; const b = bestSet((e.sets || []).filter(z => z.done && z.kg)); if (!b) return; const wi = Math.floor(C.diffDays(k, today) / 7), v = e1rm(b); const G2 = byG[g] = byG[g] || {}; const E = G2[e.id] = G2[e.id] || { w: {} }; E.w[wi] = Math.max(E.w[wi] || 0, v); }); });
  const rows = Object.entries(byG).map(([g, exs]) => { const [id, E] = Object.entries(exs).sort((p, q) => Math.max(...Object.values(q[1].w)) - Math.max(...Object.values(p[1].w)))[0]; const pts = Array.from({ length: weeks }, (_, i) => E.w[weeks - 1 - i] || null); const now = pts.slice(-2).filter(Boolean).pop() || Math.max(...pts.filter(Boolean)), then = pts.find(Boolean); return { g, id, pts, now, d: now - then }; }).sort((p, q) => q.now - p.now);
  if (!rows.length) return `<section class="card lvl"><h3>Levels</h3><p class="hint">Finish a few workouts with weights and each muscle’s strength shows here, with its 8-week trend.</p></section>`;
  const spark = pts => { const v = pts.filter(Boolean), lo = Math.min(...v), hi = Math.max(...v), r = Math.max(1, hi - lo); let p = ''; pts.forEach((x, i) => { if (x) p += `${p ? ' ' : ''}${(i / (pts.length - 1) * 76 + 2).toFixed(1)},${(20 - (x - lo) / r * 16).toFixed(1)}`; }); return `<svg width="80" height="22" viewBox="0 0 80 22" aria-hidden="true"><polyline points="${p}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };
  return `<section class="card lvl" aria-label="Levels"><div class="hs-h"><span>Levels</span><span>est. 1-rep max · 8 weeks</span></div>${rows.map(r => `<div class="lvr"><span><b data-ar="${MG_AR[r.g] || ''}">${esc(r.g)}</b><small>${esc(ex(r.id).name)}</small></span>${spark(r.pts)}<span class="num lvv"><b>${Math.round(r.now)} kg</b><small class="${r.d > 0.5 ? 'up' : 'eq'}">${r.d > 0.5 ? '+' + Math.round(r.d) + ' kg' : r.d < -0.5 ? '−' + Math.round(-r.d) + ' kg' : 'steady'}</small></span></div>`).join('')}</section>`;
}
function plan2026Card() {
  const t = T() || {};
  if (!isOwner() || t.split === 'lyfta2') return '';
  return `<section class="card p26"><span class="tc-k">Built in · your Lyfta plan, 2026 way</span><h3>ULTIMATE PPL/UL · 2026 low volume</h3><p class="hint">Push, Pull, Legs, Upper, Lower. 1–2 hard sets per exercise: the last set to failure on machines, cables and small lifts; squats, RDLs, presses, pull-ups and rows stop 1–2 reps short.</p>
  <details class="sugd"><summary>How to run it</summary><p class="hint">Warm up with 1–2 lighter sets on the first exercise for each muscle. Add weight when every set hits the top of the range. Keep Couch to 5K runs away from the day after Legs. Your current plan stays under My plans.</p></details>
  <button class="btn primary block" data-act="tr-lyfta2">Use this program</button></section>`;
}
function lyftaRoutines() { return LYFTA_PLAN.map(([name, cd, list], i) => ({ id: 'LY' + i + '-' + Math.random().toString(36).slice(2, 5), name, lyfta: true, ...(cd ? { cd } : {}), ex: list.map(([id, sets, lo, hi, nm]) => ({ id, sets, lo, hi, ...(nm ? { nm } : {}) })) })); }

/* ---------- history ---------- */
const isW = s => s && s.t === 'w';
function sessions(before) { const S = X.S; return Object.keys(S.days).filter(k => S.days[k].wo && S.days[k].wo.ex && (S.days[k].wo.t1 || S.days[k].wo.imported) && (!before || k < before)).sort(); }
function hist(id, before) {
  const S = X.S, out = [];
  for (const k of sessions(before)) { const w = S.days[k].wo; (w.ex || []).filter(x => x.id === id).forEach(e => { const sets = (e.sets || []).filter(s => s.done && (s.r || s.kg)); if (sets.length) out.push({ date: k, sets, w }); }); }
  return out;
}
const e1rm = s => (s.kg || 0) * (1 + Math.min(s.r || 0, 30) / 30);
function bestSet(sets) { let b = null; sets.filter(s => !isW(s)).forEach(s => { if (!b || e1rm(s) > e1rm(b) + 1e-9 || (!s.kg && !b.kg && (s.r || 0) > (b.r || 0))) b = s; }); return b; }
function best(id, before) { return bestSet(hist(id, before).flatMap(h => h.sets)); }
const beats = (s, b) => !isW(s) && b && ((s.kg && e1rm(s) > e1rm(b) + 0.01) || (!s.kg && !b.kg && (s.r || 0) > (b.r || 0)));
const setTxt = s => s.kg ? `${C.round(s.kg, 2)}×${s.r || 0}` : `${s.r || 0}`;
const exName = e => (e && e.nm) || ex(e.id || e).name;
function suggest(e, x) {
  const h = hist(e.id, D()), last = h[h.length - 1]; if (!last) return '';
  const work = last.sets.filter(s => !isW(s)); if (!work.length) return '';
  const top = work.filter(s => s.kg).map(s => s.kg), w = top.length ? Math.max(...top) : 0, n = e.sets.filter(s => !isW(s)).length || work.length;
  const allTop = work.length >= n && work.slice(0, n).every(s => (s.r || 0) >= e.hi), easy = work.every(s => s.rpe && s.rpe <= 7);
  const inc = x.eq === 'dumbbell' || x.eq === 'kettlebells' ? 2 : /barbell|machine|cable|e-z/.test(x.eq) ? 2.5 : 0;
  if ((allTop || easy) && w && inc) return `Last time ${C.round(w, 2)} kg ${easy && !allTop ? 'felt easy' : 'hit the top of the range'}. Try ${C.round(w + inc, 2)} kg.`;
  if (allTop) return 'Last time you hit the top of the range. Add reps, slow the lowering, or add weight.';
  return `Last time: ${work.map(setTxt).join(', ')}. Beat it by one rep somewhere.`;
}
// records set in one workout (normal sets only, max 3 counted)
export function prCount(date) {
  const d = X.S.days[date], w = d && d.wo; if (!w || !w.ex || w.imported) return 0;
  let n = 0; w.ex.forEach(e => { const b0 = best(e.id, date), top = bestSet((e.sets || []).filter(s => s.done)); if (top && beats(top, b0)) n++; });
  return Math.min(3, n);
}

/* ---------- state helpers ---------- */
const T = () => X.S.settings.train;
const D = () => X.editDate();
const wo = () => { const d = X.S.days[D()]; return d && d.wo; };
const active = () => { const w = wo(); return w && !w.t1 && !w.imported ? w : null; };
export const hasActive = () => !!(X && X.S.settings && T() && active());
function nextRoutine() { const t = T(); if (!t || !t.routines || !t.routines.length) return null; return t.routines[(t.next || 0) % t.routines.length]; }
const thumb = (id, cls = '') => DB && !ex(id).img ? `<span class="exthumb none ${cls}" aria-hidden="true">${CX[id] ? '◇' : ''}</span>` : `<img class="exthumb ${cls}" src="${img(id, 0)}" alt="" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'">`;
const photos = id => { const x = ex(id); return x.img > 1 ? `<div class="exph" data-act="tr-flip"><img src="${img(id, 0)}" alt="${esc(x.name)}, start" decoding="async"><img class="b" src="${img(id, 1)}" alt="${esc(x.name)}, end" decoding="async"><span class="exph-l"><i></i><i></i></span></div>` : x.img ? `<div class="exph one"><img src="${img(id, 0)}" alt="${esc(x.name)}"></div>` : ''; };
const meta = x => [...x.pm.map(musL), eqL(x.eq)].filter(Boolean).join(' · ');
// rest: your setting for this exercise > your default > the plan's rest > by exercise type (big lifts 2 min, small ones 75 s)
const restFor = (id, e) => { if (e && e.restU) return e.rest || 0; const t = T() || {}; const v = (t.restBy || {})[id]; if (v != null) return v; if (id !== '*' && t.restDefault != null) return t.restDefault; if (e && e.rest) return e.rest; if (id === '*') return t.restDefault != null ? t.restDefault : 0; const x = DB && DB.by[id]; return x && x.mech === 'isolation' ? 75 : 120; };
const exf = id => (DB && DB.by[id]) || null;
const nLib = () => DB ? DB.list.length : 880;
const LEGACY_GEAR = { gym: PG.FULL_GYM, db: ['db', 'bench'], home: [] };
// where a workout happens: the plan's own place, or home when someone who trains in both picks Home today
function cfgOf(t, where) {
  t = t || {}; const both = t.place === 'both', home = where === 'home' && both;
  const gear = home ? (t.homeGear || []) : (t.gear || LEGACY_GEAR[t.equip] || PG.FULL_GYM);
  return { gear, ctx: home ? 'home' : (t.ctx || PG.ctxOf(gear)), wt: t.wt || {}, goal: t.goal || 'muscle', level: t.level || 'some', len: t.len || 60 };
}
const SPLN = k => ({ bro5: 'Body-part split', lyfta: 'ULTIMATE PPL/UL (from Lyfta)', lyfta2: 'ULTIMATE PPL/UL · 2026 low volume', ...Object.fromEntries(Object.entries(PG.SPLITS).map(([a, b]) => [a, b.name])) })[k] || 'Custom';
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;

/* ---------- plans: the active plan lives on settings.train; the others wait in t.shelf ("My plans") ---------- */
const PLAN_KEYS = ['routines', 'next', 'split', 'place', 'gear', 'homeGear', 'wt', 'ctx', 'equip', 'goal', 'level', 'days', 'len', 'planName', 'planId'];
const newId = p => p + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const planName = p => p.planName || (p.split === 'own' ? 'My plan' : SPLN(p.split));
const builtFor = p => !!(p.split && (PG.SPLITS[p.split] || p.split === 'lyfta' || p.split === 'lyfta2' || p.split === 'bro5'));
function shelve(t) {
  if (!t || !t.routines || !t.routines.length) return;
  const p = {}; PLAN_KEYS.forEach(k => { if (t[k] != null) p[k] = clone(t[k]); });
  p.planId = p.planId || newId('P'); p.planName = planName(t);
  t.shelf = [...(t.shelf || []).filter(x => x.planId !== p.planId), p];
}
function unshelve(t, id) {
  const sh = t.shelf || [], i = sh.findIndex(x => x.planId === id); if (i < 0) return false;
  const p = sh.splice(i, 1)[0]; PLAN_KEYS.forEach(k => delete t[k]); Object.assign(t, p); t.shelf = sh; return true;
}
const gL = c => `<span${c.g === 'back' ? ' data-ar="الضهر"' : ''}>${esc(c.label)}</span>`;
const nWk = n => n === 1 ? '1 workout' : `${n} workouts`;
const setsOf = r => (r.ex || []).reduce((a, e) => a + (+e.sets || 0), 0);
const mv = (arr, a, b) => { const [x] = arr.splice(a, 1); arr.splice(b, 0, x); };
// a routine exercise as a per-set plan [{t, kg, lo, hi}]; t: '' normal, 'w' warm-up, 'd' drop, 'f' to failure
const spOf = e => e.sp ? e.sp.map(x => ({ ...x })) : Array.from({ length: +e.sets || 3 }, () => ({ t: '', kg: null, lo: e.lo, hi: e.hi }));
function fromSp(e) { // keep sets/lo/hi in step with the per-set plan, and drop the plan when it adds nothing
  const sp = e.sp || [], work = sp.filter(x => x.t !== 'w'), f = work[0] || sp[0] || { lo: e.lo, hi: e.hi };
  e.sets = work.length || 1; e.lo = +f.lo || e.lo || 8; e.hi = Math.max(e.lo, +f.hi || e.lo);
  if (sp.every(x => !x.t && x.kg == null && +x.lo === e.lo && +x.hi === e.hi)) delete e.sp;
  return e;
}
function normSS(list) { // superset members must sit next to each other; lone or split-off members lose the link
  const seen = new Set();
  list.forEach((e, i) => { if (!e.ss) return; if (!(i > 0 && list[i - 1].ss === e.ss) && seen.has(e.ss)) delete e.ss; else seen.add(e.ss); });
  list.forEach((e, i) => { if (e.ss && !(list[i - 1] && list[i - 1].ss === e.ss) && !(list[i + 1] && list[i + 1].ss === e.ss)) delete e.ss; });
  return list;
}
// a logged workout as a plan workout
function routineFromWo(w, name) {
  return { id: newId('C-'), name: name || w.name || 'My workout', ex: w.ex.filter(e => e.sets.length).map(e => {
    const work = e.sets.filter(x => !isW(x)), rs = work.map(x => x.r).filter(Boolean), lo = rs.length ? Math.min(...rs) : (e.lo || 8), hi = rs.length ? Math.max(...rs) : (e.hi || 12);
    return { id: e.id, ...(e.nm ? { nm: e.nm } : {}), sets: work.length || e.sets.length, lo, hi: hi > lo ? hi : lo + 2, ...(e.ss ? { ss: e.ss } : {}) };
  }) };
}

/* Start buttons need a second tap within 3 s, so a workout never starts by accident */
let armT = null;
function armed(b, key) {
  const S = X.S;
  if (S.trArm === key) { S.trArm = null; clearTimeout(armT); return true; }
  S.trArm = key; clearTimeout(armT); X.buzz(8);
  const old = b && b.innerHTML;
  if (b) { b.classList.add('armed'); b.innerHTML = `<span>${b.classList.contains('small') ? 'Tap again' : 'Tap again to start'}</span><i class="armbar"></i>`; }
  armT = setTimeout(() => { if (S.trArm === key) S.trArm = null; if (b && b.isConnected) { b.classList.remove('armed'); b.innerHTML = old; } }, 3000);
  return false;
}

/* drag to reorder: any [data-sortk] list whose rows have data-si and a .hdl handle */
let drag = null;
function sortStart(ev) {
  const h = ev.target && ev.target.closest && ev.target.closest('.hdl'); if (!h) return;
  const item = h.closest('[data-si]'), list = item && item.closest('[data-sortk]'); if (!list) return;
  ev.preventDefault();
  const items = [...list.querySelectorAll('[data-si]')].filter(el => el.closest('[data-sortk]') === list);
  drag = { list, item, items, from: items.indexOf(item), to: items.indexOf(item), y0: ev.clientY, mids: items.map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; }) };
  item.classList.add('dragging'); try { h.setPointerCapture(ev.pointerId); } catch (e) { }
}
function sortMove(ev) {
  if (!drag) return; ev.preventDefault();
  const dy = ev.clientY - drag.y0; drag.item.style.transform = `translateY(${dy}px)`;
  const y = drag.mids[drag.from] + dy; drag.to = drag.mids.filter((m, k) => k !== drag.from && m < y).length;
  drag.items.forEach((el, k) => el.classList.toggle('dropat', k !== drag.from && ((drag.to > drag.from && k === drag.to) || (drag.to < drag.from && k === drag.to))));
}
function sortEnd() {
  if (!drag) return; const d = drag; drag = null;
  d.item.style.transform = ''; d.item.classList.remove('dragging'); d.items.forEach(el => el.classList.remove('dropat'));
  if (d.to !== d.from) sorted(d.list.dataset.sortk, d.from, d.to);
}
function sorted(k, a, b) {
  const S = X.S, t = T();
  if (k === 'plan') { const nx = nextRoutine(); mv(t.routines, a, b); if (nx) t.next = t.routines.indexOf(nx); X.saveSettings(); return X.draw(); }
  if (k === 'edit') { mv(S.trEdit.ex, a, b); normSS(S.trEdit.ex); return drawEdit(); }
  if (k === 'live') { const w = active(); if (!w) return; mv(w.ex, a, b); normSS(w.ex); X.saveDay(D()); openReorder(); return X.draw(); }
}
const isOwner = () => X.isOwner && X.isOwner();

/* ---------- views ---------- */
export function trainHTML() {
  loadDB();
  const def = !X.S.trainTab && CA() && C.trainType(X.S.settings, D()) === 'cali' && !(active() && !isCaliW(active())) ? 'cali' : 'wo';
  const tab = X.S.trainTab === 'stamina' || X.S.trainTab === 'cardio' ? 'cardio' : X.S.trainTab === 'lib' ? 'lib' : X.S.trainTab === 'cali' ? 'cali' : X.S.trainTab === 'prog' ? 'prog' : X.S.trainTab ? 'wo' : def;
  const t0 = T(), wk = X.S.settings.startDate ? Math.floor(C.diffDays(X.S.settings.startDate, X.today()) / 7) + 1 : 1;
  if (active() && (tab === 'wo' || tab === 'cali')) return liveHTML(active());
  let h = `<header class="th"><span class="th-d static"><small>${t0 && t0.routines ? `${esc(planName(t0))} · week ${wk}` : 'Your training'}</small><b>Train</b></span><span class="th-r">${rankChip()}</span></header>
  <div class="seg wide trtabs" role="tablist" aria-label="Train sections">${[['wo', 'Plan'], ['cardio', 'Cardio'], ['prog', 'Progress']].map(([k, l]) => `<button data-act="traintab" data-v="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>`;
  if (tab === 'wo' || tab === 'lib' || tab === 'cali') h += `<div class="trmore">${[['lib', 'Exercises'], ...(CA() || tab === 'cali' ? [['cali', 'Calisthenics']] : [['cali', 'Calisthenics']])].map(([k, l]) => `<button class="chipb" data-act="traintab" data-v="${tab === k ? 'wo' : k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>`;
  if (tab === 'cardio') return h + c25kCardHTML() + ropeCardHTML() + X.staminaHTML();
  if (tab === 'prog') return h + levelsHTML() + X.musclesView() + `<section class="card list2">${rankRow()}</section>`;
  if (tab === 'lib') return h + libHTML();
  if (tab === 'cali') return h + (active() ? liveHTML(active()) : caliTabHTML());
  if (!T() || !T().routines) return h + setupHTML();
  const a = active(); if (a) return h + liveHTML(a);
  return h + homeHTML();
}
function lyftaCard() { return plan2026Card() + lyftaCardOld(); }
function lyftaCardOld() { return isOwner() && !(T() && T().routines && T().routines.some(r => r.lyfta || r.lyfta2)) && !(T() && T().split === 'lyfta2') ? `<section class="card lyfta"><span class="sub">From your Lyfta</span><h3>ULTIMATE PPL/UL</h3><p class="hint">Push 1, Pull 1, Leg 1, Upper 1 and Lower, with your sets and reps, plus incline walk or stairs after each one.</p><button class="btn primary block" data-act="tr-lyfta">Use my program</button></section>` : ''; }
/* ---------- new plan: where, what you have, how heavy, goal, level, days, split ---------- */
const PLACES = [['gym', 'At a gym', 'Machines, cables, barbells, dumbbells'], ['home', 'At home', 'With what you have, even nothing'], ['both', 'Both', 'A gym plan, with a home version for the days you can’t go']];
const HOWS = [['own', '✍️', 'Build my own', 'Name it, add your own workouts and exercises. Nothing is decided for you.'],
  ['auto', '⚡', 'Build it for me', 'A few questions about your equipment, goal and days. Every workout stays editable after.'],
  ['tpl', '📋', 'Start from a template', 'Push · Pull · Legs, Upper · Lower, Full body, Arnold split, Bro split. Then change anything.'],
  ['past', '🔁', 'From a past workout', 'Pick a workout you logged here or imported from Lyfta or Hevy.']];
function wizSteps(w) {
  if (w.how === 'own') return ['how'];
  if (w.how === 'tpl' || w.how === 'past') return ['how', w.how];
  const home = w.place !== 'gym', g = w.gear || [], weights = home && (g.includes('db') || g.includes('bb') || g.includes('bands'));
  return ['how', 'place', ...(home ? ['gear'] : []), ...(weights ? ['weights'] : []), 'goal', 'level', 'days', 'split'];
}
function gearNotes(g) {
  const n = [];
  if ((g.includes('db') || g.includes('bb')) && !g.includes('bench')) n.push('No bench: presses become floor presses.');
  if (g.includes('bb') && !g.includes('rack')) n.push('No rack: squats use dumbbells or one leg at a time instead of a loaded barbell.');
  if (!g.includes('pullup') && !g.includes('cable') && !g.includes('machine')) n.push(g.includes('bands') ? 'No pull-up bar: your back gets rows and band pulldowns.' : 'No pull-up bar: your back gets rows.');
  if (!g.length) n.push('Nothing ticked: bodyweight only. Add bands or dumbbells later for more choice.');
  return n;
}
function setupHTML() {
  const w = X.S.trWiz = X.S.trWiz || { step: 0, how: 'auto', tpl: 'fb3', place: 'gym', gear: [...PG.PRESETS.home], wt: { db: 20, dbAdj: true, bb: 60, bands: ['l', 'm', 'h'], anchor: 'door' }, goal: 'muscle', level: 'some', days: 3, len: 60 };
  const steps = wizSteps(w), k = steps[Math.min(w.step, steps.length - 1)], g = w.gear || [];
  const opt = (key, v, label, sub) => `<button class="opt" data-act="tr-wiz" data-v="${key}:${v}" aria-pressed="${String(w[key]) === String(v)}"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
  let q = '', body = '', sub = '';
  if (k === 'how') { q = 'How do you want to build your plan?'; body = HOWS.map(([v, ic, l, d]) => `<button class="opt how" data-act="tr-wiz" data-v="how:${v}" aria-pressed="${w.how === v}"><span class="em">${ic}</span><span><b>${esc(l)}</b><small>${esc(d)}</small></span></button>`).join(''); }
  else if (k === 'tpl') { q = 'Pick a template'; sub = T() && T().gear ? 'Built with the equipment from your last plan. You can change every exercise after.' : 'Built for a full gym. You can change every exercise after.'; body = PG.TEMPLATES.map(([v, l, r, d]) => opt('tpl', v, l, d)).join(''); }
  else if (k === 'past') {
    const ss = sessions().slice(-30).reverse(); q = 'Pick a workout you did'; sub = 'It becomes the first workout in your new plan. You can add more after.';
    if (ss.length && !w.past) w.past = ss[0];
    body = ss.length ? ss.map(k2 => { const w2 = X.S.days[k2].wo; return opt('past', k2, `${w2.name} · ${X.fmt(k2)}`, `${w2.ex.length} exercises · ${woSummary(w2)}`); }).join('') : '<p class="hint">No logged workouts yet. Log one, or import your history from Lyfta or Hevy first.</p>';
  }
  else if (k === 'place') { q = 'Where do you train?'; body = PLACES.map(([v, l, d]) => opt('place', v, l, d)).join(''); }
  else if (k === 'gear') {
    q = w.place === 'both' ? 'What do you have at home?' : 'What do you have?'; sub = 'Pick everything you can use. Bodyweight is always included.';
    body = `<div class="gpre">${[['gym', '🏋️ Full gym'], ['home', '🏠 Home basics'], ['none', '✋ Nothing']].map(([v, l]) => `<button data-act="tr-gpre" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="geq">${PG.GEAR.map(([v, l, d, ic]) => `<button data-act="tr-gear" data-v="${v}" aria-pressed="${g.includes(v)}"><span class="em">${ic}</span><b>${esc(l)}</b><small>${esc(d)}</small></button>`).join('')}</div>
    ${gearNotes(g).map(t => `<p class="gnote">${esc(t)}</p>`).join('')}`;
  } else if (k === 'weights') {
    q = 'How heavy can you go?'; sub = 'So the plan knows when you’ve outgrown a weight.';
    const wt = w.wt;
    body = `${g.includes('db') ? `<div class="wrow"><b>Dumbbells</b><div class="seg"><button data-act="tr-wt" data-v="dbAdj:1" aria-pressed="${!!wt.dbAdj}">Adjustable</button><button data-act="tr-wt" data-v="dbAdj:0" aria-pressed="${!wt.dbAdj}">Fixed pairs</button></div></div>
      <label class="wrow"><span>Heaviest, each</span><span class="kgin"><input class="in num" type="number" inputmode="decimal" min="1" max="80" step="0.5" data-trwt="db" value="${wt.db || ''}"> kg</span></label>` : ''}
      ${g.includes('bb') ? `<label class="wrow"><span>Barbell with all plates</span><span class="kgin"><input class="in num" type="number" inputmode="decimal" min="10" max="300" step="2.5" data-trwt="bb" value="${wt.bb || ''}"> kg</span></label>` : ''}
      ${g.includes('bands') ? `<p class="hint" style="margin:12px 0 6px;font-weight:700;color:var(--ink)">Bands you own</p><div class="bands">${[['l', 'Light', '#F2D24B'], ['m', 'Medium', '#D9921F'], ['h', 'Heavy', '#3E434B'], ['x', 'X-heavy', '#14213D']].map(([v, l, c]) => `<button data-act="tr-band" data-v="${v}" aria-pressed="${(wt.bands || []).includes(v)}"><i style="background:${c}"></i>${l}</button>`).join('')}</div>
      <p class="hint" style="margin:12px 0 6px;font-weight:700;color:var(--ink)">Where can you anchor a band?</p><div class="seg wide">${[['door', 'Door anchor'], ['post', 'Post or rack'], ['none', 'Nowhere']].map(([v, l]) => `<button data-act="tr-wt" data-v="anchor:${v}" aria-pressed="${wt.anchor === v}">${l}</button>`).join('')}</div>` : ''}
      ${g.includes('db') && wt.db && wt.db < 24 ? `<p class="gnote ok">With ${wt.db} kg dumbbells, leg exercises start one leg at a time, so the weight is enough to make sets hard.</p>` : ''}`;
  } else if (k === 'goal') { q = 'What’s your main goal?'; body = GOALS.map(([v, l]) => opt('goal', v, l)).join(''); }
  else if (k === 'level') { q = 'How much experience?'; body = LEVELS.map(([v, l, d]) => opt('level', v, l, d)).join(''); }
  else if (k === 'days') {
    q = 'How many days a week?';
    body = `<div class="daysel">${[2, 3, 4, 5, 6].map(n => `<button data-act="tr-wiz" data-v="days:${n}" aria-pressed="${w.days === n}">${n}</button>`).join('')}</div><p class="hint">Pick what you can keep up every week, not your best week.</p>
    <p class="hint" style="margin:14px 0 6px;font-weight:700;color:var(--ink)">Each session about</p><div class="daysel three">${[45, 60, 75].map(n => `<button data-act="tr-wiz" data-v="len:${n}" aria-pressed="${w.len === n}">${n} min</button>`).join('')}</div>`;
  } else {
    q = 'Your split'; if (!w.split || PG.SPLITS[w.split].days !== w.days) w.split = PG.recSplit(w.days);
    body = PG.splitsFor(w.days).map(sk => { const sp = PG.SPLITS[sk], rec = sk === PG.recSplit(w.days); return `<button class="opt" data-act="tr-wiz" data-v="split:${sk}" aria-pressed="${w.split === sk}"><b>${esc(sp.name)} ${rec ? '<i class="tag ok">Recommended</i>' : sp.once ? '<i class="tag warn">Once a week each</i>' : ''}</b><small>${esc(sp.why)}</small>${rec ? `<span class="wkd">${sp.r.map((r, i) => `<i class="c${i % 3}">${esc(PG.R_TPL[r][0].replace(/^(Full body|Upper|Lower) /, '').replace(/^(Push|Pull|Legs)( B)?$/, (m) => m))}</i>`).join('')}</span>` : ''}</button>`; }).join('')
      + `<p class="hint" style="margin-top:10px">Why: training each muscle at least twice a week and about 10+ hard sets per muscle per week matter more than the split’s name.</p>`;
  }
  return (w.step === 0 ? lyftaCard() : '') + `<section class="card trsetup"><span class="sub">New plan · step ${w.step + 1} of ${steps.length}</span><h3>${esc(q)}</h3>${sub ? `<p class="hint">${esc(sub)}</p>` : ''}<div class="wzbar">${steps.map((_, i) => `<i class="${i <= w.step ? 'on' : ''}"></i>`).join('')}</div><div class="opts">${body}</div>
  <div class="row">${w.step ? `<button class="btn ghost" data-act="tr-wizback">Back</button>` : T() && (T().shelf || []).length ? `<button class="btn ghost" data-act="tr-wizcancel">Cancel</button>` : ''}${w.step < steps.length - 1 ? `<button class="btn primary grow" data-act="tr-wiznext">Next</button>` : `<button class="btn primary grow" data-act="tr-wizdone"${k === 'past' && !w.past ? ' disabled' : ''}>Create my plan</button>`}</div></section>
  <p class="hint center">Exercises and photos: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">free-exercise-db</a> (public domain). Band exercises drawn for Locked In.</p>`;
}
function rngTxt(e) { return `${e.sets} × ${e.lo === e.hi ? e.lo : e.lo + '–' + e.hi}${isTimed(e.id) ? ' s' : ''}`; }
function routineList(r, cfg) {
  const t = T() || {}; cfg = cfg || cfgOf(t);
  return `<div class="exlist">${r.ex.map((e, i) => { const link = e.ss && r.ex[i + 1] && r.ex[i + 1].ss === e.ss, alts = DB && e.pat ? PG.quickAlts(e.pat, e.id, cfg.gear, cfg.ctx, exf) : [];
    return `<div class="exrow${e.ss ? ' ssr' : ''}">${thumb(e.id)}<span><b>${esc(exName(e))}${DB && e.pat ? ` <i class="eqb">${PG.eqTag(e.id, exf)}</i>` : ''}${e.cue ? ` <i class="cue">${esc(e.cue)}</i>` : ''}</b><small>${rngTxt(e)}${link ? ' · paired with the next one' : ''}</small>${alts.length ? `<small class="alts">Or: ${alts.map(a => esc(ex(a).name)).join(' · ')}</small>` : ''}</span></div>`; }).join('')}</div>`;
}
// minutes a workout takes: each set ~40 s of work plus its rest (paired sets rest once)
function estMin(r) { let s = 0; (r.ex || []).forEach(e => { s += (+e.sets || 0) * (40 + (e.ss && !e.rest ? 0 : restFor(e.id, e))); }); return Math.max(10, Math.round(s / 60 / 5) * 5); }
// days since each muscle group was last trained, from finished workouts
function groupLast() {
  const out = {}; const G = { chest: 'chest', lats: 'back', 'middle back': 'back', shoulders: 'shoulders', biceps: 'biceps', triceps: 'triceps', quadriceps: 'quads', hamstrings: 'hamstrings', glutes: 'glutes', calves: 'calves', abdominals: 'abs' };
  for (const k of sessions()) (X.S.days[k].wo.ex || []).forEach(e => { if (!(e.sets || []).some(s => s.done && !isW(s))) return; const x = ex(e.id); (x.pm || []).forEach(m => { const g = G[m]; if (g && (!out[g] || out[g] < k)) out[g] = k; }); });
  return out;
}
function readiness(r, last) {
  const cov = DB ? PG.coverage([r], exf).filter(c => c.sets >= 3).sort((a, b) => b.sets - a.sets).slice(0, 3) : [];
  if (!cov.length) return '';
  const t = X.today(), ds = cov.map(c => ({ c, d: last[c.g] ? C.diffDays(last[c.g], t) : null }));
  const recent = ds.filter(x => x.d != null && x.d <= 1).sort((a, b) => a.d - b.d)[0];
  if (recent) return `<i class="rdy y">${esc(recent.c.label)} trained ${recent.d === 0 ? 'today' : 'yesterday'}</i>`;
  const known = ds.filter(x => x.d != null).map(x => x.d), m = known.length ? Math.min(...known) : null;
  return `<i class="rdy g">Fresh${m != null ? ` · last trained ${m} days ago` : ''}</i>`;
}
function coverageHTML(t) {
  if (!DB) return '';
  const cov = PG.coverage(t.routines, exf), low = cov.filter(c => c.low);
  return `<div class="cov"><span class="sub">Hard sets per week · green zone 10–20 · “3×” = trained on 3 days</span>${cov.map(c => `<div class="covr">${gL(c)}<span class="covb"><u></u><i class="${c.low ? 'lo' : ''}" style="width:${Math.min(100, c.sets / 30 * 100)}%"></i></span><em class="num${c.low ? ' lo' : ''}">${c.sets}<small>${c.days}×${c.low ? ' · low' : ''}</small></em></div>`).join('')}
  ${low.map(c => `<button class="btn block small" data-act="tr-fix" data-v="${c.g}">+ Add 2 sets for ${esc(c.label.toLowerCase())}</button>`).join('')}
  <p class="hint">Sets that hit a muscle indirectly (rows for biceps, presses for triceps) count as half.</p></div>`;
}
/* ---------- Train A (v47, artboard "Train (chosen: option A)") ---------- */
const EFF = e => e.eff ? ` · <span>${e.eff}</span>` : '';
const incOf = x => x.eq === 'dumbbell' || x.eq === 'kettlebells' ? 2 : /barbell|machine|cable|e-z/.test(x.eq) ? 2.5 : 0;
// last time's limiting set (heaviest weight, fewest reps at it) and the next step: every set at the top → more weight
// (dumbbells: the next pair), else one more rep. Reps left (RIR) tunes it: 3+ left below the top → more weight now.
function planTip(e) {
  const x = ex(e.id), last = hist(e.id, D()).pop(); if (!last) return { last: '', tip: 'first time', c: 'mute' };
  const work = last.sets.filter(z => !isW(z)); if (!work.length) return { last: '', tip: '', c: 'mute' };
  const timed = isTimed(e.id), top = Math.max(...work.map(z => z.kg || 0)), atTop = work.filter(z => (z.kg || 0) === top), lim = atTop.reduce((m, z) => (z.r || 0) < (m.r || 0) ? z : m, atTop[0]);
  const lastTxt = top ? `${C.round(top, 2)} kg × ${lim.r || 0}` : `${lim.r || 0}${timed ? ' s' : ' reps'}`;
  const allTop = work.every(z => (z.r || 0) >= e.hi), easy = work.some(z => z.rir != null && z.rir >= 3 && (z.r || 0) < e.hi), inc = incOf(x), prog = (T() || {}).prog;
  if (top && inc && (allTop || (easy && prog !== 'reps'))) return { last: lastTxt, tip: `try ${C.round(top + inc, 2)}`, c: 'up' };
  if ((lim.r || 0) < e.hi) return { last: lastTxt, tip: top ? `try ${C.round(top, 2)} × ${(lim.r || 0) + 1}` : `try ${(lim.r || 0) + 1}`, c: 'up' };
  return { last: lastTxt, tip: 'same weight', c: 'mute' };
}
// this week's sessions: done ones (✓, their day), then the plan's next ones on the coming training days
function weekSessions(t) {
  const today = X.today(), st = X.S.settings, ws = C.myWeekStart(st, today), out = [], R = t.routines || [];
  for (let i = 0; i < 7; i++) { const dt = C.addDays(ws, i); if (dt >= today) break; const w = X.S.days[dt] && X.S.days[dt].wo; if (w && w.t1 && !w.imported) out.push({ name: w.name, sub: C.DAYNAMES[C.weekday(dt)].slice(0, 3), done: true }); }
  const dToday = X.S.days[today] || {}, doneToday = dToday.wo && dToday.wo.t1 && !dToday.wo.imported;
  if (doneToday) out.push({ name: dToday.wo.name, sub: 'today', done: true });
  let k = (t.next || 0), first = true;
  for (let i = 0; i < 7 && out.length < Math.max(R.length, 1) + 2 && R.length; i++) {
    const dt = C.addDays(today, i); if (C.addDays(ws, 6) < dt) break; if (i === 0 && doneToday) continue;
    const tt = C.trainType(st, dt); if (tt !== 'gym' && tt !== 'cali' && !(i === 0)) continue; if (i === 0 && tt !== 'gym' && tt !== 'cali') continue;
    const r = R[k % R.length]; k++; out.push({ name: r.name, sub: i === 0 ? 'today' : C.DAYNAMES[C.weekday(dt)].slice(0, 3), now: first && i === 0 }); first = false;
  }
  return out.slice(-7);
}
// hard sets per muscle this week (finished workouts and the one going now), against the plan's goal band
const MG_AR = { Chest: 'صدر', Back: 'ظهر', Shoulders: 'أكتاف', Biceps: 'باي', Triceps: 'تراي', Quads: 'أمامية الفخذ', Hamstrings: 'خلفية الفخذ', Glutes: 'مؤخرة', Calves: 'سمانة', Abs: 'بطن' };
const MG = { chest: 'Chest', lats: 'Back', 'middle back': 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', quadriceps: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', abdominals: 'Abs' };
function hardSetsHTML(t) {
  const ws = C.myWeekStart(X.S.settings, X.today()), n = {};
  Object.keys(X.S.days).filter(k => k >= ws && k <= X.today()).forEach(k => { const w = X.S.days[k].wo; if (!w || !w.ex || w.imported) return; w.ex.forEach(e => { if (e.cd) return; const c = (e.sets || []).filter(z => z.done && !isW(z)).length; if (!c) return; const g = MG[(ex(e.id).pm || [])[0]]; if (g) n[g] = (n[g] || 0) + c; }); });
  const planned = {}; (t.routines || []).forEach(r => r.ex.forEach(e => { const g = MG[(ex(e.id).pm || [])[0]]; if (g) planned[g] = (planned[g] || 0) + (+e.sets || 0); }));
  const rows = Object.keys(planned).sort((a, b) => planned[b] - planned[a]).slice(0, 6); if (!rows.length) return '';
  const lo = t.split === 'lyfta2' ? 6 : 10, hi = t.split === 'lyfta2' ? 8 : 20, max = hi * 1.25;
  return `<section class="card hsets" aria-label="Hard sets this week"><div class="hs-h"><span>Hard sets this week</span><span>goal ${lo}–${hi} each</span></div><div class="hs-g">${rows.map(g => `<span data-ar="${MG_AR[g] || ''}">${esc(g)}</span><span class="hs-b"><u style="inset-inline-start:${(lo / max * 100).toFixed(0)}%;width:${((hi - lo) / max * 100).toFixed(0)}%"></u><i style="width:${Math.min(100, (n[g] || 0) / max * 100).toFixed(0)}%"></i></span><span class="num">${n[g] || 0}</span>`).join('')}</div></section>`;
}
// Couch to 5K on Train: the next run, runs done, total km
function c25kTrainCard(t) {
  if (!t.cardio || !t.cardio.on || t.cardio.program !== 'c25k') return '';
  const c = C5(), done = C.c25kDone(c), fin = c.week > C.C25K_WEEKS, km = (c.log || []).reduce((a, l) => a + (+l.km || 0), 0), r = nextRoutine(), st = fin ? null : C.c25kStats(C.c25kParts(c.week, c.run));
  return `<section class="card c5tr" aria-label="Couch to 5K"><span class="c5tr-t"><span class="tc-k">Couch to 5K${r ? ` · after ${esc(r.name)}` : ''}</span><b>${fin ? 'Finished · 30 min run' : `Week ${c.week}, run ${c.run} · ${st.total} min`}</b><span class="tc-k num">${done} of 27 runs${km ? ` · ${C.round(km, 1)} km so far` : ''}</span></span><button class="btn small train" data-act="tr-c25plan">See plan</button></section>`;
}
function nextCardHTML(r, vr, rest, both, where) {
  const hard = vr.ex.reduce((a, e) => a + (+e.sets || 0), 0);
  return `<section class="card nxw" aria-label="Next workout: ${esc(r.name)}"><div class="nxw-h"><b class="bignum">${esc(r.name)}</b><span>${vr.ex.length} exercises · ${hard} hard sets</span><button class="more" data-act="tr-rmenu" data-v="${r.id}" aria-label="Options for ${esc(r.name)}">⋯</button></div>
  ${rest ? `<p class="hint">${rest}</p>` : ''}
  ${both ? `<div class="seg wide" role="group" aria-label="Where are you training today"><button data-act="tr-place" data-v="gym" aria-pressed="${where === 'gym'}">Gym</button><button data-act="tr-place" data-v="home" aria-pressed="${where === 'home'}">Home</button></div>` : ''}
  <ol class="nxl">${vr.ex.map(e => { const p = planTip(e); return `<li><b>${esc(exName(e))}</b><span class="num">${esc(p.last)}</span><small>${e.sets} × ${rng(e)}${isTimed(e.id) ? ' s' : ''}${EFF(e)}</small><small class="ntip ${p.c}">${esc(p.tip)}</small></li>`; }).join('')}</ol>
  <button class="btn primary block go" data-act="tr-start" data-v="${r.id}">Start ${esc(r.name)}</button>${thenHTML(r)}</section>`;
}
function homeHTML() {
  const t = T(), date = D(), tt = C.trainType(X.S.settings, date), d = X.S.days[date] || {}, r = nextRoutine(), done = d.wo && d.wo.t1 && !d.wo.imported;
  const both = t.place === 'both', where = both ? (X.S.trPlace || 'gym') : null, cfg = cfgOf(t, where), view = rr => where === 'home' && DB ? PG.convertRoutine(rr, cfg, exf) : rr;
  let h = lyftaCard();
  if (done) h += `<section class="card trtoday done"><span class="sub">${date === X.today() ? 'Today' : 'Yesterday'}</span><h3>${esc(d.wo.name)} done</h3><p class="hint">${woSummary(d.wo)}</p><div class="row"><button class="btn" data-act="tr-summary">See summary</button>${t.cardio && t.cardio.on && !cardioDone(d) && wAfter(d.wo) !== 'none' && !d.wo.cdSkip ? `<button class="btn primary" data-act="tr-cardio">Now: ${esc(afterLong(wAfter(d.wo)))}</button>` : ''}</div></section>`;
  if (r) {
    const rest = tt === 'rest' || tt === 'recovery', vr = view(r), last = groupLast();
    const ses = weekSessions(t);
    h = `<section class="wses" aria-label="This week's sessions" style="--n:${Math.max(ses.length, 1)}">${ses.map(x => `<span class="ws${x.now ? ' now' : ''}${x.done ? ' done' : ''}"><b>${esc(x.name)}${x.done ? ' ✓' : ''}</b><span>${esc(x.sub)}</span></span>`).join('')}</section>` + h;
    if (!done) h += nextCardHTML(r, vr, rest ? (tt === 'rest' ? 'Rest day today. This is next in your plan.' : 'Mobility day today. This is next in your plan.') : '', both, where);
    h += hardSetsHTML(t) + c25kTrainCard(t);
    const others = t.routines.filter(x => x.id !== r.id);
    if (others.length) h += `<p class="lbl2">${done ? 'Train again' : 'Or train something else today'}</p>${others.map(x => `<div class="rtrow"><span><b>${esc(x.name)}</b><small>${esc(focusOf(view(x)))}</small>${readiness(view(x), last)}</span><button class="btn small" data-act="tr-start" data-v="${x.id}">Start</button><button class="more" data-act="tr-rmenu" data-v="${x.id}" aria-label="Options for ${esc(x.name)}">⋯</button></div>`).join('')}`;
    h += `<div class="qs"><button data-act="tr-empty">＋ Empty workout</button><button data-act="tr-quick">⚡ Quick 30 min</button></div>`;
    if (!done && others.length) h += `<p class="hint" style="margin:6px 4px 12px">Doing another workout today moves ${esc(r.name)} to next time. Nothing is skipped.</p>`;
  } else h += `<section class="card"><h3>No workouts in this plan yet</h3><p class="hint">Add your first workout below, or start an empty one and save it after.</p><div class="qs"><button data-act="tr-empty">＋ Empty workout</button></div></section>`;
  h += `<section class="card list2">${rankRow()}
  <button class="lrow" data-act="tr-import"><span class="lic">⇩</span><span class="lt"><b>Import history</b><small>From Lyfta, Hevy or Strong</small></span><span class="le">›</span></button></section>`;
  const gearTxt = t.gear ? (t.place === 'gym' ? 'Full gym' : t.place === 'both' ? `Gym, plus home: ${(t.homeGear || []).filter(x => x !== 'anchor').map(x => PG.GEAR_L[x]).join(', ') || 'bodyweight'}` : (t.gear.filter(x => x !== 'anchor').map(x => PG.GEAR_L[x]).join(', ') || 'Bodyweight only')) : esc((EQUIP.find(e => e[0] === t.equip) || [, ''])[1]);
  const cov = DB && t.routines.length ? PG.coverage(t.routines, exf) : [];
  h += `<section class="card"><div class="card-h"><h2>${esc(planName(t))}</h2><button class="btn small ghost" data-act="tr-plans">My plans${(t.shelf || []).length ? ` · ${t.shelf.length + 1}` : ''}</button></div><p class="hint">${builtFor(t) ? `${esc(SPLN(t.split))} · ${esc(gearTxt)}. ` : ''}The next one is suggested, but you can do any of them any day.</p>
  <div class="card list2 flat plist" data-sortk="plan">${t.routines.map((rr, i) => `<div class="lrow prow" data-si="${i}"><span class="hdl" aria-label="Drag to reorder">≡</span><span class="lic${rr.id === (r && r.id) ? ' on' : ''}">${i + 1}</span><button class="lt bare" data-act="tr-rmenu" data-v="${rr.id}"><b>${esc(rr.name)}</b><small>${rr.ex.length} exercises · ${setsOf(rr)} sets</small></button><button class="more" data-act="tr-rmenu" data-v="${rr.id}" aria-label="Options for ${esc(rr.name)}">⋯</button></div>`).join('')}
  <button class="lrow" data-act="tr-addw"><span class="lic">+</span><span class="lt"><b>Add workout</b><small>Empty, or from a workout you’ve done</small></span></button></div>
  ${cov.length ? `<div class="covchips">${cov.map(c => `<i class="${c.low ? 'lo' : ''}">${gL(c)} ${C.round(c.sets, 1)}</i>`).join('')}</div><p class="hint" style="font-size:11.5px;margin:2px 2px 0">Weekly sets per muscle. Amber means under 8.</p>` : ''}
  ${t.split !== 'lyfta' && t.routines.length ? `<details class="covd"${X.S.trCovOpen ? ' open' : ''}><summary>Every muscle covered?</summary>${coverageHTML(t)}</details>` : ''}
  <div class="setup-r"><span>Default rest<small class="sub" style="display:block">Auto: 2 min for big lifts, 75 s for small ones</small></span><button class="btn small" data-act="tr-restpick" data-v="*">⏱ ${t.restDefault != null ? mmss(t.restDefault) : 'Auto'}</button></div>
  ${notifNative() || ('Notification' in window && Notification.maxActions > 0) ? `<div class="setup-r"><span>Lock-screen controls<small class="sub" style="display:block">Tick sets and run the rest from the notification</small></span><div class="seg"><button data-act="tr-notif" data-v="1" aria-pressed="${t.notif !== false}">On</button><button data-act="tr-notif" data-v="0" aria-pressed="${t.notif === false}">Off</button></div></div>` : ''}
  ${'wakeLock' in navigator ? `<div class="setup-r"><span>Keep the screen on<small class="sub" style="display:block">While a workout is running</small></span><div class="seg"><button data-act="tr-awake" data-v="1" aria-pressed="${t.awake !== false}">On</button><button data-act="tr-awake" data-v="0" aria-pressed="${t.awake === false}">Off</button></div></div>` : ''}
  ${woSetHTML(t)}</section>`;
  const cd = t.cardio || { on: false }, prog = cd.program || 'stamina';
  h += `<section class="card" id="tr-cardio"><div class="card-h"><h2>Cardio after lifting</h2><div class="seg"><button data-act="tr-cdon" data-v="1" aria-pressed="${!!cd.on}">On</button><button data-act="tr-cdon" data-v="0" aria-pressed="${!cd.on}">Off</button></div></div>
  ${cd.on ? `<p class="hint">Comes up when you finish a gym workout. Pick what it gives you. You can change it any time.</p>
  <div class="c5progs" role="radiogroup" aria-label="Cardio program">${PROGS.map(([k, n, ds]) => `<button role="radio" aria-checked="${prog === k}" data-act="tr-cdprog" data-v="${k}"><i aria-hidden="true"></i><span><b>${n}</b><small>${ds}</small></span></button>`).join('')}</div>
  ${afterPlanHTML()}${(t.routines || []).some(r => afterOf(r) === 'rope') ? ropeSetHTML() : ''}
  ${prog === 'c25k' ? c25kSetHTML() : prog === 'own' ? '' : `<p class="hint">Doing it after weights keeps your lifting strong, and the minutes count toward the WHO 150 a week.</p><div class="form"><label>Machine<select class="in" data-trc="mode">${CARDIO.map(([k, l]) => `<option value="${k}" ${cd.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Minutes<select class="in" data-trc="min">${[10, 15, 20, 25, 30, 40].map(m => `<option ${cd.min === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label><label class="full">Type<select class="in" data-trc="kind">${Object.entries(CARDIO_KIND).map(([k, l]) => `<option value="${k}" ${cd.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`}` : `<p class="hint">Turn on to get a short cardio block after each workout.</p>`}</section>`;
  const ss = sessions().slice(-8).reverse();
  if (ss.length) h += `<section class="card"><div class="card-h"><h2>Recent workouts</h2></div><div class="card list2 flat">${ss.map(k => { const w = X.S.days[k].wo; return `<div class="lrow"><span class="lic ok">✓</span><button class="lt bare" data-act="tr-summary" data-v="${k}"><b>${esc(w.name)}</b><small>${X.fmt(k)} · ${woSummary(w)}${w.imported ? ' · imported' : ''}</small></button><button class="more" data-act="tr-wmenu" data-v="${k}" aria-label="Options for ${esc(w.name)}, ${X.fmt(k)}">⋯</button></div>`; }).join('')}</div></section>`;
  return h;
}
function focusOf(r) { const c = {}; r.ex.forEach(e => { const m = ex(e.id).pm[0]; if (m) c[m] = (c[m] || 0) + (+e.sets || 0); }); return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => musL(m)).join(', ') || '—'; }
function woStats(w) { let sets = 0, vol = 0; (w.ex || []).filter(e => !e.cd).forEach(e => (e.sets || []).forEach(s => { if (s.done && !isW(s)) { sets++; vol += (s.kg || 0) * (s.r || 0); } })); const min = w.t1 && w.t0 ? Math.max(1, Math.round((w.t1 - w.t0) / 60000)) : 0; return { sets, vol: Math.round(vol), min }; }
function woSummary(w) { const s = woStats(w), cdm = (w.ex || []).filter(e => e.cd && e.sets[0] && e.sets[0].done).reduce((a, e) => a + e.cd.min, 0); return [s.min && `${s.min} min`, s.sets || !cdm ? (s.sets === 1 ? "1 set" : `${s.sets} sets`) : '', s.vol && `${C.round(s.vol / 1000, 1)} t lifted`, cdm && `${cdm} min cardio`].filter(Boolean).join(' · '); }
// the Strava description of a finished workout: one line per exercise with its sets, then the totals
export function stravaDesc(w) {
  const lines = (w.ex || []).map(e => {
    const nm = e.nm || ex(e.id).name;
    if (e.cd) return e.sets[0] && e.sets[0].done ? `${nm}: ${e.cd.min} min` : "";
    const ss = (e.sets || []).filter(x => x.done || x.kg || x.r); if (!ss.length) return "";
    const tm = isTimed(e.id);
    return `${nm}: ${ss.map(x => (isW(x) ? "warm-up " : "") + (tm ? `${x.r || 0} s` : x.kg ? `${C.round(x.kg, 2)} kg × ${x.r || 0}` : `${x.r || 0} reps`)).join(", ")}`;
  }).filter(Boolean);
  return [...lines, "", woSummary(w), "Logged with Locked In"].join('\n');
}
function unlogCd(e) { const d = X.dayDoc(D()), k = (d.stamina || []).map(s => s.ex).lastIndexOf(e.id); if (k >= 0) d.stamina.splice(k, 1); }
const cardioDone = d => (d.stamina || []).some(s => s.src === 'finisher');

/* ---------- live workout ---------- */
function group(w, i) { const e = w.ex[i]; if (!e || !e.ss) return [i]; let a = i, b = i; while (a > 0 && w.ex[a - 1].ss === e.ss) a--; while (b < w.ex.length - 1 && w.ex[b + 1].ss === e.ss) b++; return Array.from({ length: b - a + 1 }, (_, k) => a + k); }
const curSet = e => e.sets.findIndex(s => !s.done);
// today's target for a set: last time plus one step (one more rep, or more weight once every set hit the top)
function tgt(w, i, j) {
  const e = w.ex[i], s = e.sets[j]; if (!s) return { kg: null, r: null }; if (isW(s)) return { kg: s.kg ?? s.tk ?? null, r: s.r ?? s.tlo ?? null };
  const lo = s.tlo || e.lo, hi = s.thi || e.hi;
  const x = ex(e.id), last = hist(e.id, D()).pop(), lw = last ? last.sets.filter(z => !isW(z)) : [], n = e.sets.slice(0, j).filter(z => !isW(z)).length, p = lw[n];
  const prev = e.sets.slice(0, j).reverse().find(z => z.done && !isW(z)), top = Math.max(0, ...lw.map(z => z.kg || 0));
  const allTop = lw.length > 0 && lw.every(z => (z.r || 0) >= hi), inc = x.eq === 'dumbbell' || x.eq === 'kettlebells' ? 2 : /barbell|machine|cable|e-z/.test(x.eq) ? 2.5 : 0;
  const wt = (T() || {}).wt || {}, cap = w.place === 'home' || (T() || {}).ctx === 'home' ? (x.eq === 'dumbbell' ? wt.db : x.eq === 'barbell' ? wt.bb : 0) : 0;
  if (prev && prev.kg != null && p && p.kg != null && prev.kg !== p.kg) return { kg: prev.kg, r: prev.r || lo };
  if (p) {
    if (allTop && top && inc) return cap && top + inc > cap ? { kg: top, r: hi } : { kg: C.round(top + inc, 2), r: lo };
    return { kg: p.kg ?? (prev && prev.kg) ?? s.tk ?? null, r: Math.min(hi, (p.r || lo) + ((p.r || 0) < hi ? 1 : 0)) };
  }
  if (s.tk != null) return { kg: s.tk, r: lo };
  if (prev) return { kg: prev.kg ?? null, r: prev.r || lo };
  return { kg: null, r: lo };
}
function liveHTML(w) {
  const ok = e => !e.cd && !e.skipT, total = w.ex.reduce((a0, e) => a0 + (ok(e) ? e.sets.filter(z => !isW(z)).length : 0), 0), dn = w.ex.reduce((a0, e) => a0 + (ok(e) ? e.sets.filter(z => z.done && !isW(z)).length : 0), 0);
  let h = `<section class="lhd2"><button class="lmin" data-act="tab" data-v="today" aria-label="Minimise workout"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><span class="lh-t"><b>${esc(w.name)}</b><span><b class="num clock" id="wo-clock">${clock(w)}</b> · <span class="num">${dn}</span> of <span class="num">${total}</span> hard sets${w.place === 'home' ? ' · home' : ''}</span></span><button class="btn primary fin" data-act="tr-finish">Finish</button></section><div class="lprog" aria-hidden="true"><i style="width:${total ? Math.round(dn / total * 100) : 0}%"></i></div>`;
  if (!w.ex.length) return h + `<p class="hint center" style="margin:18px 0">No exercises yet. Add the first one.</p><button class="btn primary block" data-act="tr-add">+ Add exercise</button>` + restBarHTML();
  // the exercise you're on: from w.cur, the first one with sets left (skipped today ones wait)
  const n = w.ex.length, start = Math.min(w.cur || 0, n - 1); let cur = -1;
  for (let k = 0; k < n; k++) { const i = (start + k) % n, e = w.ex[i]; if (!e.skipT && e.sets.some(z => !z.done)) { cur = i; break; } }
  if (cur < 0) cur = start;
  const G = group(w, cur), letter = G.length > 1 ? 'Pair · alternate' : '';
  h += G.length > 1 ? `<div class="ssg"><p class="sslab">${letter}, rest ${mmss(restFor(w.ex[G[G.length - 1]].id, w.ex[G[G.length - 1]]))} after both</p>${G.map(k => exCardHTML(w, k, '')).join('')}</div>` : exCardHTML(w, cur, '');
  const rows = w.ex.map((e, i) => G.includes(i) ? '' : (() => { const dn2 = e.sets.length && e.sets.every(z => z.done), sk = e.skipT; return `<div class="cupr${dn2 || sk ? ' dim' : ''}${sk ? ' sk' : ''}"><button class="cupb" data-act="tr-jump" data-v="${i}"><span class="cn">${i + 1}. ${esc(exName(e))}</span><span class="cd">${e.cd ? `${e.cd.min} min cardio${dn2 ? ' · done' : ''}` : dn2 ? 'done' : sk ? 'skipped today' : `${e.sets.filter(z => !isW(z)).length} × ${rng(e)}`}</span></button>${sk ? `<button class="link" data-act="tr-unskipex" data-v="${i}">Undo</button>` : ''}</div>`; })()).join('');
  if (rows) h += `<section class="card cup" aria-label="Coming up"><span class="sub">Coming up</span>${rows}</section>`;
  const cdn = cardioNextHTML(w), more = !cardioDone(X.S.days[D()] || {}) && wAfter(w) !== 'none';
  h += `<button class="btn block" data-act="tr-add">+ Add exercise</button>${cdn}<button class="btn primary block" data-act="tr-finish" style="margin-top:8px">${more ? 'Finish lifting, start cardio' : 'Finish workout'}</button>`;
  return h + restBarHTML();
}
// the tip under the sets (v47): uses the reps left (RIR) on your last set. At the top of the range with 0–1 left → more
// weight next time; 3+ left below the top → this set is too light, more weight now; otherwise one more rep.
function rirTip(w, i) {
  const e = w.ex[i], x = ex(e.id), inc = incOf(x), work = e.sets.filter(z => !isW(z)), lastD = [...work].reverse().find(z => z.done), prog = (T() || {}).prog;
  if (!lastD) return prog === 'reps' ? `Reach ${e.hi} reps on every set, then the weight goes up next time.` : (suggest(e, x) || `Reach ${e.hi} reps on every set and the weight goes up next time.`);
  const r = lastD.r || 0, kg = lastD.kg || 0, rr = lastD.rir;
  if (rr == null) return r >= e.hi ? (kg && inc ? `Top of the range. Next time ${C.round(kg + inc, 2)} kg.` : 'Top of the range. Add reps or slow the lowering next time.') : `Aim for ${Math.min(e.hi, r + 1)} next set.`;
  const left = rr >= 4 ? 'Lots left' : `${rr} left`;
  if (r >= e.hi && rr <= 1) return kg && inc ? `${left} at ${r} reps: next time ${C.round(kg + inc, 2)} kg.` : `${left} at ${r} reps: add reps or a slower lowering next time.`;
  if (rr >= 3 && r < e.hi && kg && inc && prog !== 'reps') return `${left}: this set is too light, try ${C.round(kg + inc, 2)} kg.`;
  if (rr >= 3 && r < e.hi) return `${left}: add reps, you have more in you.`;
  return `${left}: same weight, aim for ${Math.min(e.hi, r + 1)} next set.`;
}
function cardioCardHTML(w, i) {
  const e = w.ex[i], done = !!(e.sets[0] && e.sets[0].done), mn = e.cd.min, st = (n, l) => `<button class="btn small" data-act="tr-cdmin" data-v="${i}:${n}" aria-label="${n > 0 ? 'Add' : 'Remove'} ${Math.abs(n)} minutes">${l}</button>`;
  return `<section class="card exc cdx${done ? ' dn' : ''}" id="ex-${i}"><div class="exh2"><button class="thb" data-act="tr-exinfo" data-v="${e.id}" aria-label="How to do ${esc(exName(e))}">${thumb(e.id)}</button><div class="exn"><b>${esc(exName(e))}</b><small>Cardio · ${mn} min${done ? ' · done ✓' : ''}</small></div><button class="dots" data-act="tr-exmenu" data-v="${i}" aria-label="More options for ${esc(exName(e))}">⋯</button></div>
  <div class="row cdrow">${st(-5, '−5')}${st(-1, '−1')}<b class="num cdmin">${mn} min</b>${st(1, '+1')}${st(5, '+5')}</div>
  <div class="row exbtns"><button class="btn small${done ? '' : ' primary'} grow" data-act="tr-cddone" data-v="${i}">${done ? 'Undo' : `Done: ${mn} min`}</button></div></section>`;
}
function exCardHTML(w, i, pre) {
  if (w.ex[i].cd) return cardioCardHTML(w, i);
  const e = w.ex[i], x = ex(e.id), last = hist(e.id, D()).pop(), timed = isTimed(e.id), bw = BW(x), cs = curSet(e), note = (e.note || ((T() || {}).notes || {})[e.id] || '').trim();
  const lastWork = last ? last.sets.filter(z => !isW(z)) : [], done = e.sets.length && e.sets.every(z => z.done);
  const top = lastWork.length ? Math.max(...lastWork.map(z => z.kg || 0)) : 0, lim = lastWork.filter(z => (z.kg || 0) === top).reduce((m, z) => !m || (z.r || 0) < (m.r || 0) ? z : m, null);
  const eff = e.eff === 'to failure' ? ' · <span>to failure (0 left)</span>' : e.eff ? ` · <span>${e.eff}</span>` : '';
  const lastTxt = lim ? ` · <span>last time</span> <span class="num">${top ? `${C.round(top, 2)} kg × ${lim.r || 0}` : `${lim.r || 0}${timed ? ' s' : ' reps'}`}</span>` : '';
  const warm = e.sets.map((z, j) => [z, j]).filter(([z]) => isW(z)), wuDone = warm.length && warm.every(([z]) => z.done), wuOpen = (X.S.wuOpen || {})[i];
  const nOrder = w.ex.filter(z => !z.cd).indexOf(e) + 1, nAll = w.ex.filter(z => !z.cd).length;
  const lastDone = [...e.sets.map((z, j) => [z, j])].reverse().find(([z]) => z.done && !isW(z)), showRir = (T() || {}).rir !== false && lastDone && !timed && !done;
  let n = 0;
  const row = (z, j) => { if (!isW(z)) n++; const lbl = z.t === 'w' ? 'Warm-up' : z.t === 'd' ? 'Drop' : z.t === 'f' ? 'Failure' : `Set ${n}`, tg = tgt(w, i, j); return `<div class="sg-r${z.done ? ' done' : ''}${j === cs ? ' cur' : ''}${z.nf ? ' nf' : ''}" role="row"><button class="sn ${z.t || ''}" data-act="tr-smenu" data-v="${i}:${j}" aria-label="${lbl} type and effort">${lbl}${z.rpe ? `<sup>${z.rpe}</sup>` : ''}${z.rir != null ? `<sup>${z.rir >= 4 ? '4+' : z.rir} left</sup>` : ''}</button><input class="in num" type="number" inputmode="decimal" step="0.5" min="0" data-wo="${i}:${j}:kg" placeholder="${z.kg == null ? (tg.kg != null ? C.round(tg.kg, 2) : bw ? '0' : '') : ''}" value="${z.kg ?? ''}" aria-label="${lbl} weight"><input class="in num" type="number" inputmode="numeric" min="0" data-wo="${i}:${j}:r" placeholder="${tg.r ?? rng(e)}" value="${z.r ?? ''}" aria-label="${lbl} ${timed ? 'seconds' : 'reps'}"><button class="sgtick" data-act="tr-set" data-v="${i}:${j}" aria-pressed="${!!z.done}" aria-label="${lbl} done">${'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'}</button></div>${z.nf ? '<div class="sg-nf" role="row"><span>Logged from the notification · check the reps</span></div>' : ''}`; };
  return `<section class="card exc2${done ? ' dn' : ''}" id="ex-${i}"><div class="exk"><span class="num">${pre}${nOrder} of ${nAll}</span><button class="dots" data-act="tr-exmenu" data-v="${i}" aria-label="More options for ${esc(exName(e))}">⋯</button></div>
  <div class="exh3"><button class="exn3" data-act="tr-exinfo" data-v="${e.id}" aria-label="How to do ${esc(exName(e))}">${esc(exName(e))}${e.from ? ' <i class="tag rep">replaced</i>' : ''}</button><button class="btn small swap" data-act="tr-swap" data-v="${i}" aria-label="Swap ${esc(exName(e))}">Swap</button></div>
  <p class="dose"><span class="num">${e.sets.filter(z => !isW(z)).length} × ${rng(e)}${timed ? ' s' : ''}</span>${eff}${lastTxt}${e.cue ? ` · <i class="cue">${esc(e.cue)}</i>` : ''}</p>
  ${note ? `<button class="note" data-act="tr-note" data-v="${e.id}">📌 ${esc(note)}</button>` : ''}
  ${wuDone ? `<button class="wufold" data-act="tr-wufold" data-v="${i}" aria-expanded="${!!wuOpen}"><span>${warm.length === 1 ? '1 warm-up done' : `${warm.length} warm-ups done`} · ${warm.map(([z]) => z.kg ? `${C.round(z.kg, 2)} kg × ${z.r || 0}` : `${z.r || 0}`).join(', ')}</span><span>${wuOpen ? 'Hide' : 'Show'}</span></button>` : ''}
  <div class="setgrid3" role="table"><div class="sg-h" role="row"><span>Set</span><span>${bw ? '+kg' : 'kg'}</span><span>${timed ? 'Sec' : 'Reps'}</span><span></span></div>
  ${e.sets.map((z, j) => isW(z) && wuDone && !wuOpen ? (() => { return ''; })() : row(z, j)).join('')}</div>
  ${showRir ? `<div class="rir" role="group" aria-label="Reps left in the tank"><span>How many more reps could you have done?</span><div class="rir-b">${[0, 1, 2, 3, 4].map(k => `<button data-act="tr-rir" data-v="${i}:${lastDone[1]}:${k}" aria-pressed="${lastDone[0].rir === k}">${k === 4 ? '4+' : k}</button>`).join('')}</div></div>` : ''}
  ${!done ? `<p class="tip2">${esc(rirTip(w, i))}</p>` : ''}
  ${levelUpHTML(e)}
  <div class="row exbtns"><button class="btn small" data-act="tr-addset" data-v="${i}">+ Add set</button>${timed ? `<button class="btn small primary" data-act="tr-hold" data-v="${i}">Hold timer</button>` : ''}</div></section>`;
}
function openExMenu(i) {
  const w = active(); if (!w) return; const e = w.ex[i], x = ex(e.id), heavy = /barbell|dumbbell|machine|cable|e-z|kettle/.test(x.eq);
  const it = (a, v, ic, l, cls = '') => `<button class="mrow ${cls}" data-act="${a}" data-v="${v}"><span class="ic">${ic}</span><span><b>${l}</b></span></button>`;
  sheet(`<div class="mlist">${it('tr-swap', i, '⇄', 'Replace exercise')}${w.ex.length > 1 ? it('tr-reorder', '', '↕', 'Reorder exercises') : ''}${it('tr-exinfo', e.id, '📷', 'How to do it')}${heavy ? it('tr-warm', i, '🔥', 'Warm-up sets') : ''}${it('tr-restpick', e.id, '⏱', `Rest time: ${restFor(e.id, e) ? mmss(restFor(e.id, e)) : 'off'}`)}${it('tr-note', e.id, '📌', 'Add a note')}
  ${i > 0 ? it('tr-mv', i + ':-1', '↑', 'Move up') : ''}${i < w.ex.length - 1 ? it('tr-mv', i + ':1', '↓', 'Move down') : ''}${i < w.ex.length - 1 ? it('tr-pairnext', i, '⇅', e.ss && w.ex[i + 1].ss === e.ss ? 'Unpair from the next one' : 'Pair with the next one') : ''}${e.skipT ? it('tr-unskipex', i, '↺', 'Put it back in today') : it('tr-skipex', i, '⤼', 'Skip today')}${it('tr-rmex', i, '✕', 'Remove from this workout', 'danger')}</div><button class="btn block" data-act="tr-add">＋ Add exercise to this workout</button>`, exName(e));
}
function clock(w) { const s = Math.max(0, Math.floor((Date.now() - w.t0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

/* ---------- rest timer (inline chip + bar above the tabs) ---------- */
let RS = null, overT = null; // {end, total, ex, set, hold, start}
try { const j = JSON.parse(localStorage.getItem('lk-rest') || 'null'); if (j && j.end > Date.now()) RS = j; } catch (e) { }
const saveRS = () => { try { RS ? localStorage.setItem('lk-rest', JSON.stringify(RS)) : localStorage.removeItem('lk-rest'); } catch (e) { } };
const restLeft = () => RS ? Math.max(0, Math.ceil((RS.end - Date.now()) / 1000)) : 0;
function nextUp() {
  const w = active(); if (!w) return null;
  const order = [...Array(w.ex.length).keys()], start = w.cur || 0, idx = order.slice(start).concat(order.slice(0, start));
  for (const i of idx) { const e = w.ex[i], j = curSet(e); if (j >= 0) { const s = e.sets[j], last = hist(e.id, D()).pop(), p = last && last.sets.filter(x => !isW(x))[e.sets.slice(0, j).filter(x => !isW(x)).length]; const pv = e.sets.slice(0, j).reverse().find(x => x.done && !isW(x)), kg = s.kg ?? (p && p.kg) ?? (pv && pv.kg), r = s.r ?? (p ? p.r : pv && pv.r ? pv.r : e.lo); return { i, j, e, txt: `${exName(e)} · set ${j + 1}${kg ? ` · ${C.round(kg, 2)} kg × ${r}` : ` · ${r}`}` }; } }
  return null;
}
function restBarHTML() {
  if (!RS && !overT) return '';
  if (!RS) { const nx = nextUp(); return `<div class="restbar go" id="restbar" role="status"><div class="r"><div><small>Rest over</small><div class="big">Go${nx ? `: set ${nx.j + 1}` : ''}</div></div><button class="b2 sk" data-act="tr-rest" data-v="close">OK</button></div></div>`; }
  if (RS.hold) return `<div class="restbar hold" id="restbar" role="timer"><div class="r"><div><small>Hold · target ${RS.total} s</small><div class="big num" id="rest-big">${Math.floor((Date.now() - RS.start) / 1000)} s</div></div><div class="rb"><button class="b2" data-act="tr-rest" data-v="cancel">Cancel</button><button class="b2 sk" data-act="tr-rest" data-v="holdstop">Stop and log</button></div></div></div>`;
  const nx = nextUp(), left = restLeft();
  return `<div class="restbar rb2" id="restbar" role="timer" aria-label="Rest"><b class="big num" id="rest-big">${mmss(left)}</b><span class="rbt">rest${nx ? ' · then ' + esc(exName(nx.e)) : ''}</span><button class="b2" data-act="tr-rest" data-v="30" aria-label="30 seconds more">+30 s</button><button class="b2" data-act="tr-rest" data-v="skip">Skip</button><i class="rbar" id="rest-fill" style="width:${RS.total ? Math.round(left / RS.total * 100) : 0}%"></i></div>`;
}
function startRest(i, sec) { if (!sec) { RS = null; saveRS(); notifyWorking(); return; } clearTimeout(overT); overT = null; RS = { end: Date.now() + sec * 1000, total: sec, ex: i }; saveRS(); notifyRest(); }
function restDone(silent) {
  RS = null; saveRS();
  if (!silent) { if (!WN()) { X.beep(2); try { navigator.vibrate && navigator.vibrate([250, 120, 250]); } catch (e) { } } notifyOver(); clearTimeout(overT); overT = setTimeout(() => { overT = null; X.draw(); }, 6000); }
  else notifyWorking();
  X.draw();
}
// screen stays on while a workout runs (setting, on by default); Android drops the lock when the app is hidden, so re-ask
let WL = null, wlBusy = false;
function keepAwake(on) {
  if (!('wakeLock' in navigator)) return;
  if (on && !WL && !wlBusy && !document.hidden) { wlBusy = true; navigator.wakeLock.request('screen').then(l => { WL = l; l.addEventListener('release', () => { if (WL === l) WL = null; }); }).catch(() => { }).finally(() => { wlBusy = false; }); }
  else if (!on && WL) { const l = WL; WL = null; l.release().catch(() => { }); }
}
setInterval(() => {
  if (!X || !X.S.settings) return;
  const el = $('wo-clock'), w = T() && active(); if (el && w) el.textContent = clock(w);
  keepAwake((!!w || (runOn() && RUN.paused == null)) && T().awake !== false);
  if (!RS) return;
  if (RS.hold) { const s = Math.floor((Date.now() - RS.start) / 1000), b = $('rest-big'); if (b) b.textContent = s + ' s'; if (s === RS.total && !RS.hit) { RS.hit = true; X.beep(2); } return; }
  const left = restLeft(), big = $('rest-big'), f = $('rest-fill'), ct = $('rchip-t'), ring = $('rchip-ring');
  if (big) big.textContent = mmss(left); if (f) f.style.width = (RS.total ? left / RS.total * 100 : 0) + '%'; if (ct) ct.textContent = mmss(left); if (ring) ring.setAttribute('stroke-dasharray', `${(RS.total ? left / RS.total : 0) * 88} 88`);
  if (left <= 0) restDone(false);
}, 250);

/* ---------- lock-screen notification (Android; iPhone web apps can't show buttons) ---------- */
// Android app: a native notification (native/android/WorkoutService.java) with a live rest countdown and buttons that
// work while the app is paused. Website: the service worker's notification, as before.
const WN = () => (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.WorkoutNotif) || null;
export const notifNative = () => !!WN();
let wnAsked = false;
const canNotif = () => T() && T().notif !== false && (WN() ? true : 'Notification' in window && Notification.permission === 'granted' && Notification.maxActions > 0 && 'serviceWorker' in navigator);
async function showWo(title, body, actions, loud, native) {
  if (!canNotif()) return;
  if (WN()) { if (!wnAsked) { wnAsked = true; try { await WN().ask(); } catch (e) { } } WN().show({ title, body, ...native }).catch(() => { }); return; }
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, { body, tag: 'wo', renotify: !!loud, silent: !loud, requireInteraction: true, icon: 'icons/icon-192.png', badge: 'icons/favicon.png', actions, data: { wo: true, url: './#train' }, ...(loud ? { vibrate: [250, 120, 250] } : {}) }); } catch (e) { }
}
// Train › workout settings (v47): rest sound, play on silent, the last-3-seconds beeps, the reminder, reps left (RIR), progression order, battery
const optRow = (t, k, def, title, sub) => { const on = t[k] == null ? def : !!t[k]; return `<div class="setup-r"><span>${title}<small class="sub" style="display:block">${sub}</small></span><div class="seg"><button data-act="tr-opt" data-v="${k}:1" aria-pressed="${on}">On</button><button data-act="tr-opt" data-v="${k}:0" aria-pressed="${!on}">Off</button></div></div>`; };
function woSetHTML(t) {
  const b = X.S.batt; if (b == null && notifNative() && !X.S.battQ) { X.S.battQ = true; setTimeout(battCheck, 0); }
  return optRow(t, 'restSound', true, 'Rest sound', 'Beeps at the end of each rest (and at each run/walk switch)')
    + (t.restSound === false ? '' : optRow(t, 'restLoud', false, 'Play on silent', 'The speaker plays it even with the phone on vibrate or silent. With headphones it plays in your ears.') + optRow(t, 'beep3', true, 'Beep the last 3 seconds', 'Three short beeps, then a long one'))
    + optRow(t, 'remind60', true, 'Reminder after the rest', 'One buzz if you haven’t started 60 s after the rest ends')
    + optRow(t, 'rir', true, 'Reps left after a set', 'Asks “How many more reps could you have done?” (0–4+). It tunes the tip for next time.')
    + `<div class="setup-r"><span>Progression<small class="sub" style="display:block">${t.prog === 'reps' ? 'Reps first: add reps up to the top of the range, then weight' : 'Weight first: add weight once every set reaches the top'}</small></span><div class="seg"><button data-act="tr-prog" data-v="weight" aria-pressed="${t.prog !== 'reps'}">Weight</button><button data-act="tr-prog" data-v="reps" aria-pressed="${t.prog === 'reps'}">Reps</button></div></div>`
    + (notifNative() ? `<div class="setup-r"><span>Keep workouts running in the background<small class="sub" style="display:block">${b == null ? 'Checking…' : b ? 'Allowed: your phone leaves the workout notification alone' : 'Some phones close apps to save battery. Allow it so the rest timer keeps going.'}</small></span>${b ? '<span class="pill done">On</span>' : '<button class="btn small" data-act="tr-batt">Allow</button>'}</div>` : '');
}
// once, at the first workout: a soft note if the phone may close the app mid-workout
async function battNudge() {
  const t = T(); if (!notifNative() || t.battAsked) return;
  await battCheck(); if (X.S.batt !== false) return;
  t.battAsked = true; X.saveSettings();
  sheet(`<p class="hint">Some phones close apps in the background to save battery. If yours does, the rest timer and the workout notification can stop mid-workout.</p><button class="btn primary block" data-act="tr-batt">Allow it to keep running</button><button class="btn ghost block" data-act="closesheet">Not now</button><p class="hint">You can change it later in Train › workout settings.</p>`, 'Keep workouts running in the background');
}
export async function battCheck() { const N = WN(); if (!N || !N.battery) return; try { const r = await N.battery(); const was = X.S.batt; X.S.batt = !!r.ignoring; if (was !== X.S.batt) X.draw(); } catch (e) { } }
function woHead() { const w = active(); return w ? `Locked In · ${w.name} · ${Math.max(1, Math.round((Date.now() - w.t0) / 60000))} min` : 'Locked In'; }
/* v47: the Android notification runs the workout itself (native/android/WorkoutQueue.java). The app sends the rest of the
   workout in order; "Done" there logs the set, starts its rest and shows what's next with the app asleep. Sets logged
   there come back here with their times (drain) and carry s.nf ("from notification": check the reps) until edited. */
let LASTTICK = null; const NSKIP = new Set(); // the last set ticked here (Undo in the notification); sets skipped there today
const rng = e => e.lo === e.hi ? String(e.lo) : `${e.lo}–${e.hi}`;
export function woQueue(w) {
  let hardDone = 0, hardTotal = 0; const order = [], seen = new Set(), n = w.ex.length, start = w.cur || 0;
  w.ex.forEach(e => { if (e.cd || e.skipT) return; e.sets.forEach(s => { if (!isW(s)) { hardTotal++; if (s.done) hardDone++; } }); });
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n; if (seen.has(i)) continue;
    const G = group(w, i); G.forEach(g => seen.add(g));
    const ok = (g, r) => { const e = w.ex[g], st = e.sets[r]; return st && !st.done && !e.skipT && !NSKIP.has(`${e.id}:${r}`); };
    if (G.length > 1) { const R = Math.max(...G.map(g => w.ex[g].sets.length)); for (let r = 0; r < R; r++) G.forEach(g => { if (ok(g, r)) order.push([g, r, G]); }); }
    else w.ex[i].sets.forEach((_, j) => { if (ok(i, j)) order.push([i, j, G]); });
  }
  const items = order.map(([i, j, G]) => {
    const e = w.ex[i], st = e.sets[j], warm = isW(st), timed = isTimed(e.id), tg = e.cd ? {} : tgt(w, i, j), kg = st.kg ?? tg.kg ?? null;
    const nW = e.sets.filter(z => !isW(z)).length, idx = e.sets.slice(0, j + 1).filter(z => !isW(z)).length;
    const last = e.cd ? null : hist(e.id, D()).pop(), p = !warm && last ? last.sets.filter(z => !isW(z))[idx - 1] : null;
    const reps = st.r ?? (p && kg != null && p.kg === kg ? p.r : warm ? (tg.r ?? e.lo) : e.lo);
    const eff = !warm && e.eff ? ' · ' + e.eff : '';
    const target = e.cd ? `${e.cd.min} min` : warm ? `${kg != null ? C.round(kg, 2) + ' kg × ' : ''}${reps}${timed ? ' s' : ''}` : `${kg != null ? C.round(kg, 2) + ' kg × ' : ''}${rng(e)}${timed ? ' s' : ''}${eff}`;
    const lastG = G[G.length - 1], rest = (G.length > 1 && i !== lastG) || st.t === 'd' ? 0 : restFor(w.ex[lastG].id, w.ex[lastG]) || 0;
    return { key: `${i}:${j}`, id: e.id, ex: exName(e), set: e.cd ? 'Cardio' : warm ? 'Warm-up' : `Set ${idx} of ${nW}`, target, last: p ? (p.kg ? `${C.round(p.kg, 2)} kg × ${p.r || 0}` : `${p.r || 0}${timed ? ' s' : ' reps'}`) : '', kg: kg ?? 0, reps: reps || 0, rest, hard: !warm && !e.cd, doneOnly: timed || !!e.cd };
  });
  return { items, hardDone, hardTotal };
}
function nativeQ(mode, extra) {
  const w = active(); if (!w) return { mode, ...extra };
  const q = woQueue(w), t = T() || {}, L0 = LASTTICK && w.ex[+LASTTICK.key.split(':')[0]] && w.ex[+LASTTICK.key.split(':')[0]].sets[+LASTTICK.key.split(':')[1]] && w.ex[+LASTTICK.key.split(':')[0]].sets[+LASTTICK.key.split(':')[1]].done ? LASTTICK : null;
  return { mode, queue: JSON.stringify(q.items), hardDone: q.hardDone, hardTotal: q.hardTotal, name: w.name, t0: w.t0, sndOn: t.restSound !== false, sndLoud: !!t.restLoud, beep3: t.beep3 !== false, remind: t.remind60 !== false, undoKey: L0 ? L0.key : '', undoId: L0 ? L0.id : '', undoHard: L0 ? L0.hard : true, ...extra };
}
// a set logged from the notification: the planned kg × the reps (Done) or the typed reps (Reps…), at the time it was tapped
function applyLog(w, L) {
  let [i, j] = String(L.key).split(':').map(Number);
  if (!w.ex[i] || w.ex[i].id !== L.exId) { i = w.ex.findIndex(e => e.id === L.exId && e.sets.some(z => !z.done)); if (i < 0) return null; j = curSet(w.ex[i]); }
  const e = w.ex[i], st = e.sets[j]; if (!st) return null;
  if (L.skip) { NSKIP.add(`${e.id}:${j}`); return { i, j }; }
  if (st.done) return { i, j };
  if (L.kg) st.kg = L.kg; else if (st.kg == null) st.kg = null;
  st.r = L.reps; st.done = true; st.nf = 1; if (L.at) st.at = L.at;
  LASTTICK = { key: `${i}:${j}`, id: e.id, hard: !isW(st) };
  const G = group(w, i), more = G.some(k => curSet(w.ex[k]) >= 0);
  if (!more) { const nx = G[G.length - 1] + 1; if (nx < w.ex.length) w.cur = nx; }
  return { i, j };
}
function unlog(w, key) {
  const [i, j] = String(key).split(':').map(Number), st = w.ex[i] && w.ex[i].sets[j]; if (!st) return;
  st.done = false; delete st.nf; delete st.at; if (LASTTICK && LASTTICK.key === key) LASTTICK = null;
  if (w.cur > i) w.cur = i;
}
// the notification's state after a tap: its rest (or none) becomes the app's
function restFrom(ev) {
  if (ev.mode === 'rest' && ev.endAt > Date.now()) { RS = { end: +ev.endAt, total: +ev.rest || Math.round((ev.endAt - Date.now()) / 1000), ex: (active() || {}).cur || 0 }; }
  else RS = null;
  saveRS();
}
function restAfter(nx) { const w = active(), G = group(w, nx.i), s = nx.e.sets[nx.j]; if ((G.length > 1 && nx.i !== G[G.length - 1]) || (s && s.t === 'd')) return 0; const last = w.ex[G[G.length - 1]]; return restFor(last.id, last) || 0; }
function notifyWorking() { const nx = nextUp(); if (!nx) return; showWo(nx.txt.split(' · ').slice(0, 2).join(' · '), `${woHead()}${nx.txt.split(' · ')[2] ? ' · ' + nx.txt.split(' · ')[2] : ''}`, [{ action: 'done', title: '✓ Set done' }, { action: 'open', title: 'Open' }], false, nativeQ('set', { restSec: restAfter(nx) })); }
function notifyRest() { const nx = nextUp(), at = new Date(RS.end); showWo(`Rest until ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}:${String(at.getSeconds()).padStart(2, '0')}`, `${nx ? 'Next: ' + nx.txt : woHead()}`, [{ action: 'add15', title: '+15 s' }, { action: 'skip', title: 'Skip rest' }], false, nativeQ('rest', { title: nx ? 'Rest · next: ' + nx.txt.split(' · ').slice(0, 2).join(' · ') : 'Rest', body: nx ? nx.txt : woHead(), endAt: RS.end, restSec: RS.total })); }
function notifyOver() { const nx = nextUp(); if (!nx) return; showWo(`Rest over. Go: set ${nx.j + 1}`, nx.txt, [{ action: 'done', title: '✓ Set done' }, { action: 'add15', title: '+15 s' }], true, nativeQ('over', { restSec: restAfter(nx) })); }
async function notifyClear() { if (WN()) return WN().clear().catch(() => { }); try { const reg = await navigator.serviceWorker.ready; (await reg.getNotifications({ tag: 'wo' })).forEach(n => n.close()); } catch (e) { } }
export function notifAction(a0, at0) {
  const ev = a0 && typeof a0 === 'object' ? a0 : null;
  const [a, ts] = ev ? [ev.id, ev.at] : String(a0).split('|'), at = +(at0 || ts) || 0; // Android buttons say when they were tapped
  const w = active(); if (!w) return notifyClear();
  if (ev && (a === 'log' || a === 'skipset' || a === 'undo' || a === 'drain')) {
    if (a === 'drain') { let logs = [], und = []; try { logs = JSON.parse(ev.logs || '[]'); und = JSON.parse(ev.undone || '[]'); } catch (e) { } und.forEach(k => unlog(w, k)); logs.forEach(L => applyLog(w, L)); }
    else if (a === 'undo') unlog(w, ev.key);
    else applyLog(w, { ...ev, skip: a === 'skipset' || ev.skip });
    restFrom(ev); X.saveDay(D());
    if (RS) notifyRest(); else if (ev.mode === 'over') { clearTimeout(overT); overT = setTimeout(() => { overT = null; X.draw(); }, 6000); notifyOver(); } else if (woQueue(w).items.length) notifyWorking(); else showWo('Workout done', 'Open Locked In to finish', [], false, nativeQ('done', {}));
    return X.draw();
  }
  if (a === 'done') { const nx = nextUp(); if (nx) { tickSet(nx.i, nx.j, true); if (RS && !RS.hold && at && at < Date.now()) { RS.end = at + RS.total * 1000; saveRS(); notifyRest(); X.draw(); } } return; }
  if (a === 'add30' && RS) { RS.end += 30000; RS.total += 30; saveRS(); notifyRest(); return X.draw(); }
  if (a === 'add30' && !RS) { const w = active(); return startRest(w.cur || 0, 30); }
  if (a === 'add15' && RS) { RS.end += 15000; RS.total += 15; saveRS(); notifyRest(); return X.draw(); }
  if (a === 'add15' && !RS) { const w = active(); return startRest(w.cur || 0, 15); }
  if (a === 'skip') return restDone(true);
}

/* ---------- strength rank ---------- */
// e1RM ÷ bodyweight at Beginner, Novice, Intermediate, Advanced, Elite (men; women use the second row).
const STD = {
  squat: ['Squat', ['Barbell_Squat', 'Barbell_Full_Squat', 'Smith_Machine_Squat'], [0.75, 1.25, 1.5, 2, 2.5], [0.5, 0.8, 1.1, 1.5, 1.9]],
  bench: ['Bench Press', ['Barbell_Bench_Press_-_Medium_Grip', 'Smith_Machine_Bench_Press', 'Bench_Press_-_Powerlifting'], [0.5, 0.75, 1, 1.5, 2], [0.25, 0.45, 0.65, 0.95, 1.25]],
  dead: ['Deadlift', ['Barbell_Deadlift', 'Trap_Bar_Deadlift'], [1, 1.5, 2, 2.5, 3], [0.6, 0.95, 1.3, 1.75, 2.2]],
  ohp: ['Overhead Press', ['Standing_Military_Press', 'Seated_Barbell_Military_Press', 'Barbell_Shoulder_Press'], [0.35, 0.55, 0.75, 1, 1.25], [0.2, 0.35, 0.5, 0.7, 0.9]],
  row: ['Barbell Row', ['Bent_Over_Barbell_Row'], [0.5, 0.75, 1, 1.25, 1.5], [0.3, 0.45, 0.65, 0.9, 1.15]],
  incline: ['Incline Bench', ['Barbell_Incline_Bench_Press_-_Medium_Grip'], [0.4, 0.65, 0.85, 1.2, 1.6], [0.2, 0.35, 0.55, 0.8, 1.05]],
  dbbench: ['Dumbbell Bench (each)', ['Dumbbell_Bench_Press'], [0.15, 0.25, 0.37, 0.5, 0.65], [0.08, 0.15, 0.22, 0.32, 0.42]],
  dbsp: ['Dumbbell Shoulder Press (each)', ['Dumbbell_Shoulder_Press'], [0.1, 0.17, 0.25, 0.35, 0.45], [0.06, 0.1, 0.15, 0.22, 0.3]],
  pulldown: ['Lat Pulldown', ['Wide-Grip_Lat_Pulldown', 'Close-Grip_Front_Lat_Pulldown', 'V-Bar_Pulldown'], [0.5, 0.75, 1, 1.2, 1.5], [0.3, 0.5, 0.7, 0.9, 1.1]],
  crow: ['Seated Cable Row', ['Seated_Cable_Rows'], [0.5, 0.75, 1, 1.25, 1.5], [0.3, 0.5, 0.7, 0.9, 1.1]],
  legpress: ['Leg Press', ['Leg_Press'], [1.5, 2.25, 3, 4, 5], [1, 1.6, 2.3, 3.1, 4]],
  curl: ['Barbell Curl', ['Barbell_Curl', 'EZ-Bar_Curl'], [0.2, 0.4, 0.6, 0.85, 1.1], [0.1, 0.2, 0.35, 0.5, 0.65]],
  hip: ['Hip Thrust', ['Barbell_Hip_Thrust'], [0.75, 1.25, 1.75, 2.5, 3.25], [0.5, 1, 1.5, 2.1, 2.8]],
  pullup: ['Pull-up (reps)', ['Pullups', 'Chin-Up'], [1, 5, 10, 15, 22], [1, 2, 5, 9, 14], true],
  dips: ['Dips (reps)', ['Dips_-_Chest_Version', 'Dips_-_Triceps_Version', 'Parallel_Bar_Dip'], [2, 8, 15, 25, 35], [1, 3, 8, 14, 22], true],
  pushup: ['Push-ups (reps)', ['Pushups'], [5, 15, 30, 45, 60], [2, 8, 18, 30, 42], true]
};
export const TIERS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Legend'];
const TIER_C = ['#7C8798', '#B87333', '#A9B4C2', '#E0A21F', '#52B7C9', '#5E7BFF', '#14213D'];
const ANCH = [150, 300, 500, 750, 950];
function scoreOf(v, lv) { if (v <= 0) return 0; if (v < lv[0]) return Math.round(ANCH[0] * v / lv[0]); for (let k = 1; k < 5; k++) if (v < lv[k]) return Math.round(ANCH[k - 1] + (ANCH[k] - ANCH[k - 1]) * (v - lv[k - 1]) / (lv[k] - lv[k - 1])); return Math.min(1050, Math.round(950 + 100 * (v - lv[4]) / (lv[4] * 0.15))); }
export function tierOf(score) { const ti = Math.min(6, Math.floor(score / 150)), step = ti === 6 ? '' : ['I', 'II', 'III'][Math.min(2, Math.floor((score - ti * 150) / 50))]; return { ti, name: TIERS[ti] + (step ? ' ' + step : ''), next: ti === 6 ? 0 : (ti * 150 + (Math.min(2, Math.floor((score - ti * 150) / 50)) + 1) * 50) - score }; }
const LEVEL_N = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];
function liftBest(ids, before) {
  let b = null; for (const id of ids) hist(id, before).forEach(h => h.sets.forEach(s => { if (isW(s) || (s.r || 0) > 12 || !s.r) return; if (!b || e1rm(s) > e1rm(b) || (!s.kg && s.r > b.r)) b = { ...s, id }; }));
  return b;
}
export function rankOf(before) {
  if (!X || !X.S.settings) return null;
  const bwKg = X.curWeight(before) || X.S.settings.startWeight || 80, fem = X.S.settings.sex === 'f', lifts = [];
  for (const [k, [name, ids, m, f, reps]] of Object.entries(STD)) {
    const b = reps ? (() => { let r = null; ids.forEach(id => hist(id, before).forEach(h => h.sets.forEach(s => { if (!isW(s) && (s.r || 0) > ((r && r.r) || 0)) r = { ...s, id }; }))); return r; })() : liftBest(ids, before);
    if (!b) continue;
    const v = reps ? (b.r || 0) : e1rm(b) / bwKg, lv = fem ? f : m, sc = scoreOf(v, lv), lvl = lv.filter(x => v >= x).length;
    lifts.push({ k, sc, ...tierOf(sc), name, e1: reps ? null : Math.round(e1rm(b)), reps: reps ? b.r : null, ratio: reps ? null : C.round(v, 2), level: lvl ? LEVEL_N[lvl - 1] : 'Below beginner', dots: reps ? null : Math.round(dots(e1rm(b), bwKg, fem)) });
  }
  if (!lifts.length) return null;
  const score = Math.round(lifts.reduce((s, l) => s + l.sc, 0) / lifts.length);
  return { score, ...tierOf(score), lifts: lifts.length, list: lifts.sort((a, b) => b.sc - a.sc) };
}
// DOTS: compares lifters of different bodyweights (used for the friends strength board)
export function dots(kg, bw, fem) { const c = fem ? [-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706] : [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093]; const x = Math.max(40, Math.min(fem ? 150 : 210, bw)); return 500 / (c[0] + c[1] * x + c[2] * x * x + c[3] * x ** 3 + c[4] * x ** 4) * kg; }
function badgeSVG(rk, size = 96) { const col = TIER_C[rk.ti]; return `<svg class="badge" width="${size}" height="${size * 1.12}" viewBox="0 0 96 108" aria-hidden="true"><path d="M48 4l40 16v34c0 26-18 42-40 50C26 96 8 80 8 54V20z" fill="${col}"/><path d="M48 14l30 12v28c0 20-13 33-30 40-17-7-30-20-30-40V26z" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><text x="48" y="64" text-anchor="middle" font-family="Alexandria,sans-serif" font-weight="800" font-size="${rk.ti === 6 ? 15 : 24}" fill="#fff">${rk.ti === 6 ? 'LGND' : rk.name.split(' ')[1] || ''}</text></svg>`; }
/* ---------- muscles this week ---------- */
const MAJOR = ['chest', 'shoulders', 'lats', 'middle back', 'traps', 'biceps', 'triceps', 'forearms', 'abdominals', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'lower back'];
export function muscleSets(from, to) {
  const out = {}, lastAt = {};
  MAJOR.forEach(m => { out[m] = 0; });
  for (const k of sessions()) { if (k < from || k > to) continue; const w = X.S.days[k].wo; (w.ex || []).forEach(e => { const x = ex(e.id), n = (e.sets || []).filter(s => s.done && !isW(s)).length; if (!n) return; x.pm.forEach(m => { out[m] = (out[m] || 0) + n; lastAt[m] = Math.max(lastAt[m] || 0, w.t1 || Date.parse(k)); }); x.sm.forEach(m => { out[m] = (out[m] || 0) + n / 2; }); }); }
  return { sets: out, lastAt };
}
function recoverDays(m, sets, lastAt) { if (!lastAt[m]) return 0; const need = (sets[m] >= 6 ? 72 : 48) * 3600e3, left = lastAt[m] + need - Date.now(); return left > 0 ? Math.ceil(left / 86400e3) : 0; }
const heat = v => v <= 0 ? 'var(--mm0)' : v < 5 ? 'var(--mm1)' : v < 10 ? 'var(--mm2)' : v < 16 ? 'var(--mm3)' : 'var(--mm4)';
// o: {still: no taps, heat: colour for a set count, base, gap, muted: explicit colours (for the share image), front, rear, label}
function bodySVG(sets, o = {}) {
  const hc = o.heat || heat, c = m => hc(sets[m] || 0), g = (m, inner) => `<g${o.still ? '' : ` data-act="tr-muscle" data-v="${m}"`} fill="${c(m)}"><title>${esc(musL(m))}: ${C.round(sets[m] || 0, 1)} sets</title>${inner}</g>`;
  const arL = x => X && X.S.settings && X.S.settings.lang === 'ar' ? (trText(x) ?? x) : x, base = o.base || 'var(--mm0)', gapc = o.gap || 'var(--surface)', mut = o.muted || 'var(--muted)';
  const front = `<g transform="translate(18,6)"><circle cx="55" cy="16" r="13" fill="${base}"/><rect x="49" y="28" width="12" height="9" rx="3" fill="${base}"/>
  ${g('shoulders', '<ellipse cx="30" cy="46" rx="12" ry="10"/><ellipse cx="80" cy="46" rx="12" ry="10"/>')}${g('chest', '<path d="M42 40h26l3 24-16 6-16-6z"/>')}
  ${g('abdominals', '<rect x="44" y="72" width="22" height="44" rx="6"/>')}<path d="M36 70l7 2v42l-8-6z" fill="${base}"/><path d="M74 70l-7 2v42l8-6z" fill="${base}"/>
  ${g('biceps', '<rect x="17" y="56" width="11" height="34" rx="5.5" transform="rotate(8 22 56)"/><rect x="82" y="56" width="11" height="34" rx="5.5" transform="rotate(-8 88 56)"/>')}
  ${g('forearms', '<rect x="11" y="92" width="10" height="34" rx="5" transform="rotate(8 16 92)"/><rect x="89" y="92" width="10" height="34" rx="5" transform="rotate(-8 94 92)"/>')}
  ${g('quadriceps', '<path d="M38 120h16l-1 64h-14z"/><path d="M56 120h16l-1 64h-14z"/>')}${g('calves', '<rect x="38" y="190" width="13" height="44" rx="6"/><rect x="59" y="190" width="13" height="44" rx="6"/>')}
  <g stroke="${gapc}" stroke-width="1.6"><line x1="55" y1="40" x2="55" y2="68"/><line x1="55" y1="72" x2="55" y2="116"/><line x1="44" y1="86" x2="66" y2="86"/><line x1="44" y1="100" x2="66" y2="100"/></g>
  <text x="55" y="246" text-anchor="middle" font-size="11" font-family="Alexandria,Roboto,Arial,sans-serif" fill="${mut}">${esc(o.front || arL('Front'))}</text></g>`;
  const back = `<g transform="translate(168,6)"><circle cx="55" cy="16" r="13" fill="${base}"/>${g('traps', '<path d="M40 32h30l6 14-21 14-21-14z"/>')}
  ${g('shoulders', '<ellipse cx="30" cy="46" rx="12" ry="10"/><ellipse cx="80" cy="46" rx="12" ry="10"/>')}${g('lats', '<path d="M34 56l20 8v38l-14-8z"/><path d="M76 56l-20 8v38l14-8z"/>')}
  ${g('middle back', '<rect x="47" y="64" width="16" height="20" rx="4"/>')}${g('lower back', '<rect x="46" y="96" width="18" height="20" rx="5"/>')}
  ${g('triceps', '<rect x="17" y="56" width="11" height="34" rx="5.5" transform="rotate(8 22 56)"/><rect x="82" y="56" width="11" height="34" rx="5.5" transform="rotate(-8 88 56)"/>')}
  ${g('forearms', '<rect x="11" y="92" width="10" height="34" rx="5" transform="rotate(8 16 92)"/><rect x="89" y="92" width="10" height="34" rx="5" transform="rotate(-8 94 92)"/>')}
  ${g('glutes', '<ellipse cx="46" cy="128" rx="10" ry="12"/><ellipse cx="64" cy="128" rx="10" ry="12"/>')}${g('hamstrings', '<path d="M38 142h15l-1 42h-13z"/><path d="M57 142h15l-1 42h-13z"/>')}
  ${g('calves', '<ellipse cx="45" cy="204" rx="7" ry="16"/><ellipse cx="65" cy="204" rx="7" ry="16"/>')}<text x="55" y="246" text-anchor="middle" font-size="11" font-family="Alexandria,Roboto,Arial,sans-serif" fill="${mut}">${esc(o.rear || arL('Rear'))}</text></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="bodymap" viewBox="0 0 300 254" width="300" height="254" role="img" aria-label="${esc(o.label || 'Muscles trained this week')}">${front}${back}</svg>`;
}
export function musclesHTML(from, to) {
  const { sets, lastAt } = muscleSets(from, to), list = MAJOR.slice().sort((a, b) => (sets[b] || 0) - (sets[a] || 0));
  return `<section class="card"><div class="spread"><h2 style="margin:0">This week</h2><span class="sub">${X.fmt(from)} – ${X.fmt(to)}</span></div>${bodySVG(sets)}
  <div class="mmleg"><span>0 sets</span><i></i><span>16+</span></div></section>
  <section class="card"><div class="card-h"><h2>Sets per muscle</h2></div><p class="hint">The dashed zone is 10–20 hard sets a week, the usual range for growth. Secondary muscles count half. Tap a muscle for its exercises.</p>
  ${list.map(m => { const v = C.round(sets[m] || 0, 1), r = recoverDays(m, sets, lastAt); return `<button class="mb" data-act="tr-muscle" data-v="${m}"><span>${esc(musL(m))}</span><span class="tr"><i style="width:${Math.min(100, v / 24 * 100)}%;background:${heat(v)}"></i></span><small class="num">${v} · ${r ? `${r} day${r > 1 ? 's' : ''}` : 'ready'}</small></button>`; }).join('')}</section>`;
}
function openMuscle(m, from, to) {
  const rows = [];
  for (const k of sessions()) { if (k < from || k > to) continue; (X.S.days[k].wo.ex || []).forEach(e => { const x = ex(e.id), n = (e.sets || []).filter(s => s.done && !isW(s)).length; if (n && (x.pm.includes(m) || x.sm.includes(m))) rows.push({ k, e, n, prim: x.pm.includes(m) }); }); }
  sheet(rows.length ? `<div class="card list2 flat">${rows.map(r => `<button class="lrow exr" data-act="tr-exinfo" data-v="${r.e.id}">${thumb(r.e.id)}<span class="lt"><b>${esc(exName(r.e))}</b><small>${X.fmt(r.k)} · ${r.n} sets${r.prim ? '' : ' (counts half)'}</small></span><span class="le">›</span></button>`).join('')}</div>` : `<p class="hint">Nothing for ${esc(musL(m))} this week yet.</p>`, musL(m));
}
let MUSW = null;
export function setMuscleWeek(from, to) { MUSW = [from, to]; }

/* ---------- league points (Saturday to Friday) ---------- */
export function leagueWeek(from) {
  const S = X.S, t = X.today(); let pts = 0, days = 0, wos = 0, rec = 0, cd = 0;
  for (let i = 0; i < 7; i++) {
    const dt = C.addDays(from, i); if (dt > t) break; const d = S.days[dt] || {};
    if (C.evalDay(S.settings, d, dt).complete) { pts += 10; days++; }
    if (d.wo && d.wo.t1 && !d.wo.imported) { pts += 5; wos++; const p = prCount(dt); pts += p * 3; rec += p; }
    if ((d.stamina || []).some(s => s.src === 'finisher') || (d.sports || []).length) { pts += 2; cd++; }
    if ((S.settings.cheered || {})[dt]) pts += 1;
  }
  if (X.focusHit && X.focusHit(from)) pts += 5;
  return { pts, days, wo: wos, rec, cd };
}

/* ---------- library ---------- */
function libHTML() {
  if (!DB) return `<p class="hint center">Loading exercises…</p>`;
  const f = X.S.trLib = X.S.trLib || { q: '', m: '', e: '' };
  return `<section class="card lib"><input class="in" id="tr-q" type="search" placeholder="Search ${nLib()} exercises" value="${esc(f.q)}" autocomplete="off">
  <div class="chips">${libChips(f)}</div>
  <select class="in" id="tr-fe" aria-label="Equipment"><option value="">Any equipment</option>${Object.keys(EQ_L).filter(Boolean).map(k => `<option value="${k}" ${f.e === k ? 'selected' : ''}>${esc(eqL(k))}</option>`).join('')}</select></section>
  <div id="tr-res">${resHTML(filterLib(f), X.S.trPick ? 'tr-pickex' : 'tr-exinfo')}</div>`;
}
const libChips = f => ['', '_cardio', ...MUSCLES.slice(0, 14)].map(m => `<button data-act="tr-fm" data-v="${m}" aria-pressed="${f.m === m}">${m === '_cardio' ? 'Cardio' : m ? esc(musL(m)) : 'All'}</button>`).join('');
function filterLib(f) {
  const q = (f.q || '').toLowerCase().trim(), words = q.split(/\s+/).filter(Boolean);
  return DB.list.filter(x => (!f.m || (f.m === '_cardio' ? x.cat === 'cardio' : x.pm.includes(f.m))) && (!f.e || x.eq === f.e) && (!words.length || words.every(w => x.name.toLowerCase().includes(w))))
    .sort((a, b) => (a.cat === 'strength' ? 0 : 1) - (b.cat === 'strength' ? 0 : 1) || (a.lv === 'b' ? 0 : 1) - (b.lv === 'b' ? 0 : 1) || a.name.localeCompare(b.name)).slice(0, 60);
}
function resHTML(res, act) {
  if (!res.length) return `<p class="hint center">No exercises match.</p>`;
  return `<div class="card list2">${res.map(x => `<button class="lrow exr" data-act="${act}" data-v="${x.id}">${thumb(x.id)}<span class="lt"><b>${esc(x.name)}</b><small>${esc(meta(x))}</small></span><span class="le">›</span></button>`).join('')}</div>`;
}

/* ---------- sheets ---------- */
function sheet(html, label, scope = 'tr') {
  X.setSH({ scope }); const s = $('sheet'); s.hidden = false;
  s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grab" aria-hidden="true"></div><div class="spread"><h2>${esc(label)}</h2><button class="x" data-act="closesheet" aria-label="Close">×</button></div>${html}</div>`;
}
function chartSVG(pts, unit) {
  if (pts.length < 2) return `<p class="hint">The chart appears after two sessions.</p>`;
  const W = 330, H = 120, vs = pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs), sp = mx - mn || 1;
  const xy = pts.map((p, i) => [8 + i * (W - 40) / (pts.length - 1), 12 + (H - 34) * (1 - (p.v - mn) / sp)]);
  const L = xy[xy.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Progress chart"><g stroke="var(--line)"><line x1="0" y1="12" x2="${W}" y2="12"/><line x1="0" y1="${H - 22}" x2="${W}" y2="${H - 22}"/></g><polyline fill="none" stroke="var(--ink)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${xy.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"/><circle cx="${L[0]}" cy="${L[1]}" r="5" fill="var(--gold)"/><text x="${Math.min(L[0], W - 50)}" y="${Math.max(10, L[1] - 9)}" font-size="11" font-weight="700" fill="var(--ink)">${C.round(pts[pts.length - 1].v, 1)} ${unit}</text><text x="0" y="${H - 4}" font-size="9.5" fill="var(--muted)">${esc(X.fmt(pts[0].d))}</text><text x="${W}" y="${H - 4}" text-anchor="end" font-size="9.5" fill="var(--muted)">${esc(X.fmt(pts[pts.length - 1].d))}</text></svg>`;
}
async function openExercise(id) {
  await loadDB(); const x = ex(id), H = hist(id), mode = X.S.trChart || 'e1';
  const per = H.map(h => { const ws = h.sets.filter(s => !isW(s)); return { d: h.date, e1: Math.max(0, ...ws.map(e1rm)), heavy: Math.max(0, ...ws.map(s => s.kg || 0)), vol: ws.reduce((a, s) => a + (s.kg || 0) * (s.r || 0), 0), reps: Math.max(0, ...ws.map(s => s.r || 0)) }; });
  const all = H.flatMap(h => h.sets.filter(s => !isW(s))), b = bestSet(all), heavy = all.reduce((a, s) => !a || (s.kg || 0) > (a.kg || 0) || ((s.kg || 0) === (a.kg || 0) && (s.r || 0) > (a.r || 0)) ? s : a, null), mostR = all.reduce((a, s) => !a || (s.r || 0) > (a.r || 0) ? s : a, null), bv = per.reduce((a, p) => Math.max(a, p.vol), 0);
  const rkL = (() => { const rk = rankOf(); return rk && rk.list.find(l => STD[l.k][1].includes(id)); })(), note = (T() && (T().notes || {})[id]) || '';
  const body = () => `${photos(id)}<p class="sub">${esc(x.pm.map(musL).join(', '))}${x.sm.length ? ` · also ${esc(x.sm.map(musL).join(', '))}` : ''} · ${esc(eqL(x.eq))} · ${x.lv === 'b' ? 'Beginner' : x.lv === 'i' ? 'Intermediate' : 'Advanced'}</p>
  ${H.length ? `<div class="chips">${[['e1', 'Best 1-rep max'], ['heavy', 'Heaviest'], ['vol', 'Volume']].map(([k, l]) => `<button data-act="tr-chart" data-v="${k}:${id}" aria-pressed="${mode === k}">${l}</button>`).join('')}</div>${chartSVG(per.filter(p => p[mode === 'e1' ? 'e1' : mode] > 0).map(p => ({ d: p.d, v: p[mode === 'e1' ? 'e1' : mode] })), mode === 'vol' ? 'kg' : 'kg')}
  <div class="rec"><div><b class="num">${b && b.kg ? Math.round(e1rm(b)) + ' kg' : '–'}</b><span>Best est. 1-rep max</span></div><div><b class="num">${heavy && heavy.kg ? setTxt(heavy) : '–'}</b><span>Heaviest set</span></div><div><b class="num">${mostR ? setTxt(mostR) : '–'}</b><span>Most reps</span></div><div><b class="num">${bv ? Math.round(bv).toLocaleString('en') + ' kg' : '–'}</b><span>Best session volume</span></div></div>` : `<p class="hint">No sets logged yet.</p>`}
  ${rkL ? `<div class="card list2 flat"><div class="lrow static"><span class="lic" style="background:${TIER_C[rkL.ti]};color:#fff">★</span><span class="lt"><b>${esc(tierOf(rkL.sc).name)} on this lift</b><small>${rkL.e1 ? `${rkL.ratio} × bodyweight · ${esc(rkL.level)}` : `${rkL.reps} reps · ${esc(rkL.level)}`}</small></span></div></div>` : ''}
  <label class="full">Note (shows every time you do it)<textarea class="in" rows="2" maxlength="140" data-trnote="${esc(id)}" placeholder="Seat height, grip, cues…">${esc(note)}</textarea></label>
  ${CX[id] ? '' : `<details class="howd"><summary>How to do it</summary>${HOW ? `<ol class="howto">${(HOW[id] || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : `<p class="hint">Loading steps…</p>`}</details>`}
  <a class="btn block" href="${ytURL(x.name)}" target="_blank" rel="noopener">▶ Watch form videos</a>
  ${H.length ? `<h3 class="grp">History</h3><div class="card list2 flat">${H.slice(-8).reverse().map(s => `<div class="lrow static"><span class="lic">•</span><span class="lt"><b class="num">${s.sets.map(z => (isW(z) ? 'W ' : '') + setTxt(z)).join(', ')}</b><small>${X.fmt(s.date)}</small></span></div>`).join('')}</div>` : ''}
  ${active() ? `<button class="btn primary block" data-act="tr-pickex" data-v="${id}">Add to this workout</button>` : ''}`;
  sheet(body(), x.name);
  if (!HOW) { await loadHow(); const s = $('sheet'); if (s && !s.hidden && s.querySelector('.howd')) sheet(body(), x.name); }
}
function openLibPick(target) {
  X.S.trPick = target; loadDB().then(() => {
    const f = X.S.trLib = X.S.trLib || { q: '', m: '', e: '' };
    sheet(`<input class="in" id="tr-q" type="search" placeholder="Search ${nLib()} exercises" value="${esc(f.q)}" autocomplete="off"><div class="chips">${libChips(f)}</div><div id="tr-res">${resHTML(filterLib(f), 'tr-pickex')}</div>`, 'Add exercise', 'trpick');
  });
}
function swapSrc() { const S = X.S; return S.trSwapMode === 'edit' ? S.trEdit.ex[S.trSwap] : S.trSwapMode === 'wedit' ? S.days[S.trWE].wo.ex[S.trSwap] : (active() || { ex: [] }).ex[S.trSwap]; }
function lastTxt(id) { const h = hist(id).pop(); if (!h) return 'never done'; const b = bestSet(h.sets); return b ? `last ${setTxt(b)}` : 'done before'; }
function swapList() {
  const S = X.S, e = swapSrc(), x = ex(e.id), q = (S.trSwapQ || '').trim();
  if (q) return { ok: filterLib({ q, m: '', e: '' }).map(y => y.id).filter(id => id !== e.id), need: [] };
  if (S.trSwapTab === 'recent') { const seen = new Set(); sessions().reverse().forEach(k => X.S.days[k].wo.ex.forEach(z => { if (z.id !== e.id && DB.by[z.id]) seen.add(z.id); })); return { ok: [...seen].slice(0, 30), need: [] }; }
  if (S.trSwapTab === 'all') return { ok: filterLib({ q: '', m: x.pm[0] || '', e: '' }).map(y => y.id).filter(id => id !== e.id), need: [] };
  const pat = e.pat || PG.patternOf(e.id), w = S.trSwapMode === 'live' ? active() : null;
  if (pat) { const cfg = cfgOf(T(), w && w.place), A = PG.alternatives(pat, e.id, cfg.gear, cfg.ctx, exf); if (A.ok.length) return { ok: A.ok, need: A.need.slice(0, 4) }; }
  const alts = new Set(); Object.values(PAT).forEach(tt => { const all = tt.flat(); if (all.includes(e.id)) all.forEach(id => id !== e.id && alts.add(id)); });
  DB.list.filter(y => y.id !== e.id && y.pm[0] === x.pm[0] && y.cat === 'strength').sort((a, b) => (a.eq === x.eq) - (b.eq === x.eq) || (a.lv === 'b' ? -1 : 1)).slice(0, 25).forEach(y => alts.add(y.id));
  return { ok: [...alts], need: [] };
}
function swapResHTML() {
  const L = swapList();
  return `<div class="card list2 flat">${L.ok.map(id => `<button class="lrow exr" data-act="tr-swapto" data-v="${id}">${thumb(id)}<span class="lt"><b>${esc(ex(id).name)} <i class="eqb">${PG.eqTag(id, exf)}</i></b><small>${esc(ex(id).pm.map(musL).slice(0, 2).join(', '))} · ${lastTxt(id)}</small></span><span class="le">›</span></button>`).join('') || '<p class="hint">Nothing here. Try the search or another tab.</p>'}
  ${L.need.map(o => `<div class="lrow exr dis">${thumb(o.id)}<span class="lt"><b>${esc(ex(o.id).name)}</b><small>Needs: ${esc(o.miss)}</small></span></div>`).join('')}</div>`;
}
function openSwap(i, mode = 'live') { const S = X.S; S.trSwap = i; S.trSwapMode = mode; S.trSwapTab = 'same'; S.trSwapQ = ''; S.trSwapScope = 'today'; drawSwap(); }
function drawSwap() {
  const S = X.S, e = swapSrc(); if (!e) return X.closeSheet();
  const w = S.trSwapMode === 'live' ? active() : null, r = w && T().routines && T().routines.find(x => x.id === w.rid), canPlan = !!(r && w.place !== 'home' && r.ex.some(z => z.id === e.id));
  sheet(`<input class="in" id="tr-sq" type="search" placeholder="Search all ${nLib()} exercises" value="${esc(S.trSwapQ || '')}" autocomplete="off">
  <div class="seg wide swtabs">${[['same', 'Same muscle'], ['recent', 'Recent'], ['all', 'All']].map(([k, l]) => `<button data-act="tr-swaptab" data-v="${k}" aria-pressed="${S.trSwapTab === k && !S.trSwapQ}">${l}</button>`).join('')}</div>
  <div id="tr-sres">${swapResHTML()}</div>
  ${canPlan ? `<div class="seg wide">${[['today', 'Only this workout'], ['plan', 'Also in my plan']].map(([k, l]) => `<button data-act="tr-swapscope" data-v="${k}" aria-pressed="${S.trSwapScope === k}">${l}</button>`).join('')}</div>` : ''}
  ${w && e.sets.some(x => x.done) ? `<p class="hint">Sets you already ticked stay as ${esc(exName(e))}.</p>` : ''}`, `Replace ${exName(e)}`, S.trSwapMode === 'live' ? 'tr' : 'trpick');
}
function prevSame(date, w) { const ks = sessions(date).filter(k => { const p = X.S.days[k].wo; return p.rid === w.rid || p.name === w.name; }); return ks.length ? { k: ks[ks.length - 1], w: X.S.days[ks[ks.length - 1]].wo } : null; }
/* ---------- the session summary (v46): lifting and cardio as one session ----------
   Hevy and Lyfta show time, volume, sets and records, then a share card. This adds the cardio as part of the session, the
   change since last time on every exercise, what each record beat, every set, the muscles worked and the strength rank. */
const hm = ts => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const kgTxt = v => Math.round(v).toLocaleString('en-US');
const sessIdx = v => v <= 0 ? 0 : v < 3 ? 1 : v < 6 ? 2 : v < 10 ? 3 : 4; // one session: 3, 6 and 10 sets per muscle
const setLong = (s, timed) => s.kg ? `${C.round(s.kg, 2)} kg × ${s.r || 0}` : timed ? `${s.r || 0} s` : `${s.r || 0} reps`;
const TROPHY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/></svg>';
// the planned parts cut to the seconds done (rounding to whole minutes can leave up to 30 s over: then the whole plan)
const partsDone = (P, sec) => { const tot = P.reduce((a, p) => a + p[1], 0); if (sec >= tot - 30) return P; const out = []; let left = sec; for (const [k, v] of P) { if (left <= 0) break; out.push([k, Math.min(v, left)]); left -= v; } return out.length ? out : null; };
function sessOf(date) {
  const d = X.S.days[date], w = d.wo, st = woStats(w), prev = w.imported ? null : prevSame(date, w), ps = prev && woStats(prev.w);
  const cardio = [
    ...(w.ex || []).filter(e => e.cd && e.sets[0] && e.sets[0].done).map(e => ({ name: exName(e), min: e.cd.min, k: 'other' })),
    ...(d.stamina || []).filter(s => s.src === 'finisher' && !s.ex).map(s => {
      const P0 = s.c25k ? C.c25kParts(s.c25k.w, s.c25k.r) : s.rope ? ropeParts(s.rope.w) : null, P = P0 && partsDone(P0, (s.min || 0) * 60);
      return { name: s.c25k ? `Couch to 5K · Week ${s.c25k.w} · Run ${s.c25k.r}` : s.rope ? `Jump rope · Week ${s.rope.w} · Session ${s.rope.s}` : s.mode, short: s.c25k ? 'Couch to 5K' : /^Jump rope/.test(s.mode || '') ? 'Jump rope' : 'Cardio', min: s.min || 0, t: s.t, P, run: s.run, km: s.km, spd: s.spd, jump: s.jump, rounds: s.rounds, k: s.c25k || /^Run-walk/.test(s.mode || '') ? 'run' : s.rope || /^Jump rope/.test(s.mode || '') ? 'rope' : 'other' };
    })
  ];
  const cdMin = cardio.reduce((a, c) => a + c.min, 0), mx = (a, f) => a.reduce((m, s) => Math.max(m, f(s)), 0), sum = (a, f) => a.reduce((m, s) => m + f(s), 0);
  let reps = 0, nRec = 0;
  const exs = (w.ex || []).filter(e => !e.cd && (e.sets || []).some(s => s.done)).map(e => {
    const all = e.sets.filter(s => s.done), work = all.filter(s => !isW(s)), timed = isTimed(e.id);
    const before = hist(e.id, date).flatMap(h => h.sets.filter(s => !isW(s)));
    const pe = prev && prev.w.ex.find(z => z.id === e.id), pw = pe ? pe.sets.filter(s => s.done && !isW(s)) : [];
    const kg1 = mx(work, s => s.kg || 0), kg0 = mx(before, s => s.kg || 0), e1 = mx(work, e1rm), e0 = mx(before, e1rm), vs = s => (s.kg || 0) * (s.r || 0), v1 = mx(work, vs), v0 = mx(before, vs), r1 = mx(work, s => s.r || 0), r0 = mx(before, s => s.r || 0);
    const rec = [];
    if (before.length && !w.imported) {
      if (kg1 && kg1 > kg0) rec.push({ k: 'kg', l: 'Heaviest weight', v: `${C.round(kg1, 2)} kg`, d: kg0 ? `+${C.round(kg1 - kg0, 2)} kg` : '' });
      if (kg1 && e1 > e0 + 0.5) rec.push({ k: 'e1', l: 'Best estimated 1-rep max', v: `${Math.round(e1)} kg`, d: `+${Math.round(e1 - e0)} kg` });
      if (kg1 && v1 > v0 + 0.5) rec.push({ k: 'vol', l: 'Best set (kg × reps)', v: `${kgTxt(v1)} kg`, d: `+${kgTxt(v1 - v0)} kg` });
      if (!kg1 && !kg0 && r1 > r0) rec.push({ k: 'reps', l: timed ? 'Longest hold' : 'Most reps in a set', v: timed ? `${r1} s` : `${r1}`, d: `+${r1 - r0}` });
    }
    let tag = null;
    if (pw.length) {
      const k0 = mx(pw, s => s.kg || 0), a1 = sum(work, s => s.r || 0), a0 = sum(pw, s => s.r || 0), u = timed ? 's' : 'reps', n = x => timed ? `${x} s` : `${x} rep${x === 1 ? '' : 's'}`;
      tag = kg1 > k0 ? ['up', `+${C.round(kg1 - k0, 2)} kg`] : kg1 < k0 ? ['dn', `−${C.round(k0 - kg1, 2)} kg`] : a1 > a0 ? ['up', `+${n(a1 - a0)}`] : a1 < a0 ? ['dn', `−${n(a0 - a1)}`] : ['eq', 'Same as last time'];
      void u;
    } else if (!before.length && !w.imported) tag = ['new', 'First time'];
    if (!timed) reps += sum(work, s => s.r || 0);
    if (rec.length) nRec++;
    return { e, all, work, top: bestSet(work), rec, tag, vol: sum(work, vs), timed, e1 };
  });
  const mus = {}; exs.forEach(({ e, work }) => { const x = ex(e.id), n = work.length; (x.pm || []).forEach(m => { mus[m] = (mus[m] || 0) + n; }); (x.sm || []).forEach(m => { mus[m] = (mus[m] || 0) + n / 2; }); });
  const r0 = w.imported ? null : rankOf(date), r1 = w.imported ? null : rankOf(C.addDays(date, 1));
  const ss = sessions(), num = ss.filter(k => k <= date).length || 1, ws = C.myWeekStart(X.S.settings, date), wk = ss.filter(k => k >= ws && k <= date).length;
  const end = Math.max(w.t1 || 0, ...cardio.map(c => c.t || 0));
  const pct = ps && ps.vol && st.vol ? Math.round((st.vol - ps.vol) / ps.vol * 100) : null;
  return { d, w, st, prev, ps, pct, cardio, cdMin, exs, reps, nRec, mus, r0, r1, num, wk, end, total: (st.min || 0) + cdMin };
}
// the one bar for the whole session: lifting, then the cardio's own parts (run and walk, or jump and rest)
function stripHTML(s) {
  const segs = [`<i class="lf" style="flex:${Math.max(s.st.min || 1, 1)} 1 0"></i>`];
  s.cardio.forEach(c => { if (c.P) { c.P.forEach(([k, sec]) => segs.push(`<i class="${k}" style="flex:${sec / 60} 1 0"></i>`)); } else segs.push(`<i class="r" style="flex:${c.min} 1 0"></i>`); });
  const aria = [`Lifting ${s.st.min || 0} min`, ...s.cardio.map(c => `${c.short || c.name} ${c.min} min`)].join(', then ');
  return `<div class="sm-strip" role="img" aria-label="${esc(aria)}">${segs.join('')}</div><div class="sm-leg"><span><i class="lf"></i><span>Lifting</span> <b class="num">${s.st.min || 0} min</b></span>${s.cardio.map(c => `<span><i class="r"></i><span>${esc(c.short || c.name)}</span> <b class="num">${c.min} min</b></span>`).join('')}</div>`;
}
function summaryHTML(date) {
  const s = sessOf(date), { w, st, d } = s, live = !w.t1 && !w.imported, prs = w.imported ? 0 : prCount(date);
  const time = w.t0 ? `${hm(w.t0)}–${hm(live ? Date.now() : s.end || w.t1)}` : '';
  const tile = (v, l, sub, cls = '') => `<div class="sm-t"><b class="num">${v}</b><span>${l}</span>${sub ? `<small class="${cls}">${sub}</small>` : ''}</div>`;
  const pend = !live && date === D() && !w.imported && wAfter(w) !== 'none' && !cardioDone(d) && afterWhat(wAfter(w));
  const lbl = (x, n) => x.t === 'w' ? 'W' : x.t === 'd' ? 'D' : x.t === 'f' ? 'F' : String(n);
  const musTop = Object.entries(s.mus).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]).slice(0, 6), mMax = musTop.length ? musTop[0][1] : 1;
  return `<div class="sumv">
  <header class="sm-hero"><span class="sm-k"><span>${live ? 'In progress' : `Workout ${s.num}`}</span> · <span>${X.fmt(date)}</span>${time ? ` · <span class="num">${time}</span>` : ''}</span><h3>${esc(w.name)}</h3>${s.wk > 1 && !live ? `<span class="sm-wk">${s.wk} workouts this week</span>` : ''}</header>
  ${stripHTML(s)}
  <div class="sm-tiles">
    ${(() => { const km = s.cardio.reduce((a0, c) => a0 + (+c.km || 0), 0); return tile(`${s.total} min`, 'Time', s.cdMin ? (km ? `lifting + cardio · ${km.toFixed(2)} km` : 'lifting + cardio') : ''); })()}
    ${st.vol ? tile(`${kgTxt(st.vol)} kg`, 'Volume', s.pct != null ? `${s.pct > 0 ? '▲' : s.pct < 0 ? '▼' : '='} ${Math.abs(s.pct)}% vs last time` : '', s.pct > 0 ? 'up' : s.pct < 0 ? 'dn' : '') : tile(`${s.reps}`, 'Reps', '')}
    ${tile(`${st.sets}`, 'Sets', s.reps && st.vol ? `${s.reps} reps` : '')}
    ${tile(`${s.nRec}`, 'Records', s.nRec ? (s.nRec === 1 ? 'new best' : 'new bests') : s.num === 1 ? 'first workout' : 'none today', s.nRec ? 'up' : '')}
  </div>
  ${s.nRec ? `<h3 class="grp">New records</h3><div class="sm-recs">${s.exs.filter(x => x.rec.length).map(x => `<div class="sm-rec"><span class="tro">${TROPHY}</span><span><b>${esc(exName(x.e))}</b>${x.rec.map(r => `<small><span>${r.l}</span> <span class="num">${r.v}</span>${r.d ? ` <em class="num">${r.d}</em>` : ''}</small>`).join('')}</span></div>`).join('')}</div>` : ''}
  ${s.exs.length ? `<h3 class="grp">Exercises</h3>${s.prev ? `<p class="hint sm-vs">Compared with ${esc(X.fmt(s.prev.k))}</p>` : ''}<div class="sm-exs">${s.exs.map(x => { let n = 0; return `<div class="sm-ex"><div class="sm-exh">${thumb(x.e.id)}<span class="sm-exn"><b>${esc(exName(x.e))}</b><small><span>${x.work.length === 1 ? '1 set' : `${x.work.length} sets`}</span>${x.vol ? ` · <span class="num">${kgTxt(x.vol)} kg</span>` : ''}${x.e1 && !x.timed ? ` · <span>est. 1RM</span> <span class="num">${Math.round(x.e1)} kg</span>` : ''}</small></span>${x.tag ? `<span class="sm-tag ${x.tag[0]}">${x.tag[1]}</span>` : ''}</div>
    <ol class="sm-sets">${x.all.map(z => { if (!isW(z)) n++; return `<li class="${isW(z) ? 'w' : ''}${z === x.top && x.work.length > 1 ? ' top' : ''}"><i>${lbl(z, n)}</i><span class="num">${setLong(z, x.timed)}</span>${z.rpe ? `<em>RPE ${z.rpe}</em>` : ''}${z === x.top && x.rec.length ? `<u class="tro" aria-label="Record">${TROPHY}</u>` : ''}</li>`; }).join('')}</ol></div>`; }).join('')}</div>` : ''}
  ${s.cardio.length ? `<h3 class="grp">Cardio</h3>${s.cardio.map(c => `<div class="sm-cd"><div class="spread"><b>${esc(c.name)}</b><b class="num">${c.min} min</b></div>${c.run ? `<small><span>You ran</span> <span class="num">${C.mmss2(c.run)}</span>${c.km ? ` · <span class="num">About ${c.km.toFixed(1)} km</span>${c.spd ? ` · <span>Run</span> <span class="num">${kmh(c.spd.r)}</span> · <span class="num">${mph(c.spd.r)}</span>` : ''}` : ''}</small>` : c.jump ? `<small><span>You jumped</span> <span class="num">${C.mmss2(c.jump)}</span> <span>in</span> <span class="num">${c.rounds}</span> <span>rounds</span></small>` : ''}${c.P ? c5Bar(c.P, null, c.k === 'rope' ? ropeAria(c.P) : null) : ''}</div>`).join('')}` : ''}
  ${pend ? `<div class="note2 sm-pend"><b>Cardio still to do</b><span>${esc(pend.t)} · ${pend.min} min</span><button class="btn small primary" data-act="tr-cardio">Start it</button></div>` : ''}
  ${musTop.length ? `<h3 class="grp">Muscles worked</h3><div class="sm-mus">${bodySVG(s.mus, { still: true, heat: v => `var(--mm${sessIdx(v)})`, label: 'Muscles worked in this session' })}<div class="sm-mbars">${musTop.map(([m, n]) => `<div><span>${esc(musL(m))}</span><b class="num">${C.round(n, 1)}</b><i style="--p:${Math.round(n / mMax * 100)}%"></i></div>`).join('')}</div></div><p class="hint">Sets per muscle. Muscles that only help count half.</p>` : ''}
  ${s.r1 ? `<button class="sm-rank" data-act="tr-rank">${miniShield(s.r1.ti, 22)}<span><b>Strength rank: ${esc(s.r1.name)}</b><small>${s.r0 && s.r1.score > s.r0.score ? `+${s.r1.score - s.r0.score} points from this workout` : s.r1.next ? `${s.r1.next} points to the next step` : 'Top rank'}</small></span><span class="le">›</span></button>` : ''}
  ${sumExtrasHTML(w, date)}
  ${!w.imported && X.S.settings.group ? `<div class="note2 warn"><b>League</b><span>+5 for the workout${prs ? `, +${prs * 3} for ${prs} record${prs > 1 ? 's' : ''}` : ''}.</span></div>` : ''}
  <div class="sm-bar"><button class="btn primary grow" data-act="tr-share" data-v="${date}">Share</button><button class="btn" data-act="closesheet">Done</button></div></div>`;
}
function openSummary(date) {
  date = date || D(); const d = X.S.days[date], w = d && d.wo; if (!w) return;
  sheet(summaryHTML(date), w.t1 || w.imported ? 'Session summary' : 'Workout so far');
  const sc = $('sheet').querySelector('.sheet'); if (sc) sc.classList.add('full', 'sumsheet');
}
// after a workout: what's next, and the next step where a home weight has been outgrown
function sumExtrasHTML(w, date) {
  if (!DB || w.imported) return '';
  const t = T() || {}, nx = t.routines && nextRoutine(), cfg = cfgOf(t, w.place);
  const steps = cfg.ctx === 'home' ? w.ex.map((e, i) => ({ e, i, st: PG.ladderStep(e, (e.sets || []).filter(s => s.done), cfg, exf) })).filter(x => x.st) : [];
  const nxa = nx && afterWhat(afterOf(nx));
  return `${steps.map(({ e, i, st }) => `<div class="ladder"><b>Time to make ${esc(exName(e).toLowerCase())} harder</b><p class="hint">${(e.sets || []).filter(s => s.done && !isW(s)).map(setTxt).join(', ')}: every set at the top of the range with your heaviest weight.</p><div class="lad n"><u>→</u><span><b>${esc(st.title)}</b>${esc(st.txt)}</span></div>${st.k !== 'buy' ? `<button class="btn primary block" data-act="tr-ladder" data-v="${date}:${i}:${st.k}${st.id ? ':' + st.id : ''}">Use this next time</button>` : ''}</div>`).join('')}
  ${nx && date === X.today() ? `<p class="hint sm-next">${esc(`Next time: ${nx.name}${nxa ? `, then ${nxa.t}` : ''}.`)}</p>` : ''}`;
}

/* ---------- the share image (v46) ----------
   Drawn on a canvas on the phone: Story (9:16) or Post (4:5), the full workout or big numbers, on dark, light, your own photo
   or see-through (a PNG to lay over a photo or video in Instagram or Snapchat). Nothing is uploaded. */
const HEAT_D = ['#2A2E36', '#1E4650', '#23707F', '#2FA2BB', '#7FD3E3'], HEAT_L = ['#E6E9EE', '#C4E6EE', '#7CC7D8', '#2FA2BB', '#0A6B7E'];
let SHC = null, shN = 0;
function openShare(date) { const S = X.S; S.trShare = { fmt: 'story', look: 'full', bg: 'dark', photo: null, ...(S.trShare || {}), date }; drawShare(); }
function drawShare() {
  const o = X.S.trShare, seg = (k, L) => `<div class="seg wide" role="group">${L.map(([v, l]) => `<button data-act="tr-shopt" data-v="${k}:${v}" aria-pressed="${o[k] === v}">${l}</button>`).join('')}</div>`;
  sheet(`<div class="shp ${o.fmt}${o.bg === 'clear' ? ' clear' : ''}"><img id="sh-img" alt="Preview of your share image"></div>
  <div class="shopts"><p class="lbl2">Size</p>${seg('fmt', [['story', 'Story 9:16'], ['post', 'Post 4:5']])}
  <p class="lbl2">Card</p>${seg('look', [['full', 'Full workout'], ['clean', 'Big numbers']])}
  <p class="lbl2">Background</p>${seg('bg', [['dark', 'Dark'], ['light', 'Light'], ['photo', 'My photo'], ['clear', 'See-through']])}
  ${o.bg === 'clear' ? '<p class="hint">See-through: lay it over your own photo or video in Instagram or Snapchat.</p>' : o.bg === 'photo' ? '<p class="hint">Your photo stays on your phone. <button class="link" data-act="tr-shopt" data-v="bg:photo">Pick another</button></p>' : ''}</div>
  <div class="sm-bar"><button class="btn primary grow" data-act="tr-shgo" data-v="share">Share</button><button class="btn" data-act="tr-shgo" data-v="save">Save image</button></div>
  <button class="link sm-back" data-act="tr-summary" data-v="${o.date}">Back to the summary</button>`, 'Share your session');
  const sc = $('sheet').querySelector('.sheet'); if (sc) sc.classList.add('full', 'sumsheet');
  renderShare();
}
// the photo picker lives outside the sheet, so redrawing the sheet never loses it
function photoInput() {
  let f = $('tr-shphoto');
  if (!f) { f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.id = 'tr-shphoto'; f.hidden = true; f.addEventListener('change', () => { const file = f.files && f.files[0]; f.value = ''; if (file) loadPhoto(file); }); document.body.appendChild(f); }
  return f;
}
async function loadPhoto(file) {
  const im = new Image(); im.src = URL.createObjectURL(file);
  try { await im.decode(); } catch (e) { X.toast('Couldn’t open that photo.'); return; }
  const o = X.S.trShare; if (!o) return; o.photo = im; o.bg = 'photo'; drawShare();
}
async function renderShare() {
  const my = ++shN, o = X.S.trShare; let cv;
  try { cv = await cardCanvas(o); } catch (e) { console.error(e); return; }
  if (my !== shN) return; SHC = cv; const im = $('sh-img'); if (im) im.src = cv.toDataURL('image/png');
}
async function shareGo(save) {
  const o = X.S.trShare; if (!o) return;
  const cv = SHC || await cardCanvas(o), blob = await new Promise(r => cv.toBlob(r, 'image/png')), w = X.S.days[o.date].wo;
  return shareImage(blob, `locked-in-${o.date}-${o.fmt}.png`, `${w.name} · Locked In`, save);
}
// share a picture: the Android app's own share sheet (or save to Photos), the browser's share sheet, or a download
export async function shareImage(blob, name, text, save) {
  const N = WN();
  if (N) {
    const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    try { await N.shareImage({ data, name, text: text || '', save: !!save }); if (save) X.toast('Saved to your photos, in the Locked In album.'); return; }
    catch (e) { if (save) { try { await N.shareImage({ data, name, text: text || '', save: false }); return; } catch (e2) { } } }
  }
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  if (!save) { try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); X.toast('Image saved. Post it from your gallery.');
}
function rrect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
async function cardCanvas(o) {
  const s = sessOf(o.date), story = o.fmt === 'story', W = 1080, H = story ? 1920 : 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), ar = (X.S.settings.lang || 'en') === 'ar', tr = x => ar ? (trText(x) ?? x) : x;
  try { await document.fonts.load('800 40px Alexandria'); await document.fonts.load('500 40px Alexandria'); } catch (e) { }
  const light = o.bg === 'light', clear = o.bg === 'clear', photo = o.bg === 'photo' && o.photo;
  const P = light ? { ink: '#15171C', mute: '#5B616B', acc: '#0A6B7E', tile: '#EEF0F3', lift: '#15171C', r: '#0E8FA8', w: '#3E7BEA', e: '#C9CDD3', heat: HEAT_L, gap: '#FFFFFF' }
    : { ink: '#F1F2F4', mute: '#9AA1AC', acc: '#3BB7CF', tile: clear ? 'rgba(11,15,20,.42)' : photo ? 'rgba(11,15,20,.45)' : 'rgba(255,255,255,.07)', lift: '#F1F2F4', r: '#3BB7CF', w: '#6C9CF5', e: 'rgba(255,255,255,.3)', heat: HEAT_D, gap: '#131922' };
  if (photo) {
    const im = o.photo, sc = Math.max(W / im.naturalWidth, H / im.naturalHeight), iw = im.naturalWidth * sc, ih = im.naturalHeight * sc;
    g.drawImage(im, (W - iw) / 2, (H - ih) / 2, iw, ih);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(11,15,20,.6)'); gr.addColorStop(o.look === 'clean' ? .55 : .3, 'rgba(11,15,20,.25)'); gr.addColorStop(1, 'rgba(11,15,20,.88)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  } else if (!clear) { const gr = g.createLinearGradient(0, 0, 0, H); if (light) { gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#EEF1F4'); } else { gr.addColorStop(0, '#18212C'); gr.addColorStop(1, '#0B0F14'); } g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  if (clear) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 12; }
  const M = 80, IW = W - 2 * M, fx = (x, w = 0) => ar ? W - x - w : x;
  const txt = (t, x, y, size, { w = 700, c = P.ink, al = 'left', max = 0, raw = false } = {}) => {
    const str = raw ? (ar ? '⁨' + String(t) + '⁩' : String(t)) : tr(String(t)); let sz = size; const f = () => { g.font = `${w} ${sz}px Alexandria, sans-serif`; }; f();
    if (max) while (g.measureText(str).width > max && sz > 16) { sz -= 2; f(); }
    g.fillStyle = c; g.direction = ar ? 'rtl' : 'ltr'; g.textAlign = ar ? (al === 'left' ? 'right' : al === 'right' ? 'left' : 'center') : al;
    g.fillText(str, ar ? W - x : x, y); return g.measureText(str).width;
  };
  const box = (x, y, w, h, r, c) => { rrect(g, fx(x, w), y, w, h, r); g.fillStyle = c; g.fill(); };
  const dot = (x, y, c) => { g.beginPath(); g.arc(fx(x), y, 10, 0, Math.PI * 2); g.fillStyle = c; g.fill(); };
  // the session bar: lifting, then the cardio's parts
  const KM = s.cardio.reduce((a0, c) => a0 + (+c.km || 0), 0), kmT = KM ? (KM >= 10 ? C.round(KM, 1) : KM.toFixed(2)) : '', runS = s.cardio.reduce((a0, c) => a0 + (c.run || 0), 0);
  const strip = (y, h) => {
    const segs = [['lift', Math.max(s.st.min || 1, 1)]];
    s.cardio.forEach(c => { if (c.P) c.P.forEach(([k, sec]) => segs.push([k, sec / 60])); else segs.push(['r', c.min]); });
    const gap = segs.length > 24 ? 3 : 5, tot = segs.reduce((a, z) => a + z[1], 0), free = IW - gap * (segs.length - 1); let x = M;
    segs.forEach(([k, v]) => { const w = Math.max(3, free * v / tot); box(x, y, w, h, Math.min(8, w / 2), P[k]); x += w + gap; });
    let lx = M; const ly = y + h + 52;
    [[P.lift, 'Lifting', s.st.min || 0], ...s.cardio.map(c => [P.r, c.short || 'Cardio', c.min, c.km])].forEach(([c, l, m, km]) => { dot(lx + 10, ly - 11, c); const a = txt(l, lx + 30, ly, 30, { w: 500, c: P.mute }); const b = txt(tr(`${m} min`) + (km ? ` · ${tr(`${(+km).toFixed(2)} km`)}` : ''), lx + 42 + a, ly, 30, { w: 700, raw: true }); lx += 30 + a + 12 + b + 40; });
  };
  const tiles = (y, h, cols) => {
    const L = [[`${s.total} min`, 'Time', s.cdMin ? 'lifting + cardio' : ''], s.st.vol ? [`${kgTxt(s.st.vol)} kg`, 'Volume', s.pct != null ? `${s.pct > 0 ? '+' : s.pct < 0 ? '−' : ''}${Math.abs(s.pct)}% vs last time` : ''] : [`${s.reps}`, 'Reps', ''], KM ? [`${kmT} km`, 'Distance', runS ? `${C.mmss2(runS)} running` : 'run-walk'] : [`${s.st.sets}`, 'Sets', s.reps && s.st.vol ? `${s.reps} reps` : ''], [`${s.nRec}`, 'Records', s.nRec ? (s.nRec === 1 ? 'new best' : 'new bests') : '']];
    const gp = 20, tw = (IW - gp * (cols - 1)) / cols;
    const vs = h >= 180 ? 72 : 52;
    L.forEach(([v, l, sub], i) => { const x = M + (i % cols) * (tw + gp), yy = y + Math.floor(i / cols) * (h + gp), ly = yy + 46, vy = ly + vs + 6; box(x, yy, tw, h, 26, P.tile); txt(l, x + 30, ly, 28, { w: 500, c: P.mute }); txt(tr(v), x + 30, vy, vs, { w: 800, max: tw - 60, raw: true }); if (sub) txt(sub, x + 30, vy + 36, 24, { w: 500, c: i === 3 || (i === 1 && s.pct > 0) ? P.acc : P.mute, max: tw - 60 }); });
  };
  const head = (yb, yn, ns) => {
    txt('Locked In', M, yb, 38, { w: 800, c: P.acc, raw: true });
    txt(`${X.fmt(o.date)}${s.w.t0 ? ` · ${hm(s.w.t0)}` : ''}`, W - M, yb, 30, { w: 500, c: P.mute, al: 'right', raw: true });
    txt(s.w.name, M, yn, ns, { w: 800, max: IW, raw: true });
    txt(`Workout ${s.num}`, M, yn + 62, 32, { w: 500, c: P.mute });
  };
  const foot = y => { if (s.r1) txt(`Strength rank: ${s.r1.name}`, M, y, 28, { w: 600, c: P.mute }); txt('Tracked with Locked In', W - M, y, 26, { w: 500, c: P.mute, al: 'right' }); };
  if (o.look === 'clean') {
    const y0 = story ? 1180 : 690;
    txt('Locked In', M, story ? 150 : 120, 38, { w: 800, c: P.acc, raw: true }); txt(`${X.fmt(o.date)}`, W - M, story ? 150 : 120, 30, { w: 500, c: P.mute, al: 'right', raw: true });
    txt(s.w.name, M, y0, 104, { w: 800, max: IW, raw: true }); txt(`Workout ${s.num}`, M, y0 + 64, 34, { w: 500, c: P.mute });
    strip(y0 + 110, 30);
    const big = [[`${s.total}`, 'minutes'], s.st.vol ? [kgTxt(s.st.vol), 'kg lifted'] : [`${s.st.sets}`, 'sets'], KM ? [kmT, 'km ran'] : [`${s.nRec}`, s.nRec === 1 ? 'record' : 'records']], cw = IW / 3, by = y0 + (story ? 390 : 340);
    big.forEach(([v, l], i) => { txt(v, M + i * cw, by, story ? 104 : 88, { w: 800, max: cw - 24, raw: true }); txt(l, M + i * cw, by + 50, 30, { w: 500, c: P.mute }); });
    foot(H - (story ? 90 : 60));
    return cv;
  }
  // the full workout
  const yb = story ? 150 : 115, yn = story ? 290 : 240; head(yb, yn, story ? 108 : 92);
  const ys = yn + (story ? 120 : 105); strip(ys, story ? 30 : 26);
  const yt = ys + (story ? 150 : 128), th = story ? 190 : 160; tiles(yt, th, 2);
  let y = yt + 2 * th + 20 + (story ? 90 : 66);
  txt('Exercises', M, y, 32, { w: 600, c: P.mute }); y += story ? 70 : 58;
  const n = story ? 5 : 4, rh = story ? 72 : 60;
  s.exs.slice(0, n).forEach(x => {
    const right = x.top ? setLong(x.top, x.timed) : '', rw = (() => { g.font = `700 ${story ? 36 : 32}px Alexandria, sans-serif`; return g.measureText(tr(right)).width; })();
    txt(`${x.work.length} × `, M, y, story ? 36 : 32, { w: 500, c: P.mute, raw: true });
    txt(exName(x.e), M + (story ? 70 : 62), y, story ? 36 : 32, { w: 600, max: IW - rw - (story ? 130 : 110) - (x.rec.length ? 46 : 0), raw: true });
    txt(tr(right), W - M, y, story ? 36 : 32, { w: 700, al: 'right', raw: true });
    if (x.rec.length) { g.fillStyle = P.acc; g.font = `700 ${story ? 32 : 28}px Alexandria, sans-serif`; g.textAlign = 'center'; g.fillText('★', fx(W - M - rw - 28), y - 2); }
    y += rh;
  });
  if (s.exs.length > n) { txt(`+${s.exs.length - n} more`, M, y, 28, { w: 500, c: P.mute }); y += rh * .7; }
  const musTop = Object.entries(s.mus).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (story && musTop.length && y < H - 400) {
    y += 30; txt('Muscles worked', M, y, 32, { w: 600, c: P.mute }); y += 26;
    const mh = Math.min(300, H - 150 - y), mw = mh * 300 / 254;
    const svg = bodySVG(s.mus, { still: true, heat: v => P.heat[sessIdx(v)], base: P.heat[0], gap: P.gap, muted: P.mute, front: tr('Front'), rear: tr('Rear') });
    try { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode(); g.drawImage(im, fx(M - 10, mw), y, mw, mh); } catch (e) { }
    const bx = M + mw + 30, bw = W - M - bx, mMax = musTop[0][1];
    musTop.forEach(([m, v], i) => { const yy = y + 50 + i * (mh / 4); txt(musL(m), bx, yy, 28, { w: 600, max: bw - 80 }); txt(`${C.round(v, 1)}`, W - M, yy, 28, { w: 700, al: 'right', raw: true }); box(bx, yy + 14, bw, 10, 5, P.tile); box(bx, yy + 14, Math.max(10, bw * v / mMax), 10, 5, P.lift); });
  }
  foot(H - (story ? 70 : 50));
  return cv;
}
function cardioBlock(cd, mode) {
  const m = CARDIO.find(c => c[0] === (mode || cd.mode)) || CARDIO[0];
  return `<section class="card cdblock">${photos(m[0])}<span class="sub">Cardio after lifting</span><h3>${cd.min} min · ${esc(m[1])}</h3><p class="hint"><span>${esc(cd.kind === 'int' ? CARDIO_KIND.int + '.' : 'Easy, steady pace: you can still talk.')}</span> <span>${esc(m[2])}</span></p>
  <div class="row"><button class="btn primary grow" data-act="tr-cdlog" data-v="${cd.min}:${m[0]}">Done: ${cd.min} min</button><button class="btn" data-act="tr-cdlog" data-v="${Math.round(cd.min / 2)}:${m[0]}">Only ${Math.round(cd.min / 2)} min</button></div></section>`;
}
// what "Cardio after lifting" offers, by program: the stamina block (as before), the next Couch to 5K run, or a free pick
function cardioOffer(cd, mode) { const p = cd.program || 'stamina'; return p === 'c25k' ? c25kBlock(mode) : p === 'own' ? ownBlock(cd, mode) : cardioBlock(cd, mode); }
function ownBlock(cd, mode, min) {
  const m0 = mode || cd.mode, n = min || cd.min || 20;
  return `<section class="card cdblock"><span class="sub">Cardio after lifting</span><h3>My own cardio</h3><div class="form"><label>Machine<select class="in" id="own-mode">${CARDIO.map(([k, l]) => `<option value="${k}" ${m0 === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Minutes<select class="in" id="own-min">${[10, 15, 20, 25, 30, 40, 45, 60].map(x => `<option ${x === n ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
  <div class="row"><button class="btn primary grow" data-act="tr-ownlog">Done: log it</button><button class="btn" data-act="closesheet">Not today</button></div></section>`;
}

/* ---------- Couch to 5K (NHS plan, docs/couch-to-5k.md) ----------
   settings.train.c25k = {week, run, where, gap, repeat, ask, log:[{d,w,r,min,feel}]}. Progress moves by finished runs.
   The run timer goes by end times (never by counting ticks), so it survives the WebView pausing; in the Android app the
   workout notification gets the whole session and switches and buzzes on its own with the screen off. */
const C5 = () => { const t = T(); return t.c25k = t.c25k || { week: 1, run: 1, where: 'tm', gap: true, log: [] }; };
const c5Bar = (parts, cur, aria) => `<div class="c5bar${cur != null ? ' thin' : ''}" role="img" aria-label="${esc(aria || c5Aria(parts))}">${parts.map(([k, s], j) => `<i class="${k}${cur == null ? '' : j < cur ? ' past' : j === cur ? ' now' : ''}" style="flex:${s} 1 0"></i>`).join('')}</div>`;
const c5Aria = parts => `5 min walk, then ${C.c25kCore(parts)}, then a 5 min cool-down walk`;
const c5Legend = () => `<div class="c5leg" aria-hidden="true"><span><i class="r"></i>Run</span><span><i class="w"></i>Walk</span><span><i class="e"></i>Warm-up, cool-down</span></div>`;
const c5Yday = () => { const c = C5(), L = c.log || [], last = L[L.length - 1]; return c.gap !== false && last && last.d === C.addDays(D(), -1); };
// treadmill speeds (v47): c25k.spd = {r, w} in km/h (warm-up and cool-down use the walk speed), shown in km/h and mph
const SPD0 = { r: 8.0, w: 5.5 }, SPDR = { r: [1, 20], w: [1, 20] };
const spd = () => { const s = C5().spd || {}; return { r: +s.r || SPD0.r, w: +s.w || SPD0.w }; };
const kindSp = k => k === 'r' ? 'r' : 'w';
const onTM = () => (C5().where || 'tm') === 'tm';
const kmh = k => `${k.toFixed(1)} km/h`, mph = k => `${(k / 1.609344).toFixed(1)} mph`;
const SPDL = { r: 'Run', w: 'Walk (and warm-up, cool-down)' };
const spdSetHTML = () => { const s = spd(); return `<div class="c5spdset"><b>Treadmill speed</b>${['r', 'w'].map(k => `<div class="c5sp"><span><i class="${k}"></i>${SPDL[k]}</span><button class="c5pm" data-act="tr-spd" data-v="${k}:-0.5" aria-label="${SPDL[k]}: slower">−</button><span class="c5sv"><b class="num">${kmh(s[k])}</b><small class="num">${mph(s[k])}</small></span><button class="c5pm" data-act="tr-spd" data-v="${k}:0.5" aria-label="${SPDL[k]}: faster">+</button></div>`).join('')}<p class="hint"><span>Set the incline to 1%: it feels closer to running outside.</span> <span>Run slow enough to talk. Can’t say a full sentence? Go 0.5 slower.</span></p></div>`; };
// distance on the treadmill for the parts done (sec per part), at the speeds set
const runKm = (P, secs) => { const s = spd(); return P.reduce((a, p, j) => a + (secs[j] || 0) * s[kindSp(p[0])] / 3600, 0); };
// step: inside the cardio step after lifting, which has its own "today instead" buttons, so the block leaves them out
function c25kBlock(mode, step) {
  const c = C5(), two = step ? '' : `<div class="c5two"><button class="btn" data-act="tr-c25own">My own cardio</button><button class="btn" data-act="closesheet">Not today</button></div>`;
  const head = (h, s) => `<section class="card cdblock c5blk"><span class="sub c5k">Cardio after lifting · Couch to 5K</span><h3>${h}</h3>${s ? `<p class="hint">${s}</p>` : ''}`;
  if (c.week > C.C25K_WEEKS) return head('You finished Couch to 5K', 'You can run 30 minutes nonstop. Keep it going three times a week, or pick another program in Train.') + `<button class="btn primary block" data-act="tr-c25go" data-v="9:3">Run 30 min</button>${two}</section>`;
  const parts = C.c25kParts(c.week, c.run), st = C.c25kStats(parts), ry = c5Yday();
  const ask = c.ask && c.ask === c.week - 1 && c.run === 1 ? `<div class="note2 warn"><b>Week ${c.ask} felt hard</b><span>Repeat it before Week ${c.week}? Your call.</span><div class="row"><button class="btn small" data-act="tr-c25rep" data-v="1">Repeat Week ${c.ask}</button><button class="btn small ghost" data-act="tr-c25rep" data-v="0">Go on to Week ${c.week}</button></div></div>` : '';
  return head(`Week ${c.week} · Run ${c.run} of 3`, `${st.total} min · you run ${st.run} min of it`) + ask + c5Bar(parts) + c5Legend()
    + `<p class="hint c5desc"><span>5 min brisk walk, then</span> <span class="c5core">${esc(C.c25kCore(parts))}</span>. <span>5 min walk to finish. Slow enough to talk.</span></p>`
    + (onTM() ? spdSetHTML() : '')
    + (ry ? `<div class="c5warn">You ran yesterday. Couch to 5K wants a rest day between runs, so today could be jump rope or easy cardio. Your call.</div><button class="btn primary block" data-act="tr-cdpick" data-v="rope">Jump rope instead</button><button class="btn block" data-act="tr-c25easy">Easy cardio instead (20 min)</button><button class="btn block" data-act="tr-c25go" data-v="${c.week}:${c.run}">Run anyway</button>`
      : `<button class="btn primary block c5start" data-act="tr-c25go" data-v="${c.week}:${c.run}">▶ Start run</button>${two}`) + '</section>';
}
// the Train card: which program, and Couch to 5K's settings
function c25kSetHTML() {
  const c = C5(), started = (c.log || []).length > 0, where = c.where || 'tm';
  const done = C.c25kDone(c);
  return `<div class="c5set">${started || c.week > 9 ? `<div class="spread"><span><b>${c.week > 9 ? 'Finished · 27 of 27 runs' : `Week ${c.week} · Run ${c.run} of 3`}</b><small class="sub" style="display:block">${done} of 27 runs done</small></span><button class="btn small" data-act="tr-c25plan">See the 9 weeks</button></div>`
    : `<div class="c5wk"><b>Start at</b><button class="c5pm" data-act="tr-c25wk" data-v="-1" aria-label="Earlier week">−</button><b class="c5wn">Week ${c.week}</b><button class="c5pm" data-act="tr-c25wk" data-v="1" aria-label="Later week">+</button></div><p class="hint" style="margin-top:-6px">Ran before? Start later. You can repeat a week any time.</p>`}
  <div class="c5row"><b>Where you run</b><div class="seg" role="group" aria-label="Where you run"><button data-act="tr-c25where" data-v="tm" aria-pressed="${where === 'tm'}">Treadmill</button><button data-act="tr-c25where" data-v="out" aria-pressed="${where === 'out'}">Outside</button></div></div>
  ${where === 'tm' ? spdSetHTML() : '<p class="hint">The app times run and walk and buzzes at each switch. It goes by time, no GPS.</p>'}
  <label class="c5gap"><span><b>A rest day between runs</b><small class="hint" style="display:block">The plan asks for it. On the gym day right after a run you get easy cardio instead. You can still run.</small></span><input type="checkbox" data-act="tr-c25gap" ${c.gap !== false ? 'checked' : ''}></label>
  ${started || c.week > 9 ? '' : `<button class="btn primary block" data-act="tr-c25start">Start Couch to 5K at Week ${c.week}</button>`}</div>`;
}
export const c5next = () => { const c = C5(); return c.week > C.C25K_WEEKS ? '9:3' : `${c.week}:${c.run}`; };
const c5On = () => { const cd = T() && T().cardio; return !!(cd && cd.on && cd.program === 'c25k'); };
// "Next in your plan": what comes after the workout, so the run is visible before you start
function c25kThen() {
  if (!c5On()) return '';
  const c = C5(), fin = c.week > C.C25K_WEEKS, st = fin ? null : C.c25kStats(C.c25kParts(c.week, c.run));
  const what = fin ? '<b>Couch to 5K · 30 min run</b>' : c5Yday() ? '<b>easy cardio</b> <span>(you ran yesterday)</span>' : `<b>Couch to 5K · Week ${c.week} · Run ${c.run}</b> <span>· ${st.total} min</span>`;
  return `<button class="c5then" data-act="tr-c25plan"><span class="c5tt"><span>Then:</span> ${what}</span><i aria-hidden="true">›</i></button>`;
}
// Cardio tab: progress, the next run, and a run on any day (not only after the gym)
function c25kCardHTML() {
  if (!T()) return '';
  if (!c5On()) return `<section class="card c5card"><span class="sub c5k">Couch to 5K</span><h3>From walking to 30 minutes of running</h3><p class="hint">The NHS plan: 9 weeks, 3 run-walk sessions a week, offered after your gym workouts.</p><button class="btn block" data-act="tr-cdprog" data-v="c25k">Use Couch to 5K</button></section>`;
  const c = C5(), fin = c.week > C.C25K_WEEKS, done = C.c25kDone(c);
  if (runOn()) return `<section class="card c5card"><span class="sub c5k">Couch to 5K</span><h3>Run in progress</h3><p class="hint">${runHead()}</p><button class="btn primary block" data-act="tr-c25open">Open the run</button></section>`;
  if (fin) return `<section class="card c5card"><span class="sub c5k">Couch to 5K · finished</span><h3>27 of 27 runs</h3><p class="hint">You can run 30 minutes nonstop.</p><button class="btn primary block" data-act="tr-c25go" data-v="9:3">▶ Run 30 min</button><button class="btn block" data-act="tr-c25plan">See the 9 weeks</button></section>`;
  const parts = C.c25kParts(c.week, c.run), st = C.c25kStats(parts);
  return `<section class="card c5card"><span class="sub c5k">Couch to 5K · ${done} of 27 runs</span><h3>Week ${c.week} · Run ${c.run} of 3</h3><p class="hint">${st.total} min · you run ${st.run} min of it</p>${c5Bar(parts)}
  <p class="hint c5desc"><span class="c5core">${esc(C.c25kCore(parts))}</span></p>
  ${c5Yday() ? '<div class="c5warn">You ran yesterday. Couch to 5K wants a rest day between runs. Your call.</div>' : ''}
  <p class="hint">It comes up after your gym workout. On a day without the gym, start it here.</p>
  <button class="btn primary block" data-act="tr-c25go" data-v="${c.week}:${c.run}">▶ Start a run now</button><button class="btn block" data-act="tr-c25plan">See the 9 weeks</button></section>`;
}
const PROGS = [['stamina', 'Stamina program', '12 weeks · 3 easy sessions a week · bike, incline walk, rower. What you have now.'], ['c25k', 'NHS Couch to 5K', '9 weeks · 3 run-walk sessions a week · ends with 30 min of running, about 5 km.'], ['own', 'My own cardio', 'Pick the machine and the minutes each time.']];
function c25kPlanHTML() {
  const c = C5(), cur = Math.min(c.week, 10), done = C.c25kDone(c);
  const tkm = (c.log || []).reduce((a0, l) => a0 + (+l.km || 0), 0);
  return `<p class="hint">${c.week > 9 ? 'Finished · 27 of 27 runs' : `${done} of 27 runs · Week ${c.week}`}${tkm ? ` · ${C.round(tkm, 1)} km so far` : ''}</p><ol class="c5weeks">${C.C25K_SUM.map((sum, i) => {
    const n = i + 1, past = n < cur, now = n === cur;
    return `<li class="${past ? 'past' : now ? 'now' : ''}"><div><b>Week ${n}</b><span>${esc(sum)}</span><em>${past ? 'Done' : now ? `${c.run - 1} of 3` : ''}</em></div>${now ? `<div class="c5runs">${[1, 2, 3].map(r => `<span class="${r < c.run ? 'ok' : r === c.run ? 'next' : ''}">${r < c.run ? `Run ${r} done` : r === c.run ? `Run ${r} next` : `Run ${r}`}</span>`).join('')}</div>` : ''}</li>`;
  }).join('')}</ol><div class="c5two"><button class="btn" data-act="tr-c25repw">Repeat this week</button><button class="btn" data-act="tr-c25prog">Change program</button></div>`;
}

/* ---------- Jump rope (v46): our own 8-week plan, 2 sessions a week, from 4 to 15 minutes of jumping ----------
   settings.train.rope = {week, ses, log:[{d,w,s,min,feel}], ask, repeat}. A session is a 2 min warm-up without the rope,
   rounds of jump and rest, and a 2 min cool-down. The run screen times it: 'r' = jump, 'w' = rest, 'e' = warm-up, cool-down. */
const ROPE_W = [[8, 30, 30], [10, 30, 30], [8, 45, 30], [10, 45, 30], [8, 60, 30], [10, 60, 30], [6, 120, 45], [5, 180, 60]];
const ROPE_WEEKS = 8;
const ropeW = w => ROPE_W[Math.min(ROPE_WEEKS, Math.max(1, w)) - 1];
function ropeParts(w) { const [n, on, off] = ropeW(w), P = [['e', 120]]; for (let i = 0; i < n; i++) { P.push(['r', on]); if (i < n - 1) P.push(['w', off]); } P.push(['e', 120]); return P; }
const ropeStats = P => ({ total: Math.round(P.reduce((a, p) => a + p[1], 0) / 60), jump: C.round(P.filter(p => p[0] === 'r').reduce((a, p) => a + p[1], 0) / 60, 1), rounds: P.filter(p => p[0] === 'r').length });
const secTxt = s => s < 60 ? `${s} s` : `${C.round(s / 60, 1)} min`;
const ropeCore = w => { const [n, on, off] = ropeW(w); return `jump ${secTxt(on)} · rest ${secTxt(off)}, ${n} rounds`; };
const ropeAria = P => `2 min warm-up, then ${ropeStats(P).rounds} rounds of jumping, then a 2 min cool-down`;
const RP = () => { const t = T(); return t.rope = t.rope || { week: 1, ses: 1, log: [] }; };
const ropeDone = c => c ? Math.min(16, (Math.min(c.week, ROPE_WEEKS + 1) - 1) * 2 + (c.week > ROPE_WEEKS ? 0 : c.ses - 1)) : 0;
const ropeNow = () => { const c = RP(), fin = c.week > ROPE_WEEKS; return { w: fin ? ROPE_WEEKS : c.week, s: fin ? 2 : c.ses, fin }; };
const ropeLegend = () => `<div class="c5leg" aria-hidden="true"><span><i class="r"></i>Jump</span><span><i class="w"></i>Rest</span><span><i class="e"></i>Warm-up, cool-down</span></div>`;
function ropeBlock(step) {
  const c = RP(), { w, s, fin } = ropeNow(), P = ropeParts(w), st = ropeStats(P);
  const ask = c.ask && c.ask === c.week - 1 && c.ses === 1 ? `<div class="note2 warn"><b>Week ${c.ask} felt hard</b><span>Repeat it before Week ${c.week}? Your call.</span><div class="row"><button class="btn small" data-act="tr-rprep" data-v="1">Repeat Week ${c.ask}</button><button class="btn small ghost" data-act="tr-rprep" data-v="0">Go on to Week ${c.week}</button></div></div>` : '';
  return `<section class="card cdblock c5blk rpblk"><span class="sub c5k">Cardio after lifting · Jump rope</span><h3>${fin ? 'Jump rope · 5 rounds of 3 min' : `Week ${w} · Session ${s} of 2`}</h3><p class="hint">${st.total} min · you jump ${st.jump} min of it</p>${ask}${c5Bar(P, null, ropeAria(P))}${ropeLegend()}
  <p class="hint c5desc"><span>2 min warm-up, then</span> <span class="c5core">${esc(ropeCore(w))}</span>. <span>2 min cool-down. Tripped? Start again, it still counts.</span></p>
  <button class="btn primary block c5start" data-act="tr-rpgo" data-v="${w}:${s}">▶ Start jump rope</button>${step ? '' : `<div class="c5two"><button class="btn" data-act="tr-c25own">My own cardio</button><button class="btn" data-act="closesheet">Not today</button></div>`}</section>`;
}
function ropePlanHTML() {
  const c = RP(), cur = Math.min(c.week, ROPE_WEEKS + 1), done = ropeDone(c);
  return `<p class="hint"><span>${c.week > ROPE_WEEKS ? 'Finished · 16 of 16 sessions' : `${done} of 16 sessions · Week ${c.week}`}</span><br><span>Our own plan: short rounds first, so your calves and shins get used to it.</span></p><ol class="c5weeks">${ROPE_W.map(([n, on, off], i) => {
    const k = i + 1, past = k < cur, now = k === cur, st = ropeStats(ropeParts(k));
    return `<li class="${past ? 'past' : now ? 'now' : ''}"><div><b>Week ${k}</b><span>${esc(`${n} rounds: jump ${secTxt(on)}, rest ${secTxt(off)} · ${st.total} min`)}</span><em>${past ? 'Done' : now ? `${c.ses - 1} of 2` : ''}</em></div></li>`;
  }).join('')}</ol>${c.week > ROPE_WEEKS ? '' : `<div class="c5two"><button class="btn" data-act="tr-rprepw">Repeat this week</button><button class="btn" data-act="tr-c25prog">Change cardio</button></div>`}`;
}
// the jump rope settings in Train's cardio card: where you are, and where to start (before the first session)
function ropeSetHTML() {
  const c = RP(), started = (c.log || []).length > 0;
  return `<div class="c5set rpset"><div class="spread"><span><b>Jump rope · ${c.week > ROPE_WEEKS ? 'finished' : `Week ${c.week} · Session ${c.ses} of 2`}</b><small class="sub" style="display:block">${ropeDone(c)} of 16 sessions done</small></span><button class="btn small" data-act="tr-rpplan">See the 8 weeks</button></div>
  ${started ? '' : `<div class="c5wk"><b>Start at</b><button class="c5pm" data-act="tr-rpwk" data-v="-1" aria-label="Earlier week">−</button><b class="c5wn">Week ${c.week}</b><button class="c5pm" data-act="tr-rpwk" data-v="1" aria-label="Later week">+</button></div><p class="hint" style="margin-top:-6px">Jumped before? Start later.</p>`}</div>`;
}
// Cardio tab: jump rope on any day
function ropeCardHTML() {
  const t = T(); if (!t || !t.cardio || !t.cardio.on || !((t.routines || []).some(r => afterOf(r) === 'rope') || (RP().log || []).length)) return '';
  const { w, s, fin } = ropeNow(), P = ropeParts(w), st = ropeStats(P);
  if (runOn() && isRope()) return `<section class="card c5card"><span class="sub c5k">Jump rope</span><h3>Session in progress</h3><button class="btn primary block" data-act="tr-c25open">Open it</button></section>`;
  return `<section class="card c5card rpcard"><span class="sub c5k">Jump rope · ${ropeDone(RP())} of 16 sessions</span><h3>${fin ? '5 rounds of 3 min' : `Week ${w} · Session ${s} of 2`}</h3><p class="hint">${st.total} min · you jump ${st.jump} min of it</p>${c5Bar(P, null, ropeAria(P))}
  <p class="hint">It comes up after your rope workouts. On another day, start it here.</p><button class="btn primary block" data-act="tr-rpgo" data-v="${w}:${s}">▶ Start jump rope now</button><button class="btn block" data-act="tr-rpplan">See the 8 weeks</button></section>`;
}

/* ---------- which cardio follows which workout (v46) ----------
   r.after on a workout in the plan: 'main' (the cardio program: Couch to 5K, stamina or your own), 'rope' or 'none'. Not set:
   with Couch to 5K, runs and rope take turns down the plan (3 runs at most, so a rest day sits between runs); otherwise the
   program. A started workout can change it for today only (w.after, which can also be 'own'). */
const AFTERS = ['main', 'rope', 'none'];
function afterOf(r) {
  const t = T() || {}, cd = t.cardio; if (!cd || !cd.on) return 'none';
  if (r && AFTERS.includes(r.after)) return r.after;
  if (cd.program !== 'c25k' || !r) return 'main';
  const i = (t.routines || []).findIndex(x => x.id === r.id); if (i < 0) return 'main';
  return i % 2 === 0 && i / 2 < 3 ? 'main' : 'rope';
}
function wAfter(w) { const t = T() || {}; if (!t.cardio || !t.cardio.on || !w) return 'none'; if (w.after) return w.after; return afterOf((t.routines || []).find(x => x.id === w.rid) || null); }
const prog = () => ((T() || {}).cardio || {}).program || 'stamina';
const afterShort = k => k === 'rope' ? 'Rope' : k === 'none' ? 'None' : k === 'own' ? 'Other' : prog() === 'c25k' ? 'Run' : 'Cardio';
const afterLong = k => k === 'rope' ? 'Jump rope' : k === 'none' ? 'No cardio' : k === 'own' ? 'Other cardio' : prog() === 'c25k' ? 'Couch to 5K' : prog() === 'own' ? 'My own cardio' : 'Stamina cardio';
// what a choice means today: its name, minutes, and the run/walk or jump/rest parts when it has them
function afterWhat(k) {
  if (k === 'none') return null;
  if (k === 'rope') { const { w, s, fin } = ropeNow(), P = ropeParts(w); return { t: fin ? 'Jump rope · 5 × 3 min' : `Jump rope · Week ${w} · Session ${s}`, min: ropeStats(P).total, P, aria: ropeAria(P) }; }
  const cd = T().cardio || {}, p = prog();
  if (k === 'main' && p === 'c25k') { const c = C5(); if (c.week > C.C25K_WEEKS) return { t: 'Couch to 5K · 30 min run', min: 40 }; const P = C.c25kParts(c.week, c.run); return { t: `Couch to 5K · Week ${c.week} · Run ${c.run}`, min: C.c25kStats(P).total, P, yday: c5Yday() }; }
  if (k === 'own' || p === 'own') return { t: 'Your own cardio', min: cd.min || 20 };
  const m = CARDIO.find(c => c[0] === cd.mode) || CARDIO[0]; return { t: m[1], min: cd.min || 20 };
}
const todayOpts = () => prog() === 'own' ? ['main', 'rope', 'none'] : ['main', 'rope', 'own', 'none'];
// Train's cardio card: what follows each workout in the plan
function afterPlanHTML() {
  const t = T(), R = t.routines || []; if (!R.length) return '';
  const ks = R.map(afterOf), c5 = prog() === 'c25k', nM = ks.filter(k => k === 'main').length, nR = ks.filter(k => k === 'rope').length;
  const close = c5 ? R.map((r, i) => i && ks[i] === 'main' && ks[i - 1] === 'main' ? `${R[i - 1].name} and ${r.name}` : '').filter(Boolean) : [];
  return `<div class="afp"><b>After each workout</b><p class="hint">${c5 ? 'Couch to 5K wants 3 runs a week with a rest day between them, so runs and jump rope take turns. Change any of them.' : 'Pick what comes after each workout.'}</p>
  ${R.map((r, i) => `<div class="afrow"><span><b>${esc(r.name)}</b>${r.after ? '' : '<small>suggested</small>'}</span><div class="seg" role="group" aria-label="Cardio after ${esc(r.name)}">${AFTERS.map(a => `<button data-act="tr-after" data-v="${r.id}:${a}" aria-pressed="${ks[i] === a}">${afterShort(a)}</button>`).join('')}</div></div>`).join('')}
  <p class="hint">${c5 ? `Once through your plan: ${nM} run${nM === 1 ? '' : 's'} and ${nR} jump rope.` : `Once through your plan: ${nM} cardio and ${nR} jump rope.`}${close.length ? ` <span class="afw">${esc(close[0])} are both runs, back to back. The plan asks for a rest day between runs.</span>` : ''}</p></div>`;
}
// "Next in your plan": what comes after the workout, so the cardio is part of the session before you start
function thenHTML(r) {
  const k = afterOf(r), a = afterWhat(k); if (!a) return '';
  const what = a.yday && k === 'main' ? '<b>easy cardio or jump rope</b> <span>(you ran yesterday)</span>' : `<b>${esc(a.t)}</b> <span>· ${a.min} min</span>`;
  return `<button class="c5then" data-act="${k === 'rope' ? 'tr-rpplan' : prog() === 'c25k' && k === 'main' ? 'tr-c25plan' : 'tr-c25prog'}"><span class="c5tt"><span>Then:</span> ${what}</span><i aria-hidden="true">›</i></button>`;
}
// the live workout: the cardio waiting at the end, part of the same session, changeable for today
function cardioNextHTML(w) {
  const t = T(); if (!t || !t.cardio || !t.cardio.on) return '';
  const k = wAfter(w), a = afterWhat(k), d = X.S.days[D()] || {};
  if (cardioDone(d)) return `<section class="card cdnext dn"><span class="sub">After lifting</span><b>Cardio done ✓</b></section>`;
  return `<section class="card cdnext"><span class="sub">After lifting</span><b class="cdn-t">${a ? esc(a.t) : 'No cardio today'}</b>${a ? `<small>${a.min} min · starts when you finish lifting</small>` : ''}${a && a.P ? c5Bar(a.P, null, a.aria) : ''}
  <div class="seg wide" role="group" aria-label="Cardio after this workout, today">${todayOpts().map(o => `<button data-act="tr-cdpick" data-v="${o}" aria-pressed="${k === o}">${afterShort(o)}</button>`).join('')}</div></section>`;
}
// after Finish: part 2 of the session (the cardio), unless there is none or it's done
function afterLift(date) {
  const d = X.S.days[date], w = d && d.wo;
  if (w && w.t1 && !w.imported && date === D() && wAfter(w) !== 'none' && !cardioDone(d) && !w.cdSkip) return openCardioStep(date);
  return openSummary(date);
}
function cardioBody(w) {
  const k = wAfter(w), cd = T().cardio || {}, r = (T().routines || []).find(x => x.id === w.rid), mode = r && r.cd;
  if (k === 'rope') return ropeBlock(true);
  if (k === 'own' || prog() === 'own') return ownBlock(cd, mode).replace(/<button class="btn" data-act="closesheet">Not today<\/button>/, '');
  return prog() === 'c25k' ? c25kBlock(mode, true) : cardioBlock(cd, mode);
}
function openCardioStep(date) {
  const d = X.S.days[date], w = d && d.wo; if (!w) return;
  const k = wAfter(w);
  sheet(`<div class="cstep"><div class="cslift"><span class="c5ok" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span><b>Lifting done</b><small>${woSummary(w)}</small></span></div>
  ${k === 'none' ? '' : cardioBody(w)}
  <p class="lbl2">Something else today?</p><div class="seg wide" role="group" aria-label="Cardio today">${todayOpts().filter(o => o !== 'none').map(o => `<button data-act="tr-cdpick" data-v="${o}" aria-pressed="${k === o}">${afterShort(o)}</button>`).join('')}</div>
  <button class="btn ghost block" data-act="tr-cdskip">Skip cardio today</button></div>`, `${w.name}: now cardio`);
  const sc = $('sheet').querySelector('.sheet'); if (sc) sc.classList.add('full');
}

// the run itself
let RUN = null, RUNV = false; // {date, w, r, parts, i, end, paused (s left) | null, t0, confirm, res, k: 'rope' for jump rope}
try { const j = JSON.parse(localStorage.getItem('lk-c25k') || 'null'); if (j && j.parts && !j.res && j.t0 > Date.now() - 6 * 3600e3) RUN = j; } catch (e) { }
const saveRun = () => { try { RUN && !RUN.res ? localStorage.setItem('lk-c25k', JSON.stringify(RUN)) : localStorage.removeItem('lk-c25k'); } catch (e) { } };
const runOn = () => !!(RUN && !RUN.res);
const pLeft = () => RUN.paused != null ? RUN.paused : Math.max(0, Math.ceil((RUN.end - Date.now()) / 1000));
const pElapsed = () => RUN.parts.slice(0, RUN.i).reduce((a, p) => a + p[1], 0) + (RUN.i < RUN.parts.length ? RUN.parts[RUN.i][1] - pLeft() : 0);
const isRope = () => !!(RUN && RUN.k === 'rope');
const pName = j => { const k = RUN.parts[j][0]; if (isRope()) return k === 'r' ? 'JUMP' : k === 'w' ? 'REST' : j === 0 ? 'WARM-UP' : 'COOL-DOWN'; return k === 'r' ? 'RUN' : k === 'w' ? 'WALK' : j === 0 ? 'WARM-UP WALK' : 'COOL-DOWN WALK'; };
const pNameN = j => ({ RUN: 'Run', WALK: 'Walk', 'WARM-UP WALK': 'Warm-up walk', 'COOL-DOWN WALK': 'Cool-down walk', JUMP: 'Jump', REST: 'Rest', 'WARM-UP': 'Warm-up', 'COOL-DOWN': 'Cool-down' })[pName(j)];
const pNext = j => { const n = RUN.parts[j + 1], rp = isRope(); return n ? `Then ${n[0] === 'r' ? (rp ? 'jump' : 'run') : n[0] === 'w' ? (rp ? 'rest' : 'walk') : 'cool down'} ${C.mmss2(n[1])}` : 'Last part. Then you are done.'; };
const pRuns = j => { const P = RUN.parts, all = P.filter(p => p[0] === 'r').length, before = P.slice(0, j + 1).filter(p => p[0] === 'r').length; if (isRope()) return P[j][0] === 'r' ? `Round ${before} of ${all}` : `${before} of ${all} rounds done`; return P[j][0] === 'r' ? `Run ${before} of ${all}` : `${before} of ${all} runs done`; };
// the treadmill speed for part j (none for jump rope or running outside)
const pSpd = j => !isRope() && onTM() && RUN.parts[j] ? spd()[kindSp(RUN.parts[j][0])] : null;
/* distance (v47): from timestamps, never ticks. RUN.acc = metres up to RUN.mt (ms); the part running now adds the time since
   at its speed. Each event (part switch, pause, resume, skip, speed change) books the time first. Paused time adds nothing.
   RUN.sp keeps every speed change: [t, kind, km/h]. All of it is saved in lk-c25k, so a reload carries on. */
const curKmh = () => !RUN || isRope() || !onTM() || !RUN.parts[RUN.i] ? 0 : spd()[kindSp(RUN.parts[RUN.i][0])];
function accrue(to) {
  if (!RUN || isRope()) return;
  if (RUN.mt == null || RUN.paused != null) { RUN.mt = to; return; }
  RUN.acc = (RUN.acc || 0) + Math.max(0, to - RUN.mt) / 1000 * curKmh() / 3.6; RUN.mt = to;
}
const metres = () => !RUN || isRope() ? 0 : (RUN.acc || 0) + (RUN.paused == null && RUN.mt != null && RUN.i < RUN.parts.length ? Math.max(0, Math.min(Date.now(), RUN.end) - RUN.mt) / 1000 * curKmh() / 3.6 : 0);
const metresEnd = () => { if (!RUN || isRope()) return 0; const s = spd(); let m = metres() + (RUN.i < RUN.parts.length ? pLeft() * curKmh() / 3.6 : 0); for (let j = RUN.i + 1; j < RUN.parts.length; j++) m += RUN.parts[j][1] * s[kindSp(RUN.parts[j][0])] / 3.6; return m; };
// metres at the start of part j (for the notification: "Walk 1:30 · 1.2 km")
const metresAt = j => { const s = spd(); let m = metres() + (j > RUN.i ? pLeft() * curKmh() / 3.6 : 0); for (let q = RUN.i + 1; q < j; q++) m += RUN.parts[q][1] * s[kindSp(RUN.parts[q][0])] / 3.6; return m; };
const pSpdTxt = j => { const k = pSpd(j); return k ? ` · ${kmh(k)} · ${mph(k)}` : ''; };
const runHead = () => isRope() ? `Jump rope · Week ${RUN.w} · Session ${RUN.r}` : `Couch to 5K · Week ${RUN.w} · Run ${RUN.r}`;
// what to do in the warm-up and cool-down of a jump rope session (no rope yet / stretch after)
const ropeTip = j => !isRope() || RUN.parts[j][0] !== 'e' ? '' : j === 0 ? 'Easy bounce on the balls of your feet and arm circles. No rope yet.' : 'Walk it off, then stretch your calves and shins.';
function runEl(id, cls) { let el = $(id); if (!el) { el = document.createElement('div'); el.id = id; el.className = cls; el.hidden = true; document.body.appendChild(el); } return el; }
function startRun(w, r, k) {
  const parts = k === 'rope' ? ropeParts(w) : C.c25kParts(w, r);
  const t0 = Date.now(), sp0 = spd();
  RUN = { date: D(), w, r, parts, i: 0, end: t0 + parts[0][1] * 1000, paused: null, t0, ...(k === 'rope' ? { k } : { acc: 0, mt: t0, sp: onTM() ? [[t0, 'r', sp0.r], [t0, 'w', sp0.w]] : [] }) };
  saveRun(); X.closeSheet(); RUNV = true; cue('e'); drawRun(); runNotif();
}
function cue(k) {
  if (document.hidden) return; // the Android notification buzzes itself while the app is in the background
  try { X.beep(k === 'r' ? 2 : 1); } catch (e) { }
  X.buzz(k === 'r' ? [600, 250, 600] : k === 'done' ? [400, 150, 400, 150, 800] : [250]);
}
function runNotif() {
  if (!runOn()) return notifyClear();
  const P = RUN.parts, head = runHead();
  if (RUN.paused != null) return showWo(`Paused · ${pNameN(RUN.i)} · ${C.mmss2(RUN.paused)} left`, head, [], false, { mode: 'runpause' });
  // the rest of the session, so the phone switches parts and buzzes with the screen off
  let end = RUN.end; const segs = [];
  for (let j = RUN.i; j < P.length; j++) { if (j > RUN.i) end += P[j][1] * 1000; segs.push({ end, title: pNameN(j) + pSpdTxt(j), body: `${pNameN(j)} ${C.mmss2(P[j][1])}${!isRope() && onTM() ? ` · ${(metresAt(j) / 1000).toFixed(1)} km` : ''} · ${pNext(j)}`, buzz: P[j][0] === 'r' ? 'run' : 'walk' }); }
  showWo(segs[0].title, segs[0].body, [], !WN(), { mode: 'run', segs: JSON.stringify(segs), done: isRope() ? 'Jump rope done · open Locked In to save it' : 'Run done · open Locked In to save it' });
}
function drawRun() {
  const ov = runEl('c25k', 'c5run'), mini = runEl('c5mini', 'c5mini');
  if (!RUN || (!RUNV && RUN.res)) { ov.hidden = true; ov.innerHTML = ''; mini.hidden = true; return; }
  mini.hidden = RUNV || !!RUN.res; if (!mini.hidden) miniHTML(mini);
  ov.hidden = !RUNV; if (X.drawScuts) X.drawScuts(); if (!RUNV) return;
  if (RUN.res) { ov.innerHTML = doneHTML(); return; }
  const P = RUN.parts, i = RUN.i, k = P[i][0], st = C.c25kStats(P), rp = isRope(), tip = ropeTip(i), tm = !rp && onTM(), sp = spd(), key = kindSp(k);
  const total = P.reduce((a0, p) => a0 + p[1], 0), sub = rp ? `Week ${RUN.w}, session ${RUN.r}` : `Week ${RUN.w}, run ${RUN.r} · ${tm ? 'treadmill' : 'outside'}`;
  const step = (d, l) => `<button data-act="tr-spd" data-v="${key}:${d}" aria-label="${d < 0 ? 'Slower' : 'Faster'} by ${Math.abs(d)}">${l}</button>`;
  ov.innerHTML = `<div class="r7"><header class="r7-h"><button class="c5ic" data-act="tr-c25min" aria-label="Minimise run"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><span class="r7-t"><b>${rp ? 'Jump rope' : 'Couch to 5K'}</b><span>${sub}</span></span><button class="btn small r7-end" data-act="tr-c25end">End</button></header>
  <section class="card r7-main k-${k}" aria-live="polite"><span class="r7-pill">${pNameN(i)}</span><b class="r7-big num" id="c5-left">${C.mmss2(pLeft())}</b><span class="r7-next">${pNext(i)}${RUN.paused != null ? ' · <b>Paused</b>' : ''}</span>
    ${c5Bar(P, i, rp ? ropeAria(P) : null)}<span class="r7-el"><span class="num" id="c5-el">${C.mmss2(pElapsed())}</span> <span>of</span> <span class="num">${C.mmss2(total)}</span> · <span>${pRuns(i)}</span></span>${tip ? `<span class="c5tip">${tip}</span>` : ''}</section>
  ${tm ? `<section class="card r7-sp" aria-label="Treadmill speed"><div class="r7-sph"><span><span class="r7-l">${key === 'r' ? 'Run speed' : 'Walk speed'}</span><b class="bignum num">${sp[key].toFixed(1)} <small>km/h</small></b><small class="num r7-mph">${mph(sp[key])}</small></span><span class="r7-hint">set it to match<br>the treadmill</span></div><div class="r7-steps">${step(-0.5, '−0.5')}${step(-0.1, '−0.1')}${step(0.1, '+0.1')}${step(0.5, '+0.5')}</div></section>
  <section class="card r7-km" aria-label="Distance"><span><span class="r7-l">Distance so far</span><b class="bignum num"><span id="c5-km">${(metres() / 1000).toFixed(2)}</span> <small>km</small></b></span><span class="r7-hint"><span class="num">≈ <span id="c5-kme">${(metresEnd() / 1000).toFixed(1)}</span> km</span><br><span>at the end</span></span></section>` : ''}
  ${RUN.confirm ? `<div class="c5conf" role="dialog" aria-label="${rp ? 'Count this session?' : 'Count this run?'}"><b>${rp ? 'Count this session?' : 'Count this run?'}</b><p class="hint">You did <span class="num">${Math.round(pElapsed() / 60)}</span> <span>of</span> <span class="num">${st.total}</span> <span>min.</span> <span>Counting it moves you on in the plan.</span></p><button class="btn primary block" data-act="tr-c25stop" data-v="1">Yes, count it</button><button class="btn block" data-act="tr-c25stop" data-v="0">No, save it as cardio</button><button class="btn ghost block" data-act="tr-c25stop" data-v="k">Keep going</button></div>` : ''}
  <p class="c5foot">${rp ? (WN() ? 'Your phone buzzes at every switch: two long buzzes = jump, one short = rest. It keeps going with the screen off.' : 'Your phone buzzes at every switch: two long buzzes = jump, one short = rest. Keep this screen on: a website can’t time you with the screen off.') : WN() ? 'Your phone buzzes and beeps at every switch: two long buzzes = run, one short = walk. It keeps going with the screen off.' : 'Your phone buzzes at every switch: two long buzzes = run, one short = walk. Keep this screen on: a website can’t time you with the screen off.'}</p>
  <div class="r7-ctl"><button class="btn ghost r7-back" data-act="tr-c25back" aria-label="Back to the previous part">‹</button><button class="btn primary r7-play" data-act="tr-c25pause">${RUN.paused != null ? 'Resume' : 'Pause'}</button><button class="btn r7-skip" data-act="tr-c25skip" aria-label="Skip to the next part">Skip</button></div></div>`;
}
function miniHTML(el) { el.innerHTML = `<button data-act="tr-c25open" class="k-${RUN.parts[RUN.i][0]}"><b>${pNameN(RUN.i)}</b> <span class="num" id="c5m-left">${C.mmss2(pLeft())}</span> <span>${runHead()}</span></button>`; }
// the end buttons of a finished run or rope session: with a gym workout that day, the whole session's summary comes first
function runEndHTML(nx, what) {
  const d = X.S.days[RUN.date], w = d && d.wo, sess = w && w.t1 && !w.imported && RUN.res.min;
  return `<div class="c5end"><p class="hint center">${nx}</p>${sess ? `<button class="btn primary block" data-act="tr-c25sum">See the full session</button><button class="btn block" data-act="tr-c25close">Done</button>` : '<button class="btn primary block" data-act="tr-c25close">Done</button>'}<button class="link" data-act="tr-c25undo">${what}</button></div>`;
}
function ropeDoneHTML() {
  const R = RUN, x = R.res, c = RP(), done = ropeDone(c), feel = x.feel;
  const F = [['easy', 'Easy', 'Nice. If the next one feels easy too, you can move up a week.'], ['ok', 'About right', 'That is the effort it wants: breathing hard by the last round, but you could keep going.'], ['hard', 'Too hard', 'Fine to repeat this week. Trip-ups are normal: start again straight away, they still count.']];
  const nx = c.week > ROPE_WEEKS ? 'You finished the plan: 5 rounds of 3 minutes.' : `Next: Week ${c.week} · Session ${c.ses}, after one of your rope workouts.`;
  return `<div class="c5done"><div class="c5dh"><span class="c5ok" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span><b>${x.counted ? 'Jump rope done' : 'Saved as cardio'}</b><small>${runHead()}${x.counted ? ' of 2' : ' is still next'}</small></span></div>
  <div class="c5tiles"><div><b class="num">${x.min} min</b><span>in total</span></div><div><b class="num c5rt">${C.mmss2(x.runSec)}</b><span>jumping</span></div><div><b class="num">${x.runsDone} of ${x.runsTotal}</b><span>rounds</span></div></div>
  ${x.min ? `<p class="hint">Saved as ${x.min} min of cardio for today. It counts for your cardio score.</p>` : '<p class="hint">Less than a minute, so nothing was saved.</p>'}
  ${x.counted ? `<button class="c5grid" data-act="tr-rpplan"><span class="spread"><b>Your 8 weeks</b><span class="c5lnk">See the plan</span></span><span class="c5cells rp" role="img" aria-label="${done} of 16 sessions done">${Array.from({ length: ROPE_WEEKS }, (_, w) => `<span><span>${[0, 1].map(r => { const k = w * 2 + r; return `<i class="${k < done ? 'ok' : k === done ? 'next' : ''}"></i>`; }).join('')}</span><small class="${w + 1 === Math.min(c.week, ROPE_WEEKS) ? 'cur' : ''}">W${w + 1}</small></span>`).join('')}</span></button>
  <div class="card c5feel"><b>How did it feel?</b><div class="c5three" role="group" aria-label="How did it feel">${F.map(([k, l]) => `<button data-act="tr-c25feel" data-v="${k}" aria-pressed="${feel === k}">${l}</button>`).join('')}</div>${feel ? `<p class="hint">${F.find(f => f[0] === feel)[2]}</p>` : ''}</div>` : ''}
  ${runEndHTML(nx, 'Undo: don’t save this session')}</div>`;
}
function doneHTML() {
  if (isRope()) return ropeDoneHTML();
  const R = RUN, x = R.res, c = C5(), done = C.c25kDone(c), feel = x.feel;
  const F = [['easy', 'Easy', 'Nice. If the next one feels easy too, you can skip ahead a week in the plan.'], ['ok', 'About right', 'That is the pace the plan wants: hard enough to work, easy enough to talk.'], ['hard', 'Too hard', `Fine to repeat this week before moving on. We will offer it before Week ${R.w + 1}, you choose.`]];
  const nx = c.week > 9 ? 'You finished the plan: 30 minutes nonstop.' : `Next: Week ${c.week} · Run ${c.run}, after your next gym workout${c.gap !== false ? ' (a rest day first)' : ''}.`;
  return `<div class="c5done"><div class="c5dh"><span class="c5ok" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span><b>${x.counted ? 'Run done' : 'Saved as cardio'}</b><small>${runHead()}${x.counted ? ' of 3' : ' is still next'}</small></span></div>
  ${x.min ? `<div class="r7-tiles">${x.km ? `<div class="big"><b class="bignum num">${x.km.toFixed(2)} <small>km</small></b><span>${x.kmSrc === 'typed' ? 'from the treadmill' : 'distance, worked out from your speeds'}</span></div>` : ''}<div><b class="num">${x.min} min</b><span>time</span></div><div><b class="num">${C.mmss2(x.runSec)}</b><span>running${x.tm ? ` at ${kmh(x.spr)}` : ''}</span></div><div><b class="num">${C.mmss2(x.walkSec || 0)}</b><span>walking${x.tm ? ` at ${kmh(x.spw)}` : ''}</span></div>${x.tm ? `<div><b class="num">${C.mmss2(Math.round(3600 / x.spr))}</b><span>run pace, min/km</span></div>` : `<div><b class="num">${x.runsDone} of ${x.runsTotal}</b><span>runs done</span></div>`}</div>
  <div class="r7-tm"><label for="c5-kmin">${x.tm ? 'Treadmill says' : 'Distance (optional)'}</label><input class="in num" id="c5-kmin" type="number" inputmode="decimal" step="0.01" min="0" max="30" placeholder="${x.km ? x.km.toFixed(2) : '0.00'}" value="${x.kmSrc === 'typed' && x.km ? x.km : ''}"><span>km</span><button class="btn small" data-act="tr-kmuse">Use</button></div>
  ${(() => { const tot = (c.log || []).reduce((a0, l) => a0 + (+l.km || 0), 0), n = (c.log || []).filter(l => l.km).length; return tot ? `<p class="hint">Couch to 5K so far: <span class="num">${C.round(tot, 1)} km</span> over <span class="num">${n}</span> run${n === 1 ? '' : 's'}.</p>` : ''; })()}` : ''}
  ${x.min ? `<p class="hint">Saved as ${x.min} min of cardio for today, like a treadmill session. It counts for your cardio score.</p>` : '<p class="hint">Less than a minute, so nothing was saved.</p>'}
  ${x.counted ? `<button class="c5grid" data-act="tr-c25plan"><span class="spread"><b>Your 9 weeks</b><span class="c5lnk">See the plan</span></span><span class="c5cells" role="img" aria-label="${done} of 27 runs done">${Array.from({ length: 9 }, (_, w) => `<span><span>${[0, 1, 2].map(r => { const k = w * 3 + r; return `<i class="${k < done ? 'ok' : k === done ? 'next' : ''}"></i>`; }).join('')}</span><small class="${w + 1 === Math.min(c.week, 9) ? 'cur' : ''}">W${w + 1}</small></span>`).join('')}</span></button>
  <div class="card c5feel"><b>How did it feel?</b><div class="c5three" role="group" aria-label="How did it feel">${F.map(([k, l]) => `<button data-act="tr-c25feel" data-v="${k}" aria-pressed="${feel === k}">${l}</button>`).join('')}</div>${feel ? `<p class="hint">${F.find(f => f[0] === feel)[2]}</p>` : ''}${spdFeel(x, feel)}</div>` : ''}
  ${runEndHTML(nx, 'Undo: don’t save this run')}</div>`;
}
// after "Easy" or "Too hard" on a treadmill run: offer the run speed 0.5 km/h up or down for next time (never changed on its own)
function spdFeel(x, feel) {
  if (!x.km || (feel !== 'easy' && feel !== 'hard')) return '';
  const cur = spd().r, to = Math.min(SPDR.r[1], Math.max(SPDR.r[0], x.spr + (feel === 'easy' ? 0.5 : -0.5)));
  if (cur !== x.spr) return `<p class="hint c5spn"><span>Next run:</span> <span class="num">${kmh(cur)}</span> · <span class="num">${mph(cur)}</span></p>`;
  return `<button class="btn block c5spb" data-act="tr-spdset" data-v="r:${to}"><span>${feel === 'easy' ? 'Run faster next time' : 'Run slower next time'}</span> <span class="num">${kmh(to)}</span> · <span class="num">${mph(to)}</span></button>`;
}
// ending early asks first; a finished run (or "yes") logs the minutes and moves the plan on, "no" logs plain cardio
function finishRun(count) {
  const R = RUN, P = R.parts, full = R.i >= P.length, el = full ? P.reduce((a, p) => a + p[1], 0) : pElapsed();
  let runSec = 0, runsDone = 0;
  P.forEach((p, j) => { if (p[0] !== 'r') return; if (full || j < R.i) { runSec += p[1]; runsDone++; } else if (j === R.i) runSec += p[1] - pLeft(); });
  const min = full ? C.c25kStats(P).total : Math.round(el / 60), d = X.dayDoc(R.date), t = Date.now(), rp = R.k === 'rope';
  if (!full) accrue(Date.now());
  let walkSec = 0; P.forEach((p, j) => { if (p[0] === 'r') return; walkSec += full || j < R.i ? p[1] : j === R.i ? p[1] - pLeft() : 0; });
  const km = !rp && onTM() ? C.round((R.acc || 0) / 1000, 2) : 0, sp = spd();
  if (min >= 1) { d.stamina = d.stamina || []; d.stamina.push(rp ? { mode: count ? `Jump rope · W${R.w} S${R.r}` : 'Jump rope', min, kind: 'intervals', src: 'finisher', t, jump: Math.round(runSec), rounds: runsDone, ...(count ? { rope: { w: R.w, s: R.r } } : {}) } : { mode: count ? `Couch to 5K · W${R.w} R${R.r}` : 'Run-walk', min, kind: 'easy', src: 'finisher', t, run: Math.round(runSec), ...(km ? { km, kmSrc: 'est', spd: { r: sp.r, w: sp.w } } : {}), ...(count ? { c25k: { w: R.w, r: R.r } } : {}) }); X.saveDay(R.date); }
  if (count && rp) {
    const c = RP();
    c.log = [...(c.log || []), { d: R.date, w: R.w, s: R.r, min }].slice(-60);
    if (R.r >= 2) { if (c.repeat) c.ask = R.w; c.repeat = false; }
    if (R.r >= 2) { c.week = R.w + 1; c.ses = 1; } else { c.week = R.w; c.ses = R.r + 1; } X.saveSettings();
  } else if (count) {
    const c = C5(), nx = C.c25kNext(R.w, R.r);
    c.log = [...(c.log || []), { d: R.date, w: R.w, r: R.r, min, ...(km ? { km } : {}) }].slice(-60);
    if (R.r >= 3) { if (c.repeat) c.ask = R.w; c.repeat = false; }
    c.week = nx.week; c.run = nx.run; X.saveSettings();
  }
  R.res = { counted: !!count && min >= 1, min: min >= 1 ? min : 0, km, kmSrc: 'est', tm: !rp && onTM(), walkSec: Math.round(walkSec), spr: sp.r, spw: sp.w, runMin: Math.round(runSec / 60), runSec: Math.round(runSec), runsDone, runsTotal: P.filter(p => p[0] === 'r').length, t: min >= 1 ? t : null };
  R.confirm = false; RUNV = true; saveRun(); notifyClear(); cue('done'); drawRun(); X.draw();
}
// a Couch to 5K cardio entry was removed (here or in the stamina list): move the plan back if it was the latest run
export function c25kUndone(s) {
  if (s && s.rope) { const c = T() && T().rope, L = c && c.log || [], last = L[L.length - 1]; if (last && last.w === s.rope.w && last.s === s.rope.s) { L.pop(); c.week = s.rope.w; c.ses = s.rope.s; if (c.ask === s.rope.w) delete c.ask; X.saveSettings(); } return; }
  const c = T() && T().c25k; if (!c || !s || !s.c25k) return;
  const L = c.log || [], last = L[L.length - 1];
  if (last && last.w === s.c25k.w && last.r === s.c25k.r) { L.pop(); c.week = s.c25k.w; c.run = s.c25k.r; if (c.ask === s.c25k.w) delete c.ask; X.saveSettings(); }
}
// Android back: an open run screen minimises (a finished one closes) instead of leaving the page
export function runBack() {
  if (!RUN || !RUNV) return false;
  if (RUN.confirm) { RUN.confirm = false; drawRun(); return true; }
  if (RUN.res) { RUN = null; RUNV = false; drawRun(); X.draw(); return true; }
  RUNV = false; drawRun(); return true;
}
setInterval(() => {
  if (!X || !runOn() || !X.S.settings || !(X.S.got && X.S.got.days)) return; // the day must be loaded before a run is saved into it
  const P = RUN.parts;
  if (RUN.paused == null && Date.now() >= RUN.end) {
    while (RUN.i < P.length && Date.now() >= RUN.end) { accrue(RUN.end); RUN.i++; if (RUN.i < P.length) RUN.end += P[RUN.i][1] * 1000; }
    if (RUN.i >= P.length) return finishRun(true);
    saveRun(); if (!WN()) cue(P[RUN.i][0]); if (!WN() && document.hidden) runNotif(); return drawRun(); // the phone's notification buzzes and beeps at each switch itself
  }
  const l = $('c5-left'), e = $('c5-el'), m = $('c5m-left');
  if (l) l.textContent = C.mmss2(pLeft()); if (e) e.textContent = C.mmss2(pElapsed()); if (m) m.textContent = C.mmss2(pLeft());
  const km = $('c5-km'), ke = $('c5-kme'); if (km) km.textContent = (metres() / 1000).toFixed(2); if (ke) ke.textContent = (metresEnd() / 1000).toFixed(1);
}, 250);
// a run left going (app closed or reloaded): show its bar again (only that one, never a run started since)
{ const left = RUN; setTimeout(() => { if (left && RUN === left && runOn() && !RUNV) drawRun(); }, 800); }
function openEdit(rid) {
  const t = T(), r = rid === 'new' ? null : t.routines.find(x => x.id === rid);
  X.S.trEdit = r ? clone(r) : { id: newId('C-'), name: 'My workout', ex: [] };
  X.S.trEdit.ex.forEach(e => { e.sp = spOf(e); });
  X.S.trEditOrig = JSON.stringify(X.S.trEdit); X.S.trPick = null;
  drawEdit();
}
export function closeGuard(scope) {
  const S = X.S;
  if (scope === 'trpick' && S.trEdit && (S.trPick === 'edit' || S.trSwapMode === 'edit')) { S.trPick = null; S.trSwapMode = null; drawEdit(); return true; }
  if (scope === 'trpick' && S.trWE && (S.trPick === 'wedit' || S.trSwapMode === 'wedit')) { S.trPick = null; S.trSwapMode = null; openWEdit(S.trWE); return true; }
  if (scope === 'tredit' && S.trEdit) { if (editDirty() && !confirm('Discard your changes to this workout?')) return true; S.trEdit = null; }
  return false;
}
export const editDirty = () => !!(X.S.trEdit && JSON.stringify(X.S.trEdit) !== X.S.trEditOrig);
function drawEdit() {
  const r = X.S.trEdit, t = T(), isNew = !t.routines.some(x => x.id === r.id), old = $('sheet') && $('sheet').querySelector('.sheet'), top = old && old.classList.contains('full') ? old.scrollTop : 0;
  let pair = 0;
  const cov = DB ? PG.coverage([{ ex: r.ex.map(e => ({ id: e.id, sets: e.sp.filter(x => x.t !== 'w').length })) }], exf).filter(c => c.sets > 0) : [];
  const rows = r.ex.map((e, i) => {
    const first = e.ss && !(r.ex[i - 1] && r.ex[i - 1].ss === e.ss), timed = isTimed(e.id); let n = 0;
    return `${first ? `<p class="sslab">Superset ${String.fromCharCode(65 + pair++)} · alternate, rest after the last one</p>` : ''}<div class="edx${e.ss ? ' ss' : ''}" data-si="${i}">
    <div class="exh2 ed"><span class="hdl" aria-label="Drag to reorder">≡</span>${thumb(e.id)}<div class="exn"><b>${esc(exName(e))}</b><small>${esc(ex(e.id).pm.map(musL).slice(0, 2).join(', '))} · rest ${e.restU ? (e.rest ? mmss(e.rest) : 'off') : 'auto'}</small></div><button class="rep" data-act="tr-erep" data-v="${i}" aria-label="Replace ${esc(exName(e))}">⇄</button><button class="dots" data-act="tr-emenu" data-v="${i}" aria-label="More options for ${esc(exName(e))}">⋯</button></div>
    ${e.note ? `<button class="note" data-act="tr-enote" data-v="${i}">📌 ${esc(e.note)}</button>` : ''}
    <div class="edg"><span class="h">Set</span><span class="h">kg</span><span class="h">${timed ? 'Seconds' : 'Reps'}</span><span></span>
    ${e.sp.map((x, j) => { const lbl = x.t === 'w' ? 'W' : x.t === 'd' ? 'D' : x.t === 'f' ? 'F' : String(++n); return `<button class="sn ${x.t || ''}" data-act="tr-estype" data-v="${i}:${j}" aria-label="Set ${j + 1} type">${lbl}</button><input class="in num" type="number" inputmode="decimal" step="0.5" min="0" data-tres="${i}:${j}:kg" value="${x.kg ?? ''}" placeholder="auto" aria-label="Set ${j + 1} weight"><span class="rr"><input class="in num" type="number" inputmode="numeric" min="1" data-tres="${i}:${j}:lo" value="${x.lo ?? ''}" aria-label="Set ${j + 1} fewest reps"><em>–</em><input class="in num" type="number" inputmode="numeric" min="1" data-tres="${i}:${j}:hi" value="${x.hi ?? ''}" aria-label="Set ${j + 1} most reps"></span><button class="x" data-act="tr-esrm" data-v="${i}:${j}" aria-label="Remove set ${j + 1}">×</button>`; }).join('')}</div>
    <div class="row edb2"><button class="btn small" data-act="tr-esadd" data-v="${i}">＋ Set</button><button class="btn small" data-act="tr-emenu" data-v="${i}">⏱ Rest</button><button class="btn small" data-act="tr-enote" data-v="${i}">📌 Note</button></div></div>`;
  }).join('');
  sheet(`<input class="in edname" id="tr-rname" value="${esc(r.name)}" maxlength="40" aria-label="Workout name">
  <div class="edlist" data-sortk="edit">${rows || '<p class="hint">No exercises yet. Add the first one.</p>'}</div>
  <button class="btn block" data-act="tr-eadd">＋ Add exercises</button>
  ${cov.length ? `<div class="covchips">${cov.map(c => `<i>${gL(c)} ${C.round(c.sets, 1)}</i>`).join('')}</div>` : ''}
  <p class="hint">Tap a set number to make it a warm-up (W), drop set (D) or to-failure set (F). Leave kg empty to use last time’s weight.</p>
  <div class="edsave">${isNew ? '' : `<button class="btn ghost danger" data-act="tr-edel" id="tr-edel">Delete</button>`}<button class="btn ghost" data-act="tr-ecancel">Cancel</button><button class="btn primary grow" data-act="tr-esave">${isNew ? 'Add to my plan' : 'Save'}</button></div>`, isNew ? 'New workout' : 'Edit workout', 'tredit');
  const sc = $('sheet').querySelector('.sheet'); if (sc) { sc.classList.add('full'); sc.scrollTop = top; }
}
function openEMenu(i) {
  const r = X.S.trEdit, e = r.ex[i], linked = e.ss && r.ex[i + 1] && r.ex[i + 1].ss === e.ss;
  sheet(`<div class="mlist">${mItem('tr-erep', i, '⇄', 'Replace exercise')}${i > 0 ? mItem('tr-emv', i + ':-1', '↑', 'Move up') : ''}${i < r.ex.length - 1 ? mItem('tr-emv', i + ':1', '↓', 'Move down') : ''}${i < r.ex.length - 1 ? mItem('tr-elink', i, '🔗', linked ? 'Unlink from the next one' : 'Superset with the next one') : ''}${mItem('tr-enote', i, '📌', e.note ? 'Edit note' : 'Add a note', 'Shows every time you do this workout')}${mItem('tr-erm', i, '✕', 'Remove', '', 'danger')}</div>
  <p class="hint" style="margin:6px 0 0">Rest after each set</p><div class="ropts">${[-1, 0, 45, 60, 90, 120, 150, 180].map(v => `<button data-act="tr-erestv" data-v="${i}:${v}" aria-pressed="${v < 0 ? !e.restU : !!e.restU && (e.rest || 0) === v}">${v < 0 ? 'Auto' : v ? mmss(v) : 'Off'}</button>`).join('')}</div>
  <button class="btn block" data-act="tr-eback">Back to the workout</button>`, exName(e), 'tredit');
}
// ⋯ on any workout in the plan
const mItem = (a, v, ic, l, d = '', cls = '') => `<button class="mrow ${cls}" data-act="${a}" data-v="${esc(String(v))}"><span class="ic">${ic}</span><span><b>${l}</b>${d ? `<small>${d}</small>` : ''}</span></button>`;
function openRMenu(id) {
  const t = T(), r = t.routines.find(x => x.id === id); if (!r) return; X.S.trDel = null;
  const isNext = nextRoutine() && nextRoutine().id === id;
  const ak = afterOf(r), cdOn = !!(t.cardio && t.cardio.on);
  sheet(`<p class="hint rmenu">${r.ex.length} exercises · ${setsOf(r)} sets · ~${estMin(r)} min</p>
  ${cdOn ? `<div class="afrow inm"><span><b>Cardio after</b><small>${esc(afterWhat(ak) ? afterWhat(ak).t : 'None')}</small></span><div class="seg" role="group" aria-label="Cardio after ${esc(r.name)}">${AFTERS.map(a => `<button data-act="tr-after" data-v="${r.id}:${a}" aria-pressed="${ak === a}">${afterShort(a)}</button>`).join('')}</div></div>` : ''}<div class="mlist">
  ${mItem('tr-edit', id, '✏️', 'Edit workout', 'Exercises, sets, reps, rest, notes, order')}${mItem('tr-preview', id, '👁', 'Preview exercises')}${mItem('tr-rdup', id, '⧉', 'Duplicate')}${(t.shelf || []).length ? mItem('tr-rmove', id, '↗', 'Move to another plan') : ''}${isNext ? '' : mItem('tr-setnext', id, '⏭', 'Make it next in the plan')}${mItem('tr-rdel', id, '🗑', 'Delete from plan', '', 'danger')}</div>
  <button class="btn primary block" data-act="tr-start" data-v="${id}">Start ${esc(r.name)}</button>`, r.name);
}
function openPlans() {
  const t = T(), all = [{ ...t, cur: true }, ...(t.shelf || [])]; X.S.trDel = null;
  sheet(`<div class="card list2 flat">${all.map(p => `<div class="lrow plrow"><span class="lt"><b>${esc(planName(p))}</b><small>${nWk((p.routines || []).length)}${builtFor(p) ? ' · built for you' : p.split === 'tpl' ? ' · from a template' : ''}</small></span>${p.cur ? '<span class="state s-done">Active</span>' : `<button class="btn small" data-act="tr-puse" data-v="${p.planId}">Use</button>`}<button class="more" data-act="tr-pmenu" data-v="${p.cur ? '*' : p.planId}" aria-label="Options for ${esc(planName(p))}">⋯</button></div>`).join('')}</div>
  <button class="btn primary block" data-act="tr-redo">＋ New plan</button>
  <p class="hint">Plans you aren’t using keep their workouts. Your workout history isn’t tied to a plan, so switching never loses anything.</p>`, 'My plans');
}
function openPMenu(id) {
  const t = T(), p = id === '*' ? t : (t.shelf || []).find(x => x.planId === id); if (!p) return; X.S.trDel = null;
  sheet(`<div class="mlist">${mItem('tr-pren', id, '✏️', 'Rename')}${mItem('tr-pdup', id, '⧉', 'Duplicate')}${id === '*' ? '' : mItem('tr-pdel', id, '🗑', 'Delete this plan', 'Its workouts go; your logged workouts stay', 'danger')}</div>
  <button class="btn block" data-act="tr-plans">Back to My plans</button>`, planName(p));
}
function openAddW() {
  sheet(`<div class="mlist">${mItem('tr-new', '', '✍️', 'Empty workout', 'Pick the exercises yourself')}${sessions().length ? mItem('tr-addpast', '', '🔁', 'From a workout you did', 'Copies its exercises and sets, then you can change them') : ''}</div>`, 'Add workout');
}
function openPastPick() {
  const ss = sessions().slice(-30).reverse();
  sheet(`<div class="card list2 flat">${ss.map(k => { const w = X.S.days[k].wo; return `<button class="lrow" data-act="tr-addpastgo" data-v="${k}"><span class="lt"><b>${esc(w.name)}</b><small>${X.fmt(k)} · ${w.ex.length} exercises · ${woSummary(w)}</small></span><span class="le">›</span></button>`; }).join('')}</div>`, 'From a workout you did');
}
function openReorder() {
  const w = active(); if (!w) return;
  sheet(`<p class="hint">Drag ≡ or use the arrows.</p><div class="card list2 flat" data-sortk="live">${w.ex.map((e, i) => `<div class="lrow prow" data-si="${i}"><span class="hdl" aria-label="Drag to reorder">≡</span>${thumb(e.id)}<span class="lt"><b>${esc(exName(e))}</b><small>${e.sets.filter(x => x.done).length} of ${e.sets.length} sets done</small></span><button class="x" data-act="tr-rmv" data-v="${i}:-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="x" data-act="tr-rmv" data-v="${i}:1" aria-label="Move down"${i < w.ex.length - 1 ? '' : ' disabled'}>↓</button></div>`).join('')}</div><button class="btn primary block" data-act="closesheet">Done</button>`, 'Reorder exercises');
}
function openRestPick(id) {
  X.S.trRest = { id, v: id === '*' ? ((T() || {}).restDefault ?? -1) : restFor(id, (active() || { ex: [] }).ex.find(e => e.id === id)), all: id === '*' };
  drawRestPick();
}
function drawRestPick() {
  const r = X.S.trRest;
  sheet(`<p class="hint">${r.id === '*' ? 'Used for every exercise unless you set one for it.' : esc(exName(r.id))}</p>
  <div class="ropts">${[...(r.id === '*' ? [-1] : []), 0, 30, 45, 60, 90, 120, 150, 180].map(v => `<button data-act="tr-rv" data-v="${v}" aria-pressed="${r.v === v}">${v < 0 ? 'Auto' : v ? mmss(v) : 'Off'}</button>`).join('')}</div>
  <div class="spread"><span class="hint">Custom</span><span class="row"><button class="btn small" data-act="tr-rv" data-v="${Math.max(0, r.v - 5)}">−5 s</button><b class="num" style="font-size:20px;min-width:56px;text-align:center">${r.v < 0 ? 'Auto' : r.v ? mmss(r.v) : 'Off'}</b><button class="btn small" data-act="tr-rv" data-v="${Math.min(600, r.v + 5)}">+5 s</button></span></div>
  ${r.id === '*' ? '' : `<p class="hint" style="margin-top:10px">Use this for</p><div class="seg wide"><button data-act="tr-rall" data-v="0" aria-pressed="${!r.all}">This exercise, every time</button><button data-act="tr-rall" data-v="1" aria-pressed="${r.all}">All exercises</button></div>`}
  <p class="hint" style="margin-top:10px">Heavy compound lifts usually need 1:30–3:00 for full strength; 0:30–1:00 suits isolation work and fat-loss circuits.</p>
  <button class="btn primary block" data-act="tr-rsave">Save</button>`, 'Rest time');
}
function openSetMenu(i, j) {
  const w = active(); if (!w) return; const s = w.ex[i].sets[j]; X.S.trSM = [i, j];
  const it = (t, l, d, n) => `<button class="mrow" data-act="tr-stype" data-v="${t}" aria-pressed="${(s.t || '') === t}"><span class="sn ${t}">${n}</span><span><b>${l}</b><small>${d}</small></span></button>`;
  sheet(`<div class="mlist">${it('', 'Normal set', 'Counts toward records and rank', '1')}${it('w', 'Warm-up', 'Doesn’t count toward records', 'W')}${it('d', 'Drop set', 'Lower the weight and keep going, no rest', 'D')}${it('f', 'To failure', 'Last rep was the last one possible', 'F')}</div>
  <p class="hint" style="margin-top:12px">How hard was it? (RPE, optional)</p><div class="rp">${[6, 7, 8, 9, 10].map(v => `<button data-act="tr-rpe" data-v="${v}" aria-pressed="${s.rpe === v}">${v}</button>`).join('')}</div>
  <p class="hint" style="margin-top:6px">10 = nothing left · 9 = 1 more rep · 8 = about 2 more · 7 = about 3 more.</p>
  <button class="btn block danger-soft" data-act="tr-rmset">Remove this set</button>`, `Set ${j + 1} · ${exName(w.ex[i])}`);
}
const PL_C = { 25: '#6D5BD0', 20: '#3D8BFD', 15: '#F2B33D', 10: '#2FA36B', 5: '#E8ECF2', 2.5: '#14213D', 1.25: '#A9B4C2' };
function plates(perSide, avail) { const out = []; let left = C.round(perSide, 3); for (const p of avail) while (left >= p - 1e-6) { out.push(p); left = C.round(left - p, 3); } return { out, left }; }
function openWarm(i) {
  const w = active(), e = w.ex[i], x = ex(e.id), t = T(), last = hist(e.id, D()).pop(), lastTop = last ? Math.max(0, ...last.sets.filter(s => !isW(s)).map(s => s.kg || 0)) : 0;
  const first = e.sets.find(s => !isW(s) && s.kg), S = X.S; S.trWarm = S.trWarm && S.trWarm.i === i ? S.trWarm : { i, kg: (first && first.kg) || lastTop || 0 };
  const kg = S.trWarm.kg, isBar = /barbell|e-z/.test(x.eq), bar = isBar ? (t.bar ?? 20) : 0, avail = t.plates || [25, 20, 15, 10, 5, 2.5, 1.25];
  const rnd = v => isBar ? Math.max(bar, Math.round((v - bar) / 2.5) * 2.5 + bar) : x.eq === 'dumbbell' ? Math.round(v / 2) * 2 : Math.round(v / 2.5) * 2.5;
  const steps = (isBar ? [[1, 10, 'Bar'], [0.4, 5], [0.6, 3], [0.8, 1]] : [[0.5, 8], [0.75, 4]]).map(([p, r, l]) => ({ kg: l ? bar : rnd(kg * p), r, l: l || Math.round(p * 100) + '%' })).filter((s, k, a) => kg && s.kg < kg && (k === 0 || s.kg > a[k - 1].kg));
  const ps = isBar && kg > bar ? plates((kg - bar) / 2, avail) : null;
  const side = v => { const p = plates((v - bar) / 2, avail); return p.out.length ? p.out.join(' + ') + ' a side' : 'empty bar'; };
  let px = 0;
  sheet(`<div class="spread"><span class="hint">Work weight</span><span class="row"><button class="btn small" data-act="tr-wkg" data-v="${Math.max(0, kg - 2.5)}">−2.5</button><input class="in num" id="tr-wkg" type="number" inputmode="decimal" step="0.5" value="${kg || ''}" style="width:84px;text-align:center;font-weight:700"><button class="btn small" data-act="tr-wkg" data-v="${kg + 2.5}">+2.5</button></span></div>
  ${ps ? `<p class="hint" style="margin-top:12px;font-weight:700;color:var(--ink)">Plates on each side</p><div class="plbar"><span class="rod"></span><span class="sl"></span>${ps.out.map(p => { const h = 26 + Math.min(34, p * 1.4), el = `<span class="pl" style="left:${110 + px}px;width:${p >= 10 ? 18 : 11}px;height:${h}px;top:${(60 - h) / 2}px;background:${PL_C[p] || '#56627A'};color:${p === 5 || p === 1.25 ? '#14213D' : '#fff'}">${p}</span>`; px += (p >= 10 ? 18 : 11) + 2; return el; }).join('')}</div><p class="hint">${ps.out.join(' + ')} on each side of a ${bar} kg bar${ps.left > 0.01 ? ` (${C.round(ps.left, 2)} kg can't be loaded)` : ''}. <label class="inl">Bar <select class="in" data-trbar="1">${[20, 15, 10, 7].map(b => `<option ${b === bar ? 'selected' : ''}>${b}</option>`).join('')}</select> kg</label></p>` : ''}
  ${steps.length ? `<p class="hint" style="margin-top:12px;font-weight:700;color:var(--ink)">Warm-up</p><div class="wu">${steps.map(s => `<div><b>${esc(s.l)}</b><span class="num">${C.round(s.kg, 2)} kg × ${s.r}</span><small>${isBar ? esc(side(s.kg)) : ''}</small></div>`).join('')}</div><button class="btn primary block" data-act="tr-addwarm" data-v="${i}">Add ${steps.length} warm-up sets</button>` : `<p class="hint">Enter your work weight to get warm-up sets.</p>`}`, `${exName(e)}${kg ? ' · ' + C.round(kg, 2) + ' kg' : ''}`);
  S.trWarmSteps = steps;
}
function openNote(id) { sheet(`<textarea class="in" rows="3" maxlength="140" data-trnote="${esc(id)}" placeholder="Seat height, grip, cues…">${esc(((T().notes || {})[id]) || '')}</textarea><p class="hint">Shows every time you do this exercise.</p><button class="btn primary block" data-act="closesheet">Done</button>`, `Note · ${exName(id)}`); }
function openWMenu(date) {
  const w = X.S.days[date].wo; X.S.trDel = null;
  sheet(`<p class="hint">${woSummary(w)}</p><button class="btn block" data-act="tr-summary" data-v="${date}">See summary</button><button class="btn block" data-act="tr-wedit" data-v="${date}">Edit workout</button><button class="btn block" data-act="tr-wsave" data-v="${date}">Save as a workout in my plan</button><button class="btn block danger-soft" data-act="tr-wdel" data-v="${date}" id="tr-wdel">Delete this workout</button>
  <p class="hint" style="margin-top:10px">Deleting removes its sets and records. If it was that day's training, the day's training tick goes too, and your plan goes back to this workout.</p>`, `${w.name} · ${X.fmt(date)}`);
}
function openWEdit(date) {
  const w = X.S.days[date].wo; X.S.trWE = date; X.S.trPick = null;
  const mins = w.t1 && w.t0 ? Math.max(1, Math.round((w.t1 - w.t0) / 60000)) : '';
  sheet(`<label class="wrow"><span>Duration</span><span class="kgin"><input class="in num" type="number" inputmode="numeric" min="1" max="400" data-wedur="${date}" value="${mins}"> min</span></label>
  ${w.ex.map((e, i) => `<div class="wex"><div class="spread"><h3 class="grp">${esc(exName(e))}</h3><span class="row"><button class="rep" data-act="tr-werep" data-v="${i}" aria-label="Replace ${esc(exName(e))}">⇄</button><button class="x" data-act="tr-werm" data-v="${i}" aria-label="Remove ${esc(exName(e))}">✕</button></span></div>${e.cd ? `<p class="hint">${e.cd.min} min of cardio</p>` : e.sets.map((s, j) => `<div class="weed"><span class="sn ${s.t || ''}">${s.t ? s.t.toUpperCase() : j + 1}</span><input class="in num" type="number" inputmode="decimal" step="0.5" data-woe="${date}:${i}:${j}:kg" value="${s.kg ?? ''}" aria-label="Weight"><em>kg ×</em><input class="in num" type="number" inputmode="numeric" data-woe="${date}:${i}:${j}:r" value="${s.r ?? ''}" aria-label="Reps"><button class="x" data-act="tr-wesrm" data-v="${date}:${i}:${j}" aria-label="Remove set">×</button></div>`).join('')}<button class="btn small" data-act="tr-weadd" data-v="${i}">＋ Set</button></div>`).join('')}
  <button class="btn block" data-act="tr-weaddex">＋ Add exercise</button><button class="btn primary block" data-act="closesheet">Done</button>`, `Edit ${w.name}`);
}

/* ---------- import from Lyfta, Hevy or Strong (CSV) ---------- */
function parseCSV(text) {
  const first = text.split(/\r?\n/)[0] || '', delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === delim) { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
const norm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const ALIAS = { 'bench press': 'Barbell_Bench_Press_-_Medium_Grip', 'squat': 'Barbell_Squat', 'deadlift': 'Barbell_Deadlift', 'lat pulldown': 'Wide-Grip_Lat_Pulldown', 'seated row': 'Seated_Cable_Rows', 'overhead press': 'Standing_Military_Press', 'shoulder press': 'Dumbbell_Shoulder_Press', 'leg press': 'Leg_Press', 'leg extension': 'Leg_Extensions', 'lying leg curl': 'Lying_Leg_Curls', 'seated leg curl': 'Seated_Leg_Curl', 'bicep curl': 'Dumbbell_Bicep_Curl', 'biceps curl': 'Dumbbell_Bicep_Curl', 'hammer curl': 'Hammer_Curls', 'triceps pushdown': 'Triceps_Pushdown', 'tricep pushdown': 'Triceps_Pushdown', 'lateral raise': 'Side_Lateral_Raise', 'face pull': 'Face_Pull', 'pull up': 'Pullups', 'chin up': 'Chin-Up', 'push up': 'Pushups', 'plank': 'Plank', 'romanian deadlift': 'Romanian_Deadlift', 'hip thrust': 'Barbell_Hip_Thrust', 'incline bench press': 'Barbell_Incline_Bench_Press_-_Medium_Grip', 'dumbbell fly': 'Dumbbell_Flyes', 'pec deck': 'Butterfly', 'chest fly': 'Butterfly', 'calf raise': 'Standing_Calf_Raises', 'cable crunch': 'Cable_Crunch', 'walking lunge': 'Bodyweight_Walking_Lunge', 'hip adduction': 'Thigh_Adductor', 'hip abduction': 'Thigh_Abductor', 'stair machine': 'Stairmaster', 'incline treadmill': 'Walking_Treadmill', 'treadmill': 'Jogging_Treadmill', 'assisted pull up': 'Band_Assisted_Pull-Up', 'preacher curl': 'Preacher_Curl', 'smith squat': 'Smith_Machine_Squat', 'straight arm pulldown': 'Straight-Arm_Pulldown', 'wrist curl': 'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench', 'reverse wrist curl': 'Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench', 'abdominal crunch': 'Ab_Crunch_Machine' };
LYFTA_PLAN.forEach(([, , l]) => l.forEach(([id, , , , nm]) => { if (nm) ALIAS[norm(nm)] = id; }));
function matchEx(name) {
  const n = norm(name); if (!n) return { id: null, sc: 0 };
  if (ALIAS[n]) return { id: ALIAS[n], sc: 1 };
  const words = new Set(n.split(' ').map(w => w.replace(/s$/, '')).filter(w => w.length > 1));
  const eqHint = /\b(lever|machine)\b/.test(n) ? 'machine' : /\bcable\b/.test(n) ? 'cable' : /\bdumbbell\b/.test(n) ? 'dumbbell' : /\bbarbell\b/.test(n) ? 'barbell' : /\bsmith\b/.test(n) ? 'machine' : null;
  let bestM = null, bs = 0;
  for (const x of DB.list) { const xw = new Set(norm(x.name).split(' ').map(w => w.replace(/s$/, '')).filter(w => w.length > 1)); let inter = 0; words.forEach(w => { if (xw.has(w)) inter++; }); let sc = inter / Math.max(words.size, xw.size); if (eqHint && x.eq === eqHint) sc += 0.08; if (x.cat !== 'strength') sc -= 0.05; for (const [a, id] of Object.entries(ALIAS)) if (n.includes(a) && id === x.id) sc += 0.3; if (sc > bs) { bs = sc; bestM = x.id; } }
  return { id: bestM, sc: bs };
}
function parseWhen(s) {
  s = String(s || '').trim(); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/); if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, t: new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0)).getTime() };
  m = s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/); if (m) return { date: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, t: new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0)).getTime() };
  const t = Date.parse(s.replace(/,/g, '')); if (!isNaN(t)) { const d = new Date(t); return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, t }; }
  return null;
}
async function readImport(file) {
  await loadDB();
  const rows = parseCSV(await file.text()); if (rows.length < 2) return X.toast('That file looks empty.');
  const H = rows[0].map(h => h.trim().toLowerCase()), col = (...res) => H.findIndex(h => res.some(r => r.test(h)));
  const cDate = col(/^start_time$/, /^date$/, /date/, /start/), cTitle = col(/^title$/, /workout name/, /^workout$/, /routine/), cEx = col(/exercise_title/, /exercise name/, /^exercise$/, /exercise/), cKg = col(/weight_kg/, /^weight$/, /weight/), cR = col(/^reps$/, /reps/), cType = col(/set_type/, /set type/), cRpe = col(/^rpe$/), cSec = col(/duration_seconds/, /^seconds$/, /duration/), cDur = col(/^duration$/), cEnd = col(/end_time/);
  if (cDate < 0 || cEx < 0) return X.toast('Couldn’t find the date and exercise columns in that file.');
  const lbs = cKg >= 0 && /lb/.test(H[cKg]), byDay = {}, names = {};
  for (const r of rows.slice(1)) {
    const when = parseWhen(r[cDate]), exn = (r[cEx] || '').trim(); if (!when || !exn) continue;
    const day = byDay[when.date] = byDay[when.date] || { names: new Set(), t0: when.t, t1: null, ex: [] };
    if (cTitle >= 0 && r[cTitle]) day.names.add(r[cTitle].trim());
    if (cEnd >= 0) { const e = parseWhen(r[cEnd]); if (e) day.t1 = Math.max(day.t1 || 0, e.t); }
    let e = day.ex[day.ex.length - 1]; if (!e || e.raw !== exn) { e = { raw: exn, sets: [] }; day.ex.push(e); }
    let kg = parseFloat(String(r[cKg] || '').replace(',', '.')) || 0; if (lbs) kg = C.round(kg * 0.4536, 1);
    const reps = parseInt(r[cR], 10) || (cSec >= 0 ? parseInt(r[cSec], 10) || 0 : 0), ty = cType >= 0 ? String(r[cType] || '').toLowerCase() : '';
    e.sets.push({ kg: kg || null, r: reps || null, done: true, ...(/warm/.test(ty) ? { t: 'w' } : /drop/.test(ty) ? { t: 'd' } : /fail/.test(ty) ? { t: 'f' } : {}), ...(cRpe >= 0 && parseFloat(r[cRpe]) ? { rpe: Math.round(parseFloat(r[cRpe])) } : {}) });
    names[exn] = names[exn] || matchEx(exn);
  }
  const days = Object.keys(byDay).sort(); if (!days.length) return X.toast('No workouts found in that file.');
  X.S.trImp = { file: file.name, byDay, names, days };
  drawImport();
}
function drawImport() {
  const I = X.S.trImp; if (!I) return sheet(`<p class="hint">Export your workouts as a CSV file in Lyfta, Hevy or Strong (usually Settings → Export data), then pick the file here. Only your own account gets the data.</p><label class="btn primary block filebtn">Choose file<input type="file" id="tr-csv" accept=".csv,text/csv" hidden></label>`, 'Import history');
  const sets = I.days.reduce((a, k) => a + I.byDay[k].ex.reduce((b, e) => b + e.sets.length, 0), 0), ns = Object.entries(I.names), weak = ns.filter(([, m]) => m.sc < 0.6);
  sheet(`<div class="rec three"><div><b class="num">${I.days.length}</b><span>Workouts</span></div><div><b class="num">${sets.toLocaleString('en')}</b><span>Sets</span></div><div><b class="num">${ns.length - weak.length}/${ns.length}</b><span>Exercises matched</span></div></div>
  <p class="hint">${X.fmt(I.days[0])} – ${X.fmt(I.days[I.days.length - 1])} · ${esc(I.file)}</p>
  ${weak.length ? `<h3 class="grp">Check these (${weak.length})</h3>` : ''}<div class="card list2 flat">${weak.concat(ns.filter(([, m]) => m.sc >= 0.6)).slice(0, 80).map(([raw, m]) => `<button class="lrow exr" data-act="tr-impfix" data-v="${esc(raw)}">${m.id ? thumb(m.id) : '<span class="exthumb"></span>'}<span class="lt"><b>“${esc(raw)}”</b><small>→ ${m.id ? esc(ex(m.id).name) : 'No match, kept as your own exercise'} · tap to change</small></span>${m.sc < 0.6 ? '<span class="pill warn">Check</span>' : ''}</button>`).join('')}</div>
  <button class="btn primary block" data-act="tr-impgo">Import ${I.days.length} workouts</button><p class="hint center">Days that already have a workout here are skipped. Imported workouts don't change past streak days or league points.</p>`, 'Import history');
}
function doImport() {
  const I = X.S.trImp, t = T(); let n = 0;
  t.custom = t.custom || {};
  for (const k of I.days) {
    const day = I.byDay[k], d = X.dayDoc(k); if (d.wo && !d.wo.imported) continue;
    d.wo = { name: [...day.names].join(' + ') || 'Workout', imported: true, t0: day.t0, ...(day.t1 ? { t1: day.t1 } : {}), ex: day.ex.map(e => { const m = I.names[e.raw]; let id = m && m.sc >= 0.35 && m.id; if (!id) { id = 'x-' + norm(e.raw).replace(/ /g, '-').slice(0, 40); t.custom[id] = { name: e.raw }; } return { id, nm: e.raw !== ex(id).name ? e.raw : undefined, lo: 8, hi: 12, sets: e.sets }; }).map(e => { if (!e.nm) delete e.nm; return e; }) };
    X.saveDay(k); n++;
  }
  X.saveSettings(); X.S.trImp = null; X.closeSheet(); X.toast(`Imported ${n} workouts. Records and ranks now include them.`); X.draw();
}

/* ---------- actions ---------- */
function startWorkout(r, place) {
  const t = T() || {}, home = t.place === 'both' && place === 'home';
  if (home && DB) r = PG.convertRoutine(r, cfgOf(t, 'home'), exf);
  const d = X.dayDoc(D());
  const inPlan = !home && !!(t.routines || []).find(x => x.id === r.id);
  d.wo = { rid: r.id, name: r.name, t0: Date.now(), cur: 0, ...(home ? { place: 'home' } : {}), ...(inPlan ? { orig: r.ex.map(e => [e.id, +e.sets]) } : {}),
    ex: r.ex.map(e => ({ id: e.id, ...(e.nm ? { nm: e.nm } : {}), ...(e.ss ? { ss: e.ss } : {}), ...(e.pat ? { pat: e.pat } : {}), ...(e.cue ? { cue: e.cue } : {}), ...(e.rest ? { rest: e.rest } : {}), ...(e.restU ? { restU: 1, rest: e.rest || 0 } : {}), ...(e.note ? { note: e.note } : {}), lo: e.lo, hi: e.hi,
      sets: e.sp ? e.sp.map(x => ({ ...(x.t ? { t: x.t } : {}), ...(x.kg != null ? { tk: x.kg } : {}), ...(x.lo ? { tlo: +x.lo, thi: +x.hi || +x.lo } : {}) })) : Array.from({ length: e.sets }, () => ({})) })) };
  X.saveDay(D()); X.toast(r.ex.length ? `${r.name} started. Tick ✓ after each set; the grey numbers are today’s target.` : 'Empty workout started. Add your first exercise.'); X.draw(); window.scrollTo(0, 0); notifyWorking(); battNudge();
}
function finishWorkout() {
  const date = D(), d = X.dayDoc(date), w = d.wo; if (!w) return;
  if (!w.ex.some(e => e.sets.some(s => s.done))) { if (!confirm('No sets ticked. End this workout without saving it?')) return; delete d.wo; X.saveDay(date); RS = null; saveRS(); notifyClear(); return X.draw(); }
  const shape = structOf(w), ch = diffOf(w, shape), t0 = T() || {}, planned = w.rid && (t0.routines || []).some(r => r.id === w.rid);
  X.S.trUpd = (planned && ch.length) || (!w.rid && shape.length && t0.routines) ? { date, shape, ch: planned ? ch : null } : null;
  w.t1 = Date.now(); w.ex.forEach(e => e.sets = e.sets.filter(s => s.done || s.kg || s.r)); w.ex = w.ex.filter(e => e.sets.length);
  // only the plan's next workout moves the plan on; doing another one leaves it waiting for next time
  const t = T() || {}, idx = t.routines ? t.routines.findIndex(r => r.id === w.rid) : -1; if (idx >= 0 && idx === (t.next || 0) % t.routines.length) { t.next = (idx + 1) % t.routines.length; X.saveSettings(); }
  if (!d.trainingDone) { d.trainingDone = true; d.trainingSource = 'workout'; }
  RS = null; overT = null; saveRS(); notifyClear(); RKC = null;
  X.saveDay(date); X.buzz([30, 40, 80]); X.draw(); if (X.S.trUpd) openUpd(); else afterLift(date);
}
// the workout as it would go back into the plan: [{id, sets, from, e}] (a part-done exercise that was replaced counts toward its replacement)
function structOf(w) {
  const n = e => e.sets.filter(s => !isW(s)).length, carry = {};
  w.ex.forEach(e => { if (e.cut) carry[e.cut] = (carry[e.cut] || 0) + n(e); });
  return w.ex.filter(e => !e.cut && !e.cd).map(e => { const c = carry[e.id] || 0; delete carry[e.id]; return { id: e.id, sets: n(e) + c, from: e.from, e }; }).filter(x => x.sets > 0);
}
function diffOf(w, N) {
  if (!w.orig) return [];
  const O = w.orig, oIds = O.map(o => o[0]), ch = [], swapped = new Set();
  N.forEach(n => { if (n.from && oIds.includes(n.from) && !N.some(m => m.id === n.from)) { ch.push({ k: 's', a: n.from, b: n.id }); swapped.add(n.from); } });
  O.forEach(([id]) => { if (!swapped.has(id) && !N.some(n => n.id === id)) ch.push({ k: 'r', a: id }); });
  N.forEach(n => { const o = O.find(z => z[0] === n.id); if (!o && !(n.from && swapped.has(n.from))) ch.push({ k: 'a', a: n.id, n: n.sets }); else if (o && o[1] !== n.sets) ch.push({ k: 'n', a: n.id, n: n.sets, was: o[1] }); });
  const common = N.map(n => n.from && swapped.has(n.from) ? n.from : n.id).filter(id => oIds.includes(id)), oc = oIds.filter(id => common.includes(id));
  if (common.join() !== oc.join()) ch.push({ k: 'm' });
  return ch;
}
function openUpd() {
  const u = X.S.trUpd, w = X.S.days[u.date].wo, nm = id => esc(ex(id).name || id);
  if (!u.ch) return sheet(`<p class="hint">Save it so you can start it again with one tap, or change it later.</p><button class="btn primary block" data-act="tr-upd" data-v="new">Save as a workout in my plan</button><button class="btn block" data-act="tr-upd" data-v="skip">Not now</button>`, 'Save this workout?');
  // the workout's changelog (v47): one switch per change, then save the ones you keep
  const sw = (c, i) => `<button class="switch" role="switch" data-act="tr-updsw" data-v="${i}" aria-checked="${!c.off}" aria-label="Keep this change"><i></i></button>`;
  const row = (c, i) => `<div>${c.k === 's' ? `<span><b>Swapped ${nm(c.a)} for ${nm(c.b)}</b></span>` : c.k === 'a' ? `<span><b>Added ${nm(c.a)}</b><small>${c.n} sets</small></span>` : c.k === 'r' ? `<span><b>Removed ${nm(c.a)}</b></span>` : c.k === 'n' ? `<span><b>${c.n > c.was ? '+' : '−'}${Math.abs(c.n - c.was)} set${Math.abs(c.n - c.was) === 1 ? '' : 's'} on ${nm(c.a)}</b><small>${c.n} sets instead of ${c.was}</small></span>` : `<span><b>Order changed</b><small>Exercises moved</small></span>`}${sw(c, i)}</div>`;
  sheet(`<p class="hint">You changed this workout today. Pick the changes to keep for next time.</p><div class="udiff ud2">${u.ch.map(row).join('')}</div>
  <button class="btn primary block" data-act="tr-upd" data-v="update"${u.ch.every(c => c.off) ? ' disabled' : ''}>Save to my plan</button><button class="btn block" data-act="tr-upd" data-v="keep">Keep ${esc(w.name)} as it was</button><button class="btn block ghost" data-act="tr-upd" data-v="new">Save as a new workout…</button>
  <p class="hint">Weights and reps never ask this. They always carry over as last time.</p>`, `Update “${w.name}”?`);
}
// only the changes you switched on go into the plan
function applyChanges(base, shape, keep) {
  let ex2 = clone(base); const byId = id => shape.find(z => z.id === id);
  keep.forEach(c => {
    if (c.k === 's') { const k = ex2.findIndex(z => z.id === c.a), n = byId(c.b); if (k >= 0 && n) ex2[k] = { ...shapeToEx([n], base)[0], sets: ex2[k].sets, lo: ex2[k].lo, hi: ex2[k].hi, ...(ex2[k].eff ? { eff: ex2[k].eff } : {}) }; }
    else if (c.k === 'r') ex2 = ex2.filter(z => z.id !== c.a);
    else if (c.k === 'a') { const n = byId(c.a); if (n) ex2.push(shapeToEx([n], base)[0]); }
    else if (c.k === 'n') { const z = ex2.find(q => q.id === c.a); if (z) z.sets = c.n; }
    else if (c.k === 'm') { const order = shape.map(z => z.from && !ex2.some(q => q.id === z.id) ? z.from : z.id); ex2.sort((p, q) => { const a1 = order.indexOf(p.id), b1 = order.indexOf(q.id); return (a1 < 0 ? 999 : a1) - (b1 < 0 ? 999 : b1); }); }
  });
  return normSS(ex2);
}
function shapeToEx(shape, base) {
  return normSS(shape.map(s2 => {
    const o = (base || []).find(z => z.id === s2.id) || (s2.from && (base || []).find(z => z.id === s2.from)) || {};
    const ne = { ...clone(o), id: s2.id, sets: s2.sets, lo: o.lo || s2.e.lo || 8, hi: o.hi || s2.e.hi || 12 };
    if (s2.e.ss) ne.ss = s2.e.ss; else delete ne.ss;
    if (o.id !== s2.id) { delete ne.nm; delete ne.pat; if (s2.e.nm) ne.nm = s2.e.nm; }
    if (ne.sp && ne.sp.filter(x => x.t !== 'w').length !== s2.sets) delete ne.sp;
    return ne;
  }));
}
function tickSet(i, j, fromNotif) {
  const w = active(); if (!w || !w.ex[i]) return; const e = w.ex[i], s = e.sets[j]; if (!s) return;
  const last = hist(e.id, D()).pop(), lw = last ? last.sets.filter(x => !isW(x)) : [], p = isW(s) ? null : lw[e.sets.slice(0, j).filter(x => !isW(x)).length];
  s.done = !s.done; delete s.nf;
  LASTTICK = s.done ? { key: `${i}:${j}`, id: e.id, hard: !isW(s) } : null;
  const prevSet = e.sets.slice(0, j).reverse().find(x => x.done && !isW(x));
  if (s.done) { const tg = tgt(w, i, j); if (s.r == null || s.r === '') s.r = tg.r ?? (p ? p.r : prevSet && prevSet.r ? prevSet.r : e.lo); if ((s.kg == null || s.kg === '') && tg.kg != null) s.kg = tg.kg; }
  X.saveDay(D()); X.buzz(25);
  const b0 = best(e.id, D()); if (s.done && beats(s, b0)) X.toast(`New record on ${exName(e)}: ${setTxt(s)}`);
  if (!s.done) { X.draw(); return; }
  // supersets: go to the partner first, rest after the last one in the group
  const G = group(w, i), partner = G.find(k => k > i && curSet(w.ex[k]) >= 0);
  if (G.length > 1 && partner != null) { X.draw(); notifyWorking(); return; }
  const more = G.some(k => curSet(w.ex[k]) >= 0);
  if (!more) { const nx = G[G.length - 1] + 1; if (nx < w.ex.length) w.cur = nx; X.saveDay(D()); }
  const anyLeft = w.ex.some(x => curSet(x) >= 0);
  if (anyLeft && s.t !== 'd') startRest(i, restFor(w.ex[G[G.length - 1]].id, w.ex[G[G.length - 1]])); else { RS = null; saveRS(); if (anyLeft) notifyWorking(); }
  X.draw();
}
export async function act(a, v, b) {
  const S = X.S, t = T();
  switch (a) {
    case 'tr-wiz': { const [k, val] = v.split(':'); S.trWiz[k] = k === 'days' || k === 'len' ? +val : val; if (k === 'days') S.trWiz.split = null; return X.draw(); }
    case 'tr-gpre': S.trWiz.gear = [...PG.PRESETS[v]]; return X.draw();
    case 'tr-gear': { const g = S.trWiz.gear = S.trWiz.gear || []; const i = g.indexOf(v); if (i >= 0) g.splice(i, 1); else g.push(v); return X.draw(); }
    case 'tr-wt': { const [k, val] = v.split(':'); S.trWiz.wt[k] = k === 'dbAdj' ? val === '1' : val; return X.draw(); }
    case 'tr-band': { const B = S.trWiz.wt.bands = S.trWiz.wt.bands || []; const i = B.indexOf(v); if (i >= 0) B.splice(i, 1); else B.push(v); return X.draw(); }
    case 'tr-place': S.trPlace = v; return X.draw();
    case 'tr-empty': { if (!armed(b, a)) return; if (wo() && wo().t1 && !wo().imported && !confirm('You already finished a workout today. Start another?')) return; await loadDB(); return startWorkout({ id: '', name: 'Workout', ex: [] }); }
    case 'tr-quick': { if (!armed(b, a)) return; await loadDB(); const r = nextRoutine(); if (!r) return; if (wo() && wo().t1 && !wo().imported && !confirm('You already finished a workout today. Start another?')) return; return startWorkout({ ...r, id: 'quick-' + r.id, name: r.name + ' · quick', ex: r.ex.slice(0, 5).map(e => ({ ...e, sets: Math.min(2, e.sets) })) }, S.trPlace); }
    case 'tr-fix': { await loadDB(); const res = PG.fixGroup(t.routines, v, cfgOf(t), exf); S.trCovOpen = true; if (!res) { X.toast('Nothing fits your equipment for that muscle.'); return X.draw(); } X.saveSettings(); X.toast(`Added ${ex(res.id).name} (2 sets) to ${res.r.name}.`); return X.draw(); }
    case 'tr-exmenu': return openExMenu(+v);
    case 'tr-mv': { const w = active(), [i, dlt] = v.split(':').map(Number), k = i + dlt; if (!w || k < 0 || k >= w.ex.length) return; [w.ex[i], w.ex[k]] = [w.ex[k], w.ex[i]]; X.saveDay(D()); X.closeSheet(); return X.draw(); }
    case 'tr-pairnext': { const w = active(), i = +v, a1 = w.ex[i], a2 = w.ex[i + 1]; if (!a2) return; if (a1.ss && a2.ss === a1.ss) { delete a2.ss; delete a1.ss; } else { const g = 'S' + Math.random().toString(36).slice(2, 5); a1.ss = g; a2.ss = g; } X.saveDay(D()); X.closeSheet(); return X.draw(); }
    case 'tr-swaptab': S.trSwapTab = v; S.trSwapQ = ''; return drawSwap();
    case 'tr-swapscope': S.trSwapScope = v; return drawSwap();
    case 'tr-reorder': return openReorder();
    case 'tr-rmv': { const w = active(), [i, dl] = v.split(':').map(Number), k = i + dl; if (!w || k < 0 || k >= w.ex.length) return; mv(w.ex, i, k); normSS(w.ex); X.saveDay(D()); openReorder(); return X.draw(); }
    // workouts in the plan
    case 'tr-rmenu': await loadDB(); return openRMenu(v);
    case 'tr-preview': { const r = t.routines.find(x => x.id === v); if (!r) return; await loadDB(); return sheet(`${routineList(r, cfgOf(t))}<div class="row"><button class="btn grow" data-act="tr-edit" data-v="${r.id}">Edit</button><button class="btn primary grow" data-act="tr-start" data-v="${r.id}">Start</button></div>`, r.name); }
    case 'tr-rdup': { const i = t.routines.findIndex(x => x.id === v); if (i < 0) return; const c = { ...clone(t.routines[i]), id: newId('C-'), name: t.routines[i].name + ' (copy)' }; delete c.key; t.routines.splice(i + 1, 0, c); X.saveSettings(); X.closeSheet(); X.toast(`${c.name} added.`); return X.draw(); }
    case 'tr-rmove': return sheet(`<div class="card list2 flat">${(t.shelf || []).map(p => `<button class="lrow" data-act="tr-rmovego" data-v="${v}|${p.planId}"><span class="lt"><b>${esc(planName(p))}</b><small>${nWk((p.routines || []).length)}</small></span><span class="le">›</span></button>`).join('')}</div>`, 'Move to which plan?');
    case 'tr-rmovego': { const [rid, pid] = v.split('|'), p = (t.shelf || []).find(x => x.planId === pid), i = t.routines.findIndex(x => x.id === rid); if (!p || i < 0) return; const nx = nextRoutine(), [r] = t.routines.splice(i, 1); p.routines = [...(p.routines || []), r]; t.next = Math.max(0, nx && nx.id !== rid ? t.routines.indexOf(nx) : 0); X.saveSettings(); X.closeSheet(); X.toast(`Moved to ${planName(p)}.`); return X.draw(); }
    case 'tr-rdel': { if (S.trDel !== 'r' + v) { S.trDel = 'r' + v; if (b) { b.querySelector('b').textContent = 'Tap again to delete'; } return; } S.trDel = null; const nx = nextRoutine(); t.routines = t.routines.filter(x => x.id !== v); t.next = Math.max(0, nx && nx.id !== v ? t.routines.indexOf(nx) : 0); X.saveSettings(); X.closeSheet(); X.toast('Workout deleted from the plan.'); return X.draw(); }
    case 'tr-addw': return openAddW();
    case 'tr-addpast': return openPastPick();
    case 'tr-addpastgo': { const w = S.days[v] && S.days[v].wo; if (!w) return; await loadDB(); const r = routineFromWo(w); t.routines.push(r); X.saveSettings(); X.draw(); X.toast(`${r.name} added to your plan.`); return openEdit(r.id); }
    // plans
    case 'tr-plans': return openPlans();
    case 'tr-puse': { if (active()) return X.toast('Finish the workout first.'); shelve(t); if (!unshelve(t, v)) return; X.saveSettings(); X.closeSheet(); X.toast(`Now using ${planName(t)}.`); return X.draw(); }
    case 'tr-pmenu': return openPMenu(v);
    case 'tr-pren': { const p = v === '*' ? t : (t.shelf || []).find(x => x.planId === v); if (!p) return; const n = prompt('Plan name', planName(p)); if (n == null || !n.trim()) return; p.planName = n.trim().slice(0, 40); X.saveSettings(); X.draw(); return openPlans(); }
    case 'tr-pdup': { const p = v === '*' ? t : (t.shelf || []).find(x => x.planId === v); if (!p) return; const c = {}; PLAN_KEYS.forEach(k => { if (p[k] != null) c[k] = clone(p[k]); }); c.planId = newId('P'); c.planName = planName(p) + ' (copy)'; c.routines = (c.routines || []).map(r => ({ ...r, id: newId('C-') })); t.shelf = [...(t.shelf || []), c]; X.saveSettings(); X.toast(`${c.planName} added to My plans.`); return openPlans(); }
    case 'tr-pdel': { if (S.trDel !== 'p' + v) { S.trDel = 'p' + v; if (b) { b.querySelector('b').textContent = 'Tap again to delete'; } return; } S.trDel = null; t.shelf = (t.shelf || []).filter(x => x.planId !== v); X.saveSettings(); X.toast('Plan deleted.'); return openPlans(); }
    // workout editor
    case 'tr-emenu': return openEMenu(+v);
    case 'tr-eback': return drawEdit();
    case 'tr-erep': await loadDB(); return openSwap(+v, 'edit');
    case 'tr-emv': { const r = S.trEdit, [i, dl] = v.split(':').map(Number), k = i + dl; if (k >= 0 && k < r.ex.length) { mv(r.ex, i, k); normSS(r.ex); } return drawEdit(); }
    case 'tr-enote': { const e = S.trEdit.ex[+v], n = prompt('Note for this exercise. It shows every time you do this workout.', e.note || ''); if (n != null) { if (n.trim()) e.note = n.trim().slice(0, 140); else delete e.note; } return drawEdit(); }
    case 'tr-erestv': { const [i, sec] = v.split(':').map(Number), e = S.trEdit.ex[i]; if (sec < 0) { delete e.restU; } else { e.rest = sec; e.restU = 1; } return drawEdit(); }
    case 'tr-estype': { const [i, j] = v.split(':').map(Number), x = S.trEdit.ex[i].sp[j], seq = ['', 'w', 'd', 'f']; x.t = seq[(seq.indexOf(x.t || '') + 1) % 4]; return drawEdit(); }
    case 'tr-esrm': { const [i, j] = v.split(':').map(Number), sp = S.trEdit.ex[i].sp; if (sp.length < 2) return X.toast('Keep at least one set. Remove the exercise from ⋯ instead.'); sp.splice(j, 1); return drawEdit(); }
    case 'tr-esadd': { const sp = S.trEdit.ex[+v].sp, l = sp[sp.length - 1] || {}; sp.push({ t: l.t === 'w' ? '' : (l.t || ''), kg: l.kg ?? null, lo: l.lo || 8, hi: l.hi || 12 }); return drawEdit(); }
    case 'tr-ecancel': { if (editDirty() && !confirm('Discard your changes to this workout?')) return; S.trEdit = null; return X.closeSheet(); }
    // logged workouts
    case 'tr-wsave': { const w = S.days[v] && S.days[v].wo; if (!w || !t.routines) return; await loadDB(); const r = routineFromWo(w); t.routines.push(r); X.saveSettings(); X.closeSheet(); X.toast(`Saved to your plan as ${r.name}.`); return X.draw(); }
    case 'tr-werep': await loadDB(); return openSwap(+v, 'wedit');
    case 'tr-werm': { const w = S.days[S.trWE].wo; if (!confirm(`Remove ${exName(w.ex[+v])} from this workout?`)) return; w.ex.splice(+v, 1); X.saveDay(S.trWE); X.draw(); return openWEdit(S.trWE); }
    case 'tr-weadd': { const e = S.days[S.trWE].wo.ex[+v], l = [...e.sets].reverse().find(x => !isW(x)) || {}; e.sets.push({ done: true, ...(l.kg != null ? { kg: l.kg } : {}), ...(l.r != null ? { r: l.r } : {}) }); X.saveDay(S.trWE); return openWEdit(S.trWE); }
    case 'tr-weaddex': return openLibPick('wedit');
    // after Finish: keep today's changes in the plan?
    case 'tr-updsw': { const u = S.trUpd, c = u && u.ch && u.ch[+v]; if (!c) return; c.off = !c.off; return openUpd(); }
    case 'tr-upd': {
      const u = S.trUpd; if (!u) return; const w = S.days[u.date].wo, r = t.routines && t.routines.find(x => x.id === w.rid);
      if (v === 'update' && r) { const keep = (u.ch || []).filter(c => !c.off); r.ex = keep.length === (u.ch || []).length ? shapeToEx(u.shape, r.ex) : applyChanges(r.ex, u.shape, keep); X.saveSettings(); X.toast(`${r.name} updated.`); }
      if (v === 'new') { const n = prompt('Name for this workout', w.rid ? `${w.name} (new)` : 'My workout'); if (n == null) return; const nr = { id: newId('C-'), name: n.trim().slice(0, 40) || 'My workout', ex: shapeToEx(u.shape, r && r.ex) }; t.routines.push(nr); X.saveSettings(); X.toast(`${nr.name} saved to your plan.`); }
      S.trUpd = null; X.draw(); return afterLift(u.date);
    }
    case 'tr-ladder': {
      const [dt, i, k, id] = v.split(':'), w = S.days[dt] && S.days[dt].wo, e = w && w.ex[+i], r = w && t.routines && t.routines.find(x => x.id === w.rid), re = r && r.ex.find(x => x.id === e.id);
      if (!re) { X.toast('That exercise isn’t in your plan anymore.'); return; }
      if (k === 'tempo') re.cue = '3 s down'; else if (k === 'pause') re.cue = '3 s down, 1 s pause'; else if (k === 'uni' && id) { re.id = id; delete re.cue; }
      X.saveSettings(); X.closeSheet(); X.toast('Saved. You’ll see it next time.'); return X.draw();
    }
    case 'tr-wiznext': S.trWiz.step++; return X.draw();
    case 'tr-wizback': S.trWiz.step = Math.max(0, S.trWiz.step - 1); return X.draw();
    case 'tr-wizdone': {
      await loadDB(); const w = S.trWiz, place = w.place || 'gym';
      if (w.how && w.how !== 'auto') {
        const base = { ...(t || {}) }; delete base.planName; delete base.planId;
        let routines = [], name = 'My plan', split = 'own';
        if (w.how === 'tpl') { const tp = PG.TEMPLATES.find(x => x[0] === (w.tpl || 'fb3')) || PG.TEMPLATES[0]; routines = PG.fromTemplate(tp[0], cfgOf(t), exf); name = tp[1]; split = 'tpl'; }
        if (w.how === 'past') { const pw = S.days[w.past] && S.days[w.past].wo; if (!pw) return X.toast('Pick a workout first.'); routines = [routineFromWo(pw)]; }
        S.settings.train = { ...(base.gear ? {} : { place: 'gym', gear: PG.FULL_GYM, ctx: 'gym', goal: 'muscle', level: 'some' }), ...base, routines, next: 0, split, planName: name, planId: newId('P'), cardio: base.cardio || cardioDefault(base.goal || 'muscle') };
        S.trWiz = null; X.saveSettings(); X.draw(); window.scrollTo(0, 0);
        if (w.how === 'own') { X.toast('Your plan is ready. Add your first workout.'); return openEdit('new'); }
        return X.toast(`${name} is ready. Tap ⋯ on any workout to change it.`);
      }
      const homeG = place === 'gym' ? null : [...new Set((w.gear || []).filter(x => x !== 'anchor').concat((w.gear || []).includes('bands') && w.wt.anchor !== 'none' ? ['anchor'] : []))];
      const gear = place === 'home' ? homeG : PG.FULL_GYM, ctx = place === 'home' ? PG.ctxOf(gear) : 'gym', split = w.split || PG.recSplit(w.days);
      const cfg = { gear, ctx, wt: w.wt, goal: w.goal, level: w.level, days: w.days, len: w.len || 60, split };
      const old = { ...(t || {}) }; delete old.homeGear; delete old.restDefault; delete old.planName; delete old.planId;
      S.settings.train = { ...old, v: 2, place, gear, ...(place === 'both' ? { homeGear: homeG } : {}), wt: w.wt, ctx, equip: place === 'gym' ? 'gym' : 'home', goal: w.goal, level: w.level, days: w.days, len: cfg.len, split, routines: PG.makePlan(cfg, exf), next: 0, planId: newId('P'), cardio: (t && t.cardio) || cardioDefault(w.goal) };
      if (t && t.restDefault != null) S.settings.train.restDefault = t.restDefault;
      const nd = PG.SPLITS[split].days, wd = WEEKDAYS[nd] || WEEKDAYS[3], kind = 'gym', plan = { ...(S.settings.plan || C.DEFAULT_PLAN) };
      const have = Object.values(plan).filter(x => x === 'gym' || x === 'cali').length;
      if (have !== nd) for (let i = 0; i < 7; i++) plan[i] = wd.includes(i) ? kind : (plan[i] === 'cardio' ? 'cardio' : i === 5 ? 'rest' : (plan[i] === 'gym' || plan[i] === 'cali' ? 'rest' : plan[i]));
      S.settings.plan = plan; S.trWiz = null; X.saveSettings(); X.toast('Your plan is ready. Training days are set in Me → Weekly training.'); return X.draw();
    }
    case 'tr-lyfta2': {
      await loadDB(); if (t && t.routines && t.routines.length) shelve(t);
      S.settings.train = { ...(t || { equip: 'gym', goal: 'fat', level: 'some', place: 'gym' }), days: 5, split: 'lyfta2', planName: 'ULTIMATE PPL/UL · 2026 low volume', planId: newId('P'), routines: lyfta2Routines(), next: 0, cardio: (t && t.cardio) || { on: true, program: 'c25k', min: 20, mode: 'Walking_Treadmill', kind: 'z2' } };
      S.trWiz = null; X.saveSettings(); X.toast('ULTIMATE PPL/UL · 2026 low volume is your plan. Your old plan is under My plans.'); return X.draw();
    }
    case 'tr-lyfta': {
      await loadDB(); S.settings.train = { ...(t || { equip: 'gym', goal: 'fat', level: 'some' }), days: 5, split: 'lyfta', routines: lyftaRoutines(), next: 0, cardio: { on: true, min: 15, mode: 'Walking_Treadmill', kind: 'z2', ...((t && t.cardio) || {}), on: true } };
      S.trWiz = null; X.saveSettings(); X.toast('ULTIMATE PPL/UL is your plan. Cardio after each workout is on.'); return X.draw();
    }
    case 'tr-redo': { if (active()) return X.toast('Finish the workout first.'); shelve(t); S.trWiz = { step: 0, how: 'auto', tpl: 'fb3', place: t.place || (t.equip === 'gym' || !t.equip ? 'gym' : 'home'), gear: [...(t.homeGear || (t.place === 'home' ? t.gear : null) || (t.equip === 'db' ? ['db', 'bench'] : t.equip === 'home' ? [] : PG.PRESETS.home))], wt: t.wt || { db: 20, dbAdj: true, bb: 60, bands: ['l', 'm', 'h'], anchor: 'door' }, goal: t.goal || 'muscle', level: t.level || 'some', days: t.days && t.days >= 2 && t.days <= 6 ? t.days : 3, len: t.len || 60, split: null }; S.settings.train = { ...t, routines: null }; X.saveSettings(); X.closeSheet(); window.scrollTo(0, 0); if ((t.shelf || []).length) X.toast('Your current plan is kept under My plans.'); return X.draw(); }
    case 'tr-wizcancel': { const sh = t.shelf || []; if (!sh.length) return; unshelve(t, sh[sh.length - 1].planId); S.trWiz = null; X.saveSettings(); return X.draw(); }
    case 'tr-start': { if (!armed(b, a + v)) return; X.closeSheet(); await loadDB(); const r = t.routines.find(x => x.id === v) || nextRoutine(); if (!r) return; if (wo() && wo().t1 && !wo().imported && !confirm('You already finished a workout today. Start another?')) return; return startWorkout(r, S.trPlace); }
    case 'tr-pick': return sheet(`<div class="card list2 flat">${t.routines.map((r, i) => `<button class="lrow" data-act="tr-setnext" data-v="${r.id}"><span class="lic">${i + 1}</span><span class="lt"><b>${esc(r.name)}</b><small>${esc(focusOf(r))}</small></span></button>`).join('')}</div>`, 'Pick today’s workout');
    case 'tr-setnext': t.next = t.routines.findIndex(r => r.id === v); X.saveSettings(); X.closeSheet(); return X.draw();
    case 'tr-go': { const w = active(); w.cur = +v; X.saveDay(D()); X.draw(); window.scrollTo(0, 0); return; }
    case 'tr-set': { const [i, j] = v.split(':').map(Number); return tickSet(i, j); }
    case 'tr-rest': {
      if (v === 'close') { clearTimeout(overT); overT = null; notifyWorking(); return X.draw(); }
      if (v === 'skip') return restDone(true);
      if (v === 'cancel') { RS = null; saveRS(); return X.draw(); }
      if (v === 'holdstop') { const w = active(), secs = Math.floor((Date.now() - RS.start) / 1000), e = w.ex[RS.ex], j = curSet(e); RS = null; saveRS(); if (j >= 0) { e.sets[j].r = secs; X.saveDay(D()); tickSet(w.ex.indexOf(e), j); } return X.draw(); }
      if (RS) { RS.end += (+v) * 1000; RS.total = Math.max(1, RS.total + (+v)); saveRS(); notifyRest(); if (restLeft() <= 0) return restDone(true); }
      return X.draw();
    }
    case 'tr-restpick': return openRestPick(v);
    case 'tr-rv': S.trRest.v = +v; return drawRestPick();
    case 'tr-rall': S.trRest.all = v === '1'; return drawRestPick();
    case 'tr-rsave': { const r = S.trRest; if (r.all || r.id === '*') { if (r.v < 0) delete t.restDefault; else t.restDefault = r.v; if (r.id !== '*' && t.restBy) delete t.restBy[r.id]; } else { t.restBy = { ...(t.restBy || {}), [r.id]: r.v }; const aw = active(); if (aw) aw.ex.forEach(z => { if (z.id === r.id) delete z.restU; }); if (aw) X.saveDay(D()); } X.saveSettings(); X.closeSheet(); X.toast(`Rest set to ${r.v < 0 ? 'auto' : r.v ? mmss(r.v) : 'off'}${r.all || r.id === '*' ? ' for all exercises' : ''}.`); return X.draw(); }
    case 'tr-smenu': { const [i, j] = v.split(':').map(Number); return openSetMenu(i, j); }
    case 'tr-stype': { const [i, j] = S.trSM, s = active().ex[i].sets[j]; if (v) s.t = v; else delete s.t; X.saveDay(D()); X.closeSheet(); return X.draw(); }
    case 'tr-rpe': { const [i, j] = S.trSM, s = active().ex[i].sets[j]; s.rpe = s.rpe === +v ? undefined : +v; if (!s.rpe) delete s.rpe; X.saveDay(D()); X.closeSheet(); return X.draw(); }
    case 'tr-rmset': { const [i, j] = S.trSM, e = active().ex[i]; e.sets.splice(j, 1); X.saveDay(D()); X.closeSheet(); return X.draw(); }
    case 'tr-addset': { const e = active().ex[+v], l = [...e.sets].reverse().find(s => !isW(s)) || {}; e.sets.push(l.kg != null ? { kg: l.kg } : {}); X.saveDay(D()); return X.draw(); }
    case 'tr-rmex': { const w = active(); if (!confirm(`Remove ${exName(w.ex[+v])} from this workout?`)) return; w.ex.splice(+v, 1); w.cur = Math.max(0, Math.min(w.cur, w.ex.length - 1)); X.saveDay(D()); return X.draw(); }
    case 'tr-hold': { const e = active().ex[+v]; RS = { hold: true, start: Date.now(), total: e.hi, ex: +v }; saveRS(); return X.draw(); }
    case 'tr-warm': S.trWarm = null; return openWarm(+v);
    case 'tr-wkg': S.trWarm.kg = Math.max(0, +v); return openWarm(S.trWarm.i);
    case 'tr-addwarm': { const e = active().ex[+v]; e.sets.unshift(...S.trWarmSteps.map(s => ({ t: 'w', kg: s.kg, r: s.r }))); const fw = e.sets.find(s => !isW(s)); if (fw && fw.kg == null) fw.kg = S.trWarm.kg; X.saveDay(D()); X.closeSheet(); X.toast(`${S.trWarmSteps.length} warm-up sets added.`); return X.draw(); }
    case 'tr-note': return openNote(v);
    case 'tr-swap': await loadDB(); return openSwap(+v, 'live');
    case 'tr-swapto': {
      if (S.trSwapMode === 'edit') { const e = S.trEdit.ex[S.trSwap]; e.id = v; delete e.nm; delete e.pat; return drawEdit(); }
      if (S.trSwapMode === 'wedit') { const e = S.days[S.trWE].wo.ex[S.trSwap]; e.id = v; delete e.nm; X.saveDay(S.trWE); X.draw(); return openWEdit(S.trWE); }
      const w = active(), i = S.trSwap, e = w.ex[i], old = e.id, plan = S.trSwapScope === 'plan';
      if (e.sets.some(x => x.done)) {
        // the ticked sets stay as the old exercise; the rest move to the new one
        const left = e.sets.filter(x => !x.done).map(x => (x.t ? { t: x.t } : {}));
        e.sets = e.sets.filter(x => x.done); e.cut = v;
        w.ex.splice(i + 1, 0, { id: v, from: old, lo: e.lo, hi: e.hi, ...(e.ss ? { ss: e.ss } : {}), ...(e.restU ? { restU: 1, rest: e.rest || 0 } : {}), sets: left.length ? left : [{}] });
      } else { e.from = e.from || old; e.id = v; delete e.nm; delete e.pat; e.sets.forEach(x => { delete x.kg; delete x.tk; }); }
      X.saveDay(D());
      const r = plan && t.routines && t.routines.find(x => x.id === w.rid), re = r && r.ex.find(x => x.id === old);
      if (re) { re.id = v; delete re.nm; delete re.pat; X.saveSettings(); if (w.orig) w.orig.forEach(o => { if (o[0] === old) o[0] = v; }); w.ex.forEach(z => { if (z.from === old && z.id === v) delete z.from; }); X.saveDay(D()); }
      X.closeSheet(); X.toast(`Replaced with ${ex(v).name}${re ? ' here and in your plan' : ' for this workout'}.`); return X.draw();
    }
    case 'tr-exinfo': case 'tr-how': return openExercise(v);
    case 'tr-chart': { const [m, id] = v.split(':'); S.trChart = m; return openExercise(id); }
    case 'tr-flip': b.classList.toggle('flip'); return;
    case 'tr-add': return openLibPick('wo');
    case 'tr-eadd': return openLibPick('edit');
    case 'tr-pickex': {
      if (S.trImpFix) { S.trImp.names[S.trImpFix] = { id: v, sc: 1 }; S.trImpFix = null; S.trPick = null; return drawImport(); }
      if (S.trPick === 'edit' && S.trEdit && ex(v).cat === 'cardio') return X.toast('Add cardio while you train, or turn on Cardio after lifting in Train.');
      if (S.trPick === 'edit' && S.trEdit) { const x = ex(v), iso = x.mech === 'isolation', ne = { id: v, sets: 3, lo: isTimed(v) ? 20 : iso ? 10 : 8, hi: isTimed(v) ? 45 : iso ? 15 : 12 }; ne.sp = spOf(ne); S.trEdit.ex.push(ne); S.trPick = null; return drawEdit(); }
      if (S.trPick === 'wedit' && S.trWE) { const x = ex(v), iso = x.mech === 'isolation'; S.days[S.trWE].wo.ex.push({ id: v, lo: iso ? 10 : 8, hi: iso ? 15 : 12, sets: [{ done: true }] }); S.trPick = null; X.saveDay(S.trWE); X.draw(); return openWEdit(S.trWE); }
      const w = active(); if (!w) return X.closeSheet();
      if (ex(v).cat === 'cardio') { w.ex.push({ id: v, lo: 0, hi: 0, cd: { min: (t.cardio && t.cardio.min) || 20 }, sets: [{}] }); w.cur = w.ex.length - 1; S.trPick = null; X.saveDay(D()); X.closeSheet(); return X.draw(); }
      const x = ex(v), iso = x.mech === 'isolation'; w.ex.push({ id: v, lo: iso ? 10 : 8, hi: iso ? 15 : 12, sets: [{}, {}, {}] }); w.cur = w.ex.length - 1; S.trPick = null; X.saveDay(D()); X.closeSheet(); return X.draw();
    }
    case 'tr-fm': { S.trLib.m = v; const el = $('tr-res'); if (el) { el.innerHTML = resHTML(filterLib(S.trLib), S.trPick ? 'tr-pickex' : 'tr-exinfo'); document.querySelectorAll('[data-act="tr-fm"]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === v)); } return; }
    case 'tr-finish': return finishWorkout();
    case 'tr-jump': { const w = active(); if (!w || !w.ex[+v]) return; w.cur = +v; X.saveDay(D()); X.draw(); window.scrollTo(0, 0); if (!RS) notifyWorking(); return; }
    case 'tr-skipex': { const w = active(); if (!w || !w.ex[+v]) return; w.ex[+v].skipT = true; if ((w.cur || 0) === +v) { const nx = w.ex.findIndex((e, k) => k > +v && !e.skipT && e.sets.some(z => !z.done)); if (nx >= 0) w.cur = nx; } X.saveDay(D()); X.closeSheet(); X.toast(`${exName(w.ex[+v])} skipped today. It stays in your plan.`); if (RS) notifyRest(); else notifyWorking(); return X.draw(); }
    case 'tr-unskipex': { const w = active(); if (!w || !w.ex[+v]) return; delete w.ex[+v].skipT; X.saveDay(D()); X.closeSheet(); if (RS) notifyRest(); else notifyWorking(); return X.draw(); }
    case 'tr-wufold': S.wuOpen = { ...(S.wuOpen || {}), [v]: !(S.wuOpen || {})[v] }; return X.draw();
    case 'tr-rir': { const [i, j, k] = v.split(':').map(Number), w = active(), z = w && w.ex[i] && w.ex[i].sets[j]; if (!z) return; z.rir = z.rir === k ? null : k; if (z.rir == null) delete z.rir; X.saveDay(D()); return X.draw(); }
    case 'tr-summary': return openSummary(v || D());
    case 'tr-wmenu': return openWMenu(v);
    case 'tr-wedit': return openWEdit(v);
    case 'tr-wesrm': { const [dt, i, j] = v.split(':'), w = S.days[dt].wo; w.ex[+i].sets.splice(+j, 1); if (!w.ex[+i].sets.length) w.ex.splice(+i, 1); X.saveDay(dt); return openWEdit(dt); }
    case 'tr-wdel': {
      if (S.trDel !== v) { S.trDel = v; if (b) b.textContent = 'Tap again to delete'; return; }
      const d = S.days[v], w = d.wo; S.trDel = null;
      const ri = t.routines ? t.routines.findIndex(r => r.id === w.rid) : -1; if (ri >= 0 && t.next === (ri + 1) % t.routines.length) t.next = ri;
      delete d.wo; if (d.trainingSource === 'workout') { d.trainingDone = false; d.trainingSource = null; }
      X.saveDay(v); X.saveSettings(); X.closeSheet(); X.toast('Workout deleted.'); return X.draw();
    }
    case 'tr-cardio': { const w = wo(); if (w && w.t1) { delete w.cdSkip; return openCardioStep(D()); } const r = t.routines && t.routines.find(x => x.id === (w || {}).rid); return sheet(cardioOffer(t.cardio, r && r.cd), 'Cardio after lifting'); }
    // v46: cardio per workout, the cardio step after lifting, jump rope
    case 'tr-after': { const [id, k] = v.split(':'), r = (t.routines || []).find(x => x.id === id); if (!r || !AFTERS.includes(k)) return; r.after = k; X.saveSettings(); X.draw(); const sh = $('sheet'); if (sh && !sh.hidden && sh.querySelector('.rmenu')) openRMenu(id); return; }
    case 'tr-cdpick': { const w = wo(); if (!w) return; w.after = v; delete w.cdSkip; X.saveDay(D()); X.draw(); if (w.t1) return openCardioStep(D()); return; }
    case 'tr-cdskip': { const w = wo(); if (w) { w.cdSkip = true; X.saveDay(D()); } X.draw(); return openSummary(D()); }
    case 'tr-rpgo': { const [w, r] = v.split(':').map(Number); return startRun(w, r, 'rope'); }
    case 'tr-rpplan': if (RUN && RUN.res) { RUN = null; RUNV = false; drawRun(); } return sheet(ropePlanHTML(), 'Jump rope');
    case 'tr-rprep': { const c = RP(); if (v === '1' && c.ask) { c.week = c.ask; c.ses = 1; } delete c.ask; X.saveSettings(); return wo() && wo().t1 ? openCardioStep(D()) : X.closeSheet(); }
    case 'tr-rprepw': { const c = RP(); c.week = Math.min(c.week, ROPE_WEEKS); c.ses = 1; delete c.ask; X.saveSettings(); X.toast(`Week ${c.week} starts again from Session 1.`); return sheet(ropePlanHTML(), 'Jump rope'); }
    case 'tr-rpwk': { const c = RP(); c.week = Math.min(ROPE_WEEKS, Math.max(1, c.week + +v)); c.ses = 1; X.saveSettings(); return X.draw(); }
    case 'tr-c25sum': { const dt = RUN && RUN.date; RUN = null; RUNV = false; drawRun(); X.draw(); return openSummary(dt || D()); }
    case 'tr-share': return openShare(v || D());
    case 'tr-shopt': {
      const o = S.trShare, [k, val] = v.split(':'); if (!o) return;
      if (k === 'bg' && val === 'photo') { photoInput().click(); if (!o.photo) return; }
      o[k] = val; return drawShare();
    }
    case 'tr-shgo': return shareGo(v === 'save');
    // Couch to 5K
    case 'tr-cdprog': t.cardio = { ...(t.cardio || cardioDefault(t.goal)), on: true, program: v }; if (v === 'c25k') C5(); X.saveSettings(); return X.draw();
    case 'tr-c25wk': { const c = C5(); c.week = Math.min(9, Math.max(1, c.week + +v)); c.run = 1; X.saveSettings(); return X.draw(); }
    case 'tr-c25where': C5().where = v; X.saveSettings(); return X.draw();
    case 'tr-c25gap': C5().gap = !!(b && b.checked); X.saveSettings(); return;
    case 'tr-spd': case 'tr-spdset': {
      const [k, n] = v.split(':'), c = C5(), s = spd(), R = SPDR[k]; if (!R) return;
      if (runOn() && !isRope()) accrue(Date.now());
      s[k] = Math.min(R[1], Math.max(R[0], Math.round((a === 'tr-spd' ? s[k] + (+n) : +n) * 10) / 10)); c.spd = { r: s.r, w: s.w }; X.saveSettings();
      if (runOn() && !isRope()) { RUN.sp = [...(RUN.sp || []), [Date.now(), k, s[k]]]; saveRun(); }
      document.querySelectorAll('.c5spdset').forEach(el => { el.outerHTML = spdSetHTML(); });
      if (runOn()) runNotif(); if (RUNV) drawRun(); return;
    }
    case 'tr-c25start': { const c = C5(); X.saveSettings(); X.toast(`Couch to 5K starts at Week ${c.week} after your next gym workout.`); return X.draw(); }
    case 'tr-c25go': { const [w, r] = v.split(':').map(Number); return startRun(w, r); }
    case 'tr-c25own': { const r = t.routines && t.routines.find(x => x.id === (wo() || {}).rid); return sheet(ownBlock(t.cardio, r && r.cd), 'Cardio after lifting'); }
    case 'tr-c25easy': { const r = t.routines && t.routines.find(x => x.id === (wo() || {}).rid); return sheet(cardioBlock({ ...t.cardio, min: 20, kind: 'z2' }, r && r.cd), 'Easy cardio instead'); }
    case 'tr-ownlog': {
      const mode = ($('own-mode') || {}).value, min = +(($('own-min') || {}).value || 0), m = CARDIO.find(c => c[0] === mode) || CARDIO[0], d = X.dayDoc(D());
      if (!min) return; d.stamina = d.stamina || []; d.stamina.push({ mode: m[1], min, kind: 'easy', src: 'finisher', t: Date.now() }); X.saveDay(D()); X.closeSheet(); X.toast(`${min} min of cardio logged.`); X.draw(); return d.wo && d.wo.t1 ? openSummary(D()) : undefined;
    }
    case 'tr-c25rep': { const c = C5(); if (v === '1' && c.ask) { c.week = c.ask; c.run = 1; } delete c.ask; X.saveSettings(); return sheet(cardioOffer(t.cardio), 'Cardio after lifting'); }
    case 'tr-c25repw': { const c = C5(); c.week = Math.min(c.week, 9); c.run = 1; delete c.ask; X.saveSettings(); X.toast(`Week ${c.week} starts again from Run 1.`); return sheet(c25kPlanHTML(), 'Couch to 5K'); }
    case 'tr-c25prog': X.closeSheet(); X.go('train'); return setTimeout(() => { const el = $('tr-cardio'); if (el) el.scrollIntoView({ block: 'start' }); }, 60);
    case 'tr-c25plan': if (RUN && RUN.res) { RUN = null; RUNV = false; drawRun(); } return sheet(c25kPlanHTML(), 'Couch to 5K');
    case 'tr-c25open': RUNV = true; return drawRun();
    case 'tr-c25min': RUNV = false; return drawRun();
    case 'tr-c25pause': if (!runOn()) return; if (RUN.paused != null) { RUN.end = Date.now() + RUN.paused * 1000; RUN.paused = null; RUN.mt = Date.now(); } else { accrue(Date.now()); RUN.paused = pLeft(); } saveRun(); runNotif(); return drawRun();
    case 'tr-c25skip': case 'tr-c25back': {
      if (!runOn()) return; accrue(Date.now()); const P = RUN.parts, i = RUN.i + (a === 'tr-c25skip' ? 1 : -1);
      if (i >= P.length) return finishRun(true);
      RUN.i = Math.max(0, i); if (RUN.paused != null) RUN.paused = P[RUN.i][1]; else RUN.end = Date.now() + P[RUN.i][1] * 1000;
      saveRun(); cue(P[RUN.i][0]); runNotif(); return drawRun();
    }
    case 'tr-c25end': if (!runOn()) return; if (RUN.i >= RUN.parts.length - 1) return finishRun(true); RUN.confirm = true; return drawRun();
    case 'tr-c25stop': if (v === 'k') { RUN.confirm = false; return drawRun(); } return finishRun(v === '1');
    case 'tr-kmuse': {
      const R = RUN && RUN.res && RUN; if (!R) return; const v0 = parseFloat(($('c5-kmin') || {}).value); if (!(v0 > 0 && v0 < 50)) { X.toast('Type the distance in km, like 2.6'); return; }
      const km = C.round(v0, 2), d = X.dayDoc(R.date), e = (d.stamina || []).find(z => z.t === R.res.t); if (e) { e.km = km; e.kmSrc = 'typed'; X.saveDay(R.date); }
      const L = (C5().log || []).slice().reverse().find(l => l.d === R.date && l.w === R.w && l.r === R.r); if (L) { L.km = km; X.saveSettings(); }
      R.res.km = km; R.res.kmSrc = 'typed'; saveRun(); X.toast(`${km.toFixed(2)} km saved.`); return drawRun();
    }
    case 'tr-c25feel': {
      if (RUN && RUN.res && RUN.k === 'rope') {
        const c = RP(), R = RUN, last = (c.log || [])[c.log.length - 1];
        R.res.feel = v; if (last && last.w === R.w && last.s === R.r) last.feel = v;
        if (R.r >= 2) { if (v === 'hard') c.ask = R.w; else if (c.ask === R.w) delete c.ask; } else c.repeat = v === 'hard';
        X.saveSettings(); return drawRun();
      }
      const c = C5(), R = RUN && RUN.res && RUN, last = (c.log || [])[c.log.length - 1]; if (!R) return;
      R.res.feel = v; if (last && last.w === R.w && last.r === R.r) last.feel = v;
      if (R.r >= 3) { if (v === 'hard') c.ask = R.w; else if (c.ask === R.w) delete c.ask; } else c.repeat = v === 'hard' || (c.log || []).some(l => l.w === R.w && l.feel === 'hard');
      X.saveSettings(); return drawRun();
    }
    case 'tr-c25undo': {
      const R = RUN && RUN.res && RUN; if (!R) return;
      if (R.res.t) { const d = X.dayDoc(R.date), k = (d.stamina || []).findIndex(s => s.t === R.res.t); if (k >= 0) { const [s] = d.stamina.splice(k, 1); X.saveDay(R.date); c25kUndone(s); } }
      RUN = null; RUNV = false; drawRun(); X.toast('Run not saved.'); return X.draw();
    }
    case 'tr-c25close': RUN = null; RUNV = false; drawRun(); return X.draw();
    case 'tr-cdmin': { const [i, n] = v.split(':').map(Number), e = active().ex[i]; if (!e || !e.cd) return; e.cd.min = Math.min(240, Math.max(1, e.cd.min + n)); if (e.sets[0] && e.sets[0].done) { e.sets[0].done = false; unlogCd(e); } X.saveDay(D()); return X.draw(); }
    case 'tr-cddone': {
      const e = active().ex[+v]; if (!e || !e.cd) return; const d = X.dayDoc(D());
      if (e.sets[0] && e.sets[0].done) { e.sets[0].done = false; unlogCd(e); }
      else { e.sets[0] = { ...e.sets[0], done: true }; d.stamina = d.stamina || []; d.stamina.push({ mode: exName(e), min: e.cd.min, kind: 'easy', src: 'finisher', ex: e.id }); X.toast(`${e.cd.min} min of cardio logged.`); }
      X.saveDay(D()); return X.draw();
    }
    case 'tr-cdlog': {
      const [min, mode] = v.split(':'), d = X.dayDoc(D()), m = CARDIO.find(c => c[0] === mode) || CARDIO[0];
      d.stamina = d.stamina || []; d.stamina.push({ mode: m[1], min: +min, kind: t.cardio.kind === 'int' ? 'intervals' : 'easy', src: 'finisher', t: Date.now() }); X.saveDay(D()); X.closeSheet(); X.toast(`${min} min of cardio logged.`); X.draw(); return d.wo && d.wo.t1 ? openSummary(D()) : undefined;
    }
    case 'tr-cdon': t.cardio = { ...(t.cardio || cardioDefault(t.goal)), on: v === '1' }; X.saveSettings(); return X.draw();
    case 'tr-awake': t.awake = v === '1'; X.saveSettings(); return X.draw();
    case 'tr-opt': { const [k, on] = v.split(':'); if (!['restSound', 'restLoud', 'beep3', 'remind60', 'rir'].includes(k)) return; t[k] = on === '1'; X.saveSettings(); if (active()) RS ? notifyRest() : notifyWorking(); return X.draw(); }
    case 'tr-prog': t.prog = v === 'reps' ? 'reps' : 'weight'; X.saveSettings(); return X.draw();
    case 'tr-batt': { const N = WN(); if (N && N.batteryAsk) { try { await N.batteryAsk(); } catch (e) { } setTimeout(battCheck, 1500); } return; }
    case 'tr-notif': t.notif = v === '1'; X.saveSettings(); if (WN()) { if (t.notif) { try { await WN().ask(); } catch (e) { } if (active()) RS ? notifyRest() : notifyWorking(); } else notifyClear(); return X.draw(); } if (t.notif && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { } } return X.draw();
    case 'tr-edit': await loadDB(); return openEdit(v);
    case 'tr-new': await loadDB(); return openEdit('new');
    case 'tr-eup': { const r = S.trEdit, i = +v; if (i > 0) [r.ex[i - 1], r.ex[i]] = [r.ex[i], r.ex[i - 1]]; return drawEdit(); }
    case 'tr-erm': S.trEdit.ex.splice(+v, 1); return drawEdit();
    case 'tr-elink': { const r = S.trEdit, i = +v, a1 = r.ex[i], a2 = r.ex[i + 1]; if (a1.ss && a2.ss === a1.ss) { delete a2.ss; if (!(r.ex[i - 1] && r.ex[i - 1].ss === a1.ss)) delete a1.ss; } else { const g = a1.ss || a2.ss || 'S' + Math.random().toString(36).slice(2, 5); a1.ss = g; a2.ss = g; } return drawEdit(); }
    case 'tr-esave': { const r = S.trEdit; if (!r.ex.length) return X.toast('Add at least one exercise.'); r.ex.forEach(fromSp); normSS(r.ex); const i = t.routines.findIndex(x => x.id === r.id); if (i >= 0) t.routines[i] = r; else t.routines.push(r); S.trEdit = null; X.saveSettings(); X.closeSheet(); X.toast(`${r.name} saved.`); return X.draw(); }
    case 'tr-edel': { if (S.trDel !== 'e') { S.trDel = 'e'; if (b) b.textContent = 'Tap again to delete'; return; } S.trDel = null; const nx = nextRoutine(), id = S.trEdit.id; t.routines = t.routines.filter(x => x.id !== id); t.next = Math.max(0, nx && nx.id !== id ? t.routines.indexOf(nx) : 0); S.trEdit = null; X.saveSettings(); X.closeSheet(); X.toast('Workout deleted from the plan.'); return X.draw(); }
    case 'tr-rank': return openRank();
    case 'tr-muscle': return openMuscle(v, ...(MUSW || [X.today(), X.today()]));
    case 'tr-import': await loadDB(); S.trImp = null; return drawImport();
    case 'tr-impfix': S.trImpFix = v; return openLibPick('imp');
    case 'tr-impgo': return doImport();
  }
}
export function input(el) {
  const S = X.S;
  if (el.dataset.wo) {
    const [i, j, f] = el.dataset.wo.split(':'), w = active(); if (!w) return true;
    const val = el.value === '' ? null : Math.max(0, parseFloat(el.value) || 0);
    w.ex[+i].sets[+j][f] = val; delete w.ex[+i].sets[+j].nf; X.saveDay(D()); return true;
  }
  if (el.dataset.woe) { const [dt, i, j, f] = el.dataset.woe.split(':'), s = S.days[dt].wo.ex[+i].sets[+j]; s[f] = el.value === '' ? null : Math.max(0, parseFloat(el.value) || 0); X.saveDay(dt); return true; }
  if (el.dataset.tres) { const [i, j, f] = el.dataset.tres.split(':'), x = S.trEdit.ex[+i].sp[+j]; x[f] = el.value === '' ? (f === 'kg' ? null : x[f]) : f === 'kg' ? Math.max(0, parseFloat(el.value) || 0) : Math.max(1, parseInt(el.value, 10) || 1); if (f === 'lo' && +x.hi < +x.lo) x.hi = x.lo; return true; }
  if (el.dataset.wedur) { const dt = el.dataset.wedur, w = S.days[dt].wo, m = parseInt(el.value, 10); if (m > 0) { if (!w.t0) w.t0 = new Date(dt + 'T18:00:00').getTime(); w.t1 = w.t0 + m * 60000; X.saveDay(dt); } return true; }
  if (el.id === 'tr-sq') { S.trSwapQ = el.value; const r = $('tr-sres'); if (r && DB) r.innerHTML = swapResHTML(); document.querySelectorAll('.swtabs button').forEach(x => x.setAttribute('aria-pressed', !S.trSwapQ && x.dataset.v === S.trSwapTab)); return true; }
  if (el.dataset.tre) { const [i, f] = el.dataset.tre.split(':'); S.trEdit.ex[+i][f] = Math.max(1, parseInt(el.value, 10) || 1); return true; }
  if (el.dataset.trnote) { const t = T(); t.notes = { ...(t.notes || {}), [el.dataset.trnote]: el.value.slice(0, 140) }; if (!t.notes[el.dataset.trnote]) delete t.notes[el.dataset.trnote]; X.saveSettings(); return true; }
  if (el.id === 'tr-wkg') { S.trWarm.kg = Math.max(0, parseFloat(el.value) || 0); return true; }
  if (el.dataset.trwt) { S.trWiz.wt[el.dataset.trwt] = Math.max(0, parseFloat(el.value) || 0); return true; }
  if (el.id === 'tr-rname') { S.trEdit.name = el.value.slice(0, 40) || 'My workout'; return true; }
  if (el.id === 'tr-q') { S.trLib = S.trLib || { q: '', m: '', e: '' }; S.trLib.q = el.value; const r = $('tr-res'); if (r && DB) r.innerHTML = resHTML(filterLib(S.trLib), S.trPick ? 'tr-pickex' : 'tr-exinfo'); return true; }
  return false;
}
export function change(el) {
  const S = X.S;
  if (el.id === 'tr-fe') { S.trLib.e = el.value; const r = $('tr-res'); if (r) r.innerHTML = resHTML(filterLib(S.trLib), S.trPick ? 'tr-pickex' : 'tr-exinfo'); return true; }
  if (el.id === 'tr-wkg') { setTimeout(() => openWarm(S.trWarm.i), 0); return true; }
  if (el.dataset.trbar) { T().bar = +el.value; X.saveSettings(); setTimeout(() => openWarm(S.trWarm.i), 0); return true; }
  if (el.id === 'tr-csv') { const f = el.files && el.files[0]; if (f) readImport(f).catch(() => X.toast('Couldn’t read that file.')); return true; }
  if (el.dataset.trc) { const t = T(), k = el.dataset.trc; t.cardio[k] = k === 'min' ? +el.value : el.value; X.saveSettings(); return true; }
  return false;
}
// Today's training card (v47): what, how long, what comes after it, or how it went
export function todayInfo() {
  const L = todayLine(); if (!L) return null;
  const d = X.S.days[D()] || {}, t = T() || {}, out = { ...L };
  if (L.done && d.wo && d.wo.t1) { const st = woStats(d.wo); out.sets = st.sets; out.min = st.min; return out; }
  const r = L.live ? null : nextRoutine();
  if (r && !L.cali) { out.sets = setsOf(r); out.min = Math.max(15, Math.round((out.sets * 2.6 + 6) / 5) * 5); out.rid = r.id; const k = afterOf(r), a = afterWhat(k); if (a && k !== 'none') out.then = k === 'main' && prog() === 'c25k' ? (C5().week > C.C25K_WEEKS ? 'Then Couch to 5K, 30 min run' : `Then Couch to 5K, week ${C5().week} run ${C5().run}`) : `Then ${a.t.charAt(0).toLowerCase() + a.t.slice(1)}`; }
  return out;
}
export function todayLine() { const t = T(), d = X.S.days[D()] || {}; if (CA() && C.trainType(X.S.settings, D()) === 'cali') { if (d.wo && d.wo.t1 && isCaliW(d.wo)) return { done: true, name: 'Calisthenics' }; if (active()) return { live: true, name: active().name }; return { name: 'Calisthenics', n: caliSession().length, cali: true }; } if (!t || !t.routines) return null; if (d.wo && d.wo.t1 && !d.wo.imported) return { done: true, name: d.wo.name }; if (active()) return { live: true, name: active().name }; const r = nextRoutine(); return r ? { name: r.name, n: r.ex.length } : null; }
// month stats for the monthly report
export function monthStats(from, to) {
  let wos = 0, vol = 0, recs = [], cmin = 0;
  for (const k of sessions()) { if (k < from || k > to) continue; const w = X.S.days[k].wo; wos++; vol += woStats(w).vol; if (!w.imported) w.ex.forEach(e => { const top = bestSet((e.sets || []).filter(s => s.done)), b0 = best(e.id, k); if (top && beats(top, b0)) recs.push({ name: exName(e), s: top, k }); }); }
  for (let d = from; d <= to; d = C.addDays(d, 1)) { const x = X.S.days[d]; if (!x) continue; (x.stamina || []).forEach(s => cmin += s.min || 0); (x.sports || []).forEach(s => cmin += s.min || 0); }
  const { sets } = muscleSets(from, to), major = ['chest', 'lats', 'shoulders', 'quadriceps', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves', 'abdominals'].map(m => [m, sets[m] || 0]).sort((a, b) => b[1] - a[1]);
  const best3 = recs.sort((a, b) => e1rm(b.s) - e1rm(a.s)).filter((r, i, a) => a.findIndex(z => z.name === r.name) === i).slice(0, 3);
  return { wos, vol, recs: recs.length, best3: best3.map(r => `${r.name} ${setTxt(r.s)}`), cmin, most: major.slice(0, 3).filter(m => m[1]).map(m => musL(m[0])), least: major.slice(-2).map(m => musL(m[0])) };
}
export { ex as exInfo, MUS_L, EQ_L, TIER_C };

/* =====================================================================
   Calisthenics: skill paths, a Recommended-Routine style session, level-ups, placement test
   ===================================================================== */
const S_ = (id, sets, lo, hi, extra = {}) => ({ id, sets, lo, hi, ...extra });
const cx = (id, name, ph, pm, hold) => { CX[id] = { name, ph, pm, hold: !!hold }; return id; };
export const PATHS = {
  pull: { name: 'Pull', kind: 's', steps: [S_(cx('cx-hang', 'Dead hang + scap pulls', 'Scapular_Pull-Up', ['lats'], 1), 3, 20, 40), S_(cx('cx-negpull', 'Negative pull-up (5 s down)', 'Pullups', ['lats', 'biceps']), 3, 3, 5), S_('Band_Assisted_Pull-Up', 3, 5, 8), S_('Pullups', 3, 5, 8), S_(cx('cx-lpull', 'L-sit pull-up', null, ['lats', 'abdominals']), 3, 5, 8), S_(cx('cx-archpull', 'Archer pull-up', null, ['lats']), 3, 3, 5), S_(cx('cx-oapneg', 'One-arm pull-up negative', null, ['lats', 'biceps']), 3, 1, 3)] },
  dip: { name: 'Dip', kind: 's', steps: [S_('Bench_Dips', 3, 8, 12), S_(cx('cx-negdip', 'Negative dip (5 s down)', 'Parallel_Bar_Dip', ['chest', 'triceps']), 3, 3, 5), S_('Parallel_Bar_Dip', 3, 5, 8), S_('Ring_Dips', 3, 5, 8), S_(cx('cx-wdip', 'Weighted dip', 'Dips_-_Chest_Version', ['chest', 'triceps']), 3, 5, 8)] },
  legs: { name: 'Legs', kind: 's', steps: [S_('Bodyweight_Squat', 3, 10, 20), S_('Split_Squats', 3, 8, 12), S_(cx('cx-bss', 'Bulgarian split squat', 'Split_Squats', ['quadriceps', 'glutes']), 3, 8, 12), S_('Freehand_Jump_Squat', 3, 8, 12), S_(cx('cx-shrimp', 'Shrimp squat', null, ['quadriceps', 'glutes']), 3, 5, 8), S_(cx('cx-pistol', 'Pistol squat', null, ['quadriceps', 'glutes']), 3, 5, 8)] },
  hinge: { name: 'Hinge', kind: 's', steps: [S_(cx('cx-bridge', 'Glute bridge', 'Butt_Lift_Bridge', ['glutes', 'hamstrings']), 3, 10, 15), S_('Single_Leg_Glute_Bridge', 3, 8, 12), S_('Hyperextensions_With_No_Hyperextension_Bench', 3, 8, 12), S_(cx('cx-nordneg', 'Nordic curl negative', null, ['hamstrings']), 3, 3, 5), S_(cx('cx-nordic', 'Nordic curl', null, ['hamstrings']), 3, 3, 5)] },
  push: { name: 'Push', kind: 's', steps: [S_('Incline_Push-Up', 3, 8, 12), S_('Pushups', 3, 8, 12), S_(cx('cx-diamond', 'Diamond push-up', 'Push-Ups_-_Close_Triceps_Position', ['chest', 'triceps']), 3, 5, 8), S_('Decline_Push-Up', 3, 5, 8), S_(cx('cx-ppp', 'Pseudo planche push-up', null, ['chest', 'shoulders']), 3, 5, 8), S_(cx('cx-archpush', 'Archer push-up (each side)', null, ['chest']), 3, 4, 6), S_(cx('cx-oap', 'One-arm push-up', null, ['chest', 'triceps']), 3, 1, 5)] },
  row: { name: 'Row', kind: 's', steps: [S_(cx('cx-incrow', 'Incline row (high bar)', 'Inverted_Row', ['middle back', 'lats']), 3, 8, 12), S_('Inverted_Row', 3, 8, 12), S_(cx('cx-ringrow', 'Ring row', 'Inverted_Row_with_Straps', ['middle back', 'lats']), 3, 8, 12), S_(cx('cx-archrow', 'Archer row (each side)', null, ['middle back', 'lats']), 3, 4, 6), S_(cx('cx-tflrow', 'Tuck front lever row', null, ['lats', 'middle back']), 3, 3, 5)] },
  core: { name: 'Core', kind: 's', steps: [S_('Plank', 3, 30, 60), S_('Side_Bridge', 3, 20, 40), S_(cx('cx-hollow', 'Hollow body hold', null, ['abdominals'], 1), 3, 15, 30), S_(cx('cx-hkr', 'Hanging knee raise', 'Hanging_Leg_Raise', ['abdominals']), 3, 8, 12), S_('Hanging_Leg_Raise', 3, 5, 10), S_(cx('cx-dflag', 'Dragon flag negative', null, ['abdominals']), 3, 3, 5)] },
  handstand: { name: 'Handstand', kind: 'k', steps: [S_(cx('cx-wallplank', 'Wall plank (feet on wall)', null, ['shoulders'], 1), 3, 20, 40), S_(cx('cx-c2w', 'Chest-to-wall handstand', null, ['shoulders'], 1), 3, 20, 45), S_(cx('cx-kick', 'Kick-up to freestanding (attempts)', null, ['shoulders']), 3, 5, 10), S_(cx('cx-free', 'Freestanding handstand', null, ['shoulders'], 1), 3, 10, 30), S_(cx('cx-hspu', 'Wall handstand push-up', 'Handstand_Push-Ups', ['shoulders', 'triceps']), 3, 3, 5)] },
  lsit: { name: 'L-sit', kind: 'k', steps: [S_(cx('cx-supl', 'Foot-supported L-sit', null, ['abdominals'], 1), 3, 10, 20), S_(cx('cx-tuckl', 'Tuck L-sit', null, ['abdominals'], 1), 3, 10, 20), S_(cx('cx-onel', 'One-leg L-sit', null, ['abdominals'], 1), 3, 10, 20), S_(cx('cx-lsit', 'L-sit', null, ['abdominals'], 1), 3, 10, 20), S_(cx('cx-vsit', 'V-sit', null, ['abdominals'], 1), 3, 5, 10)] },
  flever: { name: 'Front lever', kind: 'k', steps: [S_(cx('cx-tfl', 'Tuck front lever', null, ['lats'], 1), 3, 8, 15), S_(cx('cx-atfl', 'Advanced tuck front lever', null, ['lats'], 1), 3, 8, 15), S_(cx('cx-olfl', 'One-leg front lever', null, ['lats'], 1), 3, 6, 12), S_(cx('cx-sfl', 'Straddle front lever', null, ['lats'], 1), 3, 5, 10), S_(cx('cx-ffl', 'Front lever', null, ['lats'], 1), 3, 3, 8)] },
  planche: { name: 'Planche', kind: 'k', steps: [S_(cx('cx-plean', 'Planche lean', null, ['shoulders'], 1), 3, 15, 30), S_(cx('cx-frog', 'Frog stand', null, ['shoulders'], 1), 3, 15, 30), S_(cx('cx-tpl', 'Tuck planche', null, ['shoulders'], 1), 3, 8, 15), S_(cx('cx-atpl', 'Advanced tuck planche', null, ['shoulders'], 1), 3, 8, 15), S_(cx('cx-spl', 'Straddle planche', null, ['shoulders'], 1), 3, 5, 10)] },
  muscleup: { name: 'Muscle-up', kind: 'k', steps: [S_(cx('cx-hipull', 'Explosive high pull-up', 'Pullups', ['lats']), 3, 3, 5), S_(cx('cx-c2b', 'Chest-to-bar pull-up', 'Pullups', ['lats']), 3, 3, 5), S_(cx('cx-muneg', 'Muscle-up negative', 'Muscle_Up', ['lats', 'triceps']), 3, 2, 3), S_('Kipping_Muscle_Up', 3, 1, 3), S_(cx('cx-mu', 'Strict muscle-up', 'Muscle_Up', ['lats', 'triceps']), 3, 1, 3)] }
};
const STRENGTH_P = ['pull', 'dip', 'legs', 'hinge', 'push', 'row', 'core'], SKILL_P = ['handstand', 'lsit', 'flever', 'planche', 'muscleup'];
const PAIRS = [['pull', 'dip'], ['legs', 'hinge'], ['push', 'row']];
const CA = () => X.S.settings.cali;
const atStep = p => Math.min((CA().at || {})[p] || 0, PATHS[p].steps.length - 1);
const ytURL = name => `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' calisthenics tutorial form')}`;
const stepName = st => ex(st.id).name;
const targetTxt = st => `${st.sets} × ${st.lo === st.hi ? st.lo : st.lo + '–' + st.hi}${isTimed(st.id) ? ' s' : ''}`;
const isCaliW = w => w && w.rid === 'cali';
function stepBest(st) { const b = hist(st.id).flatMap(h => h.sets.filter(s => !isW(s))).reduce((a, s) => Math.max(a, s.r || 0), 0); return b || null; }
function nodesHTML(p) {
  const n = PATHS[p].steps.length, at = atStep(p);
  return `<div class="nodes">${PATHS[p].steps.map((s, i) => `${i ? `<span class="ln${i <= at ? ' ok' : ''}"></span>` : ''}<span class="nd${i < at ? ' ok' : i === at ? ' cur' : ''}">${i + 1}</span>`).join('')}</div>`;
}
function caliTabHTML() {
  const S = X.S;
  if (!CA()) return `<section class="card trsetup"><span class="sub">Calisthenics</span><h3>Skill paths with your bodyweight</h3><p class="hint">Push, pull, legs and core, each as a path of steps from easy to hard, plus skills like handstand, L-sit, front lever, planche and muscle-up. You move up a step when you hit the top of the range on every set.</p>
  <button class="btn primary block" data-act="ca-test">Take the 5-minute placement test</button><button class="btn block" data-act="ca-start1">Start everything at step 1</button></section>`;
  const sess = caliSession(), mins = 10 + sess.length * 5;
  let h = `<section class="cahero"><span class="sub">${esc(X.today() === D() ? 'Today' : 'Yesterday')}</span><h3>Calisthenics session · about ${mins} min</h3><div class="chipr">${PAIRS.map(([a, b]) => `<span>${esc(PATHS[a].name)} + ${esc(PATHS[b].name)}</span>`).join('')}<span>Core</span>${(CA().skills || []).map(k => `<span>${esc(PATHS[k].name)}</span>`).join('')}</div><button class="btn block gold" data-act="ca-go">Start session</button></section>`;
  h += `<section class="card"><div class="spread"><h2 style="margin:0">Your skill paths</h2><button class="btn small ghost" data-act="ca-test">Retest</button></div>
  ${[...STRENGTH_P, ...(CA().skills || [])].map(p => { const st = PATHS[p].steps[atStep(p)]; return `<button class="path" data-act="ca-path" data-v="${p}"><span class="ph2"><b>${esc(PATHS[p].name)}</b><small>step ${atStep(p) + 1} of ${PATHS[p].steps.length}${PATHS[p].kind === 'k' ? ' · skill' : ''}</small></span>${nodesHTML(p)}<span class="curname">Now: <b>${esc(stepName(st))}</b> · ${targetTxt(st)}</span></button>`; }).join('')}
  ${SKILL_P.filter(k => !(CA().skills || []).includes(k)).length ? `<p class="hint" style="margin-top:10px">Add a skill path</p><div class="chips">${SKILL_P.filter(k => !(CA().skills || []).includes(k)).map(k => `<button data-act="ca-addskill" data-v="${k}">+ ${esc(PATHS[k].name)}</button>`).join('')}</div>` : ''}</section>`;
  return h;
}
function caliSession() {
  const out = [], push = (p, ss) => { const i = atStep(p), st = PATHS[p].steps[i]; out.push({ id: st.id, sets: st.sets, lo: st.lo, hi: st.hi, cp: p, cs: i, ...(ss ? { ss } : {}) }); };
  (CA().skills || []).forEach(k => push(k));
  PAIRS.forEach(([a, b], gi) => { push(a, 'P' + gi); push(b, 'P' + gi); });
  push('core');
  return out;
}
function startCali() {
  if (!X.S.settings.train) { X.S.settings.train = { routines: null, cardio: cardioDefault('fit') }; X.saveSettings(); }
  const d = X.dayDoc(D()), list = caliSession();
  d.wo = { rid: 'cali', name: 'Calisthenics', t0: Date.now(), cur: 0, ex: list.map(e => ({ id: e.id, lo: e.lo, hi: e.hi, cp: e.cp, cs: e.cs, ...(e.ss ? { ss: e.ss } : {}), sets: Array.from({ length: e.sets }, () => ({})) })) };
  X.saveDay(D()); X.toast('Calisthenics session started. Warm up for 5 minutes first: joint circles, scap shrugs, hollow rocks.'); X.draw(); window.scrollTo(0, 0); notifyWorking();
}
// shown inside the exercise card when a path step was beaten
function levelUpHTML(e) {
  if (!e.cp || !CA()) return '';
  const work = e.sets.filter(s => !isW(s)); if (!work.length || !work.every(s => s.done && (s.r || 0) >= e.hi)) return '';
  const P = PATHS[e.cp], at = atStep(e.cp);
  if (at !== e.cs) return at > e.cs ? `<div class="lvup"><b>⬆ Moved up to step ${at + 1}</b><small>${esc(stepName(P.steps[at]))} from next session.</small></div>` : '';
  if (e.cs >= P.steps.length - 1) return `<div class="lvup"><b>🏆 ${esc(P.name)} path complete</b><small>You hit the final step. Add reps or a harder variation.</small></div>`;
  const nx = P.steps[e.cs + 1];
  return `<div class="lvup"><b>⬆ Step ${e.cs + 2} unlocked: ${esc(stepName(nx))}</b><small>You hit ${targetTxt({ ...nx, sets: work.length, lo: e.hi, hi: e.hi, id: e.id })}. Move up for next session, or keep this step a little longer.</small><div class="row"><button class="btn small white" data-act="ca-up" data-v="${e.cp}:${e.cs + 1}">Move up</button><button class="btn small clear" data-act="ca-stay">Stay for now</button></div></div>`;
}
function openPath(p) {
  const P = PATHS[p], at = atStep(p);
  sheet(`<p class="hint">${P.kind === 'k' ? 'A skill path. Practise it at the start of the session while you are fresh.' : 'Unlock each step by hitting the top of the range on every set.'}</p>
  <div class="card list2 flat steps">${P.steps.map((st, i) => { const x = ex(st.id), b = stepBest(st); return `<div class="step${i === at ? ' cur' : ''}"><span class="nd${i < at ? ' ok' : i === at ? ' cur' : ''}">${i + 1}</span>${x.img ? `<span class="sph${i > at ? ' lock' : ''}">${thumb(st.id)}</span>` : `<span class="sph none">no photo</span>`}<span class="lt"><b>${esc(x.name)}</b><small>${targetTxt(st)}${b ? ` · best ${b}${isTimed(st.id) ? ' s' : ''}` : ''}${i < at ? ' · done' : ''}</small><span class="row">${x.img ? `<button class="link" data-act="tr-exinfo" data-v="${st.id}">How to</button>` : ''}<a class="link" href="${ytURL(x.name)}" target="_blank" rel="noopener">▶ Form video</a>${i !== at ? `<button class="link" data-act="ca-set" data-v="${p}:${i}">Make this my step</button>` : ''}</span></span></div>`; }).join('')}</div>
  ${P.kind === 'k' ? `<button class="btn block ghost danger" data-act="ca-rmskill" data-v="${p}">Remove this path</button>` : ''}`, `${P.name} path`);
}
function openTest() {
  const f = (id, l, ph) => `<label class="tst"><span><b>${l}</b><small>${ph}</small></span><input class="in num" id="${id}" type="number" inputmode="numeric" min="0" placeholder="0"></label>`;
  sheet(`<p class="hint">Do each one once, as many good reps as you can (or hold as long as you can), resting 2 minutes between. Leave a box empty if you can't do it.</p>
  ${f('ct-push', 'Push-ups', 'max reps, chest to fist height')}${f('ct-pull', 'Pull-ups', 'max reps, chin over bar')}${f('ct-row', 'Inverted rows', 'only if you got 0 pull-ups')}${f('ct-dip', 'Dips', 'max reps on bars or chairs')}${f('ct-squat', 'Squats', 'max reps, thighs parallel')}${f('ct-plank', 'Plank', 'max seconds')}${f('ct-hang', 'Dead hang', 'max seconds')}
  <button class="btn primary block" data-act="ca-place">Place me on every path</button>`, 'Placement test');
}
function place() {
  const v = id => parseInt(($(id) || {}).value, 10) || 0, pu = v('ct-push'), pl = v('ct-pull'), rw = v('ct-row'), dp = v('ct-dip'), sq = v('ct-squat'), pk = v('ct-plank'), hg = v('ct-hang');
  const at = {
    push: pu === 0 ? 0 : pu < 10 ? 1 : pu < 20 ? 2 : pu < 30 ? 3 : 4,
    pull: pl === 0 ? (hg < 20 ? 0 : rw >= 8 ? 2 : 1) : pl < 5 ? 3 : pl < 10 ? 3 : pl < 15 ? 4 : 5,
    dip: dp === 0 ? 0 : dp < 5 ? 1 : dp < 12 ? 2 : 3,
    row: pl >= 5 ? 2 : rw >= 8 || pl > 0 ? 1 : 0,
    legs: sq < 20 ? 0 : sq < 40 ? 1 : 2,
    hinge: sq >= 40 ? 1 : 0,
    core: pk < 30 ? 0 : pk < 60 ? 1 : 2
  };
  X.S.settings.cali = { ...(CA() || {}), at, skills: (CA() && CA().skills) || [], placed: X.today() };
  X.saveSettings(); X.closeSheet(); X.toast('Placed on every path. Your first session is ready.'); X.draw();
}
export async function caliAct(a, v) {
  const S = X.S;
  switch (a) {
    case 'ca-test': return openTest();
    case 'ca-place': return place();
    case 'ca-start1': S.settings.cali = { at: {}, skills: [], placed: X.today() }; X.saveSettings(); return X.draw();
    case 'ca-go': { await loadDB(); if (active() && !confirm(`Finish or end “${active().name}” first? This replaces it.`)) return; return startCali(); }
    case 'ca-path': return openPath(v);
    case 'ca-set': { const [p, i] = v.split(':'); CA().at = { ...(CA().at || {}), [p]: +i }; X.saveSettings(); X.toast(`${PATHS[p].name}: step ${+i + 1}.`); openPath(p); return X.draw(); }
    case 'ca-addskill': CA().skills = [...new Set([...(CA().skills || []), v])]; X.saveSettings(); X.toast(`${PATHS[v].name} added. It goes at the start of each session.`); return X.draw();
    case 'ca-rmskill': CA().skills = (CA().skills || []).filter(k => k !== v); X.saveSettings(); X.closeSheet(); return X.draw();
    case 'ca-up': { const [p, i] = v.split(':'); CA().at = { ...(CA().at || {}), [p]: +i }; X.saveSettings(); X.buzz([30, 40, 80]); X.toast(`Step ${+i + 1}: ${stepName(PATHS[p].steps[+i])}. Next session uses it.`); return X.draw(); }
    case 'ca-stay': X.toast('Staying on this step. Aim for clean reps.'); return;
  }
}

/* =====================================================================
   Ranks page: every rank, what it takes at your bodyweight, friends
   ===================================================================== */
const TSTART = [0, 150, 300, 450, 600, 750, 900], TRANGE = ['0–149', '150–299', '300–449', '450–599', '600–749', '750–899', '900+'];
const TDESC = ['Just started. Log any main lift.', 'Beginner. Usually the first months of training.', 'Novice. Consistent training for a while.', 'Intermediate. Usually 1–2 years of steady training.', 'Advanced-intermediate. Usually 2–4 years of steady training.', 'Advanced. Years of focused training.', 'Elite. Competitive-level strength.'];
function ratioAt(score, lv) { const A = [0, ...ANCH], R = [0, ...lv]; if (score >= 950) return lv[4] * (1 + 0.15 * (score - 950) / 100); for (let k = 1; k < A.length; k++) if (score <= A[k]) return R[k - 1] + (R[k] - R[k - 1]) * (score - A[k - 1]) / (A[k] - A[k - 1]); return lv[4]; }
let RKC = null;
const rankNow = () => { if (!RKC || Date.now() - RKC.t > 1500) RKC = { t: Date.now(), r: rankOf() }; return RKC.r; };
export function rankChip() { const rk = X && X.S.settings && rankNow(); return rk ? `<button class="rkchip" data-act="tr-rank" style="--tc:${TIER_C[rk.ti]}" aria-label="Strength rank ${esc(rk.name)}">${miniShield(rk.ti)}<span>${esc(rk.name)}</span></button>` : ''; }
export function rankRow() { const rk = rankNow(); return `<button class="lrow" data-act="tr-rank"><span class="lic rk" style="background:${rk ? TIER_C[rk.ti] : 'var(--surface-2)'}">${miniShield(rk ? rk.ti : 0, 16)}</span><span class="lt"><b>Strength rank${rk ? ': ' + esc(rk.name) : ''}</b><small>${rk ? (rk.next ? `${rk.next} points to the next step · ${rk.lifts} lifts ranked` : 'Top rank') : 'Log a main lift to get ranked'}</small></span><span class="le">›</span></button>`; }
const miniShield = (ti, s = 15) => `<svg width="${s}" height="${s * 1.12}" viewBox="0 0 96 108" aria-hidden="true"><path d="M48 4l40 16v34c0 26-18 42-40 50C26 96 8 80 8 54V20z" fill="${ti == null ? '#C5CDDB' : TIER_C[ti]}" stroke="#fff" stroke-width="6"/></svg>`;
function needsFor(ti) {
  const bwKg = X.curWeight() || X.S.settings.startWeight || 80, fem = X.S.settings.sex === 'f', rk = rankNow(), mine = {};
  (rk ? rk.list : []).forEach(l => mine[l.k] = l);
  const sc = TSTART[ti] || 1;
  return ['bench', 'squat', 'dead', 'ohp', 'row', 'pulldown', 'legpress', 'dbbench', 'dbsp', 'pullup', 'dips', 'pushup'].map(k => { const [name, , m, f, reps] = STD[k], r = ratioAt(sc, fem ? f : m), need = reps ? Math.max(1, Math.round(r)) : Math.round(r * bwKg / 2.5) * 2.5, me = mine[k], you = me ? (reps ? me.reps : me.e1) : null; return { name, need, reps, you, ok: you != null && you >= need }; });
}
function openRank(tab, tier) {
  const S = X.S; S.rkTab = tab || S.rkTab || 'all';
  const rk = rankNow(), t = S.rkTab;
  if (tier != null) {
    const bw = X.curWeight() || S.settings.startWeight || 80;
    return sheet(`<div class="tierhd">${badgeSVG({ ti: tier, name: TIERS[tier] }, 58)}<div><p class="hint">Score ${TRANGE[tier]} · ${esc(TDESC[tier])}</p></div></div>
    <p class="hint" style="margin:12px 0 4px;font-weight:700;color:var(--ink)">What ${esc(TIERS[tier])} needs at ${C.round(bw, 1)} kg bodyweight</p>
    <div class="needs">${needsFor(tier).map(n => `<div class="need"><span>${esc(n.name)}</span><span class="sub">${n.you != null ? `you ${n.you}` : '—'}</span><b class="${n.ok ? 'up' : n.you != null ? 'dn' : ''}">${n.ok ? '✓ ' : ''}${n.need}${n.reps ? ' reps' : ' kg'}</b></div>`).join('')}</div>
    <p class="hint" style="margin-top:10px">Weights are estimated 1-rep maxes. Your overall rank is the average of the lifts you have logged, so adding lifts you are good at counts too.</p>
    <button class="btn block" data-act="rk-tab" data-v="all">‹ All ranks</button>`, TIERS[tier]);
  }
  const head = rk ? `<div class="rkhead">${badgeSVG(rk, 74)}<h3>${esc(rk.name)}</h3><p class="hint">Score ${rk.score} of 1,000 · average of ${rk.lifts} lift${rk.lifts > 1 ? 's' : ''}</p><div class="rkbar"><i style="width:${Math.min(100, (rk.score - TSTART[rk.ti]) / 150 * 100)}%;background:${TIER_C[rk.ti]}"></i></div><p class="hint">${rk.next ? `${rk.next} points to the next step${rk.ti < 6 ? ` · ${TSTART[rk.ti + 1] - rk.score} to ${TIERS[rk.ti + 1]}` : ''}` : 'Top rank'}</p></div>` : `<div class="rkhead"><p class="hint">Log a main lift (bench, squat, deadlift, rows, presses, pull-ups, dips or push-ups) in a workout to get your rank.</p></div>`;
  const tabs = `<div class="seg wide">${[['all', 'All ranks'], ['mine', 'My lifts'], ['friends', 'Friends']].map(([k, l]) => `<button data-act="rk-tab" data-v="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (t === 'all') {
    const fr = (X.friends ? X.friends() : []).filter(m => !m.me && m.rk), bw = X.curWeight() || S.settings.startWeight || 80, fem = S.settings.sex === 'f';
    body = `<div class="card list2 flat">${[6, 5, 4, 3, 2, 1, 0].map(i => { const ex3 = i ? ['bench', 'squat', 'dead'].map(k => `${STD[k][0].split(' ')[0]} ${Math.round(ratioAt(TSTART[i], fem ? STD[k][3] : STD[k][2]) * bw / 2.5) * 2.5}`).join(' · ') + ' kg' : 'Any logged main lift'; const here = rk && rk.ti === i, fs = fr.filter(m => m.rk.ti === i); return `<button class="lad${here ? ' me' : ''}" data-act="rk-tier" data-v="${i}">${badgeSVG({ ti: i, name: TIERS[i] }, 34)}<span class="lt"><b>${TIERS[i]} <em>${TRANGE[i]}</em></b><small>${esc(ex3)}</small></span><span class="lade">${here ? `<span class="here">You · ${esc(rk.name.split(' ')[1] || '')}</span>` : ''}${fs.map(m => `<span class="av">${esc((m.name || '?')[0].toUpperCase())}</span>`).join('')}${!here && !fs.length ? '›' : ''}</span></button>`; }).join('')}</div><p class="hint">Example weights are estimated 1-rep maxes at your bodyweight. Tap a rank for every lift.</p>`;
  } else if (t === 'mine') {
    body = rk ? `<div class="card list2 flat">${rk.list.map(l => `<div class="liftr"><b>${esc(l.name)}</b><span class="tag" style="background:${TIER_C[l.ti]}">${esc(tierOf(l.sc).name)}</span><span class="tb"><i style="width:${Math.min(100, l.sc / 10.5)}%;background:${TIER_C[l.ti]}"></i></span><small>${l.e1 ? `${l.e1} kg 1-rep max est. · ${l.ratio} × bodyweight` : `${l.reps} reps`} · ${esc(l.level)}</small></div>`).join('')}</div><p class="hint">Warm-ups and sets over 12 reps don't count. Bodyweight comes from your latest weigh-in. Levels follow common strength standards and are a guide, not a test.</p>` : '';
  } else {
    const fr = (X.friends ? X.friends() : []).filter(m => m.rk).sort((a, b) => b.rk.score - a.rk.score);
    body = !X.S.settings.group ? `<p class="hint">Join or create a group in Progress → Friends to compare ranks.</p>` : fr.length ? `<div class="card list2 flat">${fr.map(m => `<div class="lad static${m.me ? ' me' : ''}">${badgeSVG({ ti: m.rk.ti, name: m.rk.name }, 34)}<span class="lt"><b>${esc(m.name)}${m.me ? ' (you)' : ''}</b><small>${m.rk.best ? 'Best: ' + esc(m.rk.best) : ''}</small></span><b class="num">${esc(m.rk.name)} · ${m.rk.score}</b></div>`).join('')}</div>` : `<p class="hint">No one in your group has a rank yet.</p>`;
  }
  sheet(head + tabs + body, 'Strength rank', 'rank');
}
export function rankAct(a, v) { if (a === 'rk-tab') return openRank(v); if (a === 'rk-tier') return openRank(null, +v); }
