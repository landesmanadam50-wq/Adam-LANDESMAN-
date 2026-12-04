import test from "node:test";
import assert from "node:assert/strict";

import { resolveArcRoutineHistoryForTasks } from "./positiveMemoryHistoryForRoutine.ts";
import { createPositiveMemory, setPositiveMemoryFeelings, setPositiveMemoryMoments, updatePositiveMemory } from "./positiveMemory.ts";

const NOW = "2026-01-01T10:00:00.000Z";
const LATER = "2026-01-02T10:00:00.000Z";

test("resolveArcRoutineHistoryForTasks: a task with real history returns its moments/feelings/outcomes, hasHistory=true", () => {
  let memory = updatePositiveMemory(createPositiveMemory("m1", "success", "x", NOW), { taskId: "task-1", successDescription: "סיימתי בזמן" }, NOW);
  memory = setPositiveMemoryFeelings(memory, [{ feeling: "ביטחון", moment: "באמצע", intensity: 4 }], NOW);
  memory = setPositiveMemoryMoments(memory, ["רגע טוב"], NOW);

  const result = resolveArcRoutineHistoryForTasks([memory], ["task-1"]);
  assert.equal(result.length, 1);
  assert.equal(result[0].taskId, "task-1");
  assert.equal(result[0].hasHistory, true);
  assert.deepEqual(result[0].recentMoments, ["רגע טוב"]);
  assert.deepEqual(result[0].recentFeelings, ["ביטחון"]);
  assert.deepEqual(result[0].recentOutcomes, ["סיימתי בזמן"]);
});

test("resolveArcRoutineHistoryForTasks: a task with no memories at all still returns an entry, hasHistory=false, every list empty", () => {
  const result = resolveArcRoutineHistoryForTasks([], ["task-1"]);
  assert.deepEqual(result, [{ taskId: "task-1", recentMoments: [], recentFeelings: [], recentOutcomes: [], hasHistory: false }]);
});

test("resolveArcRoutineHistoryForTasks: returns one summary per given taskId, in the SAME order as taskIds", () => {
  const forA = updatePositiveMemory(createPositiveMemory("m1", "success", "x", NOW), { taskId: "task-a" }, NOW);
  const forB = updatePositiveMemory(createPositiveMemory("m2", "success", "y", NOW), { taskId: "task-b" }, NOW);
  const result = resolveArcRoutineHistoryForTasks([forB, forA], ["task-a", "task-b", "task-c"]);
  assert.deepEqual(result.map((r) => r.taskId), ["task-a", "task-b", "task-c"]);
  assert.equal(result[0].hasHistory, true);
  assert.equal(result[1].hasHistory, true);
  assert.equal(result[2].hasHistory, false);
});

test("resolveArcRoutineHistoryForTasks: never mixes one task's history into another's", () => {
  const forA = updatePositiveMemory(createPositiveMemory("m1", "success", "x", NOW), { taskId: "task-a" }, NOW);
  const forB = setPositiveMemoryMoments(updatePositiveMemory(createPositiveMemory("m2", "success", "y", NOW), { taskId: "task-b" }, NOW), ["רק של b"], NOW);
  const result = resolveArcRoutineHistoryForTasks([forA, forB], ["task-a", "task-b"]);
  assert.deepEqual(result[0].recentMoments, []);
  assert.deepEqual(result[1].recentMoments, ["רק של b"]);
});

test("resolveArcRoutineHistoryForTasks: orders multiple memories for the same task newest-first", () => {
  const older = setPositiveMemoryMoments(updatePositiveMemory(createPositiveMemory("m1", "success", "x", NOW), { taskId: "task-1" }, NOW), ["ישן"], NOW);
  const newer = setPositiveMemoryMoments(updatePositiveMemory(createPositiveMemory("m2", "success", "y", NOW), { taskId: "task-1" }, LATER), ["חדש"], LATER);
  const result = resolveArcRoutineHistoryForTasks([older, newer], ["task-1"]);
  assert.deepEqual(result[0].recentMoments, ["חדש", "ישן"]);
});

test("resolveArcRoutineHistoryForTasks: blank/whitespace-only moments, feelings, and outcomes are filtered out, never surfaced as real suggestions", () => {
  let memory = updatePositiveMemory(createPositiveMemory("m1", "success", "x", NOW), { taskId: "task-1", successDescription: "   " }, NOW);
  memory = setPositiveMemoryFeelings(memory, [{ feeling: "  ", moment: "x", intensity: null }], NOW);
  memory = setPositiveMemoryMoments(memory, ["", "   ", "אמיתי"], NOW);
  const result = resolveArcRoutineHistoryForTasks([memory], ["task-1"]);
  assert.deepEqual(result[0].recentMoments, ["אמיתי"]);
  assert.deepEqual(result[0].recentFeelings, []);
  assert.deepEqual(result[0].recentOutcomes, []);
});
