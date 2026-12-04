import { useLocalSearchParams } from "expo-router";
import ArcRoutineFlowScreen from "../live/ArcRoutineFlowScreen.tsx";

export default function ArcRoutine() {
  const { taskIds, nextTaskId } = useLocalSearchParams<{ taskIds?: string; nextTaskId?: string }>();
  return <ArcRoutineFlowScreen taskIds={(taskIds ?? "").split(",").filter(Boolean)} nextTaskId={nextTaskId ?? null} />;
}
