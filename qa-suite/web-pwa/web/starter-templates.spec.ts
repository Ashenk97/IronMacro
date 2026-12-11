import type { Page } from "@playwright/test";

import { expect, test } from "../evidence.ts";
import { qaAppOrigin, qaSupabaseUrl, qaUserId } from "../origin.ts";
import { createStarterLibrary, installStarterBackend, type StarterLibrary } from "./starter-backend.ts";

const libraries = new WeakMap<Page, StarterLibrary>();

test.beforeEach(async ({ page }) => {
  const library = createStarterLibrary();
  libraries.set(page, library);
  await installStarterBackend(page, library);
  await page.context().addCookies([
    {
      name: "sb-127-auth-token",
      value: JSON.stringify({
        access_token: "qa-access-token",
        refresh_token: "qa-refresh-token",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: 2_000_000_000,
        user: { id: qaUserId, aud: "authenticated", role: "authenticated", email: "alex@example.com" },
      }),
      url: qaAppOrigin,
      httpOnly: false,
      sameSite: "Lax",
    },
  ]);
});

test("finishing the spotlight opens the importer and a second import does not duplicate rows", async ({ page }) => {
  test.setTimeout(90_000);
  const library = libraries.get(page);
  if (!library) throw new Error("starter library was not installed");

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Quick log" })).toBeVisible();
  for (let step = 0; step < 5; step += 1) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }

  const dialog = page.getByRole("dialog", { name: "Starter templates" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: /HYPERTROPHY PPL SPLIT/ })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("button", { name: /5-JAR BATCH MEAL PREP/ })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText("3 DAYS · 15 MOVEMENTS · 8–15 REPS")).toBeVisible();
  await expect(dialog.getByText("5 JARS · OVERNIGHT OATS · PER-JAR MACROS")).toBeVisible();

  await dialog.getByRole("button", { name: "IMPORT SELECTED TEMPLATES" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("STARTER TEMPLATES LOADED")).toBeVisible();
  await expect.poll(() => library.templateInserts).toBe(1);
  await expect.poll(() => library.recipeInserts).toBe(1);

  await page.getByRole("link", { name: "Open batch prep" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("textbox", { name: "Rolled Oats per jar" })).toHaveValue("50");
  await expect(page.getByRole("textbox", { name: "Whole Milk per jar" })).toHaveValue("120");
  await expect(page.getByRole("textbox", { name: "Honey per jar" })).toHaveValue("5");
  await expect(page.getByLabel("Batch multiplier")).toHaveAttribute("aria-valuenow", "5");
  await expect(page.getByRole("textbox", { name: /per jar/ })).toHaveCount(7);

  const split = await readSplit(page);
  expect(split.days).toHaveLength(3);
  expect(split.days.flatMap((day) => day.exercises)).toHaveLength(15);
  expect(split.days[0]?.exercises[0]?.name).toBe("Incline Dumbbell Press");

  await page.goto("/#tutorials");
  await page.getByRole("button", { name: "LOAD STARTER TEMPLATES" }).click();
  await page
    .getByRole("dialog", { name: "Starter templates" })
    .getByRole("button", { name: "IMPORT SELECTED TEMPLATES" })
    .click();
  await expect.poll(() => library.templates.length).toBe(1);
  await expect.poll(() => library.recipes.length).toBe(1);
  await expect.poll(() => library.templateInserts).toBe(1);
  await expect.poll(() => library.recipeInserts).toBe(1);
  await expect.poll(() => library.templateUpdates).toBe(1);
  await expect.poll(() => library.recipeUpdates).toBe(1);
});

test("start blank dismisses the importer and leaves the user tables empty", async ({ page }) => {
  test.setTimeout(90_000);
  const library = libraries.get(page);
  if (!library) throw new Error("starter library was not installed");

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Quick log" })).toBeVisible();
  for (let step = 0; step < 5; step += 1) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }

  const dialog = page.getByRole("dialog", { name: "Starter templates" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "START BLANK" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("STARTER TEMPLATES LOADED")).toHaveCount(0);
  expect(library.templates).toEqual([]);
  expect(library.recipes).toEqual([]);
  expect(library.templateInserts).toBe(0);
  expect(library.recipeInserts).toBe(0);

  await page.getByRole("link", { name: "Open batch prep" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("textbox", { name: "Rolled Oats per jar" })).toHaveCount(0);
  await expect(page.getByLabel("Batch multiplier")).toHaveAttribute("aria-valuenow", "1");
});

test("clean slate deletes starter rows and keeps the logged set and custom recipe", async ({ page }) => {
  test.setTimeout(120_000);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Quick log" })).toBeVisible();
  for (let step = 0; step < 5; step += 1) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }

  const importer = page.getByRole("dialog", { name: "Starter templates" });
  await expect(importer).toBeVisible();
  await importer.getByRole("button", { name: "IMPORT SELECTED TEMPLATES" }).click();
  await expect(importer).toBeHidden();
  await expect(page.getByText("STARTER TEMPLATES LOADED")).toBeVisible();

  const split = await readSplit(page);
  expect(split.days[0]?.exercises[0]?.name).toBe("Incline Dumbbell Press");

  await page.goto("/workout");
  await expect(page.getByRole("textbox", { name: "Exercise" })).toBeVisible();
  await page.getByRole("textbox", { name: "Exercise" }).fill("Press");
  await page
    .locator("[data-master-search-results]")
    .getByRole("button", { name: "Incline Dumbbell Press", exact: true })
    .click();
  const weight = page.getByRole("textbox", { name: "Incline Dumbbell Press weight" });
  if (!(await weight.isVisible())) {
    await page.getByRole("button", { name: "Perform" }).first().click();
  }
  await weight.fill("30");
  await page.getByRole("textbox", { name: "Incline Dumbbell Press reps" }).fill("12");
  await page.getByRole("button", { name: "Log set", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Logging" })).toBeVisible();

  await page.goto("/recipes");
  await expect(page.getByRole("heading", { name: "Recipe builder" })).toBeVisible();
  const resume = page.getByRole("dialog", { name: "Resume Workout" });
  await resume.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
  if (await resume.isVisible()) await resume.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("textbox", { name: "Recipe name" }).fill("Skillet Chicken");
  await page.getByRole("textbox", { name: "Ingredient" }).fill("Honey");
  await page.locator("[data-master-search-results]").getByRole("button", { name: /^Honey\b/ }).click();
  await page.getByRole("textbox", { name: "Honey amount" }).fill("5");
  await expect(page.getByRole("button", { name: "Save recipe" })).toBeEnabled();
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("textbox", { name: "Recipe name" })).toHaveValue("");

  const before = await adminLibrary(page);
  const starterSplit = before.templates.find((row) => row.name === "Hypertrophy Push/Pull/Legs");
  const starterRecipe = before.recipes.find((row) => row.name === "5-Jar Overnight Oats Base");
  const customRecipe = before.recipes.find((row) => row.name === "Skillet Chicken");
  const loggedSet = before.sets.find((row) => row.master_exercise_id === 1);
  expect(starterSplit?.is_starter_template).toBe(true);
  expect(starterRecipe?.is_starter_template).toBe(true);
  expect(customRecipe?.is_starter_template).toBe(false);
  expect(loggedSet).toMatchObject({
    master_exercise_id: 1,
    weight_kg: 30,
    reps: 12,
    profile_id: qaUserId,
  });
  expect(before.logs.map((row) => row.id)).toContain(loggedSet?.workout_log_id);

  await page.goto("/#tutorials");
  await page.getByRole("button", { name: "CLEAN SLATE" }).click();
  const confirm = page.getByRole("dialog", { name: "Clean slate" });
  await expect(confirm.getByText("Hypertrophy Push/Pull/Legs")).toBeVisible();
  await expect(confirm.getByText("5-Jar Overnight Oats Base")).toBeVisible();
  await expect(confirm.getByText("YOUR WORKOUT LOGS, MEALS, SUPPLEMENTS & CUSTOM RECIPES WILL NOT BE TOUCHED.")).toBeVisible();
  await confirm.getByRole("button", { name: "CLEAN SLATE" }).click();
  await expect(page.getByText("CLEAN SLATE COMPLETE · CUSTOM DATA PRESERVED")).toBeVisible();

  await expect.poll(async () => (await adminLibrary(page)).templates.filter((row) => row.is_starter_template).length).toBe(0);

  const after = await adminLibrary(page);
  expect(after.templates.filter((row) => row.is_starter_template)).toEqual([]);
  expect(after.recipes.filter((row) => row.is_starter_template)).toEqual([]);
  expect(after.templates.find((row) => row.name === "Hypertrophy Push/Pull/Legs")).toBeUndefined();
  expect(after.recipes.find((row) => row.name === "5-Jar Overnight Oats Base")).toBeUndefined();
  expect(after.recipes.find((row) => row.id === customRecipe?.id)).toEqual(customRecipe);
  expect(after.sets.find((row) => row.id === loggedSet?.id)).toEqual(loggedSet);
  expect(after.logs.find((row) => row.id === loggedSet?.workout_log_id)).toEqual(
    before.logs.find((row) => row.id === loggedSet?.workout_log_id),
  );
});

interface AdminRow {
  id: number;
  name?: string;
  is_starter_template?: boolean;
  profile_id?: string;
  master_exercise_id?: number;
  workout_log_id?: number;
  weight_kg?: number;
  reps?: number;
}

async function adminLibrary(page: Page): Promise<{
  templates: AdminRow[];
  recipes: AdminRow[];
  logs: AdminRow[];
  sets: AdminRow[];
}> {
  const [templates, recipes, logs, sets] = await Promise.all([
    adminRows(page, "workout_templates", "id,name,slug,profile_id,is_starter_template"),
    adminRows(page, "user_recipes", "id,name,profile_id,is_starter_template,portions,ingredients"),
    adminRows(page, "workout_logs", "id,profile_id,performed_on,title,started_at"),
    adminRows(page, "workout_sets", "id,profile_id,workout_log_id,master_exercise_id,set_number,set_kind,weight_kg,reps,is_pr,pr_type"),
  ]);
  return { templates, recipes, logs, sets };
}

async function adminRows(page: Page, table: string, columns: string): Promise<AdminRow[]> {
  return page.evaluate(
    async ({ origin, table, columns }) => {
      const response = await fetch(`${origin}/rest/v1/${table}?select=${encodeURIComponent(columns)}`, {
        headers: {
          apikey: "qa-service-role",
          authorization: "Bearer qa-service-role",
          accept: "application/json",
        },
      });
      if (!response.ok) throw new Error(`${table} ${response.status} ${await response.text()}`);
      return response.json();
    },
    { origin: qaSupabaseUrl, table, columns },
  );
}

async function readSplit(page: Page): Promise<{ days: { exercises: { name: string }[] }[] }> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("ironmacro-offline");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = database.transaction("documents").objectStore("documents").get("starter-split");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  });
}
