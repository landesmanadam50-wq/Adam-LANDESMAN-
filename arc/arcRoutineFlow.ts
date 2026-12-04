/**
 * arc/arcRoutineFlow.ts
 *
 * ARC Routine task, section 6/7 (Stage 3): the exercise's own session
 * state + step sequencing -- an OUTER loop over however many of the
 * given 1-3 tasks actually exist, wrapping an INNER fixed 6-micro-step
 * imagery sequence per task. Modeled on arc/actNowFlow.ts's/
 * arc/arcManifestStep.ts's own fixed-linear-array convention (no
 * branching within a level), extended to two nested levels since this
 * is the first ARC flow whose step sequence itself depends on how
 * many tasks the trainee is routing through.
 *
 * Deliberately reuses, rather than reimplements:
 *  - arc/actNowFlow.ts's own ACT_NOW_BODY_LANGUAGE_OPTIONS/
 *    resolveOpeningRegionsForBodyLanguageOptions for the body-language
 *    imagery micro-step -- no second body-language catalog.
 *  - arc/arcRoutineExpectationMantra.ts's 8 mantra-template functions
 *    (built in Stage 1) for every micro-step's/the finale's displayed
 *    text -- no re-implemented mantra text here.
 *  - arc/arcBodyMantraCircleLogic.ts's existing ArcBodyMantraStage
 *    values (dwelling/acceptance/acceptance_part_two/regulation/
 *    encoding) for every imagery micro-step -- zero new stages beyond
 *    Stage 1's own "routine_body_scan" (used only for the body_scan
 *    OUTER step, not modeled here at all -- that step has no
 *    micro-steps/mantra of its own, it's a single region-cycling
 *    screen the caller renders directly from
 *    arc/arcRoutineBodyScanCycle.ts).
 *  - arc/adjustableTimerDuration.ts's ADJUSTABLE_TIMER_DEFAULT_MINUTES
 *    for both the body-scan and rest durations' own starting value.
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts engine module. Wiring this into a real screen
 * (live/ArcRoutineFlowScreen.tsx) is this same Stage's job, in a
 * different file.
 */

import { ACT_NOW_BODY_LANGUAGE_OPTIONS, resolveOpeningRegionsForBodyLanguageOptions } from "./actNowFlow.ts";
import type { BodyLanguageOptionId } from "./actNowFlow.ts";
import type { BodyScanOpeningSelection } from "./bodyScanSelection.ts";
import type { ArcBodyMantraStage } from "./arcBodyMantraCircleLogic.ts";
import { ADJUSTABLE_TIMER_DEFAULT_MINUTES } from "./adjustableTimerDuration.ts";
import type { Task } from "./tasks.ts";
import type { ArcRoutineTaskHistorySummary } from "./positiveMemoryHistoryForRoutine.ts";
import {
  resolveArcRoutineBodyLanguageMantra,
  resolveArcRoutineExpectationMantra,
  resolveArcRoutineFeelingSpreadMantra,
  resolveArcRoutineImagineFeelingMantra,
  resolveArcRoutineImagineOutcomeMantra,
  resolveArcRoutineImagineSelfOutsideMantra,
  resolveArcRoutineMantraRepeatText,
} from "./arcRoutineExpectationMantra.ts";

export type ArcRoutineOuterStepId = "history_review" | "set_expectations" | "imagery" | "finale" | "body_scan" | "rest";

export type ArcRoutineImageryMicroStepId = "imagine_outcome" | "imagine_feeling" | "imagine_self_outside" | "body_language" | "feeling_spread" | "mantra_repeat";

/** The inner sequence's own fixed, linear order -- exported so a test can assert nothing silently reorders it, same convention as arc/actNowFlow.ts's own ACT_NOW_STEP_ORDER. */
export const ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER: readonly ArcRoutineImageryMicroStepId[] = [
  "imagine_outcome",
  "imagine_feeling",
  "imagine_self_outside",
  "body_language",
  "feeling_spread",
  "mantra_repeat",
];

/** The finale step reuses the "encoding" stage (the one with the existing whole-body spreading-tint animation) for its own single combined mantra page -- never a new stage. */
export const ARC_ROUTINE_FINALE_STAGE: ArcBodyMantraStage = "encoding";

export interface ArcRoutineTaskExpectation {
  taskId: string;
  expectationText: string;
  feelingText: string;
  bodyLanguageOptionId: BodyLanguageOptionId | null;
  mantraText: string;
  /** True once the trainee accepted a history-derived suggestion for this task without editing it -- pure metadata, mirroring arc/actNowFlow.ts's own linkedTaskId/linkedTaskTitle "frozen at pick time" convention; never read by any mantra resolver here. */
  usedSuggestionFromHistory: boolean;
}

export interface ArcRoutineSessionState {
  id: string;
  taskIds: string[];
  expectations: ArcRoutineTaskExpectation[];
  currentOuterStep: ArcRoutineOuterStepId;
  currentTaskIndex: number;
  currentImageryMicroStep: ArcRoutineImageryMicroStepId;
  bodyScanDurationMinutes: number;
  restDurationMinutes: number;
  startedAt: string;
  completedAt: string | null;
}

function createEmptyExpectation(taskId: string): ArcRoutineTaskExpectation {
  return { taskId, expectationText: "", feelingText: "", bodyLanguageOptionId: null, mantraText: "", usedSuggestionFromHistory: false };
}

/** Same injectable-random-suffix idiom as arc/actNowFlow.ts's own generateActNowSessionId. */
export function generateArcRoutineSessionId(): string {
  return `arc-routine-session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * ARC Routine task, section 4 (Stage 1) / Stage 5: one expectation per
 * given task, pre-filled from that task's own history summary when it
 * has one (the most recent outcome, else the most recent moment, as
 * the suggested expectation text; the most recent feeling; a mantra
 * built from arc/arcRoutineExpectationMantra.ts's own template) --
 * blank and user-filled when it doesn't. The ONE seeding recipe BOTH
 * live/ArcRoutineFlowScreen.tsx's own mount effect and the dedicated
 * live/ArcRoutineHomeScreen.tsx (Stage 5) call, so a trainee sees the
 * identical suggestion in either place, never two independently
 * computed ones.
 */
export function resolveArcRoutineSeededExpectations(tasks: readonly Task[], historySummaries: readonly ArcRoutineTaskHistorySummary[]): ArcRoutineTaskExpectation[] {
  return tasks.map((task) => {
    const base = createEmptyExpectation(task.id);
    const summary = historySummaries.find((entry) => entry.taskId === task.id);
    if (!summary?.hasHistory) return base;
    const actionText = task.currentAction || task.firstAction || task.title;
    const expectationText = summary.recentOutcomes[0] ?? summary.recentMoments[0] ?? "";
    const feelingText = summary.recentFeelings[0] ?? "";
    const mantraText = expectationText ? resolveArcRoutineExpectationMantra(actionText, expectationText) : "";
    return { ...base, expectationText, feelingText, mantraText, usedSuggestionFromHistory: expectationText !== "" };
  });
}

/**
 * `id` is generated by the caller (same convention as every other
 * `create*Session`-style constructor in this codebase that takes an
 * injectable id for testability -- e.g. arc/positiveMemory.ts's own
 * createPositiveMemory). One expectation slot is pre-created per
 * taskId up front, so setArcRoutineExpectation always has a slot to
 * update rather than needing to append one.
 */
export function createArcRoutineSession(id: string, taskIds: readonly string[], now: string): ArcRoutineSessionState {
  return {
    id,
    taskIds: [...taskIds],
    expectations: taskIds.map(createEmptyExpectation),
    currentOuterStep: "history_review",
    currentTaskIndex: 0,
    currentImageryMicroStep: ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER[0],
    bodyScanDurationMinutes: ADJUSTABLE_TIMER_DEFAULT_MINUTES,
    restDurationMinutes: ADJUSTABLE_TIMER_DEFAULT_MINUTES,
    startedAt: now,
    completedAt: null,
  };
}

/**
 * The ONE step-advance function the screen's own onAdvance/"next"
 * handler always calls, regardless of which outer step it's currently
 * on -- never a second, step-specific advance function. "rest" is
 * terminal: calling this again once already there is a no-op (returns
 * the same session unchanged), since the screen still needs a
 * concrete state to keep rendering the rest step while its own rest
 * timer runs, unlike the single-level flows' own "null past the end"
 * convention (arc/actNowFlow.ts's resolveNextStep, arc/arcManifestStep.ts's
 * resolveNextManifestPage).
 */
export function resolveNextArcRoutineStep(session: ArcRoutineSessionState): ArcRoutineSessionState {
  switch (session.currentOuterStep) {
    case "history_review":
      return { ...session, currentOuterStep: "set_expectations" };
    case "set_expectations":
      return { ...session, currentOuterStep: "imagery", currentTaskIndex: 0, currentImageryMicroStep: ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER[0] };
    case "imagery": {
      const microIndex = ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER.indexOf(session.currentImageryMicroStep);
      if (microIndex < ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER.length - 1) {
        return { ...session, currentImageryMicroStep: ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER[microIndex + 1] };
      }
      // Last micro-step for the current task just finished -- move to
      // the next task's own imagery, or (no task left) to the finale.
      if (session.currentTaskIndex < session.taskIds.length - 1) {
        return { ...session, currentTaskIndex: session.currentTaskIndex + 1, currentImageryMicroStep: ARC_ROUTINE_IMAGERY_MICRO_STEP_ORDER[0] };
      }
      return { ...session, currentOuterStep: "finale" };
    }
    case "finale":
      return { ...session, currentOuterStep: "body_scan" };
    case "body_scan":
      return { ...session, currentOuterStep: "rest" };
    case "rest":
      return session;
  }
}

/** Updates exactly the one expectation entry matching `taskId`, leaving every other task's own entry untouched -- mirrors arc/positiveMemory.ts's own updatePositiveMemory "only touches fields explicitly passed" convention. */
export function setArcRoutineExpectation(
  session: ArcRoutineSessionState,
  taskId: string,
  patch: Partial<Pick<ArcRoutineTaskExpectation, "expectationText" | "feelingText" | "bodyLanguageOptionId" | "mantraText" | "usedSuggestionFromHistory">>
): ArcRoutineSessionState {
  return {
    ...session,
    expectations: session.expectations.map((expectation) => (expectation.taskId === taskId ? { ...expectation, ...patch } : expectation)),
  };
}

export function setArcRoutineBodyScanDurationMinutes(session: ArcRoutineSessionState, minutes: number): ArcRoutineSessionState {
  return { ...session, bodyScanDurationMinutes: minutes };
}

export function setArcRoutineRestDurationMinutes(session: ArcRoutineSessionState, minutes: number): ArcRoutineSessionState {
  return { ...session, restDurationMinutes: minutes };
}

export function completeArcRoutineSession(session: ArcRoutineSessionState, now: string): ArcRoutineSessionState {
  return { ...session, completedAt: now };
}

export function resolveArcRoutineExpectationForTask(session: ArcRoutineSessionState, taskId: string): ArcRoutineTaskExpectation | null {
  return session.expectations.find((expectation) => expectation.taskId === taskId) ?? null;
}

/**
 * Stage-value mapping (the plan's own exact assignment): reuses
 * existing ArcBodyMantraStage values, zero new stages beyond Stage
 * 1's "routine_body_scan" (which this function never returns -- that
 * one belongs only to the separate "body_scan" OUTER step).
 */
export function resolveArcRoutineImageryStage(microStep: ArcRoutineImageryMicroStepId): ArcBodyMantraStage {
  switch (microStep) {
    case "imagine_outcome":
      return "dwelling";
    case "imagine_feeling":
      return "acceptance";
    case "imagine_self_outside":
      return "acceptance_part_two";
    case "body_language":
      return "regulation";
    case "feeling_spread":
      return "encoding";
    case "mantra_repeat":
      return "encoding";
  }
}

/**
 * The displayed mantra text for the given micro-step, built from
 * Stage 1's own 8 template functions -- `actionText` is the task's
 * own real action text (the caller's job to resolve, e.g. from the
 * loaded Task record's firstAction/currentAction/title; this module
 * never loads a Task itself). `bodyLanguageLabel` is likewise the
 * caller's own already-resolved label (ACT_NOW_BODY_LANGUAGE_OPTIONS
 * entry.label for expectation.bodyLanguageOptionId) -- null when no
 * body-language option has been chosen yet, which resolves to an
 * empty instruction string rather than a confusing "null" mantra.
 */
export function resolveArcRoutineImageryMantra(
  microStep: ArcRoutineImageryMicroStepId,
  expectation: ArcRoutineTaskExpectation,
  actionText: string,
  bodyLanguageLabel: string | null
): string {
  switch (microStep) {
    case "imagine_outcome":
      return resolveArcRoutineImagineOutcomeMantra(expectation.expectationText);
    case "imagine_feeling":
      return resolveArcRoutineImagineFeelingMantra(expectation.feelingText);
    case "imagine_self_outside":
      return resolveArcRoutineImagineSelfOutsideMantra(actionText);
    case "body_language":
      return bodyLanguageLabel ? resolveArcRoutineBodyLanguageMantra(bodyLanguageLabel) : "";
    case "feeling_spread":
      return resolveArcRoutineFeelingSpreadMantra(expectation.feelingText);
    case "mantra_repeat":
      return resolveArcRoutineMantraRepeatText(expectation.mantraText);
  }
}

/**
 * The circle's own `openingRegions` prop for the given micro-step --
 * only the "body_language" and "feeling_spread" micro-steps light up
 * the chosen body-language's own regions (as "opening_and_supportive",
 * the SAME role arc/actNowFlow.ts's own resolveOpeningRegionsForBodyLanguageOptions
 * already assigns for Need ARC's identical body-language step), which
 * is also what makes "feeling_spread" actually trigger
 * ArcBodyMantraCircle's own whole-body encoding-spread animation (it
 * activates only when stage is "encoding" AND at least one
 * opening_and_supportive region is present). Every other micro-step
 * gets no opening regions at all -- a light, non-committal highlight
 * exactly matching how Need ARC's own flow treats its own chosen
 * body-language region.
 */
export function resolveArcRoutineImageryOpeningRegions(microStep: ArcRoutineImageryMicroStepId, bodyLanguageOptionId: BodyLanguageOptionId | null): BodyScanOpeningSelection[] {
  if (!bodyLanguageOptionId) return [];
  if (microStep !== "body_language" && microStep !== "feeling_spread") return [];
  return resolveOpeningRegionsForBodyLanguageOptions([bodyLanguageOptionId]);
}

/** Re-exported for the screen's own body-language picker, so it reads the ONE existing catalog rather than importing arc/actNowFlow.ts directly for just this. */
export { ACT_NOW_BODY_LANGUAGE_OPTIONS };
export type { BodyLanguageOptionId };
