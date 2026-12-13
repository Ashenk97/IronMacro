import type { Page, Route } from "@playwright/test";

export const supabaseUrl = "http://127.0.0.1:54321";
export const userId = "00000000-0000-0000-0000-000000000001";

/** Keeps the Sunday check-in closed for the civil day these tests are running. */
export function dismissedWeeklyCheckIn(weekOf: string): Record<string, unknown> {
  return {
    weeklyCheckIn: {
      weekOf,
      source: "dismiss",
      resolvedAt: "2026-01-01T00:00:00.000Z",
    },
  };
}

function civilToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export interface CatalogFood {
  id: number;
  name: string;
  brand: string | null;
  serving_size: number;
  serving_unit: string;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

/** Per 100 g, matching the catalog rows the scaling calculator reads. */
export const catalogFoods: CatalogFood[] = [
  {
    id: 11,
    name: "Rolled oats",
    brand: null,
    serving_size: 100,
    serving_unit: "g",
    calories_kcal: 389,
    protein_g: 13.2,
    carbs_g: 66.3,
    fat_g: 6.9,
    fiber_g: 10.6,
  },
  {
    id: 12,
    name: "Whole milk",
    brand: null,
    serving_size: 100,
    serving_unit: "g",
    calories_kcal: 61,
    protein_g: 3.2,
    carbs_g: 4.8,
    fat_g: 3.3,
    fiber_g: 0,
  },
  {
    id: 13,
    name: "Greek yogurt",
    brand: null,
    serving_size: 100,
    serving_unit: "g",
    calories_kcal: 97,
    protein_g: 9,
    carbs_g: 3.6,
    fat_g: 5,
    fiber_g: 0,
  },
];

export async function mockAuthenticatedSession(page: Page): Promise<void> {
  await page.context().addCookies([
    {
      name: "sb-127-auth-token",
      value: JSON.stringify({
        access_token: unsignedJwt({ sub: userId, role: "authenticated", exp: 2_000_000_000 }),
        refresh_token: "e2e-refresh-token",
        token_type: "bearer",
        expires_in: 3_600,
        expires_at: 2_000_000_000,
        user: {
          id: userId,
          aud: "authenticated",
          role: "authenticated",
          email: "alex@example.com",
        },
      }),
      url: "http://127.0.0.1:3100",
    },
  ]);
  await page.route(`${supabaseUrl}/**`, fulfillSupabase);
  await page.context().route(`${supabaseUrl}/**`, fulfillSupabase);
}

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  "access-control-expose-headers": "content-range,content-length",
};

async function fulfillSupabase(route: Route): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  const { pathname } = url;

  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: corsHeaders });
    return;
  }

  if (pathname.endsWith("/auth/v1/token")) {
    await route.fulfill({
      headers: corsHeaders,
      json: {
        access_token: unsignedJwt({ sub: userId, role: "authenticated", exp: 2_000_000_000 }),
        refresh_token: "e2e-refresh-token",
        token_type: "bearer",
        expires_in: 3_600,
        expires_at: 2_000_000_000,
        user: {
          id: userId,
          aud: "authenticated",
          role: "authenticated",
          email: "alex@example.com",
        },
      },
    });
    return;
  }

  if (pathname.endsWith("/auth/v1/user")) {
    await route.fulfill({
      headers: corsHeaders,
      json: {
        id: userId,
        aud: "authenticated",
        role: "authenticated",
        email: "alex@example.com",
      },
    });
    return;
  }

  if (pathname.endsWith("/rest/v1/profiles") && request.method() === "GET") {
    const row = {
      id: userId,
      completed_tours: ["web_core_v1"],
      dashboard_layout: null,
      preferences: dismissedWeeklyCheckIn(civilToday()),
    };
    const object = request.headers().accept?.includes("vnd.pgrst.object");
    await route.fulfill({ headers: corsHeaders, json: object ? row : [row] });
    return;
  }

  if (pathname.endsWith("/rest/v1/master_foods") && request.method() === "GET") {
    await route.fulfill({ headers: corsHeaders, json: filterFoods(url) });
    return;
  }

  if (pathname.endsWith("/rest/v1/master_supplements") || pathname.endsWith("/rest/v1/daily_supplements") || pathname.endsWith("/rest/v1/user_default_supplements") || pathname.endsWith("/rest/v1/user_stack_settings")) {
    await route.fulfill({ headers: corsHeaders, json: [] });
    return;
  }

  if (pathname.endsWith("/rest/v1/body_measurements") && request.method() === "GET") {
    await route.fulfill({ headers: corsHeaders, json: [] });
    return;
  }

  if (pathname.endsWith("/rest/v1/meal_logs") && request.method() === "GET") {
    await route.fulfill({ headers: corsHeaders, json: [] });
    return;
  }

  if (pathname.endsWith("/rest/v1/meal_logs") && request.method() === "POST") {
    await route.fulfill({
      status: 201,
      headers: { ...corsHeaders, "content-type": "application/json" },
      body: JSON.stringify(loggedMeal(readMealInsert(request.postDataJSON()))),
    });
    return;
  }

  await route.fulfill({
    status: 404,
    headers: corsHeaders,
    json: { message: `Unhandled Supabase request ${request.method()} ${pathname}` },
  });
}

function filterFoods(url: URL): CatalogFood[] {
  const idFilter = url.searchParams.get("id");
  if (idFilter) {
    const ids = new Set(readIds(idFilter));
    return catalogFoods.filter((food) => ids.has(food.id));
  }

  const term = readSearchTerm(url);
  if (term === "zzzz") return bulkIngredients();
  if (!term) return catalogFoods;
  return catalogFoods.filter((food) => food.name.toLowerCase().includes(term));
}

function readSearchTerm(url: URL): string {
  const fts = url.searchParams.get("search_vector");
  if (fts) {
    const match = fts.match(/^(?:pl|ph|w)?fts(?:\([^)]*\))?\.(.*)$/i);
    return (match?.[1] ?? "").trim().toLowerCase();
  }
  const nameFilter = url.searchParams.get("name") ?? "";
  return nameFilter.replace(/^ilike\./i, "").replaceAll("%", "").trim().toLowerCase();
}

function bulkIngredients(): CatalogFood[] {
  return Array.from({ length: 5000 }, (_, index) => ({
    id: 1000 + index,
    name: `Zzzz ingredient ${index + 1}`,
    brand: null,
    serving_size: 100,
    serving_unit: "g",
    calories_kcal: 10,
    protein_g: 1,
    carbs_g: 1,
    fat_g: 1,
    fiber_g: 0,
  }));
}

function readIds(filter: string): number[] {
  const list = filter.match(/^in\.\(([^)]*)\)$/);
  if (list?.[1]) {
    return list[1]
      .split(",")
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value));
  }
  const one = filter.match(/^eq\.(\d+)$/);
  return one?.[1] ? [Number(one[1])] : [];
}

interface MealInsert {
  food_id: number;
  meal_slot: string;
  servings: number;
}

function readMealInsert(body: unknown): MealInsert {
  const row = Array.isArray(body) ? body[0] : body;
  if (!row || typeof row !== "object") {
    return { food_id: 0, meal_slot: "snack", servings: 0 };
  }
  const meal = row as MealInsert;
  return {
    food_id: Number(meal.food_id),
    meal_slot: meal.meal_slot,
    servings: Number(meal.servings),
  };
}

function loggedMeal(body: MealInsert) {
  const food = catalogFoods.find((entry) => entry.id === Number(body.food_id));
  const servings = Number(body.servings);
  const scale = (amount: number) => Math.round(amount * servings * 100) / 100;
  return {
    id: 50,
    meal_slot: body.meal_slot,
    servings,
    calories_kcal: food ? scale(food.calories_kcal) : 0,
    protein_g: food ? scale(food.protein_g) : 0,
    carbs_g: food ? scale(food.carbs_g) : 0,
    fat_g: food ? scale(food.fat_g) : 0,
    food_id: Number(body.food_id),
  };
}

function unsignedJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value))
      .toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.e2e`;
}
