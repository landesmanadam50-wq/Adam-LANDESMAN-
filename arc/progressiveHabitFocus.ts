/**
 * MethodUnify task, Stage 15: the progressive one-habit-at-a-time
 * onboarding gate's own pure data model.
 *
 * This module is intentionally not wired into any existing read path yet
 * (Home, Task LIVE, ARC Behaviour, ARC Feel/Urge entry points all keep
 * reading exactly as they do today). Grandfathering an existing user's
 * habits is therefore structural, not a flag checked per-habit: nothing
 * calls into this module to restrict a habit that already existed before
 * this gate did, because nothing calls into this module at all yet. A
 * later stage (Stage 16) decides where, if anywhere, a NEW habit's own
 * creation flow consults `canAddNewPrimaryHabit` -- this module never
 * revisits or restricts anything a user already has in use.
 */

export type ProgressiveHabitKind = "task" | "feeling" | "urge";

/**
 * Identifies the one thing this gate tracks progress for: a task identity
 * (kind "task", id = taskIdentityId), or a fixed feeling/urge catalog key
 * (kind "feeling" | "urge", id = that catalog entry's own key). There is no
 * durable "feeling-pair"/"urge" identity record elsewhere in the codebase to
 * point at instead -- the catalog key itself is the stable identity.
 */
export interface ProgressiveHabitRef {
  kind: ProgressiveHabitKind;
  id: string;
}

export interface ProgressiveHabitFocusState {
  /** Habits this gate has already let the user unlock, in the order unlocked. Never includes a grandfathered habit -- those were never subject to this list at all. */
  unlockedHabits: ProgressiveHabitRef[];
  /** The one habit currently being built toward unlock. null when nothing is in progress (including: before the very first one is chosen, and right after one is unlocked, until the next is chosen). */
  activePrimaryHabit: ProgressiveHabitRef | null;
  /** How many qualifying successes activePrimaryHabit needs before it unlocks. null exactly when activePrimaryHabit is null. */
  activeHabitSuccessGoal: number | null;
  /** Qualifying successes recorded for activePrimaryHabit so far. Always 0 when activePrimaryHabit is null. */
  activeHabitSuccessCount: number;
}

export function createDefaultProgressiveHabitFocusState(): ProgressiveHabitFocusState {
  return {
    unlockedHabits: [],
    activePrimaryHabit: null,
    activeHabitSuccessGoal: null,
    activeHabitSuccessCount: 0,
  };
}

export function isSameHabitRef(a: ProgressiveHabitRef | null, b: ProgressiveHabitRef | null): boolean {
  if (a === null || b === null) return a === b;
  return a.kind === b.kind && a.id === b.id;
}

/**
 * Pure additive guard: true only when there is no habit currently being
 * built toward unlock. Adding a brand-new primary habit is never allowed
 * while another is still in progress -- "one at a time". This says nothing
 * about whether a given habit may be USED; it only gates starting a new
 * progressive-focus slot.
 */
export function canAddNewPrimaryHabit(state: ProgressiveHabitFocusState): boolean {
  return state.activePrimaryHabit === null;
}

/**
 * Begins building a new primary habit toward unlock. A no-op (returns the
 * same state) when canAddNewPrimaryHabit(state) is false or successGoal is
 * not a positive integer -- callers should check canAddNewPrimaryHabit
 * themselves first; this never throws.
 */
export function setActivePrimaryHabit(
  state: ProgressiveHabitFocusState,
  habit: ProgressiveHabitRef,
  successGoal: number
): ProgressiveHabitFocusState {
  if (!canAddNewPrimaryHabit(state)) return state;
  if (!Number.isInteger(successGoal) || successGoal <= 0) return state;
  return {
    ...state,
    activePrimaryHabit: habit,
    activeHabitSuccessGoal: successGoal,
    activeHabitSuccessCount: 0,
  };
}

/**
 * Records one qualifying success toward the active primary habit's own
 * goal. Once the goal is reached, the habit moves into unlockedHabits and
 * the active slot clears, ready for setActivePrimaryHabit to be called
 * again for the next one. A no-op when nothing is currently active.
 */
export function recordPrimaryHabitSuccess(state: ProgressiveHabitFocusState): ProgressiveHabitFocusState {
  if (!state.activePrimaryHabit || state.activeHabitSuccessGoal === null) return state;
  const nextCount = state.activeHabitSuccessCount + 1;
  if (nextCount >= state.activeHabitSuccessGoal) {
    return {
      unlockedHabits: [...state.unlockedHabits, state.activePrimaryHabit],
      activePrimaryHabit: null,
      activeHabitSuccessGoal: null,
      activeHabitSuccessCount: 0,
    };
  }
  return { ...state, activeHabitSuccessCount: nextCount };
}

/** True when habit is either the one currently being built or already unlocked. */
export function isHabitUnlockedOrActive(state: ProgressiveHabitFocusState, habit: ProgressiveHabitRef): boolean {
  if (isSameHabitRef(state.activePrimaryHabit, habit)) return true;
  return state.unlockedHabits.some((unlocked) => isSameHabitRef(unlocked, habit));
}
