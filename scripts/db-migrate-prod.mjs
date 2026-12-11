import { migrateProdArgs, runSupabase } from "./db-remote.mjs";

console.log("Applying pending migrations on the linked Supabase project. Seed data is not loaded.");
process.exitCode = runSupabase(migrateProdArgs);
