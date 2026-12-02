import test from "node:test";
import assert from "node:assert/strict";

import { isTaskPurposeContextEmpty, resolveTaskPurposeContext } from "./taskPurposeContext.ts";
import { createEmptyTask } from "./tasks.ts";
import type { Task } from "./tasks.ts";
import { createEmptyPurposeManifest } from "./purposeManifest.ts";
import type { PurposeManifest } from "./purposeManifest.ts";

const NOW = "2026-01-05T12:00:00.000Z";

test("a task linked directly to a PurposeManifest (via purposeManifestId, a ManifestGoal task) resolves from that manifest's own four fields", () => {
  const manifest: PurposeManifest = { ...createEmptyPurposeManifest("m2", NOW), longTermGoal: "לפתח קריירה", personalReason: "ביטחון כלכלי", personalValue: "עצמאות", personalIdentity: "" };
  const task: Task = { ...createEmptyTask("t2", "כתיבת קורות חיים", "לפתוח מסמך", NOW), purposeManifestId: "m2" };

  const context = resolveTaskPurposeContext(task, [manifest]);
  assert.equal(context.goal, "לפתח קריירה");
  assert.equal(context.reason, "ביטחון כלכלי");
  assert.equal(context.value, "עצמאות");
  assert.equal(context.identity, null, "personalIdentity was left blank on the manifest -- never invented");
});

test("a task with no linked goal and no task-level fields resolves to every field null, and isTaskPurposeContextEmpty is true", () => {
  const task = createEmptyTask("t4", "משימה פשוטה", "התחל", NOW);
  const context = resolveTaskPurposeContext(task, []);
  assert.deepEqual(context, { goal: null, reason: null, value: null, identity: null });
  assert.equal(isTaskPurposeContextEmpty(context), true);
});

test("a task with no linked goal but its own task-level value/identity set still resolves partial info -- never requires a goal to show something real", () => {
  const task: Task = { ...createEmptyTask("t5", "תרגול יומי", "התחל", NOW), value: "התפתחות אישית", identity: "אני אדם ממושמע" };
  const context = resolveTaskPurposeContext(task, []);
  assert.deepEqual(context, { goal: null, reason: null, value: "התפתחות אישית", identity: "אני אדם ממושמע" });
  assert.equal(isTaskPurposeContextEmpty(context), false);
});

test("task-level reason/value/identity take priority over the linked manifest's own general info, per field independently", () => {
  const manifest: PurposeManifest = { ...createEmptyPurposeManifest("m3", NOW), longTermGoal: "מטרה כללית", personalReason: "סיבה כללית", personalValue: "ערך כללי", personalIdentity: "זהות כללית" };
  const task: Task = {
    ...createEmptyTask("t6", "משימה ספציפית", "התחל", NOW),
    purposeManifestId: "m3",
    reason: "סיבה ספציפית למשימה הזאת",
    value: null,
    identity: "זהות ספציפית למשימה הזאת",
  };

  const context = resolveTaskPurposeContext(task, [manifest]);
  assert.equal(context.goal, "מטרה כללית", "the goal text itself is never overridden at task level");
  assert.equal(context.reason, "סיבה ספציפית למשימה הזאת", "task-level reason wins");
  assert.equal(context.value, "ערך כללי", "value was left blank on the task, so the goal-level default is used");
  assert.equal(context.identity, "זהות ספציפית למשימה הזאת", "task-level identity wins");
});

test("a dangling manifest id (the linked manifest no longer exists) falls back to task-level fields only, never crashing or inventing a goal", () => {
  const task: Task = { ...createEmptyTask("t7", "משימה", "התחל", NOW), purposeManifestId: "deleted-manifest", value: "ערך שנשאר על המשימה" };
  const context = resolveTaskPurposeContext(task, []);
  assert.deepEqual(context, { goal: null, reason: null, value: "ערך שנשאר על המשימה", identity: null });
});

test("whitespace-only goal-level or task-level text is treated as unset, never shown as a blank line", () => {
  const manifest: PurposeManifest = { ...createEmptyPurposeManifest("m4", NOW), longTermGoal: "   ", personalReason: "  ", personalValue: "ערך תקין", personalIdentity: "" };
  const task: Task = { ...createEmptyTask("t8", "משימה", "התחל", NOW), purposeManifestId: "m4", identity: "   " };
  const context = resolveTaskPurposeContext(task, [manifest]);
  assert.deepEqual(context, { goal: null, reason: null, value: "ערך תקין", identity: null });
});

test("switching between two tasks linked to different manifests resolves each task's own goal independently, with no leakage between them", () => {
  const manifestA: PurposeManifest = { ...createEmptyPurposeManifest("ma", NOW), longTermGoal: "מטרה א", personalReason: "סיבה א", personalValue: "ערך א", personalIdentity: "זהות א" };
  const manifestB: PurposeManifest = { ...createEmptyPurposeManifest("mb", NOW), longTermGoal: "מטרה ב", personalReason: "סיבה ב", personalValue: "ערך ב", personalIdentity: "זהות ב" };
  const taskA: Task = { ...createEmptyTask("ta", "משימה א", "התחל", NOW), purposeManifestId: "ma" };
  const taskB: Task = { ...createEmptyTask("tb", "משימה ב", "התחל", NOW), purposeManifestId: "mb" };

  const contextA = resolveTaskPurposeContext(taskA, [manifestA, manifestB]);
  const contextB = resolveTaskPurposeContext(taskB, [manifestA, manifestB]);
  assert.equal(contextA.goal, "מטרה א");
  assert.equal(contextB.goal, "מטרה ב");
  assert.notDeepEqual(contextA, contextB);
});
