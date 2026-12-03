import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../live/ActNowFlowScreen.tsx";

export default function ActNow() {
  const { taskId, returnTo, arcFocusPracticeId } = useLocalSearchParams<{ taskId?: string; returnTo?: "arc_focus" | "arc_behaviour"; arcFocusPracticeId?: string }>();
  return <ActNowFlowScreen taskId={taskId ?? null} returnTo={returnTo ?? null} arcFocusPracticeId={arcFocusPracticeId ?? null} />;
}
