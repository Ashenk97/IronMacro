import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { collectBarcodedFoods, collectExercises, collectIngredients, normalizeIngredient } from "./remote.ts";
import { openCatalogStore } from "./store.ts";
import { CATALOG_CACHE_LIMIT } from "./types.ts";
import type { SqlExecutor, SqlValue } from "../workout-sync/store.ts";

test("the on-device catalog keeps 5000 exercises and 5000 raw ingredients", () => {
  assert.equal(CATALOG_CACHE_LIMIT, 5000);
});

test("search reads exercises and raw ingredients from the local database", async () => {
  const store = await memoryCatalog();
  await store.replaceExercises([
    { id: 1, name: "Back Squat", equipment: "Barbell", primaryMuscles: ["Quadriceps", "Glutes"] },
    { id: 2, name: "Bench Press", equipment: "Barbell", primaryMuscles: ["Pectorals"] },
    { id: 3, name: "100% Curl", equipment: "Dumbbell", primaryMuscles: ["Biceps"] },
  ]);
  await store.replaceIngredients([
    {
      id: 11,
      name: "Rolled oats",
      servingSize: 100,
      servingUnit: "g",
      calories: 389,
      protein: 13.2,
      carbs: 66.3,
      fat: 6.9,
    },
    {
      id: 12,
      name: "Whole milk",
      servingSize: 100,
      servingUnit: "g",
      calories: 61,
      protein: 3.2,
      carbs: 4.8,
      fat: 3.3,
    },
  ]);

  const squats = await store.search("back squat", "all");
  assert.deepEqual(squats.map((hit) => hit.name), ["Back Squat"]);
  assert.equal(squats[0]?.detail, "Barbell · Quadriceps · Glutes");

  const oats = await store.search("oats", "ingredient");
  assert.deepEqual(oats.map((hit) => hit.name), ["Rolled oats"]);
  assert.equal(oats[0]?.detail, "100 g · 389 kcal · 13.2 g protein");

  const exercises = await store.search("barbell", "exercise");
  assert.deepEqual(
    exercises.map((hit) => hit.name),
    ["Back Squat", "Bench Press"],
  );

  const literalPercent = await store.search("%", "exercise");
  assert.deepEqual(literalPercent.map((hit) => hit.name), ["100% Curl"]);

  const replaced = await store.replaceExercises(
    [{ id: 9, name: "Romanian Deadlift", equipment: null, primaryMuscles: ["Hamstrings"] }],
    2,
  );
  assert.equal(replaced, 1);
  assert.deepEqual(
    (await store.search("", "exercise")).map((hit) => hit.name),
    ["Romanian Deadlift"],
  );
});

test("muscle, equipment, and food type filters narrow the on-device catalog", async () => {
  const store = await memoryCatalog();
  await store.replaceExercises([
    { id: 1, name: "Back Squat", equipment: "Barbell", primaryMuscles: ["Quadriceps", "Glutes"] },
    { id: 2, name: "Bench Press", equipment: "Barbell", primaryMuscles: ["Pectorals"] },
    { id: 3, name: "Push Up", equipment: "Body Weight", primaryMuscles: ["Chest"] },
  ]);
  await store.replaceIngredients([
    {
      id: 11,
      name: "Rolled oats",
      servingSize: 100,
      servingUnit: "g",
      calories: 389,
      protein: 13.2,
      carbs: 66.3,
      fat: 6.9,
    },
  ]);

  assert.deepEqual(
    (await store.search("", "all", { muscles: ["chest"], equipment: [], foodTypes: [] })).map((hit) => hit.name),
    ["Bench Press", "Push Up", "Rolled oats"],
  );
  assert.deepEqual(
    (
      await store.search("", "exercise", { muscles: ["chest"], equipment: ["barbell"], foodTypes: [] })
    ).map((hit) => hit.name),
    ["Bench Press"],
  );
  assert.deepEqual(
    (await store.search("", "exercise", { muscles: [], equipment: ["bodyweight"], foodTypes: [] })).map(
      (hit) => hit.name,
    ),
    ["Push Up"],
  );
  assert.deepEqual(
    (await store.search("", "ingredient", { muscles: [], equipment: [], foodTypes: ["branded"] })).map(
      (hit) => hit.name,
    ),
    [],
  );
  assert.deepEqual(
    (await store.search("", "ingredient", { muscles: [], equipment: [], foodTypes: ["raw"] })).map((hit) => hit.name),
    ["Rolled oats"],
  );
});

test("a refresh keeps only the first 5000 rows passed into the cache", async () => {
  const store = await memoryCatalog();
  const rows = Array.from({ length: 5001 }, (_, index) => ({
    id: index + 1,
    name: `Exercise ${String(index + 1).padStart(4, "0")}`,
    equipment: null,
    primaryMuscles: [] as string[],
  }));
  assert.equal(await store.replaceExercises(rows), 5000);
  const counts = await store.counts();
  assert.equal(counts.exercises, 5000);
  assert.equal(counts.ingredients, 0);
  const saved = await store.search("exercise 5001", "exercise");
  assert.deepEqual(saved, []);
});

test("exercise and ingredient downloads stop at 5000 rows", async () => {
  const exercisePages = [
    [{ id: 1, name: "Squat", equipment: "Barbell", primary_muscles: ["Quads"] }],
    [{ id: 2, name: "Curl", equipment: "Dumbbell", primary_muscles: ["Biceps"] }],
    [{ id: 3, name: "Press", equipment: "Barbell", primary_muscles: ["Chest"] }],
    [{ id: 4, name: "Row", equipment: "Cable", primary_muscles: ["Back"] }],
  ];
  let exerciseRequests = 0;
  const exercises = await collectExercises(
    {
      from(table) {
        assert.equal(table, "master_exercises");
        return {
          select() {
            return {
              order() {
                return {
                  range(from: number) {
                    exerciseRequests += 1;
                    const page = exercisePages[from] ?? [];
                    return Promise.resolve({ data: page, error: null });
                  },
                };
              },
            };
          },
        };
      },
      fromFood() {
        throw new Error("foods were not requested");
      },
    } as unknown as Parameters<typeof collectExercises>[0],
    { pageSize: 1, limit: 3 },
  );
  assert.equal(exercises.length, 3);
  assert.equal(exerciseRequests, 3);
  assert.equal(exercises[2]?.name, "Press");

  const ingredientCalls: number[] = [];
  const ingredients = await collectIngredients(
    {
      from(table) {
        assert.equal(table, "master_foods");
        return {
          select() {
            return {
              is(column: string, value: null) {
                assert.equal(column, "brand");
                assert.equal(value, null);
                return {
                  order() {
                    return {
                      range(from: number) {
                        ingredientCalls.push(from);
                        const page =
                          from === 0
                            ? [
                                { id: 1, name: "Oats", brand: null, serving_size: 100, serving_unit: "g", calories_kcal: 389, protein_g: 13, carbs_g: 66, fat_g: 7 },
                                { id: 2, name: "Yogurt", brand: "Brand", serving_size: 100, serving_unit: "g", calories_kcal: 97, protein_g: 9, carbs_g: 4, fat_g: 5 },
                              ]
                            : [
                                { id: 3, name: "Milk", brand: null, serving_size: 100, serving_unit: "g", calories_kcal: 61, protein_g: 3, carbs_g: 5, fat_g: 3 },
                              ];
                        return Promise.resolve({ data: page, error: null });
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    } as unknown as Parameters<typeof collectIngredients>[0],
    { pageSize: 2, limit: 2 },
  );
  assert.deepEqual(ingredientCalls, [0, 2]);
  assert.deepEqual(
    ingredients.map((row) => row.name),
    ["Oats", "Milk"],
  );
  assert.equal(
    normalizeIngredient({
      id: 9,
      name: "Packaged bar",
      brand: "Brand",
      serving_size: 40,
      serving_unit: "g",
      calories_kcal: 200,
      protein_g: 10,
      carbs_g: 20,
      fat_g: 8,
    }),
    null,
  );
});

test("barcode foods stay in their own index and match UPC-A or EAN-13", async () => {
  const store = await memoryCatalog();
  const written = await store.replaceBarcodes([
    {
      id: 4,
      barcode: " 012345678905 ",
      name: "Greek yogurt",
      brand: "Olympia",
      servingSize: 150,
      servingUnit: "g",
      calories: 130,
      protein: 15,
      carbs: 6,
      fat: 4,
    },
    {
      id: 5,
      barcode: "not-a-code",
      name: "Skipped",
      brand: null,
      servingSize: 1,
      servingUnit: "g",
      calories: 1,
      protein: 0,
      carbs: 0,
      fat: 0,
    },
  ]);
  assert.equal(written, 1);
  const byUpc = await store.findByBarcode("012345678905");
  const byEan = await store.findByBarcode("0012345678905");
  assert.equal(byUpc?.name, "Greek yogurt");
  assert.equal(byUpc?.brand, "Olympia");
  assert.equal(byEan?.id, 4);
  assert.equal(await store.findByBarcode("999"), null);

  await store.upsertBarcode({
    id: 9,
    barcode: "1234567890128",
    name: "Oat milk",
    brand: null,
    servingSize: 240,
    servingUnit: "ml",
    calories: 120,
    protein: 3,
    carbs: 16,
    fat: 5,
  });
  const milk = await store.findByBarcode("1234567890128");
  assert.equal(milk?.brand, null);
  assert.equal(milk?.name, "Oat milk");
  const stillThere = await store.findByBarcode("012345678905");
  assert.equal(stillThere?.id, 4);
});

test("the barcode download keeps branded foods and drops rows without a code", async () => {
  const foods = await collectBarcodedFoods(
    {
      from() {
        return {
          select() {
            return {
              not(column: string, operator: string, value: null) {
                assert.equal(column, "barcode");
                assert.equal(operator, "is");
                assert.equal(value, null);
                return {
                  order() {
                    return {
                      range() {
                        return Promise.resolve({
                          data: [
                            {
                              id: 4,
                              name: "Greek yogurt",
                              brand: "Olympia",
                              barcode: "012345678905",
                              serving_size: 150,
                              serving_unit: "g",
                              calories_kcal: 130,
                              protein_g: 15,
                              carbs_g: 6,
                              fat_g: 4,
                            },
                            {
                              id: 1,
                              name: "Oats",
                              brand: null,
                              barcode: null,
                              serving_size: 100,
                              serving_unit: "g",
                              calories_kcal: 389,
                              protein_g: 13,
                              carbs_g: 66,
                              fat_g: 7,
                            },
                          ],
                          error: null,
                        });
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    },
    { pageSize: 50, limit: 10 },
  );
  assert.deepEqual(
    foods.map((food) => food.name),
    ["Greek yogurt"],
  );
  assert.equal(foods[0]?.brand, "Olympia");
});

async function memoryCatalog() {
  return openCatalogStore(nodeSql(new DatabaseSync(":memory:")));
}

function nodeSql(db: DatabaseSync): SqlExecutor {
  return {
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      const result = db.prepare(sql).run(...values(params));
      return { lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async all<T>(sql: string, params: readonly SqlValue[] = []) {
      return db.prepare(sql).all(...values(params)) as T[];
    },
    async transaction<T>(work: () => Promise<T>) {
      db.exec("begin");
      try {
        const value = await work();
        db.exec("commit");
        return value;
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
  };
}

function values(params: readonly SqlValue[]): SqlValue[] {
  return [...params];
}
