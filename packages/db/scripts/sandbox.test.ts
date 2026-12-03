import assert from "node:assert/strict";
import test from "node:test";

import { createSandboxFetch } from "../src/sandbox-fetch.ts";
import {
  mutateSandbox,
  querySandbox,
  readSandboxRows,
  resetSandboxMemory,
  sandboxTakenSlugs,
  sandboxTodaySets,
} from "../src/sandbox-memory.ts";
import { SANDBOX_PROFILE_ID, practiceActorId, useSandbox } from "../src/sandbox-store.ts";

const day = "2026-12-03";

function headers(extra?: Record<string, string>): Headers {
  return new Headers(extra);
}

test("sandbox mode starts from a push session, five oat jars, and the daily stack", () => {
  useSandbox.getState().exitSandbox();
  useSandbox.getState().enterSandbox();
  resetSandboxMemory(new Date(2026, 11, 3));

  const logs = readSandboxRows("workout_logs");
  assert.equal(logs.length, 1);
  assert.equal(logs[0]?.title, "Push");
  assert.equal(logs[0]?.performed_on, day);
  assert.equal(sandboxTodaySets(day).length, 5);

  const meals = querySandbox(
    "meal_logs",
    new URL(`https://example.test/rest/v1/meal_logs?profile_id=eq.${SANDBOX_PROFILE_ID}&eaten_on=eq.${day}`),
    headers(),
  );
  assert.equal(meals.rows.length, 5);
  assert.equal(meals.rows.every((row) => row.food_id === 9501), true);
  assert.deepEqual(sandboxTakenSlugs(day).sort(), [
    "ashwagandha",
    "creatine",
    "fish-oil",
    "magnesium",
    "multivitamin",
    "vitamin-d3",
  ]);
});

test("insert, update, and delete stay in memory and a real user id adopts the sample", () => {
  useSandbox.getState().enterSandbox();
  resetSandboxMemory(new Date(2026, 11, 3));
  const userId = "11111111-1111-4111-8111-111111111111";
  assert.equal(practiceActorId(userId), userId);

  const inserted = mutateSandbox(
    "meal_logs",
    "POST",
    new URL("https://example.test/rest/v1/meal_logs"),
    JSON.stringify({
      profile_id: userId,
      food_id: 9501,
      eaten_on: day,
      meal_slot: "breakfast",
      servings: 1,
    }),
    headers({ prefer: "return=representation", accept: "application/vnd.pgrst.object+json" }),
  );
  assert.equal(inserted.status, 201);
  assert.equal(inserted.rows[0]?.calories_kcal, 380);
  assert.equal(readSandboxRows("workout_logs")[0]?.profile_id, userId);

  const id = inserted.rows[0]?.id;
  const updated = mutateSandbox(
    "meal_logs",
    "PATCH",
    new URL(`https://example.test/rest/v1/meal_logs?id=eq.${id}`),
    JSON.stringify({ servings: 2 }),
    headers(),
  );
  assert.equal(updated.rows[0]?.servings, 2);

  mutateSandbox("meal_logs", "DELETE", new URL(`https://example.test/rest/v1/meal_logs?id=eq.${id}`), null, headers());
  assert.equal(
    readSandboxRows("meal_logs").some((row) => row.id === id),
    false,
  );
});

test("the fetch interceptor answers practice writes without calling the network", async () => {
  useSandbox.getState().enterSandbox();
  resetSandboxMemory(new Date(2026, 11, 3));
  let called = 0;
  const fetchImpl = createSandboxFetch(async (input) => {
    called += 1;
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes("/profiles")) return Response.json({ message: "permission denied" }, { status: 401 });
    return Response.json([]);
  });

  const response = await fetchImpl("https://example.test/rest/v1/meal_logs?select=id", {
    method: "POST",
    headers: { "content-type": "application/json", prefer: "return=representation" },
    body: JSON.stringify({
      profile_id: SANDBOX_PROFILE_ID,
      food_id: 9501,
      eaten_on: day,
      meal_slot: "snack",
      servings: 1,
    }),
  });
  assert.equal(response.status, 201);
  assert.equal(called, 0);
  const rows = (await response.json()) as { food_id: number }[];
  assert.equal(rows[0]?.food_id, 9501);

  const denied = await fetchImpl("https://example.test/rest/v1/profiles?id=eq.1&select=preferences", {
    method: "GET",
    headers: { accept: "application/vnd.pgrst.object+json" },
  });
  assert.equal(denied.status, 406);
  assert.equal(called, 1);

  useSandbox.getState().exitSandbox();
  await fetchImpl("https://example.test/rest/v1/meal_logs", { method: "GET" });
  assert.equal(called, 2);
  assert.equal(readSandboxRows("meal_logs").length, 0);
  assert.equal(useSandbox.getState().isSandboxMode, false);
});
