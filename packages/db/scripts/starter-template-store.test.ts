import assert from "node:assert/strict";
import test from "node:test";

import {
  CLEAN_SLATE_COMPLETE,
  CLEAN_SLATE_GUARANTEE,
  mergeStarterSelection,
  STARTER_TEMPLATE_CARDS,
  STARTER_TEMPLATES_LOADED,
  useStarterTemplates,
} from "../src/starter-template-store.ts";
import { starterLibraryIsEmpty } from "../starter-templates.ts";
import type { IronMacroClient } from "../src/client.ts";

test("the importer cards and the loaded toast use the starter copy", () => {
  assert.deepEqual(
    STARTER_TEMPLATE_CARDS.map((card) => card.detail),
    ["3 DAYS · 15 MOVEMENTS · 8–15 REPS", "5 JARS · OVERNIGHT OATS · PER-JAR MACROS"],
  );
  assert.equal(STARTER_TEMPLATES_LOADED, "STARTER TEMPLATES LOADED");
  assert.equal(CLEAN_SLATE_COMPLETE, "CLEAN SLATE COMPLETE · CUSTOM DATA PRESERVED");
  assert.equal(
    CLEAN_SLATE_GUARANTEE,
    "YOUR WORKOUT LOGS, MEALS, SUPPLEMENTS & CUSTOM RECIPES WILL NOT BE TOUCHED.",
  );
});

test("import hydrates the split and the 5-jar batch, and start blank does not", () => {
  useStarterTemplates.setState({ offerOpen: true, toast: null, split: null, batch: null });
  const hydrated = useStarterTemplates.getState().hydrate({ split: true, recipe: true });
  assert.equal(useStarterTemplates.getState().offerOpen, false);
  assert.equal(useStarterTemplates.getState().toast, STARTER_TEMPLATES_LOADED);
  assert.equal(hydrated.split?.days.length, 3);
  assert.equal(
    hydrated.split?.days.reduce((count, day) => count + day.exercises.length, 0),
    15,
  );
  assert.equal(hydrated.batch?.jars, 5);
  assert.equal(hydrated.batch?.lines.length, 7);
  assert.equal(hydrated.batch?.lines[0]?.name, "Rolled Oats");
  assert.equal(hydrated.batch?.lines[0]?.amount, 50);

  useStarterTemplates.getState().openOffer();
  useStarterTemplates.getState().dismissOffer();
  assert.equal(useStarterTemplates.getState().offerOpen, false);
  assert.equal(useStarterTemplates.getState().split?.slug, "hypertrophy-ppl");
  assert.equal(useStarterTemplates.getState().toast, null);

  const epoch = useStarterTemplates.getState().batchEpoch;
  useStarterTemplates.getState().applyCleanSlate();
  assert.equal(useStarterTemplates.getState().split, null);
  assert.equal(useStarterTemplates.getState().batch, null);
  assert.equal(useStarterTemplates.getState().cleanSlateOpen, false);
  assert.equal(useStarterTemplates.getState().purgePending, true);
  assert.equal(useStarterTemplates.getState().toast, CLEAN_SLATE_COMPLETE);
  assert.equal(useStarterTemplates.getState().batchEpoch, epoch + 1);
});

test("a later offline selection keeps the template that was already queued", () => {
  assert.deepEqual(mergeStarterSelection({ split: true, recipe: false }, { split: false, recipe: true }), {
    split: true,
    recipe: true,
  });
});

test("an empty library is the only one that should offer the importer", async () => {
  const empty = libraryClient({ templates: 0, recipes: 0 });
  const withRecipe = libraryClient({ templates: 0, recipes: 1 });
  assert.equal(await starterLibraryIsEmpty(empty, "11111111-1111-4111-8111-111111111111"), true);
  assert.equal(await starterLibraryIsEmpty(withRecipe, "11111111-1111-4111-8111-111111111111"), false);
});

function libraryClient(counts: { templates: number; recipes: number }): IronMacroClient {
  return {
    from(table: string) {
      const rows = table === "workout_templates"
        ? Array.from({ length: counts.templates }, (_, id) => ({ id: id + 1 }))
        : table === "user_recipes"
          ? Array.from({ length: counts.recipes }, (_, id) => ({ id: id + 1 }))
          : [];
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        limit() {
          return query;
        },
        then(resolve: (value: { data: { id: number }[]; error: null }) => void) {
          resolve({ data: rows, error: null });
        },
      };
      return query;
    },
  } as unknown as IronMacroClient;
}
