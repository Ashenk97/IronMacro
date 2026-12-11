import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";

import { test as base, expect, type BrowserContextOptions, type TestInfo } from "@playwright/test";

import { beginTestRun, finishTestRun, type TestRun } from "../fixtures/isolation.ts";

export function shouldKeepEvidence(status: string | undefined, expectedStatus: string): boolean {
  return status !== expectedStatus;
}

interface QaFixtures {
  testRun: TestRun;
}

export const test = base.extend<QaFixtures>({
  testRun: async ({}, use, testInfo) => {
    const run = beginTestRun({
      file: testInfo.file,
      title: testInfo.title,
      worker: testInfo.workerIndex,
    });
    await use(run);
    await finishTestRun(run);
  },

  context: async ({ browser }, use, testInfo) => {
    const harPath = testInfo.outputPath("network.har");
    const videoDir = testInfo.outputPath("video");
    await mkdir(videoDir, { recursive: true });
    const context = await browser.newContext({
      ...contextOptions(testInfo),
      recordHar: { path: harPath, mode: "minimal" },
      recordVideo: { dir: videoDir },
    });
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    await use(context);

    const failed = shouldKeepEvidence(testInfo.status, testInfo.expectedStatus);
    const tracePath = testInfo.outputPath("trace.zip");
    await context.tracing.stop(failed ? { path: tracePath } : undefined);
    await context.close();

    if (!failed) return;
    await testInfo.attach("trace", { path: tracePath, contentType: "application/zip" });
    await testInfo.attach("network-har", { path: harPath, contentType: "application/json" });
    const videos = await readdir(videoDir).catch(() => []);
    for (const file of videos) {
      if (!file.endsWith(".webm")) continue;
      await testInfo.attach("video", { path: path.join(videoDir, file), contentType: "video/webm" });
    }
  },
});

export { expect };

function contextOptions(testInfo: TestInfo): BrowserContextOptions {
  const use = testInfo.project.use;
  return {
    baseURL: use.baseURL,
    viewport: use.viewport ?? { width: 1280, height: 720 },
    userAgent: use.userAgent,
    locale: use.locale,
    timezoneId: use.timezoneId,
    colorScheme: use.colorScheme,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    serviceWorkers: use.serviceWorkers,
    extraHTTPHeaders: use.extraHTTPHeaders,
    ignoreHTTPSErrors: use.ignoreHTTPSErrors,
  };
}
