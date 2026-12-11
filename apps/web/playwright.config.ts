import { defineConfig, devices, type ReporterDescription } from "@playwright/test";

function playwrightReporters(): ReporterDescription[] {
  const reporters: ReporterDescription[] = process.env.CI
    ? [
        ["list"],
        ["github"],
        ["allure-playwright", { resultsDir: "allure-results" }],
      ]
    : [["list"]];
  if (process.env.PLAYWRIGHT_JSON_OUTPUT_NAME) {
    reporters.push(["json", { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_NAME }]);
  }
  return reporters;
}

const port = 3100;
const host = "127.0.0.1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: Boolean(process.env.CI),
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: playwrightReporters(),
  use: {
    baseURL: `http://${host}:${port}`,
    serviceWorkers: "block",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      grepInvert: /standalone PWA/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "desktop-pwa",
      grep: /standalone PWA/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        serviceWorkers: "allow",
        colorScheme: "dark",
      },
    },
  ],
  webServer: {
    command: `pnpm exec next dev --hostname ${host} --port ${port}`,
    url: `http://${host}:${port}`,
    reuseExistingServer: false,
    timeout: process.env.CI ? 180_000 : 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
      IRONMACRO_NEXT_DIST: ".next-playwright",
    },
  },
});
