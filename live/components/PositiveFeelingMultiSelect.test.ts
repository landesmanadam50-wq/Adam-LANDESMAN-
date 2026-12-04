import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/PositiveFeelingMultiSelect.test.ts
 *
 * ARC Routine task, Stage 2: source-text regression guard for
 * live/components/PositiveFeelingMultiSelect.tsx -- not callable from
 * a plain `node --test` run (React Native component, same convention
 * as every other component test in this codebase).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const source = readSource("live/components/PositiveFeelingMultiSelect.tsx");

test("the component's prop contract is exactly {selectedFeelings, onChange, options} -- no allowSkip prop (the skip link stays the caller's own, since its wording is asserted against the WIZARD screen's own source elsewhere)", () => {
  assert.ok(source.includes("selectedFeelings: PositiveMemoryFeelingEntry[]"));
  assert.ok(source.includes("onChange: (feelings: PositiveMemoryFeelingEntry[]) => void"));
  assert.ok(source.includes("options: readonly string[]"));
  assert.ok(!source.includes("allowSkip"), "the question text and skip link must stay entirely in the caller, never duplicated here");
});

test("toggling an already-selected feeling removes it; toggling an unselected one appends it with a blank moment/intensity", () => {
  const fnIndex = source.indexOf("function toggle(feeling: string) {");
  const fnBody = source.slice(fnIndex, source.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("onChange(selectedFeelings.filter((entry) => entry.feeling !== feeling));"));
  assert.ok(fnBody.includes('onChange([...selectedFeelings, { feeling, moment: "", intensity: null }]);'));
});

test("addCustom trims the typed text, never adds a blank or already-selected duplicate, and clears the input afterward", () => {
  const fnIndex = source.indexOf("function addCustom() {");
  const fnBody = source.slice(fnIndex, source.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const trimmed = customText.trim();"));
  assert.ok(fnBody.includes("if (!trimmed || isSelected(trimmed)) return;"));
  assert.ok(fnBody.includes('onChange([...selectedFeelings, { feeling: trimmed, moment: "", intensity: null }]);'));
  assert.ok(fnBody.includes('setCustomText("");'));
});

test("renders one chip per option, visually marked active when selected, plus a custom-text input and an add button", () => {
  assert.ok(source.includes("{options.map((feeling) => ("));
  assert.ok(source.includes("isSelected(feeling) && styles.chipActive"));
  assert.ok(source.includes('placeholder="תחושה אחרת..."'));
  assert.ok(source.includes("onPress={addCustom}"));
});
