import { assertSerial } from "./logcat.ts";

export const ANDROID_PACKAGE = "com.ironmacro.app";

/** Left of 50% springs back. Past 50% deletes. Right of 25% duplicates. */
export const DELETE_CANCEL_RATIO = 0.3;
export const DELETE_COMMIT_RATIO = 0.55;
export const DUPLICATE_RATIO = 0.3;

export const REST_CHANNEL_ID = "rest-timer";
export const REST_NOTIFICATION_ID = "rest-complete";
export const REST_NOTIFICATION_TITLE = "Rest complete";

export const BARCODE_UPC = "012345678905";
export const BARCODE_FOOD = "Greek yogurt";

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function adbArgs(serial: string | undefined, args: readonly string[]): string[] {
  const prefix = serial ? ["-s", assertSerial(serial)] : [];
  return [...prefix, ...args];
}

/** The two radio commands the gym dead-zone uses, in order. */
export function radioCommands(mode: "disable" | "enable"): string[][] {
  return [
    ["shell", "svc", "wifi", mode],
    ["shell", "svc", "data", mode],
  ];
}

export function forceStopCommand(): string[] {
  return ["shell", "am", "force-stop", ANDROID_PACKAGE];
}

export function homeCommand(): string[] {
  return ["shell", "input", "keyevent", "KEYCODE_HOME"];
}

export function grantCommand(permission: string): string[] {
  return ["shell", "pm", "grant", ANDROID_PACKAGE, permission];
}

export function swipeCommand(points: readonly [number, number, number, number], durationMs = 350): string[] {
  const [x1, y1, x2, y2] = points;
  return ["shell", "input", "swipe", String(x1), String(y1), String(x2), String(y2), String(durationMs)];
}

export function maestroArgs(flow: string, serial: string | undefined, env: Record<string, string> = {}): string[] {
  const args = ["test"];
  for (const [key, value] of Object.entries(env)) args.push("-e", `${key}=${value}`);
  args.push(flow);
  return serial ? ["--device", assertSerial(serial), ...args] : args;
}

/**
 * Finger travel as a fraction of the row width.
 * Left starts near the right edge. Right starts near the left edge.
 */
export function horizontalSwipe(
  bounds: Bounds,
  direction: "left" | "right",
  ratio: number,
): [number, number, number, number] {
  const width = bounds.right - bounds.left;
  const y = Math.round((bounds.top + bounds.bottom) / 2);
  const travel = Math.max(1, Math.round(width * ratio));
  if (direction === "left") {
    const start = bounds.right - 24;
    return [start, y, start - travel, y];
  }
  const start = bounds.left + 24;
  return [start, y, Math.min(bounds.right - 8, start + travel), y];
}

export function travelRatio(bounds: Bounds, points: readonly [number, number, number, number]): number {
  const width = bounds.right - bounds.left;
  if (!(width > 0)) return 0;
  return Math.abs(points[2] - points[0]) / width;
}

/** First UIAutomator node whose attributes mention the needle. */
export function boundsFor(xml: string, needle: string): Bounds | null {
  const nodes = xml.match(/<node\b[^>]*>/g) ?? [];
  for (const node of nodes) {
    if (!node.includes(needle)) continue;
    const bounds = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (!bounds?.[1] || !bounds[2] || !bounds[3] || !bounds[4]) continue;
    return { left: Number(bounds[1]), top: Number(bounds[2]), right: Number(bounds[3]), bottom: Number(bounds[4]) };
  }
  return null;
}

const CATALOG_DB = "files/SQLite/ironmacro-catalog.db";
const WORKOUT_DB = "files/SQLite/ironmacro-workouts.db";
/** Room file for the default AsyncStorage export. sqlite3 creates this file if it is missing. */
export const ASYNC_STORAGE_DB = "databases/AsyncStorage";

export function barcodeSeedSql(): string {
  return [
    `create table if not exists master_food_barcodes (`,
    `barcode text primary key, remote_id integer not null, name text not null,`,
    `brand text not null default '', serving_size real not null, serving_unit text not null,`,
    `calories real not null, protein real not null, carbs real not null, fat real not null);`,
    `insert into master_food_barcodes`,
    `(barcode, remote_id, name, brand, serving_size, serving_unit, calories, protein, carbs, fat)`,
    `values ('${BARCODE_UPC}', 4, '${BARCODE_FOOD}', 'Olympia', 150, 'g', 130, 15, 6, 4)`,
    `on conflict(barcode) do update set name = excluded.name, brand = excluded.brand;`,
    `pragma wal_checkpoint(truncate);`,
  ].join(" ");
}

export function unsyncedSetsSql(): string {
  return "select count(*) from workout_sets where remote_id is null and exercise_id > 0;";
}

/** One device-shell string so the SQL stays a single sqlite3 argument. */
export function sqliteCommand(dbRelativePath: string, sql: string): string[] {
  if (sql.includes('"')) throw new Error("SQLite script cannot contain double quotes.");
  return ["shell", `run-as ${ANDROID_PACKAGE} sqlite3 ${dbRelativePath} "${sql}"`];
}

export function seedBarcodeCommand(): string[] {
  return sqliteCommand(CATALOG_DB, barcodeSeedSql());
}

/** Bench Press and Barbell Row, enough for the Android workout flows on a fresh install. */
export function exerciseCatalogSeedSql(): string {
  const catalog = JSON.stringify([
    {
      id: 2,
      slug: "bench-press",
      name: "Bench Press",
      equipment: "Barbell",
      primary_muscles: ["Pectorals"],
      default_rep_min: 8,
      default_rep_max: 15,
    },
    {
      id: 3,
      slug: "barbell-row",
      name: "Barbell Row",
      equipment: "Barbell",
      primary_muscles: ["Back"],
      default_rep_min: 8,
      default_rep_max: 15,
    },
  ]);
  return `INSERT OR REPLACE INTO Storage (key, value) VALUES ('ironmacro.master-exercises', '${catalog}');`;
}

/** 1 only after the app has created the Room Storage table. */
export function asyncStorageTableReadySql(): string {
  return "select count(*) from sqlite_master where type = 'table' and name = 'Storage';";
}

/** 1 when the seeded catalog contains the Bench Press row the workout flows tap. */
export function seededCatalogSql(): string {
  return "select count(*) from Storage where key = 'ironmacro.master-exercises' and value like '%Bench Press%';";
}

export function asyncStorageExistsCommand(): string[] {
  return ["shell", `run-as ${ANDROID_PACKAGE} ls ${ASYNC_STORAGE_DB}`];
}

/** Drop a database sqlite3 created before Room wrote the Storage table. */
export function removeEmptyAsyncStorageCommand(): string[] {
  return [
    "shell",
    `run-as ${ANDROID_PACKAGE} sh -c "rm -f ${ASYNC_STORAGE_DB} ${ASYNC_STORAGE_DB}-wal ${ASYNC_STORAGE_DB}-shm"`,
  ];
}

export function launchAppCommand(): string[] {
  return ["shell", "am", "start", "-W", "-n", `${ANDROID_PACKAGE}/.MainActivity`];
}

export function uiDumpCommand(): string[] {
  return ["shell", "uiautomator", "dump", "/sdcard/window.xml"];
}

export function uiDumpReadCommand(): string[] {
  return ["exec-out", "cat", "/sdcard/window.xml"];
}

export function screenshotSaveCommand(): string[] {
  return ["shell", "screencap", "-p", "/sdcard/ironmacro-qa.png"];
}

/** Visible labels from a uiautomator dump, in document order. */
export function visibleTexts(xml: string): string[] {
  const texts: string[] = [];
  for (const node of xml.match(/<node\b[^>]*>/g) ?? []) {
    const text = node.match(/\btext="([^"]*)"/)?.[1]?.trim();
    const label = node.match(/\bcontent-desc="([^"]*)"/)?.[1]?.trim();
    for (const value of [text, label]) {
      if (value && !texts.includes(value)) texts.push(value);
    }
  }
  return texts;
}

export function asyncStorageProbeCommand(): string[] {
  return [
    "shell",
    `run-as ${ANDROID_PACKAGE} sh -c "echo pid:\\$(pidof ${ANDROID_PACKAGE}); ls -la .; ls -la databases; ls -la files"`,
  ];
}

export function unsyncedSetsCommand(): string[] {
  return sqliteCommand(WORKOUT_DB, unsyncedSetsSql());
}

export function clearCatalogWalCommand(): string[] {
  return ["shell", "run-as", ANDROID_PACKAGE, "rm", "-f", `${CATALOG_DB}-wal`, `${CATALOG_DB}-shm`];
}

/** Emulator console command. The PNG path is on the host and must not contain spaces. */
export function virtualSceneCommand(hostPngPath: string): string {
  if (/\s/.test(hostPngPath)) throw new Error(`Barcode image path must not contain spaces: ${hostPngPath}`);
  return `virtualscene-image poster ${hostPngPath}`;
}

export function emulatorConsolePort(serial: string): number | null {
  const match = /^emulator-(\d+)$/.exec(serial);
  return match?.[1] ? Number(match[1]) : null;
}

/**
 * A scheduled rest alert is either already posted or sitting on AlarmManager
 * about 90 seconds out, which is the rest duration.
 */
export function restAlertScheduled(notificationDump: string, alarmDump: string): boolean {
  const combined = `${notificationDump}\n${alarmDump}`;
  if (/Rest complete|rest-timer|rest-complete/i.test(combined) && combined.includes(ANDROID_PACKAGE)) return true;
  return alarmDelaySeconds(alarmDump, ANDROID_PACKAGE).some((seconds) => seconds >= 60 && seconds <= 95);
}

export function alarmDelaySeconds(dump: string, pkg: string): number[] {
  const delays: number[] = [];
  const lines = dump.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const window = lines.slice(index, index + 6).join(" ");
    if (!window.includes(pkg)) continue;
    const minute = /\+(\d+)m(\d+)s/.exec(window);
    if (minute?.[1] && minute[2]) {
      delays.push(Number(minute[1]) * 60 + Number(minute[2]));
      continue;
    }
    const seconds = /\+(\d+)s/.exec(window);
    if (seconds?.[1]) delays.push(Number(seconds[1]));
  }
  return delays;
}

export function countQueryResult(stdout: string): number | null {
  const match = stdout.match(/(\d+)/);
  return match?.[1] ? Number(match[1]) : null;
}
