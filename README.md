<p align="center">
  <img src="./docs/assets/iron-macro-hero.svg" alt="Iron Macro. Standalone. Zero AI. Web PWA and Android." width="1200">
</p>

<!-- QA_BADGES_START -->
<p align="center">
  <a href="./.github/workflows/qa-regression.yml"><img alt="Web and Desktop PWA" src="https://img.shields.io/github/actions/workflow/status/Ashenk97/IronMacro/qa-regression.yml?branch=main&label=Web%20%26%20Desktop%20PWA&style=flat-square"></a>
  <a href="./apps/mobile/eas.json"><img alt="Android APK" src="https://img.shields.io/badge/Android%20APK-EAS%20apk-3B82F6?style=flat-square&labelColor=000000"></a>
  <a href="./.github/workflows/ci.yml"><img alt="Vitest math and RLS" src="https://img.shields.io/github/actions/workflow/status/Ashenk97/IronMacro/ci.yml?branch=main&label=Vitest%20Math%20%26%20RLS&style=flat-square"></a>
  <a href="./.github/workflows/playwright.yml"><img alt="Playwright E2E" src="https://img.shields.io/github/actions/workflow/status/Ashenk97/IronMacro/playwright.yml?branch=main&label=Playwright%20E2E&style=flat-square"></a>
  <a href="./.github/workflows/qa-regression.yml"><img alt="Maestro Android" src="https://img.shields.io/github/actions/workflow/status/Ashenk97/IronMacro/qa-regression.yml?branch=main&label=Maestro%20Android&style=flat-square"></a>
  <img alt="Zero-AI standalone" src="https://img.shields.io/badge/Zero--AI%20Standalone-manual%20logs-FAFAFA?style=flat-square&labelColor=000000">
</p>
<!-- QA_BADGES_END -->

## The log does not guess

Iron Macro is a hypertrophy notebook that stays on your side of the bar. You type the set. You type the meal. You check the creatine. The app does the arithmetic and then gets out of the way.

Eight to fifteen reps, a drop-set that still counts, five jars of overnight oats, a rest clock that survives a phone call. Protein, plates, and portions come from formulas you can read. There is no model in the loop, and no watch handing over a calorie story. If it is on the screen, you put it there.

The canvas is `#000000`. Numbers sit in JetBrains Mono with tabular figures. Labels sit in Plus Jakarta Sans. Electric blue (`#3B82F6`) is reserved for the live dot, the PR, and the button you actually mean to press.

<p align="center">
  <img src="./docs/assets/feature-pulse.svg" alt="Macro rings fill, plates load onto the bar, and a year of training days lights up." width="1000">
</p>

## Where things live

| Surface | What you open |
| --- | --- |
| Web | Next.js in `apps/web`. Home, `/workout`, `/analytics`, `/macros`, `/dashboard`, `/recipes`, `/grocery`, `/search`, `/loader`, `/onboarding`. |
| Desktop PWA | The same app, installed. Serwist serves the shell. IndexedDB keeps the queue when the gym Wi-Fi folds. |
| Android | Expo Router in `apps/mobile`. Command, Train, Fuel, Profile, plus Search and Grocery behind the command screen. |
| Shared math | `packages/db`. One implementation of the sets, the jars, the heatmap, and the check-in. |
| Brand | `packages/config`. The name on the glass is **Iron Macro**. |
| QA | `qa-suite`. Playwright for web and the installed PWA, Maestro plus adb for Android. The package is a workspace member, not an app under `apps/`. |

## Cross-platform matrix

Desktop PWA is the web app in a standalone window. A yes in the Web column is a yes for the installed PWA unless the row says otherwise. Android shares the math and keeps its own shell.

| | Web | Desktop PWA | Android |
| --- | --- | --- | --- |
| Auth | Email, Google, Apple | Same session, installed | Email, Google, Apple, PKCE |
| Training log | Sets, supersets, drop-sets, rest | Same, plus offline replay | SQLite queue, haptics, notifications |
| Food log | Catalog search, recipes, batch grid | Offline food cache | Catalog cache, camera barcode |
| Dashboard | Bento grid, horizon, heatmap | Layout survives refresh | Command screen, physique, rings |
| Practice | Sandbox stays in the browser | Same | Sandbox banner, no network write |

<details>
<summary><strong>Training and hypertrophy</strong></summary>

- **Catalog.** ExerciseDB ingest (`pnpm ingest:catalogs`) plus a 150-movement starter seed. Custom exercises split a set across muscles and those shares have to total 100.
- **Set log.** High-volume set and rep tracking. Working sets and drop-sets. Drag an exercise into another block and it becomes a superset. Rest waits until both sides are logged.
- **Heatmap.** An SVG figure paints the last stretch of work from yellow toward red. Warm-ups stay off the map. A set that already lives on the device is not counted twice.
- **Plates.** The 2D loader is greedy and largest-first. 100 kg on a 20 kg bar is a 25 and a 15 on each side. A target the plates cannot make reports the leftover instead of inventing a disc.
- **Twelve weeks.** `/analytics#programs` is the 12-week muscle volume trend, with a 4-week average for the overload slope.
- **1RM.** Epley is `weight × (1 + reps / 30)`. Brzycki is `weight × 36 / (37 − reps)` and goes quiet at 37 reps. The projection matrix reads both.
- **PRs.** A set is a record only when it strictly beats history: weight, reps at the same weight, set volume, or estimated 1RM. Ties stay quiet.
- **Landmarks.** Defaults are MEV 8, MAV 16, MRV 22, overridable per muscle. Three muscles above MRV for two weeks in a row raise the deload flag.
- **Rest.** The countdown keeps its deadline in milliseconds. Android schedules the alert and can fire it after you leave the app.
- **Recovery.** A killed workout offers the orphaned session on the next launch. The Android suite force-stops the process in a radio dead zone and then checks the SQLite queue.

</details>

<details>
<summary><strong>Nutrition, batch prep, and supplements</strong></summary>

- **Foods.** Open Food Facts ingest, plus 250 curated staples per 100 g or 100 ml (oats, Greek yogurt, chia, flax, chicken breast, eggs, rice, lentils, whey isolate, olive oil, peanut butter, fruit). Name search uses `pg_trgm` GIN indexes so `chick br` stays on the index.
- **Batch grid.** Scale a recipe into jars, then edit the batch total. One serving and each jar rebuild within a tenth of a gram. Cups, tablespoons, grams, and milliliters meet in one aisle list.
- **Recipes.** A custom recipe snapshots catalog macros at save time.
- **Grocery.** Identical foods collapse across batches. Pantry stock comes off the buy list. The list groups by aisle and checks off live.
- **Catalog filters.** Search narrows to raw ingredients, branded products, or your recipes, and to a muscle or a piece of equipment.
- **Supplements.** The daily stack checklist. A new day opens the defaults unchecked. Midnight does not leave yesterday’s checks sitting on today.
- **Rings.** Protein, carbs, fat, and calories fill from the meals you marked eaten. A zero target does not divide by zero.
- **Check-in.** Adaptive TDEE is intake versus the 7-day bodyweight EMA, on a 7,700 kcal tissue constant. Sunday proposes a 10 kcal step. You accept it or you don’t.
- **Barcode.** Android keeps branded codes in SQLite and scans them with the camera. The emulator suite injects a UPC through the virtual scene.

</details>

<details>
<summary><strong>OLED bento and the small stuff</strong></summary>

- **Theme.** Pitch black, hairline borders, no drop shadows. Plus Jakarta Sans for words. JetBrains Mono tabular-nums for every weight, timer, and macro.
- **Bento.** `@dnd-kit` reorders the dashboard modules and the span sticks across a refresh.
- **Horizon.** 7D through ALL. Picking a muscle on the heatmap filters the widgets that share that muscle.
- **Year.** The consistency matrix is 52 Monday columns inside a 365-day query. A perfect day keeps the accent.
- **Correlation.** Ninety days of calories, rolling tonnage, carried weight, and the 7-day delta on one canvas.
- **Physique.** Body measurements, a 7-day EMA, shoulder-to-waist proportion, and a limb alert when left and right diverge by more than 3%.
- **Reach.** ⌘K opens the command palette. `L` opens the quick-log drawer. Android puts the same four actions on the center plus: set, meal, supplements, rest.
- **Cards.** The session poster sums working tonnage and downloads a high-resolution PNG.
- **Tours.** A first-run spotlight, then a `[?]` micro-tour on a single module. Resetting tutorials drops the module guides and keeps the core tour.
- **Hints.** Swipe thresholds on Android: a short swipe keeps the set, a committed swipe deletes it, a right swipe duplicates it.
- **Cheat sheet.** The dashboard lists the hotkeys in order, and ignores them while you are typing in a field.
- **Sandbox.** Practice mode ships with a push session, five oat jars, and the stack. Those writes never leave the browser.
- **Export.** The telemetry card saves a PNG of the session you just logged.

</details>

## Architecture and sync

<p align="center">
  <img src="./docs/assets/sync-architecture.svg" alt="Next.js and Expo Android exchange packets with Supabase Postgres and Realtime." width="1000">
</p>

Turborepo runs the web app, the Expo app, and `packages/db` as one workspace. Supabase Auth covers email plus Google and Apple. Postgres row level security is the wall between two lifters: User A’s JWT does not read User B’s workouts, meals, or measurements.

Offline writes land locally first. Web uses IndexedDB and the service worker. Android uses SQLite. When Realtime delivers a row, it replaces local state only when `remote.updated_at` is strictly newer. A stale tab does not roll back the set you just logged on the phone.

`pnpm build:web` is the Vercel/PWA build. `pnpm build:android-apk` calls EAS with the `apk` profile in `apps/mobile/eas.json`.

## Verified coverage

Automated means a spec in this repo asserts the behavior. The QA package is `qa-suite/`. Web Playwright also lives in `apps/web/e2e/`. Shared math lives in `packages/db/scripts/`.

<!-- QA_TABLE_START -->
| Feature | Web | Desktop PWA | Android | Suite | Spec | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Epley and Brzycki bounds | engine | engine | engine | Vitest | `packages/db/scripts/math-engines.vitest.ts` | ✅ Automated |
| PR detection (weight, reps, volume, 1RM) | engine | engine | engine | Vitest | `packages/db/scripts/personal-records.test.ts` | ✅ Automated |
| Supersets and drop-sets | engine | engine | engine | Vitest | `packages/db/scripts/set-blocks.test.ts` | ✅ Automated |
| Greedy plate loader | engine | engine | engine | Vitest | `packages/db/scripts/barbell-loader.test.ts` | ✅ Automated |
| Muscle heatmap | engine | engine | engine | Vitest | `packages/db/scripts/muscle-heat.test.ts` | ✅ Automated |
| Custom muscle-weighted exercises | engine | engine | engine | Vitest | `packages/db/scripts/custom-exercises.test.ts` | ✅ Automated |
| MEV / MAV / MRV and deload | engine | engine | engine | Vitest | `packages/db/scripts/volume-landmarks.test.ts` | ✅ Automated |
| 12-week volume trend | engine | engine | — | Node test | `apps/web/lib/weekly-volume.test.ts` | ✅ Automated |
| Rest deadline and crash recovery | engine | engine | device | Vitest + Maestro | `packages/db/scripts/workout-checkpoint.test.ts`, `qa-suite/android/flows/assert-recovery.yaml` | ✅ Automated |
| Rest alert after leaving the app | — | — | device | Maestro + adb | `qa-suite/android/flows/start-rest.yaml` | ✅ Automated |
| Dead-zone superset, force-stop, flush | — | — | device | Maestro + adb | `qa-suite/android/runners/run-suite.ts` | ✅ Automated |
| Swipe keep / delete / duplicate | — | — | device | Maestro + adb | `qa-suite/android/flows/assert-row-kept.yaml` | ✅ Automated |
| Batch scale and reverse edit | yes | yes | engine | Playwright + Vitest | `apps/web/e2e/platform.spec.ts`, `apps/web/lib/batch-scale.vitest.ts` | ✅ Automated |
| Grocery units and aisles | engine | engine | engine | Vitest | `packages/db/scripts/grocery.test.ts` | ✅ Automated |
| Macro rings | engine | engine | engine | Vitest | `packages/db/scripts/daily-macros.test.ts` | ✅ Automated |
| Supplement stack | yes | yes | engine | Node test | `apps/web/lib/daily-stack.test.ts` | ✅ Automated |
| Adaptive TDEE check-in | engine | engine | engine | Vitest | `packages/db/scripts/adaptive-tdee.test.ts` | ✅ Automated |
| Starter catalog, 250 foods and 150 lifts | engine | engine | engine | Node test | `packages/db/scripts/seed-starter.test.ts` | ✅ Automated |
| ExerciseDB ingest transform | engine | engine | engine | Node test | `packages/db/scripts/catalog.test.ts` | ✅ Automated |
| Catalog filters | engine | engine | engine | Node test | `packages/db/scripts/catalog-filters.test.ts` | ✅ Automated |
| Offline barcode cache | — | — | yes | Node test | `apps/mobile/src/lib/catalog-cache/barcode.test.ts` | ✅ Automated |
| Camera barcode on the emulator | — | — | device | Maestro + adb | `qa-suite/android/flows/scan-barcode.yaml` | ✅ Automated |
| Bento reorder survives refresh | yes | yes | — | Playwright | `apps/web/e2e/platform.spec.ts` | ✅ Automated |
| Bento layout math | engine | engine | — | Vitest | `packages/db/scripts/dashboard-layout.test.ts` | ✅ Automated |
| Horizon and muscle cross-filter | yes | yes | engine | Playwright + Vitest | `apps/web/e2e/platform.spec.ts`, `packages/db/scripts/dashboard-filter.test.ts` | ✅ Automated |
| 365-day consistency matrix | engine | engine | engine | Vitest | `packages/db/scripts/consistency-matrix.test.ts` | ✅ Automated |
| Correlation canvas | engine | engine | engine | Vitest | `packages/db/scripts/correlation-canvas.test.ts` | ✅ Automated |
| Body comp and symmetry | engine | engine | engine | Vitest | `packages/db/scripts/body-composition.test.ts` | ✅ Automated |
| ⌘K, quick log, cheat sheet | yes | yes | — | Node test | `apps/web/lib/shortcut-sheet.test.ts` | ✅ Automated |
| Icon rail destinations | yes | yes | — | Node test | `apps/web/lib/icon-rail.test.ts` | ✅ Automated |
| Android tab shell | — | — | yes | Node test | `apps/mobile/src/components/shell/root-nav.test.ts` | ✅ Automated |
| Spotlight and micro-tours | yes | yes | engine | Playwright + Vitest | `apps/web/e2e/platform.spec.ts`, `packages/db/scripts/tours.test.ts` | ✅ Automated |
| Gesture hint math | — | — | yes | Node test | `apps/mobile/src/lib/swipe-hint.test.ts` | ✅ Automated |
| Practice sandbox stays local | yes | yes | engine | Playwright + Vitest | `apps/web/e2e/verification.spec.ts`, `packages/db/scripts/sandbox.test.ts` | ✅ Automated |
| OLED telemetry PNG math | yes | yes | yes | Vitest + Playwright | `packages/db/scripts/telemetry-card.test.ts`, `apps/web/e2e/platform.spec.ts` | ✅ Automated |
| PWA manifest, standalone window | — | yes | — | Playwright | `qa-suite/web-pwa/pwa/desktop-install.spec.ts` | ✅ Automated |
| Offline workout then reconcile | yes | yes | yes | Playwright + Node | `apps/web/e2e/platform.spec.ts`, `apps/mobile/src/lib/workout-sync/sync.test.ts` | ✅ Automated |
| Last-write-wins | engine | engine | yes | Node test | `packages/db/scripts/last-write-wins.test.ts` | ✅ Automated |
| Google and Apple PKCE | yes | yes | yes | Node test | `apps/mobile/src/lib/oauth.test.ts` | ✅ Automated |
| Cross-user RLS | server | server | server | Vitest | `supabase/rls/cross-user.test.ts` | ✅ Automated |
| QA factories and run isolation | — | — | — | Vitest | `qa-suite/unit/factories.test.ts`, `qa-suite/unit/isolation.test.ts` | ✅ Automated |
<!-- QA_TABLE_END -->

Live RLS cases skip when `SUPABASE_URL` is not a reachable test project. The signed-JWT case still runs. Maestro flows need an Android emulator or device; `qa-suite/unit/android-suite.test.ts` checks the adb commands without a phone.

## Quickstart

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
cp packages/db/.env.example packages/db/.env
cp qa-suite/.env.example qa-suite/.env
```

Web and Android want `NEXT_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_URL` and the publishable key. The seed wants `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Point `qa-suite/.env` at a local Supabase (`http://127.0.0.1:54321`) or set `QA_SUPABASE_TEST_PROJECT` before any non-local URL. Cleanup refuses a host that looks like production.

Apply `supabase/migrations` to that project, then load the starter catalog:

```bash
pnpm --filter @ironmacro/db seed:starter -- --dry-run
pnpm --filter @ironmacro/db seed:starter
```

The dry run prints `250 foods, 150 exercises` and does not connect. The real seed upserts on `starter-` slugs, so a second run updates the same rows. The full ExerciseDB and Open Food Facts pull is `pnpm ingest:catalogs`.

```bash
pnpm --filter @ironmacro/web dev
pnpm --filter @ironmacro/mobile dev
```

Web listens on port 3000. Expo prints the Android URL. Production builds:

```bash
pnpm build:web
pnpm build:android-apk
```

## Tests and the Allure report

```bash
pnpm typecheck
pnpm --filter @ironmacro/db test
pnpm --filter @ironmacro/web test
pnpm --filter @ironmacro/web test:e2e
pnpm test:rls
pnpm --filter @ironmacro/mobile test:sync
pnpm --filter @ironmacro/mobile test:session
pnpm --filter @ironmacro/mobile test:oauth
pnpm --filter @ironmacro/mobile test:catalog
pnpm --filter @ironmacro/mobile test:hint
pnpm --filter @ironmacro/mobile test:shell
pnpm --filter @ironmacro/qa-suite test
pnpm --filter @ironmacro/qa-suite test:web
pnpm --filter @ironmacro/qa-suite test:pwa
pnpm --filter @ironmacro/qa-suite test:e2e
pnpm --filter @ironmacro/qa-suite test:android
pnpm --filter @ironmacro/qa-suite report
pnpm docs:sync-qa
```

`report` builds `qa-suite/allure-report` from `qa-suite/allure-results`. `pnpm docs:sync-qa` reads `qa-results/vitest-results.json`, `qa-results/playwright-results.json`, and either `qa-results/maestro-junit.xml` or Allure `*-result.json` files, then rewrites only the badge strip and the coverage table. CI’s QA regression workflow runs the Vitest and RLS job, four Playwright shards plus the desktop PWA spec, and the Maestro suite on an API 34 emulator, then merges those results into one Allure report.

Playwright in `apps/web` uses port 3100 and `IRONMACRO_NEXT_DIST=.next-playwright`. Install the browser once with `pnpm --filter @ironmacro/web exec playwright install chromium`.
