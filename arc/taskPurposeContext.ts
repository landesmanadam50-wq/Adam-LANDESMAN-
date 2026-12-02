/**
 * arc/taskPurposeContext.ts
 *
 * Task LIVE Purpose Card task: resolves "why this task matters right
 * now" -- a goal, a reason, a value, and an identity -- for display on
 * Task LIVE (live/ActiveTaskScreen.tsx) and nowhere else. Reuses every
 * field that already existed before this task, never a duplicate goal/
 * reason/value/identity store:
 *   - Task.reason/Task.value/Task.identity (the last two pre-existing;
 *     reason is the one genuinely new field this task adds, mirroring
 *     them exactly) -- the task's OWN, task-level override, checked
 *     first for each of the three.
 *   - task.purposeManifestId supplies the GOAL-LEVEL default for any of
 *     the three the task itself didn't set, plus the goal text itself
 *     (never overridden at task level): that PurposeManifest's own
 *     longTermGoal/personalReason/personalValue/personalIdentity
 *     directly (arc/manifestGoals.ts's ManifestGoal itself carries no
 *     reason/value/identity of its own -- its owning manifest does).
 *   - A task linked to no manifest (or whose manifest no longer exists)
 *     falls back to task-level fields only; a task with neither a goal
 *     nor any task-level field set resolves to every field null -- see
 *     isTaskPurposeContextEmpty, the caller's own signal to hide the
 *     whole card rather than render an empty shell.
 *
 * Pure, no React/AsyncStorage/navigation -- same split as every other
 * arc/*.ts module. The caller loads the collection once (data/
 * storage.ts's loadPurposeManifests) and passes it in; this never reads
 * storage itself.
 *
 * ARC Goal removal (Unified ARC Simplification): this resolver used to
 * also check task.arcGymGoalId (ArcGymGoal) and task.linkedArcGoalId
 * (ArcGoal) -- both removed along with those features. The two fields
 * stay on Task itself as harmless, unread historical data.
 */

import type { Task } from "./tasks.ts";
import type { PurposeManifest } from "./purposeManifest.ts";

export interface TaskPurposeContext {
  goal: string | null;
  reason: string | null;
  value: string | null;
  identity: string | null;
}

function nonEmpty(text: string | null | undefined): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  return trimmed ? trimmed : null;
}

/** The goal-level defaults only, before any task-level override is applied -- see resolveTaskPurposeContext below for the actual priority rule. */
function resolveGoalLevelPurpose(task: Task, manifests: PurposeManifest[]): TaskPurposeContext {
  if (task.purposeManifestId) {
    const manifest = manifests.find((candidate) => candidate.id === task.purposeManifestId);
    if (manifest) {
      return {
        goal: nonEmpty(manifest.longTermGoal),
        reason: nonEmpty(manifest.personalReason),
        value: nonEmpty(manifest.personalValue),
        identity: nonEmpty(manifest.personalIdentity),
      };
    }
  }
  return { goal: null, reason: null, value: null, identity: null };
}

/**
 * The spec's own priority rule: "when task-level info exists, prefer it
 * over the goal's general info." Applied independently per field --
 * reason/value/identity each fall back to the goal level only when the
 * task itself left that one field blank; the goal text is never
 * overridden at task level (there's nothing to override it with).
 * Never invents a value -- every field that's genuinely unset on both
 * levels stays null.
 */
export function resolveTaskPurposeContext(task: Task, manifests: PurposeManifest[]): TaskPurposeContext {
  const goalLevel = resolveGoalLevelPurpose(task, manifests);
  return {
    goal: goalLevel.goal,
    reason: nonEmpty(task.reason) ?? goalLevel.reason,
    value: nonEmpty(task.value) ?? goalLevel.value,
    identity: nonEmpty(task.identity) ?? goalLevel.identity,
  };
}

/** True when there is genuinely nothing to show for any of the four fields -- the caller (live/components/TaskPurposeCard.tsx) hides the whole card in this case rather than rendering an empty shell. */
export function isTaskPurposeContextEmpty(context: TaskPurposeContext): boolean {
  return !context.goal && !context.reason && !context.value && !context.identity;
}
