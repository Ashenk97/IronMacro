import assert from "node:assert/strict";
import test from "node:test";

import { buildTelemetryCard, formatTelemetryDate, formatTelemetryNumber } from "../src/telemetry-card.ts";

test("a session card sums working tonnage, counts sets, and splits the heatmap", () => {
  const today = new Date(2026, 11, 9);
  const card = buildTelemetryCard(
    [
      { weightKg: 100, reps: 8, setKind: "working", muscles: ["Chest"] },
      { weightKg: 20, reps: 12, setKind: "warmup", muscles: ["Chest"] },
      {
        weightKg: 40,
        reps: 10,
        setKind: "dropset",
        contributions: [
          { muscle: "Upper Chest", percent: 70 },
          { muscle: "Front Delts", percent: 30 },
        ],
        prBadge: "PR · WEIGHT",
      },
      { weightKg: 40, reps: 8, setKind: "working", prBadge: "PR · WEIGHT" },
      { weightKg: 60, reps: 5, setKind: "working", prBadge: "PR · 1RM" },
    ],
    today,
    ["PR · VOLUME"],
  );

  assert.equal(card.dateLabel, "09 DEC 2026");
  assert.equal(card.workingSets, 4);
  assert.equal(card.tonnageKg, 100 * 8 + 40 * 10 + 40 * 8 + 60 * 5);
  assert.equal(card.heat.regions.find((region) => region.id === "chest")?.volume, 800 + 280);
  assert.equal(card.heat.regions.find((region) => region.id === "deltoids")?.volume, 120);
  assert.deepEqual(card.badges, ["PR · VOLUME", "PR · WEIGHT", "PR · 1RM"]);
  assert.equal(formatTelemetryNumber(card.tonnageKg), "1,820");
  assert.equal(formatTelemetryNumber(12.5), "12.5");
  assert.equal(formatTelemetryDate(today), "09 DEC 2026");
});
