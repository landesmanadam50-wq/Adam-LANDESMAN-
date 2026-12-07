import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../../live/ActNowFlowScreen.tsx";
import type { ArcUrgeTaskPhase } from "../../arc/arcUrgeCapability.ts";

/**
 * app/arc-addiction/urge-capability.tsx
 *
 * Part E: a thin wrapper, mirroring app/arc-feel.tsx's own shape --
 * reuses the exact same screen (mode = "arc_urge_capability",
 * returnTo = "arc_addiction"), reading the ONE param
 * live/ArcAddictionSessionScreen.tsx itself computes and passes when
 * pushing here.
 */
export default function ArcAddictionUrgeCapabilityRoute() {
  const { taskPhase } = useLocalSearchParams<{ taskPhase?: ArcUrgeTaskPhase }>();
  return <ActNowFlowScreen mode="arc_urge_capability" returnTo="arc_addiction" taskPhase={taskPhase ?? "between_tasks"} />;
}
