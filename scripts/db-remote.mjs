import { spawnSync } from "node:child_process";

/** Applies pending migrations on the linked remote project. Seed files are not included. */
export const migrateProdArgs = ["db", "push", "--remote", "--yes"];

export function backupSchemaArgs(file) {
  return ["db", "dump", "--remote", "--file", file];
}

export function backupDataArgs(file) {
  return ["db", "dump", "--remote", "--data-only", "--use-copy", "--file", file];
}

export function assertProductionArgs(args) {
  const rendered = args.join(" ");
  if (!args.includes("--remote")) {
    throw new Error("Production database commands must target the linked project with --remote.");
  }
  if (args.includes("reset") || rendered.includes("include-seed") || rendered.includes("db reset")) {
    throw new Error("Production commands must not reset or reseed master food and exercise tables.");
  }
}

export function runSupabase(args) {
  assertProductionArgs(args);
  const result = spawnSync("supabase", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}
