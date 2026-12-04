/**
 * arc/arcRoutineExpectationMantra.ts
 *
 * ARC Routine task, sections 4/5/6/7: pure mantra-template functions
 * for (a) the per-task positive-expectation mantra the trainee sets
 * while preparing the next 3 tasks, and (b) each of the 6 fixed
 * imagery micro-steps' own displayed mantra text, plus the routine-
 * completion ("finale") mantra. Same "a template plus a free-edit
 * field is the right scope here -- no attempt at robust NLP
 * generation" convention arc/arcManifestStep.ts already established:
 * every function here only ever fills a fixed template, and the
 * trainee can always edit the result afterward.
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts module.
 */

/**
 * Section 5's own worked example verbatim: task "עבודה על מחקר",
 * expectation "אנשים יגלו עניין במחקר שלי...", mantra "אני מצפה
 * לשיחות מעניינות עם אנשים בעקבות המחקר שלי, ולכן אני פועל לקידום
 * המחקר." -- the trainee's own FINAL mantra there is a condensed
 * paraphrase of the raw expectation/action text, not a literal
 * plug-in; this function only ever produces the literal plug-in as a
 * SUGGESTED starting point (exactly arc/arcManifestStep.ts's own
 * "template plus free-edit field" scope) -- the trainee is expected
 * to shorten/edit it afterward, same as the worked example itself
 * shows, never auto-paraphrased here.
 */
export function resolveArcRoutineExpectationMantra(actionText: string, expectationText: string): string {
  return `אני מצפה ל${expectationText}, ולכן אני פועל ל${actionText}.`;
}

/** Imagery micro-step 1 ("imagine_outcome"): imagining the positive things expected to happen. */
export function resolveArcRoutineImagineOutcomeMantra(expectationText: string): string {
  return `אתה מדמיין: ${expectationText}.`;
}

/** Imagery micro-step 2 ("imagine_feeling"): imagining the expected positive emotion itself. */
export function resolveArcRoutineImagineFeelingMantra(feelingText: string): string {
  return `אתה מדמיין את התחושה: ${feelingText}.`;
}

/** Imagery micro-step 3 ("imagine_self_outside"): the outside-observer framing, same convention arc/arcManifestStep.ts's own resolveManifestPageMantra already uses for "random_behavior"/"future_action". */
export function resolveArcRoutineImagineSelfOutsideMantra(actionText: string): string {
  return `אתה מדמיין את עצמך מהצד, מבצע את: ${actionText}.`;
}

/** Imagery micro-step 4 ("body_language"): an instruction, not an imagined scene -- performing the chosen positive body language that supports the expected feeling. `bodyLanguageLabel` is the caller's own already-resolved label text (e.g. arc/actNowFlow.ts's ACT_NOW_BODY_LANGUAGE_OPTIONS entry) -- this module never resolves that catalog itself. */
export function resolveArcRoutineBodyLanguageMantra(bodyLanguageLabel: string): string {
  return `בצע את שפת הגוף התומכת: ${bodyLanguageLabel}.`;
}

/** Imagery micro-step 5 ("feeling_spread"): the moment the positive feeling is imagined spreading through the body -- rendered via the existing "encoding" stage's own whole-body spreading-tint animation (arc/arcBodyMantraCircleLogic.ts's encodingSpreadActive), never a new visual. */
export function resolveArcRoutineFeelingSpreadMantra(feelingText: string): string {
  return `אתה מדמיין את התחושה ${feelingText} מתפשטת בכל גופך.`;
}

/** Imagery micro-step 6 ("mantra_repeat"): simply surfaces the trainee's own already-set-and-edited mantra text for this task -- never regenerates or alters it. */
export function resolveArcRoutineMantraRepeatText(mantraText: string): string {
  return mantraText;
}

export interface ArcRoutineFinaleTaskSummary {
  actionText: string;
}

/**
 * Section 7 ("routine-completion imagery"): after all 3 tasks' own
 * imagery, one combined mantra covering (1) imagining the self from
 * outside finishing the LAST task, (2) the cumulative results of
 * every task in the routine, (3) the expected positive emotion, and
 * (4) the transition to rest -- a single displayed mantra (the
 * "finale" step still renders through the SAME shared circle
 * component/stage mapping as every other imagery micro-step, so one
 * combined piece of text is all this step needs to produce).
 * `tasks` must be given in the routine's own schedule order -- the
 * last entry is treated as "the task just finished."
 */
export function resolveArcRoutineFinaleMantra(tasks: readonly ArcRoutineFinaleTaskSummary[], feelingText: string): string {
  if (tasks.length === 0) return `אתה מדמיין את עצמך מהצד, מסיים את השגרה. אתה מדמיין את התחושה: ${feelingText}, ואת המעבר למנוחה.`;
  const lastTask = tasks[tasks.length - 1];
  const allActions = tasks.map((task) => task.actionText).join(", ");
  return `אתה מדמיין את עצמך מהצד, מסיים את ${lastTask.actionText}. אתה מדמיין את התוצאות המצטברות של: ${allActions}. אתה מדמיין את התחושה: ${feelingText}, ואת המעבר למנוחה.`;
}
