import test from "node:test";
import assert from "node:assert/strict";

import {
  ARC_ROUTINE_FINALE_STAGE,
  ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER,
  completeArcRoutineSession,
  createArcRoutineSession,
  generateArcRoutineSessionId,
  resolveArcRoutineExpectationForTask,
  resolveArcRoutineImageryMantra,
  resolveArcRoutineImageryOpeningRegions,
  resolveArcRoutineImageryStage,
  resolveArcRoutineSeededExpectations,
  resolveNextArcRoutineStep,
  setArcRoutineBodyScanDurationMinutes,
  setArcRoutineExpectation,
  setArcRoutineRestDurationMinutes,
} from "./arcRoutineFlow.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES } from "./adjustableTimerDuration.ts";
import { resolveOpeningRegionsForBodyLanguageOptions } from "./actNowFlow.ts";
import { createEmptyTask } from "./tasks.ts";

const TASK_NOW = "2026-01-01T00:00:00.000Z";

const NOW = "2026-01-01T10:00:00.000Z";

test("generateArcRoutineSessionId produces distinct ids on each call", () => {
  assert.notEqual(generateArcRoutineSessionId(), generateArcRoutineSessionId());
});

test("createArcRoutineSession starts at history_review, task index 0, the first micro-step, and one blank expectation slot per taskId", () => {
  const session = createArcRoutineSession("s1", ["t1", "t2", "t3"], NOW);
  assert.equal(session.id, "s1");
  assert.deepEqual(session.taskIds, ["t1", "t2", "t3"]);
  assert.equal(session.currentOuterStep, "history_review");
  assert.equal(session.currentTaskIndex, 0);
  assert.equal(session.currentImageryMicroStep, ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER[0]);
  assert.equal(session.bodyScanDurationMinutes, ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  assert.equal(session.restDurationMinutes, ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  assert.equal(session.completedAt, null);
  assert.equal(session.expectations.length, 3);
  for (const expectation of session.expectations) {
    assert.equal(expectation.expectationText, "");
    assert.equal(expectation.feelingText, "");
    assert.equal(expectation.bodyLanguageOptionId, null);
    assert.equal(expectation.mantraText, "");
    assert.equal(expectation.usedSuggestionFromHistory, false);
  }
});

test("resolveNextArcRoutineStep walks the full outer+inner sequence correctly for a 1-task session", () => {
  let session = createArcRoutineSession("s1", ["t1"], NOW);
  assert.equal(session.currentOuterStep, "history_review");

  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "set_expectations");

  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "imagery");
  assert.equal(session.currentTaskIndex, 0);
  assert.equal(session.currentImageryMicroStep, "imagine_outcome");

  for (const expectedMicroStep of ["imagine_feeling", "imagine_self_outside", "body_language", "feeling_spread", "mantra_repeat"]) {
    session = resolveNextArcRoutineStep(session);
    assert.equal(session.currentOuterStep, "imagery");
    assert.equal(session.currentImageryMicroStep, expectedMicroStep);
  }

  // Last micro-step of the only task just finished -- straight to finale (no second task).
  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "finale");

  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "body_scan");

  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "rest");

  // "rest" is terminal -- calling again is a no-op.
  const afterRest = resolveNextArcRoutineStep(session);
  assert.deepEqual(afterRest, session);
});

test("resolveNextArcRoutineStep for a 2-task session: finishing task 1's imagery moves to task 2's imagery (not the finale), resetting the micro-step", () => {
  let session = createArcRoutineSession("s1", ["t1", "t2"], NOW);
  session = resolveNextArcRoutineStep(session); // -> set_expectations
  session = resolveNextArcRoutineStep(session); // -> imagery, task 0, imagine_outcome
  for (let i = 0; i < 5; i++) session = resolveNextArcRoutineStep(session); // walk through all 6 micro-steps of task 0

  assert.equal(session.currentOuterStep, "imagery");
  assert.equal(session.currentTaskIndex, 0);
  assert.equal(session.currentImageryMicroStep, "mantra_repeat");

  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "imagery", "must stay in imagery for the 2nd task, never jump to finale early");
  assert.equal(session.currentTaskIndex, 1);
  assert.equal(session.currentImageryMicroStep, "imagine_outcome", "the new task's own micro-step sequence starts fresh at the first step");
});

test("resolveNextArcRoutineStep for a 3-task session: the finale is reached only after ALL 3 tasks' imagery complete", () => {
  let session = createArcRoutineSession("s1", ["t1", "t2", "t3"], NOW);
  session = resolveNextArcRoutineStep(session); // -> set_expectations
  session = resolveNextArcRoutineStep(session); // -> imagery, task 0

  // Walk through 3 tasks * 6 micro-steps = 18 advances to reach the finale.
  for (let i = 0; i < 17; i++) {
    session = resolveNextArcRoutineStep(session);
    assert.equal(session.currentOuterStep, "imagery", `must still be in imagery at advance ${i}`);
  }
  session = resolveNextArcRoutineStep(session);
  assert.equal(session.currentOuterStep, "finale");
});

test("setArcRoutineExpectation only touches the matching taskId's own entry, leaving every other task's entry untouched", () => {
  let session = createArcRoutineSession("s1", ["t1", "t2"], NOW);
  session = setArcRoutineExpectation(session, "t1", { expectationText: "אנשים יגלו עניין", feelingText: "עניין ומשמעות" });
  const t1 = resolveArcRoutineExpectationForTask(session, "t1");
  const t2 = resolveArcRoutineExpectationForTask(session, "t2");
  assert.equal(t1?.expectationText, "אנשים יגלו עניין");
  assert.equal(t1?.feelingText, "עניין ומשמעות");
  assert.equal(t2?.expectationText, "", "task 2's own entry must be completely untouched");
});

test("setArcRoutineExpectation merges the patch, never clobbering fields not passed", () => {
  let session = createArcRoutineSession("s1", ["t1"], NOW);
  session = setArcRoutineExpectation(session, "t1", { expectationText: "X" });
  session = setArcRoutineExpectation(session, "t1", { feelingText: "Y" });
  const t1 = resolveArcRoutineExpectationForTask(session, "t1");
  assert.equal(t1?.expectationText, "X");
  assert.equal(t1?.feelingText, "Y");
});

test("resolveArcRoutineExpectationForTask returns null for an unknown taskId", () => {
  const session = createArcRoutineSession("s1", ["t1"], NOW);
  assert.equal(resolveArcRoutineExpectationForTask(session, "unknown"), null);
});

test("setArcRoutineBodyScanDurationMinutes / setArcRoutineRestDurationMinutes set exactly their own field", () => {
  let session = createArcRoutineSession("s1", ["t1"], NOW);
  session = setArcRoutineBodyScanDurationMinutes(session, 5);
  assert.equal(session.bodyScanDurationMinutes, 5);
  assert.equal(session.restDurationMinutes, ADJUSTABLE_TIMER_DEFAULT_MINUTES);
  session = setArcRoutineRestDurationMinutes(session, 10);
  assert.equal(session.restDurationMinutes, 10);
  assert.equal(session.bodyScanDurationMinutes, 5, "setting rest duration must never touch body-scan duration");
});

test("completeArcRoutineSession sets completedAt", () => {
  const session = createArcRoutineSession("s1", ["t1"], NOW);
  const completed = completeArcRoutineSession(session, "2026-01-02T00:00:00.000Z");
  assert.equal(completed.completedAt, "2026-01-02T00:00:00.000Z");
});

test("resolveArcRoutineImageryStage maps every micro-step to the exact stage the plan specifies, reusing existing stages only", () => {
  assert.equal(resolveArcRoutineImageryStage("imagine_outcome"), "dwelling");
  assert.equal(resolveArcRoutineImageryStage("imagine_feeling"), "acceptance");
  assert.equal(resolveArcRoutineImageryStage("imagine_self_outside"), "acceptance_part_two");
  assert.equal(resolveArcRoutineImageryStage("body_language"), "regulation");
  assert.equal(resolveArcRoutineImageryStage("feeling_spread"), "encoding");
  assert.equal(resolveArcRoutineImageryStage("mantra_repeat"), "encoding");
});

test("ARC_ROUTINE_FINALE_STAGE is 'encoding' -- the one stage with the existing whole-body spreading-tint animation", () => {
  assert.equal(ARC_ROUTINE_FINALE_STAGE, "encoding");
});

test("resolveArcRoutineImageryMantra threads the right text through for each micro-step", () => {
  const expectation = { taskId: "t1", expectationText: "EXP", feelingText: "FEEL", bodyLanguageOptionId: null, mantraText: "MANTRA", usedSuggestionFromHistory: false };
  assert.equal(resolveArcRoutineImageryMantra("imagine_outcome", expectation, "ACTION", null), "אתה מדמיין: EXP.");
  assert.equal(resolveArcRoutineImageryMantra("imagine_feeling", expectation, "ACTION", null), "אתה מדמיין את התחושה: FEEL.");
  assert.equal(resolveArcRoutineImageryMantra("imagine_self_outside", expectation, "ACTION", null), "אתה מדמיין את עצמך מהצד, מבצע את: ACTION.");
  assert.equal(resolveArcRoutineImageryMantra("feeling_spread", expectation, "ACTION", null), "אתה מדמיין את התחושה FEEL מתפשטת בכל גופך.");
  assert.equal(resolveArcRoutineImageryMantra("mantra_repeat", expectation, "ACTION", null), "MANTRA");
});

test("resolveArcRoutineImageryMantra for body_language: an instruction built from the given label, or an empty string when no body-language option has been chosen yet", () => {
  const expectation = { taskId: "t1", expectationText: "", feelingText: "", bodyLanguageOptionId: null, mantraText: "", usedSuggestionFromHistory: false };
  assert.equal(resolveArcRoutineImageryMantra("body_language", expectation, "ACTION", "פתיחת החזה"), "בצע את שפת הגוף התומכת: פתיחת החזה.");
  assert.equal(resolveArcRoutineImageryMantra("body_language", expectation, "ACTION", null), "");
});

test("resolveArcRoutineImageryOpeningRegions: only body_language/feeling_spread light up the chosen body-language's own regions; every other micro-step gets none", () => {
  const expectedOpenHandsRegions = resolveOpeningRegionsForBodyLanguageOptions(["open_hands"]);
  assert.deepEqual(resolveArcRoutineImageryOpeningRegions("body_language", "open_hands"), expectedOpenHandsRegions);
  assert.deepEqual(resolveArcRoutineImageryOpeningRegions("feeling_spread", "open_hands"), expectedOpenHandsRegions);
  assert.ok(expectedOpenHandsRegions.length > 0, "sanity check -- open_hands must resolve to at least one real region");
  assert.deepEqual(resolveArcRoutineImageryOpeningRegions("imagine_outcome", "open_hands"), []);
  assert.deepEqual(resolveArcRoutineImageryOpeningRegions("mantra_repeat", "open_hands"), []);
});

test("resolveArcRoutineImageryOpeningRegions returns nothing at all when no body-language option has been chosen yet", () => {
  assert.deepEqual(resolveArcRoutineImageryOpeningRegions("body_language", null), []);
  assert.deepEqual(resolveArcRoutineImageryOpeningRegions("feeling_spread", null), []);
});

test("resolveArcRoutineSeededExpectations: a task with real history gets a suggested expectation/feeling/mantra, usedSuggestionFromHistory=true", () => {
  const task = createEmptyTask("t1", "עבודה על מחקר", "לעבוד על מחקר", TASK_NOW);
  const history = [{ taskId: "t1", recentMoments: ["רגע טוב"], recentFeelings: ["עניין ומשמעות"], recentOutcomes: ["סיימתי בזמן"], hasHistory: true }];
  const [expectation] = resolveArcRoutineSeededExpectations([task], history);
  assert.equal(expectation.taskId, "t1");
  assert.equal(expectation.expectationText, "סיימתי בזמן", "the most recent OUTCOME is preferred over a moment when both exist");
  assert.equal(expectation.feelingText, "עניין ומשמעות");
  assert.equal(expectation.mantraText, "אני מצפה לסיימתי בזמן, ולכן אני פועל ללעבוד על מחקר.");
  assert.equal(expectation.usedSuggestionFromHistory, true);
  assert.equal(expectation.bodyLanguageOptionId, null, "body-language is never auto-suggested from history");
});

test("resolveArcRoutineSeededExpectations: falls back to the most recent MOMENT when there is no outcome", () => {
  const task = createEmptyTask("t1", "t1", "action", TASK_NOW);
  const history = [{ taskId: "t1", recentMoments: ["רגע טוב"], recentFeelings: [], recentOutcomes: [], hasHistory: true }];
  const [expectation] = resolveArcRoutineSeededExpectations([task], history);
  assert.equal(expectation.expectationText, "רגע טוב");
});

test("resolveArcRoutineSeededExpectations: a task with no history at all stays blank, usedSuggestionFromHistory=false", () => {
  const task = createEmptyTask("t1", "t1", "action", TASK_NOW);
  const [expectation] = resolveArcRoutineSeededExpectations([task], [{ taskId: "t1", recentMoments: [], recentFeelings: [], recentOutcomes: [], hasHistory: false }]);
  assert.equal(expectation.expectationText, "");
  assert.equal(expectation.feelingText, "");
  assert.equal(expectation.mantraText, "");
  assert.equal(expectation.usedSuggestionFromHistory, false);
});

test("resolveArcRoutineSeededExpectations: a task missing from the history summaries entirely still gets a blank expectation, never crashing", () => {
  const task = createEmptyTask("t1", "t1", "action", TASK_NOW);
  const [expectation] = resolveArcRoutineSeededExpectations([task], []);
  assert.equal(expectation.taskId, "t1");
  assert.equal(expectation.expectationText, "");
  assert.equal(expectation.usedSuggestionFromHistory, false);
});

test("resolveArcRoutineSeededExpectations: returns one expectation per given task, in the given order", () => {
  const taskA = createEmptyTask("a", "a", "action", TASK_NOW);
  const taskB = createEmptyTask("b", "b", "action", TASK_NOW);
  const result = resolveArcRoutineSeededExpectations([taskA, taskB], []);
  assert.deepEqual(result.map((entry) => entry.taskId), ["a", "b"]);
});
