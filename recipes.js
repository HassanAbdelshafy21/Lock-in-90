// Recipes in Food (v45). Spec: docs/recipes.md; approved design canvas linked there.
// Four sources in one list: the Gorilla Fitness book (private, only inside the APK: book/recipes.json), our everyday
// recipes and trending ones (recipes-data.js), and the user's own (users/{uid}/recipes). Cooking a recipe for a planned
// meal logs that meal as status 'swap' ("something different"), which evalDay already counts as clean.
import * as C from './core.js';
import { foodById, FOODS } from './data.js';
import { MINE, TREND } from './recipes-data.js';

let X = null; // app context, set by initRecipes
export function initRecipes(ctx) { X = ctx; }
const $ = id => document.getElementById(id);
const esc = s => X.esc(s);
const kc = v => Math.round(v || 0);
const r1 = v => C.round(v, 1);
const BOOK_TITLE = 'Gorilla Fitness Recipe Book 2025';

/* ---------- data ---------- */
const itemObj = a => Array.isArray(a) ? { f: a[0] || null, g: a[1] || 0, ...(a[2] ? { q: a[2] } : {}), ...(a[3] ? { n: a[3] } : {}) } : a;
const norm = (r, src) => ({ ...r, src, ar: r.ar || r.nameAr || '', items: (r.items || []).map(itemObj) });
const BUILT = [...MINE.map(r => norm(r, 'mine')), ...TREND.map(r => norm(r, 'trend'))];
let BOOK = null; // null = not asked yet, 'loading', 'none' (website), or the list
export function ensureBook() {
  if (BOOK !== null) return;
  BOOK = 'loading';
  fetch('book/recipes.json').then(r => r.ok ? r.json() : null).then(j => {
    BOOK = j && Array.isArray(j.recipes) ? j.recipes.map(r => norm(r, 'book')) : 'none';
  }).catch(() => { BOOK = 'none'; }).then(() => { if (X.S.view === 'recipes' || (X.S.rcSheet)) X.draw(); });
}
const bookList = () => Array.isArray(BOOK) ? BOOK : [];
const userList = () => Object.values(X.S.recipes || {}).filter(r => r && !r.deleted).map(r => norm(r, 'user'));
export const all = () => [...bookList(), ...BUILT, ...userList()];
const byId = id => all().find(r => r.id === id);

/* ---------- macros: book = as printed (plus the change of any swap); everything else = from the food database ---------- */
const food = it => it.f ? foodById(it.f) || (X.S.foods || {})[it.f] : null;
const perOf = it => { const f = food(it); return f ? f.per : it.per || {}; };
function itemsMac(items) {
  const t = { k: 0, p: 0, c: 0, f: 0 };
  items.forEach(it => { const p = perOf(it), m = (it.g || 0) / 100; t.k += (p.k || 0) * m; t.p += (p.p || 0) * m; t.c += (p.c || 0) * m; t.f += (p.f || 0) * m; });
  return t;
}
function macOf(r, items) {
  if (r.src !== 'book') return itemsMac(items || r.items);
  const base = { k: r.kcal, p: r.p, c: r.c, f: r.f };
  if (!items || items === r.items) return base;
  const a = itemsMac(r.items), b = itemsMac(items);
  return { k: Math.max(0, base.k + b.k - a.k), p: Math.max(0, base.p + b.p - a.p), c: Math.max(0, base.c + b.c - a.c), f: Math.max(0, base.f + b.f - a.f) };
}
const MAC = new Map(); // cache of the plain recipe's macros
const mac = r => { let m = MAC.get(r); if (!m) { m = macOf(r); MAC.set(r, m); } return m; };

/* ---------- families: which foods count as "the same main food" when matching recipes to a planned meal ---------- */
const FAM = {};
[['egg', 'egg egg_fried egg_white'], ['chicken', 'chicken_breast chicken_thigh grilled_chicken shish_tawook'], ['yogurt', 'yogurt_light yogurt_full greek_yogurt'],
 ['beef', 'beef_lean beef_mince kofta kebab lamb_mince'], ['tuna', 'tuna_water tuna_oil'], ['fish', 'tilapia salmon shrimp'], ['rice', 'rice_white rice_brown basmati'],
 ['oats', 'oats'], ['cottage', 'cottage areesh'], ['potato', 'potato sweet_potato'], ['foul', 'foul foul_oil'], ['pasta', 'pasta protein_pasta'], ['whey', 'whey'],
 ['fruit', 'fruit_avg apple banana orange guava mango strawberry grapes watermelon pomegranate kiwi pear berries pineapple']
].forEach(([fam, ids]) => ids.split(' ').forEach(id => FAM[id] = fam));
const famOf = id => FAM[id] || id;
const OILS = ['olive_oil', 'oil', 'ghee', 'butter', 'coconut_oil'];
const OIL_CAP = 3; // "1 tsp", as the plan counts it
/* the planned meal's main food: the item giving the most protein (or, for fruit-type meals, the most calories) */
function mainOf(items) {
  if (!items || !items.length) return null;
  const sc = it => { const p = it.per || {}; return [(p.p || 0) * it.g / 100, (p.k || 0) * it.g / 100]; };
  let best = items[0]; const maxP = Math.max(...items.map(x => sc(x)[0]));
  best = maxP >= 5 ? items.reduce((a, b) => sc(b)[0] > sc(a)[0] ? b : a) : items.reduce((a, b) => sc(b)[1] > sc(a)[1] ? b : a);
  const fam = famOf(best.fid), same = items.filter(x => famOf(x.fid) === fam);
  return { fam, f: best.fid, name: best.name, g: same.reduce((a, x) => a + (x.g || 0), 0) };
}
function planMeals() {
  const st = X.S.settings, date = X.editDate(), d = X.S.days[date] || {};
  return C.plannedMeals(st, d, date).filter(m => (m.items || []).length).map(m => { const t = C.sumItems(m.items); return { id: m.id, name: m.name, items: m.items, k: t.k, p: t.p, c: t.c, main: mainOf(m.items) }; });
}
/* a recipe's own main food, worked out the same way (a side sauce of yogurt doesn't make kofta a yogurt meal) */
const MAINS = new WeakMap();
function recipeMain(r) {
  if (MAINS.has(r)) return MAINS.get(r);
  const m = r.main ? { fam: famOf(r.main) } : mainOf(r.items.filter(it => it.f && it.g > 0).map(it => ({ fid: it.f, name: short(it), g: it.g, per: perOf(it) })));
  MAINS.set(r, m); return m;
}
const shares = (r, m) => { const rm = m && m.main && recipeMain(r); return !!(rm && rm.fam === m.main.fam); };
const fitsK = (mc, m) => Math.abs(mc.k - m.k) <= m.k * 0.15 && mc.p >= m.p * 0.85;
/* how well a recipe suits a planned meal: shares its main food (2) and/or fits its calories and protein (1) */
const score = (r, mc, m) => (shares(r, m) ? 2 : 0) + (fitsK(mc, m) ? 1 : 0);
function bestMeal(r, mc, ms) {
  let best = null, bs = -1, bd = 1e9;
  ms.forEach(m => { const s = score(r, mc, m), dd = Math.abs(mc.k - m.k); if (s > bs || (s === bs && dd < bd)) { best = m; bs = s; bd = dd; } });
  return best ? { m: best, s: bs } : null;
}

/* ---------- variants: Make it low carb, Use my Meal N ---------- */
const LOWC = {
  baladi: 0, pita: 0, toast: 0, toast_brown: 0, crackers: 0, rice_cake: 0, granola: 0, breadcrumbs: 0,
  rice_white: ['cauliflower', 'Cauliflower rice'], rice_brown: ['cauliflower', 'Cauliflower rice'], basmati: ['cauliflower', 'Cauliflower rice'],
  bulgur: ['cauliflower', 'Cauliflower rice'], freekeh: ['cauliflower', 'Cauliflower rice'], quinoa: ['cauliflower', 'Cauliflower rice'],
  pasta: ['zucchini', 'Zucchini noodles'], protein_pasta: ['zucchini', 'Zucchini noodles'], potato: ['cauliflower', 'Cauliflower'], sweet_potato: ['cauliflower', 'Cauliflower'],
  wrap: ['lettuce', 'Lettuce leaves', 40], honey: ['sweetener', 'Stevia', 0.1], sugar: ['sweetener', 'Stevia', 0.1]
};
const short = it => { const f = food(it); return (it.n || (f ? f.name : '')).split(',')[0]; };
function lowCarb(items) {
  const out = [], ch = [];
  items.forEach(it => {
    if (!it.f || !(it.f in LOWC)) return out.push(it);
    const rule = LOWC[it.f];
    const was = (food(it) ? food(it).name.split(',')[0].replace(' (est.)', '') : short(it));
    if (rule === 0) { ch.push(['no', was]); return; }
    const [to, n, g] = rule; ch.push(['sw', n, was]); out.push({ f: to, g: g != null ? g : it.g, n });
  });
  return { items: out, ch };
}
function useMeal(items, m) {
  const fam = m.main.fam, out = []; let placed = false, oil = false, oilCut = false;
  const fruit = fam === 'fruit', famG = items.filter(it => it.f && famOf(it.f) === fam).reduce((a, x) => a + x.g, 0) || 1;
  items.forEach(it => {
    if (it.f && famOf(it.f) === fam) {
      if (fruit) return out.push({ ...it, g: C.round(it.g * m.main.g / famG, 1), q: '' }); // keep the recipe's fruits, at your grams
      if (placed) return; placed = true; return out.push({ f: m.main.f, g: m.main.g });
    }
    if (it.f && OILS.includes(it.f)) { if (oil) { oilCut = true; return; } oil = true; if (it.g > OIL_CAP) { oilCut = true; return out.push({ f: it.f, g: OIL_CAP, q: '1 tsp' }); } }
    out.push(it);
  });
  return { items: out, oilCut };
}
/* everything the recipe screen shows for the current switches */
function variant(r, o, m) {
  let items = r.items, lcAuto = false, notes = {};
  if (o.mt && m && shares(r, m)) { const u = useMeal(items, m); items = u.items; notes.oil = u.oilCut; if (m.c < 15) lcAuto = true; }
  const lcOn = o.lc || lcAuto;
  if (lcOn) { const l = lowCarb(items); items = l.items; notes.lc = l.ch; }
  return { items, lcOn, lcAuto, mc: macOf(r, items), notes };
}
const lcOffer = r => { const l = lowCarb(r.items); if (!l.ch.length) return null; const d = itemsMac(r.items).c - itemsMac(l.items).c; return d >= 3 ? { ch: l.ch, d } : null; };
const chText = ch => ch.slice(0, 2).map(c => c[0] === 'no' ? `no ${c[1].toLowerCase()}` : `${c[1].toLowerCase()} for ${c[2].toLowerCase()}`).join(', ');

/* ---------- tags (computed, never stored) ---------- */
const MEAT = /chicken|beef|lamb|meat|tuna|fish|shrimp|salmon|turkey|seafood|kofta|kebab|liver|broth/i;
const isVeg = r => !r.items.some(it => (it.f && /chicken|beef|lamb|kofta|kebab|liver|tuna|salmon|tilapia|shrimp|turkey|grilled_chicken|shish|molokhia/.test(it.f)) || MEAT.test(it.n || ''));
function tags(r, mc) {
  const t = {}, k = mc.k || 1;
  t.keto = mc.c <= 10; t.low = mc.c <= 20; t.hc = mc.c >= 40; t.hp = mc.p >= 25; t.u300 = mc.k < 300;
  t.bal = mc.p * 4 / k >= 0.2 && mc.c * 4 / k >= 0.3 && mc.c * 4 / k <= 0.55 && mc.f * 9 / k <= 0.4;
  t.veg = isVeg(r); t.quick = (r.min || 99) <= 15; t.prep = (r.diet || []).includes('meal-prep');
  return t;
}
const CHIPS = [['fit', 'Fits my plan'], ['keto', 'Keto'], ['low', 'Low carb'], ['hp', 'High protein'], ['u300', 'Under 300 kcal']];
const MORE = [['bal', 'Balanced'], ['hc', 'Higher carb'], ['veg', 'Vegetarian'], ['prep', 'Meal prep'], ['quick', 'Quick']];
const SRCS = [['all', 'All'], ['new', 'My meals, new ways'], ['book', 'Gorilla book'], ['trend', 'Trending'], ['user', 'Mine']];
const MEAL_W = { breakfast: 'breakfast', lunch: 'lunch & dinner', snack: 'snack', dessert: 'dessert', drink: 'drink' };
const TILE = { breakfast: 'var(--surface-2)', lunch: 'var(--surface-2)', snack: 'var(--surface-2)', dessert: 'var(--surface-2)', drink: 'var(--water-soft)' }; // v47.1: neutral placeholders (no off-palette colours)
const PLATE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/></svg>';
const photo = r => { const p = (X.S.recipePhotos || {})[r.id]; return p && p.img && !p.deleted ? p.img : r.img || null; };
function thumb(r, cls) {
  const src = photo(r);
  return src ? `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy">` : `<span class="${cls} rc-tile" style="background:${TILE[r.meal] || 'var(--surface-2)'}" aria-hidden="true">${PLATE}</span>`;
}
const nameEl = (r, tag = 'b', cls = '') => `<${tag}${cls ? ` class="${cls}"` : ''}${r.ar ? ` data-ar="${esc(r.ar)}"` : ''}>${esc(r.name)}</${tag}>`;
const cookedN = id => { let n = 0; Object.values(X.S.days || {}).forEach(d => { Object.values((d && d.meals) || {}).forEach(md => (md && md.items || []).forEach(it => { if (it.rec === id) n++; })); ((d && d.extras) || []).forEach(it => { if (it.rec === id) n++; }); }); return n; };
const favs = () => X.S.settings.recipeFav || [];

/* ---------- the list (Food › Recipes) ---------- */
const st0 = () => X.S.rc || (X.S.rc = { src: 'all', q: '', chips: [], more: false, id: null, lc: false, mt: false, meal: null });
function filtered() {
  const R = st0(), ms = planMeals(), q = R.q.trim().toLowerCase().split(/\s+/).filter(Boolean), fv = favs();
  let list = all().filter(r => R.src === 'all' || R.src === 'new' || r.src === R.src).map(r => {
    const mc = mac(r), b = bestMeal(r, mc, ms); return { r, mc, t: tags(r, mc), b, fit: !!(b && fitsK(mc, b.m) && b.m), fitM: ms.find(m => fitsK(mc, m)) };
  });
  if (R.src === 'new') list = list.filter(x => x.b && x.b.s > 0).sort((a, b) => b.b.s - a.b.s || Math.abs(a.mc.k - a.b.m.k) - Math.abs(b.mc.k - b.b.m.k));
  if (q.length) list = list.filter(x => { const h = `${x.r.name} ${x.r.ar} ${x.r.meal} ${MEAL_W[x.r.meal] || ''} ${x.r.items.map(it => short(it) + ' ' + (food(it) ? food(it).ar || '' : '')).join(' ')}`.toLowerCase(); return q.every(w => h.includes(w)); });
  R.chips.forEach(c => { list = list.filter(x => c === 'fit' ? !!x.fitM : x.t[c]); });
  if (R.src !== 'new') list.sort((a, b) => (fv.includes(b.r.id) ? 1 : 0) - (fv.includes(a.r.id) ? 1 : 0));
  return list;
}
const tagChips = x => {
  const out = [];
  if (x.fitM) out.push(['fit', `Fits ${x.fitM.name}`]);
  if (x.t.keto) out.push(['carb', 'Keto']); else if (x.t.low) out.push(['carb', 'Low carb']); else if (x.t.hc) out.push(['n', 'Higher carb']);
  if (x.t.hp) out.push(['prot', 'High protein']);
  if (out.length < 3 && x.t.prep) out.push(['n', 'Meal prep']);
  if (out.length < 3 && x.t.veg) out.push(['n', 'Vegetarian']);
  return out.slice(0, 3).map(([k, t]) => `<span class="rc-tag ${k}">${esc(t)}</span>`).join('');
};
function resultsHTML() {
  const R = st0();
  if (R.src === 'book' && BOOK === 'none') return `<div class="card rc-empty"><b>Your book is in the Android app</b><p class="hint">The Gorilla Fitness book is yours, so it isn’t on the website. Open Recipes in the Locked In app on your phone to see all of it.</p></div>`;
  if (R.src === 'book' && BOOK === 'loading') return '<p class="hint">Loading your book…</p>';
  const list = filtered(), fv = favs();
  const cnt = `<span class="rc-count"><span class="num">${list.length}</span> <span>${list.length === 1 ? 'recipe' : 'recipes'}</span>${R.src === 'book' ? ' <span>· from your book, in the app only</span>' : ''}</span>`;
  if (R.src === 'user' && !list.length && !R.q) return cnt + `<div class="card rc-empty"><b>No recipes of your own yet</b><p class="hint">Tap + Mine to save one: its foods and grams, and how you make it.</p></div>`;
  if (!list.length) return cnt + '<p class="hint">Nothing matches. Try fewer filters.</p>';
  return cnt + list.slice(0, 120).map(x => `<button class="rc-card" data-act="rc-open" data-v="${esc(x.r.id)}">${thumb(x.r, 'rc-ph')}<span class="rc-tx">${nameEl(x.r)}<span class="rc-m">${kc(x.mc.k)} kcal · P ${kc(x.mc.p)} · C ${kc(x.mc.c)} · F ${kc(x.mc.f)}</span><span class="rc-tags">${fv.includes(x.r.id) ? '<span class="rc-tag fav" aria-label="Favourite">♥</span>' : ''}${tagChips(x)}</span></span></button>`).join('')
    + (list.length > 120 ? '<p class="hint">Showing the first 120. Search or filter to find the rest.</p>' : '');
}
function listHTML() {
  const R = st0();
  const chip = ([id, name]) => `<button class="rc-chip" data-act="rc-chip" data-v="${id}" aria-pressed="${R.chips.includes(id)}">${esc(name)}</button>`;
  return `<header class="ph sub2 rc-head"><button class="back" data-act="rc-back" aria-label="Back to Food">‹</button><h1>Recipes</h1><button class="btn small" data-act="rc-mine">+ Mine</button></header>
  <label class="rc-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="rc-q" type="search" placeholder="Search: chicken, eggs, kofta…" aria-label="Search recipes" value="${esc(R.q)}" autocomplete="off"></label>
  <div class="rc-srcs" role="tablist" aria-label="Where from">${SRCS.map(([id, n]) => `<button role="tab" data-act="rc-src" data-v="${id}" aria-selected="${R.src === id}">${esc(n)}</button>`).join('')}</div>
  <div class="rc-chips" aria-label="Diet filters">${CHIPS.map(chip).join('')}${R.more ? MORE.map(chip).join('') : ''}<button class="rc-chip more" data-act="rc-more" aria-expanded="${!!R.more}">${R.more ? 'Fewer' : 'More filters'}</button></div>
  <div id="rc-results" class="rc-list">${resultsHTML()}</div>`;
}

/* ---------- one recipe ---------- */
const SUB = { breakfast: 'breakfast', lunch: 'lunch', snack: 'snack', dessert: 'dessert', drink: 'drink' };
function ctxMeal(r, mc) {
  const R = st0(), ms = planMeals();
  if (R.meal) { const m = ms.find(x => x.id === R.meal); if (m) return m; }
  const b = bestMeal(r, mc, ms); return b ? b.m : null;
}
const unitOf = it => (it.f && C.isDrink({ fid: it.f })) || /water|milk|broth|coffee|tea|juice/i.test(it.n || '') ? 'ml' : 'g';
/* amounts in both kitchen measures and grams: "2¼ tsp · 10 g", "3 eggs · 150 g" */
const FR = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
const fmtN = x => { const w = Math.floor(x + 1e-9), f = C.round(x - w, 2); return `${w || !FR[f] ? (w || '') : ''}${FR[f] || ''}` || '0'; };
const NOPL = ['tsp', 'tbsp', 'medium', 'large', 'small'];
const unitTxt = (n, c) => c > 1 && /^[a-z]+$/.test(n) && !NOPL.includes(n) && !n.endsWith('s') ? n + 's' : n;
function house(it) {
  if (it.q) return /\d\s*(g|ml)\b/.test(it.q) ? null : it.q; // the book's or our own wording
  const f = food(it); if (!f || !(it.g > 0)) return null;
  const us = (f.units || []).filter(([n, g]) => g > 0 && !/\d/.test(n)).sort((a, b) => b[1] - a[1]);
  let pick = null;
  for (const [n, g] of us) { const c = it.g / g, q = Math.round(c * 4) / 4; if (q < 0.25 || q > 12 || Math.abs(q - c) / c > (it.g < 5 ? 0.35 : 0.12)) continue; if (q >= 1) { pick = [n, q]; break; } if (!pick) pick = [n, q]; }
  return pick ? `${fmtN(pick[1])} ${unitTxt(pick[0], pick[1])}` : null;
}
function ingHTML(items) {
  return `<ul class="rc-ing">${items.map(it => {
    const f = food(it), h = house(it), gq = it.q && /\d\s*(g|ml)\b/.test(it.q) ? it.q : it.g >= 1 || (it.g > 0 && !h) ? `${r1(it.g)} ${unitOf(it)}` : '';
    const amt = [h, gq].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(' · ');
    return `<li>${amt ? `<span class="rc-q">${amt}</span>` : ''}<span${f && f.ar ? ` data-ar="${esc(f.ar)}"` : ''}>${esc(it.n || (f ? f.name : ''))}</span></li>`;
  }).join('')}</ul>`;
}
function fitHTML(m, mc) {
  if (!m) return '';
  const d = Math.round(mc.k - m.k), dp = Math.round(m.p - mc.p), ok = fitsK(mc, m);
  const what = m.items.map(x => x.name.split(',')[0]).join(' + ');
  if (ok) return `<div class="rc-fit ok"><b><span>Fits your</span> <span>${esc(m.name)}</span></b> <span>(${esc(what)},</span> <span class="num">${kc(m.k)}</span> <span>kcal):</span> <span class="num">${d >= 0 ? '+' : '−'}${Math.abs(d)} kcal</span>. <span>Logs as “something different”, still on plan.</span></div>`;
  const parts = [];
  if (Math.abs(d) > m.k * 0.15) parts.push(`<span class="num">${Math.abs(d)}</span> <span>${d > 0 ? 'kcal more than your' : 'kcal less than your'}</span> <span>${esc(m.name)}</span>`);
  if (mc.p < m.p * 0.85) parts.push(`<span class="num">${dp}</span> <span>g less protein</span>`);
  return `<div class="rc-fit warn"><b>${parts.join(' · ')}.</b> <span>Try Make it low carb or Use my meal below. You can still cook it as is.</span></div>`;
}
const sw = (act, on, title, sub) => `<button class="rc-sw" role="switch" aria-checked="${on}" data-act="${act}"><span><b>${esc(title)}</b><small>${esc(sub)}</small></span><i aria-hidden="true"></i></button>`;
function detailHTML(r) {
  const R = st0(), base = mac(r), m = ctxMeal(r, base), v = variant(r, R, m), mc = v.mc, fv = favs().includes(r.id), own = (X.S.recipePhotos || {})[r.id], n = cookedN(r.id);
  const src = `<span>${r.src === 'book' ? BOOK_TITLE : r.src === 'trend' ? 'Trending' : r.src === 'user' ? 'Your recipe' : 'Locked In recipe'}</span>${r.src === 'book' && r.page ? ` · <span>p. ${r.page}</span>` : ''}`;
  const lco = lcOffer(r), canMt = m && shares(r, m);
  const mtSub = canMt ? `Your ${m.main.fam === 'egg' ? Math.round(m.main.g / 50) + ' eggs' : r1(m.main.g) + ' g ' + m.main.name.split(',')[0].toLowerCase()}${v.notes.oil || r.items.some(it => OILS.includes(it.f) && it.g > OIL_CAP) ? ', 1 tsp oil' : ''}${m.c < 15 && lco ? ', low carb' : ''}` : '';
  const cap = own && own.img && !own.deleted ? 'Your photo' : r.src === 'book' && r.img ? 'Photo from your book' : '';
  const sv = r.serving || {}, servT = sv.t ? `${sv.t}${sv.g && !/\d+ ?(g|ml)\b/.test(sv.t) ? ` · ${sv.g} ${r.meal === 'drink' ? 'ml' : 'g'}` : ''}${sv.cooked === false && !/before/.test(sv.t) ? ' · before cooking' : sv.cooked === true && !/cooked/.test(sv.t) ? ' · cooked' : ''}` : '';
  return `<div class="rc-detail"><div class="rc-hero">${photo(r) ? `<img src="${esc(photo(r))}" alt="">` : `<span class="rc-tile big" style="background:${TILE[r.meal] || 'var(--surface-2)'}" aria-hidden="true">${PLATE}</span>`}
  <button class="rc-hb l" data-act="rc-back" aria-label="Back to recipes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
  <button class="rc-hb r${fv ? ' on' : ''}" data-act="rc-fav" aria-pressed="${fv}" aria-label="${fv ? 'Remove from favourites' : 'Save to favourites'}"><svg viewBox="0 0 24 24" fill="${fv ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>
  ${cap ? `<span class="rc-cap">${cap}</span>` : ''}</div>
  <div class="rc-body"><div class="rc-title">${nameEl(r, 'h1')}<span class="hint">${src} · <span>${SUB[r.meal] || ''}</span>${r.min ? ` · <span class="num">${r.min} min</span>` : ''}</span>${servT ? `<span class="hint">${esc(servT)}</span>` : ''}</div>
  <div class="rc-mac"><div><b class="num">${kc(mc.k)}</b><span>kcal</span></div><div><b class="num p">${kc(mc.p)} g</b><span>protein</span></div><div><b class="num c">${kc(mc.c)} g</b><span>carbs</span></div><div><b class="num">${kc(mc.f)} g</b><span>fat</span></div></div>
  ${fitHTML(m, mc)}
  ${lco || canMt ? `<div class="rc-sws">${lco ? sw('rc-lc', v.lcOn, 'Make it low carb', v.lcAuto ? 'On with your meal’s foods' : `${chText(lco.ch)}: −${kc(lco.d)} g carbs`) : ''}${canMt ? sw('rc-mt', !!R.mt, `Use my ${m.name}`, mtSub) : ''}</div>` : ''}
  <h2 class="rc-h">Ingredients</h2>${ingHTML(v.items)}
  <h2 class="rc-h">Steps</h2><ol class="rc-steps">${(r.steps || []).map(s => `<li>${esc(s)}</li>`).join('') || '<li>No steps written.</li>'}</ol>
  ${r.why ? `<p class="rc-why"><b>Why it’s popular:</b> ${esc(r.why)}${r.source ? ` <a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.title)}</a>` : ''}</p>` : ''}
  ${r.note ? `<p class="hint rc-note">${esc(r.note)}</p>` : ''}
  ${r.src === 'book' ? `<p class="hint">Recipe and numbers: ${BOOK_TITLE}.</p>` : r.src !== 'user' ? '<p class="hint">Calories worked out from the app’s food list.</p>' : ''}
  ${n ? `<p class="hint"><span>Cooked</span> <span class="num">${n}</span> <span>${n === 1 ? 'time' : 'times'}</span></p>` : ''}
  <div class="row rc-more">${m ? '<button class="link" data-act="rc-other">Log it for another meal</button>' : ''}${own && own.img && !own.deleted ? '<button class="link" data-act="rc-photorm">Remove my photo</button>' : ''}${r.src === 'user' ? '<button class="link danger" data-act="rc-del">Delete this recipe</button>' : ''}</div></div>
  <div class="rc-bar"><button class="btn primary grow" data-act="rc-cook" data-v="${m ? esc(m.id) : ''}">${m ? `Cook it for ${esc(m.name)}` : 'Add it as a snack'}</button><button class="btn rc-cam" data-act="rc-photo" aria-label="Add your own photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button><input type="file" id="rc-file" accept="image/*" hidden></div></div>`;
}
export function viewHTML() {
  ensureBook();
  const R = st0();
  if (R.id) { const r = byId(R.id); if (r) return detailHTML(r); if (BOOK === 'loading') return '<p class="hint">Loading…</p>'; R.id = null; }
  return listHTML();
}

/* ---------- the meal's sheet: "Cook it a new way" + "Hungry between meals?" ---------- */
export function mealIdeasHTML(id) {
  ensureBook();
  const m = planMeals().find(x => x.id === id); if (!m) return '';
  const pick = all().filter(r => r.meal !== 'drink').map(r => { const mc = mac(r); return { r, mc, s: score(r, mc, m), d: mc.k - m.k }; }).filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || Math.abs(a.d) - Math.abs(b.d)).slice(0, 3);
  if (!pick.length) return '';
  return `<div class="rc-new"><div class="spread"><b>Cook it a new way</b><button class="link" data-act="rc-go">All recipes</button></div>
  <div class="rc-ideas">${pick.map(x => { const ok = fitsK(x.mc, m), d = Math.round(x.d); return `<button class="rc-idea" data-act="rc-open" data-v="${esc(x.r.id)}|${esc(m.id)}">${thumb(x.r, 'rc-iph')}<span class="rc-itx">${nameEl(x.r)}<small class="${ok ? 'ok' : 'warn'}">${ok ? `Fits · ${d >= 0 ? '+' : '−'}${Math.abs(d)} kcal` : `${d >= 0 ? '+' : '−'}${Math.abs(d)} kcal`}</small></span></button>`; }).join('')}</div>
  <small class="hint">New ways to cook this meal. Cooking one logs it as “something different”, so you stay on plan.</small></div>`;
}
export const DEF_FREE = [['cucumber', 200, 'Cucumbers'], ['lettuce', 100, 'Rocca + lettuce bowl'], ['torshi', 30, 'Pickles'], ['broth', 240, 'Clear broth, 1 cup'], ['tea', 240, 'Tea or black coffee'], ['sparkling', 330, 'Sparkling water']];
const freeList = () => (X.S.settings.freeExtras || DEF_FREE.map(([f, g, n]) => ({ f, g, n }))).filter(x => foodById(x.f));
const freeK = x => itemsMac([x]).k;
const freeKTxt = x => { const k = Math.round(freeK(x)); return k < 3 ? '0' :'~' + (k >= 10 ? Math.round(k / 5) * 5 : k); };
export function hungryHTML() {
  const L = freeList(); if (!L.length) return '';
  return `<div class="rc-hungry"><b>Hungry between meals?</b><p>Big, watery foods fill you for almost nothing. In a study, adding a big low-calorie salad (300 g) to a meal cut the meal’s calories by about 11% (Roe, Meengs and Rolls, Appetite 2012).</p>
  <div class="rc-free">${L.map((x, i) => `<button data-act="rc-free" data-v="${i}"><span${foodById(x.f).ar ? '' : ''}>${esc(x.n || foodById(x.f).name)}</span><small>${freeKTxt(x)}${freeKTxt(x) === '0' ? '' : ' kcal'}</small></button>`).join('')}</div>
  <small class="hint">Tap to log it as a free extra (it doesn’t reset you). Check this list with your coach once.</small></div>`;
}
/* You › Meal plan: edit the free extras list */
export function freeSetupHTML() {
  const L = freeList(), opts = FOODS.filter(f => f.per.k <= 40 && !(f.per.c > 8) && !/cola\b|juice|karkade|qasab|sobia|tamr/.test(f.id)).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
  return `<div class="planmeal rc-fset"><b>Free extras (Hungry between meals?)</b><span class="hint">One tap logs one of these as an extra that stays on plan. Keep it to foods your coach agrees are free.</span>
  <div class="items">${L.map((x, i) => `<div class="itm"><div class="nm">${esc(x.n || foodById(x.f).name)}<small class="num">${r1(x.g)} ${C.isDrink({ fid: x.f }) ? 'ml' : 'g'} · ${kc(freeK(x))} kcal</small></div><button class="x" data-act="rc-frm" data-v="${i}" aria-label="Remove ${esc(x.n || '')}">×</button></div>`).join('') || '<p class="hint">The list is empty.</p>'}</div>
  <div class="row"><select class="in grow" id="rc-fsel" aria-label="Food">${opts}</select><input class="in sm" id="rc-fg" type="number" inputmode="decimal" min="1" value="100" aria-label="Grams" style="width:80px"><button class="btn small" data-act="rc-fadd">Add</button></div>
  <button class="link" data-act="rc-freset">Use the suggested list</button></div>`;
}

/* ---------- logging ---------- */
function cookItem(r, v) {
  const mc = v.mc, gItems = v.items.reduce((a, x) => a + (x.g || 0), 0);
  let g = r.src === 'book' && r.serving && r.serving.g ? r.serving.g + (gItems - r.items.reduce((a, x) => a + (x.g || 0), 0)) : gItems;
  g = Math.max(1, C.round(g, 1));
  const per = { k: C.round(mc.k / g * 100, 3), p: C.round(mc.p / g * 100, 3), c: C.round(mc.c / g * 100, 3), f: C.round(mc.f / g * 100, 3) };
  const it = { name: r.name.slice(0, 60), g, per, rec: r.id };
  if (r.src !== 'book') { // our recipes: one item made of its foods, like a meal you build (Edit meal works on it)
    const parts = v.items.filter(x => food(x) || x.per).map(x => { const f = food(x); return { fid: x.f || undefined, name: f ? f.name : x.n, g: x.g, per: { ...perOf(x) } }; }).filter(x => x.g > 0);
    if (parts.length) { it.parts = JSON.parse(JSON.stringify(parts)); it.meal = true; }
  }
  return it;
}
function logRecipe(r, mealId) {
  const R = st0(), ms = planMeals(), m = mealId ? ms.find(x => x.id === mealId) : null, v = variant(r, R, m || ctxMeal(r, mac(r)));
  const date = X.editDate(), dd = X.dayDoc(date), it = cookItem(r, v);
  const tn = X.nowT ? X.nowT() : null;
  if (m) { const cur = dd.meals[m.id] || {}; dd.meals[m.id] = { status: 'swap', items: [it], note: cur.note || '', rec: r.id, ...(cur.t ? { t: cur.t } : tn ? { t: tn } : {}) }; if (dd.skip) delete dd.skip[m.id]; }
  else dd.extras.push({ ...it, off: false, ...(tn ? { t: tn } : {}) });
  X.saveDay(date); X.buzz(20);
  X.toast(m ? `${r.name} logged for ${m.name}. Still on plan.` : `${r.name} added as an extra.`);
  X.S.rc = { ...R, id: null, meal: null, lc: false, mt: false }; X.go('food');
}

/* ---------- your own photo: resized to 400 px webp, ≤100 KB, kept in users/{uid}/recipePhotos/{id} ---------- */
async function photoPicked(file, id) {
  try {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode();
    let side = 400, q = 0.72, out = '';
    for (let i = 0; i < 5; i++) {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = side;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, side, side);
      out = c.toDataURL('image/webp', q); if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
      if (out.length <= 100 * 1024) break; q -= 0.12; if (i >= 2) side = 320;
    }
    URL.revokeObjectURL(url);
    if (out.length > 100 * 1024) return X.toast('That photo is too big to save. Try another one.');
    X.S.recipePhotos = X.S.recipePhotos || {}; X.S.recipePhotos[id] = { img: out };
    X.saveDoc('recipePhotos/' + id, { img: out }); X.toast('Your photo is saved for this recipe.'); X.draw();
  } catch (e) { X.toast('Couldn’t read that photo.'); }
}
if (typeof document !== 'undefined') document.addEventListener('change', e => { const t = e.target; if (t && t.id === 'rc-file' && t.files && t.files[0] && X && X.S.rc && X.S.rc.id) photoPicked(t.files[0], X.S.rc.id); });
if (typeof document !== 'undefined') document.addEventListener('input', e => {
  const t = e.target; if (!t || !X) return;
  if (t.id === 'rc-q') { st0().q = t.value; const el = $('rc-results'); if (el) el.innerHTML = resultsHTML(); }
  if (t.id === 'rcm-q') drawMineSearch();
});

/* ---------- + Mine: your own recipe (foods from the app's list, grams, steps) ---------- */
let MB = null;
function openMine() {
  MB = { name: '', meal: 'lunch', items: [], steps: '', min: '' };
  X.setSH({ scope: 'rcmine' }); const s = $('sheet'); s.hidden = false; drawMine();
}
function mineRead() { if (!MB) return; const v = id => ($(id) || {}).value; MB.name = v('rcm-n') ?? MB.name; MB.meal = v('rcm-meal') || MB.meal; MB.steps = v('rcm-steps') ?? MB.steps; MB.min = v('rcm-min') ?? MB.min; document.querySelectorAll('[data-rcmg]').forEach(e => { const it = MB.items[+e.dataset.rcmg], g = parseFloat(e.value); if (it && g >= 0) it.g = g; }); }
function drawMine() {
  const t = MB.items.length ? itemsMac(MB.items) : null;
  $('sheet').innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Your own recipe"><div class="grab" aria-hidden="true"></div><div class="spread"><h2>Your own recipe</h2><button class="x" data-act="closesheet" aria-label="Close">×</button></div>
  <input class="in" id="rcm-n" maxlength="50" placeholder="Name, e.g. Mum’s molokhia" value="${esc(MB.name)}" aria-label="Recipe name">
  <div class="row"><select class="in grow" id="rcm-meal" aria-label="Kind of meal">${Object.entries({ breakfast: 'Breakfast', lunch: 'Lunch or dinner', snack: 'Snack', dessert: 'Dessert', drink: 'Drink' }).map(([k, l]) => `<option value="${k}" ${MB.meal === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input class="in sm" id="rcm-min" type="number" inputmode="numeric" min="0" placeholder="min" value="${esc(MB.min)}" aria-label="Minutes" style="width:80px"></div>
  <div class="items">${MB.items.map((x, i) => `<div class="itm"><div class="nm">${esc(x.n)}<small class="num">${kc(itemsMac([x]).k)} kcal</small></div><label class="g"><input type="number" inputmode="decimal" min="0" step="any" value="${r1(x.g)}" data-rcmg="${i}" aria-label="Grams of ${esc(x.n)}"><span>g</span></label><button class="x" data-act="rcm-rm" data-v="${i}" aria-label="Remove ${esc(x.n)}">×</button></div>`).join('') || '<p class="hint">Add each food with its grams, cooked or as you weigh it.</p>'}</div>
  <input class="in" id="rcm-q" type="search" placeholder="Add a food: search the app’s list" aria-label="Search foods" autocomplete="off"><div id="rcm-res" class="rcm-res"></div>
  ${t ? `<p class="num hint">${kc(t.k)} kcal · ${r1(t.p)} g protein · ${r1(t.c)} g carbs · ${r1(t.f)} g fat</p>` : ''}
  <textarea class="in" id="rcm-steps" rows="3" placeholder="How you make it (one step per line)" aria-label="Steps">${esc(MB.steps)}</textarea>
  <div class="row"><button class="btn primary grow" data-act="rcm-save" ${MB.items.length ? '' : 'disabled'}>Save to my recipes</button><button class="btn ghost" data-act="closesheet">Cancel</button></div></div>`;
}
function drawMineSearch() {
  const q = (($('rcm-q') || {}).value || '').trim().toLowerCase(), el = $('rcm-res'); if (!el) return;
  if (q.length < 2) { el.innerHTML = ''; return; }
  const mine = Object.entries(X.S.foods || {}).filter(([, f]) => f && !f.deleted).map(([id, f]) => ({ ...f, id }));
  const hits = [...mine, ...FOODS].filter(f => `${f.name} ${f.ar || ''} ${f.kw || ''}`.toLowerCase().includes(q)).slice(0, 8);
  el.innerHTML = hits.map(f => `<button data-act="rcm-add" data-v="${esc(f.id)}"><span>${esc(f.name)}</span><small>${kc(f.per.k)} kcal / 100 g</small></button>`).join('') || '<p class="hint">No food with that name. Add it in Food first (barcode or label), then here.</p>';
}

/* ---------- actions (data-act="rc-…") ---------- */
export function act(a, v) {
  const R = st0(), S = X.S;
  switch (a) {
    case 'rc-go': X.closeSheet(); R.id = null; R.meal = null; S.rc.src = S.rc.src || 'all'; return X.go('recipes');
    case 'rc-back': if (R.id) { R.id = null; R.lc = false; R.mt = false; const back = R.meal && R.from === 'meal'; R.meal = null; if (back) { R.from = null; return X.go('food'); } X.draw(); return window.scrollTo(0, 0); } return X.go('food');
    case 'rc-open': { const [id, meal] = v.split('|'); X.closeSheet(); Object.assign(R, { id, meal: meal || null, lc: false, mt: false, from: meal ? 'meal' : 'list' }); X.go('recipes'); return; }
    case 'rc-src': R.src = v; break;
    case 'rc-chip': R.chips = R.chips.includes(v) ? R.chips.filter(x => x !== v) : [...R.chips, v]; break;
    case 'rc-more': R.more = !R.more; if (!R.more) R.chips = R.chips.filter(c => !MORE.some(m => m[0] === c)); break;
    case 'rc-lc': R.lc = !R.lc; break;
    case 'rc-mt': R.mt = !R.mt; break;
    case 'rc-fav': { const f = favs(); S.settings.recipeFav = f.includes(R.id) ? f.filter(x => x !== R.id) : [...f, R.id]; X.saveSettings(); break; }
    case 'rc-cook': { const r = byId(R.id); if (r) logRecipe(r, v || null); return; }
    case 'rc-other': {
      const ms = planMeals();
      X.setSH({ scope: 'rcother' }); const s = $('sheet'); s.hidden = false;
      s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Log it for"><div class="grab" aria-hidden="true"></div><div class="spread"><h2>Log it for</h2><button class="x" data-act="closesheet" aria-label="Close">×</button></div>
      <div class="mopts">${ms.map(m => `<button class="mopt" data-act="rc-cookat" data-v="${esc(m.id)}"><span><b>${esc(m.name)}</b><small>${kc(m.k)} kcal planned</small></span></button>`).join('')}<button class="mopt" data-act="rc-cookat" data-v=""><span><b>As an extra</b><small>Counts as allowed by your plan</small></span></button></div></div>`;
      return;
    }
    case 'rc-cookat': { X.closeSheet(); const r = byId(R.id); if (r) logRecipe(r, v || null); return; }
    case 'rc-photo': { const f = $('rc-file'); if (f) f.click(); return; }
    case 'rc-photorm': { if (S.recipePhotos) delete S.recipePhotos[R.id]; X.saveDoc('recipePhotos/' + R.id, { deleted: true }); X.toast('Your photo was removed.'); break; }
    case 'rc-del': { if (!confirm('Delete this recipe?')) return; const id = R.id; if (S.recipes) S.recipes[id] = { deleted: true }; X.saveDoc('recipes/' + id, { deleted: true }); R.id = null; X.toast('Recipe deleted.'); break; }
    case 'rc-mine': return openMine();
    case 'rcm-add': { mineRead(); const f = foodById(v) || (S.foods || {})[v]; if (!f) return; const g = (f.units && f.units[0] && f.units[0][1]) || 100; MB.items.push({ f: v, g, n: f.name, per: { k: f.per.k, p: f.per.p, c: f.per.c, f: f.per.f } }); return drawMine(); }
    case 'rcm-rm': mineRead(); MB.items.splice(+v, 1); return drawMine();
    case 'rcm-save': {
      mineRead(); if (!MB.items.length) return;
      const id = 'u' + Date.now().toString(36), name = (MB.name || '').trim() || MB.items.map(x => x.n.split(',')[0]).slice(0, 2).join(' + ');
      const doc = { id, src: 'user', name: name.slice(0, 50), meal: MB.meal, min: +MB.min || null, items: MB.items.map(x => ({ f: x.f, g: x.g, n: x.n, per: x.per })), steps: (MB.steps || '').split('\n').map(s => s.trim()).filter(Boolean), at: new Date().toISOString() };
      S.recipes = S.recipes || {}; S.recipes[id] = doc; X.saveDoc('recipes/' + id, doc); MB = null; X.closeSheet();
      Object.assign(R, { src: 'user', id }); X.toast('Saved to your recipes.'); return X.go('recipes');
    }
    case 'rc-free': {
      const x = freeList()[+v]; if (!x) return; const f = foodById(x.f), date = X.editDate(), dd = X.dayDoc(date);
      dd.extras.push({ fid: x.f, name: x.n || f.name, g: x.g, per: { ...f.per }, off: false, free: true, ...(C.isDrink({ fid: x.f }) ? { ml: x.g } : {}), ...(X.nowT && X.nowT() ? { t: X.nowT() } : {}) });
      X.saveDay(date); X.closeSheet(); X.toast(`${x.n || f.name} added as a free extra.`); break;
    }
    case 'rc-frm': { const L = freeList(); L.splice(+v, 1); S.settings.freeExtras = L; X.saveSettings(); break; }
    case 'rc-freset': delete S.settings.freeExtras; X.saveSettings(); break;
    case 'rc-fadd': { const f = foodById(($('rc-fsel') || {}).value), g = parseFloat(($('rc-fg') || {}).value); if (!f || !(g > 0)) return; S.settings.freeExtras = [...freeList(), { f: f.id, g, n: f.name.split(',')[0] }]; X.saveSettings(); break; }
    default: return;
  }
  X.draw();
}
/* Android back: recipe → list → Food */
export function back() {
  if (X.S.view !== 'recipes') return false;
  act('rc-back'); return true;
}
// for tests and the Food row
export const _t = { house, variant, mac, macOf, tags, fitsK, planMeals, bestMeal, lowCarb, useMeal, byId, all, cookItem, score };
export const count = () => all().length;
export const bookState = () => BOOK;
