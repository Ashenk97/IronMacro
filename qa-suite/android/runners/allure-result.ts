import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export async function writeAndroidResult(input: {
  resultsDir: string;
  name: string;
  flow: string;
  testRunId: string;
  status: string;
  message: string;
  logcat: string;
}): Promise<{ fileName: string }> {
  await mkdir(input.resultsDir, { recursive: true });
  const uuid = randomUUID();
  const attachment = `${uuid}-logcat.txt`;
  await writeFile(path.join(input.resultsDir, attachment), input.logcat);
  const fileName = `${uuid}-result.json`;
  const now = Date.now();
  await writeFile(
    path.join(input.resultsDir, fileName),
    JSON.stringify({
      uuid,
      name: input.name,
      status: input.status,
      statusDetails: { message: input.message },
      parameters: [
        { name: "test_run_id", value: input.testRunId },
        { name: "flow", value: input.flow },
      ],
      attachments: [{ name: "logcat", source: attachment, type: "text/plain" }],
      labels: [
        { name: "framework", value: "maestro" },
        { name: "package", value: "android" },
      ],
      start: now,
      stop: now,
    }),
  );
  return { fileName };
}
