import { fileURLToPath } from "node:url";

import { defineConfig, devices, type ReporterDescription } from "@playwright/test";

import { qaAppOrigin } from "./origin.ts";

const desktop = devices["Desktop Chrome"];

function playwrightReporters(): ReporterDescription[] {
  const reporters: ReporterDescription[] = [
    ["list"],
    [
      "allure-playwright",
      {
        resultsDir: fileURLToPath(new URL("../allure-results", import.meta.url)),
        environmentInfo: {
          target: "web,desktop-pwa",
          os: process.platform,
        },
      },
    ],
  ];
  if (process.env.PLAYWRIGHT_JSON_OUTPUT_NAME) {
    reporters.push(["json", { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_NAME }]);
  }
  return reporters;
}

/**
 * Web and desktop PWA only. There is no WebKit, Mobile Safari, or iPhone project.
 * Android is driven from ../android with Maestro.
 */
export default defineConfig({
  testDir: ".",
  testMatch: ["web/**/*.spec.ts", "pwa/**/*.spec.ts"],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: playwrightReporters(),
  use: {
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm exec next dev --hostname 127.0.0.1 --port 4180",
    cwd: fileURLToPath(new URL("../../apps/web", import.meta.url)),
    url: qaAppOrigin,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_qa",
      IRONMACRO_NEXT_DIST: ".next-qa-suite",
    },
  },
  projects: [
    {
      name: "web",
      testMatch: /(?:^|[/\\])web[/\\].*\.spec\.ts$/,
      use: {
        ...desktop,
        baseURL: qaAppOrigin,
        viewport: { width: 1280, height: 720 },
        serviceWorkers: "block",
      },
    },
    {
      name: "desktop-pwa",
      testMatch: /(?:^|[/\\])pwa[/\\].*\.spec\.ts$/,
      use: {
        ...desktop,
        viewport: { width: 1440, height: 900 },
        serviceWorkers: "allow",
      },
    },
  ],
});
