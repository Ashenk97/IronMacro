import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = "qa-results";

function walk(directory, found = []) {
  if (!existsSync(directory)) return found;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full, found);
    else found.push(full.replaceAll("\\", "/"));
  }
  return found;
}

const files = walk(root);
const vitest = files.filter((file) => /\/vitest-[^/]+\.json$/.test(file) && !file.endsWith("/vitest-results.json"));
const playwright = files.filter(
  (file) => /\/playwright-[^/]+\.json$/.test(file) && !file.endsWith("/playwright-results.json"),
);

if (vitest.length > 0) {
  const testResults = vitest.flatMap((file) => {
    const json = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(json.testResults) ? json.testResults : [];
  });
  writeFileSync(path.join(root, "vitest-results.json"), JSON.stringify({ success: true, testResults }));
}

if (playwright.length > 0) {
  const suites = playwright.flatMap((file) => {
    const json = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(json.suites) ? json.suites : [];
  });
  writeFileSync(path.join(root, "playwright-results.json"), JSON.stringify({ suites }));
}

console.log(`Combined ${vitest.length} Vitest files and ${playwright.length} Playwright files.`);
