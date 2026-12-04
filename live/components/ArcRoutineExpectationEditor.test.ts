import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/ArcRoutineExpectationEditor.test.ts
 *
 * ARC Routine task, Stage 5: source-text regression guard for
 * live/components/ArcRoutineExpectationEditor.tsx -- not callable from
 * a plain `node --test` run (React Native component, same convention
 * as every other component test in this codebase).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const source = readSource("live/components/ArcRoutineExpectationEditor.tsx");

test("the component's prop contract is {task, expectation, onChange} -- a plain, stateless presentational component, same convention as TimerDurationStepper", () => {
  assert.ok(source.includes("task: Task;"));
  assert.ok(source.includes("expectation: ArcRoutineTaskExpectation;"));
  assert.ok(source.includes("onChange: (patch:"));
});

test("it renders exactly 4 editable fields: expectation text, feeling text, a body-language chip picker, and a mantra (defaulting to resolveArcRoutineExpectationMantra when blank)", () => {
  assert.ok(source.includes("מה הדבר החיובי שאתה מצפה שיקרה?"));
  assert.ok(source.includes("איזו תחושה חיובית מלווה את הציפייה הזאת?"));
  assert.ok(source.includes("שפת גוף תומכת"));
  assert.ok(source.includes("value={expectation.mantraText || resolveArcRoutineExpectationMantra(actionText, expectation.expectationText)}"));
});

test("editing the expectation text clears usedSuggestionFromHistory (a manual edit replaces the auto-suggestion marker)", () => {
  assert.ok(source.includes("onChange({ expectationText: text, usedSuggestionFromHistory: false })"));
});

test("the body-language picker reuses the ONE existing catalog (ACT_NOW_BODY_LANGUAGE_OPTIONS, re-exported from arc/arcRoutineFlow.ts) -- no second catalog", () => {
  assert.match(source, /import \{ ACT_NOW_BODY_LANGUAGE_OPTIONS \} from "\.\.\/\.\.\/arc\/arcRoutineFlow\.ts";/);
  assert.ok(source.includes("{ACT_NOW_BODY_LANGUAGE_OPTIONS.map((option) => ("));
});

test("resolveArcRoutineTaskActionText resolves currentAction, falling back to firstAction, falling back to title -- the exact same resolution every ARC Routine screen uses", () => {
  const fnBody = source.slice(source.indexOf("export function resolveArcRoutineTaskActionText"), source.indexOf("export function resolveArcRoutineTaskActionText") + 150);
  assert.ok(fnBody.includes("return task.currentAction || task.firstAction || task.title;"));
});
