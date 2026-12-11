import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../../live/ActNowFlowScreen.tsx";
import type { ArcUrgeTaskPhase } from "../../arc/arcUrgeCapability.ts";

/**
 * app/arc-addiction/urge-capability.tsx
 *
 * Part E: a thin wrapper, mirroring app/arc-feel.tsx's own shape --
 * reuses the exact same screen (mode = "arc_urge_capability",
 * returnTo = "arc_addiction"), reading the params
 * live/ArcAddictionSessionScreen.tsx itself computes and passes when
 * pushing here. EntryUpgrade task: `skipCompetingUrgeGate` is the
 * second one, present only for an episode started via the mid-ARC-Act
 * "הדחף עדיין חזק" red button.
 */
export default function ArcAddictionUrgeCapabilityRoute() {
  const { taskPhase, skipCompetingUrgeGate } = useLocalSearchParams<{ taskPhase?: ArcUrgeTaskPhase; skipCompetingUrgeGate?: string }>();
  return (
    <ActNowFlowScreen
      mode="arc_urge_capability"
      returnTo="arc_addiction"
      taskPhase={taskPhase ?? "between_tasks"}
      skipCompetingUrgeGate={skipCompetingUrgeGate === "true"}
    />
  );
}
