# Recipes in Food (built in v45, 2026-11-29)

Built as specified, with these differences (checked while building):
- The book has 101 recipes once duplicates are removed (30 breakfast, 26 lunch, 17 desserts, 10 snacks, 18 drinks), not ~115:
  the PDF is 46 pages and pages 24 and 25 are the same. Sections are pp 4-13, 15-24, 27-32, 34-37, 39-44.
  The pages are flat images (no text layer), so the cards were transcribed by hand into `private/book-src/book.py`
  (`build.py` writes `private/book/`). 73 dish photos: the Snacks and Smoothies pages have one decorative plate per
  page, not a photo per recipe, so those recipes use the colour tile. Book quirks kept as printed, with a note on the
  recipe: Protein pancakes repeat the Chocolate muesli numbers; the cookies are 1,167 kcal for 2; the Berry smoothie
  lists the Tropical one's ingredients; 60 ml of vinegar in the apple cider drink (note suggests 15–30 ml).
- Trending: the five source pages were read on 2026-11-29. They don't name baked cottage cheese chips, protein coffee
  or a plain chicken protein bowl, so those were swapped for dishes the pages do name (cottage cheese tacos,
  3-ingredient protein pancakes, Greek yogurt jelly); protein coffee moved to everyday drinks. Each trending recipe
  links the page that names it. The GMA article is from June 2024, not 2026.
- Hungry card evidence: Roe, Meengs & Rolls, Appetite 2012 (doi 10.1016/j.appet.2011.10.003): a fixed 300 g
  low-calorie salad with the meal cut intake 11%, and timing (before vs with) didn't matter, so the card says "with".
- Everyday and trending photos: none yet (colour tile with the meal icon, as the spec allows). Steps are English in
  the Arabic UI; names, tags, banners and switches are Arabic.
- Raw meat and raw rice in book items are counted at cooked weight (x0.75 chicken, x0.72 beef/lamb, x2.8 rice) so the
  swaps compute right; the book's amount stays on screen.

Design (3 phone screens, dark): https://claude.ai/artifact/4ZWwgXAjdhsJ9BmkA7DxDb
1 Food › Recipes · 2 A recipe (fits your meal, make it low carb) · 3 Tap a meal: cook it a new way / hungry?

Why: Hassan's coach plan is fixed foods (M1/M5 light yogurt + 1 tsp chia + 1 tsp cacao, M2 3 eggs + salad, M3 2 fruits,
M4 200 g cooked chicken breast + salad) and he is bored and hungry. Goal: variety without breaking the plan.
Key rule: cooking a recipe for a planned meal logs that meal as `status:'swap'` ("something different"), which `evalDay`
already counts as clean. So recipes never reset the challenge. Off-plan stays the user's own choice.

## Three sources (all in one list, tab per source)
1. **Gorilla Fitness Recipe Book 2025** (Hassan's PDF, ~130 recipes, all of it). Private: see "The book stays private".
2. **Everyday recipes** (`src:'mine'`, ~60): every kind of diet, not only today's plan (the coach plan changes over time and
   will include carbs again). The tab "My meals, new ways" is a *filter* on all sources, computed from whatever the current plan is.
3. **Trending** (`src:'trend'`, ~15): popular high-protein recipes from 2025-26 social media, with a low-carb swap where it makes sense.

Target total: book ~115 (after removing duplicates) + everyday ~60 + trending ~15 = **about 190 recipes**.
Plus **Mine** (`src:'user'`): recipes he adds himself (+ Mine button), saved to `users/{uid}/recipes/{id}`.

## The book stays private
The website and the repo are public, so the book's text and photos must NOT be committed or served on GitHub Pages.
- Hassan puts the PDF at `private/gorilla-fitness-recipe-book.pdf` (add `/private/` to .gitignore first).
- One-time extraction (Claude Code, local): render pages (`pdftoppm -r 150`), read every recipe card, write
  `private/book/recipes.json` and crop each dish photo to `private/book/img/<id>.webp` (~400 px, q≈70).
  Card fields in the book: name, serving size (g, "before/after cooking"), ingredients with grams, instructions, macros per
  serving (kcal, protein, carbs, fat). Keep the book's numbers as printed; mark `cooked:true/false` from the serving note.
  Sections: Breakfast (pp 4-12), Lunch (13-26), Desserts (27-31), Snacks (32-35), Smoothies & Juices (36-44).
  Some recipes appear twice (Kofta, Lamb kebabs, Shish tawook, Stuffed peppers, Seafood paella…): keep one.
  Instructions: keep them short; rewrite in plain words rather than copying the card text.
- `native/build-www.mjs` copies `private/book/` into `www/book/` only if it exists, so the APK has the book and the
  website does not. The app loads `book/recipes.json` lazily; if it 404s (website), the Gorilla book tab shows
  "Your book is in the Android app".
- Credit line on each book recipe: "Gorilla Fitness Recipe Book 2025".

## Data shape (one recipe)
```
{ id, src:'book'|'mine'|'trend'|'user', name, nameAr, meal:'breakfast'|'lunch'|'snack'|'dessert'|'drink',
  serving:{g, cooked}, items:[{food, g}] /* food ids from the app's food DB where possible */,
  steps:[...], kcal, p, c, f /* per serving; book = as printed, others = computed from items */,
  main?: food id of the main protein/carb (for matching), diet?:['vegetarian'|'pre-workout'|...], swaps?:[{label, remove:[food], add:[{food,g}]}],
  img?, imgCredit?, source?:{title,url} }
```
Tags are computed, never stored: Keto ≤10 g carbs, Low carb ≤20 g, High protein ≥25 g, Under 300 kcal,
"Fits <meal>" = within ±15% of that planned meal's kcal and protein not more than 15% lower.
Matching to a meal is dynamic, never hard-coded: a recipe is suggested for a planned meal when it shares the meal's main food
(e.g. chicken breast, eggs, yogurt, rice, oats) or fits its kcal/protein, so suggestions follow the plan when the coach changes it.
Also tag: Balanced, Higher carb (good before training), Vegetarian, Meal prep, Quick (≤15 min).

## Screens (match the canvas)
1. **Food › Recipes** (entry: a "Recipes" row in Food, and "All recipes" in the meal sheet). Search; source tabs
   All / My meals, new ways / Gorilla book / Trending / Mine; diet chips Fits my plan, Keto, Low carb, High protein,
   Under 300 kcal (multi-select, AND); cards: photo, name, kcal · P · C · F, tags.
2. **Recipe**: photo (book crop, credited photo, or his own), name, source line, 4 macro tiles, fit banner
   ("Fits your Meal 2 … +32 kcal. Logs as something different, still on plan." / amber "161 kcal more than your Meal 2.
   Try Make it low carb or Use my Meal 2. You can still cook it as is."), switches:
   **Make it low carb** (applies `swaps`, e.g. drop baladi bread/pita/rice/pasta, honey→stevia, rice→cauliflower rice,
   pasta→zucchini noodles, wrap→lettuce leaves) and **Use my Meal N** (rescale the protein food to the plan's grams and
   cap oil at 1 tsp = 3 g). Ingredients update live; Steps; buttons Cook it for Meal N (logs the meal as swap with the
   recipe's items, macros recomputed) · favourite · add my photo (camera/gallery, resized to ≤400 px webp,
   stored in the recipe doc / a `users/{uid}/recipePhotos/{id}` doc, ≤100 KB).
3. **Meal sheet** (`openMealOpts`): new top block "Cook it a new way": 3 recipes for this meal (forMeal match first,
   then by fit), each with "Fits · ±N kcal" or amber "+N kcal"; "All recipes" link. Then the existing choices.
   Card **Hungry between meals?**: one line of evidence ("a large salad eaten first cut the meal's calories ~10%",
   Rolls et al., Appetite 2012), and one-tap free extras logged as on-plan extras: cucumbers (~30 kcal), rocca +
   lettuce bowl (~15), pickles (~5), clear broth 1 cup (~15), tea / black coffee (0), sparkling water (0).
   Note: "Check this list with your coach once." Editable list in You > Your plan.

## 2. Everyday recipes (~60; write these; compute macros from the food DB)
Cover every kind: keto, low carb, balanced, higher carb / pre-workout, vegetarian, meal prep, quick. Rough mix:
breakfast 12 · lunch & dinner 22 · snacks 10 · desserts 8 · drinks 4 · meal-prep batches 4. Carb sources to include:
rice, basmati, freekeh, bulgur, pasta (incl. protein pasta), oats, potatoes and sweet potatoes, baladi bread, wraps, fruit.
Examples with carbs: chicken & rice bowl, kofta with bulgur, tuna pasta salad, overnight oats, sweet-potato chicken tray bake,
freekeh with chicken, lentil soup, foul with eggs. Many should have a 'Make it low carb' swap so one recipe serves both.

Starting set built on the CURRENT plan's foods (these show under "My meals, new ways" today):
Chicken (200 g cooked breast + salad):
- Chicken shawarma salad: chicken in yogurt-free shawarma spice (cumin, paprika, garlic, cardamom, lemon), salad, 1 tbsp light-yogurt garlic sauce.
- Shish tawook bowl: grilled skewers, tomato-cucumber salad, pickles, sumac onion.
- Lemon-garlic chicken with cucumber-mint yogurt (60 g light yogurt).
- Chicken fajita lettuce cups: peppers + onion, chipotle seasoning, lettuce leaves instead of tortillas.
- Cajun chicken + crunchy slaw (cabbage, carrot, lemon).
- Chicken "fattoush" without bread: sumac dressing, radish, rocca.
- Air-fryer chicken bites with everything-bagel seasoning, salad.
Eggs (3 eggs + salad):
- Shakshuka without bread (3 eggs, 1 tsp oil).
- Spinach & pepper egg muffins (meal prep, 3 eggs per serving).
- Egg roll-up: thin 3-egg omelette as a wrap, filled with salad.
- Masala omelette (onion, tomato, chili, coriander).
- Eggs in zucchini nests / shakshuka verde (spinach, zucchini).
Yogurt + chia + cacao:
- Chocolate chia mousse (blend, chill), tiramisu cup (coffee-soaked chia layer, stevia), frozen yogurt bark with cacao,
  cacao-chia pudding with cinnamon.
Fruit (2 fruits):
- Baked cinnamon apple, frozen grape/berry bites, citrus salad with mint, "nice cream" (frozen fruit blended).

## 3. Trending (2025-26), adjusted: low carb where possible, measured portions
Cottage cheese, yogurt and protein dishes have been the big social-media trend (Canadian Grocer 2026; Tasting Table 2026;
Possible11 "viral in 2025"). Include, each with a short "Why it's popular" line and the source link:
- Cottage cheese flatbread / wrap (cottage cheese + egg, baked) → use as wrap for chicken or eggs.
- Cottage cheese "ice cream" (blend + freeze; stevia + cacao or berries).
- Baked cottage cheese chips/crisps.
- Cottage cheese egg bites (8 eggs + 1 cup cottage cheese + spinach, 12 bites).
- Egg-white wrap (thin egg-white omelette as a tortilla).
- Chicken-crust pizza (minced chicken + egg base, tomato, light cheese).
- High-protein lazy lasagna with cottage cheese (zucchini sheets for low carb).
- Protein bowls (chicken, cucumber, pickled onion, yogurt sauce; cauliflower rice for low carb).
- Yogurt tiramisu cup (light yogurt, coffee, cacao; no biscuits for low carb).
- Frozen yogurt fruit clusters.
- Protein coffee (coffee + milk + protein; fits his espresso + zero syrups).
- Salmon/tuna bowl with spicy yogurt sauce (cauliflower rice).
Sources to link: https://canadiangrocer.com/high-protein-few-ingredient-recipes-driving-tiktok-food-trends ·
https://canadiangrocer.com/most-viral-tiktok-food-trends-2026-so-far · https://www.tastingtable.com/2158558/cottage-cheese-popularity-explained/ ·
https://possible11.com/top-stories/high-protein-recipes-that-went-viral-in-2025/ · https://goodmorningamerica.com/food/story/make-viral-baked-cottage-cheese-wrap-recipe-tiktok-110676805
Write our own ingredient lists and steps (do not copy recipe text from these pages).

## Photos
- Book: crops from the PDF (private, APK only).
- Mine/Trending: free-licensed photos (Wikimedia Commons / Unsplash / Pexels), ≤400 px webp in `img/recipes/`, with
  `imgCredit` shown small on the recipe. If none fits, a plain colour tile with the meal icon. Never photos of people.
- His own photo replaces any of them for his account.

## Also
- Arabic for all UI strings and recipe names (`nameAr`), light theme tokens.
- Favourites (`settings.recipeFav[]`), "Cooked N times" from day logs.
- Bump APP_VERSION + sw.js cache; README bullet; CLAUDE.md "Done in vNN".
- Tests: filters/tags, fit banner maths, low-carb swap + Use my meal rescale, Cook it logs `status:'swap'` and keeps the
  day clean, free extra logs on-plan, website without `book/` shows the APK note, Arabic render.
