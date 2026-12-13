/**
 * live/components/flexibleDayChangeEmitter.ts
 *
 * Floating Overlay Restructure task, Stage 3: the small, new, in-process
 * pub/sub that lets two SEPARATE mounted `useFlexibleDayController`
 * instances (build/FlexibleDailyScreen.tsx's own, and a later stage's
 * floating-overlay surface) pick up each other's writes instantly,
 * without either one polling or re-deriving the other's state. Neither
 * screen calls this directly -- `live/components/useFlexibleDayController.ts`
 * is the only caller, from inside its own plain mutation functions (the
 * emit) and its hook (the subscribe) -- so every existing call site of
 * those functions (this hook, build/TimePlanningModal.tsx) gets this for
 * free with no change of its own.
 *
 * Deliberately a bare in-memory listener set, never AsyncStorage/a
 * native bridge/a real event system: both roots live in the SAME JS
 * process (confirmed by Stage 1's native spike -- the floating surface
 * shares the app's one running ReactHost), so a plain closure list is
 * the whole mechanism this needs.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

export function emitFlexibleDayChanged(): void {
  for (const listener of listeners) listener();
}

/** Returns an unsubscribe function, same convention as every other subscribe-style API in this codebase (e.g. AppState.addEventListener's own .remove()). */
export function subscribeFlexibleDayChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
