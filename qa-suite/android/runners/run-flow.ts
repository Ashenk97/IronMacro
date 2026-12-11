import { runAndroidSuite } from "./run-suite.ts";

const serialFlag = process.argv.find((arg) => arg.startsWith("--serial="));
const serial = serialFlag?.slice("--serial=".length);

runAndroidSuite({ serial }).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
