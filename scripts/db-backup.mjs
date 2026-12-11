import { mkdirSync } from "node:fs";
import path from "node:path";

import { backupDataArgs, backupSchemaArgs, runSupabase } from "./db-remote.mjs";

const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const directory = path.join(process.cwd(), "backups");
mkdirSync(directory, { recursive: true });

const schemaFile = path.join(directory, `ironmacro-${stamp}-schema.sql`);
const dataFile = path.join(directory, `ironmacro-${stamp}-data.sql`);

console.log(`Writing the linked project schema to ${schemaFile}`);
const schemaStatus = runSupabase(backupSchemaArgs(schemaFile));
if (schemaStatus !== 0) {
  process.exitCode = schemaStatus;
} else {
  console.log(`Writing the linked project data to ${dataFile}`);
  process.exitCode = runSupabase(backupDataArgs(dataFile));
}
