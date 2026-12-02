import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/taskMemoryReminderNotification.test.ts
 *
 * Unified ARC Simplification, Stage 2: ARC Memory is removed, so this
 * module is now an intentionally inert stopgap (see its own module doc)
 * until Stage 4's real generalization onto Task.actionTriggerText/
 * actionReactionText/actionReminderEnabled. Source-text regression guard,
 * same convention as every other notifee-backed module in this app
 * (importing this module pulls in @notifee/react-native and expo-router,
 * which pull in react-native itself -- not callable from a plain
 * `node --test` run).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/taskMemoryReminderNotification.ts");

test("recomputeTaskMemoryReminderNotification is an inert no-op", () => {
  const fnIndex = module_.indexOf("export async function recomputeTaskMemoryReminderNotification");
  const fnBody = module_.slice(fnIndex, module_.indexOf("export async function displayTaskMemoryReminderForTask"));
  assert.ok(fnBody.includes("return;"));
});

test("displayTaskMemoryReminderForTask is an inert no-op", () => {
  const fnIndex = module_.indexOf("export async function displayTaskMemoryReminderForTask");
  const fnBody = module_.slice(fnIndex, module_.indexOf("export async function handleTaskMemoryReminderAlarmFired"));
  assert.ok(fnBody.includes("return;"));
});

test("handleTaskMemoryReminderAlarmFired is an inert no-op", () => {
  const fnIndex = module_.indexOf("export async function handleTaskMemoryReminderAlarmFired");
  const fnBody = module_.slice(fnIndex, module_.indexOf("export async function handleTaskMemoryReminderNotificationEvent"));
  assert.ok(fnBody.includes("return;"));
});

test("handleTaskMemoryReminderNotificationEvent stays functional -- a pre-Stage-2 build's reminder could still be sitting in the OS tray, and tapping it must still open the task, never crash", () => {
  const fnIndex = module_.indexOf("export async function handleTaskMemoryReminderNotificationEvent");
  const fnBody = module_.slice(fnIndex);
  assert.ok(fnBody.includes('router.push({ pathname: "/tasks/[id]", params: { id: taskId } });'));
});
