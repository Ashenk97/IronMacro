import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { gzipSync } from "node:zlib";

import { BatchWriter, CATALOG_CHUNK_SIZE, batchInsert, dedupeBySlug } from "./batch-insert.ts";
import { iterateExerciseDb, readExerciseDbFile } from "./exercisedb.ts";
import { streamJsonlFile } from "./jsonl-stream.ts";
import { toExercise, toExerciseDb, toFood, type OpenFoodFactsProduct, type WgerExercise } from "./transform.ts";

const kettlebellSwing: WgerExercise = {
  id: 9,
  category: { name: "Abs" },
  muscles: [{ name_en: "Hamstrings" }, { name_en: "Glutes" }],
  muscles_secondary: [{ name_en: "Quads" }, { name_en: "Hamstrings" }],
  equipment: [{ name: "Kettlebell" }],
  translations: [
    {
      language: 2,
      name: "2 Handed Kettlebell Swing",
      description: "<ol><li>Stand tall.</li><li>Swing.</li></ol>",
      description_source:
        "1. Stand tall.\n2. Swing.",
      aliases: [{ alias: "Russian swing" }, { alias: "2 Handed Kettlebell Swing" }],
      notes: [{ comment: "Drive with the hips." }],
    },
    {
      language: 7,
      name: "Swing com kettlebell",
      aliases: [{ alias: "balanco" }],
    },
  ],
};

describe("toExercise", () => {
  it("maps an English WGER exercise onto master_exercises", () => {
    const row = toExercise(kettlebellSwing);
    assert.ok(row);
    assert.equal(row.slug, "wger-9");
    assert.equal(row.name, "2 Handed Kettlebell Swing");
    assert.deepEqual(row.aliases, ["Russian swing"]);
    assert.equal(row.description, "Abs");
    assert.equal(row.movement_pattern, "core");
    assert.equal(row.mechanic, "compound");
    assert.equal(row.equipment, "Kettlebell");
    assert.deepEqual(row.primary_muscles, ["Hamstrings", "Glutes"]);
    assert.deepEqual(row.secondary_muscles, ["Quads"]);
    assert.equal(row.is_unilateral, false);
    assert.equal(row.default_rep_min, 8);
    assert.equal(row.default_rep_max, 15);
    assert.match(row.instructions ?? "", /Stand tall/);
    assert.match(row.instructions ?? "", /Drive with the hips/);
  });

  it("marks a single-arm exercise unilateral and isolation", () => {
    const row = toExercise({
      id: 4,
      category: { name: "Arms" },
      muscles: [{ name_en: "Biceps" }],
      equipment: [{ name: "Dumbbell" }, { name: "None" }],
      translations: [{ language: 2, name: "Single Arm Curl", description_source: "Curl." }],
    });
    assert.ok(row);
    assert.equal(row.mechanic, "isolation");
    assert.equal(row.movement_pattern, "isolation");
    assert.equal(row.equipment, "Dumbbell");
    assert.equal(row.is_unilateral, true);
  });

  it("skips exercises without an English name", () => {
    assert.equal(
      toExercise({ id: 1, translations: [{ language: 7, name: "Sentadilla" }] }),
      null,
    );
  });
});

describe("toFood", () => {
  it("stores Open Food Facts macros per 100 g", () => {
    const row = toFood({
      code: "6111246721261",
      product_name: "Fromage Blanc Nature",
      brands: "Milky Food Professional",
      nutriments: {
        "energy-kcal_100g": 80.6,
        proteins_100g: 7.3,
        carbohydrates_100g: 6.1,
        fat_100g: 12,
        sugars_100g: 4,
        sodium_100g: 0.1,
      },
    });
    assert.ok(row);
    assert.equal(row.slug, "off-6111246721261");
    assert.equal(row.barcode, "6111246721261");
    assert.equal(row.serving_size, 100);
    assert.equal(row.serving_unit, "g");
    assert.equal(row.calories_kcal, 80.6);
    assert.equal(row.protein_g, 7.3);
    assert.equal(row.carbs_g, 6.1);
    assert.equal(row.fat_g, 12);
    assert.equal(row.fiber_g, 0);
    assert.equal(row.sugar_g, 4);
    assert.equal(row.sodium_mg, 100);
  });

  it("converts kilojoules and salt when kcal and sodium are missing", () => {
    const row = toFood({
      code: "123",
      product_name: "Oats",
      nutriments: {
        "energy-kj_100g": 418.4,
        proteins_100g: 5,
        carbohydrates_100g: 27,
        fat_100g: 3,
        salt_100g: 0.25,
      },
    });
    assert.ok(row);
    assert.equal(row.calories_kcal, 100);
    assert.equal(row.sodium_mg, 100);
  });

  it("skips products that cannot fill the required macro columns", () => {
    assert.equal(toFood({ code: "1", product_name: "Water", nutriments: {} }), null);
    assert.equal(
      toFood({
        code: "2",
        product_name: "Bad",
        nutriments: {
          "energy-kcal_100g": -1,
          proteins_100g: 1,
          carbohydrates_100g: 1,
          fat_100g: 1,
        },
      }),
      null,
    );
  });
});

describe("batchInsert", () => {
  it("writes deduped chunks and keeps the last row for a slug", async () => {
    const batches: { slug: string; name: string }[][] = [];
    const written = await batchInsert(
      [
        { slug: "a", name: "first" },
        { slug: "a", name: "second" },
        { slug: "b", name: "b" },
        { slug: "c", name: "c" },
      ],
      async (batch) => {
        batches.push([...batch]);
      },
      3,
    );
    assert.equal(written, 3);
    assert.deepEqual(batches, [
      [
        { slug: "a", name: "second" },
        { slug: "b", name: "b" },
      ],
      [{ slug: "c", name: "c" }],
    ]);
  });

  it("dedupes a single batch", () => {
    assert.deepEqual(
      dedupeBySlug([
        { slug: "a", n: 1 },
        { slug: "a", n: 2 },
      ]),
      [{ slug: "a", n: 2 }],
    );
  });

  it("flushes catalog rows in chunks of 1000", async () => {
    assert.equal(CATALOG_CHUNK_SIZE, 1000);
    const sizes: number[] = [];
    const writer = new BatchWriter<{ slug: string }>(async (batch) => {
      sizes.push(batch.length);
    }, CATALOG_CHUNK_SIZE);
    for (let index = 0; index < 1001; index += 1) {
      await writer.push({ slug: `row-${index}` });
    }
    await writer.flush();
    assert.deepEqual(sizes, [1000, 1]);
  });
});

describe("toExerciseDb", () => {
  it("maps target body parts, equipment, and the GIF URL", () => {
    const row = toExerciseDb({
      id: "0001",
      name: "3/4 sit-up",
      bodyPart: "waist",
      equipment: "body weight",
      gifUrl: "http://d205bpvrqc9yn1.cloudfront.net/0001.gif",
      target: "abs",
      secondaryMuscles: ["hip flexors", "lower back"],
      instructions: ["Lie flat on your back."],
    });
    assert.ok(row);
    assert.equal(row.slug, "exercisedb-0001");
    assert.equal(row.name, "3/4 Sit-Up");
    assert.equal(row.description, "Waist");
    assert.equal(row.movement_pattern, "core");
    assert.equal(row.mechanic, "compound");
    assert.equal(row.equipment, "Body Weight");
    assert.deepEqual(row.primary_muscles, ["Abs"]);
    assert.deepEqual(row.secondary_muscles, ["Hip Flexors", "Lower Back"]);
    assert.equal(row.gif_url, "https://d205bpvrqc9yn1.cloudfront.net/0001.gif");
    assert.equal(row.instructions, "Lie flat on your back.");
    assert.equal(row.default_rep_min, 8);
    assert.equal(row.default_rep_max, 15);
    assert.equal(row.is_unilateral, false);
  });

  it("maps the current ExerciseDB JSON fields and keeps an https GIF", () => {
    const row = toExerciseDb({
      exerciseId: "EIeI8Vf",
      name: "barbell bench press",
      gifUrl: "https://static.exercisedb.dev/media/EIeI8Vf.gif",
      targetMuscles: ["pectorals"],
      bodyParts: ["chest"],
      equipments: ["barbell"],
      secondaryMuscles: ["triceps", "deltoids"],
      instructions: ["Step:1 Settle onto a bench."],
    });
    assert.ok(row);
    assert.equal(row.slug, "exercisedb-eiei8vf");
    assert.equal(row.name, "Barbell Bench Press");
    assert.deepEqual(row.primary_muscles, ["Pectorals"]);
    assert.deepEqual(row.secondary_muscles, ["Triceps", "Deltoids"]);
    assert.equal(row.equipment, "Barbell");
    assert.equal(row.movement_pattern, "push");
    assert.equal(row.gif_url, "https://static.exercisedb.dev/media/EIeI8Vf.gif");
    assert.equal(row.instructions, "Settle onto a bench.");
  });

  it("treats a single-target exercise as isolation and drops a non-GIF image", () => {
    const row = toExerciseDb({
      exerciseId: "curl1",
      name: "single arm curl",
      targetMuscles: ["biceps"],
      bodyParts: ["upper arms"],
      equipments: ["dumbbell"],
      imageUrl: "curl.png",
    });
    assert.ok(row);
    assert.equal(row.mechanic, "isolation");
    assert.equal(row.is_unilateral, true);
    assert.equal(row.gif_url, null);
    assert.equal(row.movement_pattern, "isolation");
  });

  it("skips a record without a name", () => {
    assert.equal(toExerciseDb({ exerciseId: "x", bodyParts: ["chest"] }), null);
  });
});

describe("ExerciseDB dataset", () => {
  it("follows the after cursor until the last page", async () => {
    const urls: string[] = [];
    const pages = [
      {
        success: true,
        meta: { hasNextPage: true, nextCursor: "cursor-1" },
        data: [{ exerciseId: "a", name: "squat" }],
      },
      {
        success: true,
        meta: { hasNextPage: false, nextCursor: null },
        data: [{ exerciseId: "b", name: "curl" }],
      },
    ];
    const fetchImpl: typeof fetch = async (input) => {
      urls.push(String(input));
      const page = pages[urls.length - 1];
      return new Response(JSON.stringify(page), { status: 200 });
    };

    const rows = [];
    for await (const row of iterateExerciseDb(fetchImpl)) rows.push(row);
    assert.equal(rows.length, 2);
    assert.match(urls[0] ?? "", /limit=100/);
    assert.match(urls[1] ?? "", /after=cursor-1/);
  });

  it("reads a local data array", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ironmacro-exercises-"));
    const file = join(dir, "exercises.json");
    try {
      writeFileSync(file, JSON.stringify({ data: [{ exerciseId: "a", name: "Squat" }] }));
      const rows = await readExerciseDbFile(file);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.name, "Squat");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("streamJsonlFile", () => {
  it("parses a JSONL dump from a file stream, including a gzip dump", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ironmacro-jsonl-"));
    const jsonl = join(dir, "foods.jsonl");
    const gzip = join(dir, "foods.jsonl.gz");
    const oats = foodLine("1", "Oats", 389, 13.2, 66.3, 6.9);
    const milk = foodLine("2", "Milk", 61, 3.2, 4.8, 3.3);
    const text = `${oats}\r\n\n{\n${milk}`;
    try {
      writeFileSync(jsonl, text);
      writeFileSync(gzip, gzipSync(Buffer.from(text)));

      const plain = await collectJsonl(jsonl);
      const compressed = await collectJsonl(gzip, 8);
      assert.equal(plain.malformed, 1);
      assert.equal(compressed.malformed, 1);
      assert.equal(plain.foods[0]?.calories_kcal, 389);
      assert.equal(plain.foods[0]?.protein_g, 13.2);
      assert.equal(plain.foods[0]?.carbs_g, 66.3);
      assert.equal(plain.foods[0]?.fat_g, 6.9);
      assert.equal(plain.foods[1]?.name, "Milk");
      assert.deepEqual(
        compressed.foods.map((food) => food?.slug),
        plain.foods.map((food) => food?.slug),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("feeds mapped foods to the chunk writer", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ironmacro-chunks-"));
    const jsonl = join(dir, "foods.jsonl");
    try {
      const lines = [1, 2, 3, 4, 5].map((index) => foodLine(String(index), `Food ${index}`, 100, 10, 10, 1));
      writeFileSync(jsonl, `${lines.join("\n")}\n`);
      const sizes: number[] = [];
      const writer = new BatchWriter(async (batch) => {
        sizes.push(batch.length);
      }, 2);
      for await (const item of streamJsonlFile(jsonl)) {
        assert.equal(item.ok, true);
        if (!item.ok) continue;
        const row = toFood(item.value as OpenFoodFactsProduct);
        assert.ok(row);
        await writer.push(row);
      }
      await writer.flush();
      assert.deepEqual(sizes, [2, 2, 1]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

function foodLine(
  code: string,
  name: string,
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
): string {
  return JSON.stringify({
    code,
    product_name: name,
    nutriments: {
      "energy-kcal_100g": calories,
      proteins_100g: protein,
      carbohydrates_100g: carbs,
      fat_100g: fat,
    },
  });
}

async function collectJsonl(filePath: string, highWaterMark?: number) {
  const foods: ReturnType<typeof toFood>[] = [];
  let malformed = 0;
  for await (const item of streamJsonlFile(filePath, highWaterMark)) {
    if (!item.ok) {
      malformed += 1;
      continue;
    }
    foods.push(toFood(item.value as OpenFoodFactsProduct));
  }
  return { foods, malformed };
}
