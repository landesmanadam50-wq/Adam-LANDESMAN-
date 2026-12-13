import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/useFlexibleDayController.test.ts
 *
 * Floating Overlay Restructure task, Stage 3: source-text regression
 * guard for the emitter wiring added on top of Stage 2's extraction
 * (live/components/useFlexibleDayController.ts can't be executed
 * directly under node --test -- it imports react-native/data/storage.ts,
 * same convention as every other screen/hook test in this codebase).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const source = readSource("live/components/useFlexibleDayController.ts");

test("imports the emitter module", () => {
  assert.ok(source.includes('import { emitFlexibleDayChanged, subscribeFlexibleDayChanged } from "./flexibleDayChangeEmitter.ts";'));
});

test("every plain mutation function emits a change after its write succeeds", () => {
  const reorder = source.slice(source.indexOf("export async function reorderScheduledEntry"), source.indexOf("export async function removeScheduledEntryForToday"));
  assert.match(reorder, /void recomputeFreeTimeWindowNotification\(\);\s*emitFlexibleDayChanged\(\);\s*\n}/, "reorderScheduledEntry must recompute free time windows, then emit, at the end of its function body");

  const remove = source.slice(source.indexOf("export async function removeScheduledEntryForToday"), source.indexOf("export async function setDailyScheduleMode"));
  assert.match(remove, /await reconcileTaskAlarms\(\);\s*void recomputeFreeTimeWindowNotification\(\);\s*emitFlexibleDayChanged\(\);\s*\n}/);

  const setMode = source.slice(source.indexOf("export async function setDailyScheduleMode"), source.indexOf("const SCHEDULED_TIME_PATTERN"));
  assert.match(setMode, /await reconcileTaskAlarms\(\);\s*void recomputeFreeTimeWindowNotification\(\);\s*emitFlexibleDayChanged\(\);\s*\n}/);

  const retime = source.slice(source.indexOf("export async function retimeScheduledEntry"), source.indexOf("export async function pinTodoEntryAfter"));
  assert.match(
    retime,
    /await reconcileTaskAlarms\(\);\s*void recomputeFreeTimeWindowNotification\(\);\s*emitFlexibleDayChanged\(\);\s*return \{ ok: true \};/,
    "retimeScheduledEntry must only recompute+emit on its success path, never its early validation-error return"
  );
  assert.ok(!retime.slice(0, retime.indexOf("await reconcileTaskAlarms")).includes("emitFlexibleDayChanged()"), "the validation-error early return must not emit");

  // pinTodoEntryAfter deliberately does NOT recompute free-time-windows: a To-Do's pinned
  // position is purely a display-weaving concern (arc/todoList.ts), never an input to
  // arc/freeTimeWindow.ts's own ScheduledPlanEntry[]-based computation.
  const pin = source.slice(source.indexOf("export async function pinTodoEntryAfter"), source.indexOf("export interface FlexibleDayController"));
  assert.ok(!pin.includes("recomputeFreeTimeWindowNotification"), "pinTodoEntryAfter must not recompute free time windows -- pinning never changes any ScheduledPlanEntry's own time");
  const emitCount = pin.match(/emitFlexibleDayChanged\(\)/g)?.length ?? 0;
  assert.equal(emitCount, 2, "pinTodoEntryAfter emits once on the recurring-override path and once on the oneoff-task path, but never on either no-op (unchanged pin) early return");
});

test("Floating Overlay Restructure task, Stage 6: imports recomputeFreeTimeWindowNotification so every mutation keeps the separate OS notification/alarm system current, never just the other mounted roots' own displayed state", () => {
  assert.ok(source.includes('import { recomputeFreeTimeWindowNotification } from "../../data/freeTimeWindowNotification.ts";'));
});

test("the hook subscribes to the emitter on mount and reloads on every notification, cleaning up on unmount", () => {
  const hookBody = source.slice(source.indexOf("export function useFlexibleDayController"));
  assert.match(
    hookBody,
    /useEffect\(\(\) => \{\s*return subscribeFlexibleDayChanged\(\(\) => \{\s*void reload\(\);\s*\}\);\s*\}, \[reload\]\);/,
    "must subscribe in a useEffect keyed on `reload`, returning the unsubscribe function for cleanup"
  );
});
