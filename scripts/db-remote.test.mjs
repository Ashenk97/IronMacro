import assert from "node:assert/strict";
import test from "node:test";

import { assertProductionArgs, backupDataArgs, backupSchemaArgs, migrateProdArgs } from "./db-remote.mjs";

test("production migrate pushes the linked project and does not reseed", () => {
  assert.deepEqual(migrateProdArgs, ["db", "push", "--remote", "--yes"]);
  assert.doesNotThrow(() => assertProductionArgs(migrateProdArgs));
  assert.throws(() => assertProductionArgs(["db", "push", "--remote", "--include-seed"]));
  assert.throws(() => assertProductionArgs(["db", "reset", "--remote"]));
  assert.throws(() => assertProductionArgs(["db", "push", "--yes"]));
});

test("production backup dumps the linked project schema and data", () => {
  assert.deepEqual(backupSchemaArgs("backups/schema.sql"), ["db", "dump", "--remote", "--file", "backups/schema.sql"]);
  assert.deepEqual(backupDataArgs("backups/data.sql"), [
    "db",
    "dump",
    "--remote",
    "--data-only",
    "--use-copy",
    "--file",
    "backups/data.sql",
  ]);
  assert.equal(backupDataArgs("backups/data.sql").includes("--exclude"), false);
});
