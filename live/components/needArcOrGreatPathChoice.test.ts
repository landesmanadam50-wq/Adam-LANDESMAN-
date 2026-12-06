import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/needArcOrGreatPathChoice.test.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, Stage 6:
 * source-text regression guard for the shared "Need ARC" / "מעולה 😊"
 * choice component, and confirmation it's used identically by both
 * live/ArcFocusCheckInScreen.tsx and live/ArcBehaviourLiveScreen.tsx --
 * never a second, duplicated 2-button markup.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const component = readSource("live/components/NeedArcOrGreatPathChoice.tsx");
const arcFocusCheckIn = readSource("live/ArcFocusCheckInScreen.tsx");
const arcBehaviourLive = readSource("live/ArcBehaviourLiveScreen.tsx");

test("renders exactly 'Need ARC' and 'מעולה 😊' via onChooseNeedArc/onChooseGreatPath props", () => {
  assert.ok(component.includes(">Need ARC<"));
  assert.ok(component.includes(">מעולה 😊<"));
  assert.ok(component.includes("onChooseNeedArc"));
  assert.ok(component.includes("onChooseGreatPath"));
});

test("ArcFocusCheckInScreen.tsx uses the shared component rather than its own inline button markup", () => {
  assert.ok(arcFocusCheckIn.includes('import NeedArcOrGreatPathChoice from "./components/NeedArcOrGreatPathChoice.tsx"'));
  assert.ok(arcFocusCheckIn.includes("<NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={chooseGreatPath} />"));
});

test("ArcBehaviourLiveScreen.tsx uses the SAME shared component, never a duplicated markup", () => {
  assert.ok(arcBehaviourLive.includes('import NeedArcOrGreatPathChoice from "./components/NeedArcOrGreatPathChoice.tsx"'));
  assert.ok(arcBehaviourLive.includes("<NeedArcOrGreatPathChoice onChooseNeedArc={chooseNeedArc} onChooseGreatPath={() => void chooseGreatPath()} />"));
});
