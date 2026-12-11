import { afterEach } from "vitest";

import { finishTestRun } from "../fixtures/isolation.ts";

afterEach(async () => {
  await finishTestRun();
});
