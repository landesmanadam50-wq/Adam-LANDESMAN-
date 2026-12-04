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
  // ARC Enjoy task, section 1/6: ACT_NOW_BODY_LANGUAGE_OPTIONS itself is
  // still the ONE catalog rendered (fed into sortByPreferenceBoost,
  // never duplicated) -- the component now maps over its own derived,
  // re-ordered copy rather than the catalog constant directly.
  assert.ok(source.includes('const sortedBodyLanguageOptions = sortByPreferenceBoost(ACT_NOW_BODY_LANGUAGE_OPTIONS, prefs, "body_language");'));
  assert.ok(source.includes("{sortedBodyLanguageOptions.map((option) => {"));
});

test("ARC Enjoy task, section 1/6: the body-language sort is a stable BOOST, never a filter -- sortByPreferenceBoost is given the full catalog, and a per-chip like toggle is a distinct tap target from the select area, never also (de)selecting the option", () => {
  assert.ok(source.includes('import { incrementPreference, isLiked, sortByPreferenceBoost } from "../../arc/arcEnjoyPreferences.ts";'));
  const chipBlockIndex = source.indexOf("{sortedBodyLanguageOptions.map((option) => {");
  const chipBlock = source.slice(chipBlockIndex, chipBlockIndex + 900);
  assert.ok(chipBlock.includes("onPress={() => selectBodyLanguage(option.id)}"));
  assert.ok(chipBlock.includes("onPress={() => void likeBodyLanguageOption(option.id)}"));
  assert.ok(chipBlock.includes('isLiked(prefs, "body_language", option.id)'));
});

test("ARC Enjoy task, section 1/6: liking a body-language option persists via the one shared arc/arcEnjoyPreferences.ts module (category \"body_language\"), using the accumulating-weight incrementPreference -- consistent with pickWeightedBehavior's own \"never un-likeable\" design for this usage pattern", () => {
  const fnBody = source.slice(source.indexOf("async function likeBodyLanguageOption"), source.indexOf("async function likeBodyLanguageOption") + 300);
  assert.ok(fnBody.includes('incrementPreference(prefs, "body_language", optionId, new Date().toISOString())'));
  assert.ok(fnBody.includes("await saveArcEnjoyPreferences(updated)"));
});

test("resolveArcRoutineTaskActionText resolves currentAction, falling back to firstAction, falling back to title -- the exact same resolution every ARC Routine screen uses", () => {
  const fnBody = source.slice(source.indexOf("export function resolveArcRoutineTaskActionText"), source.indexOf("export function resolveArcRoutineTaskActionText") + 150);
  assert.ok(fnBody.includes("return task.currentAction || task.firstAction || task.title;"));
});
