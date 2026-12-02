import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../live/ActNowFlowScreen.tsx";

export default function ActNow() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  return <ActNowFlowScreen taskId={taskId ?? null} />;
}
