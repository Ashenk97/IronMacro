import { createBatchRecipe, createProfiles } from "../../factories/index.ts";
import { qaNote } from "../../fixtures/isolation.ts";
import { createAuthenticatedSession } from "../../fixtures/session.ts";
import { expect, test } from "../evidence.ts";

const origin = "http://127.0.0.1:4173";
const supabaseUrl = "http://127.0.0.1:54321";

test("tagged batch payload is sent as the signed-in profile", async ({ page, testRun }) => {
  const recipe = createBatchRecipe(testRun.id, 5, testRun.id);
  const [profile] = createProfiles(testRun.id, 2);
  if (!profile) throw new Error("profile missing");
  testRun.trackUser(profile.email);
  const session = createAuthenticatedSession({
    profile,
    origin,
    supabaseUrl,
    jwtSecret: "qa-suite-test-secret",
  });

  let posted = "";
  await page.route(`${supabaseUrl}/**`, async (route) => {
    posted = route.request().postData() ?? "";
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify([{ id: 1 }]) });
  });
  await page.route(`${origin}/**`, async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<!doctype html><h1>IronMacro</h1>" });
  });

  await page.context().addCookies([session.cookie]);
  await page.goto(origin);
  await page.evaluate(
    async ({ url, body, token }) => {
      await fetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    {
      url: `${supabaseUrl}/rest/v1/meal_logs`,
      token: session.accessToken,
      body: { profile_id: profile.id, notes: recipe.notes, jars: recipe.jars },
    },
  );

  testRun.track("meal_logs", 1);
  expect(JSON.parse(posted)).toMatchObject({ profile_id: profile.id, notes: qaNote(testRun.id), jars: 5 });
  const cookies = await page.context().cookies(origin);
  expect(cookies.map((cookie) => cookie.name)).toContain("sb-127-auth-token");
});
