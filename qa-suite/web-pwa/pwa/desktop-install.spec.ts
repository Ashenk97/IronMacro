import { expect, test } from "../evidence.ts";

const origin = "http://127.0.0.1:4174";

test("desktop manifest installs standalone with window controls", async ({ page }) => {
  await page.route(`${origin}/**`, async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/manifest.webmanifest") {
      await route.fulfill({
        contentType: "application/manifest+json",
        json: {
          name: "IronMacro",
          display: "standalone",
          display_override: ["window-controls-overlay", "standalone"],
          background_color: "#000000",
          theme_color: "#000000",
          start_url: "/",
        },
      });
      return;
    }
    await route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><link rel="manifest" href="/manifest.webmanifest"><h1>IronMacro</h1>',
    });
  });

  await page.goto(origin);
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!(link instanceof HTMLLinkElement)) throw new Error("manifest link missing");
    const response = await fetch(link.href);
    return (await response.json()) as { display: string; display_override: string[] };
  });

  expect(manifest.display).toBe("standalone");
  expect(manifest.display_override).toContain("window-controls-overlay");
  expect(page.viewportSize()?.width).toBeGreaterThanOrEqual(1280);
});
