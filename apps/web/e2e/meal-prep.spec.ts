import { expect, test, type Locator, type Page } from "@playwright/test";

import { catalogFoods, mockAuthenticatedSession } from "./supabase-mock";

test.beforeEach(async ({ page }) => {
  await mockAuthenticatedSession(page);
  await page.goto("/dashboard");
  await expect(page.getByRole("checkbox", { name: /Multivitamin/ })).toBeEnabled();
  await expect(page.getByText("Sign in to save meals and the stack for this day.")).toHaveCount(0);
});

test("searches the food catalog and logs a custom meal", async ({ page }) => {
  const yogurt = catalogFoods[2];
  if (!yogurt) throw new Error("Greek yogurt fixture is missing.");
  const servings = 1.5;
  const calories = Math.round(yogurt.calories_kcal * servings * 100) / 100;

  await page.getByRole("textbox", { name: "Food" }).fill("yogurt");
  await page.getByRole("button", { name: "Greek yogurt · 97 kcal" }).click();
  await page.getByRole("combobox", { name: /Slot/ }).selectOption("lunch");
  await page.getByRole("textbox", { name: "Servings" }).fill(String(servings));
  await page.getByRole("button", { name: "Add", exact: true }).click();

  const lunch = article(page, "Lunch");
  await expect(lunch.getByText("Greek yogurt")).toBeVisible();
  await expect(lunch.getByText("1.5", { exact: true })).toBeVisible();
  await expect(lunch.getByText("servings", { exact: true })).toBeVisible();
  await expect(lunch.getByText(String(calories), { exact: true })).toBeVisible();
  await expect(lunch.getByText("Nothing logged")).toHaveCount(0);
  await expect(article(page, "Breakfast").getByText("Nothing logged")).toBeVisible();
  await expect(
    page.locator("[data-numeric]", { hasText: "kcal logged" }).getByText(String(calories), { exact: true }),
  ).toBeVisible();
});

test("virtualizes a 5000 ingredient result list", async ({ page }) => {
  await page.getByRole("textbox", { name: "Food" }).fill("zzzz");
  const list = page.locator("[data-master-search-results]");
  await expect(list).toHaveAttribute("data-result-count", "5000");
  await expect(list.getByRole("button", { name: /^Zzzz ingredient 1 ·/ })).toBeVisible();

  const metrics = await list.evaluate((node) => ({
    buttons: node.querySelectorAll("button").length,
    scrollHeight: node.scrollHeight,
    clientHeight: node.clientHeight,
  }));
  expect(metrics.buttons).toBeGreaterThanOrEqual(8);
  expect(metrics.buttons).toBeLessThanOrEqual(16);
  expect(metrics.clientHeight).toBeLessThanOrEqual(420);
  expect(metrics.scrollHeight).toBeGreaterThan(40 * 4000);

  await list.evaluate((node) => {
    node.scrollTop = 40 * 100;
  });
  await expect(list.getByRole("button", { name: /^Zzzz ingredient 101 ·/ })).toBeVisible();
  await expect(list.getByRole("button", { name: /^Zzzz ingredient 1 ·/ })).toHaveCount(0);
});

test("scales a 5 jar batch to the expected ingredient volumes", async ({ page }) => {
  await addPrepIngredient(page, "rolled oats", "Rolled oats · 100 g");
  await page.getByRole("textbox", { name: "Rolled oats per jar" }).fill("40");

  await addPrepIngredient(page, "milk", "Whole milk · 100 g");
  await page.getByRole("combobox", { name: "Whole milk unit" }).selectOption("g");
  await page.getByRole("textbox", { name: "Whole milk per jar" }).fill("206");

  await addPrepIngredient(page, "Greek yogurt", "Greek yogurt · 100 g");
  await page.getByRole("textbox", { name: "Greek yogurt per jar" }).fill("150");

  await page.getByRole("slider", { name: "Batch multiplier" }).fill("5");

  const list = page.getByRole("table");
  // 40 g × 5 jars. Oats stay in grams.
  await expect(shoppingRow(list, "Rolled oats").getByRole("cell", { name: "200 g", exact: true })).toBeVisible();
  // 206 g of milk is 200 ml at 1.03 g/ml, then × 5 jars.
  await expect(shoppingRow(list, "Whole milk").getByRole("cell", { name: "1,000 ml", exact: true })).toBeVisible();
  await expect(shoppingRow(list, "Whole milk").getByRole("cell", { name: "200 ml", exact: true })).toBeVisible();
  // 150 g × 5 jars.
  await expect(shoppingRow(list, "Greek yogurt").getByRole("cell", { name: "750 g", exact: true })).toBeVisible();
  await expect(page.getByText("5 jars", { exact: true })).toHaveCount(2);
  const batch = page.locator("div").filter({ has: page.getByText("Batch", { exact: true }) });
  await expect(batch.getByText("2,133.8", { exact: true })).toBeVisible();
  await expect(batch.getByText("126.9", { exact: true })).toBeVisible();
  await expect(batch.getByText("209", { exact: true })).toBeVisible();
  await expect(batch.getByText("85.3", { exact: true })).toBeVisible();

  await page.getByRole("textbox", { name: "Whole milk total batch" }).fill("500");
  await expect(shoppingRow(list, "Whole milk").getByRole("cell", { name: "100 ml", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Whole milk per jar" })).toHaveValue("103");
  await expect(shoppingRow(list, "Whole milk").getByRole("cell", { name: "500 ml", exact: true })).toBeVisible();
});

async function addPrepIngredient(page: Page, shortcut: string, resultName: string) {
  await page.getByRole("button", { name: shortcut, exact: true }).click();
  await page.getByRole("button", { name: resultName }).click();
}

function article(page: Page, title: string): Locator {
  return page.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

function shoppingRow(list: Locator, name: string): Locator {
  return list.getByRole("row").filter({ hasText: name });
}
