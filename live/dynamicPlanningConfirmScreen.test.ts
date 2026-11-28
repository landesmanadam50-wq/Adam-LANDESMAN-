import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/dynamicPlanningConfirmScreen.test.ts
 *
 * ARCHI -- Rolling Dynamic Planning task, spec sections 1-4: source-text
 * regression guard for live/DynamicPlanningConfirmScreen.tsx (route
 * /tasks/[id]/plan-next) and its thin route wrapper -- same convention
 * as live/taskMoveConfirmationScreen.test.ts (notifee/expo-router pull
 * in react-native, so this screen is never imported directly here).
 */
function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const screen = readSource("live/DynamicPlanningConfirmScreen.tsx");
const route = readSource("app/tasks/[id]/plan-next.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered and wires id straight through as precedingTaskId", () => {
  assert.match(layout, /<Stack\.Screen name="tasks\/\[id\]\/plan-next"/);
  assert.match(route, /from ["']\.\.\/\.\.\/\.\.\/live\/DynamicPlanningConfirmScreen\.tsx["']/);
  assert.ok(route.includes("DynamicPlanningConfirmScreen precedingTaskId={id}"));
});

test("reload() re-resolves resolveDynamicPlanningAction completely fresh every time -- never trusts a notification's own stale snapshot -- against today's real scheduled plan and today's real To-Do list", () => {
  assert.ok(screen.includes('import { resolveDynamicPlanningAction, resolveWovenQueueAfter } from "../arc/dynamicPlanning.ts";'));
  assert.ok(screen.includes('import { resolveTodaysScheduledPlan } from "../data/dailyPlan.ts";'));
  const fnIndex = screen.indexOf("const reload = useCallback");
  const fnBody = screen.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes("Promise.all([resolveTodaysScheduledPlan(now), loadTasks(), loadTaskOccurrenceOverrides()]).then(([plan, tasks, overrides]) => {"));
  assert.ok(fnBody.includes("resolveDynamicPlanningAction(plan, todos, preceding, null)"));
});

test("required scenario (app fully closed / cold open): reload runs on every focus via useFocusEffect, never only on first mount", () => {
  assert.ok(screen.includes("useFocusEffect(reload);"));
});

test("when the preceding task can no longer be found in today's plan (removed/moved out), the screen shows a plain 'already planned' state with only a back button -- never crashes, never offers a stale action", () => {
  const fnIndex = screen.indexOf('if (!decision || decision.action === "none") {');
  assert.ok(fnIndex >= 0);
  const fnBody = screen.slice(fnIndex, fnIndex + 400);
  assert.ok(fnBody.includes('router.replace("/")'));
});

test("required (spec section 3, the actual conversion): confirming delegates to the shared data/dynamicPlanningConversion.ts's own confirmDynamicPlanningCandidate -- never a second/duplicate task, and never an inline upsertTask that would re-diverge from the inline Task-LIVE panel's own write -- then runs the full recompute chain and lands on Home", () => {
  const fnIndex = screen.indexOf("async function handleConfirm");
  const fnBody = screen.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes('if (!decision || decision.action !== "confirm_next_todo" || !decision.candidate || applying) return;'));
  assert.ok(fnBody.includes("await confirmDynamicPlanningCandidate(decision.candidate.task, decision.candidate.occurrenceDateLocal, time, duration, now);"));
  assert.ok(fnBody.includes("await recomputeAllScheduleDependentNotifications(now);"));
  assert.ok(fnBody.includes('router.replace("/");'));
  assert.match(screen, /import \{ confirmDynamicPlanningCandidate, pinTodoIntoDynamicPlanningGap \} from "\.\.\/data\/dynamicPlanningConversion\.ts";/);
});

test("Weekly-Template To-Do Tasks task: confirming a RECURRING candidate must go through confirmDynamicPlanningCandidate too (never a raw upsertTask call anywhere in this screen), so the template's own Task record is never mutated -- only data/dynamicPlanningConversion.ts itself knows to branch on recurrence.kind and write a TaskOccurrenceOverride instead", () => {
  assert.ok(!screen.includes("upsertTask("), "this screen must never call upsertTask directly -- every write goes through the shared dynamicPlanningConversion.ts helpers");
});

test("confirming validates the edited start time (HH:MM) and duration (positive number) BEFORE writing anything -- an invalid draft shows errors and never calls upsertTask", () => {
  const fnIndex = screen.indexOf("async function handleConfirm");
  const fnBody = screen.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("if (!SCHEDULED_TIME_PATTERN.test(time)) validationErrors.push"));
  assert.ok(fnBody.includes("if (!Number.isFinite(duration) || duration <= 0) validationErrors.push"));
  assert.ok(fnBody.includes("if (validationErrors.length > 0) return;"));
});

test("the recompute chain is the shared data/scheduleDependentNotifications.ts's own recomputeAllScheduleDependentNotifications -- never a local, parallel cascade that could drift from build/TaskEditorScreen.tsx's or the inline Task-LIVE panel's own recompute", () => {
  assert.match(screen, /import \{ recomputeAllScheduleDependentNotifications \} from "\.\.\/data\/scheduleDependentNotifications\.ts";/);
  assert.ok(!screen.includes("async function recomputeEverything"), "must never reintroduce a local, parallel recompute cascade");
  const fnIndex = screen.indexOf("async function handleConfirm");
  const fnBody = screen.slice(fnIndex, fnIndex + 1200);
  assert.ok(fnBody.includes("await recomputeAllScheduleDependentNotifications(now);"));
});

test("data/scheduleDependentNotifications.ts's own cascade reuses the EXACT SAME sequence live/TaskMoveConfirmationScreen.tsx's own handleApplyMove already uses (reconcile alarms, then every notification kind, dynamic-planning last)", () => {
  const module_ = readSource("data/scheduleDependentNotifications.ts");
  const fnIndex = module_.indexOf("export async function recomputeAllScheduleDependentNotifications");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes('const { reconcileTaskAlarms } = await import("./taskAlarm.ts");'));
  assert.ok(fnBody.includes("await reconcileTaskAlarms(now);"));
  assert.ok(fnBody.includes("await recomputeTaskNotStartedNotification(now);"));
  assert.ok(fnBody.includes("await recomputeReplanTimeNotification(now);"));
  assert.ok(fnBody.includes("await recomputeTaskMemoryReminderNotification(now);"));
  assert.ok(fnBody.includes("await recomputeFreeTimeWindowNotification(now);"));
  assert.ok(fnBody.includes("await recomputeDynamicPlanningNotification(now);"));
});

test("required (spec section 1, 'move an existing To-Do into the gap'): handleMoveIntoGap pins the chosen To-Do directly after THIS preceding task via the shared pinTodoIntoDynamicPlanningGap (today-only for a recurring candidate, the Task record directly for a one-off one), recomputes the dynamic-planning notification, then reloads IN PLACE (never navigates away) -- so the screen immediately re-renders as 'confirm_next_todo' for it, satisfying the rolling-chain requirement even for the very first step", () => {
  const fnIndex = screen.indexOf("async function handleMoveIntoGap");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function handleAddNewTodo"));
  assert.ok(fnBody.includes("await pinTodoIntoDynamicPlanningGap(todo.task, todo.occurrenceDateLocal, precedingTaskId, now);"));
  assert.ok(fnBody.includes("await recomputeDynamicPlanningNotification(now);"));
  assert.ok(fnBody.includes("reload();"));
  assert.ok(!fnBody.includes("router.replace") && !fnBody.includes("router.push"), "moving a To-Do into the gap must stay on this same screen, never navigate away");
});

test("Rolling Dynamic Planning upgrade, spec section 1: the gap-scoped drag-reorder is computed from arc/dynamicPlanning.ts's own resolveWovenQueueAfter over resolveWovenDaySections(plan, todos), scoped to THIS preceding task -- never a numeric order field or a second independent weave", () => {
  assert.match(screen, /import \{ resolveDynamicPlanningAction, resolveWovenQueueAfter \} from "\.\.\/arc\/dynamicPlanning\.ts";/);
  assert.match(screen, /import \{ resolveTodoList, resolveWovenDaySections \} from "\.\.\/arc\/todoList\.ts";/);
  const fnIndex = screen.indexOf("const reload = useCallback");
  const fnBody = screen.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("setQueue(resolveWovenQueueAfter(resolveWovenDaySections(plan, todos), precedingTaskId));"));
});

test("Rolling Dynamic Planning upgrade, spec section 1: handleQueueDragEnd computes the new drop order from the CURRENT queue, then re-expresses it as a todoPinnedAfterTaskId chain among the queue's own members -- the first item pins directly after precedingTaskId itself, every other item pins after its new predecessor -- through the shared pinTodoIntoDynamicPlanningGap write, never a new persistence field, and a drop that changes nothing is a deliberate no-op", () => {
  const fnIndex = screen.indexOf("async function handleQueueDragEnd");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes('if (newOrder.map((entry) => entry.task.id).join(",") === queue.map((entry) => entry.task.id).join(",")) return;'));
  assert.ok(fnBody.includes("const pinAfterId = i === 0 ? precedingTaskId : newOrder[i - 1].task.id;"));
  assert.ok(fnBody.includes("await pinTodoIntoDynamicPlanningGap(newOrder[i].task, newOrder[i].occurrenceDateLocal, pinAfterId, now);"));
  assert.ok(fnBody.includes("await recomputeAllScheduleDependentNotifications(now);"));
  assert.ok(fnBody.includes("reload();"));
});

test("Rolling Dynamic Planning upgrade, spec section 1: the reorder section only renders once the gap's own queue has 2+ items (a single-candidate gap has nothing to reorder), and reuses the EXACT SAME PanResponder/Animated.event/rowLayoutsRef drag pattern build/FlexibleDailyScreen.tsx's own createTodoDragResponder already uses, never a reinvented one", () => {
  assert.ok(screen.includes("{queue.length >= 2 && ("));
  assert.ok(screen.includes("const queueRowLayoutsRef = useRef<Map<string, { y: number; height: number }>>(new Map());"));
  assert.ok(screen.includes("const queueDragTranslateY = useRef(new Animated.Value(0)).current;"));
  const fnIndex = screen.indexOf("function createQueueDragResponder");
  const fnBody = screen.slice(fnIndex, fnIndex + 500);
  assert.ok(fnBody.includes("onPanResponderMove: Animated.event([null, { dy: queueDragTranslateY }], { useNativeDriver: false }),"));
  assert.ok(fnBody.includes("onPanResponderRelease: (_event, gestureState) => handleQueueDragEnd(taskId, gestureState.dy),"));
});

test("required (spec section 1, 'add new To-Do tasks'): the add-new action opens the EXISTING task editor (never a second creation form), prefilled as a To-Do already pinned into this exact gap", () => {
  const fnIndex = screen.indexOf("function handleAddNewTodo");
  const fnBody = screen.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes('router.push({ pathname: "/tasks/[id]/edit", params: { id: "new", isTodoItem: "1", todoPinnedAfterTaskId: precedingTaskId } });'));
});

test("required (spec section 6, skipping planning must always stay possible): handleSkip records a dismissal keyed by (dateLocal, precedingTaskId, followingTaskId) through the EXISTING arc/freeTimeWindowDismissal.ts list -- never a second, parallel dismissal mechanism -- recomputes, then returns to Home", () => {
  assert.match(screen, /import \{ recordFreeTimeWindowDismissal \} from "\.\.\/arc\/freeTimeWindowDismissal\.ts";/);
  assert.ok(!screen.includes("DynamicPlanningDismissal"));
  const fnIndex = screen.indexOf("async function handleSkip");
  const fnBody = screen.slice(fnIndex, fnIndex + 900);
  assert.ok(fnBody.includes("recordFreeTimeWindowDismissal(\n      dismissals,\n      dateLocal,\n      { precedingTaskId: decision.precedingEntry.task.id, followingTaskId: decision.window.followingTaskId },\n      now.toISOString()\n    );"));
  assert.ok(fnBody.includes("await saveFreeTimeWindowDismissals(updated);"));
  assert.ok(fnBody.includes("await recomputeDynamicPlanningNotification(now);"));
  assert.ok(fnBody.includes('router.replace("/");'));
});

test("skip is a safe no-op (straight to Home) when there is no real window left to dismiss -- never crashes on a decision that already resolved to nothing", () => {
  const fnIndex = screen.indexOf("async function handleSkip");
  const fnBody = screen.slice(fnIndex, fnIndex + 300);
  assert.ok(fnBody.includes("if (!decision || !decision.window) {"));
});

test("required (duplicate-prevention / double-tap guard): confirm, move-into-gap, and skip are all no-ops while a previous action is still applying", () => {
  const confirmIndex = screen.indexOf("async function handleConfirm");
  assert.ok(screen.slice(confirmIndex, confirmIndex + 200).includes("applying) return;"));
  const moveIndex = screen.indexOf("async function handleMoveIntoGap");
  assert.ok(screen.slice(moveIndex, moveIndex + 100).includes("if (applying) return;"));
  const skipIndex = screen.indexOf("async function handleSkip");
  assert.ok(screen.slice(skipIndex, skipIndex + 100).includes("if (applying) return;"));
});

test("never builds a parallel reorder UI: wider To-Do priority reordering stays build/TimePlanningModal.tsx's own job -- this screen never imports or renders it", () => {
  assert.ok(!screen.includes("import TimePlanningModal") && !screen.includes("<TimePlanningModal"));
});
