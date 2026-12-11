import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const jsonFile = process.env.VITEST_JSON_OUTPUT;

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  test: {
    include: ["unit/**/*.test.ts"],
    setupFiles: ["unit/setup.ts", "allure-vitest/setup"],
    reporters: jsonFile
      ? [
          "default",
          ["allure-vitest/reporter", { resultsDir: fileURLToPath(new URL("../allure-results", import.meta.url)) }],
          ["json", { outputFile: jsonFile }],
        ]
      : [
          "default",
          ["allure-vitest/reporter", { resultsDir: fileURLToPath(new URL("../allure-results", import.meta.url)) }],
        ],
    fileParallelism: true,
    pool: "forks",
    testTimeout: 15_000,
  },
});
