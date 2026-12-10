/**
 * arc/arcGymRehearsal.ts
 *
 * MethodUnify task, Stage 23: ARC Gym rehearsal session plumbing.
 * "Rehearsing" emotional states/urges/behaviors/ability never means a
 * second, parallel engine -- every category opens the exact SAME
 * shared engine the real thing already uses (ARC Feel/ARC Act/ARC Urge
 * capability), standalone (taskId: null), the exact same way
 * arc/arcFocusSession.ts's own ArcFocusSession already supports a
 * "standalone/quick-start session opened directly from ARC Gym" via
 * `taskId: string | null`. ARC Manifest is never a separate
 * destination of its own (arc/arcManifestStep.ts's own doc comment:
 * "an OPTIONAL step offered at the end of the Need ARC flow's own
 * encoding step") -- rehearsing "behavior" already reaches it
 * naturally as that same session's own tail, whenever an eligible
 * manifest exists.
 *
 * This module is the one piece of real logic behind that: a
 * lightweight, append-only engagement log recording which rehearsal
 * category the trainee opened and when -- never a completion record
 * (the shared engine's own real completion signals, e.g. Task LIVE's
 * own history, already exist and are never duplicated here). Stage
 * 25's own rehearsal history view reads this log.
 *
 * No React, no AsyncStorage -- pure functions only, same split as
 * every other arc/*.ts module.
 */

export type ArcGymRehearsalCategory = "emotional_state" | "urge" | "behavior" | "ability";

export interface ArcGymRehearsalLogEntry {
  id: string;
  category: ArcGymRehearsalCategory;
  occurredAt: string;
}

export function generateArcGymRehearsalLogEntryId(): string {
  return `arc-gym-rehearsal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createArcGymRehearsalLogEntry(category: ArcGymRehearsalCategory, now: string): ArcGymRehearsalLogEntry {
  return { id: generateArcGymRehearsalLogEntryId(), category, occurredAt: now };
}

/** Backfills a record saved before any of these fields existed -- same backward-compatibility convention as every other normalize* function in this codebase. */
export function normalizeArcGymRehearsalLogEntry(raw: ArcGymRehearsalLogEntry): ArcGymRehearsalLogEntry {
  return { ...raw, occurredAt: raw.occurredAt ?? new Date(0).toISOString() };
}

/** How many times a given category was rehearsed -- Stage 25's own history view reads this per category. */
export function countArcGymRehearsalsByCategory(entries: readonly ArcGymRehearsalLogEntry[], category: ArcGymRehearsalCategory): number {
  return entries.filter((entry) => entry.category === category).length;
}

/** Most recent first -- the natural order for a history view. */
export function sortArcGymRehearsalLogByRecency(entries: readonly ArcGymRehearsalLogEntry[]): ArcGymRehearsalLogEntry[] {
  return [...entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}
