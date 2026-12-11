import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const resultsDir = process.env.ALLURE_RESULTS_DIR;
const jsonFile = process.env.VITEST_JSON_OUTPUT;

export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  test: {
    include: ["supabase/rls/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    ...(resultsDir && jsonFile
      ? {
          reporters: [
            "default",
            ["allure-vitest/reporter", { resultsDir }],
            ["json", { outputFile: jsonFile }],
          ],
          setupFiles: ["allure-vitest/setup"],
        }
      : resultsDir
        ? {
            reporters: ["default", ["allure-vitest/reporter", { resultsDir }]],
            setupFiles: ["allure-vitest/setup"],
          }
        : jsonFile
          ? { reporters: ["default", ["json", { outputFile: jsonFile }]] }
          : {}),
  },
});
