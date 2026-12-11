import { expect, test, type Locator, type Page, type Request } from "@playwright/test";

import { catalogFoods, mockAuthenticatedSession } from "./supabase-mock";

const PRIVATE_WRITE = /\/rest\/v1\/(workout_logs|workout_sets|meal_logs|body_measurements|daily_supplements|user_default_supplements)(?:\/|$)/;

test.beforeEach(async ({ page }) => {
  await mockAuthenticatedSession(page);
});

test("editing Total Batch rebuilds single-serving and per-jar macros within 0.1 g", async ({ page }) => {
  const oats = food("Rolled oats");
  const milk = food("Whole milk");
  const jars = 5;

  await page.goto("/dashboard");
  await expect(page.getByRole("checkbox", { name: /Multivitamin/ })).toBeEnabled();

  await addPrepIngredient(page, "rolled oats", "Rolled oats · 100 g");
  await page.getByRole("textbox", { name: "Rolled oats per jar" }).fill("40");
  await addPrepIngredient(page, "milk", "Whole milk · 100 g");
  await page.getByRole("combobox", { name: "Whole milk unit" }).selectOption("g");
  await page.getByRole("textbox", { name: "Whole milk per jar" }).fill("100");
  await page.getByRole("slider", { name: "Batch multiplier" }).fill(String(jars));

  await page.getByRole("textbox", { name: "Rolled oats total batch" }).fill("333");
  await page.getByRole("textbox", { name: "Rolled oats total batch" }).blur();
  await expectMacrosWithin(page, "Rolled oats", {
    jars,
    batchAmount: 333,
    perGram: {
      protein: oats.protein_g / oats.serving_size,
      carbs: oats.carbs_g / oats.serving_size,
      fat: oats.fat_g / oats.serving_size,
    },
  });

  // 500 ml of milk is 515 g at 1.03 g/ml, then split across the jars.
  await page.getByRole("textbox", { name: "Whole milk total batch" }).fill("500");
  await page.getByRole("textbox", { name: "Whole milk total batch" }).blur();
  const milkGrams = (500 / jars) * 1.03;
  await expectMacrosWithin(page, "Whole milk", {
    jars,
    batchAmount: 500,
    perGram: {
      protein: milk.protein_g / milk.serving_size,
      carbs: milk.carbs_g / milk.serving_size,
      fat: milk.fat_g / milk.serving_size,
    },
    servingGrams: milkGrams,
  });
});

test("Practice Sandbox mutations stay in the browser", async ({ page }) => {
  const leaked: string[] = [];
  page.on("request", (request) => {
    const line = writeLine(request);
    if (line && PRIVATE_WRITE.test(line)) leaked.push(line);
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("checkbox", { name: /Multivitamin/ })).toBeEnabled();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(page.getByText("Sandbox · Unsaved practice data")).toBeVisible();
  leaked.length = 0;

  const multivitamin = page.getByRole("checkbox", { name: /Multivitamin/ });
  await expect(multivitamin).toBeEnabled();
  await multivitamin.check();
  await expect(page.getByRole("checkbox", { name: /Multivitamin/ })).toBeChecked();

  await page.getByRole("textbox", { name: "Food" }).fill("yogurt");
  await page.getByRole("button", { name: "Greek yogurt · 97 kcal" }).click();
  await page.getByRole("combobox", { name: /Slot/ }).selectOption("lunch");
  await page.getByRole("textbox", { name: "Servings" }).fill("1");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(article(page, "Lunch").getByText("Greek yogurt")).toBeVisible();

  await page.getByRole("link", { name: "Iron Macro", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Body composition" })).toBeVisible();
  await page.getByRole("textbox", { name: "Weight kg" }).fill("82.4");
  await page.getByRole("button", { name: "Save today" }).evaluate((button: HTMLButtonElement) => {
    button.closest("form")?.requestSubmit();
  });
  await expect(page.getByRole("textbox", { name: "Weight kg" })).toHaveValue("");

  expect(leaked).toEqual([]);
});

async function expectMacrosWithin(
  page: Page,
  ingredient: string,
  expected: {
    jars: number;
    batchAmount: number;
    servingGrams?: number;
    perGram: { protein: number; carbs: number; fat: number };
  },
) {
  const row = page.getByRole("row").filter({ hasText: ingredient });
  const servingGrams = expected.servingGrams ?? expected.batchAmount / expected.jars;
  const cells = {
    serving: row.getByRole("cell").nth(1),
    batch: row.getByRole("cell").nth(2),
    perJar: row.getByRole("cell").nth(3),
  };

  await expect.poll(async () => Number(await page.getByRole("textbox", { name: `${ingredient} per jar` }).inputValue())).toBeCloseTo(
    servingGrams,
    1,
  );

  const shown = {
    serving: await macroGrams(cells.serving),
    batch: await macroGrams(cells.batch),
    perJar: await macroGrams(cells.perJar),
  };

  for (const key of ["protein", "carbs", "fat"] as const) {
    const target = servingGrams * expected.perGram[key];
    expect(Math.abs(shown.serving[key] - target)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(shown.perJar[key] - target)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(shown.batch[key] / expected.jars - target)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(shown.serving[key] - shown.perJar[key])).toBeLessThanOrEqual(0.1);
  }
}

async function macroGrams(cell: Locator): Promise<{ protein: number; carbs: number; fat: number }> {
  const text = await cell.innerText();
  return {
    protein: readUnit(text, "g protein"),
    carbs: readUnit(text, "g carbs"),
    fat: readUnit(text, "g fat"),
  };
}

function readUnit(text: string, unit: string): number {
  const pattern = new RegExp(`(-?[\\d,]+(?:\\.\\d+)?)\\s*${unit.replaceAll(" ", "\\s+")}`);
  const match = text.match(pattern);
  if (!match?.[1]) throw new Error(`Missing “${unit}” in “${text}”`);
  return Number(match[1].replaceAll(",", ""));
}

function food(name: string) {
  const match = catalogFoods.find((entry) => entry.name === name);
  if (!match) throw new Error(`${name} is missing from the catalog fixture.`);
  return match;
}

async function addPrepIngredient(page: Page, shortcut: string, resultName: string) {
  await page.getByRole("button", { name: shortcut, exact: true }).click();
  await page.getByRole("button", { name: resultName }).click();
}

function article(page: Page, title: string): Locator {
  return page.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

function writeLine(request: Request): string | null {
  const method = request.method();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  return `${method} ${new URL(request.url()).pathname}`;
}
