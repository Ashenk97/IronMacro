import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { brand } from "../packages/config/brand.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const PRODUCTION_ENV_FILES = {
  web: ["apps/web/.env.production", "apps/web/.env.local", "apps/web/.env"],
  mobile: ["apps/mobile/.env.production", "apps/mobile/.env.local", "apps/mobile/.env"],
  server: ["packages/db/.env", ".env"],
} as const;

export const PRODUCTION_KEYS = {
  web: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"],
  mobile: ["EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"],
  server: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
} as const;

/** Printed after the checks pass. They are not executed. */
export const RELEASE_BUILD_COMMANDS = [
  "vercel --prod",
  "eas build --platform android --profile production",
] as const;

const SKIP_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".next",
  ".next-playwright",
  ".turbo",
  "dist",
  "coverage",
  "qa-results",
  "android",
  "ios",
]);

const PLACEHOLDER = /your-project-ref|your-key|your-service-role|changeme|replace-me/i;

export interface PackageManifest {
  file: string;
  names: string[];
}

export function envValueProblem(key: string, value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${key} is missing`;
  if (PLACEHOLDER.test(trimmed)) return `${key} is still a placeholder`;
  if (key.endsWith("_URL")) {
    if (!trimmed.startsWith("https://")) return `${key} must be an https URL`;
    if (/localhost|127\.0\.0\.1|:54321/i.test(trimmed)) return `${key} points at a local Supabase`;
  }
  if (key === "SUPABASE_SERVICE_ROLE_KEY" && trimmed.startsWith("sb_publishable_")) {
    return `${key} is a publishable key`;
  }
  return null;
}

export function resolveProductionKey(key: string, candidates: readonly (string | undefined)[]): string | null {
  let problem = `${key} is missing`;
  for (const candidate of candidates) {
    if (candidate == null || candidate.trim() === "") continue;
    const issue = envValueProblem(key, candidate);
    if (!issue) return null;
    problem = issue;
  }
  return problem;
}

export function parseEnvFile(source: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

export function productionEnvProblems(
  files: Readonly<Record<string, string>>,
  processEnv: NodeJS.ProcessEnv = {},
): string[] {
  const values: Record<string, string> = {};
  for (const [file, source] of Object.entries(files)) {
    for (const [key, value] of Object.entries(parseEnvFile(source))) {
      values[`${file}\0${key}`] = value;
    }
  }
  const problems: string[] = [];
  for (const group of ["web", "mobile", "server"] as const) {
    for (const key of PRODUCTION_KEYS[group]) {
      const candidates = [
        ...PRODUCTION_ENV_FILES[group].map((file) => values[`${file}\0${key}`]),
        processEnv[key],
      ];
      const problem = resolveProductionKey(key, candidates);
      if (problem) problems.push(problem);
    }
  }
  return problems;
}

export function dependencyNames(manifest: {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}): string[] {
  return [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
    ...Object.keys(manifest.optionalDependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
  ];
}

export function findProhibitedDependencies(
  manifests: readonly PackageManifest[],
  prohibited: readonly string[] = [...brand.prohibited.llmSdks, ...brand.prohibited.wearables],
): { file: string; name: string }[] {
  const blocked = new Set(prohibited.map((name) => name.toLowerCase()));
  const hits: { file: string; name: string }[] = [];
  for (const manifest of manifests) {
    for (const name of manifest.names) {
      if (blocked.has(name.toLowerCase())) hits.push({ file: manifest.file, name });
    }
  }
  return hits;
}

export function packageManifests(root: string): PackageManifest[] {
  const manifests: PackageManifest[] = [];
  walk(root, root, manifests);
  return manifests;
}

function walk(root: string, directory: string, manifests: PackageManifest[]): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRECTORIES.has(entry.name)) continue;
      walk(root, path.join(directory, entry.name), manifests);
      continue;
    }
    if (entry.name !== "package.json") continue;
    const absolute = path.join(directory, entry.name);
    if (!statSync(absolute).isFile()) continue;
    const manifest = JSON.parse(readFileSync(absolute, "utf8")) as Parameters<typeof dependencyNames>[0];
    manifests.push({
      file: path.relative(root, absolute).replaceAll("\\", "/"),
      names: dependencyNames(manifest),
    });
  }
}

function runCheck(label: string, args: readonly string[]): void {
  console.log(`\n${label}`);
  const result = spawnSync("pnpm", args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    throw new Error(`${label} failed`);
  }
}

function loadEnvSources(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const names = new Set<string>([
    ...PRODUCTION_ENV_FILES.web,
    ...PRODUCTION_ENV_FILES.mobile,
    ...PRODUCTION_ENV_FILES.server,
  ]);
  for (const relative of names) {
    const absolute = path.join(root, relative);
    if (!existsSync(absolute)) continue;
    files[relative] = readFileSync(absolute, "utf8");
  }
  return files;
}

function main(): void {
  const envProblems = productionEnvProblems(loadEnvSources(ROOT), process.env);
  if (envProblems.length > 0) {
    throw new Error(`Production env\n${envProblems.map((problem) => `- ${problem}`).join("\n")}`);
  }
  console.log("Production env keys are present.");

  const prohibited = findProhibitedDependencies(packageManifests(ROOT));
  if (prohibited.length > 0) {
    const lines = prohibited.map((hit) => `- ${hit.file}: ${hit.name}`);
    throw new Error(`AI SDK or wearable dependency\n${lines.join("\n")}`);
  }
  console.log("No AI SDK or wearable dependencies.");

  runCheck("Typecheck", ["typecheck"]);
  runCheck("Vitest math", ["--filter", "@ironmacro/db", "exec", "vitest", "run", "scripts/math-engines.vitest.ts"]);
  runCheck("Vitest RLS", ["test:rls"]);

  console.log("\nRelease checks passed.\n");
  console.log(RELEASE_BUILD_COMMANDS[0]);
  console.log(`cd apps/mobile && ${RELEASE_BUILD_COMMANDS[1]}`);
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
