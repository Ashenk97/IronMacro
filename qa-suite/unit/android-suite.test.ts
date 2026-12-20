import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { upcModules, upcPng } from "../android/runners/barcode-image.ts";
import {
  BARCODE_FOOD,
  BARCODE_UPC,
  DELETE_CANCEL_RATIO,
  DELETE_COMMIT_RATIO,
  DUPLICATE_RATIO,
  alarmDelaySeconds,
  asyncStorageExistsCommand,
  asyncStorageProbeCommand,
  visibleTexts,
  asyncStorageTableReadySql,
  barcodeSeedSql,
  exerciseCatalogSeedSql,
  boundsFor,
  countQueryResult,
  emulatorConsolePort,
  forceStopCommand,
  horizontalSwipe,
  radioCommands,
  removeEmptyAsyncStorageCommand,
  restAlertScheduled,
  seededCatalogSql,
  travelRatio,
  unsyncedSetsSql,
  virtualSceneCommand,
} from "../android/runners/commands.ts";

const ROW = { left: 20, top: 400, right: 420, bottom: 480 };

describe("android fault commands", () => {
  it("cuts and restores both radios, then force-stops the app", () => {
    expect(radioCommands("disable")).toEqual([
      ["shell", "svc", "wifi", "disable"],
      ["shell", "svc", "data", "disable"],
    ]);
    expect(radioCommands("enable")).toEqual([
      ["shell", "svc", "wifi", "enable"],
      ["shell", "svc", "data", "enable"],
    ]);
    expect(forceStopCommand()).toEqual(["shell", "am", "force-stop", "com.ironmacro.app"]);
  });

  it("cancels a 30 percent left drag and deletes past half the row", () => {
    const cancel = horizontalSwipe(ROW, "left", DELETE_CANCEL_RATIO);
    const commit = horizontalSwipe(ROW, "left", DELETE_COMMIT_RATIO);
    const duplicate = horizontalSwipe(ROW, "right", DUPLICATE_RATIO);
    expect(travelRatio(ROW, cancel)).toBeLessThan(0.5);
    expect(travelRatio(ROW, cancel)).toBeGreaterThan(0.25);
    expect(travelRatio(ROW, commit)).toBeGreaterThan(0.5);
    expect(travelRatio(ROW, duplicate)).toBeGreaterThan(0.25);
    expect(cancel[0]).toBeGreaterThan(cancel[2]);
    expect(duplicate[2]).toBeGreaterThan(duplicate[0]);
  });

  it("reads the set row bounds from a UI dump", () => {
    const xml = `<hierarchy><node resource-id="workout-set-row" text="Set 1" bounds="[20,400][420,480]" /></hierarchy>`;
    expect(boundsFor(xml, "workout-set-row")).toEqual(ROW);
  });

  it("seeds the known UPC and counts unsynced workout sets", () => {
    expect(barcodeSeedSql()).toContain(BARCODE_UPC);
    expect(barcodeSeedSql()).toContain(BARCODE_FOOD);
    expect(exerciseCatalogSeedSql()).toContain("Bench Press");
    expect(exerciseCatalogSeedSql()).toContain("Barbell Row");
    expect(exerciseCatalogSeedSql()).toContain("ironmacro.master-exercises");
    expect(asyncStorageTableReadySql()).toContain("name = 'Storage'");
    expect(seededCatalogSql()).toContain("Bench Press");
    expect(asyncStorageExistsCommand()).toEqual(["shell", "run-as com.ironmacro.app ls databases/AsyncStorage"]);
    expect(asyncStorageProbeCommand()[1]).toContain("ls -la databases");
    expect(
      visibleTexts(
        `<hierarchy><node text="Command" content-desc="" /><node text="" content-desc="Train" /><node text="Command" content-desc="" /></hierarchy>`,
      ),
    ).toEqual(["Command", "Train"]);
    expect(removeEmptyAsyncStorageCommand()[1]).toContain("databases/AsyncStorage-wal");
    expect(unsyncedSetsSql()).toContain("remote_id is null");
    expect(countQueryResult("2\n")).toBe(2);
    expect(emulatorConsolePort("emulator-5554")).toBe(5554);
    expect(emulatorConsolePort("phone")).toBeNull();
    expect(virtualSceneCommand("C:/Temp/ironmacro-upc.png")).toBe(
      "virtualscene-image poster C:/Temp/ironmacro-upc.png",
    );
  });

  it("recognises a rest alert scheduled about 90 seconds out", () => {
    const alarm = [
      "RTC_WAKEUP #4: Alarm{type 0 when +1m28s com.ironmacro.app}",
      "    tag=rest-complete",
    ].join("\n");
    expect(alarmDelaySeconds(alarm, "com.ironmacro.app")).toContain(88);
    expect(restAlertScheduled("", alarm)).toBe(true);
    expect(restAlertScheduled("pkg=com.ironmacro.app\nandroid.title=Rest complete", "")).toBe(true);
    expect(restAlertScheduled("pkg=com.ironmacro.app", "no alarms")).toBe(false);
  });
});

describe("starter template flows", () => {
  it("imports both templates after the core tour and rejects a second insert", () => {
    const flow = readFlow("starter-import.yaml");
    expect(flow).toContain("LOAD STARTER TEMPLATES");
    expect(flow).toContain("Starter templates");
    expect(flow).toContain("IMPORT SELECTED TEMPLATES");
    expect(flow).toContain("STARTER TEMPLATES LOADED");
    expect(flow).toContain("LOAD STARTER TEMPLATES");
    expect(flow).toContain("Rolled Oats");
    expect(flow).toContain('text: "50 g"');
  });

  it("start blank closes the sheet and leaves the batch grid empty", () => {
    const flow = readFlow("starter-blank.yaml");
    expect(flow).toContain("visible: Numpad");
    expect(flow).toContain("START BLANK");
    expect(flow).toContain('assertNotVisible: "STARTER TEMPLATES LOADED"');
    expect(flow).toContain('assertNotVisible: "5 JARS · OVERNIGHT OATS · PER-JAR MACROS"');
    expect(flow).toContain('assertNotVisible: "Rolled Oats"');
  });
});

function readFlow(name: string): string {
  return readFileSync(fileURLToPath(new URL(`../android/flows/${name}`, import.meta.url)), "utf8");
}

describe("upc image", () => {
  it("encodes the fixture UPC and wraps it in a PNG", () => {
    const modules = upcModules(BARCODE_UPC);
    expect(modules).toHaveLength(95);
    expect(modules.startsWith("101")).toBe(true);
    expect(modules.endsWith("101")).toBe(true);
    const png = upcPng();
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  });
});
