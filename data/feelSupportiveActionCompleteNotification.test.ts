import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/feelSupportiveActionCompleteNotification.test.ts
 *
 * AutoLearn task, Stage 7: source-text regression guard for
 * data/feelSupportiveActionCompleteNotification.ts -- same convention as
 * every other notifee-backed module in this app (importing this module
 * pulls in @notifee/react-native and expo-router, which pull in
 * react-native itself -- not callable from a plain `node --test` run,
 * same as data/needArcPreTaskNotification.test.ts/
 * data/replanTimeNotification.test.ts).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/feelSupportiveActionCompleteNotification.ts");
const taskAlarmModule = readSource("data/taskAlarm.ts");
const flowScreen = readSource("live/ActNowFlowScreen.tsx");

test("armFeelSupportiveActionCompleteNotification is a no-op while paused or already complete, and only re-arms when the computed end time actually changed", () => {
  const fnIndex = module_.indexOf("export async function armFeelSupportiveActionCompleteNotification(");
  assert.ok(fnIndex !== -1);
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("if (status.paused || status.complete) return;"));
  assert.ok(fnBody.includes("const fireAtMs = now + status.remainingSeconds * 1000;"));
  assert.ok(fnBody.includes("if (armedFireAtMs === fireAtMs) return;"));
  assert.ok(fnBody.includes("await cancelFeelSupportiveActionCompleteNotification();"), "must cancel any previously-armed trigger before re-arming for a new end time");
  assert.ok(fnBody.includes("type: TriggerType.TIMESTAMP, timestamp: fireAtMs, alarmManager: { type: AlarmType.SET_ALARM_CLOCK }"));
  assert.ok(fnBody.includes('data: { kind: "feelSupportiveActionComplete" }'));
});

test("cancelFeelSupportiveActionCompleteNotification cancels both the pending trigger and any already-displayed notification, best-effort (never throws)", () => {
  const fnIndex = module_.indexOf("export async function cancelFeelSupportiveActionCompleteNotification(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("armedFireAtMs = null;"));
  assert.ok(fnBody.includes('safely("cancel trigger", () => notifee.cancelTriggerNotification(FEEL_SUPPORTIVE_ACTION_COMPLETE_NOTIFICATION_ID))'));
  assert.ok(fnBody.includes('safely("cancel displayed", () => notifee.cancelNotification(FEEL_SUPPORTIVE_ACTION_COMPLETE_NOTIFICATION_ID))'));
});

test("handleFeelSupportiveActionCompleteEvent just opens ARC Feel on a bare press -- no taskId/param, since the resume logic lives entirely in live/ActNowFlowScreen.tsx's own mount effect", () => {
  const fnIndex = module_.indexOf("export async function handleFeelSupportiveActionCompleteEvent(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("if (event.type !== EventType.PRESS) return;"));
  assert.ok(fnBody.includes('router.push("/arc-feel");'));
});

test("checkpoint (never a second onBackgroundEvent/onForegroundEvent registration): data/taskAlarm.ts's own shared handleTaskAlarmEvent dispatches data.kind === 'feelSupportiveActionComplete' into this module's own handler", () => {
  assert.ok(taskAlarmModule.includes('import { handleFeelSupportiveActionCompleteEvent } from "./feelSupportiveActionCompleteNotification.ts";'));
  const dispatchIndex = taskAlarmModule.indexOf('if (data.kind === "feelSupportiveActionComplete") {');
  assert.ok(dispatchIndex >= 0);
  const dispatchBody = taskAlarmModule.slice(dispatchIndex, dispatchIndex + 150);
  assert.ok(dispatchBody.includes("await handleFeelSupportiveActionCompleteEvent(event);"));
});

test("checkpoint: live/ActNowFlowScreen.tsx arms the notification on start/resume and cancels it on pause/finish-early/continue-to-feedback -- never only on some of these", () => {
  assert.ok(flowScreen.includes('import { armFeelSupportiveActionCompleteNotification, cancelFeelSupportiveActionCompleteNotification } from "../data/feelSupportiveActionCompleteNotification.ts";'));

  const startIndex = flowScreen.indexOf("async function startFeelSupportiveActionTimer()");
  const startBody = flowScreen.slice(startIndex, flowScreen.indexOf("\n  }\n", startIndex));
  assert.ok(startBody.includes("void armFeelSupportiveActionCompleteNotification(run);"));

  const pauseIndex = flowScreen.indexOf("function pauseFeelSupportiveAction()");
  const pauseBody = flowScreen.slice(pauseIndex, flowScreen.indexOf("\n  }\n", pauseIndex));
  assert.ok(pauseBody.includes("void cancelFeelSupportiveActionCompleteNotification();"));

  const resumeIndex = flowScreen.indexOf("function resumeFeelSupportiveAction()");
  const resumeBody = flowScreen.slice(resumeIndex, flowScreen.indexOf("\n  }\n", resumeIndex));
  assert.ok(resumeBody.includes("void armFeelSupportiveActionCompleteNotification(resumed);"));

  const finishIndex = flowScreen.indexOf("async function finishFeelSupportiveActionEarly()");
  const finishBody = flowScreen.slice(finishIndex, flowScreen.indexOf("\n  }\n", finishIndex));
  assert.ok(finishBody.includes("void cancelFeelSupportiveActionCompleteNotification();"));

  const continueIndex = flowScreen.indexOf("async function continueFromSupportiveActionTimerToFeedback()");
  const continueBody = flowScreen.slice(continueIndex, flowScreen.indexOf("\n  }\n", continueIndex));
  assert.ok(continueBody.includes("void cancelFeelSupportiveActionCompleteNotification();"));
});
