import { useLocalSearchParams } from "expo-router";
import ArcBehaviourLiveScreen from "../live/ArcBehaviourLiveScreen.tsx";

/**
 * app/arc-behaviour.tsx (route /arc-behaviour)
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 8: the
 * standalone (task-less) ARC Behaviour entry point -- for behaviors the
 * trainee wants to define/build/practice without linking them to any
 * scheduled task, preserved alongside (never instead of) the existing
 * per-task route at app/tasks/[id]/arc-behaviour.tsx. `taskId={null}`
 * is what tells ArcBehaviourLiveScreen to skip the Task-reading
 * "define_trigger"/"choice" phases entirely and go straight to its own
 * standalone exercise list/builder.
 */
export default function StandaloneArcBehaviour() {
  const { behaviourId } = useLocalSearchParams<{ behaviourId?: string }>();
  return <ArcBehaviourLiveScreen taskId={null} standaloneBehaviourId={behaviourId ?? null} />;
}
