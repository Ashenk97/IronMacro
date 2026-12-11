import assert from "node:assert/strict";
import test from "node:test";

import { remoteIsNewer } from "../src/last-write-wins.ts";

test("a newer remote timestamp replaces local state", () => {
  assert.equal(
    remoteIsNewer("2026-12-11T18:05:00.000Z", "2026-12-11T18:00:00.000Z"),
    true,
  );
});

test("a stale realtime payload does not revert a newer local log", () => {
  assert.equal(
    remoteIsNewer("2026-12-11T18:00:00.000Z", "2026-12-11T18:05:00.000Z"),
    false,
  );
  assert.equal(
    remoteIsNewer("2026-12-11T18:05:00.000Z", "2026-12-11T18:05:00.000Z"),
    false,
  );
});

test("the first remote copy fills an empty local row", () => {
  assert.equal(remoteIsNewer("2026-12-11T18:05:00.000Z", null), true);
  assert.equal(remoteIsNewer(null, "2026-12-11T18:05:00.000Z"), false);
  assert.equal(remoteIsNewer("not-a-time", null), false);
});
