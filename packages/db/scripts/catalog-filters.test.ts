import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyExerciseFilters, catalogRequestPlan, equipmentValues } from "../src/catalog-filters.ts";
import { queryFilteredCatalog, type CatalogQuerySource } from "../src/catalog-query.ts";

describe("catalog filter queries", () => {
  it("uses .eq() for one equipment value and .in() for several", () => {
    const calls: string[] = [];
    applyExerciseFilters(recorder(calls), { muscles: [], equipment: ["barbell"] });
    assert.deepEqual(calls, ["eq:equipment:Barbell"]);

    calls.length = 0;
    applyExerciseFilters(recorder(calls), { muscles: ["chest"], equipment: ["barbell", "dumbbell"] });
    assert.deepEqual(calls, [
      "in:equipment:Barbell|Dumbbell",
      "overlaps:primary_muscles:Pectorals|Chest|Pectoralis Major",
    ]);
    assert.deepEqual(equipmentValues(["bodyweight"]), ["Bodyweight", "Body Weight"]);
  });

  it("chains brand and recipe filters from the active food types", async () => {
    const calls: string[] = [];
    const branded = await queryFilteredCatalog(recordingSource(calls), {
      text: "",
      scope: "all",
      muscles: [],
      equipment: ["cable"],
      foodTypes: ["branded", "recipe"],
      userId: "user-1",
      cachedRaw: true,
    });

    assert.deepEqual(branded.exercises, []);
    assert.equal(branded.foods?.[0]?.name, "Protein bar");
    assert.equal(branded.foods?.[0]?.detail, "Iron · 60 g · 220 kcal · 20 g protein");
    assert.equal(branded.recipes?.[0]?.name, "Overnight oats");
    assert.deepEqual(calls, [
      "master_exercises.select",
      "eq:equipment:Cable",
      "master_foods.select",
      "not:brand:is:null",
      "user_recipes.select",
      "eq:profile_id:user-1",
    ]);
  });

  it("keeps a cached raw search on the device until a server filter is selected", () => {
    assert.deepEqual(
      catalogRequestPlan({
        text: "oats",
        scope: "all",
        muscles: [],
        equipment: [],
        foodTypes: [],
        cachedRaw: true,
      }),
      { exercises: false, foods: false, recipes: false, brand: "any" },
    );
    assert.equal(
      catalogRequestPlan({
        text: "",
        scope: "ingredient",
        muscles: ["legs"],
        equipment: [],
        foodTypes: ["raw"],
        cachedRaw: false,
      }).brand,
      "raw",
    );
  });
});

function recordingSource(calls: string[]): CatalogQuerySource {
  return {
    from(table: string) {
      return {
        select() {
          calls.push(`${table}.select`);
          return recorder(calls, table);
        },
      };
    },
  } as unknown as CatalogQuerySource;
}

function recorder(calls: string[], table = "") {
  const query = {
    eq(column: string, value: string) {
      calls.push(`eq:${column}:${value}`);
      return query;
    },
    in(column: string, values: readonly string[]) {
      calls.push(`in:${column}:${values.join("|")}`);
      return query;
    },
    overlaps(column: string, values: readonly string[]) {
      calls.push(`overlaps:${column}:${values.join("|")}`);
      return query;
    },
    is(column: string, value: null) {
      calls.push(`is:${column}:${String(value)}`);
      return query;
    },
    not(column: string, operator: "is", value: null) {
      calls.push(`not:${column}:${operator}:${String(value)}`);
      return query;
    },
    ilike() {
      return query;
    },
    order() {
      return query;
    },
    range() {
      if (table === "master_foods") {
        return Promise.resolve({
          data: [
            {
              id: 4,
              name: "Protein bar",
              brand: "Iron",
              serving_size: 60,
              serving_unit: "g",
              calories_kcal: 220,
              protein_g: 20,
            },
          ],
          error: null,
        });
      }
      if (table === "user_recipes") {
        return Promise.resolve({
          data: [{ id: 8, name: "Overnight oats", portions: 2, calories_kcal: 540, protein_g: 24 }],
          error: null,
        });
      }
      return Promise.resolve({ data: [], error: null });
    },
  };
  return query;
}
