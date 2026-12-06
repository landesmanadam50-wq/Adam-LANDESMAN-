import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/arcStrategyProgressRecording.test.ts
 *
 * ARC Strategy task, Stage 7: source-text regression guard for
 * data/arcStrategyProgressRecording.ts and its own fan-out into the
 * FIVE existing task-completion call sites this codebase has (there is
 * no single centralized "task completed" hook to subscribe to instead)
 * -- same "not callable from a plain `node --test` run, source-text
 * only" convention every other data/*.ts AsyncStorage-orchestration
 * file in this codebase already uses.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const module_ = readSource("data/arcStrategyProgressRecording.ts");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");
const manifestTaskLiveScreen = readSource("live/ManifestTaskLiveScreen.tsx");
const todayScreen = readSource("build/TodayScreen.tsx");
const dailyScheduleScreen = readSource("build/DailyScheduleScreen.tsx");
const manifestGoalsScreen = readSource("build/ManifestGoalsScreen.tsx");

test("recordArcStrategyProgressIfLinked is a no-op for an ordinary task with no arcStrategyTodoItemId -- never touches storage for the overwhelming majority of completions", () => {
  const fnIndex = module_.indexOf("export async function recordArcStrategyProgressIfLinked(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("if (!task.arcStrategyTodoItemId) return;"));
});

test("recordArcStrategyProgressIfLinked is a silent no-op when the linked todo item no longer exists -- a strategy link must never make an otherwise-ordinary completion fail", () => {
  const fnIndex = module_.indexOf("export async function recordArcStrategyProgressIfLinked(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("const item = items.find((candidate) => candidate.id === task.arcStrategyTodoItemId);"));
  assert.ok(fnBody.includes("if (!item) return;"));
});

test("recordArcStrategyProgressIfLinked appends exactly one ArcStrategyTodoCompletion regardless of kind, and ADDITIONALLY sets completedAt only for a one_time item that isn't already completed", () => {
  const fnIndex = module_.indexOf("export async function recordArcStrategyProgressIfLinked(");
  const fnBody = module_.slice(fnIndex, module_.indexOf("\n}\n", fnIndex));
  assert.ok(fnBody.includes("await appendArcStrategyTodoCompletion(createArcStrategyTodoCompletion(generateArcStrategyTodoCompletionId(), item.id, task.id, nowIso));"));
  assert.ok(fnBody.includes('if (item.kind === "one_time" && item.completedAt === null) {'));
  assert.ok(fnBody.includes("await saveArcStrategyTodoItems(upsertArcStrategyTodoItemInList(items, { ...item, completedAt: nowIso, updatedAt: nowIso }));"));
});

test("checkpoint: live/ActiveTaskScreen.tsx's own handleComplete calls recordArcStrategyProgressIfLinked right after persistTask, covering the plain-complete and recurring-occurrence branches uniformly", () => {
  assert.ok(activeTaskScreen.includes('import { recordArcStrategyProgressIfLinked } from "../data/arcStrategyProgressRecording.ts";'));
  const callIndex = activeTaskScreen.indexOf("await persistTask(completedTask);");
  assert.ok(callIndex !== -1);
  const afterCall = activeTaskScreen.slice(callIndex, callIndex + 200);
  assert.ok(afterCall.includes("void recordArcStrategyProgressIfLinked(task, new Date(now));"));
});

test("checkpoint: build/TodayScreen.tsx's own handleComplete calls recordArcStrategyProgressIfLinked right after its complete/recurring branch, before the continuous-routine check", () => {
  assert.ok(todayScreen.includes('import { recordArcStrategyProgressIfLinked } from "../data/arcStrategyProgressRecording.ts";'));
  const fnIndex = todayScreen.indexOf("async function handleComplete(task: Task) {");
  const fnBody = todayScreen.slice(fnIndex, todayScreen.indexOf("\n  }\n", fnIndex));
  const callIndex = fnBody.indexOf("void recordArcStrategyProgressIfLinked(task, new Date());");
  const continuousIndex = fnBody.indexOf("resolveContinuousRoutineOutcome");
  assert.ok(callIndex !== -1 && continuousIndex !== -1);
  assert.ok(callIndex < continuousIndex, "the fan-out must run before the continuous-routine check, not after");
});

test("checkpoint: build/DailyScheduleScreen.tsx's own handleComplete calls recordArcStrategyProgressIfLinked, same shape as TodayScreen", () => {
  assert.ok(dailyScheduleScreen.includes('import { recordArcStrategyProgressIfLinked } from "../data/arcStrategyProgressRecording.ts";'));
  const fnIndex = dailyScheduleScreen.indexOf("async function handleComplete(task: Task) {");
  const fnBody = dailyScheduleScreen.slice(fnIndex, dailyScheduleScreen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("void recordArcStrategyProgressIfLinked(task, new Date());"));
});

test("checkpoint: live/ManifestTaskLiveScreen.tsx's own finishRun calls recordArcStrategyProgressIfLinked right after its complete/recurring branch, before router.replace", () => {
  assert.ok(manifestTaskLiveScreen.includes('import { recordArcStrategyProgressIfLinked } from "../data/arcStrategyProgressRecording.ts";'));
  const fnIndex = manifestTaskLiveScreen.indexOf("async function finishRun() {");
  const fnBody = manifestTaskLiveScreen.slice(fnIndex, manifestTaskLiveScreen.indexOf("\n  }\n", fnIndex));
  const callIndex = fnBody.indexOf("void recordArcStrategyProgressIfLinked(task, new Date(now));");
  const replaceIndex = fnBody.indexOf("router.replace(");
  assert.ok(callIndex !== -1 && replaceIndex !== -1);
  assert.ok(callIndex < replaceIndex);
});

test("checkpoint: build/ManifestGoalsScreen.tsx's own markTaskComplete now ALSO calls recordArcStrategyProgressIfLinked -- this was the one call site with zero post-completion side effects before Stage 7", () => {
  assert.ok(manifestGoalsScreen.includes('import { recordArcStrategyProgressIfLinked } from "../data/arcStrategyProgressRecording.ts";'));
  const fnIndex = manifestGoalsScreen.indexOf("async function markTaskComplete(task: Task) {");
  const fnBody = manifestGoalsScreen.slice(fnIndex, manifestGoalsScreen.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("void recordArcStrategyProgressIfLinked(task, new Date());"));
});
