import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/dynamicPlanningTaskLiveEntry.test.ts
 *
 * ARCHI -- Rolling Dynamic Planning task, spec section 2: source-text
 * regression guard for live/components/DynamicPlanningTaskLiveEntry.tsx
 * (the "at the start of the fixed task, if not yet confirmed via the
 * notification, an edit panel appears" entry point inside Task LIVE),
 * and its mounting inside live/ActiveTaskScreen.tsx. Upgraded (Weekly-
 * Template To-Do Tasks / Rolling Dynamic Planning task) from a plain
 * tap-through row into an inline confirm/skip panel for the common
 * single-candidate case, while keeping the full-screen link for every
 * other case (plan_gap, reordering a multi-item queue).
 */
function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const entry = readSource("live/components/DynamicPlanningTaskLiveEntry.tsx");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");

test("re-resolves resolveDynamicPlanningAction completely fresh on every focus, against THIS task's own id as the preceding fixed entry -- never trusts a stale snapshot", () => {
  assert.ok(entry.includes('import { resolveDynamicPlanningAction } from "../../arc/dynamicPlanning.ts";'));
  assert.ok(entry.includes("useFocusEffect(reload);"));
  const fnIndex = entry.indexOf("const reload = useCallback");
  const fnBody = entry.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("const preceding = scheduled.find((entry) => entry.task.id === taskId) ?? null;"));
  assert.ok(fnBody.includes("resolveDynamicPlanningAction(scheduled, todoEntries, preceding, null)"));
});

test("renders nothing at all once the gap is already planned/confirmed or no real gap exists -- the exact 'none' action, never a useless panel", () => {
  assert.ok(entry.includes('if (!decision || decision.action === "none") return null;'));
});

test("'plan_gap' (nothing woven yet) still only offers the plain tap-through row to the full planning screen -- no candidate exists yet to confirm inline", () => {
  const fnIndex = entry.indexOf('if (decision.action !== "confirm_next_todo" || !decision.candidate) {');
  assert.ok(fnIndex > 0);
  const fnBody = entry.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes('router.push({ pathname: "/tasks/[id]/plan-next", params: { id: taskId } })'));
  assert.ok(fnBody.includes("📋 תכנון הזמן הבא"));
});

test("'confirm_next_todo' renders an inline panel naming the already-woven candidate by title, with start time + duration inputs prefilled from the window/candidate -- never a fabricated name or a blank draft", () => {
  assert.ok(entry.includes("<Text style={styles.panelTitle}>המשימה הבאה: {decision.candidate.task.title}</Text>"));
  const fnIndex = entry.indexOf("const reload = useCallback");
  const fnBody = entry.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes('if (next.action === "confirm_next_todo" && next.candidate && next.window) {'));
  assert.ok(fnBody.includes("setStartTimeDraft(formatMinutesToClockTime(next.window.startMinutes));"));
});

test("handleConfirm validates the edited start time (HH:MM) and duration (positive number) before writing anything, then delegates to the SAME shared data/dynamicPlanningConversion.ts's own confirmDynamicPlanningCandidate the full-screen confirm uses -- never a second, diverging write path -- then runs the full recompute cascade and reloads IN PLACE (never navigates away)", () => {
  const fnIndex = entry.indexOf("async function handleConfirm()");
  const fnBody = entry.slice(fnIndex, entry.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!SCHEDULED_TIME_PATTERN.test(time)) validationErrors.push"));
  assert.ok(fnBody.includes("if (!Number.isFinite(duration) || duration <= 0) validationErrors.push"));
  assert.ok(fnBody.includes("if (validationErrors.length > 0) return;"));
  assert.ok(fnBody.includes("await confirmDynamicPlanningCandidate(decision.candidate.task, decision.candidate.occurrenceDateLocal, time, duration, now);"));
  assert.ok(fnBody.includes("await recomputeAllScheduleDependentNotifications(now);"));
  assert.ok(fnBody.includes("reload();"));
  assert.ok(!fnBody.includes("router.replace") && !fnBody.includes("router.push"), "confirming inline must stay on Task LIVE, never navigate away");
  assert.match(entry, /import \{ confirmDynamicPlanningCandidate \} from "\.\.\/\.\.\/data\/dynamicPlanningConversion\.ts";/);
});

test("handleSkip records a dismissal keyed by (dateLocal, precedingTaskId, followingTaskId) through the EXISTING arc/freeTimeWindowDismissal.ts list -- the exact same mechanism the full-screen 'skip' action uses, never a second/parallel dismissal mechanism -- recomputes, then reloads IN PLACE", () => {
  assert.match(entry, /import \{ recordFreeTimeWindowDismissal \} from "\.\.\/\.\.\/arc\/freeTimeWindowDismissal\.ts";/);
  const fnIndex = entry.indexOf("async function handleSkip()");
  const fnBody = entry.slice(fnIndex, entry.indexOf("\n  }\n", fnIndex));
  assert.ok(
    fnBody.includes(
      "recordFreeTimeWindowDismissal(\n      dismissals,\n      dateLocal,\n      { precedingTaskId: decision.precedingEntry.task.id, followingTaskId: decision.window.followingTaskId },\n      now.toISOString()\n    );"
    )
  );
  assert.ok(fnBody.includes("await recomputeAllScheduleDependentNotifications(now);"));
  assert.ok(fnBody.includes("reload();"));
  assert.ok(!fnBody.includes("router.replace") && !fnBody.includes("router.push"), "skipping inline must stay on Task LIVE, never navigate away");
});

test("the full-screen planning link is still reachable from the inline panel itself (reordering a multi-item queue, or moving a different To-Do into the gap, is never possible inline) -- the exact same /tasks/[id]/plan-next route the notification's own edit action opens, never a second decision UI", () => {
  const occurrences = entry.split('router.push({ pathname: "/tasks/[id]/plan-next", params: { id: taskId } })').length - 1;
  assert.equal(occurrences, 2, "both the plan_gap row and the confirm panel's own 'מסך תכנון מלא' button must open the same full screen");
});

test("never touches the active task's own timer -- no pause/resume/cancel call anywhere in this component, and the only task-record writes go through the shared dynamicPlanningConversion.ts helpers, never a raw upsertTask here", () => {
  assert.ok(!entry.includes("upsertTask") && !entry.includes("pauseActiveTaskTimerIfAny") && !entry.includes("TaskTimerRun"));
});

test("checkpoint (mounting): live/ActiveTaskScreen.tsx mounts this entry right beside ArcAddictionTaskLiveEntry, gated to only a genuinely fixed (non-To-Do) task -- a To-Do item has no gap of its own until it is itself confirmed into one. Gated on the EFFECTIVE isTodoItem status, never the raw task field, so a recurring To-Do materialized as today's fixed anchor (arc/taskOccurrenceOverride.ts's own isRecurringMaterializedAsFixedToday) still gets its own Dynamic Planning entry -- otherwise the chaining requirement would silently break for every materialized occurrence", () => {
  assert.ok(activeTaskScreen.includes('import DynamicPlanningTaskLiveEntry from "./components/DynamicPlanningTaskLiveEntry.tsx";'));
  assert.ok(activeTaskScreen.includes("{!effectiveIsTodoItem && <DynamicPlanningTaskLiveEntry taskId={task.id} />}"));
  assert.ok(
    activeTaskScreen.includes("setEffectiveIsTodoItem(!!loadedTask && loadedTask.isTodoItem && !isRecurringMaterializedAsFixedToday(loadedTask, todayLocal, overrides));")
  );
});
