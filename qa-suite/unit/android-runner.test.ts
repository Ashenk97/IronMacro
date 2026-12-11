import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { assertAndroidTarget, logcatCommand } from "../android/runners/logcat.ts";
import { writeAndroidResult } from "../android/runners/allure-result.ts";
import { shouldKeepEvidence } from "../web-pwa/evidence.ts";

describe("android runner", () => {
  it("accepts only the android target and builds an adb logcat command", () => {
    expect(() => assertAndroidTarget("android")).not.toThrow();
    expect(() => assertAndroidTarget("ios")).toThrow(/Android/);
    expect(logcatCommand()).toEqual(["logcat", "-d", "-t", "400", "-v", "threadtime"]);
    expect(logcatCommand("emulator-5554")).toEqual(["-s", "emulator-5554", "logcat", "-d", "-t", "400", "-v", "threadtime"]);
    expect(() => logcatCommand("emulator; rm")).toThrow(/serial/);
  });

  it("writes a logcat attachment into the Allure results", async () => {
    const resultsDir = await mkdtemp(path.join(tmpdir(), "qa-allure-"));
    const result = await writeAndroidResult({
      resultsDir,
      name: "offline-log",
      flow: "flows/offline-log.yaml",
      testRunId: "qa_android_1",
      status: "failed",
      message: "maestro exited 1",
      logcat: "12-10 00:11:00.000 I IronMacro: saved set locally",
    });

    const written = JSON.parse(await readFile(path.join(resultsDir, result.fileName), "utf8")) as {
      status: string;
      attachments: { name: string; source: string; type: string }[];
      parameters: { name: string; value: string }[];
    };
    expect(written.status).toBe("failed");
    expect(written.parameters).toContainEqual({ name: "test_run_id", value: "qa_android_1" });
    const attachment = written.attachments[0];
    expect(attachment?.name).toBe("logcat");
    expect(attachment?.type).toBe("text/plain");
    expect(await readFile(path.join(resultsDir, attachment?.source ?? ""), "utf8")).toContain("saved set locally");
  });
});

describe("browser evidence", () => {
  it("keeps trace, video, and HAR only when the attempt fails", () => {
    expect(shouldKeepEvidence("failed", "passed")).toBe(true);
    expect(shouldKeepEvidence("passed", "passed")).toBe(false);
    expect(shouldKeepEvidence("timedOut", "passed")).toBe(true);
  });
});
