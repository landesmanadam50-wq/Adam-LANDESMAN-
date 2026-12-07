import ActNowFlowScreen from "../../live/ActNowFlowScreen.tsx";

/**
 * app/arc-addiction/urge-acceptance.tsx
 *
 * Part E: a thin wrapper, mirroring app/arc-feel.tsx's own shape --
 * reuses the exact same screen (mode = "arc_urge_acceptance",
 * returnTo = "arc_addiction"). No params: this track is never
 * task-scoped and has no taskPhase concept.
 */
export default function ArcAddictionUrgeAcceptanceRoute() {
  return <ActNowFlowScreen mode="arc_urge_acceptance" returnTo="arc_addiction" />;
}
