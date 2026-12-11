import assert from "node:assert/strict";
import test from "node:test";

import type { IronMacroClient } from "../src/client.ts";
import { starterFoods } from "../seed-starter.ts";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  HYPERTROPHY_PPL_DAYS,
  HYPERTROPHY_PPL_NAME,
  HYPERTROPHY_PPL_SLUG,
  HYPERTROPHY_RPE,
  formatStarterStatus,
  getStarterTemplateCounts,
  importStarterTemplates,
  matchByName,
  purgeStarterTemplates,
  starterRemovalNames,
  visibleStarterCounts,
  OVERNIGHT_OATS_BATCH_TOTALS,
  OVERNIGHT_OATS_JARS,
  OVERNIGHT_OATS_NAME,
  OVERNIGHT_OATS_PER_JAR,
  OVERNIGHT_OATS_PER_JAR_TOTALS,
} from "../starter-templates.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";

const SEEDED_EXERCISES = [
  ["Incline Dumbbell Bench Press (DB)", 11],
  ["Dumbbell Shoulder Press (DB)", 12],
  ["Cable Chest Fly", 13],
  ["Dumbbell Front Raise (DB)", 14],
  ["Cable Overhead Triceps Extension", 15],
  ["One-Arm Dumbbell Row (DB)", 21],
  ["Cable Lat Pulldown", 22],
  ["Cable Seated Row", 23],
  ["Cable Face Pull", 24],
  ["Incline Dumbbell Curl (DB)", 25],
  ["Barbell Back Squat", 31],
  ["Barbell Romanian Deadlift", 32],
  ["Machine Leg Extension", 33],
  ["Machine Leg Curl", 34],
  ["Barbell Standing Calf Raise", 35],
] as const;

const SEEDED_FOODS = [
  ["Rolled oats", 101],
  ["Whole milk", 102],
  ["Greek yogurt", 103],
  ["Chia seeds", 104],
  ["Flax seeds", 105],
  ["Peanut butter", 106],
  ["Honey", 107],
  ["Honeydew", 108],
] as const;

interface StoredRow {
  id: number;
  [key: string]: unknown;
}

function fakeClient(options?: { exercises?: readonly (readonly [string, number])[] }) {
  const tables: Record<string, StoredRow[]> = {
    workout_templates: [],
    user_recipes: [],
  };
  let seq = 1;
  const exercises = (options?.exercises ?? SEEDED_EXERCISES).map(([name, id]) => ({ id, name }));
  const foods = SEEDED_FOODS.map(([name, id]) => ({ id, name }));

  function from(table: string) {
    const state: {
      op: "select" | "insert" | "update" | "delete";
      filters: [string, unknown][];
      payload: Record<string, unknown> | null;
      single: boolean;
      head: boolean;
    } = { op: "select", filters: [], payload: null, single: false, head: false };

    const query = {
      select(_columns?: string, options?: { head?: boolean }) {
        state.head = options?.head === true;
        return query;
      },
      in(column: string, values: readonly string[]) {
        state.filters.push([column, values]);
        return query;
      },
      eq(column: string, value: unknown) {
        state.filters.push([column, value]);
        return query;
      },
      maybeSingle() {
        state.single = true;
        return query;
      },
      insert(row: Record<string, unknown>) {
        state.op = "insert";
        state.payload = row;
        return query;
      },
      update(row: Record<string, unknown>) {
        state.op = "update";
        state.payload = row;
        return query;
      },
      delete() {
        state.op = "delete";
        return query;
      },
      then(resolve: (value: { data: unknown; error: null; count: number | null }) => void) {
        resolve(run());
      },
    };

    function matches(row: StoredRow) {
      return state.filters.every(([column, value]) => {
        if (Array.isArray(value)) return value.includes(row[column]);
        return row[column] === value;
      });
    }

    function run() {
      if (table === "master_exercises" || table === "master_foods") {
        const rows = table === "master_exercises" ? exercises : foods;
        return { data: rows.filter((row) => matches(row)), error: null, count: rows.filter((row) => matches(row)).length };
      }
      const bucket = tables[table] ?? [];
      if (state.op === "insert" && state.payload) {
        bucket.push({ ...state.payload, id: seq++ });
        tables[table] = bucket;
        return { data: null, error: null, count: null };
      }
      if (state.op === "update" && state.payload) {
        for (const row of bucket.filter((row) => matches(row))) {
          Object.assign(row, state.payload);
        }
        return { data: null, error: null, count: null };
      }
      if (state.op === "delete") {
        const kept = bucket.filter((row) => !matches(row));
        tables[table] = kept;
        return { data: null, error: null, count: bucket.length - kept.length };
      }
      const hits = bucket.filter((row) => matches(row));
      return {
        data: state.head ? null : state.single ? (hits[0] ?? null) : hits,
        error: null,
        count: hits.length,
      };
    }

    return query;
  }

  return {
    client: { from } as unknown as IronMacroClient,
    tables,
  };
}

test("hypertrophy days stay inside 3–4 sets, 8–15 reps, and RPE 8", () => {
  assert.deepEqual(
    HYPERTROPHY_PPL_DAYS.map((day) => day.name),
    ["Push", "Pull", "Legs"],
  );
  const names = HYPERTROPHY_PPL_DAYS.flatMap((day) => day.exercises.map((exercise) => exercise.name));
  assert.deepEqual(names, [
    "Incline Dumbbell Press",
    "Dumbbell Overhead Press",
    "Cable Chest Fly",
    "Barbell Front Raise",
    "Overhead Cable Tricep Extension",
    "One-Arm Dumbbell Row",
    "Wide-Grip Lat Pulldown",
    "Seated Cable Row",
    "Face Pull",
    "Incline Dumbbell Curl",
    "Barbell Back Squat",
    "Romanian Deadlift",
    "Leg Extension",
    "Seated Leg Curl",
    "Standing Calf Raise",
  ]);
  for (const exercise of HYPERTROPHY_PPL_DAYS.flatMap((day) => day.exercises)) {
    assert.ok(exercise.sets === 3 || exercise.sets === 4);
    assert.ok(exercise.repMin >= 8 && exercise.repMax <= 15);
    assert.ok(exercise.repMin <= exercise.repMax);
    assert.equal(exercise.rpe, HYPERTROPHY_RPE);
    assert.equal(exercise.catalogNames[0], exercise.name);
  }
});

test("overnight oats totals are the rounded per-jar and 5-jar batches", () => {
  assert.equal(OVERNIGHT_OATS_PER_JAR.length, 7);
  assert.deepEqual(
    OVERNIGHT_OATS_PER_JAR.map((item) => [item.name, item.amount, item.unit]),
    [
      ["Rolled Oats", 50, "g"],
      ["Whole Milk", 120, "ml"],
      ["Greek Yogurt", 60, "g"],
      ["Chia Seeds", 8, "g"],
      ["Flax Seeds", 8, "g"],
      ["Peanut Butter", 15, "g"],
      ["Honey", 5, "g"],
    ],
  );
  assert.deepEqual(OVERNIGHT_OATS_PER_JAR_TOTALS, {
    calories: 488.1,
    protein: 24.9,
    carbs: 53.86,
    fat: 20.91,
    fiber: 11.14,
  });
  assert.deepEqual(OVERNIGHT_OATS_BATCH_TOTALS, {
    calories: 2440.5,
    protein: 124.54,
    carbs: 269.28,
    fat: 104.58,
    fiber: 55.73,
  });
  const foods = starterFoods();
  for (const item of OVERNIGHT_OATS_PER_JAR) {
    const seeded = foods.find((food) => item.catalogNames.includes(food.name));
    assert.ok(seeded, item.name);
    assert.equal(seeded.serving_size, 100);
    assert.equal(seeded.serving_unit, item.unit);
  }
});

test("name matching is exact and keeps the lowest id", () => {
  const honey = matchByName(
    [
      { id: 9, name: "Honeydew" },
      { id: 4, name: "Honey" },
      { id: 2, name: "honey" },
    ],
    ["Honey"],
  );
  assert.equal(honey?.id, 2);
  assert.equal(
    matchByName(
      [{ id: 1, name: "Honeydew" }],
      ["Honey"],
    ),
    undefined,
  );
});

test("import writes one starter template and one recipe, then updates them", async () => {
  const db = fakeClient();
  const first = await importStarterTemplates(db.client, USER_ID);
  assert.deepEqual(first, { workoutTemplate: "inserted", recipe: "inserted" });
  assert.equal(db.tables.workout_templates.length, 1);
  assert.equal(db.tables.user_recipes.length, 1);

  const template = db.tables.workout_templates[0];
  assert.equal(template?.slug, HYPERTROPHY_PPL_SLUG);
  assert.equal(template?.name, HYPERTROPHY_PPL_NAME);
  assert.equal(template?.is_starter_template, true);
  assert.equal(template?.profile_id, USER_ID);
  const days = template?.days as { name: string; exercises: { master_exercise_id: number; sets: number }[] }[];
  assert.deepEqual(
    days.map((day) => day.name),
    ["Push", "Pull", "Legs"],
  );
  assert.equal(days[0]?.exercises[0]?.master_exercise_id, 11);
  assert.equal(days[0]?.exercises[0]?.sets, 4);
  assert.equal(days[2]?.exercises[4]?.master_exercise_id, 35);

  const recipe = db.tables.user_recipes[0];
  assert.equal(recipe?.name, OVERNIGHT_OATS_NAME);
  assert.equal(recipe?.portions, OVERNIGHT_OATS_JARS);
  assert.equal(recipe?.is_starter_template, true);
  assert.equal(recipe?.calories_kcal, 2440.5);
  const ingredients = recipe?.ingredients as { food_id: number; amount: number; unit: string }[];
  assert.deepEqual(
    ingredients.map((item) => [item.food_id, item.amount, item.unit]),
    [
      [101, 250, "g"],
      [102, 600, "ml"],
      [103, 300, "g"],
      [104, 40, "g"],
      [105, 40, "g"],
      [106, 75, "g"],
      [107, 25, "g"],
    ],
  );

  const second = await importStarterTemplates(db.client, USER_ID);
  assert.deepEqual(second, { workoutTemplate: "updated", recipe: "updated" });
  assert.equal(db.tables.workout_templates.length, 1);
  assert.equal(db.tables.user_recipes.length, 1);
  assert.equal(db.tables.workout_templates[0]?.id, template?.id);
  assert.equal(db.tables.user_recipes[0]?.id, recipe?.id);
});

test("options skip a dataset and a missing catalog name writes nothing", async () => {
  const splitOnly = fakeClient();
  const skipped = await importStarterTemplates(splitOnly.client, USER_ID, { recipe: false });
  assert.deepEqual(skipped, { workoutTemplate: "inserted", recipe: "skipped" });
  assert.equal(splitOnly.tables.user_recipes.length, 0);

  const missing = fakeClient({ exercises: SEEDED_EXERCISES.slice(1) });
  await assert.rejects(
    () => importStarterTemplates(missing.client, USER_ID, { recipe: false }),
    /Missing master_exercises: Incline Dumbbell Press/,
  );
  assert.equal(missing.tables.workout_templates.length, 0);
});

test("a hand-entered row with the starter slug is left in place", async () => {
  const db = fakeClient();
  db.tables.workout_templates.push({
    id: 50,
    profile_id: USER_ID,
    slug: HYPERTROPHY_PPL_SLUG,
    name: "My split",
    is_starter_template: false,
    days: [],
  });
  await assert.rejects(
    () => importStarterTemplates(db.client, USER_ID, { recipe: false }),
    /already belongs to this profile/,
  );
  assert.equal(db.tables.workout_templates.length, 1);
  assert.equal(db.tables.workout_templates[0]?.name, "My split");
});

test("counts and purge remove only this profile's starter rows", async () => {
  const db = fakeClient();
  const other = "22222222-2222-4222-8222-222222222222";
  db.tables.workout_templates.push(
    { id: 1, profile_id: USER_ID, slug: "hypertrophy-ppl", is_starter_template: true },
    { id: 2, profile_id: USER_ID, slug: "extra-starter", is_starter_template: true },
    { id: 3, profile_id: USER_ID, slug: "my-split", is_starter_template: false },
    { id: 4, profile_id: other, slug: "hypertrophy-ppl", is_starter_template: true },
  );
  db.tables.user_recipes.push(
    { id: 11, profile_id: USER_ID, name: "5-Jar Overnight Oats Base", is_starter_template: true },
    { id: 12, profile_id: USER_ID, name: "Chicken rice", is_starter_template: false },
    { id: 13, profile_id: other, name: "5-Jar Overnight Oats Base", is_starter_template: true },
  );
  db.tables.workout_logs = [{ id: 21, profile_id: USER_ID, template_id: 1 }];
  db.tables.meal_logs = [{ id: 31, profile_id: USER_ID, recipe_id: 11 }];

  assert.deepEqual(await getStarterTemplateCounts(db.client, USER_ID), {
    templatesCount: 2,
    recipesCount: 1,
  });

  const purged = await purgeStarterTemplates(db.client, USER_ID);
  assert.deepEqual(purged, { removed: 3, templatesRemoved: 2, recipesRemoved: 1 });
  assert.deepEqual(
    db.tables.workout_templates.map((row) => row.id),
    [3, 4],
  );
  assert.equal(db.tables.workout_templates.find((row) => row.id === 3)?.is_starter_template, false);
  assert.deepEqual(
    db.tables.user_recipes.map((row) => row.id),
    [12, 13],
  );
  assert.deepEqual(db.tables.workout_logs, [{ id: 21, profile_id: USER_ID, template_id: 1 }]);
  assert.deepEqual(db.tables.meal_logs, [{ id: 31, profile_id: USER_ID, recipe_id: 11 }]);
  assert.deepEqual(await getStarterTemplateCounts(db.client, USER_ID), {
    templatesCount: 0,
    recipesCount: 0,
  });
  assert.deepEqual(await purgeStarterTemplates(db.client, USER_ID), {
    removed: 0,
    templatesRemoved: 0,
    recipesRemoved: 0,
  });
});

test("the starter readout names one split and one recipe, and a purge hides both", () => {
  assert.equal(formatStarterStatus({ templatesCount: 0, recipesCount: 0 }), "CLEAN");
  assert.equal(formatStarterStatus({ templatesCount: 1, recipesCount: 1 }), "1 SPLIT · 1 RECIPE ACTIVE");
  assert.equal(formatStarterStatus({ templatesCount: 2, recipesCount: 0 }), "2 SPLITS · 0 RECIPES ACTIVE");
  assert.deepEqual(
    visibleStarterCounts({ templatesCount: 2, recipesCount: 0 }, { split: true, recipe: true }, false),
    { templatesCount: 2, recipesCount: 1 },
  );
  assert.deepEqual(
    visibleStarterCounts({ templatesCount: 2, recipesCount: 1 }, { split: true, recipe: true }, true),
    { templatesCount: 0, recipesCount: 0 },
  );
  assert.deepEqual(
    starterRemovalNames(
      { templates: [{ name: "Hypertrophy Push/Pull/Legs" }], recipes: [{ name: "Chicken rice" }] },
      { splitName: "Hypertrophy Push/Pull/Legs", recipeName: "5-Jar Overnight Oats Base" },
    ),
    ["Hypertrophy Push/Pull/Legs", "Chicken rice", "5-Jar Overnight Oats Base"],
  );
});

test("log foreign keys use ON DELETE SET NULL", () => {
  const sql = readFileSync(
    fileURLToPath(new URL("../../../supabase/migrations/20261212001000_starter_template_cleanup.sql", import.meta.url)),
    "utf8",
  );
  assert.match(sql, /workout_logs_template_id_fkey[\s\S]*on delete set null/i);
  assert.match(sql, /meal_logs_recipe_id_fkey[\s\S]*on delete set null/i);
  assert.doesNotMatch(sql, /on delete cascade/i);
});
