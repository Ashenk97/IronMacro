import fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

import { BatchWriter, CATALOG_CHUNK_SIZE, upsertMasterRows } from "./batch-insert.ts";
import { iterateExerciseDb, readExerciseDbFile } from "./exercisedb.ts";
import { fetchWithRetry } from "./http.ts";
import { streamJsonlFile } from "./jsonl-stream.ts";
import {
  toExerciseDb,
  toFood,
  type MasterFoodRow,
  type OpenFoodFactsProduct,
} from "./transform.ts";

const OPEN_FOOD_FACTS_DUMP =
  "https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz";

interface CliOptions {
  exercises: boolean;
  foods: boolean;
  dryRun: boolean;
  help: boolean;
  download: boolean;
  limit: number | undefined;
  batchSize: number;
  foodsFile: string | undefined;
  exercisesFile: string | undefined;
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
loadEnvFile(resolve(scriptDir, "../.env"));
loadEnvFile(resolve(scriptDir, "../../../.env"));

const options = parseArgs(process.argv.slice(2));

if (options.help) {
  console.log(`Usage: pnpm --filter @ironmacro/db ingest [options]

Streams an Open Food Facts JSONL dump into master_foods and batch-upserts
the ExerciseDB dataset into master_exercises.

Foods are read with fs.createReadStream, one JSON object at a time, and
written in chunks of ${CATALOG_CHUNK_SIZE}. Pass --foods-file, or --download
to fetch the bulk gzip dump to a temp file and then stream that file.

ExerciseDB rows map target muscles, body parts, equipment, and GIF URLs.
Apply supabase/migrations/20261109162019_master_exercise_gif_url.sql before
writing exercises. The ExerciseDB GitHub repository documents this dataset;
the free JSON API is the bulk file the project publishes.

Open Food Facts data is ODbL. Attribute the ExerciseDB free dataset to AscendAPI.

Options:
  --exercises              Ingest exercises only
  --foods                  Ingest foods only
  --foods-file <path>      Local .jsonl or .jsonl.gz dump
  --download               Download the Open Food Facts dump, then stream it
  --exercises-file <path>  Local ExerciseDB JSON array
  --limit <n>              Stop after n accepted rows per source
  --batch-size <n>         Rows per upsert (default ${CATALOG_CHUNK_SIZE})
  --dry-run                Transform and count rows without writing
  --help                   Show this help

Writes require SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
`);
  process.exit(0);
}

await main(options);

async function main(cli: CliOptions): Promise<void> {
  if (cli.foods && !cli.foodsFile && !cli.download) {
    throw new Error(
      "Food ingestion needs --foods-file <path> or --download. The dump is streamed from disk with fs.createReadStream.",
    );
  }
  if (cli.foodsFile && !fs.existsSync(cli.foodsFile)) {
    throw new Error(`Food dump not found: ${cli.foodsFile}`);
  }
  if (cli.exercisesFile && !fs.existsSync(cli.exercisesFile)) {
    throw new Error(`Exercise dataset not found: ${cli.exercisesFile}`);
  }

  const supabase = cli.dryRun ? null : createServiceClient();

  if (cli.exercises) {
    let ready = 0;
    const writer = new BatchWriter(async (batch) => {
      if (supabase) await upsertMasterRows(supabase, "master_exercises", batch);
      ready += batch.length;
      console.log(`exercises progress: ${ready}`);
    }, cli.batchSize);
    const source = cli.exercisesFile
      ? await readExerciseDbFile(cli.exercisesFile)
      : iterateExerciseDb();
    const skipped = await pipeRows(source, toExerciseDb, writer, cli.limit);
    console.log(
      `exercises: ${ready} ready, ${skipped} skipped${cli.dryRun ? " (dry run)" : ""}`,
    );
  }

  if (cli.foods) {
    const dumpPath = await materializeFoodDump(cli);
    let ready = 0;
    const writer = new BatchWriter<MasterFoodRow>(async (batch) => {
      if (supabase) await upsertMasterRows(supabase, "master_foods", batch);
      ready += batch.length;
      console.log(`foods progress: ${ready}`);
    }, cli.batchSize);
    const { skipped, malformed } = await pipeFoods(dumpPath, writer, cli.limit);
    console.log(
      `foods: ${ready} ready, ${skipped} skipped, ${malformed} malformed${cli.dryRun ? " (dry run)" : ""}`,
    );
  }
}

async function pipeRows<Item, Row extends { slug: string }>(
  source: AsyncIterable<Item> | readonly Item[],
  mapRow: (item: Item) => Row | null,
  writer: BatchWriter<Row>,
  limit: number | undefined,
): Promise<number> {
  let skipped = 0;
  let accepted = 0;
  for await (const item of asAsync(source)) {
    const row = mapRow(item);
    if (!row) {
      skipped += 1;
      continue;
    }
    await writer.push(row);
    accepted += 1;
    if (limit !== undefined && accepted >= limit) break;
  }
  await writer.flush();
  return skipped;
}

async function* asAsync<Item>(
  source: AsyncIterable<Item> | readonly Item[],
): AsyncGenerator<Item> {
  if (Symbol.asyncIterator in source) {
    yield* source as AsyncIterable<Item>;
    return;
  }
  for (const item of source as readonly Item[]) yield item;
}

async function pipeFoods(
  filePath: string,
  writer: BatchWriter<MasterFoodRow>,
  limit: number | undefined,
): Promise<{ skipped: number; malformed: number }> {
  let skipped = 0;
  let malformed = 0;
  let accepted = 0;
  for await (const item of streamJsonlFile(filePath)) {
    if (!item.ok) {
      malformed += 1;
      continue;
    }
    const row = toFood(item.value as OpenFoodFactsProduct);
    if (!row) {
      skipped += 1;
      continue;
    }
    await writer.push(row);
    accepted += 1;
    if (limit !== undefined && accepted >= limit) break;
  }
  await writer.flush();
  return { skipped, malformed };
}

async function materializeFoodDump(cli: CliOptions): Promise<string> {
  if (cli.foodsFile) return cli.foodsFile;

  const destination = join(tmpdir(), `openfoodfacts-${process.pid}.jsonl.gz`);
  console.log(`downloading Open Food Facts dump to ${destination}`);
  const response = await fetchWithRetry(
    OPEN_FOOD_FACTS_DUMP,
    fetch,
    "application/gzip, application/octet-stream, */*",
  );
  if (!response.body) {
    throw new Error("Open Food Facts dump response had no body");
  }
  await pipeline(
    Readable.fromWeb(response.body as unknown as NodeWebStream),
    fs.createWriteStream(destination),
  );
  console.log(`streaming ${destination}`);
  return destination;
}

function createServiceClient() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Catalog writes use the service role because master tables are read-only for signed-in users.",
    );
  }
  if (serviceRoleKey.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is a publishable key. Use the service role key.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    exercises: false,
    foods: false,
    dryRun: false,
    help: false,
    download: false,
    limit: undefined,
    batchSize: CATALOG_CHUNK_SIZE,
    foodsFile: undefined,
    exercisesFile: undefined,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--exercises") options.exercises = true;
    else if (arg === "--foods") options.foods = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--download") options.download = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--limit") options.limit = readPositiveInteger(argv, ++index, "--limit");
    else if (arg === "--batch-size") {
      options.batchSize = readPositiveInteger(argv, ++index, "--batch-size");
    } else if (arg === "--foods-file") {
      options.foodsFile = readPath(argv, ++index, "--foods-file");
    } else if (arg === "--exercises-file") {
      options.exercisesFile = readPath(argv, ++index, "--exercises-file");
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!options.exercises && !options.foods) {
    options.exercises = true;
    options.foods = true;
  }
  return options;
}

function readPositiveInteger(argv: string[], index: number, flag: string): number {
  const value = Number(argv[index]);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${flag} expects a positive integer`);
  }
  return value;
}

function readPath(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value || value.startsWith("-")) {
    throw new Error(`${flag} expects a file path`);
  }
  return value;
}

function loadEnvFile(path: string): void {
  if (!fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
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
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
