import { expect, test, type Page } from "@playwright/test";

import {
  EXERCISES,
  installPlatformRoutes,
  localDay,
  privateWrites,
  profile,
  resetPlatformState,
} from "./platform-backend";
import { catalogFoods, mockAuthenticatedSession } from "./supabase-mock";

test.beforeEach(async ({ page }) => {
  resetPlatformState();
  await mockAuthenticatedSession(page);
  await installPlatformRoutes(page);
});

test("standalone PWA keeps a logged workout and the supplement stack, then reconciles", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const native = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      if (query.includes("display-mode") && query.includes("standalone")) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener() {},
          removeListener() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() {
            return false;
          },
        };
      }
      return native(query);
    };
  });

  await page.goto("/");
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 20_000 });
  await page.goto("/workout");
  await expect(page.getByRole("textbox", { name: "Exercise" })).toBeVisible();
  expect(await page.evaluate(() => window.matchMedia("(display-mode: standalone)").matches)).toBe(true);
  expect(page.viewportSize()?.width).toBeGreaterThanOrEqual(1280);
  for (const exercise of EXERCISES) {
    await addCatalogExercise(page, exercise.name);
  }

  await page.context().setOffline(true);
  for (const exercise of EXERCISES) {
    await logPreparedSet(page, exercise.name, "60");
  }
  for (const name of ["Multivitamin", "Vitamin D3", "Magnesium", "Fish oil", "Ashwagandha", "Creatine"]) {
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Command Palette" });
    await dialog.getByRole("option", { name: `${name} check` }).click();
    await expect(dialog).toBeHidden();
  }

  const queued = await readQueue(page);
  expect(queued.filter((item) => item.kind === "workout-set")).toHaveLength(4);
  expect(queued.filter((item) => item.kind === "supplement-taken").length).toBeGreaterThanOrEqual(6);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Workout log" })).toBeVisible();
  expect((await readQueue(page)).length).toBe(queued.length);

  privateWrites.length = 0;
  await page.context().setOffline(false);
  await page.reload();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => privateWrites.filter((line) => line.includes("workout_sets")).length).toBeGreaterThan(0);
  await expect.poll(() => privateWrites.filter((line) => line.includes("daily_supplements")).length).toBeGreaterThanOrEqual(6);
});

test("reverse-edits a batch total and keeps the per-jar split", async ({ page }) => {
  const oats = catalogFoods[0]!;
  await page.goto("/dashboard");
  const batch = page.locator("section", { has: page.getByRole("heading", { name: "Batch prep dashboard" }) });
  await batch.getByRole("textbox", { name: "Ingredient" }).fill("oats");
  await batch.getByRole("button", { name: "Rolled oats · 100 g" }).click();
  await page.getByRole("textbox", { name: "Rolled oats per jar" }).fill("40");
  await page.getByRole("slider", { name: "Batch multiplier" }).fill("5");
  await page.getByRole("textbox", { name: "Rolled oats total batch" }).fill("333");
  await page.getByRole("textbox", { name: "Rolled oats total batch" }).blur();

  const perJar = page.getByRole("textbox", { name: "Rolled oats per jar" });
  await expect(perJar).toHaveValue("66.6");
  const row = page.getByRole("row", { name: /Rolled oats/ });
  const protein = oats.protein_g / oats.serving_size * 66.6;
  await expect(row).toContainText(protein.toFixed(1).replace(/\.0$/, ""));
});

test("persists a bento reorder across refresh", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.getByRole("button", { name: "Customize grid" }).click();
  const handle = page.getByRole("button", { name: "Drag Supplement stack" });
  const target = page.getByRole("button", { name: "Drag Macro rings" });
  await handle.hover();
  await page.mouse.down();
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2, { steps: 20 });
  const saved = page.waitForResponse(
    (response) => response.url().includes("/rest/v1/profiles") && response.request().method() === "PATCH",
  );
  await page.mouse.up();
  await saved;

  await page.reload();
  const ids = await page.evaluate(() => {
    const raw = window.localStorage.getItem("ironmacro.dashboard_layout");
    const parsed = raw ? (JSON.parse(raw) as { widgets?: { id: string }[] }) : null;
    return parsed?.widgets?.map((widget) => widget.id) ?? [];
  });
  expect(ids[0]).toBe("supplement-checklist");
  expect(ids.indexOf("supplement-checklist")).toBeLessThan(ids.indexOf("macro-rings"));
});

test("opens the muscle heatmap from the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Command Palette" });
  await expect(dialog).toBeVisible();
  await page.keyboard.type("Muscle Heatmap");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/analytics$/);
});

test("a heatmap muscle filters the other training widgets", async ({ page }) => {
  await page.goto("/");
  const chest = page.locator("#muscle-heatmap").getByRole("button", { name: "Filter Chest" });
  await chest.scrollIntoViewIfNeeded();
  await chest.focus();
  await chest.press("Enter");
  await expect(chest).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("article", { has: page.getByRole("heading", { name: "Estimated 1RM" }) })).toContainText(
    "Chest",
  );
  await expect(page.locator("#muscle-heatmap").getByRole("button", { name: "Filter Biceps" })).toHaveClass(/opacity-35/);
  await expect(
    page.locator("article", { has: page.getByRole("heading", { name: "MEV · MAV · MRV" }) }).getByRole("button", {
      name: /Quadriceps/,
    }),
  ).toHaveClass(/opacity-35/);
});

test("sandbox PRs and meals never reach Supabase", async ({ page }) => {
  test.setTimeout(60_000);
  const leaked: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" || request.method() === "OPTIONS") return;
    if (/\/rest\/v1\/(workout_|meal_logs|daily_supplements|body_measurements)/.test(request.url())) {
      leaked.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.goto("/workout");
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(page.getByText("Sandbox · Unsaved practice data")).toBeVisible();
  leaked.length = 0;
  await logWorkingSet(page, "Barbell Bench Press", "100", { stay: true });
  await expect(page.getByTestId("telemetry-card")).toContainText("PR · WEIGHT");
  await page.getByRole("button", { name: "Done" }).click();

  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Command Palette" }).getByRole("option", { name: "Batch Prep Grid" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Sandbox · Unsaved practice data")).toBeVisible();
  const resume = page.getByRole("dialog", { name: "Resume Workout" });
  await resume.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
  if (await resume.isVisible()) await resume.getByRole("button", { name: "Discard" }).click();
  const meal = page.locator("form", { has: page.getByRole("heading", { name: "Log a meal" }) });
  await meal.getByRole("textbox", { name: "Food" }).fill("yogurt");
  await meal.getByRole("button", { name: "Greek yogurt · 97 kcal" }).evaluate((button: HTMLButtonElement) => button.click());
  await expect(meal.getByRole("textbox", { name: "Food" })).toHaveValue("Greek yogurt");
  await meal.getByRole("combobox", { name: "Slot" }).selectOption("lunch");
  await meal.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Lunch", exact: true }) }).getByText("Greek yogurt"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Exit & reset" }).click();
  await expect(page.getByRole("button", { name: "Practice", exact: true })).toBeVisible();
  expect(leaked).toEqual([]);
});

test("the first-run spotlight and a module guide persist", async ({ page }) => {
  resetPlatformState([]);
  await page.goto("/");
  const card = page.getByRole("heading", { name: "Quick log" });
  await expect(card).toBeVisible();
  for (let step = 0; step < 5; step += 1) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(card).toBeHidden();
  await expect.poll(() => profile.completed_tours).toContain("web_core_v1");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Quick log" })).toHaveCount(0);

  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Guide: Reverse batch prep" }).click();
  await expect(page.getByRole("heading", { name: "Jar count" })).toBeVisible();
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: "Jar count" })).toHaveCount(0);
  await expect.poll(() => profile.completed_tours).toContain("tour_batch_prep_reverse");

  await page.goto("/");
  await expect(page.getByRole("listitem").filter({ hasText: "Reverse batch prep" })).toContainText("Completed");
});

test("the rest countdown stays tabular on a black canvas", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    window.localStorage.setItem("theme", "dark");
  });
  await page.goto("/workout");
  await logWorkingSet(page, "Barbell Bench Press", "80", { stay: true });
  await page.getByRole("button", { name: "Start rest" }).click();
  const figure = page.locator("button").filter({ hasText: "rest" }).locator(".text-figure-sm");
  await expect(figure).toBeVisible();
  const first = await figure.boundingBox();
  const numeric = await figure.evaluate((node) => getComputedStyle(node).fontVariantNumeric);
  expect(numeric).toContain("tabular-nums");
  await expect(figure).not.toHaveText("1:30", { timeout: 4_000 });
  const second = await figure.boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  expect(Math.abs((first?.width ?? 0) - (second?.width ?? 0))).toBeLessThanOrEqual(0.5);
  expect(Math.abs((first?.x ?? 0) - (second?.x ?? 0))).toBeLessThanOrEqual(0.5);

  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe("rgb(0, 0, 0)");
  expect(localDay()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

async function addCatalogExercise(page: Page, name: string): Promise<void> {
  const term = name.split(" ").at(-1) ?? name;
  await page.getByRole("textbox", { name: "Exercise" }).fill(term);
  await page.locator("[data-master-search-results]").getByRole("button", { name, exact: true }).first().click();
  await expect(page.getByRole("button", { name: `Drag ${name}` })).toBeVisible();
}

async function logPreparedSet(
  page: Page,
  name: string,
  weight: string,
  options: { stay?: boolean } = {},
): Promise<void> {
  const weightBox = page.getByRole("textbox", { name: `${name} weight` });
  if (!(await weightBox.isVisible())) {
    await page.locator("section").filter({ hasText: name }).getByRole("button", { name: "Perform" }).click();
  }
  await weightBox.fill(weight);
  await page.getByRole("button", { name: "Log set", exact: true }).click();
  await expect(page.locator("section").filter({ has: page.getByRole("button", { name: `Drag ${name}` }) }).getByRole("listitem").first()).toContainText(weight);
  if (!options.stay) await page.getByRole("button", { name: "Done" }).click();
}

async function logWorkingSet(
  page: Page,
  name: string,
  weight: string,
  options: { stay?: boolean } = {},
): Promise<void> {
  const term = name.split(" ").at(-1) ?? name;
  await page.getByRole("textbox", { name: "Exercise" }).fill(term);
  await page.locator("[data-master-search-results]").getByRole("button", { name, exact: true }).first().click();
  const weightBox = page.getByRole("textbox", { name: `${name} weight` });
  if (!(await weightBox.isVisible())) {
    await page.getByRole("button", { name: "Perform" }).first().click();
  }
  await weightBox.fill(weight);
  await page.getByRole("button", { name: "Log set", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Logging" })).toBeVisible();
  await expect(page.getByText(name).first()).toBeVisible();
  if (!options.stay) await page.getByRole("button", { name: "Done" }).click();
}

async function readQueue(page: Page): Promise<Array<{ kind: string }>> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("ironmacro-offline");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const value = await new Promise<{ items?: Array<{ mutation?: { kind?: string } }> } | undefined>((resolve, reject) => {
        const request = db.transaction("documents").objectStore("documents").get("mutation-queue");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return (value?.items ?? []).flatMap((item) => (item.mutation?.kind ? [{ kind: item.mutation.kind }] : []));
    } finally {
      db.close();
    }
  });
}
