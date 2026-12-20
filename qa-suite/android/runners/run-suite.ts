import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { upcPng } from "./barcode-image.ts";
import {
  ANDROID_PACKAGE,
  ASYNC_STORAGE_DB,
  BARCODE_UPC,
  DELETE_CANCEL_RATIO,
  DELETE_COMMIT_RATIO,
  DUPLICATE_RATIO,
  alarmDelaySeconds,
  asyncStorageExistsCommand,
  asyncStorageProbeCommand,
  asyncStorageTableReadySql,
  boundsFor,
  clearCatalogWalCommand,
  countQueryResult,
  emulatorConsolePort,
  exerciseCatalogSeedSql,
  forceStopCommand,
  grantCommand,
  launchAppCommand,
  screenshotSaveCommand,
  uiDumpCommand,
  uiDumpReadCommand,
  visibleTexts,
  homeCommand,
  horizontalSwipe,
  maestroArgs,
  radioCommands,
  removeEmptyAsyncStorageCommand,
  restAlertScheduled,
  seedBarcodeCommand,
  seededCatalogSql,
  swipeCommand,
  unsyncedSetsCommand,
  virtualSceneCommand,
  type Bounds,
} from "./commands.ts";
import { logcatCommand } from "./logcat.ts";
import { writeAndroidResult } from "./allure-result.ts";

const androidRoot = fileURLToPath(new URL("..", import.meta.url));
const resultsDir = fileURLToPath(new URL("../../allure-results", import.meta.url));

interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

export async function runAndroidSuite(options: { serial?: string } = {}): Promise<void> {
  const serial = options.serial ?? (await detectSerial());
  const testRunId = `qa_android_${Date.now()}`;
  const failures: string[] = [];

  await seedExerciseCatalog(serial);
  await recordScreen(serial, "after-seed");

  await runScenario(serial, testRunId, "starter-template-blank", "flows/starter-blank.yaml", async () => {
    await maestro(serial, "flows/starter-blank.yaml");
  }).catch((error: unknown) => failures.push(messageOf(error)));

  await runScenario(serial, testRunId, "starter-template-import", "flows/starter-import.yaml", async () => {
    await maestro(serial, "flows/starter-import.yaml");
  }).catch((error: unknown) => failures.push(messageOf(error)));

  await runScenario(serial, testRunId, "gym-dead-zone", "flows/start-superset.yaml", async () => {
    try {
      await radios(serial, "enable");
      await maestro(serial, "flows/start-superset.yaml");
      await radios(serial, "disable");
      await maestro(serial, "flows/log-superset-sets.yaml");
      await adb(serial, forceStopCommand());
      await maestro(serial, "flows/assert-recovery.yaml");
      await radios(serial, "enable");
      await maestro(serial, "flows/resume-and-flush.yaml");
      const pending = await adb(serial, unsyncedSetsCommand());
      const count = countQueryResult(`${pending.stdout}\n${pending.stderr}`);
      if (pending.code !== 0 || count == null) {
        throw new Error(`Could not read the workout SQLite queue.\n${pending.stdout}\n${pending.stderr}`);
      }
      if (process.env.IRONMACRO_QA_REMOTE_SYNC !== "0" && count !== 0) {
        throw new Error(`Background flush left ${count} unsynced sets in ironmacro-workouts.db.`);
      }
    } finally {
      await radios(serial, "enable");
    }
  }).catch((error: unknown) => failures.push(messageOf(error)));

  await runScenario(serial, testRunId, "gesture-thresholds", "flows/prepare-set-row.yaml", async () => {
    await maestro(serial, "flows/prepare-set-row.yaml");
    await swipeSetRow(serial, "left", DELETE_CANCEL_RATIO);
    await maestro(serial, "flows/assert-row-kept.yaml");
    await swipeSetRow(serial, "left", DELETE_COMMIT_RATIO);
    await maestro(serial, "flows/assert-row-deleted.yaml");
    await maestro(serial, "flows/prepare-set-row.yaml");
    await swipeSetRow(serial, "right", DUPLICATE_RATIO);
    await maestro(serial, "flows/assert-row-duplicated.yaml");
  }).catch((error: unknown) => failures.push(messageOf(error)));

  await runScenario(serial, testRunId, "barcode-and-rest-alert", "flows/scan-barcode.yaml", async () => {
    await adb(serial, grantCommand("android.permission.CAMERA"));
    await adb(serial, grantCommand("android.permission.POST_NOTIFICATIONS"));
    await maestro(serial, "flows/open-search.yaml");
    await adb(serial, forceStopCommand());
    await adb(serial, clearCatalogWalCommand());
    const seeded = await adb(serial, seedBarcodeCommand());
    if (seeded.code !== 0) {
      throw new Error(`Could not seed ${BARCODE_UPC} into the catalog database.\n${seeded.stderr}`);
    }
    await injectBarcode(serial);
    await maestro(serial, "flows/scan-barcode.yaml");
    await maestro(serial, "flows/start-rest.yaml");
    await adb(serial, homeCommand());
    const notifications = await adb(serial, ["shell", "dumpsys", "notification", "--noredact"]);
    const alarms = await adb(serial, ["shell", "dumpsys", "alarm"]);
    if (!restAlertScheduled(notifications.stdout, alarms.stdout)) {
      const delays = alarmDelaySeconds(alarms.stdout, ANDROID_PACKAGE);
      throw new Error(
        `Rest alert was not scheduled for about 90 seconds. Alarm delays for ${ANDROID_PACKAGE}: ${delays.join(", ") || "none"}.`,
      );
    }
  }).catch((error: unknown) => failures.push(messageOf(error)));

  if (failures.length > 0) {
    throw new Error(failures.join("\n\n"));
  }
}

async function runScenario(
  serial: string,
  testRunId: string,
  name: string,
  flow: string,
  work: () => Promise<void>,
): Promise<void> {
  try {
    await work();
    const logcat = await readLogcat(serial);
    await writeAndroidResult({
      resultsDir,
      name,
      flow,
      testRunId,
      status: "passed",
      message: "",
      logcat,
    });
  } catch (error) {
    const screen = await recordScreen(serial, name).catch((screenError: unknown) => messageOf(screenError));
    const logcat = await readAppLogcat(serial).catch(() => "");
    const message = `${messageOf(error)}\n${screen}`;
    await writeAndroidResult({
      resultsDir,
      name,
      flow,
      testRunId,
      status: "failed",
      message,
      logcat,
    });
    throw error;
  }
}

async function seedExerciseCatalog(serial: string): Promise<void> {
  await launchForStorage(serial);
  let last = "";
  for (let attempt = 0; attempt < 45; attempt += 1) {
    await delay(2000);
    const present = await adb(serial, asyncStorageExistsCommand());
    if (present.code !== 0) {
      const probe = await adb(serial, asyncStorageProbeCommand());
      last = `AsyncStorage database is not on the device yet.\n${present.stdout}\n${present.stderr}\n${probe.stdout}\n${probe.stderr}`.trim();
      if (attempt > 0 && attempt % 5 === 0) await launchForStorage(serial);
      continue;
    }

    // sqlite3 creates an empty file when the path is missing, and that file hides the Room schema.
    await adb(serial, forceStopCommand());
    const ready = await sqlite(serial, ASYNC_STORAGE_DB, asyncStorageTableReadySql());
    const tables = countQueryResult(`${ready.stdout}\n${ready.stderr}`);
    if (ready.code !== 0 || tables !== 1) {
      last = `AsyncStorage is not ready.\n${ready.stdout}\n${ready.stderr}`.trim();
      if (tables === 0) await adb(serial, removeEmptyAsyncStorageCommand());
      await launchForStorage(serial);
      continue;
    }

    const seeded = await sqlite(serial, ASYNC_STORAGE_DB, exerciseCatalogSeedSql());
    const stored = await sqlite(serial, ASYNC_STORAGE_DB, seededCatalogSql());
    const rows = countQueryResult(`${stored.stdout}\n${stored.stderr}`);
    if (seeded.code === 0 && stored.code === 0 && rows === 1) return;
    last = `${seeded.stdout}\n${seeded.stderr}\n${stored.stdout}\n${stored.stderr}`.trim();
    await launchForStorage(serial);
  }
  const logcat = await readAppLogcat(serial).catch(() => "");
  throw new Error(`Could not seed the on-device exercise catalog.\n${last}\n${logcat}`);
}

async function launchForStorage(serial: string): Promise<void> {
  const launched = await adb(serial, launchAppCommand());
  const output = `${launched.stdout}\n${launched.stderr}`;
  if (launched.code !== 0 || /Error|Exception/i.test(output)) {
    throw new Error(`Could not launch ${ANDROID_PACKAGE} to create AsyncStorage.\n${output}`);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sqlite(serial: string, dbRelativePath: string, sql: string): Promise<CommandResult> {
  const hostSql = path.join(tmpdir(), "ironmacro-exercise-seed.sql");
  await writeFile(hostSql, `${sql}\n`);
  const pushed = await command("adb", ["-s", serial, "push", hostSql, "/data/local/tmp/ironmacro-exercise-seed.sql"]);
  if (pushed.code !== 0) return pushed;
  return command("adb", [
    "-s",
    serial,
    "shell",
    `cat /data/local/tmp/ironmacro-exercise-seed.sql | run-as ${ANDROID_PACKAGE} sqlite3 ${dbRelativePath}`,
  ]);
}

async function radios(serial: string, mode: "disable" | "enable"): Promise<void> {
  for (const command of radioCommands(mode)) {
    const result = await adb(serial, command);
    if (result.code !== 0) {
      throw new Error(`adb ${command.join(" ")} failed.\n${result.stderr || result.stdout}`);
    }
  }
}

async function swipeSetRow(serial: string, direction: "left" | "right", ratio: number): Promise<void> {
  const bounds = await setRowBounds(serial);
  const points = horizontalSwipe(bounds, direction, ratio);
  const result = await adb(serial, swipeCommand(points));
  if (result.code !== 0) throw new Error(`Swipe failed.\n${result.stderr}`);
}

async function setRowBounds(serial: string): Promise<Bounds> {
  await adb(serial, ["shell", "uiautomator", "dump", "/sdcard/window.xml"]);
  const dumped = await adb(serial, ["exec-out", "cat", "/sdcard/window.xml"]);
  const bounds = boundsFor(dumped.stdout, "workout-set-row") ?? boundsFor(dumped.stdout, "Set 1");
  if (!bounds) throw new Error("Could not find a workout set row in the UI dump.");
  return bounds;
}

async function injectBarcode(serial: string): Promise<void> {
  const port = emulatorConsolePort(serial);
  if (port == null) throw new Error(`Barcode injection needs an emulator serial. Got "${serial}".`);
  const imagePath = path.join(tmpdir(), "ironmacro-upc.png").replaceAll("\\", "/");
  await writeFile(imagePath, upcPng());
  const tokenPath = path.join(homedir(), ".emulator_console_auth_token");
  const token = (await readFile(tokenPath, "utf8").catch(() => "")).trim();
  if (!token) throw new Error(`Missing emulator console token at ${tokenPath}.`);
  await emulatorConsole(port, token, virtualSceneCommand(imagePath));
}

function emulatorConsole(port: number, token: string, command: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    let buffer = "";
    const fail = (error: Error) => {
      socket.destroy();
      reject(error);
    };
    socket.setTimeout(8000, () => fail(new Error("Emulator console timed out.")));
    socket.on("error", fail);
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      if (buffer.includes("Android Console") && !buffer.includes("OK")) {
        socket.write(`auth ${token}\n`);
      }
      if (buffer.includes("OK") && !buffer.includes(command)) {
        socket.write(`${command}\n`);
      }
      if (buffer.includes(command) && buffer.lastIndexOf("OK") > buffer.indexOf(command)) {
        socket.end("quit\n");
        resolve();
      }
    });
  });
}

async function maestro(serial: string, flow: string): Promise<void> {
  const result = await command("maestro", maestroArgs(flow, serial), androidRoot);
  if (result.code !== 0) {
    throw new Error(`maestro ${flow} exited ${result.code}.\n${result.stdout}\n${result.stderr}`);
  }
}

async function adb(serial: string, args: string[]): Promise<CommandResult> {
  const result = await command("adb", ["-s", serial, ...args]);
  return result;
}

async function recordScreen(serial: string, label: string): Promise<string> {
  await mkdir(resultsDir, { recursive: true });
  await adb(serial, launchAppCommand());
  await delay(8000);
  const dumped = await adb(serial, uiDumpCommand());
  const xml = dumped.code === 0 ? await adb(serial, uiDumpReadCommand()) : dumped;
  const texts = visibleTexts(xml.stdout);
  const summary = `Screen ${label}: ${texts.join(" | ") || "no visible text"}`;
  console.log(summary);
  await writeFile(path.join(resultsDir, `${label}-window.xml`), xml.stdout || xml.stderr);
  const shot = await adb(serial, screenshotSaveCommand());
  if (shot.code === 0) {
    await command("adb", ["-s", serial, "pull", "/sdcard/ironmacro-qa.png", path.join(resultsDir, `${label}.png`)]);
  }
  return summary;
}

async function readLogcat(serial: string): Promise<string> {
  const result = await command("adb", logcatCommand(serial));
  return `${result.stdout}\n${result.stderr}`.trim();
}

async function readAppLogcat(serial: string): Promise<string> {
  const pid = await adb(serial, ["shell", "pidof", ANDROID_PACKAGE]);
  const id = pid.stdout.trim().split(/\s+/)[0];
  if (!id) return readLogcat(serial);
  const result = await command("adb", ["-s", serial, "logcat", "-d", "--pid", id, "-v", "threadtime"]);
  return `${result.stdout}\n${result.stderr}`.trim();
}

async function detectSerial(): Promise<string> {
  const result = await command("adb", ["devices"]);
  if (result.code !== 0) throw new Error(`adb devices failed.\n${result.stderr}`);
  const ids = result.stdout
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts[1] === "device" && parts[0])
    .map((parts) => parts[0] as string);
  const emulator = ids.find((id) => id.startsWith("emulator-"));
  const serial = emulator ?? ids[0];
  if (!serial) throw new Error("No Android emulator is connected. Start one, then rerun this suite.");
  return serial;
}

function command(bin: string, args: string[], cwd?: string, stdin?: string): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, shell: process.platform === "win32" });
    if (stdin) child.stdin?.end(stdin);
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
