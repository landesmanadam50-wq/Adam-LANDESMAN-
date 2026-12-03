import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/timerDurationStepper.test.ts
 *
 * ARC Manifest step task, section 4/5: source-text regression guard for
 * live/components/TimerDurationStepper.tsx -- not callable from a plain
 * `node --test` run (React Native component, same convention as every
 * other component test in this codebase). Checks the component's own
 * generic contract: it's a plain, stateless presentational component
 * whose `minutes` value is owned entirely by the caller (so each caller
 * can reset it fresh every time, per arc/adjustableTimerDuration.ts's
 * own "never persist/escalate between practices" rule), and that it
 * renders an increment/decrement pair plus a separate start action.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const source = readSource("live/components/TimerDurationStepper.tsx");

test("the component's prop contract is exactly {minutes, onIncrement, onDecrement, onStart}", () => {
  assert.ok(source.includes("minutes: number"));
  assert.ok(source.includes("onIncrement: () => void"));
  assert.ok(source.includes("onDecrement: () => void"));
  assert.ok(source.includes("onStart: () => void"));
});

test("it is a stateless/presentational component -- no internal useState managing the minutes value itself", () => {
  assert.ok(!source.includes("useState"), "the minutes value must live entirely in the caller, never duplicated as local state here");
});

test("it calls onDecrement and onIncrement from its own pressable controls, and onStart from a separate action", () => {
  assert.ok(source.includes("onPress={onDecrement}"));
  assert.ok(source.includes("onPress={onIncrement}"));
  assert.ok(source.includes("onPress={onStart}"));
});

test("it renders the current minutes value as text", () => {
  assert.ok(source.includes("${minutes} דקות"));
});
